import { describe, expect, test } from 'vitest';
import {
    DEFAULT_HEADER_HEIGHT,
    isMobileViewport,
    isSheetViewport,
    MOBILE_BREAKPOINT,
    nextSheetState,
    normalizeSheetState,
    readViewport,
    resolveSheetSnap,
    sheetHeights,
    sheetMapPadding,
    sheetVisibleHeight,
    subscribeViewport
} from './viewport';

const HEIGHTS = sheetHeights(800, DEFAULT_HEADER_HEIGHT);

function fakeWindow({ width = 390, height = 844, visual = null } = {}) {
    const listeners = {};
    const win = {
        innerWidth: width,
        innerHeight: height,
        visualViewport: visual,
        addEventListener: (type, handler) => { (listeners[type] = listeners[type] || []).push(handler); },
        removeEventListener: (type, handler) => {
            listeners[type] = (listeners[type] || []).filter(item => item !== handler);
        },
        emit: (type) => {
            (listeners[type] || []).forEach(handler => handler());
            if (visual && visual.listeners && visual.listeners[type]) {
                visual.listeners[type].forEach(handler => handler());
            }
        },
        listenerCount: () => Object.values(listeners).reduce((sum, items) => sum + items.length, 0)
    };
    return win;
}

describe('viewport breakpoints', () => {
    test('phones and narrow tablets use the sheet, wider screens keep the side panel', () => {
        expect(MOBILE_BREAKPOINT).toBe(768);
        expect(isMobileViewport(375)).toBe(true);
        expect(isMobileViewport(767)).toBe(true);
        expect(isMobileViewport(768)).toBe(false);
        expect(isMobileViewport(1024)).toBe(false);
        expect(isMobileViewport(undefined)).toBe(true);
    });

    test('portrait tablets below 1024 use the sheet, landscape tablets keep the panel', () => {
        expect(isSheetViewport(320, 568)).toBe(true);
        expect(isSheetViewport(768, 1024)).toBe(true);
        expect(isSheetViewport(820, 1180)).toBe(true);
        expect(isSheetViewport(1024, 768)).toBe(false);
        expect(isSheetViewport(1024, 1024)).toBe(false);
        expect(isSheetViewport(768, 600)).toBe(false);
        expect(isSheetViewport(1440, 900)).toBe(false);
        expect(readViewport(fakeWindow({ width: 768, height: 1024 }))).toEqual({
            width: 768, height: 1024, isMobile: true
        });
        expect(readViewport(fakeWindow({ width: 1024, height: 768 }))).toEqual({
            width: 1024, height: 768, isMobile: false
        });
    });

    test('reads the visual viewport when the browser has one', () => {
        expect(readViewport(fakeWindow({ width: 390, height: 844 }))).toEqual({
            width: 390, height: 844, isMobile: true
        });
        // The address bar is showing: the visible height is smaller than innerHeight.
        expect(readViewport(fakeWindow({
            width: 390,
            height: 844,
            visual: { width: 390, height: 740 }
        }))).toEqual({ width: 390, height: 740, isMobile: true });
        expect(readViewport(null)).toEqual({ width: 0, height: 0, isMobile: false });
    });
});

describe('subscribeViewport', () => {
    test('reports size changes and stops after unsubscribing', () => {
        const win = fakeWindow({ width: 390, height: 844 });
        const seen = [];
        const stop = subscribeViewport(win, viewport => seen.push(viewport));

        win.emit('resize');
        expect(seen).toEqual([]);

        win.innerHeight = 900;
        win.emit('resize');
        expect(seen).toEqual([{ width: 390, height: 900, isMobile: true }]);

        // Rotation: both width and height change.
        win.innerWidth = 844;
        win.innerHeight = 390;
        win.emit('orientationchange');
        expect(seen[1]).toEqual({ width: 844, height: 390, isMobile: false });

        stop();
        expect(win.listenerCount()).toBe(0);
    });

    test('follows visualViewport resizes when available', () => {
        const visual = { width: 390, height: 740, listeners: {} };
        visual.addEventListener = (type, handler) => {
            (visual.listeners[type] = visual.listeners[type] || []).push(handler);
        };
        visual.removeEventListener = () => {};
        const win = fakeWindow({ width: 390, height: 844, visual });
        const seen = [];
        subscribeViewport(win, viewport => seen.push(viewport));

        visual.height = 620;
        win.emit('resize');
        expect(seen).toEqual([{ width: 390, height: 620, isMobile: true }]);
    });
});

describe('sheet geometry', () => {
    test('collapses to the header and opens to 45% and 88% of the visible height', () => {
        expect(HEIGHTS).toEqual({ collapsed: DEFAULT_HEADER_HEIGHT, half: 360, full: 704 });
        expect(sheetVisibleHeight('collapsed', HEIGHTS)).toBe(DEFAULT_HEADER_HEIGHT);
        expect(sheetVisibleHeight('half', HEIGHTS)).toBe(360);
        expect(sheetVisibleHeight('full', HEIGHTS)).toBe(704);
        // Unknown states fall back to the smallest sheet instead of covering the map.
        expect(normalizeSheetState('weird')).toBe('collapsed');
        expect(sheetVisibleHeight('weird', HEIGHTS)).toBe(DEFAULT_HEADER_HEIGHT);
    });

    test('keeps half and full above the header on a short landscape screen', () => {
        const heights = sheetHeights(390, 172);
        expect(heights.collapsed).toBe(172);
        expect(heights.half).toBe(176);
        // Short screens keep a top strip for the search bar and credits: 390 - 110 = 280.
        expect(heights.full).toBe(280);
    });

    test('short phones keep room at the top in the full sheet state', () => {
        const heights = sheetHeights(568, 131);
        expect(heights.full).toBe(458);
        expect(568 - heights.full).toBe(110);
        // Tall screens keep the 88% full sheet.
        expect(sheetHeights(800, DEFAULT_HEADER_HEIGHT).full).toBe(704);
    });

    test('never returns a negative height without a viewport', () => {
        // Without a measured viewport the sheet only ever shows its header.
        expect(sheetHeights(0, 0)).toEqual({
            collapsed: DEFAULT_HEADER_HEIGHT,
            half: DEFAULT_HEADER_HEIGHT,
            full: DEFAULT_HEADER_HEIGHT
        });
        expect(sheetVisibleHeight('half', null)).toBe(0);
    });

    test('caps the map padding so a full sheet still leaves a visible map', () => {
        expect(sheetMapPadding(156, 800)).toBe(156);
        expect(sheetMapPadding(360, 800)).toBe(360);
        expect(sheetMapPadding(704, 800)).toBe(400);
        expect(sheetMapPadding(-10, 800)).toBe(0);
        expect(sheetMapPadding(100, 0)).toBe(100);
    });
});

describe('sheet snapping', () => {
    test('stays put when the finger did not move', () => {
        expect(resolveSheetSnap({ state: 'collapsed', heights: HEIGHTS })).toBe('collapsed');
        expect(resolveSheetSnap({ state: 'full', deltaY: 0, velocityY: 0, heights: HEIGHTS })).toBe('full');
    });

    test('snaps by where the finger let go', () => {
        // Up 300px from the header lands near half (360).
        expect(resolveSheetSnap({ state: 'collapsed', deltaY: -300, heights: HEIGHTS })).toBe('half');
        // Up almost the whole screen lands on full.
        expect(resolveSheetSnap({ state: 'collapsed', deltaY: -620, heights: HEIGHTS })).toBe('full');
        // Down 200px from half is closer to collapsed than to half.
        expect(resolveSheetSnap({ state: 'half', deltaY: 200, heights: HEIGHTS })).toBe('collapsed');
        // A small move from full keeps it open.
        expect(resolveSheetSnap({ state: 'full', deltaY: 100, heights: HEIGHTS })).toBe('full');
        expect(resolveSheetSnap({ state: 'half', deltaY: -40, heights: HEIGHTS })).toBe('half');
    });

    test('a flick closes or opens at least one state even after a short move', () => {
        // Flick downwards (positive velocity): half closes.
        expect(resolveSheetSnap({ state: 'half', deltaY: 10, velocityY: 0.8, heights: HEIGHTS })).toBe('collapsed');
        expect(resolveSheetSnap({ state: 'full', deltaY: 10, velocityY: 1.2, heights: HEIGHTS })).toBe('half');
        // Flick upwards (negative velocity): collapsed opens.
        expect(resolveSheetSnap({ state: 'collapsed', deltaY: -10, velocityY: -0.8, heights: HEIGHTS })).toBe('half');
        expect(resolveSheetSnap({ state: 'half', deltaY: -10, velocityY: -0.8, heights: HEIGHTS })).toBe('full');
        // Below the threshold the position alone decides.
        expect(resolveSheetSnap({ state: 'collapsed', deltaY: 0, velocityY: 0.1, heights: HEIGHTS })).toBe('collapsed');
    });

    test('cannot be dragged past the ends', () => {
        expect(resolveSheetSnap({ state: 'full', deltaY: -200, velocityY: -0.9, heights: HEIGHTS })).toBe('full');
        expect(resolveSheetSnap({ state: 'collapsed', deltaY: 400, velocityY: 1.1, heights: HEIGHTS })).toBe('collapsed');
    });

    test('tapping the handle walks through the three states', () => {
        expect(nextSheetState('collapsed')).toBe('half');
        expect(nextSheetState('half')).toBe('full');
        expect(nextSheetState('full')).toBe('collapsed');
        expect(nextSheetState(undefined)).toBe('half');
    });
});
