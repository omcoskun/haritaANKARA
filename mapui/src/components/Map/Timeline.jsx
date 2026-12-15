import React from 'react';
import './Timeline.css';
import Icon from './Icon';
import {
    ALL_CATEGORIES_LABEL,
    CLOSE_COMPARE_LABEL,
    CLOSE_TIMELINE_LABEL,
    COMPARE_LABEL,
    END_COMPARE_LABEL,
    FAILED_MESSAGE,
    FILTER_TITLE,
    GO_TO_COVERAGE_LABEL,
    LOADING_MESSAGE,
    NEXT_YEAR_LABEL,
    OUT_OF_COVERAGE_MESSAGE,
    PLAN_NOTE,
    PLAN_NOTICE_LABEL,
    PREVIOUS_YEAR_LABEL,
    RETRY_LABEL,
    TIMELINE_LABEL,
    TIMELINE_DRAG_THRESHOLD,
    TIMELINE_VELOCITY_WINDOW_MS,
    TODAY_DESCRIPTION,
    TODAY_KEY,
    TODAY_LABEL,
    UNKNOWN_COVERAGE_NOTE,
    YEARS_LABEL,
    activeTimelineKey,
    buildTimeline,
    candidatesFor,
    candidateDisplayName,
    candidateOptionLabel,
    categoryDots,
    categoryLabel,
    categoryMenuItems,
    categoryShortLabel,
    centerScrollTarget,
    chosenLayerForGroup,
    compareLayersForSelection,
    edgeFadeGeometry,
    isShortTimelineHeight,
    orderedYearKeys,
    pickLayerForYear,
    planNoteForLayer,
    pointerVelocity,
    scrollEdgeFlags,
    spacerWidths,
    timelineForCategory,
    timelineNavKey,
    timelineSnapTarget,
    todayAriaLabel,
    yearAriaLabel
} from '../../utils/timeline';
import { COVERAGE, coverage } from '../../utils/layerCoverage';
import { formatYearLabel } from '../../data/layers';
import { createRequestGuard } from '../../services/comparisonService';
import {
    COMPARE_ERROR_REASON,
    getLayerErrorReason,
    getLayerErrorMessage,
    getLayerStatus,
    LAYER_STATUS
} from '../../services/layerService';

const POPOVER_FILTER = 'filter';
const POPOVER_CHOOSER = 'chooser';

function eventTime(event) {
    if (event && Number.isFinite(Number(event.timeStamp)) && Number(event.timeStamp) > 0) {
        return Number(event.timeStamp);
    }
    return Date.now();
}

function focusWithoutScroll(element) {
    if (!element || typeof element.focus !== 'function') return;
    try {
        element.focus({ preventScroll: true });
    } catch (error) {
        try { element.focus(); } catch (nested) { /* best effort */ }
    }
}

class Timeline extends React.Component {
    constructor(props) {
        super(props);
        this.state = {
            open: false,
            selectedYear: typeof props.activeYear === 'number' ? props.activeYear : null,
            selectedLayerId: null,
            focusedYearKey: null,
            activePopover: null,
            canScrollLeft: false,
            canScrollRight: false,
            isShort: false
        };
        this.timelineLayerId = null;
        this.timelineOwnedLayerId = null;
        this.compareFrame = null;
        this.centerFrame = null;
        this.popoverFrame = null;
        this.attachedMap = null;
        this.panel = null;
        this.root = null;
        this.toggleRef = null;
        this.yearsRef = null;
        this.viewportRef = null;
        this.spacerStartRef = null;
        this.spacerEndRef = null;
        this.filterButtonRef = null;
        this.contextButtonRef = null;
        this.popoverRef = null;
        this.yearRefs = {};
        this.lastReportedPanelHeight = null;
        this.unmounted = false;
        this.reducedMotion = false;
        this.motionQuery = null;
        this.resizeObserver = null;
        this.scrollListenerRail = null;
        this.windowListenersAttached = false;
        this.popoverListenersAttached = false;
        this.drag = null;
        this.dragListenersAttached = false;
        this.suppressRailClick = false;
        this.popoverTrigger = null;
        this.pendingPopoverFocus = false;
        this.returnFocusOnClose = false;
        // A token guards the deferred compare update: quick year switches keep only the newest.
        this.selectionGuard = createRequestGuard();
    }

    componentDidMount() {
        this.attachMap(this.props.map);
        this.setupReducedMotion();
        this.attachWindowListeners();
        this.syncResizeObserver();
        this.updateShortState();
        this.reportPanelHeight();
        if (this.isOpen()) {
            this.attachRail(this.yearsRef);
            if (!this.syncSelectionOnOpen()) {
                this.scheduleRailSync({ center: true, smooth: false });
            }
        }
    }

    componentDidUpdate(prevProps, prevState = {}) {
        if (prevProps.map !== this.props.map) {
            this.detachMap(prevProps.map);
            this.attachMap(this.props.map);
        }

        if (prevProps.activeYear !== this.props.activeYear) {
            const nextYear = typeof this.props.activeYear === 'number' ? this.props.activeYear : null;
            if (nextYear !== this.state.selectedYear) {
                const activeKey = activeTimelineKey(nextYear);
                this.pendingPopoverFocus = false;
                this.setState(
                    { selectedYear: nextYear, focusedYearKey: activeKey, activePopover: null },
                    () => {
                        if (this.isOpen()) this.scheduleRailSync({ center: true, smooth: true });
                    }
                );
            }
        }

        const wasOpen = this.props.open !== undefined
            ? Boolean(prevProps.open)
            : Boolean(prevState.open);
        const open = this.isOpen();
        if (!wasOpen && open) {
            this.updateShortState();
            if (!this.syncSelectionOnOpen()) {
                this.scheduleRailSync({ center: true, smooth: true, focusPanel: true });
            }
        } else if (wasOpen && !open) {
            this.cancelCenterFrame();
            this.cancelPopoverFrame();
            this.detachPopoverListeners();
            this.cleanupDrag();
            this.suppressRailClick = false;
            this.pendingPopoverFocus = false;
            if (this.state.activePopover !== null) this.setState({ activePopover: null });
            if (this.returnFocusOnClose) {
                this.returnFocusOnClose = false;
                this.restoreClosedFocus();
            }
        }

        if (open && (
            prevProps.activeCategory !== this.props.activeCategory
            || prevProps.layers !== this.props.layers
            || prevProps.hidden !== this.props.hidden
            || prevState.isShort !== this.state.isShort
        )) {
            this.scheduleRailSync({
                center: prevProps.activeCategory !== this.props.activeCategory
                    || prevState.isShort !== this.state.isShort,
                smooth: true
            });
            if (this.state.activePopover) this.schedulePopoverOpen(false);
        }

        const prevPopover = prevState.activePopover;
        const nextPopover = this.state.activePopover;
        if (prevPopover !== nextPopover) {
            if (nextPopover) {
                this.attachPopoverListeners();
                this.schedulePopoverOpen(true);
            } else {
                this.detachPopoverListeners();
                this.cancelPopoverFrame();
                if (this.pendingPopoverFocus) {
                    this.pendingPopoverFocus = false;
                    this.restorePopoverFocus();
                }
            }
        }

        this.reportPanelHeight();
    }

    componentWillUnmount() {
        this.unmounted = true;
        this.selectionGuard.begin();
        this.detachMap(this.props.map);
        this.cancelScheduledCompare();
        this.cancelCenterFrame();
        this.cancelPopoverFrame();
        this.detachPopoverListeners();
        this.cleanupDrag();
        this.detachRail(this.yearsRef);
        this.detachWindowListeners();
        this.disconnectResizeObserver();
        this.cleanupReducedMotion();
        if (this.returnFocusOnClose) this.returnFocusOnClose = false;
    }

    // Opening the timeline "stores the active-layer context" (spec 8.4): reflect the layer
    // currently visible on the map (or today's view) instead of a stale previous selection.
    // Returns true when a state update was queued (its callback schedules centering).
    syncSelectionOnOpen() {
        const { activeYear, viewMode, openLayers = [], layers = [] } = this.props;
        const { selectedYear, selectedLayerId } = this.state;
        let nextYear = selectedYear;
        let nextLayerId = selectedLayerId;
        if (viewMode === 'today') {
            nextYear = null;
            nextLayerId = null;
        } else if (typeof activeYear === 'number' && Number.isFinite(activeYear)) {
            nextYear = activeYear;
            if (nextLayerId && !openLayers.includes(nextLayerId)) nextLayerId = null;
        } else {
            const byId = {};
            layers.forEach(layer => { byId[layer.id] = layer; });
            let top = null;
            for (let index = openLayers.length - 1; index >= 0; index -= 1) {
                const layer = byId[openLayers[index]];
                if (layer && typeof layer.year === 'number' && Number.isFinite(layer.year)) {
                    top = layer;
                    break;
                }
            }
            if (top) {
                nextYear = top.year;
                nextLayerId = top.id;
            } else {
                nextYear = null;
                nextLayerId = null;
            }
        }
        if (nextYear === selectedYear && nextLayerId === selectedLayerId) return false;
        const activeKey = activeTimelineKey(nextYear);
        this.setState(
            { selectedYear: nextYear, selectedLayerId: nextLayerId, focusedYearKey: activeKey },
            () => {
                if (this.isOpen()) {
                    this.scheduleRailSync({ center: true, smooth: true, focusPanel: true });
                }
            }
        );
        return true;
    }

    isOpen = () => (
        this.props.open === undefined ? Boolean(this.state.open) : Boolean(this.props.open)
    )

    activeYearKey = () => activeTimelineKey(this.state.selectedYear)

    // The open panel reports its measured height so Map.jsx can keep the compare handle clear.
    reportPanelHeight = () => {
        if (!this.props.onPanelHeightChange) return;
        const height = this.isOpen() && this.panel ? this.panel.offsetHeight : 0;
        if (height === this.lastReportedPanelHeight) return;
        this.lastReportedPanelHeight = height;
        this.props.onPanelHeightChange(height);
    }

    // Coverage depends on the current map centre; refresh it when the camera settles.
    attachMap(map) {
        if (!map || typeof map.on !== 'function') return;
        map.on('moveend', this.handleMapMove);
        this.attachedMap = map;
    }

    detachMap(map) {
        if (map && typeof map.off === 'function') map.off('moveend', this.handleMapMove);
        if (this.attachedMap === map) this.attachedMap = null;
    }

    handleMapMove = () => {
        if (!this.unmounted && this.isOpen()) this.forceUpdate();
    }

    toggleOpen = () => {
        const next = !this.isOpen();
        if (this.props.onOpenChange) this.props.onOpenChange(next);
        else this.setState({ open: next });
    }

    handleCloseClick = () => {
        this.returnFocusOnClose = true;
        this.toggleOpen();
    }

    restoreClosedFocus = () => {
        const focus = () => {
            if (this.unmounted) return;
            if (this.toggleRef && this.toggleRef.isConnected !== false) {
                focusWithoutScroll(this.toggleRef);
                return;
            }
            if (typeof document !== 'undefined' && typeof document.querySelector === 'function') {
                const mobileTrigger = document.querySelector('.mobileSheetAction-years');
                if (mobileTrigger) focusWithoutScroll(mobileTrigger);
            }
        };
        if (typeof window !== 'undefined' && typeof window.requestAnimationFrame === 'function') {
            window.requestAnimationFrame(focus);
        } else {
            focus();
        }
    }

    // Reduced motion helper (spec 11.1): shared query listener for centering and drag inertia.
    setupReducedMotion() {
        if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
        try {
            this.motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
            this.reducedMotion = Boolean(this.motionQuery && this.motionQuery.matches);
            if (this.motionQuery && typeof this.motionQuery.addEventListener === 'function') {
                this.motionQuery.addEventListener('change', this.handleMotionChange);
            } else if (this.motionQuery && typeof this.motionQuery.addListener === 'function') {
                this.motionQuery.addListener(this.handleMotionChange);
            }
        } catch (error) {
            this.motionQuery = null;
            this.reducedMotion = false;
        }
    }

    cleanupReducedMotion() {
        if (!this.motionQuery) return;
        try {
            if (typeof this.motionQuery.removeEventListener === 'function') {
                this.motionQuery.removeEventListener('change', this.handleMotionChange);
            } else if (typeof this.motionQuery.removeListener === 'function') {
                this.motionQuery.removeListener(this.handleMotionChange);
            }
        } catch (error) {
            // The media query object can disappear with the window during teardown.
        }
        this.motionQuery = null;
    }

    handleMotionChange = (event) => {
        this.reducedMotion = Boolean(event ? event.matches : this.motionQuery && this.motionQuery.matches);
        if (this.isOpen()) this.scheduleRailSync({ center: false });
    }

    attachWindowListeners() {
        if (this.windowListenersAttached) return;
        if (typeof window === 'undefined' || typeof window.addEventListener !== 'function') return;
        window.addEventListener('resize', this.handleResize, { passive: true });
        window.addEventListener('orientationchange', this.handleResize, { passive: true });
        this.windowListenersAttached = true;
    }

    detachWindowListeners() {
        if (!this.windowListenersAttached) return;
        if (typeof window !== 'undefined' && typeof window.removeEventListener === 'function') {
            window.removeEventListener('resize', this.handleResize);
            window.removeEventListener('orientationchange', this.handleResize);
        }
        this.windowListenersAttached = false;
    }

    handleResize = () => {
        if (this.unmounted) return;
        this.updateShortState();
        if (this.isOpen()) {
            this.scheduleRailSync({ center: true, smooth: false });
            if (this.state.activePopover) this.schedulePopoverOpen(false);
        }
    }

    syncResizeObserver() {
        if (this.unmounted) return;
        if (typeof ResizeObserver === 'undefined') return;
        if (!this.resizeObserver) {
            this.resizeObserver = new ResizeObserver(this.handleResize);
        }
        if (typeof this.resizeObserver.disconnect === 'function') this.resizeObserver.disconnect();
        if (this.root && typeof this.resizeObserver.observe === 'function') {
            this.resizeObserver.observe(this.root);
        }
        if (this.yearsRef && typeof this.resizeObserver.observe === 'function') {
            this.resizeObserver.observe(this.yearsRef);
        }
    }

    disconnectResizeObserver() {
        if (this.resizeObserver && typeof this.resizeObserver.disconnect === 'function') {
            this.resizeObserver.disconnect();
        }
        this.resizeObserver = null;
    }

    updateShortState = () => {
        if (!this.root || typeof window === 'undefined' || typeof window.getComputedStyle !== 'function') return;
        let style;
        try {
            style = window.getComputedStyle(this.root);
        } catch (error) {
            return;
        }
        if (!style || typeof style.getPropertyValue !== 'function') return;
        const height = parseFloat(style.getPropertyValue('--layout-timeline-height'));
        if (!Number.isFinite(height)) return;
        const safeBottom = parseFloat(style.getPropertyValue('--layout-safe-bottom')) || 0;
        const short = isShortTimelineHeight(height, safeBottom);
        if (short !== this.state.isShort) this.setState({ isShort: short });
    }

    // Rail geometry: dynamic edge spacers and scroll-edge fades (spec 8.9-8.10).
    attachRail(rail) {
        if (!rail || typeof rail.addEventListener !== 'function') return;
        if (this.scrollListenerRail === rail) return;
        this.detachRail(this.scrollListenerRail);
        rail.addEventListener('scroll', this.handleRailScroll, { passive: true });
        this.scrollListenerRail = rail;
    }

    detachRail(rail) {
        if (!rail || this.scrollListenerRail !== rail) return;
        if (typeof rail.removeEventListener === 'function') {
            rail.removeEventListener('scroll', this.handleRailScroll);
        }
        if (this.scrollListenerRail === rail) this.scrollListenerRail = null;
    }

    handleRailScroll = () => {
        if (this.unmounted) return;
        this.updateScrollFlags();
        this.updateEdgeFades();
    }

    updateScrollFlags = () => {
        const rail = this.yearsRef;
        if (!rail) return;
        const flags = scrollEdgeFlags({
            scrollLeft: rail.scrollLeft,
            scrollWidth: rail.scrollWidth,
            clientWidth: rail.clientWidth
        });
        if (flags.canScrollLeft !== this.state.canScrollLeft
            || flags.canScrollRight !== this.state.canScrollRight) {
            this.setState(flags);
        }
    }

    // Mask geometry (spec 8.9): hide the visible fragment of any chip clipped at either edge
    // and ramp back to opaque across the rail gap before the next complete chip.
    updateEdgeFades = () => {
        const rail = this.yearsRef;
        if (!rail || !rail.style || typeof rail.style.setProperty !== 'function') return;
        if (typeof rail.getBoundingClientRect !== 'function') return;
        const railRect = rail.getBoundingClientRect();
        const nodes = typeof rail.querySelectorAll === 'function'
            ? rail.querySelectorAll('.timelineYear')
            : [];
        const chips = Array.prototype.map.call(nodes, chip => {
            const rect = chip.getBoundingClientRect();
            return { left: rect.left, right: rect.right };
        });
        const flags = scrollEdgeFlags({
            scrollLeft: rail.scrollLeft,
            scrollWidth: rail.scrollWidth,
            clientWidth: rail.clientWidth
        });
        const fades = edgeFadeGeometry({
            railLeft: railRect.left,
            railRight: railRect.right,
            chips,
            canScrollLeft: flags.canScrollLeft,
            canScrollRight: flags.canScrollRight
        });
        rail.style.setProperty('--timeline-hide-left', `${fades.leftHide}px`);
        rail.style.setProperty('--timeline-ramp-left', `${fades.leftRamp}px`);
        rail.style.setProperty('--timeline-hide-right', `${fades.rightHide}px`);
        rail.style.setProperty('--timeline-ramp-right', `${fades.rightRamp}px`);
    }

    updateRailGeometry = () => {
        const rail = this.yearsRef;
        if (!rail) return;
        const chips = typeof rail.querySelectorAll === 'function'
            ? rail.querySelectorAll('.timelineYear')
            : [];
        const first = chips[0];
        const last = chips[chips.length - 1];
        const widths = spacerWidths({
            railWidth: rail.clientWidth || 0,
            firstChipWidth: first ? first.offsetWidth : 0,
            lastChipWidth: last ? last.offsetWidth : 0
        });
        if (this.spacerStartRef) this.spacerStartRef.style.width = `${widths.start}px`;
        if (this.spacerEndRef) this.spacerEndRef.style.width = `${widths.end}px`;
        this.updateScrollFlags();
        this.updateEdgeFades();
    }

    cancelCenterFrame = () => {
        if (this.centerFrame !== null && typeof window !== 'undefined' && window.cancelAnimationFrame) {
            window.cancelAnimationFrame(this.centerFrame);
        }
        this.centerFrame = null;
    }

    scheduleRailSync = ({ center = false, smooth = true, focusPanel = false } = {}) => {
        this.cancelCenterFrame();
        const run = () => {
            this.centerFrame = null;
            if (this.unmounted || !this.isOpen()) return;
            this.updateShortState();
            this.updateRailGeometry();
            if (center) this.centerActiveYear(smooth);
            if (focusPanel && this.panel) focusWithoutScroll(this.panel);
        };
        if (typeof window !== 'undefined' && typeof window.requestAnimationFrame === 'function') {
            this.centerFrame = window.requestAnimationFrame(run);
        } else {
            run();
        }
    }

    // Centers the selected chip using the exact formula from spec 8.10. Never called from
    // free scrolling.
    centerActiveYear = (smooth = true) => {
        const rail = this.yearsRef;
        if (!rail) return;
        const key = this.activeYearKey();
        const chip = this.yearRefs[String(key)];
        if (!chip) return;
        const railRect = rail.getBoundingClientRect();
        const chipRect = chip.getBoundingClientRect();
        const target = centerScrollTarget({
            railScrollLeft: rail.scrollLeft,
            railClientWidth: rail.clientWidth,
            railLeft: railRect.left,
            chipLeft: chipRect.left,
            chipWidth: chipRect.width,
            scrollWidth: rail.scrollWidth
        });
        const behavior = smooth && !this.reducedMotion ? 'smooth' : 'auto';
        if (typeof rail.scrollTo === 'function') {
            rail.scrollTo({ left: target, behavior });
        } else {
            rail.scrollLeft = target;
        }
    }

    cancelScheduledCompare = () => {
        if (this.compareFrame !== null && typeof window !== 'undefined' && window.cancelAnimationFrame) {
            window.cancelAnimationFrame(this.compareFrame);
            this.compareFrame = null;
        }
    }

    scheduleCompare = (layerId, token) => {
        const setCompareLayers = this.props.onSetCompareLayers;
        if (!setCompareLayers) return;
        const run = () => {
            this.compareFrame = null;
            // While the user switches years quickly, only the newest selection may win.
            if (this.unmounted || !this.selectionGuard.isCurrent(token)) return;
            setCompareLayers(layerId, null);
        };
        // Wait for enableLayer's state update to include the new layer before setting compare ids.
        if (typeof window !== 'undefined' && typeof window.requestAnimationFrame === 'function') {
            if (this.compareFrame !== null) window.cancelAnimationFrame(this.compareFrame);
            this.compareFrame = window.requestAnimationFrame(run);
        } else {
            run();
        }
    }

    applyLayer = (layer) => {
        if (!layer) return;
        const token = this.selectionGuard.begin();
        // Only the layer opened exclusively by timeline navigation is replaced on the next
        // selection; independently opened layers stay on the map (spec 8.13).
        const openBefore = (this.props.openLayers || []).includes(layer.id);
        const previousOwned = this.timelineOwnedLayerId;
        let nextOwned = previousOwned;
        if (previousOwned && previousOwned !== layer.id) nextOwned = null;
        if (nextOwned !== layer.id && !openBefore) {
            nextOwned = layer.id;
        } else if (openBefore && nextOwned !== layer.id) {
            nextOwned = null;
        }
        this.timelineOwnedLayerId = nextOwned;
        this.timelineLayerId = layer.id;
        // Enable the incoming layer before disabling the outgoing timeline-owned layer: when
        // the timeline owns the sole open layer, replacing it must never empty openLayers and
        // drop an active comparison back to normal mode.
        if (this.props.onEnableLayer) this.props.onEnableLayer(layer.id, { zoom: false });
        if (previousOwned && previousOwned !== layer.id && this.props.onDisableLayer) {
            this.props.onDisableLayer(previousOwned);
        }

        // Leaving "today" mode lets the selected historical layer show again.
        let viewMode = this.props.viewMode;
        if (viewMode === 'today' && this.props.onSetViewMode) {
            this.props.onSetViewMode('normal');
            viewMode = 'normal';
        }
        if (this.props.onSetActiveYear) this.props.onSetActiveYear(layer.year);
        this.setState(
            { selectedYear: layer.year, selectedLayerId: layer.id, focusedYearKey: layer.year },
            () => {
                if (this.isOpen()) this.scheduleRailSync({ center: true, smooth: true });
            }
        );

        if (compareLayersForSelection(viewMode, layer.id)) {
            this.scheduleCompare(layer.id, token);
        } else {
            this.cancelScheduledCompare();
        }
    }

    selectYear = (group, explicitLayer = null) => {
        if (!group) return;
        const keepLayerId = this.state.selectedYear === group.year ? this.state.selectedLayerId : null;
        const layer = explicitLayer || pickLayerForYear(group, this.props.activeCategory, { keepLayerId });
        this.applyLayer(layer);
    }

    selectToday = () => {
        this.selectionGuard.begin();
        this.cancelScheduledCompare();
        this.setState(
            { selectedYear: null, selectedLayerId: null, focusedYearKey: TODAY_KEY },
            () => {
                if (this.isOpen()) this.scheduleRailSync({ center: true, smooth: true });
            }
        );
        if (this.props.onSetActiveYear) this.props.onSetActiveYear(null);
        if (this.props.onSetViewMode) this.props.onSetViewMode('today');
    }

    handleCategory = (categoryId) => {
        const hadPopover = this.state.activePopover === POPOVER_FILTER;
        if (this.props.onSetActiveCategory) this.props.onSetActiveCategory(categoryId);
        const { selectedYear, selectedLayerId } = this.state;
        if (selectedYear !== null) {
            const timeline = buildTimeline(this.props.layers || []);
            const group = timeline.find(item => item.year === selectedYear);
            if (group) {
                const candidates = candidatesFor(group, categoryId);
                // Preserve the current map until the user chooses another available year (spec 8.6).
                if (candidates.length > 0) {
                    const layer = pickLayerForYear(group, categoryId, { keepLayerId: selectedLayerId });
                    if (layer && layer.id !== selectedLayerId) {
                        this.applyLayer(layer);
                    }
                }
            }
        }
        if (hadPopover) this.closePopover({ restoreFocus: true });
    }

    handleChooseLayer = (group, layer) => {
        const hadPopover = this.state.activePopover === POPOVER_CHOOSER;
        this.selectYear(group, layer);
        if (hadPopover) this.closePopover({ restoreFocus: true });
    }

    goToKey = (key) => {
        if (key === null || key === undefined) return;
        if (key === TODAY_KEY) {
            this.selectToday();
            return;
        }
        const timeline = buildTimeline(this.props.layers || []);
        const group = timeline.find(item => item.year === key);
        if (group) this.selectYear(group);
    }

    handleYearChipClick = (event, group, isActive, candidates) => {
        if (this.state.isShort && isActive && candidates.length > 1) {
            this.openPopover(POPOVER_CHOOSER, event ? event.currentTarget : null);
            return;
        }
        this.selectYear(group);
    }

    // Keyboard navigation on the year rail (spec 8.11): roving tabIndex, arrows move focus,
    // Home/End jump to the first filtered year / Bugün, Enter and Space activate natively.
    handleYearKeyDown = (event, currentKey, orderedKeys) => {
        if (!event) return;
        const keys = Array.isArray(orderedKeys) && orderedKeys.length > 0
            ? orderedKeys
            : [TODAY_KEY];
        let nextIndex = null;
        const index = keys.findIndex(key => key === currentKey);
        if (event.key === 'ArrowRight') {
            nextIndex = index < 0 ? 0 : Math.min(keys.length - 1, index + 1);
        } else if (event.key === 'ArrowLeft') {
            nextIndex = index < 0 ? keys.length - 1 : Math.max(0, index - 1);
        } else if (event.key === 'Home') {
            nextIndex = 0;
        } else if (event.key === 'End') {
            nextIndex = keys.length - 1;
        }
        if (nextIndex === null) return;
        event.preventDefault();
        const nextKey = keys[nextIndex];
        if (nextKey === currentKey) return;
        this.setState({ focusedYearKey: nextKey });
        focusWithoutScroll(this.yearRefs[String(nextKey)]);
        this.revealYearChip(nextKey);
    }

    // Bring a keyboard-focused chip into the rail view without ever scrolling the page.
    revealYearChip(key) {
        const rail = this.yearsRef;
        const chip = this.yearRefs[String(key)];
        if (!rail || !chip) return;
        const railRect = rail.getBoundingClientRect();
        const chipRect = chip.getBoundingClientRect();
        const margin = 8;
        let target = rail.scrollLeft;
        if (chipRect.left < railRect.left + margin) {
            target = rail.scrollLeft + (chipRect.left - railRect.left) - margin;
        } else if (chipRect.right > railRect.right - margin) {
            target = rail.scrollLeft + (chipRect.right - railRect.right) + margin;
        }
        const max = Math.max(0, rail.scrollWidth - rail.clientWidth);
        target = Math.max(0, Math.min(target, max));
        if (Math.abs(target - rail.scrollLeft) <= 0.5) return;
        const behavior = this.reducedMotion ? 'auto' : 'smooth';
        if (typeof rail.scrollTo === 'function') rail.scrollTo({ left: target, behavior });
        else rail.scrollLeft = target;
    }

    handleYearFocus = (key) => {
        if (this.state.focusedYearKey !== key) this.setState({ focusedYearKey: key });
    }

    // Popovers: category filter (spec 8.6) and candidate chooser (spec 8.7).
    openPopover = (type, trigger) => {
        if (trigger) this.popoverTrigger = trigger;
        this.pendingPopoverFocus = false;
        this.setState({ activePopover: type });
    }

    closePopover = ({ restoreFocus = false } = {}) => {
        if (this.state.activePopover === null) {
            if (restoreFocus) this.restorePopoverFocus();
            return;
        }
        this.pendingPopoverFocus = Boolean(restoreFocus);
        this.setState({ activePopover: null });
    }

    toggleFilterPopover = (event) => {
        if (this.state.activePopover === POPOVER_FILTER) {
            this.closePopover({ restoreFocus: true });
        } else {
            this.openPopover(POPOVER_FILTER, event ? event.currentTarget : null);
        }
    }

    toggleChooserPopover = (event) => {
        if (this.state.activePopover === POPOVER_CHOOSER) {
            this.closePopover({ restoreFocus: true });
        } else {
            this.openPopover(POPOVER_CHOOSER, event ? event.currentTarget : null);
        }
    }

    attachPopoverListeners = () => {
        if (this.popoverListenersAttached) return;
        if (typeof document === 'undefined' || typeof document.addEventListener !== 'function') return;
        document.addEventListener('pointerdown', this.handleDocumentPointerDown, true);
        document.addEventListener('keydown', this.handleDocumentKeyDown, true);
        this.popoverListenersAttached = true;
    }

    detachPopoverListeners = () => {
        if (!this.popoverListenersAttached) return;
        if (typeof document !== 'undefined' && typeof document.removeEventListener === 'function') {
            document.removeEventListener('pointerdown', this.handleDocumentPointerDown, true);
            document.removeEventListener('keydown', this.handleDocumentKeyDown, true);
        }
        this.popoverListenersAttached = false;
    }

    handleDocumentPointerDown = (event) => {
        if (!this.state.activePopover) return;
        const target = event ? event.target : null;
        if (!target) return;
        if (this.popoverRef && typeof this.popoverRef.contains === 'function' && this.popoverRef.contains(target)) {
            return;
        }
        if (typeof target.closest === 'function' && target.closest('[data-timeline-popover-trigger]')) {
            return;
        }
        this.closePopover({ restoreFocus: false });
    }

    // Escape closes the chooser/menu first, before the central Map handler closes the timeline
    // (spec 10.3). Capture phase lets the timeline consume this one key press cleanly.
    handleDocumentKeyDown = (event) => {
        if (!event || event.key !== 'Escape' || !this.state.activePopover) return;
        if (typeof document !== 'undefined' && typeof document.querySelector === 'function') {
            if (document.querySelector('dialog[open]')) return;
        }
        event.preventDefault();
        if (typeof event.stopImmediatePropagation === 'function') event.stopImmediatePropagation();
        if (typeof event.stopPropagation === 'function') event.stopPropagation();
        this.closePopover({ restoreFocus: true });
    }

    cancelPopoverFrame = () => {
        if (this.popoverFrame !== null && typeof window !== 'undefined' && window.cancelAnimationFrame) {
            window.cancelAnimationFrame(this.popoverFrame);
        }
        this.popoverFrame = null;
    }

    schedulePopoverOpen = (focus = true) => {
        this.cancelPopoverFrame();
        const run = () => {
            this.popoverFrame = null;
            if (this.unmounted || !this.state.activePopover) return;
            this.positionPopover();
            if (focus) this.focusPopover();
        };
        if (typeof window !== 'undefined' && typeof window.requestAnimationFrame === 'function') {
            this.popoverFrame = window.requestAnimationFrame(run);
        } else {
            run();
        }
    }

    focusPopover = () => {
        const popover = this.popoverRef;
        if (!popover || typeof popover.querySelectorAll !== 'function') return;
        const options = Array.from(popover.querySelectorAll('button:not(:disabled)'));
        if (options.length === 0) return;
        if (this.state.activePopover === POPOVER_CHOOSER) {
            const selected = popover.querySelector('.isSelected');
            focusWithoutScroll(selected || options[0]);
        } else {
            focusWithoutScroll(options[0]);
        }
    }

    restorePopoverFocus = () => {
        const trigger = this.popoverTrigger;
        if (trigger && trigger.isConnected !== false && typeof trigger.focus === 'function') {
            focusWithoutScroll(trigger);
            return;
        }
        if (this.contextButtonRef && this.contextButtonRef.isConnected !== false) {
            focusWithoutScroll(this.contextButtonRef);
            return;
        }
        const activeChip = this.yearRefs[String(this.activeYearKey())];
        if (activeChip) focusWithoutScroll(activeChip);
    }

    positionPopover = () => {
        const popover = this.popoverRef;
        const panel = this.panel;
        if (!popover || !panel || typeof panel.getBoundingClientRect !== 'function') return;
        const panelRect = panel.getBoundingClientRect();
        if (!panelRect || panelRect.width <= 0) return;
        const popoverWidth = popover.offsetWidth || (typeof popover.getBoundingClientRect === 'function'
            ? popover.getBoundingClientRect().width
            : 224);
        let anchor = null;
        if (this.state.activePopover === POPOVER_FILTER) {
            anchor = this.filterButtonRef;
        } else if (this.contextButtonRef && this.contextButtonRef.offsetWidth > 0) {
            anchor = this.contextButtonRef;
        } else {
            anchor = this.yearRefs[String(this.activeYearKey())];
        }
        let left = 8;
        if (anchor && typeof anchor.getBoundingClientRect === 'function') {
            const anchorRect = anchor.getBoundingClientRect();
            if (anchorRect && anchorRect.width > 0) left = anchorRect.left - panelRect.left;
        }
        const maxLeft = Math.max(8, panelRect.width - popoverWidth - 8);
        left = Math.max(8, Math.min(left, maxLeft));
        popover.style.left = `${Math.round(left)}px`;
        popover.style.maxWidth = `${Math.max(160, Math.round(panelRect.width - 16))}px`;
        const availableAbove = panelRect.top - 8;
        const maxHeight = Math.max(72, Math.min(360, Math.round(availableAbove - 8)));
        popover.style.maxHeight = `${maxHeight}px`;
    }

    // Mouse/pointer drag on the rail (touch uses native momentum). Pointer events are only
    // captured for mouse drags; a movement beyond 6 px suppresses the click that follows.
    handleRailPointerDown = (event) => {
        if (!event || event.pointerType !== 'mouse' || event.button !== 0) return;
        const rail = this.yearsRef;
        if (!rail) return;
        this.suppressRailClick = false;
        const time = eventTime(event);
        this.drag = {
            pointerId: event.pointerId,
            startX: event.clientX,
            startScrollLeft: rail.scrollLeft,
            moved: false,
            samples: [{ x: event.clientX, time }]
        };
        this.attachDragListeners();
    }

    attachDragListeners() {
        if (this.dragListenersAttached) return;
        if (typeof window === 'undefined' || typeof window.addEventListener !== 'function') return;
        window.addEventListener('pointermove', this.handleDragMove, { passive: false });
        window.addEventListener('pointerup', this.handleDragEnd);
        window.addEventListener('pointercancel', this.handleDragCancel);
        this.dragListenersAttached = true;
    }

    detachDragListeners() {
        if (!this.dragListenersAttached) return;
        if (typeof window !== 'undefined' && typeof window.removeEventListener === 'function') {
            window.removeEventListener('pointermove', this.handleDragMove);
            window.removeEventListener('pointerup', this.handleDragEnd);
            window.removeEventListener('pointercancel', this.handleDragCancel);
        }
        this.dragListenersAttached = false;
    }

    handleDragMove = (event) => {
        const drag = this.drag;
        if (!drag) return;
        if (drag.pointerId !== undefined && event.pointerId !== undefined
            && drag.pointerId !== event.pointerId) return;
        const rail = this.yearsRef;
        const dx = event.clientX - drag.startX;
        const now = eventTime(event);
        if (!drag.moved) {
            if (Math.abs(dx) < TIMELINE_DRAG_THRESHOLD) return;
            drag.moved = true;
            this.suppressRailClick = true;
            if (rail && rail.classList) rail.classList.add('isDragging');
            if (rail && typeof rail.setPointerCapture === 'function' && event.pointerId !== undefined) {
                try { rail.setPointerCapture(event.pointerId); } catch (error) { /* best effort */ }
            }
        }
        if (event.cancelable && typeof event.preventDefault === 'function') event.preventDefault();
        drag.samples.push({ x: event.clientX, time: now });
        while (drag.samples.length > 1 && now - drag.samples[0].time > TIMELINE_VELOCITY_WINDOW_MS) {
            drag.samples.shift();
        }
        if (rail) {
            rail.scrollLeft = drag.startScrollLeft - dx;
            this.updateScrollFlags();
            this.updateEdgeFades();
        }
    }

    finishDrag = (event, velocityKnown) => {
        const drag = this.drag;
        if (!drag) return;
        if (event && drag.pointerId !== undefined && event.pointerId !== undefined
            && drag.pointerId !== event.pointerId) return;
        const moved = drag.moved;
        const rail = this.yearsRef;
        this.drag = null;
        this.detachDragListeners();
        if (rail) {
            if (rail.classList) rail.classList.remove('isDragging');
            if (typeof rail.releasePointerCapture === 'function' && drag.pointerId !== undefined) {
                try { rail.releasePointerCapture(drag.pointerId); } catch (error) { /* best effort */ }
            }
        }
        if (!moved) {
            this.suppressRailClick = false;
            return;
        }
        if (rail) {
            const now = event ? eventTime(event) : Date.now();
            const velocityX = velocityKnown && event
                ? pointerVelocity(drag.samples, now, TIMELINE_VELOCITY_WINDOW_MS)
                : 0;
            const chips = typeof rail.querySelectorAll === 'function'
                ? Array.from(rail.querySelectorAll('.timelineYear'))
                : [];
            const centers = chips.map(chip => chip.offsetLeft + chip.offsetWidth / 2);
            const maxScroll = Math.max(0, rail.scrollWidth - rail.clientWidth);
            const target = timelineSnapTarget({
                scrollLeft: rail.scrollLeft,
                clientWidth: rail.clientWidth,
                maxScroll,
                chipCenters: centers,
                velocity: -velocityX
            });
            const behavior = (!velocityKnown || this.reducedMotion) ? 'auto' : 'smooth';
            if (typeof rail.scrollTo === 'function') {
                rail.scrollTo({ left: target, behavior });
            } else {
                rail.scrollLeft = target;
            }
        }
    }

    handleDragEnd = (event) => {
        this.finishDrag(event, true);
    }

    handleDragCancel = (event) => {
        this.finishDrag(event, false);
    }

    handleRailClickCapture = (event) => {
        if (!this.suppressRailClick) return;
        this.suppressRailClick = false;
        if (!event) return;
        if (typeof event.preventDefault === 'function') event.preventDefault();
        if (typeof event.stopPropagation === 'function') event.stopPropagation();
    }

    cleanupDrag = () => {
        this.drag = null;
        this.detachDragListeners();
        if (this.yearsRef && this.yearsRef.classList) this.yearsRef.classList.remove('isDragging');
        this.suppressRailClick = false;
    }

    setRootRef = (element) => {
        if (this.root === element) return;
        this.root = element;
        this.syncResizeObserver();
    }

    setPanelRef = (element) => {
        this.panel = element;
    }

    setToggleRef = (element) => {
        this.toggleRef = element;
    }

    setYearsRef = (element) => {
        if (this.yearsRef === element) return;
        this.detachRail(this.yearsRef);
        this.yearsRef = element;
        if (element) this.attachRail(element);
        this.syncResizeObserver();
    }

    setViewportRef = (element) => {
        this.viewportRef = element;
    }

    setSpacerStartRef = (element) => {
        this.spacerStartRef = element;
    }

    setSpacerEndRef = (element) => {
        this.spacerEndRef = element;
    }

    setFilterButtonRef = (element) => {
        this.filterButtonRef = element;
    }

    setContextButtonRef = (element) => {
        this.contextButtonRef = element;
    }

    setPopoverRef = (element) => {
        this.popoverRef = element;
    }

    registerYearRef = (key, element) => {
        const stringKey = String(key);
        if (element) this.yearRefs[stringKey] = element;
        else delete this.yearRefs[stringKey];
    }

    getSelectedContext() {
        const fullTimeline = buildTimeline(this.props.layers || []);
        const filtered = timelineForCategory(fullTimeline, this.props.activeCategory);
        const selectedYear = this.state.selectedYear;
        const selectedGroup = selectedYear !== null
            ? fullTimeline.find(group => group.year === selectedYear) || null
            : null;
        const candidates = selectedGroup ? candidatesFor(selectedGroup, this.props.activeCategory) : [];
        const chosenLayer = selectedGroup
            ? chosenLayerForGroup(selectedGroup, {
                category: this.props.activeCategory,
                selectedLayerId: this.state.selectedLayerId,
                openLayers: this.props.openLayers || []
            })
            : null;
        return { fullTimeline, filtered, selectedGroup, candidates, chosenLayer };
    }

    getCompareLayerId(context) {
        const selected = context || this.getSelectedContext();
        if (selected.chosenLayer) return selected.chosenLayer.id;
        const openLayers = this.props.openLayers || [];
        for (let index = openLayers.length - 1; index >= 0; index -= 1) {
            const layer = (this.props.layers || []).find(item => item.id === openLayers[index]);
            if (layer) return layer.id;
        }
        return null;
    }

    handleCompare = () => {
        if (this.props.viewMode === 'swipe') {
            if (this.props.onExitComparison) this.props.onExitComparison();
            else if (this.props.onSetViewMode) this.props.onSetViewMode('normal');
            return;
        }
        const layerId = this.getCompareLayerId();
        if (!layerId) return;
        if (this.props.onCompare) this.props.onCompare(layerId);
        else if (this.props.onStartComparison) this.props.onStartComparison(layerId);
        else if (this.props.onSetViewMode) this.props.onSetViewMode('swipe');
    }

    renderFilterButton(categories) {
        const activeCategory = this.props.activeCategory;
        const label = activeCategory
            ? (categoryLabel(activeCategory, categories) || ALL_CATEGORIES_LABEL)
            : ALL_CATEGORIES_LABEL;
        const open = this.state.activePopover === POPOVER_FILTER;
        return (
            <button
                type="button"
                className={`timelineFilterButton appButton appButton-secondary${open ? ' isOpen' : ''}`}
                aria-label={`${FILTER_TITLE}: ${label}`}
                aria-haspopup="dialog"
                aria-expanded={open}
                aria-controls={open ? 'timelineFilterPopover' : undefined}
                data-timeline-popover-trigger="true"
                ref={this.setFilterButtonRef}
                onClick={this.toggleFilterPopover}>
                <Icon name="filter" size={20} />
                <span className="timelineFilterLabel" aria-hidden="true">{label}</span>
            </button>
        );
    }

    renderCloseButton() {
        return (
            <button
                type="button"
                className="timelineCloseButton appButton appButton-icon"
                aria-label={CLOSE_TIMELINE_LABEL}
                onClick={this.handleCloseClick}>
                <Icon name="close" size={20} />
            </button>
        );
    }

    renderCompareButton(context, compareStatus) {
        const compareActive = this.props.viewMode === 'swipe';
        const layerId = this.getCompareLayerId(context);
        if (!compareActive && !layerId) return null;
        const failed = !compareActive && compareStatus === LAYER_STATUS.ERROR;
        const title = compareActive
            ? CLOSE_COMPARE_LABEL
            : (failed ? COMPARE_ERROR_REASON : 'Tarihî görüntüyü günümüzle karşılaştır');
        return (
            <button
                type="button"
                className={`timelineCompareButton appButton appButton-secondary${compareActive ? ' isActive' : ''}`}
                onClick={this.handleCompare}
                disabled={failed}
                aria-label={compareActive ? CLOSE_COMPARE_LABEL : COMPARE_LABEL}
                title={title}>
                {compareActive ? END_COMPARE_LABEL : COMPARE_LABEL}
            </button>
        );
    }

    renderContext(context) {
        const { selectedGroup, candidates, chosenLayer } = context;
        const selectedYear = this.state.selectedYear;
        if (selectedYear === null) {
            return (
                <div className="timelineContext">
                    <span className="timelineContextYear">{TODAY_LABEL}</span>
                    <span className="timelineContextSep" aria-hidden="true">·</span>
                    <span className="timelineContextName">{TODAY_DESCRIPTION}</span>
                </div>
            );
        }
        if (!selectedGroup) return <div className="timelineContext" />;
        const yearLabel = formatYearLabel(selectedGroup.year, selectedGroup.yearApproximate);
        const name = chosenLayer ? candidateDisplayName(chosenLayer) : '';
        const nameCategory = chosenLayer ? categoryShortLabel(chosenLayer.category) : '';
        const nameLower = name.toLocaleLowerCase('tr-TR');
        const categoryLower = nameCategory.toLocaleLowerCase('tr-TR');
        const category = nameCategory
            && nameLower !== categoryLower
            && !nameLower.includes(categoryLower.split(' ')[0])
            ? nameCategory
            : '';
        const hasChooser = candidates.length > 1;
        const chosenIndex = chosenLayer
            ? candidates.findIndex(layer => layer.id === chosenLayer.id)
            : -1;
        const chooserOpen = this.state.activePopover === POPOVER_CHOOSER;
        const content = (
            <React.Fragment>
                <span className="timelineContextYear">{yearLabel}</span>
                <span className="timelineContextSep" aria-hidden="true">·</span>
                <span className="timelineContextName">{name}</span>
                {hasChooser && chosenIndex >= 0 && (
                    <span className="timelineContextIndex" aria-hidden="true">
                        {chosenIndex + 1}/{candidates.length}
                    </span>
                )}
                {category && (
                    <span className="timelineContextCategory">
                        <span className="timelineContextSep" aria-hidden="true">·</span>
                        <span>{category}</span>
                    </span>
                )}
                {hasChooser && (
                    <Icon name="chevronRight" size={16} className="timelineChevron" />
                )}
            </React.Fragment>
        );
        if (!hasChooser) {
            return <div className="timelineContext">{content}</div>;
        }
        return (
            <button
                type="button"
                className={`timelineContext timelineContextButton${chooserOpen ? ' isOpen' : ''}`}
                aria-haspopup="dialog"
                aria-expanded={chooserOpen}
                aria-label={`${yearLabel} · ${name}${category ? ` · ${category}` : ''}, ${candidates.length} görüntüden seç`}
                data-timeline-popover-trigger="true"
                ref={this.setContextButtonRef}
                onClick={this.toggleChooserPopover}>
                {content}
            </button>
        );
    }

    renderFilterPopover(categories) {
        if (this.state.activePopover !== POPOVER_FILTER) return null;
        const items = categoryMenuItems(categories, this.props.activeCategory);
        return (
            <div
                id="timelineFilterPopover"
                className="timelinePopover timelineFilterPopover"
                role="dialog"
                aria-label={FILTER_TITLE}
                ref={this.setPopoverRef}>
                <p className="timelinePopoverTitle">{FILTER_TITLE}</p>
                <div className="timelineFilterOptions" role="group" aria-label={FILTER_TITLE}>
                    {items.map(item => (
                        <button
                            key={item.id === null ? 'all' : item.id}
                            type="button"
                            className={`timelineFilterOption${item.selected ? ' isSelected' : ''}`}
                            aria-pressed={item.selected}
                            onClick={() => this.handleCategory(item.id)}>
                            <span className="timelineOptionCheck" aria-hidden="true">
                                {item.selected && <Icon name="success" size={16} />}
                            </span>
                            <span>{item.label}</span>
                        </button>
                    ))}
                </div>
            </div>
        );
    }

    renderChooser(context) {
        if (this.state.activePopover !== POPOVER_CHOOSER) return null;
        const { selectedGroup, candidates, chosenLayer } = context;
        if (!selectedGroup || candidates.length <= 1) return null;
        const yearLabel = formatYearLabel(selectedGroup.year, selectedGroup.yearApproximate);
        const title = `${yearLabel} yılına ait görüntüler`;
        return (
            <div
                className="timelinePopover timelineChooser"
                role="dialog"
                aria-label={title}
                ref={this.setPopoverRef}>
                <p className="timelineChooserTitle">{title}</p>
                <div className="timelineChooserOptions">
                    {candidates.map(layer => {
                        const selected = Boolean(chosenLayer && layer.id === chosenLayer.id);
                        return (
                            <button
                                key={layer.id}
                                type="button"
                                className={`timelineChooserOption${selected ? ' isSelected' : ''}`}
                                aria-pressed={selected}
                                onClick={() => this.handleChooseLayer(selectedGroup, layer)}>
                                <span className="timelineOptionCheck" aria-hidden="true">
                                    {selected && <Icon name="success" size={16} />}
                                </span>
                                <span className="timelineChooserOptionLabel">
                                    {candidateOptionLabel(layer)}
                                </span>
                            </button>
                        );
                    })}
                </div>
                {chosenLayer && planNoteForLayer(chosenLayer) && (
                    <p className="timelineChooserPlanNote">{PLAN_NOTE}</p>
                )}
            </div>
        );
    }

    renderNotices(context) {
        const { selectedGroup, chosenLayer } = context;
        if (this.state.selectedYear === null || !selectedGroup || !chosenLayer) return null;
        const view = this.props.getView ? this.props.getView() : null;
        const point = view ? view.center : null;
        const knownBounds = this.props.getKnownBounds ? this.props.getKnownBounds(chosenLayer.id) : null;
        const coverageValue = coverage(chosenLayer, { point, knownBounds });
        const planNote = planNoteForLayer(chosenLayer);
        const status = this.props.layerStatuses
            ? getLayerStatus(this.props.layerStatuses, chosenLayer.id)
            : LAYER_STATUS.OFF;
        const errorReason = this.props.layerStatuses
            ? getLayerErrorReason(this.props.layerStatuses, chosenLayer.id)
            : null;
        const notices = [];
        if (coverageValue === COVERAGE.OUTSIDE) {
            notices.push(
                <div key="coverage" className="timelineNotice timelineNotice-warning" role="status">
                    <p className="timelineNoticeText">{OUT_OF_COVERAGE_MESSAGE}</p>
                    <button
                        type="button"
                        className="timelineNoticeAction appButton appButton-primary"
                        onClick={() => this.props.onEnableLayer
                            && this.props.onEnableLayer(chosenLayer.id, { zoom: true })}>
                        {GO_TO_COVERAGE_LABEL}
                    </button>
                </div>
            );
        } else if (coverageValue === COVERAGE.UNKNOWN) {
            notices.push(
                <div key="coverage" className="timelineNotice timelineNotice-info" role="status">
                    <p className="timelineNoticeText">{UNKNOWN_COVERAGE_NOTE}</p>
                </div>
            );
        }
        if (planNote) {
            notices.push(
                <div key="plan" className="timelineNotice timelineNotice-plan">
                    <p className="timelineNoticePlanTitle">{PLAN_NOTICE_LABEL}</p>
                    <p className="timelinePlanNote">{planNote}</p>
                </div>
            );
        }
        if (status === LAYER_STATUS.LOADING) {
            notices.push(
                <div key="loading" className="timelineNotice timelineNotice-info" role="status">
                    <Icon name="loading" size={16} className="timelineNoticeIcon" />
                    <p className="timelineNoticeText">{LOADING_MESSAGE}</p>
                </div>
            );
        }
        if (status === LAYER_STATUS.ERROR) {
            notices.push(
                <div key="error" className="timelineNotice timelineNotice-error" role="alert">
                    <p className="timelineNoticeText" title={getLayerErrorMessage(errorReason)}>
                        {FAILED_MESSAGE}
                    </p>
                    <button
                        type="button"
                        className="timelineNoticeAction appButton appButton-secondary"
                        onClick={() => {
                            if (this.props.onRetryLayer) this.props.onRetryLayer(chosenLayer.id);
                            else if (this.props.onEnableLayer) this.props.onEnableLayer(chosenLayer.id, { zoom: false });
                        }}>
                        {RETRY_LABEL}
                    </button>
                </div>
            );
        }
        if (notices.length === 0) return null;
        return <div className="timelineNotices">{notices}</div>;
    }

    renderRail(context, categories) {
        const { fullTimeline, filtered } = context;
        const selectedYear = this.state.selectedYear;
        const activeCategory = this.props.activeCategory;
        const orderedKeys = orderedYearKeys(filtered);
        const activeKey = activeTimelineKey(selectedYear);
        const focusedKey = this.state.focusedYearKey;
        const tabStopKey = orderedKeys.includes(focusedKey)
            ? focusedKey
            : (orderedKeys.includes(activeKey) ? activeKey : orderedKeys[0]);
        const previousKey = timelineNavKey(fullTimeline, activeCategory, selectedYear, -1);
        const nextKey = timelineNavKey(fullTimeline, activeCategory, selectedYear, 1);

        return (
            <div className="timelineRailRow">
                <button
                    type="button"
                    className="timelineNavButton appButton appButton-icon"
                    data-timeline-nav="prev"
                    aria-label={PREVIOUS_YEAR_LABEL}
                    disabled={previousKey === null}
                    onClick={() => this.goToKey(previousKey)}>
                    <Icon name="chevronLeft" size={20} />
                </button>
                <div
                    className={`timelineYearViewport${this.state.canScrollLeft ? ' canScrollLeft' : ''}${this.state.canScrollRight ? ' canScrollRight' : ''}`}
                    ref={this.setViewportRef}>
                    <div
                        className="timelineYears"
                        role="group"
                        aria-label={YEARS_LABEL}
                        ref={this.setYearsRef}
                        onPointerDown={this.handleRailPointerDown}
                        onClickCapture={this.handleRailClickCapture}
                        onDragStart={event => event.preventDefault()}>
                        <span
                            className="timelineSpacer"
                            aria-hidden="true"
                            ref={this.setSpacerStartRef} />
                        {filtered.map(group => {
                            const candidates = group.layers || [];
                            const count = candidates.length;
                            const isActive = selectedYear === group.year;
                            const yearLabel = formatYearLabel(group.year, group.yearApproximate);
                            const dots = categoryDots(group, {
                                category: activeCategory,
                                selectedLayerId: this.state.selectedLayerId,
                                isActive
                            });
                            const ariaLabel = yearAriaLabel({
                                year: group.year,
                                yearApproximate: group.yearApproximate,
                                count,
                                categoryId: count === 1 ? candidates[0].category : null,
                                selected: isActive
                            });
                            return (
                                <button
                                    key={group.year}
                                    type="button"
                                    className={`timelineYear${isActive ? ' isActive' : ''}${count > 1 ? ' isMultiple' : ''}`}
                                    aria-pressed={isActive}
                                    aria-label={ariaLabel}
                                    tabIndex={tabStopKey === group.year ? 0 : -1}
                                    ref={element => this.registerYearRef(group.year, element)}
                                    onFocus={() => this.handleYearFocus(group.year)}
                                    onKeyDown={event => this.handleYearKeyDown(event, group.year, orderedKeys)}
                                    onClick={event => this.handleYearChipClick(event, group, isActive, candidates)}>
                                    {dots.length > 0 && (
                                        <span className="timelineYearDots" aria-hidden="true">
                                            {dots.map(dot => (
                                                <span
                                                    key={dot}
                                                    className="timelineYearDot"
                                                    data-category={dot} />
                                            ))}
                                        </span>
                                    )}
                                    <span className="timelineYearLabel" aria-hidden="true">{yearLabel}</span>
                                    {count > 1 && (
                                        <span className="timelineYearCount" aria-hidden="true">{count}</span>
                                    )}
                                </button>
                            );
                        })}
                        <button
                            type="button"
                            className={`timelineYear timelineToday${selectedYear === null ? ' isActive' : ''}`}
                            aria-pressed={selectedYear === null}
                            aria-label={todayAriaLabel(selectedYear === null)}
                            tabIndex={tabStopKey === TODAY_KEY ? 0 : -1}
                            ref={element => this.registerYearRef(TODAY_KEY, element)}
                            onFocus={() => this.handleYearFocus(TODAY_KEY)}
                            onKeyDown={event => this.handleYearKeyDown(event, TODAY_KEY, orderedKeys)}
                            onClick={this.selectToday}>
                            <span className="timelineYearLabel" aria-hidden="true">{TODAY_LABEL}</span>
                        </button>
                        <span
                            className="timelineSpacer"
                            aria-hidden="true"
                            ref={this.setSpacerEndRef} />
                    </div>
                </div>
                <button
                    type="button"
                    className="timelineNavButton appButton appButton-icon"
                    data-timeline-nav="next"
                    aria-label={NEXT_YEAR_LABEL}
                    disabled={nextKey === null}
                    onClick={() => this.goToKey(nextKey)}>
                    <Icon name="chevronRight" size={20} />
                </button>
            </div>
        );
    }

    renderShortRow(context, categories) {
        const compareActive = this.props.viewMode === 'swipe';
        return (
            <div className="timelineShortRow">
                {this.renderFilterButton(categories)}
                {this.renderRailButtonsOnly(context, categories)}
                {compareActive && (
                    <button
                        type="button"
                        className="timelineExitCompareButton appButton appButton-secondary"
                        aria-label={CLOSE_COMPARE_LABEL}
                        onClick={this.handleCompare}>
                        {END_COMPARE_LABEL}
                    </button>
                )}
                {this.renderCloseButton()}
            </div>
        );
    }

    renderRailButtonsOnly(context, categories) {
        // Reuse the rail markup without a second wrapper: the short row lays out prev, years,
        // next inline. renderRail returns a row div, so short mode renders its own row.
        const rail = this.renderRail(context, categories);
        const children = React.Children.toArray(rail.props.children);
        return children;
    }

    render() {
        const open = this.isOpen();
        const hidden = Boolean(this.props.hidden);
        const context = this.getSelectedContext();
        const categories = this.props.categories || [];
        const compareLayerId = this.getCompareLayerId(context);
        const compareLayer = compareLayerId
            ? (this.props.layers || []).find(layer => layer.id === compareLayerId)
            : null;
        const compareStatus = compareLayer && this.props.layerStatuses
            ? getLayerStatus(this.props.layerStatuses, compareLayer.id)
            : LAYER_STATUS.OFF;
        const isShort = this.state.isShort;

        return (
            <div
                className={`timelineRoot${hidden ? ' isHidden' : ''}`}
                ref={this.setRootRef}>
                {!open && (
                    <button
                        type="button"
                        className="timelineToggle"
                        aria-expanded={false}
                        aria-controls="timelinePanel"
                        ref={this.setToggleRef}
                        onClick={this.toggleOpen}>
                        <Icon name="timeline" size={20} />
                        <span>{YEARS_LABEL}</span>
                    </button>
                )}
                {open && !this.state.activePopover && this.renderNotices(context)}
                {open && (
                    <section
                        id="timelinePanel"
                        className={`timelinePanel${isShort ? ' isShort' : ''}`}
                        aria-label={TIMELINE_LABEL}
                        tabIndex={-1}
                        ref={this.setPanelRef}>
                        {isShort ? (
                            this.renderShortRow(context, categories)
                        ) : (
                            <React.Fragment>
                                <div className="timelineHeader">
                                    {this.renderFilterButton(categories)}
                                    {this.renderContext(context)}
                                    {this.renderCompareButton(context, compareStatus)}
                                    {this.renderCloseButton()}
                                </div>
                                {this.renderRail(context, categories)}
                            </React.Fragment>
                        )}
                        {this.renderFilterPopover(categories)}
                        {this.renderChooser(context)}
                    </section>
                )}
            </div>
        );
    }
}

export default Timeline;
