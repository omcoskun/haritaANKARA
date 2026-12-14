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

    test('matches the complete breakpoint table from the specification', () => {
        const sheet = [
            [320, 568], [375, 667], [390, 844], [430, 932],
            [667, 375], [768, 1024], [820, 1180], [900, 1200]
        ];
        const panel = [
            [768, 600], [844, 390], [1024, 768], [1440, 900], [1920, 1080]
        ];
        sheet.forEach(([w, h]) => expect(isSheetViewport(w, h), `${w}x${h}`).toBe(true));
        panel.forEach(([w, h]) => expect(isSheetViewport(w, h), `${w}x${h}`).toBe(false));
        expect(readViewport(fakeWindow({ width: 768, height: 1024 }))).toEqual({
            width: 768, height: 1024, isMobile: true, offsetTop: 0, offsetLeft: 0
        });
        expect(readViewport(fakeWindow({ width: 1024, height: 768 }))).toEqual({
            width: 1024, height: 768, isMobile: false, offsetTop: 0, offsetLeft: 0
        });
    });

    test('reads the visual viewport size and offset when the browser has one', () => {
        expect(readViewport(fakeWindow({ width: 390, height: 844 }))).toEqual({
            width: 390, height: 844, isMobile: true, offsetTop: 0, offsetLeft: 0
        });
        expect(readViewport(fakeWindow({
            width: 390,
            height: 844,
            visual: { width: 390, height: 740, offsetTop: 24, offsetLeft: 0 }
        }))).toEqual({ width: 390, height: 740, isMobile: true, offsetTop: 24, offsetLeft: 0 });
        expect(readViewport(null)).toEqual({
            width: 0, height: 0, isMobile: false, offsetTop: 0, offsetLeft: 0
        });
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
        expect(seen).toEqual([{ width: 390, height: 900, isMobile: true, offsetTop: 0, offsetLeft: 0 }]);

        // Rotation: both width and height change.
        win.innerWidth = 844;
        win.innerHeight = 390;
        win.emit('orientationchange');
        expect(seen[1]).toEqual({ width: 844, height: 390, isMobile: false, offsetTop: 0, offsetLeft: 0 });

        stop();
        expect(win.listenerCount()).toBe(0);
    });

    test('follows visualViewport resizes and offsets', () => {
        const visual = { width: 390, height: 740, offsetTop: 0, offsetLeft: 0, listeners: {} };
        visual.addEventListener = (type, handler) => {
            (visual.listeners[type] = visual.listeners[type] || []).push(handler);
        };
        visual.removeEventListener = (type, handler) => {
            visual.listeners[type] = (visual.listeners[type] || []).filter(item => item !== handler);
        };
        const win = fakeWindow({ width: 390, height: 844, visual });
        const seen = [];
        const stop = subscribeViewport(win, viewport => seen.push(viewport));

        visual.height = 620;
        win.emit('resize');
        expect(seen).toEqual([{ width: 390, height: 620, isMobile: true, offsetTop: 0, offsetLeft: 0 }]);

        visual.offsetTop = 40;
        win.emit('scroll');
        expect(seen[1]).toEqual({ width: 390, height: 620, isMobile: true, offsetTop: 40, offsetLeft: 0 });

        stop();
        expect((visual.listeners.resize || []).length).toBe(0);
        expect((visual.listeners.scroll || []).length).toBe(0);
    });
});

describe('sheet geometry', () => {
    test('matches the expected snap positions in the specification', () => {
        const cases = [
            { width: 320, height: 568, idle: 64, active: 152, half: 256, full: 436 },
            { width: 375, height: 667, idle: 64, active: 152, half: 300, full: 534 },
            { width: 390, height: 844, idle: 64, active: 152, half: 380, full: 675 },
            { width: 430, height: 932, idle: 64, active: 152, half: 419, full: 746 },
            { width: 768, height: 1024, idle: 64, active: 152, half: 460, full: 800 }
        ];
        cases.forEach(item => {
            const idle = sheetHeights({ viewportHeight: item.height, hasActiveLayer: false });
            expect(idle.collapsed, `${item.width} idle`).toBe(item.idle);
            expect(idle.half, `${item.width} half`).toBe(item.half);
            expect(idle.full, `${item.width} full`).toBe(item.full);
            const active = sheetHeights({ viewportHeight: item.height, hasActiveLayer: true });
            expect(active.collapsed, `${item.width} active`).toBe(item.active);
            expect(active.half, `${item.width} active half`).toBe(item.half);
            expect(active.full, `${item.width} active full`).toBe(item.full);
        });
        expect(DEFAULT_HEADER_HEIGHT).toBe(64);
    });

    test('includes device and preview insets in the sheet heights', () => {
        const heights = sheetHeights({
            viewportHeight: 844,
            topInset: 87,
            safeBottom: 34,
            hasActiveLayer: true
        });
        expect(heights.usableHeight).toBe(723);
        expect(heights.collapsed).toBe(186);
        expect(heights.half).toBe(359);
        expect(heights.full).toBe(612);
        expect(heights.collapsed).toBe(152 + 34);
        expect(sheetVisibleHeight('collapsed', heights)).toBe(186);
        expect(sheetVisibleHeight('half', heights)).toBe(359);
        expect(sheetVisibleHeight('full', heights)).toBe(612);
        expect(normalizeSheetState('weird')).toBe('collapsed');
        expect(sheetVisibleHeight('weird', heights)).toBe(186);
    });

    test('uses the compact active header on very short usable heights', () => {
        const heights = sheetHeights({
            viewportHeight: 320,
            topInset: 0,
            safeBottom: 0,
            hasActiveLayer: true
        });
        expect(heights.usableHeight).toBeLessThan(360);
        expect(heights.collapsed).toBe(64);
    });

    test('drops the intermediate half stop when three stops do not fit', () => {
        const heights = sheetHeights({ viewportHeight: 200, hasActiveLayer: false });
        expect(heights.hasHalf).toBe(false);
        expect(heights.half).toBe(heights.collapsed);
        expect(heights.full).toBeGreaterThan(heights.collapsed);
        // Unknown/short states still resolve safely.
        expect(sheetVisibleHeight('half', heights)).toBe(heights.collapsed);
    });

    test('never returns a negative height without a viewport', () => {
        expect(sheetHeights({ viewportHeight: 0 })).toMatchObject({
            collapsed: 0,
            half: 0,
            full: 0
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
    const HEIGHTS = sheetHeights({ viewportHeight: 844, hasActiveLayer: false });
    // collapsed 64, half 380, full 675

    test('stays put when the finger did not move', () => {
        expect(resolveSheetSnap({ state: 'collapsed', heights: HEIGHTS })).toBe('collapsed');
        expect(resolveSheetSnap({ state: 'full', deltaY: 0, velocityY: 0, heights: HEIGHTS })).toBe('full');
    });

    test('snaps by where the finger let go, keeping the current snap on ties', () => {
        // Up 300px from the header lands near half.
        expect(resolveSheetSnap({ state: 'collapsed', deltaY: -300, heights: HEIGHTS })).toBe('half');
        // Up almost the whole screen lands on full.
        expect(resolveSheetSnap({ state: 'collapsed', deltaY: -600, heights: HEIGHTS })).toBe('full');
        // Down 200px from half is closer to collapsed than to half.
        expect(resolveSheetSnap({ state: 'half', deltaY: 200, heights: HEIGHTS })).toBe('collapsed');
        // Exact tie between collapsed (64) and half (380): the current snap is retained.
        const tieDelta = (64 + 380) / 2 - 64;
        expect(resolveSheetSnap({ state: 'collapsed', deltaY: -tieDelta, heights: HEIGHTS })).toBe('collapsed');
    });

    test('a flick advances at least one snap and fast flings can skip the middle', () => {
        expect(resolveSheetSnap({ state: 'half', deltaY: 10, velocityY: 0.8, heights: HEIGHTS })).toBe('collapsed');
        expect(resolveSheetSnap({ state: 'full', deltaY: 10, velocityY: 0.8, heights: HEIGHTS })).toBe('half');
        expect(resolveSheetSnap({ state: 'collapsed', deltaY: -10, velocityY: -0.8, heights: HEIGHTS })).toBe('half');
        expect(resolveSheetSnap({ state: 'half', deltaY: -10, velocityY: -0.8, heights: HEIGHTS })).toBe('full');
        // Below the threshold the position alone decides.
        expect(resolveSheetSnap({ state: 'collapsed', deltaY: 0, velocityY: 0.1, heights: HEIGHTS })).toBe('collapsed');
        // A fast fling from collapsed can skip half once its projection passes the midpoint to full.
        expect(resolveSheetSnap({ state: 'collapsed', deltaY: -10, velocityY: -3, heights: HEIGHTS })).toBe('full');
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
