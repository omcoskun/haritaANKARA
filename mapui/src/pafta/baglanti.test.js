import { describe, it, expect } from 'vitest';
import { okuBaglanti, yazBaglanti } from './baglanti';
import { adOf, kimlikOf } from './baglantiAdi';
import { KATALOG, STOPS, TODAY, layerById, stopIndexByKey, stopIndexOf } from './katalog';

// The per-sheet strengths have tests of their own (below); these check the older fields.
const sansOpak = ({ opak, ...rest }) => rest;

describe('okuBaglanti', () => {
    it('reads a single dated sheet with opacity', () => {
        const result = okuBaglanti('#v=1&m=14/39.93/32.85&l=ibrahimsaricicek-1940*80&y=1940');
        expect(result).toEqual({
            view: { center: [32.85, 39.93], zoom: 14 },
            stop: stopIndexByKey('1940'),
            sheets: ['ibrahimsaricicek-1940'],
            opacity: 80,
            divider: null,
            altta: []
        });
    });

    it('reads the same result with or without the removed n label parameter, and has no labels key', () => {
        const withN = okuBaglanti('#v=1&m=15/39.94/32.85&l=1924&n=1');
        const withoutN = okuBaglanti('#v=1&m=15/39.94/32.85&l=1924');
        expect(withN).toEqual(withoutN);
        expect(withN).not.toHaveProperty('labels');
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

    it('keeps only the listed subset of a 1939 together year in catalog order with swipe divider', () => {
        const result = okuBaglanti('#v=1&m=14/39.93/32.85&l=ibrahimsaricicek-havaUlus,ibrahimsaricicek-havaYenisehir,ibrahimsaricicek-havaKizilay&c=s30');
        expect(result.stop).toBe(stopIndexByKey('1939'));
        expect(result.sheets).toEqual([
            'ibrahimsaricicek-havaUlus',
            'ibrahimsaricicek-havaYenisehir',
            'ibrahimsaricicek-havaKizilay'
        ]);
        expect(result.divider).toBe(30);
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

    it('opens Resimli Ankara on its year, by its id, its name and the name it had while undated', () => {
        ['ankara-resimli-eglenceli', '1965', 'resimli'].forEach(token => {
            const result = okuBaglanti(`#v=1&m=12/39.9/32.8&l=${token}`);
            expect(STOPS[result.stop].key, token).toBe('1965');
            expect(result.sheets, token).toEqual(['ankara-resimli-eglenceli']);
        });
    });

    it('reads c=t as today, keeps c=o out of the divider and clamps swipe positions', () => {
        const today = okuBaglanti('#v=1&m=12/39.9/32.8&l=ibrahimsaricicek-1940&c=t');
        expect(today).toEqual({
            view: { center: [32.8, 39.9], zoom: 12 },
            stop: null,
            sheets: [],
            opacity: null,
            divider: null,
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

    it('writes each listed sheet of a together subset with its opacity and swipe divider', () => {
        const hash = yazBaglanti({
            view,
            stop: stopIndexByKey('1939'),
            sheets: ['ibrahimsaricicek-havaUlus', 'ibrahimsaricicek-havaKizilay'],
            opacity: 70,
            compare: true,
            divider: 40
        });
        expect(hash).toBe('#v=1&m=14/39.93/32.85&l=1939-ulus*70,1939-kizilay*70&c=s40');
    });

    it('never writes the removed n label parameter, even when a stale labels option is passed', () => {
        const hash = yazBaglanti({
            view,
            stop: stopIndexByKey('1939'),
            sheets: ['ibrahimsaricicek-havaKizilay'],
            opacity: 70,
            compare: true,
            divider: 40,
            labels: true
        });
        expect(hash).not.toContain('n=1');
        expect(hash).not.toContain('n=');
        expect(hash).toBe('#v=1&m=14/39.93/32.85&l=1939-kizilay*70&c=s40');
    });

    it('[R2] writes one sheet alone by its short name, also in a together year', () => {
        const hash = yazBaglanti({ view, stop: stopIndexByKey('1939'), sheets: ['ibrahimsaricicek-havaKizilay'], opacity: 70, compare: true, divider: 40 });
        expect(hash).toBe('#v=1&m=14/39.93/32.85&l=1939-kizilay*70&c=s40');
    });

    it('omits opacity 100 and swipe when they are off', () => {
        const hash = yazBaglanti({
            view,
            stop: stopIndexByKey('1939'),
            sheets: ['ibrahimsaricicek-havaUlus', 'ibrahimsaricicek-havaKizilay'],
            opacity: 100,
            compare: false,
            divider: 40
        });
        expect(hash).toBe('#v=1&m=14/39.93/32.85&l=1939-ulus,1939-kizilay');
    });

    it('writes no layers, year or compare for today', () => {
        const hash = yazBaglanti({
            view,
            stop: TODAY,
            sheets: [],
            opacity: 100,
            compare: true,
            divider: 40
        });
        expect(hash).toBe('#v=1&m=14/39.93/32.85');
    });

    it('shares Resimli Ankara by its year', () => {
        const hash = yazBaglanti({
            view,
            stop: stopIndexByKey('1965'),
            sheets: ['ankara-resimli-eglenceli'],
            opacity: 100,
            compare: false,
            divider: 50
        });
        expect(hash).toBe('#v=1&m=14/39.93/32.85&l=1965');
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

    // r13: the Ottoman original is back in 1924 and written 1924-2 again; the links shared while
    // it stood in 1925 (r6-r12) keep opening it.
    it('writes the Ottoman original as 1924-2 and still opens the links shared as 1925', () => {
        expect(STOPS[stopIndexOf(layerById('ankara-1924-orijinal'))].key).toBe('1924');
        expect(adOf('ankara-1924-orijinal')).toBe('1924-2');
        expect(kimlikOf('1924-2')).toBe('ankara-1924-orijinal');
        expect(kimlikOf('1925')).toBe('ankara-1924-orijinal');
        ['1925', '1924-2', 'ankara-1924-orijinal'].forEach(token => {
            const result = okuBaglanti(`#v=1&m=14/39.93/32.85&l=${token}*75`);
            expect(STOPS[result.stop].key, token).toBe('1924');
            expect(result.sheets, token).toEqual(['ankara-1924-orijinal']);
            expect(result.opacity, token).toBe(75);
        });
        const yazilan = yazBaglanti({ view: { center: [32.85, 39.93], zoom: 14 }, stop: stopIndexByKey('1924'), sheets: ['ankara-1924-orijinal'] });
        expect(yazilan).toBe('#v=1&m=14/39.93/32.85&l=1924-2');
        // A link with both 1924 maps opens them in their one year, each with its own strength.
        const ikisi = okuBaglanti('#v=1&m=14/39.93/32.85&l=1924,1924-2*75');
        expect(ikisi).toMatchObject({ stop: stopIndexByKey('1924'), sheets: ['ibrahimsaricicek-1924', 'ankara-1924-orijinal'], altta: [] });
        expect(ikisi.opak).toEqual({ 'ibrahimsaricicek-1924': 100, 'ankara-1924-orijinal': 75 });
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
            divider: 40
        };
        const result = okuBaglanti(yazBaglanti(input));
        expect(result.view).toEqual(view);
        expect(result.stop).toBe(input.stop);
        expect(result.sheets).toEqual(input.sheets);
        expect(result.opacity).toBe(70);
        expect(result.divider).toBe(40);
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
            divider: 40
        };
        const result = okuBaglanti(yazBaglanti(input));
        expect(result.view).toEqual(view);
        expect(result.stop).toBe(input.stop);
        expect(result.sheets).toEqual(input.sheets);
        expect(result.opacity).toBeNull();
        expect(result.divider).toBeNull();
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
            divider: 50
        };
        const hash = yazBaglanti(input);
        expect(hash).toBe('#v=1&m=14/39.93/32.85&l=1924*80,1940');
        expect(sansOpak(okuBaglanti(hash))).toEqual({
            view,
            stop: stopIndexByKey('1940'),
            sheets: ['ibrahimsaricicek-1940'],
            opacity: null,
            divider: null,
            altta: [{ index: stopIndexByKey('1924'), sheets: ['ibrahimsaricicek-1924'], opacity: 80 }]
        });
    });

    it('round trips a single, a together year and a single with opacities and compare', () => {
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
            divider: 40
        };
        const hash = yazBaglanti(input);
        expect(hash).toBe('#v=1&m=15/39.93/32.85&l=1924,yil-1939*60,1940*50&c=s40');
        expect(sansOpak(okuBaglanti(hash))).toEqual({
            view: { center: [32.85, 39.93], zoom: 15 },
            stop: stopIndexByKey('1940'),
            sheets: ['ibrahimsaricicek-1940'],
            opacity: 50,
            divider: 40,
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
            divider: 50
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
        const result = okuBaglanti('#v=1&m=14/39.93/32.85&l=1937-ayrinti,1940,1937-genel*75');
        expect(result.stop).toBe(stopIndexByKey('1937'));
        expect(result.sheets).toEqual(['ibrahimsaricicek-jansen2k', 'ibrahimsaricicek-jansen10k']);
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
            divider: 40
        });
        expect(hash).toBe('#v=1&m=14/39.93/32.85&l=1924*80,1940*60&c=s40');
        const hiddenOnly = yazBaglanti({
            view,
            stop: stopIndexByKey('1940'),
            sheets: ['ibrahimsaricicek-1940'],
            opacity: 60,
            altta: [{ index: stopIndexByKey('1940'), sheets: ['ibrahimsaricicek-1940'], opacity: 30 }],
            compare: false,
            divider: 50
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
            divider: 40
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
            divider: 40
        };
        expect(yazBaglanti(single)).toBe(yazBaglanti({ ...single, altta: [] }));
        expect(yazBaglanti({ ...single, altta: [] })).toBe('#v=1&m=14/39.93/32.85&l=1939-kizilay*70&c=s40');
        const together = {
            view,
            stop: stopIndexByKey('1939'),
            sheets: pile('1939'),
            opacity: 60,
            compare: true,
            divider: 40
        };
        expect(yazBaglanti(together)).toBe(yazBaglanti({ ...together, altta: [] }));
        expect(yazBaglanti(together)).toBe('#v=1&m=14/39.93/32.85&l=yil-1939*60&c=s40');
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

describe('multi-sheet links', () => {
    const view = { center: [32.85, 39.93], zoom: 14 };
    const Y1928 = stopIndexByKey('1928');
    const Y1939 = stopIndexByKey('1939');
    const Y1940 = stopIndexByKey('1940');
    const ids1928 = STOPS[Y1928].layers.map(layer => layer.id);
    const ids1939 = STOPS[Y1939].layers.map(layer => layer.id);
    const pile1939 = STOPS[Y1939].pile.map(layer => layer.id);
    const pair1928 = [ids1928[0], ids1928[2]];
    const pair1939 = [ids1939[0], ids1939[2]];

    it('keeps today and a single sheet written as before', () => {
        expect(yazBaglanti({ view, stop: TODAY, sheets: [], opacity: 100, compare: true, divider: 40 }))
            .toBe('#v=1&m=14/39.93/32.85');
        expect(yazBaglanti({
            view,
            stop: Y1940,
            sheets: ['ibrahimsaricicek-1940'],
            opacity: 70,
            compare: true,
            divider: 50
        })).toBe('#v=1&m=14/39.93/32.85&l=1940*70&c=s50');
        expect(yazBaglanti({
            view,
            stop: Y1940,
            sheets: ['ibrahimsaricicek-1940'],
            opacity: 100,
            compare: false,
            divider: 50
        })).toBe('#v=1&m=14/39.93/32.85&l=1940');
    });

    it('writes and reads two sheets of a non-together year in their order', () => {
        const hash = yazBaglanti({
            view,
            stop: Y1928,
            sheets: pair1928,
            opacity: 60,
            compare: true,
            divider: 40
        });
        expect(hash).toBe('#v=1&m=14/39.93/32.85&l=1928-yenisehir*60,1928-angora*60&c=s40');
        expect(sansOpak(okuBaglanti(hash))).toEqual({
            view,
            stop: Y1928,
            sheets: pair1928,
            opacity: 60,
            divider: 40,
            altta: []
        });
    });

    it('reads listed sheets once in catalog order for a non-together year', () => {
        const result = okuBaglanti(
            `#v=1&m=14/39.93/32.85&l=${adOf(pair1928[1])},${adOf(pair1928[0])},${adOf(pair1928[1])}`
        );
        expect(sansOpak(result)).toEqual({
            view,
            stop: Y1928,
            sheets: pair1928,
            opacity: null,
            divider: null,
            altta: []
        });
    });

    it('writes and reads a listed subset of a together year in catalog order', () => {
        const hash = yazBaglanti({
            view,
            stop: Y1939,
            sheets: pair1939,
            opacity: 60,
            compare: false,
            divider: 50
        });
        expect(hash).toBe('#v=1&m=14/39.93/32.85&l=1939-ulus*60,1939-kizilay*60');
        expect(sansOpak(okuBaglanti(hash))).toEqual({
            view,
            stop: Y1939,
            sheets: pair1939,
            opacity: 60,
            divider: null,
            altta: []
        });
        const reversed = okuBaglanti(
            `#v=1&m=14/39.93/32.85&l=${adOf(pair1939[1])}*45,${adOf(pair1939[0])}*75`
        );
        expect(reversed).toMatchObject({ stop: Y1939, sheets: pair1939, opacity: 75 });
    });

    it('writes and reads a whole together year as yil- even alone', () => {
        const hash = yazBaglanti({
            view,
            stop: Y1939,
            sheets: pile1939,
            opacity: 70,
            compare: true,
            divider: 40
        });
        expect(hash).toBe('#v=1&m=14/39.93/32.85&l=yil-1939*70&c=s40');
        expect(sansOpak(okuBaglanti(hash))).toEqual({
            view,
            stop: Y1939,
            sheets: pile1939,
            opacity: 70,
            divider: 40,
            altta: []
        });
        const plain = yazBaglanti({
            view,
            stop: Y1939,
            sheets: pile1939,
            opacity: 100,
            compare: false,
            divider: 50
        });
        expect(plain).toBe('#v=1&m=14/39.93/32.85&l=yil-1939');
        expect(okuBaglanti(plain)).toMatchObject({ stop: Y1939, sheets: pile1939, opacity: null, divider: null });
        const explicit = okuBaglanti(`#v=1&m=14/39.93/32.85&l=${ids1939.map(adOf).join(',')}`);
        expect(explicit).toMatchObject({ stop: Y1939, sheets: pile1939 });
    });

    it('writes three years bottom first with each sheet carrying its year opacity', () => {
        const input = {
            view,
            stop: Y1940,
            sheets: ['ibrahimsaricicek-1940'],
            opacity: 50,
            altta: [
                { index: Y1928, sheets: pair1928, opacity: 80 },
                { index: Y1939, sheets: pair1939, opacity: 60 }
            ],
            compare: true,
            divider: 40
        };
        const hash = yazBaglanti(input);
        expect(hash).toBe(
            '#v=1&m=14/39.93/32.85&l=1928-yenisehir*80,1928-angora*80,1939-ulus*60,1939-kizilay*60,1940*50&c=s40'
        );
        expect(sansOpak(okuBaglanti(hash))).toEqual({
            view,
            stop: Y1940,
            sheets: ['ibrahimsaricicek-1940'],
            opacity: 50,
            divider: 40,
            altta: [
                { index: Y1928, sheets: pair1928, opacity: 80 },
                { index: Y1939, sheets: pair1939, opacity: 60 }
            ]
        });
    });
});

describe('R3: per-image strengths and both sides of a comparison', () => {
    const view = { center: [32.85, 39.93], zoom: 14, bearing: 30, pitch: 20 };
    const I1937 = stopIndexByKey('1937');
    const [ayrinti, genel] = STOPS[I1937].layers.map(layer => layer.id);
    const I1939 = stopIndexByKey('1939');
    const ids1939 = STOPS[I1939].layers.map(layer => layer.id);

    it('keeps two 1937 plans at 35 and 100 on the same side', () => {
        const hash = yazBaglanti({ view, stop: I1937, sheets: [ayrinti, genel], opak: { [ayrinti]: 35 } });
        expect(hash).toContain(`l=${adOf(ayrinti)}*35,${adOf(genel)}`);
        const link = okuBaglanti(hash);
        expect(link).toMatchObject({ stop: I1937, sheets: [ayrinti, genel], view });
        expect(link.opak[ayrinti]).toBe(35);
        expect(link.opak[genel] === undefined || link.opak[genel] === 100).toBe(true);
    });

    it('writes the right side in r and reads both sides, their strengths and the divider back', () => {
        const hash = yazBaglanti({
            view, stop: I1937, sheets: [ayrinti], opak: { [ayrinti]: 35 }, compare: true, divider: 42,
            sag: { index: I1937, sheets: [genel] }
        });
        expect(hash).toMatch(/c=s42/);
        expect(hash).toMatch(new RegExp(`&r=${adOf(genel)}$`));
        const link = okuBaglanti(hash);
        expect(link).toMatchObject({ stop: I1937, sheets: [ayrinti], divider: 42, sag: { index: I1937, sheets: [genel] } });
        expect(link.opak[ayrinti]).toBe(35);
    });

    it('drops r without a divider and leaves the right side at today without r', () => {
        const plain = yazBaglanti({ view, stop: I1937, sheets: [ayrinti], compare: false, sag: { index: I1937, sheets: [genel] } });
        expect(plain).not.toContain('r=');
        const today = yazBaglanti({ view, stop: I1937, sheets: [ayrinti], compare: true, divider: 50, sag: null });
        expect(today).not.toContain('r=');
        expect(okuBaglanti(today).sag).toBeUndefined();
    });

    it('opens the same four 1939 photographs it was given', () => {
        const four = ids1939.slice(0, 4);
        const link = okuBaglanti(yazBaglanti({ view, stop: I1939, sheets: four }));
        expect(link.stop).toBe(I1939);
        expect(link.sheets.slice().sort()).toEqual(four.slice().sort());
    });

    it('writes a whole together year as its year only while all its strengths are equal', () => {
        const all = STOPS[I1939].pile.map(layer => layer.id);
        const even = yazBaglanti({ view, stop: I1939, sheets: all, opak: Object.fromEntries(all.map(id => [id, 60])), altta: [{ index: I1937, sheets: [ayrinti] }] });
        expect(even).toContain('yil-1939*60');
        const uneven = yazBaglanti({ view, stop: I1939, sheets: all, opak: { [all[0]]: 60 }, altta: [{ index: I1937, sheets: [ayrinti] }] });
        expect(uneven).not.toContain('yil-1939');
        const link = okuBaglanti(uneven);
        expect(link.opak[all[0]]).toBe(60);
        expect(link.sheets.slice().sort()).toEqual(all.slice().sort());
    });
});
