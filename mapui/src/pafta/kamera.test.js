import { describe, expect, it } from 'vitest';
import {
    clampPitch,
    isLevel,
    metresBetween,
    normalBearing,
    scaleBar,
    SCALE_MAX_PX,
    bestSheet,
    cameraWanted,
    coverage,
    fitPadding,
    insetsFor,
    intersect,
    isOffscreen,
    needsFit,
    startZoom,
    unionBounds
} from './kamera';

const VIEW = [0, 0, 10, 10];

describe('geometry', () => {
    it('intersects and unites boxes', () => {
        expect(intersect([0, 0, 4, 4], [2, 2, 6, 6])).toEqual([2, 2, 4, 4]);
        expect(intersect([0, 0, 1, 1], [2, 2, 3, 3])).toBeNull();
        expect(unionBounds([[0, 0, 1, 1], null, [2, -1, 3, 3]])).toEqual([0, -1, 3, 3]);
        expect(unionBounds([])).toBeNull();
    });

    it('measures how much of the view one sheet fills and how much of it is seen', () => {
        expect(coverage([[0, 0, 5, 10]], VIEW)).toEqual({ cover: 0.5, shown: 1, box: 0.5 });
        expect(coverage([[5, 0, 15, 10]], VIEW)).toEqual({ cover: 0.5, shown: 0.5, box: 0.5 });
        expect(coverage([[20, 20, 30, 30]], VIEW)).toEqual({ cover: 0, shown: 0, box: 0 });
    });

    it('[R2] counts the ground under a group once, and measures the box around it', () => {
        // Two sheets on the same half: the screen under them is half, not all of it.
        expect(coverage([[0, 0, 5, 10], [0, 0, 5, 10]], VIEW).cover).toBeCloseTo(0.5, 2);
        expect(coverage([[0, 0, 6, 10], [4, 0, 10, 10]], VIEW).cover).toBeCloseTo(1, 2);
        // Two small sheets in opposite corners: little cover, but their box fills most of the view.
        const apart = coverage([[0, 0, 1, 1], [8, 8, 9, 9]], VIEW);
        expect(apart.cover).toBeCloseTo(0.02, 2);
        expect(apart.shown).toBe(1);
        expect(apart.box).toBeCloseTo(0.81, 5);
        const half = coverage([[0, 0, 1, 1], [20, 20, 21, 21]], VIEW);
        expect(half.shown).toBeCloseTo(0.5);
    });

    it('treats no bounds as fully in view', () => {
        expect(coverage([], VIEW)).toEqual({ cover: 1, shown: 1, box: 1 });
        expect(coverage([null], VIEW)).toEqual({ cover: 1, shown: 1, box: 1 });
    });
});

describe('the camera rule', () => {
    it('keeps the camera when the sheet fills enough of the view', () => {
        expect(needsFit({ cover: 0.35, shown: 0.1 })).toBe(false);
        expect(needsFit({ cover: 0.18, shown: 0.85 })).toBe(false);
        expect(needsFit({ cover: 0.17, shown: 1 })).toBe(true);
        expect(needsFit({ cover: 0.3, shown: 0.5 })).toBe(true);
    });

    it('[R2] keeps the camera on a group that is in sight and whose box fills enough', () => {
        expect(needsFit({ cover: 0.02, shown: 1, box: 0.81 })).toBe(false);
        expect(needsFit({ cover: 0.02, shown: 1, box: 0.1 })).toBe(true);
        expect(needsFit({ cover: 0.3, shown: 0.5, box: 0.9 })).toBe(true);
    });

    it('fits per mode', () => {
        const far = { cover: 0, shown: 0 };
        const half = { cover: 0.1, shown: 0.3 };
        expect(cameraWanted('always', { cover: 1, shown: 1 })).toBe(true);
        expect(cameraWanted('auto', half)).toBe(true);
        expect(cameraWanted('rescue', half)).toBe(false);
        expect(cameraWanted('rescue', far)).toBe(true);
        expect(cameraWanted('never', far)).toBe(false);
    });

    it('raises the off-screen notice only when the sheet has really slipped away', () => {
        expect(isOffscreen({ cover: 0.005, shown: 0.2 })).toBe(true);
        expect(isOffscreen({ cover: 0.005, shown: 0.3 })).toBe(false);
        expect(isOffscreen({ cover: 0.02, shown: 0 })).toBe(false);
    });
});

describe('fitPadding', () => {
    it('uses the wide margins on a large stage and the narrow ones on a small stage', () => {
        expect(fitPadding({ width: 1440, height: 760 })).toEqual({ top: 72, right: 72, bottom: 64, left: 72 });
        expect(fitPadding({ width: 390, height: 700 })).toEqual({ top: 68, right: 16, bottom: 48, left: 16 });
        expect(fitPadding({ width: 844, height: 300 })).toEqual({ top: 68, right: 16, bottom: 48, left: 16 });
    });

    it('adds the insets of open cards', () => {
        expect(fitPadding({ width: 1440, height: 760 }, { right: 360 })).toEqual({ top: 72, right: 432, bottom: 64, left: 72 });
    });

    it('never asks for more padding than there is map', () => {
        const pad = fitPadding({ width: 390, height: 300 }, { bottom: 200 });
        expect(pad.top).toBe(8);
        expect(pad.bottom).toBe(208);
    });

    it('starts one step further out on a narrow stage', () => {
        expect(startZoom(390, 12.4)).toBeCloseTo(11.4);
        expect(startZoom(1440, 12.4)).toBe(12.4);
    });
});

describe('insetsFor', () => {
    const stage = { left: 0, top: 0, right: 1000, bottom: 800, width: 1000, height: 800 };

    it('hides the bottom under a wide box', () => {
        expect(insetsFor(stage, { left: 0, right: 1000, top: 500, bottom: 800, width: 1000 })).toEqual({ top: 0, right: 0, bottom: 300, left: 0 });
    });

    it('hides the side a narrow box is docked to', () => {
        expect(insetsFor(stage, { left: 16, right: 376, top: 400, bottom: 780, width: 360 })).toEqual({ top: 0, right: 0, bottom: 0, left: 376 });
        expect(insetsFor(stage, { left: 624, right: 984, top: 400, bottom: 780, width: 360 })).toEqual({ top: 0, right: 376, bottom: 0, left: 0 });
    });

    it('hides nothing without a box', () => {
        expect(insetsFor(stage, null)).toEqual({ top: 0, right: 0, bottom: 0, left: 0 });
    });
});

describe('bestSheet', () => {
    const a = { id: 'a', bounds: [0, 0, 2, 2] };
    const b = { id: 'b', bounds: [0, 0, 8, 8] };
    const far = { id: 'far', bounds: [50, 50, 51, 51] };
    const farther = { id: 'farther', bounds: [80, 80, 81, 81] };

    it('takes the sheet that fills most of the view', () => {
        expect(bestSheet([a, b], VIEW, [5, 5]).id).toBe('b');
    });

    it('takes the nearest when none is in view', () => {
        expect(bestSheet([farther, far], VIEW, [5, 5]).id).toBe('far');
    });

    it('prefers any sheet in view over one out of it', () => {
        expect(bestSheet([far, a], VIEW, [5, 5]).id).toBe('a');
    });

    it('returns null for no sheets', () => {
        expect(bestSheet([], VIEW, [5, 5])).toBeNull();
    });
});

describe('turn and tilt', () => {
    it('holds the tilt between flat and the limit', () => {
        expect(clampPitch(30)).toBe(30);
        expect(clampPitch(-5)).toBe(0);
        expect(clampPitch(85)).toBe(60);
        expect(clampPitch(undefined)).toBe(0);
        expect(clampPitch(NaN)).toBe(0);
    });

    it('turns any bearing into degrees from north', () => {
        expect(normalBearing(10)).toBe(10);
        expect(normalBearing(370)).toBe(10);
        expect(normalBearing(-190)).toBe(170);
        expect(normalBearing(180)).toBe(180);
        expect(normalBearing(-180)).toBe(180);
        expect(normalBearing(null)).toBe(0);
    });

    it('counts a hair of turn or tilt as level', () => {
        expect(isLevel(0, 0)).toBe(true);
        expect(isLevel(0.4, 0.4)).toBe(true);
        expect(isLevel(359.7, 0)).toBe(true);
        expect(isLevel(2, 0)).toBe(false);
        expect(isLevel(0, 1)).toBe(false);
    });
});

describe('scale bar', () => {
    it('picks the longest round length that fits and sizes the bar to it', () => {
        // 96 px at 10 m/px is 960 m: 500 m fits, 1 km does not.
        expect(scaleBar(10, 96)).toEqual({ width: 50, label: '500 m' });
        // 96 px at 40 m/px is 3840 m: 3 km.
        expect(scaleBar(40, 96)).toEqual({ width: 75, label: '3 km' });
        expect(scaleBar(1, 96)).toEqual({ width: 50, label: '50 m' });
        expect(scaleBar(0.25, 96)).toEqual({ width: 80, label: '20 m' });
        expect(scaleBar(250, 96)).toEqual({ width: 80, label: '20 km' });
    });

    it('never draws wider than the limit, nor narrower than a fifth of it', () => {
        for (let m = 0.05; m < 5000; m *= 1.37) {
            const bar = scaleBar(m);
            expect(bar.width).toBeLessThanOrEqual(SCALE_MAX_PX);
            expect(bar.width).toBeGreaterThanOrEqual(SCALE_MAX_PX / 5 - 1);
        }
    });

    it('shows nothing for a map without a size', () => {
        expect(scaleBar(null)).toBeNull();
        expect(scaleBar(0)).toBeNull();
        expect(scaleBar(NaN)).toBeNull();
        expect(scaleBar(10, 0)).toBeNull();
    });

    it('measures great-circle distance in metres', () => {
        // One degree of longitude on the equator.
        expect(metresBetween({ lng: 0, lat: 0 }, { lng: 1, lat: 0 })).toBeCloseTo(111195, -1);
        // Shorter at Ankara's latitude.
        const ankara = metresBetween({ lng: 32, lat: 39.93 }, { lng: 33, lat: 39.93 });
        expect(ankara).toBeCloseTo(111195 * Math.cos(39.93 * Math.PI / 180), -2);
    });
});
