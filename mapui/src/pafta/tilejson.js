// TileJSON of a catalog sheet, fetched once per visit. Source resolution and requests may carry
// access tokens, so neither the address nor the raw error is ever logged or passed on.
import { createSourceSpec, SOURCE_KINDS } from '../services/mapSourceService';

const cache = new Map();

function validBounds(bounds) {
    if (!Array.isArray(bounds) || bounds.length !== 4) return false;
    if (!bounds.every(value => typeof value === 'number' && Number.isFinite(value))) return false;
    const [west, south, east, north] = bounds;
    if (west < -180 || east > 180 || south < -90 || north > 90) return false;
    return west < east && south < north;
}

function validTiles(tiles) {
    return Array.isArray(tiles)
        && tiles.length > 0
        && tiles.every(tile => typeof tile === 'string' && tile.trim().length > 0);
}

function usableAttribution(value) {
    return typeof value === 'string' && value.trim() ? value : null;
}

function metadata(layer, kind, spec, source) {
    const bounds = validBounds(spec.bounds)
        ? spec.bounds.slice()
        : (validBounds(source.bounds) ? source.bounds.slice() : layer.bounds);
    const result = {
        tiles: source.tiles.slice(),
        minzoom: Number.isFinite(source.minzoom) ? source.minzoom : 0,
        maxzoom: Number.isFinite(source.maxzoom) ? source.maxzoom : 22,
        bounds,
        tileSize: Number.isFinite(spec.tileSize) && spec.tileSize > 0 ? spec.tileSize : 256,
        mapbox: kind === SOURCE_KINDS.MAPBOX
    };
    const attribution = usableAttribution(spec.attribution)
        || (kind === SOURCE_KINDS.TILEJSON ? usableAttribution(source.attribution) : null);
    if (attribution) result.attribution = attribution;
    return result;
}

export function loadTileJson(layer, fetchImpl = (...args) => fetch(...args)) {
    if (!cache.has(layer.id)) {
        const request = (async () => {
            const { kind, spec } = createSourceSpec(layer);
            if (Array.isArray(spec.tiles) && spec.tiles.length > 0) {
                return metadata(layer, kind, spec, {
                    tiles: spec.tiles,
                    minzoom: layer.minzoom,
                    maxzoom: layer.maxzoom
                });
            }
            if (typeof spec.url !== 'string' || !spec.url) throw new Error('tilejson empty');
            const response = await fetchImpl(spec.url);
            if (!response.ok) throw new Error(`tilejson ${response.status}`);
            const json = await response.json();
            if (!json || !validTiles(json.tiles)) {
                throw new Error('tilejson empty');
            }
            return metadata(layer, kind, spec, json);
        })()
            .catch(error => {
                cache.delete(layer.id);
                const message = error && typeof error.message === 'string' ? error.message : '';
                const reason = /^tilejson(?: \d+| empty)?$/.test(message) ? message : 'tilejson';
                throw new Error(reason);
            });
        cache.set(layer.id, request);
    }
    return cache.get(layer.id);
}
