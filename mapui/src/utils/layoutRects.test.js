import { describe, expect, test } from 'vitest';
import {
    computeLayout,
    LAYOUT_CONSTANTS,
    rectBottom,
    rectIsInside,
    rectRight,
    rectsIntersect
} from './layoutRects';

const VIEWPORTS = [
    { width: 320, height: 568, mode: 'sheet', touch: true },
    { width: 375, height: 667, mode: 'sheet', touch: true },
    { width: 390, height: 844, mode: 'sheet', touch: true },
    { width: 430, height: 932, mode: 'sheet', touch: true },
    { width: 768, height: 1024, mode: 'sheet', touch: true },
    { width: 1024, height: 768, mode: 'panel', touch: true },
    { width: 1366, height: 768, mode: 'panel', touch: false },
    { width: 1440, height: 900, mode: 'panel', touch: false },
    { width: 1920, height: 1080, mode: 'panel', touch: false }
];

function baseOptions(viewport, extra = {}) {
    return {
        width: viewport.width,
        height: viewport.height,
        touch: viewport.touch,
        panelOpen: viewport.mode === 'panel',
        sheetHeaderHeight: 140,
        ...extra
    };
}

function expectNoOverlap(a, b, label) {
    expect(rectsIntersect(a, b), label || `${describeRect(a)} overlaps ${describeRect(b)}`).toBe(false);
}

function describeRect(rect) {
    if (!rect) return 'null';
    return `[${rect.x},${rect.y} ${rect.width}x${rect.height}]`;
}

function expectInsideViewport(rect, viewport, name) {
    expect(rect, `${name} missing`).toBeTruthy();
    expect(rect.x, `${name} left`).toBeGreaterThanOrEqual(0);
    expect(rect.y, `${name} top`).toBeGreaterThanOrEqual(0);
    expect(rectRight(rect), `${name} right`).toBeLessThanOrEqual(viewport.width);
    expect(rectBottom(rect), `${name} bottom`).toBeLessThanOrEqual(viewport.height);
}

const UI_RECTS = layout => ({
    search: layout.search,
    share: layout.share,
    compareExit: layout.compareExit,
    controls: layout.controls,
    panel: layout.panel,
    labelsLeft: layout.labels ? layout.labels.left : null,
    labelsRight: layout.labels ? layout.labels.right : null,
    labelsNotice: layout.labelsNotice,
    handle: layout.handle,
    timelineToggle: layout.timelineToggle,
    timelinePanel: layout.timelinePanel,
    welcome: layout.welcome
});

describe('layout geometry at every required viewport', () => {
    test.each(VIEWPORTS)('$width x $height picks the $mode layout', viewport => {
        const layout = computeLayout(baseOptions(viewport));
        expect(layout.mode).toBe(viewport.mode);
    });

    test.each(VIEWPORTS)('$width x $height: default chrome does not overlap', viewport => {
        const layout = computeLayout(baseOptions(viewport));
        expectInsideViewport(layout.search, viewport, 'search');
        expectInsideViewport(layout.share, viewport, 'share');
        expectInsideViewport(layout.controls, viewport, 'controls');
        expectInsideViewport(layout.logo, viewport, 'logo');
        expectInsideViewport(layout.attribution, viewport, 'attribution');
        expect(layout.controlsHidden).toBe(false);

        expectNoOverlap(layout.search, layout.controls, 'search vs controls');
        expectNoOverlap(layout.search, layout.panel, 'search vs panel');
        expectNoOverlap(layout.share, layout.search, 'share vs search');
        expectNoOverlap(layout.share, layout.controls, 'share vs controls');
        expectNoOverlap(layout.share, layout.timelineToggle, 'share vs timeline pill');
        if (layout.mode === 'panel') {
            expect(rectIsInside(layout.share, layout.panel)).toBe(true);
        } else {
            expectNoOverlap(layout.share, layout.sheet, 'share vs sheet');
        }
        expectNoOverlap(layout.controls, layout.logo, 'controls vs logo');
        expectNoOverlap(layout.controls, layout.attribution, 'controls vs attribution');
        if (layout.scale) expectNoOverlap(layout.controls, layout.scale, 'controls vs scale');
        expectNoOverlap(layout.logo, layout.attribution, 'logo vs attribution');

        // Controls never extend below the sheet top minus 8px.
        expect(rectBottom(layout.controls)).toBeLessThanOrEqual(layout.sheetTop - 8);

        if (layout.sheet) {
            expectNoOverlap(layout.sheet, layout.logo, 'sheet vs logo');
            expectNoOverlap(layout.sheet, layout.attribution, 'sheet vs attribution');
            expectNoOverlap(layout.sheet, layout.controls, 'sheet vs controls');
        }
        if (layout.panel) {
            expect(layout.panel.width).toBe(300);
            expect(rectBottom(layout.panel)).toBeLessThanOrEqual(viewport.height - 56);
        }
        if (layout.preview) {
            // Our own chrome stays out of the bottom-left preview area; only the logo may sit there.
            const chrome = UI_RECTS(layout);
            Object.entries(chrome).forEach(([name, rect]) => {
                if (rect) expectNoOverlap(rect, layout.preview, `${name} vs preview`);
            });
            expect(rectBottom(layout.panel || { y: 0, height: 0 })).toBeLessThanOrEqual(layout.preview.y);
        }
        expectNoOverlap(layout.timelineToggle, layout.logo, 'timeline pill vs logo');
        expectNoOverlap(layout.timelineToggle, layout.attribution, 'timeline pill vs attribution');
        expectNoOverlap(layout.timelineToggle, layout.controls, 'timeline pill vs controls');
        expectNoOverlap(layout.timelineToggle, layout.search, 'timeline pill vs search');
        expectNoOverlap(layout.timelineToggle, layout.sheet, 'timeline pill vs sheet');
        if (layout.preview) {
            expectNoOverlap(layout.timelineToggle, layout.preview, 'timeline pill vs preview');
        }
    });

    test.each(VIEWPORTS)('$width x $height: controls are grouped and fit above the sheet', viewport => {
        const layout = computeLayout(baseOptions(viewport));
        const size = layout.controlSize;
        expect(layout.controlGroups).toHaveLength(3);
        expect(layout.controlGroups[0].rect.height).toBe(3 * size);
        expect(layout.controlGroups[1].rect.height).toBe(2 * size);
        expect(layout.controlGroups[2].rect.height).toBe((layout.controlsCollapsed ? 1 : 3) * size);
        expect(layout.controls.height).toBe(layout.controlGroups.reduce(
            (sum, group, index) => sum + group.rect.height + (index > 0 ? LAYOUT_CONSTANTS.controlsGroupGap : 0),
            0
        ));
        expect(rectBottom(layout.controls)).toBeLessThanOrEqual(layout.sheetTop - 8);
        expect(rectBottom(layout.controls)).toBeLessThanOrEqual(layout.attribution.y);
        if (layout.scale) expect(rectBottom(layout.controls)).toBeLessThanOrEqual(layout.scale.y);
    });

    test.each(VIEWPORTS)('$width x $height: compare labels and handle stay clear', viewport => {
        const layout = computeLayout(baseOptions(viewport, {
            compareActive: true,
            comparePosition: 50,
            labelsVisible: true
        }));
        const { labels, handle, labelsNotice } = layout;
        expect(labels).toBeTruthy();
        expect(handle).toBeTruthy();
        expect(labels.left.width).toBeGreaterThan(0);
        expect(labels.right.width).toBeGreaterThan(0);

        expectNoOverlap(labels.left, labels.right, 'left label vs right label');
        expectNoOverlap(labels.left, layout.search, 'left label vs search');
        expectNoOverlap(labels.right, layout.search, 'right label vs search');
        expectNoOverlap(labels.left, layout.controls, 'left label vs controls');
        expectNoOverlap(labels.right, layout.controls, 'right label vs controls');
        expectNoOverlap(labels.left, layout.panel, 'left label vs panel');
        expectNoOverlap(labels.right, layout.panel, 'right label vs panel');
        expectNoOverlap(labelsNotice, layout.search, 'labels notice vs search');
        expectNoOverlap(labelsNotice, layout.controls, 'labels notice vs controls');
        expectNoOverlap(labelsNotice, layout.labels.left, 'labels notice vs left label');
        expectNoOverlap(labelsNotice, layout.labels.right, 'labels notice vs right label');
        expectNoOverlap(labelsNotice, layout.timelineToggle, 'labels notice vs timeline pill');

        expectNoOverlap(layout.share, labels.left, 'share vs left label');
        expectNoOverlap(layout.share, labels.right, 'share vs right label');
        expectNoOverlap(layout.share, labelsNotice, 'share vs labels notice');
        expectNoOverlap(layout.share, handle, 'share vs handle');

        expectNoOverlap(handle, layout.search, 'handle vs search');
        expectNoOverlap(handle, layout.controls, 'handle vs controls');
        expectNoOverlap(handle, layout.panel, 'handle vs panel');
        expectNoOverlap(handle, layout.sheet, 'handle vs sheet');
        expectNoOverlap(handle, layout.timelineToggle, 'handle vs timeline pill');
        expectNoOverlap(handle, labels.left, 'handle vs left label');
        expectNoOverlap(handle, labels.right, 'handle vs right label');
        expectNoOverlap(handle, labelsNotice, 'handle vs labels notice');
        expectNoOverlap(handle, layout.logo, 'handle vs logo');
        expectNoOverlap(handle, layout.attribution, 'handle vs attribution');
        if (layout.preview) expectNoOverlap(handle, layout.preview, 'handle vs preview');
        expectInsideViewport(handle, viewport, 'handle');

        // The handle sits at the vertical centre of the visible map area (or the remaining
        // area above an open timeline panel).
        const visibleBottom = layout.mode === 'sheet' ? layout.sheetTop : viewport.height;
        expect(handle.y + handle.height / 2).toBeGreaterThan(layout.topRow.y + layout.topRow.height);
        expect(handle.y + handle.height / 2).toBeLessThan(visibleBottom);

        if (layout.compareExit) {
            expectNoOverlap(layout.compareExit, layout.search, 'compare exit vs search');
            expectNoOverlap(layout.compareExit, layout.share, 'compare exit vs share');
            expectNoOverlap(layout.compareExit, layout.controls, 'compare exit vs controls');
            expectNoOverlap(layout.compareExit, labels.left, 'compare exit vs left label');
            expectNoOverlap(layout.compareExit, labels.right, 'compare exit vs right label');
            expectInsideViewport(layout.compareExit, viewport, 'compare exit');
        } else {
            expect(layout.mode).toBe('sheet');
        }
    });

    test.each(VIEWPORTS)('$width x $height: open timeline sits below the top row and clear of everything', viewport => {
        const layout = computeLayout(baseOptions(viewport, {
            compareActive: true,
            comparePosition: 50,
            labelsVisible: true,
            timelineOpen: true
        }));
        const { timelineToggle, timelinePanel, handle, labels, labelsNotice } = layout;
        expect(timelineToggle).toBeTruthy();
        expect(timelinePanel).toBeTruthy();
        expect(timelinePanel.height).toBeGreaterThan(0);
        expectInsideViewport(timelinePanel, viewport, 'timeline panel');
        expectInsideViewport(timelineToggle, viewport, 'timeline toggle');

        expectNoOverlap(timelinePanel, timelineToggle, 'timeline panel vs toggle');
        expectNoOverlap(timelinePanel, layout.search, 'timeline panel vs search');
        expectNoOverlap(timelinePanel, layout.share, 'timeline panel vs share');
        expectNoOverlap(timelinePanel, layout.controls, 'timeline panel vs controls');
        expectNoOverlap(timelinePanel, layout.sheet, 'timeline panel vs sheet');
        expectNoOverlap(timelinePanel, layout.panel, 'timeline panel vs panel');
        expectNoOverlap(timelinePanel, handle, 'timeline panel vs handle');
        expectNoOverlap(timelinePanel, labels.left, 'timeline panel vs left label');
        expectNoOverlap(timelinePanel, labels.right, 'timeline panel vs right label');
        expectNoOverlap(timelinePanel, labelsNotice, 'timeline panel vs labels notice');
        expectNoOverlap(timelinePanel, layout.logo, 'timeline panel vs logo');
        expectNoOverlap(timelinePanel, layout.attribution, 'timeline panel vs attribution');
        if (layout.preview) expectNoOverlap(timelinePanel, layout.preview, 'timeline panel vs preview');
        if (layout.scale) expectNoOverlap(timelinePanel, layout.scale, 'timeline panel vs scale');

        // Panel stays below the top row and above the sheet/credits.
        expect(timelinePanel.y).toBeGreaterThanOrEqual(layout.topRow.y + layout.topRow.height);
        expect(rectBottom(timelinePanel)).toBeLessThanOrEqual(layout.sheetTop);

        // The handle moves into the remaining visible area above the panel.
        expect(rectBottom(handle)).toBeLessThanOrEqual(timelinePanel.y);
        expect(handle.y).toBeGreaterThanOrEqual(labelsNotice ? rectBottom(labelsNotice) : 0);
        const remainingCenter = (timelinePanel.y + (labelsNotice ? rectBottom(labelsNotice) + 8 : layout.topRow.y + layout.topRow.height)) / 2;
        expect(Math.abs((handle.y + handle.height / 2) - remainingCenter)).toBeLessThanOrEqual(1);
    });

    test.each(VIEWPORTS)('$width x $height: welcome card is compact and clear', viewport => {
        const layout = computeLayout(baseOptions(viewport, { welcomeOpen: true }));
        expect(layout.welcome).toBeTruthy();
        expect(layout.timelineToggle).toBeNull();
        expect(layout.timelineVisible).toBe(false);
        expectInsideViewport(layout.welcome, viewport, 'welcome');
        expectNoOverlap(layout.welcome, layout.search, 'welcome vs search');
        expectNoOverlap(layout.welcome, layout.share, 'welcome vs share');
        expectNoOverlap(layout.welcome, layout.controls, 'welcome vs controls');
        expectNoOverlap(layout.welcome, layout.sheet, 'welcome vs sheet');
        expectNoOverlap(layout.welcome, layout.panel, 'welcome vs panel');
        expectNoOverlap(layout.welcome, layout.logo, 'welcome vs logo');
        expectNoOverlap(layout.welcome, layout.attribution, 'welcome vs attribution');
        if (layout.preview) {
            expectNoOverlap(layout.welcome, layout.preview, 'welcome vs preview');
            expect(layout.welcome.x).toBeGreaterThanOrEqual(240);
        }
        expect(layout.welcome.y).toBeGreaterThanOrEqual(layout.topRow.y + layout.topRow.height);
        // Both welcome buttons stay on screen: the card reserve covers its compact height.
        if (layout.mode === 'sheet') {
            expect(layout.welcome.height).toBeGreaterThanOrEqual(180);
            expect(rectBottom(layout.welcome)).toBeLessThanOrEqual(layout.sheetTop - LAYOUT_CONSTANTS.welcomeSheetGapAboveCredits + 0.01);
        }
    });

    test.each(VIEWPORTS)('$width x $height: share button is placed in the layout and clear of everything', viewport => {
        const layout = computeLayout(baseOptions(viewport));
        expectInsideViewport(layout.share, viewport, 'share');
        if (layout.mode === 'panel') {
            // Side panel header, next to the close button (which keeps its own 32/44px slot).
            expect(rectIsInside(layout.share, layout.panel)).toBe(true);
            expect(layout.share.height).toBe(layout.controlSize);
            expect(rectRight(layout.share)).toBeLessThanOrEqual(
                rectRight(layout.panel) - LAYOUT_CONSTANTS.panelHeaderPaddingRight - layout.controlSize - LAYOUT_CONSTANTS.sharePanelGap
            );
            expect(rectBottom(layout.share)).toBeLessThanOrEqual(layout.panel.y + 80);
            expectNoOverlap(layout.share, layout.search, 'share vs search');
            expectNoOverlap(layout.share, layout.controls, 'share vs controls');
        } else {
            // Collapsed sheet: 44x44 icon in the top row to the left of the search.
            expect(layout.share.width).toBe(LAYOUT_CONSTANTS.shareSheetSize);
            expect(layout.share.height).toBe(LAYOUT_CONSTANTS.shareSheetSize);
            expect(layout.share.x).toBe(LAYOUT_CONSTANTS.shareSheetLeft);
            expect(layout.share.y).toBe(layout.topRow.y);
            expect(rectRight(layout.share)).toBeLessThanOrEqual(layout.search.x - LAYOUT_CONSTANTS.shareSheetGap);
            expectNoOverlap(layout.share, layout.search, 'share vs search at collapsed sheet');
            expectNoOverlap(layout.share, layout.controls, 'share vs controls at collapsed sheet');

            // Half and full: 44x44 icon in the sheet header row.
            ['half', 'full'].forEach(sheetState => {
                const open = computeLayout(baseOptions(viewport, { sheetState }));
                expectInsideViewport(open.share, viewport, `share at ${sheetState}`);
                expect(rectIsInside(open.share, open.sheet)).toBe(true);
                expect(open.share.width).toBe(LAYOUT_CONSTANTS.shareSheetSize);
                expect(open.share.height).toBe(LAYOUT_CONSTANTS.shareSheetSize);
                expect(open.share.y).toBe(open.sheetTop + LAYOUT_CONSTANTS.shareSheetGrabberHeight);
                expect(open.share.y).toBeLessThan(open.sheetTop + 140);
                expectNoOverlap(open.share, open.search, `share vs search at ${sheetState}`);
                expectNoOverlap(open.share, open.controls, `share vs controls at ${sheetState}`);
                expectNoOverlap(open.share, open.handle, `share vs handle at ${sheetState}`);
            });
        }
    });
});

describe('layout edge cases', () => {
    test('320x568 collapses the third control group when the sheet header is tall', () => {
        const tall = computeLayout({
            width: 320,
            height: 568,
            touch: true,
            panelOpen: false,
            sheetState: 'collapsed',
            sheetHeaderHeight: 156
        });
        expect(tall.mode).toBe('sheet');
        expect(tall.controlsCollapsed).toBe(true);
        expect(tall.controls.height).toBe(6 * 44 + 16);
        expect(rectBottom(tall.controls)).toBeLessThanOrEqual(tall.sheetTop - 8);
        expectNoOverlap(tall.controls, tall.attribution);

        const compact = computeLayout({
            width: 320,
            height: 568,
            touch: true,
            panelOpen: false,
            sheetState: 'collapsed',
            sheetHeaderHeight: 128
        });
        expect(compact.controlsCollapsed).toBe(false);
        expect(compact.controls.height).toBe(8 * 44 + 16);
    });

    test('the control column hides when the sheet is open and there is no room', () => {
        const half = computeLayout({
            width: 320,
            height: 568,
            touch: true,
            panelOpen: false,
            sheetState: 'half',
            sheetHeaderHeight: 140
        });
        expect(half.controlsHidden).toBe(true);
        expect(half.controls).toBeNull();
        expect(half.timelineVisible).toBe(false);
        expect(rectBottom(half.attribution)).toBeLessThanOrEqual(half.sheetTop);
        expect(rectBottom(half.logo)).toBeLessThanOrEqual(half.sheetTop);
    });

    test('the scale bar is hidden on the sheet layout and on short screens, visible on desktop', () => {
        const phone = computeLayout({
            width: 390, height: 844, touch: true, panelOpen: false, sheetHeaderHeight: 140
        });
        expect(phone.mode).toBe('sheet');
        expect(phone.scale).toBeNull();
        const shortTab = computeLayout({
            width: 1024, height: 600, touch: true, panelOpen: true, sheetHeaderHeight: 140
        });
        expect(shortTab.mode).toBe('panel');
        expect(shortTab.scale).toBeNull();
        const desktop = computeLayout({
            width: 1440, height: 900, touch: false, panelOpen: true, sheetHeaderHeight: 140
        });
        expect(desktop.scale).toBeTruthy();
        expectNoOverlap(desktop.scale, desktop.attribution);
        expectNoOverlap(desktop.scale, desktop.controls);
        expectNoOverlap(desktop.scale, desktop.timelineToggle);
    });

    test('a measured timeline panel height is used for the handle position', () => {
        const withoutMeasure = computeLayout({
            width: 390, height: 844, touch: true, panelOpen: false, sheetHeaderHeight: 140,
            compareActive: true, timelineOpen: true
        });
        const measured = computeLayout({
            width: 390, height: 844, touch: true, panelOpen: false, sheetHeaderHeight: 140,
            compareActive: true, timelineOpen: true, timelinePanelHeight: 140
        });
        expect(measured.timelinePanel.height).toBe(140);
        expect(measured.timelinePanel.height).toBeLessThan(withoutMeasure.timelinePanel.height);
        expect(measured.timelinePanel.y).toBeGreaterThan(withoutMeasure.timelinePanel.y);
        expect(measured.handle.y).toBeGreaterThanOrEqual(withoutMeasure.handle.y);
        expect(rectBottom(measured.handle)).toBeLessThanOrEqual(measured.timelinePanel.y);
    });

    test('sheet credits stay above the sheet in half and full states', () => {
        VIEWPORTS.filter(v => v.mode === 'sheet').forEach(viewport => {
            ['half', 'full'].forEach(sheetState => {
                const layout = computeLayout(baseOptions(viewport, { sheetState }));
                expect(rectBottom(layout.attribution)).toBeLessThanOrEqual(layout.sheetTop + 0.01);
                expect(rectBottom(layout.logo)).toBeLessThanOrEqual(layout.sheetTop + 0.01);
                expectNoOverlap(layout.attribution, layout.search, 'attribution vs search on open sheet');
                expectNoOverlap(layout.logo, layout.search, 'logo vs search on open sheet');
                if (layout.controls) {
                    expect(rectBottom(layout.controls)).toBeLessThanOrEqual(layout.sheetTop - 8 + 0.01);
                    expectNoOverlap(layout.controls, layout.attribution, 'controls vs attribution on open sheet');
                    expectNoOverlap(layout.controls, layout.logo, 'controls vs logo on open sheet');
                }
                expect(layout.timelineVisible).toBe(false);
            });
        });
    });

    test('timeline pill is centered above the sheet and lifted over the logo strip on 320px', () => {
        const narrow = computeLayout({
            width: 320, height: 568, touch: true, panelOpen: false,
            sheetState: 'collapsed', sheetHeaderHeight: 140
        });
        expect(narrow.timelineToggle.x + narrow.timelineToggle.width / 2).toBe(160);
        expectNoOverlap(narrow.timelineToggle, narrow.logo);
        expectNoOverlap(narrow.timelineToggle, narrow.attribution);
        expect(narrow.timelineToggle.y + narrow.timelineToggle.height).toBeLessThanOrEqual(narrow.sheetTop);

        const wide = computeLayout({
            width: 390, height: 844, touch: true, panelOpen: false,
            sheetState: 'collapsed', sheetHeaderHeight: 140
        });
        expect(wide.timelineToggle.x + wide.timelineToggle.width / 2).toBe(195);
        expectNoOverlap(wide.timelineToggle, wide.logo);
        expectNoOverlap(wide.timelineToggle, wide.attribution);
    });

    test('search box is fluid: left of panel right + 12, right of controls left - 12, max 420', () => {
        const wide = computeLayout({
            width: 1920, height: 1080, touch: false, panelOpen: true, sheetHeaderHeight: 140
        });
        expect(wide.search.x).toBe(324);
        expect(wide.search.width).toBe(420);
        expect(rectRight(wide.search)).toBeLessThanOrEqual(wide.controls.x - 12);
        expect(wide.search.x + wide.search.width).toBe(744);

        const tablet = computeLayout({
            width: 1024, height: 768, touch: true, panelOpen: true, sheetHeaderHeight: 140
        });
        expect(tablet.mode).toBe('panel');
        expect(tablet.search.x).toBe(324);
        expect(rectRight(tablet.search)).toBeLessThanOrEqual(tablet.controls.x - 12);
        expect(tablet.search.width).toBeLessThanOrEqual(420);

        const closed = computeLayout({
            width: 1440, height: 900, touch: false, panelOpen: false, sheetHeaderHeight: 140
        });
        expect(closed.search.x).toBe(144);
        expect(closed.search.width).toBe(420);

        const mobile = computeLayout({
            width: 320, height: 568, touch: false, panelOpen: false, sheetHeaderHeight: 140
        });
        expect(mobile.mode).toBe('sheet');
        expect(mobile.controlSize).toBe(44);
        expect(mobile.share.x).toBe(8);
        expect(mobile.share.width).toBe(44);
        expect(mobile.search.x).toBe(60);
        expect(rectRight(mobile.share)).toBe(mobile.search.x - 8);
        expect(rectRight(mobile.search)).toBe(mobile.controls.x - 12);
        expect(mobile.search.width).toBe(196);
    });

    test('768x1024 portrait uses the sheet and 1024x768 keeps the panel with room for the map', () => {
        const portrait = computeLayout({
            width: 768, height: 1024, touch: true, panelOpen: true, sheetHeaderHeight: 140
        });
        expect(portrait.mode).toBe('sheet');
        expect(portrait.panel).toBeNull();
        expect(portrait.sheet).toBeTruthy();

        const landscape = computeLayout({
            width: 1024, height: 768, touch: true, panelOpen: true, sheetHeaderHeight: 140
        });
        expect(landscape.mode).toBe('panel');
        expect(landscape.panel).toBeTruthy();
        // 1024 - (12 + 300) = 712px of map stays visible (>= 360px).
        expect(1024 - rectRight(landscape.panel)).toBeGreaterThanOrEqual(360);
        expectNoOverlap(landscape.panel, landscape.labels ? landscape.labels.left : landscape.search);
    });

    test('top inset shifts the top row, controls, labels and handle together', () => {
        const plain = computeLayout({
            width: 390, height: 844, touch: true, panelOpen: false, sheetHeaderHeight: 140,
            compareActive: true, labelsVisible: true, timelineOpen: true
        });
        const shifted = computeLayout({
            width: 390, height: 844, touch: true, panelOpen: false, sheetHeaderHeight: 140,
            compareActive: true, labelsVisible: true, timelineOpen: true, topInset: 40
        });
        expect(shifted.topRow.y).toBe(plain.topRow.y + 40);
        expect(shifted.share.y).toBe(plain.share.y + 40);
        expect(shifted.controls.y).toBe(plain.controls.y + 40);
        expect(shifted.labels.left.y).toBe(plain.labels.left.y + 40);
        expect(shifted.labelsNotice.y).toBe(plain.labelsNotice.y + 40);
        expect(shifted.timelineToggle.x).toBe(plain.timelineToggle.x);
    });

    test('the sheet mode forces 44px controls even with a fine pointer', () => {
        const layout = computeLayout({
            width: 390, height: 844, touch: false, panelOpen: false, sheetHeaderHeight: 140
        });
        expect(layout.controlSize).toBe(44);
    });

    test('desktop panel layout uses 32px controls with a fine pointer and 44px on touch', () => {
        const fine = computeLayout({
            width: 1440, height: 900, touch: false, panelOpen: true, sheetHeaderHeight: 140
        });
        expect(fine.controlSize).toBe(32);
        const coarse = computeLayout({
            width: 1440, height: 900, touch: true, panelOpen: true, sheetHeaderHeight: 140
        });
        expect(coarse.controlSize).toBe(44);
        expect(coarse.controlsHidden).toBe(false);
        expect(rectBottom(coarse.controls)).toBeLessThanOrEqual(coarse.sheetTop - 8);
    });

    test('handles zero-sized viewports without throwing', () => {
        const layout = computeLayout({});
        expect(layout.mode).toBe('sheet');
        expect(layout.search.width).toBe(0);
        expect(layout.cssVars['--layout-search-width']).toBe('0px');
    });

    test('CSS variables mirror the computed rectangles', () => {
        const layout = computeLayout({
            width: 390, height: 844, touch: true, panelOpen: false, sheetHeaderHeight: 140,
            compareActive: true, comparePosition: 50, timelineOpen: true, labelsVisible: true
        });
        expect(layout.cssVars['--sheet-height']).toBe(`${layout.sheetHeight}px`);
        expect(layout.cssVars['--layout-search-left']).toBe(`${layout.search.x}px`);
        expect(layout.cssVars['--layout-search-width']).toBe(`${layout.search.width}px`);
        expect(layout.cssVars['--layout-share-left']).toBe(`${layout.share.x}px`);
        expect(layout.cssVars['--layout-compare-label-left']).toBe(`${layout.labels.leftEdge}px`);
        expect(layout.cssVars['--layout-compare-label-max-width']).toBe(`${layout.labels.maxWidth}px`);
        expect(layout.cssVars['--layout-timeline-width']).toBe(`${390 - 16}px`);
        expect(layout.cssVars['--layout-timeline-left']).toBe('8px');
        expect(layout.cssVars['--layout-welcome-left']).toBe('0px');
    });
});
