import { describe, expect, test } from 'vitest';
import { LAYER_CATEGORIES, formatLayerYear, layers, parseLayerYear } from './layers';
import layerBounds from './layerBounds.json';
import { layers as legacyLayers } from '../components/Map/Layers';

const UPSTREAM_TILESETS = {
    'ibrahimsaricicek-1924': 'mapbox://omcoskun.ankara-1924-v2',
    'ibrahimsaricicek-1934': 'mapbox://omcoskun.ankara-1934',
    'ibrahimsaricicek-1940': 'mapbox://omcoskun.ankara-1940',
    'ibrahimsaricicek-1960': 'mapbox://omcoskun.ankara-1960',
    'ibrahimsaricicek-1967': 'mapbox://omcoskun.ankara-1967',
    'ibrahimsaricicek-1972': 'mapbox://omcoskun.ankara-1972',
    'ibrahimsaricicek-1982': 'mapbox://omcoskun.ankara-1982',
    'ibrahimsaricicek-1998': 'mapbox://omcoskun.ankara-1998',
    'ibrahimsaricicek-2000': 'mapbox://omcoskun.ankara-2000',
    'ibrahimsaricicek-jansen2k': 'mapbox://omcoskun.ankara-1937-jansen-2000',
    'ibrahimsaricicek-jansen10k': 'mapbox://omcoskun.ankara-1937-jansen-10000',
    'ibrahimsaricicek-1950': 'mapbox://omcoskun.ankara-1950',
    'ibrahimsaricicek-uybadin': 'mapbox://omcoskun.ankara-1957-uybadin-yucel',
    'clbshfshp005214o7ad5sw4pi': 'mapbox://omcoskun.ankara-1934-hava-kizilay',
    'ibrahimsaricicek-havaUlus': 'mapbox://omcoskun.ankara-1939-hava-ulus',
    'ibrahimsaricicek-havaYenisehir': 'mapbox://omcoskun.ankara-1939-hava-yenisehir',
    'ibrahimsaricicek-havaKizilay': 'mapbox://omcoskun.ankara-1939-hava-kizilay',
    'clbmjmh92000e14rx6s6rq7gz': 'mapbox://omcoskun.ankara-2011-hava',
    'clbmhv89d000d14pg66gc1vz9': 'mapbox://omcoskun.ankara-2018-hava',
    'ankara-resimli-eglenceli': 'mapbox://omcoskun.ankara-resimli-eglenceli',
    'ankara-gazi-ciftlikleri': 'mapbox://ibrahimsaricicek.ankara-1929-gazi-ciftlikleri',
    'ankara-1924-orijinal': 'mapbox://ibrahimsaricicek.ankara-1924-orijinal',
    'ankara-1960s': 'mapbox://ibrahimsaricicek.ankara-1960s',
    'ankara-jansen-22584': 'mapbox://omcoskun.ankara-1928-jansen-22584',
    'ankara-jansen-4000': 'mapbox://omcoskun.ankara-1928-jansen-4000',
    'ankara-jansen-aoc': 'mapbox://omcoskun.ankara-1936-jansen-aoc-2500',
    'ankara-jansen-angora': 'mapbox://omcoskun.ankara-1928-jansen-angora',
    'ankara-jansen-22598': 'mapbox://ibrahimsaricicek.ankara-1928-jansen-22598',
    'ankara-jansen-22581': 'mapbox://ibrahimsaricicek.ankara-1928-jansen-22581',
    'ankara-1930-umumi-insaat': 'mapbox://ibrahimsaricicek.ankara-1930-umumi-insaat',
    'ankara-jansen-500-kale': 'mapbox://ibrahimsaricicek.ankara-1936-jansen-500-kale',
    'ankara-jansen-500-pazar': 'mapbox://ibrahimsaricicek.ankara-1938-jansen-500-pazar',
    'ankara-hacettepe': 'mapbox://omcoskun.ankara-hava-hacettepe',
    'ankara-hava-gar-okan': 'mapbox://ibrahimsaricicek.ankara-hava-gar-okan',
    'ankara-hava-kale-okan': 'mapbox://ibrahimsaricicek.ankara-hava-kale-okan',
    'ankara-1957-hava': 'mapbox://ibrahimsaricicek.ankara-1957-hava',
    'ankara-1932-hava': 'mapbox://ibrahimsaricicek.ankara-1932-hava'
};

const NO_YEAR_IDS = [];

// r11: the estimated years were researched and set; the catalog has no estimate left.
const APPROXIMATE_YEARS = {};

const RESEARCHED_YEARS = {
    'ankara-1960s': 1950,
    'ankara-jansen-4000': 1928,
    'ankara-jansen-22581': 1928,
    'ankara-1930-umumi-insaat': 1933,
    'ankara-hacettepe': 1975
};

describe('layer catalog', () => {
    test('has unique ids and keeps the legacy re-export in sync', () => {
        const ids = layers.map(layer => layer.id);
        expect(new Set(ids).size).toBe(ids.length);
        expect(legacyLayers).toBe(layers);
    });

    test('keeps the exact upstream layer-id to tileset mapping for all 37 layers', () => {
        expect(layers).toHaveLength(37);
        const mapping = Object.fromEntries(layers.map(layer => [layer.id, layer.source]));
        expect(mapping).toEqual(UPSTREAM_TILESETS);
        layers.forEach(layer => {
            expect(layer.minzoom).toBe(0);
            expect(layer.maxzoom).toBe(22);
        });
    });

    test('exports category headings from the catalog', () => {
        expect(LAYER_CATEGORIES).toEqual([
            { id: 'map', label: 'Haritalar' },
            { id: 'plan', label: 'Planlar' },
            { id: 'aerialPhoto', label: 'Hava fotoğrafları' }
        ]);
    });

    test('has a valid category and a matching legacy type', () => {
        const categoryIds = LAYER_CATEGORIES.map(category => category.id);
        layers.forEach(layer => {
            expect(categoryIds).toContain(layer.category);
            expect(layer.type).toBe(layer.category);
            expect(layer.displayName.length).toBeGreaterThan(0);
            expect(layer.shortName.length).toBeGreaterThan(0);
        });
        expect(layers.filter(layer => layer.category === 'map')).toHaveLength(13);
        expect(layers.filter(layer => layer.category === 'plan')).toHaveLength(13);
        expect(layers.filter(layer => layer.category === 'aerialPhoto')).toHaveLength(11);
    });

    test('has unique human-friendly short names', () => {
        const shortNames = layers.map(layer => layer.shortName);
        expect(new Set(shortNames).size).toBe(shortNames.length);
        const byId = Object.fromEntries(layers.map(layer => [layer.id, layer]));
        expect(byId['clbshfshp005214o7ad5sw4pi'].shortName).toBe('Kızılay 1934');
        expect(byId['ibrahimsaricicek-havaKizilay'].shortName).toBe('Kızılay 1939');
    });

    test('parses years, supports null-year layers and marks approximate years', () => {
        layers.forEach(layer => {
            if (NO_YEAR_IDS.includes(layer.id)) {
                expect(layer.year).toBeNull();
                expect(layer.yearApproximate).toBe(false);
                return;
            }
            expect(typeof layer.year).toBe('number');
            expect(Number.isFinite(layer.year)).toBe(true);
            expect(layer.year).toBeGreaterThanOrEqual(1900);
            expect(layer.year).toBeLessThanOrEqual(2100);
            expect(layer.year).toBe(parseLayerYear(layer.displayName));
            if (APPROXIMATE_YEARS[layer.id]) {
                expect(layer.year).toBe(APPROXIMATE_YEARS[layer.id]);
                expect(layer.yearApproximate).toBe(true);
            } else {
                expect(layer.yearApproximate).toBe(false);
            }
        });
        expect(layers.find(layer => layer.id === 'ibrahimsaricicek-jansen2k').year).toBe(1937);
        expect(layers.find(layer => layer.id === 'ibrahimsaricicek-uybadin').year).toBe(1957);
        expect(layers.find(layer => layer.id === 'ibrahimsaricicek-1924').year).toBe(1924);
        expect(layers.find(layer => layer.id === 'ankara-resimli-eglenceli').year).toBe(1965);
    });

    test('fixes only the obvious Turkish display-name typos', () => {
        const byId = Object.fromEntries(layers.map(layer => [layer.id, layer]));
        expect(byId['ibrahimsaricicek-jansen2k'].displayName).toBe('1937 Jansen 1/2k');
        expect(byId['ibrahimsaricicek-jansen10k'].displayName).toBe('1937 Jansen 1/10k');
        expect(byId['ibrahimsaricicek-uybadin'].displayName).toBe('1957 Uybadin - Yücel');
        expect(byId['ibrahimsaricicek-havaYenisehir'].displayName).toBe('1939 Yenişehir');
        expect(byId['ankara-jansen-22584'].displayName).toBe('1928 Jansen — Yenişehir ve eski şehir 1/2000');
        expect(byId['ankara-gazi-ciftlikleri'].displayName).toBe('1929 Gazi Merkez Çiftlikleri haritası');
        expect(byId['ankara-jansen-aoc'].displayName).toBe('1936 Jansen — Orman Çiftliği planı 1/2500');
        expect(byId['ankara-1960s'].displayName).toBe('1950 Ankara haritası 1/15000');
        // r13: the Ottoman original of the 1924 map is back in 1924 (it was 1925 in r6-r12).
        expect(byId['ankara-1924-orijinal'].displayName).toBe('1924 (orijinal)');
    });

    test('formats approximate and missing years for labels', () => {
        const byId = Object.fromEntries(layers.map(layer => [layer.id, layer]));
        Object.entries(RESEARCHED_YEARS).forEach(([id, year]) => {
            expect(formatLayerYear(byId[id])).toBe(String(year));
        });
        expect(formatLayerYear({ year: 1928, yearApproximate: true })).toBe('~1928');
        expect(formatLayerYear(byId['ibrahimsaricicek-1940'])).toBe('1940');
        expect(formatLayerYear(byId['ankara-resimli-eglenceli'])).toBe('1965');
        expect(formatLayerYear({ year: null })).toBe('');
    });

    test('does not invent optional metadata and ships local bounds for every layer', () => {
        expect(layerBounds._source).toBe('Mapbox TileJSON bounds');
        expect(typeof layerBounds._generated).toBe('string');
        layers.forEach(layer => {
            expect(layer.description).toBeUndefined();
            expect(layer.institution).toBeUndefined();
            expect(layer.scale).toBeUndefined();
            expect(layer.georefNotes).toBeUndefined();
            expect(layer.accuracyNotes).toBeUndefined();
            expect(Array.isArray(layer.bounds)).toBe(true);
            expect(layer.bounds).toHaveLength(4);
            expect(layer.bounds.every(value => typeof value === 'number' && Number.isFinite(value))).toBe(true);
            const [west, south, east, north] = layer.bounds;
            expect(west).toBeLessThan(east);
            expect(south).toBeLessThan(north);
            expect(layer.bounds).toEqual(layerBounds[layer.id]);
        });
        expect(layers.filter(layer => layer.bounds === null)).toEqual([]);
    });

    test('original image links only point to files that exist in rawImages', () => {
        const expected = {
            'ibrahimsaricicek-1934': '1934.jpg',
            'ibrahimsaricicek-1940': '1940_inonu.jpg',
            'ibrahimsaricicek-1967': '1967.jpg',
            'ibrahimsaricicek-1982': '1982_CIA.jpg',
            'ibrahimsaricicek-2000': '2000.jpg',
            'ibrahimsaricicek-jansen2k': 'jansen2000.jpg',
            'ibrahimsaricicek-jansen10k': 'jansen10000.jpg',
            'ibrahimsaricicek-uybadin': 'uybadin.jpg',
            'ibrahimsaricicek-havaUlus': 'havaUlus.jpeg',
            'ibrahimsaricicek-havaYenisehir': 'havaYenisehir.jpg',
            'ibrahimsaricicek-havaKizilay': 'havaKizilay.jpg',
            'ankara-resimli-eglenceli': 'eglenceli.jpg',
            'ankara-gazi-ciftlikleri': 'GaziCiftligiHarita1.jpg',
            'ankara-1924-orijinal': '1924_orj.jpg',
            'ankara-1960s': '1960s.jpg',
            'ankara-jansen-22584': '22584.jpg',
            'ankara-jansen-4000': 'jansen4000.jpg',
            'ankara-jansen-aoc': 'aoc2000.jpg',
            'ankara-jansen-22598': '22598.jpg',
            'ankara-jansen-22581': '22581.jpg',
            'ankara-1930-umumi-insaat': '1930_olabilir.jpg',
            'ankara-jansen-500-kale': 'jansen500.jpg',
            'ankara-jansen-500-pazar': 'jansen500_2.jpg',
            'ankara-hacettepe': '1950_hacettepe.jpg',
            'ankara-hava-gar-okan': 'havaGar.jpg',
            'ankara-hava-kale-okan': 'havaKale.jpg',
            'ankara-1957-hava': 'hava1957.jpeg',
            'ankara-1932-hava': 'hava_1932.jpeg'
        };
        layers.forEach(layer => {
            if (expected[layer.id]) {
                expect(layer.originalImage).toBe(
                    `https://github.com/saricicekibrahim/haritaANKARA/blob/master/rawImages/${expected[layer.id]}`
                );
            } else {
                expect(layer.originalImage).toBeUndefined();
            }
        });
    });
});

describe('parseLayerYear', () => {
    test('reads the first four-digit year', () => {
        expect(parseLayerYear('1939 Yenişehir')).toBe(1939);
        expect(parseLayerYear('2018')).toBe(2018);
        expect(parseLayerYear('no year')).toBeNull();
        expect(parseLayerYear('Hacettepe (hava fotoğrafı, tarihi belirsiz)')).toBeNull();
        expect(parseLayerYear("1960'lar")).toBe(1960);
    });
});
