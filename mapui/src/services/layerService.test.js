import { describe, expect, test } from 'vitest';
import {
    classifyMapError,
    createLayerStatuses,
    getLayerBounds,
    getLayerStatus,
    isValidBounds,
    LAYER_ERROR_MESSAGE,
    LAYER_STATUS,
    LAYER_STATUS_LABELS,
    opacityOnEnable,
    reduceLayerStatus,
    statusAnnouncement,
    TILE_FAILURE_THRESHOLD
} from './layerService';

const layerId = 'layer-1';
const makeState = () => createLayerStatuses([{ id: layerId }]);
const apply = (state, ...actions) => actions.reduce(reduceLayerStatus, state);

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
        expect(getLayerStatus(state, layerId)).toBe(LAYER_STATUS.OFF);
        expect(Object.values(LAYER_STATUS_LABELS)).toEqual([
            'Kapalı', 'Yükleniyor', 'Aktif', 'Kısmen yüklenmiş', 'Yüklenemedi'
        ]);
    });

    test('moves off -> loading -> active and back to off', () => {
        let state = apply(makeState(), { type: 'enable', layerId });
        expect(getLayerStatus(state, layerId)).toBe(LAYER_STATUS.LOADING);

        state = apply(state, { type: 'sourceLoaded', layerId });
        expect(getLayerStatus(state, layerId)).toBe(LAYER_STATUS.ACTIVE);

        state = apply(state, { type: 'disable', layerId });
        expect(getLayerStatus(state, layerId)).toBe(LAYER_STATUS.OFF);
    });

    test('a TileJSON/source error marks the layer as error and stays sticky', () => {
        let state = apply(makeState(), { type: 'enable', layerId });
        state = apply(state, { type: 'error', layerId, isTileError: false, statusCode: 404 });
        expect(getLayerStatus(state, layerId)).toBe(LAYER_STATUS.ERROR);

        // Late events must not overwrite the error.
        state = apply(state, { type: 'sourceLoaded', layerId });
        expect(getLayerStatus(state, layerId)).toBe(LAYER_STATUS.ERROR);
    });

    test('a 404 tile outside coverage marks the layer partial, not error', () => {
        let state = apply(makeState(), { type: 'enable', layerId });
        state = apply(state, { type: 'error', layerId, isTileError: true, statusCode: 404 });
        expect(getLayerStatus(state, layerId)).toBe(LAYER_STATUS.PARTIAL);

        state = apply(state, { type: 'sourceLoaded', layerId });
        expect(getLayerStatus(state, layerId)).toBe(LAYER_STATUS.PARTIAL);
    });

    test('repeated tile network failures become error, one alone does not', () => {
        let state = apply(makeState(), { type: 'enable', layerId });
        state = apply(state, { type: 'error', layerId, isTileError: true, statusCode: 503 });
        expect(getLayerStatus(state, layerId)).toBe(LAYER_STATUS.LOADING);

        state = apply(state, { type: 'error', layerId, isTileError: true, statusCode: 503 });
        expect(getLayerStatus(state, layerId)).toBe(LAYER_STATUS.ERROR);
        expect(TILE_FAILURE_THRESHOLD).toBe(2);
    });

    test('a successful tile resets the failure counter', () => {
        let state = apply(makeState(), { type: 'enable', layerId });
        state = apply(state,
            { type: 'error', layerId, isTileError: true, statusCode: 0 },
            { type: 'tileLoaded', layerId },
            { type: 'error', layerId, isTileError: true, statusCode: 0 }
        );
        expect(getLayerStatus(state, layerId)).toBe(LAYER_STATUS.LOADING);
    });

    test('retry resets counters and starts loading again', () => {
        let state = apply(makeState(),
            { type: 'enable', layerId },
            { type: 'error', layerId, isTileError: false, statusCode: 404 }
        );
        expect(getLayerStatus(state, layerId)).toBe(LAYER_STATUS.ERROR);

        state = apply(state, { type: 'retry', layerId });
        expect(state[layerId]).toEqual({
            status: LAYER_STATUS.LOADING,
            consecutiveFailures: 0,
            outOfCoverageErrors: 0
        });
    });

    test('errors on a disabled layer are ignored', () => {
        const state = apply(makeState(), { type: 'error', layerId, isTileError: false });
        expect(getLayerStatus(state, layerId)).toBe(LAYER_STATUS.OFF);
    });

    test('addFailed marks the layer as error', () => {
        let state = apply(makeState(), { type: 'enable', layerId });
        state = apply(state, { type: 'addFailed', layerId });
        expect(getLayerStatus(state, layerId)).toBe(LAYER_STATUS.ERROR);
    });
});

describe('classifyMapError', () => {
    test('distinguishes a source failure from a tile error', () => {
        expect(classifyMapError({ sourceId: layerId, error: { status: 404 } }))
            .toEqual({ isTileError: false, statusCode: 404, isOutOfCoverage: false });
        expect(classifyMapError({ sourceId: layerId, tile: {}, error: { status: 404 } }))
            .toEqual({ isTileError: true, statusCode: 404, isOutOfCoverage: true });
        expect(classifyMapError({ sourceId: layerId, tile: {}, error: { status: 500 } }))
            .toEqual({ isTileError: true, statusCode: 500, isOutOfCoverage: false });
        expect(classifyMapError({ error: {} }))
            .toEqual({ isTileError: false, statusCode: null, isOutOfCoverage: false });
    });
});

describe('bounds and messages', () => {
    test('validates bounds arrays', () => {
        expect(isValidBounds([32.3, 39.45, 33.3, 40.45])).toBe(true);
        expect(isValidBounds([33.3, 39.45, 32.3, 40.45])).toBe(false);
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

    test('produces Turkish status announcements and the exact error message', () => {
        expect(statusAnnouncement('1924', 'loading')).toBe('1924: Yükleniyor.');
        expect(statusAnnouncement('1924', 'error')).toContain(LAYER_ERROR_MESSAGE);
        expect(LAYER_ERROR_MESSAGE).toBe('Harita yüklenemedi. İnternet bağlantınızı kontrol edin.');
        expect(statusAnnouncement('1924', 'off')).toBe('');
    });
});
