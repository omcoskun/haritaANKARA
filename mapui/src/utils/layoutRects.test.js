import { describe, expect, test } from 'vitest';
import {
    computeLayout,
    CONTROL_VARIANTS,
    LAYOUT_CONSTANTS,
    rectBottom,
    rectIsInside,
    rectRight,
    rectsIntersect
} from './layoutRects';

const SHEET_VIEWPORTS = [
    { width: 320, height: 568, touch: true },
    { width: 375, height: 667, touch: true },
    { width: 390, height: 844, touch: true },
    { width: 430, height: 932, touch: true },
    { width: 667, height: 375, touch: true },
    { width: 768, height: 1024, touch: true },
    { width: 820, height: 1180, touch: true },
    { width: 900, height: 1200, touch: true }
];

const PANEL_VIEWPORTS = [
    { width: 768, height: 600, touch: true },
    { width: 844, height: 390, touch: true },
    { width: 1024, height: 768, touch: true },
    { width: 1366, height: 768, touch: false },
    { width: 1440, height: 900, touch: false },
    { width: 1920, height: 1080, touch: false }
];

const VIEWPORTS = [
    ...SHEET_VIEWPORTS.map(viewport => ({ ...viewport, mode: 'sheet' })),
    ...PANEL_VIEWPORTS.map(viewport => ({ ...viewport, mode: 'panel' }))
];

function baseOptions(viewport, extra = {}) {
    return {
        width: viewport.width,
        height: viewport.height,
        touch: viewport.touch,
        panelOpen: false,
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

function visibleChrome(layout) {
    return {
        search: layout.search,
        share: layout.share,
        compareExit: layout.compareExit,
        controls: layout.controls,
        panel: layout.panel,
        sheet: layout.sheet,
        labelsLeft: layout.labels ? layout.labels.left : null,
        labelsRight: layout.labels ? layout.labels.right : null,
        labelsNotice: layout.labelsNotice,
        handle: layout.handle,
        timelineToggle: layout.timelineToggle,
        timelinePanel: layout.timelinePanel,
        timelineStrip: layout.timelineStrip,
        welcome: layout.welcome,
        activeSummary: layout.activeSummary
    };
}

describe('layout geometry at every required viewport', () => {
    test.each(VIEWPORTS)('$width x $height picks the $mode layout', viewport => {
        const layout = computeLayout(baseOptions(viewport));
        expect(layout.mode).toBe(viewport.mode);
    });

    test.each(VIEWPORTS)('$width x $height: default chrome fits the viewport and does not overlap', viewport => {
        const layout = computeLayout(baseOptions(viewport));
        expectInsideViewport(layout.search, viewport, 'search');
        expectInsideViewport(layout.share, viewport, 'share');
        expectInsideViewport(layout.logo, viewport, 'logo');
        expectInsideViewport(layout.attribution, viewport, 'attribution');
        expect(layout.controlsHidden).toBe(false);
        expectInsideViewport(layout.controls, viewport, 'controls');

        expectNoOverlap(layout.search, layout.controls, 'search vs controls');
        expectNoOverlap(layout.search, layout.share, 'search vs share');
        expectNoOverlap(layout.share, layout.controls, 'share vs controls');
        expectNoOverlap(layout.search, layout.panel, 'search vs panel');
        expectNoOverlap(layout.share, layout.panel, 'share vs panel');
        expectNoOverlap(layout.controls, layout.panel, 'controls vs panel');
        expectNoOverlap(layout.share, layout.timelineToggle, 'share vs timeline entry');
        expectNoOverlap(layout.search, layout.timelineToggle, 'search vs timeline entry');
        expectNoOverlap(layout.controls, layout.timelineToggle, 'controls vs timeline entry');
        expectNoOverlap(layout.controls, layout.logo, 'controls vs logo');
        expectNoOverlap(layout.controls, layout.attribution, 'controls vs attribution');
        if (layout.scale) expectNoOverlap(layout.controls, layout.scale, 'controls vs scale');
        expectNoOverlap(layout.logo, layout.attribution, 'logo vs attribution');

        if (layout.sheet) {
            expectInsideViewport(layout.sheet, viewport, 'sheet');
            expectNoOverlap(layout.sheet, layout.logo, 'sheet vs logo');
            expectNoOverlap(layout.sheet, layout.attribution, 'sheet vs attribution');
            expectNoOverlap(layout.sheet, layout.controls, 'sheet vs controls');
            expect(layout.sheet.width).toBeLessThanOrEqual(560);
        }
        if (layout.panel) {
            expect(layout.panel.width).toBe(300);
            expect(layout.panel.x).toBe(layout.safeInsets.left + 12);
            expect(rectBottom(layout.panel)).toBeLessThanOrEqual(viewport.height - 56);
        }
        if (layout.preview) {
            expect(layout.preview).toEqual({
                x: 0,
                y: viewport.height - 56,
                width: 220,
                height: 56
            });
            const chrome = visibleChrome(layout);
            Object.entries(chrome).forEach(([name, rect]) => {
                if (!rect) return;
                if (name === 'logo' || name === 'attribution') return;
                expectNoOverlap(rect, layout.preview, `${name} vs preview`);
            });
            // Logo, attribution and any docked surface keep the additional 12px clearance.
            expect(layout.logo.x >= 232 || rectBottom(layout.logo) <= layout.preview.y - 12).toBe(true);
            if (layout.sheet) expect(layout.sheet.x).toBeGreaterThanOrEqual(232);
            if (layout.timelineToggle) expect(layout.timelineToggle.x).toBeGreaterThanOrEqual(232);
            if (layout.timelinePanel) expect(layout.timelinePanel.x).toBeGreaterThanOrEqual(232);
            if (layout.welcome) expect(layout.welcome.x).toBeGreaterThanOrEqual(232);
            if (layout.panel) expect(rectBottom(layout.panel)).toBeLessThanOrEqual(layout.preview.y - 12);
        }
    });

    test.each(VIEWPORTS)('$width x $height: controls use an adaptive variant and stay clear', viewport => {
        const layout = computeLayout(baseOptions(viewport));
        const variant = layout.controlVariant;
        expect(Object.prototype.hasOwnProperty.call(CONTROL_VARIANTS, variant)).toBe(true);
        if (variant === 'hidden') {
            expect(layout.controls).toBeNull();
            expect(layout.controlGroups).toEqual([]);
            return;
        }
        const gaps = Math.max(0, layout.controlGroups.length - 1) * 8;
        const items = layout.controlGroups.reduce((sum, group) => sum + group.rect.height / 44, 0);
        expect(items).toBe(CONTROL_VARIANTS[variant]);
        expect(layout.controls.height).toBe(items * 44 + gaps);
        expect(layout.controlSize).toBe(44);
        layout.controlGroups.forEach(group => {
            expect(group.rect.width).toBe(44);
            expect(group.rect.x).toBe(layout.controls.x);
            expect(group.rect.y).toBeGreaterThanOrEqual(layout.topRow.y);
        });
        const lastBottom = rectBottom(layout.controlGroups[layout.controlGroups.length - 1].rect);
        expect(lastBottom).toBe(rectBottom(layout.controls));
        expect(lastBottom).toBeLessThanOrEqual(layout.attribution.y - 8);
        if (layout.scale) expect(lastBottom).toBeLessThanOrEqual(layout.scale.y - 8);
        if (layout.sheet) expect(lastBottom).toBeLessThanOrEqual(layout.sheet.y);
    });

    test.each(VIEWPORTS)('$width x $height: comparison labels and handle stay clear', viewport => {
        const layout = computeLayout(baseOptions(viewport, {
            compareActive: true,
            comparePosition: 50,
            hasActiveLayer: true,
            labelsVisible: true
        }));
        const { labels, handle, handleHitRect, labelsNotice } = layout;
        expect(labels).toBeTruthy();
        expect(handle).toBeTruthy();
        expect(handleHitRect).toBeTruthy();
        expect(handle.width).toBe(44);
        expect(handleHitRect.width).toBe(56);
        expect(handleHitRect.height).toBe(56);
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
        expectNoOverlap(labelsNotice, labels.left, 'labels notice vs left label');
        expectNoOverlap(labelsNotice, labels.right, 'labels notice vs right label');
        expectNoOverlap(labelsNotice, layout.timelineToggle, 'labels notice vs timeline entry');

        expectNoOverlap(layout.share, labels.left, 'share vs left label');
        expectNoOverlap(layout.share, labels.right, 'share vs right label');
        expectNoOverlap(layout.share, labelsNotice, 'share vs labels notice');
        expectNoOverlap(layout.share, handleHitRect, 'share vs handle');

        expectNoOverlap(handleHitRect, layout.search, 'handle vs search');
        expectNoOverlap(handleHitRect, layout.controls, 'handle vs controls');
        expectNoOverlap(handleHitRect, layout.panel, 'handle vs panel');
        expectNoOverlap(handleHitRect, layout.sheet, 'handle vs sheet');
        expectNoOverlap(handleHitRect, layout.timelineToggle, 'handle vs timeline entry');
        expectNoOverlap(handleHitRect, layout.timelinePanel, 'handle vs timeline panel');
        expectNoOverlap(handleHitRect, labels.left, 'handle vs left label');
        expectNoOverlap(handleHitRect, labels.right, 'handle vs right label');
        expectNoOverlap(handleHitRect, labelsNotice, 'handle vs labels notice');
        expectNoOverlap(handleHitRect, layout.logo, 'handle vs logo');
        expectNoOverlap(handleHitRect, layout.attribution, 'handle vs attribution');
        if (layout.preview) expectNoOverlap(handleHitRect, layout.preview, 'handle vs preview');
        expectInsideViewport(handleHitRect, viewport, 'handle hit rect');

        if (layout.compareExit) {
            expectNoOverlap(layout.compareExit, layout.search, 'compare exit vs search');
            expectNoOverlap(layout.compareExit, layout.share, 'compare exit vs share');
            expectNoOverlap(layout.compareExit, layout.controls, 'compare exit vs controls');
            expectNoOverlap(layout.compareExit, labels.left, 'compare exit vs left label');
            expectNoOverlap(layout.compareExit, labels.right, 'compare exit vs right label');
            expectInsideViewport(layout.compareExit, viewport, 'compare exit');
            expect(layout.compareExit.width).toBe(184);
            expect(layout.compareExit.x).toBe(rectRight(layout.search) + 12);
        } else {
            expect(layout.mode).toBe('sheet');
        }
    });

    test.each(VIEWPORTS)('$width x $height: open timeline replaces the trigger and stays clear', viewport => {
        const layout = computeLayout(baseOptions(viewport, {
            compareActive: true,
            comparePosition: 50,
            hasActiveLayer: true,
            labelsVisible: true,
            timelineOpen: true
        }));
        const { timelinePanel, timelineToggle, handleHitRect, labels, labelsNotice } = layout;
        expect(timelinePanel).toBeTruthy();
        expect(timelinePanel.height).toBeGreaterThan(0);
        expectInsideViewport(timelinePanel, viewport, 'timeline panel');
        expect(timelineToggle).toBeNull();

        if (layout.mode === 'sheet') {
            expect(layout.bottomSurface).toBe('timeline');
            expect(layout.sheet).toBeNull();
            expect(layout.timelineStrip).toEqual(timelinePanel);
            expect(layout.timelineStrip.height).toBeGreaterThanOrEqual(112);
            expect(layout.timelineStrip.x).toBe(layout.dockLeft);
            expect(layout.timelineStrip.width).toBe(layout.dockWidth);
        } else {
            expect(timelinePanel.width).toBeLessThanOrEqual(760);
            expect(timelinePanel.height).toBeLessThanOrEqual(112);
        }
        expectNoOverlap(timelinePanel, layout.search, 'timeline panel vs search');
        expectNoOverlap(timelinePanel, layout.share, 'timeline panel vs share');
        expectNoOverlap(timelinePanel, layout.controls, 'timeline panel vs controls');
        expectNoOverlap(timelinePanel, layout.sheet, 'timeline panel vs sheet');
        expectNoOverlap(timelinePanel, layout.panel, 'timeline panel vs panel');
        expectNoOverlap(timelinePanel, handleHitRect, 'timeline panel vs handle');
        expectNoOverlap(timelinePanel, labels.left, 'timeline panel vs left label');
        expectNoOverlap(timelinePanel, labels.right, 'timeline panel vs right label');
        expectNoOverlap(timelinePanel, labelsNotice, 'timeline panel vs labels notice');
        expectNoOverlap(timelinePanel, layout.logo, 'timeline panel vs logo');
        expectNoOverlap(timelinePanel, layout.attribution, 'timeline panel vs attribution');
        if (layout.preview) expectNoOverlap(timelinePanel, layout.preview, 'timeline panel vs preview');
        if (layout.scale) expectNoOverlap(timelinePanel, layout.scale, 'timeline panel vs scale');
        expect(rectBottom(handleHitRect)).toBeLessThanOrEqual(timelinePanel.y);
    });

    test.each(VIEWPORTS)('$width x $height: welcome surface is compact and clear', viewport => {
        const layout = computeLayout(baseOptions(viewport, { welcomeOpen: true }));
        expect(layout.welcome).toBeTruthy();
        expect(layout.bottomSurface).toBe('welcome');
        expect(layout.timelineToggle).toBeNull();
        expect(layout.timelinePanel).toBeNull();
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
            expect(layout.welcome.x).toBeGreaterThanOrEqual(232);
        }
        expect(layout.welcome.y).toBeGreaterThanOrEqual(layout.topRow.y + layout.topRow.height);
        if (layout.mode === 'sheet') {
            expect(layout.sheet).toBeNull();
            expect(layout.welcome.height).toBe(156);
            expect(rectBottom(layout.welcome)).toBe(viewport.height);
            expect(layout.welcome.x).toBe(layout.dockLeft);
            expect(layout.welcome.width).toBe(layout.dockWidth);
        } else {
            expect(layout.welcome.width).toBe(360);
            expect(layout.welcome.height).toBe(156);
        }
    });
});

describe('responsive positions and ownership', () => {
    test('sheet-layout positions at 390 x 844 (idle and active)', () => {
        const idle = computeLayout({ width: 390, height: 844 });
        expect(idle.mode).toBe('sheet');
        expect(idle.controlSize).toBe(44);
        expect(idle.share).toEqual({ x: 8, y: 8, width: 44, height: 44 });
        expect(idle.search).toEqual({ x: 60, y: 8, width: 266, height: 44 });
        expect(idle.controls).toEqual({ x: 338, y: 8, width: 44, height: 228 });
        expect(idle.controlVariant).toBe('compact');
        expect(idle.sheet).toEqual({ x: 0, y: 780, width: 390, height: 64 });
        expect(idle.bottomSurface).toBe('idle-sheet');
        expect(idle.bottomOccupied).toBe(64);
        expect(idle.bottomEdge).toBe(780);
        expect(idle.attribution).toEqual({ x: 338, y: 732, width: 44, height: 44 });
        expect(idle.logo.x).toBe(8);
        expect(idle.logo.y).toBe(732);
        expect(idle.scale).toBeNull();

        const active = computeLayout({ width: 390, height: 844, hasActiveLayer: true });
        expect(active.bottomSurface).toBe('active-sheet');
        expect(active.sheet.height).toBe(152);
        expect(active.sheet.y).toBe(692);
        expect(active.bottomOccupied).toBe(152);
        expect(active.bottomEdge).toBe(692);
        expect(active.attribution.y).toBe(644);
    });

    test('tablet sheet is 560 px wide and starts at x = 104 at 768 x 1024', () => {
        const layout = computeLayout({ width: 768, height: 1024 });
        expect(layout.dockLeft).toBe(104);
        expect(layout.dockWidth).toBe(560);
        expect(layout.sheet).toMatchObject({ x: 104, width: 560, height: 64 });
        expect(layout.timelineStrip).toBeNull();
        const timeline = computeLayout({ width: 768, height: 1024, timelineOpen: true });
        expect(timeline.timelineStrip).toMatchObject({ x: 104, width: 560, height: 112 });
    });

    test('panel-layout positions at 1440 x 900 with the panel closed by default', () => {
        const layout = computeLayout({ width: 1440, height: 900, touch: false });
        expect(layout.mode).toBe('panel');
        expect(layout.panel).toBeNull();
        expect(layout.panelOpen).toBe(false);
        expect(layout.search).toEqual({ x: 144, y: 12, width: 420, height: 44 });
        expect(layout.share).toEqual({ x: 1328, y: 12, width: 44, height: 44 });
        expect(layout.controls).toEqual({ x: 1384, y: 12, width: 44, height: 368 });
        expect(layout.controlVariant).toBe('complete');
        expect(layout.controlGroups.map(group => group.id)).toEqual(['navigation', 'view', 'extra']);
        expect(layout.preview).toEqual({ x: 0, y: 844, width: 220, height: 56 });
        expect(layout.logo.x).toBe(232);
        expect(layout.timelineToggle).toEqual({ x: 660, y: 772, width: 120, height: 44 });
        expect(layout.scale).toEqual({ x: 1318, y: 826, width: 110, height: 18 });
    });

    test('desktop compact attribution keeps a 44 x 44 target with 4 px bottom clearance', () => {
        const layout = computeLayout({ width: 1440, height: 900, attributionCompact: true });
        expect(layout.attributionCompact).toBe(true);
        expect(layout.attribution).toEqual({ x: 1440 - 12 - 44, y: 900 - 4 - 44, width: 44, height: 44 });
        expect(rectBottom(layout.attribution)).toBe(900 - 4);
        expectNoOverlap(layout.controls, layout.attribution);
    });

    test('panel open moves the search field and keeps the panel open state explicit', () => {
        const layout = computeLayout({ width: 1440, height: 900, panelOpen: true });
        expect(layout.panel).toEqual({ x: 12, y: 12, width: 300, height: 820 });
        expect(layout.search.x).toBe(324);
        expect(layout.search.width).toBe(420);
        expect(layout.share.x).toBe(1328);
        expect(layout.timelineToggle.x).toBe(340 + Math.round((760 - 120) / 2));
    });

    test('requested panel stays open during comparison and reserves the exit action', () => {
        const layout = computeLayout({
            width: 1440,
            height: 900,
            panelOpen: true,
            compareActive: true,
            hasActiveLayer: true
        });
        expect(layout.panel).toEqual({ x: 12, y: 12, width: 300, height: 820 });
        expect(layout.search.x).toBe(324);
        expect(layout.compareExit).toBeTruthy();
        expect(layout.compareExit.x).toBe(layout.search.x + layout.search.width + 12);
        expect(layout.controlVariant).toBe('compact');
        const closed = computeLayout({
            width: 1440,
            height: 900,
            panelOpen: false,
            compareActive: true,
            hasActiveLayer: true
        });
        expect(closed.panel).toBeNull();
        expect(closed.search.x).toBe(144);
    });

    test('preview reservations exist unconditionally at widths 900-1023 and respect clearance', () => {
        [900, 960, 1023].forEach(width => {
            const height = width < 1024 ? 1200 : 768;
            const layout = computeLayout({ width, height, panelOpen: width >= 1024 });
            expect(layout.preview, `${width}`).toEqual({
                x: 0, y: height - 56, width: 220, height: 56
            });
        });
        const portrait = computeLayout({ width: 900, height: 1200 });
        expect(portrait.mode).toBe('sheet');
        expect(portrait.dockLeft).toBe(232);
        expect(portrait.dockWidth).toBe(560);
        expect(portrait.sheet.x).toBe(232);
        const panel = computeLayout({ width: 1024, height: 768, panelOpen: true });
        expect(panel.panel.x).toBe(12);
        expect(rectBottom(panel.panel)).toBeLessThanOrEqual(panel.preview.y - 12);
        expect(panel.logo.x).toBe(232);
    });

    test('safe-area insets shift geometry without double-counting', () => {
        const insets = { top: 44, right: 10, bottom: 34, left: 12 };
        const layout = computeLayout({ width: 390, height: 844, safeInsets: insets, hasActiveLayer: true });
        expect(layout.safeInsets).toEqual(insets);
        expect(layout.topInset).toBe(44);
        expect(layout.topRow.y).toBe(52);
        expect(layout.share.x).toBe(20);
        expect(layout.search.x).toBe(72);
        expect(layout.search.width).toBe(390 - 12 - 10 - 124);
        expect(layout.controls.x).toBe(390 - 10 - 8 - 44);
        expect(layout.sheet.height).toBe(152 + 34);
        expect(layout.bottomOccupied).toBe(186);
        expect(layout.attribution.x).toBe(390 - 10 - 8 - 44);
        expect(layout.logo.x).toBe(12 + 8);
        // Preview top inset is only applied below 900px.
        const narrow = computeLayout({ width: 390, height: 844, topInset: 40 });
        expect(narrow.topRow.y).toBe(48);
        const wide = computeLayout({ width: 1024, height: 768, topInset: 40 });
        expect(wide.topRow.y).toBe(12);
    });

    test('panel layout follows safe insets and preview rules', () => {
        const layout = computeLayout({
            width: 1024,
            height: 768,
            panelOpen: true,
            safeInsets: { top: 20, right: 16, bottom: 12, left: 8 }
        });
        expect(layout.topRow.y).toBe(20 + 12);
        expect(layout.panel.x).toBe(8 + 12);
        expect(layout.panel.y).toBe(32);
        expect(layout.search.x).toBe(8 + 324);
        expect(layout.share.x).toBe(1024 - 16 - 112);
        expect(layout.controls.x).toBe(1024 - 16 - 12 - 44);
        // width >= 900 reserves the bottom-left preview and logo moves to x = 232.
        expect(layout.logo.x).toBe(232);
        expect(layout.attribution.x + layout.attribution.width).toBe(1024 - 16 - 12);
        expect(layout.scale.x + layout.scale.width).toBe(1024 - 16 - 12);
        expect(layout.scale.y + layout.scale.height).toBe(768 - 12 - 56);
    });

    test('bottom surface resolver: one bottom owner at a time', () => {
        expect(computeLayout({ width: 390, height: 844 }).bottomSurface).toBe('idle-sheet');
        expect(computeLayout({ width: 390, height: 844, hasActiveLayer: true }).bottomSurface).toBe('active-sheet');
        expect(computeLayout({ width: 390, height: 844, sheetState: 'half' }).bottomSurface).toBe('catalog');
        expect(computeLayout({ width: 390, height: 844, timelineOpen: true }).bottomSurface).toBe('timeline');
        expect(computeLayout({ width: 390, height: 844, welcomeOpen: true }).bottomSurface).toBe('welcome');
        expect(computeLayout({ width: 390, height: 844, welcomeOpen: true, compareActive: true, hasActiveLayer: true }).bottomSurface)
            .toBe('active-sheet');
        expect(computeLayout({ width: 1440, height: 900 }).bottomSurface).toBe('desktop');
        // Expanded sheet wins over a pending timeline state.
        const catalog = computeLayout({ width: 390, height: 844, sheetState: 'full', timelineOpen: true });
        expect(catalog.bottomSurface).toBe('catalog');
        expect(catalog.timelinePanel).toBeNull();
    });

    test('sheet snap heights use the new 64/152, 45% and 80% geometry', () => {
        const half = computeLayout({ width: 390, height: 844, sheetState: 'half' });
        expect(half.sheet.height).toBe(380);
        expect(half.bottomOccupied).toBe(380);
        const full = computeLayout({ width: 390, height: 844, sheetState: 'full' });
        expect(full.sheet.height).toBe(675);
        expect(full.sheet.y).toBe(169);
        expect(full.controlVariant).toBe('hidden');
        const active = computeLayout({ width: 390, height: 844, hasActiveLayer: true });
        expect(active.sheet.height).toBe(152);
        expect(active.sheet.y).toBe(692);
    });

    test('adaptive control variants across heights and states', () => {
        expect(computeLayout({ width: 1440, height: 900 }).controlVariant).toBe('complete');
        expect(computeLayout({ width: 844, height: 390 }).controlVariant).toBe('compact');
        expect(computeLayout({ width: 768, height: 260 }).controlVariant).toBe('zoom');
        expect(computeLayout({ width: 768, height: 200 }).controlVariant).toBe('menu');
        expect(computeLayout({ width: 768, height: 110 }).controlVariant).toBe('hidden');
        expect(computeLayout({ width: 390, height: 844 }).controlVariant).toBe('compact');
        expect(computeLayout({
            width: 1440, height: 900, compareActive: true, hasActiveLayer: true
        }).controlVariant).toBe('compact');
        expect(computeLayout({
            width: 390, height: 844, sheetState: 'full'
        }).controlVariant).toBe('hidden');
        expect(computeLayout({
            width: 1440, height: 900, dialogOpen: true
        }).controlVariant).toBe('hidden');

        const zoom = computeLayout({ width: 768, height: 260 });
        expect(zoom.controls.height).toBe(140);
        expect(zoom.controlGroups.map(group => group.id)).toEqual(['zoom', 'more']);
        expect(zoom.controlGroups[0].rect.height).toBe(88);
        const menu = computeLayout({ width: 768, height: 200 });
        expect(menu.controls.height).toBe(44);
        expect(menu.controlGroups).toHaveLength(1);
        expect(menu.controlGroups[0].items).toEqual(['more']);
    });

    test('comparison handle centres and hit rectangles match the specification', () => {
        const cases = [
            { width: 375, height: 667, x: 187.5, active: 278, timeline: 298 },
            { width: 390, height: 844, x: 195, active: 366, timeline: 386 },
            { width: 768, height: 1024, x: 384, active: 456, timeline: 476 },
            { width: 1440, height: 900, x: 720, active: 432, timeline: 398 }
        ];
        cases.forEach(item => {
            const active = computeLayout({
                width: item.width,
                height: item.height,
                compareActive: true,
                comparePosition: 50,
                hasActiveLayer: true
            });
            expect(active.handleCenter.x, `${item.width} x`).toBe(item.x);
            expect(active.handleCenter.y, `${item.width} active y`).toBe(item.active);
            const withTimeline = computeLayout({
                width: item.width,
                height: item.height,
                compareActive: true,
                comparePosition: 50,
                hasActiveLayer: true,
                timelineOpen: true
            });
            expect(withTimeline.handleCenter.y, `${item.width} timeline y`).toBe(item.timeline);
        });
    });

    test('comparison handle hit rectangles stay fully reachable at 0%, 50% and 100%', () => {
        [0, 50, 100].forEach(position => {
            const layout = computeLayout({
                width: 390,
                height: 844,
                compareActive: true,
                comparePosition: position,
                hasActiveLayer: true
            });
            expect(layout.handleHitRect.width).toBe(56);
            expect(layout.handleHitRect.height).toBe(56);
            expect(layout.handleHitRect.x).toBeGreaterThanOrEqual(0);
            expect(rectRight(layout.handleHitRect)).toBeLessThanOrEqual(390);
            expect(layout.handleCenter.x).toBeGreaterThanOrEqual(28);
            expect(layout.handleCenter.x).toBeLessThanOrEqual(362);
            expect(layout.handle.x + 22).toBe(layout.handleHitRect.x + 28);
        });
        const left = computeLayout({
            width: 390, height: 844, compareActive: true, comparePosition: 0, hasActiveLayer: true
        });
        expect(left.handleHitRect.x).toBe(0);
        const middle = computeLayout({
            width: 390, height: 844, compareActive: true, comparePosition: 50, hasActiveLayer: true
        });
        expect(middle.handleHitRect.x).toBe(195 - 28);
        const right = computeLayout({
            width: 390, height: 844, compareActive: true, comparePosition: 100, hasActiveLayer: true
        });
        expect(rectRight(right.handleHitRect)).toBe(390);
    });

    test('labels notice sits below the comparison labels during comparison', () => {
        const plain = computeLayout({
            width: 390, height: 844, labelsVisible: true
        });
        expect(plain.labelsNotice).toBeTruthy();
        expect(plain.labelsNotice.height).toBe(44);
        expect(plain.labelsNotice.width).toBeLessThanOrEqual(240);
        expect(plain.labelsNotice.y).toBe(plain.search.y + plain.search.height + 8);

        const compare = computeLayout({
            width: 390, height: 844, compareActive: true, comparePosition: 50,
            hasActiveLayer: true, labelsVisible: true
        });
        expect(compare.labelsNotice.y).toBe(compare.labels.top + compare.labels.height + 8);
    });

    test('desktop timeline/welcome/active summary share the bottom anchor and stay out of preview', () => {
        const base = { width: 1440, height: 900, touch: false };
        const toggle = computeLayout(base);
        expect(toggle.timelineToggle.y + toggle.timelineToggle.height).toBe(900 - 84);
        const open = computeLayout({ ...base, timelineOpen: true });
        expect(open.timelinePanel.height).toBe(112);
        expect(rectBottom(open.timelinePanel)).toBe(900 - 84);
        expect(open.timelineToggle).toBeNull();
        const welcome = computeLayout({ ...base, welcomeOpen: true });
        expect(rectBottom(welcome.welcome)).toBe(900 - 84);
        const summary = computeLayout({ ...base, hasActiveLayer: true });
        expect(summary.activeSummary).toBeTruthy();
        expect(summary.activeSummary.height).toBe(60);
        expect(summary.activeSummary.width).toBeLessThanOrEqual(440);
        expect(rectBottom(summary.activeSummary)).toBe(900 - 84);
        expectNoOverlap(summary.activeSummary, summary.controls);
        expectNoOverlap(summary.activeSummary, summary.preview);
        const comparing = computeLayout({ ...base, compareActive: true, hasActiveLayer: true });
        expect(comparing.activeSummary).toBeNull();
    });

    test('desktop bottom gap falls back on short usable heights and scale hides below 700', () => {
        const short = computeLayout({ width: 1024, height: 600 });
        expect(short.scale).toBeNull();
        expect(rectBottom(short.timelineToggle)).toBe(600 - 56);
        const tall = computeLayout({ width: 1024, height: 768 });
        expect(tall.scale).toBeTruthy();
        expect(rectBottom(tall.timelineToggle)).toBe(768 - 84);
    });

    test('short landscape timeline collapses to a 56 px strip', () => {
        const short = computeLayout({ width: 667, height: 320, timelineOpen: true });
        expect(short.mode).toBe('sheet');
        expect(short.timelinePanel.height).toBe(56);
    });

    test('search results height is limited by available layout space above chrome', () => {
        const short = computeLayout({ width: 844, height: 390 });
        expect(short.searchResultsMaxHeight).toBe(156);
        expect(short.searchResultsMaxHeight).toBeLessThanOrEqual(
            short.timelineToggle.y - (short.search.y + short.search.height)
        );
        expect(short.searchResults.top + short.searchResultsMaxHeight)
            .toBeLessThanOrEqual(short.timelineToggle.y - 8);
        expect(short.searchResults.top + short.searchResultsMaxHeight)
            .toBeLessThanOrEqual(short.attribution.y - 8);

        const mobile = computeLayout({ width: 390, height: 844 });
        expect(mobile.searchResultsMaxHeight).toBe(320);
        expect(mobile.searchResults.top + mobile.searchResultsMaxHeight)
            .toBeLessThanOrEqual(mobile.sheet.y - 8);
        expect(mobile.cssVars['--layout-search-results-max-height'])
            .toBe(`${mobile.searchResultsMaxHeight}px`);
    });

    test('layer info dialog avoids the panel, top row, credits and timeline trigger', () => {
        const short = computeLayout({ width: 844, height: 390, panelOpen: true });
        expect(short.layerInfo).toBeTruthy();
        expect(short.layerInfo.x).toBeGreaterThanOrEqual(rectRight(short.panel) + 12);
        expect(short.layerInfo.x + short.layerInfo.width).toBeLessThanOrEqual(844 - 12);
        expect(short.layerInfo.centerY - short.layerInfo.maxHeight / 2)
            .toBeGreaterThanOrEqual(short.topRow.y + short.topRow.height + 8 - 0.5);
        expect(short.layerInfo.centerY + short.layerInfo.maxHeight / 2)
            .toBeLessThanOrEqual(short.attribution.y - 8 + 0.5);
        expect(short.layerInfo.maxHeight).toBeGreaterThan(0);
        // A blocking dialog hides the desktop timeline trigger underneath it.
        const dialogOpen = computeLayout({ width: 844, height: 390, panelOpen: true, dialogOpen: true });
        expect(dialogOpen.timelineToggle).toBeNull();
        expect(dialogOpen.timelineVisible).toBe(false);

        const tablet = computeLayout({ width: 1024, height: 768, panelOpen: true });
        expect(tablet.layerInfo.x).toBeGreaterThanOrEqual(rectRight(tablet.panel) + 12);
        const desktop = computeLayout({ width: 1440, height: 900 });
        expect(desktop.layerInfo.x).toBe(Math.round((1440 - 420) / 2));
        expect(desktop.layerInfo.width).toBe(420);
        expect(desktop.cssVars['--layout-layer-info-left']).toBe(`${desktop.layerInfo.x}px`);
        expect(desktop.cssVars['--layout-layer-info-max-height'])
            .toBe(`${desktop.layerInfo.maxHeight}px`);
    });

    test('CSS variables mirror the computed geometry', () => {
        const layout = computeLayout({
            width: 390, height: 844, touch: true, compareActive: true,
            comparePosition: 50, timelineOpen: true, labelsVisible: true,
            hasActiveLayer: true, topInset: 20,
            safeInsets: { top: 10, right: 6, bottom: 12, left: 4 },
            viewportOffsetTop: 5, viewportOffsetLeft: 0
        });
        expect(layout.cssVars['--layout-viewport-height']).toBe('844px');
        expect(layout.cssVars['--layout-dock-left']).toBe(`${layout.dockLeft}px`);
        expect(layout.cssVars['--layout-dock-width']).toBe(`${layout.dockWidth}px`);
        expect(layout.cssVars['--layout-bottom-occupied']).toBe(`${layout.bottomOccupied}px`);
        expect(layout.cssVars['--layout-credit-bottom']).toBe(`${layout.bottomOccupied + 4}px`);
        expect(layout.cssVars['--layout-timeline-height']).toBe(`${layout.timelinePanel.height}px`);
        expect(layout.cssVars['--layout-handle-center-x']).toBe(`${layout.handleCenter.x}px`);
        expect(layout.cssVars['--layout-handle-center-y']).toBe(`${layout.handleCenter.y}px`);
        expect(layout.cssVars['--layout-search-left']).toBe(`${layout.search.x}px`);
        expect(layout.cssVars['--layout-search-width']).toBe(`${layout.search.width}px`);
        expect(layout.cssVars['--layout-share-left']).toBe(`${layout.share.x}px`);
        expect(layout.cssVars['--layout-labels-left']).toBe(`${layout.labelsNotice.x}px`);
        expect(layout.cssVars['--layout-labels-top']).toBe(`${layout.labelsNotice.y}px`);
        expect(layout.cssVars['--layout-compare-label-left']).toBe(`${layout.labels.leftEdge}px`);
        expect(layout.cssVars['--layout-compare-label-max-width']).toBe(`${layout.labels.maxWidth}px`);
        expect(layout.cssVars['--layout-timeline-left']).toBe(`${layout.timelinePanel.x}px`);
        expect(layout.cssVars['--layout-timeline-width']).toBe(`${layout.timelinePanel.width}px`);
        expect(layout.cssVars['--layout-viewport-offset-top']).toBe('5px');
    });

    test('handles zero-sized viewports without throwing', () => {
        const layout = computeLayout({});
        expect(layout.mode).toBe('sheet');
        expect(layout.search.width).toBe(0);
        expect(layout.cssVars['--layout-search-width']).toBe('0px');
        expect(layout.controlVariant).toBe('hidden');
    });
});
