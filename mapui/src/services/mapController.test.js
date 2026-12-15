import { describe, expect, test } from 'vitest';
import {
    ensureLayer,
    flyToView,
    getView,
    moveLayerToTop,
    removeLayer,
    resetNorthPitch,
    setLayerOpacity,
    setLayerVisible,
    setMapPadding,
    zoomToLayerBounds
} from './mapController';

function createFakeMap() {
    const layers = new Map();
    const sources = new Map();
    const calls = [];
    return {
        layers,
        sources,
        calls,
        getLayer: id => layers.get(id),
        getSource: id => sources.get(id),
        addSource: (id, spec) => { sources.set(id, spec); calls.push(['addSource', id, spec]); },
        removeSource: id => { sources.delete(id); calls.push(['removeSource', id]); },
        addLayer: spec => { layers.set(spec.id, spec); calls.push(['addLayer', spec]); },
        removeLayer: id => { layers.delete(id); calls.push(['removeLayer', id]); },
        setLayoutProperty: (id, key, value) => calls.push(['setLayoutProperty', id, key, value]),
        setPaintProperty: (id, key, value) => calls.push(['setPaintProperty', id, key, value]),
        moveLayer: id => calls.push(['moveLayer', id]),
        cameraForBounds: (bounds, options) => ({ center: [32.8, 39.9], zoom: 14, options }),
        flyTo: options => calls.push(['flyTo', options]),
        easeTo: options => calls.push(['easeTo', options]),
        getBearing: () => 12,
        getPitch: () => 30,
        getZoom: () => 11,
        getCenter: () => ({ lng: 32.85, lat: 39.93 })
    };
}

const layer = { id: 'layer-a', minzoom: 0, maxzoom: 22 };

describe('mapController', () => {
    test('ensureLayer adds source and layer the first time and reuses on later calls', () => {
        const map = createFakeMap();
        const source = { sourceId: layer.id, spec: { type: 'raster', url: 'https://example.org/a.json', tileSize: 256 } };
        ensureLayer(map, layer, { source, opacity: 0.6 });
        expect(map.getSource(layer.id)).toEqual(source.spec);
        expect(map.getLayer(layer.id)).toMatchObject({
            type: 'raster',
            source: layer.id,
            paint: { 'raster-opacity': 0.6 },
            layout: { visibility: 'visible' }
        });

        map.calls.length = 0;
        ensureLayer(map, layer, { source, opacity: 0.4 });
        expect(map.calls).toEqual([
            ['setLayoutProperty', layer.id, 'visibility', 'visible'],
            ['setPaintProperty', layer.id, 'raster-opacity', 0.4]
        ]);

        map.calls.length = 0;
        ensureLayer(map, layer, { source, opacity: 1, recreate: true });
        expect(map.calls.map(call => call[0])).toEqual([
            'removeLayer', 'removeSource', 'addSource', 'addLayer'
        ]);
    });

    test('visibility, opacity, move and remove ignore missing layers', () => {
        const map = createFakeMap();
        expect(setLayerVisible(map, 'missing', true)).toBe(false);
        expect(setLayerOpacity(map, 'missing', 0.5)).toBe(false);
        expect(moveLayerToTop(map, 'missing')).toBe(false);

        const source = { sourceId: layer.id, spec: { type: 'raster', tiles: ['x/{z}/{x}/{y}.png'], tileSize: 256 } };
        ensureLayer(map, layer, { source });
        expect(setLayerVisible(map, layer.id, false)).toBe(true);
        expect(setLayerOpacity(map, layer.id, 2)).toBe(true);
        expect(map.calls).toContainEqual(['setPaintProperty', layer.id, 'raster-opacity', 1]);
        expect(moveLayerToTop(map, layer.id)).toBe(true);
        removeLayer(map, layer.id);
        expect(map.getLayer(layer.id)).toBeUndefined();
        expect(map.getSource(layer.id)).toBeUndefined();
    });

    test('zoomToLayerBounds flies with padding and stays put when already in view', () => {
        const map = createFakeMap();
        const padding = { top: 40, bottom: 60, left: 40, right: 40 };
        expect(zoomToLayerBounds(map, [32, 39, 33, 40], { minZoom: 12, padding, stayIfInView: true })).toBe(true);
        expect(map.calls).toEqual([['easeTo', { zoom: 12.1 }]]);

        map.calls.length = 0;
        expect(zoomToLayerBounds(map, [30, 37, 31, 38], { minZoom: 5, padding })).toBe(true);
        expect(map.calls[0]).toEqual([
            'flyTo',
            {
                center: [32.8, 39.9],
                zoom: 14,
                bearing: 12,
                pitch: 30,
                speed: 1.4
            }
        ]);
        expect(map.calls[0][1]).not.toHaveProperty('padding');
    });

    test('setMapPadding skips unchanged padding so camera animations are not interrupted', () => {
        const calls = [];
        let current = { top: 0, right: 0, bottom: 0, left: 0 };
        const map = {
            getPadding: () => ({ ...current }),
            setPadding: next => { current = { ...next }; calls.push(next); }
        };
        expect(setMapPadding(map, { bottom: 0 })).toBe(false);
        expect(calls).toHaveLength(0);
        expect(setMapPadding(map, { bottom: 152 })).toBe(true);
        expect(calls).toEqual([{ top: 0, right: 0, bottom: 152, left: 0 }]);
        expect(setMapPadding(map, { bottom: 152 })).toBe(false);
        expect(calls).toHaveLength(1);
    });

    test('flyToView, getView and resetNorthPitch use defined camera fields only', () => {
        const map = createFakeMap();
        expect(flyToView(map, { center: [32.8, 39.9], zoom: 15 })).toBe(true);
        expect(map.calls[0]).toEqual(['flyTo', { center: [32.8, 39.9], zoom: 15 }]);
        expect(flyToView(map, {})).toBe(false);

        expect(getView(map)).toEqual({
            center: [32.85, 39.93],
            zoom: 11,
            bearing: 12,
            pitch: 30
        });
        expect(resetNorthPitch(map)).toBe(true);
        expect(map.calls[map.calls.length - 1]).toEqual(['easeTo', { bearing: 0, pitch: 0 }]);
    });
});
