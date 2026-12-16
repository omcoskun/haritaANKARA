import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('maplibre-gl', () => ({ setWorkerUrl: () => {} }));
vi.mock('maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url', () => ({ default: '' }));
vi.mock('maplibre-gl/dist/maplibre-gl.css', () => ({}));
vi.mock('./tilejson', () => ({ loadTileJson: vi.fn() }));
vi.mock('./kucukResim', () => ({ loadThumb: vi.fn(), thumbFor: vi.fn(), prefetchThumbs: vi.fn() }));

import { Yigin, sameSheets } from './harita';
import { loadTileJson } from './tilejson';
import { loadThumb, thumbFor } from './kucukResim';

const A = { id: 'a', bounds: [0, 0, 1, 1] };
const B = { id: 'b', bounds: [0, 0, 2, 2] };
const TJ = { tiles: ['https://tiles.test/{z}/{x}/{y}.png'], minzoom: 10, maxzoom: 16, bounds: [0, 0, 1, 1] };
const THUMB = { canvas: {}, coordinates: [] };
const FADE = 100;

// As much of a MapLibre map as the stack uses. `loadedSources` decides what isSourceLoaded says.
function fakeMap() {
    const sources = new Map();
    let layers = [];
    const listeners = {};
    const map = {
        loadedSources: new Set(),
        addSource: (id, source) => {
            if (sources.has(id)) throw new Error(`source ${id} exists`);
            sources.set(id, { ...source, setData: vi.fn() });
        },
        getSource: id => sources.get(id),
        removeSource: id => sources.delete(id),
        addLayer: (layer, before) => {
            if (layers.some(l => l.id === layer.id)) throw new Error(`layer ${layer.id} exists`);
            const at = before ? layers.findIndex(l => l.id === before) : layers.length;
            layers.splice(at, 0, { ...layer, paint: { ...layer.paint } });
        },
        getLayer: id => layers.find(l => l.id === id),
        removeLayer: id => { layers = layers.filter(l => l.id !== id); },
        moveLayer: (id, before) => {
            const layer = map.getLayer(id);
            layers = layers.filter(l => l !== layer);
            layers.splice(layers.findIndex(l => l.id === before), 0, layer);
        },
        setPaintProperty: (id, name, value) => { map.getLayer(id).paint[name] = value; },
        isSourceLoaded: id => map.loadedSources.has(id),
        on: (name, listener) => { listeners[name] = listener; },
        off: name => { delete listeners[name]; },
        emit: (name, event) => listeners[name](event),
        sheets: () => layers.map(l => l.id).filter(id => /^[fp]:/.test(id)),
        opacityOf: id => map.getLayer(id).paint['raster-opacity']
    };
    return map;
}

// A promise that the test settles by hand.
function deferred() {
    const d = {};
    d.promise = new Promise((resolve, reject) => Object.assign(d, { resolve, reject }));
    return d;
}

const flush = () => vi.advanceTimersByTimeAsync(0);

describe('Yigin', () => {
    let map;
    let onStatus;
    let stack;

    beforeEach(() => {
        vi.useFakeTimers();
        vi.stubGlobal('window', globalThis);
        vi.stubGlobal('requestAnimationFrame', callback => setTimeout(callback, 0));
        thumbFor.mockReset().mockReturnValue(THUMB);
        loadThumb.mockReset().mockResolvedValue(THUMB);
        loadTileJson.mockReset().mockResolvedValue(TJ);
        map = fakeMap();
        onStatus = vi.fn();
        stack = new Yigin(map, { onStatus, fadeMs: FADE });
    });

    afterEach(() => {
        vi.useRealTimers();
        vi.unstubAllGlobals();
    });

    const tilesArrived = id => {
        map.loadedSources.add(`f:${id}`);
        map.emit('data', { sourceId: `f:${id}`, tile: { state: 'loaded' } });
    };

    it('shows the small picture at once and asks for no tiles', () => {
        stack.show([A]);
        expect(map.sheets()).toEqual(['p:a']);
        expect(loadTileJson).not.toHaveBeenCalled();
    });

    it('puts the sharp sheet over the small one and lets go of the small one once it is loaded', async () => {
        stack.commit([A]);
        expect(onStatus).toHaveBeenLastCalledWith({ loading: true, error: false, failed: 0, failedIds: [] });
        await flush();
        expect(map.sheets()).toEqual(['p:a', 'f:a']);
        await flush();
        expect(map.opacityOf('f:a')).toBe(1);
        tilesArrived('a');
        expect(onStatus).toHaveBeenLastCalledWith({ loading: false, error: false, failed: 0, failedIds: [] });
        await vi.advanceTimersByTimeAsync(FADE + 200);
        expect(map.sheets()).toEqual(['f:a']);
    });

    it('draws several sheets in the given order, each over its own small picture', async () => {
        stack.commit([B, A]);
        await flush();
        expect(map.sheets()).toEqual(['p:b', 'f:b', 'p:a', 'f:a']);
        tilesArrived('b');
        expect(onStatus).toHaveBeenLastCalledWith({ loading: true, error: false, failed: 0, failedIds: [] });
        tilesArrived('a');
        expect(onStatus).toHaveBeenLastCalledWith({ loading: false, error: false, failed: 0, failedIds: [] });
    });

    it('ignores a TileJSON that arrives after the needle has moved on', async () => {
        const late = deferred();
        loadTileJson.mockReturnValueOnce(late.promise);
        stack.commit([A]);
        stack.show([B]);
        late.resolve(TJ);
        await flush();
        expect(map.sheets()).toEqual(['p:b']);
    });

    it('ignores a small picture that arrives after the needle has moved on', async () => {
        const late = deferred();
        thumbFor.mockReturnValue(null);
        loadThumb.mockReturnValue(late.promise);
        stack.show([A]);
        stack.show([]);
        thumbFor.mockReturnValue(THUMB);
        late.resolve(THUMB);
        await flush();
        expect(map.sheets()).toEqual([]);
    });

    it('fades a sheet out, and keeps it if it is wanted again meanwhile', async () => {
        stack.commit([A]);
        await flush();
        stack.show([]);
        expect(map.opacityOf('f:a')).toBe(0);
        stack.commit([A]);
        await vi.advanceTimersByTimeAsync(FADE * 5);
        expect(map.sheets()).toContain('f:a');
        expect(map.opacityOf('f:a')).toBe(1);
        stack.show([]);
        await vi.advanceTimersByTimeAsync(FADE * 5);
        expect(map.sheets()).toEqual([]);
    });

    it('reports a failed TileJSON, and retry asks again', async () => {
        loadTileJson.mockRejectedValueOnce(new Error('tilejson 500'));
        stack.commit([A]);
        await flush();
        expect(onStatus).toHaveBeenLastCalledWith({ loading: false, error: true, failed: 1, failedIds: ['a'] });
        stack.retry();
        await flush();
        expect(onStatus).toHaveBeenLastCalledWith({ loading: true, error: false, failed: 0, failedIds: [] });
        expect(map.sheets()).toContain('f:a');
    });

    it('takes failing tiles for an error, but a 404 for an empty corner', async () => {
        stack.commit([A, B]);
        await flush();
        map.emit('error', { sourceId: 'f:a', error: { status: 404 } });
        map.loadedSources.add('f:a');
        map.emit('idle');
        expect(onStatus).toHaveBeenLastCalledWith({ loading: true, error: false, failed: 0, failedIds: [] });
        map.emit('error', { sourceId: 'f:b', error: { status: 500 } });
        map.loadedSources.add('f:b');
        map.emit('idle');
        expect(onStatus).toHaveBeenLastCalledWith({ loading: false, error: true, failed: 1, failedIds: ['b'] });
        await vi.advanceTimersByTimeAsync(FADE * 5);
        expect(map.sheets()).toContain('p:b');
    });

    it('switched off it holds no sheets, also those still on their way', async () => {
        const late = deferred();
        loadTileJson.mockReturnValueOnce(late.promise);
        stack.commit([A]);
        stack.setEnabled(false);
        late.resolve(TJ);
        await vi.advanceTimersByTimeAsync(FADE * 5);
        expect(map.sheets()).toEqual([]);
        expect(onStatus).toHaveBeenLastCalledWith({ loading: false, error: false, failed: 0, failedIds: [] });
    });
});

describe('sameSheets', () => {
    it('compares ids and order', () => {
        expect(sameSheets([A, B], [A, B])).toBe(true);
        expect(sameSheets([A, B], [B, A])).toBe(false);
        expect(sameSheets([A], [A, B])).toBe(false);
        expect(sameSheets(null, [])).toBe(true);
    });
});
