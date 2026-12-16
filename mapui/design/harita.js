// Map adapter for the "Pafta" prototype.
// One main map (satellite + today's labels) and, only while comparing, a second transparent
// map on top that holds the historical sheets and is clipped by CSS at the divider.
//
// A position in time shows one sheet, or the sheets of one year together (grup.js decides).
// They are drawn in two steps so that a fast drag on the time ruler never waits for the
// network:
//   1. on (preview)  - a small picture of each whole sheet (stitched once from a few low-zoom
//                      tiles and kept in memory) and the sheets' outlines appear at once,
//                      wherever the camera is;
//   2. commit        - the full-resolution tiles are requested and drawn over the pictures.
import * as maplibregl from 'maplibre-gl';
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url';
import 'maplibre-gl/dist/maplibre-gl.css';

import { MAP_CONSTANTS } from '../src/Constants';
import { satelliteStyle, tileJsonUrl, mapboxTileUrl } from '../src/components/Map/mapbox';
import { getMapboxToken, tokenForSource } from '../src/services/mapSourceService';
import { ensureLabels, removeLabels } from '../src/services/labelsService';
import { TURKISH_MAP_LOCALE } from '../src/utils/maplibreLocale';
import { coveredShare, unionBounds } from './grup.js';

maplibregl.setWorkerUrl(workerUrl);

const FRAME_SOURCE = 'sade-cerceve';
const FRAME_CASING = 'sade-cerceve-kasa';
const FRAME_LINE = 'sade-cerceve-cizgi';
const FADE_MS = 260;
const KIREMIT = '#B4391F';
const KAGIT = '#F4EEE1';

const retina = () => window.devicePixelRatio >= 1.5;

// ---- geometry helpers -------------------------------------------------------------------

export function boundsArea(b) {
    return Math.max(0, b[2] - b[0]) * Math.max(0, b[3] - b[1]);
}

export function intersect(a, b) {
    const w = Math.max(a[0], b[0]);
    const s = Math.max(a[1], b[1]);
    const e = Math.min(a[2], b[2]);
    const n = Math.min(a[3], b[3]);
    return e > w && n > s ? [w, s, e, n] : null;
}

function boundsPolygon(b) {
    const [w, s, e, n] = b;
    return {
        type: 'Feature',
        properties: {},
        geometry: { type: 'Polygon', coordinates: [[[w, s], [e, s], [e, n], [w, n], [w, s]]] }
    };
}

const EMPTY = { type: 'FeatureCollection', features: [] };

// ---- TileJSON (fetched once per sheet, never logged: the address carries the token) -----

const tileJsonCache = new Map();
const failOnce = new Set();

export function simulateFailure(layerId) {
    failOnce.add(layerId);
    tileJsonCache.delete(layerId);
}

function loadTileJson(layer) {
    if (failOnce.has(layer.id)) {
        return Promise.reject(new Error('simulated'));
    }
    if (!tileJsonCache.has(layer.id)) {
        const request = fetch(tileJsonUrl(layer.source, tokenForSource(layer.source)))
            .then(response => {
                if (!response.ok) throw new Error(`tilejson ${response.status}`);
                return response.json();
            })
            .then(json => {
                if (!json || !Array.isArray(json.tiles) || json.tiles.length === 0) throw new Error('tilejson empty');
                return {
                    tiles: json.tiles,
                    minzoom: Number.isFinite(json.minzoom) ? json.minzoom : 0,
                    maxzoom: Number.isFinite(json.maxzoom) ? json.maxzoom : 22,
                    bounds: Array.isArray(json.bounds) && json.bounds.length === 4 ? json.bounds : layer.bounds
                };
            })
            .catch(error => {
                tileJsonCache.delete(layer.id);
                throw new Error(error && error.message ? String(error.message).slice(0, 24) : 'tilejson');
            });
        tileJsonCache.set(layer.id, request);
    }
    return tileJsonCache.get(layer.id);
}

// "…/{z}/{x}/{y}.jpg?access_token=…" -> WebP (keeps the transparent surround), 1x or 2x.
function tileTemplate(template, hiDpi) {
    return template.replace(/\/\{z\}\/\{x\}\/\{y\}(?:@2x)?\.\w+/, `/{z}/{x}/{y}${hiDpi ? '@2x' : ''}.webp`);
}

// ---- thumbnails: one small picture per sheet ------------------------------------------------
//
// In production these should be files made at build time. The prototype stitches them in the
// browser from at most four low-zoom tiles per sheet.

const TILE = 256;
const lonToX = (lon, z) => ((lon + 180) / 360) * 2 ** z;
const latToY = (lat, z) => {
    const r = (lat * Math.PI) / 180;
    return ((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * 2 ** z;
};
const xToLon = (x, z) => (x / 2 ** z) * 360 - 180;
const yToLat = (y, z) => (Math.atan(Math.sinh(Math.PI * (1 - (2 * y) / 2 ** z))) * 180) / Math.PI;

// The deepest zoom at which the sheet still fits in a 2 x 2 block of tiles.
function thumbGrid(bounds, tj) {
    const [w, s, e, n] = bounds;
    for (let z = Math.min(tj.maxzoom, 18); z >= tj.minzoom; z--) {
        const x0 = Math.floor(lonToX(w, z));
        const x1 = Math.floor(lonToX(e, z) - 1e-9);
        const y0 = Math.floor(latToY(n, z));
        const y1 = Math.floor(latToY(s, z) - 1e-9);
        if ((x1 - x0 + 1) * (y1 - y0 + 1) <= 4 && x1 - x0 < 2 && y1 - y0 < 2) return { z, x0, x1, y0, y1 };
    }
    return null;
}

const thumbCache = new Map(); // layer id -> Promise<thumb | null>
const thumbReady = new Map(); // layer id -> { canvas, coordinates }

function loadThumb(layer) {
    if (!layer || !layer.bounds) return Promise.resolve(null);
    if (thumbCache.has(layer.id)) return thumbCache.get(layer.id);
    const job = loadTileJson(layer)
        .then(async tj => {
            const grid = thumbGrid(layer.bounds, tj);
            if (!grid) return null;
            const { z, x0, x1, y0, y1 } = grid;
            const template = tileTemplate(tj.tiles[0], false);
            const jobs = [];
            for (let x = x0; x <= x1; x++) {
                for (let y = y0; y <= y1; y++) {
                    const address = template.replace('{z}', z).replace('{x}', x).replace('{y}', y);
                    jobs.push(fetch(address)
                        .then(response => (response.ok ? response.blob() : null))
                        .then(blob => (blob ? createImageBitmap(blob) : null))
                        .then(bitmap => ({ x, y, bitmap }))
                        .catch(() => ({ x, y, bitmap: null })));
                }
            }
            const tiles = await Promise.all(jobs);
            if (!tiles.some(tile => tile.bitmap)) return null;
            // Crop the stitched block to the sheet, on whole pixels.
            const [w, s, e, n] = layer.bounds;
            const left = Math.floor((lonToX(w, z) - x0) * TILE);
            const right = Math.ceil((lonToX(e, z) - x0) * TILE);
            const top = Math.floor((latToY(n, z) - y0) * TILE);
            const bottom = Math.ceil((latToY(s, z) - y0) * TILE);
            const canvas = document.createElement('canvas');
            canvas.width = Math.max(1, right - left);
            canvas.height = Math.max(1, bottom - top);
            const context = canvas.getContext('2d');
            tiles.forEach(tile => {
                if (!tile.bitmap) return;
                context.drawImage(tile.bitmap, (tile.x - x0) * TILE - left, (tile.y - y0) * TILE - top, TILE, TILE);
                if (tile.bitmap.close) tile.bitmap.close();
            });
            const west = xToLon(x0 + left / TILE, z);
            const east = xToLon(x0 + right / TILE, z);
            const north = yToLat(y0 + top / TILE, z);
            const south = yToLat(y0 + bottom / TILE, z);
            const thumb = { canvas, coordinates: [[west, north], [east, north], [east, south], [west, south]] };
            thumbReady.set(layer.id, thumb);
            return thumb;
        })
        .catch(() => {
            thumbCache.delete(layer.id);
            return null;
        });
    thumbCache.set(layer.id, job);
    return job;
}

// Fetches the thumbnails a few at a time, in the given order.
function prefetchThumbs(layers) {
    const queue = layers.filter(layer => layer && !thumbCache.has(layer.id));
    const next = () => {
        const layer = queue.shift();
        if (!layer) return Promise.resolve();
        return loadThumb(layer).then(next);
    };
    return Promise.all([next(), next(), next(), next()]);
}

// ---- one stack of historical rasters on one map ------------------------------------------
//
// A stack holds the sheets of one position in time: usually one, several when a year is shown
// together. They are kept in drawing order, lowest first.

const sameSheets = (a, b) => a.length === b.length && a.every((layer, index) => layer.id === b[index].id);

class Yigin {
    constructor(map, { onStatus }) {
        this.map = map;
        this.onStatus = onStatus || (() => {});
        this.opacity = 1;
        this.enabled = true;
        this.current = []; // sheets shown (preview and/or full), lowest first
        this.full = new Map(); // layer id -> state of its full-resolution raster in the style
        this.previews = new Set(); // layer ids with a preview raster in the style
        this.token = 0;
        this.fadeMs = FADE_MS;

        map.addSource(FRAME_SOURCE, { type: 'geojson', data: EMPTY });
        map.addLayer({
            id: FRAME_CASING,
            type: 'line',
            source: FRAME_SOURCE,
            paint: { 'line-color': KAGIT, 'line-width': 4, 'line-opacity': 0, 'line-opacity-transition': { duration: 300 } }
        });
        map.addLayer({
            id: FRAME_LINE,
            type: 'line',
            source: FRAME_SOURCE,
            paint: { 'line-color': KIREMIT, 'line-width': 1.75, 'line-opacity': 0, 'line-opacity-transition': { duration: 300 } }
        });

        map.on('error', event => {
            const entry = this.entryOf(event && event.sourceId);
            if (!entry) return;
            const status = event.error && event.error.status;
            if (status === 404) return; // an empty corner of the sheet, not a failure
            entry.errors += 1;
        });
        map.on('data', event => {
            const entry = this.entryOf(event.sourceId);
            if (!entry) return;
            if (event.tile) entry.loads += 1;
            this.checkLoaded();
        });
        map.on('idle', () => this.checkLoaded());
    }

    entryOf(sourceId) {
        if (typeof sourceId !== 'string' || !sourceId.startsWith('f:')) return null;
        return this.full.get(sourceId.slice(2)) || null;
    }

    rasterPaint(opacity) {
        return {
            'raster-opacity': opacity,
            'raster-opacity-transition': { duration: this.fadeMs, delay: 0 },
            'raster-fade-duration': this.fadeMs ? 180 : 0,
            'raster-resampling': 'linear'
        };
    }

    has(id) {
        return Boolean(this.map.getLayer(id));
    }

    setPaint(id, opacity) {
        if (this.has(id)) this.map.setPaintProperty(id, 'raster-opacity', opacity);
    }

    // The small picture of a sheet, as a layer under the frame. Only the current sheets (and
    // the ones fading away) are in the style at any time.
    addPreview(layer, opacity) {
        const thumb = thumbReady.get(layer.id);
        if (!thumb) return false;
        const id = `p:${layer.id}`;
        if (!this.map.getSource(id)) {
            this.map.addSource(id, { type: 'canvas', canvas: thumb.canvas, coordinates: thumb.coordinates, animate: false });
        }
        if (!this.has(id)) {
            this.map.addLayer({
                id,
                type: 'raster',
                source: id,
                paint: {
                    'raster-opacity': opacity,
                    'raster-opacity-transition': { duration: this.fadeMs, delay: 0 },
                    'raster-fade-duration': 0,
                    'raster-resampling': 'linear'
                }
            }, FRAME_CASING);
        } else {
            this.setPaint(id, opacity);
        }
        this.previews.add(layer.id);
        return true;
    }

    dropPreview(layerId) {
        const id = `p:${layerId}`;
        if (this.has(id)) this.map.removeLayer(id);
        if (this.map.getSource(id)) this.map.removeSource(id);
        this.previews.delete(layerId);
    }

    dropFull(layerId) {
        const id = `f:${layerId}`;
        if (this.has(id)) this.map.removeLayer(id);
        if (this.map.getSource(id)) this.map.removeSource(id);
    }

    previewWanted(layer) {
        if (!this.enabled || !this.current.some(sheet => sheet.id === layer.id)) return false;
        const entry = this.full.get(layer.id);
        return !(entry && entry.loaded && !entry.failed);
    }

    // The pile on the map follows the pile in `current`: for each sheet its small picture, then
    // its sharp tiles, the lowest sheet first. Sheets that are fading away end up underneath.
    arrange() {
        this.current.forEach(layer => {
            [`p:${layer.id}`, `f:${layer.id}`].forEach(id => {
                if (this.has(id)) this.map.moveLayer(id, FRAME_CASING);
            });
        });
    }

    // Step 1: instant. Puts the small pictures of the sheets on the map and clears the rest.
    show(sheets) {
        this.token += 1;
        this.current = sheets;
        if (!this.enabled) return;
        const wanted = new Set(sheets.map(layer => layer.id));
        this.previews.forEach(id => {
            if (!wanted.has(id)) this.dropPreview(id);
        });
        this.full.forEach((entry, id) => {
            if (wanted.has(id)) {
                this.setPaint(`f:${id}`, this.opacity);
                return;
            }
            this.full.delete(id);
            this.setPaint(`f:${id}`, 0);
            window.setTimeout(() => {
                if (!this.full.has(id)) this.dropFull(id);
            }, this.fadeMs + 80);
        });
        sheets.forEach(layer => {
            if (!this.previewWanted(layer) || this.addPreview(layer, this.opacity)) return;
            // Not fetched yet: it joins as soon as it arrives, if it is still wanted.
            loadThumb(layer).then(() => {
                if (this.previewWanted(layer) && this.addPreview(layer, this.opacity)) this.arrange();
            });
        });
        this.arrange();
        if (!sheets.length) this.onStatus({ loading: false, error: false, failed: 0 });
    }

    // Step 2: full resolution, for every sheet of the pile that does not have it yet.
    async commit(sheets) {
        if (!this.enabled || !sheets.length) return;
        if (!sameSheets(this.current, sheets)) this.show(sheets);
        const missing = sheets.filter(layer => !this.full.has(layer.id));
        if (!missing.length) {
            this.checkLoaded(true);
            return;
        }
        const token = this.token;
        this.onStatus({ loading: true, error: false, failed: 0 });
        await Promise.all(missing.map(async layer => {
            let tj = null;
            try {
                tj = await loadTileJson(layer);
            } catch (error) {
                tj = null;
            }
            if (token !== this.token || !this.enabled) return;
            if (!tj) {
                this.full.set(layer.id, { loaded: true, failed: true, errors: 0, loads: 0 });
                return;
            }
            const id = `f:${layer.id}`;
            if (!this.map.getSource(id)) {
                this.map.addSource(id, {
                    type: 'raster',
                    tiles: tj.tiles.map(tile => tileTemplate(tile, retina())),
                    tileSize: 256,
                    minzoom: tj.minzoom,
                    maxzoom: tj.maxzoom,
                    bounds: tj.bounds
                });
            }
            if (!this.has(id)) {
                this.map.addLayer({ id, type: 'raster', source: id, paint: this.rasterPaint(0) }, FRAME_CASING);
            }
            this.full.set(layer.id, { loaded: false, failed: false, errors: 0, loads: 0 });
            // Next frame, so the opacity transition has a starting value to move from.
            requestAnimationFrame(() => {
                if (this.full.has(layer.id)) this.setPaint(id, this.opacity);
            });
        }));
        if (token !== this.token || !this.enabled) return;
        this.arrange();
        this.checkLoaded(true);
    }

    checkLoaded(force = false) {
        let changed = force;
        this.full.forEach((entry, key) => {
            if (entry.loaded) return;
            const id = `f:${key}`;
            if (!this.map.getSource(id)) return;
            let loaded = false;
            try {
                loaded = this.map.isSourceLoaded(id);
            } catch (error) {
                loaded = false;
            }
            if (!loaded) return;
            entry.loaded = true;
            entry.failed = entry.errors > 0 && entry.loads === 0;
            changed = true;
            if (entry.failed) return;
            // The sharp sheet is in: let go of the soft copy underneath.
            window.setTimeout(() => {
                const now = this.full.get(key);
                if (now && now.loaded && !now.failed) this.dropPreview(key);
            }, this.fadeMs + 160);
        });
        if (changed) this.report();
    }

    // One status for the whole pile: still loading while any sheet is, failed if any sheet did.
    report() {
        if (!this.current.length) return;
        let pending = 0;
        let failed = 0;
        this.current.forEach(layer => {
            const entry = this.full.get(layer.id);
            if (!entry || !entry.loaded) pending += 1;
            else if (entry.failed) failed += 1;
        });
        this.onStatus({ loading: pending > 0, error: failed > 0, failed });
    }

    // Ask again for the sheets that failed; the ones that arrived stay as they are.
    retry() {
        const sheets = this.current;
        sheets.forEach(layer => {
            const entry = this.full.get(layer.id);
            if (entry && !entry.failed) return;
            failOnce.delete(layer.id);
            this.dropFull(layer.id);
            this.full.delete(layer.id);
        });
        this.commit(sheets);
    }

    setOpacity(value) {
        this.opacity = value;
        if (!this.enabled || !this.current.length) return;
        // While the opacity slider moves, follow it without a fade.
        const touched = [];
        this.current.forEach(layer => {
            const entry = this.full.get(layer.id);
            const full = `f:${layer.id}`;
            const preview = `p:${layer.id}`;
            [full, preview].forEach(id => {
                if (!this.has(id)) return;
                this.map.setPaintProperty(id, 'raster-opacity-transition', { duration: 0, delay: 0 });
                touched.push(id);
            });
            if (entry) this.setPaint(full, value);
            if (!entry || !entry.loaded) this.setPaint(preview, value);
        });
        window.clearTimeout(this.opacityTimer);
        this.opacityTimer = window.setTimeout(() => {
            touched.forEach(id => {
                if (this.has(id)) this.map.setPaintProperty(id, 'raster-opacity-transition', { duration: this.fadeMs, delay: 0 });
            });
        }, 200);
    }

    setEnabled(enabled) {
        if (this.enabled === enabled) return;
        this.enabled = enabled;
        if (enabled) return;
        this.token += 1;
        this.previews.forEach(id => this.dropPreview(id));
        this.full.forEach((entry, id) => {
            this.full.delete(id);
            this.setPaint(`f:${id}`, 0);
            window.setTimeout(() => {
                if (!this.full.has(id)) this.dropFull(id);
            }, this.fadeMs + 80);
        });
        this.frame([]);
    }

    // The outline of every sheet of the pile.
    frame(sheets, { hold = false } = {}) {
        const source = this.map.getSource(FRAME_SOURCE);
        if (!source) return;
        window.clearTimeout(this.frameTimer);
        const boxes = sheets.filter(layer => layer.bounds);
        if (!boxes.length || !this.enabled) {
            this.map.setPaintProperty(FRAME_CASING, 'line-opacity', 0);
            this.map.setPaintProperty(FRAME_LINE, 'line-opacity', 0);
            return;
        }
        source.setData({ type: 'FeatureCollection', features: boxes.map(layer => boundsPolygon(layer.bounds)) });
        this.map.setPaintProperty(FRAME_CASING, 'line-opacity', 0.9);
        this.map.setPaintProperty(FRAME_LINE, 'line-opacity', 1);
        if (!hold) {
            this.frameTimer = window.setTimeout(() => {
                this.map.setPaintProperty(FRAME_CASING, 'line-opacity', 0);
                this.map.setPaintProperty(FRAME_LINE, 'line-opacity', 0);
            }, 1800);
        }
    }
}

// ---- the adapter ----------------------------------------------------------------------------
//
// Wherever a sheet is expected, one sheet, a list of sheets (lowest first) or nothing may be
// given: a year shown together is a list.

const asList = value => (!value ? [] : Array.isArray(value) ? value : [value]);
const RING = 44;

export function createHarita({ container, overlayContainer, view, reducedMotion, onStatus, onMove }) {
    const token = getMapboxToken();
    const start = view || {
        center: MAP_CONSTANTS.START_VIEW.center,
        zoom: container.clientWidth < 640 ? 11.4 : MAP_CONSTANTS.START_VIEW.zoom
    };

    const transformRequest = (url, resourceType) => {
        // Only the satellite base goes through here; the sheets' addresses are final already.
        if (resourceType === 'Tile' && url.indexOf('mapbox.satellite') !== -1) {
            return { url: mapboxTileUrl(url, retina()) };
        }
        return undefined;
    };

    const common = {
        center: start.center,
        zoom: start.zoom,
        pitch: 0,
        bearing: 0,
        maxBounds: [
            [MAP_CONSTANTS.MAX_BOUNDS[0], MAP_CONSTANTS.MAX_BOUNDS[1]],
            [MAP_CONSTANTS.MAX_BOUNDS[2], MAP_CONSTANTS.MAX_BOUNDS[3]]
        ],
        attributionControl: false,
        dragRotate: false,
        pitchWithRotate: false,
        touchPitch: false,
        locale: TURKISH_MAP_LOCALE,
        fadeDuration: reducedMotion ? 0 : 200,
        transformRequest
    };

    const map = new maplibregl.Map({ container, style: satelliteStyle(token), ...common });
    map.touchZoomRotate.disableRotation();
    map.keyboard.disableRotation();

    let overlay = null;
    let overlayReady = null;
    let mainStack = null;
    let overlayStack = null;
    let current = [];
    let compare = false;
    let labels = false;
    let places = [];
    let opacity = 1;
    let ringed = []; // sheets that get a ring while they are too small to see
    const rings = []; // the ring markers, reused
    let pin = null;
    let me = null;
    let programmatic = false;
    let lastStatus = { loading: false, error: false, failed: 0 };
    // Parts of the map hidden under an open card or the drawer (in pixels from each edge).
    let insets = { top: 0, right: 0, bottom: 0, left: 0 };

    const status = next => {
        lastStatus = next;
        if (onStatus) onStatus(next);
    };

    const ready = new Promise(resolve => {
        map.once('load', () => {
            mainStack = new Yigin(map, { onStatus: s => { if (!compare) status(s); } });
            if (reducedMotion) mainStack.fadeMs = 0;
            resolve();
        });
    });

    map.on('moveend', () => {
        if (onMove) onMove({ programmatic });
        programmatic = false;
    });
    map.on('move', () => {
        if (overlay) {
            overlay.jumpTo({ center: map.getCenter(), zoom: map.getZoom(), bearing: 0, pitch: 0 });
        }
        placeRings();
    });

    const activeStack = () => (compare ? overlayStack : mainStack);

    function ensureOverlay() {
        if (overlayReady) return overlayReady;
        overlay = new maplibregl.Map({
            container: overlayContainer,
            style: { version: 8, sources: {}, layers: [] },
            ...common,
            center: map.getCenter(),
            zoom: map.getZoom(),
            interactive: false,
            maxBounds: undefined
        });
        overlayReady = new Promise(resolve => {
            overlay.once('load', () => {
                overlayStack = new Yigin(overlay, { onStatus: s => { if (compare) status(s); } });
                overlayStack.enabled = false;
                if (reducedMotion) overlayStack.fadeMs = 0;
                resolve();
            });
        });
        return overlayReady;
    }

    // ---- where the sheets sit relative to the screen ----

    // What the visitor can actually see: the map minus whatever lies under a card or drawer.
    function viewBounds() {
        const width = container.clientWidth;
        const height = container.clientHeight;
        const a = map.unproject([insets.left, insets.top]);
        const b = map.unproject([Math.max(insets.left + 1, width - insets.right), Math.max(insets.top + 1, height - insets.bottom)]);
        return [Math.min(a.lng, b.lng), Math.min(a.lat, b.lat), Math.max(a.lng, b.lng), Math.max(a.lat, b.lat)];
    }

    // cover: how much of the screen lies under the sheets.
    // shown: how much of the sheets is on screen.
    // box:   how much of the screen the box around all the sheets takes (equal to cover for
    //        one sheet; larger for sheets that lie apart).
    function coverage(value) {
        const sheets = asList(value).filter(layer => layer.bounds);
        if (!sheets.length) return { cover: 1, shown: 1, box: 1 };
        const view = viewBounds();
        const viewArea = boundsArea(view);
        const cuts = [];
        let total = 0;
        let inView = 0;
        sheets.forEach(layer => {
            total += boundsArea(layer.bounds);
            const cut = intersect(view, layer.bounds);
            if (!cut) return;
            cuts.push(cut);
            inView += boundsArea(cut);
        });
        if (!cuts.length) return { cover: 0, shown: 0, box: 0 };
        const cover = cuts.length === 1 ? boundsArea(cuts[0]) / viewArea : coveredShare(view, cuts);
        const boxCut = intersect(view, unionBounds(sheets));
        return { cover, shown: inView / total, box: boxCut ? boundsArea(boxCut) / viewArea : 0 };
    }

    function needsFit(value) {
        const { cover, shown, box } = coverage(value);
        if (cover >= 0.35) return false;
        if (shown >= 0.85 && box >= 0.18) return false;
        return true;
    }

    function fitPadding() {
        const small = container.clientWidth < 640 || container.clientHeight < 420;
        const base = small
            ? { top: 68, right: 16, bottom: 48, left: 16 }
            : { top: 72, right: 72, bottom: 64, left: 72 };
        const pad = {
            top: base.top + insets.top,
            right: base.right + insets.right,
            bottom: base.bottom + insets.bottom,
            left: base.left + insets.left
        };
        // Never ask for more padding than there is map.
        const spareX = container.clientWidth - pad.left - pad.right;
        const spareY = container.clientHeight - pad.top - pad.bottom;
        if (spareX < 120) { pad.left = insets.left + 8; pad.right = insets.right + 8; }
        if (spareY < 120) { pad.top = insets.top + 8; pad.bottom = insets.bottom + 8; }
        return pad;
    }

    // Frames one sheet, or the box around several.
    function fit(value) {
        const box = unionBounds(asList(value));
        if (!box) return;
        const [w, s, e, n] = box;
        programmatic = true;
        map.fitBounds([[w, s], [e, n]], {
            padding: fitPadding(),
            maxZoom: 17.5,
            duration: reducedMotion ? 0 : 900,
            essential: true
        });
    }

    // Rings mark sheets too small to see at the current zoom. Sheets whose rings would
    // touch share one ring.
    function placeRings() {
        const spots = [];
        ringed.forEach(layer => {
            const [w, s, e, n] = layer.bounds;
            const a = map.project([w, n]);
            const b = map.project([e, s]);
            if (Math.max(Math.abs(b.x - a.x), Math.abs(b.y - a.y)) >= RING) return;
            const x = (a.x + b.x) / 2;
            const y = (a.y + b.y) / 2;
            const near = spots.find(spot => Math.hypot(spot.x - x, spot.y - y) < RING);
            if (near) {
                near.x = (near.x * near.n + x) / (near.n + 1);
                near.y = (near.y * near.n + y) / (near.n + 1);
                near.n += 1;
            } else {
                spots.push({ x, y, n: 1 });
            }
        });
        while (rings.length < spots.length) {
            const el = document.createElement('div');
            el.className = 'isaret-halka';
            el.setAttribute('aria-hidden', 'true');
            rings.push({ el, marker: new maplibregl.Marker({ element: el }), on: false });
        }
        rings.forEach((ring, index) => {
            const spot = spots[index];
            if (!spot) {
                if (ring.on) ring.marker.remove();
                ring.on = false;
                return;
            }
            ring.marker.setLngLat(map.unproject([spot.x, spot.y]));
            if (!ring.on) ring.marker.addTo(map);
            ring.on = true;
        });
    }

    function setRings(sheets) {
        ringed = sheets.filter(layer => layer.bounds);
        placeRings();
    }

    function applyLabels() {
        [map, overlay].forEach(target => {
            if (!target || !target.isStyleLoaded()) return;
            if (labels && (target === map || compare)) ensureLabels(target, { places });
            else removeLabels(target);
        });
    }

    const api = {
        map,
        ready,
        maplibregl,
        // The second map, once comparing has made it (for the check scripts).
        get overlay() {
            return overlay;
        },

        // Instant feedback while the cursor moves.
        preview(value) {
            current = asList(value);
            const stack = activeStack();
            if (!stack) return;
            stack.show(current);
            stack.frame(current, { hold: true });
            setRings(current);
        },

        // Full resolution, and a move of the camera if the sheets would not be seen otherwise.
        commit(value, { camera = 'auto' } = {}) {
            current = asList(value);
            const stack = activeStack();
            if (!stack) return false;
            let moved = false;
            // 'auto'    move if the sheets would be missed or seen too small
            // 'rescue'  move only if nothing of them is on screen (used mid-drag)
            const wanted = camera === 'always'
                || (camera === 'auto' && needsFit(current))
                || (camera === 'rescue' && coverage(current).shown === 0);
            if (current.length && wanted) {
                fit(current);
                moved = true;
            }
            stack.show(current);
            stack.frame(current);
            // One sheet is framed by the camera. In a group a small sheet can stay small
            // beside a large one: it keeps its ring.
            setRings(current.length > 1 ? current : []);
            if (current.length) stack.commit(current);
            return moved;
        },

        // Fetch the small pictures ahead of time, in this order.
        prefetch(layers) {
            return prefetchThumbs(layers);
        },

        setInsets(next) {
            insets = { top: 0, right: 0, bottom: 0, left: 0, ...next };
        },

        retry() {
            const stack = activeStack();
            if (stack && current.length) stack.retry();
        },

        fit,
        coverage,

        setOpacity(value) {
            opacity = value;
            if (mainStack) mainStack.setOpacity(value);
            if (overlayStack) overlayStack.setOpacity(value);
        },

        async setCompare(on) {
            if (on === compare) return;
            if (on) await ensureOverlay();
            compare = on;
            overlayContainer.hidden = !on;
            if (on) overlay.resize();
            if (overlayStack) {
                overlayStack.opacity = opacity;
                overlayStack.setEnabled(on);
            }
            mainStack.setEnabled(!on);
            if (on) overlay.jumpTo({ center: map.getCenter(), zoom: map.getZoom() });
            const stack = activeStack();
            stack.show(current);
            if (current.length) stack.commit(current);
            else status({ loading: false, error: false, failed: 0 });
            applyLabels();
        },

        setLabels(on, loadedPlaces) {
            labels = on;
            if (loadedPlaces) places = loadedPlaces;
            applyLabels();
        },

        setPin(place) {
            if (pin) {
                pin.remove();
                pin = null;
            }
            if (!place) return;
            const el = document.createElement('div');
            el.className = 'isaret-yer';
            const dot = document.createElement('span');
            dot.className = 'isaret-yer__nokta';
            const name = document.createElement('span');
            name.className = 'isaret-yer__ad';
            name.textContent = place.name;
            el.append(dot, name);
            pin = new maplibregl.Marker({ element: el, anchor: 'left', offset: [-7, 0] }).setLngLat(place.center).addTo(map);
        },

        setMe(lngLat) {
            if (me) {
                me.remove();
                me = null;
            }
            if (!lngLat) return;
            const el = document.createElement('div');
            el.className = 'isaret-ben';
            el.setAttribute('role', 'img');
            el.setAttribute('aria-label', 'Konumunuz');
            me = new maplibregl.Marker({ element: el }).setLngLat(lngLat).addTo(map);
        },

        go(center, zoom) {
            programmatic = true;
            if (reducedMotion) map.jumpTo({ center, zoom });
            else map.flyTo({ center, zoom, duration: 1100, essential: true });
        },

        zoomBy(delta) {
            if (reducedMotion) map.jumpTo({ zoom: map.getZoom() + delta });
            else map.easeTo({ zoom: map.getZoom() + delta, duration: 260 });
        },

        view() {
            const center = map.getCenter();
            return { center: [center.lng, center.lat], zoom: map.getZoom() };
        },

        status: () => lastStatus,
        isInsideCity(lngLat) {
            const [w, s, e, n] = MAP_CONSTANTS.MAX_BOUNDS;
            return lngLat[0] >= w && lngLat[0] <= e && lngLat[1] >= s && lngLat[1] <= n;
        }
    };

    return api;
}
