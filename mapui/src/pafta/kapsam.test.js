import { describe, expect, it } from 'vitest';
import { KOSELER, alan, ekrandakiler, kapsam, kirp } from './kapsam';
import { KATALOG, STOPS, stopIndexByKey } from './katalog';

const KUTU = { x0: 0, y0: 0, x1: 100, y1: 100 };
// A flat projection: one degree is 1000 px, north up.
const project = ([lng, lat]) => [(lng - 32.85) * 1000 + 50, (39.94 - lat) * 1000 + 50];

describe('kapsam', () => {
    it('knows the real corners of every 1939 photograph', () => {
        STOPS[stopIndexByKey('1939')].layers.forEach(layer => {
            expect(KOSELER[layer.id]).toHaveLength(4);
        });
    });

    it('keeps every outline within its sheet bounds (to the rounding of the bounds)', () => {
        KATALOG.filter(layer => KOSELER[layer.id] && layer.bounds).forEach(layer => {
            const [w, s, e, n] = layer.bounds;
            KOSELER[layer.id].forEach(([lng, lat]) => {
                expect(lng).toBeGreaterThanOrEqual(w - 2e-3);
                expect(lng).toBeLessThanOrEqual(e + 2e-3);
                expect(lat).toBeGreaterThanOrEqual(s - 2e-3);
                expect(lat).toBeLessThanOrEqual(n + 2e-3);
            });
        });
    });

    it('falls back to the box, and to nothing', () => {
        expect(kapsam({ id: 'x', bounds: [1, 2, 3, 4] })).toEqual([[1, 4], [3, 4], [3, 2], [1, 2]]);
        expect(kapsam({ id: 'x' })).toBeNull();
        expect(kapsam('yok')).toBeNull();
        expect(kapsam('ibrahimsaricicek-havaUlus')).toBe(KOSELER['ibrahimsaricicek-havaUlus']);
    });
});

describe('alan and kirp', () => {
    it('measures and clips a polygon', () => {
        const kare = [[-50, -50], [50, -50], [50, 50], [-50, 50]];
        expect(alan(kare)).toBe(10000);
        expect(alan(kirp(kare, KUTU))).toBe(2500);
        expect(kirp([[200, 200], [300, 200], [300, 300]], KUTU)).toEqual([]);
    });

    it('does not count the empty corners of a turned square', () => {
        // A diamond whose box fills the frame covers only half of it.
        const elmas = [[50, 0], [100, 50], [50, 100], [0, 50]];
        expect(alan(kirp(elmas, KUTU))).toBe(5000);
        expect(alan(kirp(elmas, { x0: 0, y0: 0, x1: 20, y1: 20 }))).toBe(0);
    });
});

describe('ekrandakiler', () => {
    const ids = ['ibrahimsaricicek-havaUlus', 'ibrahimsaricicek-havaKizilay'];

    it('names the sheets seen in the frame', () => {
        const ulus = KOSELER['ibrahimsaricicek-havaUlus'].map(project);
        const xs = ulus.map(p => p[0]);
        const ys = ulus.map(p => p[1]);
        const kutu = { x0: Math.min(...xs), y0: Math.min(...ys), x1: Math.max(...xs), y1: Math.max(...ys) };
        expect(ekrandakiler(ids, project, kutu)).toEqual(['ibrahimsaricicek-havaUlus']);
    });

    it('sees nothing in an empty frame', () => {
        expect(ekrandakiler(ids, project, { x0: 0, y0: 0, x1: 0, y1: 100 })).toEqual([]);
        expect(ekrandakiler(ids, project, null)).toEqual([]);
        expect(ekrandakiler(ids, () => [NaN, NaN], KUTU)).toEqual([]);
    });

    it('counts a small sheet seen whole', () => {
        const uzak = ([lng, lat]) => [(lng - 32.85) * 10 + 50, (39.94 - lat) * 10 + 50];
        expect(ekrandakiler(ids, uzak, { x0: 0, y0: 0, x1: 1000, y1: 1000 })).toEqual(ids);
    });
});
