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
// At 1024x768 landscape the panel leaves 712px of map (>= 360px), so the panel is kept.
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

// Share of the visible map height each open state takes. "half" is 45%, "full" at most 88%.
export const SHEET_HALF_FRACTION = 0.45;
export const SHEET_FULL_FRACTION = 0.88;
// On short screens the full sheet leaves at least this strip of map at the top so the search
// bar and the logo/credits can stay on screen without overlapping each other.
export const SHEET_SHORT_MAX_HEIGHT = 700;
export const SHEET_FULL_TOP_RESERVE = 110;

// The sheet's header holds the handle, the active layer name, its opacity and the two buttons.
// It is measured in the browser; this is only the fallback for the first render.
export const DEFAULT_HEADER_HEIGHT = 156;

// A drag under this many pixels is treated as a tap, not as a gesture.
export const SHEET_DRAG_THRESHOLD = 6;

// Velocity in pixels per millisecond; the sign follows clientY (positive = downwards).
export const SHEET_VELOCITY_THRESHOLD = 0.5;

// How far a flick is projected forward when choosing the snap state.
export const SHEET_PROJECTION_MS = 120;

// The map always keeps this share of its height visible, even with the sheet open, so that
// zoom-to-layer still has somewhere to draw. The full sheet covers 88%, which would leave no
// usable map area.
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

// The visible height of the map. visualViewport follows the mobile address bar, innerHeight is
// the fallback for browsers that do not have it.
export function readViewport(win) {
    const target = win === undefined
        ? (typeof window !== 'undefined' ? window : null)
        : win;
    if (!target) return { width: 0, height: 0, isMobile: false };
    const viewport = target.visualViewport;
    const width = Math.round((viewport && viewport.width) || target.innerWidth || 0);
    const height = Math.round((viewport && viewport.height) || target.innerHeight || 0);
    return { width, height, isMobile: isSheetViewport(width, height) };
}

// Calls back when the width or the visible height changes: window resizes, orientation changes
// and the mobile address bar sliding away all end up here. Returns an unsubscribe function.
export function subscribeViewport(win, listener) {
    const target = win === undefined
        ? (typeof window !== 'undefined' ? window : null)
        : win;
    if (!target || typeof target.addEventListener !== 'function') return () => {};
    let current = readViewport(target);
    const notify = () => {
        const next = readViewport(target);
        if (next.width === current.width && next.height === current.height) return;
        current = next;
        if (typeof listener === 'function') listener(next);
    };
    target.addEventListener('resize', notify);
    target.addEventListener('orientationchange', notify);
    const visual = target.visualViewport;
    if (visual && typeof visual.addEventListener === 'function') {
        visual.addEventListener('resize', notify);
    }
    return () => {
        target.removeEventListener('resize', notify);
        target.removeEventListener('orientationchange', notify);
        if (visual && typeof visual.removeEventListener === 'function') {
            visual.removeEventListener('resize', notify);
        }
    };
}

// Heights in pixels for the three snap states. The collapsed height is the measured header;
// a very short viewport (landscape phone) also keeps "half" above the header.
export function sheetHeights(viewportHeight, headerHeight = DEFAULT_HEADER_HEIGHT) {
    const height = Math.max(0, Number(viewportHeight) || 0);
    const measured = Number(headerHeight) || DEFAULT_HEADER_HEIGHT;
    const collapsed = height > 0 ? clamp(measured, 0, height) : Math.max(0, measured);
    const half = Math.max(collapsed, Math.round(height * SHEET_HALF_FRACTION));
    let full = Math.max(half, Math.round(height * SHEET_FULL_FRACTION));
    if (height > 0 && height < SHEET_SHORT_MAX_HEIGHT) {
        full = Math.max(half, Math.min(full, height - SHEET_FULL_TOP_RESERVE));
    }
    return { collapsed, half, full };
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

// Decides the state the sheet settles in after a drag: by position (where the finger let go)
// and by velocity (a flick counts, even when it barely moved the sheet).
export function resolveSheetSnap({ state, deltaY = 0, velocityY = 0, heights } = {}) {
    if (!heights) return normalizeSheetState(state);
    const current = normalizeSheetState(state);
    const currentIndex = SHEET_STATES.indexOf(current);
    const base = sheetVisibleHeight(current, heights);
    const dragged = clamp(base - (Number(deltaY) || 0), heights.collapsed, heights.full);
    const velocity = Number.isFinite(Number(velocityY)) ? Number(velocityY) : 0;
    const projected = clamp(
        dragged - velocity * SHEET_PROJECTION_MS,
        heights.collapsed,
        heights.full
    );

    let best = current;
    let bestDistance = Infinity;
    SHEET_STATES.forEach(name => {
        const distance = Math.abs(heights[name] - projected);
        if (distance < bestDistance) {
            bestDistance = distance;
            best = name;
        }
    });

    // A deliberate flick always moves at least one state in its direction.
    const bestIndex = SHEET_STATES.indexOf(best);
    if (velocity <= -SHEET_VELOCITY_THRESHOLD && bestIndex <= currentIndex && currentIndex < SHEET_STATES.length - 1) {
        return SHEET_STATES[currentIndex + 1];
    }
    if (velocity >= SHEET_VELOCITY_THRESHOLD && bestIndex >= currentIndex && currentIndex > 0) {
        return SHEET_STATES[currentIndex - 1];
    }
    return best;
}

// Tapping the handle walks through the states, so the sheet can be opened with the keyboard too.
export function nextSheetState(state) {
    const index = SHEET_STATES.indexOf(normalizeSheetState(state));
    return SHEET_STATES[(index + 1) % SHEET_STATES.length];
}
