import { describe, expect, test } from 'vitest';
import {
    createPlacesGeoJSON,
    DEFAULT_LABEL_TOGGLES,
    ensureLabels,
    groupForKind,
    isGroupEnabled,
    LABEL_FONT,
    LABEL_GROUPS,
    LABELS_NOTICE,
    labelLayerIds,
    minZoomForKind,
    OPENFREEMAP_GLYPHS_URL,
    OPENFREEMAP_SOURCE_ID,
    OPENFREEMAP_TILEJSON_URL,
    PLACES_SOURCE_ID,
    placeLabelLayerSpecs,
    raiseLabels,
    removeLabels,
    STREET_ATTRIBUTION,
    STREET_LAYER_ID,
    streetLabelLayerSpec,
    streetSourceSpec
} from './labelsService';
import { PLACES } from './searchService';

function createFakeMap() {
    const sources = new Map();
    const layers = new Map();
    const order = [];
    let glyphs = null;
    let failSourceId = null;
    return {
        setFailSource(id) { failSourceId = id; },
        getOrder() { return order.slice(); },
        getGlyphs() { return glyphs; },
        setGlyphs(url) { glyphs = url; },
        getSource(id) { return sources.get(id); },
        addSource(id, spec) {
            if (id === failSourceId) throw new Error('OpenFreeMap blocked');
            const source = { ...spec };
            if (spec.type === 'geojson') {
                source.setData = data => { source.data = data; };
            }
            sources.set(id, source);
        },
        removeSource(id) {
            if (!sources.has(id)) throw new Error('missing source');
            sources.delete(id);
        },
        getLayer(id) { return layers.get(id); },
        addLayer(spec) {
            layers.set(spec.id, spec);
            order.push(spec.id);
        },
        removeLayer(id) {
            if (!layers.has(id)) throw new Error('missing layer');
            layers.delete(id);
            order.splice(order.indexOf(id), 1);
        },
        moveLayer(id) {
            if (!layers.has(id)) throw new Error('missing layer');
            order.splice(order.indexOf(id), 1);
            order.push(id);
        }
    };
}

describe('label data', () => {
    test('zoom thresholds depend on the kind of place', () => {
        expect(minZoomForKind('ilçe')).toBe(10);
        expect(minZoomForKind('semt')).toBe(12.5);
        expect(minZoomForKind('mahalle')).toBe(12.5);
        expect(minZoomForKind('yapı')).toBe(14);
        expect(minZoomForKind('alan')).toBe(14);
        expect(minZoomForKind('dere')).toBe(14);
    });

    test('maps kinds to the four sub-toggles', () => {
        expect(groupForKind('ilçe')).toBe('ilce');
        expect(groupForKind('semt')).toBe('semt');
        expect(groupForKind('mahalle')).toBe('semt');
        expect(groupForKind('yapı')).toBe('yapi');
        expect(LABEL_GROUPS.map(group => group.id)).toEqual(['ilce', 'semt', 'street', 'yapi']);
        expect(LABEL_GROUPS.map(group => group.label)).toEqual([
            'İlçe isimleri',
            'Mahalle ve semt isimleri',
            'Cadde ve bulvar isimleri',
            'Önemli yapılar'
        ]);
        LABEL_GROUPS.forEach(group => {
            expect(Object.prototype.hasOwnProperty.call(DEFAULT_LABEL_TOGGLES, group.id)).toBe(true);
        });
        expect(LABELS_NOTICE).toBe('Güncel yer isimleri');
    });

    test('builds GeoJSON points from the places file', () => {
        const collection = createPlacesGeoJSON(PLACES, DEFAULT_LABEL_TOGGLES);
        expect(collection.type).toBe('FeatureCollection');
        expect(collection.features).toHaveLength(PLACES.length);
        const kizilay = collection.features.find(feature => feature.properties.name === 'Kızılay');
        expect(kizilay.geometry).toEqual({ type: 'Point', coordinates: [32.85172, 39.92155] });
        expect(kizilay.properties).toMatchObject({ kind: 'semt', group: 'semt', minzoom: 12.5 });
        const district = collection.features.find(feature => feature.properties.name === 'Çankaya');
        expect(district.properties).toMatchObject({ kind: 'ilçe', group: 'ilce', minzoom: 10 });
        const anitkabir = collection.features.find(feature => feature.properties.name === 'Anıtkabir');
        expect(anitkabir.properties).toMatchObject({ kind: 'yapı', group: 'yapi', minzoom: 14 });
    });

    test('respects the sub-toggles', () => {
        const noDistricts = createPlacesGeoJSON(PLACES, { ...DEFAULT_LABEL_TOGGLES, ilce: false });
        expect(noDistricts.features.some(feature => feature.properties.group === 'ilce')).toBe(false);
        expect(noDistricts.features.length).toBeLessThan(PLACES.length);
        const noLocal = createPlacesGeoJSON(PLACES, { ilce: false, semt: false, yapi: false, street: true });
        expect(noLocal.features).toEqual([]);
        expect(isGroupEnabled({ street: false }, 'street')).toBe(false);
        expect(isGroupEnabled(undefined, 'street')).toBe(true);
    });
});

describe('label layer specifications', () => {
    test('local place layers use the places source and zoom thresholds', () => {
        const specs = placeLabelLayerSpecs();
        expect(specs).toHaveLength(3);
        specs.forEach(spec => {
            expect(spec.source).toBe(PLACES_SOURCE_ID);
            expect(spec.type).toBe('symbol');
            expect(spec.layout['text-font']).toEqual(LABEL_FONT);
        });
        expect(specs.map(spec => [spec.filter[2], spec.minzoom])).toEqual([
            ['ilce', 10],
            ['semt', 12.5],
            ['yapi', 14]
        ]);
    });

    test('street labels use the free OpenFreeMap open data with attribution', () => {
        const source = streetSourceSpec();
        expect(source.type).toBe('vector');
        expect(source.url).toBe(OPENFREEMAP_TILEJSON_URL);
        expect(source.url).toBe('https://tiles.openfreemap.org/planet');
        expect(source.attribution).toContain('OpenStreetMap');
        expect(source.attribution).toContain('OpenMapTiles');
        expect(STREET_ATTRIBUTION).toContain('© OpenMapTiles © OpenStreetMap katkıcıları');
        expect(OPENFREEMAP_GLYPHS_URL).toBe('https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf');

        const layer = streetLabelLayerSpec();
        expect(layer.id).toBe(STREET_LAYER_ID);
        expect(layer.source).toBe(OPENFREEMAP_SOURCE_ID);
        expect(layer['source-layer']).toBe('transportation_name');
        expect(layer.minzoom).toBe(14);
        expect(layer.filter[0]).toBe('in');
        expect(layer.filter[1]).toEqual(['get', 'class']);
        expect(layer.layout['text-font']).toEqual(LABEL_FONT);
    });
});

describe('map wiring helpers', () => {
    test('adds local and street layers on top, and removes them cleanly', () => {
        const map = createFakeMap();
        map.addLayer({ id: 'historical', type: 'raster' });

        ensureLabels(map, { places: PLACES });
        expect(map.getGlyphs()).toBe(OPENFREEMAP_GLYPHS_URL);
        expect(map.getSource(PLACES_SOURCE_ID).data.features).toHaveLength(PLACES.length);
        expect(map.getSource(OPENFREEMAP_SOURCE_ID).url).toBe(OPENFREEMAP_TILEJSON_URL);
        expect(labelLayerIds().every(id => map.getLayer(id))).toBe(true);
        expect(map.getLayer(STREET_LAYER_ID)).toBeDefined();

        raiseLabels(map);
        expect(map.getOrder()).toEqual([
            'historical',
            STREET_LAYER_ID,
            'haritaankara-labels-ilce',
            'haritaankara-labels-semt',
            'haritaankara-labels-yapi'
        ]);

        // Turning one group off removes its layer and updates the data.
        ensureLabels(map, { places: PLACES, toggles: { ...DEFAULT_LABEL_TOGGLES, ilce: false } });
        expect(map.getLayer('haritaankara-labels-ilce')).toBeUndefined();
        const data = map.getSource(PLACES_SOURCE_ID).data;
        expect(data.features.some(feature => feature.properties.group === 'ilce')).toBe(false);

        removeLabels(map);
        expect(map.getOrder()).toEqual(['historical']);
        expect(map.getSource(PLACES_SOURCE_ID)).toBeUndefined();
        expect(map.getSource(OPENFREEMAP_SOURCE_ID)).toBeUndefined();
    });

    test('disabling streets adds only local labels and no vector source', () => {
        const map = createFakeMap();
        ensureLabels(map, { places: PLACES, toggles: { ...DEFAULT_LABEL_TOGGLES, street: false } });
        expect(map.getLayer(STREET_LAYER_ID)).toBeUndefined();
        expect(map.getSource(OPENFREEMAP_SOURCE_ID)).toBeUndefined();
        expect(map.getLayer('haritaankara-labels-ilce')).toBeDefined();
        expect(map.getLayer('haritaankara-labels-semt')).toBeDefined();
        expect(map.getLayer('haritaankara-labels-yapi')).toBeDefined();
    });

    test('a blocked OpenFreeMap request leaves local labels intact', () => {
        const map = createFakeMap();
        map.setFailSource(OPENFREEMAP_SOURCE_ID);
        expect(() => ensureLabels(map, { places: PLACES })).not.toThrow();
        expect(map.getSource(OPENFREEMAP_SOURCE_ID)).toBeUndefined();
        expect(map.getLayer(STREET_LAYER_ID)).toBeUndefined();
        expect(map.getLayer('haritaankara-labels-ilce')).toBeDefined();
        expect(map.getLayer('haritaankara-labels-semt')).toBeDefined();
        expect(map.getLayer('haritaankara-labels-yapi')).toBeDefined();
    });
});
