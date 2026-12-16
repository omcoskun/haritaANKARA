import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Yigin, sameSheets, FRAME_SOURCE, FRAME_CASING, FRAME_LINE, FADE_MS } from './yigin';

function fakeMap() {
    const sources = new Map(); const layers = []; const handlers = {}; const paint = {}; const loaded = new Set();
    return {
        sources, layers, paint, loaded, calls: [],
        addSource(id, spec) { sources.set(id, { ...spec, setData: d => { sources.get(id).data = d; } }); },
        getSource: id => sources.get(id) || undefined,
        removeSource(id) { sources.delete(id); loaded.delete(id); },
        addLayer(spec, before) { const i = before ? layers.findIndex(l => l.id === before) : -1; i === -1 ? layers.push(spec) : layers.splice(i, 0, spec); },
        getLayer: id => layers.find(l => l.id === id),
        removeLayer(id) { const i = layers.findIndex(l => l.id === id); if (i !== -1) layers.splice(i, 1); },
        moveLayer(id, before) { const i = layers.findIndex(l => l.id === id); const [l] = layers.splice(i, 1); const j = layers.findIndex(x => x.id === before); layers.splice(j === -1 ? layers.length : j, 0, l); },
        setPaintProperty(id, key, value) { paint[`${id}|${key}`] = value; },
        isSourceLoaded: id => loaded.has(id),
        on(type, fn) { (handlers[type] = handlers[type] || []).push(fn); },
        off(type, fn) { handlers[type] = (handlers[type] || []).filter(f => f !== fn); },
        fire(type, event) { (handlers[type] || []).slice().forEach(fn => fn(event)); }
    };
}

const A = { id: 'A', bounds: [1, 2, 3, 4] };
const B = { id: 'B', bounds: [5, 6, 7, 8] };

function thumb(id) {
    return { canvas: { id }, coordinates: [[0, 0], [1, 0], [1, 1], [0, 1]] };
}

function deferred() {
    let resolve;
    let reject;
    const promise = new Promise((res, rej) => {
        resolve = res;
        reject = rej;
    });
    return { promise, resolve, reject };
}

function tileJsonFor(layer) {
    return {
        tiles: ['https://tiles.example/{z}/{x}/{y}.jpg'],
        minzoom: 0,
        maxzoom: 18,
        bounds: layer.bounds
    };
}

async function flush() {
    for (let i = 0; i < 6; i++) await Promise.resolve();
}

async function committed(map, options = {}) {
    const { stack, statuses } = makeStack(map, { thumbs: { A: thumb('A') }, ...options });
    stack.commit([A]);
    await flush();
    return { stack, statuses };
}

function makeStack(map, options = {}) {
    const statuses = [];
    const stack = new Yigin(map, {
        onStatus: status => statuses.push(status),
        fadeMs: options.fadeMs === undefined ? FADE_MS : options.fadeMs,
        loadTileJson: options.loadTileJson || (layer => Promise.resolve(tileJsonFor(layer))),
        loadThumb: options.loadThumb || (() => Promise.resolve(null)),
        thumbFor: options.thumbFor || (id => (options.thumbs && options.thumbs[id]) || null),
        hiDpi: options.hiDpi || (() => false),
        timers: { setTimeout, clearTimeout, nextFrame: cb => setTimeout(cb, 16) }
    });
    return { stack, statuses };
}

beforeEach(() => {
    vi.useFakeTimers();
});

afterEach(() => {
    vi.useRealTimers();
});

describe('Yigin', () => {
    it('adds the frame source and lines and listens for error, data and idle', () => {
        const map = fakeMap();
        const onSpy = vi.spyOn(map, 'on');
        makeStack(map);
        expect(map.getSource(FRAME_SOURCE)).toMatchObject({ type: 'geojson' });
        expect(map.getSource(FRAME_SOURCE).data).toEqual({ type: 'FeatureCollection', features: [] });
        expect(map.getLayer(FRAME_CASING)).toMatchObject({ id: FRAME_CASING, type: 'line', source: FRAME_SOURCE });
        expect(map.getLayer(FRAME_LINE)).toMatchObject({ id: FRAME_LINE, type: 'line', source: FRAME_SOURCE });
        const types = onSpy.mock.calls.map(call => call[0]);
        expect(types.filter(type => type === 'error')).toHaveLength(1);
        expect(types.filter(type => type === 'data')).toHaveLength(1);
        expect(types.filter(type => type === 'idle')).toHaveLength(1);
    });

    it('shows previews below the frame in drawing order', () => {
        const map = fakeMap();
        const thumbA = thumb('A');
        const thumbB = thumb('B');
        const { stack } = makeStack(map, { thumbs: { A: thumbA, B: thumbB } });
        stack.show([A, B]);
        expect(map.getSource('p:A')).toMatchObject({ type: 'canvas', canvas: thumbA.canvas, coordinates: thumbA.coordinates, animate: false });
        expect(map.getSource('p:B')).toMatchObject({ type: 'canvas', canvas: thumbB.canvas, coordinates: thumbB.coordinates, animate: false });
        expect(map.getLayer('p:A')).toMatchObject({ type: 'raster', source: 'p:A' });
        expect(map.getLayer('p:B')).toMatchObject({ type: 'raster', source: 'p:B' });
        const ids = map.layers.map(layer => layer.id);
        expect(ids.indexOf('p:A')).toBeGreaterThanOrEqual(0);
        expect(ids.indexOf('p:A')).toBeLessThan(ids.indexOf('p:B'));
        expect(ids.indexOf('p:B')).toBeLessThan(ids.indexOf(FRAME_CASING));
    });

    it('drops the old preview when the set changes and never asks for TileJSON on show', () => {
        const map = fakeMap();
        const loadTileJson = vi.fn(() => Promise.resolve(tileJsonFor(A)));
        const { stack } = makeStack(map, { thumbs: { A: thumb('A'), B: thumb('B') }, loadTileJson });
        stack.show([A]);
        expect(map.getLayer('p:A')).toBeTruthy();
        stack.show([B]);
        expect(map.getLayer('p:A')).toBeUndefined();
        expect(map.getSource('p:A')).toBeUndefined();
        expect(map.getLayer('p:B')).toBeTruthy();
        expect(map.layers.some(layer => layer.id.startsWith('f:'))).toBe(false);
        expect(map.sources.has('f:A')).toBe(false);
        expect(loadTileJson).not.toHaveBeenCalled();
    });

    it('adds a late thumbnail only if its sheet is still current', async () => {
        const map = fakeMap();
        const thumbA = thumb('A');
        const thumbs = { B: thumb('B') };
        let resolveThumb;
        const loadThumb = vi.fn(() => new Promise(resolve => {
            resolveThumb = () => {
                thumbs.A = thumbA;
                resolve(thumbA);
            };
        }));
        const { stack } = makeStack(map, { thumbFor: id => thumbs[id] || null, loadThumb });
        stack.show([A]);
        expect(loadThumb).toHaveBeenCalledTimes(1);
        expect(loadThumb.mock.calls[0][0]).toBe(A);
        expect(map.getLayer('p:A')).toBeUndefined();
        stack.show([B]);
        expect(map.getLayer('p:B')).toBeTruthy();
        resolveThumb();
        await flush();
        expect(map.getLayer('p:A')).toBeUndefined();
        expect(map.getSource('p:A')).toBeUndefined();
    });

    it('commits sheets: loads each TileJSON once, renders tiles and drops previews after loading', async () => {
        const map = fakeMap();
        const thumbs = { A: thumb('A'), B: thumb('B') };
        const requests = new Map();
        const loadTileJson = vi.fn(layer => {
            const request = deferred();
            requests.set(layer.id, request);
            return request.promise;
        });
        const { stack, statuses } = makeStack(map, { loadTileJson, thumbs, hiDpi: () => true });
        stack.commit([A, B]);
        expect(loadTileJson).toHaveBeenCalledTimes(2);
        expect(loadTileJson.mock.calls.map(call => call[0].id).sort()).toEqual(['A', 'B']);
        expect(statuses).toEqual([{ loading: true, error: false, failed: 0, failedIds: [] }]);
        expect(map.getLayer('p:A')).toBeTruthy();
        expect(map.getLayer('p:B')).toBeTruthy();
        requests.get('A').resolve(tileJsonFor(A));
        requests.get('B').resolve(tileJsonFor(B));
        await flush();
        ['A', 'B'].forEach(id => {
            expect(map.getSource(`f:${id}`)).toMatchObject({
                type: 'raster',
                tiles: ['https://tiles.example/{z}/{x}/{y}@2x.webp'],
                tileSize: 256,
                minzoom: 0,
                maxzoom: 18
            });
            expect(map.getLayer(`f:${id}`)).toMatchObject({ type: 'raster', source: `f:${id}` });
            expect(map.getLayer(`p:${id}`)).toBeTruthy();
        });
        map.loaded.add('f:A');
        map.loaded.add('f:B');
        map.fire('idle');
        expect(statuses[statuses.length - 1]).toEqual({ loading: false, error: false, failed: 0, failedIds: [] });
        await vi.advanceTimersByTimeAsync(FADE_MS + 160);
        ['A', 'B'].forEach(id => {
            expect(map.getLayer(`p:${id}`)).toBeUndefined();
            expect(map.getSource(`p:${id}`)).toBeUndefined();
        });
    });

    it('forwards resolved tile size, bounds and attribution and leaves custom templates untouched', async () => {
        const map = fakeMap();
        const custom = {
            tiles: ['https://tiles.test/{z}/{x}/{y}.png?x=1'],
            minzoom: 3,
            maxzoom: 15,
            bounds: [1, 2, 3, 4],
            tileSize: 512,
            attribution: 'Test',
            mapbox: false
        };
        const { stack } = makeStack(map, {
            loadTileJson: vi.fn(() => Promise.resolve(custom)),
            thumbs: { A: thumb('A') },
            hiDpi: () => true
        });
        stack.commit([A]);
        await flush();
        expect(map.getSource('f:A')).toMatchObject({
            type: 'raster',
            tiles: ['https://tiles.test/{z}/{x}/{y}.png?x=1'],
            tileSize: 512,
            minzoom: 3,
            maxzoom: 15,
            bounds: [1, 2, 3, 4],
            attribution: 'Test'
        });
    });

    it('applies Mapbox transformation when resolved metadata marks a Mapbox source', async () => {
        const map = fakeMap();
        const mapbox = { ...tileJsonFor(A), tileSize: 256, mapbox: true };
        const { stack } = makeStack(map, {
            loadTileJson: vi.fn(() => Promise.resolve(mapbox)),
            thumbs: { A: thumb('A') },
            hiDpi: () => true
        });
        stack.commit([A]);
        await flush();
        expect(map.getSource('f:A')).toMatchObject({
            tiles: ['https://tiles.example/{z}/{x}/{y}@2x.webp'],
            tileSize: 256,
            bounds: A.bounds
        });
    });

    it('ignores a TileJSON answer after its sheet left the set', async () => {
        const map = fakeMap();
        const requests = new Map();
        const loadTileJson = vi.fn(layer => {
            const request = deferred();
            requests.set(layer.id, request);
            return request.promise;
        });
        const { stack } = makeStack(map, { loadTileJson, thumbs: { A: thumb('A'), B: thumb('B') } });
        stack.commit([A]);
        expect(loadTileJson).toHaveBeenCalledTimes(1);
        stack.show([B]);
        requests.get('A').resolve(tileJsonFor(A));
        await flush();
        expect(map.getSource('f:A')).toBeUndefined();
        expect(map.getLayer('f:A')).toBeUndefined();
        expect(map.layers.some(layer => layer.id === 'f:A')).toBe(false);
    });

    it('keeps only the latest load when the same sheet is committed again after a race', async () => {
        const map = fakeMap();
        const requests = [];
        const loadTileJson = vi.fn(layer => {
            const request = deferred();
            requests.push({ id: layer.id, resolve: request.resolve, reject: request.reject });
            return request.promise;
        });
        const { stack, statuses } = makeStack(map, { loadTileJson, thumbs: { A: thumb('A'), B: thumb('B') } });
        stack.commit([A]);
        stack.show([B]);
        stack.commit([A]);
        expect(loadTileJson).toHaveBeenCalledTimes(2);
        expect(requests.map(request => request.id)).toEqual(['A', 'A']);
        requests[0].resolve(tileJsonFor(A));
        await flush();
        expect(map.getSource('f:A')).toBeUndefined();
        expect(map.getLayer('f:A')).toBeUndefined();
        requests[1].resolve(tileJsonFor(A));
        await flush();
        expect(map.sources.has('f:A')).toBe(true);
        expect(map.layers.filter(layer => layer.id === 'f:A')).toHaveLength(1);
        map.loaded.add('f:A');
        map.fire('idle');
        expect(statuses[statuses.length - 1]).toEqual({ loading: false, error: false, failed: 0, failedIds: [] });
    });

    it('reports a TileJSON failure, retries only the failed sheet, and clears the error on success', async () => {
        const map = fakeMap();
        const requests = { A: [], B: [] };
        const loadTileJson = vi.fn(layer => {
            const request = deferred();
            requests[layer.id].push(request);
            return request.promise;
        });
        const { stack, statuses } = makeStack(map, { loadTileJson, thumbs: { A: thumb('A'), B: thumb('B') } });
        stack.commit([A, B]);
        requests.A[0].reject(new Error('tilejson unavailable'));
        await flush();
        expect(statuses[statuses.length - 1]).toEqual({ loading: false, error: true, failed: 1, failedIds: ['A'] });
        requests.B[0].resolve(tileJsonFor(B));
        await flush();
        map.loaded.add('f:B');
        map.fire('idle');
        expect(statuses[statuses.length - 1]).toEqual({ loading: false, error: true, failed: 1, failedIds: ['A'] });
        expect(loadTileJson.mock.calls.map(call => call[0].id)).toEqual(['A', 'B']);
        stack.retry();
        expect(loadTileJson.mock.calls.map(call => call[0].id)).toEqual(['A', 'B', 'A']);
        expect(statuses[statuses.length - 1]).toEqual({ loading: true, error: false, failed: 0, failedIds: [] });
        requests.A[1].resolve(tileJsonFor(A));
        await flush();
        expect(map.getSource('f:A')).toBeTruthy();
        map.loaded.add('f:A');
        map.fire('idle');
        expect(statuses[statuses.length - 1]).toEqual({ loading: false, error: false, failed: 0, failedIds: [] });
    });

    it('[R2] counts the failed sheets of a pile for the plural notice', async () => {
        const map = fakeMap();
        const loadTileJson = vi.fn(() => Promise.reject(new Error('tilejson 500')));
        const { stack, statuses } = makeStack(map, { loadTileJson });
        stack.commit([A, B]);
        await flush();
        expect(statuses[statuses.length - 1]).toEqual({ loading: false, error: true, failed: 2, failedIds: ['A', 'B'] });
    });

    it('ignores 404 tile errors and fails a sheet on other tile errors once loaded', async () => {
        const map = fakeMap();
        const loadTileJson = vi.fn(layer => Promise.resolve(tileJsonFor(layer)));
        const { stack, statuses } = makeStack(map, { loadTileJson, thumbs: { A: thumb('A'), B: thumb('B') } });
        stack.commit([A, B]);
        await flush();
        map.fire('error', { sourceId: 'f:A', error: { status: 404 } });
        map.fire('error', { sourceId: 'f:B', error: { status: 500 } });
        expect(stack.fulls.get('A').errors).toBe(0);
        expect(stack.fulls.get('B').errors).toBe(1);
        map.loaded.add('f:A');
        map.loaded.add('f:B');
        map.fire('idle');
        expect(stack.failed.has('A')).toBe(false);
        expect(stack.failed.has('B')).toBe(true);
        expect(statuses[statuses.length - 1]).toEqual({ loading: false, error: true, failed: 1, failedIds: ['B'] });
    });

    it('does not count errored tiles as loads and reports a failed tile as an error with retry', async () => {
        const map = fakeMap();
        const requests = [];
        const loadTileJson = vi.fn(layer => {
            const request = deferred();
            requests.push(request);
            return request.promise;
        });
        const { stack, statuses } = makeStack(map, { loadTileJson, thumbs: { A: thumb('A') } });
        stack.commit([A]);
        requests[0].resolve(tileJsonFor(A));
        await flush();
        map.fire('data', { sourceId: 'f:A', tile: { state: 'errored' } });
        map.fire('error', { sourceId: 'f:A', error: { status: 503 } });
        map.loaded.add('f:A');
        map.fire('idle');
        expect(stack.fulls.get('A')).toMatchObject({ loads: 0, errors: 1, loaded: true, failed: true });
        expect(stack.failed.has('A')).toBe(true);
        expect(statuses[statuses.length - 1]).toEqual({ loading: false, error: true, failed: 1, failedIds: ['A'] });

        await vi.advanceTimersByTimeAsync(FADE_MS + 500);
        expect(map.getLayer('p:A')).toBeTruthy();
        expect(map.getSource('p:A')).toBeTruthy();

        stack.retry();
        expect(loadTileJson).toHaveBeenCalledTimes(2);
        expect(stack.failed.has('A')).toBe(false);
        expect(statuses[statuses.length - 1]).toEqual({ loading: true, error: false, failed: 0, failedIds: [] });
        requests[1].resolve(tileJsonFor(A));
        await flush();
        map.fire('data', { sourceId: 'f:A', tile: { state: 'loaded' } });
        map.loaded.add('f:A');
        map.fire('idle');
        expect(stack.fulls.get('A')).toMatchObject({ loads: 1, errors: 0, loaded: true, failed: false });
        expect(stack.failed.has('A')).toBe(false);
        expect(statuses[statuses.length - 1]).toEqual({ loading: false, error: false, failed: 0, failedIds: [] });
    });

    it('ignores a 404 tile error with no failed tile', async () => {
        const map = fakeMap();
        const { stack, statuses } = await committed(map);
        map.fire('error', { sourceId: 'f:A', error: { status: 404 } });
        map.loaded.add('f:A');
        map.fire('idle');
        expect(stack.failed.has('A')).toBe(false);
        expect(statuses[statuses.length - 1]).toEqual({ loading: false, error: false, failed: 0, failedIds: [] });
    });

    it('does not count an errored tile data event as loaded and does not fail alone', async () => {
        const map = fakeMap();
        const { stack, statuses } = await committed(map);
        map.fire('data', { sourceId: 'f:A', tile: { state: 'errored' } });
        map.loaded.add('f:A');
        map.fire('idle');
        expect(stack.fulls.get('A').loads).toBe(0);
        expect(stack.failed.has('A')).toBe(false);
        expect(statuses[statuses.length - 1]).toEqual({ loading: false, error: false, failed: 0, failedIds: [] });
    });

    it('does not fail a sheet when a loaded tile arrives before a 503 error', async () => {
        const map = fakeMap();
        const { stack, statuses } = await committed(map);
        map.fire('data', { sourceId: 'f:A', tile: { state: 'loaded' } });
        map.fire('error', { sourceId: 'f:A', error: { status: 503 } });
        map.loaded.add('f:A');
        map.fire('idle');
        expect(stack.fulls.get('A')).toMatchObject({ loads: 1, errors: 1, failed: false });
        expect(stack.failed.has('A')).toBe(false);
        expect(statuses[statuses.length - 1]).toEqual({ loading: false, error: false, failed: 0, failedIds: [] });
    });

    it('fails a sheet when metadata data arrives without a tile and a tile error follows', async () => {
        const map = fakeMap();
        const { stack, statuses } = await committed(map);
        map.fire('data', { sourceId: 'f:A' });
        map.fire('error', { sourceId: 'f:A', error: { status: 500 } });
        map.loaded.add('f:A');
        map.fire('idle');
        expect(stack.fulls.get('A')).toMatchObject({ loads: 0, errors: 1, failed: true });
        expect(stack.failed.has('A')).toBe(true);
        expect(statuses[statuses.length - 1]).toEqual({ loading: false, error: true, failed: 1, failedIds: ['A'] });
    });

    it('reports failure when missing corners accompany failed real tiles', async () => {
        const map = fakeMap();
        const { stack, statuses } = await committed(map);
        map.fire('error', { sourceId: 'f:A', error: { status: 404 } });
        map.fire('data', { sourceId: 'f:A', tile: { state: 'errored' } });
        map.fire('error', { sourceId: 'f:A', error: { status: 503 } });
        map.loaded.add('f:A');
        map.fire('idle');
        expect(stack.failed.has('A')).toBe(true);
        expect(statuses[statuses.length - 1]).toEqual({ loading: false, error: true, failed: 1, failedIds: ['A'] });
    });

    it('fades a full sheet out and drops it, unless it is committed again in time', async () => {
        const map = fakeMap();
        const loadTileJson = vi.fn(layer => Promise.resolve(tileJsonFor(layer)));
        const { stack } = makeStack(map, { loadTileJson, thumbs: { A: thumb('A'), B: thumb('B') } });
        stack.commit([A]);
        await flush();
        expect(map.getSource('f:A')).toBeTruthy();
        stack.commit([B]);
        await flush();
        expect(map.paint['f:A|raster-opacity']).toBe(0);
        await vi.advanceTimersByTimeAsync(FADE_MS + 79);
        expect(map.getLayer('f:A')).toBeTruthy();
        await vi.advanceTimersByTimeAsync(1);
        expect(map.getLayer('f:A')).toBeUndefined();
        expect(map.getSource('f:A')).toBeUndefined();

        const map2 = fakeMap();
        const { stack: stack2 } = makeStack(map2, {
            loadTileJson: vi.fn(layer => Promise.resolve(tileJsonFor(layer))),
            thumbs: { A: thumb('A'), B: thumb('B') }
        });
        stack2.commit([A]);
        await flush();
        stack2.commit([B]);
        await flush();
        expect(map2.paint['f:A|raster-opacity']).toBe(0);
        stack2.commit([A]);
        await flush();
        await vi.advanceTimersByTimeAsync(FADE_MS + 80);
        expect(map2.getLayer('f:A')).toBeTruthy();
        expect(map2.getSource('f:A')).toBeTruthy();
    });

    it('sets opacity without a transition and restores the fade after 200 ms', async () => {
        const map = fakeMap();
        const loadTileJson = vi.fn(layer => Promise.resolve(tileJsonFor(layer)));
        const { stack } = makeStack(map, { loadTileJson, thumbs: { A: thumb('A'), B: thumb('B') } });
        stack.commit([A, B]);
        await flush();
        stack.setOpacity(0.5);
        ['p:A', 'p:B', 'f:A', 'f:B'].forEach(id => {
            expect(map.paint[`${id}|raster-opacity`]).toBe(0.5);
            expect(map.paint[`${id}|raster-opacity-transition`]).toEqual({ duration: 0, delay: 0 });
        });
        await vi.advanceTimersByTimeAsync(199);
        ['p:A', 'p:B', 'f:A', 'f:B'].forEach(id => {
            expect(map.paint[`${id}|raster-opacity-transition`]).toEqual({ duration: 0, delay: 0 });
        });
        await vi.advanceTimersByTimeAsync(1);
        ['p:A', 'p:B', 'f:A', 'f:B'].forEach(id => {
            expect(map.paint[`${id}|raster-opacity-transition`]).toEqual({ duration: FADE_MS, delay: 0 });
        });
    });

    it('gives each sheet its own opacity in the preview, during load and after commit', async () => {
        const map = fakeMap();
        const requests = new Map();
        const loadTileJson = vi.fn(layer => {
            const request = deferred();
            requests.set(layer.id, request);
            return request.promise;
        });
        const { stack } = makeStack(map, { loadTileJson, thumbs: { A: thumb('A'), B: thumb('B') } });
        stack.setOpacity({ A: 0.4, B: 0.8 });
        stack.show([A, B]);
        expect(map.getLayer('p:A').paint['raster-opacity']).toBe(0.4);
        expect(map.getLayer('p:B').paint['raster-opacity']).toBe(0.8);
        stack.commit([A, B]);
        expect(map.getLayer('p:A').paint['raster-opacity']).toBe(0.4);
        expect(map.getLayer('p:B').paint['raster-opacity']).toBe(0.8);
        requests.get('A').resolve(tileJsonFor(A));
        requests.get('B').resolve(tileJsonFor(B));
        await flush();
        await vi.advanceTimersByTimeAsync(16);
        expect(map.paint['f:A|raster-opacity']).toBe(0.4);
        expect(map.paint['f:B|raster-opacity']).toBe(0.8);
    });

    it('uses a per-sheet opacity changed while the TileJSON is loading or before the fade-in', async () => {
        const map = fakeMap();
        const requests = new Map();
        const loadTileJson = vi.fn(layer => {
            const request = deferred();
            requests.set(layer.id, request);
            return request.promise;
        });
        const { stack } = makeStack(map, { loadTileJson, thumbs: { A: thumb('A'), B: thumb('B') } });
        stack.setOpacity({ A: 0.3, B: 0.8 });
        stack.commit([A, B]);
        stack.setOpacity({ A: 0.6, B: 0.8 });
        expect(map.paint['p:A|raster-opacity']).toBe(0.6);
        requests.get('B').resolve(tileJsonFor(B));
        await flush();
        stack.setOpacity({ A: 0.6, B: 0.5 });
        requests.get('A').resolve(tileJsonFor(A));
        await flush();
        await vi.advanceTimersByTimeAsync(16);
        expect(map.paint['f:A|raster-opacity']).toBe(0.6);
        expect(map.paint['f:B|raster-opacity']).toBe(0.5);
    });

    it('gives a new sheet its own opacity when setOpacity comes before show and commit', async () => {
        const map = fakeMap();
        const loadTileJson = vi.fn(layer => Promise.resolve(tileJsonFor(layer)));
        const { stack } = makeStack(map, { loadTileJson, thumbs: { A: thumb('A'), B: thumb('B') } });
        stack.commit([A]);
        await flush();
        await vi.advanceTimersByTimeAsync(16);
        stack.setOpacity({ A: 0.4, B: 0.65 });
        stack.show([A, B]);
        expect(map.getLayer('p:B').paint['raster-opacity']).toBe(0.65);
        stack.commit([A, B]);
        await flush();
        await vi.advanceTimersByTimeAsync(16);
        expect(map.paint['f:B|raster-opacity']).toBe(0.65);
        expect(map.paint['f:A|raster-opacity']).toBe(0.4);
    });

    it('hides preview and full rasters and restores per-sheet opacities without reloading', async () => {
        const map = fakeMap();
        const requests = new Map();
        const loadTileJson = vi.fn(layer => {
            const request = deferred();
            requests.set(layer.id, request);
            return request.promise;
        });
        const { stack } = makeStack(map, { loadTileJson, thumbs: { A: thumb('A'), B: thumb('B') } });
        stack.setOpacity({ A: 0.4, B: 0.8 });
        stack.commit([A, B]);
        expect(map.getLayer('p:A').paint['raster-opacity']).toBe(0.4);
        expect(map.getLayer('p:B').paint['raster-opacity']).toBe(0.8);
        stack.setOpacity(0);
        ['p:A', 'p:B'].forEach(id => {
            expect(map.paint[`${id}|raster-opacity`]).toBe(0);
        });

        requests.get('A').resolve(tileJsonFor(A));
        requests.get('B').resolve(tileJsonFor(B));
        await flush();
        await vi.advanceTimersByTimeAsync(16);
        ['f:A', 'f:B'].forEach(id => {
            expect(map.getLayer(id)).toBeTruthy();
            expect(map.paint[`${id}|raster-opacity`]).toBe(0);
        });
        ['p:A', 'p:B'].forEach(id => {
            expect(map.paint[`${id}|raster-opacity`]).toBe(0);
        });

        const sourceA = map.getSource('f:A');
        const sourceB = map.getSource('f:B');
        const sourceCount = map.sources.size;
        const layerCount = map.layers.length;
        const addSource = vi.spyOn(map, 'addSource');
        const removeSource = vi.spyOn(map, 'removeSource');
        stack.setOpacity({ A: 0.45, B: 0.75 });
        expect(map.paint['p:A|raster-opacity']).toBe(0.45);
        expect(map.paint['f:A|raster-opacity']).toBe(0.45);
        expect(map.paint['p:B|raster-opacity']).toBe(0.75);
        expect(map.paint['f:B|raster-opacity']).toBe(0.75);
        expect(map.getSource('f:A')).toBe(sourceA);
        expect(map.getSource('f:B')).toBe(sourceB);
        expect(map.sources.size).toBe(sourceCount);
        expect(map.layers).toHaveLength(layerCount);
        expect(loadTileJson).toHaveBeenCalledTimes(2);
        expect(addSource).not.toHaveBeenCalled();
        expect(removeSource).not.toHaveBeenCalled();
    });

    it('adds late previews and full sheets at zero opacity while hidden', async () => {
        const map = fakeMap();
        const thumbA = thumb('A');
        const thumbs = {};
        let resolveThumb;
        const loadThumb = vi.fn(() => new Promise(resolve => {
            resolveThumb = () => {
                thumbs.A = thumbA;
                resolve(thumbA);
            };
        }));
        const request = deferred();
        const loadTileJson = vi.fn(() => request.promise);
        const { stack } = makeStack(map, {
            loadTileJson,
            thumbFor: id => thumbs[id] || null,
            loadThumb
        });
        stack.setOpacity({ A: 0.6 });
        stack.setOpacity(0);
        stack.show([A]);
        stack.commit([A]);
        expect(loadThumb).toHaveBeenCalledTimes(1);
        expect(loadTileJson).toHaveBeenCalledTimes(1);
        resolveThumb();
        await flush();
        expect(map.getLayer('p:A').paint['raster-opacity']).toBe(0);

        request.resolve(tileJsonFor(A));
        await flush();
        await vi.advanceTimersByTimeAsync(16);
        expect(map.getLayer('f:A')).toBeTruthy();
        expect(map.paint['f:A|raster-opacity']).toBe(0);
        stack.setOpacity({ A: 0.6 });
        expect(map.paint['p:A|raster-opacity']).toBe(0.6);
        expect(map.paint['f:A|raster-opacity']).toBe(0.6);
        expect(loadThumb).toHaveBeenCalledTimes(1);
        expect(loadTileJson).toHaveBeenCalledTimes(1);
    });

    it('setOpacity writes only the sheets whose opacity changed', async () => {
        const map = fakeMap();
        const { stack } = makeStack(map, { thumbs: { A: thumb('A'), B: thumb('B') } });
        stack.commit([A, B]);
        await flush();
        await vi.advanceTimersByTimeAsync(16);
        const spy = vi.spyOn(map, 'setPaintProperty');
        stack.setOpacity({ A: 0.5 });
        expect(Array.from(new Set(spy.mock.calls.map(call => call[0]))).sort()).toEqual(['f:A', 'p:A']);
        expect(map.paint['f:A|raster-opacity']).toBe(0.5);
        expect(map.paint['f:B|raster-opacity']).toBe(1);
        spy.mockClear();
        await vi.advanceTimersByTimeAsync(200);
        expect(Array.from(new Set(spy.mock.calls.map(call => call[0]))).sort()).toEqual(['f:A', 'p:A']);
        spy.mockClear();
        stack.setOpacity({ A: 0.5, B: 1 });
        expect(spy).not.toHaveBeenCalled();
    });

    it('restores transitions for both sheets after two quick setOpacity calls with different objects', async () => {
        const map = fakeMap();
        const { stack } = makeStack(map, { thumbs: { A: thumb('A'), B: thumb('B') } });
        stack.commit([A, B]);
        await flush();
        await vi.advanceTimersByTimeAsync(16);
        stack.setOpacity({ A: 0.5, B: 1 });
        await vi.advanceTimersByTimeAsync(100);
        stack.setOpacity({ A: 0.5, B: 0.4 });
        ['p:A', 'p:B', 'f:A', 'f:B'].forEach(id => {
            expect(map.paint[`${id}|raster-opacity-transition`]).toEqual({ duration: 0, delay: 0 });
        });
        await vi.advanceTimersByTimeAsync(199);
        ['p:A', 'p:B', 'f:A', 'f:B'].forEach(id => {
            expect(map.paint[`${id}|raster-opacity-transition`]).toEqual({ duration: 0, delay: 0 });
        });
        await vi.advanceTimersByTimeAsync(1);
        ['p:A', 'p:B', 'f:A', 'f:B'].forEach(id => {
            expect(map.paint[`${id}|raster-opacity-transition`]).toEqual({ duration: FADE_MS, delay: 0 });
        });
    });

    it('does not revive a fading sheet when setOpacity changes', async () => {
        const map = fakeMap();
        const loadTileJson = vi.fn(layer => Promise.resolve(tileJsonFor(layer)));
        const { stack } = makeStack(map, { loadTileJson, thumbs: { A: thumb('A'), B: thumb('B') } });
        stack.commit([A]);
        await flush();
        await vi.advanceTimersByTimeAsync(16);
        stack.show([B]);
        expect(map.paint['f:A|raster-opacity']).toBe(0);
        stack.setOpacity({ A: 0.8, B: 0.4 });
        expect(map.paint['f:A|raster-opacity']).toBe(0);
        expect(map.paint['p:B|raster-opacity']).toBe(0.4);
    });

    it('still accepts a single number for all sheets', async () => {
        const map = fakeMap();
        const { stack } = makeStack(map, { thumbs: { A: thumb('A'), B: thumb('B') } });
        stack.setOpacity({ A: 0.4, B: 0.8 });
        stack.commit([A, B]);
        await flush();
        await vi.advanceTimersByTimeAsync(16);
        stack.setOpacity(0.6);
        ['p:A', 'p:B', 'f:A', 'f:B'].forEach(id => {
            expect(map.paint[`${id}|raster-opacity`]).toBe(0.6);
        });
    });

    it('restacks a reordered set without adding or removing sources or reloading', async () => {
        const map = fakeMap();
        const loadTileJson = vi.fn(layer => Promise.resolve(tileJsonFor(layer)));
        const { stack } = makeStack(map, { loadTileJson, thumbs: { A: thumb('A'), B: thumb('B') } });
        stack.commit([A, B]);
        await flush();
        await vi.advanceTimersByTimeAsync(16);
        const addSource = vi.spyOn(map, 'addSource');
        const removeSource = vi.spyOn(map, 'removeSource');
        const addLayer = vi.spyOn(map, 'addLayer');
        const removeLayer = vi.spyOn(map, 'removeLayer');
        stack.commit([B, A]);
        await flush();
        expect(loadTileJson).toHaveBeenCalledTimes(2);
        expect(addSource).not.toHaveBeenCalled();
        expect(removeSource).not.toHaveBeenCalled();
        expect(addLayer).not.toHaveBeenCalled();
        expect(removeLayer).not.toHaveBeenCalled();
        expect(map.layers.map(layer => layer.id).filter(id => /^[pf]:/.test(id))).toEqual(['p:B', 'f:B', 'p:A', 'f:A']);
        expect(map.paint['f:A|raster-opacity']).toBe(1);
        expect(map.paint['f:B|raster-opacity']).toBe(1);
    });

    it('keeps hidden sheets dimmed across a restack and restores them without new sources or loads', async () => {
        const map = fakeMap();
        const loadTileJson = vi.fn(layer => Promise.resolve(tileJsonFor(layer)));
        const { stack } = makeStack(map, { loadTileJson, thumbs: { A: thumb('A'), B: thumb('B') } });
        stack.setOpacity({ A: 0.4, B: 0.8 });
        stack.commit([A, B]);
        await flush();
        await vi.advanceTimersByTimeAsync(16);
        const sourceA = map.getSource('f:A');
        const sourceB = map.getSource('f:B');
        const addSource = vi.spyOn(map, 'addSource');
        const removeSource = vi.spyOn(map, 'removeSource');
        stack.setOpacity(0);
        stack.commit([B, A]);
        await flush();
        expect(map.paint['f:A|raster-opacity']).toBe(0);
        expect(map.paint['f:B|raster-opacity']).toBe(0);
        expect(map.getLayer('f:A')).toBeTruthy();
        expect(map.getLayer('f:B')).toBeTruthy();
        stack.setOpacity({ A: 0.45, B: 0.75 });
        expect(map.paint['f:A|raster-opacity']).toBe(0.45);
        expect(map.paint['f:B|raster-opacity']).toBe(0.75);
        expect(map.getSource('f:A')).toBe(sourceA);
        expect(map.getSource('f:B')).toBe(sourceB);
        expect(loadTileJson).toHaveBeenCalledTimes(2);
        expect(addSource).not.toHaveBeenCalled();
        expect(removeSource).not.toHaveBeenCalled();
    });

    it('restacks a three-way swap that brings the bottom year to the top', async () => {
        const C = { id: 'C', bounds: [9, 10, 11, 12] };
        const map = fakeMap();
        const loadTileJson = vi.fn(layer => Promise.resolve(tileJsonFor(layer)));
        const { stack } = makeStack(map, {
            loadTileJson,
            thumbs: { A: thumb('A'), B: thumb('B'), C: thumb('C') }
        });
        stack.commit([A, B, C]);
        await flush();
        await vi.advanceTimersByTimeAsync(16);
        const addSource = vi.spyOn(map, 'addSource');
        const removeSource = vi.spyOn(map, 'removeSource');
        const addLayer = vi.spyOn(map, 'addLayer');
        const removeLayer = vi.spyOn(map, 'removeLayer');
        stack.commit([C, B, A]);
        await flush();
        expect(loadTileJson).toHaveBeenCalledTimes(3);
        expect(addSource).not.toHaveBeenCalled();
        expect(removeSource).not.toHaveBeenCalled();
        expect(addLayer).not.toHaveBeenCalled();
        expect(removeLayer).not.toHaveBeenCalled();
        expect(map.layers.map(layer => layer.id).filter(id => /^[pf]:/.test(id)))
            .toEqual(['p:C', 'f:C', 'p:B', 'f:B', 'p:A', 'f:A']);
        expect(map.paint['f:A|raster-opacity']).toBe(1);
        expect(map.paint['f:B|raster-opacity']).toBe(1);
        expect(map.paint['f:C|raster-opacity']).toBe(1);
    });

    it('reports failed sheet ids in drawing order and notices id changes without duplicates', async () => {
        const map = fakeMap();
        const loadTileJson = vi.fn(() => Promise.reject(new Error('tilejson 500')));
        const { stack, statuses } = makeStack(map, { loadTileJson });
        stack.commit([B, A]);
        await flush();
        expect(statuses[statuses.length - 1]).toEqual({
            loading: false, error: true, failed: 2, failedIds: ['B', 'A']
        });
        const count = statuses.length;
        stack.commit([A, B]);
        expect(statuses).toHaveLength(count + 1);
        expect(statuses[statuses.length - 1]).toEqual({
            loading: false, error: true, failed: 2, failedIds: ['A', 'B']
        });
        stack.report();
        stack.commit([A, B]);
        expect(statuses).toHaveLength(count + 1);
    });

    it('disables the stack completely and ignores show while disabled', async () => {
        const map = fakeMap();
        const loadTileJson = vi.fn(layer => Promise.resolve(tileJsonFor(layer)));
        const { stack, statuses } = makeStack(map, { loadTileJson, thumbs: { A: thumb('A'), B: thumb('B') } });
        stack.commit([A, B]);
        await flush();
        expect(map.getLayer('f:A')).toBeTruthy();
        expect(map.getLayer('f:B')).toBeTruthy();
        expect(map.getLayer('p:A')).toBeTruthy();
        expect(map.getLayer('p:B')).toBeTruthy();
        stack.setEnabled(false);
        expect(statuses[statuses.length - 1]).toEqual({ loading: false, error: false, failed: 0, failedIds: [] });
        expect(map.paint[`${FRAME_CASING}|line-opacity`]).toBe(0);
        expect(map.paint[`${FRAME_LINE}|line-opacity`]).toBe(0);
        expect(map.getLayer('p:A')).toBeUndefined();
        expect(map.getLayer('p:B')).toBeUndefined();
        await vi.advanceTimersByTimeAsync(FADE_MS + 80);
        ['A', 'B'].forEach(id => {
            expect(map.getLayer(`f:${id}`)).toBeUndefined();
            expect(map.getSource(`f:${id}`)).toBeUndefined();
        });
        stack.show([A]);
        expect(map.layers.some(layer => layer.id === 'p:A' || layer.id === 'f:A')).toBe(false);
        expect(map.sources.has('p:A')).toBe(false);
        expect(map.sources.has('f:A')).toBe(false);
    });

    it('shows the frame and fades it after 1800 ms unless held', async () => {
        const map = fakeMap();
        const { stack } = makeStack(map);
        stack.frame([A]);
        expect(map.paint[`${FRAME_LINE}|line-opacity`]).toBe(1);
        expect(map.paint[`${FRAME_CASING}|line-opacity`]).toBe(0.9);
        const data = map.getSource(FRAME_SOURCE).data;
        expect(data.features).toHaveLength(1);
        expect(data.features[0].geometry.coordinates[0]).toEqual([[1, 2], [3, 2], [3, 4], [1, 4], [1, 2]]);
        await vi.advanceTimersByTimeAsync(1799);
        expect(map.paint[`${FRAME_LINE}|line-opacity`]).toBe(1);
        await vi.advanceTimersByTimeAsync(1);
        expect(map.paint[`${FRAME_LINE}|line-opacity`]).toBe(0);
        expect(map.paint[`${FRAME_CASING}|line-opacity`]).toBe(0);
        stack.frame([A], { hold: true });
        expect(map.paint[`${FRAME_LINE}|line-opacity`]).toBe(1);
        await vi.advanceTimersByTimeAsync(1800);
        expect(map.paint[`${FRAME_LINE}|line-opacity`]).toBe(1);
    });

    it('suppresses frame outlines while hidden and restores them until the normal timer fades', async () => {
        const map = fakeMap();
        const { stack } = makeStack(map);
        stack.frame([A]);
        expect(map.paint[`${FRAME_LINE}|line-opacity`]).toBe(1);
        expect(map.paint[`${FRAME_CASING}|line-opacity`]).toBe(0.9);
        stack.setOpacity(0);
        expect(map.paint[`${FRAME_LINE}|line-opacity`]).toBe(0);
        expect(map.paint[`${FRAME_CASING}|line-opacity`]).toBe(0);
        expect(map.getSource(FRAME_SOURCE).data.features).toHaveLength(1);
        stack.setOpacity(0.5);
        expect(map.paint[`${FRAME_LINE}|line-opacity`]).toBe(1);
        expect(map.paint[`${FRAME_CASING}|line-opacity`]).toBe(0.9);
        await vi.advanceTimersByTimeAsync(1799);
        expect(map.paint[`${FRAME_LINE}|line-opacity`]).toBe(1);
        await vi.advanceTimersByTimeAsync(1);
        expect(map.paint[`${FRAME_LINE}|line-opacity`]).toBe(0);
        expect(map.paint[`${FRAME_CASING}|line-opacity`]).toBe(0);

        stack.setOpacity(0);
        stack.frame([B]);
        expect(map.paint[`${FRAME_LINE}|line-opacity`]).toBe(0);
        expect(map.getSource(FRAME_SOURCE).data.features).toHaveLength(1);
        stack.setOpacity(1);
        expect(map.paint[`${FRAME_LINE}|line-opacity`]).toBe(1);
        await vi.advanceTimersByTimeAsync(1800);
        expect(map.paint[`${FRAME_LINE}|line-opacity`]).toBe(0);
    });

    it('destroys listeners and timers and ignores answers after destroy', async () => {
        const map = fakeMap();
        const onSpy = vi.spyOn(map, 'on');
        const offSpy = vi.spyOn(map, 'off');
        const removeLayerSpy = vi.spyOn(map, 'removeLayer');
        const removeSourceSpy = vi.spyOn(map, 'removeSource');
        const setPaintSpy = vi.spyOn(map, 'setPaintProperty');
        const addLayerSpy = vi.spyOn(map, 'addLayer');
        const addSourceSpy = vi.spyOn(map, 'addSource');
        const moveLayerSpy = vi.spyOn(map, 'moveLayer');
        const requests = { A: [], B: [] };
        const loadTileJson = vi.fn(layer => {
            const request = deferred();
            requests[layer.id].push(request);
            return request.promise;
        });
        const { stack, statuses } = makeStack(map, { loadTileJson, thumbs: { A: thumb('A'), B: thumb('B') } });
        stack.commit([A]);
        requests.A[0].resolve(tileJsonFor(A));
        await flush();
        stack.commit([B]);
        stack.frame([A]);
        stack.setOpacity(0.5);
        const statusCount = statuses.length;
        stack.destroy();
        onSpy.mock.calls.forEach(([type, fn]) => {
            expect(offSpy).toHaveBeenCalledWith(type, fn);
        });
        expect(onSpy.mock.calls.map(call => call[0]).sort()).toEqual(['data', 'error', 'idle']);
        removeLayerSpy.mockClear();
        removeSourceSpy.mockClear();
        setPaintSpy.mockClear();
        addLayerSpy.mockClear();
        addSourceSpy.mockClear();
        moveLayerSpy.mockClear();
        await vi.advanceTimersByTimeAsync(5000);
        expect(removeLayerSpy).not.toHaveBeenCalled();
        expect(removeSourceSpy).not.toHaveBeenCalled();
        expect(setPaintSpy).not.toHaveBeenCalled();
        expect(addLayerSpy).not.toHaveBeenCalled();
        expect(addSourceSpy).not.toHaveBeenCalled();
        expect(moveLayerSpy).not.toHaveBeenCalled();
        requests.B[0].resolve(tileJsonFor(B));
        await flush();
        expect(map.getSource('f:B')).toBeUndefined();
        expect(map.getLayer('f:B')).toBeUndefined();
        expect(statuses).toHaveLength(statusCount);
        stack.show([A]);
        stack.commit([A]);
        stack.frame([A]);
        stack.setOpacity(0.75);
        stack.setEnabled(false);
        stack.retry();
        stack.report();
        stack.load(A);
        expect(removeLayerSpy).not.toHaveBeenCalled();
        expect(setPaintSpy).not.toHaveBeenCalled();
        expect(addLayerSpy).not.toHaveBeenCalled();
        expect(addSourceSpy).not.toHaveBeenCalled();
        expect(loadTileJson).toHaveBeenCalledTimes(2);
        expect(statuses).toHaveLength(statusCount);
    });

    it('cancels a waiting animation frame with cancelFrame, never with clearTimeout', async () => {
        // Browser timeout and frame ids share numbers: clearTimeout(frameId) could cancel someone else's timeout.
        const map = fakeMap();
        const timers = {
            setTimeout: vi.fn(() => 500),
            clearTimeout: vi.fn(),
            nextFrame: vi.fn(() => 77),
            cancelFrame: vi.fn()
        };
        const stack = new Yigin(map, {
            loadTileJson: layer => Promise.resolve(tileJsonFor(layer)),
            loadThumb: () => Promise.resolve(null),
            thumbFor: () => null,
            hiDpi: () => false,
            timers
        });
        stack.commit([A]);
        await flush();
        expect(timers.nextFrame).toHaveBeenCalledTimes(1);
        stack.destroy();
        expect(timers.cancelFrame).toHaveBeenCalledWith(77);
        expect(timers.clearTimeout).not.toHaveBeenCalledWith(77);
    });
});

describe('sameSheets', () => {
    it('compares ids in order and handles null or undefined', () => {
        expect(sameSheets([A, B], [A, B])).toBe(true);
        expect(sameSheets([A, B], [B, A])).toBe(false);
        expect(sameSheets([A], [A, B])).toBe(false);
        expect(sameSheets([A, B], [A])).toBe(false);
        expect(sameSheets([A], [{ id: 'B' }])).toBe(false);
        expect(sameSheets(null, null)).toBe(true);
        expect(sameSheets(undefined, [])).toBe(true);
        expect(sameSheets([], undefined)).toBe(true);
        expect(sameSheets(null, [A])).toBe(false);
        expect(sameSheets([A], null)).toBe(false);
    });
});
