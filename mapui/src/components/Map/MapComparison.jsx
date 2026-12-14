import React from 'react';
import * as maplibregl from 'maplibre-gl';
import './MapComparison.css';
import Icon from './Icon';
import { layers } from '../../data/layers';
import { mapboxTileUrl } from './mapbox';
import { getSourceOverrides } from '../../services/mapSourceService';
import { classifyMapError, getLayerStatus, LAYER_STATUS } from '../../services/layerService';
import { setLayerVisible } from '../../services/mapController';
import {
    clampPosition,
    clipPathForPosition,
    compareLabel,
    compareValueText,
    COMPARE_DRAG_THRESHOLD,
    COMPARE_HANDLE_LABEL,
    COMPARE_TODAY_LABEL,
    comparisonDragPosition,
    comparisonGeometry,
    comparisonGrabOffset,
    comparisonSettingsAction,
    createOverlayLayerSpec,
    createOverlayStyle,
    createRequestGuard,
    estimateComparisonLabelWidth,
    fitComparisonLabel,
    labelVisibility,
    nextComparePosition,
    placeCompareSettingsButton,
    resolveCompareLayerId,
    syncOverlayCamera,
    topUsableLayerId
} from '../../services/comparisonService';

const SETTINGS_MENU_ID = 'compare-settings-menu';
const SETTINGS_MENU_ESTIMATED_HEIGHT = 148;

// "Geçmiş ve bugün": a vertical divider with the historical layer on the left and today's
// satellite on the right. The left image is a second, transparent, non-interactive MapLibre map
// laid over the main one and clipped with CSS; see the long comment at the top of
// services/comparisonService.js for why this needs no second set of satellite tiles.
class MapComparison extends React.Component {
    constructor(props) {
        super(props);
        this.state = {
            dragging: false,
            dragPosition: probePosition(props),
            overlayError: false,
            settingsOpen: false
        };
        this.wrapperRef = null;
        this.overlayContainer = null;
        this.overlayMap = null;
        this.appliedLayerId = null;
        this.appliedSourceId = null;
        this.appliedOpacity = null;
        this.pendingLayerId = null;
        this.pendingToken = null;
        this.failedLayerId = null;
        this.lastTopId = null;
        this.previousViewMode = null;
        this.unmounted = false;
        this.requestGuard = createRequestGuard();
        this.sourceOverrides = getSourceOverrides();
        this.layerById = {};
        layers.forEach(layer => { this.layerById[layer.id] = layer; });

        // Divider elements updated directly inside one animation frame while dragging.
        this.lineRef = null;
        this.connectorRef = null;
        this.handleRef = null;
        this.leftLabelRef = null;
        this.leftLabelTextRef = null;
        this.rightLabelRef = null;
        this.rightLabelTextRef = null;
        this.settingsRootRef = null;
        this.settingsButtonRef = null;
        this.settingsMenuRef = null;
        this.visualPosition = null;

        // Pointer gesture state (spec 9.5).
        this.pendingDrag = null;
        this.drag = null;
        this.dragPointerId = undefined;
        this.pendingMovePosition = null;
        this.dragFrame = null;
    }

    componentDidMount() {
        this.syncComparison();
        this.applyVisual(this.position());
        if (typeof document !== 'undefined' && typeof document.addEventListener === 'function') {
            document.addEventListener('pointerdown', this.handleDocumentPointerDown, true);
            document.addEventListener('keydown', this.handleDocumentKeyDown, true);
        }
        if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
            window.addEventListener('resize', this.handleViewportResize);
        }
    }

    componentDidUpdate(prevProps = this.props, prevState = this.state) {
        this.syncComparison();
        if (this.isActive()) {
            this.applyVisual(this.currentVisualPosition());
        }
        if (!prevState.settingsOpen && this.state.settingsOpen) {
            this.focusFirstSettingsItem();
        } else if (prevState.settingsOpen && !this.state.settingsOpen && this.restoreSettingsFocus) {
            this.restoreSettingsFocus = false;
            this.focusSettingsTrigger();
        }
    }

    componentWillUnmount() {
        this.unmounted = true;
        this.cancelDragFrame();
        this.removeDocumentListeners();
        if (typeof window !== 'undefined' && typeof window.removeEventListener === 'function') {
            window.removeEventListener('resize', this.handleViewportResize);
        }
        this.destroyOverlay();
    }

    removeDocumentListeners() {
        if (typeof document !== 'undefined' && typeof document.removeEventListener === 'function') {
            document.removeEventListener('pointerdown', this.handleDocumentPointerDown, true);
            document.removeEventListener('keydown', this.handleDocumentKeyDown, true);
        }
    }

    handleViewportResize = () => {
        this.cancelDragFrame();
        if (this.isActive()) this.applyVisual(this.currentVisualPosition());
    }

    // ---- state plumbing ----------------------------------------------------------------

    isActive() {
        return this.props.viewMode === 'swipe';
    }

    position() {
        const compare = this.props.compare || {};
        return clampPosition(this.state.dragging ? this.state.dragPosition : compare.position);
    }

    currentVisualPosition() {
        if (this.drag) {
            if (this.pendingMovePosition !== null && this.pendingMovePosition !== undefined) {
                return clampPosition(this.pendingMovePosition);
            }
            if (this.visualPosition !== null) return clampPosition(this.visualPosition);
        }
        return this.position();
    }

    currentOpacity(layerId) {
        const value = this.props.opacity ? this.props.opacity[layerId] : undefined;
        return value === undefined ? 100 : value;
    }

    componentLabel() {
        const compare = this.props.compare || {};
        return compareLabel(this.layerById[compare.leftLayerId]);
    }

    geometryContext() {
        const layout = this.props.layout;
        const rect = this.wrapperRef && typeof this.wrapperRef.getBoundingClientRect === 'function'
            ? this.wrapperRef.getBoundingClientRect()
            : null;
        let width = rect && rect.width > 0
            ? rect.width
            : (layout && layout.viewport ? layout.viewport.width : 0);
        if (width <= 0 && typeof window !== 'undefined' && window.innerWidth) width = window.innerWidth;
        const safeInsets = layout && layout.safeInsets
            ? layout.safeInsets
            : { top: 0, right: 0, bottom: 0, left: 0 };
        const safeLeft = Number(safeInsets.left) || 0;
        const safeRight = Number(safeInsets.right) || 0;
        let labelLeftEdge = layout && layout.labels
            ? layout.labels.leftEdge
            : safeLeft + 12;
        let labelRightEdge = layout && layout.labels
            ? layout.labels.rightEdge
            : width - safeRight - 12;
        if ((!layout || !layout.labels) && this.wrapperRef && typeof window !== 'undefined'
            && typeof window.getComputedStyle === 'function') {
            try {
                const target = this.wrapperRef.closest
                    ? (this.wrapperRef.closest('.mapApp') || this.wrapperRef)
                    : this.wrapperRef;
                const style = window.getComputedStyle(target);
                const leftValue = parseFloat(style.getPropertyValue('--layout-compare-label-left'));
                const rightInset = parseFloat(style.getPropertyValue('--layout-compare-label-right'));
                if (Number.isFinite(leftValue)) labelLeftEdge = leftValue;
                if (Number.isFinite(rightInset) && width > 0) labelRightEdge = width - rightInset;
            } catch (error) {
                // Computed style is only a fallback for the geometry model.
            }
        }
        let suppressLabels = false;
        if (layout && layout.viewport) {
            const usable = layout.viewport.height
                - (Number(layout.topInset) || 0)
                - (Number(safeInsets.bottom) || 0);
            suppressLabels = usable < 340;
        }
        return {
            width,
            safeLeft,
            safeRight,
            labelLeftEdge,
            labelRightEdge,
            suppressLabels
        };
    }

    labelStateFor(position, context) {
        const compare = this.props.compare || {};
        const layer = this.layerById[compare.leftLayerId] || null;
        const geometry = comparisonGeometry({
            position,
            width: context.width,
            safeLeft: context.safeLeft,
            safeRight: context.safeRight,
            labelLeftEdge: context.labelLeftEdge,
            labelRightEdge: context.labelRightEdge
        });
        const visibility = labelVisibility(geometry.position);
        const leftFit = context.suppressLabels || !visibility.left || !layer
            ? null
            : fitComparisonLabel(layer, geometry.leftAvailable, { visible: true });
        const rightFits = !context.suppressLabels
            && visibility.right
            && geometry.rightAvailable >= estimateComparisonLabelWidth(COMPARE_TODAY_LABEL);
        return {
            geometry,
            left: leftFit ? { ...leftFit, maxWidth: geometry.leftAvailable } : null,
            right: rightFits
                ? { text: COMPARE_TODAY_LABEL, maxWidth: geometry.rightAvailable }
                : null
        };
    }

    // Applies clip, line, handle, connector and labels together from one position. Called
    // inside a single animation frame while dragging, and after React updates otherwise.
    applyVisual(position) {
        if (!this.isActive()) return;
        const context = this.geometryContext();
        if (!(context.width > 0)) return;
        const state = this.labelStateFor(position, context);
        const { geometry } = state;
        this.visualPosition = geometry.position;

        if (this.overlayContainer && this.overlayContainer.style) {
            const clip = clipPathForPosition(geometry.position);
            this.overlayContainer.style.clipPath = clip;
            this.overlayContainer.style.webkitClipPath = clip;
        }
        if (this.lineRef && this.lineRef.style) {
            this.lineRef.style.left = `${geometry.position}%`;
        }
        if (this.handleRef) {
            if (this.handleRef.style) this.handleRef.style.left = `${geometry.handleX}px`;
            if (typeof this.handleRef.setAttribute === 'function') {
                this.handleRef.setAttribute('aria-valuenow', String(Math.round(geometry.position)));
                this.handleRef.setAttribute('aria-valuetext', compareValueText(geometry.position));
            }
        }
        if (this.connectorRef && this.connectorRef.style) {
            if (geometry.connector) {
                this.connectorRef.style.display = 'block';
                this.connectorRef.style.left = `${geometry.connector.left}px`;
                this.connectorRef.style.width = `${geometry.connector.width}px`;
            } else {
                this.connectorRef.style.display = 'none';
            }
        }
        this.applyLabelRef(this.leftLabelRef, this.leftLabelTextRef, state.left);
        this.applyLabelRef(this.rightLabelRef, this.rightLabelTextRef, state.right);
    }

    applyLabelRef(container, textElement, state) {
        if (!container) return;
        if (!state) {
            if (container.style) container.style.display = 'none';
            return;
        }
        if (container.style) {
            container.style.display = 'inline-flex';
            container.style.maxWidth = `${Math.floor(Math.max(0, state.maxWidth))}px`;
        }
        if (textElement) textElement.textContent = state.text;
    }

    syncComparison() {
        const { map, mapLoaded, viewMode } = this.props;
        if (viewMode !== 'swipe' || !map || !mapLoaded) {
            this.destroyOverlay();
            this.previousViewMode = viewMode;
            return;
        }
        this.ensureOverlay();
        this.followComparedLayer();
        this.syncOverlayLayer();
        this.hideHistoricalLayers();
        this.previousViewMode = viewMode;
    }

    // ---- the extra map ----------------------------------------------------------------

    ensureOverlay() {
        if (this.overlayMap || !this.overlayContainer) return;
        const main = this.props.map;
        if (!main) return;

        const overlay = new maplibregl.Map({
            container: this.overlayContainer,
            // No background layer and no satellite source: the canvas stays transparent and the
            // main map's satellite shows through on the clipped-away side.
            style: createOverlayStyle(),
            interactive: false,
            attributionControl: false,
            maplibreLogo: false,
            // Same tile addressing as the main map (retina tiles, WebP instead of JPEG).
            transformRequest: (url, resourceType) => (
                resourceType === 'Tile'
                    ? { url: mapboxTileUrl(url, window.devicePixelRatio >= 2) }
                    : undefined
            )
        });
        this.overlayMap = overlay;
        overlay.on('load', this.handleOverlayReady);
        overlay.on('error', this.handleOverlayError);
        const canvas = typeof overlay.getCanvas === 'function' ? overlay.getCanvas() : null;
        if (canvas) canvas.setAttribute('tabindex', '-1');

        main.on('move', this.handleMainMove);
        main.on('resize', this.handleMainResize);
        syncOverlayCamera(overlay, main);
    }

    destroyOverlay() {
        const main = this.props.map;
        if (this.overlayMap) {
            if (main && typeof main.off === 'function') {
                main.off('move', this.handleMainMove);
                main.off('resize', this.handleMainResize);
            }
            try {
                this.overlayMap.off('load', this.handleOverlayReady);
                this.overlayMap.off('error', this.handleOverlayError);
                this.overlayMap.remove();
            } catch (error) {
                // A map that is already gone cannot be removed twice.
            }
            this.overlayMap = null;
        }
        this.appliedLayerId = null;
        this.appliedSourceId = null;
        this.appliedOpacity = null;
        this.pendingLayerId = null;
        this.failedLayerId = null;
        // Invalidate anything that was waiting for the overlay style to load.
        this.requestGuard.begin();
    }

    handleMainMove = () => {
        if (!this.overlayMap || !this.props.map) return;
        syncOverlayCamera(this.overlayMap, this.props.map);
    }

    handleMainResize = () => {
        if (!this.overlayMap || !this.props.map) return;
        this.overlayMap.resize();
        syncOverlayCamera(this.overlayMap, this.props.map);
    }

    handleOverlayReady = () => {
        if (!this.overlayMap || this.unmounted) return;
        if (this.pendingLayerId) this.applyOverlayLayer(this.pendingLayerId, this.pendingToken);
    }

    handleOverlayError = (event) => {
        if (this.unmounted || !this.isActive()) return;
        const compare = this.props.compare || {};
        if (!event) return;
        // Errors of a source that is not ours (there is only the compared layer, but be safe).
        if (event.sourceId && event.sourceId !== compare.leftLayerId) return;
        const info = classifyMapError(event);
        // A 404 tile is normal outside the historical sheet's coverage.
        if (info.isOutOfCoverage) return;
        if (!this.state.overlayError) this.setState({ overlayError: true });
    }

    // ---- compared layer ---------------------------------------------------------------

    // While the swipe is on, the compared layer follows user choices: enabling another layer or
    // bringing one to the front switches the left image. An explicit "Karşılaştır" click keeps
    // its layer even when it is not the top one.
    followComparedLayer() {
        const { openLayers, layerStatuses, compare, onSetCompareLayers, onExit } = this.props;
        const current = compare || {};
        const topId = topUsableLayerId(openLayers, layerStatuses);
        const entered = this.previousViewMode !== 'swipe';

        if (entered) {
            // Remember today's top layer so entering the swipe does not immediately replace an
            // explicitly chosen layer.
            this.lastTopId = topId;
            if (!current.leftLayerId) {
                const next = resolveCompareLayerId({ openLayers, layerStatuses });
                if (next) onSetCompareLayers(next, null);
                else if (onExit) onExit();
            }
            return;
        }

        if (!current.leftLayerId) {
            const next = resolveCompareLayerId({ openLayers, layerStatuses });
            if (next) {
                this.lastTopId = next;
                onSetCompareLayers(next, null);
            } else if (!topId && onExit) {
                onExit();
            }
            return;
        }

        // A new layer on top (enabled by the user, or brought to the front) becomes the compared
        // one. Only a change of the top layer triggers this, so an explicitly chosen layer that
        // is not on top stays comparable.
        if (topId !== this.lastTopId) {
            this.lastTopId = topId;
            if (topId) onSetCompareLayers(topId, null);
        }
    }

    syncOverlayLayer() {
        const compare = this.props.compare || {};
        const layerId = compare.leftLayerId;
        if (!this.overlayMap) return;
        if (!layerId) {
            this.clearOverlayLayer();
            return;
        }
        if (this.appliedLayerId === layerId) {
            this.applyOverlayOpacity();
            return;
        }
        if (this.failedLayerId === layerId) {
            this.applyOverlayOpacity();
            return;
        }
        const token = this.requestGuard.begin();
        this.pendingLayerId = layerId;
        this.pendingToken = token;
        if (this.overlayMap.isStyleLoaded()) this.applyOverlayLayer(layerId, token);
    }

    removeAppliedOverlay() {
        const map = this.overlayMap;
        if (!map) return;
        const layerId = this.appliedLayerId;
        const sourceId = this.appliedSourceId || layerId;
        try {
            if (layerId && typeof map.getLayer === 'function' && map.getLayer(layerId)) {
                map.removeLayer(layerId);
            }
            if (sourceId && typeof map.getSource === 'function' && map.getSource(sourceId)) {
                map.removeSource(sourceId);
            }
        } catch (error) {
            // Ignore a layer or source that is already gone.
        }
        this.appliedLayerId = null;
        this.appliedSourceId = null;
        this.appliedOpacity = null;
    }

    applyOverlayLayer(layerId, token) {
        if (!this.overlayMap || this.unmounted) return;
        // Quick switching: only the newest request may win.
        if (layerId !== this.pendingLayerId || !this.requestGuard.isCurrent(token)) return;
        const layer = this.layerById[layerId];
        if (!layer) return;

        try {
            const opacity = this.currentOpacity(layerId);
            const spec = createOverlayLayerSpec(layer, {
                overrides: this.sourceOverrides,
                opacity: opacity / 100
            });
            const map = this.overlayMap;
            // Switching historical candidates keeps only the new layer and source on the overlay.
            this.removeAppliedOverlay();
            if (map.getLayer(layerId)) map.removeLayer(layerId);
            if (map.getSource(spec.sourceId)) map.removeSource(spec.sourceId);
            map.addSource(spec.sourceId, spec.source);
            map.addLayer(spec.layer);
            this.appliedLayerId = layerId;
            this.appliedSourceId = spec.sourceId;
            this.appliedOpacity = opacity;
            this.failedLayerId = null;
            if (this.state.overlayError) this.setState({ overlayError: false });
        } catch (error) {
            this.appliedLayerId = null;
            this.appliedSourceId = null;
            this.appliedOpacity = null;
            this.failedLayerId = layerId;
            if (!this.state.overlayError) this.setState({ overlayError: true });
        }
    }

    clearOverlayLayer() {
        this.removeAppliedOverlay();
        this.pendingLayerId = null;
    }

    applyOverlayOpacity() {
        const map = this.overlayMap;
        const layerId = this.appliedLayerId;
        if (!map || !layerId) return;
        const value = this.currentOpacity(layerId);
        if (value === this.appliedOpacity) return;
        // In swipe mode the opacity slider drives the overlay copy of the layer.
        map.setPaintProperty(layerId, 'raster-opacity', Math.min(1, Math.max(0, value / 100)));
        this.appliedOpacity = value;
    }

    // In swipe mode every historical layer is hidden on the main map: the left side comes from
    // the overlay copy, the right side must be today's satellite only.
    hideHistoricalLayers() {
        const { map, openLayers, layerStatuses } = this.props;
        if (!map) return;
        (openLayers || []).forEach(layerId => {
            if (getLayerStatus(layerStatuses, layerId) === LAYER_STATUS.ERROR) return;
            setLayerVisible(map, layerId, false);
        });
    }

    handleOverlayRetry = () => {
        const compare = this.props.compare || {};
        const layerId = compare.leftLayerId;
        if (!layerId) return;
        this.failedLayerId = null;
        this.appliedLayerId = null;
        this.appliedSourceId = null;
        this.appliedOpacity = null;
        if (this.state.overlayError) this.setState({ overlayError: false });
        // Let the app's normal retry recreate the source and its status; the overlay then copies
        // the fresh layer. Without a retry handler, just rebuild the overlay layer.
        if (this.props.onRetryLayer) this.props.onRetryLayer(layerId);
        else this.syncOverlayLayer();
    }

    // ---- divider dragging and keyboard -------------------------------------------------

    cancelDragFrame() {
        if (this.dragFrame !== null && typeof window !== 'undefined' && typeof window.cancelAnimationFrame === 'function') {
            window.cancelAnimationFrame(this.dragFrame);
        }
        this.dragFrame = null;
    }

    capturePointer(target, pointerId) {
        if (!target || typeof target.setPointerCapture !== 'function' || pointerId === undefined) return;
        try {
            target.setPointerCapture(pointerId);
        } catch (error) {
            // Pointer capture is a nicety; dragging still works without it.
        }
    }

    releasePointer(target, pointerId) {
        if (!target || typeof target.releasePointerCapture !== 'function' || pointerId === undefined) return;
        try {
            target.releasePointerCapture(pointerId);
        } catch (error) {
            // Already released.
        }
    }

    clearDragState() {
        this.cancelDragFrame();
        this.pendingDrag = null;
        this.drag = null;
        this.dragPointerId = undefined;
        this.pendingMovePosition = null;
    }

    handlePointerDown = (event) => {
        // Only the primary button / a primary finger or pen draws the divider.
        if (event.isPrimary === false) return;
        if (event.pointerType === 'mouse' && event.button !== 0) return;
        if (this.drag || this.pendingDrag) return;
        // The map must not start panning under the handle.
        if (event.cancelable !== false && typeof event.preventDefault === 'function') event.preventDefault();
        if (typeof event.stopPropagation === 'function') event.stopPropagation();
        if (this.state.settingsOpen) this.closeSettingsMenu(false);

        const target = event.currentTarget;
        const rect = this.wrapperRef && typeof this.wrapperRef.getBoundingClientRect === 'function'
            ? this.wrapperRef.getBoundingClientRect()
            : null;
        const width = rect && rect.width > 0
            ? rect.width
            : (this.props.layout && this.props.layout.viewport ? this.props.layout.viewport.width : 0);
        if (!(width > 0)) return;
        const position = this.position();
        const grabOffset = comparisonGrabOffset({
            pointerX: event.clientX,
            rectLeft: rect ? rect.left : 0,
            width,
            position
        });
        this.dragPointerId = event.pointerId;
        this.pendingDrag = {
            pointerId: event.pointerId,
            startX: event.clientX,
            startY: event.clientY,
            grabOffset,
            target,
            width,
            rectLeft: rect ? rect.left : 0
        };
        this.pendingMovePosition = null;
        this.capturePointer(target, event.pointerId);
    }

    handlePointerMove = (event) => {
        const pending = this.pendingDrag;
        if (!pending && !this.drag) return;
        if (this.dragPointerId !== undefined && event.pointerId !== undefined
            && event.pointerId !== this.dragPointerId) return;

        if (!this.drag) {
            const dx = event.clientX - pending.startX;
            const dy = event.clientY - pending.startY;
            const threshold = COMPARE_DRAG_THRESHOLD * COMPARE_DRAG_THRESHOLD;
            if (dx * dx + dy * dy < threshold) return;
            // Direction/movement threshold reached: the divider owns the pointer now.
            this.drag = { ...pending };
            this.pendingDrag = null;
            this.visualPosition = this.position();
            this.setState({ dragging: true, dragPosition: this.position() });
        }
        if (event.cancelable !== false && typeof event.preventDefault === 'function') event.preventDefault();
        if (typeof event.stopPropagation === 'function') event.stopPropagation();

        const drag = this.drag;
        if (!drag) return;
        const rect = this.wrapperRef && typeof this.wrapperRef.getBoundingClientRect === 'function'
            ? this.wrapperRef.getBoundingClientRect()
            : null;
        const width = rect && rect.width > 0 ? rect.width : drag.width;
        const rectLeft = rect ? rect.left : drag.rectLeft;
        const next = comparisonDragPosition({
            pointerX: event.clientX,
            rectLeft,
            width,
            grabOffset: drag.grabOffset
        });
        if (next === null) return;
        this.pendingMovePosition = next;
        if (this.dragFrame !== null) return;
        const flush = () => {
            this.dragFrame = null;
            if (!this.drag) return;
            const position = this.pendingMovePosition;
            this.pendingMovePosition = null;
            if (position === null || position === undefined) return;
            this.applyVisual(position);
        };
        if (typeof window !== 'undefined' && typeof window.requestAnimationFrame === 'function') {
            this.dragFrame = window.requestAnimationFrame(flush);
        } else {
            flush();
        }
    }

    handlePointerUp = (event) => {
        if (this.dragPointerId !== undefined && event.pointerId !== undefined
            && event.pointerId !== this.dragPointerId) return;
        if (!this.drag) {
            // A tap/click on the handle without reaching the 3 px drag threshold.
            if (this.pendingDrag) {
                this.releasePointer(this.pendingDrag.target || event.currentTarget, this.dragPointerId);
                this.clearDragState();
            }
            return;
        }
        const target = event.currentTarget;
        const pointerId = event.pointerId;
        this.cancelDragFrame();
        const finalPosition = clampPosition(
            this.pendingMovePosition !== null && this.pendingMovePosition !== undefined
                ? this.pendingMovePosition
                : (this.visualPosition !== null ? this.visualPosition : this.position())
        );
        this.clearDragState();
        this.releasePointer(target, pointerId);
        // Update the shared state first, then release the drag flag: both setStates are batched
        // in the same event, so the divider does not jump back for one frame.
        this.props.onPositionChange(finalPosition);
        this.setState({ dragging: false, dragPosition: finalPosition });
    }

    handlePointerCancel = (event) => {
        if (this.dragPointerId !== undefined && event && event.pointerId !== undefined
            && event.pointerId !== this.dragPointerId) return;
        const target = (event && event.currentTarget) || (this.drag && this.drag.target);
        const pointerId = event ? event.pointerId : this.dragPointerId;
        this.clearDragState();
        this.releasePointer(target, pointerId);
        const committed = clampPosition((this.props.compare || {}).position);
        this.visualPosition = committed;
        this.applyVisual(committed);
        if (this.state.dragging) this.setState({ dragging: false, dragPosition: committed });
    }

    handleLostPointerCapture = (event) => {
        if (this.drag) {
            this.handlePointerCancel(event);
            return;
        }
        if (!this.pendingDrag) return;
        const target = this.pendingDrag.target || (event && event.currentTarget);
        const pointerId = event ? event.pointerId : this.dragPointerId;
        this.clearDragState();
        this.releasePointer(target, pointerId);
    }

    handleKeyDown = (event) => {
        // Escape is handled by the map's single document-level handler when this handle has focus.
        const next = nextComparePosition(this.position(), {
            key: event.key,
            shiftKey: event.shiftKey
        });
        if (next === null) return;
        event.preventDefault();
        this.props.onPositionChange(next);
    }

    // ---- comparison settings menu ------------------------------------------------------

    settingsPlacement() {
        const layout = this.props.layout;
        if (!layout || !layout.viewport || !layout.logo) return null;
        const safeInsets = layout.safeInsets || { left: 0, right: 0 };
        const topLimit = (layout.topRow ? layout.topRow.y + layout.topRow.height : 52) + 8;
        let bottomLimit = layout.logo.y - 8;
        if (layout.preview) {
            // Keep the interactive trigger 12 px clear of the reserved preview rectangle.
            bottomLimit = Math.min(bottomLimit, layout.preview.y - 12);
        }
        return placeCompareSettingsButton({
            width: layout.viewport.width,
            safeLeft: safeInsets.left || 0,
            safeRight: safeInsets.right || 0,
            topLimit,
            bottomLimit,
            handleHitRect: layout.handleHitRect
        });
    }

    focusSettingsTrigger = () => {
        const trigger = this.settingsButtonRef;
        if (!trigger || typeof trigger.focus !== 'function') return;
        try {
            trigger.focus({ preventScroll: true });
        } catch (error) {
            trigger.focus();
        }
    }

    focusFirstSettingsItem = () => {
        const schedule = () => {
            const menu = this.settingsMenuRef;
            if (!menu || typeof menu.querySelector !== 'function') return;
            const first = menu.querySelector('[role="menuitem"]');
            if (first && typeof first.focus === 'function') {
                try {
                    first.focus({ preventScroll: true });
                } catch (error) {
                    first.focus();
                }
            }
        };
        if (typeof window !== 'undefined' && typeof window.requestAnimationFrame === 'function') {
            window.requestAnimationFrame(schedule);
        } else {
            schedule();
        }
    }

    openSettingsMenu = () => {
        this.restoreSettingsFocus = false;
        this.setState({ settingsOpen: true });
    }

    closeSettingsMenu = (restoreFocus) => {
        if (!this.state.settingsOpen) return;
        this.restoreSettingsFocus = Boolean(restoreFocus);
        this.setState({ settingsOpen: false });
    }

    toggleSettingsMenu = () => {
        if (this.state.settingsOpen) this.closeSettingsMenu(true);
        else this.openSettingsMenu();
    }

    handleSettingsAction = (action) => {
        const current = this.position();
        const next = comparisonSettingsAction(current, action);
        this.closeSettingsMenu(true);
        if (next !== null && next !== current) this.props.onPositionChange(next);
    }

    handleDocumentPointerDown = (event) => {
        if (!this.state.settingsOpen) return;
        const root = this.settingsRootRef;
        if (root && typeof root.contains === 'function' && root.contains(event.target)) return;
        this.closeSettingsMenu(false);
    }

    handleDocumentKeyDown = (event) => {
        if (!event || event.key !== 'Escape' || !this.state.settingsOpen) return;
        if (typeof event.preventDefault === 'function') event.preventDefault();
        if (typeof event.stopPropagation === 'function') event.stopPropagation();
        this.closeSettingsMenu(true);
    }

    // ---- rendering ---------------------------------------------------------------------

    renderSettings() {
        const placement = this.settingsPlacement();
        if (!placement) return null;
        const open = this.state.settingsOpen;
        const opensBelow = placement.y < SETTINGS_MENU_ESTIMATED_HEIGHT;
        return (
            <div
                className="compareSettingsRoot"
                ref={el => { this.settingsRootRef = el; }}
                style={{ left: `${placement.x}px`, top: `${placement.y}px` }}>
                <button
                    type="button"
                    className="compareSettingsButton"
                    ref={el => { this.settingsButtonRef = el; }}
                    aria-label="Karşılaştırma ayarları"
                    title="Karşılaştırma ayarları"
                    aria-haspopup="menu"
                    aria-expanded={open}
                    aria-controls={SETTINGS_MENU_ID}
                    onClick={this.toggleSettingsMenu}>
                    <Icon name="filter" size={20} />
                </button>
                {open && (
                    <div
                        id={SETTINGS_MENU_ID}
                        className={`compareSettingsMenu${opensBelow ? ' opensBelow' : ''}`}
                        role="menu"
                        aria-label="Karşılaştırma ayarları"
                        ref={el => { this.settingsMenuRef = el; }}>
                        <button
                            type="button"
                            role="menuitem"
                            className="compareSettingsItem"
                            onClick={() => this.handleSettingsAction('widenHistory')}>
                            <Icon name="chevronLeft" size={18} />
                            <span>Geçmişi genişlet</span>
                        </button>
                        <button
                            type="button"
                            role="menuitem"
                            className="compareSettingsItem"
                            onClick={() => this.handleSettingsAction('center')}>
                            <Icon name="compare" size={18} />
                            <span>Ortala</span>
                        </button>
                        <button
                            type="button"
                            role="menuitem"
                            className="compareSettingsItem"
                            onClick={() => this.handleSettingsAction('widenToday')}>
                            <Icon name="chevronRight" size={18} />
                            <span>Bugünü genişlet</span>
                        </button>
                    </div>
                )}
            </div>
        );
    }

    renderCatalogActions() {
        const { layout, onResumeComparison, onExit } = this.props;
        if (!layout || layout.mode !== 'sheet' || layout.bottomSurface !== 'catalog') return null;
        return (
            <div className="compareCatalogActions" role="group" aria-label="Karşılaştırma eylemleri">
                <button
                    type="button"
                    className="compareCatalogButton appButton appButton-secondary"
                    onClick={() => {
                        if (onResumeComparison) onResumeComparison();
                    }}>
                    Karşılaştırmaya dön
                </button>
                <button
                    type="button"
                    className="compareCatalogButton appButton appButton-secondary"
                    onClick={onExit}
                    aria-label="Karşılaştırmayı kapat">
                    Bitir
                </button>
            </div>
        );
    }

    render() {
        const { compare, layerStatuses, onExit, labelsObscured } = this.props;
        const current = compare || {};
        const active = this.isActive();
        const position = this.position();
        const layer = this.layerById[current.leftLayerId];
        const readableLabel = this.componentLabel();
        const context = this.geometryContext();
        const activeState = active ? this.labelStateFor(position, context) : null;
        const geometry = activeState
            ? activeState.geometry
            : comparisonGeometry({
                position,
                width: context.width,
                safeLeft: context.safeLeft,
                safeRight: context.safeRight,
                labelLeftEdge: context.labelLeftEdge,
                labelRightEdge: context.labelRightEdge
            });
        const leftLabel = activeState ? activeState.left : null;
        const rightLabel = activeState ? activeState.right : null;
        const layerStatus = getLayerStatus(layerStatuses, current.leftLayerId);
        const failed = this.state.overlayError || layerStatus === LAYER_STATUS.ERROR;
        const clip = clipPathForPosition(position);
        const className = [
            'mapComparison',
            active ? 'isActive' : '',
            this.state.dragging ? 'isDragging' : '',
            labelsObscured ? 'isLabelsObscured' : ''
        ].filter(Boolean).join(' ');

        return (
            <div
                className={className}
                ref={el => { this.wrapperRef = el; }}>
                <div
                    className="mapCompareOverlay"
                    ref={el => { this.overlayContainer = el; }}
                    style={active ? { clipPath: clip, WebkitClipPath: clip } : undefined}
                    aria-hidden="true" />
                {active && (
                    <React.Fragment>
                        <span
                            ref={el => { this.leftLabelRef = el; }}
                            className="compareLabel compareLabelHistory"
                            style={{
                                display: leftLabel ? 'inline-flex' : 'none',
                                maxWidth: leftLabel ? `${Math.floor(leftLabel.maxWidth)}px` : undefined
                            }}>
                            <span className="compareLabelText" ref={el => { this.leftLabelTextRef = el; }}>
                                {leftLabel ? leftLabel.text : ''}
                            </span>
                            {failed && <span className="compareLabelNote">Yüklenemedi</span>}
                            {failed && (
                                <button
                                    type="button"
                                    className="compareRetryIcon"
                                    onClick={this.handleOverlayRetry}
                                    title="Tekrar dene"
                                    aria-label="Tekrar dene">
                                    <span className="compareRetryBadge">
                                        <Icon name="retry" size={16} />
                                    </span>
                                </button>
                            )}
                        </span>
                        <span
                            ref={el => { this.rightLabelRef = el; }}
                            className="compareLabel compareLabelToday"
                            style={{
                                display: rightLabel ? 'inline-flex' : 'none',
                                maxWidth: rightLabel ? `${Math.floor(rightLabel.maxWidth)}px` : undefined
                            }}>
                            {/* rightLayerId === null is today's imagery. A second historical
                                layer on the right would be drawn as another clipped copy of
                                the overlay map; see the note in comparisonService. */}
                            <span className="compareLabelText" ref={el => { this.rightLabelTextRef = el; }}>
                                {rightLabel ? rightLabel.text : ''}
                            </span>
                        </span>
                        <div
                            className="compareConnector"
                            ref={el => { this.connectorRef = el; }}
                            aria-hidden="true"
                            style={{
                                display: geometry.connector ? 'block' : 'none',
                                left: geometry.connector ? `${geometry.connector.left}px` : 0,
                                width: geometry.connector ? `${geometry.connector.width}px` : 0
                            }} />
                        <div className="compareLine" ref={el => { this.lineRef = el; }} style={{ left: `${position}%` }} aria-hidden="true" />
                        <div
                            className="compareHandle"
                            ref={el => { this.handleRef = el; }}
                            role="slider"
                            tabIndex={0}
                            aria-label={COMPARE_HANDLE_LABEL}
                            aria-orientation="horizontal"
                            aria-valuemin={0}
                            aria-valuemax={100}
                            aria-valuenow={Math.round(position)}
                            aria-valuetext={compareValueText(position)}
                            aria-describedby="compareKeyboardHint compareSidesDescription"
                            style={{ left: `${geometry.handleX}px` }}
                            onPointerDown={this.handlePointerDown}
                            onPointerMove={this.handlePointerMove}
                            onPointerUp={this.handlePointerUp}
                            onPointerCancel={this.handlePointerCancel}
                            onLostPointerCapture={this.handleLostPointerCapture}
                            onKeyDown={this.handleKeyDown}>
                            <span className="compareHandleDisc">
                                <Icon name="chevronLeft" size={24} />
                                <Icon name="chevronRight" size={24} />
                            </span>
                        </div>
                        <p id="compareKeyboardHint" className="compareSrOnly">
                            Karşılaştırma çizgisini sürükleyebilir veya ok tuşlarıyla taşıyabilirsiniz.
                            Karşılaştırmadan çıkmak için Escape tuşuna basın.
                        </p>
                        <p id="compareSidesDescription" className="compareSrOnly">
                            Sol: {readableLabel ? `Geçmiş · ${readableLabel}` : 'Geçmiş görüntüsü'}.
                            Sağ: Bugün, günümüz uydu görüntüsü.
                        </p>
                        {this.renderSettings()}
                        <button
                            type="button"
                            className="compareExit"
                            onClick={onExit}
                            aria-label="Karşılaştırmayı kapat">
                            <Icon name="close" size={18} />
                            <span>Karşılaştırmayı kapat</span>
                        </button>
                        {this.renderCatalogActions()}
                    </React.Fragment>
                )}
            </div>
        );
    }
}

function probePosition(props) {
    const compare = props && props.compare;
    return clampPosition(compare ? compare.position : 50);
}

export default MapComparison;
