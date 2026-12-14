import React from 'react';
import LayerStatus from './LayerStatus';
import Icon from './Icon';
import OpacitySlider from './OpacitySlider';
import ViewModeSwitch from './ViewModeSwitch';
import { LayerInfoTrigger } from './LayerInfo';
import {
    COMPARE_ERROR_REASON,
    getLayerErrorReason,
    getLayerStatus,
    LAYER_STATUS,
    UNKNOWN_BOUNDS_TOOLTIP
} from '../../services/layerService';
import { getLayerPresentation } from '../../utils/layerPresentation';

// Active layers above the catalog (spec 6.7). The list is top-first; the top layer is
// expanded by default and selecting another layer's name expands its controls.
class ActiveLayers extends React.Component {
    constructor(props) {
        super(props);
        this.state = { expandedLayerId: null, menuLayerId: null };
        this.sectionRef = null;
        this.menuWrapRef = null;
        this.triggerRefs = {};
    }

    componentDidMount() {
        this.bindMenuListeners();
    }

    componentDidUpdate(prevProps, prevState) {
        if (prevProps.topVisibleLayerId !== this.props.topVisibleLayerId
            && prevState.expandedLayerId !== null) {
            this.setState({ expandedLayerId: null });
        }
        const openLayers = this.props.openLayers || [];
        if (prevState.menuLayerId && !openLayers.includes(prevState.menuLayerId)) {
            this.closeMenu(false);
        }
        if (prevState.menuLayerId !== this.state.menuLayerId) {
            this.bindMenuListeners();
            if (this.state.menuLayerId) this.focusMenu();
        }
    }

    componentWillUnmount() {
        this.unbindMenuListeners();
        this.unmounted = true;
    }

    bindMenuListeners = () => {
        if (typeof document === 'undefined') return;
        if (this.state.menuLayerId && !this.menuListenersBound) {
            document.addEventListener('pointerdown', this.handleOutsidePointer, true);
            document.addEventListener('keydown', this.handleMenuKeyDown);
            this.menuListenersBound = true;
        } else if (!this.state.menuLayerId && this.menuListenersBound) {
            this.unbindMenuListeners();
        }
    }

    unbindMenuListeners = () => {
        if (typeof document === 'undefined') return;
        if (this.menuListenersBound) {
            document.removeEventListener('pointerdown', this.handleOutsidePointer, true);
            document.removeEventListener('keydown', this.handleMenuKeyDown);
            this.menuListenersBound = false;
        }
    }

    handleOutsidePointer = (event) => {
        if (this.menuWrapRef && this.menuWrapRef.contains(event.target)) return;
        this.closeMenu(false);
    }

    handleMenuKeyDown = (event) => {
        if (event.key !== 'Escape') return;
        event.preventDefault();
        event.stopPropagation();
        this.closeMenu(true);
    }

    closeMenu = (restoreFocus) => {
        const layerId = this.state.menuLayerId;
        if (!layerId) return;
        this.setState({ menuLayerId: null }, () => {
            if (!restoreFocus) return;
            const trigger = this.triggerRefs[layerId];
            if (trigger && typeof trigger.focus === 'function' && trigger.isConnected !== false) {
                try { trigger.focus({ preventScroll: true }); } catch (error) { trigger.focus(); }
            }
        });
    }

    focusMenu = () => {
        const focus = () => {
            if (!this.menuWrapRef) return;
            const first = this.menuWrapRef.querySelector('.activeLayerMenuItem:not(:disabled)')
                || this.menuWrapRef.querySelector('.activeLayerMenuItem');
            if (first && typeof first.focus === 'function') {
                try { first.focus({ preventScroll: true }); } catch (error) { first.focus(); }
            }
        };
        if (typeof window !== 'undefined' && typeof window.requestAnimationFrame === 'function') {
            window.requestAnimationFrame(focus);
        } else {
            focus();
        }
    }

    toggleMenu = (layerId) => {
        if (this.state.menuLayerId === layerId) this.closeMenu(false);
        else this.setState({ menuLayerId: layerId });
    }

    setExpanded = (layerId) => {
        if (this.state.expandedLayerId === layerId) return;
        this.setState({ expandedLayerId: layerId });
    }

    handleViewModeChange = (mode) => {
        const {
            openLayers = [],
            opacity = {},
            topVisibleLayerId,
            onOpacityChange,
            onSetViewMode
        } = this.props;
        const targetId = topVisibleLayerId && openLayers.includes(topVisibleLayerId)
            ? topVisibleLayerId
            : openLayers[openLayers.length - 1];
        if (mode === 'opacity' && targetId) {
            const value = opacity[targetId] === undefined ? 100 : opacity[targetId];
            if (value === 100 && onOpacityChange) onOpacityChange(targetId, 60);
        }
        if (onSetViewMode) onSetViewMode(mode);
        if (mode === 'opacity') {
            const focusRange = () => {
                if (!this.sectionRef) return;
                const input = this.sectionRef.querySelector('.activeLayerItem.isExpanded .slider')
                    || this.sectionRef.querySelector('.slider');
                if (input && typeof input.focus === 'function') {
                    try { input.focus({ preventScroll: true }); } catch (error) { input.focus(); }
                }
            };
            if (typeof window !== 'undefined' && typeof window.requestAnimationFrame === 'function') {
                window.requestAnimationFrame(focusRange);
            } else {
                focusRange();
            }
        }
    }

    renderMenu(layer, isTop, canControl, index) {
        const {
            openLayers = [],
            onBringToFront,
            onMoveLayer,
            layerStatuses
        } = this.props;
        const layerId = layer.id;
        const status = getLayerStatus(layerStatuses, layerId);
        const controllable = canControl && status !== LAYER_STATUS.ERROR;
        const topIndex = openLayers.length - 1;
        const canMoveUp = controllable && index < topIndex;
        const canMoveDown = controllable && index > 0;
        const run = action => () => {
            if (action) action();
            this.closeMenu(true);
        };
        return (
            <div className="activeLayerMenu" role="menu" aria-label={`${layer.displayName} ek işlemleri`}>
                {!isTop && (
                    <button
                        type="button"
                        role="menuitem"
                        className="activeLayerMenuItem"
                        disabled={!controllable}
                        onClick={run(onBringToFront ? () => onBringToFront(layerId) : null)}>
                        <Icon name="bringForward" size={18} />
                        <span>Öne getir</span>
                    </button>
                )}
                <button
                    type="button"
                    role="menuitem"
                    className="activeLayerMenuItem"
                    disabled={!canMoveUp}
                    onClick={run(onMoveLayer ? () => onMoveLayer(layerId, 'up') : null)}>
                    <span>Yukarı taşı</span>
                </button>
                <button
                    type="button"
                    role="menuitem"
                    className="activeLayerMenuItem"
                    disabled={!canMoveDown}
                    onClick={run(onMoveLayer ? () => onMoveLayer(layerId, 'down') : null)}>
                    <span>Aşağı taşı</span>
                </button>
            </div>
        );
    }

    renderExpanded(layer, isTop, multiple) {
        const {
            openLayers = [],
            layerStatuses,
            opacity,
            boundsUnavailable = {},
            topVisibleLayerId,
            onDisableLayer,
            onOpacityChange,
            onZoomLayer,
            onRetryLayer,
            onCompareLayer,
            onInfoLayer
        } = this.props;
        const layerId = layer.id;
        const status = getLayerStatus(layerStatuses, layerId);
        const errorReason = getLayerErrorReason(layerStatuses, layerId);
        const value = opacity[layerId] === undefined ? 100 : opacity[layerId];
        const canControl = status !== LAYER_STATUS.ERROR;
        const boundsUnknown = Boolean(boundsUnavailable[layerId]);
        const zoomTitle = !canControl
            ? 'Katman yüklenemedi'
            : (boundsUnknown ? UNKNOWN_BOUNDS_TOOLTIP : 'Katmana yakınlaştır');
        const zoomLabel = !canControl
            ? `${layer.displayName} katmanına yakınlaştırılamıyor`
            : (boundsUnknown
                ? `${layer.displayName}: ${UNKNOWN_BOUNDS_TOOLTIP}`
                : `${layer.displayName} katmanına yakınlaştır`);
        const zoomDisabled = !canControl || boundsUnknown;
        const presentation = getLayerPresentation(layer);
        const menuOpen = this.state.menuLayerId === layerId;
        const index = openLayers.indexOf(layerId);
        const compareDisabled = !canControl;
        return (
            <li key={layerId} className={`activeLayerItem isExpanded${isTop ? ' isTop' : ''}`}>
                <div className="activeLayerHead">
                    <button
                        type="button"
                        className="activeLayerNameButton"
                        onClick={() => this.setExpanded(layerId)}
                        aria-expanded="true">
                        <span className="activeLayerName">{presentation.title}</span>
                        {isTop && multiple && (
                            <span className="activeTopBadge">En üstte</span>
                        )}
                    </button>
                    <div className="activeLayerHeadActions">
                        {onInfoLayer && (
                            <LayerInfoTrigger
                                layer={layer}
                                onOpen={onInfoLayer}
                                className="activeLayerButton activeLayerButton-info" />
                        )}
                        <button
                            type="button"
                            className="activeLayerButton appButton appButton-icon activeLayerButton-close"
                            onClick={() => onDisableLayer(layerId)}
                            title="Katmanı kapat"
                            aria-label={`${layer.displayName} katmanını kapat`}>
                            <Icon name="close" size={20} />
                        </button>
                    </div>
                </div>

                <LayerStatus
                    layer={layer}
                    status={status}
                    errorReason={errorReason}
                    onRetry={(layerToRetry) => onRetryLayer(layerToRetry.id)} />

                {canControl && (
                    <OpacitySlider
                        className="activeLayerOpacity"
                        layer={layer}
                        value={value}
                        onChange={onOpacityChange} />
                )}

                <div className="activeLayerActions">
                    {onCompareLayer && (
                        <button
                            type="button"
                            className="activeLayerCompare appButton appButton-primary"
                            onClick={() => onCompareLayer(layerId)}
                            disabled={compareDisabled}
                            title={canControl ? 'Günümüzle karşılaştır' : COMPARE_ERROR_REASON}
                            ref={el => {
                                if (!el) return;
                                if (canControl) el.removeAttribute('aria-description');
                                else el.setAttribute('aria-description', COMPARE_ERROR_REASON);
                            }}
                            aria-label={`${layer.displayName} katmanını günümüzle karşılaştır`}>
                            Karşılaştır
                        </button>
                    )}
                    <span className="activeLayerActionsSpacer" />
                    <button
                        type="button"
                        className="activeLayerButton appButton appButton-icon activeLayerButton-zoom"
                        onClick={() => onZoomLayer && onZoomLayer(layerId)}
                        disabled={zoomDisabled}
                        title={zoomTitle}
                        aria-label={zoomLabel}>
                        <Icon name="layerExtent" size={20} />
                    </button>
                    <div
                        className="activeLayerMenuWrap"
                        ref={el => { if (menuOpen) this.menuWrapRef = el; }}>
                        <button
                            type="button"
                            className="activeLayerButton appButton appButton-icon activeLayerButton-more"
                            onClick={() => this.toggleMenu(layerId)}
                            aria-haspopup="menu"
                            aria-expanded={menuOpen}
                            aria-label={`${layer.displayName} katmanı ek işlemleri`}
                            title="Diğer işlemler"
                            ref={el => { this.triggerRefs[layerId] = el; }}>
                            <Icon name="more" size={20} />
                        </button>
                        {menuOpen && this.renderMenu(layer, isTop, canControl, index)}
                    </div>
                </div>
            </li>
        );
    }

    renderCompact(layer, isTop) {
        const {
            layerStatuses,
            opacity,
            onBringToFront,
            onDisableLayer
        } = this.props;
        const layerId = layer.id;
        const status = getLayerStatus(layerStatuses, layerId);
        const canControl = status !== LAYER_STATUS.ERROR;
        const value = opacity[layerId] === undefined ? 100 : opacity[layerId];
        const presentation = getLayerPresentation(layer);
        const metaParts = [];
        if (!presentation.title.includes(presentation.categorySingular)) {
            metaParts.push(presentation.categorySingular);
        }
        if (canControl) metaParts.push(`%${value}`);
        return (
            <li key={layerId} className={`activeLayerItem activeLayerItem-compact${isTop ? ' isTop' : ''}`}>
                <div className="activeLayerCompactRow">
                    <button
                        type="button"
                        className="activeLayerNameButton activeLayerCompactIdentity"
                        onClick={() => this.setExpanded(layerId)}
                        aria-expanded="false">
                        <span className="activeLayerName">{presentation.title}</span>
                        <span className="activeLayerMeta">
                            {metaParts.join(' · ')}
                            {isTop && metaParts.length > 0 ? ' · ' : ''}
                            {isTop && (
                                <span className="activeTopBadge">En üstte</span>
                            )}
                        </span>
                    </button>
                    <div className="activeLayerCompactActions">
                        {!isTop && canControl && onBringToFront && (
                            <button
                                type="button"
                                className="activeLayerButton appButton appButton-icon activeLayerButton-front"
                                onClick={() => onBringToFront(layerId)}
                                title="Öne getir"
                                aria-label={`${layer.displayName} katmanını öne getir`}>
                                <Icon name="bringForward" size={20} />
                            </button>
                        )}
                        {status === LAYER_STATUS.ERROR && (
                            <span className="activeLayerCompactError" title={getLayerErrorReason(layerStatuses, layerId) || ''}>
                                <Icon name="error" size={16} />
                            </span>
                        )}
                        <button
                            type="button"
                            className="activeLayerButton appButton appButton-icon activeLayerButton-close"
                            onClick={() => onDisableLayer(layerId)}
                            title="Katmanı kapat"
                            aria-label={`${layer.displayName} katmanını kapat`}>
                            <Icon name="close" size={20} />
                        </button>
                    </div>
                </div>
            </li>
        );
    }

    render() {
        const {
            openLayers = [],
            layers = [],
            viewMode,
            onSetViewMode,
            showViewMode = Boolean(onSetViewMode)
        } = this.props;
        if (openLayers.length === 0) return null;
        const layersById = {};
        layers.forEach(layer => { layersById[layer.id] = layer; });
        const topFirst = [...openLayers].reverse();
        const topId = this.props.topVisibleLayerId && openLayers.includes(this.props.topVisibleLayerId)
            ? this.props.topVisibleLayerId
            : topFirst[0];
        const expandedId = this.state.expandedLayerId && openLayers.includes(this.state.expandedLayerId)
            ? this.state.expandedLayerId
            : topId;
        const multiple = openLayers.length > 1;

        return (
            <section
                className="activeLayers"
                aria-label="Açık katmanlar"
                ref={el => { this.sectionRef = el; }}>
                <div className="activeLayersHeader">
                    <h2 className="activeLayersTitle">Açık katmanlar ({openLayers.length})</h2>
                    {openLayers.length >= 2 && (
                        <button
                            type="button"
                            className="activeLayersCloseAll"
                            onClick={this.props.onDisableAll}>
                            Tümünü kapat
                        </button>
                    )}
                </div>
                <ul className="activeLayersList">
                    {topFirst.map(layerId => {
                        const layer = layersById[layerId];
                        if (!layer) return null;
                        const isTop = layerId === topId;
                        const expanded = layerId === expandedId;
                        return expanded
                            ? this.renderExpanded(layer, isTop, multiple)
                            : this.renderCompact(layer, isTop);
                    })}
                </ul>
                {showViewMode && viewMode !== undefined && onSetViewMode && (
                    <details className="activeLayerViewMode">
                        <summary className="activeLayerViewModeSummary">
                            <span>Görünüm</span>
                            <span className="disclosureChevron" aria-hidden="true">
                                <Icon name="chevronRight" size={16} />
                            </span>
                        </summary>
                        <div className="activeLayerViewModeBody">
                            <ViewModeSwitch
                                viewMode={viewMode}
                                hasOpenLayer={openLayers.length > 0}
                                onChange={this.handleViewModeChange} />
                        </div>
                    </details>
                )}
            </section>
        );
    }
}

export default ActiveLayers;
