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

export const DEFAULT_TILE_SIZE = 256;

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

// Tilesets of the omcoskun account need that account's public token; everything else
// (ibrahimsaricicek tilesets and the satellite style) keeps the default token. If the
// build-time omcoskun token is missing, the default token is used as a fallback.
export function getOmcoskunToken(env = readEnv()) {
    const configured = env.VITE_MAPBOX_TOKEN_OMCOSKUN;
    if (typeof configured === 'string' && configured.trim()) return configured.trim();
    return getMapboxToken(env);
}

export function tokenForSource(source, env = readEnv()) {
    if (typeof source === 'string' && source.startsWith('mapbox://omcoskun.')) {
        return getOmcoskunToken(env);
    }
    return getMapboxToken(env);
}

function isPositiveNumber(value) {
    return typeof value === 'number' && Number.isFinite(value) && value > 0;
}

function cleanBounds(bounds) {
    if (!Array.isArray(bounds) || bounds.length !== 4) return null;
    if (!bounds.every(value => typeof value === 'number' && Number.isFinite(value))) return null;
    return bounds.slice();
}

function cleanOverrideValue(value) {
    if (typeof value === 'string') {
        const trimmed = value.trim();
        return trimmed ? trimmed : null;
    }
    if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
    const url = typeof value.url === 'string' ? value.url.trim() : '';
    if (!url) return null;
    const entry = { url };
    if (isPositiveNumber(value.tileSize)) entry.tileSize = value.tileSize;
    if (typeof value.attribution === 'string' && value.attribution.trim()) {
        entry.attribution = value.attribution.trim();
    }
    const bounds = cleanBounds(value.bounds);
    if (bounds) entry.bounds = bounds;
    return entry;
}

function cleanOverrides(value) {
    if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
    const result = {};
    Object.keys(value).forEach(layerId => {
        const cleaned = cleanOverrideValue(value[layerId]);
        if (cleaned !== null) result[layerId] = cleaned;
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

export function findUnknownOverrideIds(overrides, layers) {
    if (!overrides || typeof overrides !== 'object') return [];
    const ids = (layers || []).map(layer => (typeof layer === 'string' ? layer : layer.id));
    return Object.keys(overrides).filter(id => !ids.includes(id));
}

export function warnUnknownOverrideIds(overrides, layers, env = readEnv()) {
    const unknown = findUnknownOverrideIds(overrides, layers);
    const isDev = Boolean(env && env.DEV);
    if (isDev && unknown.length > 0 && typeof console !== 'undefined' && console.warn) {
        console.warn(`Bilinmeyen katman kaynağı override kimlikleri: ${unknown.join(', ')}`);
    }
    return unknown;
}

export function redactSensitiveText(value) {
    const text = value === undefined || value === null ? '' : String(value);
    return text.replace(/(access_token=)[^&\s"'<>]+/gi, '$1[redacted]');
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

function getOverride(overrides, layerId) {
    if (!overrides || typeof overrides !== 'object') return null;
    const value = overrides[layerId];
    if (typeof value === 'string' && value.trim()) return { url: value.trim() };
    if (value && typeof value === 'object' && typeof value.url === 'string' && value.url.trim()) {
        return value;
    }
    return null;
}

export function resolveLayerSource(layer, overrides = {}) {
    const override = getOverride(overrides, layer.id);
    return override ? override.url : layer.source;
}

function sourceError(message, reason) {
    const error = new Error(message);
    error.reason = reason;
    return error;
}

// Returns { sourceId, kind, description, spec }. The source id stays tied to the layer id so
// MapLibre events (sourcedata/error) can be mapped back to a layer regardless of an override.
export function createSourceSpec(layer, {
    token,
    env = readEnv(),
    overrides = getSourceOverrides(env)
} = {}) {
    const override = getOverride(overrides, layer.id);
    const description = override ? override.url : layer.source;
    const kind = getSourceKind(description);
    const resolvedToken = token === undefined ? tokenForSource(description, env) : token;
    const sourceId = layer.id;
    const tileSize = isPositiveNumber(override && override.tileSize)
        ? override.tileSize
        : (isPositiveNumber(layer.tileSize) ? layer.tileSize : DEFAULT_TILE_SIZE);
    const attribution =
        (override && typeof override.attribution === 'string' && override.attribution.trim() && override.attribution.trim())
        || (typeof layer.attribution === 'string' && layer.attribution.trim() && layer.attribution.trim())
        || null;
    const bounds = cleanBounds(override && override.bounds);

    let spec;
    switch (kind) {
        case SOURCE_KINDS.MAPBOX:
        case SOURCE_KINDS.TILEJSON:
            spec = {
                type: 'raster',
                url: tileJsonUrl(description, resolvedToken),
                tileSize
            };
            break;
        case SOURCE_KINDS.XYZ:
            spec = {
                type: 'raster',
                tiles: [description],
                tileSize
            };
            break;
        // Extension points for later phases.
        case SOURCE_KINDS.PMTILES:
        case SOURCE_KINDS.GEOJSON:
        case SOURCE_KINDS.VECTOR:
            throw sourceError(`Kaynak türü henüz desteklenmiyor: ${kind}`, 'unsupported_source');
        default:
            throw sourceError('Desteklenmeyen harita kaynağı.', 'invalid_source');
    }

    if (attribution) spec.attribution = attribution;
    if (bounds) spec.bounds = bounds;

    return { sourceId, kind, description, spec };
}
