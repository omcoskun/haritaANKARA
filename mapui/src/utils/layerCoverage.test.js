import { describe, expect, test } from 'vitest';
import { layers } from '../data/layers';
import {
    COVERAGE,
    COVERAGE_UNKNOWN_HINT,
    coverage,
    isValidBounds,
    isValidPoint,
    mayCover,
    pointInGeoJson,
    pointInRing,
    resolveLayerBounds
} from './layerCoverage';

const ANKARA_BOUNDS = [32.3, 39.45, 33.3, 40.45];
const KIZILAY = [32.85172, 39.92155];
const OUTSIDE_POINT = [28.9784, 41.0082];

const SQUARE = [
    [32.8, 39.9],
    [32.9, 39.9],
    [32.9, 39.95],
    [32.8, 39.95],
    [32.8, 39.9]
];

describe('bounds and point helpers', () => {
    test('validates bounds and points', () => {
        expect(isValidBounds(ANKARA_BOUNDS)).toBe(true);
        expect(isValidBounds([32.3, 39.45, 32.0, 40.45])).toBe(false);
        expect(isValidBounds([32.3, 39.45, 33.3])).toBe(false);
        expect(isValidBounds(null)).toBe(false);
        expect(isValidPoint(KIZILAY)).toBe(true);
        expect(isValidPoint([32.8, NaN])).toBe(false);
    });

    test('ray casting inside a ring', () => {
        expect(pointInRing([32.85, 39.92], SQUARE)).toBe(true);
        expect(pointInRing([32.75, 39.92], SQUARE)).toBe(false);
        expect(pointInRing([32.85, 39.99], SQUARE)).toBe(false);
        expect(pointInRing(KIZILAY, SQUARE)).toBe(true);
    });

    test('handles polygons with holes and multipolygons', () => {
        const polygonWithHole = {
            type: 'Polygon',
            coordinates: [
                SQUARE,
                [
                    [32.83, 39.91],
                    [32.87, 39.91],
                    [32.87, 39.93],
                    [32.83, 39.93],
                    [32.83, 39.91]
                ]
            ]
        };
        expect(pointInGeoJson(KIZILAY, polygonWithHole)).toBe(false);
        expect(pointInGeoJson([32.81, 39.92], polygonWithHole)).toBe(true);
        expect(pointInGeoJson([32.81, 39.92], { type: 'Feature', geometry: polygonWithHole })).toBe(true);

        const multiPolygon = {
            type: 'MultiPolygon',
            coordinates: [
                [[[32.8, 39.9], [32.82, 39.9], [32.82, 39.92], [32.8, 39.92], [32.8, 39.9]]],
                [SQUARE]
            ]
        };
        expect(pointInGeoJson(KIZILAY, multiPolygon)).toBe(true);
        expect(pointInGeoJson(OUTSIDE_POINT, multiPolygon)).toBe(false);
        expect(pointInGeoJson(KIZILAY, { type: 'Point', coordinates: KIZILAY })).toBeNull();
    });
});

describe('coverage', () => {
    test('uses layer bounds when present', () => {
        const layer = { id: 'a', bounds: SQUARE.slice(0, 4).map((_, index) => ANKARA_BOUNDS[index]) };
        expect(coverage(layer, { point: KIZILAY })).toBe(COVERAGE.INSIDE);
        expect(coverage(layer, { point: OUTSIDE_POINT })).toBe(COVERAGE.OUTSIDE);
    });

    test('returns unknown without any bounds or polygon', () => {
        expect(coverage({ id: 'a', bounds: null }, { point: KIZILAY })).toBe(COVERAGE.UNKNOWN);
        expect(coverage({ id: 'a' }, { point: KIZILAY })).toBe(COVERAGE.UNKNOWN);
        expect(coverage({ id: 'a', bounds: [32.3, 39.45, 33.3, 40.45] }, {})).toBe(COVERAGE.UNKNOWN);
    });

    test('accepts runtime known bounds as an array or per-layer map', () => {
        const layer = { id: 'a', bounds: null };
        expect(coverage(layer, { point: KIZILAY, knownBounds: ANKARA_BOUNDS })).toBe(COVERAGE.INSIDE);
        expect(coverage(layer, { point: OUTSIDE_POINT, knownBounds: ANKARA_BOUNDS })).toBe(COVERAGE.OUTSIDE);
        expect(coverage(layer, { point: KIZILAY, knownBounds: { a: ANKARA_BOUNDS } })).toBe(COVERAGE.INSIDE);
        expect(coverage(layer, { point: KIZILAY, knownBounds: { other: ANKARA_BOUNDS } })).toBe(COVERAGE.UNKNOWN);
        const catalogBounds = [32.4, 39.5, 33.2, 40.4];
        expect(resolveLayerBounds({ id: 'a', bounds: catalogBounds }, ANKARA_BOUNDS)).toBe(catalogBounds);
    });

    test('a coverage polygon wins over bounds', () => {
        const layer = {
            id: 'a',
            bounds: ANKARA_BOUNDS,
            coverage: { type: 'Polygon', coordinates: [SQUARE] }
        };
        expect(coverage(layer, { point: KIZILAY })).toBe(COVERAGE.INSIDE);
        expect(coverage(layer, { point: [32.5, 39.7] })).toBe(COVERAGE.OUTSIDE);
    });

    test('a malformed polygon falls back to bounds instead of guessing', () => {
        const layer = {
            id: 'a',
            bounds: ANKARA_BOUNDS,
            coverage: { type: 'GeometryCollection', geometries: [] }
        };
        expect(coverage(layer, { point: KIZILAY })).toBe(COVERAGE.INSIDE);
    });

    test('unknown may cover, outside does not', () => {
        expect(mayCover(COVERAGE.UNKNOWN)).toBe(true);
        expect(mayCover(COVERAGE.INSIDE)).toBe(true);
        expect(mayCover(COVERAGE.OUTSIDE)).toBe(false);
        expect(COVERAGE_UNKNOWN_HINT).toBe('Kapsamı bilinmiyor');
    });

    test('every catalog layer answers coverage locally without opening the layer', () => {
        layers.forEach(layer => {
            expect(layer.bounds).not.toBeNull();
            const result = coverage(layer, { point: KIZILAY });
            expect(result).not.toBe(COVERAGE.UNKNOWN);
            expect([COVERAGE.INSIDE, COVERAGE.OUTSIDE]).toContain(result);
        });
        // A point far outside Ankara is outside every layer, not "unknown".
        layers.forEach(layer => {
            expect(coverage(layer, { point: OUTSIDE_POINT })).toBe(COVERAGE.OUTSIDE);
        });
        // Search chips: the 1934 Kızılay aerial photo covers Kızılay, the small 1924 sheet does not.
        const byId = Object.fromEntries(layers.map(layer => [layer.id, layer]));
        expect(coverage(byId['clbshfshp005214o7ad5sw4pi'], { point: KIZILAY })).toBe(COVERAGE.INSIDE);
        expect(coverage(byId['ibrahimsaricicek-1924'], { point: KIZILAY })).toBe(COVERAGE.OUTSIDE);
        // No chip shows a "?" for the catalog because bounds are known immediately.
        const available = layers.filter(layer => coverage(layer, { point: KIZILAY }) === COVERAGE.INSIDE);
        expect(available.length).toBeGreaterThan(0);
        expect(available.some(layer => layer.id === 'ibrahimsaricicek-1940')).toBe(true);
        expect(available.some(layer => layer.id === 'ibrahimsaricicek-1924')).toBe(false);
    });
});
