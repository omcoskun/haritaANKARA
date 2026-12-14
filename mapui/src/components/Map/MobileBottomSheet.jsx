import React from 'react';
import LayerPanel from './LayerPanel';
import ActiveLayers from './ActiveLayers';
import LayerStatus from './LayerStatus';
import ViewModeSwitch from './ViewModeSwitch';
import Icon from './Icon';
import OpacitySlider from './OpacitySlider';
import { LayerInfoTrigger } from './LayerInfo';
import {
    COMPARE_ERROR_REASON,
    getLayerErrorReason,
    getLayerStatus,
    LAYER_STATUS,
    LAYER_STATUS_LABELS
} from '../../services/layerService';
import {
    clamp,
    DEFAULT_HEADER_HEIGHT,
    nextSheetState,
    normalizeSheetState,
    resolveSheetSnap,
    SHEET_DRAG_THRESHOLD,
    SHEET_STATES,
    sheetHeights,
    sheetVisibleHeight
} from '../../utils/viewport';
import './MobileBottomSheet.css';

// A layer you can compare with today: it is on the map and its source did not fail.
function canControlLayer(status) {
    return status !== LAYER_STATUS.ERROR;
}

// The mobile layer panel. The desktop side panel would cover most of a phone screen, so on
// narrow screens the layers live in a sheet at the bottom with three positions:
//   collapsed - the handle, the active layer and its opacity, "Karşılaştır" and "Katmanlar"
//   half      - about 45% of the visible height: the layer categories and their layers
//   full      - at most 88%: active layers, the catalog and the advanced options
// The sheet is dragged by its header (or downwards from the top of the list) and snaps by
// position and velocity. Map.jsx tells the map how much room the sheet takes, so zoom-to-layer
// still centres the result above the sheet.
class MobileBottomSheet extends React.Component {
    constructor(props) {
        super(props);
        this.sheet = null;
        this.header = null;
        this.body = null;
        this.headerHeight = DEFAULT_HEADER_HEIGHT;
        this.drag = null;
        this.pendingGesture = null;
        this.dragHeight = null;
        this.suppressClick = false;
        // Last height sent to the map, so the same value is not published twice.
        this.lastReportedHeight = null;
        this.lastReportedHeaderHeight = null;
        this.state = { dragging: false };
    }

    componentDidMount() {
        this.measureHeader();
        this.applyGeometry();
        this.reportVisibleHeight();
    }

    componentDidUpdate() {
        // The header grows when a layer's status or opacity slider appears, so it is measured
        // on every update, not only when the sheet state or the viewport changes.
        this.measureHeader();
        this.applyGeometry();
        if (!this.state.dragging) this.reportVisibleHeight();
    }

    componentWillUnmount() {
        this.drag = null;
        this.pendingGesture = null;
        if (this.props.onVisibleHeightChange) this.props.onVisibleHeightChange(0);
    }

    getViewportHeight = () => Math.max(0, Number(this.props.viewportHeight) || 0)

    getHeights = () => sheetHeights({
        viewportHeight: this.getViewportHeight(),
        topInset: Math.max(0, Number(this.props.topInset) || 0),
        safeBottom: Math.max(0, Number(this.props.safeBottom) || 0),
        hasActiveLayer: this.props.hasActiveLayer !== undefined
            ? Boolean(this.props.hasActiveLayer)
            : Boolean(this.props.openLayers && this.props.openLayers.length > 0)
    })

    getVisibleHeight = () => sheetVisibleHeight(this.props.sheetState, this.getHeights())

    measureHeader = () => {
        const height = this.header ? this.header.offsetHeight : 0;
        if (height > 0) {
            this.headerHeight = height;
            if (this.props.onHeaderHeightChange && height !== this.lastReportedHeaderHeight) {
                this.lastReportedHeaderHeight = height;
                this.props.onHeaderHeightChange(height);
            }
        }
    }

    // The sheet is laid out at its tallest height and moved down with a transform; only the
    // part above the fold is visible. That keeps the content in one place while it is dragged.
    applyGeometry = () => {
        const sheet = this.sheet;
        if (!sheet) return;
        const heights = this.getHeights();
        const visible = this.state.dragging && this.dragHeight !== null
            ? this.dragHeight
            : sheetVisibleHeight(this.props.sheetState, heights);
        sheet.style.height = `${heights.full}px`;
        sheet.style.transform = `translateY(${Math.max(0, heights.full - visible)}px)`;
    }

    applyDragHeight = (height) => {
        const sheet = this.sheet;
        if (!sheet) return;
        const full = this.getHeights().full;
        sheet.style.transform = `translateY(${Math.max(0, full - height)}px)`;
    }

    reportVisibleHeight = () => {
        if (!this.props.onVisibleHeightChange) return;
        const visible = this.getVisibleHeight();
        if (visible === this.lastReportedHeight) return;
        this.lastReportedHeight = visible;
        this.props.onVisibleHeightChange(visible);
    }

    getActiveLayerId = () => {
        const { openLayers, topVisibleLayerId } = this.props;
        if (topVisibleLayerId && openLayers.includes(topVisibleLayerId)) return topVisibleLayerId;
        return openLayers.length > 0 ? openLayers[openLayers.length - 1] : null;
    }

    getActiveLayer = () => {
        const id = this.getActiveLayerId();
        if (!id) return null;
        return this.props.layers.find(layer => layer.id === id) || null;
    }

    // Buttons, sliders and links inside the sheet keep their own pointer behaviour; only the
    // handle and the empty parts of the header start a drag.
    isInteractiveTarget = (target) => {
        if (!target || typeof target.closest !== 'function') return false;
        const element = target.closest('button, input, a, select, textarea, label');
        if (!element) return false;
        return !element.classList.contains('mobileSheetGrabber');
    }

    setSheetState = (state) => {
        if (this.props.onSheetStateChange) this.props.onSheetStateChange(state);
    }

    handleHeaderPointerDown = (event) => {
        if (event.pointerType === 'mouse' && event.button !== 0) return;
        if (this.isInteractiveTarget(event.target)) return;
        this.startDrag(event);
    }

    // The list scrolls on its own; only a downward drag from its very top moves the sheet.
    handleBodyPointerDown = (event) => {
        if (event.pointerType === 'mouse' && event.button !== 0) return;
        if (this.isInteractiveTarget(event.target)) return;
        const body = this.body;
        if (!body || body.scrollTop > 0) return;
        this.pendingGesture = {
            pointerId: event.pointerId,
            startX: event.clientX,
            startY: event.clientY
        };
    }

    startDrag = (event, { startX, startY, moved = false } = {}) => {
        const baseHeight = this.dragHeight !== null && this.state.dragging
            ? this.dragHeight
            : this.getVisibleHeight();
        this.drag = {
            pointerId: event.pointerId,
            startX: startX === undefined ? event.clientX : startX,
            startY: startY === undefined ? event.clientY : startY,
            lastY: event.clientY,
            lastTime: event.timeStamp || Date.now(),
            velocity: 0,
            moved,
            baseHeight
        };
        this.dragHeight = baseHeight;
        this.suppressClick = false;
        const element = event.currentTarget;
        if (element && element.setPointerCapture && event.pointerId !== undefined) {
            try {
                element.setPointerCapture(event.pointerId);
            } catch (error) {
                // The pointer was released before the capture; the drag still works through the
                // element's own pointermove listener.
            }
        }
        this.setState({ dragging: true });
    }

    // Moves continue on the content element once a pull from its top has started a drag.
    handleBodyPointerMove = (event) => {
        if (this.drag) {
            this.handlePointerMove(event);
            return;
        }
        const pending = this.pendingGesture;
        if (!pending || pending.pointerId !== event.pointerId) return;
        const dy = event.clientY - pending.startY;
        const dx = Math.abs(event.clientX - pending.startX);
        if (Math.abs(dy) < SHEET_DRAG_THRESHOLD) return;
        this.pendingGesture = null;
        // Upwards or sideways gestures belong to the list, not to the sheet.
        if (dy <= 0 || Math.abs(dy) <= dx) return;
        if (this.body && this.body.scrollTop > 0) return;
        // The drag starts where the finger went down, not where the threshold was crossed.
        this.startDrag(event, { startX: pending.startX, startY: pending.startY, moved: true });
        this.handlePointerMove(event);
    }

    handlePointerMove = (event) => {
        const drag = this.drag;
        if (!drag || drag.pointerId !== event.pointerId) return;
        const dy = event.clientY - drag.startY;
        if (!drag.moved) {
            if (Math.abs(dy) < SHEET_DRAG_THRESHOLD) return;
            drag.moved = true;
            this.suppressClick = true;
        }
        const now = event.timeStamp || Date.now();
        const dt = Math.max(1, now - drag.lastTime);
        drag.velocity = (event.clientY - drag.lastY) / dt;
        drag.lastY = event.clientY;
        drag.lastTime = now;
        const heights = this.getHeights();
        const height = clamp(drag.baseHeight - dy, heights.collapsed, heights.full);
        this.dragHeight = height;
        this.applyDragHeight(height);
        if (event.cancelable) event.preventDefault();
    }

    handlePointerUp = (event) => {
        const drag = this.drag;
        this.pendingGesture = null;
        if (!drag || drag.pointerId !== event.pointerId) return;
        this.drag = null;
        this.dragHeight = null;
        if (!drag.moved) {
            // A tap on the handle is handled by the grabber button's click.
            this.setState({ dragging: false });
            return;
        }
        const deltaY = event.clientY - drag.startY;
        const current = normalizeSheetState(this.props.sheetState);
        const next = resolveSheetSnap({
            state: current,
            deltaY,
            velocityY: drag.velocity,
            heights: this.getHeights()
        });
        this.setState({ dragging: false }, () => {
            if (next !== current) this.setSheetState(next);
            else this.applyGeometry();
        });
    }

    handlePointerCancel = () => {
        this.pendingGesture = null;
        if (!this.drag) return;
        this.drag = null;
        this.dragHeight = null;
        this.setState({ dragging: false }, this.applyGeometry);
    }

    handleGrabberClick = () => {
        if (this.suppressClick) {
            this.suppressClick = false;
            return;
        }
        this.setSheetState(nextSheetState(this.props.sheetState));
    }

    handleGrabberKeyDown = (event) => {
        const current = normalizeSheetState(this.props.sheetState);
        const index = SHEET_STATES.indexOf(current);
        if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
            event.preventDefault();
            const next = SHEET_STATES[clamp(
                index + (event.key === 'ArrowUp' ? 1 : -1),
                0,
                SHEET_STATES.length - 1
            )];
            if (next !== current) this.setSheetState(next);
        }
    }

    handleOpenPanel = () => {
        this.setSheetState('half');
    }

    handleOpenTimeline = () => {
        if (this.props.onOpenTimeline) this.props.onOpenTimeline();
    }

    handleCompare = () => {
        if (this.props.viewMode === 'swipe') {
            if (this.props.onExitComparison) this.props.onExitComparison();
            return;
        }
        if (!this.props.onCompare) return;
        this.props.onCompare(this.getActiveLayerId());
    }

    handleEnableLayer = (layerId) => {
        if (this.props.onEnableLayer) this.props.onEnableLayer(layerId);
        // The layer is what the user wanted to see: give the map the room back.
        this.setSheetState('collapsed');
    }

    renderCollapsedHeader(activeLayer, state, status, errorReason, controllable, value) {
        const {
            onDisableLayer,
            onRetryLayer
        } = this.props;
        const compareActive = this.props.viewMode === 'swipe';
        const compareDisabled = !compareActive && (!activeLayer || !controllable);
        const compareDisabledReason = activeLayer && !controllable
            ? COMPARE_ERROR_REASON
            : (!activeLayer ? 'Önce bir katman açın' : null);
        const compareTitle = compareActive
            ? 'Karşılaştırmayı kapat'
            : (compareDisabledReason || 'Tarihî görüntüyü günümüzle karşılaştır');
        const error = activeLayer && status === LAYER_STATUS.ERROR;

        return (
            <header
                className="mobileSheetHeader mobileSheetHeader-compact"
                ref={el => this.header = el}
                onPointerDown={this.handleHeaderPointerDown}
                onPointerMove={this.handlePointerMove}
                onPointerUp={this.handlePointerUp}
                onPointerCancel={this.handlePointerCancel}>
                <button
                    type="button"
                    className="mobileSheetGrabber"
                    onClick={this.handleGrabberClick}
                    onKeyDown={this.handleGrabberKeyDown}
                    aria-label="Katman panelini aç"
                    aria-expanded={state !== 'collapsed'}
                    aria-controls="mobileSheetBody">
                    <span className="mobileSheetGrabberBar" aria-hidden="true" />
                </button>

                {!activeLayer ? (
                    <div className="mobileSheetActions mobileSheetCollapsedIdleActions">
                        <button
                            type="button"
                            className="mobileSheetAction mobileSheetAction-layers appButton appButton-secondary"
                            onClick={this.handleOpenPanel}
                            aria-expanded={state !== 'collapsed'}>
                            <Icon name="layers" />
                            <span>Katmanlar</span>
                        </button>
                        <button
                            type="button"
                            className="mobileSheetAction mobileSheetAction-years appButton appButton-secondary"
                            onClick={this.handleOpenTimeline}>
                            <Icon name="timeline" />
                            <span>Yıllar</span>
                        </button>
                    </div>
                ) : (
                    <React.Fragment>
                        <div className="mobileSheetSummary">
                            <span className="mobileSheetLayerName">{activeLayer.displayName}</span>
                            <div className="mobileSheetSummaryActions">
                                {this.props.onInfoLayer && (
                                    <LayerInfoTrigger
                                        layer={activeLayer}
                                        onOpen={this.props.onInfoLayer}
                                        className="mobileSheetInfo" />
                                )}
                                <button
                                    type="button"
                                    className="mobileSheetClose appButton appButton-icon"
                                    onClick={() => onDisableLayer(activeLayer.id)}
                                    aria-label={`${activeLayer.displayName} katmanını kapat`}>
                                    <Icon name="close" />
                                </button>
                            </div>
                        </div>

                        {error ? (
                            <div className="layerStatus layerStatus-error mobileSheetCollapsedStatus">
                                <span className="layerStatusBadge">
                                    <Icon name="error" size={16} className="statusIcon" />
                                    <span>{LAYER_STATUS_LABELS[status]}</span>
                                </span>
                                <button
                                    type="button"
                                    className="retryButton appButton appButton-secondary mobileSheetRetry"
                                    onClick={() => onRetryLayer(activeLayer)}
                                    aria-label={`${activeLayer.displayName} katmanını tekrar dene`}>
                                    Tekrar dene
                                </button>
                            </div>
                        ) : controllable && (
                            <OpacitySlider
                                className="mobileSheetOpacity"
                                layer={activeLayer}
                                value={value}
                                onChange={this.props.onOpacityChange} />
                        )}

                        <div className="mobileSheetActions mobileSheetCollapsedActions">
                            <button
                                type="button"
                                className="mobileSheetAction mobileSheetAction-layers appButton appButton-secondary"
                                onClick={this.handleOpenPanel}
                                aria-expanded={state !== 'collapsed'}>
                                Katmanlar
                            </button>
                            <button
                                type="button"
                                className={`mobileSheetAction mobileSheetAction-compare appButton appButton-secondary${compareActive ? ' isActive' : ''}`}
                                onClick={this.handleCompare}
                                disabled={compareDisabled}
                                aria-label={compareActive ? 'Karşılaştırmayı kapat' : compareTitle}
                                title={compareTitle}
                                ref={el => {
                                    if (!el) return;
                                    if (activeLayer && !controllable) el.setAttribute('aria-description', COMPARE_ERROR_REASON);
                                    else el.removeAttribute('aria-description');
                                }}>
                                {compareActive ? 'Bitir' : 'Karşılaştır'}
                            </button>
                            <button
                                type="button"
                                className="mobileSheetAction mobileSheetAction-years appButton appButton-secondary"
                                onClick={this.handleOpenTimeline}>
                                Yıllar
                            </button>
                        </div>
                    </React.Fragment>
                )}
            </header>
        );
    }

    renderHeader(activeLayer) {
        const {
            layerStatuses,
            opacity,
            onDisableLayer,
            onRetryLayer,
            sheetState
        } = this.props;
        const state = normalizeSheetState(sheetState);
        const status = activeLayer ? getLayerStatus(layerStatuses, activeLayer.id) : null;
        const errorReason = activeLayer ? getLayerErrorReason(layerStatuses, activeLayer.id) : null;
        const controllable = Boolean(activeLayer) && canControlLayer(status);
        const value = activeLayer && opacity[activeLayer.id] !== undefined ? opacity[activeLayer.id] : 100;

        if (state === 'collapsed') {
            return this.renderCollapsedHeader(activeLayer, state, status, errorReason, controllable, value);
        }

        const compareActive = this.props.viewMode === 'swipe';
        const compareDisabled = !compareActive && (!activeLayer || !controllable);
        const compareDisabledReason = activeLayer && !controllable
            ? COMPARE_ERROR_REASON
            : (!activeLayer ? 'Önce bir katman açın' : null);
        const compareLabel = compareActive ? 'Karşılaştırmayı kapat' : 'Karşılaştır';
        const compareTitle = compareActive
            ? 'Karşılaştırmayı kapat'
            : (compareDisabledReason || 'Tarihî görüntüyü günümüzle karşılaştır');

        return (
            <header
                className="mobileSheetHeader"
                ref={el => this.header = el}
                onPointerDown={this.handleHeaderPointerDown}
                onPointerMove={this.handlePointerMove}
                onPointerUp={this.handlePointerUp}
                onPointerCancel={this.handlePointerCancel}>
                <button
                    type="button"
                    className="mobileSheetGrabber"
                    onClick={this.handleGrabberClick}
                    onKeyDown={this.handleGrabberKeyDown}
                    aria-label="Katman panelini kapat"
                    aria-expanded={state !== 'collapsed'}
                    aria-controls="mobileSheetBody">
                    <span className="mobileSheetGrabberBar" aria-hidden="true" />
                </button>

                <div className="mobileSheetSummary">
                    {activeLayer ? (
                        <span className="mobileSheetLayerName">{activeLayer.displayName}</span>
                    ) : (
                        <span className="mobileSheetLayerName">Katmanlar</span>
                    )}
                    <div className="mobileSheetSummaryActions">
                        {activeLayer && this.props.onInfoLayer && (
                            <LayerInfoTrigger
                                layer={activeLayer}
                                onOpen={this.props.onInfoLayer}
                                className="mobileSheetInfo" />
                        )}
                        {activeLayer && (
                            <button
                                type="button"
                                className="mobileSheetClose appButton appButton-icon"
                                onClick={() => onDisableLayer(activeLayer.id)}
                                aria-label={`${activeLayer.displayName} katmanını kapat`}>
                                <Icon name="close" />
                            </button>
                        )}
                        <button
                            type="button"
                            className="mobileSheetClose appButton appButton-icon"
                            onClick={() => this.setSheetState('collapsed')}
                            aria-label="Katman panelini kapat">
                            <Icon name="close" />
                        </button>
                    </div>
                </div>

                {activeLayer && (
                    <LayerStatus
                        layer={activeLayer}
                        status={status}
                        errorReason={errorReason}
                        onRetry={layerToRetry => onRetryLayer(layerToRetry.id)} />
                )}

                {controllable && (
                    <OpacitySlider
                        className="mobileSheetOpacity"
                        layer={activeLayer}
                        value={value}
                        onChange={this.props.onOpacityChange} />
                )}

                <div className="mobileSheetActions">
                    <button
                        type="button"
                        className={`mobileSheetAction appButton ${compareActive ? 'appButton-secondary isActive' : 'appButton-primary'}`}
                        onClick={this.handleCompare}
                        disabled={compareDisabled}
                        title={compareTitle}
                        ref={el => {
                            if (!el) return;
                            if (activeLayer && !controllable) el.setAttribute('aria-description', COMPARE_ERROR_REASON);
                            else el.removeAttribute('aria-description');
                        }}>
                        {compareLabel}
                    </button>
                    <button
                        type="button"
                        className="mobileSheetAction appButton appButton-secondary"
                        onClick={this.handleOpenPanel}
                        aria-expanded={state !== 'collapsed'}>
                        Katmanlar
                    </button>
                </div>
            </header>
        );
    }

    renderAdvanced() {
        return (
            <section className="mobileSheetAdvanced" aria-label="Gelişmiş seçenekler">
                <h3 className="mobileSheetAdvancedTitle">Gelişmiş seçenekler</h3>
                <button type="button" className="mobileSheetOption" onClick={this.props.onFlatView}>
                    <span>Düz görünüm</span>
                </button>
                <button type="button" className="mobileSheetOption" onClick={this.props.onHomeView}>
                    <span>Başlangıç görünümüne dön</span>
                </button>
                <p className="mobileSheetAdvancedNote">
                    Güncel yer isimleri haritanın sağ üstündeki etiket düğmesiyle açılır.
                    Bu isimler bugünün bilgisidir; tarihî haritalardaki yazıları kapatabilir.
                </p>
            </section>
        );
    }

    render() {
        const {
            categories,
            layers,
            openLayers,
            opacity,
            layerStatuses,
            boundsUnavailable,
            mapLoaded,
            topVisibleLayerId,
            hasMapLayer,
            onDisableLayer,
            onBringToFront,
            onDisableAll,
            onZoomLayer,
            onRetryLayer,
            onCompare,
            onInfoLayer,
            onSetViewMode,
            viewMode,
            registerLayerToggle
        } = this.props;
        const state = normalizeSheetState(this.props.sheetState);
        const activeLayer = this.getActiveLayer();
        const showBody = state !== 'collapsed' || this.state.dragging;

        return (
            <section
                className={`mobileSheet${this.state.dragging ? ' isDragging' : ''} mobileSheet-${state}`}
                ref={el => this.sheet = el}
                aria-label="Katmanlar paneli">
                {this.renderHeader(activeLayer)}

                <div
                    id="mobileSheetBody"
                    className="mobileSheetBody"
                    ref={el => this.body = el}
                    onPointerDown={this.handleBodyPointerDown}
                    onPointerMove={this.handleBodyPointerMove}
                    onPointerUp={this.handlePointerUp}
                    onPointerCancel={this.handlePointerCancel}>
                    {showBody && (
                        <React.Fragment>
                            {state !== 'collapsed' && viewMode !== 'swipe' && (
                                <div className="mobileSheetViewMode">
                                    <ViewModeSwitch
                                        viewMode={viewMode}
                                        hasOpenLayer={Boolean(topVisibleLayerId)}
                                        onChange={onSetViewMode} />
                                </div>
                            )}
                            {state === 'full' && (
                                <ActiveLayers
                                    openLayers={openLayers}
                                    layers={layers}
                                    layerStatuses={layerStatuses}
                                    opacity={opacity}
                                    boundsUnavailable={boundsUnavailable}
                                    topVisibleLayerId={topVisibleLayerId}
                                    onBringToFront={onBringToFront}
                                    onDisableLayer={onDisableLayer}
                                    onDisableAll={onDisableAll}
                                    onOpacityChange={this.props.onOpacityChange}
                                    onZoomLayer={onZoomLayer}
                                    onRetryLayer={onRetryLayer}
                                    onCompareLayer={onCompare}
                                    onInfoLayer={onInfoLayer} />
                            )}
                            <LayerPanel
                                categories={categories}
                                layers={layers}
                                openLayers={openLayers}
                                opacity={opacity}
                                layerStatuses={layerStatuses}
                                boundsUnavailable={boundsUnavailable}
                                mapLoaded={mapLoaded}
                                topVisibleLayerId={topVisibleLayerId}
                                hasMapLayer={hasMapLayer}
                                onEnableLayer={this.handleEnableLayer}
                                onDisableLayer={onDisableLayer}
                                onZoomLayer={onZoomLayer}
                                onOpacityChange={this.props.onOpacityChange}
                                onRetryLayer={onRetryLayer}
                                onCompareLayer={onCompare}
                                onInfoLayer={onInfoLayer}
                                registerLayerToggle={registerLayerToggle} />
                            {state === 'full' && this.renderAdvanced()}
                        </React.Fragment>
                    )}
                </div>
            </section>
        );
    }
}

export default MobileBottomSheet;
