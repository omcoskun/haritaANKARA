import { describe, expect, test } from 'vitest';
import {
    buildShareUrl,
    CAMERA_LIMITS,
    DEFAULT_CAMERA,
    normalizeCamera,
    normalizeMapUrlState,
    parseMapUrlState,
    serializeMapUrlState,
    URL_STATE_VERSION
} from './mapUrlState';

const IDS = ['layerA', 'layerB', 'layerC'];
const OPTS = { layerIds: IDS };

const BASE = {
    zoom: 15.2,
    lat: 39.92155,
    lng: 32.85172,
    bearing: 0,
    pitch: 0,
    openLayers: [],
    opacity: {},
    activeYear: null,
    viewMode: 'normal',
    comparePosition: 50,
    compareLeftLayerId: null
};

describe('serializeMapUrlState format', () => {
    test('is short and versioned, with zoom/lat/lng to 5 decimals and zero bearing/pitch omitted', () => {
        expect(URL_STATE_VERSION).toBe(1);
        expect(serializeMapUrlState(BASE, OPTS)).toBe('#v=1&m=15.2/39.92155/32.85172');
        expect(serializeMapUrlState({
            ...BASE,
            lat: 39.9215549,
            lng: 32.8517249
        }, OPTS)).toBe('#v=1&m=15.2/39.92155/32.85172');
        expect(serializeMapUrlState({ ...BASE, zoom: 15.200004 }, OPTS)).toBe('#v=1&m=15.2/39.92155/32.85172');
    });

    test('keeps bearing and pitch positionally correct', () => {
        expect(serializeMapUrlState({ ...BASE, bearing: 30, pitch: 0 }, OPTS))
            .toBe('#v=1&m=15.2/39.92155/32.85172/30');
        expect(serializeMapUrlState({ ...BASE, bearing: 0, pitch: 45 }, OPTS))
            .toBe('#v=1&m=15.2/39.92155/32.85172/0/45');
        expect(serializeMapUrlState({ ...BASE, bearing: -20, pitch: 40 }, OPTS))
            .toBe('#v=1&m=15.2/39.92155/32.85172/-20/40');
    });

    test('writes open layers bottom to top with opacity only when it is not 100', () => {
        const hash = serializeMapUrlState({
            ...BASE,
            openLayers: ['layerA', 'layerB', 'layerC'],
            opacity: { layerA: 80, layerB: 100, layerC: 0 }
        }, OPTS);
        expect(hash).toBe('#v=1&m=15.2/39.92155/32.85172&l=layerA*80,layerB,layerC*0');
    });

    test('writes year, compare mode and left layer in a stable order', () => {
        expect(serializeMapUrlState({
            ...BASE,
            openLayers: ['layerA', 'layerB'],
            activeYear: 1934,
            viewMode: 'swipe',
            comparePosition: 50,
            compareLeftLayerId: 'layerB'
        }, OPTS)).toBe('#v=1&m=15.2/39.92155/32.85172&l=layerA,layerB&y=1934&c=s50');

        expect(serializeMapUrlState({
            ...BASE,
            openLayers: ['layerA', 'layerB'],
            viewMode: 'swipe',
            comparePosition: 35.5,
            compareLeftLayerId: 'layerA'
        }, OPTS)).toBe('#v=1&m=15.2/39.92155/32.85172&l=layerA,layerB&c=s35.5&cl=layerA');

        expect(serializeMapUrlState({
            ...BASE,
            openLayers: ['layerA'],
            viewMode: 'opacity'
        }, OPTS)).toBe('#v=1&m=15.2/39.92155/32.85172&l=layerA&c=o');

        expect(serializeMapUrlState({
            ...BASE,
            openLayers: ['layerA'],
            viewMode: 'today'
        }, OPTS)).toBe('#v=1&m=15.2/39.92155/32.85172&l=layerA&c=t');
    });

    test('never writes the removed n labels parameter', () => {
        const hash = serializeMapUrlState({
            ...BASE,
            openLayers: ['layerA'],
            labelsVisible: true
        }, OPTS);
        expect(hash).not.toContain('n=1');
        expect(hash).not.toContain('n=');
        expect(hash).toBe('#v=1&m=15.2/39.92155/32.85172&l=layerA');
    });

    test('drops unknown and duplicate layer ids and clamps numbers', () => {
        const hash = serializeMapUrlState({
            ...BASE,
            zoom: 999,
            lat: 200,
            lng: -400,
            bearing: 400,
            pitch: -10,
            openLayers: ['gone', 'layerA', 'layerA', 'layerB'],
            opacity: { layerA: 150, gone: 20 },
            activeYear: 1934.5,
            viewMode: 'swipe',
            comparePosition: 999,
            compareLeftLayerId: 'gone'
        }, OPTS);
        expect(hash).toBe('#v=1&m=24/85.05113/-180/40&l=layerA,layerB&c=s100');
    });

    test('a swipe state without open layers falls back to normal', () => {
        expect(serializeMapUrlState({
            ...BASE,
            viewMode: 'swipe',
            compareLeftLayerId: 'layerA'
        }, OPTS)).toBe('#v=1&m=15.2/39.92155/32.85172');
    });

    test('accepts the nested compare shape used by Map state', () => {
        const hash = serializeMapUrlState({
            zoom: 15.2,
            lat: 39.92155,
            lng: 32.85172,
            bearing: 0,
            pitch: 0,
            openLayers: ['layerA', 'layerB'],
            opacity: {},
            activeYear: null,
            viewMode: 'swipe',
            compare: { position: 70, leftLayerId: 'layerA', rightLayerId: null }
        }, OPTS);
        expect(hash).toBe('#v=1&m=15.2/39.92155/32.85172&l=layerA,layerB&c=s70&cl=layerA');
    });

    test('never includes tracking, geolocation or story parameters', () => {
        const hash = serializeMapUrlState({
            ...BASE,
            openLayers: ['layerA'],
            activeStoryId: 'kizilay-1934',
            location: { lat: 39.9, lng: 32.8 },
            tracking: true,
            gps: true
        }, OPTS);
        expect(hash).not.toMatch(/story|loc=|gps|track|lat=39|follow/i);
        expect(hash).toBe('#v=1&m=15.2/39.92155/32.85172&l=layerA');
    });
});

describe('parseMapUrlState', () => {
    test('parses the canonical example and accepts hashes with or without #', () => {
        const expected = {
            zoom: 15.2,
            lat: 39.92155,
            lng: 32.85172,
            bearing: 0,
            pitch: 0,
            openLayers: [],
            opacity: {},
            activeYear: null,
            viewMode: 'normal',
            comparePosition: 50,
            compareLeftLayerId: null
        };
        expect(parseMapUrlState('#v=1&m=15.2/39.92155/32.85172/0/0', OPTS)).toEqual(expected);
        expect(parseMapUrlState('#v=1&m=15.2/39.92155/32.85172', OPTS)).toEqual(expected);
        expect(parseMapUrlState('v=1&m=15.2/39.92155/32.85172', OPTS)).toEqual(expected);
    });

    test('ignores the removed n labels parameter', () => {
        const withN = parseMapUrlState('#v=1&m=15.2/39.92155/32.85172&l=layerA&n=1', OPTS);
        const withoutN = parseMapUrlState('#v=1&m=15.2/39.92155/32.85172&l=layerA', OPTS);
        expect(withN).toEqual(withoutN);
        expect(withN).not.toHaveProperty('labelsVisible');
    });

    test('parses layers, opacity, year and compare', () => {
        const state = parseMapUrlState(
            '#v=1&m=15/39.92155/32.85172/-20/40&l=layerA*80,layerB,layerC*0&y=1934&c=s35.5&cl=layerA',
            OPTS
        );
        expect(state).toEqual({
            zoom: 15,
            lat: 39.92155,
            lng: 32.85172,
            bearing: -20,
            pitch: 40,
            openLayers: ['layerA', 'layerB', 'layerC'],
            opacity: { layerA: 80, layerC: 0 },
            activeYear: 1934,
            viewMode: 'swipe',
            comparePosition: 35.5,
            compareLeftLayerId: 'layerA'
        });
        expect(parseMapUrlState('#v=1&m=15/39.9/32.8&l=layerA&c=o', OPTS)).toMatchObject({
            viewMode: 'opacity',
            compareLeftLayerId: null
        });
        expect(parseMapUrlState('#v=1&m=15/39.9/32.8&l=layerA&c=t', OPTS)).toMatchObject({
            viewMode: 'today',
            compareLeftLayerId: null
        });
    });

    test('swipe defaults its left layer to the top open layer', () => {
        const state = parseMapUrlState('#v=1&m=15/39.9/32.8&l=layerA,layerB&c=s60', OPTS);
        expect(state.viewMode).toBe('swipe');
        expect(state.compareLeftLayerId).toBe('layerB');
        expect(state.comparePosition).toBe(60);

        const unknownLeft = parseMapUrlState('#v=1&m=15/39.9/32.8&l=layerA,layerB&c=s&cl=gone', OPTS);
        expect(unknownLeft.compareLeftLayerId).toBe('layerB');
        expect(unknownLeft.comparePosition).toBe(50);
    });

    test('swipe without any valid open layer falls back to normal', () => {
        const state = parseMapUrlState('#v=1&m=15/39.9/32.8&l=gone&c=s40', OPTS);
        expect(state.openLayers).toEqual([]);
        expect(state.viewMode).toBe('normal');
        expect(state.compareLeftLayerId).toBeNull();
    });

    test('drops unknown or removed layer ids silently and keeps valid ones in order', () => {
        const state = parseMapUrlState(
            '#v=1&m=15/39.9/32.8&l=removed-1,layerB*40,removed-2,layerA,layerB*90',
            OPTS
        );
        expect(state.openLayers).toEqual(['layerB', 'layerA']);
        expect(state.opacity).toEqual({ layerB: 40 });
    });

    test('ignores or clamps invalid numbers instead of rejecting the state', () => {
        const state = parseMapUrlState(
            '#v=1&m=99/999/-999/720/999&l=layerA*abc,layerB*250&y=abc&c=s999',
            OPTS
        );
        expect(state.zoom).toBe(CAMERA_LIMITS.maxZoom);
        expect(state.lat).toBe(85.05113);
        expect(state.lng).toBe(CAMERA_LIMITS.minLng);
        expect(state.bearing).toBe(0);
        expect(state.pitch).toBe(CAMERA_LIMITS.maxPitch);
        // opacity map stays compact: 100 is omitted, nothing invalid leaks in
        expect(state.opacity).toEqual({});
        expect(state.activeYear).toBeNull();
        expect(state.viewMode).toBe('swipe');
        expect(state.compareLeftLayerId).toBe('layerB');
        expect(state.comparePosition).toBe(100);

        const clamped = parseMapUrlState('#v=1&m=-5/0/0&l=layerA*250&y=80&c=s-10', OPTS);
        expect(clamped.zoom).toBe(0);
        expect(clamped.opacity).toEqual({});
        expect(clamped.activeYear).toBeNull();
        expect(clamped.comparePosition).toBe(0);

        const low = parseMapUrlState('#v=1&m=5/1/1&l=layerA*-20&c=snotanumber', OPTS);
        expect(low.opacity).toEqual({ layerA: 0 });
        expect(low.comparePosition).toBe(50);
    });

    test('wraps bearing into a sensible range and keeps 180', () => {
        expect(parseMapUrlState('#v=1&m=5/39/32/400', OPTS).bearing).toBe(40);
        expect(parseMapUrlState('#v=1&m=5/39/32/180', OPTS).bearing).toBe(180);
        expect(parseMapUrlState('#v=1&m=5/39/32/-180', OPTS).bearing).toBe(-180);
    });

    test('ignores unknown parameters and non-swipe cl values', () => {
        const state = parseMapUrlState('#v=1&m=5/39/32&l=layerA,layerB&c=o&cl=layerA&foo=bar', OPTS);
        expect(state.viewMode).toBe('opacity');
        expect(state.compareLeftLayerId).toBeNull();
    });

    test('returns null for anything that is not a valid version-1 map state', () => {
        const invalid = [
            undefined,
            null,
            123,
            '',
            '#',
            'https://example.org/haritaankara/',
            '#section',
            '#v=2&m=15/39.9/32.8',
            '#m=15/39.9/32.8',
            '#v=1',
            '#v=1&m=',
            '#v=1&m=15/39.9',
            '#v=1&m=15/39.9/32.8/0/0/0',
            '#v=1&m=abc/39.9/32.8',
            '#v=1&m=15//32.8',
            '#v=1&m=15/39.9/32.8/',
            '#v=1&m=Infinity/39.9/32.8',
            '#v=1&m=NaN/39.9/32.8',
            '#v=1&m=15/39.9/32.8&l=%E0%A4%A',
            '#map=15/39.92/32.85&layer=1934-kizilay&compare=50'
        ];
        invalid.forEach(hash => {
            expect(parseMapUrlState(hash, OPTS)).toBeNull();
        });
    });

    test('fuzz-ish inputs never throw and either return null or a finite canonical state', () => {
        let seed = 1234567;
        const rand = () => {
            seed = (seed * 1103515245 + 12345) & 0x7fffffff;
            return seed / 0x7fffffff;
        };
        const alphabet = 'vmlcyn=&#/*.,-0123456789abcdefghij%_ ';
        const samples = [
            '#v=1&' + '&'.repeat(50),
            '#v=1&m=15/39.9/32.8&'.repeat(5),
            '#v=1&m=15/39.9/32.8&l=' + 'layerA,'.repeat(30),
            '#v=1&m=15/39.9/32.8&l=' + '*'.repeat(20),
            '#v=1&m=' + '9'.repeat(400) + '/39/32',
            '#=&&=&==',
            '#v=1&m=15/39/32&%'
        ];
        for (let i = 0; i < 400; i += 1) {
            const length = Math.floor(rand() * 60);
            let value = rand() < 0.5 ? '#v=1&m=15/39.9/32.8&' : '#';
            for (let j = 0; j < length; j += 1) {
                value += alphabet[Math.floor(rand() * alphabet.length)];
            }
            samples.push(value);
        }
        samples.forEach(sample => {
            let result;
            expect(() => { result = parseMapUrlState(sample, OPTS); }).not.toThrow();
            if (result === null) return;
            expect(Object.keys(result).sort()).toEqual([
                'activeYear', 'bearing', 'compareLeftLayerId', 'comparePosition',
                'lat', 'lng', 'opacity', 'openLayers', 'pitch', 'viewMode', 'zoom'
            ]);
            expect(Number.isFinite(result.zoom)).toBe(true);
            expect(Number.isFinite(result.lat)).toBe(true);
            expect(Number.isFinite(result.lng)).toBe(true);
            expect(Number.isFinite(result.bearing)).toBe(true);
            expect(Number.isFinite(result.pitch)).toBe(true);
            expect(Number.isFinite(result.comparePosition)).toBe(true);
            result.openLayers.forEach(id => expect(IDS).toContain(id));
        });
    });
});

describe('round trip', () => {
    const states = [
        BASE,
        {
            ...BASE,
            zoom: 12.4,
            lat: 39.9307,
            lng: 32.85439,
            bearing: -20,
            pitch: 40,
            openLayers: ['layerA'],
            activeYear: 2018
        },
        {
            ...BASE,
            zoom: 0,
            lat: -85.05113,
            lng: 180,
            bearing: 180,
            pitch: 60,
            openLayers: ['layerA', 'layerB', 'layerC'],
            opacity: { layerA: 0, layerB: 33.5, layerC: 100 },
            activeYear: 1924,
            viewMode: 'swipe',
            comparePosition: 33.33,
            compareLeftLayerId: 'layerA'
        },
        {
            ...BASE,
            openLayers: ['layerC'],
            opacity: { layerC: 15 },
            activeYear: 1957,
            viewMode: 'opacity'
        },
        {
            ...BASE,
            openLayers: ['layerA', 'layerB'],
            activeYear: 1939,
            viewMode: 'today'
        },
        {
            ...BASE,
            openLayers: ['layerB'],
            viewMode: 'swipe',
            comparePosition: 0,
            compareLeftLayerId: 'layerB'
        }
    ];

    test('serialize -> parse -> serialize is stable and equals the canonical state', () => {
        states.forEach(state => {
            const hash = serializeMapUrlState(state, OPTS);
            const parsed = parseMapUrlState(hash, OPTS);
            expect(parsed).toEqual(normalizeMapUrlState(state, OPTS));
            expect(serializeMapUrlState(parsed, OPTS)).toBe(hash);
        });
    });

    test('works with the real catalog layer ids', () => {
        const state = {
            ...BASE,
            openLayers: ['ibrahimsaricicek-1934', 'clbshfshp005214o7ad5sw4pi'],
            opacity: { 'clbshfshp005214o7ad5sw4pi': 60 },
            activeYear: 1934,
            viewMode: 'swipe',
            comparePosition: 50,
            compareLeftLayerId: 'ibrahimsaricicek-1934'
        };
        const hash = serializeMapUrlState(state);
        expect(hash).toBe(
            '#v=1&m=15.2/39.92155/32.85172&l=ibrahimsaricicek-1934,clbshfshp005214o7ad5sw4pi*60&y=1934&c=s50&cl=ibrahimsaricicek-1934'
        );
        expect(parseMapUrlState(hash)).toEqual(state);
    });
});

describe('camera normalization and share URL', () => {
    test('normalizeCamera clamps into MapLibre limits', () => {
        expect(normalizeCamera({ zoom: 100, lat: 90, lng: -500, bearing: -400, pitch: 90 })).toEqual({
            zoom: 24,
            lat: 85.05113,
            lng: -180,
            bearing: -40,
            pitch: 60
        });
        expect(normalizeCamera({})).toEqual(DEFAULT_CAMERA);
    });

    test('buildShareUrl keeps the /haritaankara/ path and query, replacing any old hash', () => {
        const loc = {
            origin: 'https://saricicekibrahim.github.io',
            pathname: '/haritaankara/',
            search: '?utm=x',
            hash: '#old'
        };
        expect(buildShareUrl('#v=1&m=15/39.9/32.8', loc))
            .toBe('https://saricicekibrahim.github.io/haritaankara/?utm=x#v=1&m=15/39.9/32.8');
        expect(buildShareUrl('v=1&m=15/39.9/32.8', loc))
            .toBe('https://saricicekibrahim.github.io/haritaankara/?utm=x#v=1&m=15/39.9/32.8');
        expect(buildShareUrl('', loc)).toBe('https://saricicekibrahim.github.io/haritaankara/?utm=x');
    });
});
