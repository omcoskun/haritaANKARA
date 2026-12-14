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
export const SHEET_VELOCITY_WINDOW_MS = 80;
export const SHEET_DIRECTION_LOCK_RATIO = 1.2;
export const SHEET_OVERDRAG_LIMIT = 20;
export const SHEET_OVERDRAG_SCALE = 60;
export const SHEET_SETTLE_NORMAL_MS = 240;
export const SHEET_SETTLE_LONG_MS = 300;
export const SHEET_SETTLE_FLING_MS = 180;

// Manual in-sheet scrolling at the top boundary (spec 7.10).
export const SHEET_MANUAL_SCROLL_MAX_VELOCITY = 2; // px/ms
export const SHEET_MANUAL_SCROLL_DECELERATION = 0.003; // px/ms²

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

// Rubber-band resistance outside the snap range (spec 7.9). The asymptote is 20 px.
export function rubberBand(distance) {
    const numeric = Number(distance) || 0;
    const sign = Math.sign(numeric);
    const magnitude = Math.abs(numeric);
    return sign * SHEET_OVERDRAG_LIMIT * (1 - Math.exp(-magnitude / SHEET_OVERDRAG_SCALE));
}

export function resistedHeight(value, min, max) {
    const numeric = Number(value);
    const safeMin = Number(min) || 0;
    const safeMax = Number.isFinite(Number(max)) ? Number(max) : safeMin;
    if (!Number.isFinite(numeric)) return safeMin;
    if (numeric < safeMin) return safeMin + rubberBand(numeric - safeMin);
    if (numeric > safeMax) return safeMax + rubberBand(numeric - safeMax);
    return numeric;
}

// Temporary visual height while dragging: direct manipulation inside the snap range and
// resisted movement outside it. Positive deltaY moves downward.
export function sheetDragHeight({ startHeight, deltaY = 0, heights } = {}) {
    const raw = (Number(startHeight) || 0) - (Number(deltaY) || 0);
    if (!heights) return raw;
    return resistedHeight(raw, heights.collapsed, heights.full);
}

// Velocity from recent samples inside the 80 ms window (spec 7.9):
// (latest.y - oldest.y) / max(1, latest.time - oldest.time).
export function computeReleaseVelocity(samples = [], releaseTime, windowMs = SHEET_VELOCITY_WINDOW_MS) {
    if (!Array.isArray(samples) || samples.length < 2) return 0;
    const valid = samples.filter(sample => (
        sample && Number.isFinite(sample.y) && Number.isFinite(sample.time)
    ));
    if (valid.length < 2) return 0;
    const latestSample = valid[valid.length - 1];
    const now = Number.isFinite(releaseTime) ? releaseTime : latestSample.time;
    // A stationary release after 80 ms counts as zero velocity.
    if (now - latestSample.time > windowMs) return 0;
    const cutoff = now - windowMs;
    const windowSamples = valid.filter(sample => sample.time >= cutoff);
    if (windowSamples.length < 2) return 0;
    const oldest = windowSamples[0];
    const latest = windowSamples[windowSamples.length - 1];
    const elapsed = Math.max(1, latest.time - oldest.time);
    return (latest.y - oldest.y) / elapsed;
}

// Axis lock after the 6 px tap tolerance: vertical only when the vertical movement clearly
// dominates the horizontal one by the 1.2 ratio.
export function lockGestureAxis(dx, dy, tolerance = SHEET_DRAG_THRESHOLD) {
    const absX = Math.abs(Number(dx) || 0);
    const absY = Math.abs(Number(dy) || 0);
    if (Math.max(absX, absY) < tolerance) return null;
    if (absY >= absX * SHEET_DIRECTION_LOCK_RATIO) return 'vertical';
    if (absX >= absY * SHEET_DIRECTION_LOCK_RATIO) return 'horizontal';
    return 'horizontal';
}

// Ordered snap states available for the current geometry (drops the intermediate half stop
// when it cannot exist). Direction +1 expands, -1 collapses.
export function sheetSnapStops(heights) {
    if (!heights) return ['collapsed'];
    const collapsed = Number(heights.collapsed) || 0;
    const half = Number(heights.half);
    const full = Number(heights.full);
    const stops = ['collapsed'];
    if (Number.isFinite(half) && half > collapsed + 0.5 && (!Number.isFinite(full) || half < full - 0.5)) {
        stops.push('half');
    }
    if (Number.isFinite(full) && full > collapsed + 0.5) stops.push('full');
    return stops;
}

export function stepSheetState(state, direction, heights) {
    const stops = sheetSnapStops(heights);
    const current = normalizeSheetState(state);
    let index = stops.indexOf(current);
    if (index === -1) {
        const currentHeight = sheetVisibleHeight(current, heights);
        let bestDistance = Infinity;
        stops.forEach((name, stopIndex) => {
            const distance = Math.abs((Number(heights && heights[name]) || 0) - currentHeight);
            if (distance < bestDistance) {
                bestDistance = distance;
                index = stopIndex;
            }
        });
    }
    if (index === -1) index = 0;
    const step = direction < 0 ? -1 : 1;
    return stops[clampIndex(index + step, 0, stops.length - 1)];
}

export function prefersReducedMotion(win) {
    const target = win === undefined
        ? (typeof window !== 'undefined' ? window : null)
        : win;
    if (!target || typeof target.matchMedia !== 'function') return false;
    try {
        return Boolean(target.matchMedia('(prefers-reduced-motion: reduce)').matches);
    } catch (error) {
        return false;
    }
}

// Motion spec sheet times: fling 180 ms, long travel 300 ms, normal 240 ms.
export function sheetSettleDuration({ distance = 0, flingVelocity = 0, heights } = {}) {
    if (!Number.isFinite(Number(distance)) || Math.abs(Number(distance)) <= 0.5) return 0;
    if (Math.abs(Number(flingVelocity) || 0) >= SHEET_VELOCITY_THRESHOLD) return SHEET_SETTLE_FLING_MS;
    const span = heights
        ? Math.max(0, (Number(heights.full) || 0) - (Number(heights.collapsed) || 0))
        : 0;
    if (span > 0 && Math.abs(distance) > span * 0.5) return SHEET_SETTLE_LONG_MS;
    return SHEET_SETTLE_NORMAL_MS;
}

// cubic-bezier(0.22, 0.75, 0.20, 1) — the sheet settling curve from the design tokens.
export function sheetEase(x) {
    const progress = Math.min(1, Math.max(0, Number(x) || 0));
    if (progress === 0 || progress === 1) return progress;
    const x1 = 0.22;
    const y1 = 0.75;
    const x2 = 0.20;
    const y2 = 1;
    const sampleX = t => (
        (3 * (1 - t) * (1 - t) * t * x1)
        + (3 * (1 - t) * t * t * x2)
        + (t * t * t)
    );
    const sampleY = t => (
        (3 * (1 - t) * (1 - t) * t * y1)
        + (3 * (1 - t) * t * t * y2)
        + (t * t * t)
    );
    let low = 0;
    let high = 1;
    let t = progress;
    for (let i = 0; i < 20; i += 1) {
        const x = sampleX(t);
        if (Math.abs(x - progress) < 1e-5) break;
        if (x < progress) low = t;
        else high = t;
        t = (low + high) / 2;
    }
    return sampleY(t);
}

// Decides the state the sheet settles in after a drag (spec 7.9):
// by position (where the finger let go) and by velocity (a flick counts, even when it barely
// moved the sheet). Positive velocity means downward movement.
export function resolveSheetSnap({ state, deltaY = 0, velocityY = 0, heights, currentHeight } = {}) {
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
    const numericHeight = Number(currentHeight);
    const dragged = Number.isFinite(numericHeight)
        ? numericHeight
        : base - (Number(deltaY) || 0);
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
