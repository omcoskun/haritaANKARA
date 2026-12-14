// Present-day place and street labels. The place labels come from the lazily loaded
// OpenStreetMap core gazetteer (places-core.json; ilçe, mahalle, semt and yer entries); street
// names are an optional extra from OpenFreeMap vector tiles (OpenMapTiles / OpenStreetMap,
// ODbL). Nothing is requested until the user switches labels on, and a failing street source
// leaves the local labels in place.

export const PLACES_SOURCE_ID = 'haritaankara-places';
export const OPENFREEMAP_SOURCE_ID = 'haritaankara-openfreemap';
export const OPENFREEMAP_TILEJSON_URL = 'https://tiles.openfreemap.org/planet';
export const OPENFREEMAP_GLYPHS_URL = 'https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf';
export const LABEL_FONT = ['Noto Sans Regular'];
export const STREET_LAYER_ID = 'haritaankara-labels-street';

export const STREET_ATTRIBUTION = '© OpenFreeMap © OpenMapTiles © OpenStreetMap katkıcıları';
export const LABELS_NOTICE = 'Güncel yer isimleri';
export const LABELS_LEGEND_NOTE = 'Bu isimler günümüz yerleşim ve cadde adlarıdır.';

export const DEFAULT_LABEL_TOGGLES = {
    ilce: true,
    semt: true,
    street: true,
    yapi: true
};

// The zoom at which each kind of place name starts to appear.
export function minZoomForKind(kind) {
    if (kind === 'ilçe') return 10;
    if (kind === 'semt' || kind === 'mahalle' || kind === 'köy') return 12.5;
    return 14;
}

export function groupForKind(kind) {
    if (kind === 'ilçe') return 'ilce';
    if (kind === 'semt' || kind === 'mahalle' || kind === 'köy') return 'semt';
    if (kind === 'şehir' || kind === 'bulvar' || kind === 'cadde' || kind === 'sokak' || kind === 'yol') return null;
    return 'yapi';
}

export const LABEL_GROUPS = [
    {
        id: 'ilce',
        kind: 'place',
        label: 'İlçe isimleri',
        layerId: 'haritaankara-labels-ilce',
        minzoom: 10,
        sizeStart: 12.5,
        sizeEnd: 16.5,
        color: '#ffffff'
    },
    {
        id: 'semt',
        kind: 'place',
        label: 'Mahalle ve semt isimleri',
        layerId: 'haritaankara-labels-semt',
        minzoom: 12.5,
        sizeStart: 11,
        sizeEnd: 13.5,
        color: '#e2e8f0'
    },
    {
        id: 'street',
        kind: 'street',
        label: 'Cadde ve bulvar isimleri',
        layerId: STREET_LAYER_ID,
        minzoom: 14,
        sizeStart: 10.5,
        sizeEnd: 13,
        color: '#cbd5e1'
    },
    {
        id: 'yapi',
        kind: 'place',
        label: 'Önemli yapılar',
        layerId: 'haritaankara-labels-yapi',
        minzoom: 14,
        sizeStart: 10.5,
        sizeEnd: 12.5,
        color: '#fde68a'
    }
];

const PLACE_GROUPS = LABEL_GROUPS.filter(group => group.kind === 'place');

export function isGroupEnabled(toggles, groupId) {
    return !toggles || toggles[groupId] !== false;
}

export function labelLayerIds() {
    return LABEL_GROUPS.map(group => group.layerId);
}

export function createPlacesGeoJSON(places = [], toggles = DEFAULT_LABEL_TOGGLES) {
    const features = [];
    places.forEach(place => {
        if (!place || !Array.isArray(place.center) || place.center.length !== 2) return;
        const groupId = groupForKind(place.kind);
        if (!groupId || !isGroupEnabled(toggles, groupId)) return;
        features.push({
            type: 'Feature',
            properties: {
                name: place.name,
                kind: place.kind,
                group: groupId,
                minzoom: minZoomForKind(place.kind)
            },
            geometry: {
                type: 'Point',
                coordinates: place.center.slice()
            }
        });
    });
    return { type: 'FeatureCollection', features };
}

export function placeLabelLayerSpecs() {
    return PLACE_GROUPS.map(group => ({
        id: group.layerId,
        type: 'symbol',
        source: PLACES_SOURCE_ID,
        minzoom: group.minzoom,
        filter: ['==', ['get', 'group'], group.id],
        layout: {
            'text-field': ['get', 'name'],
            'text-font': LABEL_FONT,
            'text-size': [
                'interpolate', ['linear'], ['zoom'],
                group.minzoom, group.sizeStart,
                group.minzoom + 4, group.sizeEnd
            ],
            'text-anchor': 'top',
            'text-offset': [0, 0.35],
            'text-max-width': 9,
            'text-padding': 4,
            'text-allow-overlap': false,
            'text-optional': true
        },
        paint: {
            'text-color': group.color,
            'text-halo-color': 'rgba(15, 23, 42, 0.92)',
            'text-halo-width': 1.4,
            'text-halo-blur': 0.35
        }
    }));
}

export function streetSourceSpec() {
    return {
        type: 'vector',
        url: OPENFREEMAP_TILEJSON_URL,
        attribution: STREET_ATTRIBUTION
    };
}

export function streetLabelLayerSpec() {
    return {
        id: STREET_LAYER_ID,
        type: 'symbol',
        source: OPENFREEMAP_SOURCE_ID,
        'source-layer': 'transportation_name',
        minzoom: 14,
        filter: [
            'in', ['get', 'class'],
            ['literal', ['motorway', 'trunk', 'primary', 'secondary', 'tertiary', 'minor', 'street']]
        ],
        layout: {
            'text-field': ['coalesce', ['get', 'name:tr'], ['get', 'name']],
            'text-font': LABEL_FONT,
            'text-size': [
                'interpolate', ['linear'], ['zoom'],
                14, 10.5,
                17, 13
            ],
            'symbol-placement': 'line',
            'text-rotation-alignment': 'map',
            'text-pitch-alignment': 'viewport',
            'text-padding': 4,
            'text-max-angle': 45,
            'text-keep-upright': true
        },
        paint: {
            'text-color': '#cbd5e1',
            'text-halo-color': 'rgba(15, 23, 42, 0.95)',
            'text-halo-width': 1.3,
            'text-halo-blur': 0.3
        }
    };
}

function removeLayerIfPresent(map, layerId) {
    if (map.getLayer(layerId)) map.removeLayer(layerId);
}

function removeSourceIfPresent(map, sourceId) {
    if (map.getSource(sourceId)) map.removeSource(sourceId);
}

function removeStreet(map) {
    try {
        removeLayerIfPresent(map, STREET_LAYER_ID);
        removeSourceIfPresent(map, OPENFREEMAP_SOURCE_ID);
    } catch (error) {
        // The map may be mid-teardown; labels are not worth breaking the app over.
    }
}

function removeLocalLabels(map) {
    PLACE_GROUPS.forEach(group => removeLayerIfPresent(map, group.layerId));
    removeSourceIfPresent(map, PLACES_SOURCE_ID);
}

function addStreet(map) {
    try {
        if (!map.getSource(OPENFREEMAP_SOURCE_ID)) {
            map.addSource(OPENFREEMAP_SOURCE_ID, streetSourceSpec());
        }
        if (!map.getLayer(STREET_LAYER_ID)) {
            map.addLayer(streetLabelLayerSpec());
        }
    } catch (error) {
        // OpenFreeMap may be blocked; local labels still work on their own.
    }
}

function addLocalLabels(map, places, toggles) {
    const enabledGroups = PLACE_GROUPS.filter(group => isGroupEnabled(toggles, group.id));
    if (enabledGroups.length === 0) {
        removeLocalLabels(map);
        return;
    }
    const data = createPlacesGeoJSON(places, toggles);
    const existing = map.getSource(PLACES_SOURCE_ID);
    if (existing && typeof existing.setData === 'function') {
        existing.setData(data);
    } else {
        map.addSource(PLACES_SOURCE_ID, { type: 'geojson', data });
    }
    const specs = placeLabelLayerSpecs();
    enabledGroups.forEach(group => {
        const spec = specs.find(item => item.id === group.layerId);
        if (spec && !map.getLayer(spec.id)) map.addLayer(spec);
    });
    PLACE_GROUPS.forEach(group => {
        if (!isGroupEnabled(toggles, group.id)) removeLayerIfPresent(map, group.layerId);
    });
}

export function ensureLabels(map, { places = [], toggles = DEFAULT_LABEL_TOGGLES } = {}) {
    if (!map) return false;
    const resolvedToggles = { ...DEFAULT_LABEL_TOGGLES, ...(toggles || {}) };
    try {
        if (typeof map.setGlyphs === 'function') map.setGlyphs(OPENFREEMAP_GLYPHS_URL);
    } catch (error) {
        // Keep going: without glyphs the labels may not draw, but nothing else should break.
    }
    if (isGroupEnabled(resolvedToggles, 'street')) addStreet(map);
    else removeStreet(map);
    try {
        addLocalLabels(map, places, resolvedToggles);
    } catch (error) {
        // Never let labels take down the map.
    }
    raiseLabels(map);
    return true;
}

export function removeLabels(map) {
    if (!map) return;
    removeStreet(map);
    try {
        removeLocalLabels(map);
    } catch (error) {
        // Ignore teardown races.
    }
}

// Keeps the labels above the historical raster layers, which are added later when the user
// switches them on.
export function raiseLabels(map) {
    if (!map) return;
    [STREET_LAYER_ID, ...PLACE_GROUPS.map(group => group.layerId)].forEach(layerId => {
        try {
            if (map.getLayer(layerId)) map.moveLayer(layerId);
        } catch (error) {
            // The style may be between updates.
        }
    });
}
