import { describe, expect, test } from 'vitest';
import {
    createSourceSpec,
    findUnknownOverrideIds,
    getMapboxToken,
    getOmcoskunToken,
    getSourceKind,
    getSourceOverrides,
    parseSourceOverrides,
    redactSensitiveText,
    SOURCE_KINDS,
    tokenForSource,
    warnUnknownOverrideIds
} from './mapSourceService';

const layer = {
    id: 'ibrahimsaricicek-1924',
    source: 'mapbox://omcoskun.ankara-1924-v2'
};

describe('parseSourceOverrides', () => {
    test('reads a JSON object of layer id to source URL', () => {
        expect(parseSourceOverrides('{"ibrahimsaricicek-1924":"https://example.org/1924/{z}/{x}/{y}.png"}'))
            .toEqual({ 'ibrahimsaricicek-1924': 'https://example.org/1924/{z}/{x}/{y}.png' });
    });

    test('accepts object overrides with url, tileSize, attribution and bounds', () => {
        const parsed = parseSourceOverrides(JSON.stringify({
            'ibrahimsaricicek-1924': {
                url: 'https://example.org/1924/{z}/{x}/{y}.png',
                tileSize: 512,
                attribution: 'Örnek Kaynak',
                bounds: [32.3, 39.45, 33.3, 40.45]
            }
        }));
        expect(parsed['ibrahimsaricicek-1924']).toEqual({
            url: 'https://example.org/1924/{z}/{x}/{y}.png',
            tileSize: 512,
            attribution: 'Örnek Kaynak',
            bounds: [32.3, 39.45, 33.3, 40.45]
        });
    });

    test('drops invalid object overrides', () => {
        expect(parseSourceOverrides('{"a":{"tileSize":512},"b":{"url":""},"c":123}')).toEqual({});
    });

    test('returns an empty object for invalid JSON without throwing', () => {
        expect(parseSourceOverrides('{not json')).toEqual({});
        expect(parseSourceOverrides('')).toEqual({});
        expect(parseSourceOverrides(undefined)).toEqual({});
    });

    test('ignores non-object JSON and non-string values', () => {
        expect(parseSourceOverrides('["a"]')).toEqual({});
        expect(parseSourceOverrides('null')).toEqual({});
        expect(parseSourceOverrides('{"a":123,"b":"https://example.org/b.json","c":"  "}'))
            .toEqual({ b: 'https://example.org/b.json' });
    });

    test('reads overrides and token from an env-like object', () => {
        expect(getSourceOverrides({
            VITE_LAYER_SOURCE_OVERRIDES: '{"x":"https://example.org/x/{z}/{x}/{y}.png"}'
        })).toEqual({ x: 'https://example.org/x/{z}/{x}/{y}.png' });
        expect(getSourceOverrides({ VITE_LAYER_SOURCE_OVERRIDES: 'broken' })).toEqual({});
    });

    test('finds unknown override ids and warns only in dev', () => {
        expect(findUnknownOverrideIds({ 'ibrahimsaricicek-1924': 'x', nope: 'y' }, [layer])).toEqual(['nope']);
        const calls = [];
        const fakeConsole = { warn: (...args) => calls.push(args) };
        const originalWarn = console.warn;
        console.warn = fakeConsole.warn;
        try {
            expect(warnUnknownOverrideIds({ nope: 'y' }, [layer], { DEV: true })).toEqual(['nope']);
            expect(warnUnknownOverrideIds({ nope: 'y' }, [layer], { DEV: false })).toEqual(['nope']);
        } finally {
            console.warn = originalWarn;
        }
        expect(calls).toHaveLength(1);
        expect(calls[0][0]).toContain('nope');
    });
});

describe('getMapboxToken and redaction', () => {
    test('uses VITE_MAPBOX_TOKEN when set and falls back to the existing constant', () => {
        expect(getMapboxToken({ VITE_MAPBOX_TOKEN: 'pk.local' })).toBe('pk.local');
        const fallback = getMapboxToken({});
        expect(typeof fallback).toBe('string');
        expect(fallback.length).toBeGreaterThan(0);
    });

    test('selects the omcoskun token only for omcoskun.* mapbox sources', () => {
        const env = {
            VITE_MAPBOX_TOKEN: 'pk.default.fake',
            VITE_MAPBOX_TOKEN_OMCOSKUN: 'pk.omcoskun.fake'
        };
        expect(getOmcoskunToken(env)).toBe('pk.omcoskun.fake');
        expect(tokenForSource('mapbox://omcoskun.ankara-1924-v2', env)).toBe('pk.omcoskun.fake');
        expect(tokenForSource('mapbox://ibrahimsaricicek.ankara-1924-orijinal', env)).toBe('pk.default.fake');
        expect(tokenForSource('mapbox://ibrahimsaricicek.ankara-1932-hava', env)).toBe('pk.default.fake');
        expect(tokenForSource('https://example.org/1924.json', env)).toBe('pk.default.fake');
    });

    test('falls back to the default token when the omcoskun token is missing or blank', () => {
        const env = { VITE_MAPBOX_TOKEN: 'pk.default.fake' };
        expect(getOmcoskunToken(env)).toBe('pk.default.fake');
        expect(tokenForSource('mapbox://omcoskun.ankara-1924-v2', env)).toBe('pk.default.fake');
        expect(getOmcoskunToken({ VITE_MAPBOX_TOKEN_OMCOSKUN: '   ', VITE_MAPBOX_TOKEN: 'pk.default.fake' }))
            .toBe('pk.default.fake');
        expect(tokenForSource('mapbox://omcoskun.ankara-1924-v2', {})).toBe(getMapboxToken({}));
    });

    test('redacts access_token values from logged text', () => {
        const url = 'https://api.mapbox.com/v4/x.json?secure&access_token=pk.secret&foo=1';
        const redacted = redactSensitiveText(url);
        expect(redacted).not.toContain('pk.secret');
        expect(redacted).toContain('access_token=[redacted]');
        expect(redacted).toContain('foo=1');
    });
});

describe('getSourceKind', () => {
    test('recognises mapbox, xyz, tilejson and future source kinds', () => {
        expect(getSourceKind('mapbox://omcoskun.ankara-1924-v2')).toBe(SOURCE_KINDS.MAPBOX);
        expect(getSourceKind('mapbox://ibrahimsaricicek.ankara-1924-orijinal')).toBe(SOURCE_KINDS.MAPBOX);
        expect(getSourceKind('https://example.org/{z}/{x}/{y}.png')).toBe(SOURCE_KINDS.XYZ);
        expect(getSourceKind('https://example.org/1924.json')).toBe(SOURCE_KINDS.TILEJSON);
        expect(getSourceKind('https://example.org/1924.pmtiles')).toBe(SOURCE_KINDS.PMTILES);
        expect(getSourceKind('https://example.org/places.geojson')).toBe(SOURCE_KINDS.GEOJSON);
        expect(getSourceKind('not a source')).toBeNull();
    });
});

describe('createSourceSpec', () => {
    test('turns a mapbox:// tileset into a raster TileJSON source with tileSize 256', () => {
        const built = createSourceSpec(layer, { token: 'pk.test', overrides: {} });
        expect(built.sourceId).toBe(layer.id);
        expect(built.kind).toBe('mapbox');
        expect(built.spec).toEqual({
            type: 'raster',
            url: 'https://api.mapbox.com/v4/omcoskun.ankara-1924-v2.json?secure&access_token=pk.test',
            tileSize: 256
        });
    });

    test('chooses the token per source account when no explicit token is passed', () => {
        const env = {
            VITE_MAPBOX_TOKEN: 'pk.default.fake',
            VITE_MAPBOX_TOKEN_OMCOSKUN: 'pk.omcoskun.fake'
        };
        const omcoskun = createSourceSpec({
            id: 'o',
            source: 'mapbox://omcoskun.ankara-1940'
        }, { env, overrides: {} });
        expect(omcoskun.spec.url).toBe(
            'https://api.mapbox.com/v4/omcoskun.ankara-1940.json?secure&access_token=pk.omcoskun.fake'
        );

        const ibrahim = createSourceSpec({
            id: 'i',
            source: 'mapbox://ibrahimsaricicek.ankara-1932-hava'
        }, { env, overrides: {} });
        expect(ibrahim.spec.url).toBe(
            'https://api.mapbox.com/v4/ibrahimsaricicek.ankara-1932-hava.json?secure&access_token=pk.default.fake'
        );

        const fallback = createSourceSpec({
            id: 'o2',
            source: 'mapbox://omcoskun.ankara-1940'
        }, { env: { VITE_MAPBOX_TOKEN: 'pk.default.fake' }, overrides: {} });
        expect(fallback.spec.url).toBe(
            'https://api.mapbox.com/v4/omcoskun.ankara-1940.json?secure&access_token=pk.default.fake'
        );
    });

    test('still applies source overrides over the catalog source and token choice', () => {
        const built = createSourceSpec(layer, {
            env: {
                VITE_MAPBOX_TOKEN: 'pk.default.fake',
                VITE_MAPBOX_TOKEN_OMCOSKUN: 'pk.omcoskun.fake'
            },
            overrides: { [layer.id]: 'https://example.org/tiles/{z}/{x}/{y}.png' }
        });
        expect(built.kind).toBe('xyz');
        expect(built.spec.tiles).toEqual(['https://example.org/tiles/{z}/{x}/{y}.png']);
    });

    test('turns an XYZ template into a raster tiles source', () => {
        const built = createSourceSpec(layer, {
            token: 'pk.test',
            overrides: { [layer.id]: 'https://example.org/tiles/{z}/{x}/{y}.png' }
        });
        expect(built.kind).toBe('xyz');
        expect(built.spec).toEqual({
            type: 'raster',
            tiles: ['https://example.org/tiles/{z}/{x}/{y}.png'],
            tileSize: 256
        });
    });

    test('accepts a plain TileJSON URL as an override', () => {
        const built = createSourceSpec(layer, {
            token: 'pk.test',
            overrides: { [layer.id]: 'http://localhost:8080/1924.json' }
        });
        expect(built.kind).toBe('tilejson');
        expect(built.spec.url).toBe('http://localhost:8080/1924.json');
    });

    test('allows tileSize per layer and object override fields', () => {
        const perLayer = createSourceSpec({ ...layer, tileSize: 512 }, { token: 'pk.test', overrides: {} });
        expect(perLayer.spec.tileSize).toBe(512);

        const built = createSourceSpec(layer, {
            token: 'pk.test',
            overrides: {
                [layer.id]: {
                    url: 'https://example.org/tiles/{z}/{x}/{y}.png',
                    tileSize: 512,
                    attribution: 'Örnek',
                    bounds: [32.3, 39.45, 33.3, 40.45]
                }
            }
        });
        expect(built.spec).toEqual({
            type: 'raster',
            tiles: ['https://example.org/tiles/{z}/{x}/{y}.png'],
            tileSize: 512,
            attribution: 'Örnek',
            bounds: [32.3, 39.45, 33.3, 40.45]
        });
    });

    test('throws a clear error for unsupported or unknown sources', () => {
        expect(() => createSourceSpec(layer, {
            token: 'pk.test',
            overrides: { [layer.id]: 'https://example.org/1924.pmtiles' }
        })).toThrow(/desteklenmiyor/);
        expect(() => createSourceSpec({ id: 'x', source: 'nonsense' }, { overrides: {} }))
            .toThrow(/Desteklenmeyen/);
    });
});
