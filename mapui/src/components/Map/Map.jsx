import React from 'react';
import * as maplibregl from 'maplibre-gl';
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url';
import { MAP_CONSTANTS } from "../../Constants"
import 'maplibre-gl/dist/maplibre-gl.css';
import "./Map.css";
import { layers, LAYER_CATEGORIES } from '../../data/layers';
import { mapboxTileUrl, satelliteStyle } from './mapbox';
import { closeInOnFirstPosition } from './geolocate';
import About from '../About/About';
import LayerStatus from './LayerStatus';
import {
    createSourceSpec,
    getMapboxToken,
    getSourceOverrides,
    redactSensitiveText,
    warnUnknownOverrideIds
} from '../../services/mapSourceService';
import {
    classifyMapError,
    createLayerStatuses,
    getLayerBounds,
    getLayerErrorReason,
    getLayerStatus,
    LAYER_ERROR_REASONS,
    LAYER_STATUS,
    opacityOnEnable,
    reduceLayerStatus,
    statusAnnouncement,
    UNKNOWN_BOUNDS_TOOLTIP
} from '../../services/layerService';
import {
    cancelAllPendingZooms,
    cancelPendingZoom,
    requestPendingZoom,
    takePendingZoom
} from '../../utils/pendingZoom';
import {
    Accordion,
    AccordionItem,
    AccordionItemButton,
    AccordionItemHeading,
    AccordionItemPanel,
} from 'react-accessible-accordion';

// In a bundled app MapLibre cannot find its worker file by itself.
maplibregl.setWorkerUrl(workerUrl);

function isDev() {
    try {
        return Boolean(import.meta && import.meta.env && import.meta.env.DEV);
    } catch (error) {
        return false;
    }
}

function describeError(error) {
    if (!error) return 'bilinmeyen hata';
    const parts = [];
    if (error.status !== undefined) parts.push(`status=${error.status}`);
    if (error.message) parts.push(error.message);
    if (error.url) parts.push(error.url);
    return parts.join(' ') || String(error);
}

function warnDev(message, detail) {
    if (!isDev() || typeof console === 'undefined' || !console.warn) return;
    if (detail === undefined) {
        console.warn(message);
    } else {
        console.warn(message, redactSensitiveText(detail));
    }
}

// Mapbox's terms ask for its logo on a map that shows its tiles. Its own library added the
// logo itself; MapLibre does not.
const mapboxLogo = {
    onAdd() {
        this.container = document.createElement('div');
        this.container.className = 'maplibregl-ctrl';
        const link = document.createElement('a');
        link.className = 'mapboxLogo';
        link.href = 'https://www.mapbox.com/';
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
        link.setAttribute('aria-label', 'Mapbox logo');
        this.container.appendChild(link);
        return this.container;
    },
    onRemove() {
        this.container.remove();
    }
};

// Below this width the side panel would cover most of the map, so it starts closed.
const NARROW_SCREEN = 768;

class Map extends React.Component {
    constructor(props) {
        super(props);
        this.map = null;
        this.pendingZoom = {};
        this.layerCheckboxes = {};
        this.currentSelectionLayerId = null;
        this.unmounted = false;
        this.mapboxToken = getMapboxToken();
        this.sourceOverrides = getSourceOverrides();
        warnUnknownOverrideIds(this.sourceOverrides, layers);
        this.layerById = {};
        layers.forEach(layer => { this.layerById[layer.id] = layer; });
        this.state = {
            mapLoaded: false,
            panelOpen: window.innerWidth >= NARROW_SCREEN,
            aboutOpen: false,
            // Ids of the layers that are on, from the bottom one to the top one.
            openLayers: [],
            opacity: {},
            layerStatuses: createLayerStatuses(layers),
            boundsUnavailable: {},
            statusAnnouncement: ''
        };
    }

    componentDidMount() {
        const map = new maplibregl.Map({
            container: this.mapContainer,
            style: satelliteStyle(this.mapboxToken),
            ...MAP_CONSTANTS.START_VIEW,
            maxBounds: MAP_CONSTANTS.MAX_BOUNDS,
            // The credits sit with the other map credits in the bottom-right corner.
            attributionControl: {
                customAttribution: [
                    '<a href="https://www.linkedin.com/in/ibrahimsaricicek/" target="_blank" rel="noopener noreferrer">Harita Ankara: İbrahim Sarıçiçek</a>',
                    '<a href="https://maplibre.org/" target="_blank" rel="noopener noreferrer">MapLibre</a>'
                ]
            },
            transformRequest: (url, resourceType) =>
                resourceType === 'Tile' ? { url: mapboxTileUrl(url, window.devicePixelRatio >= 2) } : undefined
        });
        this.map = map;

        map.addControl(new maplibregl.NavigationControl({ visualizePitch: true }), 'top-right');
        // The button is a switch: while it is on, the dot and the map follow the user.
        const locateButton = new maplibregl.GeolocateControl({
            positionOptions: { enableHighAccuracy: true },
            trackUserLocation: true,
            zoomToUserAccuracy: false
        });
        closeInOnFirstPosition(map, locateButton);
        map.addControl(locateButton, 'top-right');
        // Full screen takes the side panel along with the map.
        map.addControl(new maplibregl.FullscreenControl({ container: this.appContainer }), 'top-right');
        map.addControl(new maplibregl.ScaleControl(), 'bottom-right');
        map.addControl(mapboxLogo, 'bottom-left');

        // On a narrow screen MapLibre shows the credits open until the map is first moved,
        // and there they cover the Mapbox logo. Fold them behind the (i) button from the
        // start, as Mapbox's library did.
        const openCredits = map.getContainer().querySelector('.maplibregl-ctrl-attrib.maplibregl-compact-show');
        if (openCredits) {
            openCredits.classList.remove('maplibregl-compact-show');
        }

        map.on('load', this.handleMapLoad);
        map.on('sourcedata', this.handleSourceEvent);
        map.on('error', this.handleMapError);
    }

    componentWillUnmount() {
        this.unmounted = true;
        this.pendingZoom = cancelAllPendingZooms(this.pendingZoom);
        this.layerCheckboxes = {};
        if (!this.map) return;
        this.map.off('load', this.handleMapLoad);
        this.map.off('sourcedata', this.handleSourceEvent);
        this.map.off('error', this.handleMapError);
        this.map.remove();
        this.map = null;
    }

    handleMapLoad = () => {
        if (this.unmounted) return;
        this.setState({ mapLoaded: true });
    }

    updateLayerStatus = (action, layer, callback) => {
        if (this.unmounted) return;
        this.setState(state => {
            const layerStatuses = reduceLayerStatus(state.layerStatuses, action);
            if (layerStatuses === state.layerStatuses) return null;
            const previous = getLayerStatus(state.layerStatuses, action.layerId);
            const next = getLayerStatus(layerStatuses, action.layerId);
            if (next === previous) {
                return { layerStatuses };
            }
            const reason = getLayerErrorReason(layerStatuses, action.layerId);
            return {
                layerStatuses,
                statusAnnouncement: statusAnnouncement(layer ? layer.displayName : action.layerId, next, reason)
            };
        }, callback);
    }

    setBoundsUnavailable = (layerId, unavailable) => {
        if (this.unmounted) return;
        this.setState(state => {
            const current = Boolean(state.boundsUnavailable[layerId]);
            if (current === unavailable) return null;
            const boundsUnavailable = { ...state.boundsUnavailable };
            if (unavailable) boundsUnavailable[layerId] = true;
            else delete boundsUnavailable[layerId];
            return { boundsUnavailable };
        });
    }

    isViewInLayerBounds = (layer) => {
        if (!this.map) return true;
        const bounds = getLayerBounds(layer, this.map.getSource(layer.id));
        if (!bounds) return true;
        const { lng, lat } = this.map.getCenter();
        return lng >= bounds[0] && lng <= bounds[2] && lat >= bounds[1] && lat <= bounds[3];
    }

    handleSourceEvent = (event) => {
        if (!event || !event.sourceId) return;
        const layer = this.layerById[event.sourceId];
        if (!layer) return;

        if (event.sourceDataType === 'metadata') {
            const source = this.map && this.map.getSource(layer.id);
            const bounds = getLayerBounds(layer, source);
            if (bounds) {
                this.setBoundsUnavailable(layer.id, false);
                this.resolvePendingZoom(layer, bounds);
            } else {
                // Metadata loaded without bounds: stop waiting and disable the zoom action.
                this.pendingZoom = cancelPendingZoom(this.pendingZoom, layer.id);
                this.setBoundsUnavailable(layer.id, true);
            }
        }

        // MapLibre 6 reports a 404 tile as a sourcedata event with an errored tile. That is an
        // expected missing tile outside coverage; the reducer keeps a silent counter only.
        if (event.tile && event.tile.state === 'errored') {
            this.updateLayerStatus({
                type: 'error',
                layerId: layer.id,
                isTileError: true,
                statusCode: 404,
                isOutOfCoverage: true
            }, layer);
        } else if (event.tile && event.tile.state === 'loaded') {
            this.updateLayerStatus({ type: 'tileLoaded', layerId: layer.id }, layer);
        }

        const isLoaded = event.isSourceLoaded === true || event.sourceDataType === 'idle';
        if (isLoaded) {
            this.updateLayerStatus({
                type: 'sourceLoaded',
                layerId: layer.id,
                inBounds: this.isViewInLayerBounds(layer)
            }, layer);
        }
    }

    handleMapError = (event) => {
        const sourceId = event && event.sourceId;
        const info = classifyMapError(event);
        if (!sourceId) {
            warnDev('Harita hatası', describeError(event && event.error));
            return;
        }
        if (sourceId === 'satellite') {
            warnDev('Uydu görüntüsü yüklenemedi', describeError(event && event.error));
            return;
        }
        const layer = this.layerById[sourceId];
        if (!layer) {
            warnDev('Bilinmeyen harita kaynağı hatası', `${sourceId} ${describeError(event && event.error)}`);
            return;
        }
        if (!info.isOutOfCoverage) {
            warnDev('Katman kaynağı hatası', `${layer.id} ${describeError(event && event.error)}`);
        }
        if (!info.isTileError) {
            this.pendingZoom = cancelPendingZoom(this.pendingZoom, layer.id);
        }
        this.updateLayerStatus({
            type: 'error',
            layerId: layer.id,
            isTileError: info.isTileError,
            statusCode: info.statusCode,
            isOutOfCoverage: info.isOutOfCoverage,
            reason: info.reason
        }, layer);
    }

    resolvePendingZoom = (layer, bounds) => {
        const pending = this.pendingZoom[layer.id];
        if (!pending || !this.map) return;
        const taken = takePendingZoom(this.pendingZoom, layer.id);
        this.pendingZoom = taken.pending;
        if (bounds && taken.request) {
            this.flyToLayerBounds(layer, bounds, taken.request.stayIfInView);
        }
    }

    focusLayerToggle = (layerId) => {
        const focus = () => {
            if (this.unmounted) return;
            const input = this.layerCheckboxes[layerId];
            if (input) input.focus();
        };
        if (typeof window !== 'undefined' && typeof window.requestAnimationFrame === 'function') {
            window.requestAnimationFrame(focus);
        } else {
            focus();
        }
    }

    getLayerOpacity = (layerId) => {
        const value = this.state.opacity[layerId];
        return value === undefined ? 100 : value;
    }

    // Adds the MapLibre source and layer the first time the layer is switched on. Later toggles
    // reuse them by changing visibility only, so hidden layers never request tiles or TileJSON.
    addLayerToMap = (layer, { opacity, forceRecreate = false } = {}) => {
        const map = this.map;
        if (!map) return { ok: false, reason: LAYER_ERROR_REASONS.ADD_FAILED };
        const value = opacity === undefined ? this.getLayerOpacity(layer.id) : opacity;
        const currentStatus = getLayerStatus(this.state.layerStatuses, layer.id);
        try {
            if (!forceRecreate
                && currentStatus !== LAYER_STATUS.ERROR
                && map.getLayer(layer.id)
                && map.getSource(layer.id)) {
                map.setLayoutProperty(layer.id, 'visibility', 'visible');
                map.setPaintProperty(layer.id, 'raster-opacity', value / 100);
                return { ok: true };
            }

            if (map.getLayer(layer.id)) map.removeLayer(layer.id);
            if (map.getSource(layer.id)) map.removeSource(layer.id);

            const built = createSourceSpec(layer, {
                token: this.mapboxToken,
                overrides: this.sourceOverrides
            });
            map.addSource(built.sourceId, built.spec);
            map.addLayer({
                id: layer.id,
                type: 'raster',
                source: built.sourceId,
                minzoom: layer.minzoom,
                maxzoom: layer.maxzoom,
                layout: {
                    visibility: 'visible'
                },
                paint: {
                    'raster-opacity': value / 100
                }
            });
            return { ok: true };
        } catch (error) {
            warnDev('Katman haritaya eklenemedi', `${layer.id}: ${describeError(error)}`);
            const reason = error && error.reason === 'unsupported_source'
                ? LAYER_ERROR_REASONS.UNSUPPORTED_SOURCE
                : LAYER_ERROR_REASONS.ADD_FAILED;
            return { ok: false, reason };
        }
    }

    removeLayerFromMap = (layer) => {
        if (!this.map) return;
        try {
            if (this.map.getLayer(layer.id)) this.map.removeLayer(layer.id);
            if (this.map.getSource(layer.id)) this.map.removeSource(layer.id);
        } catch (error) {
            warnDev('Katman haritadan kaldırılamadı', `${layer.id}: ${describeError(error)}`);
        }
    }

    syncLayerOrder = () => {
        if (!this.map) return;
        this.state.openLayers.forEach(id => {
            if (this.map.getLayer(id)) this.map.moveLayer(id);
        });
    }

    handleLayer = (layer, event) => {
        const checked = event.target.checked;
        if (checked) {
            const previousOpacity = this.state.opacity[layer.id];
            const nextOpacity = opacityOnEnable(previousOpacity);
            if (nextOpacity !== previousOpacity) {
                this.setState(state => ({ opacity: { ...state.opacity, [layer.id]: nextOpacity } }));
            }
            this.currentSelectionLayerId = layer.id;
            this.setBoundsUnavailable(layer.id, false);
            // A new selection replaces any earlier pending camera request.
            this.pendingZoom = cancelAllPendingZooms(this.pendingZoom);
            this.updateLayerStatus({ type: 'enable', layerId: layer.id }, layer);
            const result = this.addLayerToMap(layer, { opacity: nextOpacity });
            if (!result.ok) {
                this.updateLayerStatus({ type: 'addFailed', layerId: layer.id, reason: result.reason }, layer);
                this.setState(state => ({
                    openLayers: state.openLayers.includes(layer.id)
                        ? state.openLayers
                        : [...state.openLayers, layer.id]
                }));
                return;
            }
            this.bringToFront(layer);
            this.zoomToLayer(layer, { stayIfInView: true });
        } else {
            const status = getLayerStatus(this.state.layerStatuses, layer.id);
            this.pendingZoom = cancelPendingZoom(this.pendingZoom, layer.id);
            if (this.currentSelectionLayerId === layer.id) this.currentSelectionLayerId = null;
            if (status === LAYER_STATUS.ERROR || status === LAYER_STATUS.LOADING) {
                // Do not keep a broken or half-loaded source around; the next enable starts fresh.
                this.removeLayerFromMap(layer);
                this.setBoundsUnavailable(layer.id, false);
            } else if (this.map && this.map.getLayer(layer.id)) {
                this.map.setLayoutProperty(layer.id, "visibility", "none");
            }
            this.updateLayerStatus({ type: 'disable', layerId: layer.id }, layer);
            this.setState(state => ({ openLayers: state.openLayers.filter(id => id !== layer.id) }));
        }
    }

    isOnTop = (layer) => {
        const visibleOpen = this.state.openLayers.filter(
            id => getLayerStatus(this.state.layerStatuses, id) !== LAYER_STATUS.ERROR
        );
        return visibleOpen.length > 0 && visibleOpen[visibleOpen.length - 1] === layer.id;
    }

    // Layers cover each other, so the one the user touched last goes on top.
    bringToFront = (layer) => {
        if (this.isOnTop(layer)) return;
        if (this.map && this.map.getLayer(layer.id)) this.map.moveLayer(layer.id);
        this.setState(state => ({ openLayers: [...state.openLayers.filter(id => id !== layer.id), layer.id] }));
    }

    handleZoomClick = (layer) => {
        // On a phone the panel would hide the very thing the user asked to see.
        if (this.panelCoversMap()) {
            this.setPanelOpen(false);
        }
        this.currentSelectionLayerId = layer.id;
        this.pendingZoom = cancelAllPendingZooms(this.pendingZoom);
        this.bringToFront(layer);
        this.zoomToLayer(layer);
    }

    handleRetry = (layer) => {
        if (!this.map) return;
        this.pendingZoom = cancelAllPendingZooms(this.pendingZoom);
        this.removeLayerFromMap(layer);
        this.setBoundsUnavailable(layer.id, false);
        const opacity = this.getLayerOpacity(layer.id);
        const result = this.addLayerToMap(layer, { opacity, forceRecreate: true });
        if (!result.ok) {
            this.updateLayerStatus({ type: 'addFailed', layerId: layer.id, reason: result.reason }, layer);
            this.focusLayerToggle(layer.id);
            return;
        }
        this.syncLayerOrder();
        this.focusLayerToggle(layer.id);
        // Wait until the retry status is committed before asking for the initial zoom again.
        this.updateLayerStatus({ type: 'retry', layerId: layer.id }, layer, () => {
            if (this.unmounted) return;
            if (this.currentSelectionLayerId === layer.id && this.state.openLayers.includes(layer.id)) {
                this.zoomToLayer(layer, { stayIfInView: true });
            }
        });
    }

    handleLayerOpacityChange = (layer, event) => {
        const value = parseInt(event.target.value, 10);
        // Otherwise the slider of a covered layer would seem to do nothing.
        this.currentSelectionLayerId = layer.id;
        this.bringToFront(layer);
        if (this.map && this.map.getLayer(layer.id)) {
            this.map.setPaintProperty(layer.id, 'raster-opacity', value / 100);
        }
        this.setState(state => ({ opacity: { ...state.opacity, [layer.id]: value } }));
    }

    // Right edge of the open side panel, in pixels.
    panelRight = () => {
        const panel = document.getElementById("mapSidePanel");
        return panel && this.state.panelOpen ? panel.getBoundingClientRect().right : 0;
    }

    panelCoversMap = () => Boolean(this.map) && this.panelRight() >= this.map.getContainer().clientWidth / 2;

    // Ask MapLibre to fly to the extent of a layer. At most one pending request is kept per
    // layer; it resolves on metadata/bounds or is cancelled when the layer is closed/unmounted.
    zoomToLayer = (layer, { stayIfInView = false } = {}) => {
        if (!this.map) return;
        if (!this.state.openLayers.includes(layer.id)
            || getLayerStatus(this.state.layerStatuses, layer.id) === LAYER_STATUS.ERROR) {
            this.pendingZoom = cancelPendingZoom(this.pendingZoom, layer.id);
            return;
        }
        const source = this.map.getSource(layer.id);
        const bounds = getLayerBounds(layer, source);
        if (bounds) {
            this.pendingZoom = cancelPendingZoom(this.pendingZoom, layer.id);
            this.setBoundsUnavailable(layer.id, false);
            this.flyToLayerBounds(layer, bounds, stayIfInView);
            return;
        }
        const metadataLoaded = source
            && (typeof source.loaded === 'function' ? source.loaded() : source._loaded === true);
        if (!source || metadataLoaded) {
            this.pendingZoom = cancelPendingZoom(this.pendingZoom, layer.id);
            if (source) this.setBoundsUnavailable(layer.id, true);
            return;
        }
        this.pendingZoom = requestPendingZoom(this.pendingZoom, layer.id, { stayIfInView });
    }

    flyToLayerBounds = (layer, bounds, stayIfInView) => {
        if (!this.map) return;
        // The layer may have been switched off while its bounds were still loading.
        if (!this.state.openLayers.includes(layer.id)
            || !this.map.getLayer(layer.id)
            || getLayerStatus(this.state.layerStatuses, layer.id) === LAYER_STATUS.ERROR) return;

        // If the layer covers the middle of the screen, the user may have gone there on purpose,
        // so stay put. A layer is hidden below its minzoom, so zoom in just enough, in place.
        const [west, south, east, north] = bounds;
        const { lng, lat } = this.map.getCenter();
        if (stayIfInView && lng >= west && lng <= east && lat >= south && lat <= north) {
            if (this.map.getZoom() < layer.minzoom) {
                this.map.easeTo({ zoom: layer.minzoom + 0.1 });
            }
            return;
        }

        // Keep the layer clear of the side panel, unless the panel covers most of the screen (mobile).
        const left = this.panelCoversMap() ? 0 : this.panelRight();
        const bearing = this.map.getBearing();
        const camera =
            this.map.cameraForBounds(bounds, { bearing, padding: { top: 40, bottom: 60, right: 40, left: left + 40 } }) ||
            this.map.cameraForBounds(bounds, { bearing });
        if (!camera) return;

        this.map.flyTo({
            center: camera.center,
            // A layer is hidden below its minzoom, so never stop further out than that.
            zoom: Math.max(camera.zoom, layer.minzoom + 0.1),
            bearing,
            pitch: this.map.getPitch(),
            speed: 1.4
        });
    }

    setPanelOpen = (panelOpen) => {
        this.setState({ panelOpen });
    }

    setAboutOpen = (aboutOpen) => {
        this.setState({ aboutOpen });
    }

    render() {
        const {
            mapLoaded,
            panelOpen,
            aboutOpen,
            openLayers,
            opacity,
            layerStatuses,
            boundsUnavailable,
            statusAnnouncement
        } = this.state;

        return (
            <div className="mapApp" ref={el => this.appContainer = el}>
                <aside id="mapSidePanel" className={panelOpen ? 'sidePanel' : 'sidePanel closed'} aria-label="Katmanlar">
                    <header className="sidePanel-header">
                        <div>
                            <h1 className="sidePanel-title">Harita Ankara</h1>
                            <p className="sidePanel-subtitle">
                                Ankara'nın eski haritaları, planları ve hava fotoğrafları.{' '}
                                <button type="button" className="linkButton" onClick={() => this.setAboutOpen(true)}>Bu nedir?</button>
                            </p>
                        </div>
                        <button type="button" className="iconButton" onClick={() => this.setPanelOpen(false)} aria-label="Paneli kapat">×</button>
                    </header>

                    <div className="sidePanel-body">
                        <Accordion allowZeroExpanded>
                            {LAYER_CATEGORIES.map((item) => {
                                const groupLayers = layers.filter(layer => layer.category === item.id);
                                const openCount = groupLayers.filter(layer => openLayers.includes(layer.id)).length;
                                return (
                                    <AccordionItem key={item.id}>
                                        <AccordionItemHeading>
                                            <AccordionItemButton>
                                                {item.label}
                                                {openCount > 0 && <span className="countBadge" aria-label={`${openCount} katman açık`}>{openCount}</span>}
                                            </AccordionItemButton>
                                        </AccordionItemHeading>
                                        <AccordionItemPanel>
                                            <ul className="layerList">
                                                {groupLayers.map(layer => {
                                                    const isOpen = openLayers.includes(layer.id);
                                                    const status = getLayerStatus(layerStatuses, layer.id);
                                                    const errorReason = getLayerErrorReason(layerStatuses, layer.id);
                                                    // With a single layer on there is nothing to tell apart.
                                                    const isOnTop = openLayers.length > 1 && this.isOnTop(layer);
                                                    const value = opacity[layer.id] === undefined ? 100 : opacity[layer.id];
                                                    const hasMapLayer = Boolean(this.map && this.map.getLayer(layer.id));
                                                    const showActions = isOpen
                                                        && status !== LAYER_STATUS.ERROR
                                                        && hasMapLayer;
                                                    const boundsUnknown = Boolean(boundsUnavailable[layer.id]);
                                                    const zoomTitle = boundsUnknown ? UNKNOWN_BOUNDS_TOOLTIP : 'Katmana yakınlaştır';
                                                    return (
                                                        <li key={layer.id} className={`layerItem${isOpen ? ' active' : ''}${isOnTop ? ' onTop' : ''}`} aria-current={isOnTop || undefined}>
                                                            <div className="layerRow">
                                                                <label className="layerToggle">
                                                                    <input
                                                                        type="checkbox"
                                                                        ref={el => { this.layerCheckboxes[layer.id] = el; }}
                                                                        checked={isOpen}
                                                                        onChange={(e) => this.handleLayer(layer, e)}
                                                                        disabled={!mapLoaded} />
                                                                    <span>{layer.displayName}</span>
                                                                </label>
                                                                {showActions && (
                                                                    <button
                                                                        type="button"
                                                                        className="iconButton zoomButton"
                                                                        onClick={() => this.handleZoomClick(layer)}
                                                                        disabled={boundsUnknown}
                                                                        title={zoomTitle}
                                                                        aria-label={boundsUnknown
                                                                            ? `${layer.displayName}: ${UNKNOWN_BOUNDS_TOOLTIP}`
                                                                            : `${layer.displayName} katmanına yakınlaştır`}>
                                                                        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                                                                            <path d="M3 7V5a2 2 0 0 1 2-2h2M17 3h2a2 2 0 0 1 2 2v2M21 17v2a2 2 0 0 1-2 2h-2M7 21H5a2 2 0 0 1-2-2v-2" />
                                                                            <circle cx="11.5" cy="11.5" r="3.5" />
                                                                            <path d="m17 17-3-3" />
                                                                        </svg>
                                                                    </button>
                                                                )}
                                                            </div>
                                                            {isOpen && (
                                                                <LayerStatus
                                                                    layer={layer}
                                                                    status={status}
                                                                    errorReason={errorReason}
                                                                    onRetry={this.handleRetry} />
                                                            )}
                                                            {showActions && (
                                                                <div className="opacityRow">
                                                                    <input
                                                                        className="slider"
                                                                        type="range"
                                                                        min="0" max="100" step="1"
                                                                        value={value}
                                                                        onChange={(e) => this.handleLayerOpacityChange(layer, e)}
                                                                        aria-label={`${layer.displayName} opaklığı`} />
                                                                    <span className="opacityValue">%{value}</span>
                                                                    {value === 0 && (
                                                                        <span className="opacityInvisible">görünmez (%0)</span>
                                                                    )}
                                                                </div>
                                                            )}
                                                        </li>
                                                    );
                                                })}
                                            </ul>
                                        </AccordionItemPanel>
                                    </AccordionItem>
                                );
                            })}
                        </Accordion>
                    </div>
                </aside>

                {!panelOpen && (
                    <button type="button" className="menuButton" onClick={() => this.setPanelOpen(true)}>
                        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                            <path d="M12 3 2 8l10 5 10-5-10-5z" />
                            <path d="m2 13 10 5 10-5" />
                        </svg>
                        Katmanlar
                    </button>
                )}

                <div ref={el => this.mapContainer = el} className='mapContainer' />
                <div className="srOnly" role="status" aria-live="polite" aria-atomic="true">{statusAnnouncement}</div>

                <About open={aboutOpen} onClose={() => this.setAboutOpen(false)} />
            </div>
        )
    }
}

export default Map;
