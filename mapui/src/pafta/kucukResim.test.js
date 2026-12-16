import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { TILE, thumbGrid } from './karolar';

vi.mock('../services/mapSourceService', async importOriginal => {
    const actual = await importOriginal();
    return { ...actual, createSourceSpec: vi.fn() };
});

const ULUS = [32.845, 39.935, 32.865, 39.95];
const layer = id => ({ id, source: `source-${id}`, bounds: ULUS });
const tileJson = item => ({
    tiles: ['https://example.test/tiles/{z}/{x}/{y}.jpg'],
    minzoom: 10,
    maxzoom: 20,
    bounds: item.bounds
});
const mapboxSource = item => ({
    sourceId: item.id,
    kind: 'mapbox',
    description: item.source,
    spec: {
        type: 'raster',
        url: `https://example.test/${item.source}.json`,
        tileSize: 256
    }
});

const response = (body, ok = true, status = 200) => Promise.resolve({
    ok,
    status,
    json: async () => body,
    blob: async () => ({ size: 1 })
});

const isManifest = address => address.endsWith('thumbs/index.json');
const isTileJson = address => /^https:\/\/example\.test\/source-[^/]+\.json$/.test(address);
const isTile = address => address.startsWith('https://example.test/tiles/');

function stubEnvironment(route, size = { width: 256, height: 256 }) {
    const bitmaps = [];
    const canvases = [];
    const fetchMock = vi.fn(address => route(address));
    vi.stubGlobal('fetch', fetchMock);
    vi.stubGlobal('createImageBitmap', vi.fn(async () => {
        const bitmap = { width: size.width, height: size.height, close: vi.fn() };
        bitmaps.push(bitmap);
        return bitmap;
    }));
    vi.stubGlobal('document', {
        createElement: vi.fn(() => {
            const context = { drawImage: vi.fn() };
            const canvas = { width: 0, height: 0, getContext: () => context };
            canvases.push({ canvas, context });
            return canvas;
        })
    });
    return { fetchMock, bitmaps, canvases };
}

const settle = async () => {
    for (let i = 0; i < 30; i++) await Promise.resolve();
};

describe('kucukResim', () => {
    beforeEach(async () => {
        vi.resetModules();
        const { createSourceSpec } = await import('../services/mapSourceService');
        createSourceSpec.mockImplementation(mapboxSource);
    });

    afterEach(() => {
        vi.unstubAllGlobals();
    });

    it('resolves null and fetches nothing for a missing layer or bounds', async () => {
        const { fetchMock } = stubEnvironment(() => response(null, false, 404));
        const { loadThumb, thumbFor } = await import('./kucukResim');
        await expect(loadThumb(null)).resolves.toBeNull();
        await expect(loadThumb({ id: 'bos', source: 'bos' })).resolves.toBeNull();
        expect(fetchMock).not.toHaveBeenCalled();
        expect(thumbFor('bos')).toBeNull();
    });

    it('loads sheets from the manifest and fetches the manifest once for several layers', async () => {
        const coordinatesA = [[32.84, 39.95], [32.87, 39.95], [32.87, 39.93], [32.84, 39.93]];
        const coordinatesB = [[32.80, 39.95], [32.83, 39.95], [32.83, 39.93], [32.80, 39.93]];
        const manifest = {
            version: 1,
            sheets: {
                a: { file: 'a.webp', coordinates: coordinatesA },
                b: { file: 'b.webp', coordinates: coordinatesB }
            }
        };
        const { fetchMock, bitmaps } = stubEnvironment(address => {
            if (isManifest(address)) return response(manifest);
            if (address.endsWith('thumbs/a.webp') || address.endsWith('thumbs/b.webp')) return response(null);
            return response(null, false, 404);
        });
        const { loadThumb, thumbFor } = await import('./kucukResim');
        const [thumbA, thumbB] = await Promise.all([loadThumb(layer('a')), loadThumb(layer('b'))]);
        const addresses = fetchMock.mock.calls.map(([address]) => address);
        expect(addresses.filter(isManifest)).toHaveLength(1);
        expect(addresses.some(address => address.endsWith('thumbs/a.webp'))).toBe(true);
        expect(addresses.some(address => address.endsWith('thumbs/b.webp'))).toBe(true);
        expect(thumbA.coordinates).toEqual(coordinatesA);
        expect(thumbB.coordinates).toEqual(coordinatesB);
        expect(thumbA.canvas.width).toBe(256);
        expect(thumbA.canvas.height).toBe(256);
        expect(thumbFor('a')).toBe(thumbA);
        expect(thumbFor('b')).toBe(thumbB);
        expect(bitmaps).toHaveLength(2);
        bitmaps.forEach(bitmap => expect(bitmap.close).toHaveBeenCalledTimes(1));
    });

    it('stitches a sheet without a manifest entry from its TileJSON tiles', async () => {
        const item = layer('a');
        const tj = tileJson(item);
        const grid = thumbGrid(item.bounds, tj);
        const tileCalls = [];
        stubEnvironment(address => {
            if (isManifest(address)) return response({ version: 1, sheets: {} });
            if (isTileJson(address)) return response(tj);
            if (isTile(address)) {
                tileCalls.push(address);
                return response(null);
            }
            return response(null, false, 404);
        });
        const { loadThumb, thumbFor } = await import('./kucukResim');
        const thumb = await loadThumb(item);
        expect(thumb).not.toBeNull();
        expect(thumb.coordinates).toHaveLength(4);
        expect(thumbFor('a')).toBe(thumb);
        const expected = [];
        for (let x = grid.x0; x <= grid.x1; x++) {
            for (let y = grid.y0; y <= grid.y1; y++) expected.push(`${grid.z}/${x}/${y}`);
        }
        const fetched = tileCalls.map(address => {
            const match = /\/tiles\/(\d+)\/(\d+)\/(\d+)\.webp(?:\?|$)/.exec(address);
            expect(match).not.toBeNull();
            return `${Number(match[1])}/${Number(match[2])}/${Number(match[3])}`;
        });
        expect(fetched.sort()).toEqual(expected.sort());
    });

    it('stitches a sheet when the manifest answers 404', async () => {
        const item = layer('a2');
        const tj = tileJson(item);
        const grid = thumbGrid(item.bounds, tj);
        const tileCalls = [];
        stubEnvironment(address => {
            if (isManifest(address)) return response(null, false, 404);
            if (isTileJson(address)) return response(tj);
            if (isTile(address)) {
                tileCalls.push(address);
                return response(null);
            }
            return response(null, false, 404);
        });
        const { loadThumb } = await import('./kucukResim');
        const thumb = await loadThumb(item);
        expect(thumb).not.toBeNull();
        expect(tileCalls).toHaveLength((grid.x1 - grid.x0 + 1) * (grid.y1 - grid.y0 + 1));
    });

    it('returns null when every tile fails and tries again on the next load', async () => {
        const item = layer('a3');
        const tj = tileJson(item);
        let tilesOk = false;
        let tileFetches = 0;
        stubEnvironment(address => {
            if (isManifest(address)) return response({ version: 1, sheets: {} });
            if (isTileJson(address)) return response(tj);
            if (isTile(address)) {
                tileFetches++;
                return tilesOk ? response(null) : response(null, false, 500);
            }
            return response(null, false, 404);
        });
        const { loadThumb, thumbFor } = await import('./kucukResim');
        await expect(loadThumb(item)).resolves.toBeNull();
        expect(thumbFor('a3')).toBeNull();
        const afterFailure = tileFetches;
        tilesOk = true;
        const thumb = await loadThumb(item);
        expect(thumb).not.toBeNull();
        expect(thumbFor('a3')).toBe(thumb);
        expect(tileFetches).toBeGreaterThan(afterFailure);
    });

    it('shares one job between two concurrent calls for the same layer', async () => {
        const manifest = {
            version: 1,
            sheets: { a4: { file: 'a4.webp', coordinates: [[1, 2], [3, 2], [3, 4], [1, 4]] } }
        };
        const { fetchMock } = stubEnvironment(address => {
            if (isManifest(address)) return response(manifest);
            if (address.endsWith('thumbs/a4.webp')) return response(null);
            return response(null, false, 404);
        });
        const { loadThumb } = await import('./kucukResim');
        const item = layer('a4');
        const first = loadThumb(item);
        const second = loadThumb(item);
        expect(second).toBe(first);
        const [one, two] = await Promise.all([first, second]);
        expect(one).not.toBeNull();
        expect(two).toBe(one);
        const addresses = fetchMock.mock.calls.map(([address]) => address);
        expect(addresses.filter(isManifest)).toHaveLength(1);
        expect(addresses.filter(address => address.endsWith('thumbs/a4.webp'))).toHaveLength(1);
    });

    it('prefetches ten layers four at a time in the given order', async () => {
        const layers = Array.from({ length: 10 }, (_, index) => layer(`p${index}`));
        const sheets = {};
        layers.forEach((item, index) => {
            sheets[item.id] = { file: `p${index}.webp`, coordinates: [[0, 0], [1, 0], [1, 1], [0, 1]] };
        });
        const manifest = { version: 1, sheets };
        const started = [];
        const pending = new Map();
        let active = 0;
        let maxActive = 0;
        const track = promise => {
            active++;
            maxActive = Math.max(maxActive, active);
            return promise.finally(() => {
                active--;
            });
        };
        stubEnvironment(address => {
            if (isManifest(address)) return track(response(manifest));
            const match = /thumbs\/(p\d+)\.webp$/.exec(address);
            if (!match) return track(response(null, false, 404));
            const id = match[1];
            started.push(id);
            let release;
            const wait = new Promise(resolve => {
                release = () => resolve({
                    ok: true,
                    status: 200,
                    json: async () => null,
                    blob: async () => ({ size: 1 })
                });
            });
            pending.set(id, release);
            return track(wait);
        });
        const { prefetchThumbs, thumbFor } = await import('./kucukResim');
        const all = prefetchThumbs(layers);
        await settle();
        expect(started).toEqual(['p0', 'p1', 'p2', 'p3']);
        expect(maxActive).toBe(4);
        const release = async id => {
            const done = pending.get(id);
            expect(done).toBeTypeOf('function');
            pending.delete(id);
            done();
            await settle();
        };
        await release('p2');
        expect(started).toEqual(['p0', 'p1', 'p2', 'p3', 'p4']);
        await release('p0');
        await release('p3');
        expect(started).toEqual(['p0', 'p1', 'p2', 'p3', 'p4', 'p5', 'p6']);
        expect(maxActive).toBe(4);
        while (started.length < 10) {
            await release(pending.keys().next().value);
        }
        expect(started).toEqual(layers.map(item => item.id));
        expect(maxActive).toBe(4);
        [...pending.keys()].forEach(id => {
            const done = pending.get(id);
            pending.delete(id);
            done();
        });
        await all;
        expect(maxActive).toBe(4);
        layers.forEach(item => expect(thumbFor(item.id)).not.toBeNull());
    });

    it('falls back to stitching when the manifest request rejects', async () => {
        const item = layer('a5');
        const tj = tileJson(item);
        const grid = thumbGrid(item.bounds, tj);
        const tileCalls = [];
        stubEnvironment(address => {
            if (isManifest(address)) return Promise.reject(new Error('offline thumbs/index.json'));
            if (isTileJson(address)) return response(tj);
            if (isTile(address)) {
                tileCalls.push(address);
                return response(null);
            }
            return response(null, false, 404);
        });
        const { loadThumb, thumbFor } = await import('./kucukResim');
        const thumb = await loadThumb(item);
        expect(thumb).not.toBeNull();
        expect(thumbFor('a5')).toBe(thumb);
        expect(tileCalls).toHaveLength((grid.x1 - grid.x0 + 1) * (grid.y1 - grid.y0 + 1));
    });

    it('stitches custom sources with resolved bounds and unchanged tile URLs', async () => {
        const item = layer('a6');
        const customBounds = [30, 40, 31, 41];
        const actual = await vi.importActual('../services/mapSourceService');
        const { createSourceSpec } = await import('../services/mapSourceService');
        createSourceSpec.mockImplementation(target => actual.createSourceSpec(target, {
            env: { VITE_MAPBOX_TOKEN: 'SECRET-TEST-TOKEN' },
            overrides: {
                [item.id]: {
                    url: 'https://tiles.test/custom.json',
                    tileSize: 512,
                    bounds: customBounds,
                    attribution: 'Test'
                }
            }
        }));
        const tj = {
            tiles: ['https://tiles.test/{z}/{x}/{y}.png?x=1'],
            minzoom: 0,
            maxzoom: 22,
            bounds: [10, 10, 20, 20]
        };
        const grid = thumbGrid(customBounds, tj);
        const tileCalls = [];
        const { canvases } = stubEnvironment(address => {
            if (isManifest(address)) return response({ version: 1, sheets: {} });
            if (address === 'https://tiles.test/custom.json') return response(tj);
            if (address.startsWith('https://tiles.test/')) {
                tileCalls.push(address);
                return response(null);
            }
            return response(null, false, 404);
        }, { width: 512, height: 512 });
        const { loadThumb } = await import('./kucukResim');
        const thumb = await loadThumb(item);
        expect(thumb).not.toBeNull();
        const expected = [];
        for (let x = grid.x0; x <= grid.x1; x++) {
            for (let y = grid.y0; y <= grid.y1; y++) {
                expected.push(`https://tiles.test/${grid.z}/${x}/${y}.png?x=1`);
            }
        }
        expect(tileCalls.slice().sort()).toEqual(expected.sort());
        expect(tileCalls.every(address => !address.includes('.webp'))).toBe(true);
        expect(item.bounds).toEqual(ULUS);
        const drawCall = canvases[canvases.length - 1].context.drawImage.mock.calls[0];
        expect(drawCall[3]).toBe(TILE);
        expect(drawCall[4]).toBe(TILE);
    });

    // ---- one download per file, a queue the newest call replaces (design F.3) ----------------

    const manifestOf = ids => ({
        version: 1,
        sheets: Object.fromEntries(ids.map(id => [id, { file: `${id}.webp`, coordinates: [[0, 1], [1, 1], [1, 0], [0, 0]] }]))
    });
    const fileCalls = fetchMock => fetchMock.mock.calls.map(call => call[0]).filter(address => address.endsWith('.webp'));

    it('gives the map and an <img> the same single download', async () => {
        const { fetchMock } = stubEnvironment(address => (isManifest(address) ? response(manifestOf(['a'])) : response(null)));
        const objectUrl = vi.spyOn(URL, 'createObjectURL').mockImplementation(() => 'blob:a');
        const { loadThumb, pictureAddress, readyAddress } = await import('./kucukResim');
        expect(readyAddress('a')).toBeNull();
        const [thumb, address, again] = await Promise.all([loadThumb(layer('a')), pictureAddress(layer('a')), pictureAddress(layer('a'))]);
        expect(thumb).not.toBeNull();
        expect(address).toBe('blob:a');
        expect(again).toBe('blob:a');
        expect(readyAddress('a')).toBe('blob:a');
        expect(fileCalls(fetchMock)).toHaveLength(1);
        expect(objectUrl).toHaveBeenCalledTimes(1);
        await expect(pictureAddress(null)).resolves.toBeNull();
        objectUrl.mockRestore();
    });

    it('has no <img> address for a sheet the build made no file for, and asks again after a failure', async () => {
        let fail = true;
        const { fetchMock } = stubEnvironment(address => {
            if (isManifest(address)) return response(manifestOf(['a']));
            return fail ? response(null, false, 500) : response(null);
        });
        const objectUrl = vi.spyOn(URL, 'createObjectURL').mockImplementation(() => 'blob:a');
        const { pictureAddress } = await import('./kucukResim');
        await expect(pictureAddress(layer('yok'))).resolves.toBeNull();
        await expect(pictureAddress(layer('a'))).resolves.toBeNull();
        fail = false;
        await expect(pictureAddress(layer('a'))).resolves.toBe('blob:a');
        expect(fileCalls(fetchMock)).toHaveLength(2);
        objectUrl.mockRestore();
    });

    it('fetches four at a time and lets the newest call replace what has not started', async () => {
        const ids = ['a', 'b', 'c', 'd', 'e', 'f', 'g'];
        const pending = [];
        const { fetchMock } = stubEnvironment(address => {
            if (isManifest(address)) return response(manifestOf(ids));
            return new Promise(resolve => pending.push(() => resolve({ ok: true, status: 200, blob: async () => ({ size: 1 }) })));
        });
        const { prefetchThumbs } = await import('./kucukResim');
        const first = prefetchThumbs(['a', 'b', 'c', 'd', 'e', 'f'].map(layer));
        await settle();
        expect(fileCalls(fetchMock)).toHaveLength(4);
        // The visitor moved on: e and f are dropped, g comes next; a repeated id is asked once.
        const second = prefetchThumbs([layer('g'), layer('g'), layer('a')]);
        pending.splice(0).forEach(go => go());
        await settle();
        pending.splice(0).forEach(go => go());
        await settle();
        await Promise.all([first, second]);
        const files = fileCalls(fetchMock).map(address => address.split('/').pop());
        expect(files).toEqual(['a.webp', 'b.webp', 'c.webp', 'd.webp', 'g.webp']);
    });
});
