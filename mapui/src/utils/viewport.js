// Viewport and mobile bottom sheet geometry. Plain functions so the numbers can be tested
// without a browser; the components only apply the results.
//
// Breakpoints (documented so the layout choice stays predictable):
// - width < 768px: phones use the bottom sheet.
// - width >= 768px: the side panel on landscape screens (including tablets such as 1024x768)
//   and desktop; the desktop panel leaves 712px of map at 1024px wide.
// - portrait tablets below 1024px (e.g. 768x1024, 820x1180) also use the bottom sheet:
//   at 768 portrait the side panel would leave only 456px of map and squeeze the search bar
//   and compare labels against the top-right controls.
// The layout choice lives in utils/layoutRects.js; this function is its single source.

export const MOBILE_BREAKPOINT = 768;
export const TABLET_PORTRAIT_MAX_WIDTH = 1024;

export function isSheetViewport(width, height) {
    const numericWidth = Number(width);
    if (!Number.isFinite(numericWidth) || numericWidth < MOBILE_BREAKPOINT) return true;
    const numericHeight = Number(height);
    if (!Number.isFinite(numericHeight)) return false;
    return numericWidth < TABLET_PORTRAIT_MAX_WIDTH && numericHeight > numericWidth;
}

export const SHEET_STATES = ['collapsed', 'half', 'full'];

// Sheet snap geometry from the design specification (7.2).
export const SHEET_IDLE_HEIGHT = 64;
export const SHEET_ACTIVE_HEIGHT = 152;
export const SHEET_SHORT_ACTIVE_MAX_USABLE = 360;
export const SHEET_HALF_MIN = 196;
export const SHEET_HALF_MAX = 460;
export const SHEET_HALF_FRACTION = 0.45;
export const SHEET_FULL_MAX = 800;
export const SHEET_FULL_FRACTION = 0.80;
export const SHEET_FULL_TOP_RESERVE = 132;
export const SHEET_MIN_SNAP_GAP = 44;
export const SHEET_DROP_HALF_MIN_SPAN = SHEET_MIN_SNAP_GAP * 2;

// Kept for existing callers as the idle collapsed height.
export const DEFAULT_HEADER_HEIGHT = SHEET_IDLE_HEIGHT;

// A drag under this many pixels is treated as a tap, not as a gesture.
export const SHEET_DRAG_THRESHOLD = 6;

// Velocity in pixels per millisecond; the sign follows clientY (positive = downwards).
export const SHEET_VELOCITY_THRESHOLD = 0.55;
export const SHEET_FAST_FLING_VELOCITY = 1.25;
export const SHEET_PROJECTION_MS = 160;

// The map always keeps this share of its height visible, even with the sheet open, so that
// zoom-to-layer still has somewhere to draw.
export const SHEET_MAX_MAP_PADDING_FRACTION = 0.5;

export function clamp(value, min, max) {
    if (!Number.isFinite(value)) return min;
    return Math.min(max, Math.max(min, value));
}

export function normalizeSheetState(state) {
    return SHEET_STATES.includes(state) ? state : 'collapsed';
}

export function isMobileViewport(width) {
    const numeric = Number(width);
    return !Number.isFinite(numeric) || numeric < MOBILE_BREAKPOINT;
}

// The visible height of the map. visualViewport follows the mobile address bar, the virtual
// keyboard and the visual offset; innerHeight is the fallback.
export function readViewport(win) {
    const target = win === undefined
        ? (typeof window !== 'undefined' ? window : null)
        : win;
    if (!target) return { width: 0, height: 0, isMobile: false, offsetTop: 0, offsetLeft: 0 };
    const viewport = target.visualViewport;
    const width = Math.round((viewport && viewport.width) || target.innerWidth || 0);
    const height = Math.round((viewport && viewport.height) || target.innerHeight || 0);
    const offsetTop = Math.round((viewport && viewport.offsetTop) || 0);
    const offsetLeft = Math.round((viewport && viewport.offsetLeft) || 0);
    return { width, height, isMobile: isSheetViewport(width, height), offsetTop, offsetLeft };
}

// Calls back when the visible size or offset changes: window resizes, orientation changes,
// the mobile address bar sliding away and the virtual keyboard all end up here.
export function subscribeViewport(win, listener) {
    const target = win === undefined
        ? (typeof window !== 'undefined' ? window : null)
        : win;
    if (!target || typeof target.addEventListener !== 'function') return () => {};
    let current = readViewport(target);
    const same = (a, b) => a.width === b.width
        && a.height === b.height
        && a.offsetTop === b.offsetTop
        && a.offsetLeft === b.offsetLeft;
    const notify = () => {
        const next = readViewport(target);
        if (same(next, current)) return;
        current = next;
        if (typeof listener === 'function') listener(next);
    };
    target.addEventListener('resize', notify);
    target.addEventListener('orientationchange', notify);
    const visual = target.visualViewport;
    if (visual && typeof visual.addEventListener === 'function') {
        visual.addEventListener('resize', notify);
        visual.addEventListener('scroll', notify);
    }
    return () => {
        target.removeEventListener('resize', notify);
        target.removeEventListener('orientationchange', notify);
        if (visual && typeof visual.removeEventListener === 'function') {
            visual.removeEventListener('resize', notify);
            visual.removeEventListener('scroll', notify);
        }
    };
}

// Heights in pixels for the three snap states, including the bottom safe area.
// Accepts an options object; a numeric first argument is treated as viewportHeight for
// backwards compatibility.
export function sheetHeights(input = {}, maybeOptions = {}) {
    const options = input && typeof input === 'object'
        ? input
        : { viewportHeight: input, ...(maybeOptions && typeof maybeOptions === 'object' ? maybeOptions : {}) };
    const viewportHeight = Math.max(0, Number(
        options.viewportHeight !== undefined ? options.viewportHeight : options.height
    ) || 0);
    const topInset = Math.max(0, Number(options.topInset) || 0);
    const safeBottom = Math.max(0, Number(
        options.safeBottom !== undefined ? options.safeBottom : options.bottomInset
    ) || 0);
    const hasActiveLayer = Boolean(options.hasActiveLayer);
    const measured = Math.max(0, Number(
        options.measuredCollapsedHeight !== undefined
            ? options.measuredCollapsedHeight
            : options.collapsedContentHeight
    ) || 0);

    const usableHeight = Math.max(0, viewportHeight - topInset - safeBottom);
    const activeContent = hasActiveLayer && usableHeight >= SHEET_SHORT_ACTIVE_MAX_USABLE
        ? SHEET_ACTIVE_HEIGHT
        : SHEET_IDLE_HEIGHT;
    const collapsedContent = Math.max(activeContent, measured);
    const rawCollapsed = collapsedContent + safeBottom;
    const rawHalf = Math.min(
        SHEET_HALF_MAX,
        Math.max(SHEET_HALF_MIN, Math.round(usableHeight * SHEET_HALF_FRACTION))
    ) + safeBottom;
    const availableFull = Math.max(0, usableHeight - SHEET_FULL_TOP_RESERVE);
    const rawFull = Math.min(
        SHEET_FULL_MAX,
        Math.round(usableHeight * SHEET_FULL_FRACTION),
        availableFull
    ) + safeBottom;

    const cap = viewportHeight;
    const collapsed = clamp(rawCollapsed, 0, cap);
    const full = clamp(rawFull, collapsed, cap);
    let half = clamp(rawHalf, collapsed, full);
    const hasHalf = full - collapsed >= SHEET_DROP_HALF_MIN_SPAN
        && half - collapsed >= SHEET_MIN_SNAP_GAP
        && full - half >= SHEET_MIN_SNAP_GAP;
    if (!hasHalf) half = collapsed;

    return {
        collapsed,
        half,
        full,
        usableHeight,
        hasHalf
    };
}

export function sheetVisibleHeight(state, heights) {
    if (!heights) return 0;
    return Math.max(0, Number(heights[normalizeSheetState(state)]) || 0);
}

// How much room the sheet takes from the map's visible area. Used for map.setPadding so that
// flying to a layer centres it above the sheet, not behind it.
export function sheetMapPadding(visibleHeight, viewportHeight) {
    const value = Math.max(0, Math.round(Number(visibleHeight) || 0));
    const max = Math.round(Math.max(0, Number(viewportHeight) || 0) * SHEET_MAX_MAP_PADDING_FRACTION);
    return max > 0 ? Math.min(value, max) : value;
}

function snapStops(heights) {
    const collapsed = Number(heights.collapsed) || 0;
    const half = Number(heights.half);
    const full = Number(heights.full) || collapsed;
    const stops = [{ name: 'collapsed', height: collapsed }];
    if (Number.isFinite(half) && half > collapsed + 0.5 && half < full - 0.5) {
        stops.push({ name: 'half', height: half });
    }
    stops.push({ name: 'full', height: full });
    return stops;
}

// Decides the state the sheet settles in after a drag (spec 7.9):
// by position (where the finger let go) and by velocity (a flick counts, even when it barely
// moved the sheet). Positive velocity means downward movement.
export function resolveSheetSnap({ state, deltaY = 0, velocityY = 0, heights } = {}) {
    if (!heights) return normalizeSheetState(state);
    const stops = snapStops(heights);
    const current = normalizeSheetState(state);
    let currentIndex = stops.findIndex(stop => stop.name === current);
    if (currentIndex === -1) {
        // "half" was dropped: treat it as the nearest remaining stop.
        const halfHeight = Number(heights.half) || 0;
        currentIndex = halfHeight >= Number(heights.full) - halfHeight ? stops.length - 1 : 0;
    }
    const currentStop = stops[currentIndex];
    const minHeight = stops[0].height;
    const maxHeight = stops[stops.length - 1].height;
    const base = sheetVisibleHeight(current, heights);
    const dragged = base - (Number(deltaY) || 0);
    const velocity = Number.isFinite(Number(velocityY)) ? Number(velocityY) : 0;
    const projected = clamp(
        dragged - velocity * SHEET_PROJECTION_MS,
        minHeight,
        maxHeight
    );

    if (Math.abs(velocity) < SHEET_VELOCITY_THRESHOLD) {
        let bestIndex = currentIndex;
        let bestDistance = Math.abs(currentStop.height - projected);
        stops.forEach((stop, index) => {
            const distance = Math.abs(stop.height - projected);
            if (distance < bestDistance) {
                bestDistance = distance;
                bestIndex = index;
            }
        });
        return stops[bestIndex].name;
    }

    const direction = velocity < 0 ? 1 : -1; // upward increases height
    let nextIndex = clampIndex(currentIndex + direction, 0, stops.length - 1);
    if (Math.abs(velocity) >= SHEET_FAST_FLING_VELOCITY && stops.length > 2) {
        const extremeIndex = direction > 0 ? stops.length - 1 : 0;
        const middle = stops[currentIndex + direction];
        // Fast flings may skip the middle snap when the projection passes the midpoint toward
        // the extreme in the fling direction.
        if (middle && nextIndex !== extremeIndex) {
            const extreme = stops[extremeIndex];
            const passesMiddleTowardExtreme = direction > 0
                ? projected >= (middle.height + extreme.height) / 2
                : projected <= (middle.height + extreme.height) / 2;
            if (passesMiddleTowardExtreme) nextIndex = extremeIndex;
        }
    }
    return stops[nextIndex].name;
}

function clampIndex(value, min, max) {
    return Math.min(max, Math.max(min, value));
}

// Tapping the handle walks through the states, so the sheet can be opened with the keyboard too.
export function nextSheetState(state) {
    const index = SHEET_STATES.indexOf(normalizeSheetState(state));
    return SHEET_STATES[(index + 1) % SHEET_STATES.length];
}
