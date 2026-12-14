import { afterEach, describe, expect, test, vi } from 'vitest';
import Timeline from './Timeline';
import { layers } from '../../data/layers';
import { buildTimeline } from '../../utils/timeline';

const timelineGroups = buildTimeline(layers);
const groupFor = year => timelineGroups.find(group => group.year === year);

function fakeMap() {
    const listeners = new Map();
    const calls = [];
    return {
        calls,
        listeners,
        on(event, handler) {
            calls.push(['on', event, handler]);
            if (!listeners.has(event)) listeners.set(event, new Set());
            listeners.get(event).add(handler);
        },
        off(event, handler) {
            calls.push(['off', event, handler]);
            if (listeners.has(event)) listeners.get(event).delete(handler);
        }
    };
}

function mountTimeline(props) {
    const timeline = new Timeline(props);
    // Standalone test instance is not mounted in React; make setState update state synchronously.
    timeline.setState = (patch, callback) => {
        const next = typeof patch === 'function' ? patch(timeline.state) : patch;
        if (next) Object.assign(timeline.state, next);
        if (typeof callback === 'function') callback();
    };
    timeline.componentDidMount();
    return timeline;
}

function installFakeAnimationFrames() {
    let nextId = 1;
    const active = new Map();
    const captured = [];
    const canceled = [];
    const fakeWindow = {
        requestAnimationFrame(fn) {
            const id = nextId;
            nextId += 1;
            active.set(id, fn);
            captured.push({ id, fn });
            return id;
        },
        cancelAnimationFrame(id) {
            canceled.push(id);
            active.delete(id);
        }
    };
    vi.stubGlobal('window', fakeWindow);
    return {
        active,
        captured,
        canceled,
        flushActive() {
            const entries = Array.from(active.values());
            active.clear();
            entries.forEach(fn => fn());
        }
    };
}

afterEach(() => {
    vi.unstubAllGlobals();
});

describe('Timeline rapid year switching', () => {
    const layer1934 = groupFor(1934).layers.find(layer => layer.id === 'ibrahimsaricicek-1934');
    const layer1934Aerial = groupFor(1934).layers.find(layer => layer.id === 'clbshfshp005214o7ad5sw4pi');
    const layer1940 = groupFor(1940).layers[0];
    const layer1960 = groupFor(1960).layers[0];

    test('only the last selected year wins, even if older deferred callbacks still run', () => {
        const frames = installFakeAnimationFrames();
        const enabled = [];
        const disabled = [];
        const compared = [];
        const timeline = mountTimeline({
            map: fakeMap(),
            layers,
            viewMode: 'swipe',
            onEnableLayer: (id, options) => enabled.push([id, options]),
            onDisableLayer: id => disabled.push(id),
            onSetCompareLayers: (left, right) => compared.push([left, right]),
            onSetActiveYear: () => {},
            onSetViewMode: () => {}
        });

        timeline.selectYear(groupFor(1934), layer1934);
        timeline.selectYear(groupFor(1940), layer1940);
        timeline.selectYear(groupFor(1960), layer1960);

        expect(enabled).toEqual([
            [layer1934.id, { zoom: false }],
            [layer1940.id, { zoom: false }],
            [layer1960.id, { zoom: false }]
        ]);
        expect(disabled).toEqual([layer1934.id, layer1940.id]);
        expect(compared).toEqual([]);

        // Even if every captured callback runs (a browser that did not honour cancel), the
        // request token rejects all but the newest selection.
        expect(frames.canceled).toHaveLength(2);
        expect(frames.active.size).toBe(1);
        frames.captured.forEach(entry => entry.fn());
        expect(compared).toEqual([[layer1960.id, null]]);
        timeline.componentWillUnmount();
    });

    test('the newest scheduled compare is the only one applied', () => {
        const frames = installFakeAnimationFrames();
        const compared = [];
        const timeline = mountTimeline({
            map: fakeMap(),
            layers,
            viewMode: 'swipe',
            onEnableLayer: () => {},
            onDisableLayer: () => {},
            onSetCompareLayers: (left, right) => compared.push([left, right]),
            onSetActiveYear: () => {},
            onSetViewMode: () => {}
        });

        timeline.selectYear(groupFor(1934), layer1934);
        timeline.selectYear(groupFor(1940), layer1940);
        timeline.selectYear(groupFor(1960), layer1960);
        expect(frames.canceled).toHaveLength(2);
        expect(frames.active.size).toBe(1);

        // Invoke the stale callbacks manually first; the token must ignore them.
        frames.captured.slice(0, -1).forEach(entry => entry.fn());
        expect(compared).toEqual([]);
        frames.captured[frames.captured.length - 1].fn();
        expect(compared).toEqual([[layer1960.id, null]]);
        timeline.componentWillUnmount();
    });

    test('keeps the already selected candidate when the same year is chosen again', () => {
        const enabled = [];
        const disabled = [];
        const timeline = mountTimeline({
            map: fakeMap(),
            layers,
            openLayers: [],
            viewMode: 'normal',
            onEnableLayer: (id, options) => enabled.push([id, options]),
            onDisableLayer: id => disabled.push(id),
            onSetActiveYear: () => {},
            onSetViewMode: () => {}
        });
        timeline.selectYear(groupFor(1934), layer1934Aerial);
        timeline.setState({ selectedYear: 1934, selectedLayerId: layer1934Aerial.id });
        timeline.props = { ...timeline.props, openLayers: [layer1934Aerial.id] };
        timeline.selectYear(groupFor(1934));
        expect(enabled[enabled.length - 1]).toEqual([layer1934Aerial.id, { zoom: false }]);
        expect(disabled).toEqual([]);
        timeline.componentWillUnmount();
    });

    test('only removes layers opened exclusively by timeline navigation', () => {
        const enabled = [];
        const disabled = [];
        let openLayers = [layer1940.id];
        const baseProps = {
            map: fakeMap(),
            layers,
            viewMode: 'normal',
            onEnableLayer: (id, options) => {
                enabled.push([id, options]);
                if (!openLayers.includes(id)) openLayers = [...openLayers, id];
                timeline.props = { ...timeline.props, openLayers };
            },
            onDisableLayer: id => {
                disabled.push(id);
                openLayers = openLayers.filter(item => item !== id);
                timeline.props = { ...timeline.props, openLayers };
            },
            onSetActiveYear: () => {},
            onSetViewMode: () => {}
        };
        const timeline = mountTimeline({ ...baseProps, openLayers });
        timeline.selectYear(groupFor(1934), layer1934);
        expect(disabled).toEqual([]);
        // Layer 1940 was open independently before timeline selection, so it must not be removed.
        timeline.selectYear(groupFor(1940), layer1940);
        expect(disabled).toEqual([layer1934.id]);
        // 1940 is still an independent layer when a new year is selected.
        timeline.selectYear(groupFor(1960), layer1960);
        expect(disabled).toEqual([layer1934.id]);
        // 1960 was opened by the timeline and is removed on the next selection.
        timeline.selectYear(groupFor(1934), layer1934);
        expect(disabled).toEqual([layer1934.id, layer1960.id]);
        expect(enabled.map(item => item[0])).toEqual([
            layer1934.id, layer1940.id, layer1960.id, layer1934.id
        ]);
        timeline.componentWillUnmount();
    });

    test('choosing Bugün cancels a pending year compare', () => {
        const frames = installFakeAnimationFrames();
        const compared = [];
        const modes = [];
        const timeline = mountTimeline({
            map: fakeMap(),
            layers,
            viewMode: 'swipe',
            onEnableLayer: () => {},
            onDisableLayer: () => {},
            onSetCompareLayers: (left, right) => compared.push([left, right]),
            onSetActiveYear: () => {},
            onSetViewMode: mode => modes.push(mode)
        });
        timeline.selectYear(groupFor(1940), layer1940);
        timeline.selectToday();
        frames.captured.forEach(entry => entry.fn());
        frames.flushActive();
        expect(compared).toEqual([]);
        expect(modes).toEqual(['today']);
        timeline.componentWillUnmount();
    });
});

describe('Timeline active context and filtering', () => {
    const layer1934 = groupFor(1934).layers.find(layer => layer.id === 'ibrahimsaricicek-1934');
    const layer1934Aerial = groupFor(1934).layers.find(layer => layer.id === 'clbshfshp005214o7ad5sw4pi');
    const layer1938Plan = groupFor(1938).layers[0];

    test('opening the timeline reflects the active map layer and year', () => {
        const timeline = mountTimeline({
            map: fakeMap(),
            layers,
            viewMode: 'normal',
            openLayers: [layer1934Aerial.id],
            activeYear: null,
            onEnableLayer: () => {},
            onDisableLayer: () => {},
            onSetActiveYear: () => {},
            onSetViewMode: () => {}
        });
        expect(timeline.syncSelectionOnOpen()).toBe(true);
        expect(timeline.state.selectedYear).toBe(1934);
        expect(timeline.state.selectedLayerId).toBe(layer1934Aerial.id);
        expect(timeline.state.focusedYearKey).toBe(1934);
        timeline.componentWillUnmount();
    });

    test('opening the timeline in today mode keeps Bugün active', () => {
        const timeline = mountTimeline({
            map: fakeMap(),
            layers,
            viewMode: 'today',
            openLayers: [layer1934.id],
            activeYear: 1934,
            onEnableLayer: () => {},
            onDisableLayer: () => {},
            onSetActiveYear: () => {},
            onSetViewMode: () => {}
        });
        timeline.setState({ selectedYear: 1934, selectedLayerId: layer1934.id });
        expect(timeline.syncSelectionOnOpen()).toBe(true);
        expect(timeline.state.selectedYear).toBeNull();
        expect(timeline.state.selectedLayerId).toBeNull();
        timeline.componentWillUnmount();
    });

    test('changing to a category without the selected year preserves the current map', () => {
        const categories = [];
        const enabled = [];
        const timeline = mountTimeline({
            map: fakeMap(),
            layers,
            viewMode: 'normal',
            openLayers: [layer1934Aerial.id],
            activeCategory: null,
            onEnableLayer: (id, options) => enabled.push([id, options]),
            onDisableLayer: () => {},
            onSetActiveCategory: category => categories.push(category),
            onSetActiveYear: () => {},
            onSetViewMode: () => {}
        });
        timeline.setState({ selectedYear: 1934, selectedLayerId: layer1934Aerial.id });
        timeline.handleCategory('plan');
        expect(categories).toEqual(['plan']);
        expect(enabled).toEqual([]);
        expect(timeline.state.selectedYear).toBe(1934);
        expect(timeline.state.selectedLayerId).toBe(layer1934Aerial.id);
        timeline.componentWillUnmount();
    });

    test('changing category switches to an available candidate of the same year', () => {
        const categories = [];
        const enabled = [];
        const timeline = mountTimeline({
            map: fakeMap(),
            layers,
            viewMode: 'normal',
            openLayers: [layer1934.id],
            activeCategory: null,
            onEnableLayer: (id, options) => enabled.push([id, options]),
            onDisableLayer: () => {},
            onSetActiveCategory: category => categories.push(category),
            onSetActiveYear: () => {},
            onSetViewMode: () => {}
        });
        timeline.setState({ selectedYear: 1934, selectedLayerId: layer1934.id });
        timeline.handleCategory('aerialPhoto');
        expect(categories).toEqual(['aerialPhoto']);
        expect(enabled).toEqual([[layer1934Aerial.id, { zoom: false }]]);
        expect(timeline.state.selectedLayerId).toBe(layer1934Aerial.id);
        timeline.componentWillUnmount();
    });
});

describe('Timeline listener cleanup', () => {
    test('removes the map moveend listener and cancels pending frames on unmount', () => {
        const frames = installFakeAnimationFrames();
        const map = fakeMap();
        const timeline = mountTimeline({
            map,
            layers,
            viewMode: 'swipe',
            onEnableLayer: () => {},
            onDisableLayer: () => {},
            onSetCompareLayers: () => {},
            onSetActiveYear: () => {},
            onSetViewMode: () => {}
        });
        const moveListener = Array.from(map.listeners.get('moveend'))[0];
        expect(typeof moveListener).toBe('function');

        timeline.selectYear(groupFor(1940), groupFor(1940).layers[0]);
        expect(frames.active.size).toBe(1);

        timeline.componentWillUnmount();
        expect(map.listeners.get('moveend').size).toBe(0);
        const offCall = map.calls.find(call => call[0] === 'off' && call[1] === 'moveend');
        expect(offCall).toBeTruthy();
        expect(offCall[2]).toBe(moveListener);
        expect(frames.canceled).toHaveLength(1);
        expect(frames.active.size).toBe(0);
    });
});
