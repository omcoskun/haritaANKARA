import { describe, expect, test } from 'vitest';
import {
    cancelAllPendingZooms,
    cancelPendingZoom,
    requestPendingZoom,
    takePendingZoom
} from './pendingZoom';

describe('pending zoom helpers', () => {
    test('keeps at most one request per layer and overwrites it on a new request', () => {
        let pending = {};
        pending = requestPendingZoom(pending, 'a', { stayIfInView: true });
        pending = requestPendingZoom(pending, 'b', { stayIfInView: false });
        pending = requestPendingZoom(pending, 'a', { stayIfInView: false });
        expect(Object.keys(pending).sort()).toEqual(['a', 'b']);
        expect(pending.a).toEqual({ stayIfInView: false });
        expect(pending.b).toEqual({ stayIfInView: false });
    });

    test('cancels only the requested layer', () => {
        let pending = requestPendingZoom({}, 'a');
        pending = requestPendingZoom(pending, 'b');
        const next = cancelPendingZoom(pending, 'a');
        expect(next).toEqual({ b: { stayIfInView: false } });
        expect(cancelPendingZoom(next, 'missing')).toBe(next);
    });

    test('cancels all pending requests on unmount', () => {
        let pending = requestPendingZoom({}, 'a');
        pending = requestPendingZoom(pending, 'b');
        expect(cancelAllPendingZooms(pending)).toEqual({});
        expect(cancelAllPendingZooms({})).toEqual({});
    });

    test('take removes and returns the request', () => {
        const pending = requestPendingZoom({}, 'a', { stayIfInView: true });
        const taken = takePendingZoom(pending, 'a');
        expect(taken.request).toEqual({ stayIfInView: true });
        expect(taken.pending).toEqual({});
        expect(takePendingZoom(taken.pending, 'a').request).toBeNull();
    });
});
