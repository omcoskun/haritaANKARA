import React from 'react';
import * as maplibregl from 'maplibre-gl';
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url';
import { MAP_CONSTANTS } from "../../Constants"
import 'maplibre-gl/dist/maplibre-gl.css';
import "./Map.css";
import { layers, LAYER_CATEGORIES } from '../../data/layers';
import { mapboxTileUrl, satelliteStyle } from './mapbox';
import About from '../About/About';
import LayerPanel from './LayerPanel';
import ActiveLayers from './ActiveLayers';
import MapComparison from './MapComparison';
import MobileBottomSheet from './MobileBottomSheet';
import WelcomePanel from './WelcomePanel';
import MapToast, { TOAST_DURATION_MS } from './MapToast';
import { addMapControls, showFlatView as flatMapView, showHomeView as homeMapView } from './MapControls';
import SearchBox from './SearchBox';
import Timeline from './Timeline';
import LabelsControl from './LabelsControl';
import ShareButton from './ShareButton';
import Icon from './Icon';
import { LayerInfoDialog } from './LayerInfo';
import { zoomForPlaceType } from '../../services/searchService';
import { OSM_ATTRIBUTION_LINK } from '../../services/gazetteerService';
import { raiseLabels } from '../../services/labelsService';
import {
    createSourceSpec,
    getMapboxToken,
    getSourceOverrides,
    redactSensitiveText,
    warnUnknownOverrideIds
} from '../../services/mapSourceService';
import {
    classifyMapError,
    createLayerStatuses,
    getLayerBounds,
    getLayerErrorReason,
    getLayerStatus,
    LAYER_ERROR_REASONS,
    LAYER_STATUS,
    opacityOnEnable,
    reduceLayerStatus,
    statusAnnouncement
} from '../../services/layerService';
import {
    ensureLayer,
    flyToView as flyMapToView,
    getView as getMapView,
    moveLayerToTop,
    removeLayer as removeLayerFromMapController,
    resetNorthPitch as resetMapNorthPitch,
    setLayerOpacity as setMapLayerOpacity,
    setLayerVisible as setMapLayerVisible,
    setMapPadding,
    zoomToLayerBounds
} from '../../services/mapController';
import {
    cancelAllPendingZooms,
    cancelPendingZoom,
    requestPendingZoom,
    takePendingZoom
} from '../../utils/pendingZoom';
import {
    createViewState,
    isHistoricalVisible,
    normalizeViewMode,
    reduceViewState
} from '../../utils/viewState';
import { resolveEscapeAction } from '../../utils/escapePriority';
import { moveLayerInOrder, reorderAnnouncement } from '../../utils/layerPresentation';
import {
    DEFAULT_HEADER_HEIGHT,
    isSheetViewport,
    readViewport,
    sheetMapPadding,
    subscribeViewport
} from '../../utils/viewport';
import { computeLayout, resolveBottomSurface } from '../../utils/layoutRects';
import { TURKISH_MAP_LOCALE } from '../../utils/maplibreLocale';
import {
    KIZILAY_1934_EXAMPLE,
    markWelcomeSeen,
    readWelcomeSeen,
    shouldShowWelcome
} from '../../utils/welcome';
import {
    buildShareUrl,
    DEFAULT_CAMERA,
    parseMapUrlState,
    serializeMapUrlState
} from '../../utils/mapUrlState';
import { createUrlSync } from '../../utils/urlSync';

// In a bundled app MapLibre cannot find its worker file by itself.
maplibregl.setWorkerUrl(workerUrl);

function isDev() {
    try {
        return Boolean(import.meta && import.meta.env && import.meta.env.DEV);
    } catch (error) {
        return false;
    }
}

function describeError(error) {
    if (!error) return 'bilinmeyen hata';
    const parts = [];
    if (error.status !== undefined) parts.push(`status=${error.status}`);
    if (error.message) parts.push(error.message);
    if (error.url) parts.push(error.url);
    return parts.join(' ') || String(error);
}

function warnDev(message, detail) {
    if (!isDev() || typeof console === 'undefined' || !console.warn) return;
    if (detail === undefined) {
        console.warn(message);
    } else {
        console.warn(message, redactSensitiveText(detail));
    }
}

// Mapbox's terms ask for its logo on a map that shows its tiles. Its own library added the
// logo itself; MapLibre does not.
const mapboxLogo = {
    onAdd() {
        this.container = document.createElement('div');
        this.container.className = 'maplibregl-ctrl';
        const link = document.createElement('a');
        link.className = 'mapboxLogo';
        link.href = 'https://www.mapbox.com/';
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
        link.setAttribute('aria-label', 'Mapbox logo');
        this.container.appendChild(link);
        return this.container;
    },
    onRemove() {
        this.container.remove();
    }
};

const SHEET_STATES = ['collapsed', 'half', 'full'];
export { resolveBottomSurface };

function readProbePixels(element, properties) {
    if (!element || typeof window === 'undefined' || typeof window.getComputedStyle !== 'function') return null;
    try {
        const style = window.getComputedStyle(element);
        if (!style) return null;
        const values = {};
        let found = false;
        properties.forEach(property => {
            const raw = style[property];
            if (raw === undefined || raw === null || raw === '') return;
            const numeric = parseFloat(raw);
            if (!Number.isFinite(numeric)) return;
            values[property] = Math.max(0, Math.round(numeric));
            found = true;
        });
        return found ? values : null;
    } catch (error) {
        return null;
    }
}

const BASE_ATTRIBUTION_LINKS = [
    '<a href="https://www.linkedin.com/in/ibrahimsaricicek/" target="_blank" rel="noopener noreferrer">Harita Ankara: İbrahim Sarıçiçek</a>',
    '<a href="https://maplibre.org/" target="_blank" rel="noopener noreferrer">MapLibre</a>'
];

class Map extends React.Component {
    constructor(props) {
        super(props);
        this.map = null;
        this.pendingZoom = {};
        this.layerCheckboxes = {};
        this.currentSelectionLayerId = null;
        this.unmounted = false;
        // Saving the mode the swipe was opened from lets "Karşılaştırmayı kapat" return to it.
        this.viewModeBeforeComparison = null;
        this.searchMarker = null;
        this.searchBox = null;
        this.compareFrame = null;
        this.attributionControl = null;
        this.attributionObserver = null;
        this.attributionCheckTimer = null;
        this.gazetteerAttributionAdded = false;
        this.mapboxToken = getMapboxToken();
        this.sourceOverrides = getSourceOverrides();
        warnUnknownOverrideIds(this.sourceOverrides, layers);
        this.layerById = {};
        layers.forEach(layer => { this.layerById[layer.id] = layer; });
        const view = createViewState();
        const viewport = readViewport();
        this.mapControls = null;
        this.stopViewportWatch = null;
        this.toastTimer = null;
        this.toastCounter = 0;
        this.searchListboxOpen = false;
        this.pendingToast = null;
        this.pendingCompareHandleFocus = false;
        this.pendingWelcomeView = null;
        // Room the mobile sheet takes at the bottom of the map, in pixels (see setMapPadding).
        this.sheetPaddingPx = 0;
        this.safeAreaProbe = null;
        this.previewInsetProbe = null;
        this.lastLayoutSignature = '';
        this.coarsePointer = false;
        try {
            this.coarsePointer = typeof window.matchMedia === 'function'
                && window.matchMedia('(pointer: coarse)').matches;
        } catch (error) {
            this.coarsePointer = false;
        }
        // A parsed shared link (#v=1&...) is applied after the map loads; bad hashes open normally.
        const initialHash = typeof window !== 'undefined' && window.location ? window.location.hash : '';
        this.initialUrlState = parseMapUrlState(initialHash);
        this.urlSync = null;
        this.state = {
            mapLoaded: false,
            panelOpen: false,
            aboutOpen: false,
            layerInfoLayerId: null,
            safeInsets: { top: 0, right: 0, bottom: 0, left: 0 },
            previewTopInset: 0,
            attributionCompact: false,
            labelsSettingsOpen: false,
            searchOverlayOpen: false,
            welcomeHeight: 0,
            // Shared app state used by parallel feature work.
            // openLayers is ordered from the bottom layer to the top layer.
            openLayers: [],
            opacity: {},
            layerStatuses: createLayerStatuses(layers),
            viewMode: view.viewMode,
            compare: view.compare,
            activeYear: null,
            activeCategory: null,
            labelsVisible: false,
            sheetState: 'collapsed',
            sheetHeaderHeight: DEFAULT_HEADER_HEIGHT,
            timelineOpen: false,
            timelinePanelHeight: 0,
            controlsMenuOpen: false,
            // A first visit sees the intro card.
            // A valid shared link (#v=1&...) opens straight into the map.
            welcomeOpen: this.initialUrlState
                ? false
                : shouldShowWelcome({ seen: readWelcomeSeen(), hash: '' }),
            viewport,
            toast: null,
            boundsUnavailable: {},
            statusAnnouncement: ''
        };
    }

    componentDidMount() {
        const map = new maplibregl.Map({
            container: this.mapContainer,
            style: satelliteStyle(this.mapboxToken),
            ...MAP_CONSTANTS.START_VIEW,
            maxBounds: MAP_CONSTANTS.MAX_BOUNDS,
            // MapLibre's own buttons get Turkish tooltips and aria labels.
            locale: TURKISH_MAP_LOCALE,
            // The credits sit with the other map credits in the bottom-right corner. The control
            // is managed here so the OpenStreetMap credit can be added once search data loads.
            attributionControl: false,
            transformRequest: (url, resourceType) =>
                resourceType === 'Tile' ? { url: mapboxTileUrl(url, window.devicePixelRatio >= 2) } : undefined
        });
        this.map = map;
        this.addAttributionControl();

        // Zoom, compass, locate, full screen and this app's own view and label buttons.
        this.mapControls = addMapControls(map, {
            container: this.appContainer,
            labelsVisible: this.state.labelsVisible,
            onLabelsToggle: this.setLabelsVisible,
            onGeolocationMessage: this.showToast,
            onMenuOpenChange: this.setControlsMenuOpen,
            onAbout: () => this.setAboutOpen(true)
        });
        map.addControl(new maplibregl.ScaleControl(), 'bottom-right');
        map.addControl(mapboxLogo, 'bottom-left');
        this.refreshInsets();
        const initialLayout = this.getLayout();
        this.syncControlsLayout(initialLayout);
        this.syncMapPadding(initialLayout);

        // The bottom sheet and the panel follow the visible size: address bar, rotation, resize.
        this.stopViewportWatch = subscribeViewport(window, viewport => {
            if (this.unmounted) return;
            const insets = this.measureInsets();
            this.setState(state => {
                const next = { viewport };
                if (insets) {
                    next.safeInsets = insets.safeInsets;
                    next.previewTopInset = insets.previewTopInset;
                }
                return next;
            });
        });
        document.addEventListener('keydown', this.handleKeyDown);

        // The bottom sheet mounts before the map (children first), so its height is published
        // again now that the app container ref exists.
        this.syncMapPadding(this.getLayout());

        // On a narrow screen MapLibre shows the credits open until the map is first moved,
        // and there they cover the Mapbox logo. Fold them behind the (i) button from the
        // start, as Mapbox's library did.
        const openCredits = map.getContainer().querySelector('.maplibregl-ctrl-attrib.maplibregl-compact-show');
        if (openCredits) {
            openCredits.classList.remove('maplibregl-compact-show');
        }

        map.on('load', this.handleMapLoad);
        map.on('sourcedata', this.handleSourceEvent);
        map.on('error', this.handleMapError);
        map.on('moveend', this.handleMapMoveEnd);
        this.urlSync = createUrlSync({ readHash: this.serializeCurrentUrl });
    }

    componentWillUnmount() {
        this.unmounted = true;
        this.pendingZoom = cancelAllPendingZooms(this.pendingZoom);
        this.layerCheckboxes = {};
        if (this.urlSync) {
            this.urlSync.dispose();
            this.urlSync = null;
        }
        document.removeEventListener('keydown', this.handleKeyDown);
        if (this.stopViewportWatch) {
            this.stopViewportWatch();
            this.stopViewportWatch = null;
        }
        if (this.toastTimer) {
            clearTimeout(this.toastTimer);
            this.toastTimer = null;
        }
        this.disconnectAttributionObserver();
        this.clearSearchMarker();
        this.pendingToast = null;
        if (this.compareFrame !== null && typeof window !== 'undefined' && window.cancelAnimationFrame) {
            window.cancelAnimationFrame(this.compareFrame);
            this.compareFrame = null;
        }
        if (!this.map) return;
        if (this.mapControls) {
            this.mapControls.remove();
            this.mapControls = null;
        }
        this.map.off('load', this.handleMapLoad);
        this.map.off('sourcedata', this.handleSourceEvent);
        this.map.off('error', this.handleMapError);
        this.map.off('moveend', this.handleMapMoveEnd);
        this.map.remove();
        this.map = null;
    }

    componentDidUpdate(prevProps, prevState) {
        if (prevState.labelsVisible !== this.state.labelsVisible && this.mapControls) {
            this.mapControls.setLabelsVisible(this.state.labelsVisible);
        }
        const wasSheetBefore = isSheetViewport(prevState.viewport.width, prevState.viewport.height);
        const isSheetNow = isSheetViewport(this.state.viewport.width, this.state.viewport.height);
        if (wasSheetBefore !== isSheetNow && this.map) {
            // Attribution compactness is a MapLibre control option: rebuild it on mode change.
            this.addAttributionControl();
        }
        const urlStateChanged = prevState.openLayers !== this.state.openLayers
            || prevState.opacity !== this.state.opacity
            || prevState.activeYear !== this.state.activeYear
            || prevState.viewMode !== this.state.viewMode
            || prevState.compare !== this.state.compare
            || prevState.labelsVisible !== this.state.labelsVisible;
        if (urlStateChanged && this.urlSync) this.urlSync.schedule();
        const layout = this.getLayout();
        this.syncControlsLayout(layout);
        // Synchronize map padding after committed layout changes, not per pointer frame.
        const signature = [
            layout.mode,
            layout.bottomSurface,
            layout.bottomOccupied,
            this.state.viewport.width,
            this.state.viewport.height,
            this.state.viewport.offsetTop,
            this.state.viewport.offsetLeft,
            layout.safeInsets.top,
            layout.safeInsets.right,
            layout.safeInsets.bottom,
            layout.safeInsets.left
        ].join('|');
        if (signature !== this.lastLayoutSignature) {
            this.lastLayoutSignature = signature;
            this.syncMapPadding(layout);
        }
        this.maybeRunPendingWelcomeFlight(layout);
    }

    // The welcome example flight starts only after the map is ready, the comparison layout
    // has committed and the resulting padding is applied; otherwise MapLibre's internal
    // jumpTo from setPadding would cancel the flight half way (leaving zoom 12.4).
    maybeRunPendingWelcomeFlight = (layout = this.getLayout()) => {
        const pending = this.pendingWelcomeView;
        if (!pending || this.unmounted || !this.map || !this.state.mapLoaded) return;
        if (this.state.viewMode !== 'swipe') return;
        const compareLeft = this.state.compare && this.state.compare.leftLayerId;
        if (!compareLeft || compareLeft !== pending.layerId) return;
        this.syncMapPadding(layout);
        this.pendingWelcomeView = null;
        flyMapToView(this.map, pending.view);
    }

    // Read safe-area values through computed pixel measurements on invisible CSS probes
    // (spec 4.2). Never parse unresolved env() or calc() expressions directly.
    measureInsets = () => {
        const safe = readProbePixels(this.safeAreaProbe, [
            'paddingTop', 'paddingRight', 'paddingBottom', 'paddingLeft'
        ]);
        const preview = readProbePixels(this.previewInsetProbe, ['paddingTop']);
        if (!safe && !preview) return null;
        return {
            safeInsets: {
                top: safe ? safe.paddingTop : 0,
                right: safe ? safe.paddingRight : 0,
                bottom: safe ? safe.paddingBottom : 0,
                left: safe ? safe.paddingLeft : 0
            },
            previewTopInset: preview ? preview.paddingTop : 0
        };
    }

    refreshInsets = () => {
        const measured = this.measureInsets();
        if (!measured) return;
        this.setState(state => {
            const sameSafe = state.safeInsets.top === measured.safeInsets.top
                && state.safeInsets.right === measured.safeInsets.right
                && state.safeInsets.bottom === measured.safeInsets.bottom
                && state.safeInsets.left === measured.safeInsets.left;
            if (sameSafe && state.previewTopInset === measured.previewTopInset) return null;
            return {
                safeInsets: measured.safeInsets,
                previewTopInset: measured.previewTopInset
            };
        });
    }

    // One geometry snapshot for the chrome (see utils/layoutRects.js). Map.jsx publishes its
    // CSS variables on .mapApp and keeps the controls' variant in sync.
    getLayout = (state = this.state) => {
        const { viewport } = state;
        const sheetMode = isSheetViewport(viewport.width, viewport.height);
        const welcomeVisible = state.welcomeOpen
            && state.viewMode !== 'swipe'
            && (!sheetMode || state.sheetState === 'collapsed');
        const sheetRendered = sheetMode
            && (state.sheetState !== 'collapsed' || (!welcomeVisible && !state.timelineOpen));
        return computeLayout({
            width: viewport.width,
            height: viewport.height,
            topInset: state.previewTopInset,
            safeInsets: state.safeInsets,
            touch: this.coarsePointer,
            panelOpen: state.panelOpen,
            sheetState: state.sheetState,
            sheetCollapsedContentHeight: sheetRendered ? state.sheetHeaderHeight : 0,
            hasActiveLayer: state.openLayers.length > 0,
            timelineOpen: state.timelineOpen,
            welcomeOpen: welcomeVisible,
            welcomeHeight: state.welcomeHeight || 0,
            compareActive: state.viewMode === 'swipe',
            comparePosition: state.compare.position,
            labelsVisible: state.labelsVisible,
            attributionCompact: state.attributionCompact,
            dialogOpen: state.aboutOpen || Boolean(state.layerInfoLayerId),
            viewportOffsetTop: viewport.offsetTop || 0,
            viewportOffsetLeft: viewport.offsetLeft || 0
        });
    }

    syncControlsLayout = (layout) => {
        if (!this.mapControls) return;
        if (typeof this.mapControls.setVariant === 'function') {
            this.mapControls.setVariant(layout.controlVariant);
            return;
        }
        if (typeof this.mapControls.setCollapsed === 'function') {
            this.mapControls.setCollapsed(layout.controlsCollapsed);
        }
        if (typeof this.mapControls.setHidden === 'function') {
            this.mapControls.setHidden(layout.controlsHidden);
        }
    }

    handleMapLoad = () => {
        if (this.unmounted) return;
        this.setState({ mapLoaded: true }, () => {
            if (this.unmounted || !this.initialUrlState) return;
            const pending = this.initialUrlState;
            this.initialUrlState = null;
            this.restoreUrlState(pending);
        });
    }

    handleMapMoveEnd = () => {
        if (this.unmounted || !this.urlSync) return;
        this.urlSync.schedule();
    }

    // ---- shareable URL state -----------------------------------------------------------

    getUrlStateSnapshot = () => {
        let camera = { ...DEFAULT_CAMERA };
        if (this.map) {
            const center = typeof this.map.getCenter === 'function' ? this.map.getCenter() : null;
            if (center) {
                camera = {
                    zoom: this.map.getZoom(),
                    lat: center.lat,
                    lng: center.lng,
                    bearing: this.map.getBearing(),
                    pitch: this.map.getPitch()
                };
            }
        }
        const { openLayers, opacity, activeYear, viewMode, compare, labelsVisible } = this.state;
        const compareState = compare || {};
        return {
            ...camera,
            openLayers,
            opacity,
            activeYear,
            viewMode,
            comparePosition: compareState.position,
            compareLeftLayerId: compareState.leftLayerId,
            labelsVisible
        };
    }

    serializeCurrentUrl = () => serializeMapUrlState(this.getUrlStateSnapshot())

    flushUrlSync = () => (this.urlSync ? this.urlSync.flush() : false)

    getShareUrl = () => {
        // Make the address bar match the link being shared (replaceState, never a history entry).
        this.flushUrlSync();
        const hash = this.serializeCurrentUrl();
        if (typeof window !== 'undefined' && window.location) {
            return buildShareUrl(hash, window.location);
        }
        return hash;
    }

    // Applies a parsed #v=1... state once the map has loaded: camera with an instant jumpTo,
    // then open layers bottom -> top without zooming, opacity, year, compare mode and labels.
    restoreUrlState = (urlState) => {
        if (!this.map || !urlState) return;
        this.pendingZoom = cancelAllPendingZooms(this.pendingZoom);
        this.map.jumpTo({
            center: [urlState.lng, urlState.lat],
            zoom: urlState.zoom,
            bearing: urlState.bearing,
            pitch: urlState.pitch
        });
        urlState.openLayers.forEach(layerId => {
            const explicitOpacity = Object.prototype.hasOwnProperty.call(urlState.opacity, layerId)
                ? urlState.opacity[layerId]
                : 100;
            this.enableLayer(layerId, { zoom: false, opacity: explicitOpacity });
        });
        this.setState({
            labelsVisible: Boolean(urlState.labelsVisible),
            activeYear: urlState.activeYear === undefined ? null : urlState.activeYear
        }, () => {
            if (this.unmounted || !this.map) return;
            if (urlState.viewMode === 'swipe') {
                const preferred = urlState.compareLeftLayerId;
                const left = preferred && this.state.openLayers.includes(preferred)
                    ? preferred
                    : this.getTopVisibleLayerId();
                this.viewModeBeforeComparison = 'normal';
                this.applyViewState({ type: 'startComparison', leftLayerId: left, rightLayerId: null });
                this.applyViewState({ type: 'setComparePosition', position: urlState.comparePosition });
                this.syncHistoricalVisibility('swipe');
            } else {
                this.applyViewState({ type: 'setViewMode', mode: urlState.viewMode });
                this.syncHistoricalVisibility(urlState.viewMode);
            }
        });
    }

    disconnectAttributionObserver() {
        if (this.attributionObserver) {
            try { this.attributionObserver.disconnect(); } catch (error) { /* already gone */ }
            this.attributionObserver = null;
        }
        if (this.attributionCheckTimer) {
            clearTimeout(this.attributionCheckTimer);
            this.attributionCheckTimer = null;
        }
    }

    getAttributionElement() {
        if (!this.map || typeof this.map.getContainer !== 'function') return null;
        const container = this.map.getContainer();
        if (!container || typeof container.querySelector !== 'function') return null;
        return container.querySelector('.maplibregl-ctrl-attrib');
    }

    observeAttribution(element) {
        if (this.attributionObserver) {
            try { this.attributionObserver.disconnect(); } catch (error) { /* already gone */ }
            this.attributionObserver = null;
        }
        if (typeof MutationObserver === 'undefined' || !element) return;
        const inner = typeof element.querySelector === 'function'
            ? element.querySelector('.maplibregl-ctrl-attrib-inner')
            : null;
        if (!inner) return;
        try {
            this.attributionObserver = new MutationObserver(() => this.scheduleAttributionCheck());
            this.attributionObserver.observe(inner, {
                childList: true,
                subtree: true,
                characterData: true
            });
        } catch (error) {
            this.attributionObserver = null;
        }
    }

    scheduleAttributionCheck = () => {
        if (this.unmounted) return;
        if (this.attributionCheckTimer) clearTimeout(this.attributionCheckTimer);
        this.attributionCheckTimer = setTimeout(() => {
            this.attributionCheckTimer = null;
            this.checkAttributionOverflow();
        }, 0);
    }

    // The expanded desktop attribution is 44 px high with hidden overflow. When provider
    // credits wrap past that height (for example after the OpenStreetMap gazetteer credit is
    // added), rebuild the control compact so the 44 x 44 (i) trigger opens the complete list.
    checkAttributionOverflow = () => {
        if (!this.map || this.unmounted) return;
        if (isSheetViewport(this.state.viewport.width, this.state.viewport.height)) return;
        if (this.state.attributionCompact) return;
        const element = this.getAttributionElement();
        if (!element) return;
        if (element.classList && element.classList.contains('maplibregl-compact')) return;
        const inner = typeof element.querySelector === 'function'
            ? element.querySelector('.maplibregl-ctrl-attrib-inner')
            : null;
        if (!inner) return;
        const clientHeight = element.clientHeight || 0;
        const scrollHeight = element.scrollHeight || 0;
        const innerRect = typeof inner.getBoundingClientRect === 'function'
            ? inner.getBoundingClientRect()
            : null;
        const exceeds = scrollHeight > clientHeight + 1
            || (innerRect && innerRect.height > 45);
        if (!exceeds) return;
        this.setState({ attributionCompact: true }, () => {
            if (this.unmounted) return;
            this.addAttributionControl();
        });
    }

    addAttributionControl() {
        if (!this.map) return;
        if (this.attributionControl) this.map.removeControl(this.attributionControl);
        const links = this.gazetteerAttributionAdded
            ? [...BASE_ATTRIBUTION_LINKS, OSM_ATTRIBUTION_LINK]
            : BASE_ATTRIBUTION_LINKS.slice();
        const sheetMode = isSheetViewport(this.state.viewport.width, this.state.viewport.height);
        const compact = sheetMode || Boolean(this.state.attributionCompact);
        this.attributionControl = new maplibregl.AttributionControl({
            customAttribution: links,
            compact
        });
        this.map.addControl(this.attributionControl, 'bottom-right');
        const element = this.getAttributionElement();
        // Keep the credits folded behind the (i) button on compact layouts and while the
        // expanded content does not fit, as set up on start.
        if (element && element.classList && element.classList.contains('maplibregl-compact-show')) {
            element.classList.remove('maplibregl-compact-show');
        }
        this.observeAttribution(element);
        if (!compact && element) this.scheduleAttributionCheck();
    }

    // Search or labels loaded the OpenStreetMap gazetteer: credit it in the map attribution.
    handleGazetteerLoaded = () => {
        if (this.gazetteerAttributionAdded || this.unmounted) return;
        this.gazetteerAttributionAdded = true;
        this.addAttributionControl();
    }

    registerLayerToggle = (layerId, element) => {
        if (element) this.layerCheckboxes[layerId] = element;
        else delete this.layerCheckboxes[layerId];
    }

    hasMapLayer = (layerId) => Boolean(this.map && this.map.getLayer(layerId));

    getTopVisibleLayerId = () => {
        const visible = this.state.openLayers.filter(
            id => getLayerStatus(this.state.layerStatuses, id) !== LAYER_STATUS.ERROR
        );
        return visible.length > 0 ? visible[visible.length - 1] : null;
    }

    isOnTop = (layer) => layer.id === this.getTopVisibleLayerId();

    updateLayerStatus = (action, layer, callback) => {
        if (this.unmounted) return;
        this.setState(state => {
            const layerStatuses = reduceLayerStatus(state.layerStatuses, action);
            if (layerStatuses === state.layerStatuses) return null;
            const previous = getLayerStatus(state.layerStatuses, action.layerId);
            const next = getLayerStatus(layerStatuses, action.layerId);
            if (next === previous) {
                return { layerStatuses };
            }
            const reason = getLayerErrorReason(layerStatuses, action.layerId);
            return {
                layerStatuses,
                statusAnnouncement: statusAnnouncement(layer ? layer.displayName : action.layerId, next, reason)
            };
        }, callback);
    }

    setBoundsUnavailable = (layerId, unavailable) => {
        if (this.unmounted) return;
        this.setState(state => {
            const current = Boolean(state.boundsUnavailable[layerId]);
            if (current === unavailable) return null;
            const boundsUnavailable = { ...state.boundsUnavailable };
            if (unavailable) boundsUnavailable[layerId] = true;
            else delete boundsUnavailable[layerId];
            return { boundsUnavailable };
        });
    }

    // Updates openLayers and keeps compare layer ids valid for the new open set.
    updateOpenLayers = (updater, callback) => {
        if (this.unmounted) return;
        this.setState(state => {
            const openLayers = typeof updater === 'function' ? updater(state.openLayers, state) : updater;
            const currentView = { viewMode: state.viewMode, compare: state.compare };
            const nextView = reduceViewState(currentView, { type: 'syncOpenLayers', openLayers });
            if (openLayers === state.openLayers && nextView === currentView) return null;
            const updates = {};
            if (openLayers !== state.openLayers) updates.openLayers = openLayers;
            if (nextView !== currentView) {
                updates.viewMode = nextView.viewMode;
                updates.compare = nextView.compare;
            }
            return updates;
        }, callback);
    }

    applyViewState = (action, callback) => {
        if (this.unmounted) return;
        this.setState(state => {
            const currentView = { viewMode: state.viewMode, compare: state.compare };
            const resolvedAction = action.type === 'setCompareLayers' || action.type === 'startComparison'
                ? { ...action, openLayers: state.openLayers }
                : action;
            const nextView = reduceViewState(currentView, resolvedAction);
            if (nextView === currentView) return null;
            return {
                viewMode: nextView.viewMode,
                compare: nextView.compare
            };
        }, callback);
    }

    syncHistoricalVisibility = (mode = this.state.viewMode) => {
        if (!this.map) return;
        const viewMode = normalizeViewMode(mode);
        // In swipe mode the comparison overlay draws the compared layer, so nothing historical
        // is drawn on the main map (no duplicate tile requests and a clean "today" right side).
        const visible = isHistoricalVisible(viewMode);
        this.state.openLayers.forEach(id => {
            if (getLayerStatus(this.state.layerStatuses, id) === LAYER_STATUS.ERROR) {
                setMapLayerVisible(this.map, id, false);
            } else {
                setMapLayerVisible(this.map, id, visible);
            }
        });
    }

    isViewInLayerBounds = (layer) => {
        if (!this.map) return true;
        const bounds = getLayerBounds(layer, this.map.getSource(layer.id));
        if (!bounds) return true;
        const view = getMapView(this.map);
        if (!view) return true;
        const [lng, lat] = view.center;
        return lng >= bounds[0] && lng <= bounds[2] && lat >= bounds[1] && lat <= bounds[3];
    }

    handleSourceEvent = (event) => {
        if (!event || !event.sourceId) return;
        const layer = this.layerById[event.sourceId];
        if (!layer) return;

        if (event.sourceDataType === 'metadata') {
            const source = this.map && this.map.getSource(layer.id);
            const bounds = getLayerBounds(layer, source);
            if (bounds) {
                this.setBoundsUnavailable(layer.id, false);
                this.resolvePendingZoom(layer, bounds);
            } else {
                // Metadata loaded without bounds: stop waiting and disable the zoom action.
                this.pendingZoom = cancelPendingZoom(this.pendingZoom, layer.id);
                this.setBoundsUnavailable(layer.id, true);
            }
        }

        // MapLibre 6 reports a 404 tile as a sourcedata event with an errored tile. That is an
        // expected missing tile outside coverage; the reducer keeps a silent counter only.
        if (event.tile && event.tile.state === 'errored') {
            this.updateLayerStatus({
                type: 'error',
                layerId: layer.id,
                isTileError: true,
                statusCode: 404,
                isOutOfCoverage: true
            }, layer);
        } else if (event.tile && event.tile.state === 'loaded') {
            this.updateLayerStatus({ type: 'tileLoaded', layerId: layer.id }, layer);
        }

        const isLoaded = event.isSourceLoaded === true || event.sourceDataType === 'idle';
        if (isLoaded) {
            this.updateLayerStatus({
                type: 'sourceLoaded',
                layerId: layer.id,
                inBounds: this.isViewInLayerBounds(layer)
            }, layer);
        }
    }

    handleMapError = (event) => {
        const sourceId = event && event.sourceId;
        const info = classifyMapError(event);
        if (!sourceId) {
            warnDev('Harita hatası', describeError(event && event.error));
            return;
        }
        if (sourceId === 'satellite') {
            warnDev('Uydu görüntüsü yüklenemedi', describeError(event && event.error));
            return;
        }
        const layer = this.layerById[sourceId];
        if (!layer) {
            warnDev('Bilinmeyen harita kaynağı hatası', `${sourceId} ${describeError(event && event.error)}`);
            return;
        }
        if (!info.isOutOfCoverage) {
            warnDev('Katman kaynağı hatası', `${layer.id} ${describeError(event && event.error)}`);
        }
        if (!info.isTileError) {
            this.pendingZoom = cancelPendingZoom(this.pendingZoom, layer.id);
        }
        this.updateLayerStatus({
            type: 'error',
            layerId: layer.id,
            isTileError: info.isTileError,
            statusCode: info.statusCode,
            isOutOfCoverage: info.isOutOfCoverage,
            reason: info.reason
        }, layer);
    }

    resolvePendingZoom = (layer, bounds) => {
        const pending = this.pendingZoom[layer.id];
        if (!pending || !this.map) return;
        const taken = takePendingZoom(this.pendingZoom, layer.id);
        this.pendingZoom = taken.pending;
        if (bounds && taken.request) {
            this.flyToLayerBounds(layer, bounds, taken.request.stayIfInView);
        }
    }

    focusLayerToggle = (layerId) => {
        const focus = () => {
            if (this.unmounted) return;
            const input = this.layerCheckboxes[layerId];
            if (input) input.focus();
        };
        if (typeof window !== 'undefined' && typeof window.requestAnimationFrame === 'function') {
            window.requestAnimationFrame(focus);
        } else {
            focus();
        }
    }

    getLayerOpacity = (layerId) => {
        const value = this.state.opacity[layerId];
        return value === undefined ? 100 : value;
    }

    // Adds the MapLibre source and layer the first time the layer is switched on. Later toggles
    // reuse them by changing visibility only, so hidden layers never request tiles or TileJSON.
    addLayerToMap = (layer, { opacity, forceRecreate = false } = {}) => {
        if (!this.map) return { ok: false, reason: LAYER_ERROR_REASONS.ADD_FAILED };
        const value = opacity === undefined ? this.getLayerOpacity(layer.id) : opacity;
        const currentStatus = getLayerStatus(this.state.layerStatuses, layer.id);
        try {
            const built = createSourceSpec(layer, {
                overrides: this.sourceOverrides
            });
            const recreate = forceRecreate || currentStatus === LAYER_STATUS.ERROR;
            ensureLayer(this.map, layer, {
                source: built,
                opacity: value / 100,
                recreate
            });
            if (!isHistoricalVisible(this.state.viewMode)) {
                setMapLayerVisible(this.map, layer.id, false);
            }
            if (this.state.labelsVisible) raiseLabels(this.map);
            return { ok: true };
        } catch (error) {
            warnDev('Katman haritaya eklenemedi', `${layer.id}: ${describeError(error)}`);
            const reason = error && error.reason === 'unsupported_source'
                ? LAYER_ERROR_REASONS.UNSUPPORTED_SOURCE
                : LAYER_ERROR_REASONS.ADD_FAILED;
            return { ok: false, reason };
        }
    }

    removeLayerFromMap = (layer) => {
        if (!this.map) return;
        try {
            removeLayerFromMapController(this.map, layer.id);
        } catch (error) {
            warnDev('Katman haritadan kaldırılamadı', `${layer.id}: ${describeError(error)}`);
        }
    }

    syncLayerOrder = () => {
        if (!this.map) return;
        this.state.openLayers.forEach(id => {
            moveLayerToTop(this.map, id);
        });
        if (this.state.labelsVisible) raiseLabels(this.map);
    }

    // Shared method API: enableLayer(id, { zoom, opacity }). An explicit opacity is used when a
    // shared link restores a layer (including 0); normal opening keeps the 0 -> 100 rule.
    enableLayer = (layerId, { zoom = true, opacity } = {}) => {
        const layer = this.layerById[layerId];
        if (!layer) return;
        if (this.state.openLayers.includes(layerId)) {
            if (zoom) {
                this.currentSelectionLayerId = layerId;
                this.zoomToLayer(layer, { stayIfInView: true });
            }
            return;
        }

        const previousOpacity = this.state.opacity[layer.id];
        const hasExplicitOpacity = opacity !== undefined && opacity !== null && Number.isFinite(Number(opacity));
        const nextOpacity = hasExplicitOpacity
            ? Math.round(Math.min(100, Math.max(0, Number(opacity))))
            : opacityOnEnable(previousOpacity);
        if (nextOpacity !== previousOpacity) {
            this.setState(state => ({ opacity: { ...state.opacity, [layer.id]: nextOpacity } }));
        }
        this.currentSelectionLayerId = layer.id;
        this.setBoundsUnavailable(layer.id, false);
        // A new selection replaces any earlier pending camera request.
        this.pendingZoom = cancelAllPendingZooms(this.pendingZoom);
        this.updateLayerStatus({ type: 'enable', layerId: layer.id }, layer);
        const result = this.addLayerToMap(layer, { opacity: nextOpacity });
        if (!result.ok) {
            this.updateLayerStatus({ type: 'addFailed', layerId: layer.id, reason: result.reason }, layer);
            this.updateOpenLayers(state => (
                state.includes(layer.id) ? state : [...state, layer.id]
            ));
            return;
        }
        if (this.map) moveLayerToTop(this.map, layer.id);
        if (this.map && this.state.labelsVisible) raiseLabels(this.map);
        this.updateOpenLayers(
            state => [...state.filter(id => id !== layer.id), layer.id],
            () => {
                if (zoom && !this.unmounted) {
                    this.zoomToLayer(layer, { stayIfInView: true });
                }
            }
        );
    }

    // Shared method API: disableLayer(id).
    disableLayer = (layerId) => {
        const layer = this.layerById[layerId];
        if (!layer) return;
        if (!this.state.openLayers.includes(layerId)) return;
        const status = getLayerStatus(this.state.layerStatuses, layerId);
        this.pendingZoom = cancelPendingZoom(this.pendingZoom, layerId);
        if (this.currentSelectionLayerId === layerId) this.currentSelectionLayerId = null;
        if (status === LAYER_STATUS.ERROR || status === LAYER_STATUS.LOADING) {
            // Do not keep a broken or half-loaded source around; the next enable starts fresh.
            this.removeLayerFromMap(layer);
            this.setBoundsUnavailable(layerId, false);
        } else if (this.map) {
            setMapLayerVisible(this.map, layerId, false);
        }
        this.updateLayerStatus({ type: 'disable', layerId }, layer);
        this.updateOpenLayers(state => state.filter(id => id !== layerId));
    }

    // Shared method API: disableAll().
    disableAll = () => {
        const ids = [...this.state.openLayers];
        this.currentSelectionLayerId = null;
        this.pendingZoom = cancelAllPendingZooms(this.pendingZoom);
        ids.forEach(id => this.disableLayer(id));
    }

    // Shared method API: bringToFront(id).
    bringToFront = (layerOrId, { announce = true } = {}) => {
        const layer = typeof layerOrId === 'string' ? this.layerById[layerOrId] : layerOrId;
        if (!layer) return;
        if (!this.state.openLayers.includes(layer.id)) return;
        if (getLayerStatus(this.state.layerStatuses, layer.id) === LAYER_STATUS.ERROR) return;
        if (this.isOnTop(layer)) return;
        if (this.map) moveLayerToTop(this.map, layer.id);
        if (this.state.labelsVisible) raiseLabels(this.map);
        this.updateOpenLayers(state => [...state.filter(id => id !== layer.id), layer.id], () => {
            if (!announce || this.unmounted) return;
            this.setState({ statusAnnouncement: reorderAnnouncement(layer, this.state.openLayers) });
        });
    }

    // One-position reorder from the active-layer overflow menu (spec 6.7).
    reorderLayer = (layerId, direction) => {
        const layer = this.layerById[layerId];
        if (!layer) return;
        if (getLayerStatus(this.state.layerStatuses, layerId) === LAYER_STATUS.ERROR) return;
        const next = moveLayerInOrder(this.state.openLayers, layerId, direction);
        if (next === this.state.openLayers) return;
        this.updateOpenLayers(next, () => {
            this.syncLayerOrder();
            if (!this.unmounted) {
                this.setState({ statusAnnouncement: reorderAnnouncement(layer, this.state.openLayers) });
            }
        });
    }

    // Shared method API: setOpacity(id, v), v is a percentage from 0 to 100.
    setOpacity = (layerId, value) => {
        const layer = this.layerById[layerId];
        if (!layer) return;
        const numeric = Number(value);
        if (!Number.isFinite(numeric)) return;
        const clamped = Math.round(Math.min(100, Math.max(0, numeric)));
        if (this.state.openLayers.includes(layerId)) {
            this.currentSelectionLayerId = layerId;
            this.bringToFront(layerId, { announce: false });
        }
        if (this.map) setMapLayerOpacity(this.map, layerId, clamped / 100);
        this.setState(state => ({ opacity: { ...state.opacity, [layerId]: clamped } }));
    }

    // Shared method API: view/compare state.
    setViewMode = (mode) => {
        const normalizedMode = normalizeViewMode(mode);
        if (normalizedMode === 'swipe') {
            if (this.state.viewMode !== 'swipe') {
                this.startComparison(this.state.compare.leftLayerId || this.getTopVisibleLayerId());
            }
            return;
        }
        this.viewModeBeforeComparison = null;
        if (normalizedMode === 'opacity') {
            const topId = this.getTopVisibleLayerId();
            if (topId) {
                const currentOpacity = this.state.opacity[topId] === undefined ? 100 : this.state.opacity[topId];
                // An explicit "Saydamlığı ayarla" at 100% starts from a visible comparison value.
                if (currentOpacity === 100) {
                    if (this.map) setMapLayerOpacity(this.map, topId, 0.6);
                    this.setState(state => ({ opacity: { ...state.opacity, [topId]: 60 } }));
                }
            }
            if (isSheetViewport(this.state.viewport.width, this.state.viewport.height)
                && this.state.sheetState !== 'full') {
                this.setSheetState('full');
            }
        }
        this.applyViewState({ type: 'setViewMode', mode: normalizedMode });
        this.syncHistoricalVisibility(normalizedMode);
        if (normalizedMode === 'opacity') {
            const focus = () => this.focusVisibleOpacityControl();
            if (typeof window !== 'undefined' && typeof window.requestAnimationFrame === 'function') {
                window.requestAnimationFrame(focus);
            } else {
                focus();
            }
        }
    }

    focusVisibleOpacityControl = () => {
        if (typeof document === 'undefined' || typeof document.querySelectorAll !== 'function') return;
        const sliders = document.querySelectorAll('.mapApp .slider');
        if (!sliders) return;
        for (let i = 0; i < sliders.length; i += 1) {
            const element = sliders[i];
            if (!element || element.disabled) continue;
            if (typeof element.getBoundingClientRect === 'function') {
                const rect = element.getBoundingClientRect();
                if (!rect || rect.width <= 0 || rect.height <= 0) continue;
            }
            if (typeof element.focus === 'function') {
                try {
                    element.focus({ preventScroll: true });
                } catch (error) {
                    element.focus();
                }
                return;
            }
        }
    }

    // Shared method API: startComparison(id) — opens the swipe view with the given layer (or the
    // top visible layer when no id is given). This is the only compare entry point.
    startComparison = (layerId) => {
        const id = typeof layerId === 'string' ? layerId : this.getTopVisibleLayerId();
        if (!id || !this.layerById[id]) return;
        if (!this.state.openLayers.includes(id)) {
            this.enableLayer(id, { zoom: false });
            this.scheduleComparisonEnter(id);
            return;
        }
        this.enterComparison(id);
    }

    scheduleComparisonEnter = (layerId) => {
        const run = () => {
            this.compareFrame = null;
            if (!this.unmounted) this.enterComparison(layerId);
        };
        if (typeof window !== 'undefined' && typeof window.requestAnimationFrame === 'function') {
            if (this.compareFrame !== null) window.cancelAnimationFrame(this.compareFrame);
            this.compareFrame = window.requestAnimationFrame(run);
        } else {
            run();
        }
    }

    enterComparison = (layerId) => {
        if (!this.layerById[layerId]) return;
        if (!this.state.openLayers.includes(layerId)) return;
        if (this.state.viewMode !== 'swipe') {
            this.viewModeBeforeComparison = this.state.viewMode;
        }
        // Entering comparison closes the panel, collapses the mobile sheet and dismisses the
        // welcome surface while preserving the camera and an open timeline (spec 9.1).
        const updates = {
            panelOpen: false,
            sheetState: 'collapsed'
        };
        if (this.state.welcomeOpen) {
            markWelcomeSeen();
            updates.welcomeOpen = false;
        }
        if (this.state.layerInfoLayerId) updates.layerInfoLayerId = null;
        const focusHandle = this.pendingCompareHandleFocus;
        this.pendingCompareHandleFocus = false;
        this.setState(updates, () => {
            if (this.unmounted) return;
            this.applyViewState(
                { type: 'startComparison', leftLayerId: layerId, rightLayerId: null },
                () => {
                    if (!focusHandle) return;
                    const focus = () => this.focusCompareHandle();
                    if (typeof window !== 'undefined' && typeof window.requestAnimationFrame === 'function') {
                        window.requestAnimationFrame(focus);
                    } else {
                        focus();
                    }
                }
            );
            this.syncHistoricalVisibility('swipe');
        });
    }

    focusCompareHandle = () => {
        if (typeof document === 'undefined' || typeof document.querySelector !== 'function') return;
        const handle = document.querySelector('.mapApp .compareHandle');
        if (!handle || typeof handle.focus !== 'function') return;
        try {
            handle.focus({ preventScroll: true });
        } catch (error) {
            handle.focus();
        }
    }

    // "Bitir" from the desktop catalog opened during comparison: leave comparison and close
    // the catalog so the map is visible again.
    exitComparisonFromCatalog = () => {
        this.exitComparison();
        this.setPanelOpen(false);
    }

    // Shared method API: exitComparison().
    exitComparison = () => {
        this.pendingWelcomeView = null;
        if (this.compareFrame !== null && typeof window !== 'undefined' && window.cancelAnimationFrame) {
            window.cancelAnimationFrame(this.compareFrame);
            this.compareFrame = null;
        }
        const previous = this.viewModeBeforeComparison;
        this.viewModeBeforeComparison = null;
        this.setViewMode(previous && previous !== 'swipe' ? previous : 'normal');
    }

    setComparePosition = (position) => {
        this.applyViewState({ type: 'setComparePosition', position });
    }

    setCompareLayers = (leftLayerId, rightLayerId) => {
        this.applyViewState({ type: 'setCompareLayers', leftLayerId, rightLayerId });
    }

    flyToView = (view) => {
        if (this.map) flyMapToView(this.map, view);
    }

    getView = () => getMapView(this.map)

    resetNorthPitch = () => {
        if (this.map) resetMapNorthPitch(this.map);
    }

    // Discovery features (search, timeline) share the map instance through these.
    clearSearchMarker = () => {
        if (this.searchMarker) {
            this.searchMarker.remove();
            this.searchMarker = null;
        }
    }

    showSearchMarker = (place) => {
        if (!this.map || !place || !Array.isArray(place.center)) return;
        this.clearSearchMarker();
        const element = document.createElement('div');
        element.className = 'searchMarker';
        element.setAttribute('role', 'img');
        element.setAttribute('aria-label', `${place.name} konumu`);
        const pin = document.createElement('span');
        pin.className = 'searchMarkerPin';
        element.appendChild(pin);
        this.searchMarker = new maplibregl.Marker({ element, anchor: 'bottom' })
            .setLngLat(place.center)
            .addTo(this.map);
    }

    handleSelectPlace = (place) => {
        if (!place || !Array.isArray(place.center)) return;
        this.showSearchMarker(place);
        this.flyToView({
            center: place.center,
            zoom: zoomForPlaceType(place.type),
            bearing: 0,
            pitch: 0
        });
    }

    handleClearPlace = () => {
        this.clearSearchMarker();
    }

    getKnownBounds = (layerId) => {
        const layer = this.layerById[layerId];
        if (!layer) return null;
        const source = this.map ? this.map.getSource(layerId) : null;
        return getLayerBounds(layer, source);
    }

    handleShowToday = () => {
        this.setActiveYear(null);
        this.setViewMode('today');
    }

    setActiveYear = (year) => {
        const next = typeof year === 'number' && Number.isFinite(year) ? year : null;
        this.setState(state => state.activeYear === next ? null : { activeYear: next });
    }

    setActiveCategory = (category) => {
        const valid = LAYER_CATEGORIES.map(item => item.id);
        const next = valid.includes(category) ? category : null;
        this.setState(state => state.activeCategory === next ? null : { activeCategory: next });
    }

    setLabelsVisible = (visible) => {
        const next = Boolean(visible);
        this.setState(state => state.labelsVisible === next ? null : { labelsVisible: next });
    }

    setSheetState = (sheetState) => {
        const next = SHEET_STATES.includes(sheetState) ? sheetState : 'collapsed';
        this.setState(state => {
            if (state.sheetState === next && (next === 'collapsed' || !state.timelineOpen)) return null;
            const updates = {};
            if (state.sheetState !== next) updates.sheetState = next;
            // One mobile bottom surface: expanding the catalog closes the timeline.
            if (next !== 'collapsed' && state.timelineOpen) updates.timelineOpen = false;
            return Object.keys(updates).length > 0 ? updates : null;
        });
    }

    setWelcomeOpen = (open) => {
        const next = Boolean(open);
        this.setState(state => state.welcomeOpen === next ? null : { welcomeOpen: next });
    }

    setTimelineOpen = (open) => {
        const next = Boolean(open);
        this.setState(state => {
            if (state.timelineOpen === next && (!next || state.sheetState === 'collapsed')) return null;
            const updates = { timelineOpen: next };
            // Opening the timeline replaces the compact sheet; an expanded sheet collapses first.
            if (next) updates.sheetState = 'collapsed';
            return updates;
        });
    }

    setLayerInfoLayerId = (layerInfoLayerId) => {
        this.setState(state => (
            state.layerInfoLayerId === layerInfoLayerId ? null : { layerInfoLayerId }
        ));
    }

    openLayerInfo = (layerId) => {
        if (!layerId || !this.layerById[layerId]) return;
        if (typeof document !== 'undefined') {
            this.layerInfoTrigger = document.activeElement || null;
        }
        this.setLayerInfoLayerId(layerId);
    }

    closeLayerInfo = () => {
        if (!this.state.layerInfoLayerId) return;
        const trigger = this.layerInfoTrigger;
        this.layerInfoTrigger = null;
        this.setLayerInfoLayerId(null);
        const focusTarget = trigger && trigger.isConnected !== false
            ? trigger
            : (typeof document !== 'undefined'
                ? document.querySelector('.activeLayerItem .infoButton, .mobileSheetInfo')
                : null);
        if (focusTarget && typeof focusTarget.focus === 'function') {
            try {
                focusTarget.focus({ preventScroll: true });
            } catch (error) {
                try { focusTarget.focus(); } catch (nested) { /* best effort */ }
            }
        }
    }

    setLabelsSettingsOpen = (labelsSettingsOpen) => {
        const next = Boolean(labelsSettingsOpen);
        this.setState(state => (
            state.labelsSettingsOpen === next ? null : { labelsSettingsOpen: next }
        ));
    }

    setTimelinePanelHeight = (height) => {
        const next = Math.max(0, Math.round(Number(height) || 0));
        this.setState(state => state.timelinePanelHeight === next ? null : { timelinePanelHeight: next });
    }

    setControlsMenuOpen = (open) => {
        const next = Boolean(open);
        this.setState(state => state.controlsMenuOpen === next ? null : { controlsMenuOpen: next });
    }

    handleSheetHeaderHeight = (height) => {
        const next = Math.max(0, Math.round(Number(height) || 0));
        this.setState(state => state.sheetHeaderHeight === next ? null : { sheetHeaderHeight: next });
    }

    isCompareHandleFocused = () => {
        if (typeof document === 'undefined' || !document.activeElement) return false;
        const active = document.activeElement;
        if (typeof active.closest === 'function') return Boolean(active.closest('.compareHandle'));
        return typeof active.classList !== 'undefined' && active.classList.contains('compareHandle');
    }

    // One central Escape handler, applied from the topmost layer downwards.
    handleKeyDown = (event) => {
        if (!event || event.key !== 'Escape' || event.defaultPrevented) return;
        const dialogOpen = typeof document !== 'undefined' && Boolean(document.querySelector('dialog[open]'));
        const searchListboxOpen = Boolean(this.searchBox && this.searchBox.hasOpenListbox && this.searchBox.hasOpenListbox());
        const action = resolveEscapeAction({
            dialogOpen,
            controlsMenuOpen: this.state.controlsMenuOpen,
            labelsSettingsOpen: this.state.labelsSettingsOpen,
            searchListboxOpen,
            welcomeVisible: this.isWelcomeVisible(),
            timelineChooserOpen: false,
            timelineOpen: this.state.timelineOpen,
            viewMode: this.state.viewMode,
            compareHandleFocused: this.isCompareHandleFocused(),
            isMobile: isSheetViewport(this.state.viewport.width, this.state.viewport.height),
            sheetState: this.state.sheetState,
            panelOpen: this.state.panelOpen
        });
        switch (action) {
            case 'closeControlsMenu':
                event.preventDefault();
                if (this.mapControls && this.mapControls.closeMenu) this.mapControls.closeMenu();
                this.setControlsMenuOpen(false);
                break;
            case 'closeLabelsSettings':
                event.preventDefault();
                if (this.labelsControl && this.labelsControl.closeSettings) this.labelsControl.closeSettings();
                this.setLabelsSettingsOpen(false);
                break;
            case 'closeSearch':
                event.preventDefault();
                if (this.searchBox && this.searchBox.handleEscape) this.searchBox.handleEscape();
                break;
            case 'closeWelcome':
                event.preventDefault();
                this.closeWelcome();
                break;
            case 'closeTimeline':
                event.preventDefault();
                this.setTimelineOpen(false);
                break;
            case 'exitComparison':
                event.preventDefault();
                this.exitComparison();
                break;
            case 'collapseSheet':
                event.preventDefault();
                this.setSheetState('collapsed');
                break;
            case 'closePanel':
                event.preventDefault();
                this.setPanelOpen(false);
                break;
            default:
                break;
        }
    }

    // The intro card is only in the way while the sheet is closed and never in swipe.
    isWelcomeVisible = () => {
        const sheetMode = isSheetViewport(this.state.viewport.width, this.state.viewport.height);
        return this.state.welcomeOpen
            && this.state.viewMode !== 'swipe'
            && (!sheetMode || this.state.sheetState === 'collapsed');
    }

    // Geolocation errors and other notices: a small toast that hides itself after a few seconds.
    // While the search dropdown occupies the toast area, confirmations wait for it to close.
    showToast = (message, options) => {
        if (!message || this.unmounted) return;
        if (this.searchListboxOpen) {
            this.pendingToast = { message, options };
            return;
        }
        this.toastCounter += 1;
        const id = this.toastCounter;
        if (this.toastTimer) clearTimeout(this.toastTimer);
        this.toastRemaining = TOAST_DURATION_MS;
        this.toastStartedAt = Date.now();
        this.setState({ toast: { id, message, kind: options && options.kind } });
        this.toastTimer = setTimeout(() => {
            this.toastTimer = null;
            if (this.unmounted) return;
            this.setState(state => (state.toast && state.toast.id === id ? { toast: null } : null));
        }, TOAST_DURATION_MS);
    }

    pauseToast = () => {
        if (!this.toastTimer) return;
        clearTimeout(this.toastTimer);
        this.toastTimer = null;
        const elapsed = Math.max(0, Date.now() - (this.toastStartedAt || Date.now()));
        this.toastRemaining = Math.max(0, (this.toastRemaining || TOAST_DURATION_MS) - elapsed);
    }

    resumeToast = () => {
        const toast = this.state.toast;
        if (!toast || this.toastTimer || this.unmounted) return;
        const remaining = Math.max(0, this.toastRemaining || 0);
        const id = toast.id;
        this.toastStartedAt = Date.now();
        this.toastTimer = setTimeout(() => {
            this.toastTimer = null;
            if (this.unmounted) return;
            this.setState(state => (state.toast && state.toast.id === id ? { toast: null } : null));
        }, remaining);
    }

    hideToast = () => {
        if (this.toastTimer) {
            clearTimeout(this.toastTimer);
            this.toastTimer = null;
        }
        this.toastRemaining = 0;
        this.setState(state => (state.toast ? { toast: null } : null));
    }

    // The bottom sheet reports its height; map padding is synchronized from committed layout
    // changes so the map keeps the bottom surface's strip free for zoom-to-layer.
    handleSheetVisibleHeight = (height) => {
        const visible = Math.max(0, Math.round(Number(height) || 0));
        this.sheetPaddingPx = visible;
    }

    syncMapPadding = (layout = this.getLayout()) => {
        if (!this.map) return;
        const height = this.map.getContainer().clientHeight || this.state.viewport.height;
        const bottom = layout.mode === 'sheet' ? layout.bottomOccupied : 0;
        this.lastLayoutSignature = [
            layout.mode,
            layout.bottomSurface,
            layout.bottomOccupied,
            this.state.viewport.width,
            this.state.viewport.height,
            this.state.viewport.offsetTop,
            this.state.viewport.offsetLeft,
            layout.safeInsets.top,
            layout.safeInsets.right,
            layout.safeInsets.bottom,
            layout.safeInsets.left
        ].join('|');
        setMapPadding(this.map, { bottom: sheetMapPadding(bottom, height) });
    }

    // "Düz görünüm" and "Başlangıç görünümüne dön", shared by the controls and the sheet.
    showFlatView = () => {
        if (this.map) flatMapView(this.map);
    }

    showHomeView = () => {
        if (this.map) homeMapView(this.map);
    }

    // Any of the welcome card's buttons counts as seen.
    closeWelcome = () => {
        markWelcomeSeen();
        this.setWelcomeOpen(false);
    }

    handleWelcomeExample = (options) => {
        const example = KIZILAY_1934_EXAMPLE;
        this.pendingCompareHandleFocus = Boolean(options && options.keyboard);
        markWelcomeSeen();
        this.pendingWelcomeView = {
            layerId: example.layerId,
            view: { center: example.center, zoom: example.zoom, bearing: 0, pitch: 0 }
        };
        this.setWelcomeOpen(false);
        this.setComparePosition(50);
        this.startComparison(example.layerId);
    }

    handleWelcomeHeight = (height) => {
        const next = Math.max(0, Math.round(Number(height) || 0));
        if (next <= 0) return;
        this.setState(state => (state.welcomeHeight === next ? null : { welcomeHeight: next }));
    }

    zoomToLayerById = (layerId) => {
        const layer = this.layerById[layerId];
        if (layer) this.handleZoomClick(layer);
    }

    handleZoomClick = (layer) => {
        // On a phone the panel would hide the very thing the user asked to see.
        if (this.panelCoversMap()) {
            this.setPanelOpen(false);
        }
        this.currentSelectionLayerId = layer.id;
        this.pendingZoom = cancelAllPendingZooms(this.pendingZoom);
        this.bringToFront(layer.id);
        this.zoomToLayer(layer);
    }

    handleRetryById = (layerId) => {
        const layer = this.layerById[layerId];
        if (layer) this.handleRetry(layer);
    }

    handleRetry = (layer) => {
        if (!this.map) return;
        this.pendingZoom = cancelAllPendingZooms(this.pendingZoom);
        this.removeLayerFromMap(layer);
        this.setBoundsUnavailable(layer.id, false);
        const opacity = this.getLayerOpacity(layer.id);
        const result = this.addLayerToMap(layer, { opacity, forceRecreate: true });
        if (!result.ok) {
            this.updateLayerStatus({ type: 'addFailed', layerId: layer.id, reason: result.reason }, layer);
            this.focusLayerToggle(layer.id);
            return;
        }
        this.syncLayerOrder();
        this.focusLayerToggle(layer.id);
        // Wait until the retry status is committed before asking for the initial zoom again.
        this.updateLayerStatus({ type: 'retry', layerId: layer.id }, layer, () => {
            if (this.unmounted) return;
            if (this.currentSelectionLayerId === layer.id && this.state.openLayers.includes(layer.id)) {
                this.zoomToLayer(layer, { stayIfInView: true });
            }
        });
    }

    // Right edge of the open side panel, in pixels.
    panelRight = () => {
        const panel = document.getElementById("mapSidePanel");
        return panel && this.state.panelOpen ? panel.getBoundingClientRect().right : 0;
    }

    panelCoversMap = () => Boolean(this.map) && this.panelRight() >= this.map.getContainer().clientWidth / 2;

    // Ask MapLibre to fly to the extent of a layer. At most one pending request is kept per
    // layer; it resolves on metadata/bounds or is cancelled when the layer is closed/unmounted.
    zoomToLayer = (layer, { stayIfInView = false } = {}) => {
        if (!this.map) return;
        if (!this.state.openLayers.includes(layer.id)
            || getLayerStatus(this.state.layerStatuses, layer.id) === LAYER_STATUS.ERROR) {
            this.pendingZoom = cancelPendingZoom(this.pendingZoom, layer.id);
            return;
        }
        const source = this.map.getSource(layer.id);
        const bounds = getLayerBounds(layer, source);
        if (bounds) {
            this.pendingZoom = cancelPendingZoom(this.pendingZoom, layer.id);
            this.setBoundsUnavailable(layer.id, false);
            this.flyToLayerBounds(layer, bounds, stayIfInView);
            return;
        }
        const metadataLoaded = source
            && (typeof source.loaded === 'function' ? source.loaded() : source._loaded === true);
        if (!source || metadataLoaded) {
            this.pendingZoom = cancelPendingZoom(this.pendingZoom, layer.id);
            if (source) this.setBoundsUnavailable(layer.id, true);
            return;
        }
        this.pendingZoom = requestPendingZoom(this.pendingZoom, layer.id, { stayIfInView });
    }

    flyToLayerBounds = (layer, bounds, stayIfInView) => {
        if (!this.map) return;
        // The layer may have been switched off while its bounds were still loading.
        if (!this.state.openLayers.includes(layer.id)
            || !this.map.getLayer(layer.id)
            || getLayerStatus(this.state.layerStatuses, layer.id) === LAYER_STATUS.ERROR) return;

        // Keep the layer clear of the side panel, unless the panel covers most of the screen (mobile).
        const left = this.panelCoversMap() ? 0 : this.panelRight();
        zoomToLayerBounds(this.map, bounds, {
            minZoom: layer.minzoom,
            padding: { top: 40, bottom: 60, right: 40, left: left + 40 },
            stayIfInView
        });
    }

    setPanelOpen = (panelOpen) => {
        const next = Boolean(panelOpen);
        this.setState(state => (
            state.panelOpen === next ? null : { panelOpen: next }
        ));
    }

    handleSearchListboxChange = (open) => {
        this.searchListboxOpen = Boolean(open);
        if (!this.searchListboxOpen && this.pendingToast) {
            const pending = this.pendingToast;
            this.pendingToast = null;
            this.showToast(pending.message, pending.options);
        }
    }

    handleSearchOverlayChange = (open) => {
        const next = Boolean(open);
        const sheetMode = isSheetViewport(this.state.viewport.width, this.state.viewport.height);
        this.setState(state => {
            const updates = {};
            if (state.searchOverlayOpen !== next) updates.searchOverlayOpen = next;
            // Search results need the map's vertical space: an expanded catalog collapses so
            // at least one complete result row fits above the compact sheet.
            if (next && sheetMode && state.sheetState !== 'collapsed') {
                updates.sheetState = 'collapsed';
            }
            return Object.keys(updates).length > 0 ? updates : null;
        });
    }

    // A stable ref callback: an inline one is detached and re-attached on every render, so a
    // child reporting its height during its own update would find the container missing.
    setAppContainer = (element) => {
        this.appContainer = element;
    }

    setAboutOpen = (aboutOpen) => {
        this.setState({ aboutOpen });
    }

    render() {
        const {
            mapLoaded,
            panelOpen,
            aboutOpen,
            openLayers,
            opacity,
            layerStatuses,
            boundsUnavailable,
            statusAnnouncement,
            viewport,
            sheetState,
            labelsVisible,
            toast
        } = this.state;
        const topVisibleLayerId = this.getTopVisibleLayerId();
        const layout = this.getLayout();
        const isMobile = layout.mode === 'sheet';
        const panelVisible = layout.panelOpen;
        const bottomSurface = layout.bottomSurface;
        const sheetSurfaceVisible = isMobile
            && (bottomSurface === 'catalog' || bottomSurface === 'active-sheet' || bottomSurface === 'idle-sheet');
        const appClassName = [
            'mapApp',
            isMobile ? 'is-sheetLayout' : 'is-panelLayout',
            isMobile && sheetState !== 'collapsed' ? 'is-sheetOpen' : '',
            isMobile && sheetState === 'full' ? 'is-sheetFull' : '',
            layout.controlsCollapsed ? 'is-controlsCollapsed' : '',
            !layout.scale ? 'is-shortLayout' : ''
        ].filter(Boolean).join(' ');

        return (
            <div
                className={appClassName}
                style={layout.cssVars}
                ref={this.setAppContainer}
                data-bottom-surface={bottomSurface}
                data-control-variant={layout.controlVariant}>
                <div className="safeAreaProbe" aria-hidden="true" ref={el => { this.safeAreaProbe = el; }} />
                <div className="previewInsetProbe" aria-hidden="true" ref={el => { this.previewInsetProbe = el; }} />

                {!isMobile && panelVisible && (
                    <aside id="mapSidePanel" className="sidePanel" aria-label="Katmanlar">
                        <header className="sidePanel-header">
                            <h1 className="sidePanel-title">Harita Ankara</h1>
                            <div className="sidePanelHeaderActions">
                                <button
                                    type="button"
                                    className="iconButton appButton appButton-icon"
                                    onClick={() => this.setAboutOpen(true)}
                                    aria-label="Harita Ankara nedir?"
                                    title="Harita Ankara nedir?">
                                    <Icon name="info" />
                                </button>
                                <button
                                    type="button"
                                    className="iconButton appButton appButton-icon"
                                    onClick={() => this.setPanelOpen(false)}
                                    aria-label="Paneli kapat"
                                    title="Paneli kapat">
                                    <Icon name="close" />
                                </button>
                            </div>
                        </header>

                        {this.state.viewMode === 'swipe' && (
                            <div
                                className="sidePanelCompareActions"
                                role="group"
                                aria-label="Karşılaştırma eylemleri">
                                <button
                                    type="button"
                                    className="sidePanelCompareButton appButton appButton-secondary"
                                    onClick={() => this.setPanelOpen(false)}>
                                    Karşılaştırmaya dön
                                </button>
                                <button
                                    type="button"
                                    className="sidePanelCompareButton appButton appButton-secondary"
                                    onClick={this.exitComparisonFromCatalog}>
                                    Bitir
                                </button>
                            </div>
                        )}

                        <div className="sidePanel-body">
                            <ActiveLayers
                                openLayers={openLayers}
                                layers={layers}
                                layerStatuses={layerStatuses}
                                opacity={opacity}
                                boundsUnavailable={boundsUnavailable}
                                topVisibleLayerId={topVisibleLayerId}
                                viewMode={this.state.viewMode}
                                onSetViewMode={this.setViewMode}
                                showViewMode
                                onBringToFront={this.bringToFront}
                                onMoveLayer={this.reorderLayer}
                                onDisableLayer={this.disableLayer}
                                onDisableAll={this.disableAll}
                                onOpacityChange={this.setOpacity}
                                onZoomLayer={this.zoomToLayerById}
                                onRetryLayer={this.handleRetryById}
                                onCompareLayer={this.startComparison}
                                onInfoLayer={this.openLayerInfo} />
                            <LayerPanel
                                categories={LAYER_CATEGORIES}
                                layers={layers}
                                openLayers={openLayers}
                                layerStatuses={layerStatuses}
                                mapLoaded={mapLoaded}
                                topVisibleLayerId={topVisibleLayerId}
                                onEnableLayer={this.enableLayer}
                                onDisableLayer={this.disableLayer}
                                onRetryLayer={this.handleRetryById}
                                onInfoLayer={this.openLayerInfo}
                                registerLayerToggle={this.registerLayerToggle} />
                        </div>
                    </aside>
                )}

                {!panelVisible && !isMobile && (
                    <button
                        type="button"
                        className={`menuButton${openLayers.length > 0 ? ' hasActiveCount' : ''}`}
                        onClick={() => this.setPanelOpen(true)}
                        aria-controls="mapSidePanel"
                        aria-expanded={panelVisible}
                        aria-label={openLayers.length > 0
                            ? `Katmanlar, ${openLayers.length} katman açık`
                            : 'Katmanlar'}>
                        <Icon name="layers" size={18} />
                        <span>Katmanlar</span>
                        {openLayers.length > 0 && (
                            <span className="menuButtonCount" aria-hidden="true">{openLayers.length}</span>
                        )}
                    </button>
                )}

                <div ref={el => this.mapContainer = el} className='mapContainer' />

                {!mapLoaded && (
                    <div className="mapLoading" role="status" aria-live="polite">
                        <Icon name="loading" size={16} className="mapLoadingIcon" />
                        <span>Harita yükleniyor…</span>
                    </div>
                )}

                {/* Phase 3: swipe comparison overlay + divider. */}
                <MapComparison
                    map={this.map}
                    mapLoaded={mapLoaded}
                    viewMode={this.state.viewMode}
                    compare={this.state.compare}
                    openLayers={openLayers}
                    layerStatuses={layerStatuses}
                    opacity={opacity}
                    layout={layout}
                    labelsObscured={Boolean(this.state.searchOverlayOpen)}
                    onPositionChange={this.setComparePosition}
                    onSetCompareLayers={this.setCompareLayers}
                    onRetryLayer={this.handleRetryById}
                    onExit={this.exitComparison} />

                {/* One coherent top toolbar: one sharing control fixed in the top toolbar and the
                    search box. Rendered after the comparison labels so its panels cover them. */}
                <ShareButton
                    getShareUrl={this.getShareUrl}
                    showToast={this.showToast} />
                <div className={`topToolbar${panelVisible ? ' hasSidePanel' : ' noSidePanel'}${isMobile ? ' isMobile' : ''}`}>
                    <SearchBox
                        ref={el => { this.searchBox = el; }}
                        layers={layers}
                        openLayers={openLayers}
                        panelOpen={panelVisible}
                        onSelectPlace={this.handleSelectPlace}
                        onClearPlace={this.handleClearPlace}
                        onEnableLayer={this.enableLayer}
                        onSetActiveYear={this.setActiveYear}
                        onShowToday={this.handleShowToday}
                        onGazetteerLoaded={this.handleGazetteerLoaded}
                        onListboxOpenChange={this.handleSearchListboxChange}
                        onOverlayChange={this.handleSearchOverlayChange}
                        getKnownBounds={this.getKnownBounds} />
                </div>
                {/* Map controls are MapLibre IControls added in componentDidMount (MapControls.js). */}
                {sheetSurfaceVisible && (
                    <MobileBottomSheet
                        categories={LAYER_CATEGORIES}
                        layers={layers}
                        openLayers={openLayers}
                        opacity={opacity}
                        layerStatuses={layerStatuses}
                        boundsUnavailable={boundsUnavailable}
                        mapLoaded={mapLoaded}
                        topVisibleLayerId={topVisibleLayerId}
                        hasMapLayer={this.hasMapLayer}
                        sheetState={sheetState}
                        viewMode={this.state.viewMode}
                        compare={this.state.compare}
                        viewportHeight={viewport.height}
                        topInset={layout.topInset}
                        safeBottom={layout.safeInsets.bottom}
                        hasActiveLayer={openLayers.length > 0}
                        onSheetStateChange={this.setSheetState}
                        onOpenTimeline={() => this.setTimelineOpen(true)}
                        onEnableLayer={this.enableLayer}
                        onDisableLayer={this.disableLayer}
                        onDisableAll={this.disableAll}
                        onBringToFront={this.bringToFront}
                        onMoveLayer={this.reorderLayer}
                        onOpacityChange={this.setOpacity}
                        onZoomLayer={this.zoomToLayerById}
                        onRetryLayer={this.handleRetryById}
                        onCompare={this.startComparison}
                        onInfoLayer={this.openLayerInfo}
                        onExitComparison={this.exitComparison}
                        onSetViewMode={this.setViewMode}
                        onFlatView={this.showFlatView}
                        onHomeView={this.showHomeView}
                        onVisibleHeightChange={this.handleSheetVisibleHeight}
                        onHeaderHeightChange={this.handleSheetHeaderHeight}
                        getShareUrl={this.getShareUrl}
                        showToast={this.showToast}
                        registerLayerToggle={this.registerLayerToggle} />
                )}
                <WelcomePanel
                    open={bottomSurface === 'welcome'}
                    onClose={this.closeWelcome}
                    onExploreExample={this.handleWelcomeExample}
                    onHeightChange={this.handleWelcomeHeight} />
                <Timeline
                    map={this.map}
                    layers={layers}
                    categories={LAYER_CATEGORIES}
                    activeYear={this.state.activeYear}
                    activeCategory={this.state.activeCategory}
                    viewMode={this.state.viewMode}
                    openLayers={openLayers}
                    layerStatuses={layerStatuses}
                    open={this.state.timelineOpen}
                    hidden={!layout.timelineVisible}
                    getView={this.getView}
                    getKnownBounds={this.getKnownBounds}
                    onOpenChange={this.setTimelineOpen}
                    onPanelHeightChange={this.setTimelinePanelHeight}
                    onEnableLayer={this.enableLayer}
                    onDisableLayer={this.disableLayer}
                    onSetActiveYear={this.setActiveYear}
                    onSetActiveCategory={this.setActiveCategory}
                    onSetViewMode={this.setViewMode}
                    onSetCompareLayers={this.setCompareLayers}
                    onCompare={this.startComparison}
                    onExitComparison={this.exitComparison}
                    onRetryLayer={this.handleRetryById} />
                <LabelsControl
                    ref={el => { this.labelsControl = el; }}
                    map={this.map}
                    visible={labelsVisible}
                    panelOpen={panelVisible}
                    compareActive={this.state.viewMode === 'swipe'}
                    onSettingsOpenChange={this.setLabelsSettingsOpen}
                    onGazetteerLoaded={this.handleGazetteerLoaded} />

                <MapToast toast={toast} onDismiss={this.hideToast} onPause={this.pauseToast} onResume={this.resumeToast} />

                <div className="srOnly" role="status" aria-live="polite" aria-atomic="true">{statusAnnouncement}</div>

                <LayerInfoDialog
                    layer={this.state.layerInfoLayerId ? this.layerById[this.state.layerInfoLayerId] : null}
                    onClose={this.closeLayerInfo} />
                <About open={aboutOpen} onClose={() => this.setAboutOpen(false)} />
            </div>
        )
    }
}

export default Map;
