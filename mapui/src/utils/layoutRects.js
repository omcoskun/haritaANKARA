// One pure geometry model for the whole map chrome (spec section 4). Map.jsx computes the
// layout from the viewport, safe areas and UI state, publishes the resulting CSS custom
// properties on .mapApp and passes the control variant to MapControls. The CSS therefore uses
// the same numbers the geometry tests check.
//
// Layout modes (see utils/viewport.js):
// - "sheet": phones (< 768px) and portrait tablets (< 1024px wide, height > width)
// - "panel": landscape tablets and desktop
//
// Preview environment:
// - width < 900: the preview host reserves a top strip through --app-top-inset
// - width >= 900: a 220x56 rectangle in the bottom-left corner is reserved unconditionally.
import {
    isSheetViewport,
    normalizeSheetState,
    sheetHeights
} from './viewport';

export const LAYOUT_CONSTANTS = Object.freeze({
    sheetGutter: 8,
    panelGutter: 12,
    panelLeft: 12,
    panelWidth: 300,
    panelGap: 12,
    panelBottomReserveMin: 68,
    panelBottomExtra: 56,
    menuButtonWidth: 120,
    topRowHeight: 44,
    searchMaxWidth: 420,
    searchResultsMaxHeight: 320,
    searchResultsUsableFraction: 0.4,
    searchResultsWrapper: 18,
    searchResultsClearance: 8,
    sheetSearchLeft: 60,
    sheetSearchRightReserve: 124,
    sheetSearchGap: 12,
    controlsRightSheet: 8,
    controlsRightPanel: 12,
    controlsGroupGap: 8,
    controlSize: 44,
    compareExitWidth: 184,
    compareExitGap: 12,
    compareExitReserve: 196,
    compareLabelHeight: 28,
    compareLabelGap: 8,
    compareLabelInset: 12,
    compareLabelBelowTopRow: 8,
    compareHandleSize: 44,
    compareHandleHitSize: 56,
    compareHandleEdgeMargin: 28,
    compareHandleMinSpan: 56,
    timelineToggleWidth: 120,
    timelineToggleHeight: 44,
    timelineHeight: 112,
    timelineShortHeight: 56,
    timelineShortUsableThreshold: 340,
    timelineMaxWidth: 760,
    timelineBottomGap: 84,
    timelineBottomGapShort: 56,
    welcomeDesktopWidth: 360,
    welcomeDesktopHeight: 156,
    welcomeSheetHeight: 156,
    labelsNoticeWidth: 240,
    labelsNoticeHeight: 44,
    labelsNoticeGap: 8,
    layerInfoWidth: 420,
    layerInfoMaxHeight: 640,
    layerInfoClearance: 8,
    toastGap: 8,
    toastMaxWidth: 420,
    previewMinWidth: 900,
    previewWidth: 220,
    previewHeight: 56,
    previewGap: 12,
    previewDockLeft: 232,
    sheetMaxWidth: 560,
    activeSummaryMaxWidth: 440,
    activeSummaryHeight: 60,
    logoLeftSheet: 8,
    logoLeftPreview: 232,
    logoWidth: 88,
    logoHeight: 23,
    logoTargetHeight: 44,
    creditRowHeight: 48,
    creditBottomClearance: 4,
    attributionCompactSize: 44,
    attributionExpandedMaxWidth: 360,
    attributionExpandedMinWidth: 160,
    attributionMargin: 12,
    scaleHeight: 18,
    scaleWidth: 110,
    scaleMargin: 12,
    scaleBottomOffset: 56,
    scaleMinUsableHeight: 700,
    panelBottomOffset: 48,
    previewTopMinWidth: 900
});

export const CONTROL_VARIANTS = Object.freeze({
    complete: 8,
    compact: 5,
    zoom: 2,
    menu: 1,
    hidden: 0
});

const CONTROL_GROUP_DEFS = {
    complete: [
        { id: 'navigation', items: ['zoomIn', 'zoomOut', 'north'] },
        { id: 'view', items: ['locate', 'fullscreen'] },
        { id: 'extra', items: ['home', 'labels', 'more'] }
    ],
    compact: [
        { id: 'navigation', items: ['zoomIn', 'zoomOut', 'north'] },
        { id: 'secondary', items: ['locate', 'more'] }
    ],
    zoom: [
        { id: 'zoom', items: ['zoomIn', 'zoomOut'] },
        { id: 'more', items: ['more'] }
    ],
    menu: [
        { id: 'more', items: ['more'] }
    ],
    hidden: []
};

function nonNegative(value, fallback = 0) {
    const numeric = Number(value);
    return Number.isFinite(numeric) && numeric > 0 ? Math.round(numeric) : fallback;
}

function clampNumber(value, fallback, min, max) {
    const numeric = Number(value);
    const safeMin = Math.min(min, max);
    const safeMax = Math.max(min, max);
    if (!Number.isFinite(numeric)) return Math.min(safeMax, Math.max(safeMin, fallback));
    return Math.min(safeMax, Math.max(safeMin, numeric));
}

export function makeRect(x, y, width, height) {
    return { x, y, width, height };
}

export function rectRight(rect) {
    return rect ? rect.x + rect.width : 0;
}

export function rectBottom(rect) {
    return rect ? rect.y + rect.height : 0;
}

// True when the two rectangles share a positive area. Touching edges do not count.
export function rectsIntersect(a, b, gap = 0) {
    if (!a || !b || a.width <= 0 || a.height <= 0 || b.width <= 0 || b.height <= 0) return false;
    return (
        a.x < b.x + b.width + gap
        && a.x + a.width + gap > b.x
        && a.y < b.y + b.height + gap
        && a.y + a.height + gap > b.y
    );
}

export function rectIsInside(rect, container, tolerance = 0) {
    if (!rect || !container) return true;
    return (
        rect.x >= container.x - tolerance
        && rect.y >= container.y - tolerance
        && rect.x + rect.width <= container.x + container.width + tolerance
        && rect.y + rect.height <= container.y + container.height + tolerance
    );
}

// One explicit owner for the mobile bottom anchor (spec 10.1).
export function resolveBottomSurface({
    sheetMode = false,
    welcomeOpen = false,
    timelineOpen = false,
    sheetState = 'collapsed',
    hasActiveLayer = false,
    compareActive = false
} = {}) {
    if (welcomeOpen && !compareActive) {
        return 'welcome';
    }

    if (sheetMode && sheetState !== 'collapsed') {
        return 'catalog';
    }

    if (timelineOpen) {
        return 'timeline';
    }

    if (sheetMode) {
        return hasActiveLayer
            ? 'active-sheet'
            : 'idle-sheet';
    }

    return 'desktop';
}

function buildCssVars(values) {
    const C = LAYOUT_CONSTANTS;
    const defaults = {
        '--sheet-height': '0px',
        '--layout-viewport-height': '0px',
        '--layout-viewport-offset-top': '0px',
        '--layout-viewport-offset-left': '0px',
        '--layout-safe-bottom': '0px',
        '--layout-dock-left': '0px',
        '--layout-dock-width': '0px',
        '--layout-bottom-occupied': '0px',
        '--layout-credit-bottom': `${C.creditBottomClearance}px`,
        '--layout-top-row-top': `${C.panelGutter}px`,
        '--layout-top-row-offset': `${C.panelGutter}px`,
        '--layout-top-row-height': `${C.topRowHeight}px`,
        '--layout-search-left': '12px',
        '--layout-search-width': '320px',
        '--layout-search-results-max-height': '0px',
        '--layout-layer-info-left': '0px',
        '--layout-layer-info-top': '0px',
        '--layout-layer-info-width': `${C.layerInfoWidth}px`,
        '--layout-layer-info-max-height': '0px',
        '--layout-share-left': '8px',
        '--layout-share-top': `${C.panelGutter}px`,
        '--layout-compare-exit-left': '0px',
        '--layout-compare-exit-width': `${C.compareExitWidth}px`,
        '--layout-controls-right': `${C.controlsRightPanel}px`,
        '--layout-controls-top': `${C.panelGutter}px`,
        '--layout-control-size': `${C.controlSize}px`,
        '--layout-control-group-gap': `${C.controlsGroupGap}px`,
        '--layout-panel-left': `${C.panelLeft}px`,
        '--layout-panel-top': `${C.panelGutter}px`,
        '--layout-panel-width': `${C.panelWidth}px`,
        '--layout-panel-max-height': '0px',
        '--layout-panel-bottom-reserve': `${C.panelBottomReserveMin}px`,
        '--layout-logo-left': '12px',
        '--layout-attribution-right': '12px',
        '--layout-scale-right': '12px',
        '--layout-scale-bottom': '56px',
        '--layout-labels-left': '12px',
        '--layout-labels-top': '64px',
        '--layout-labels-top-offset': '64px',
        '--layout-compare-label-left': '12px',
        '--layout-compare-label-right': '12px',
        '--layout-compare-label-top': '64px',
        '--layout-compare-label-top-offset': '64px',
        '--layout-compare-label-max-width': '0px',
        '--layout-handle-center-x': '50%',
        '--layout-handle-center-y': '50%',
        '--layout-timeline-left': '0px',
        '--layout-timeline-width': '0px',
        '--layout-timeline-panel-width': '0px',
        '--layout-timeline-height': `${C.timelineHeight}px`,
        '--layout-timeline-bottom': `${C.panelGutter}px`,
        '--layout-timeline-toggle-width': `${C.timelineToggleWidth}px`,
        '--layout-timeline-toggle-height': `${C.timelineToggleHeight}px`,
        '--layout-timeline-max-height': '0px',
        '--layout-welcome-left': '0px',
        '--layout-welcome-bottom': '0px',
        '--layout-welcome-width': '0px',
        '--layout-welcome-height': '0px',
        '--layout-welcome-max-height': '0px',
        '--layout-toast-top': '64px',
        '--layout-toast-top-offset': '64px',
        '--layout-toast-center-x': '50%'
    };
    return { ...defaults, ...values };
}

function emptyLayout(width, height, topInset, safeInsets) {
    const zero = makeRect(0, 0, 0, 0);
    return {
        mode: 'sheet',
        touch: true,
        viewport: { width, height },
        topInset,
        safeInsets,
        controlSize: LAYOUT_CONSTANTS.controlSize,
        controlsCollapsed: false,
        controlsHidden: true,
        controlVariant: 'hidden',
        sheetHeight: 0,
        sheetTop: Math.max(0, height),
        visibleMap: zero,
        topRow: zero,
        search: zero,
        share: null,
        compareExit: null,
        controls: null,
        controlGroups: [],
        sheet: null,
        panel: null,
        labels: null,
        labelsNotice: null,
        handle: null,
        handleHitRect: null,
        handleCenter: null,
        welcome: null,
        timelineVisible: false,
        timelineToggle: null,
        timelinePanel: null,
        timelineStrip: null,
        logo: zero,
        attribution: zero,
        scale: null,
        preview: null,
        activeSummary: null,
        layerInfo: null,
        searchResults: { maxHeight: 0, bottomLimit: 0, top: 0 },
        searchResultsMaxHeight: 0,
        bottomSurface: 'idle-sheet',
        bottomOccupied: 0,
        bottomEdge: Math.max(0, height),
        dockLeft: 0,
        dockWidth: 0,
        cssVars: buildCssVars({
            '--layout-viewport-height': `${height}px`,
            '--layout-search-width': '0px',
            '--layout-timeline-width': '0px',
            '--layout-timeline-panel-width': '0px',
            '--layout-welcome-width': '0px'
        })
    };
}

export function computeLayout(options = {}) {
    const C = LAYOUT_CONSTANTS;
    const width = nonNegative(options.width);
    const height = nonNegative(options.height);
    const previewTopInset = Math.max(0, Number(options.topInset) || 0);
    const inputInsets = options.safeInsets && typeof options.safeInsets === 'object'
        ? options.safeInsets
        : {};
    const safeInsets = {
        top: Math.max(0, Number(inputInsets.top !== undefined ? inputInsets.top : options.safeTop) || 0),
        right: Math.max(0, Number(inputInsets.right !== undefined ? inputInsets.right : options.safeRight) || 0),
        bottom: Math.max(0, Number(inputInsets.bottom !== undefined ? inputInsets.bottom : options.safeBottom) || 0),
        left: Math.max(0, Number(inputInsets.left !== undefined ? inputInsets.left : options.safeLeft) || 0)
    };
    const { top: safeTop, right: safeRight, bottom: safeBottom, left: safeLeft } = safeInsets;
    const previewTopApplies = width < C.previewTopMinWidth;
    const topInset = safeTop + (previewTopApplies ? previewTopInset : 0);
    if (width === 0 || height === 0) return emptyLayout(width, height, topInset, safeInsets);

    const sheetMode = isSheetViewport(width, height);
    const touch = options.touch === undefined ? sheetMode : Boolean(options.touch);
    const compareActive = Boolean(options.compareActive);
    const panelRequested = options.panelOpen === undefined ? false : Boolean(options.panelOpen);
    // Entering comparison closes the panel once (Map.jsx); the user may reopen the catalog
    // while comparing, in which case the comparison controls step aside until they return.
    const panelOpen = !sheetMode && panelRequested;
    const sheetState = normalizeSheetState(options.sheetState);
    const hasActiveLayer = options.hasActiveLayer !== undefined
        ? Boolean(options.hasActiveLayer)
        : Number(options.openLayerCount) > 0;
    const previewReserved = width >= C.previewMinWidth;
    const gap = sheetMode ? C.sheetGutter : C.panelGutter;
    const usableHeight = Math.max(0, height - topInset - safeBottom);
    const topRowY = topInset + gap; // Y
    const topRowHeight = C.topRowHeight;
    const topRowBottom = topRowY + topRowHeight;

    const heights = sheetMode
        ? sheetHeights({
            viewportHeight: height,
            topInset,
            safeBottom,
            hasActiveLayer,
            measuredCollapsedHeight: options.sheetCollapsedContentHeight
        })
        : null;
    const sheetHeight = sheetMode
        ? Math.min(height, Math.max(0, heights[sheetState]))
        : 0;

    // Mobile dock geometry (spec 4.5).
    const minDockLeft = previewReserved ? Math.max(safeLeft, C.previewDockLeft) : safeLeft;
    const dockWidth = Math.max(0, Math.min(C.sheetMaxWidth, width - minDockLeft - safeRight));
    const dockLeft = Math.min(
        width - safeRight - dockWidth,
        Math.max(minDockLeft, Math.round((width - dockWidth) / 2))
    );

    const preview = previewReserved
        ? makeRect(0, height - C.previewHeight, C.previewWidth, C.previewHeight)
        : null;

    const comparePosition = clampNumber(options.comparePosition, 50, 0, 100);
    const labelsVisible = Boolean(options.labelsVisible);
    const welcomeRequested = Boolean(options.welcomeOpen);
    const welcomeVisible = welcomeRequested
        && !compareActive
        && (!sheetMode || sheetState === 'collapsed');
    const timelineRequestedOpen = Boolean(options.timelineOpen);
    const measuredWelcomeHeight = nonNegative(options.welcomeHeight, 0);
    const welcomeSheetHeight = Math.min(
        height,
        Math.max(C.welcomeSheetHeight, measuredWelcomeHeight) + safeBottom
    );
    const welcomeDesktopHeight = Math.min(
        height,
        Math.max(C.welcomeDesktopHeight, measuredWelcomeHeight)
    );
    const timelineContentHeight = usableHeight < C.timelineShortUsableThreshold
        ? C.timelineShortHeight
        : C.timelineHeight;
    const timelineMobileHeight = Math.min(height, timelineContentHeight + safeBottom);

    const bottomSurface = resolveBottomSurface({
        sheetMode,
        welcomeOpen: welcomeVisible,
        timelineOpen: timelineRequestedOpen,
        sheetState,
        hasActiveLayer,
        compareActive
    });

    let bottomOccupied;
    if (sheetMode) {
        if (bottomSurface === 'welcome') bottomOccupied = welcomeSheetHeight;
        else if (bottomSurface === 'timeline') bottomOccupied = timelineMobileHeight;
        else bottomOccupied = sheetHeight;
    } else {
        bottomOccupied = safeBottom;
    }
    bottomOccupied = Math.max(0, Math.min(height, bottomOccupied));
    const bottomEdge = height - bottomOccupied;

    const sheetVisible = sheetMode
        && (bottomSurface === 'catalog' || bottomSurface === 'active-sheet' || bottomSurface === 'idle-sheet');
    const sheet = sheetVisible
        ? makeRect(dockLeft, height - sheetHeight, dockWidth, sheetHeight)
        : null;

    // Panel geometry (spec 4.6). The desktop panel initially remains closed.
    const panelBottomReserve = previewReserved
        ? Math.max(C.panelBottomReserveMin, safeBottom + C.panelBottomExtra)
        : safeBottom + C.panelBottomExtra;
    const panel = panelOpen
        ? makeRect(
            safeLeft + C.panelLeft,
            topRowY,
            C.panelWidth,
            Math.max(0, height - topRowY - panelBottomReserve)
        )
        : null;
    const panelRightEdge = panel ? rectRight(panel) : 0;

    // Credits: target row starts at bottomEdge - 48 on sheet layouts and within the bottom
    // 48 px on panel layouts.
    const creditBottomReserve = sheetMode ? bottomOccupied : safeBottom;
    const creditRowTop = Math.max(0, height - creditBottomReserve - C.creditRowHeight);
    const logo = sheetMode
        ? makeRect(safeLeft + C.logoLeftSheet, creditRowTop, C.logoWidth, C.logoTargetHeight)
        : makeRect(
            previewReserved ? C.logoLeftPreview : safeLeft + C.panelGutter,
            creditRowTop,
            C.logoWidth,
            C.logoTargetHeight
        );

    let attribution;
    let attributionCompact = false;
    if (sheetMode) {
        attributionCompact = true;
        attribution = makeRect(
            width - safeRight - C.sheetGutter - C.attributionCompactSize,
            creditRowTop,
            C.attributionCompactSize,
            C.attributionCompactSize
        );
    } else if (options.attributionCompact === true) {
        attributionCompact = true;
        attribution = makeRect(
            width - safeRight - C.attributionMargin - C.attributionCompactSize,
            creditRowTop,
            C.attributionCompactSize,
            C.attributionCompactSize
        );
    } else {
        const available = width - safeRight - C.attributionMargin
            - (logo.x + logo.width + C.panelGap);
        const expandedWidth = Math.min(C.attributionExpandedMaxWidth, Math.max(0, available));
        if (expandedWidth < C.attributionExpandedMinWidth) {
            attributionCompact = true;
            attribution = makeRect(
                width - safeRight - C.attributionMargin - C.attributionCompactSize,
                creditRowTop,
                C.attributionCompactSize,
                C.attributionCompactSize
            );
        } else {
            attribution = makeRect(
                width - safeRight - C.attributionMargin - expandedWidth,
                creditRowTop,
                expandedWidth,
                C.attributionCompactSize
            );
        }
    }

    const scale = (!sheetMode && usableHeight >= C.scaleMinUsableHeight)
        ? makeRect(
            width - safeRight - C.scaleMargin - C.scaleWidth,
            height - safeBottom - C.scaleBottomOffset - C.scaleHeight,
            C.scaleWidth,
            C.scaleHeight
        )
        : null;

    // Top row: share, search, compare exit and the control column.
    const controlSize = C.controlSize;
    const controlsRight = sheetMode ? safeRight + C.controlsRightSheet : safeRight + C.controlsRightPanel;
    const controlsLeft = width - controlsRight - controlSize;
    const share = sheetMode
        ? makeRect(safeLeft + C.sheetGutter, topRowY, controlSize, controlSize)
        : makeRect(width - safeRight - 112, topRowY, controlSize, controlSize);

    let searchLeft;
    let searchWidth;
    if (sheetMode) {
        searchLeft = safeLeft + C.sheetSearchLeft;
        searchWidth = Math.max(0, Math.min(
            C.searchMaxWidth,
            width - safeLeft - safeRight - C.sheetSearchRightReserve
        ));
    } else {
        searchLeft = panelOpen ? safeLeft + 324 : safeLeft + 144;
        const controlsForSearchLeft = width - safeRight - C.controlsRightPanel - controlSize;
        const shareLeft = controlsForSearchLeft - 12 - controlSize;
        const searchRight = shareLeft - 12;
        const compareReserve = compareActive ? C.compareExitReserve : 0;
        searchWidth = Math.max(0, Math.min(
            C.searchMaxWidth,
            searchRight - searchLeft - compareReserve
        ));
    }
    const search = makeRect(searchLeft, topRowY, searchWidth, topRowHeight);
    const compareExit = (compareActive && !sheetMode)
        ? makeRect(searchLeft + searchWidth + C.compareExitGap, topRowY, C.compareExitWidth, topRowHeight)
        : null;

    // Comparison labels (spec 9.6): calculate available width separately for both sides.
    const labelTop = topRowBottom + C.compareLabelBelowTopRow;
    const labelLeftEdge = safeLeft + C.compareLabelInset;
    const labelRightEdge = Math.max(
        labelLeftEdge,
        (controlsLeft - C.compareLabelInset)
    );
    const dividerX = (width * comparePosition) / 100;
    const maxHandleX = Math.max(safeLeft + C.compareHandleEdgeMargin, width - safeRight - C.compareHandleEdgeMargin);
    const handleXBase = clampNumber(
        dividerX,
        width / 2,
        safeLeft + C.compareHandleEdgeMargin,
        maxHandleX
    );
    let labels = null;
    if (compareActive) {
        const leftAvailable = Math.max(0, dividerX - C.compareLabelGap - labelLeftEdge);
        const rightAvailable = Math.max(0, labelRightEdge - dividerX - C.compareLabelGap);
        labels = {
            top: labelTop,
            height: C.compareLabelHeight,
            maxWidth: Math.max(0, Math.min(leftAvailable, rightAvailable)),
            leftEdge: labelLeftEdge,
            rightEdge: labelRightEdge,
            left: makeRect(labelLeftEdge, labelTop, leftAvailable, C.compareLabelHeight),
            right: makeRect(
                labelRightEdge - rightAvailable,
                labelTop,
                rightAvailable,
                C.compareLabelHeight
            )
        };
    }

    const noticeTop = compareActive
        ? labelTop + C.compareLabelHeight + C.labelsNoticeGap
        : topRowBottom + C.labelsNoticeGap;
    const noticeLeft = searchLeft;
    const noticeMaxRight = (controlsLeft - C.panelGutter) || (width - safeRight - C.panelGutter);
    const labelsNotice = labelsVisible
        ? makeRect(
            noticeLeft,
            noticeTop,
            Math.min(
                C.labelsNoticeWidth,
                Math.max(0, Math.min(noticeMaxRight, width - safeRight - C.panelGutter) - noticeLeft)
            ),
            C.labelsNoticeHeight
        )
        : null;

    // Desktop bottom controls (spec 4.7): timeline, active summary or welcome end here.
    const bottomGap = usableHeight >= C.scaleMinUsableHeight
        ? C.timelineBottomGap
        : C.timelineBottomGapShort;
    const bottomControlEdge = height - safeBottom - bottomGap;

    // Comparison handle vertical placement (spec 9.3).
    let handle = null;
    let handleHitRect = null;
    let handleCenter = null;
    let handleCenterY = null;
    let desktopBottomControlTop = null;
    if (compareActive) {
        const handleTop = Math.max(
            topRowBottom,
            labels ? labelTop + C.compareLabelHeight : 0,
            labelsNotice ? rectBottom(labelsNotice) : 0
        ) + C.toastGap;
        let handleBottom;
        if (sheetMode) {
            handleBottom = bottomEdge - C.compareHandleMinSpan;
        } else {
            const comparisonSurfaceHeight = timelineRequestedOpen
                ? timelineContentHeight
                : C.timelineToggleHeight;
            desktopBottomControlTop = bottomControlEdge - comparisonSurfaceHeight;
            handleBottom = desktopBottomControlTop - C.labelsNoticeGap;
        }
        if (handleBottom - handleTop < C.compareHandleMinSpan) {
            handleBottom = handleTop + C.compareHandleMinSpan;
        }
        handleCenterY = Math.round((handleTop + handleBottom) / 2);
        handleCenter = { x: handleXBase, y: handleCenterY };
        handle = makeRect(
            handleXBase - C.compareHandleSize / 2,
            handleCenterY - C.compareHandleSize / 2,
            C.compareHandleSize,
            C.compareHandleSize
        );
        handleHitRect = makeRect(
            handleXBase - C.compareHandleHitSize / 2,
            handleCenterY - C.compareHandleHitSize / 2,
            C.compareHandleHitSize,
            C.compareHandleHitSize
        );
    }

    // Adaptive control variants (spec 6.3).
    let controlsBottomLimit = attribution.y - C.controlsGroupGap;
    if (scale) controlsBottomLimit = Math.min(controlsBottomLimit, scale.y - C.controlsGroupGap);
    if (handleHitRect) controlsBottomLimit = Math.min(controlsBottomLimit, handleHitRect.y - C.controlsGroupGap);
    const availableControlsHeight = Math.max(0, controlsBottomLimit - topRowY);
    const blockingDialog = Boolean(options.dialogOpen);
    const fullSheetOpen = sheetMode && sheetState === 'full' && bottomSurface === 'catalog';
    const completeHeight = 8 * controlSize + 2 * C.controlsGroupGap;
    const compactHeight = 5 * controlSize + C.controlsGroupGap;
    const zoomHeight = 3 * controlSize + C.controlsGroupGap;
    let controlVariant = 'hidden';
    if (!blockingDialog && !fullSheetOpen) {
        const allowComplete = !sheetMode && !compareActive;
        if (allowComplete && availableControlsHeight >= completeHeight) {
            controlVariant = 'complete';
        } else if (availableControlsHeight >= compactHeight) {
            controlVariant = 'compact';
        } else if (availableControlsHeight >= zoomHeight) {
            controlVariant = 'zoom';
        } else if (availableControlsHeight >= controlSize) {
            controlVariant = 'menu';
        }
    }
    const controlsHidden = controlVariant === 'hidden';
    const controlsCollapsed = controlVariant !== 'complete';
    let controlsHeight = 0;
    if (controlVariant === 'complete') controlsHeight = completeHeight;
    else if (controlVariant === 'compact') controlsHeight = compactHeight;
    else if (controlVariant === 'zoom') controlsHeight = zoomHeight;
    else if (controlVariant === 'menu') controlsHeight = controlSize;
    const controls = controlsHidden
        ? null
        : makeRect(controlsLeft, topRowY, controlSize, controlsHeight);
    const controlGroups = [];
    if (!controlsHidden) {
        let y = topRowY;
        CONTROL_GROUP_DEFS[controlVariant].forEach((group, index) => {
            const groupHeight = group.items.length * controlSize;
            controlGroups.push({
                id: group.id,
                items: group.items.slice(),
                rect: makeRect(controlsLeft, y, controlSize, groupHeight)
            });
            y += groupHeight + C.controlsGroupGap;
        });
    }

    // Desktop timeline, active summary and welcome share the bottom-control anchor.
    const timelineAllowed = sheetMode
        ? bottomSurface === 'timeline'
        : !welcomeVisible && !blockingDialog;
    let timelineToggle = null;
    let timelinePanel = null;
    let timelineStrip = null;
    let timelineRootLeft = 0;
    let timelineRootWidth = 0;
    let timelinePanelWidth = 0;
    let timelineBottomOffset = 0;
    let timelineMaxAllowed = 0;
    if (timelineAllowed) {
        if (sheetMode) {
            timelineRootLeft = dockLeft;
            timelineRootWidth = dockWidth;
            timelinePanelWidth = dockWidth;
            timelineBottomOffset = 0;
            timelineStrip = makeRect(dockLeft, height - timelineMobileHeight, dockWidth, timelineMobileHeight);
            timelinePanel = timelineStrip;
            timelineMaxAllowed = timelineMobileHeight;
        } else {
            const leftLimit = Math.max(
                safeLeft + C.panelGutter,
                panel ? panelRightEdge + C.panelGutter : 0,
                previewReserved ? C.previewDockLeft : 0
            );
            const rightLimit = controlsLeft - C.panelGutter;
            const availableWidth = Math.max(0, rightLimit - leftLimit);
            timelineRootWidth = Math.min(C.timelineMaxWidth, availableWidth);
            const maxLeft = Math.max(leftLimit, rightLimit - timelineRootWidth);
            timelineRootLeft = Math.min(
                maxLeft,
                Math.max(leftLimit, (width - timelineRootWidth) / 2)
            );
            timelinePanelWidth = timelineRootWidth;
            timelineBottomOffset = height - bottomControlEdge;
            timelineMaxAllowed = timelineContentHeight;
            if (timelineRequestedOpen) {
                timelinePanel = makeRect(
                    timelineRootLeft,
                    bottomControlEdge - timelineContentHeight,
                    timelineRootWidth,
                    timelineContentHeight
                );
                timelineStrip = timelinePanel;
            } else {
                timelineToggle = makeRect(
                    Math.round(timelineRootLeft + (timelineRootWidth - C.timelineToggleWidth) / 2),
                    bottomControlEdge - C.timelineToggleHeight,
                    C.timelineToggleWidth,
                    C.timelineToggleHeight
                );
            }
        }
    }

    let welcome = null;
    let welcomeBottomOffset = 0;
    let welcomeMaxHeight = 0;
    if (welcomeVisible) {
        if (sheetMode) {
            const cardHeight = Math.min(height, welcomeSheetHeight);
            welcome = makeRect(dockLeft, height - cardHeight, dockWidth, cardHeight);
            welcomeBottomOffset = 0;
            welcomeMaxHeight = cardHeight;
        } else {
            const leftLimit = Math.max(
                safeLeft + C.panelGutter,
                panel ? panelRightEdge + C.panelGutter : 0,
                previewReserved ? C.previewDockLeft : 0
            );
            const rightLimit = Math.max(leftLimit, controlsLeft - C.panelGutter);
            const areaWidth = rightLimit - leftLimit;
            const cardWidth = Math.min(C.welcomeDesktopWidth, areaWidth);
            const cardHeight = Math.min(welcomeDesktopHeight, Math.max(0, bottomControlEdge - topRowBottom));
            const cardLeft = leftLimit + Math.max(0, (areaWidth - cardWidth) / 2);
            welcome = makeRect(
                Math.round(cardLeft),
                Math.max(topRowBottom, bottomControlEdge - cardHeight),
                cardWidth,
                cardHeight
            );
            welcomeBottomOffset = height - rectBottom(welcome);
            welcomeMaxHeight = Math.max(0, bottomControlEdge - topRowBottom);
        }
    }

    let activeSummary = null;
    if (!sheetMode && !welcomeVisible && !compareActive && !panelOpen && hasActiveLayer) {
        const leftLimit = Math.max(
            safeLeft + C.panelGutter,
            previewReserved ? C.previewDockLeft : 0
        );
        const rightLimit = Math.max(leftLimit, controlsLeft - C.panelGutter);
        const areaWidth = rightLimit - leftLimit;
        const summaryWidth = Math.min(C.activeSummaryMaxWidth, areaWidth);
        const summaryLeft = leftLimit + Math.max(0, (areaWidth - summaryWidth) / 2);
        activeSummary = makeRect(
            Math.round(summaryLeft),
            bottomControlEdge - C.activeSummaryHeight,
            summaryWidth,
            C.activeSummaryHeight
        );
    }

    // Layer information dialog (spec 6.11 + 4.8 collision policy): on panel layouts it must
    // stay clear of the open side panel, the top row, the credits and the timeline trigger.
    // It is centered when that fits and shifted into the available map area otherwise.
    let layerInfo = null;
    if (!sheetMode) {
        const infoWidth = Math.max(0, Math.min(C.layerInfoWidth, width - 32));
        const mapLeftLimit = panel
            ? Math.max(safeLeft + C.panelGutter, rectRight(panel) + C.panelGap)
            : safeLeft + C.panelGutter;
        const mapRightLimit = Math.min(width - safeRight - C.panelGutter, width);
        let infoLeft = Math.round((width - infoWidth) / 2);
        if (infoLeft < mapLeftLimit) {
            const span = Math.max(0, mapRightLimit - mapLeftLimit);
            infoLeft = Math.round(mapLeftLimit + Math.max(0, (span - infoWidth) / 2));
        }
        infoLeft = Math.max(
            safeLeft + C.panelGutter,
            Math.min(infoLeft, Math.max(safeLeft + C.panelGutter, width - safeRight - C.panelGutter - infoWidth))
        );
        const infoTopLimit = topRowBottom + C.layerInfoClearance;
        const infoBottomLimit = Math.max(infoTopLimit, creditRowTop - C.layerInfoClearance);
        const infoAvailableHeight = Math.max(0, infoBottomLimit - infoTopLimit);
        const infoMaxHeight = Math.max(0, Math.min(
            C.layerInfoMaxHeight,
            usableHeight - 48,
            infoAvailableHeight
        ));
        layerInfo = {
            x: infoLeft,
            width: infoWidth,
            maxHeight: infoMaxHeight,
            topLimit: infoTopLimit,
            bottomLimit: infoBottomLimit,
            centerY: Math.round((infoTopLimit + infoBottomLimit) / 2)
        };
    }

    // Search result list maximum height (spec 6.2): min(320, 40% usable height, available
    // collision-free space above the bottom surface, credits, timeline trigger, contextual
    // surfaces and comparison handle). The wrapper overhead covers the 8 px gap, dropdown
    // padding/border and an 8 px clearance below the results.
    let searchResultsBottomLimit = creditRowTop;
    if (timelinePanel) searchResultsBottomLimit = Math.min(searchResultsBottomLimit, timelinePanel.y);
    if (timelineToggle) searchResultsBottomLimit = Math.min(searchResultsBottomLimit, timelineToggle.y);
    if (welcome) searchResultsBottomLimit = Math.min(searchResultsBottomLimit, welcome.y);
    if (activeSummary) searchResultsBottomLimit = Math.min(searchResultsBottomLimit, activeSummary.y);
    if (preview && preview.x < rectRight(search)) {
        searchResultsBottomLimit = Math.min(searchResultsBottomLimit, preview.y);
    }
    if (handleHitRect) {
        searchResultsBottomLimit = Math.min(searchResultsBottomLimit, handleHitRect.y);
    }
    const searchResultsAvailable = searchResultsBottomLimit
        - rectBottom(search)
        - C.searchResultsWrapper
        - C.searchResultsClearance;
    const searchResultsMaxHeight = Math.max(0, Math.floor(Math.min(
        C.searchResultsMaxHeight,
        usableHeight * C.searchResultsUsableFraction,
        searchResultsAvailable
    )));
    const searchResults = {
        maxHeight: searchResultsMaxHeight,
        bottomLimit: searchResultsBottomLimit,
        top: rectBottom(search) + C.searchResultsWrapper
    };

    const toastTop = Math.max(
        topRowBottom,
        compareActive ? labelTop + C.compareLabelHeight : 0,
        labelsNotice ? rectBottom(labelsNotice) : 0
    ) + C.toastGap;

    const mapLeft = panel ? panelRightEdge : 0;
    const mapRight = controls ? controlsLeft - C.panelGutter : width;
    const toastCenterX = sheetMode ? width / 2 : (mapLeft + mapRight) / 2;
    const visibleBottomEdge = timelinePanel
        ? timelinePanel.y
        : (sheetMode ? bottomEdge : height);
    const visibleMap = makeRect(
        mapLeft,
        topRowBottom,
        Math.max(0, mapRight - mapLeft),
        Math.max(0, visibleBottomEdge - topRowBottom)
    );

    const timelineLeftForVars = sheetMode ? timelineRootLeft : timelineRootLeft;
    const timelineBottomForVars = sheetMode
        ? timelineBottomOffset
        : (timelineAllowed ? timelineBottomOffset : height - bottomControlEdge);
    const timelineWidthForVars = sheetMode ? timelineRootWidth : timelineRootWidth;

    const cssVars = buildCssVars({
        '--sheet-height': `${sheetVisible ? sheetHeight : bottomOccupied}px`,
        '--layout-viewport-height': `${height}px`,
        '--layout-viewport-offset-top': `${Math.round(Number(options.viewportOffsetTop) || 0)}px`,
        '--layout-viewport-offset-left': `${Math.round(Number(options.viewportOffsetLeft) || 0)}px`,
        '--layout-safe-bottom': `${safeBottom}px`,
        '--layout-dock-left': `${dockLeft}px`,
        '--layout-dock-width': `${dockWidth}px`,
        '--layout-bottom-occupied': `${bottomOccupied}px`,
        '--layout-credit-bottom': `${Math.round(bottomOccupied + C.creditBottomClearance)}px`,
        '--layout-top-row-top': `${topRowY}px`,
        '--layout-top-row-offset': `${topRowY}px`,
        '--layout-top-row-height': `${topRowHeight}px`,
        '--layout-search-left': `${searchLeft}px`,
        '--layout-search-width': `${searchWidth}px`,
        '--layout-search-results-max-height': `${searchResultsMaxHeight}px`,
        '--layout-layer-info-left': `${layerInfo ? layerInfo.x : 0}px`,
        '--layout-layer-info-top': `${layerInfo ? layerInfo.centerY : 0}px`,
        '--layout-layer-info-width': `${layerInfo ? layerInfo.width : C.layerInfoWidth}px`,
        '--layout-layer-info-max-height': `${layerInfo ? layerInfo.maxHeight : 0}px`,
        '--layout-share-left': `${share ? share.x : 0}px`,
        '--layout-share-top': `${topRowY}px`,
        '--layout-compare-exit-left': `${compareExit ? compareExit.x : 0}px`,
        '--layout-compare-exit-width': `${C.compareExitWidth}px`,
        '--layout-controls-right': `${controlsRight}px`,
        '--layout-controls-top': `${topRowY}px`,
        '--layout-control-size': `${controlSize}px`,
        '--layout-control-group-gap': `${C.controlsGroupGap}px`,
        '--layout-panel-left': `${safeLeft + C.panelLeft}px`,
        '--layout-panel-top': `${topRowY}px`,
        '--layout-panel-width': `${C.panelWidth}px`,
        '--layout-panel-max-height': `${panel ? panel.height : 0}px`,
        '--layout-panel-bottom-reserve': `${panelBottomReserve}px`,
        '--layout-logo-left': `${logo.x}px`,
        '--layout-attribution-right': `${Math.max(0, width - rectRight(attribution))}px`,
        '--layout-scale-right': `${scale ? Math.max(0, width - rectRight(scale)) : safeRight + C.scaleMargin}px`,
        '--layout-scale-bottom': `${scale ? Math.max(0, height - rectBottom(scale)) : safeBottom + C.scaleBottomOffset}px`,
        '--layout-labels-left': `${noticeLeft}px`,
        '--layout-labels-top': `${noticeTop}px`,
        '--layout-labels-top-offset': `${noticeTop}px`,
        '--layout-compare-label-left': `${labelLeftEdge}px`,
        '--layout-compare-label-right': `${safeRight + (width - labelRightEdge)}px`,
        '--layout-compare-label-top': `${labelTop}px`,
        '--layout-compare-label-top-offset': `${labelTop}px`,
        '--layout-compare-label-max-width': `${labels ? labels.maxWidth : 0}px`,
        '--layout-handle-center-x': `${handleCenter ? handleCenter.x : handleXBase}px`,
        '--layout-handle-center-y': `${handleCenter ? handleCenter.y : Math.round(topRowBottom + (bottomEdge - topRowBottom) / 2)}px`,
        '--layout-timeline-left': `${timelineLeftForVars}px`,
        '--layout-timeline-width': `${timelineWidthForVars}px`,
        '--layout-timeline-panel-width': `${timelinePanelWidth}px`,
        '--layout-timeline-height': `${sheetMode ? timelineMobileHeight : timelineContentHeight}px`,
        '--layout-timeline-bottom': `${timelineBottomForVars}px`,
        '--layout-timeline-toggle-width': `${C.timelineToggleWidth}px`,
        '--layout-timeline-toggle-height': `${C.timelineToggleHeight}px`,
        '--layout-timeline-max-height': `${timelineMaxAllowed}px`,
        '--layout-welcome-left': `${welcome ? welcome.x : 0}px`,
        '--layout-welcome-bottom': `${welcomeBottomOffset}px`,
        '--layout-welcome-width': `${welcome ? welcome.width : 0}px`,
        '--layout-welcome-height': `${welcome ? welcome.height : 0}px`,
        '--layout-welcome-max-height': `${welcomeMaxHeight}px`,
        '--layout-toast-top': `${toastTop}px`,
        '--layout-toast-top-offset': `${toastTop}px`,
        '--layout-toast-center-x': `${Math.round(toastCenterX)}px`
    });

    return {
        mode: sheetMode ? 'sheet' : 'panel',
        touch,
        viewport: { width, height },
        topInset,
        safeInsets,
        panelOpen,
        controlSize,
        controlsCollapsed,
        controlsHidden,
        controlVariant,
        controlGroups,
        sheetHeight,
        sheetTop: height - sheetHeight,
        visibleMap,
        topRow: search,
        search,
        share,
        compareExit,
        controls,
        sheet,
        panel,
        labels,
        labelsNotice,
        handle,
        handleHitRect,
        handleCenter,
        welcome,
        activeSummary,
        timelineVisible: timelineAllowed,
        timelineToggle,
        timelinePanel,
        timelineStrip,
        logo,
        attribution,
        attributionCompact,
        scale,
        preview,
        layerInfo,
        searchResults,
        searchResultsMaxHeight,
        bottomSurface,
        bottomOccupied,
        bottomEdge,
        dockLeft,
        dockWidth,
        cssVars
    };
}
