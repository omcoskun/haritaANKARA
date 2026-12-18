// r13: AYARLAR.haritaBasinaDurak true, the site's own setting: every map is a stop of its own,
// the next maps of a year counted on (1924-2). The other suites run with it off (testAyarlari.js).
import { describe, expect, it, vi } from 'vitest';

vi.mock('./ayarlar', async importOriginal => {
    const asil = await importOriginal();
    return { AYARLAR: Object.freeze({ ...asil.AYARLAR, haritaBasinaDurak: true }) };
});

const { AYARLAR } = await import('./ayarlar');
const { KATALOG, STOPS, TODAY, buildStops, stopIndexByKey, stopIndexOf, layerById } = await import('./katalog');
const { okuBaglanti, yazBaglanti } = await import('./baglanti');
const { shortYear, satirYazisi, yaziBoyu, secilebilir } = await import('./cetvelCizimi');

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
        expect(STOPS.map(s => s.label).slice(0, 8)).toEqual(['1924', '1924-2', '1928', '1928-2', '1928-3', '1928-4', '1928-5', '1929']);
        expect(STOPS.filter(s => s.year === 1939).map(s => s.label)).toEqual(['1939', '1939-2', '1939-3', '1939-4', '1939-5']);
        expect(new Set(STOPS.map(s => s.key)).size).toBe(STOPS.length);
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
        expect(buildStops([kesin, tahmini], true).map(s => s.label)).toEqual(['1930', '~1930-2', 'Bugün']);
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
    const EK = { size: 14, short: false, ek: 11 };
    const KISA_EK = { size: 13, short: true, ek: 10 };

    it('writes the next maps of a year whole, by their number alone, or short', () => {
        expect(satirYazisi(stop('1928-3'), TAM)).toBe('1928-3');
        expect(satirYazisi(stop('1928-3'), EK)).toBe('3');
        expect(satirYazisi(stop('1928'), EK)).toBe('1928');
        expect(satirYazisi(stop('1928'), KISA_EK)).toBe('’28');
        expect(satirYazisi(stop('1924'), KISA_EK, true)).toBe('1924');
        expect(satirYazisi(stop('1928-3'), KISA_EK)).toBe('3');
        expect(satirYazisi(STOPS[TODAY], KISA_EK)).toBe('Bugün');
    });

    it('prints the number of a next map smaller than the years (r14)', () => {
        expect(yaziBoyu(stop('1928'), EK)).toBe(14);
        expect(yaziBoyu(stop('1928-3'), EK)).toBe(11);
        expect(yaziBoyu(stop('1928-3'), KISA_EK)).toBe(10);
        // Whole labels keep the size of the row, and no number goes under 10 px.
        expect(yaziBoyu(stop('1928-3'), TAM)).toBe(15);
        expect(yaziBoyu(stop('1928-3'), { size: 11, ek: 8 })).toBe(10);
        expect(yaziBoyu(STOPS[TODAY], EK)).toBe(14);
    });

    it('shortens a counted year as it does a year', () => {
        expect(shortYear('1924-2')).toBe('’24-2');
        expect(shortYear('~1930-2')).toBe('~’30-2');
        expect(shortYear('1936')).toBe('’36');
        expect(shortYear('Bugün')).toBe('Bugün');
    });
});
