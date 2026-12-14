import React from 'react';
import * as maplibregl from 'maplibre-gl';
import './MapComparison.css';
import { layers } from '../../data/layers';
import { mapboxTileUrl } from './mapbox';
import { getMapboxToken, getSourceOverrides } from '../../services/mapSourceService';
import { classifyMapError, getLayerStatus, LAYER_STATUS } from '../../services/layerService';
import { setLayerVisible } from '../../services/mapController';
import {
    clampPosition,
    clipPathForPosition,
    compareLabel,
    COMPARE_HANDLE_LABEL,
    createOverlayLayerSpec,
    createOverlayStyle,
    createRequestGuard,
    labelVisibility,
    nextComparePosition,
    resolveCompareLayerId,
    syncOverlayCamera,
    TODAY_LABEL,
    topUsableLayerId
} from '../../services/comparisonService';

// "Geçmiş ve bugün": a vertical divider with the historical layer on the left and today's
// satellite on the right. The left image is a second, transparent, non-interactive MapLibre map
// laid over the main one and clipped with CSS; see the long comment at the top of
// services/comparisonService.js for why this needs no second set of satellite tiles.
class MapComparison extends React.Component {
    constructor(props) {
        super(props);
        this.state = {
            dragging: false,
            dragPosition: probePosition(props),
            overlayError: false
        };
        this.wrapperRef = null;
        this.overlayContainer = null;
        this.overlayMap = null;
        this.appliedLayerId = null;
        this.appliedOpacity = null;
        this.pendingLayerId = null;
        this.pendingToken = null;
        this.failedLayerId = null;
        this.dragPointerId = null;
        this.lastTopId = null;
        this.previousViewMode = null;
        this.unmounted = false;
        this.requestGuard = createRequestGuard();
        this.mapboxToken = getMapboxToken();
        this.sourceOverrides = getSourceOverrides();
        this.layerById = {};
        layers.forEach(layer => { this.layerById[layer.id] = layer; });
    }

    componentDidMount() {
        this.syncComparison();
    }

    componentDidUpdate() {
        this.syncComparison();
    }

    componentWillUnmount() {
        this.unmounted = true;
        this.destroyOverlay();
    }

    // ---- state plumbing ----------------------------------------------------------------

    isActive() {
        return this.props.viewMode === 'swipe';
    }

    position() {
        const compare = this.props.compare || {};
        return clampPosition(this.state.dragging ? this.state.dragPosition : compare.position);
    }

    currentOpacity(layerId) {
        const value = this.props.opacity ? this.props.opacity[layerId] : undefined;
        return value === undefined ? 100 : value;
    }

    componentLabel() {
        const compare = this.props.compare || {};
        return compareLabel(this.layerById[compare.leftLayerId]);
    }

    syncComparison() {
        const { map, mapLoaded, viewMode } = this.props;
        if (viewMode !== 'swipe' || !map || !mapLoaded) {
            this.destroyOverlay();
            this.previousViewMode = viewMode;
            return;
        }
        this.ensureOverlay();
        this.followComparedLayer();
        this.syncOverlayLayer();
        this.hideHistoricalLayers();
        this.previousViewMode = viewMode;
    }

    // ---- the extra map ----------------------------------------------------------------

    ensureOverlay() {
        if (this.overlayMap || !this.overlayContainer) return;
        const main = this.props.map;
        if (!main) return;

        const overlay = new maplibregl.Map({
            container: this.overlayContainer,
            // No background layer and no satellite source: the canvas stays transparent and the
            // main map's satellite shows through on the clipped-away side.
            style: createOverlayStyle(),
            interactive: false,
            attributionControl: false,
            maplibreLogo: false,
            // Same tile addressing as the main map (retina tiles, WebP instead of JPEG).
            transformRequest: (url, resourceType) => (
                resourceType === 'Tile'
                    ? { url: mapboxTileUrl(url, window.devicePixelRatio >= 2) }
                    : undefined
            )
        });
        this.overlayMap = overlay;
        overlay.on('load', this.handleOverlayReady);
        overlay.on('error', this.handleOverlayError);
        const canvas = typeof overlay.getCanvas === 'function' ? overlay.getCanvas() : null;
        if (canvas) canvas.setAttribute('tabindex', '-1');

        main.on('move', this.handleMainMove);
        main.on('resize', this.handleMainResize);
        syncOverlayCamera(overlay, main);
    }

    destroyOverlay() {
        const main = this.props.map;
        if (this.overlayMap) {
            if (main && typeof main.off === 'function') {
                main.off('move', this.handleMainMove);
                main.off('resize', this.handleMainResize);
            }
            try {
                this.overlayMap.off('load', this.handleOverlayReady);
                this.overlayMap.off('error', this.handleOverlayError);
                this.overlayMap.remove();
            } catch (error) {
                // A map that is already gone cannot be removed twice.
            }
            this.overlayMap = null;
        }
        this.appliedLayerId = null;
        this.appliedOpacity = null;
        this.pendingLayerId = null;
        this.failedLayerId = null;
        // Invalidate anything that was waiting for the overlay style to load.
        this.requestGuard.begin();
    }

    handleMainMove = () => {
        if (!this.overlayMap || !this.props.map) return;
        syncOverlayCamera(this.overlayMap, this.props.map);
    }

    handleMainResize = () => {
        if (!this.overlayMap || !this.props.map) return;
        this.overlayMap.resize();
        syncOverlayCamera(this.overlayMap, this.props.map);
    }

    handleOverlayReady = () => {
        if (!this.overlayMap || this.unmounted) return;
        if (this.pendingLayerId) this.applyOverlayLayer(this.pendingLayerId, this.pendingToken);
    }

    handleOverlayError = (event) => {
        if (this.unmounted || !this.isActive()) return;
        const compare = this.props.compare || {};
        if (!event) return;
        // Errors of a source that is not ours (there is only the compared layer, but be safe).
        if (event.sourceId && event.sourceId !== compare.leftLayerId) return;
        const info = classifyMapError(event);
        // A 404 tile is normal outside the historical sheet's coverage.
        if (info.isOutOfCoverage) return;
        if (!this.state.overlayError) this.setState({ overlayError: true });
    }

    // ---- compared layer ---------------------------------------------------------------

    // While the swipe is on, the compared layer follows user choices: enabling another layer or
    // bringing one to the front switches the left image. An explicit "Karşılaştır" click keeps
    // its layer even when it is not the top one.
    followComparedLayer() {
        const { openLayers, layerStatuses, compare, onSetCompareLayers, onExit } = this.props;
        const current = compare || {};
        const topId = topUsableLayerId(openLayers, layerStatuses);
        const entered = this.previousViewMode !== 'swipe';

        if (entered) {
            // Remember today's top layer so entering the swipe does not immediately replace an
            // explicitly chosen layer.
            this.lastTopId = topId;
            if (!current.leftLayerId) {
                const next = resolveCompareLayerId({ openLayers, layerStatuses });
                if (next) onSetCompareLayers(next, null);
                else if (onExit) onExit();
            }
            return;
        }

        if (!current.leftLayerId) {
            const next = resolveCompareLayerId({ openLayers, layerStatuses });
            if (next) {
                this.lastTopId = next;
                onSetCompareLayers(next, null);
            } else if (!topId && onExit) {
                onExit();
            }
            return;
        }

        // A new layer on top (enabled by the user, or brought to the front) becomes the compared
        // one. Only a change of the top layer triggers this, so an explicitly chosen layer that
        // is not on top stays comparable.
        if (topId !== this.lastTopId) {
            this.lastTopId = topId;
            if (topId) onSetCompareLayers(topId, null);
        }
    }

    syncOverlayLayer() {
        const compare = this.props.compare || {};
        const layerId = compare.leftLayerId;
        if (!this.overlayMap) return;
        if (!layerId) {
            this.clearOverlayLayer();
            return;
        }
        if (this.appliedLayerId === layerId) {
            this.applyOverlayOpacity();
            return;
        }
        if (this.failedLayerId === layerId) {
            this.applyOverlayOpacity();
            return;
        }
        const token = this.requestGuard.begin();
        this.pendingLayerId = layerId;
        this.pendingToken = token;
        if (this.overlayMap.isStyleLoaded()) this.applyOverlayLayer(layerId, token);
    }

    applyOverlayLayer(layerId, token) {
        if (!this.overlayMap || this.unmounted) return;
        // Quick switching: only the newest request may win.
        if (layerId !== this.pendingLayerId || !this.requestGuard.isCurrent(token)) return;
        const layer = this.layerById[layerId];
        if (!layer) return;

        try {
            const opacity = this.currentOpacity(layerId);
            const spec = createOverlayLayerSpec(layer, {
                token: this.mapboxToken,
                overrides: this.sourceOverrides,
                opacity: opacity / 100
            });
            const map = this.overlayMap;
            if (map.getLayer(layerId)) map.removeLayer(layerId);
            if (map.getSource(layerId)) map.removeSource(layerId);
            map.addSource(spec.sourceId, spec.source);
            map.addLayer(spec.layer);
            this.appliedLayerId = layerId;
            this.appliedOpacity = opacity;
            this.failedLayerId = null;
            if (this.state.overlayError) this.setState({ overlayError: false });
        } catch (error) {
            this.appliedLayerId = null;
            this.appliedOpacity = null;
            this.failedLayerId = layerId;
            if (!this.state.overlayError) this.setState({ overlayError: true });
        }
    }

    clearOverlayLayer() {
        const map = this.overlayMap;
        const layerId = this.appliedLayerId;
        if (map && layerId) {
            try {
                if (map.getLayer(layerId)) map.removeLayer(layerId);
                if (map.getSource(layerId)) map.removeSource(layerId);
            } catch (error) {
                // Ignore a source that is already gone.
            }
        }
        this.appliedLayerId = null;
        this.appliedOpacity = null;
        this.pendingLayerId = null;
    }

    applyOverlayOpacity() {
        const map = this.overlayMap;
        const layerId = this.appliedLayerId;
        if (!map || !layerId) return;
        const value = this.currentOpacity(layerId);
        if (value === this.appliedOpacity) return;
        // In swipe mode the opacity slider drives the overlay copy of the layer.
        map.setPaintProperty(layerId, 'raster-opacity', Math.min(1, Math.max(0, value / 100)));
        this.appliedOpacity = value;
    }

    // In swipe mode every historical layer is hidden on the main map: the left side comes from
    // the overlay copy, the right side must be today's satellite only.
    hideHistoricalLayers() {
        const { map, openLayers, layerStatuses } = this.props;
        if (!map) return;
        (openLayers || []).forEach(layerId => {
            if (getLayerStatus(layerStatuses, layerId) === LAYER_STATUS.ERROR) return;
            setLayerVisible(map, layerId, false);
        });
    }

    handleOverlayRetry = () => {
        const compare = this.props.compare || {};
        const layerId = compare.leftLayerId;
        if (!layerId) return;
        this.failedLayerId = null;
        this.appliedLayerId = null;
        this.appliedOpacity = null;
        if (this.state.overlayError) this.setState({ overlayError: false });
        // Let the app's normal retry recreate the source and its status; the overlay then copies
        // the fresh layer. Without a retry handler, just rebuild the overlay layer.
        if (this.props.onRetryLayer) this.props.onRetryLayer(layerId);
        else this.syncOverlayLayer();
    }

    // ---- divider dragging and keyboard -------------------------------------------------

    handlePointerDown = (event) => {
        // Only the primary button / a finger / a pen draws the divider.
        if (event.pointerType === 'mouse' && event.button !== 0) return;
        // The map must not start panning under the handle.
        event.preventDefault();
        event.stopPropagation();
        const target = event.currentTarget;
        if (target.setPointerCapture && event.pointerId !== undefined) {
            try {
                target.setPointerCapture(event.pointerId);
            } catch (error) {
                // Pointer capture is a nicety; dragging still works without it.
            }
        }
        this.dragPointerId = event.pointerId;
        this.setState({ dragging: true, dragPosition: this.position() });
    }

    handlePointerMove = (event) => {
        if (!this.state.dragging) return;
        if (this.dragPointerId !== undefined && event.pointerId !== this.dragPointerId) return;
        event.preventDefault();
        const rect = this.wrapperRef ? this.wrapperRef.getBoundingClientRect() : null;
        if (!rect || rect.width <= 0) return;
        const position = clampPosition(((event.clientX - rect.left) / rect.width) * 100);
        this.setState({ dragPosition: position });
    }

    handlePointerUp = (event) => {
        if (!this.state.dragging) return;
        if (this.dragPointerId !== undefined && event.pointerId !== this.dragPointerId) return;
        const target = event.currentTarget;
        if (target.releasePointerCapture && event.pointerId !== undefined) {
            try {
                target.releasePointerCapture(event.pointerId);
            } catch (error) {
                // Already released.
            }
        }
        this.dragPointerId = undefined;
        const position = clampPosition(this.state.dragPosition);
        // Update the shared state first, then release the drag flag: both setStates are batched
        // in the same event, so the divider does not jump back for one frame.
        this.props.onPositionChange(position);
        this.setState({ dragging: false });
    }

    handleKeyDown = (event) => {
        // Escape is handled by the map's single document-level handler when this handle has focus.
        const next = nextComparePosition(this.position(), {
            key: event.key,
            shiftKey: event.shiftKey
        });
        if (next === null) return;
        event.preventDefault();
        this.props.onPositionChange(next);
    }

    // ---- rendering ---------------------------------------------------------------------

    render() {
        const { compare, layerStatuses, onExit } = this.props;
        const current = compare || {};
        const active = this.isActive();
        const position = this.position();
        const label = this.componentLabel();
        const visible = labelVisibility(position);
        const layerStatus = getLayerStatus(layerStatuses, current.leftLayerId);
        const failed = this.state.overlayError || layerStatus === LAYER_STATUS.ERROR;
        const clip = clipPathForPosition(position);

        return (
            <div
                className={`mapComparison${active ? ' isActive' : ''}${this.state.dragging ? ' isDragging' : ''}`}
                ref={el => { this.wrapperRef = el; }}>
                <div
                    className="mapCompareOverlay"
                    ref={el => { this.overlayContainer = el; }}
                    style={active ? { clipPath: clip, WebkitClipPath: clip } : undefined}
                    aria-hidden="true" />
                {active && (
                    <React.Fragment>
                        {label && visible.left && (
                            <span
                                className="compareLabel compareLabelHistory"
                                style={{
                                    left: `${position / 2}%`,
                                    maxWidth: `calc(${position}% - 20px)`
                                }}>
                                <span className="compareLabelText" title={label}>{label}</span>
                                {failed && <span className="compareLabelNote">Yüklenemedi</span>}
                                {failed && (
                                    <button
                                        type="button"
                                        className="compareRetryIcon"
                                        onClick={this.handleOverlayRetry}
                                        title="Tekrar dene"
                                        aria-label="Tekrar dene">
                                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                                            <path d="M20 11a8 8 0 0 0-14.5-4.5L4 8" />
                                            <path d="M4 4v4h4" />
                                            <path d="M4 13a8 8 0 0 0 14.5 4.5L20 16" />
                                            <path d="M20 20v-4h-4" />
                                        </svg>
                                    </button>
                                )}
                            </span>
                        )}
                        {visible.right && (
                            <span
                                className="compareLabel compareLabelToday"
                                style={{
                                    left: `${position + (100 - position) / 2}%`,
                                    maxWidth: `calc(${100 - position}% - 20px)`
                                }}>
                                {/* rightLayerId === null is today's imagery. A second historical
                                    layer on the right would be drawn as another clipped copy of
                                    the overlay map; see the note in comparisonService. */}
                                {TODAY_LABEL}
                            </span>
                        )}
                        <div className="compareLine" style={{ left: `${position}%` }} aria-hidden="true" />
                        <div
                            className="compareHandle"
                            role="slider"
                            tabIndex={0}
                            aria-label={COMPARE_HANDLE_LABEL}
                            aria-orientation="horizontal"
                            aria-valuemin={0}
                            aria-valuemax={100}
                            aria-valuenow={Math.round(position)}
                            aria-valuetext={`Yüzde ${Math.round(position)}`}
                            aria-describedby="compareKeyboardHint"
                            style={{ left: `${position}%` }}
                            onPointerDown={this.handlePointerDown}
                            onPointerMove={this.handlePointerMove}
                            onPointerUp={this.handlePointerUp}
                            onPointerCancel={this.handlePointerUp}
                            onKeyDown={this.handleKeyDown}>
                            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                                <path d="m9 7-4 5 4 5" />
                                <path d="m15 7 4 5-4 5" />
                            </svg>
                        </div>
                        <p id="compareKeyboardHint" className="compareSrOnly">
                            Karşılaştırma çizgisini sürükleyebilir veya ok tuşlarıyla taşıyabilirsiniz.
                            Karşılaştırmadan çıkmak için Escape tuşuna basın.
                        </p>
                        <button
                            type="button"
                            className="compareExit"
                            onClick={onExit}
                            aria-label="Karşılaştırmayı kapat">
                            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
                                <path d="M6 6l12 12M18 6 6 18" />
                            </svg>
                            <span>Karşılaştırmayı kapat</span>
                        </button>
                    </React.Fragment>
                )}
            </div>
        );
    }
}

function probePosition(props) {
    const compare = props && props.compare;
    return clampPosition(compare ? compare.position : 50);
}

export default MapComparison;
