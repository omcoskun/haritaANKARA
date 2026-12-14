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

export const LAYER_ERROR_REASONS = {
    NETWORK: 'network',
    SOURCE_NOT_FOUND: 'source_not_found',
    UNSUPPORTED_SOURCE: 'unsupported_source',
    ADD_FAILED: 'add_failed'
};

export const LAYER_ERROR_MESSAGES = {
    [LAYER_ERROR_REASONS.NETWORK]: 'Harita yüklenemedi. İnternet bağlantınızı kontrol edin.',
    [LAYER_ERROR_REASONS.SOURCE_NOT_FOUND]: 'Bu harita şu an sunucuda bulunamadı.'
};

export const LAYER_ERROR_MESSAGE = LAYER_ERROR_MESSAGES[LAYER_ERROR_REASONS.NETWORK];
export const LAYER_SOURCE_NOT_FOUND_MESSAGE = LAYER_ERROR_MESSAGES[LAYER_ERROR_REASONS.SOURCE_NOT_FOUND];

export const UNKNOWN_BOUNDS_TOOLTIP = 'Bu katmanın kapsadığı alan bilinmiyor';
export const COMPARE_ERROR_REASON = 'Katman yüklenemediği için karşılaştırılamıyor';

export function getLayerErrorMessage(reason) {
    return LAYER_ERROR_MESSAGES[reason] || LAYER_ERROR_MESSAGES[LAYER_ERROR_REASONS.NETWORK];
}

// When a layer is switched back on at 0% it would stay invisible, so restore it to 100%.
// Any positive previous value is kept as it was.
export function opacityOnEnable(previousOpacity) {
    if (typeof previousOpacity !== 'number' || !Number.isFinite(previousOpacity) || previousOpacity <= 0) {
        return 100;
    }
    return previousOpacity;
}

function freshEntry(status = LAYER_STATUS.OFF) {
    return {
        status,
        hasLoadedTile: false,
        hasFailedTile: false,
        outOfCoverageTiles: 0,
        cycleComplete: false,
        sourceFailed: false,
        failureReason: null,
        errorKind: null, // 'source' | 'tiles' | null
        errorReason: null
    };
}

export function createLayerStatuses(layers) {
    const statuses = {};
    layers.forEach(layer => {
        statuses[layer.id] = freshEntry();
    });
    return statuses;
}

export function getLayerStatus(statuses, layerId) {
    const entry = statuses && statuses[layerId];
    return entry ? entry.status : LAYER_STATUS.OFF;
}

export function getLayerErrorReason(statuses, layerId) {
    const entry = statuses && statuses[layerId];
    return entry ? entry.errorReason : null;
}

function isSourceNotFound(statusCode) {
    return statusCode === 401 || statusCode === 403 || statusCode === 404;
}

// Derives the visible status from the counters of the current loading cycle. A cycle counts
// only whether any tile loaded, whether any real tile failure happened, and how many expected
// out-of-coverage 404 tiles were seen. The 404 counter never turns a layer partial or error by
// itself, except when the whole cycle was zero successes and only 404 tiles (a broken URL).
function resolveEntryStatus(entry, options = {}) {
    if (entry.sourceFailed) {
        return {
            status: LAYER_STATUS.ERROR,
            errorKind: 'source',
            errorReason: entry.errorReason || LAYER_ERROR_REASONS.NETWORK
        };
    }
    if (entry.cycleComplete) {
        if (entry.hasFailedTile && !entry.hasLoadedTile) {
            return {
                status: LAYER_STATUS.ERROR,
                errorKind: 'tiles',
                errorReason: entry.failureReason || LAYER_ERROR_REASONS.NETWORK
            };
        }
        if (entry.hasLoadedTile && entry.hasFailedTile) {
            return { status: LAYER_STATUS.PARTIAL, errorKind: null, errorReason: null };
        }
        if (entry.hasLoadedTile) {
            return { status: LAYER_STATUS.ACTIVE, errorKind: null, errorReason: null };
        }
        if (entry.outOfCoverageTiles > 0 && options.inBounds !== false) {
            return {
                status: LAYER_STATUS.ERROR,
                errorKind: 'tiles',
                errorReason: LAYER_ERROR_REASONS.SOURCE_NOT_FOUND
            };
        }
        return { status: LAYER_STATUS.ACTIVE, errorKind: null, errorReason: null };
    }
    if (entry.hasLoadedTile && entry.hasFailedTile) {
        return { status: LAYER_STATUS.PARTIAL, errorKind: null, errorReason: null };
    }
    if (entry.hasLoadedTile) {
        return { status: LAYER_STATUS.ACTIVE, errorKind: null, errorReason: null };
    }
    return { status: LAYER_STATUS.LOADING, errorKind: null, errorReason: null };
}

function sameEntry(a, b) {
    if (a === b) return true;
    return a.status === b.status
        && a.hasLoadedTile === b.hasLoadedTile
        && a.hasFailedTile === b.hasFailedTile
        && a.outOfCoverageTiles === b.outOfCoverageTiles
        && a.cycleComplete === b.cycleComplete
        && a.sourceFailed === b.sourceFailed
        && a.failureReason === b.failureReason
        && a.errorKind === b.errorKind
        && a.errorReason === b.errorReason;
}

function commit(statuses, layerId, nextEntry) {
    const current = statuses[layerId];
    if (sameEntry(current, nextEntry)) return statuses;
    return { ...statuses, [layerId]: nextEntry };
}

export function reduceLayerStatus(state, action) {
    const current = state && state[action.layerId];
    if (!current) return state;

    let next;
    switch (action.type) {
        case 'enable':
            if (current.status !== LAYER_STATUS.OFF && current.status !== LAYER_STATUS.ERROR) return state;
            next = freshEntry(LAYER_STATUS.LOADING);
            break;
        case 'disable':
            if (current.status === LAYER_STATUS.OFF) return state;
            next = freshEntry(LAYER_STATUS.OFF);
            break;
        case 'retry':
            next = freshEntry(LAYER_STATUS.LOADING);
            break;
        case 'addFailed':
            if (current.status === LAYER_STATUS.OFF) return state;
            next = {
                ...current,
                status: LAYER_STATUS.ERROR,
                sourceFailed: true,
                errorKind: 'source',
                errorReason: action.reason || LAYER_ERROR_REASONS.ADD_FAILED
            };
            break;
        case 'sourceLoaded': {
            if (current.status === LAYER_STATUS.OFF || current.sourceFailed) return state;
            next = { ...current, cycleComplete: true };
            Object.assign(next, resolveEntryStatus(next, { inBounds: action.inBounds }));
            break;
        }
        case 'tileLoaded': {
            if (current.status === LAYER_STATUS.OFF || current.sourceFailed) return state;
            const recoverable = current.cycleComplete
                && (current.status === LAYER_STATUS.PARTIAL
                    || (current.status === LAYER_STATUS.ERROR && current.errorKind === 'tiles'));
            let base = recoverable ? freshEntry(LAYER_STATUS.LOADING) : current;
            if (base.hasLoadedTile && base === current) return state;
            next = { ...base, hasLoadedTile: true };
            Object.assign(next, resolveEntryStatus(next));
            break;
        }
        case 'error': {
            if (current.status === LAYER_STATUS.OFF || current.sourceFailed) return state;
            if (!action.isTileError) {
                next = {
                    ...current,
                    status: LAYER_STATUS.ERROR,
                    sourceFailed: true,
                    errorKind: 'source',
                    errorReason: action.reason
                        || (isSourceNotFound(action.statusCode)
                            ? LAYER_ERROR_REASONS.SOURCE_NOT_FOUND
                            : LAYER_ERROR_REASONS.NETWORK)
                };
                break;
            }
            if (action.isOutOfCoverage || action.statusCode === 404) {
                if (current.status === LAYER_STATUS.ERROR) return state;
                next = { ...current, outOfCoverageTiles: current.outOfCoverageTiles + 1 };
                break;
            }
            // Real tile failure (network/5xx/401/403): recoverable by later tiles, but a
            // completed error-only cycle stays error until a success starts a new cycle.
            if (current.cycleComplete && current.status === LAYER_STATUS.PARTIAL) {
                next = { ...freshEntry(LAYER_STATUS.LOADING), hasFailedTile: true };
            } else if (current.cycleComplete && current.status === LAYER_STATUS.ERROR && current.errorKind === 'tiles') {
                return state;
            } else {
                if (current.hasFailedTile) return state;
                next = { ...current, hasFailedTile: true };
            }
            next.failureReason = action.reason
                || (isSourceNotFound(action.statusCode)
                    ? LAYER_ERROR_REASONS.SOURCE_NOT_FOUND
                    : LAYER_ERROR_REASONS.NETWORK);
            Object.assign(next, resolveEntryStatus(next));
            break;
        }
        default:
            return state;
    }

    return commit(state, action.layerId, next);
}

// Reads the fields we need from a MapLibre error event. A tile error carries `tile`; a TileJSON
// failure does not. HTTP status is usually on `error.status`.
export function classifyMapError(event) {
    const error = (event && event.error) || {};
    const rawStatus = error.status !== undefined ? error.status : error.statusCode;
    const numericStatus = rawStatus === null || rawStatus === undefined || rawStatus === '' ? NaN : Number(rawStatus);
    const statusCode = Number.isFinite(numericStatus) ? numericStatus : null;
    const isTileError = Boolean(event && event.tile);
    const isOutOfCoverage = isTileError && statusCode === 404;
    let reason = LAYER_ERROR_REASONS.NETWORK;
    if (!isTileError && isSourceNotFound(statusCode)) {
        reason = LAYER_ERROR_REASONS.SOURCE_NOT_FOUND;
    } else if (isTileError && !isOutOfCoverage && (statusCode === 401 || statusCode === 403)) {
        reason = LAYER_ERROR_REASONS.SOURCE_NOT_FOUND;
    }
    return { isTileError, statusCode, isOutOfCoverage, reason };
}

export function isValidBounds(bounds) {
    if (!Array.isArray(bounds) || bounds.length !== 4) return false;
    if (!bounds.every(value => typeof value === 'number' && Number.isFinite(value))) return false;
    const [west, south, east, north] = bounds;
    if (west < -180 || east > 180 || south < -90 || north > 90) return false;
    return west < east && south < north;
}

// Local catalog bounds win when available; otherwise fall back to the TileJSON bounds MapLibre
// puts on the loaded source.
export function getLayerBounds(layer, source) {
    if (layer && isValidBounds(layer.bounds)) return layer.bounds;
    if (source && isValidBounds(source.bounds)) return source.bounds;
    return null;
}

export function statusAnnouncement(displayName, status, reason) {
    if (status === LAYER_STATUS.ERROR) {
        return `${displayName}: ${getLayerErrorMessage(reason)}`;
    }
    const label = LAYER_STATUS_LABELS[status];
    return label && status !== LAYER_STATUS.OFF ? `${displayName}: ${label}.` : '';
}
