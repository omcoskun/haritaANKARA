import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../services/mapSourceService', async importOriginal => {
    const actual = await importOriginal();
    return { ...actual, createSourceSpec: vi.fn() };
});

const LAYER = { id: 'ulus', source: 'mapbox://omcoskun.ulus-source', bounds: [32.8, 39.9, 32.9, 39.95] };
const TILES = ['https://example.test/tiles/{z}/{x}/{y}.png'];
const TOKEN = 'SECRET-TEST-TOKEN';
const FORBIDDEN = [TOKEN, 'access_token', 'example.test', 'api.mapbox.com'];

const answer = (json, ok = true, status = 200) => Promise.resolve({
    ok,
    status,
    json: async () => json
});

const expectSafe = error => {
    expect(error).toBeInstanceOf(Error);
    FORBIDDEN.forEach(text => {
        expect(error.message).not.toContain(text);
        expect(String(error)).not.toContain(text);
    });
};

async function importTileJson({ overrides = {}, env } = {}) {
    const actual = await vi.importActual('../services/mapSourceService');
    const service = await import('../services/mapSourceService');
    service.createSourceSpec.mockImplementation(layer => actual.createSourceSpec(layer, {
        env: env || { VITE_MAPBOX_TOKEN: TOKEN, VITE_MAPBOX_TOKEN_OMCOSKUN: TOKEN },
        overrides
    }));
    const { loadTileJson } = await import('./tilejson');
    return { loadTileJson, createSourceSpec: service.createSourceSpec };
}

describe('loadTileJson', () => {
    beforeEach(() => {
        vi.resetModules();
    });

    afterEach(() => {
        vi.unstubAllGlobals();
    });

    it('keeps tiles, zooms and bounds from a complete answer with resolved Mapbox metadata', async () => {
        const body = { tiles: TILES, minzoom: 10, maxzoom: 18, bounds: [1, 2, 3, 4] };
        const fetchMock = vi.fn(() => answer(body));
        vi.stubGlobal('fetch', fetchMock);
        const { loadTileJson } = await importTileJson();
        await expect(loadTileJson(LAYER)).resolves.toEqual({
            ...body,
            tileSize: 256,
            mapbox: true
        });
        expect(fetchMock.mock.calls[0][0]).toBe(
            `https://api.mapbox.com/v4/omcoskun.ulus-source.json?secure&access_token=${TOKEN}`
        );
    });

    it('falls back to 0, 22 and the layer bounds when fields are missing', async () => {
        vi.stubGlobal('fetch', vi.fn(() => answer({ tiles: TILES })));
        const { loadTileJson } = await importTileJson();
        await expect(loadTileJson(LAYER)).resolves.toEqual({
            tiles: TILES,
            minzoom: 0,
            maxzoom: 22,
            bounds: LAYER.bounds,
            tileSize: 256,
            mapbox: true
        });
    });

    it('caches a good answer for the visit', async () => {
        const fetchMock = vi.fn(() => answer({ tiles: TILES }));
        vi.stubGlobal('fetch', fetchMock);
        const { loadTileJson } = await importTileJson();
        await loadTileJson(LAYER);
        await loadTileJson(LAYER);
        expect(fetchMock).toHaveBeenCalledTimes(1);
    });

    it('rejects a 403 answer with only the status', async () => {
        vi.stubGlobal('fetch', vi.fn(() => answer(null, false, 403)));
        const { loadTileJson } = await importTileJson();
        const error = await loadTileJson(LAYER).catch(err => err);
        expect(error.message).toBe('tilejson 403');
        expectSafe(error);
    });

    it('rejects a network error with a generic message', async () => {
        const leaky = new Error(`failed https://example.test/ulus-source.json?access_token=${TOKEN}`);
        vi.stubGlobal('fetch', vi.fn(() => Promise.reject(leaky)));
        const { loadTileJson } = await importTileJson();
        const error = await loadTileJson(LAYER).catch(err => err);
        expect(error.message).toBe('tilejson');
        expectSafe(error);
    });

    it('rejects an answer without tiles', async () => {
        vi.stubGlobal('fetch', vi.fn(() => answer({ tiles: [] })));
        const { loadTileJson } = await importTileJson();
        const error = await loadTileJson(LAYER).catch(err => err);
        expect(error.message).toBe('tilejson empty');
        expectSafe(error);
    });

    it('rejects malformed downloaded tile templates and retries the same layer', async () => {
        const cases = [
            ['null item', [null]],
            ['empty string', ['']],
            ['blank string', ['   ']],
            ['mixed list', [...TILES, null]]
        ];
        const { loadTileJson } = await importTileJson();
        for (const [label, tiles] of cases) {
            const layer = { ...LAYER, id: `ulus-${label.replace(' ', '-')}` };
            const fetchMock = vi.fn()
                .mockImplementationOnce(() => answer({ tiles }))
                .mockImplementationOnce(() => answer({ tiles: TILES }));
            vi.stubGlobal('fetch', fetchMock);
            const error = await loadTileJson(layer).catch(err => err);
            expect(error.message).toBe('tilejson empty');
            expectSafe(error);
            await expect(loadTileJson(layer)).resolves.toMatchObject({ tiles: TILES });
            expect(fetchMock).toHaveBeenCalledTimes(2);
        }
    });

    it('never leaks the token, query or host in a rejection', async () => {
        const failures = [
            () => answer(null, false, 403),
            () => Promise.reject(new Error(`https://api.mapbox.com/v4/omcoskun.ulus-source.json?secure&access_token=${TOKEN}`)),
            () => answer({})
        ];
        for (const failure of failures) {
            vi.stubGlobal('fetch', vi.fn(failure));
            const { loadTileJson } = await importTileJson();
            const error = await loadTileJson(LAYER).catch(err => err);
            expectSafe(error);
        }
    });

    it('fetches again after a failure', async () => {
        const fetchMock = vi.fn()
            .mockImplementationOnce(() => answer(null, false, 500))
            .mockImplementationOnce(() => answer({ tiles: TILES }));
        vi.stubGlobal('fetch', fetchMock);
        const { loadTileJson } = await importTileJson();
        await expect(loadTileJson(LAYER)).rejects.toThrow('tilejson 500');
        await expect(loadTileJson(LAYER)).resolves.toMatchObject({ tiles: TILES });
        expect(fetchMock).toHaveBeenCalledTimes(2);
    });

    it('uses the given fetchImpl instead of the global fetch', async () => {
        const globalFetch = vi.fn(() => answer(null, false, 500));
        const fetchImpl = vi.fn(() => answer({ tiles: TILES }));
        vi.stubGlobal('fetch', globalFetch);
        const { loadTileJson } = await importTileJson();
        await expect(loadTileJson(LAYER, fetchImpl)).resolves.toMatchObject({ tiles: TILES });
        expect(fetchImpl).toHaveBeenCalledTimes(1);
        expect(fetchImpl.mock.calls[0][0]).toBe(
            `https://api.mapbox.com/v4/omcoskun.ulus-source.json?secure&access_token=${TOKEN}`
        );
        expect(globalFetch).not.toHaveBeenCalled();
    });

    it('uses another Mapbox tileset when the layer has an override', async () => {
        const fetchMock = vi.fn(() => answer({ tiles: TILES }));
        vi.stubGlobal('fetch', fetchMock);
        const { loadTileJson } = await importTileJson({
            overrides: { ulus: 'mapbox://omcoskun.baska-kaynak' }
        });
        await expect(loadTileJson(LAYER)).resolves.toMatchObject({ tiles: TILES, mapbox: true });
        expect(fetchMock.mock.calls[0][0]).toBe(
            `https://api.mapbox.com/v4/omcoskun.baska-kaynak.json?secure&access_token=${TOKEN}`
        );
    });

    it('keeps a custom TileJSON template untouched and avoids Mapbox transformation', async () => {
        const body = {
            tiles: ['https://tiles.test/{z}/{x}/{y}.png?x=1'],
            minzoom: 5,
            maxzoom: 19,
            bounds: [1, 2, 3, 4]
        };
        const fetchMock = vi.fn(() => answer(body));
        vi.stubGlobal('fetch', fetchMock);
        const { loadTileJson } = await importTileJson({
            overrides: { ulus: 'https://tiles.test/ulus.json' }
        });
        await expect(loadTileJson(LAYER)).resolves.toEqual({
            ...body,
            tileSize: 256,
            mapbox: false
        });
        expect(fetchMock.mock.calls[0][0]).toBe('https://tiles.test/ulus.json');
    });

    it('keeps downloaded attribution for custom TileJSON', async () => {
        const body = { tiles: TILES, attribution: 'Provider' };
        const fetchMock = vi.fn(() => answer(body));
        vi.stubGlobal('fetch', fetchMock);
        const { loadTileJson } = await importTileJson({
            overrides: { ulus: 'https://tiles.test/ulus.json' }
        });
        await expect(loadTileJson(LAYER)).resolves.toMatchObject({
            tiles: TILES,
            attribution: 'Provider',
            mapbox: false
        });
    });

    it('prefers explicit override attribution over downloaded attribution', async () => {
        const fetchMock = vi.fn(() => answer({ tiles: TILES, attribution: 'Provider' }));
        vi.stubGlobal('fetch', fetchMock);
        const { loadTileJson } = await importTileJson({
            overrides: {
                ulus: {
                    url: 'https://tiles.test/ulus.json',
                    attribution: 'Test'
                }
            }
        });
        await expect(loadTileJson(LAYER)).resolves.toMatchObject({
            tiles: TILES,
            attribution: 'Test',
            mapbox: false
        });
    });

    it('omits attribution when downloaded attribution is missing or blank', async () => {
        const { loadTileJson } = await importTileJson({
            overrides: {
                'ulus-missing': 'https://tiles.test/missing.json',
                'ulus-blank': 'https://tiles.test/blank.json'
            }
        });
        const cases = [
            ['ulus-missing', { tiles: TILES }],
            ['ulus-blank', { tiles: TILES, attribution: '   ' }]
        ];
        for (const [id, body] of cases) {
            vi.stubGlobal('fetch', vi.fn(() => answer(body)));
            const result = await loadTileJson({ ...LAYER, id });
            expect(result).not.toHaveProperty('attribution');
        }
    });

    it('builds raster metadata directly for a custom XYZ override without fetching TileJSON', async () => {
        const fetchMock = vi.fn(() => answer({ tiles: TILES }));
        vi.stubGlobal('fetch', fetchMock);
        const { loadTileJson } = await importTileJson({
            overrides: {
                ulus: {
                    url: 'https://tiles.test/{z}/{x}/{y}.png',
                    tileSize: 512,
                    bounds: [1, 2, 3, 4],
                    attribution: 'Test'
                }
            }
        });
        await expect(loadTileJson(LAYER)).resolves.toEqual({
            tiles: ['https://tiles.test/{z}/{x}/{y}.png'],
            minzoom: 0,
            maxzoom: 22,
            bounds: [1, 2, 3, 4],
            tileSize: 512,
            attribution: 'Test',
            mapbox: false
        });
        expect(fetchMock).not.toHaveBeenCalled();
    });

    it('uses finite layer zoom limits for direct XYZ metadata', async () => {
        const zoomed = { ...LAYER, id: 'zoomlu', minzoom: 4, maxzoom: 16 };
        const fallback = { ...LAYER, id: 'sinirsiz', minzoom: 3, maxzoom: Infinity };
        const { loadTileJson } = await importTileJson({
            overrides: {
                zoomlu: 'https://tiles.test/zoomed/{z}/{x}/{y}.png',
                sinirsiz: 'https://tiles.test/unbounded/{z}/{x}/{y}.png'
            }
        });
        await expect(loadTileJson(zoomed)).resolves.toMatchObject({
            tiles: ['https://tiles.test/zoomed/{z}/{x}/{y}.png'],
            minzoom: 4,
            maxzoom: 16,
            bounds: zoomed.bounds,
            tileSize: 256,
            mapbox: false
        });
        await expect(loadTileJson(fallback)).resolves.toMatchObject({
            minzoom: 3,
            maxzoom: 22,
            bounds: fallback.bounds,
            mapbox: false
        });
    });

    it('prefers explicit override bounds over downloaded bounds', async () => {
        const fetchMock = vi.fn(() => answer({ tiles: TILES, bounds: [1, 2, 3, 4] }));
        vi.stubGlobal('fetch', fetchMock);
        const { loadTileJson } = await importTileJson({
            overrides: {
                ulus: {
                    url: 'https://tiles.test/ulus.json',
                    bounds: [10, 20, 30, 40]
                }
            }
        });
        await expect(loadTileJson(LAYER)).resolves.toMatchObject({
            tiles: TILES,
            bounds: [10, 20, 30, 40],
            mapbox: false
        });
    });

    it('falls back to catalog bounds when downloaded bounds are invalid', async () => {
        vi.stubGlobal('fetch', vi.fn(() => answer({ tiles: TILES, bounds: [1, 2, 3] })));
        const { loadTileJson } = await importTileJson();
        await expect(loadTileJson(LAYER)).resolves.toMatchObject({ bounds: LAYER.bounds });
    });

    it('falls back to catalog bounds for reversed, zero-area or out-of-range downloaded bounds', async () => {
        const cases = [
            [4, 2, 1, 3],
            [1, 4, 3, 2],
            [1, 2, 1, 4],
            [1, 2, 3, 2],
            [-181, 2, 3, 4],
            [1, 2, 181, 4],
            [1, -91, 3, 4],
            [1, 2, 3, 91]
        ];
        const { loadTileJson } = await importTileJson();
        for (const [index, bounds] of cases.entries()) {
            vi.stubGlobal('fetch', vi.fn(() => answer({ tiles: TILES, bounds })));
            const layer = { ...LAYER, id: `sinir-${index}` };
            await expect(loadTileJson(layer)).resolves.toMatchObject({ bounds: LAYER.bounds });
        }
    });

    it('uses valid downloaded bounds when explicit override bounds are invalid', async () => {
        const downloaded = [1, 2, 3, 4];
        const fetchMock = vi.fn(() => answer({ tiles: TILES, bounds: downloaded }));
        vi.stubGlobal('fetch', fetchMock);
        const { loadTileJson } = await importTileJson({
            overrides: {
                ulus: {
                    url: 'https://tiles.test/ulus.json',
                    bounds: [10, 20, 10, 40]
                }
            }
        });
        await expect(loadTileJson(LAYER)).resolves.toMatchObject({
            tiles: TILES,
            bounds: downloaded,
            mapbox: false
        });
    });

    it('safely rejects unsupported sources and keeps them retryable', async () => {
        const fetchMock = vi.fn(() => answer({ tiles: TILES }));
        vi.stubGlobal('fetch', fetchMock);
        const { loadTileJson, createSourceSpec } = await importTileJson({
            overrides: { ulus: 'https://example.test/ulus.pmtiles' }
        });
        const first = await loadTileJson(LAYER).catch(err => err);
        expectSafe(first);
        expect(first.message).toBe('tilejson');
        expect(fetchMock).not.toHaveBeenCalled();
        const second = await loadTileJson(LAYER).catch(err => err);
        expectSafe(second);
        expect(createSourceSpec).toHaveBeenCalledTimes(2);
    });

    it('contains a synchronous source-resolution failure and retries on the next load', async () => {
        const fetchMock = vi.fn(() => answer({ tiles: TILES }));
        vi.stubGlobal('fetch', fetchMock);
        const { loadTileJson, createSourceSpec } = await importTileJson();
        createSourceSpec.mockImplementationOnce(() => {
            throw new Error(`service failed https://api.mapbox.com/v4/x.json?access_token=${TOKEN}`);
        });
        const request = loadTileJson(LAYER);
        expect(request).toBeInstanceOf(Promise);
        const error = await request.catch(err => err);
        expectSafe(error);
        expect(error.message).toBe('tilejson');
        await expect(loadTileJson(LAYER)).resolves.toMatchObject({ tiles: TILES });
        expect(createSourceSpec).toHaveBeenCalledTimes(2);
    });
});
