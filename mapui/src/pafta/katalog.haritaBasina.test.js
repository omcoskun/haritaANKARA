// r13: AYARLAR.haritaBasinaDurak true, the site's own setting: every map is a stop of its own,
// the next maps of a year counted on: the key and the link say 1924-2, the visitor reads
// 1924 II (r15). The other suites run with it off (testAyarlari.js).
import { describe, expect, it, vi } from 'vitest';

vi.mock('./ayarlar', async importOriginal => {
    const asil = await importOriginal();
    return { AYARLAR: Object.freeze({ ...asil.AYARLAR, haritaBasinaDurak: true }) };
});

const { AYARLAR } = await import('./ayarlar');
const { KATALOG, STOPS, TODAY, buildStops, stopIndexByKey, stopIndexOf, layerById } = await import('./katalog');
const { okuBaglanti, yazBaglanti } = await import('./baglanti');
const { shortYear, satirParcalari, ekBoyu, secilebilir } = await import('./cetvelCizimi');
const { ROMEN, adParcalari, sesliAd } = await import('./romen');

const stop = key => STOPS[stopIndexByKey(key)];
const ids = key => stop(key).layers.map(layer => layer.id);
const VIEW = { center: [32.85, 39.93], zoom: 14 };

describe('every map a stop of its own (r13)', () => {
    it('is the setting of the site', async () => {
        const { AYARLAR: asil } = await vi.importActual('./ayarlar');
        expect(asil.haritaBasinaDurak).toBe(true);
        expect(AYARLAR.haritaBasinaDurak).toBe(true);
    });

    it('gives every map a stop, the next ones of a year counted on, Bugün last', () => {
        expect(STOPS).toHaveLength(KATALOG.length + 1);
        expect(STOPS[TODAY]).toMatchObject({ key: 'bugun', kind: 'today' });
        STOPS.slice(0, TODAY).forEach(s => {
            expect(s).toMatchObject({ kind: 'year', count: 1, together: false });
            expect(s.layers).toHaveLength(1);
            expect(s.pile).toEqual(s.layers);
            expect(secilebilir(s)).toBe(false);
        });
        expect(STOPS.map(s => s.label).slice(0, 8)).toEqual(['1924', '1924 II', '1928', '1928 II', '1928 III', '1928 IV', '1928 V', '1929']);
        expect(STOPS.filter(s => s.year === 1939).map(s => s.label)).toEqual(['1939', '1939 II', '1939 III', '1939 IV', '1939 V']);
        expect(new Set(STOPS.map(s => s.key)).size).toBe(STOPS.length);
    });

    it('counts in Roman numerals for the visitor only: the keys stay as the links have them (r15)', () => {
        expect(STOPS.map(s => s.key).slice(0, 8)).toEqual(['1924', '1924-2', '1928', '1928-2', '1928-3', '1928-4', '1928-5', '1929']);
        expect(STOPS.filter(s => s.year === 1939).map(s => s.key)).toEqual(['1939', '1939-2', '1939-3', '1939-4', '1939-5']);
        STOPS.forEach(s => expect(s.key, s.label).not.toMatch(/[IVX]/));
        expect(sesliAd(stop('1939-3'))).toBe('1939, 3. harita');
        expect(sesliAd(stop('1939'))).toBe('1939');
        expect(adParcalari(stop('1928-4'))).toEqual(['1928', 'IV']);
    });

    it('keeps the catalog order within a year, the 1924 city map before its Ottoman original', () => {
        expect(ids('1924')).toEqual(['ibrahimsaricicek-1924']);
        expect(ids('1924-2')).toEqual(['ankara-1924-orijinal']);
        expect(stop('1924')).toMatchObject({ sira: 1, year: 1924 });
        expect(stop('1924-2')).toMatchObject({ sira: 2, year: 1924 });
        expect(stop('1940').sira).toBeUndefined();
        expect(stop('1925')).toBeUndefined();
    });

    it('marks a map whose year is an estimate on its own stop', () => {
        const kesin = { id: 'a', year: 1930, category: KATALOG[0].category };
        const tahmini = { id: 'b', year: 1930, yearApproximate: true, category: KATALOG[0].category };
        expect(buildStops([kesin, tahmini], true).map(s => s.label)).toEqual(['1930', '~1930 II', 'Bugün']);
        expect(buildStops([kesin, tahmini], true).map(s => s.key)).toEqual(['1930', '1930-2', 'bugun']);
        expect(buildStops([kesin, tahmini], false).map(s => s.label)).toEqual(['1930', 'Bugün']);
    });

    it('writes and reads a map by its own stop', () => {
        const orijinal = layerById('ankara-1924-orijinal');
        expect(stopIndexOf(orijinal)).toBe(stopIndexByKey('1924-2'));
        const yazilan = yazBaglanti({ view: VIEW, stop: stopIndexByKey('1924-2'), sheets: [orijinal.id] });
        expect(yazilan).toBe('#v=1&m=14/39.93/32.85&l=1924-2');
        ['1924-2', '1925', 'ankara-1924-orijinal'].forEach(token => {
            const result = okuBaglanti(`#v=1&m=14/39.93/32.85&l=${token}`);
            expect(STOPS[result.stop].key, token).toBe('1924-2');
            expect(result.sheets, token).toEqual([orijinal.id]);
        });
    });

    it('opens an old whole-year link at the first map of that year', () => {
        const result = okuBaglanti('#v=1&m=14/39.93/32.85&l=yil-1939*60');
        expect(STOPS[result.stop].key).toBe('1939');
        expect(result.sheets).toEqual(ids('1939'));
        expect(result.opacity).toBe(60);
    });

    it('opens a link with two maps of one year as two stops, the last one on top', () => {
        const result = okuBaglanti('#v=1&m=14/39.93/32.85&l=1924,1924-2*75');
        expect(STOPS[result.stop].key).toBe('1924-2');
        expect(result.altta.map(a => STOPS[a.index].key)).toEqual(['1924']);
    });
});

describe('the row of the ruler with every map on it (r13)', () => {
    const TAM = { size: 15, short: false };
    const ORTA = { size: 14, short: false };
    const KISA = { size: 13, short: true };

    it('writes the next maps of a year by their numeral alone, the years whole or short (r15)', () => {
        expect(satirParcalari(stop('1928-3'), TAM)).toEqual(['', 'III']);
        expect(satirParcalari(stop('1928-3'), ORTA)).toEqual(['', 'III']);
        expect(satirParcalari(stop('1928-3'), KISA)).toEqual(['', 'III']);
        expect(satirParcalari(stop('1939-4'), KISA)).toEqual(['', 'IV']);
        expect(satirParcalari(stop('1928'), ORTA)).toEqual(['1928', '']);
        expect(satirParcalari(stop('1928'), KISA)).toEqual(['’28', '']);
        expect(satirParcalari(stop('1924'), KISA, true)).toEqual(['1924', '']);
        expect(satirParcalari(STOPS[TODAY], KISA)).toEqual(['Bugün', '']);
    });

    it('writes a next map with its year where no map of that year stands before it (r15)', () => {
        // A ruler of one point's maps (NoktaSorgu.js) can begin a year at its third map.
        expect(satirParcalari(stop('1928-3'), TAM, false, false)).toEqual(['1928', 'III']);
        expect(satirParcalari(stop('1928-3'), KISA, false, false)).toEqual(['’28', 'III']);
        expect(satirParcalari(stop('1924-2'), KISA, true, false)).toEqual(['1924', 'II']);
        const tahmini = { key: '1930-2', kind: 'year', label: '~1930 II', year: 1930, sira: 2 };
        expect(satirParcalari(tahmini, KISA, false, false)).toEqual(['~’30', 'II']);
        expect(satirParcalari(tahmini, KISA)).toEqual(['', 'II']);
        // The first map of a year is a year like any other, whatever follows it.
        expect(satirParcalari(stop('1928'), KISA, false, false)).toEqual(['’28', '']);
    });

    it('prints the numeral of a next map as a small capital of the years (r15)', () => {
        // The year's size times ROMEN.oran, to the pixel …
        expect(ekBoyu(15)).toBe(Math.round(15 * ROMEN.oran));
        expect(ekBoyu(15)).toBe(11);
        expect(ekBoyu(20)).toBe(14);
        expect(ekBoyu(30)).toBe(22);
        // … and no numeral goes under 10 px.
        [14, 13, 12, 11].forEach(px => expect(ekBoyu(px), px).toBe(10));
    });

    it('shortens a counted year as it does a year', () => {
        expect(shortYear('1924 II')).toBe('’24 II');
        expect(shortYear('~1930 II')).toBe('~’30 II');
        expect(shortYear('1939 IV')).toBe('’39 IV');
        expect(shortYear('1936')).toBe('’36');
        expect(shortYear('Bugün')).toBe('Bugün');
    });
});
