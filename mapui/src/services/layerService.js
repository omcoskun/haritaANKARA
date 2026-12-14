// Pure layer state helpers: opacity rules, status transitions and error classification.
// Keeping this file free of MapLibre/DOM calls makes the rules easy to unit test.

export const LAYER_STATUS = {
    OFF: 'off',
    LOADING: 'loading',
    ACTIVE: 'active',
    PARTIAL: 'partial',
    ERROR: 'error'
};

export const LAYER_STATUS_LABELS = {
    off: 'Kapalı',
    loading: 'Yükleniyor',
    active: 'Aktif',
    partial: 'Kısmen yüklenmiş',
    error: 'Yüklenemedi'
};

export const LAYER_ERROR_MESSAGE = 'Harita yüklenemedi. İnternet bağlantınızı kontrol edin.';

// A single failed tile can be a transient network blip; repeated failures mean the layer is down.
export const TILE_FAILURE_THRESHOLD = 2;

// When a layer is switched back on at 0% it would stay invisible, so restore it to 100%.
// Any positive previous value is kept as it was.
export function opacityOnEnable(previousOpacity) {
    if (typeof previousOpacity !== 'number' || !Number.isFinite(previousOpacity) || previousOpacity <= 0) {
        return 100;
    }
    return previousOpacity;
}

export function createLayerStatuses(layers) {
    const statuses = {};
    layers.forEach(layer => {
        statuses[layer.id] = {
            status: LAYER_STATUS.OFF,
            consecutiveFailures: 0,
            outOfCoverageErrors: 0
        };
    });
    return statuses;
}

export function getLayerStatus(statuses, layerId) {
    const entry = statuses && statuses[layerId];
    return entry ? entry.status : LAYER_STATUS.OFF;
}

export function reduceLayerStatus(state, action) {
    const current = state && state[action.layerId];
    if (!current) return state;

    let next;
    switch (action.type) {
        case 'enable':
            if (current.status !== LAYER_STATUS.OFF && current.status !== LAYER_STATUS.ERROR) return state;
            next = { status: LAYER_STATUS.LOADING, consecutiveFailures: 0, outOfCoverageErrors: 0 };
            break;
        case 'disable':
            if (current.status === LAYER_STATUS.OFF) return state;
            next = { status: LAYER_STATUS.OFF, consecutiveFailures: 0, outOfCoverageErrors: 0 };
            break;
        case 'retry':
            next = { status: LAYER_STATUS.LOADING, consecutiveFailures: 0, outOfCoverageErrors: 0 };
            break;
        case 'addFailed':
            if (current.status === LAYER_STATUS.OFF) return state;
            next = { ...current, status: LAYER_STATUS.ERROR };
            break;
        case 'sourceLoaded': {
            if (current.status === LAYER_STATUS.OFF || current.status === LAYER_STATUS.ERROR) return state;
            const status = current.outOfCoverageErrors > 0 ? LAYER_STATUS.PARTIAL : LAYER_STATUS.ACTIVE;
            if (status === current.status && current.consecutiveFailures === 0) return state;
            next = { ...current, status, consecutiveFailures: 0 };
            break;
        }
        case 'tileLoaded':
            if (current.status === LAYER_STATUS.OFF || current.status === LAYER_STATUS.ERROR) return state;
            if (current.consecutiveFailures === 0) return state;
            next = { ...current, consecutiveFailures: 0 };
            break;
        case 'error': {
            if (current.status === LAYER_STATUS.OFF || current.status === LAYER_STATUS.ERROR) return state;
            if (!action.isTileError) {
                // TileJSON / source-level failure: the layer cannot load at all.
                next = { ...current, status: LAYER_STATUS.ERROR };
            } else if (action.statusCode === 404) {
                // A missing tile outside the map's coverage is expected; at worst it is partial.
                next = {
                    ...current,
                    status: current.status === LAYER_STATUS.LOADING || current.status === LAYER_STATUS.ACTIVE
                        ? LAYER_STATUS.PARTIAL
                        : current.status,
                    outOfCoverageErrors: current.outOfCoverageErrors + 1
                };
            } else {
                const consecutiveFailures = current.consecutiveFailures + 1;
                if (consecutiveFailures >= TILE_FAILURE_THRESHOLD) {
                    next = { ...current, status: LAYER_STATUS.ERROR, consecutiveFailures };
                } else {
                    next = { ...current, consecutiveFailures };
                }
            }
            break;
        }
        default:
            return state;
    }

    return { ...state, [action.layerId]: next };
}

// Reads the fields we need from a MapLibre error event. A tile error carries `tile`; a TileJSON
// failure does not. HTTP status is usually on `error.status`.
export function classifyMapError(event) {
    const error = (event && event.error) || {};
    const rawStatus = error.status !== undefined ? error.status : error.statusCode;
    const numericStatus = rawStatus === null || rawStatus === undefined || rawStatus === '' ? NaN : Number(rawStatus);
    const statusCode = Number.isFinite(numericStatus) ? numericStatus : null;
    const isTileError = Boolean(event && event.tile);
    return {
        isTileError,
        statusCode,
        isOutOfCoverage: isTileError && statusCode === 404
    };
}

export function isValidBounds(bounds) {
    if (!Array.isArray(bounds) || bounds.length !== 4) return false;
    if (!bounds.every(value => typeof value === 'number' && Number.isFinite(value))) return false;
    return bounds[0] < bounds[2] && bounds[1] < bounds[3];
}

// Local catalog bounds win when available; otherwise fall back to the TileJSON bounds MapLibre
// puts on the loaded source.
export function getLayerBounds(layer, source) {
    if (layer && isValidBounds(layer.bounds)) return layer.bounds;
    if (source && isValidBounds(source.bounds)) return source.bounds;
    return null;
}

export function statusAnnouncement(displayName, status) {
    if (status === LAYER_STATUS.ERROR) {
        return `${displayName}: ${LAYER_ERROR_MESSAGE}`;
    }
    const label = LAYER_STATUS_LABELS[status];
    return label && status !== LAYER_STATUS.OFF ? `${displayName}: ${label}.` : '';
}
