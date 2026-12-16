// The stack of historical sheets on one MapLibre map, kept in step with the current set.
// Step 1 (show) puts small preview rasters and the sheets' outlines on at once; step 2 (commit)
// loads each sheet's TileJSON and fades in its sharp raster over the preview.
// A TileJSON answer counts only while its token is still the latest for that sheet id, so a
// fast drag that drops or restarts a load can never let a late answer touch the style.

import { loadTileJson as loadTileJsonDefault } from './tilejson';
import { loadThumb as loadThumbDefault, thumbFor as thumbForDefault } from './kucukResim';
import { tileTemplate } from './karolar';

export const FRAME_SOURCE = 'pafta-cerceve';
export const FRAME_CASING = 'pafta-cerceve-kasa';
export const FRAME_LINE = 'pafta-cerceve-cizgi';
export const FADE_MS = 260;
const FRAME_MS = 1800;
const KIREMIT = '#B4391F';
const KAGIT = '#F4EEE1';

const EMPTY = { type: 'FeatureCollection', features: [] };

function framesOf(layers) {
    return {
        type: 'FeatureCollection',
        features: layers.filter(layer => layer.bounds).map(layer => {
            const [w, s, e, n] = layer.bounds;
            return {
                type: 'Feature',
                properties: {},
                geometry: { type: 'Polygon', coordinates: [[[w, s], [e, s], [e, n], [w, n], [w, s]]] }
            };
        })
    };
}

function defaultTimers() {
    return {
        setTimeout: (fn, ms) => setTimeout(fn, ms),
        clearTimeout: handle => clearTimeout(handle),
        nextFrame: typeof requestAnimationFrame === 'function'
            ? cb => requestAnimationFrame(cb)
            : cb => setTimeout(cb, 16),
        cancelFrame: typeof cancelAnimationFrame === 'function'
            ? handle => cancelAnimationFrame(handle)
            : handle => clearTimeout(handle)
    };
}

/*
 * Keeps the style in step with a set of sheets. Only the sheets of the current set, and those
 * still fading out, are in the style. Every asynchronous step checks that its sheet is still
 * wanted, so a fast drag that starts and abandons many sheets leaves nothing behind.
 *
 * Status: loading while a committed sheet waits for its TileJSON or first tiles; error when a
 * committed sheet's TileJSON fails, or its tiles fail and none loads. A 404 is an empty corner
 * of a sheet, not an error.
 */
export class Yigin {
    constructor(map, {
        onStatus,
        fadeMs = FADE_MS,
        loadTileJson = loadTileJsonDefault,
        loadThumb = loadThumbDefault,
        thumbFor = thumbForDefault,
        hiDpi = () => typeof window !== 'undefined' && window.devicePixelRatio >= 1.5,
        timers
    } = {}) {
        this.map = map;
        this.onStatus = onStatus || (() => {});
        this.fadeMs = fadeMs;
        this.loadTileJson = loadTileJson;
        this.loadThumb = loadThumb;
        this.thumbFor = thumbFor;
        this.hiDpi = hiDpi;
        this.timers = { ...defaultTimers(), ...(timers || {}) };
        this.timeouts = new Set();
        this.frames = new Set(); // frame ids are cancelled apart: they may share numbers with timeouts
        this.destroyed = false;
        this.opacity = 1;
        this.opacityMoving = new Set(); // sheets whose transition is still at 0
        this.frameActive = false; // whether the outline is still in its display window
        this.enabled = true;
        this.current = []; // sheets shown, in drawing order (bottom first)
        this.committed = new Set(); // ids whose sharp tiles were asked for
        this.pending = new Set(); // ids waiting for their TileJSON
        this.failed = new Set(); // ids that could not be loaded
        this.loadTokens = new Map(); // id -> token of the latest TileJSON request
        this.counter = 0;
        this.fulls = new Map(); // id -> { loaded, errors, loads } for sharp rasters in the style
        this.previews = new Set(); // ids with a small picture in the style
        this.status = { loading: false, error: false, failed: 0, failedIds: [] };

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

        this.onError = event => {
            if (this.destroyed) return;
            const entry = this.fullFor(event && event.sourceId);
            if (!entry) return;
            const status = event.error && event.error.status;
            if (status === 404) return;
            entry.errors += 1;
        };
        this.onData = event => {
            if (this.destroyed) return;
            const entry = this.fullFor(event && event.sourceId);
            if (!entry) return;
            if (event.tile && event.tile.state === 'loaded') entry.loads += 1;
            this.checkLoaded();
        };
        this.onIdle = () => {
            if (this.destroyed) return;
            this.checkLoaded();
        };
        map.on('error', this.onError);
        map.on('data', this.onData);
        map.on('idle', this.onIdle);
    }

    later(fn, ms) {
        if (this.destroyed) return null;
        const handle = this.timers.setTimeout(() => {
            this.timeouts.delete(handle);
            if (this.destroyed) return;
            fn();
        }, ms);
        this.timeouts.add(handle);
        return handle;
    }

    nextFrame(fn) {
        if (this.destroyed) return null;
        const handle = this.timers.nextFrame(() => {
            this.frames.delete(handle);
            if (this.destroyed) return;
            fn();
        });
        this.frames.add(handle);
        return handle;
    }

    clearTimer(handle) {
        if (handle === undefined || handle === null) return;
        this.timers.clearTimeout(handle);
        this.timeouts.delete(handle);
    }

    fullFor(sourceId) {
        if (typeof sourceId !== 'string' || !sourceId.startsWith('f:')) return null;
        return this.fulls.get(sourceId.slice(2)) || null;
    }

    isCurrent(id) {
        return this.current.some(layer => layer.id === id);
    }

    has(id) {
        if (this.destroyed) return false;
        return Boolean(this.map.getLayer(id));
    }

    setPaint(id, opacity) {
        if (this.destroyed) return;
        if (this.has(id)) this.map.setPaintProperty(id, 'raster-opacity', opacity);
    }

    opacityOf(id) {
        if (typeof this.opacity === 'number') return this.opacity;
        const value = this.opacity ? this.opacity[id] : undefined;
        return value === undefined ? 1 : value;
    }

    rasterPaint(opacity, fade) {
        return {
            'raster-opacity': opacity,
            'raster-opacity-transition': { duration: this.fadeMs, delay: 0 },
            'raster-fade-duration': fade && this.fadeMs ? 180 : 0,
            'raster-resampling': 'linear'
        };
    }

    // Draw the current sheets in order (largest at the bottom), each sharp copy over its own
    // small picture, all under the frame.
    restack() {
        if (this.destroyed) return;
        this.current.forEach(layer => {
            [`p:${layer.id}`, `f:${layer.id}`].forEach(id => {
                if (this.has(id)) this.map.moveLayer(id, FRAME_CASING);
            });
        });
    }

    addPreview(layer) {
        if (this.destroyed) return false;
        const thumb = this.thumbFor(layer.id);
        if (!thumb) return false;
        const id = `p:${layer.id}`;
        const opacity = this.opacityOf(layer.id);
        if (!this.map.getSource(id)) {
            this.map.addSource(id, { type: 'canvas', canvas: thumb.canvas, coordinates: thumb.coordinates, animate: false });
        }
        if (!this.has(id)) this.map.addLayer({ id, type: 'raster', source: id, paint: this.rasterPaint(opacity, false) }, FRAME_CASING);
        else this.setPaint(id, opacity);
        this.previews.add(layer.id);
        this.restack();
        return true;
    }

    dropPreview(id) {
        if (this.destroyed) return;
        if (this.has(`p:${id}`)) this.map.removeLayer(`p:${id}`);
        if (this.map.getSource(`p:${id}`)) this.map.removeSource(`p:${id}`);
        this.previews.delete(id);
    }

    dropFull(id) {
        if (this.destroyed) return;
        if (this.has(`f:${id}`)) this.map.removeLayer(`f:${id}`);
        if (this.map.getSource(`f:${id}`)) this.map.removeSource(`f:${id}`);
    }

    // Fade a sharp sheet out and take it from the style, unless it is wanted again meanwhile.
    letGo(id) {
        if (this.destroyed) return;
        this.fulls.delete(id);
        this.setPaint(`f:${id}`, 0);
        this.later(() => {
            if (!this.fulls.has(id)) this.dropFull(id);
        }, this.fadeMs + 80);
    }

    previewWanted(layer) {
        if (this.destroyed || !this.enabled || !this.isCurrent(layer.id)) return false;
        const full = this.fulls.get(layer.id);
        return !(full && full.loaded && !full.failed);
    }

    // Step 1, instant: the small pictures of these sheets on the map, everything else away.
    show(layers) {
        if (this.destroyed) return;
        const next = (layers || []).filter(Boolean);
        this.current = next;
        const ids = new Set(next.map(layer => layer.id));
        [this.committed, this.pending, this.failed].forEach(set => {
            Array.from(set).forEach(id => { if (!ids.has(id)) set.delete(id); });
        });
        Array.from(this.loadTokens.keys()).forEach(id => {
            if (!ids.has(id)) this.loadTokens.delete(id);
        });
        if (!this.enabled) return;
        Array.from(this.previews).forEach(id => { if (!ids.has(id)) this.dropPreview(id); });
        Array.from(this.fulls.keys()).forEach(id => {
            if (!ids.has(id)) this.letGo(id);
            else this.setPaint(`f:${id}`, this.opacityOf(id));
        });
        next.forEach(layer => {
            if (!this.previewWanted(layer) || this.addPreview(layer)) return;
            // Not fetched yet: it joins as soon as it arrives, if it is still wanted.
            this.loadThumb(layer).then(() => {
                if (this.destroyed) return;
                if (this.previewWanted(layer)) this.addPreview(layer);
            });
        });
        this.restack();
        this.report();
    }

    // Step 2: full resolution for every sheet of the set.
    commit(layers) {
        if (this.destroyed) return;
        if (!sameSheets(this.current, layers)) this.show(layers);
        if (!this.enabled) return;
        this.current.forEach(layer => {
            this.committed.add(layer.id);
            if (!this.fulls.has(layer.id) && !this.pending.has(layer.id) && !this.failed.has(layer.id)) this.load(layer);
        });
        this.report();
        this.checkLoaded();
    }

    load(layer) {
        if (this.destroyed) return;
        const id = layer.id;
        const token = ++this.counter;
        this.loadTokens.set(id, token);
        this.pending.add(id);
        this.loadTileJson(layer).then(tj => {
            if (this.destroyed || this.loadTokens.get(id) !== token) return;
            this.loadTokens.delete(id);
            this.pending.delete(id);
            if (!this.enabled || !this.isCurrent(id)) return;
            const sourceId = `f:${id}`;
            if (!this.map.getSource(sourceId)) {
                const mapbox = tj.mapbox !== false;
                const source = {
                    type: 'raster',
                    tiles: tj.tiles.map(tile => (mapbox ? tileTemplate(tile, this.hiDpi()) : tile)),
                    tileSize: Number.isFinite(tj.tileSize) && tj.tileSize > 0 ? tj.tileSize : 256,
                    minzoom: tj.minzoom,
                    maxzoom: tj.maxzoom
                };
                if (tj.bounds) source.bounds = tj.bounds;
                if (tj.attribution) source.attribution = tj.attribution;
                this.map.addSource(sourceId, source);
            }
            if (!this.has(sourceId)) this.map.addLayer({ id: sourceId, type: 'raster', source: sourceId, paint: this.rasterPaint(0, true) }, FRAME_CASING);
            this.fulls.set(id, { loaded: false, failed: false, errors: 0, loads: 0 });
            this.restack();
            // Next frame, so that the opacity transition has a value to move from.
            this.nextFrame(() => {
                if (this.fulls.has(id)) this.setPaint(sourceId, this.opacityOf(id));
            });
            this.report();
            this.checkLoaded();
        }, () => {
            if (this.destroyed || this.loadTokens.get(id) !== token) return;
            this.loadTokens.delete(id);
            this.pending.delete(id);
            this.failed.add(id);
            this.report();
        });
    }

    checkLoaded() {
        if (this.destroyed) return;
        let changed = false;
        this.fulls.forEach((entry, id) => {
            if (entry.loaded) return;
            if (!this.map.getSource(`f:${id}`)) return;
            let loaded = false;
            try {
                loaded = this.map.isSourceLoaded(`f:${id}`);
            } catch (error) {
                loaded = false;
            }
            if (!loaded) return;
            entry.loaded = true;
            changed = true;
            if (entry.errors > 0 && entry.loads === 0) {
                entry.failed = true;
                this.failed.add(id);
                return;
            }
            // The sharp sheet is in: let go of the soft copy underneath.
            this.later(() => {
                const now = this.fulls.get(id);
                if (now && now.loaded && !now.failed) this.dropPreview(id);
            }, this.fadeMs + 160);
        });
        if (changed) this.report();
    }

    report() {
        if (this.destroyed) return;
        let loading = false;
        const failedIds = [];
        if (this.enabled) {
            this.current.forEach(layer => {
                const id = layer.id;
                if (!this.committed.has(id)) return;
                if (this.failed.has(id)) failedIds.push(id);
                else if (this.pending.has(id)) loading = true;
                else {
                    const entry = this.fulls.get(id);
                    if (!entry || !entry.loaded) loading = true;
                }
            });
        }
        // One status for the pile; failed counts the sheets that could not be loaded.
        const failed = failedIds.length;
        const error = failed > 0;
        const next = { loading: loading && !error, error, failed, failedIds };
        const previous = this.status;
        const sameIds = next.failedIds.length === previous.failedIds.length
            && next.failedIds.every((id, index) => id === previous.failedIds[index]);
        if (next.loading === previous.loading && next.error === previous.error
            && next.failed === previous.failed && sameIds) return;
        this.status = next;
        this.onStatus(next);
    }

    // Try again the sheets of the set that failed.
    retry() {
        if (this.destroyed) return;
        const again = this.current.filter(layer => this.failed.has(layer.id));
        again.forEach(layer => {
            this.failed.delete(layer.id);
            this.fulls.delete(layer.id);
            this.loadTokens.delete(layer.id);
            this.dropFull(layer.id);
        });
        this.commit(this.current);
    }

    setOpacity(value) {
        if (this.destroyed) return;
        const wasHidden = this.opacity === 0;
        const before = this.current.map(layer => ({ layer, opacity: this.opacityOf(layer.id) }));
        this.opacity = value;
        const hidden = value === 0;
        if (hidden !== wasHidden && this.frameActive) this.paintFrame(hidden ? 0 : 1);
        if (!this.enabled) return;
        const changed = before
            .map(entry => ({ ...entry, next: this.opacityOf(entry.layer.id) }))
            .filter(entry => entry.next !== entry.opacity);
        if (!changed.length) return;
        // While the slider moves the map follows it without a fade, only on changed sheets.
        changed.forEach(({ layer, next }) => {
            const id = layer.id;
            this.opacityMoving.add(id);
            [`f:${id}`, `p:${id}`].forEach(layerId => {
                if (this.has(layerId)) this.map.setPaintProperty(layerId, 'raster-opacity-transition', { duration: 0, delay: 0 });
            });
            if (this.fulls.has(id)) this.setPaint(`f:${id}`, next);
            this.setPaint(`p:${id}`, next);
        });
        this.clearTimer(this.opacityTimer);
        this.opacityTimer = this.later(() => {
            this.opacityTimer = null;
            const ids = Array.from(this.opacityMoving);
            this.opacityMoving.clear();
            ids.forEach(id => {
                [`f:${id}`, `p:${id}`].forEach(layerId => {
                    if (this.has(layerId)) this.map.setPaintProperty(layerId, 'raster-opacity-transition', { duration: this.fadeMs, delay: 0 });
                });
            });
        }, 200);
    }

    // The stack that does not hold the sheets (main map while comparing) is switched off.
    setEnabled(enabled) {
        if (this.destroyed) return;
        if (this.enabled === enabled) return;
        this.enabled = enabled;
        if (enabled) return;
        Array.from(this.previews).forEach(id => this.dropPreview(id));
        Array.from(this.fulls.keys()).forEach(id => this.letGo(id));
        this.pending.clear();
        this.committed.clear();
        this.failed.clear();
        this.loadTokens.clear();
        this.frame([]);
        this.report();
    }

    paintFrame(value) {
        this.map.setPaintProperty(FRAME_CASING, 'line-opacity', value * 0.9);
        this.map.setPaintProperty(FRAME_LINE, 'line-opacity', value);
    }

    frame(layers, { hold = false } = {}) {
        if (this.destroyed) return;
        const source = this.map.getSource(FRAME_SOURCE);
        if (!source) return;
        this.clearTimer(this.frameTimer);
        const framed = (layers || []).filter(layer => layer && layer.bounds);
        this.frameActive = framed.length > 0 && this.enabled;
        if (!this.frameActive) {
            this.paintFrame(0);
            return;
        }
        source.setData(framesOf(framed));
        this.paintFrame(this.opacity === 0 ? 0 : 1);
        if (!hold) {
            this.frameTimer = this.later(() => {
                this.frameActive = false;
                this.frameTimer = null;
                this.paintFrame(0);
            }, FRAME_MS);
        }
    }

    destroy() {
        if (this.destroyed) return;
        this.destroyed = true;
        this.timeouts.forEach(handle => this.timers.clearTimeout(handle));
        this.timeouts.clear();
        this.frames.forEach(handle => this.timers.cancelFrame(handle));
        this.frames.clear();
        this.loadTokens.clear();
        this.map.off('error', this.onError);
        this.map.off('data', this.onData);
        this.map.off('idle', this.onIdle);
    }
}

export function sameSheets(a, b) {
    const x = a || [];
    const y = b || [];
    return x.length === y.length && x.every((layer, i) => layer && y[i] && layer.id === y[i].id);
}
