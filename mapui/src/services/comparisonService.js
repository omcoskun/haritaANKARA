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

// Kept for older callers/tests; the comparison UI uses COMPARE_TODAY_LABEL ("Bugün", spec 9.6).
export const TODAY_LABEL = 'Günümüz';
export const COMPARE_TODAY_LABEL = 'Bugün';
export const COMPARE_HISTORY_PREFIX = 'Geçmiş · ';

export const COMPARE_KEY_STEP = 2;
export const COMPARE_KEY_STEP_LARGE = 10;
export const COMPARE_KEY_PAGE_STEP = 10;
export const COMPARE_DRAG_THRESHOLD = 3;
export const COMPARE_HANDLE_EDGE_MARGIN = 28;
export const COMPARE_LABEL_GAP = 8;
export const COMPARE_LABEL_OVERHEAD = 34; // 20 px padding + 6 px dot + 8 px gap
export const COMPARE_SETTINGS_STEP = 10;

export const COMPARE_HANDLE_LABEL = 'Karşılaştırma çizgisi';

export function clampPosition(value) {
    return clampComparePosition(value, 50);
}

// Accessible value text for the divider: "Geçmiş yüzde 40, bugün yüzde 60" (spec 9.9).
export function compareValueText(position) {
    const rounded = Math.round(clampPosition(position));
    return `Geçmiş yüzde ${rounded}, bugün yüzde ${100 - rounded}`;
}

// The real divider stays at its true percentage; only the 56 px handle is clamped so its hit
// rectangle remains on screen (spec 9.4).
export function compareHandleX(dividerX, width, { safeLeft = 0, safeRight = 0 } = {}) {
    const w = Number(width);
    const x = Number(dividerX);
    if (!Number.isFinite(w) || w <= 0) return Number.isFinite(x) ? x : 0;
    const min = safeLeft + COMPARE_HANDLE_EDGE_MARGIN;
    const max = Math.max(min, w - safeRight - COMPARE_HANDLE_EDGE_MARGIN);
    const value = Number.isFinite(x) ? x : w / 2;
    return Math.min(max, Math.max(min, value));
}

// Geometry for one divider position: true clipping line, clamped handle centre, the short
// horizontal connector used near the edges, and the free width on each side of the labels.
export function comparisonGeometry({
    position,
    width,
    safeLeft = 0,
    safeRight = 0,
    labelLeftEdge = safeLeft + 12,
    labelRightEdge = width - safeRight - 12
} = {}) {
    const clamped = clampPosition(position);
    const w = Math.max(0, Number(width) || 0);
    const dividerX = (w * clamped) / 100;
    const handleX = compareHandleX(dividerX, w, { safeLeft, safeRight });
    const connector = Math.abs(handleX - dividerX) > 0.25
        ? { left: Math.min(dividerX, handleX), width: Math.abs(handleX - dividerX) }
        : null;
    const leftAvailable = Math.max(0, dividerX - COMPARE_LABEL_GAP - labelLeftEdge);
    const rightAvailable = Math.max(0, labelRightEdge - dividerX - COMPARE_LABEL_GAP);
    return { position: clamped, dividerX, handleX, connector, leftAvailable, rightAvailable };
}

// Pointer-to-divider offset preserved at drag start (spec 9.4) and the resulting position.
export function comparisonGrabOffset({ pointerX, rectLeft, width, position }) {
    const w = Number(width);
    if (!Number.isFinite(w) || w <= 0) return 0;
    const dividerX = (w * clampPosition(position)) / 100;
    return Number(pointerX) - Number(rectLeft) - dividerX;
}

export function comparisonDragPosition({ pointerX, rectLeft, width, grabOffset = 0 }) {
    const w = Number(width);
    if (!Number.isFinite(w) || w <= 0) return null;
    const rawX = Number(pointerX) - Number(rectLeft) - Number(grabOffset || 0);
    if (!Number.isFinite(rawX)) return null;
    return clampPosition((rawX / w) * 100);
}

// Non-drag alternatives from "Karşılaştırma ayarları" (spec 9.9).
export function comparisonSettingsAction(position, action) {
    const current = clampPosition(position);
    switch (action) {
        case 'widenHistory':
            return clampPosition(current - COMPARE_SETTINGS_STEP);
        case 'center':
            return 50;
        case 'widenToday':
            return clampPosition(current + COMPARE_SETTINGS_STEP);
        default:
            return null;
    }
}

export function comparisonLabelCandidates(layer) {
    const base = compareLabel(layer);
    if (!base) return { full: '', short: '', year: '' };
    const year = layer && typeof layer.year === 'number' && Number.isFinite(layer.year)
        ? formatYearLabel(layer.year, Boolean(layer.yearApproximate))
        : '';
    return {
        full: `${COMPARE_HISTORY_PREFIX}${base}`,
        short: base,
        year: year || base
    };
}

export function estimateComparisonLabelWidth(text) {
    const characters = Array.from(String(text || '')).length;
    return Math.ceil(characters * 6.2) + COMPARE_LABEL_OVERHEAD;
}

// Picks the longest label variant that fits: "Geçmiş · 1934 Kızılay" -> "1934 Kızılay" -> "1934"
// -> hidden (spec 9.6). The 15% side guard is applied separately via labelVisibility().
export function fitComparisonLabel(layer, availableWidth, { visible = true } = {}) {
    if (!visible) return null;
    const candidates = comparisonLabelCandidates(layer);
    const width = Math.max(0, Number(availableWidth) || 0);
    const tried = new Set();
    const variants = ['full', 'short', 'year'];
    for (let i = 0; i < variants.length; i += 1) {
        const variant = variants[i];
        const text = candidates[variant];
        if (!text || tried.has(text)) continue;
        tried.add(text);
        if (estimateComparisonLabelWidth(text) <= width) return { variant, text };
    }
    return null;
}

// Places the 44 px comparison-settings trigger near the bottom-left credits, nudged away from
// the divider hit rectangle when they would collide on short viewports.
export function placeCompareSettingsButton({
    width,
    safeLeft = 0,
    safeRight = 0,
    topLimit = 0,
    bottomLimit = 0,
    handleHitRect = null,
    size = 44,
    gap = 8
} = {}) {
    const w = Number(width);
    if (!Number.isFinite(w) || w <= 0) return null;
    const minX = safeLeft + 8;
    const maxX = Math.max(minX, w - safeRight - 8 - size);
    let x = Math.min(maxX, Math.max(minX, safeLeft + 12));
    let y = Math.max(topLimit, bottomLimit - size);
    if (!handleHitRect) return { x: Math.round(x), y: Math.round(y), width: size, height: size };
    const intersects = (ax, ay) => (
        ax < handleHitRect.x + handleHitRect.width + gap
        && ax + size + gap > handleHitRect.x
        && ay < handleHitRect.y + handleHitRect.height + gap
        && ay + size + gap > handleHitRect.y
    );
    if (intersects(x, y)) {
        const rightX = handleHitRect.x + handleHitRect.width + gap;
        const leftX = handleHitRect.x - gap - size;
        const aboveY = handleHitRect.y - gap - size;
        const belowY = handleHitRect.y + handleHitRect.height + gap;
        if (rightX <= maxX) x = Math.max(minX, rightX);
        else if (leftX >= minX) x = Math.min(maxX, leftX);
        else if (aboveY >= topLimit) y = aboveY;
        else if (belowY + size <= bottomLimit) y = belowY;
    }
    return { x: Math.round(x), y: Math.round(y), width: size, height: size };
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
