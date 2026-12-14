// One pure geometry model for the whole map chrome. Map.jsx computes the layout from the
// viewport and UI state, publishes the resulting CSS custom properties on .mapApp and passes
// the control state to MapControls. The CSS therefore uses the very same numbers the geometry
// tests check, so the tests describe what is actually drawn.
//
// Layout modes (see utils/viewport.js):
// - "sheet": phones (< 768px) and portrait tablets (< 1024px wide, height > width)
// - "panel": landscape tablets and desktop
//
// The preview site injects a "Sürüm" pill: bottom-left on desktop (>= 900px, 220x56px reserved)
// and top-center below 900px (the page reserves it through --app-top-inset, default 0px).
import {
    DEFAULT_HEADER_HEIGHT,
    isSheetViewport,
    normalizeSheetState,
    sheetHeights
} from './viewport';

export const LAYOUT_CONSTANTS = Object.freeze({
    panelLeft: 12,
    panelTop: 12,
    panelWidth: 300,
    panelGap: 12,
    panelLogoReserve: 44,
    panelHeaderPaddingTop: 13,
    panelHeaderPaddingRight: 8,
    sharePanelWidth: 96,
    sharePanelGap: 8,
    shareSheetSize: 44,
    shareSheetGap: 8,
    shareSheetLeft: 8,
    shareSheetHeaderPadding: 12,
    shareSheetGrabberHeight: 28,
    menuButtonWidth: 120,
    topRowHeight: 44,
    searchMaxWidth: 420,
    topRowOffsetPanel: 12,
    topRowOffsetSheet: 8,
    controlsRightPanel: 12,
    controlsRightSheet: 8,
    controlsGapBelowTopRow: 8,
    controlsGroupGap: 8,
    controlSizeFine: 32,
    controlSizeTouch: 44,
    compareExitWidth: 184,
    compareLabelHeight: 26,
    compareLabelGap: 12,
    compareLabelGapInset: 12,
    compareLabelBelowTopRow: 8,
    compareHandleSize: 44,
    timelineToggleWidth: 160,
    timelineToggleHeightPanel: 40,
    timelineToggleHeightSheet: 44,
    timelinePanelGap: 8,
    timelineBottomPanel: 44,
    timelineSheetGap: 8,
    timelineMaxPanelHeight: 360,
    timelineMaxPanelFraction: 0.46,
    timelineMaxWidth: 760,
    timelinePanelGapInset: 8,
    welcomeDesktopWidth: 330,
    welcomeDesktopHeight: 150,
    welcomeDesktopLeftMin: 240,
    welcomeDesktopBottom: 64,
    welcomeSheetMaxWidth: 320,
    welcomeSheetHeight: 220,
    welcomeSheetGapAboveCredits: 40,
    labelsNoticePanelHeight: 34,
    labelsNoticeSheetHeight: 44,
    labelsNoticeWidth: 240,
    labelsNoticeGap: 6,
    toastGap: 8,
    previewMinWidth: 900,
    previewWidth: 220,
    previewHeight: 56,
    previewGap: 12,
    logoLeft: 10,
    logoBottom: 10,
    logoWidth: 88,
    logoHeight: 23,
    attributionCompactMaxWidth: 640,
    attributionCompactSize: 24,
    attributionFullHeight: 26,
    attributionFullMaxWidth: 360,
    attributionMargin: 10,
    scaleHeight: 18,
    scaleWidth: 110,
    scaleMargin: 10,
    scaleMinHeight: 700,
    creditStackGap: 10
});

function nonNegative(value, fallback = 0) {
    const numeric = Number(value);
    return Number.isFinite(numeric) && numeric > 0 ? Math.round(numeric) : fallback;
}

function clampNumber(value, fallback, min, max) {
    const numeric = Number(value);
    if (!Number.isFinite(numeric)) return fallback;
    return Math.min(max, Math.max(min, numeric));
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

function emptyLayout(width, height, topInset) {
    const zero = makeRect(0, 0, 0, 0);
    return {
        mode: 'sheet',
        touch: true,
        viewport: { width, height },
        topInset,
        controlSize: LAYOUT_CONSTANTS.controlSizeTouch,
        controlsCollapsed: false,
        controlsHidden: true,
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
        handleCenter: null,
        welcome: null,
        timelineVisible: false,
        timelineToggle: null,
        timelinePanel: null,
        logo: zero,
        attribution: zero,
        scale: null,
        preview: null,
        cssVars: buildCssVars({
            '--layout-search-width': '0px',
            '--layout-timeline-width': '0px',
            '--layout-timeline-panel-width': '0px',
            '--layout-welcome-width': '0px'
        })
    };
}

function buildCssVars(values) {
    const defaults = {
        '--sheet-height': '0px',
        '--layout-top-row-offset': `${LAYOUT_CONSTANTS.topRowOffsetPanel}px`,
        '--layout-top-row-height': `${LAYOUT_CONSTANTS.topRowHeight}px`,
        '--layout-search-left': '12px',
        '--layout-search-width': '320px',
        '--layout-share-left': '8px',
        '--layout-compare-exit-left': '0px',
        '--layout-compare-exit-width': `${LAYOUT_CONSTANTS.compareExitWidth}px`,
        '--layout-controls-right': `${LAYOUT_CONSTANTS.controlsRightPanel}px`,
        '--layout-control-size': `${LAYOUT_CONSTANTS.controlSizeFine}px`,
        '--layout-control-group-gap': `${LAYOUT_CONSTANTS.controlsGroupGap}px`,
        '--layout-panel-bottom-reserve': `${LAYOUT_CONSTANTS.panelLogoReserve}px`,
        '--layout-labels-left': '12px',
        '--layout-labels-top-offset': '64px',
        '--layout-compare-label-left': '12px',
        '--layout-compare-label-right': '12px',
        '--layout-compare-label-top-offset': '64px',
        '--layout-compare-label-max-width': '0px',
        '--layout-handle-center-y': '50%',
        '--layout-timeline-left': '0px',
        '--layout-timeline-width': '0px',
        '--layout-timeline-panel-width': '0px',
        '--layout-timeline-bottom': `${LAYOUT_CONSTANTS.timelineBottomPanel}px`,
        '--layout-timeline-toggle-width': `${LAYOUT_CONSTANTS.timelineToggleWidth}px`,
        '--layout-timeline-toggle-height': `${LAYOUT_CONSTANTS.timelineToggleHeightPanel}px`,
        '--layout-timeline-max-height': '0px',
        '--layout-welcome-left': '0px',
        '--layout-welcome-bottom': `${LAYOUT_CONSTANTS.welcomeDesktopBottom}px`,
        '--layout-welcome-width': '0px',
        '--layout-welcome-max-height': '0px',
        '--layout-toast-top-offset': '64px'
    };
    return { ...defaults, ...values };
}

export function computeLayout(options = {}) {
    const C = LAYOUT_CONSTANTS;
    const width = nonNegative(options.width);
    const height = nonNegative(options.height);
    const topInset = Math.max(0, Number(options.topInset) || 0);
    if (width === 0 || height === 0) return emptyLayout(width, height, topInset);

    const sheetMode = isSheetViewport(width, height);
    const touch = options.touch === undefined ? sheetMode : Boolean(options.touch);
    const panelOpen = !sheetMode && (options.panelOpen === undefined ? true : Boolean(options.panelOpen));
    const sheetState = normalizeSheetState(options.sheetState);
    const headerHeight = nonNegative(options.sheetHeaderHeight, DEFAULT_HEADER_HEIGHT);

    const heights = sheetMode ? sheetHeights(height, headerHeight) : null;
    const sheetHeight = sheetMode
        ? Math.min(height, Math.max(0, heights[sheetState]))
        : 0;
    const sheetTop = height - sheetHeight;
    const sheet = sheetMode ? makeRect(0, sheetTop, width, sheetHeight) : null;

    const preview = (!sheetMode && width >= C.previewMinWidth)
        ? makeRect(0, height - C.previewHeight, C.previewWidth, C.previewHeight)
        : null;
    const panelBottomReserve = preview
        ? C.previewHeight + C.previewGap
        : C.panelLogoReserve;
    const panelRightEdge = C.panelLeft + C.panelWidth;
    const panel = panelOpen
        ? makeRect(C.panelLeft, C.panelTop, C.panelWidth, Math.max(0, height - C.panelTop - panelBottomReserve))
        : null;

    const compareActive = Boolean(options.compareActive);
    const comparePosition = clampNumber(options.comparePosition, 50, 0, 100);
    const labelsVisible = Boolean(options.labelsVisible);

    const welcomeRequested = Boolean(options.welcomeOpen);
    const welcomeVisible = welcomeRequested
        && !compareActive
        && (!sheetMode || sheetState === 'collapsed');
    const timelineAllowed = !welcomeVisible && (!sheetMode || sheetState === 'collapsed');
    const timelineRequestedOpen = Boolean(options.timelineOpen);

    // Credits and scale sit in the bottom corners, lifted above the sheet.
    const logo = makeRect(
        C.logoLeft,
        sheetTop - C.logoBottom - C.logoHeight,
        C.logoWidth,
        C.logoHeight
    );
    const compactAttribution = width <= C.attributionCompactMaxWidth;
    const attributionWidth = compactAttribution
        ? C.attributionCompactSize
        : Math.min(C.attributionFullMaxWidth, Math.max(0, width - 2 * C.attributionMargin));
    const attributionHeight = compactAttribution
        ? C.attributionCompactSize
        : C.attributionFullHeight;
    const attribution = makeRect(
        width - C.attributionMargin - attributionWidth,
        sheetTop - C.attributionMargin - attributionHeight,
        attributionWidth,
        attributionHeight
    );
    // The scale bar is hidden on the sheet layout (phones and portrait tablets) and on short
    // screens (< 700px high): there the bottom corners belong to the logo, credits and sheet.
    const scale = (!sheetMode && height >= C.scaleMinHeight)
        ? makeRect(
            width - C.attributionMargin - C.scaleWidth,
            attribution.y - C.creditStackGap - C.scaleHeight,
            C.scaleWidth,
            C.scaleHeight
        )
        : null;

    // Top row: search box on the left, compare exit next to it (panel layout only), controls.
    const controlSize = (sheetMode || touch) ? C.controlSizeTouch : C.controlSizeFine;
    const topRowOffset = sheetMode ? C.topRowOffsetSheet : C.topRowOffsetPanel;
    const topRowTop = topInset + topRowOffset;
    const topRowBottom = topRowTop + C.topRowHeight;
    const controlsRight = sheetMode ? C.controlsRightSheet : C.controlsRightPanel;
    const controlsLeft = width - controlsRight - controlSize;

    // Share button: in the side panel header (panel layout, panel open), left of the search
    // in the top row (sheet collapsed), or in the sheet header row (sheet half/full).
    let share = null;
    let searchLeft;
    if (sheetMode) {
        if (sheetState === 'collapsed') {
            share = makeRect(C.shareSheetLeft, topRowTop, C.shareSheetSize, C.shareSheetSize);
            searchLeft = share.x + share.width + C.shareSheetGap;
        } else {
            searchLeft = C.shareSheetLeft;
            share = makeRect(
                width - C.shareSheetHeaderPadding - C.shareSheetSize - C.shareSheetGap - C.shareSheetSize,
                sheetTop + C.shareSheetGrabberHeight,
                C.shareSheetSize,
                C.shareSheetSize
            );
        }
    } else if (panelOpen) {
        searchLeft = panelRightEdge + C.panelGap;
        share = makeRect(
            panelRightEdge - C.panelHeaderPaddingRight - controlSize - C.sharePanelGap - C.sharePanelWidth,
            panel.y + C.panelHeaderPaddingTop,
            C.sharePanelWidth,
            controlSize
        );
    } else {
        searchLeft = C.panelLeft + C.menuButtonWidth + C.panelGap;
    }

    const searchRightLimit = controlsLeft - 12;
    let searchAvailable = searchRightLimit - searchLeft;
    let compareExit = null;
    if (compareActive && !sheetMode) {
        const exitLeft = searchRightLimit - C.compareExitWidth;
        searchAvailable = Math.max(0, exitLeft - 8 - searchLeft);
        const widthForSearch = Math.min(C.searchMaxWidth, searchAvailable);
        compareExit = makeRect(
            searchLeft + widthForSearch + 8,
            topRowTop,
            C.compareExitWidth,
            C.topRowHeight
        );
    }
    const searchWidth = Math.max(0, Math.min(C.searchMaxWidth, searchAvailable));
    const search = makeRect(searchLeft, topRowTop, searchWidth, C.topRowHeight);

    // Controls: 3 groups ([+, -, compass], [locate, fullscreen], [flat, home, labels]).
    // If the full column does not fit above the sheet/credits, the third group collapses into
    // a single "Diğer" toggle; if even that does not fit (e.g. sheet half open) it is hidden.
    let controlsBottomLimit = sheetTop - 8;
    const overlapsControlsHorizontally = rect => (
        rect && rect.width > 0
        && controlsLeft < rect.x + rect.width
        && controlsLeft + controlSize > rect.x
    );
    if (overlapsControlsHorizontally(attribution)) {
        controlsBottomLimit = Math.min(controlsBottomLimit, attribution.y - 8);
    }
    if (scale && overlapsControlsHorizontally(scale)) {
        controlsBottomLimit = Math.min(controlsBottomLimit, scale.y - 8);
    }
    const fullControlsHeight = 8 * controlSize + 2 * C.controlsGroupGap;
    const collapsedControlsHeight = 6 * controlSize + 2 * C.controlsGroupGap;
    const availableControlsHeight = Math.max(0, controlsBottomLimit - topRowTop);
    let controlsCollapsed = false;
    let controlsHidden = false;
    let controlsHeight = 0;
    if (availableControlsHeight >= fullControlsHeight) {
        controlsHeight = fullControlsHeight;
    } else if (availableControlsHeight >= collapsedControlsHeight) {
        controlsCollapsed = true;
        controlsHeight = collapsedControlsHeight;
    } else {
        controlsHidden = true;
    }
    const controls = controlsHidden
        ? null
        : makeRect(controlsLeft, topRowTop, controlSize, controlsHeight);
    const controlGroups = [];
    if (!controlsHidden) {
        let y = topRowTop;
        controlGroups.push({ id: 'navigation', rect: makeRect(controlsLeft, y, controlSize, 3 * controlSize) });
        y += 3 * controlSize + C.controlsGroupGap;
        controlGroups.push({ id: 'view', rect: makeRect(controlsLeft, y, controlSize, 2 * controlSize) });
        y += 2 * controlSize + C.controlsGroupGap;
        controlGroups.push({
            id: 'extra',
            rect: makeRect(controlsLeft, y, controlSize, controlsCollapsed ? controlSize : 3 * controlSize)
        });
    }

    // Horizontal band that belongs to the map, clear of the side panel and the control column.
    const mapLeft = sheetMode ? 0 : (panelOpen ? panelRightEdge : 0);
    const mapRight = controls ? controlsLeft - 12 : width;

    const labelTop = topRowBottom + C.compareLabelBelowTopRow;
    let labels = null;
    if (compareActive) {
        const labelLeftEdge = mapLeft + C.compareLabelGapInset;
        const labelRightEdge = (controls ? controlsLeft - C.compareLabelGapInset : width - C.compareLabelGapInset);
        const maxWidth = Math.max(
            0,
            Math.floor((labelRightEdge - labelLeftEdge - C.compareLabelGap) / 2)
        );
        labels = {
            top: labelTop,
            height: C.compareLabelHeight,
            maxWidth,
            leftEdge: labelLeftEdge,
            rightEdge: labelRightEdge,
            left: makeRect(labelLeftEdge, labelTop, maxWidth, C.compareLabelHeight),
            right: makeRect(
                labelRightEdge - maxWidth,
                labelTop,
                maxWidth,
                C.compareLabelHeight
            )
        };
    }

    const noticeHeight = sheetMode ? C.labelsNoticeSheetHeight : C.labelsNoticePanelHeight;
    const noticeLeft = sheetMode
        ? 8
        : (panelOpen ? panelRightEdge + C.panelGap : C.panelLeft + C.menuButtonWidth + C.panelGap);
    const noticeTop = labelTop + (compareActive ? C.compareLabelHeight + C.labelsNoticeGap : 0);
    const labelsNotice = labelsVisible
        ? makeRect(
            noticeLeft,
            noticeTop,
            Math.min(C.labelsNoticeWidth, Math.max(0, (controls ? controlsLeft - 12 : width - 12) - noticeLeft)),
            noticeHeight
        )
        : null;

    let handleTopBound = topRowBottom + 8;
    if (labels) handleTopBound = Math.max(handleTopBound, rectBottom(labels.left) + 8);
    if (labelsNotice) handleTopBound = Math.max(handleTopBound, rectBottom(labelsNotice) + 8);

    // Timeline: one pill docked above the sheet (sheet layout) or bottom-centre (panel layout),
    // with its panel above it. The pill is lifted over the logo/attribution strip when needed.
    const toggleHeight = sheetMode ? C.timelineToggleHeightSheet : C.timelineToggleHeightPanel;
    const toggleWidth = C.timelineToggleWidth;
    let timelineRootLeft = 0;
    let timelineRootWidth = 0;
    let timelinePanelWidth = 0;
    let timelineBottomOffset = sheetMode ? sheetHeight + C.timelineSheetGap : C.timelineBottomPanel;
    let timelineToggle = null;
    let timelinePanel = null;
    let timelineMaxAllowed = 0;

    const desiredPanelHeight = Math.min(C.timelineMaxPanelHeight, Math.round(height * C.timelineMaxPanelFraction));
    const measuredPanelHeight = Number(options.timelinePanelHeight);
    const hasMeasuredPanel = Number.isFinite(measuredPanelHeight) && measuredPanelHeight > 0;
    if (timelineAllowed) {
        if (sheetMode) {
            timelineRootLeft = 8;
            timelineRootWidth = Math.max(0, width - 16);
            // The panel leaves the control column's strip free on the right.
            timelinePanelWidth = Math.max(0, (controlsLeft - 12) - 8);
            const toggleX = Math.round(width / 2 - toggleWidth / 2);
            const baseToggleY = height - (sheetHeight + C.timelineSheetGap) - toggleHeight;
            let toggleY = baseToggleY;
            let toggleRect = makeRect(toggleX, toggleY, toggleWidth, toggleHeight);
            const credits = [logo, attribution];
            if (credits.some(credit => rectsIntersect(toggleRect, credit))) {
                const creditTop = Math.min(...credits.map(credit => credit.y));
                const bottomEdge = creditTop - C.labelsNoticeGap;
                toggleY = bottomEdge - toggleHeight;
                timelineBottomOffset = height - bottomEdge;
                toggleRect = makeRect(toggleX, toggleY, toggleWidth, toggleHeight);
            }
            timelineToggle = toggleRect;
            const panelBottom = toggleY - C.timelinePanelGap;
            const reserveForHandle = compareActive ? C.compareHandleSize + 4 : 0;
            const maxAllowed = Math.max(0, panelBottom - handleTopBound - reserveForHandle);
            const cssMaxHeight = Math.min(desiredPanelHeight, maxAllowed);
            timelineMaxAllowed = cssMaxHeight;
            if (timelineRequestedOpen) {
                const panelHeight = hasMeasuredPanel
                    ? Math.min(measuredPanelHeight, cssMaxHeight)
                    : cssMaxHeight;
                timelinePanel = makeRect(
                    timelineRootLeft,
                    panelBottom - panelHeight,
                    timelinePanelWidth,
                    panelHeight
                );
            }
        } else {
            const previewLimit = preview ? C.previewWidth + C.previewGap : 12;
            const panelLimit = panelOpen ? panelRightEdge + C.panelGap : 12;
            const leftLimit = Math.max(previewLimit, panelLimit);
            const rightLimit = Math.min(
                width - 12,
                controls ? controlsLeft - 12 : width - 12
            );
            const availableWidth = Math.max(0, rightLimit - leftLimit);
            timelineRootWidth = Math.min(C.timelineMaxWidth, availableWidth);
            if (availableWidth >= C.timelineMaxWidth) {
                const centeredLeft = (width - timelineRootWidth) / 2;
                timelineRootLeft = Math.max(
                    leftLimit,
                    Math.min(centeredLeft, rightLimit - timelineRootWidth)
                );
            } else {
                timelineRootLeft = leftLimit;
            }
            timelinePanelWidth = timelineRootWidth;
            timelineBottomOffset = C.timelineBottomPanel;
            const toggleX = Math.round(timelineRootLeft + (timelineRootWidth - toggleWidth) / 2);
            const toggleY = height - timelineBottomOffset - toggleHeight;
            timelineToggle = makeRect(toggleX, toggleY, toggleWidth, toggleHeight);
            const panelBottom = toggleY - C.timelinePanelGap;
            const reserveForHandle = compareActive ? C.compareHandleSize + 4 : 0;
            const maxAllowed = Math.max(0, panelBottom - handleTopBound - reserveForHandle);
            const cssMaxHeight = Math.min(desiredPanelHeight, maxAllowed);
            timelineMaxAllowed = cssMaxHeight;
            if (timelineRequestedOpen) {
                const panelHeight = hasMeasuredPanel
                    ? Math.min(measuredPanelHeight, cssMaxHeight)
                    : cssMaxHeight;
                timelinePanel = makeRect(
                    timelineRootLeft,
                    panelBottom - panelHeight,
                    timelinePanelWidth,
                    panelHeight
                );
            }
        }
    }

    // Compare divider handle: centred in the visible map area (between the top bar/labels and
    // the sheet top or the open timeline panel).
    let handle = null;
    let handleCenter = null;
    let handleCenterY = null;
    if (compareActive) {
        const visibleBottom = sheetMode ? sheetTop : height;
        let centerY;
        if (timelinePanel) {
            const spaceTop = handleTopBound;
            const spaceBottom = timelinePanel.y;
            if (spaceBottom - spaceTop >= C.compareHandleSize) {
                centerY = (spaceTop + spaceBottom) / 2;
            } else {
                centerY = Math.min(
                    visibleBottom - C.compareHandleSize / 2,
                    Math.max(spaceTop + C.compareHandleSize / 2, spaceTop)
                );
            }
        } else {
            centerY = (topRowBottom + visibleBottom) / 2;
            centerY = Math.max(centerY, handleTopBound + C.compareHandleSize / 2);
            centerY = Math.min(centerY, visibleBottom - C.compareHandleSize / 2);
            if (timelineToggle) {
                const cx = (width * comparePosition) / 100;
                const candidate = makeRect(
                    cx - C.compareHandleSize / 2,
                    centerY - C.compareHandleSize / 2,
                    C.compareHandleSize,
                    C.compareHandleSize
                );
                if (rectsIntersect(candidate, timelineToggle)) {
                    const spaceBottom = timelineToggle.y - 8;
                    const spaceTop = handleTopBound;
                    if (spaceBottom - spaceTop >= C.compareHandleSize) {
                        centerY = (spaceTop + spaceBottom) / 2;
                    }
                }
            }
        }
        const cx = (width * comparePosition) / 100;
        handleCenterY = centerY;
        handleCenter = { x: cx, y: centerY };
        handle = makeRect(
            cx - C.compareHandleSize / 2,
            centerY - C.compareHandleSize / 2,
            C.compareHandleSize,
            C.compareHandleSize
        );
    }

    // Welcome card: bottom-left on desktop clear of the 220x56 preview reserve (x >= 240),
    // compact above the sheet on small screens; never over the logo strip.
    let welcome = null;
    let welcomeBottomOffset = 0;
    let welcomeMaxHeight = 0;
    if (welcomeVisible) {
        if (sheetMode) {
            const availableWidth = Math.max(0, width - 8 - 8 - controlSize - 8);
            const cardWidth = Math.min(C.welcomeSheetMaxWidth, availableWidth);
            const bottomEdge = sheetTop - C.welcomeSheetGapAboveCredits;
            const availableHeight = Math.max(0, bottomEdge - topRowBottom - 8);
            const cardHeight = Math.min(C.welcomeSheetHeight, availableHeight);
            welcome = makeRect(8, bottomEdge - cardHeight, cardWidth, cardHeight);
            welcomeBottomOffset = height - bottomEdge;
            welcomeMaxHeight = availableHeight;
        } else {
            const left = panelOpen ? panelRightEdge + C.panelGap : C.welcomeDesktopLeftMin;
            const bottomEdge = height - C.welcomeDesktopBottom;
            const availableHeight = Math.max(0, bottomEdge - topRowBottom - 8);
            const cardHeight = Math.min(C.welcomeDesktopHeight, availableHeight);
            welcome = makeRect(left, bottomEdge - cardHeight, C.welcomeDesktopWidth, cardHeight);
            welcomeBottomOffset = C.welcomeDesktopBottom;
            welcomeMaxHeight = availableHeight;
        }
    }

    const visibleBottomEdge = timelinePanel ? timelinePanel.y : (sheetMode ? sheetTop : height);
    const visibleMap = makeRect(
        mapLeft,
        topRowBottom,
        Math.max(0, mapRight - mapLeft),
        Math.max(0, visibleBottomEdge - topRowBottom)
    );

    const handleCenterYBase = handleCenterY !== null
        ? handleCenterY - topInset
        : (topRowBottom - topInset + (sheetMode ? sheetTop : height)) / 2;

    const cssVars = buildCssVars({
        '--sheet-height': `${sheetHeight}px`,
        '--layout-top-row-offset': `${topRowOffset}px`,
        '--layout-top-row-height': `${C.topRowHeight}px`,
        '--layout-search-left': `${searchLeft}px`,
        '--layout-search-width': `${searchWidth}px`,
        '--layout-share-left': `${share ? share.x : 0}px`,
        '--layout-compare-exit-left': `${compareExit ? compareExit.x : 0}px`,
        '--layout-compare-exit-width': `${C.compareExitWidth}px`,
        '--layout-controls-right': `${controlsRight}px`,
        '--layout-control-size': `${controlSize}px`,
        '--layout-control-group-gap': `${C.controlsGroupGap}px`,
        '--layout-panel-bottom-reserve': `${panelBottomReserve}px`,
        '--layout-labels-left': `${noticeLeft}px`,
        '--layout-labels-top-offset': `${noticeTop - topInset}px`,
        '--layout-compare-label-left': `${labels ? labels.leftEdge : 0}px`,
        '--layout-compare-label-right': `${width - (labels ? labels.rightEdge : width - 12)}px`,
        '--layout-compare-label-top-offset': `${labelTop - topInset}px`,
        '--layout-compare-label-max-width': `${labels ? labels.maxWidth : 0}px`,
        '--layout-handle-center-y': `${handleCenterYBase}px`,
        '--layout-timeline-left': `${timelineRootLeft}px`,
        '--layout-timeline-width': `${timelineRootWidth}px`,
        '--layout-timeline-panel-width': `${timelinePanelWidth}px`,
        '--layout-timeline-bottom': `${timelineBottomOffset}px`,
        '--layout-timeline-toggle-width': `${toggleWidth}px`,
        '--layout-timeline-toggle-height': `${toggleHeight}px`,
        '--layout-timeline-max-height': `${timelineMaxAllowed}px`,
        '--layout-welcome-left': `${welcome ? welcome.x : 0}px`,
        '--layout-welcome-bottom': `${welcomeBottomOffset}px`,
        '--layout-welcome-width': `${welcome ? welcome.width : 0}px`,
        '--layout-welcome-max-height': `${welcomeMaxHeight}px`,
        '--layout-toast-top-offset': `${topRowBottom + C.toastGap - topInset}px`
    });

    return {
        mode: sheetMode ? 'sheet' : 'panel',
        touch,
        viewport: { width, height },
        topInset,
        controlSize,
        controlsCollapsed,
        controlsHidden,
        sheetHeight,
        sheetTop,
        visibleMap,
        topRow: search,
        search,
        share,
        compareExit,
        controls,
        controlGroups,
        sheet,
        panel,
        labels,
        labelsNotice,
        handle,
        handleCenter,
        welcome,
        timelineVisible: timelineAllowed,
        timelineToggle,
        timelinePanel,
        logo,
        attribution,
        scale,
        preview,
        cssVars
    };
}
