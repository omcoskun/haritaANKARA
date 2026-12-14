// Housekeeping for the "Geçmiş ve bugün" swipe comparison. This file holds the pure rules
// (clipping, clamping, keyboard stepping, label names, which layer to compare, request tokens)
// and the map-to-map camera mirroring, without React so they can be unit tested.
//
// How the swipe is drawn — the approaches that were compared:
//
// 1. Clipping a raster layer inside the main map. MapLibre can only clip the whole canvas
//    (CSS clip-path or a custom WebGL layer), not one layer at a time, and a canvas clip would
//    cut away the satellite too. A custom WebGL layer could clip per layer, but it would mean
//    writing shaders against MapLibre internals that change between versions. Not chosen.
//
// 2. Two synchronized maps (the maplibre-gl-compare approach). It puts the historical style in
//    one map and the satellite style in another, side by side. It works, but both maps request
//    satellite tiles and both need their own interaction handlers; it also adds a dependency.
//    The brief asks to avoid asking for the satellite imagery twice, so it is not chosen.
//
// 3. Chosen: keep the main map exactly as it is (satellite, drag, zoom, controls) and lazily add
//    ONE extra MapLibre map in an absolutely positioned layer above it. The extra map has no
//    background layer and no satellite source, so its canvas is transparent wherever nothing is
//    drawn — MapLibre 6 creates its WebGL context with alpha and clears to transparent black
//    (checked in the maplibre-gl 6.21 build: `alpha: true` and a transparent default clear
//    colour). It only holds the compared historical layer, built with mapSourceService like any
//    other layer. A CSS `clip-path: inset(0 calc(100% - P%) 0 0)` reveals it on the left only:
//    the left side is the historical layer over the satellite showing through, the right side is
//    the untouched satellite. While the swipe is on, the historical layers are hidden on the
//    main map, so no tile is requested twice. The extra map is `interactive: false` and
//    `pointer-events: none`, and its camera is mirrored on every main-map 'move' with jumpTo, so
//    both images always share centre, zoom, bearing, pitch and padding.
//
//    Trade-off: MapLibre does not know about the CSS clip, so the hidden half of the extra map
//    still loads tiles for the single compared historical layer (never for the satellite). The
//    alternative — resizing the overlay canvas to P% and compensating with padding on every
//    drag frame — would make the divider stutter and rebuild the WebGL viewport continuously.
//
// The comparison state itself is generic ({ leftLayerId, rightLayerId }); rightLayerId === null
// means today's imagery, which is the only right side implemented so far. A second historical
// layer on the right would be added to the extra map as a second clipped area.
import { clampComparePosition } from '../utils/viewState';
import { formatYearLabel } from '../data/layers';
import { getLayerStatus, LAYER_STATUS } from './layerService';
import { createSourceSpec } from './mapSourceService';

export const COMPARE_MIN = 0;
export const COMPARE_MAX = 100;

// A side narrower than this (in percent) hides its label, so the two pills can never collide.
export const COMPARE_LABEL_MARGIN = 15;

export const TODAY_LABEL = 'Günümüz';

export const COMPARE_KEY_STEP = 2;
export const COMPARE_KEY_STEP_LARGE = 10;
export const COMPARE_KEY_PAGE_STEP = 10;

export const COMPARE_HANDLE_LABEL = 'Karşılaştırma çizgisi';

export function clampPosition(value) {
    return clampComparePosition(value, 50);
}

function roundPosition(value) {
    return Math.round(value * 100) / 100;
}

// The historical side is the left one, so the visible part of the overlay runs from 0 to P%.
export function clipPathForPosition(position) {
    const p = roundPosition(clampPosition(position));
    return `inset(0 ${roundPosition(COMPARE_MAX - p)}% 0 0)`;
}

// Which side label is visible for a divider position. Hiding a pill near an edge keeps it from
// sitting on top of the other one on a 320 px screen.
export function labelVisibility(position) {
    const p = clampPosition(position);
    return {
        left: p >= COMPARE_LABEL_MARGIN,
        right: p <= COMPARE_MAX - COMPARE_LABEL_MARGIN
    };
}

// "1934 Kızılay" style label: the year, then the short name. Some short names already carry the
// year ("Kızılay 1934"), so the year is removed from the name and put in front, exactly once.
export function compareLabel(layer) {
    if (!layer) return '';
    const shortName = typeof layer.shortName === 'string' ? layer.shortName.trim() : '';
    const year = typeof layer.year === 'number' && Number.isFinite(layer.year) ? layer.year : null;
    if (!year) return shortName || (typeof layer.displayName === 'string' ? layer.displayName : '');
    const yearDigits = String(year);
    const yearText = formatYearLabel(year, Boolean(layer.yearApproximate));
    if (!shortName) return yearText;
    if (shortName.includes(yearText)) {
        const rest = shortName.split(yearText).join(' ').replace(/\s{2,}/g, ' ').trim();
        return rest ? `${yearText} ${rest}` : yearText;
    }
    if (shortName.includes(yearDigits)) {
        if (layer.yearApproximate) {
            return shortName.includes(`~${yearDigits}`)
                ? shortName
                : shortName.replace(yearDigits, `~${yearDigits}`);
        }
        const rest = shortName.split(yearDigits).join(' ').replace(/\s{2,}/g, ' ').trim();
        return rest ? `${yearText} ${rest}` : yearText;
    }
    return `${yearText} ${shortName}`;
}

// Keyboard control for the divider handle. Returns null when the key is not ours, so the
// component can leave other keys (Escape) alone.
export function nextComparePosition(position, { key, shiftKey = false } = {}) {
    const current = clampPosition(position);
    const step = shiftKey ? COMPARE_KEY_STEP_LARGE : COMPARE_KEY_STEP;
    switch (key) {
        case 'ArrowLeft':
            return clampPosition(current - step);
        case 'ArrowRight':
            return clampPosition(current + step);
        case 'Home':
            return COMPARE_MIN;
        case 'End':
            return COMPARE_MAX;
        case 'PageUp':
            return clampPosition(current + COMPARE_KEY_PAGE_STEP);
        case 'PageDown':
            return clampPosition(current - COMPARE_KEY_PAGE_STEP);
        default:
            return null;
    }
}

function isUsableLayer(layerId, layerStatuses) {
    return getLayerStatus(layerStatuses, layerId) !== LAYER_STATUS.ERROR;
}

export function usableLayerIds(openLayers, layerStatuses) {
    return (Array.isArray(openLayers) ? openLayers : []).filter(id => isUsableLayer(id, layerStatuses));
}

export function topUsableLayerId(openLayers, layerStatuses) {
    const usable = usableLayerIds(openLayers, layerStatuses);
    return usable.length > 0 ? usable[usable.length - 1] : null;
}

// The left layer must be an open layer. A preferred id (the user clicked its "Karşılaştır"),
// then the previous choice, then the top layer are tried in that order.
export function resolveCompareLayerId({
    openLayers = [],
    layerStatuses = {},
    preferredId = null,
    previousId = null
} = {}) {
    const usable = usableLayerIds(openLayers, layerStatuses);
    if (preferredId && usable.includes(preferredId)) return preferredId;
    if (previousId && usable.includes(previousId)) return previousId;
    return usable.length > 0 ? usable[usable.length - 1] : null;
}

// The extra map starts from an empty style: no background, no satellite, so only the compared
// historical layer is drawn and everything else stays transparent.
export function createOverlayStyle() {
    return { version: 8, sources: {}, layers: [] };
}

function clampOpacity(opacity) {
    const value = Number(opacity);
    if (!Number.isFinite(value)) return 1;
    return Math.min(1, Math.max(0, value));
}

// Source and layer specs for the compared layer on the extra map. Reuses mapSourceService, so
// Mapbox, TileJSON and XYZ sources (and the local VITE_LAYER_SOURCE_OVERRIDES) behave exactly as
// on the main map.
export function createOverlayLayerSpec(layer, {
    token,
    overrides,
    opacity = 1
} = {}) {
    if (!layer || !layer.id) throw new Error('Karşılaştırılacak katman tanımlı değil.');
    const built = createSourceSpec(layer, { token, overrides });
    return {
        sourceId: built.sourceId,
        source: built.spec,
        layer: {
            id: layer.id,
            type: 'raster',
            source: built.sourceId,
            minzoom: layer.minzoom,
            maxzoom: layer.maxzoom,
            layout: { visibility: 'visible' },
            paint: { 'raster-opacity': clampOpacity(opacity) }
        }
    };
}

// Monotonic token for the compared layer. A quick switch (1940 -> 1960 before the overlay style
// has even loaded) makes the older request stale; the newer one is the only one applied.
export function createRequestGuard() {
    let current = 0;
    return {
        begin() {
            current += 1;
            return current;
        },
        isCurrent(token) {
            return token === current;
        },
        get token() {
            return current;
        }
    };
}

function readPadding(map) {
    if (!map || typeof map.getPadding !== 'function') return null;
    const padding = map.getPadding();
    if (!padding) return null;
    const keys = ['top', 'right', 'bottom', 'left'];
    const result = {};
    for (let i = 0; i < keys.length; i += 1) {
        const value = Number(padding[keys[i]]);
        result[keys[i]] = Number.isFinite(value) ? value : 0;
    }
    return result;
}

export function samePadding(a, b) {
    if (!a || !b) return true;
    return a.top === b.top && a.right === b.right && a.bottom === b.bottom && a.left === b.left;
}

// Mirrors the main camera onto the extra map. jumpTo is instant (no animation), which is what
// keeps both images on the same pixel during drags and fly-to animations.
export function syncOverlayCamera(overlay, main) {
    if (!overlay || !main) return false;
    const padding = readPadding(main);
    if (padding && typeof overlay.setPadding === 'function' && !samePadding(readPadding(overlay), padding)) {
        overlay.setPadding(padding);
    }
    const center = main.getCenter();
    if (!center) return false;
    overlay.jumpTo({
        center: [center.lng, center.lat],
        zoom: main.getZoom(),
        bearing: main.getBearing(),
        pitch: main.getPitch()
    });
    return true;
}
