import React from 'react';
import LayerPanel from './LayerPanel';
import ActiveLayers from './ActiveLayers';
import ViewModeSwitch from './ViewModeSwitch';
import Icon from './Icon';
import OpacitySlider from './OpacitySlider';
import { LayerInfoTrigger } from './LayerInfo';
import {
    COMPARE_ERROR_REASON,
    getLayerErrorMessage,
    getLayerErrorReason,
    getLayerStatus,
    LAYER_STATUS
} from '../../services/layerService';
import {
    computeReleaseVelocity,
    lockGestureAxis,
    normalizeSheetState,
    prefersReducedMotion,
    resolveSheetSnap,
    sheetDragHeight,
    sheetEase,
    sheetHeights,
    sheetSettleDuration,
    sheetSnapStops,
    sheetVisibleHeight,
    SHEET_DRAG_THRESHOLD,
    SHEET_MANUAL_SCROLL_DECELERATION,
    SHEET_MANUAL_SCROLL_MAX_VELOCITY,
    SHEET_SHORT_ACTIVE_MAX_USABLE,
    SHEET_VELOCITY_THRESHOLD,
    SHEET_VELOCITY_WINDOW_MS,
    stepSheetState
} from '../../utils/viewport';
import {
    getLayerPresentation,
    halfSheetLayout,
    QUICK_CHOICE_COPY,
    QUICK_CHOICE_IDS
} from '../../utils/layerPresentation';
import './MobileBottomSheet.css';

const CREDIT_CLEARANCE = 4;
const FALLBACK_POINTER_ID = 1;

function eventTime(event) {
    const native = event && event.nativeEvent ? event.nativeEvent : event;
    const raw = native && native.timeStamp !== undefined ? native.timeStamp : (event ? event.timeStamp : undefined);
    if (Number.isFinite(raw)) return raw;
    if (typeof performance !== 'undefined' && typeof performance.now === 'function') return performance.now();
    return Date.now();
}

function readPointer(event) {
    const pointerId = event && event.pointerId !== undefined && event.pointerId !== null
        ? event.pointerId
        : FALLBACK_POINTER_ID;
    return {
        pointerId,
        x: Number(event && event.clientX) || 0,
        y: Number(event && event.clientY) || 0,
        time: eventTime(event),
        pointerType: (event && event.pointerType) || 'mouse',
        button: event && event.button !== undefined ? event.button : 0
    };
}

function appendSample(target, y, time) {
    if (!target || !Array.isArray(target.samples)) return;
    const samples = target.samples;
    samples.push({ y, time });
    const cutoff = time - SHEET_VELOCITY_WINDOW_MS;
    while (samples.length > 0 && samples[0].time < cutoff) samples.shift();
}

// The mobile layer panel (spec section 7). Three snap positions — collapsed, half and full —
// all reachable with buttons and keyboard. Pointer gestures own one axis after a 6 px lock;
// the body hands downward pulls at the top boundary to the sheet and upward gestures at the
// top to a manual, momentum-assisted scroll.
class MobileBottomSheet extends React.Component {
    constructor(props) {
        super(props);
        this.sheet = null;
        this.header = null;
        this.body = null;
        this.underlay = null;
        this.summary = null;
        this.appRoot = null;
        this.resizeObserver = null;
        this.observedHeader = null;
        this.collapsedContentHeight = 0;
        this.lastReportedHeaderHeight = null;
        this.lastReportedHeight = null;

        this.drag = null;
        this.pending = null;
        this.manual = null;
        this.activePointerId = null;
        this.pressActive = false;
        this.dragHeight = null;
        this.pendingDragHeight = null;
        this.dragFrame = null;
        this.settleFrame = null;
        this.settling = false;
        this.settlingTarget = null;
        this.momentumFrame = null;
        this.suppressClick = false;
        this.clearClickTimer = null;
        this.creditBeforeDrag = null;
        this.creditTouched = false;
        this.focusOnCollapse = false;
        this.unmounted = false;

        this.state = {
            dragging: false,
            announcement: '',
            expandedCategory: 'map'
        };
    }

    componentDidMount() {
        this.unmounted = false;
        if (this.body) {
            this.body.addEventListener('scroll', this.handleBodyScroll, { passive: true });
        }
        if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
            window.addEventListener('resize', this.handleWindowResize);
        }
        this.observeHeader();
        this.measureCollapsedHeader();
        this.updateAtTopAttribute();
        this.applyGeometry();
        this.reportVisibleHeight();
    }

    componentDidUpdate(prevProps) {
        const currentState = normalizeSheetState(this.props.sheetState);
        const prevStateName = normalizeSheetState(prevProps.sheetState);

        const geometryChanged = prevProps.viewportHeight !== this.props.viewportHeight
            || prevProps.topInset !== this.props.topInset
            || prevProps.safeBottom !== this.props.safeBottom;
        if (geometryChanged) {
            const wasDragging = this.state.dragging;
            this.cancelAllGestureWork();
            this.restoreCreditBottom(this.getCommittedHeight());
            if (wasDragging) {
                this.setState({ dragging: false }, () => {
                    this.applyGeometry();
                    this.reportVisibleHeight();
                });
            }
        }

        if (prevStateName !== currentState && this.settling) {
            // External state changes cancel an in-flight settlement.
            this.cancelSettle();
            this.dragHeight = null;
            this.pendingDragHeight = null;
            if (this.state.dragging) {
                this.setState({ dragging: false }, () => this.applyGeometry());
            }
        }

        if (prevStateName !== currentState && !this.state.dragging) {
            if (this.body) {
                if (currentState !== 'full') {
                    this.body.scrollTop = 0;
                    this.cancelMomentum();
                } else if (prevStateName !== 'full') {
                    this.body.scrollTop = 0;
                }
                this.updateAtTopAttribute();
            }
        }

        if (prevStateName !== currentState) {
            let message = '';
            if (currentState === 'half') message = 'Katmanlar açıldı.';
            else if (currentState === 'full') message = 'Katmanlar tam ekran açıldı.';
            else if (currentState === 'collapsed' && prevStateName !== 'collapsed') {
                message = 'Katman paneli küçültüldü.';
            }
            if (message && message !== this.state.announcement) {
                this.setState({ announcement: message });
            }
            if (currentState === 'collapsed' && prevStateName !== 'collapsed'
                && !this.state.dragging && this.focusOnCollapse) {
                this.focusOnCollapse = false;
                this.focusCompactHeaderSoon();
            }
        }

        this.observeHeader();
        if (currentState === 'collapsed') this.measureCollapsedHeader();
        this.applyGeometry();
        if (!this.state.dragging) this.reportVisibleHeight();
        if (this.body && currentState !== 'full' && !this.state.dragging) {
            this.updateAtTopAttribute();
        }
    }

    componentWillUnmount() {
        this.unmounted = true;
        this.cancelAllGestureWork();
        if (this.clearClickTimer) {
            clearTimeout(this.clearClickTimer);
            this.clearClickTimer = null;
        }
        if (this.body) this.body.removeEventListener('scroll', this.handleBodyScroll);
        if (typeof window !== 'undefined' && typeof window.removeEventListener === 'function') {
            window.removeEventListener('resize', this.handleWindowResize);
        }
        if (this.resizeObserver) {
            this.resizeObserver.disconnect();
            this.resizeObserver = null;
        }
        this.observedHeader = null;
        this.setAppRootClass(false);
        this.restoreCreditOnUnmount();
        if (this.props.onVisibleHeightChange) this.props.onVisibleHeightChange(0);
    }

    // ---- geometry and measurements -----------------------------------------------------

    getViewportHeight = () => Math.max(0, Number(this.props.viewportHeight) || 0)

    getHeights = () => sheetHeights({
        viewportHeight: this.getViewportHeight(),
        topInset: Math.max(0, Number(this.props.topInset) || 0),
        safeBottom: Math.max(0, Number(this.props.safeBottom) || 0),
        hasActiveLayer: this.props.hasActiveLayer !== undefined
            ? Boolean(this.props.hasActiveLayer)
            : Boolean(this.props.openLayers && this.props.openLayers.length > 0),
        measuredCollapsedHeight: this.collapsedContentHeight > 0 ? this.collapsedContentHeight : 0
    })

    getCommittedHeight = () => sheetVisibleHeight(
        normalizeSheetState(this.props.sheetState),
        this.getHeights()
    )

    currentVisualHeight = () => {
        if (this.state.dragging && this.dragHeight !== null) return this.dragHeight;
        if (this.dragHeight !== null) return this.dragHeight;
        return this.getCommittedHeight();
    }

    observeHeader = () => {
        if (typeof window === 'undefined') return;
        const Observer = window.ResizeObserver
            || (typeof ResizeObserver !== 'undefined' ? ResizeObserver : null);
        if (!Observer) return;
        if (!this.resizeObserver) {
            this.resizeObserver = new Observer(() => this.measureCollapsedHeader());
        }
        if (this.observedHeader !== this.header) {
            if (this.observedHeader) this.resizeObserver.unobserve(this.observedHeader);
            if (this.header) this.resizeObserver.observe(this.header);
            this.observedHeader = this.header;
        }
    }

    // The compact header is measured independently; expanded header sizes never overwrite it.
    measureCollapsedHeader = () => {
        if (!this.header) return;
        if (normalizeSheetState(this.props.sheetState) !== 'collapsed') return;
        if (!this.header.classList || !this.header.classList.contains('mobileSheetHeader-compact')) return;
        let raw = 0;
        if (typeof this.header.getBoundingClientRect === 'function') {
            raw = this.header.getBoundingClientRect().height;
        }
        if (!raw) raw = this.header.offsetHeight || 0;
        const height = Math.round(raw);
        if (height <= 0 || height === this.collapsedContentHeight) return;
        this.collapsedContentHeight = height;
        if (this.props.onHeaderHeightChange && height !== this.lastReportedHeaderHeight) {
            this.lastReportedHeaderHeight = height;
            this.props.onHeaderHeightChange(height);
        }
    }

    handleWindowResize = () => {
        if (this.unmounted) return;
        const wasDragging = this.state.dragging;
        this.cancelAllGestureWork();
        this.restoreCreditBottom(this.getCommittedHeight());
        if (normalizeSheetState(this.props.sheetState) === 'collapsed') this.measureCollapsedHeader();
        if (wasDragging) {
            this.setState({ dragging: false }, () => {
                this.applyGeometry();
                this.reportVisibleHeight();
            });
            return;
        }
        this.applyGeometry();
        this.reportVisibleHeight();
    }

    applyGeometry = () => {
        const sheet = this.sheet;
        if (!sheet) return;
        const heights = this.getHeights();
        if (this.state.dragging && this.dragHeight !== null) {
            const full = heights.full;
            sheet.style.height = `${full}px`;
            sheet.style.transform = `translate3d(0, ${full - this.dragHeight}px, 0)`;
            this.updateUnderlay(this.dragHeight, full);
            return;
        }
        const committed = sheetVisibleHeight(normalizeSheetState(this.props.sheetState), heights);
        sheet.style.height = `${committed}px`;
        sheet.style.transform = 'none';
        if (this.underlay) this.underlay.style.height = '0px';
        this.setAppRootClass(false);
    }

    updateUnderlay = (height, full) => {
        if (!this.underlay) return;
        const overflow = Math.max(0, height - full);
        this.underlay.style.height = overflow > 0.5 ? `${Math.ceil(overflow)}px` : '0px';
    }

    updateSheetVisualHeight = (height) => {
        const sheet = this.sheet;
        if (!sheet) return;
        const full = this.getHeights().full;
        sheet.style.height = `${full}px`;
        sheet.style.transform = `translate3d(0, ${full - height}px, 0)`;
        this.updateUnderlay(height, full);
        this.setCreditBottom(height);
        this.setAppRootClass(true);
        if (this.props.onVisibleHeightChange) {
            this.props.onVisibleHeightChange(Math.round(height));
        }
    }

    setAppRootClass = (active) => {
        this.captureAppRoot();
        if (!this.appRoot || !this.appRoot.classList) return;
        this.appRoot.classList.toggle('isSheetDragging', Boolean(active));
    }

    captureAppRoot = () => {
        if (this.appRoot) return;
        if (this.sheet && typeof this.sheet.closest === 'function') {
            this.appRoot = this.sheet.closest('.mapApp');
        }
        if (!this.appRoot && typeof document !== 'undefined') {
            this.appRoot = document.querySelector('.mapApp');
        }
    }

    setCreditBottom = (height) => {
        this.captureAppRoot();
        if (!this.appRoot || !this.appRoot.style) return;
        if (!this.creditTouched) {
            this.creditBeforeDrag = this.appRoot.style.getPropertyValue('--layout-credit-bottom');
            this.creditTouched = true;
        }
        this.appRoot.style.setProperty(
            '--layout-credit-bottom',
            `${Math.round(height) + CREDIT_CLEARANCE}px`
        );
    }

    restoreCreditBottom = (committedHeight) => {
        if (!this.creditTouched) return;
        if (this.appRoot && this.appRoot.style) {
            this.appRoot.style.setProperty(
                '--layout-credit-bottom',
                `${Math.round(committedHeight) + CREDIT_CLEARANCE}px`
            );
        }
        this.creditTouched = false;
        this.creditBeforeDrag = null;
    }

    restoreCreditOnUnmount = () => {
        if (!this.creditTouched) return;
        if (this.appRoot && this.appRoot.style) {
            if (this.creditBeforeDrag) {
                this.appRoot.style.setProperty('--layout-credit-bottom', this.creditBeforeDrag);
            } else {
                this.appRoot.style.removeProperty('--layout-credit-bottom');
            }
        }
        this.creditTouched = false;
        this.creditBeforeDrag = null;
    }

    reportVisibleHeight = () => {
        if (!this.props.onVisibleHeightChange) return;
        const visible = this.getCommittedHeight();
        if (visible === this.lastReportedHeight) return;
        this.lastReportedHeight = visible;
        this.props.onVisibleHeightChange(visible);
    }

    // ---- active layer helpers -----------------------------------------------------------

    getActiveLayerId = () => {
        const { openLayers = [], topVisibleLayerId, viewMode, compare } = this.props;
        if (viewMode === 'swipe' && compare && compare.leftLayerId
            && openLayers.includes(compare.leftLayerId)) {
            return compare.leftLayerId;
        }
        if (topVisibleLayerId && openLayers.includes(topVisibleLayerId)) return topVisibleLayerId;
        return openLayers.length > 0 ? openLayers[openLayers.length - 1] : null;
    }

    getActiveLayer = () => {
        const id = this.getActiveLayerId();
        if (!id) return null;
        return this.props.layers.find(layer => layer.id === id) || null;
    }

    // ---- gesture helpers ----------------------------------------------------------------

    canStartPointer = (event) => {
        if (!event) return false;
        if (event.isPrimary === false) return false;
        const pointerId = event.pointerId !== undefined && event.pointerId !== null
            ? event.pointerId
            : FALLBACK_POINTER_ID;
        if (this.activePointerId !== null && this.activePointerId !== pointerId) return false;
        if (event.pointerType === 'mouse' && event.button !== 0) return false;
        return true;
    }

    capturePointer = (element, pointerId) => {
        if (!element || typeof element.setPointerCapture !== 'function' || pointerId === undefined) return;
        try { element.setPointerCapture(pointerId); } catch (error) { /* pointer already released */ }
    }

    releasePointerCapture = (element, pointerId) => {
        if (!element || typeof element.releasePointerCapture !== 'function' || pointerId === undefined) return;
        try { element.releasePointerCapture(pointerId); } catch (error) { /* already released */ }
    }

    isHeaderInteractiveTarget = (target) => {
        if (!target || typeof target.closest !== 'function') return false;
        const element = target.closest('button, input, a, select, textarea, summary, details, [role="slider"]');
        if (!element) return false;
        if (element.classList && element.classList.contains('mobileSheetGrabber')) return false;
        if (element.classList && element.classList.contains('mobileSheetIdentity')) return false;
        return true;
    }

    isBodyBlockedTarget = (target) => {
        if (!target || typeof target.closest !== 'function') return false;
        const element = target.closest('input, select, textarea, [role="slider"]');
        return Boolean(element);
    }

    cancelFrame = (kind) => {
        const id = this[kind];
        if (id !== null && id !== undefined) {
            const cancel = typeof window !== 'undefined' ? window.cancelAnimationFrame : null;
            if (typeof cancel === 'function') {
                try { cancel(id); } catch (error) { /* ignore */ }
            }
        }
        this[kind] = null;
    }

    cancelSettle = () => {
        this.cancelFrame('settleFrame');
        this.settling = false;
        this.settlingTarget = null;
    }

    cancelMomentum = () => {
        this.cancelFrame('momentumFrame');
    }

    cancelAllGestureWork = () => {
        this.cancelFrame('dragFrame');
        this.cancelSettle();
        this.cancelMomentum();
        this.drag = null;
        this.pending = null;
        this.manual = null;
        this.activePointerId = null;
        this.dragHeight = null;
        this.pendingDragHeight = null;
        this.pressActive = false;
        if (this.underlay) this.underlay.style.height = '0px';
        this.setAppRootClass(false);
    }

    scheduleClearSuppressClick = () => {
        if (this.clearClickTimer) clearTimeout(this.clearClickTimer);
        this.clearClickTimer = setTimeout(() => {
            this.clearClickTimer = null;
            this.suppressClick = false;
        }, 0);
    }

    clearSuppressClick = () => {
        if (this.clearClickTimer) {
            clearTimeout(this.clearClickTimer);
            this.clearClickTimer = null;
        }
        this.suppressClick = false;
    }

    // ---- pointer handling ---------------------------------------------------------------

    handleHeaderPointerDown = (event) => {
        if (!this.canStartPointer(event)) return;
        if (this.isHeaderInteractiveTarget(event.target)) return;
        const p = readPointer(event);
        this.cancelMomentum();
        this.activePointerId = p.pointerId;
        this.pending = null;
        this.manual = null;
        const element = event.currentTarget;
        this.drag = {
            pointerId: p.pointerId,
            startX: p.x,
            startY: p.y,
            baseHeight: this.currentVisualHeight(),
            samples: [{ y: p.y, time: p.time }],
            moved: false,
            axis: null,
            ignored: false,
            captured: false,
            element,
            header: true
        };
        this.pressActive = true;
    }

    handleBodyPointerDown = (event) => {
        if (!this.canStartPointer(event)) return;
        if (this.isBodyBlockedTarget(event.target)) return;
        let resumeTarget = null;
        if (this.settling) {
            // A second gesture can interrupt settlement from its current visual height.
            resumeTarget = this.settlingTarget;
            this.cancelSettle();
            if (this.dragHeight === null) this.dragHeight = this.currentVisualHeight();
        }
        const state = normalizeSheetState(this.props.sheetState);
        if (state === 'collapsed' && !this.state.dragging) return;
        const body = this.body;
        if (!body) return;
        // A new touch stops any JS momentum before deciding who owns the gesture.
        this.cancelMomentum();
        // With positive scrollTop the list uses native vertical scrolling and momentum.
        if (state === 'full' && body.scrollTop > 1 && !resumeTarget) return;
        const p = readPointer(event);
        this.activePointerId = p.pointerId;
        this.drag = null;
        this.manual = null;
        this.pending = {
            pointerId: p.pointerId,
            startX: p.x,
            startY: p.y,
            startTime: p.time,
            samples: [{ y: p.y, time: p.time }],
            element: body,
            axis: null,
            ignored: false,
            resumeTarget
        };
    }

    handlePointerMove = (event) => {
        if (this.drag) {
            this.handleDragMove(event);
            return;
        }
        if (this.manual) {
            this.handleManualMove(event);
            return;
        }
        if (this.pending) {
            this.handlePendingMove(event);
        }
    }

    handlePendingMove = (event) => {
        const pending = this.pending;
        if (!pending || event.pointerId !== pending.pointerId) return;
        const p = readPointer(event);
        appendSample(pending, p.y, p.time);
        if (pending.ignored) return;
        const dx = p.x - pending.startX;
        const dy = p.y - pending.startY;
        if (!pending.axis) {
            const axis = lockGestureAxis(dx, dy, SHEET_DRAG_THRESHOLD);
            if (!axis) return;
            pending.axis = axis;
            this.suppressClick = true;
            if (axis === 'horizontal') {
                pending.ignored = true;
                return;
            }
            const state = normalizeSheetState(this.props.sheetState);
            const interrupting = this.state.dragging && this.dragHeight !== null;
            if (!interrupting && state === 'full' && dy < 0) {
                // At the top of the full list, upward movement scrolls manually because the
                // browser's touch-action policy reserved vertical movement for the component.
                this.pending = null;
                this.startManualScroll(pending, p, event);
                return;
            }
            if (interrupting || (state === 'full' && dy > 0) || state === 'half') {
                this.pending = null;
                this.activePointerId = p.pointerId;
                const drag = {
                    pointerId: p.pointerId,
                    startX: pending.startX,
                    startY: pending.startY,
                    baseHeight: this.currentVisualHeight(),
                    samples: pending.samples.slice(),
                    moved: true,
                    axis: 'vertical',
                    ignored: false,
                    captured: false,
                    element: this.body,
                    header: false
                };
                this.drag = drag;
                this.capturePointer(this.body, p.pointerId);
                drag.captured = true;
                if (!this.state.dragging) this.setState({ dragging: true });
                this.updateDragFromPoint(drag, p, event);
                return;
            }
            pending.ignored = true;
        }
    }

    handleDragMove = (event) => {
        const drag = this.drag;
        if (!drag || event.pointerId !== drag.pointerId) return;
        const p = readPointer(event);
        const dx = p.x - drag.startX;
        const dy = p.y - drag.startY;
        if (!drag.moved) {
            const axis = lockGestureAxis(dx, dy, SHEET_DRAG_THRESHOLD);
            if (!axis) {
                appendSample(drag, p.y, p.time);
                return;
            }
            drag.axis = axis;
            this.suppressClick = true;
            if (axis !== 'vertical') {
                drag.ignored = true;
                return;
            }
            // A second drag may interrupt a running settlement from its current visual height.
            if (this.settling) {
                this.cancelSettle();
                drag.baseHeight = this.currentVisualHeight();
            }
            drag.moved = true;
            if (!drag.captured) {
                this.capturePointer(drag.element, drag.pointerId);
                drag.captured = true;
            }
            this.dragHeight = drag.baseHeight;
            if (!this.state.dragging) this.setState({ dragging: true });
        }
        if (drag.ignored) return;
        this.updateDragFromPoint(drag, p, event);
    }

    updateDragFromPoint = (drag, p, event) => {
        appendSample(drag, p.y, p.time);
        const dy = p.y - drag.startY;
        const heights = this.getHeights();
        let visual;
        if (prefersReducedMotion()) {
            // Reduced motion disables overdrag elasticity while keeping direct manipulation.
            const raw = drag.baseHeight - dy;
            visual = Math.min(heights.full, Math.max(heights.collapsed, raw));
        } else {
            visual = sheetDragHeight({
                startHeight: drag.baseHeight,
                deltaY: dy,
                heights
            });
        }
        this.pendingDragHeight = visual;
        if (this.dragFrame === null) {
            const raf = typeof window !== 'undefined' ? window.requestAnimationFrame : null;
            if (typeof raf === 'function') {
                this.dragFrame = raf(this.applyDragFrame);
            } else {
                this.applyDragFrame();
            }
        }
        if (event && event.cancelable) event.preventDefault();
    }

    applyDragFrame = () => {
        this.dragFrame = null;
        if (this.pendingDragHeight === null || this.pendingDragHeight === undefined) return;
        this.dragHeight = this.pendingDragHeight;
        this.updateSheetVisualHeight(this.dragHeight);
    }

    startManualScroll = (pending, p, event) => {
        const body = this.body;
        if (!body) return;
        const manual = {
            pointerId: p.pointerId,
            element: body,
            startY: pending.startY,
            startScrollTop: body.scrollTop,
            samples: pending.samples.slice()
        };
        this.manual = manual;
        this.activePointerId = p.pointerId;
        this.capturePointer(body, p.pointerId);
        appendSample(manual, p.y, p.time);
        this.applyManualScroll(manual, p.y);
        if (event && event.cancelable) event.preventDefault();
    }

    applyManualScroll = (manual, y) => {
        const body = this.body;
        if (!body) return;
        const offset = manual.startY - y; // finger up (negative dy) advances scrollTop
        this.setBodyScrollTop(manual.startScrollTop + offset);
    }

    handleManualMove = (event) => {
        const manual = this.manual;
        if (!manual || event.pointerId !== manual.pointerId) return;
        const p = readPointer(event);
        appendSample(manual, p.y, p.time);
        this.applyManualScroll(manual, p.y);
        if (event.cancelable) event.preventDefault();
    }

    setBodyScrollTop = (value) => {
        const body = this.body;
        if (!body) return 0;
        const max = Math.max(0, body.scrollHeight - body.clientHeight);
        const next = Math.min(max, Math.max(0, value));
        body.scrollTop = next;
        this.updateAtTopAttribute();
        return next;
    }

    updateAtTopAttribute = () => {
        const body = this.body;
        if (!body) return true;
        const atTop = body.scrollTop <= 1;
        if (typeof body.setAttribute === 'function') {
            body.setAttribute('data-at-top', atTop ? 'true' : 'false');
        }
        return atTop;
    }

    handleBodyScroll = () => {
        this.updateAtTopAttribute();
    }

    startMomentum = (velocity) => {
        if (prefersReducedMotion()) return;
        const body = this.body;
        if (!body) return;
        const max = Math.max(0, body.scrollHeight - body.clientHeight);
        const initial = Math.min(SHEET_MANUAL_SCROLL_MAX_VELOCITY, Math.max(0, velocity));
        if (initial <= 0) return;
        const state = {
            position: body.scrollTop,
            velocity: initial,
            lastTime: null
        };
        if (state.position >= max - 0.5) return;
        const raf = typeof window !== 'undefined' ? window.requestAnimationFrame : null;
        if (typeof raf !== 'function') return;
        const step = (timestamp) => {
            this.momentumFrame = null;
            if (this.unmounted || !this.body) return;
            const currentMax = Math.max(0, body.scrollHeight - body.clientHeight);
            if (state.lastTime === null) {
                state.lastTime = timestamp;
                this.momentumFrame = raf(step);
                return;
            }
            const dt = Math.min(64, Math.max(0, timestamp - state.lastTime));
            state.lastTime = timestamp;
            const nextVelocity = Math.max(0, state.velocity - SHEET_MANUAL_SCROLL_DECELERATION * dt);
            const average = (state.velocity + nextVelocity) / 2;
            state.velocity = nextVelocity;
            state.position = Math.min(currentMax, state.position + average * dt);
            body.scrollTop = state.position;
            this.updateAtTopAttribute();
            if (state.velocity <= 0 || state.position >= currentMax) {
                this.momentumFrame = null;
                return;
            }
            this.momentumFrame = raf(step);
        };
        this.momentumFrame = raf(step);
    }

    handlePointerUp = (event) => {
        const p = readPointer(event);
        const drag = this.drag;
        if (drag && drag.pointerId === p.pointerId) {
            this.drag = null;
            this.activePointerId = null;
            this.pressActive = false;
            this.releasePointerCapture(drag.element, p.pointerId);
            if (!drag.moved || drag.ignored) {
                this.pendingDragHeight = null;
                if (drag.moved && drag.ignored) this.dragHeight = null;
                this.scheduleClearSuppressClick();
                return;
            }
            const velocityY = computeReleaseVelocity(drag.samples, p.time);
            const heights = this.getHeights();
            const currentHeight = this.pendingDragHeight !== null
                ? this.pendingDragHeight
                : (this.dragHeight !== null ? this.dragHeight : drag.baseHeight);
            const state = normalizeSheetState(this.props.sheetState);
            const nextState = resolveSheetSnap({
                state,
                velocityY,
                heights,
                currentHeight
            });
            this.pendingDragHeight = null;
            this.scheduleClearSuppressClick();
            const fling = Math.abs(velocityY) >= SHEET_VELOCITY_THRESHOLD;
            this.settleToState(nextState, {
                velocityY: fling ? velocityY : 0,
                fromHeight: currentHeight,
                canceled: false
            });
            return;
        }
        const manual = this.manual;
        if (manual && manual.pointerId === p.pointerId) {
            this.manual = null;
            this.activePointerId = null;
            this.releasePointerCapture(manual.element, p.pointerId);
            const velocityY = computeReleaseVelocity(manual.samples, p.time);
            this.scheduleClearSuppressClick();
            if (!prefersReducedMotion() && velocityY < 0) {
                const initial = Math.min(SHEET_MANUAL_SCROLL_MAX_VELOCITY, -velocityY);
                if (initial > 0) this.startMomentum(initial);
            }
            return;
        }
        const pending = this.pending;
        if (pending && pending.pointerId === p.pointerId) {
            this.pending = null;
            this.activePointerId = null;
            this.scheduleClearSuppressClick();
            if (pending.resumeTarget) {
                this.settleToState(pending.resumeTarget, {
                    velocityY: 0,
                    fromHeight: this.currentVisualHeight(),
                    canceled: false
                });
            }
        }
    }

    handlePointerCancel = (event) => {
        // lostpointercapture bubbles from descendants; only the element that owns the active
        // gesture can cancel it.
        if (event && event.type === 'lostpointercapture') {
            const owner = this.drag ? this.drag.element : (this.manual ? this.manual.element : null);
            if (!owner || event.target !== owner) return;
        }
        const pointerId = event && event.pointerId !== undefined && event.pointerId !== null
            ? event.pointerId
            : this.activePointerId;
        const drag = this.drag;
        if (drag && (pointerId === undefined || pointerId === null || drag.pointerId === pointerId)) {
            const currentHeight = this.pendingDragHeight !== null
                ? this.pendingDragHeight
                : (this.dragHeight !== null ? this.dragHeight : drag.baseHeight);
            this.drag = null;
            this.pendingDragHeight = null;
            this.activePointerId = null;
            this.pressActive = false;
            this.clearSuppressClick();
            this.releasePointerCapture(drag.element, drag.pointerId);
            if (!drag.moved || drag.ignored || !this.state.dragging) {
                this.dragHeight = null;
                this.applyGeometry();
                return;
            }
            this.settleToState(normalizeSheetState(this.props.sheetState), {
                velocityY: 0,
                fromHeight: currentHeight,
                canceled: true
            });
            return;
        }
        const manual = this.manual;
        if (manual && (pointerId === undefined || pointerId === null || manual.pointerId === pointerId)) {
            this.manual = null;
            this.activePointerId = null;
            this.clearSuppressClick();
            this.releasePointerCapture(manual.element, manual.pointerId);
            this.cancelMomentum();
            return;
        }
        const pending = this.pending;
        if (pending && (pointerId === undefined || pointerId === null || pending.pointerId === pointerId)) {
            this.pending = null;
            this.activePointerId = null;
            this.clearSuppressClick();
        }
    }

    settleToState = (targetState, { velocityY = 0, fromHeight, canceled = false } = {}) => {
        const heights = this.getHeights();
        const target = normalizeSheetState(targetState);
        const targetHeight = sheetVisibleHeight(target, heights);
        const startHeight = Number.isFinite(Number(fromHeight))
            ? Number(fromHeight)
            : this.currentVisualHeight();
        const distance = targetHeight - startHeight;
        this.cancelSettle();
        const reduced = prefersReducedMotion();
        const flingVelocity = canceled ? 0 : velocityY;
        const duration = reduced
            ? 0
            : sheetSettleDuration({ distance, flingVelocity, heights });
        if (duration <= 0) {
            this.finishSettle(target, targetHeight);
            return;
        }
        const raf = typeof window !== 'undefined' ? window.requestAnimationFrame : null;
        if (typeof raf !== 'function') {
            this.finishSettle(target, targetHeight);
            return;
        }
        this.settling = true;
        this.settlingTarget = target;
        let startedAt = null;
        this.dragHeight = startHeight;
        if (!this.state.dragging) this.setState({ dragging: true });
        const step = (timestamp) => {
            this.settleFrame = null;
            if (this.unmounted) return;
            if (startedAt === null) startedAt = timestamp;
            const progress = Math.min(1, Math.max(0, (timestamp - startedAt) / duration));
            const eased = sheetEase(progress);
            const height = startHeight + distance * eased;
            this.dragHeight = height;
            this.pendingDragHeight = height;
            this.updateSheetVisualHeight(height);
            if (progress < 1 && !this.unmounted) {
                this.settleFrame = raf(step);
            } else {
                this.settling = false;
                this.settlingTarget = null;
                this.finishSettle(target, targetHeight);
            }
        };
        this.settleFrame = raf(step);
    }

    finishSettle = (targetState, targetHeight) => {
        this.cancelSettle();
        this.dragHeight = null;
        this.pendingDragHeight = null;
        this.pressActive = false;
        const current = normalizeSheetState(this.props.sheetState);
        if (targetState !== current && this.props.onSheetStateChange) {
            this.props.onSheetStateChange(targetState);
        }
        const finishUi = () => {
            if (this.unmounted) return;
            this.applyGeometry();
            this.restoreCreditBottom(targetHeight);
            this.lastReportedHeight = null;
            this.reportVisibleHeight();
        };
        if (this.state.dragging) {
            this.setState({ dragging: false }, finishUi);
        } else {
            finishUi();
        }
    }

    handleClickCapture = (event) => {
        if (!this.suppressClick) return;
        event.preventDefault();
        event.stopPropagation();
        this.suppressClick = false;
    }

    // ---- explicit controls and keyboard -------------------------------------------------

    setSheetState = (state, { focusHeader = false } = {}) => {
        const next = normalizeSheetState(state);
        if (this.props.onSheetStateChange) this.props.onSheetStateChange(next);
        if (focusHeader && next === 'collapsed') this.focusCompactHeaderSoon();
    }

    focusCompactHeaderSoon = () => {
        const focus = () => {
            if (this.unmounted || !this.sheet) return;
            const target = this.sheet.querySelector('.mobileSheetSummary')
                || this.sheet.querySelector('.mobileSheetGrabber');
            if (!target || typeof target.focus !== 'function') return;
            try { target.focus({ preventScroll: true }); } catch (error) { target.focus(); }
        };
        if (typeof window !== 'undefined' && typeof window.requestAnimationFrame === 'function') {
            window.requestAnimationFrame(focus);
        } else {
            focus();
        }
    }

    handleGrabberClick = () => {
        if (this.suppressClick) {
            this.suppressClick = false;
            return;
        }
        const state = normalizeSheetState(this.props.sheetState);
        const heights = this.getHeights();
        const direction = state === 'full' ? -1 : 1;
        const next = stepSheetState(state, direction, heights);
        if (next !== state) this.setSheetState(next, { focusHeader: next === 'collapsed' });
        else if (state === 'full') this.setSheetState('collapsed', { focusHeader: true });
    }

    handleGrabberKeyDown = (event) => {
        const state = normalizeSheetState(this.props.sheetState);
        const heights = this.getHeights();
        const stops = sheetSnapStops(heights);
        let next = state;
        if (event.key === 'ArrowUp') {
            event.preventDefault();
            next = stepSheetState(state, 1, heights);
        } else if (event.key === 'ArrowDown') {
            event.preventDefault();
            next = stepSheetState(state, -1, heights);
        } else if (event.key === 'End') {
            event.preventDefault();
            next = stops[stops.length - 1];
        } else if (event.key === 'Home') {
            event.preventDefault();
            next = 'collapsed';
        } else {
            return;
        }
        if (next !== state) this.setSheetState(next, { focusHeader: next === 'collapsed' });
    }

    handleOpenPanel = () => {
        const stops = sheetSnapStops(this.getHeights());
        const target = stops.includes('half') ? 'half' : (stops.includes('full') ? 'full' : 'collapsed');
        this.setSheetState(target);
    }

    handleExpandToFull = () => {
        this.setSheetState('full');
    }

    handleCollapseToHalf = () => {
        const stops = sheetSnapStops(this.getHeights());
        const target = stops.includes('half') ? 'half' : 'collapsed';
        this.setSheetState(target, { focusHeader: target === 'collapsed' });
    }

    handleCollapseToCollapsed = () => {
        this.setSheetState('collapsed', { focusHeader: true });
    }

    handleOpenActiveList = () => {
        this.setSheetState('full');
        const focus = () => {
            if (this.unmounted || !this.sheet) return;
            const target = this.sheet.querySelector('.activeLayerItem.isExpanded .activeLayerNameButton');
            if (target && typeof target.focus === 'function') {
                try { target.focus({ preventScroll: true }); } catch (error) { target.focus(); }
            }
        };
        if (typeof window !== 'undefined' && typeof window.requestAnimationFrame === 'function') {
            window.requestAnimationFrame(focus);
        }
    }

    handleActivateCategory = (categoryId) => {
        this.setState({ expandedCategory: categoryId }, () => {
            this.setSheetState('full');
        });
    }

    handleCategoryExpanded = (expanded) => {
        if (!Array.isArray(expanded) || expanded.length === 0) return;
        const next = expanded[expanded.length - 1];
        if (next && next !== this.state.expandedCategory) {
            this.setState({ expandedCategory: next });
        }
    }

    handleOpenTimeline = () => {
        if (this.props.onOpenTimeline) this.props.onOpenTimeline();
    }

    handleCompare = () => {
        if (this.props.viewMode === 'swipe') {
            if (this.props.onExitComparison) this.props.onExitComparison();
            return;
        }
        if (!this.props.onCompare) return;
        this.props.onCompare(this.getActiveLayerId());
    }

    handleEnableLayer = (layerId) => {
        const state = normalizeSheetState(this.props.sheetState);
        if (state === 'collapsed') {
            if (this.props.onEnableLayer) this.props.onEnableLayer(layerId);
            return;
        }
        // Collapse first (240 px/152 px compact geometry and map padding settle), then enable
        // the layer so zoom-to-layer uses the final compact layout.
        this.setSheetState('collapsed');
        const run = () => {
            if (this.unmounted) return;
            if (this.props.onEnableLayer) this.props.onEnableLayer(layerId);
            this.focusCompactHeaderSoon();
        };
        if (typeof window !== 'undefined' && typeof window.requestAnimationFrame === 'function') {
            window.requestAnimationFrame(run);
        } else {
            run();
        }
    }

    handleViewModeChange = (mode) => {
        const {
            openLayers = [],
            opacity = {},
            topVisibleLayerId,
            onOpacityChange,
            onSetViewMode
        } = this.props;
        const targetId = topVisibleLayerId && openLayers.includes(topVisibleLayerId)
            ? topVisibleLayerId
            : openLayers[openLayers.length - 1];
        if (mode === 'opacity' && targetId) {
            const value = opacity[targetId] === undefined ? 100 : opacity[targetId];
            if (value === 100 && onOpacityChange) onOpacityChange(targetId, 60);
        }
        if (onSetViewMode) onSetViewMode(mode);
        if (mode === 'opacity') {
            const focusRange = () => {
                if (this.unmounted || !this.sheet) return;
                const input = this.sheet.querySelector('.activeLayerItem.isExpanded .slider')
                    || this.sheet.querySelector('.slider');
                if (input && typeof input.focus === 'function') {
                    try { input.focus({ preventScroll: true }); } catch (error) { input.focus(); }
                }
            };
            if (typeof window !== 'undefined' && typeof window.requestAnimationFrame === 'function') {
                window.requestAnimationFrame(focusRange);
            } else {
                focusRange();
            }
        }
    }

    handleDisableLayer = (layerId) => {
        if (this.props.onDisableLayer) this.props.onDisableLayer(layerId);
    }

    handleRetryLayer = (layerId) => {
        if (this.props.onRetryLayer) this.props.onRetryLayer(layerId);
    }

    // ---- render -------------------------------------------------------------------------

    renderGrabber(state, label) {
        return (
            <button
                type="button"
                className="mobileSheetGrabber"
                onClick={this.handleGrabberClick}
                onKeyDown={this.handleGrabberKeyDown}
                aria-label={label}
                aria-expanded={state !== 'collapsed'}
                aria-controls="mobileSheetBody">
                <span className="mobileSheetGrabberBar" aria-hidden="true" />
            </button>
        );
    }

    renderIdleCollapsedHeader() {
        return (
            <header
                className="mobileSheetHeader mobileSheetHeader-compact mobileSheetHeader-idle"
                ref={el => { this.header = el; }}>
                {this.renderGrabber('collapsed', 'Katmanları aç')}
                <div className="mobileSheetActions mobileSheetCollapsedIdleActions">
                    <button
                        type="button"
                        className="mobileSheetAction mobileSheetAction-layers appButton appButton-secondary"
                        onClick={this.handleOpenPanel}>
                        <Icon name="layers" size={20} />
                        <span>Katmanlar</span>
                    </button>
                    <button
                        type="button"
                        className="mobileSheetAction mobileSheetAction-years appButton appButton-secondary"
                        onClick={this.handleOpenTimeline}>
                        <Icon name="timeline" size={20} />
                        <span>Yıllar</span>
                    </button>
                </div>
            </header>
        );
    }

    renderCompactHeader(activeLayer, heights) {
        if (!activeLayer) return this.renderIdleCollapsedHeader();
        const {
            layerStatuses,
            opacity = {},
            openLayers = [],
            viewMode,
            onInfoLayer,
            onDisableLayer,
            onOpacityChange
        } = this.props;
        const state = 'collapsed';
        const status = getLayerStatus(layerStatuses, activeLayer.id);
        const errorReason = getLayerErrorReason(layerStatuses, activeLayer.id);
        const controllable = status !== LAYER_STATUS.ERROR;
        const error = status === LAYER_STATUS.ERROR;
        const value = opacity[activeLayer.id] === undefined ? 100 : opacity[activeLayer.id];
        const presentation = getLayerPresentation(activeLayer);
        const multiple = openLayers.length > 1;
        const otherCount = Math.max(0, openLayers.length - 1);
        const shortActive = heights.usableHeight < SHEET_SHORT_ACTIVE_MAX_USABLE;
        const compareActive = viewMode === 'swipe';
        const compareDisabled = !compareActive && !controllable;
        const compareTitle = compareActive
            ? 'Karşılaştırmayı kapat'
            : (error ? COMPARE_ERROR_REASON : 'Tarihî görüntüyü günümüzle karşılaştır');
        const compareLabel = compareActive ? 'Bitir' : 'Karşılaştır';
        const identityContent = (
            <span className="mobileSheetIdentityInner">
                <span className="mobileSheetLayerName">{presentation.title}</span>
                {multiple && (
                    <span className="mobileSheetLayerCount" aria-hidden="true">+{otherCount}</span>
                )}
            </span>
        );
        const identityIsButton = multiple || shortActive;
        return (
            <header
                className={`mobileSheetHeader mobileSheetHeader-compact mobileSheetHeader-active${shortActive ? ' mobileSheetHeader-shortActive' : ''}`}
                ref={el => { this.header = el; }}>
                {this.renderGrabber(state, 'Katmanları aç')}
                <div className="mobileSheetSummary" tabIndex={-1} ref={el => { this.summary = el; }}>
                    {identityIsButton ? (
                        <button
                            type="button"
                            className="mobileSheetIdentity"
                            onClick={this.handleOpenActiveList}
                            aria-label={multiple
                                ? `${presentation.title}, ${otherCount} katman daha açık. Açık katmanları göster`
                                : `${presentation.title}, görünürlük ayarlarını aç`}>
                            {identityContent}
                        </button>
                    ) : (
                        <span className="mobileSheetIdentity mobileSheetIdentity-static">
                            {identityContent}
                        </span>
                    )}
                    {status === LAYER_STATUS.LOADING && (
                        <span className="mobileSheetIdentityStatus" aria-hidden="true">
                            <Icon name="loading" size={16} className="statusIcon statusIcon-loading" />
                        </span>
                    )}
                    <div className="mobileSheetSummaryActions">
                        {shortActive && compareActive && (
                            <button
                                type="button"
                                className="mobileSheetShortAction mobileSheetShortCompare appButton appButton-secondary"
                                onClick={this.handleCompare}
                                aria-label="Karşılaştırmayı kapat"
                                title={compareTitle}>
                                Bitir
                            </button>
                        )}
                        {shortActive && (
                            <button
                                type="button"
                                className="mobileSheetShortAction mobileSheetShortYears appButton appButton-icon"
                                onClick={this.handleOpenTimeline}
                                aria-label="Yıllar"
                                title="Yıllar">
                                <Icon name="timeline" size={20} />
                            </button>
                        )}
                        {onInfoLayer && (
                            <LayerInfoTrigger
                                layer={activeLayer}
                                onOpen={onInfoLayer}
                                className="mobileSheetInfo" />
                        )}
                        <button
                            type="button"
                            className="mobileSheetClose appButton appButton-icon"
                            onClick={() => onDisableLayer(activeLayer.id)}
                            aria-label={`${activeLayer.displayName} katmanını kapat`}>
                            <Icon name="close" size={20} />
                        </button>
                    </div>
                </div>

                {!shortActive && error && (
                    <div
                        className="layerStatus layerStatus-error mobileSheetCollapsedStatus"
                        title={getLayerErrorMessage(errorReason)}>
                        <span className="layerStatusBadge">
                            <Icon name="error" size={16} className="statusIcon" />
                            <span>Yüklenemedi</span>
                        </span>
                        <button
                            type="button"
                            className="retryButton appButton appButton-secondary mobileSheetRetry"
                            onClick={() => this.handleRetryLayer(activeLayer.id)}
                            aria-label={`${activeLayer.displayName} katmanını tekrar dene`}>
                            Tekrar dene
                        </button>
                    </div>
                )}

                {!shortActive && !error && controllable && (
                    <OpacitySlider
                        className="mobileSheetOpacity"
                        layer={activeLayer}
                        value={value}
                        onChange={onOpacityChange} />
                )}

                {!shortActive && (
                    <div className="mobileSheetActions mobileSheetCollapsedActions">
                        <button
                            type="button"
                            className="mobileSheetAction mobileSheetAction-layers appButton appButton-secondary"
                            onClick={this.handleOpenPanel}>
                            Katmanlar
                        </button>
                        <button
                            type="button"
                            className={`mobileSheetAction mobileSheetAction-compare appButton ${compareActive ? 'appButton-secondary isActive' : 'appButton-primary'}`}
                            onClick={this.handleCompare}
                            disabled={compareDisabled}
                            aria-label={compareActive ? 'Karşılaştırmayı kapat' : 'Karşılaştır'}
                            title={compareTitle}
                            ref={el => {
                                if (!el) return;
                                if (error) el.setAttribute('aria-description', COMPARE_ERROR_REASON);
                                else el.removeAttribute('aria-description');
                            }}>
                            {compareLabel}
                        </button>
                        <button
                            type="button"
                            className="mobileSheetAction mobileSheetAction-years appButton appButton-secondary"
                            onClick={this.handleOpenTimeline}>
                            Yıllar
                        </button>
                    </div>
                )}
            </header>
        );
    }

    renderCompareBar() {
        if (this.props.viewMode !== 'swipe') return null;
        const { onExitComparison } = this.props;
        return (
            <div
                className="mobileSheetCompareBar"
                role="group"
                aria-label="Karşılaştırma eylemleri">
                <button
                    type="button"
                    className="mobileSheetCompareButton appButton appButton-secondary"
                    onClick={() => this.setSheetState('collapsed')}>
                    Karşılaştırmaya dön
                </button>
                <button
                    type="button"
                    className="mobileSheetCompareButton appButton appButton-secondary"
                    onClick={() => {
                        if (onExitComparison) onExitComparison();
                        this.setSheetState('collapsed');
                    }}>
                    Bitir
                </button>
            </div>
        );
    }

    renderExpandedHeader(state) {
        const isHalf = state === 'half';
        const grabberLabel = isHalf ? 'Katman panelini genişlet' : 'Katman panelini küçült';
        return (
            <header
                className="mobileSheetHeader mobileSheetHeader-expanded"
                ref={el => { this.header = el; }}>
                {this.renderGrabber(state, grabberLabel)}
                <span className="mobileSheetTitle">Katmanlar</span>
                <div className="mobileSheetHeaderActions">
                    {isHalf ? (
                        <button
                            type="button"
                            className="mobileSheetHeaderButton appButton appButton-icon"
                            onClick={this.handleExpandToFull}
                            aria-label="Katman panelini genişlet"
                            title="Genişlet">
                            <Icon name="chevronRight" size={20} className="iconRotateUp" />
                        </button>
                    ) : (
                        <button
                            type="button"
                            className="mobileSheetHeaderButton appButton appButton-icon"
                            onClick={this.handleCollapseToHalf}
                            aria-label="Katman panelini küçült"
                            title="Yarıya küçült">
                            <Icon name="chevronRight" size={20} className="iconRotateDown" />
                        </button>
                    )}
                    {isHalf ? (
                        <button
                            type="button"
                            className="mobileSheetHeaderButton appButton appButton-icon"
                            onClick={this.handleCollapseToCollapsed}
                            aria-label="Katman panelini kapat"
                            title="Kapat">
                            <Icon name="chevronRight" size={20} className="iconRotateDown" />
                        </button>
                    ) : (
                        <button
                            type="button"
                            className="mobileSheetHeaderButton appButton appButton-icon"
                            onClick={this.handleCollapseToCollapsed}
                            aria-label="Katman panelini kapat"
                            title="Kapat">
                            <Icon name="close" size={20} />
                        </button>
                    )}
                </div>
            </header>
        );
    }

    renderQuickChoice(layer) {
        const presentation = getLayerPresentation(layer);
        const meta = presentation.title.includes(presentation.categorySingular)
            ? null
            : presentation.categorySingular;
        return (
            <li key={layer.id} className="quickChoiceItem">
                <button
                    type="button"
                    className="quickChoiceMain"
                    onClick={() => this.handleEnableLayer(layer.id)}>
                    <span className="quickChoiceTitle">{presentation.title}</span>
                    {meta && <span className="quickChoiceMeta">{meta}</span>}
                </button>
                {this.props.onInfoLayer && (
                    <LayerInfoTrigger
                        layer={layer}
                        onOpen={this.props.onInfoLayer}
                        className="quickChoiceInfo" />
                )}
            </li>
        );
    }

    renderHalfActiveSummary(layer) {
        const presentation = getLayerPresentation(layer);
        const status = getLayerStatus(this.props.layerStatuses, layer.id);
        const canControl = status !== LAYER_STATUS.ERROR;
        const value = this.props.opacity[layer.id] === undefined ? 100 : this.props.opacity[layer.id];
        const showCategory = !presentation.title.includes(presentation.categorySingular);
        const metaParts = [];
        if (showCategory) metaParts.push(presentation.categorySingular);
        if (canControl) metaParts.push(`%${value}`);
        return (
            <li key={layer.id} className="quickChoiceItem halfActiveSummaryItem">
                <button
                    type="button"
                    className="quickChoiceMain"
                    onClick={this.handleOpenActiveList}>
                    <span className="quickChoiceTitle">{presentation.title}</span>
                    {metaParts.length > 0 && (
                        <span className="quickChoiceMeta">{metaParts.join(' · ')}</span>
                    )}
                </button>
                {this.props.onInfoLayer && (
                    <LayerInfoTrigger
                        layer={layer}
                        onOpen={this.props.onInfoLayer}
                        className="quickChoiceInfo" />
                )}
            </li>
        );
    }

    renderHalfBody(heights) {
        const {
            categories,
            layers,
            openLayers = [],
            layerStatuses,
            mapLoaded,
            topVisibleLayerId,
            onInfoLayer,
            registerLayerToggle
        } = this.props;
        const layout = halfSheetLayout({
            halfHeight: heights.half,
            safeBottom: Math.max(0, Number(this.props.safeBottom) || 0),
            hasOpenLayers: openLayers.length > 0,
            openLayerCount: openLayers.length,
            compareActive: this.props.viewMode === 'swipe'
        });
        const layersById = {};
        layers.forEach(layer => { layersById[layer.id] = layer; });
        const activeSummaries = [...openLayers]
            .reverse()
            .slice(0, layout.activeSummaryCount)
            .map(id => layersById[id])
            .filter(Boolean);
        const quickChoices = QUICK_CHOICE_IDS
            .slice(0, layout.quickChoiceCount)
            .map(id => layersById[id])
            .filter(Boolean);
        return (
            <div className="mobileSheetHalfBody">
                <LayerPanel
                    variant="half"
                    categories={categories}
                    layers={layers}
                    openLayers={openLayers}
                    layerStatuses={layerStatuses}
                    mapLoaded={mapLoaded}
                    topVisibleLayerId={topVisibleLayerId}
                    categoryRowHeight={layout.categoryRowHeight}
                    onActivateCategory={this.handleActivateCategory}
                    onEnableLayer={this.handleEnableLayer}
                    onDisableLayer={this.handleDisableLayer}
                    onRetryLayer={this.handleRetryLayer}
                    onInfoLayer={onInfoLayer}
                    registerLayerToggle={registerLayerToggle} />
                {openLayers.length === 0 && quickChoices.length > 0 && (
                    <section className="quickChoices" aria-label="Hızlı seçim">
                        {layout.showQuickHeading && (
                            <h3 className="quickChoicesTitle">{QUICK_CHOICE_COPY.heading}</h3>
                        )}
                        <ul className="quickChoiceList">
                            {quickChoices.map(layer => this.renderQuickChoice(layer))}
                        </ul>
                    </section>
                )}
                {openLayers.length > 0 && activeSummaries.length > 0 && (
                    <section className="quickChoices halfActiveSummaries" aria-label="Açık katmanlar">
                        <ul className="quickChoiceList">
                            {activeSummaries.map(layer => this.renderHalfActiveSummary(layer))}
                        </ul>
                    </section>
                )}
                {layout.showShowAll && (
                    <button
                        type="button"
                        className="quickShowAll appButton appButton-secondary"
                        onClick={() => {
                            this.setState({ expandedCategory: 'map' }, () => this.setSheetState('full'));
                        }}>
                        {QUICK_CHOICE_COPY.showAll}
                    </button>
                )}
            </div>
        );
    }

    renderAdvanced() {
        return (
            <section className="mobileSheetAdvanced" aria-label="Gelişmiş seçenekler">
                <h3 className="mobileSheetAdvancedTitle">Gelişmiş seçenekler</h3>
                <button type="button" className="mobileSheetOption" onClick={this.props.onFlatView}>
                    <span>Düz görünüm</span>
                </button>
                <button type="button" className="mobileSheetOption" onClick={this.props.onHomeView}>
                    <span>Başlangıç görünümüne dön</span>
                </button>
                <p className="mobileSheetAdvancedNote">
                    Güncel yer isimleri haritanın sağ üstündeki etiket düğmesiyle açılır.
                    Bu isimler bugünün bilgisidir; tarihî haritalardaki yazıları kapatabilir.
                </p>
            </section>
        );
    }

    renderFullBody() {
        const {
            categories,
            layers,
            openLayers = [],
            opacity,
            layerStatuses,
            boundsUnavailable,
            mapLoaded,
            topVisibleLayerId,
            viewMode,
            onDisableLayer,
            onDisableAll,
            onBringToFront,
            onMoveLayer,
            onOpacityChange,
            onZoomLayer,
            onRetryLayer,
            onCompare,
            onInfoLayer,
            onSetViewMode,
            registerLayerToggle
        } = this.props;
        const showView = openLayers.length > 0 && Boolean(onSetViewMode);
        return (
            <div className="mobileSheetFullBody">
                <ActiveLayers
                    openLayers={openLayers}
                    layers={layers}
                    layerStatuses={layerStatuses}
                    opacity={opacity}
                    boundsUnavailable={boundsUnavailable}
                    topVisibleLayerId={topVisibleLayerId}
                    showViewMode={false}
                    viewMode={viewMode}
                    onSetViewMode={onSetViewMode}
                    onBringToFront={onBringToFront}
                    onMoveLayer={onMoveLayer}
                    onDisableLayer={onDisableLayer}
                    onDisableAll={onDisableAll}
                    onOpacityChange={onOpacityChange}
                    onZoomLayer={onZoomLayer}
                    onRetryLayer={onRetryLayer}
                    onCompareLayer={onCompare}
                    onInfoLayer={onInfoLayer} />
                <LayerPanel
                    variant="accordion"
                    categories={categories}
                    layers={layers}
                    openLayers={openLayers}
                    layerStatuses={layerStatuses}
                    mapLoaded={mapLoaded}
                    topVisibleLayerId={topVisibleLayerId}
                    preExpandedCategory={this.state.expandedCategory || 'map'}
                    onExpandedChange={this.handleCategoryExpanded}
                    onEnableLayer={this.handleEnableLayer}
                    onDisableLayer={this.handleDisableLayer}
                    onRetryLayer={this.handleRetryLayer}
                    onInfoLayer={onInfoLayer}
                    registerLayerToggle={registerLayerToggle} />
                {showView && (
                    <details className="sheetDisclosure mobileSheetViewDisclosure">
                        <summary className="sheetDisclosureSummary">
                            <span>Görünüm</span>
                            <span className="disclosureChevron" aria-hidden="true">
                                <Icon name="chevronRight" size={16} />
                            </span>
                        </summary>
                        <div className="sheetDisclosureBody">
                            <ViewModeSwitch
                                viewMode={viewMode}
                                hasOpenLayer={openLayers.length > 0}
                                onChange={this.handleViewModeChange} />
                        </div>
                    </details>
                )}
                {this.renderAdvanced()}
            </div>
        );
    }

    render() {
        const { sheetState } = this.props;
        const state = normalizeSheetState(sheetState);
        const heights = this.getHeights();
        const activeLayer = this.getActiveLayer();
        const header = state === 'collapsed'
            ? this.renderCompactHeader(activeLayer, heights)
            : this.renderExpandedHeader(state);
        const gesturing = this.state.dragging;
        let bodyContent = null;
        let bodyMode = state;
        if (gesturing) {
            bodyContent = this.renderFullBody();
            bodyMode = 'full';
        } else if (state === 'full') {
            bodyContent = this.renderFullBody();
        } else if (state === 'half') {
            bodyContent = this.renderHalfBody(heights);
        }
        const className = [
            'mobileSheet',
            `mobileSheet-${state}`,
            gesturing ? 'isDragging' : '',
            bodyMode === 'full' ? 'isFullBody' : ''
        ].filter(Boolean).join(' ');
        const pointerHandlers = {
            onPointerMove: this.handlePointerMove,
            onPointerUp: this.handlePointerUp,
            onPointerCancel: this.handlePointerCancel,
            onLostPointerCapture: this.handlePointerCancel
        };
        return (
            <React.Fragment>
                <div
                    className="mobileSheetUnderlay"
                    aria-hidden="true"
                    ref={el => { this.underlay = el; }} />
                <section
                    className={className}
                    ref={el => { this.sheet = el; }}
                    aria-label="Katmanlar paneli"
                    onClickCapture={this.handleClickCapture}
                    onKeyDownCapture={event => {
                        if (event.key === 'Escape') this.focusOnCollapse = true;
                    }}>
                    {React.cloneElement(header, {
                        onPointerDown: this.handleHeaderPointerDown,
                        ...pointerHandlers
                    })}
                    {state !== 'collapsed' && this.renderCompareBar()}
                    <div
                        id="mobileSheetBody"
                        className="mobileSheetBody"
                        data-at-top="true"
                        ref={el => { this.body = el; }}
                        onPointerDown={this.handleBodyPointerDown}
                        {...pointerHandlers}>
                        {bodyContent}
                    </div>
                    <div className="srOnly" role="status" aria-live="polite" aria-atomic="true">
                        {this.state.announcement}
                    </div>
                </section>
            </React.Fragment>
        );
    }
}

export default MobileBottomSheet;
