import { describe, expect, test } from 'vitest';
import {
    classifyMapError,
    createLayerStatuses,
    getLayerBounds,
    getLayerErrorReason,
    getLayerErrorMessage,
    getLayerStatus,
    isValidBounds,
    LAYER_ERROR_MESSAGE,
    LAYER_ERROR_REASONS,
    LAYER_SOURCE_NOT_FOUND_MESSAGE,
    LAYER_STATUS,
    LAYER_STATUS_LABELS,
    opacityOnEnable,
    reduceLayerStatus,
    statusAnnouncement,
    UNKNOWN_BOUNDS_TOOLTIP
} from './layerService';

const layerId = 'layer-1';
const makeState = () => createLayerStatuses([{ id: layerId }]);
const apply = (state, ...actions) => actions.reduce(reduceLayerStatus, state);
const statusOf = state => getLayerStatus(state, layerId);
const fail = (statusCode = 503) => ({ type: 'error', layerId, isTileError: true, statusCode });
const load = () => ({ type: 'tileLoaded', layerId });
const complete = (inBounds = true) => ({ type: 'sourceLoaded', layerId, inBounds });
const outOfCoverage = () => ({ type: 'error', layerId, isTileError: true, statusCode: 404, isOutOfCoverage: true });

describe('opacityOnEnable', () => {
    test('restores a layer re-enabled at 0% to 100%', () => {
        expect(opacityOnEnable(0)).toBe(100);
    });

    test('keeps a positive previous opacity', () => {
        expect(opacityOnEnable(60)).toBe(60);
        expect(opacityOnEnable(100)).toBe(100);
    });

    test('defaults to 100% when there is no previous value', () => {
        expect(opacityOnEnable(undefined)).toBe(100);
        expect(opacityOnEnable(null)).toBe(100);
        expect(opacityOnEnable(-10)).toBe(100);
    });
});

describe('layer status reducer', () => {
    test('starts every layer as off', () => {
        const state = makeState();
        expect(statusOf(state)).toBe(LAYER_STATUS.OFF);
        expect(Object.values(LAYER_STATUS_LABELS)).toEqual([
            'Kapalı', 'Yükleniyor', 'Aktif', 'Kısmen yüklenmiş', 'Yüklenemedi'
        ]);
    });

    test('moves off -> loading -> active and back to off', () => {
        let state = apply(makeState(), { type: 'enable', layerId });
        expect(statusOf(state)).toBe(LAYER_STATUS.LOADING);

        state = apply(state, complete());
        expect(statusOf(state)).toBe(LAYER_STATUS.ACTIVE);

        state = apply(state, { type: 'disable', layerId });
        expect(statusOf(state)).toBe(LAYER_STATUS.OFF);
    });

    test('no-op events return the same state object', () => {
        const state = apply(makeState(), { type: 'enable', layerId }, load(), complete());
        expect(apply(state, complete())).toBe(state);
        expect(apply(state, load())).toBe(state);
    });

    test('failure then success and success then failure both resolve to partial', () => {
        const failuresFirst = apply(makeState(),
            { type: 'enable', layerId },
            fail(), load(), complete()
        );
        expect(statusOf(failuresFirst)).toBe(LAYER_STATUS.PARTIAL);

        const successesFirst = apply(makeState(),
            { type: 'enable', layerId },
            load(), fail(), complete()
        );
        expect(statusOf(successesFirst)).toBe(LAYER_STATUS.PARTIAL);
    });

    test('interleaved successes and failures resolve to partial regardless of order', () => {
        const state = apply(makeState(),
            { type: 'enable', layerId },
            load(), fail(), fail(), load(), complete()
        );
        expect(statusOf(state)).toBe(LAYER_STATUS.PARTIAL);
    });

    test('an error-only cycle becomes error and does not stay loading', () => {
        const state = apply(makeState(),
            { type: 'enable', layerId },
            fail(503), fail(500), complete()
        );
        expect(statusOf(state)).toBe(LAYER_STATUS.ERROR);
        expect(getLayerErrorReason(state, layerId)).toBe(LAYER_ERROR_REASONS.NETWORK);
    });

    test('complete arriving before a tile failure still resolves to error when no tile loaded', () => {
        const state = apply(makeState(),
            { type: 'enable', layerId },
            complete(), fail(503)
        );
        expect(statusOf(state)).toBe(LAYER_STATUS.ERROR);
    });

    test('a TileJSON/source error is error and stays until retry', () => {
        let state = apply(makeState(), { type: 'enable', layerId });
        state = apply(state, { type: 'error', layerId, isTileError: false, statusCode: 404, reason: LAYER_ERROR_REASONS.SOURCE_NOT_FOUND });
        expect(statusOf(state)).toBe(LAYER_STATUS.ERROR);
        expect(getLayerErrorReason(state, layerId)).toBe(LAYER_ERROR_REASONS.SOURCE_NOT_FOUND);

        state = apply(state, complete(), load());
        expect(statusOf(state)).toBe(LAYER_STATUS.ERROR);

        state = apply(state, { type: 'retry', layerId });
        expect(statusOf(state)).toBe(LAYER_STATUS.LOADING);
    });

    test('expected out-of-coverage 404 tiles stay ACTIVE and only increment a silent counter', () => {
        let state = apply(makeState(),
            { type: 'enable', layerId },
            load(), complete()
        );
        expect(statusOf(state)).toBe(LAYER_STATUS.ACTIVE);
        const before = state[layerId].outOfCoverageTiles;
        state = apply(state, outOfCoverage(), outOfCoverage());
        expect(statusOf(state)).toBe(LAYER_STATUS.ACTIVE);
        expect(state[layerId].outOfCoverageTiles).toBe(before + 2);
    });

    test('all-404 source is error when the view is inside known bounds or bounds are unknown', () => {
        const unknownBounds = apply(makeState(),
            { type: 'enable', layerId },
            outOfCoverage(), outOfCoverage(), complete(true)
        );
        expect(statusOf(unknownBounds)).toBe(LAYER_STATUS.ERROR);
        expect(getLayerErrorReason(unknownBounds, layerId)).toBe(LAYER_ERROR_REASONS.SOURCE_NOT_FOUND);

        const insideBounds = apply(makeState(),
            { type: 'enable', layerId },
            outOfCoverage(), complete(true)
        );
        expect(statusOf(insideBounds)).toBe(LAYER_STATUS.ERROR);
    });

    test('all-404 outside known bounds is not an error', () => {
        const state = apply(makeState(),
            { type: 'enable', layerId },
            outOfCoverage(), complete(false)
        );
        expect(statusOf(state)).toBe(LAYER_STATUS.ACTIVE);
    });

    test('recovery: a later successful tile cycle clears PARTIAL', () => {
        let state = apply(makeState(),
            { type: 'enable', layerId },
            load(), fail(), complete()
        );
        expect(statusOf(state)).toBe(LAYER_STATUS.PARTIAL);

        state = apply(state, load());
        expect(statusOf(state)).toBe(LAYER_STATUS.ACTIVE);
        state = apply(state, complete());
        expect(statusOf(state)).toBe(LAYER_STATUS.ACTIVE);
    });

    test('recovery: a later successful tile cycle clears tile-level ERROR', () => {
        let state = apply(makeState(),
            { type: 'enable', layerId },
            fail(), complete()
        );
        expect(statusOf(state)).toBe(LAYER_STATUS.ERROR);

        state = apply(state, load());
        expect(statusOf(state)).toBe(LAYER_STATUS.ACTIVE);
        state = apply(state, complete());
        expect(statusOf(state)).toBe(LAYER_STATUS.ACTIVE);
    });

    test('a 404 cycle error also recovers on a later successful cycle', () => {
        let state = apply(makeState(),
            { type: 'enable', layerId },
            outOfCoverage(), complete(true)
        );
        expect(statusOf(state)).toBe(LAYER_STATUS.ERROR);
        state = apply(state, load(), complete());
        expect(statusOf(state)).toBe(LAYER_STATUS.ACTIVE);
    });

    test('retry resets counters and starts loading again', () => {
        let state = apply(makeState(),
            { type: 'enable', layerId },
            fail(), complete()
        );
        state = apply(state, { type: 'retry', layerId });
        expect(state[layerId]).toMatchObject({
            status: LAYER_STATUS.LOADING,
            hasLoadedTile: false,
            hasFailedTile: false,
            outOfCoverageTiles: 0,
            cycleComplete: false
        });
    });

    test('errors on a disabled layer are ignored', () => {
        const state = apply(makeState(), { type: 'error', layerId, isTileError: false });
        expect(statusOf(state)).toBe(LAYER_STATUS.OFF);
    });

    test('addFailed marks the layer as error with a reason', () => {
        let state = apply(makeState(), { type: 'enable', layerId });
        state = apply(state, { type: 'addFailed', layerId, reason: LAYER_ERROR_REASONS.UNSUPPORTED_SOURCE });
        expect(statusOf(state)).toBe(LAYER_STATUS.ERROR);
        expect(getLayerErrorReason(state, layerId)).toBe(LAYER_ERROR_REASONS.UNSUPPORTED_SOURCE);
    });
});

describe('classifyMapError', () => {
    test('distinguishes source failures from tile failures and maps reasons', () => {
        expect(classifyMapError({ sourceId: layerId, error: { status: 404 } })).toEqual({
            isTileError: false,
            statusCode: 404,
            isOutOfCoverage: false,
            reason: LAYER_ERROR_REASONS.SOURCE_NOT_FOUND
        });
        expect(classifyMapError({ sourceId: layerId, error: { status: 401 } }).reason)
            .toBe(LAYER_ERROR_REASONS.SOURCE_NOT_FOUND);
        expect(classifyMapError({ sourceId: layerId, error: { status: 403 } }).reason)
            .toBe(LAYER_ERROR_REASONS.SOURCE_NOT_FOUND);
        expect(classifyMapError({ sourceId: layerId, error: { status: 500 } }).reason)
            .toBe(LAYER_ERROR_REASONS.NETWORK);
        expect(classifyMapError({ sourceId: layerId, tile: {}, error: { status: 404 } })).toEqual({
            isTileError: true,
            statusCode: 404,
            isOutOfCoverage: true,
            reason: LAYER_ERROR_REASONS.NETWORK
        });
        expect(classifyMapError({ error: {} }).reason).toBe(LAYER_ERROR_REASONS.NETWORK);
    });
});

describe('bounds and messages', () => {
    test('validates bounds arrays including longitude and latitude ranges', () => {
        expect(isValidBounds([32.3, 39.45, 33.3, 40.45])).toBe(true);
        expect(isValidBounds([33.3, 39.45, 32.3, 40.45])).toBe(false);
        expect(isValidBounds([-181, 39, 33, 40])).toBe(false);
        expect(isValidBounds([32, 39, 181, 40])).toBe(false);
        expect(isValidBounds([32, -91, 33, 40])).toBe(false);
        expect(isValidBounds([32, 39, 33, 91])).toBe(false);
        expect(isValidBounds(null)).toBe(false);
        expect(isValidBounds([1, 2, 3])).toBe(false);
    });

    test('prefers catalog bounds and falls back to TileJSON source bounds', () => {
        const sourceBounds = [32, 39, 33, 40];
        expect(getLayerBounds({ bounds: null }, { bounds: sourceBounds })).toEqual(sourceBounds);
        expect(getLayerBounds({ bounds: [31, 38, 34, 41] }, { bounds: sourceBounds }))
            .toEqual([31, 38, 34, 41]);
        expect(getLayerBounds({ bounds: null }, {})).toBeNull();
    });

    test('produces Turkish messages and error announcements by reason', () => {
        expect(LAYER_ERROR_MESSAGE).toBe('Harita yüklenemedi. İnternet bağlantınızı kontrol edin.');
        expect(LAYER_SOURCE_NOT_FOUND_MESSAGE).toBe('Bu harita şu an sunucuda bulunamadı.');
        expect(getLayerErrorMessage(LAYER_ERROR_REASONS.SOURCE_NOT_FOUND))
            .toBe('Bu harita şu an sunucuda bulunamadı.');
        expect(getLayerErrorMessage(LAYER_ERROR_REASONS.NETWORK))
            .toBe('Harita yüklenemedi. İnternet bağlantınızı kontrol edin.');
        expect(getLayerErrorMessage(LAYER_ERROR_REASONS.ADD_FAILED))
            .toBe('Harita yüklenemedi. İnternet bağlantınızı kontrol edin.');
        expect(statusAnnouncement('1924', 'loading')).toBe('1924: Yükleniyor.');
        expect(statusAnnouncement('1924', 'error', LAYER_ERROR_REASONS.SOURCE_NOT_FOUND))
            .toContain(LAYER_SOURCE_NOT_FOUND_MESSAGE);
        expect(statusAnnouncement('1924', 'error', LAYER_ERROR_REASONS.NETWORK))
            .toContain(LAYER_ERROR_MESSAGE);
        expect(statusAnnouncement('1924', 'off')).toBe('');
        expect(UNKNOWN_BOUNDS_TOOLTIP).toBe('Bu katmanın kapsadığı alan bilinmiyor');
    });
});
