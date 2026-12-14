import { beforeEach, describe, expect, test, vi } from 'vitest';

const maplibreState = vi.hoisted(() => ({ instances: [], removed: 0 }));

vi.mock('maplibre-gl', () => {
    class FakeOverlayMap {
        constructor(options) {
            this.options = options;
            this.handlers = {};
            this.removed = 0;
            this.padding = { top: 0, right: 0, bottom: 0, left: 0 };
            this.styleLoaded = true;
            this.sources = new Map();
            this.layers = new Map();
            this.operations = [];
            maplibreState.instances.push(this);
        }

        getLayer(id) { return this.layers.get(id); }

        getSource(id) { return this.sources.get(id); }

        addSource(id, spec) {
            this.sources.set(id, spec);
            this.operations.push(['addSource', id]);
        }

        removeSource(id) {
            this.sources.delete(id);
            this.operations.push(['removeSource', id]);
        }

        addLayer(spec) {
            this.layers.set(spec.id, spec);
            this.operations.push(['addLayer', spec.id]);
        }

        removeLayer(id) {
            this.layers.delete(id);
            this.operations.push(['removeLayer', id]);
        }

        setPaintProperty(id, key, value) {
            this.operations.push(['setPaintProperty', id, key, value]);
        }

        on(event, handler) {
            if (!this.handlers[event]) this.handlers[event] = [];
            this.handlers[event].push(handler);
        }

        off(event, handler) {
            this.handlers[event] = (this.handlers[event] || []).filter(item => item !== handler);
        }

        getCanvas() {
            return { setAttribute() {} };
        }

        getPadding() {
            return { ...this.padding };
        }

        setPadding(padding) {
            this.padding = padding;
        }

        getCenter() {
            return { lng: 32.85, lat: 39.92 };
        }

        getZoom() {
            return 15;
        }

        getBearing() {
            return 0;
        }

        getPitch() {
            return 0;
        }

        jumpTo(options) {
            this.lastJump = options;
        }

        isStyleLoaded() {
            return this.styleLoaded;
        }

        remove() {
            this.removed += 1;
            maplibreState.removed += 1;
        }
    }
    return { Map: FakeOverlayMap };
});

import MapComparison from './MapComparison';
import { layers } from '../../data/layers';

function fakeMainMap() {
    const listeners = new Map();
    const calls = [];
    return {
        calls,
        listeners,
        on(event, handler) {
            if (!listeners.has(event)) listeners.set(event, new Set());
            listeners.get(event).add(handler);
            calls.push(['on', event]);
        },
        off(event, handler) {
            if (listeners.has(event)) listeners.get(event).delete(handler);
            calls.push(['off', event]);
        },
        getCenter: () => ({ lng: 32.85, lat: 39.92 }),
        getZoom: () => 15,
        getBearing: () => 0,
        getPitch: () => 0,
        getPadding: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
        getLayer: () => true,
        getSource: () => null,
        setLayoutProperty: (...args) => calls.push(['setLayoutProperty', ...args])
    };
}

function makeProps(main, overrides = {}) {
    const layerId = 'ibrahimsaricicek-1940';
    return {
        map: main,
        mapLoaded: true,
        viewMode: 'swipe',
        compare: { position: 50, leftLayerId: layerId, rightLayerId: null },
        openLayers: [layerId],
        layerStatuses: { [layerId]: { status: 'active' } },
        opacity: {},
        onPositionChange: () => {},
        onSetCompareLayers: () => {},
        onRetryLayer: () => {},
        onExit: () => {},
        ...overrides
    };
}

function createComparison(props) {
    const comparison = new MapComparison(props);
    comparison.setState = patch => {
        const next = typeof patch === 'function' ? patch(comparison.state) : patch;
        if (next) Object.assign(comparison.state, next);
    };
    comparison.overlayContainer = {};
    comparison.componentDidMount();
    return comparison;
}

beforeEach(() => {
    maplibreState.instances.length = 0;
    maplibreState.removed = 0;
});

describe('MapComparison overlay lifecycle', () => {
    test('leaving swipe removes the overlay map (WebGL context) and its listeners', () => {
        const main = fakeMainMap();
        const props = makeProps(main);
        const comparison = createComparison(props);

        expect(maplibreState.instances).toHaveLength(1);
        const overlay = maplibreState.instances[0];
        expect(overlay.removed).toBe(0);
        expect(main.listeners.get('move').size).toBe(1);
        expect(main.listeners.get('resize').size).toBe(1);

        comparison.props = makeProps(main, { viewMode: 'normal' });
        comparison.componentDidUpdate();

        expect(overlay.removed).toBe(1);
        expect(maplibreState.removed).toBe(1);
        expect(comparison.overlayMap).toBeNull();
        expect(main.listeners.get('move').size).toBe(0);
        expect(main.listeners.get('resize').size).toBe(0);
        expect(overlay.handlers.load || []).toHaveLength(0);
        expect(overlay.handlers.error || []).toHaveLength(0);

        // Unmounting afterwards does not remove the already-gone overlay again.
        comparison.componentWillUnmount();
        expect(maplibreState.removed).toBe(1);
    });

    test('unmounting during swipe also removes the overlay map exactly once', () => {
        const main = fakeMainMap();
        const comparison = createComparison(makeProps(main));
        expect(maplibreState.instances).toHaveLength(1);
        const overlay = maplibreState.instances[0];

        comparison.componentWillUnmount();
        expect(overlay.removed).toBe(1);
        expect(maplibreState.removed).toBe(1);
        expect(main.listeners.get('move').size).toBe(0);
        expect(main.listeners.get('resize').size).toBe(0);
    });

    test('keyboard arrows move the divider and Escape is left to the map handler', () => {
        const main = fakeMainMap();
        const changes = [];
        const comparison = createComparison(makeProps(main, {
            onPositionChange: value => changes.push(value)
        }));
        const preventDefault = vi.fn();
        comparison.handleKeyDown({ key: 'ArrowRight', preventDefault });
        comparison.handleKeyDown({ key: 'ArrowLeft', shiftKey: true, preventDefault });
        comparison.handleKeyDown({ key: 'Escape', preventDefault });
        expect(changes).toEqual([52, 40]);
        expect(preventDefault).toHaveBeenCalledTimes(2);
        comparison.componentWillUnmount();
    });

    test('does not create a second overlay map on unrelated updates while staying in swipe', () => {
        const main = fakeMainMap();
        const props = makeProps(main);
        const comparison = createComparison(props);
        expect(maplibreState.instances).toHaveLength(1);

        comparison.props = makeProps(main, { compare: { position: 35, leftLayerId: 'ibrahimsaricicek-1940', rightLayerId: null } });
        comparison.componentDidUpdate();
        comparison.componentDidUpdate();
        expect(maplibreState.instances).toHaveLength(1);
        expect(maplibreState.removed).toBe(0);
        expect(layers.some(layer => layer.id === 'ibrahimsaricicek-1940')).toBe(true);

        comparison.componentWillUnmount();
        expect(maplibreState.removed).toBe(1);
    });

    test('switching the compared historical candidate leaves only the new source and layer', () => {
        const main = fakeMainMap();
        const comparison = createComparison(makeProps(main));
        const overlay = maplibreState.instances[0];
        expect(Array.from(overlay.layers.keys())).toEqual(['ibrahimsaricicek-1940']);
        expect(Array.from(overlay.sources.keys())).toEqual(['ibrahimsaricicek-1940']);

        const nextId = 'ibrahimsaricicek-1960';
        comparison.props = makeProps(main, {
            compare: { position: 50, leftLayerId: nextId, rightLayerId: null },
            openLayers: [nextId]
        });
        comparison.componentDidUpdate();

        expect(Array.from(overlay.layers.keys())).toEqual([nextId]);
        expect(Array.from(overlay.sources.keys())).toEqual([nextId]);
        expect(overlay.layers.get('ibrahimsaricicek-1940')).toBeUndefined();
        expect(overlay.sources.get('ibrahimsaricicek-1940')).toBeUndefined();
        const removals = overlay.operations.filter(item => item[0] === 'removeLayer' || item[0] === 'removeSource');
        expect(removals).toEqual([
            ['removeLayer', 'ibrahimsaricicek-1940'],
            ['removeSource', 'ibrahimsaricicek-1940']
        ]);
        comparison.componentWillUnmount();
    });
});
