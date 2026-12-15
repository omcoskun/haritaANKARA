// Shared view-mode and comparison state helpers. Keeping these pure lets parallel features
// (comparison, timeline, labels) update the same state safely.
export const VIEW_MODES = ['normal', 'opacity', 'swipe', 'today'];

// In these modes the historical layers are drawn at their set opacity. "swipe" hides them on the
// main map (the comparison overlay draws the compared one) and "today" hides them altogether.
const VISIBLE_HISTORICAL_MODES = ['normal', 'opacity'];

export const DEFAULT_COMPARE = Object.freeze({
    position: 50,
    leftLayerId: null,
    rightLayerId: null
});

export function createViewState() {
    return {
        viewMode: 'normal',
        compare: { ...DEFAULT_COMPARE }
    };
}

export function normalizeViewMode(mode) {
    return VIEW_MODES.includes(mode) ? mode : 'normal';
}

export function isHistoricalVisible(mode) {
    return VISIBLE_HISTORICAL_MODES.includes(normalizeViewMode(mode));
}

export function clampComparePosition(value, fallback = 50) {
    if (value === undefined || value === null || value === '') return fallback;
    const numeric = Number(value);
    if (!Number.isFinite(numeric)) return fallback;
    return Math.min(100, Math.max(0, numeric));
}

export function normalizeCompareLayerId(id, openLayers) {
    if (typeof id !== 'string') return null;
    if (!Array.isArray(openLayers) || !openLayers.includes(id)) return null;
    return id;
}

// rightLayerId === null means today's satellite imagery. Invalid ids fall back to null.
export function normalizeCompare(compare, openLayers = []) {
    const input = compare && typeof compare === 'object' ? compare : {};
    return {
        position: clampComparePosition(input.position === undefined ? 50 : input.position),
        leftLayerId: normalizeCompareLayerId(input.leftLayerId, openLayers),
        rightLayerId: input.rightLayerId === undefined || input.rightLayerId === null
            ? null
            : normalizeCompareLayerId(input.rightLayerId, openLayers)
    };
}

function sameCompare(a, b) {
    return a.position === b.position
        && a.leftLayerId === b.leftLayerId
        && a.rightLayerId === b.rightLayerId;
}

export function reduceViewState(state, action) {
    const current = state && state.viewMode && state.compare ? state : createViewState();
    switch (action.type) {
        case 'setViewMode': {
            const viewMode = normalizeViewMode(action.mode);
            if (viewMode === current.viewMode) return state;
            return { ...current, viewMode };
        }
        case 'setComparePosition': {
            const position = clampComparePosition(action.position, current.compare.position);
            if (position === current.compare.position) return state;
            return { ...current, compare: { ...current.compare, position } };
        }
        case 'setCompareLayers': {
            const compare = normalizeCompare({
                ...current.compare,
                leftLayerId: action.leftLayerId,
                rightLayerId: action.rightLayerId
            }, action.openLayers || []);
            if (sameCompare(compare, current.compare)) return state;
            return { ...current, compare };
        }
        // "Karşılaştır" / the "Kaydır" view mode: the left layer must be open, the right side is
        // today's imagery for now.
        case 'startComparison': {
            const openLayers = action.openLayers || [];
            const entering = current.viewMode !== 'swipe';
            // A fresh comparison always starts at the centre; moving between compared layers
            // keeps the current divider. Shared links set their explicit position afterwards.
            const position = action.position !== undefined
                ? action.position
                : (entering ? 50 : current.compare.position);
            const compare = normalizeCompare({
                position,
                leftLayerId: action.leftLayerId,
                rightLayerId: action.rightLayerId === undefined ? null : action.rightLayerId
            }, openLayers);
            if (current.viewMode === 'swipe' && sameCompare(compare, current.compare)) return state;
            return { ...current, viewMode: 'swipe', compare };
        }
        case 'syncOpenLayers': {
            const openLayers = action.openLayers || [];
            let compare = normalizeCompare(current.compare, openLayers);
            if (current.viewMode === 'swipe') {
                // The compared layer was closed: carry on with the layer that is now on top, or
                // leave the swipe view when nothing is open any more.
                if (compare.leftLayerId === null && openLayers.length > 0) {
                    compare = normalizeCompare({
                        ...compare,
                        leftLayerId: openLayers[openLayers.length - 1]
                    }, openLayers);
                }
                if (openLayers.length === 0) {
                    return { ...current, viewMode: 'normal', compare };
                }
            }
            if (sameCompare(compare, current.compare)) return state;
            return { ...current, compare };
        }
        default:
            return state;
    }
}
