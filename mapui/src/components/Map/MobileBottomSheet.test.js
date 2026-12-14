import { describe, expect, test } from 'vitest';
import {
    computeReleaseVelocity,
    lockGestureAxis,
    prefersReducedMotion,
    resolveSheetSnap,
    resistedHeight,
    rubberBand,
    sheetDragHeight,
    sheetEase,
    sheetHeights,
    sheetSettleDuration,
    sheetSnapStops,
    stepSheetState,
    SHEET_FAST_FLING_VELOCITY,
    SHEET_SETTLE_FLING_MS,
    SHEET_SETTLE_LONG_MS,
    SHEET_SETTLE_NORMAL_MS,
    SHEET_VELOCITY_WINDOW_MS
} from '../../utils/viewport';

const HEIGHTS = sheetHeights({ viewportHeight: 844, hasActiveLayer: false });
// collapsed 64, half 380, full 675

describe('sheet drag physics', () => {
    test('rubber band approaches the 20 px overdrag limit with resistance', () => {
        expect(rubberBand(0)).toBe(0);
        expect(rubberBand(60)).toBeCloseTo(20 * (1 - Math.exp(-1)), 6);
        expect(rubberBand(-60)).toBeCloseTo(-20 * (1 - Math.exp(-1)), 6);
        expect(rubberBand(100000)).toBeLessThanOrEqual(20);
        expect(rubberBand(100000)).toBeGreaterThan(19.99);
        expect(Math.abs(rubberBand(-100000))).toBeLessThanOrEqual(20);
    });

    test('drag height follows the finger inside the range and resists outside', () => {
        expect(sheetDragHeight({ startHeight: 380, deltaY: -100, heights: HEIGHTS })).toBe(480);
        expect(sheetDragHeight({ startHeight: 380, deltaY: 100, heights: HEIGHTS })).toBe(280);
        // Pulling down from collapsed is resisted below the minimum.
        const pulledDown = sheetDragHeight({ startHeight: 64, deltaY: 100, heights: HEIGHTS });
        expect(pulledDown).toBeGreaterThan(44);
        expect(pulledDown).toBeLessThan(64);
        // Pulling up past full is resisted above the maximum.
        const overdrag = sheetDragHeight({ startHeight: 675, deltaY: -600, heights: HEIGHTS });
        expect(overdrag).toBeGreaterThan(675);
        expect(overdrag).toBeLessThanOrEqual(695);
    });

    test('resistedHeight leaves in-range values untouched', () => {
        expect(resistedHeight(380, 64, 675)).toBe(380);
        expect(resistedHeight(-Infinity, 64, 675)).toBe(64);
    });
});

describe('sheet velocity sampling', () => {
    test('uses the oldest and latest samples inside the 80 ms window', () => {
        const samples = [
            { y: 500, time: 0 },
            { y: 470, time: 40 },
            { y: 430, time: 80 },
            { y: 420, time: 120 }
        ];
        // At 120 ms, the window is 40..120: (420 - 470) / 80 = -0.625 px/ms.
        expect(computeReleaseVelocity(samples, 120)).toBeCloseTo(-0.625, 6);
        expect(SHEET_VELOCITY_WINDOW_MS).toBe(80);
    });

    test('discards samples older than the window and treats stationary releases as zero', () => {
        const samples = [
            { y: 100, time: 0 },
            { y: 200, time: 200 },
            { y: 200, time: 210 }
        ];
        // Only one sample remains inside 130..210.
        expect(computeReleaseVelocity(samples, 210)).toBe(0);
        // Released after holding still for more than 80 ms.
        expect(computeReleaseVelocity([
            { y: 100, time: 0 },
            { y: 260, time: 50 }
        ], 131)).toBe(0);
        expect(computeReleaseVelocity([], 100)).toBe(0);
        expect(computeReleaseVelocity([{ y: 10, time: 0 }], 10)).toBe(0);
    });

    test('positive velocity means downward movement', () => {
        const samples = [
            { y: 100, time: 0 },
            { y: 180, time: 80 }
        ];
        expect(computeReleaseVelocity(samples, 80)).toBe(1);
    });
});

describe('gesture direction locking', () => {
    test('waits for the 6 px tap tolerance', () => {
        expect(lockGestureAxis(3, 4)).toBeNull();
        expect(lockGestureAxis(0, 5.9)).toBeNull();
        expect(lockGestureAxis(0, 6)).toBe('vertical');
    });

    test('requires the 1.2 vertical dominance ratio', () => {
        expect(lockGestureAxis(10, 12)).toBe('vertical');
        expect(lockGestureAxis(10, 11)).toBe('horizontal');
        expect(lockGestureAxis(20, 4)).toBe('horizontal');
        expect(lockGestureAxis(4, -20)).toBe('vertical');
    });
});

describe('sheet release snapping', () => {
    test('slow releases choose the nearest projected snap and retain the current one on ties', () => {
        expect(resolveSheetSnap({
            state: 'collapsed', currentHeight: 222, velocityY: 0, heights: HEIGHTS
        })).toBe('collapsed');
        expect(resolveSheetSnap({
            state: 'collapsed', currentHeight: 223, velocityY: 0, heights: HEIGHTS
        })).toBe('half');
        expect(resolveSheetSnap({
            state: 'half', currentHeight: 527, velocityY: 0, heights: HEIGHTS
        })).toBe('half');
        expect(resolveSheetSnap({
            state: 'half', currentHeight: 528, velocityY: 0, heights: HEIGHTS
        })).toBe('full');
    });

    test('uses currentHeight including rubber-band overdrag', () => {
        // A released sheet overdragged above full still settles to full.
        expect(resolveSheetSnap({
            state: 'full', currentHeight: 690, velocityY: 0, heights: HEIGHTS
        })).toBe('full');
        expect(resolveSheetSnap({
            state: 'full', currentHeight: 45, velocityY: 0, heights: HEIGHTS
        })).toBe('collapsed');
    });

    test('a fling advances at least one snap and fast flings may skip the middle', () => {
        expect(resolveSheetSnap({
            state: 'collapsed', currentHeight: 64, velocityY: -0.6, heights: HEIGHTS
        })).toBe('half');
        expect(resolveSheetSnap({
            state: 'half', currentHeight: 380, velocityY: 0.6, heights: HEIGHTS
        })).toBe('collapsed');
        expect(resolveSheetSnap({
            state: 'collapsed', currentHeight: 64, velocityY: -1.3, heights: HEIGHTS
        })).toBe('half');
        // 320 + 1.3 * 160 = 528 passes the half/full midpoint (527.5).
        expect(resolveSheetSnap({
            state: 'collapsed', currentHeight: 320, velocityY: -1.3, heights: HEIGHTS
        })).toBe('full');
        expect(resolveSheetSnap({
            state: 'collapsed', currentHeight: 200, velocityY: -1.3, heights: HEIGHTS
        })).toBe('half');
        // 400 - 1.3 * 160 = 192 passes the collapsed/half midpoint (222).
        expect(resolveSheetSnap({
            state: 'full', currentHeight: 400, velocityY: 1.3, heights: HEIGHTS
        })).toBe('collapsed');
        expect(SHEET_FAST_FLING_VELOCITY).toBe(1.25);
    });

    test('a fling at an edge cannot leave the available stops', () => {
        expect(resolveSheetSnap({
            state: 'collapsed', currentHeight: 64, velocityY: 2, heights: HEIGHTS
        })).toBe('collapsed');
        expect(resolveSheetSnap({
            state: 'full', currentHeight: 675, velocityY: -2, heights: HEIGHTS
        })).toBe('full');
    });

    test('a canceled gesture returns to its committed snap', () => {
        expect(resolveSheetSnap({
            state: 'half', currentHeight: 500, velocityY: 0, heights: HEIGHTS
        })).toBe('half');
    });
});

describe('sheet keyboard stops and settlement motion', () => {
    test('lists the available stops, dropping half when missing', () => {
        expect(sheetSnapStops(HEIGHTS)).toEqual(['collapsed', 'half', 'full']);
        const noHalf = sheetHeights({ viewportHeight: 200, hasActiveLayer: false });
        expect(sheetSnapStops(noHalf)).toEqual(['collapsed', 'full']);
        expect(stepSheetState('collapsed', 1, HEIGHTS)).toBe('half');
        expect(stepSheetState('half', 1, HEIGHTS)).toBe('full');
        expect(stepSheetState('full', 1, HEIGHTS)).toBe('full');
        expect(stepSheetState('half', -1, HEIGHTS)).toBe('collapsed');
        expect(stepSheetState('collapsed', -1, HEIGHTS)).toBe('collapsed');
        expect(stepSheetState('collapsed', 1, noHalf)).toBe('full');
        expect(stepSheetState('full', -1, noHalf)).toBe('collapsed');
    });

    test('settlement durations follow the motion specification', () => {
        expect(sheetSettleDuration({ distance: 0, heights: HEIGHTS })).toBe(0);
        expect(sheetSettleDuration({ distance: 100, heights: HEIGHTS })).toBe(SHEET_SETTLE_NORMAL_MS);
        expect(sheetSettleDuration({ distance: 400, heights: HEIGHTS })).toBe(SHEET_SETTLE_LONG_MS);
        expect(sheetSettleDuration({
            distance: 100, flingVelocity: -0.8, heights: HEIGHTS
        })).toBe(SHEET_SETTLE_FLING_MS);
    });

    test('sheet easing is monotonic with exact endpoints', () => {
        expect(sheetEase(0)).toBe(0);
        expect(sheetEase(1)).toBe(1);
        let previous = 0;
        for (let i = 1; i <= 20; i += 1) {
            const value = sheetEase(i / 20);
            expect(value).toBeGreaterThanOrEqual(previous);
            previous = value;
        }
    });

    test('prefersReducedMotion reads the media query safely', () => {
        expect(prefersReducedMotion({ matchMedia: () => ({ matches: true }) })).toBe(true);
        expect(prefersReducedMotion({ matchMedia: () => ({ matches: false }) })).toBe(false);
        expect(prefersReducedMotion({})).toBe(false);
        expect(prefersReducedMotion({ matchMedia: () => { throw new Error('x'); } })).toBe(false);
    });
});
