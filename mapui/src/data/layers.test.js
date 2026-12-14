import { describe, expect, test } from 'vitest';
import { LAYER_CATEGORIES, layers, parseLayerYear } from './layers';
import { layers as legacyLayers } from '../components/Map/Layers';

const ORIGINAL_TILESETS = {
    'ibrahimsaricicek-1924': 'mapbox://ibrahimsaricicek.9ngn7hoy',
    'ibrahimsaricicek-1934': 'mapbox://ibrahimsaricicek.0weu0xrh',
    'ibrahimsaricicek-1940': 'mapbox://ibrahimsaricicek.42fn4k4w',
    'ibrahimsaricicek-1960': 'mapbox://ibrahimsaricicek.1ye7icnp',
    'ibrahimsaricicek-1967': 'mapbox://ibrahimsaricicek.8lf50ct8',
    'ibrahimsaricicek-1972': 'mapbox://ibrahimsaricicek.6ur7v89f',
    'ibrahimsaricicek-1982': 'mapbox://ibrahimsaricicek.9f9huxo4',
    'ibrahimsaricicek-1998': 'mapbox://ibrahimsaricicek.271ogmjx',
    'ibrahimsaricicek-2000': 'mapbox://ibrahimsaricicek.3gthe4bm',
    'ibrahimsaricicek-jansen2k': 'mapbox://ibrahimsaricicek.6q2job56',
    'ibrahimsaricicek-jansen10k': 'mapbox://ibrahimsaricicek.af8xz8o4',
    'ibrahimsaricicek-1950': 'mapbox://ibrahimsaricicek.b1wu32q2',
    'ibrahimsaricicek-uybadin': 'mapbox://ibrahimsaricicek.4m7bqzvr',
    'clbshfshp005214o7ad5sw4pi': 'mapbox://ibrahimsaricicek.c4y1chmh',
    'ibrahimsaricicek-havaUlus': 'mapbox://ibrahimsaricicek.55rjw10l',
    'ibrahimsaricicek-havaYenisehir': 'mapbox://ibrahimsaricicek.1q7gsalu',
    'ibrahimsaricicek-havaKizilay': 'mapbox://ibrahimsaricicek.2lfjm4l2',
    'clbmjmh92000e14rx6s6rq7gz': 'mapbox://ibrahimsaricicek.4nntm00c',
    'clbmhv89d000d14pg66gc1vz9': 'mapbox://ibrahimsaricicek.8gmmk331'
};

describe('layer catalog', () => {
    test('has unique ids and keeps the legacy re-export in sync', () => {
        const ids = layers.map(layer => layer.id);
        expect(new Set(ids).size).toBe(ids.length);
        expect(legacyLayers).toBe(layers);
    });

    test('keeps the exact original layer-id to tileset mapping for all 19 layers', () => {
        expect(layers).toHaveLength(19);
        const mapping = Object.fromEntries(layers.map(layer => [layer.id, layer.source]));
        expect(mapping).toEqual(ORIGINAL_TILESETS);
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
        expect(layers.filter(layer => layer.category === 'aerialPhoto')).toHaveLength(6);
        expect(layers.filter(layer => layer.category === 'plan')).toHaveLength(4);
    });

    test('has unique human-friendly short names', () => {
        const shortNames = layers.map(layer => layer.shortName);
        expect(new Set(shortNames).size).toBe(shortNames.length);
        const byId = Object.fromEntries(layers.map(layer => [layer.id, layer]));
        expect(byId['clbshfshp005214o7ad5sw4pi'].shortName).toBe('Kızılay 1934');
        expect(byId['ibrahimsaricicek-havaKizilay'].shortName).toBe('Kızılay 1939');
    });

    test('parses a numeric year from every display name', () => {
        layers.forEach(layer => {
            expect(typeof layer.year).toBe('number');
            expect(Number.isFinite(layer.year)).toBe(true);
            expect(layer.year).toBeGreaterThanOrEqual(1900);
            expect(layer.year).toBeLessThanOrEqual(2100);
            expect(layer.year).toBe(parseLayerYear(layer.displayName));
        });
        expect(layers.find(layer => layer.id === 'ibrahimsaricicek-jansen2k').year).toBe(1937);
        expect(layers.find(layer => layer.id === 'ibrahimsaricicek-uybadin').year).toBe(1957);
        expect(layers.find(layer => layer.id === 'ibrahimsaricicek-1924').year).toBe(1924);
    });

    test('fixes the obvious Turkish display-name typos', () => {
        const byId = Object.fromEntries(layers.map(layer => [layer.id, layer]));
        expect(byId['ibrahimsaricicek-jansen2k'].displayName).toBe('1937 Jansen 1/2k');
        expect(byId['ibrahimsaricicek-jansen10k'].displayName).toBe('1937 Jansen 1/10k');
        expect(byId['ibrahimsaricicek-uybadin'].displayName).toBe('1957 Uybadin - Yücel');
        expect(byId['ibrahimsaricicek-havaYenisehir'].displayName).toBe('1939 Yenişehir');
    });

    test('does not invent optional metadata or bounds', () => {
        layers.forEach(layer => {
            expect(layer.description).toBeUndefined();
            expect(layer.institution).toBeUndefined();
            expect(layer.scale).toBeUndefined();
            expect(layer.georefNotes).toBeUndefined();
            expect(layer.accuracyNotes).toBeUndefined();
            expect(layer.bounds).toBeNull();
        });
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
            'ibrahimsaricicek-havaKizilay': 'havaKizilay.jpg'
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
    });
});
