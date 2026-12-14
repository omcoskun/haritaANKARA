// Decides whether a point is inside a historical layer's imagery.
//
// Local catalog bounds (src/data/layerBounds.json, generated from each layer's Mapbox TileJSON)
// answer coverage immediately, without opening the layer or fetching its TileJSON. Runtime
// bounds learned from a loaded source remain a fallback when the local entry is missing. A
// future layer.coverage polygon (GeoJSON Polygon/MultiPolygon) wins over the rectangle. Note that
// a bounding rectangle can include transparent areas around a scanned sheet, which is why an
// unknown or rectangle answer is never presented as a guarantee.
export const COVERAGE = {
    INSIDE: 'inside',
    OUTSIDE: 'outside',
    UNKNOWN: 'unknown'
};

export const COVERAGE_UNKNOWN_HINT = 'Kapsamı bilinmiyor';
export const COVERAGE_RECTANGLE_NOTE = 'Dikdörtgen kapsam, taranmış haritanın şeffaf kenarlarını da içerebilir.';

export function isValidBounds(bounds) {
    if (!Array.isArray(bounds) || bounds.length !== 4) return false;
    if (!bounds.every(value => typeof value === 'number' && Number.isFinite(value))) return false;
    const [west, south, east, north] = bounds;
    return west < east && south < north;
}

export function isValidPoint(point) {
    return Array.isArray(point)
        && point.length === 2
        && point.every(value => typeof value === 'number' && Number.isFinite(value));
}

// Standard ray casting. A ring is an array of [lng, lat] positions; the closing position may be
// repeated (GeoJSON requires it) or left out.
export function pointInRing(point, ring) {
    if (!isValidPoint(point) || !Array.isArray(ring) || ring.length < 3) return false;
    const [x, y] = point;
    let inside = false;
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i, i += 1) {
        const current = ring[i];
        const previous = ring[j];
        if (!isValidPoint(current) || !isValidPoint(previous)) return false;
        const [xi, yi] = current;
        const [xj, yj] = previous;
        const crosses = (yi > y) !== (yj > y);
        if (crosses && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) {
            inside = !inside;
        }
    }
    return inside;
}

function pointInPolygonCoordinates(point, coordinates) {
    if (!Array.isArray(coordinates) || coordinates.length === 0) return false;
    if (!pointInRing(point, coordinates[0])) return false;
    // The remaining rings are holes.
    return !coordinates.slice(1).some(hole => pointInRing(point, hole));
}

// Accepts a GeoJSON geometry, Feature or FeatureCollection. Unsupported shapes return null so
// the caller can fall back to bounds instead of guessing.
export function pointInGeoJson(point, geoJson) {
    if (!geoJson || typeof geoJson !== 'object') return null;
    let geometry = geoJson;
    if (geoJson.type === 'Feature') geometry = geoJson.geometry;
    if (!geometry) return null;
    if (geometry.type === 'FeatureCollection') {
        const features = Array.isArray(geometry.features) ? geometry.features : [];
        let known = false;
        for (const feature of features) {
            const result = pointInGeoJson(point, feature);
            if (result === true) return true;
            if (result === false) known = true;
        }
        return known ? false : null;
    }
    if (geometry.type === 'Polygon') {
        return pointInPolygonCoordinates(point, geometry.coordinates);
    }
    if (geometry.type === 'MultiPolygon') {
        const polygons = Array.isArray(geometry.coordinates) ? geometry.coordinates : [];
        return polygons.some(polygon => pointInPolygonCoordinates(point, polygon));
    }
    return null;
}

// Catalog bounds win; then a bounds value learned from the TileJSON source.
export function resolveLayerBounds(layer, knownBounds) {
    if (layer && isValidBounds(layer.bounds)) return layer.bounds;
    if (isValidBounds(knownBounds)) return knownBounds;
    if (knownBounds && typeof knownBounds === 'object' && layer && isValidBounds(knownBounds[layer.id])) {
        return knownBounds[layer.id];
    }
    return null;
}

export function coverage(layer, { point, knownBounds } = {}) {
    if (!layer || !isValidPoint(point)) return COVERAGE.UNKNOWN;

    if (layer.coverage) {
        const inside = pointInGeoJson(point, layer.coverage);
        if (inside === true) return COVERAGE.INSIDE;
        if (inside === false) return COVERAGE.OUTSIDE;
        // A malformed polygon must not hide a usable rectangle.
    }

    const bounds = resolveLayerBounds(layer, knownBounds);
    if (!bounds) return COVERAGE.UNKNOWN;
    const [lng, lat] = point;
    const inside = lng >= bounds[0] && lng <= bounds[2] && lat >= bounds[1] && lat <= bounds[3];
    return inside ? COVERAGE.INSIDE : COVERAGE.OUTSIDE;
}

// "unknown" means the imagery may cover the point, so interfaces keep it selectable and label it.
export function mayCover(coverageValue) {
    return coverageValue !== COVERAGE.OUTSIDE;
}
