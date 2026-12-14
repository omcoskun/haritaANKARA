import React from 'react';
import * as maplibregl from 'maplibre-gl';
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url';
import { MAP_CONSTANTS } from "../../Constants"
import 'maplibre-gl/dist/maplibre-gl.css';
import "./Map.css";
import { layers } from './Layers';
import { mapboxTileUrl, satelliteStyle, tileJsonUrl } from './mapbox';
import { closeInOnFirstPosition } from './geolocate';
import About from '../About/About';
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


// Layers live in two Mapbox accounts. A public token only reads tilesets of its own
// account, so a tileset of the omcoskun account is requested with that account's public
// token, supplied at build time as VITE_MAPBOX_TOKEN_OMCOSKUN; everything else keeps the
// default token (ibrahimsaricicek). If the build-time token is missing, the default token
// is used. The TileJSON that Mapbox returns already carries the same token into the tile addresses.
const OMCOSKUN_PUBLIC_TOKEN = import.meta.env.VITE_MAPBOX_TOKEN_OMCOSKUN || MAP_CONSTANTS.MAPBOX_TOKEN;
function tokenForSource(source) {
    return source.startsWith('mapbox://omcoskun.') ? OMCOSKUN_PUBLIC_TOKEN : MAP_CONSTANTS.MAPBOX_TOKEN;
}

class Map extends React.Component {
    constructor(props) {
        super(props);
        this.state = {
            mapLoaded: false,
            panelOpen: window.innerWidth >= NARROW_SCREEN,
            aboutOpen: false,
            // Ids of the layers that are on, from the bottom one to the top one.
            openLayers: [],
            opacity: {}
        };
    }

    componentDidMount() {
        map = new maplibregl.Map({
            container: this.mapContainer,
            style: satelliteStyle(MAP_CONSTANTS.MAPBOX_TOKEN),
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

        map.on('load', () => {
            layers.forEach(layer => {
                map.addSource(layer.source, {
                    "url": tileJsonUrl(layer.source, tokenForSource(layer.source)),
                    "type": "raster",
                    "tileSize": 256
                });
            });

            layers.forEach(layer => {
                map.addLayer({
                    "id": layer.id,
                    "type": "raster",
                    "source": layer.source,
                    'minzoom': layer.minzoom,
                    'maxzoom': layer.maxzoom,
                    'layout': {
                        'visibility': 'none'
                    }
                });
            }
            );

            this.setState({ mapLoaded: true });
        });
    }

    handleLayer = (layer, event) => {
        const checked = event.target.checked;
        map.setLayoutProperty(layer.id, "visibility", checked ? "visible" : "none");
        if (checked) {
            this.bringToFront(layer);
            this.zoomToLayer(layer, { stayIfInView: true });
        } else {
            this.setState(state => ({ openLayers: state.openLayers.filter(id => id !== layer.id) }));
        }
    }

    isOnTop = (layer) => this.state.openLayers[this.state.openLayers.length - 1] === layer.id;

    // Layers cover each other, so the one the user touched last goes on top.
    bringToFront = (layer) => {
        if (this.isOnTop(layer)) return;
        map.moveLayer(layer.id);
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

    handleLayerOpacityChange = (layer, event) => {
        const value = parseInt(event.target.value, 10);
        // Otherwise the slider of a covered layer would seem to do nothing.
        this.bringToFront(layer);
        map.setPaintProperty(layer.id, 'raster-opacity', value / 100);
        this.setState(state => ({ opacity: { ...state.opacity, [layer.id]: value } }));
    }

    // Right edge of the open side panel, in pixels.
    panelRight = () => {
        const panel = document.getElementById("mapSidePanel");
        return panel && this.state.panelOpen ? panel.getBoundingClientRect().right : 0;
    }

    panelCoversMap = () => this.panelRight() >= map.getContainer().clientWidth / 2;

    // Fly to the extent of a layer; with stayIfInView, only if the user is not already looking
    // at it. The extent comes from the tileset's TileJSON, which MapLibre has already loaded
    // into the source.
    zoomToLayer = (layer, { stayIfInView = false } = {}) => {
        const source = map.getSource(layer.source);
        if (!source || !source.bounds) {
            const onSourceData = (e) => {
                if (e.sourceId === layer.source && e.isSourceLoaded) {
                    map.off('sourcedata', onSourceData);
                    this.zoomToLayer(layer, { stayIfInView });
                }
            };
            map.on('sourcedata', onSourceData);
            return;
        }

        // If the layer covers the middle of the screen, the user may have gone there on purpose,
        // so stay put. A layer is hidden below its minzoom, so zoom in just enough, in place.
        const [west, south, east, north] = source.bounds;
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
            map.cameraForBounds(source.bounds, { bearing, padding: { top: 40, bottom: 60, right: 40, left: left + 40 } }) ||
            map.cameraForBounds(source.bounds, { bearing });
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
        const { mapLoaded, panelOpen, aboutOpen, openLayers, opacity } = this.state;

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

                <About open={aboutOpen} onClose={() => this.setAboutOpen(false)} />
            </div>
        )
    }
}

export default Map;