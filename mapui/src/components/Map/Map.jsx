import React from 'react';
import * as maplibregl from 'maplibre-gl';
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url';
import { MAP_CONSTANTS } from "../../Constants"
import 'maplibre-gl/dist/maplibre-gl.css';
import "./Map.css";
import { layers } from './Layers';
import { mapboxTileUrl, satelliteStyle } from './mapbox';
import { closeInOnFirstPosition } from './geolocate';
import About from '../About/About';
import LayerStatus from './LayerStatus';
import { createSourceSpec, getMapboxToken, getSourceOverrides } from '../../services/mapSourceService';
import {
    classifyMapError,
    createLayerStatuses,
    getLayerBounds,
    getLayerStatus,
    LAYER_STATUS,
    opacityOnEnable,
    reduceLayerStatus,
    statusAnnouncement,
    TILE_FAILURE_THRESHOLD
} from '../../services/layerService';
import {
    Accordion,
    AccordionItem,
    AccordionItemButton,
    AccordionItemHeading,
    AccordionItemPanel,
} from 'react-accessible-accordion';

// In a bundled app MapLibre cannot find its worker file by itself.
maplibregl.setWorkerUrl(workerUrl);
let map;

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

let layersAccordion = [
    { type: MAP_CONSTANTS.MAP_TXT, heading: "Haritalar" },
    { type: MAP_CONSTANTS.PLAN_TXT, heading: "Planlar" },
    { type: MAP_CONSTANTS.AERIAL_TXT, heading: "Hava Fotoğrafları" }
]

// Below this width the side panel would cover most of the map, so it starts closed.
const NARROW_SCREEN = 768;

class Map extends React.Component {
    constructor(props) {
        super(props);
        this.mapboxToken = getMapboxToken();
        this.sourceOverrides = getSourceOverrides();
        this.failedLayers = new Set();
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
            statusAnnouncement: ''
        };
    }

    componentDidMount() {
        map = new maplibregl.Map({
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
        map.on('data', this.handleSourceEvent);
        map.on('error', this.handleMapError);
    }

    componentWillUnmount() {
        if (!map) return;
        map.off('load', this.handleMapLoad);
        map.off('sourcedata', this.handleSourceEvent);
        map.off('data', this.handleSourceEvent);
        map.off('error', this.handleMapError);
    }

    handleMapLoad = () => {
        this.setState({ mapLoaded: true });
    }

    updateLayerStatus = (action, layer) => {
        this.setState(state => {
            const previous = getLayerStatus(state.layerStatuses, action.layerId);
            const layerStatuses = reduceLayerStatus(state.layerStatuses, action);
            const next = getLayerStatus(layerStatuses, action.layerId);
            if (next === previous) return { layerStatuses };
            return {
                layerStatuses,
                statusAnnouncement: statusAnnouncement(layer ? layer.displayName : action.layerId, next)
            };
        });
    }

    handleSourceEvent = (event) => {
        if (!event || !event.sourceId) return;
        const layer = this.layerById[event.sourceId];
        if (!layer) return;
        // MapLibre 6 reports a 404 tile by emitting a data event with an errored tile instead of
        // an error event. That is an expected missing tile outside coverage, so mark it partial.
        if (event.tile && event.tile.state === 'errored') {
            this.updateLayerStatus({
                type: 'error',
                layerId: layer.id,
                isTileError: true,
                statusCode: 404
            }, layer);
            return;
        }
        if (event.tile && event.tile.state === 'loaded') {
            this.updateLayerStatus({ type: 'tileLoaded', layerId: layer.id }, layer);
        }
        const isLoaded = event.isSourceLoaded === true || event.sourceDataType === 'idle';
        if (!isLoaded) return;
        this.updateLayerStatus({ type: 'sourceLoaded', layerId: layer.id }, layer);
    }

    handleMapError = (event) => {
        const sourceId = event && event.sourceId;
        const layer = sourceId && this.layerById[sourceId];
        if (!layer) return;
        const info = classifyMapError(event);
        const entry = this.state.layerStatuses[layer.id];
        const failures = (entry ? entry.consecutiveFailures : 0) + 1;
        const becomesError = !info.isTileError || (info.statusCode !== 404 && failures >= TILE_FAILURE_THRESHOLD);
        if (becomesError) this.failedLayers.add(layer.id);
        this.updateLayerStatus({
            type: 'error',
            layerId: layer.id,
            isTileError: info.isTileError,
            statusCode: info.statusCode
        }, layer);
    }

    getLayerOpacity = (layerId) => {
        const value = this.state.opacity[layerId];
        return value === undefined ? 100 : value;
    }

    // Adds the MapLibre source and layer the first time the layer is switched on. Later toggles
    // reuse them by changing visibility only, so hidden layers never request tiles or TileJSON.
    addLayerToMap = (layer, { opacity, forceRecreate = false } = {}) => {
        if (!map) return false;
        const sourceId = layer.id;
        const value = opacity === undefined ? this.getLayerOpacity(layer.id) : opacity;
        try {
            if (!forceRecreate && map.getLayer(layer.id) && map.getSource(sourceId) && !this.failedLayers.has(layer.id)) {
                map.setLayoutProperty(layer.id, 'visibility', 'visible');
                map.setPaintProperty(layer.id, 'raster-opacity', value / 100);
                return true;
            }

            if (map.getLayer(layer.id)) map.removeLayer(layer.id);
            if (map.getSource(sourceId)) map.removeSource(sourceId);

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
            this.failedLayers.delete(layer.id);
            return true;
        } catch (error) {
            return false;
        }
    }

    removeLayerFromMap = (layer) => {
        if (!map) return;
        try {
            if (map.getLayer(layer.id)) map.removeLayer(layer.id);
            if (map.getSource(layer.id)) map.removeSource(layer.id);
        } catch (error) {
            // Cleanup should never stop the rest of the map from working.
        }
    }

    syncLayerOrder = () => {
        if (!map) return;
        this.state.openLayers.forEach(id => {
            if (map.getLayer(id)) map.moveLayer(id);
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
            this.updateLayerStatus({ type: 'enable', layerId: layer.id }, layer);
            const added = this.addLayerToMap(layer, { opacity: nextOpacity });
            if (!added) {
                this.failedLayers.add(layer.id);
                this.updateLayerStatus({ type: 'addFailed', layerId: layer.id }, layer);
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
            if (map && map.getLayer(layer.id)) {
                map.setLayoutProperty(layer.id, "visibility", "none");
            }
            this.updateLayerStatus({ type: 'disable', layerId: layer.id }, layer);
            this.setState(state => ({ openLayers: state.openLayers.filter(id => id !== layer.id) }));
        }
    }

    isOnTop = (layer) => this.state.openLayers[this.state.openLayers.length - 1] === layer.id;

    // Layers cover each other, so the one the user touched last goes on top.
    bringToFront = (layer) => {
        if (this.isOnTop(layer)) return;
        if (map && map.getLayer(layer.id)) map.moveLayer(layer.id);
        this.setState(state => ({ openLayers: [...state.openLayers.filter(id => id !== layer.id), layer.id] }));
    }

    handleZoomClick = (layer) => {
        // On a phone the panel would hide the very thing the user asked to see.
        if (this.panelCoversMap()) {
            this.setPanelOpen(false);
        }
        this.bringToFront(layer);
        this.zoomToLayer(layer);
    }

    handleRetry = (layer) => {
        if (!map) return;
        this.failedLayers.delete(layer.id);
        this.removeLayerFromMap(layer);
        this.updateLayerStatus({ type: 'retry', layerId: layer.id }, layer);
        const opacity = this.getLayerOpacity(layer.id);
        const added = this.addLayerToMap(layer, { opacity, forceRecreate: true });
        if (!added) {
            this.failedLayers.add(layer.id);
            this.updateLayerStatus({ type: 'addFailed', layerId: layer.id }, layer);
            return;
        }
        this.syncLayerOrder();
    }

    handleLayerOpacityChange = (layer, event) => {
        const value = parseInt(event.target.value, 10);
        // Otherwise the slider of a covered layer would seem to do nothing.
        this.bringToFront(layer);
        if (map && map.getLayer(layer.id)) {
            map.setPaintProperty(layer.id, 'raster-opacity', value / 100);
        }
        this.setState(state => ({ opacity: { ...state.opacity, [layer.id]: value } }));
    }

    // Right edge of the open side panel, in pixels.
    panelRight = () => {
        const panel = document.getElementById("mapSidePanel");
        return panel && this.state.panelOpen ? panel.getBoundingClientRect().right : 0;
    }

    panelCoversMap = () => this.panelRight() >= map.getContainer().clientWidth / 2;

    // Fly to the extent of a layer; with stayIfInView, only if the user is not already looking
    // at it. Catalog bounds are used when present; otherwise we wait for the TileJSON bounds
    // MapLibre puts on the raster source, and stop waiting if the source fails.
    zoomToLayer = (layer, { stayIfInView = false } = {}) => {
        const sourceId = layer.id;
        const source = map && map.getSource(sourceId);
        const bounds = getLayerBounds(layer, source);
        if (!bounds) {
            if (!source || getLayerStatus(this.state.layerStatuses, layer.id) === LAYER_STATUS.ERROR) return;

            const cleanup = () => {
                map.off('sourcedata', handleSourceData);
                map.off('error', onError);
            };
            const handleSourceData = (e) => {
                if (e.sourceId !== sourceId || !e.isSourceLoaded) return;
                cleanup();
                this.zoomToLayer(layer, { stayIfInView });
            };
            const onError = (e) => {
                if (e.sourceId === sourceId) cleanup();
            };
            map.on('sourcedata', handleSourceData);
            map.on('error', onError);
            return;
        }

        // If the layer covers the middle of the screen, the user may have gone there on purpose,
        // so stay put. A layer is hidden below its minzoom, so zoom in just enough, in place.
        const [west, south, east, north] = bounds;
        const { lng, lat } = map.getCenter();
        if (stayIfInView && lng >= west && lng <= east && lat >= south && lat <= north) {
            if (map.getZoom() < layer.minzoom) {
                map.easeTo({ zoom: layer.minzoom + 0.1 });
            }
            return;
        }

        // Keep the layer clear of the side panel, unless the panel covers most of the screen (mobile).
        const left = this.panelCoversMap() ? 0 : this.panelRight();
        const bearing = map.getBearing();
        const camera =
            map.cameraForBounds(bounds, { bearing, padding: { top: 40, bottom: 60, right: 40, left: left + 40 } }) ||
            map.cameraForBounds(bounds, { bearing });
        if (!camera) return;

        map.flyTo({
            center: camera.center,
            // A layer is hidden below its minzoom, so never stop further out than that.
            zoom: Math.max(camera.zoom, layer.minzoom + 0.1),
            bearing,
            pitch: map.getPitch(),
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
        const { mapLoaded, panelOpen, aboutOpen, openLayers, opacity, layerStatuses, statusAnnouncement } = this.state;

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
                            {layersAccordion.map((item) => {
                                const groupLayers = layers.filter(layer => layer.type === item.type);
                                const openCount = groupLayers.filter(layer => openLayers.includes(layer.id)).length;
                                return (
                                    <AccordionItem key={item.type}>
                                        <AccordionItemHeading>
                                            <AccordionItemButton>
                                                {item.heading}
                                                {openCount > 0 && <span className="countBadge" aria-label={`${openCount} katman açık`}>{openCount}</span>}
                                            </AccordionItemButton>
                                        </AccordionItemHeading>
                                        <AccordionItemPanel>
                                            <ul className="layerList">
                                                {groupLayers.map(layer => {
                                                    const isOpen = openLayers.includes(layer.id);
                                                    // With a single layer on there is nothing to tell apart.
                                                    const isOnTop = openLayers.length > 1 && this.isOnTop(layer);
                                                    const value = opacity[layer.id] === undefined ? 100 : opacity[layer.id];
                                                    const status = getLayerStatus(layerStatuses, layer.id);
                                                    return (
                                                        <li key={layer.id} className={`layerItem${isOpen ? ' active' : ''}${isOnTop ? ' onTop' : ''}`} aria-current={isOnTop || undefined}>
                                                            <div className="layerRow">
                                                                <label className="layerToggle">
                                                                    <input
                                                                        type="checkbox"
                                                                        checked={isOpen}
                                                                        onChange={(e) => this.handleLayer(layer, e)}
                                                                        disabled={!mapLoaded} />
                                                                    <span>{layer.displayName}</span>
                                                                </label>
                                                                {isOpen && (
                                                                    <button
                                                                        type="button"
                                                                        className="iconButton zoomButton"
                                                                        onClick={() => this.handleZoomClick(layer)}
                                                                        title="Katmana yakınlaştır"
                                                                        aria-label={`${layer.displayName} katmanına yakınlaştır`}>
                                                                        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                                                                            <path d="M3 7V5a2 2 0 0 1 2-2h2M17 3h2a2 2 0 0 1 2 2v2M21 17v2a2 2 0 0 1-2 2h-2M7 21H5a2 2 0 0 1-2-2v-2" />
                                                                            <circle cx="11.5" cy="11.5" r="3.5" />
                                                                            <path d="m17 17-3-3" />
                                                                        </svg>
                                                                    </button>
                                                                )}
                                                            </div>
                                                            {isOpen && (
                                                                <LayerStatus layer={layer} status={status} onRetry={this.handleRetry} />
                                                            )}
                                                            {isOpen && (
                                                                <div className="opacityRow">
                                                                    <input
                                                                        className="slider"
                                                                        type="range"
                                                                        min="0" max="100" step="1"
                                                                        value={value}
                                                                        onChange={(e) => this.handleLayerOpacityChange(layer, e)}
                                                                        aria-label={`${layer.displayName} opaklığı`} />
                                                                    <span className="opacityValue">%{value}</span>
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
