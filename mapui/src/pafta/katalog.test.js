import { describe, expect, it } from 'vitest';
import {
    groupNames,
    groupText,
    STOPS,
    TODAY,
    buildStops,
    documentTitle,
    drawOrder,
    hintText,
    layerById,
    ownName,
    sheetName,
    sheetSub,
    spokenYear,
    stopIndexByKey,
    stopIndexOf,
    valueText,
    yearText
} from './katalog';

const stop = key => STOPS[stopIndexByKey(key)];
const sheet = id => layerById(id);

describe('stops', () => {
    it('puts the undated pile first, one stop per year, and Bugün last', () => {
        expect(STOPS).toHaveLength(24);
        expect(STOPS[0]).toMatchObject({ key: 'tarihsiz', kind: 'undated', label: 'Tarihsiz', tick: '?', count: 1 });
        expect(STOPS[TODAY]).toMatchObject({ key: 'bugun', kind: 'today', label: 'Bugün', count: 0 });
        expect(STOPS.map(s => s.label).slice(1, 6)).toEqual(['1924', '1928', '1929', '~1930', '1932']);
        expect(stop('1939').layers.map(l => l.id)).toEqual([
            'ibrahimsaricicek-havaUlus',
            'ibrahimsaricicek-havaYenisehir',
            'ibrahimsaricicek-havaKizilay',
            'ankara-hava-gar-okan',
            'ankara-hava-kale-okan'
        ]);
        expect(STOPS.reduce((sum, s) => sum + s.count, 0)).toBe(37);
    });

    it('marks a year approximate only when every sheet of it is', () => {
        expect(stop('1928').label).toBe('1928');
        expect(stop('1930').label).toBe('~1930');
        expect(stop('1975').label).toBe('~1975');
    });

    it('works without an undated pile', () => {
        const stops = buildStops([{ id: 'a', year: 1940, category: 'map', displayName: '1940' }]);
        expect(stops.map(s => s.key)).toEqual(['1940', 'bugun']);
    });

    it('finds the stop of a sheet', () => {
        expect(stopIndexOf(sheet('ankara-jansen-angora'))).toBe(stopIndexByKey('1928'));
        expect(stopIndexOf(null)).toBe(-1);
    });
});

describe('words', () => {
    it('names a sheet by its own name, otherwise by its type', () => {
        expect(ownName(sheet('ibrahimsaricicek-1940'))).toBe('');
        expect(sheetName(sheet('ibrahimsaricicek-1940'))).toBe('Harita');
        expect(sheetSub(sheet('ibrahimsaricicek-1940'))).toBe('');
        expect(sheetName(sheet('ankara-jansen-angora'))).toBe('Jansen Angora bölgeleme');
        expect(sheetSub(sheet('ankara-jansen-angora'))).toBe('Plan');
        expect(ownName(sheet('ankara-1960s'))).toBe('1960’lar');
    });

    it('prints and speaks the year', () => {
        expect(yearText(stop('1928'), sheet('ankara-jansen-4000'))).toBe('~1928');
        expect(spokenYear(stop('1928'), sheet('ankara-jansen-4000'))).toBe('yaklaşık 1928');
        expect(yearText(STOPS[0], sheet('ankara-resimli-eglenceli'))).toBe('Tarihsiz');
        expect(yearText(STOPS[TODAY], null)).toBe('Bugün');
    });

    it('builds the ruler value text of the spec', () => {
        expect(valueText(STOPS[TODAY], [])).toBe('Bugün, uydu görüntüsü');
        expect(valueText(stop('1940'), [sheet('ibrahimsaricicek-1940')])).toBe('1940, Harita');
        expect(valueText(stop('1928'), [sheet('ankara-jansen-angora')])).toBe('1928, Plan: Jansen Angora bölgeleme, 5 görüntüden 3.');
        expect(valueText(STOPS[0], [sheet('ankara-resimli-eglenceli')])).toBe('Tarihsiz, Harita: Resimli Ankara');
        expect(valueText(stop('1930'), [sheet('ankara-1930-umumi-insaat')])).toBe('yaklaşık 1930, Plan: Umumi İnşaat Planı');
    });

    it('[R2] speaks a year shown together', () => {
        expect(valueText(stop('1939'), stop('1939').pile)).toBe('1939, 5 hava fotoğrafı birlikte.');
        expect(valueText(stop('1934'), stop('1934').pile)).toBe('1934, harita ve hava fotoğrafı birlikte.');
    });

    it('[R2] names what a group is made of, and its sheets in list order', () => {
        expect(groupText(stop('1939').layers)).toBe('5 hava fotoğrafı');
        expect(groupText(stop('1936').layers)).toBe('2 plan');
        expect(groupText(stop('1957').layers)).toBe('Plan ve hava fotoğrafı');
        expect(groupNames(stop('1939'))).toBe('Ulus · Yenişehir · Kızılay · Gar · Kale');
    });

    it('titles the document', () => {
        expect(documentTitle(STOPS[TODAY], [])).toBe('Harita Ankara');
        expect(documentTitle(stop('1940'), [sheet('ibrahimsaricicek-1940')])).toBe('1940 · Harita — Harita Ankara');
        expect(documentTitle(stop('1939'), stop('1939').pile)).toBe('1939 · 5 hava fotoğrafı — Harita Ankara');
    });

    it('titles the undated stop', () => {
        expect(documentTitle(STOPS[0], [sheet('ankara-resimli-eglenceli')]))
            .toBe('Tarihsiz · Resimli Ankara — Harita Ankara');
    });

    it('builds the first-visit hint from the catalog', () => {
        expect(hintText()).toBe('37 görüntü, en eskisi 1924.');
    });
});

describe('drawOrder', () => {
    it('draws the largest sheet first and keeps the input untouched', () => {
        const big = { id: 'big', bounds: [0, 0, 2, 2] };
        const small = { id: 'small', bounds: [0, 0, 1, 1] };
        const input = [small, big];
        expect(drawOrder(input).map(l => l.id)).toEqual(['big', 'small']);
        expect(input.map(l => l.id)).toEqual(['small', 'big']);
    });

    it('puts a sheet without bounds last', () => {
        const big = { id: 'big', bounds: [0, 0, 2, 2] };
        const small = { id: 'small', bounds: [0, 0, 1, 1] };
        const bare = { id: 'bare' };
        const input = [bare, small, big];
        expect(drawOrder(input).map(l => l.id)).toEqual(['big', 'small', 'bare']);
        expect(input.map(l => l.id)).toEqual(['bare', 'small', 'big']);
    });
});
