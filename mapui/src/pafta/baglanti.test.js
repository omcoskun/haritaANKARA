import { describe, it, expect } from 'vitest';
import { okuBaglanti, yazBaglanti } from './baglanti';
import { adOf, kimlikOf } from './baglantiAdi';
import { KATALOG, STOPS, TODAY, stopIndexByKey, stopIndexOf } from './katalog';

describe('okuBaglanti', () => {
    it('reads a single dated sheet with opacity and labels off', () => {
        const result = okuBaglanti('#v=1&m=14/39.93/32.85&l=ibrahimsaricicek-1940*80&y=1940');
        expect(result).toEqual({
            view: { center: [32.85, 39.93], zoom: 14 },
            stop: stopIndexByKey('1940'),
            sheets: ['ibrahimsaricicek-1940'],
            opacity: 80,
            divider: null,
            labels: false,
            altta: []
        });
    });

    it('keeps only the active year sheets from an old two-year link', () => {
        const result = okuBaglanti('#v=1&m=14/39.93/32.85&l=ibrahimsaricicek-1934,ibrahimsaricicek-1940&y=1934');
        expect(result.stop).toBe(stopIndexByKey('1934'));
        expect(result.sheets).toEqual(['ibrahimsaricicek-1934']);
        expect(result.altta).toEqual([]);
    });

    it('opens an old two-year link without a year on the top layer year', () => {
        const result = okuBaglanti('#v=1&m=14/39.93/32.85&l=ibrahimsaricicek-1934,ibrahimsaricicek-1940');
        expect(result.stop).toBe(stopIndexByKey('1940'));
        expect(result.sheets).toEqual(['ibrahimsaricicek-1940']);
        expect(result.altta).toEqual([{
            index: stopIndexByKey('1934'),
            sheets: ['ibrahimsaricicek-1934'],
            opacity: 100
        }]);
    });

    it('reads three 1939 aerials as the whole year with swipe divider and labels', () => {
        const result = okuBaglanti('#v=1&m=14/39.93/32.85&l=ibrahimsaricicek-havaUlus,ibrahimsaricicek-havaYenisehir,ibrahimsaricicek-havaKizilay&c=s30&n=1');
        expect(result.stop).toBe(stopIndexByKey('1939'));
        expect(result.sheets).toEqual(STOPS[stopIndexByKey('1939')].pile.map(layer => layer.id));
        expect(result.divider).toBe(30);
        expect(result.labels).toBe(true);
        expect(result.altta).toEqual([]);
    });

    it('[R2] reads opacity and divider of a year link', () => {
        const result = okuBaglanti('#v=1&m=14/39.93/32.85&y=1939&o=72&c=s97');
        expect(result).toMatchObject({ stop: stopIndexByKey('1939'), sheets: [], opacity: 70, divider: 95 });
        expect(okuBaglanti('#v=1&m=14/39.93/32.85&y=1939&o=abc').opacity).toBeNull();
    });

    it('keeps a year without sheets when the link has only a year', () => {
        const result = okuBaglanti('#v=1&m=12/39.9/32.8&y=1928');
        expect(result.stop).toBe(stopIndexByKey('1928'));
        expect(result.sheets).toEqual([]);
        expect(result.opacity).toBeNull();
        expect(result.divider).toBeNull();
    });

    it('returns no stop or sheets for a camera-only link', () => {
        const result = okuBaglanti('#v=1&m=12/39.9/32.8');
        expect(result.stop).toBeNull();
        expect(result.sheets).toEqual([]);
        expect(result.opacity).toBeNull();
    });

    it('puts an undated sheet on the undated stop', () => {
        const result = okuBaglanti('#v=1&m=12/39.9/32.8&l=ankara-resimli-eglenceli');
        expect(result.stop).toBe(0);
        expect(STOPS[0].key).toBe('tarihsiz');
        expect(result.sheets).toEqual(['ankara-resimli-eglenceli']);
    });

    it('reads c=t as today, keeps c=o out of the divider and clamps swipe positions', () => {
        const today = okuBaglanti('#v=1&m=12/39.9/32.8&l=ibrahimsaricicek-1940&c=t');
        expect(today).toEqual({
            view: { center: [32.8, 39.9], zoom: 12 },
            stop: null,
            sheets: [],
            opacity: null,
            divider: null,
            labels: false,
            altta: []
        });
        const opacity = okuBaglanti('#v=1&m=12/39.9/32.8&l=ibrahimsaricicek-1940&c=o');
        expect(opacity.divider).toBeNull();
        const low = okuBaglanti('#v=1&m=12/39.9/32.8&l=ibrahimsaricicek-1940&c=s2');
        expect(low.divider).toBe(5);
        const high = okuBaglanti('#v=1&m=12/39.9/32.8&l=ibrahimsaricicek-1940&c=s99');
        expect(high.divider).toBe(95);
    });

    it('clamps and rounds shared opacity and hides 100', () => {
        const read = suffix => okuBaglanti(`#v=1&m=12/39.9/32.8&l=ibrahimsaricicek-1940${suffix}`).opacity;
        expect(read('*7')).toBe(10);
        expect(read('*82')).toBe(80);
        expect(read('*83')).toBe(85);
        expect(read('*100')).toBeNull();
    });

    it('keeps the turn and tilt of the view, and leaves a flat view without them', () => {
        expect(okuBaglanti('#v=1&m=12/39.9/32.8/20/40').view).toEqual({ center: [32.8, 39.9], zoom: 12, bearing: 20, pitch: 40 });
        expect(okuBaglanti('#v=1&m=12/39.9/32.8/-35').view).toEqual({ center: [32.8, 39.9], zoom: 12, bearing: -35 });
        // A tilt past what the map allows comes back at the limit.
        expect(okuBaglanti('#v=1&m=12/39.9/32.8/0/85').view).toEqual({ center: [32.8, 39.9], zoom: 12, pitch: 60 });
        const flat = okuBaglanti('#v=1&m=12/39.9/32.8').view;
        expect(flat).not.toHaveProperty('bearing');
        expect(flat).not.toHaveProperty('pitch');
    });

    it('drops unknown ids and rejects broken hashes', () => {
        const result = okuBaglanti('#v=1&m=12/39.9/32.8&l=yok-boyle-katman,ibrahimsaricicek-1924,bilinmeyen');
        expect(result.stop).toBe(stopIndexByKey('1924'));
        expect(result.sheets).toEqual(['ibrahimsaricicek-1924']);
        const onlyUnknown = okuBaglanti('#v=1&m=12/39.9/32.8&l=yok-boyle-katman');
        expect(onlyUnknown.stop).toBeNull();
        expect(onlyUnknown.sheets).toEqual([]);
        expect(okuBaglanti('#foo')).toBeNull();
        expect(okuBaglanti('')).toBeNull();
        expect(okuBaglanti('#v=2&m=1/2/3')).toBeNull();
    });
});

describe('yazBaglanti', () => {
    const view = { center: [32.85, 39.93], zoom: 14 };

    it('writes sheets, shared opacity, year, swipe divider and labels', () => {
        const hash = yazBaglanti({
            view,
            stop: stopIndexByKey('1939'),
            sheets: ['ibrahimsaricicek-havaUlus', 'ibrahimsaricicek-havaKizilay'],
            opacity: 70,
            compare: true,
            divider: 40,
            labels: true
        });
        // [R2] A year together is addressed by the year, never by a list of its sheets.
        expect(hash).toBe('#v=1&m=14/39.93/32.85&y=1939&o=70&c=s40&n=1');
    });

    it('[R2] writes one sheet alone by its short name, also in a together year', () => {
        const hash = yazBaglanti({ view, stop: stopIndexByKey('1939'), sheets: ['ibrahimsaricicek-havaKizilay'], opacity: 70, compare: true, divider: 40 });
        expect(hash).toBe('#v=1&m=14/39.93/32.85&l=1939-kizilay*70&c=s40');
    });

    it('omits opacity 100, swipe and labels when they are off', () => {
        const hash = yazBaglanti({
            view,
            stop: stopIndexByKey('1939'),
            sheets: ['ibrahimsaricicek-havaUlus', 'ibrahimsaricicek-havaKizilay'],
            opacity: 100,
            compare: false,
            divider: 40,
            labels: false
        });
        expect(hash).toBe('#v=1&m=14/39.93/32.85&y=1939'); // [R2] a year together: the year only
    });

    it('writes no layers, year or compare for today', () => {
        const hash = yazBaglanti({
            view,
            stop: TODAY,
            sheets: [],
            opacity: 100,
            compare: true,
            divider: 40,
            labels: false
        });
        expect(hash).toBe('#v=1&m=14/39.93/32.85');
    });

    it('writes no year for the undated stop', () => {
        const hash = yazBaglanti({
            view,
            stop: stopIndexByKey('tarihsiz'),
            sheets: ['ankara-resimli-eglenceli'],
            opacity: 100,
            compare: false,
            divider: 50,
            labels: false
        });
        expect(hash).toBe('#v=1&m=14/39.93/32.85&l=resimli');
        expect(hash).not.toContain('y=');
    });
});

describe('short names', () => {
    it('gives every sheet a name of its own: its year and at most one word', () => {
        const names = KATALOG.map(layer => adOf(layer.id));
        expect(new Set(names).size).toBe(KATALOG.length);
        KATALOG.forEach(layer => {
            expect(adOf(layer.id)).toMatch(layer.year === null ? /^[a-z]+$/ : new RegExp(`^${layer.year}(-[a-z0-9]+)?$`));
            expect(kimlikOf(adOf(layer.id))).toBe(layer.id);
        });
    });

    it('opens the same view from the short name and from the old id, for every sheet', () => {
        KATALOG.forEach(layer => {
            const stop = stopIndexOf(layer);
            const hash = yazBaglanti({ view: { center: [32.85, 39.93], zoom: 14 }, stop, sheets: [layer.id], opacity: 60, compare: true, divider: 40 });
            expect(hash).toBe(`#v=1&m=14/39.93/32.85&l=${adOf(layer.id)}*60&c=s40`);
            const opened = okuBaglanti(hash);
            expect(opened).toMatchObject({ stop, sheets: [layer.id], opacity: 60, divider: 40 });
            expect(okuBaglanti(`#v=1&m=14/39.93/32.85&l=${layer.id}*60&c=s40`)).toEqual(opened);
        });
    });

    it('counts a sheet once when a link holds both of its names', () => {
        expect(okuBaglanti('#v=1&m=14/39.93/32.85&l=1940,ibrahimsaricicek-1940').sheets).toEqual(['ibrahimsaricicek-1940']);
    });
});

describe('round trip', () => {
    const view = { center: [32.85, 39.93], zoom: 14 };

    it('round trips the 1939 multi-sheet swipe state', () => {
        const input = {
            view,
            stop: stopIndexByKey('1939'),
            sheets: ['ibrahimsaricicek-havaUlus', 'ibrahimsaricicek-havaKizilay'],
            opacity: 70,
            compare: true,
            divider: 40,
            labels: true
        };
        const result = okuBaglanti(yazBaglanti(input));
        expect(result.view).toEqual(view);
        expect(result.stop).toBe(input.stop);
        // The year comes back as a year: the ruler's rule opens it together.
        expect(result.sheets).toEqual([]);
        expect(result.opacity).toBe(70);
        expect(result.divider).toBe(40);
        expect(result.labels).toBe(true);
    });

    it('round trips a turned and tilted view in every kind of link', () => {
        const tilted = { center: [32.85, 39.93], zoom: 14, bearing: -27.5, pitch: 45 };
        const single = { view: tilted, stop: stopIndexByKey('1928'), sheets: ['ankara-jansen-22584'] };
        const together = { view: tilted, stop: stopIndexByKey('1939'), sheets: ['ibrahimsaricicek-havaUlus', 'ibrahimsaricicek-havaKizilay'] };
        const several = {
            ...single,
            altta: [{ index: stopIndexByKey('1939'), sheets: ['ibrahimsaricicek-havaUlus'], opacity: 100 }]
        };
        [single, together, several].forEach(input => {
            expect(okuBaglanti(yazBaglanti(input)).view).toEqual(tilted);
        });
    });

    it('round trips a 1928 single sheet with opacity 100 and no compare', () => {
        const input = {
            view,
            stop: stopIndexByKey('1928'),
            sheets: ['ankara-jansen-22584'],
            opacity: 100,
            compare: false,
            divider: 40,
            labels: false
        };
        const result = okuBaglanti(yazBaglanti(input));
        expect(result.view).toEqual(view);
        expect(result.stop).toBe(input.stop);
        expect(result.sheets).toEqual(input.sheets);
        expect(result.opacity).toBeNull();
        expect(result.divider).toBeNull();
        expect(result.labels).toBe(false);
    });
});

describe('several years in a link', () => {
    const view = { center: [32.85, 39.93], zoom: 14 };
    const pile = key => STOPS[stopIndexByKey(key)].pile.map(layer => layer.id);

    it('round trips two single sheets', () => {
        const input = {
            view,
            stop: stopIndexByKey('1940'),
            sheets: ['ibrahimsaricicek-1940'],
            opacity: 100,
            altta: [{ index: stopIndexByKey('1924'), sheets: ['ibrahimsaricicek-1924'], opacity: 80 }],
            compare: false,
            divider: 50,
            labels: false
        };
        const hash = yazBaglanti(input);
        expect(hash).toBe('#v=1&m=14/39.93/32.85&l=1924*80,1940');
        expect(okuBaglanti(hash)).toEqual({
            view,
            stop: stopIndexByKey('1940'),
            sheets: ['ibrahimsaricicek-1940'],
            opacity: null,
            divider: null,
            labels: false,
            altta: [{ index: stopIndexByKey('1924'), sheets: ['ibrahimsaricicek-1924'], opacity: 80 }]
        });
    });

    it('round trips a single, a together year and a single with opacities, compare and labels', () => {
        const input = {
            view: { center: [32.85, 39.93], zoom: 15 },
            stop: stopIndexByKey('1940'),
            sheets: ['ibrahimsaricicek-1940'],
            opacity: 50,
            altta: [
                { index: stopIndexByKey('1924'), sheets: ['ibrahimsaricicek-1924'], opacity: 100 },
                { index: stopIndexByKey('1939'), sheets: pile('1939'), opacity: 60 }
            ],
            compare: true,
            divider: 40,
            labels: true
        };
        const hash = yazBaglanti(input);
        expect(hash).toBe('#v=1&m=15/39.93/32.85&l=1924,yil-1939*60,1940*50&c=s40&n=1');
        expect(okuBaglanti(hash)).toEqual({
            view: { center: [32.85, 39.93], zoom: 15 },
            stop: stopIndexByKey('1940'),
            sheets: ['ibrahimsaricicek-1940'],
            opacity: 50,
            divider: 40,
            labels: true,
            altta: [
                { index: stopIndexByKey('1924'), sheets: ['ibrahimsaricicek-1924'], opacity: 100 },
                { index: stopIndexByKey('1939'), sheets: pile('1939'), opacity: 60 }
            ]
        });
    });

    it('round trips a together year as the top selection', () => {
        const input = {
            view,
            stop: stopIndexByKey('1939'),
            sheets: pile('1939'),
            opacity: 60,
            altta: [{ index: stopIndexByKey('1940'), sheets: ['ibrahimsaricicek-1940'], opacity: 100 }],
            compare: false,
            divider: 50,
            labels: false
        };
        const hash = yazBaglanti(input);
        expect(hash).toBe('#v=1&m=14/39.93/32.85&l=1940,yil-1939*60');
        const opened = okuBaglanti(hash);
        expect(opened.stop).toBe(stopIndexByKey('1939'));
        expect(opened.sheets).toEqual(pile('1939'));
        expect(opened.sheets.length).toBeGreaterThan(1);
        expect(opened.opacity).toBe(60);
        expect(opened.altta).toEqual([
            { index: stopIndexByKey('1940'), sheets: ['ibrahimsaricicek-1940'], opacity: 100 }
        ]);
    });

    it('keeps only the last three selections of a longer link', () => {
        const result = okuBaglanti('#v=1&m=14/39.93/32.85&l=1924,1940,1950,1967');
        expect(result.stop).toBe(stopIndexByKey('1967'));
        expect(result.sheets).toEqual(['ibrahimsaricicek-1967']);
        expect(result.opacity).toBeNull();
        expect(result.altta).toEqual([
            { index: stopIndexByKey('1940'), sheets: ['ibrahimsaricicek-1940'], opacity: 100 },
            { index: stopIndexByKey('1950'), sheets: ['ibrahimsaricicek-1950'], opacity: 100 }
        ]);
    });

    it('takes the last occurrence of a repeated stop', () => {
        const result = okuBaglanti('#v=1&m=14/39.93/32.85&l=1924,1940,1924-2*75');
        expect(result.stop).toBe(stopIndexByKey('1924'));
        expect(result.sheets).toEqual(['ankara-1924-orijinal']);
        expect(result.opacity).toBe(75);
        expect(result.altta).toEqual([
            { index: stopIndexByKey('1940'), sheets: ['ibrahimsaricicek-1940'], opacity: 100 }
        ]);

        const year = okuBaglanti('#v=1&m=14/39.93/32.85&l=yil-1939,1940,yil-1939*40');
        expect(year.stop).toBe(stopIndexByKey('1939'));
        expect(year.sheets).toEqual(pile('1939'));
        expect(year.opacity).toBe(40);
        expect(year.altta).toEqual([
            { index: stopIndexByKey('1940'), sheets: ['ibrahimsaricicek-1940'], opacity: 100 }
        ]);
    });

    it('does not write a lower entry on the ruler stop', () => {
        const hash = yazBaglanti({
            view,
            stop: stopIndexByKey('1940'),
            sheets: ['ibrahimsaricicek-1940'],
            opacity: 60,
            altta: [
                { index: stopIndexByKey('1924'), sheets: ['ibrahimsaricicek-1924'], opacity: 80 },
                { index: stopIndexByKey('1940'), sheets: ['ibrahimsaricicek-1940'], opacity: 30 }
            ],
            compare: true,
            divider: 40,
            labels: false
        });
        expect(hash).toBe('#v=1&m=14/39.93/32.85&l=1924*80,1940*60&c=s40');
        const hiddenOnly = yazBaglanti({
            view,
            stop: stopIndexByKey('1940'),
            sheets: ['ibrahimsaricicek-1940'],
            opacity: 60,
            altta: [{ index: stopIndexByKey('1940'), sheets: ['ibrahimsaricicek-1940'], opacity: 30 }],
            compare: false,
            divider: 50,
            labels: false
        });
        expect(hiddenOnly).toBe('#v=1&m=14/39.93/32.85&l=1940*60');
    });

    it('ignores altta when today is the ruler stop', () => {
        const hash = yazBaglanti({
            view,
            stop: TODAY,
            sheets: [],
            opacity: 100,
            altta: [{ index: stopIndexByKey('1924'), sheets: ['ibrahimsaricicek-1924'], opacity: 70 }],
            compare: true,
            divider: 40,
            labels: false
        });
        expect(hash).toBe('#v=1&m=14/39.93/32.85');
    });

    it('keeps single-selection links byte for byte the same with or without empty altta', () => {
        const single = {
            view,
            stop: stopIndexByKey('1939'),
            sheets: ['ibrahimsaricicek-havaKizilay'],
            opacity: 70,
            compare: true,
            divider: 40,
            labels: true
        };
        expect(yazBaglanti(single)).toBe(yazBaglanti({ ...single, altta: [] }));
        expect(yazBaglanti({ ...single, altta: [] })).toBe('#v=1&m=14/39.93/32.85&l=1939-kizilay*70&c=s40&n=1');
        const together = {
            view,
            stop: stopIndexByKey('1939'),
            sheets: pile('1939'),
            opacity: 60,
            compare: true,
            divider: 40,
            labels: false
        };
        expect(yazBaglanti(together)).toBe(yazBaglanti({ ...together, altta: [] }));
        expect(yazBaglanti(together)).toBe('#v=1&m=14/39.93/32.85&y=1939&o=60&c=s40');
    });

    it('ignores yil- tokens for years that are not together and for unknown years', () => {
        const result = okuBaglanti('#v=1&m=14/39.93/32.85&l=yil-1928,yil-9999,1940');
        expect(result.stop).toBe(stopIndexByKey('1940'));
        expect(result.sheets).toEqual(['ibrahimsaricicek-1940']);
        expect(result.altta).toEqual([]);
        const none = okuBaglanti('#v=1&m=14/39.93/32.85&l=yil-1928,yil-9999');
        expect(none.stop).toBeNull();
        expect(none.sheets).toEqual([]);
        expect(none.altta).toEqual([]);
    });

    it('clamps and rounds the opacity of each listed selection', () => {
        const result = okuBaglanti('#v=1&m=14/39.93/32.85&l=yil-1939*7,1940*83');
        expect(result.opacity).toBe(85);
        expect(result.altta).toEqual([
            { index: stopIndexByKey('1939'), sheets: pile('1939'), opacity: 10 }
        ]);
    });
});
