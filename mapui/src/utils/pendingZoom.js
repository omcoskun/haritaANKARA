// Pure helpers for the at-most-one pending camera request per layer.
export function requestPendingZoom(pending, layerId, { stayIfInView = false } = {}) {
    return {
        ...(pending || {}),
        [layerId]: { stayIfInView: Boolean(stayIfInView) }
    };
}

export function cancelPendingZoom(pending, layerId) {
    if (!pending || !pending[layerId]) return pending || {};
    const next = { ...pending };
    delete next[layerId];
    return next;
}

export function cancelAllPendingZooms(pending) {
    if (!pending || Object.keys(pending).length === 0) return pending || {};
    return {};
}

export function takePendingZoom(pending, layerId) {
    if (!pending || !pending[layerId]) return { pending: pending || {}, request: null };
    const request = pending[layerId];
    return { pending: cancelPendingZoom(pending, layerId), request };
}
