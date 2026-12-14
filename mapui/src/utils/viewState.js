// Shared view-mode and comparison state helpers. Keeping these pure lets parallel features
// (comparison, timeline, stories, labels) update the same state safely.
export const VIEW_MODES = ['normal', 'opacity', 'swipe', 'today'];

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
        case 'syncOpenLayers': {
            const compare = normalizeCompare(current.compare, action.openLayers || []);
            if (sameCompare(compare, current.compare)) return state;
            return { ...current, compare };
        }
        default:
            return state;
    }
}
