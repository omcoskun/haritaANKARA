// Turns a layer's source description into a MapLibre source specification.
// Only Mapbox TileJSON and XYZ raster templates are implemented for now; the switch below is
// where PMTiles, GeoJSON and vector sources can be added later.
import { MAP_CONSTANTS } from '../Constants';
import { tileJsonUrl } from '../components/Map/mapbox';

export const SOURCE_KINDS = {
    MAPBOX: 'mapbox',
    TILEJSON: 'tilejson',
    XYZ: 'xyz',
    PMTILES: 'pmtiles',
    GEOJSON: 'geojson',
    VECTOR: 'vector'
};

function readEnv() {
    try {
        return (import.meta && import.meta.env) || {};
    } catch (error) {
        return {};
    }
}

export function getMapboxToken(env = readEnv()) {
    const configured = env.VITE_MAPBOX_TOKEN;
    if (typeof configured === 'string' && configured.trim()) return configured.trim();
    return MAP_CONSTANTS.MAPBOX_TOKEN;
}

function cleanOverrides(value) {
    if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
    const result = {};
    Object.keys(value).forEach(layerId => {
        const source = value[layerId];
        if (typeof source === 'string' && source.trim()) result[layerId] = source.trim();
    });
    return result;
}

// Invalid or partial JSON must never stop the app: bad input simply means "no overrides".
export function parseSourceOverrides(raw) {
    if (!raw) return {};
    if (typeof raw === 'object') return cleanOverrides(raw);
    if (typeof raw !== 'string') return {};
    try {
        return cleanOverrides(JSON.parse(raw));
    } catch (error) {
        return {};
    }
}

export function getSourceOverrides(env = readEnv()) {
    return parseSourceOverrides(env.VITE_LAYER_SOURCE_OVERRIDES);
}

export function getSourceKind(source) {
    if (typeof source !== 'string') return null;
    const value = source.trim();
    if (!value) return null;
    if (value.startsWith('mapbox://')) return SOURCE_KINDS.MAPBOX;
    if (value.includes('{z}') && value.includes('{x}') && value.includes('{y}')) return SOURCE_KINDS.XYZ;
    if (value.startsWith('pmtiles://') || /\.pmtiles(?:$|[?#])/.test(value)) return SOURCE_KINDS.PMTILES;
    if (/\.geojson(?:$|[?#])/.test(value) || value.startsWith('data:application/geo+json')) return SOURCE_KINDS.GEOJSON;
    if (value.startsWith('http://') || value.startsWith('https://') || /\.json(?:$|[?#])/.test(value)) {
        return SOURCE_KINDS.TILEJSON;
    }
    return null;
}

export function resolveLayerSource(layer, overrides = {}) {
    if (overrides && typeof overrides[layer.id] === 'string' && overrides[layer.id].trim()) {
        return overrides[layer.id].trim();
    }
    return layer.source;
}

// Returns { sourceId, kind, description, spec }. The source id stays tied to the layer id so
// MapLibre events (sourcedata/error) can be mapped back to a layer regardless of an override.
export function createSourceSpec(layer, {
    token = getMapboxToken(),
    overrides = getSourceOverrides()
} = {}) {
    const description = resolveLayerSource(layer, overrides);
    const kind = getSourceKind(description);
    const sourceId = layer.id;

    switch (kind) {
        case SOURCE_KINDS.MAPBOX:
        case SOURCE_KINDS.TILEJSON:
            return {
                sourceId,
                kind,
                description,
                spec: {
                    type: 'raster',
                    url: tileJsonUrl(description, token),
                    tileSize: 256
                }
            };
        case SOURCE_KINDS.XYZ:
            return {
                sourceId,
                kind,
                description,
                spec: {
                    type: 'raster',
                    tiles: [description],
                    tileSize: 256
                }
            };
        // Extension points for later phases.
        case SOURCE_KINDS.PMTILES:
        case SOURCE_KINDS.GEOJSON:
        case SOURCE_KINDS.VECTOR:
            throw new Error(`Kaynak türü henüz desteklenmiyor: ${kind}`);
        default:
            throw new Error('Desteklenmeyen harita kaynağı.');
    }
}
