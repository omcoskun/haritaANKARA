import { describe, expect, test } from 'vitest';
import { LAYER_CATEGORIES, layers, parseLayerYear } from './layers';
import { layers as legacyLayers } from '../components/Map/Layers';

describe('layer catalog', () => {
    test('has unique ids and keeps the legacy re-export in sync', () => {
        const ids = layers.map(layer => layer.id);
        expect(new Set(ids).size).toBe(ids.length);
        expect(legacyLayers).toBe(layers);
    });

    test('keeps every layer on its existing Mapbox tileset', () => {
        layers.forEach(layer => {
            expect(layer.source).toMatch(/^mapbox:\/\/ibrahimsaricicek\.[a-z0-9]+$/);
            expect(layer.minzoom).toBe(0);
            expect(layer.maxzoom).toBe(22);
        });
    });

    test('has a valid category and a matching legacy type', () => {
        layers.forEach(layer => {
            expect(LAYER_CATEGORIES).toContain(layer.category);
            expect(layer.type).toBe(layer.category);
            expect(layer.displayName.length).toBeGreaterThan(0);
            expect(layer.shortName.length).toBeGreaterThan(0);
        });
        expect(layers.filter(layer => layer.category === 'aerialPhoto')).toHaveLength(6);
        expect(layers.filter(layer => layer.category === 'plan')).toHaveLength(4);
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
            expect(layer.originalImage).toBeUndefined();
            expect(layer.georefNotes).toBeUndefined();
            expect(layer.accuracyNotes).toBeUndefined();
            expect(layer.bounds).toBeNull();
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
