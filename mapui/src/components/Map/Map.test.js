import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';

const maplibreState = vi.hoisted(() => ({ maps: [], workerUrls: [] }));

vi.mock('maplibre-gl', () => {
    class FakeControl {
        on() {}
        onAdd() { return document.createElement('div'); }
        onRemove() {}
    }
    class FakeMap {
        constructor(options) {
            this.options = options;
            this.handlers = {};
            this.calls = [];
            this.sources = new Map();
            this.layers = new Map();
            this.removed = 0;
            this.padding = { top: 0, right: 0, bottom: 0, left: 0 };
            this.center = { lng: 32.854386, lat: 39.930696 };
            this.zoom = 12.4;
            this.bearing = -20;
            this.pitch = 40;
            maplibreState.maps.push(this);
        }
        on(event, handler) {
            this.calls.push(['on', event]);
            if (!this.handlers[event]) this.handlers[event] = [];
            this.handlers[event].push(handler);
        }
        off(event, handler) {
            this.calls.push(['off', event]);
            this.handlers[event] = (this.handlers[event] || []).filter(item => item !== handler);
        }
        addControl(control, position) { this.calls.push(['addControl', position]); }
        removeControl(control) { this.calls.push(['removeControl']); }
        getContainer() {
            return {
                querySelector: () => null,
                clientHeight: 768,
                clientWidth: 1024
            };
        }
        getCanvas() { return { setAttribute() {} }; }
        getCenter() { return { ...this.center }; }
        getZoom() { return this.zoom; }
        getBearing() { return this.bearing; }
        getPitch() { return this.pitch; }
        getPadding() { return { ...this.padding }; }
        setPadding(padding) { this.padding = padding; }
        jumpTo(options) {
            this.calls.push(['jumpTo', options]);
            if (Array.isArray(options.center)) {
                this.center = { lng: options.center[0], lat: options.center[1] };
            }
            if (options.zoom !== undefined) this.zoom = options.zoom;
            if (options.bearing !== undefined) this.bearing = options.bearing;
            if (options.pitch !== undefined) this.pitch = options.pitch;
        }
        flyTo(options) { this.calls.push(['flyTo', options]); }
        easeTo(options) { this.calls.push(['easeTo', options]); }
        getLayer(id) { return this.layers.get(id); }
        getSource(id) { return this.sources.get(id); }
        addSource(id, spec) { this.sources.set(id, spec); this.calls.push(['addSource', id]); }
        removeSource(id) { this.sources.delete(id); this.calls.push(['removeSource', id]); }
        addLayer(spec) { this.layers.set(spec.id, spec); this.calls.push(['addLayer', spec.id]); }
        removeLayer(id) { this.layers.delete(id); this.calls.push(['removeLayer', id]); }
        setLayoutProperty(id, key, value) { this.calls.push(['setLayoutProperty', id, key, value]); }
        setPaintProperty(id, key, value) { this.calls.push(['setPaintProperty', id, key, value]); }
        moveLayer(id) { this.calls.push(['moveLayer', id]); }
        isStyleLoaded() { return true; }
        remove() { this.removed += 1; this.calls.push(['remove']); }
    }
    class FakeMarker {
        setLngLat() { return this; }
        addTo() { return this; }
        remove() {}
    }
    return {
        Map: FakeMap,
        Marker: FakeMarker,
        ScaleControl: FakeControl,
        NavigationControl: FakeControl,
        GeolocateControl: FakeControl,
        FullscreenControl: FakeControl,
        setWorkerUrl: url => maplibreState.workerUrls.push(url)
    };
});

vi.mock('maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url', () => ({ default: 'fake-worker.js' }));

import MapScreen from './Map';
import { layers } from '../../data/layers';

function installBrowser({ hash = '', innerWidth = 1024 } = {}) {
    const docListeners = new Map();
    const winListeners = new Map();
    const location = {
        origin: 'https://saricicekibrahim.github.io',
        pathname: '/haritaankara/',
        search: '',
        hash,
        href: ''
    };
    location.href = `${location.origin}${location.pathname}${location.search}${location.hash}`;
    const history = {
        state: { router: true },
        calls: [],
        replaceState(state, title, url) {
            history.calls.push({ state, title, url });
            const hashIndex = url.indexOf('#');
            location.hash = hashIndex === -1 ? '' : url.slice(hashIndex);
        },
        pushState(...args) {
            history.calls.push({ push: true, args });
        }
    };
    const fakeDocument = {
        addEventListener(type, handler) {
            if (!docListeners.has(type)) docListeners.set(type, new Set());
            docListeners.get(type).add(handler);
        },
        removeEventListener(type, handler) {
            if (docListeners.has(type)) docListeners.get(type).delete(handler);
        },
        querySelector: () => null,
        createElement: () => ({
            style: {},
            classList: { add() {}, remove() {} },
            appendChild() {},
            setAttribute() {},
            remove() {}
        }),
        body: { appendChild() {}, removeChild() {} }
    };
    const fakeWindow = {
        innerWidth,
        innerHeight: 768,
        devicePixelRatio: 1,
        location,
        history,
        localStorage: { getItem: () => null, setItem() {} },
        matchMedia: () => ({ matches: false }),
        addEventListener(type, handler) {
            if (!winListeners.has(type)) winListeners.set(type, new Set());
            winListeners.get(type).add(handler);
        },
        removeEventListener(type, handler) {
            if (winListeners.has(type)) winListeners.get(type).delete(handler);
        }
    };
    vi.stubGlobal('window', fakeWindow);
    vi.stubGlobal('document', fakeDocument);
    return { window: fakeWindow, document: fakeDocument, location, history, docListeners, winListeners };
}

function createMapComponent(props = {}) {
    const component = new MapScreen(props);
    // Not mounted in React: keep state synchronous and run componentDidUpdate like React does.
    component.setState = (patch, callback) => {
        const prevState = { ...component.state };
        const next = typeof patch === 'function' ? patch(component.state) : patch;
        if (next) Object.assign(component.state, next);
        if (component.mounted && !component.unmounted && next) {
            component.componentDidUpdate(component.props, prevState);
        }
        if (typeof callback === 'function') callback();
    };
    component.mapContainer = {};
    component.componentDidMount();
    component.mounted = true;
    return component;
}

beforeEach(() => {
    maplibreState.maps.length = 0;
    maplibreState.workerUrls.length = 0;
});

afterEach(() => {
    vi.unstubAllGlobals();
});

describe('Map startup and lazy loading', () => {
    test('loads no layer TileJSON and no historical source at startup', () => {
        const env = installBrowser();
        const component = createMapComponent();
        try {
            expect(maplibreState.maps).toHaveLength(1);
            const map = maplibreState.maps[0];
            const style = map.options.style;
            // Only the satellite source is in the startup style.
            expect(Object.keys(style.sources)).toEqual(['satellite']);
            expect(style.layers.map(layer => layer.id)).toEqual(['background', 'satellite']);
            expect(map.calls.some(call => call[0] === 'addSource')).toBe(false);
            expect(map.sources.size).toBe(0);
            expect(map.layers.size).toBe(0);
            expect(component.state.openLayers).toEqual([]);
            // The map was asked to report camera moves when they end, not per frame.
            expect(map.handlers.move).toBeUndefined();
            expect(map.handlers.moveend).toHaveLength(1);
            expect(env.docListeners.get('keydown').size).toBe(1);
        } finally {
            component.componentWillUnmount();
        }
    });

    test('listeners, timers and the map are cleaned up on unmount', () => {
        const env = installBrowser();
        const component = createMapComponent();
        const map = maplibreState.maps[0];
        component.handleMapMoveEnd();
        expect(component.urlSync.isScheduled()).toBe(true);

        component.componentWillUnmount();

        expect(map.removed).toBe(1);
        expect(component.map).toBeNull();
        expect(component.urlSync).toBeNull();
        ['load', 'sourcedata', 'error', 'moveend'].forEach(event => {
            expect(map.handlers[event] || []).toHaveLength(0);
            expect(map.calls).toContainEqual(['off', event]);
        });
        expect(env.docListeners.get('keydown').size).toBe(0);
        expect((env.winListeners.get('resize') || new Set()).size).toBe(0);
        expect((env.winListeners.get('orientationchange') || new Set()).size).toBe(0);
        // The pending debounced URL write was cancelled, so nothing was written after unmount.
        expect(env.history.calls).toHaveLength(0);
    });
});

describe('Map URL state restore and sharing', () => {
    test('parses a valid hash, suppresses the welcome card, and restores after map load', () => {
        const env = installBrowser({
            hash: '#v=1&m=15/39.92155/32.85172/-20/40&l=ibrahimsaricicek-1934,clbshfshp005214o7ad5sw4pi*80&y=1934&c=s35.5&cl=ibrahimsaricicek-1934&n=1'
        });
        const component = createMapComponent();
        const map = maplibreState.maps[0];
        try {
            expect(component.state.welcomeOpen).toBe(false);
            expect(component.initialUrlState).not.toBeNull();
            // Nothing is applied before the map has loaded.
            expect(component.state.openLayers).toEqual([]);
            expect(map.calls.some(call => call[0] === 'jumpTo')).toBe(false);

            component.handleMapLoad();

            expect(component.state.mapLoaded).toBe(true);
            const jump = map.calls.find(call => call[0] === 'jumpTo');
            expect(jump[1]).toEqual({
                center: [32.85172, 39.92155],
                zoom: 15,
                bearing: -20,
                pitch: 40
            });
            // Layers were enabled bottom -> top with zoom:false and their opacity.
            expect(component.state.openLayers).toEqual([
                'ibrahimsaricicek-1934',
                'clbshfshp005214o7ad5sw4pi'
            ]);
            expect(map.calls.filter(call => call[0] === 'addSource').map(call => call[1]))
                .toEqual(['ibrahimsaricicek-1934', 'clbshfshp005214o7ad5sw4pi']);
            expect(component.state.opacity['clbshfshp005214o7ad5sw4pi']).toBe(80);
            expect(component.state.opacity['ibrahimsaricicek-1934']).toBe(100);
            expect(map.calls.some(call => call[0] === 'flyTo')).toBe(false);
            expect(component.state.activeYear).toBe(1934);
            expect(component.state.labelsVisible).toBe(true);
            expect(component.state.viewMode).toBe('swipe');
            expect(component.state.compare).toMatchObject({
                position: 35.5,
                leftLayerId: 'ibrahimsaricicek-1934',
                rightLayerId: null
            });
            // Historical layers are hidden on the main map in swipe mode (overlay draws them).
            expect(map.calls).toContainEqual([
                'setLayoutProperty', 'ibrahimsaricicek-1934', 'visibility', 'none'
            ]);
        } finally {
            component.componentWillUnmount();
        }
        expect(env.location.pathname).toBe('/haritaankara/');
    });

    test('an invalid hash opens normally (welcome shown, nothing restored)', () => {
        installBrowser({ hash: '#v=1&m=not-a-camera' });
        const component = createMapComponent();
        try {
            expect(component.state.welcomeOpen).toBe(true);
            expect(component.state.openLayers).toEqual([]);
            component.handleMapLoad();
            expect(maplibreState.maps[0].calls.some(call => call[0] === 'addSource')).toBe(false);
        } finally {
            component.componentWillUnmount();
        }
    });

    test('state changes and moveend schedule replaceState debounced, never pushState', () => {
        const env = installBrowser({ hash: '' });
        vi.useFakeTimers();
        try {
            const component = createMapComponent();
            // Opening a layer changes state and schedules a hash update.
            component.enableLayer('ibrahimsaricicek-1934', { zoom: false, opacity: 80 });
            expect(env.history.calls).toHaveLength(0);
            expect(component.urlSync.isScheduled()).toBe(true);
            vi.advanceTimersByTime(299);
            expect(env.history.calls).toHaveLength(0);
            vi.advanceTimersByTime(1);
            expect(env.history.calls).toHaveLength(1);
            expect(env.history.calls[0].url).toMatch(/^\/haritaankara\/#v=1&m=/);
            expect(env.history.calls[0].url).toContain('&l=ibrahimsaricicek-1934*80');
            expect(env.history.calls.some(call => call.push)).toBe(false);
            expect(env.history.calls[0].state).toEqual({ router: true });

            // Moving the map schedules only after moveend, and updates the camera in the hash.
            const map = maplibreState.maps[0];
            map.calls.length = 0;
            map.jumpTo({ center: [32.9, 39.95], zoom: 16, bearing: 10, pitch: 0 });
            expect(component.urlSync.isScheduled()).toBe(false);
            component.handleMapMoveEnd();
            vi.advanceTimersByTime(300);
            expect(env.history.calls).toHaveLength(2);
            expect(env.history.calls[1].url).toContain('#v=1&m=16/39.95/32.9/10&l=ibrahimsaricicek-1934*80');
            expect(map.calls.some(call => call[0] === 'pushState')).toBe(false);
            component.componentWillUnmount();
        } finally {
            vi.useRealTimers();
        }
    });

    test('getShareUrl returns the full /haritaankara/ URL with the current view hash', () => {
        const env = installBrowser({ hash: '' });
        const component = createMapComponent();
        try {
            component.enableLayer('ibrahimsaricicek-1934', { zoom: false });
            component.setLabelsVisible(true);
            const url = component.getShareUrl();
            expect(url.startsWith('https://saricicekibrahim.github.io/haritaankara/#v=1&m=')).toBe(true);
            expect(url).toContain('&l=ibrahimsaricicek-1934&n=1');
            expect(env.history.calls).toHaveLength(1);
            expect(env.history.calls[0].url).toBe(url.replace('https://saricicekibrahim.github.io', ''));
            expect(env.history.calls.some(call => call.push)).toBe(false);
        } finally {
            component.componentWillUnmount();
        }
    });
});
