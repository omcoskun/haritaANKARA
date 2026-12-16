import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => {
    const maps = [];
    const stacks = [];
    const markers = [];

    class FakeMap {
        constructor(options) {
            this.options = options;
            this.center = options.center;
            this.zoom = options.zoom;
            this.bearing = options.bearing || 0;
            this.pitch = options.pitch || 0;
            this.handlers = new Map();
            this.jumpTo = vi.fn((opts, data) => this.setCamera(opts));
            this.flyTo = vi.fn((opts, data) => this.setCamera(opts));
            this.easeTo = vi.fn((opts, data) => this.setCamera(opts));
            this.fitBounds = vi.fn();
            this.resize = vi.fn();
            this.remove = vi.fn();
            this.canvas = { focus: vi.fn() };
            this.isMoving = vi.fn(() => false);
            this.styleLoaded = true;
            this.touchZoomRotate = { disableRotation: vi.fn() };
            this.keyboard = { disableRotation: vi.fn() };
            maps.push(this);
        }

        setCamera(opts) {
            if (!opts) return;
            if (opts.center !== undefined) this.center = opts.center;
            if (opts.zoom !== undefined) this.zoom = opts.zoom;
            if (opts.bearing !== undefined) this.bearing = opts.bearing;
            if (opts.pitch !== undefined) this.pitch = opts.pitch;
        }

        on(type, fn) {
            const list = this.handlers.get(type) || [];
            list.push({ fn, once: false });
            this.handlers.set(type, list);
            return this;
        }

        once(type, fn) {
            const list = this.handlers.get(type) || [];
            list.push({ fn, once: true });
            this.handlers.set(type, list);
            return this;
        }

        off(type, fn) {
            const list = this.handlers.get(type) || [];
            if (!fn) {
                this.handlers.delete(type);
                return this;
            }
            this.handlers.set(type, list.filter(entry => entry.fn !== fn));
            return this;
        }

        fire(type, event) {
            const list = (this.handlers.get(type) || []).slice();
            this.handlers.set(type, (this.handlers.get(type) || []).filter(entry => !entry.once));
            list.forEach(entry => entry.fn(event));
        }

        getCenter() {
            if (Array.isArray(this.center)) return { lng: this.center[0], lat: this.center[1] };
            return { lng: this.center.lng, lat: this.center.lat };
        }

        getZoom() {
            return this.zoom;
        }

        getBearing() {
            return this.bearing;
        }

        getPitch() {
            return this.pitch;
        }

        project([lng, lat]) {
            return { x: (lng - 32) * 1000, y: (40 - lat) * 1000 };
        }

        unproject([x, y]) {
            return { lng: 32 + x / 1000, lat: 40 - y / 1000 };
        }

        isStyleLoaded() {
            return this.styleLoaded;
        }

        getCanvas() {
            return this.canvas;
        }
    }

    class FakeMarker {
        constructor(options = {}) {
            this.options = options;
            this.on = false;
            this.remove = vi.fn(() => { this.on = false; });
            markers.push(this);
        }

        setLngLat(lngLat) {
            this.lngLat = lngLat;
            return this;
        }

        addTo(map) {
            this.map = map;
            this.on = true;
            return this;
        }
    }

    class FakeYigin {
        constructor(map, options = {}) {
            this.map = map;
            this.options = options;
            this.onStatus = options.onStatus;
            this.status = { loading: false, error: false };
            this.enabled = true;
            this.opacity = 1;
            this.show = vi.fn();
            this.commit = vi.fn();
            this.frame = vi.fn();
            this.retry = vi.fn();
            this.setOpacity = vi.fn();
            this.setEnabled = vi.fn(enabled => { this.enabled = enabled; });
            this.destroy = vi.fn();
            stacks.push(this);
        }
    }

    return { maps, stacks, markers, FakeMap, FakeMarker, FakeYigin };
});

const { maps, stacks, markers } = h;

vi.mock('./maplibre', () => ({
    default: { Map: h.FakeMap, Marker: h.FakeMarker }
}));

vi.mock('./yigin', () => ({
    Yigin: h.FakeYigin,
    sameSheets: (a, b) => {
        const x = a || [];
        const y = b || [];
        return x.length === y.length && x.every((layer, i) => layer && y[i] && layer.id === y[i].id);
    },
    FADE_MS: 260
}));

vi.mock('./kucukResim', () => ({
    prefetchThumbs: vi.fn(),
    loadThumb: vi.fn(() => Promise.resolve()),
    thumbFor: () => null
}));

vi.mock('../services/labelsService', () => ({
    ensureLabels: vi.fn(),
    removeLabels: vi.fn()
}));

import { createHarita } from './harita';
import { metresBetween } from './kamera';
import { ensureLabels, removeLabels } from '../services/labelsService';

const A = { id: 'a', bounds: [33.5, 39.0, 33.6, 39.1] };
const B = { id: 'b', bounds: [33.7, 39.2, 33.8, 39.4] };

const make = (extra = {}) => createHarita({
    container: { clientWidth: 1000, clientHeight: 800 },
    overlayContainer: { hidden: true },
    view: null,
    reducedMotion: false,
    onStatus: vi.fn(),
    onMove: vi.fn(),
    ...extra
});

const loadMain = () => maps[0].fire('load');

const flush = async () => {
    for (let i = 0; i < 6; i += 1) await Promise.resolve();
};

function createFakeElement(tagName, namespaceURI = null) {
    const attributes = new Map();
    const listeners = new Map();
    let className = '';
    const el = {
        tagName,
        namespaceURI,
        hidden: false,
        children: [],
        parentNode: null,
        textContent: '',
        attributes,
        listeners,
        get className() {
            return className;
        },
        set className(value) {
            className = String(value);
            attributes.set('class', className);
        },
        setAttribute(name, value) {
            attributes.set(name, String(value));
            if (name === 'class') className = String(value);
        },
        getAttribute(name) {
            return attributes.has(name) ? attributes.get(name) : null;
        },
        hasAttribute(name) {
            return attributes.has(name);
        },
        removeAttribute(name) {
            attributes.delete(name);
            if (name === 'class') className = '';
        },
        appendChild(child) {
            this.children.push(child);
            child.parentNode = this;
            return child;
        },
        addEventListener(type, handler) {
            const list = listeners.get(type) || [];
            list.push(handler);
            listeners.set(type, list);
        },
        removeEventListener(type, handler) {
            const list = listeners.get(type) || [];
            const next = list.filter(item => item !== handler);
            if (next.length) listeners.set(type, next);
            else listeners.delete(type);
        },
        dispatch(type, extra = {}) {
            const event = {
                type,
                defaultPrevented: false,
                propagationStopped: false,
                preventDefault() { this.defaultPrevented = true; },
                stopPropagation() { this.propagationStopped = true; },
                ...extra
            };
            (listeners.get(type) || []).slice().forEach(handler => handler(event));
            return event;
        }
    };
    return el;
}

function serializeElement(el) {
    const attrs = Array.from(el.attributes, ([name, value]) => ` ${name}="${value}"`).join('');
    const open = `<${el.tagName}${attrs}>`;
    if (!el.children.length) return `${open}${el.textContent ? el.textContent : ''}</${el.tagName}>`;
    const text = el.textContent ? el.textContent : '';
    return `${open}${text}${el.children.map(serializeElement).join('')}</${el.tagName}>`;
}

describe('createHarita', () => {
    beforeEach(() => {
        maps.length = 0;
        stacks.length = 0;
        markers.length = 0;
        vi.clearAllMocks();
        vi.stubGlobal('document', {
            createElement: tagName => createFakeElement(tagName),
            createElementNS: (namespaceURI, tagName) => createFakeElement(tagName, namespaceURI)
        });
    });

    afterEach(() => {
        vi.unstubAllGlobals();
    });

    it('opens the main map at the start view, one zoom out when narrow, or at the link view', () => {
        make();
        expect(maps).toHaveLength(1);
        expect(maps[0].getCenter()).toEqual({ lng: 32.854386, lat: 39.930696 });
        expect(maps[0].getZoom()).toBeCloseTo(12.4);

        maps.length = 0;
        make({ container: { clientWidth: 500, clientHeight: 800 } });
        expect(maps[0].getZoom()).toBeCloseTo(11.4);

        maps.length = 0;
        make({ view: { center: [32.9, 40.0], zoom: 14.5 } });
        expect(maps[0].getCenter()).toEqual({ lng: 32.9, lat: 40.0 });
        expect(maps[0].getZoom()).toBe(14.5);
    });

    it('before load, preview and commit only remember and commit returns false', async () => {
        const h2 = make();
        h2.setOpacity(0.4);
        h2.setLabels(true, [{ name: 'Ankara' }]);
        h2.setInsets({ top: 20 });
        h2.preview([A]);
        expect(h2.commit([B], { camera: 'always' })).toBe(false);
        expect(stacks).toHaveLength(0);
        expect(markers).toHaveLength(0);
        expect(maps[0].fitBounds).not.toHaveBeenCalled();
        expect(ensureLabels).not.toHaveBeenCalled();
        expect(removeLabels).not.toHaveBeenCalled();

        let resolved = false;
        h2.ready.then(() => { resolved = true; });
        await flush();
        expect(resolved).toBe(false);

        loadMain();
        await flush();
        expect(resolved).toBe(true);
        expect(stacks).toHaveLength(1);
        expect(stacks[0].map).toBe(maps[0]);
    });

    it('labels switched on before load appear once the map has loaded', async () => {
        const h2 = make();
        const places = [{ name: 'Ulus' }];
        h2.setLabels(true, places);
        expect(ensureLabels).not.toHaveBeenCalled();
        loadMain();
        await flush();
        expect(ensureLabels).toHaveBeenCalledWith(maps[0], { places });
    });

    it('applies labels when the main style becomes ready after being switched on', async () => {
        const h2 = make();
        loadMain();
        await flush();
        vi.clearAllMocks();
        maps[0].styleLoaded = false;
        const places = [{ name: 'Ulus' }];
        h2.setLabels(true, places);
        expect(ensureLabels).not.toHaveBeenCalled();
        maps[0].styleLoaded = true;
        maps[0].fire('data', {});
        expect(ensureLabels).toHaveBeenCalledWith(maps[0], { places });
    });

    it('does not run a stale enable after labels are switched off before readiness', async () => {
        const h2 = make();
        loadMain();
        await flush();
        vi.clearAllMocks();
        maps[0].styleLoaded = false;
        h2.setLabels(true, [{ name: 'Ulus' }]);
        h2.setLabels(false);
        maps[0].styleLoaded = true;
        maps[0].fire('data', {});
        expect(ensureLabels).not.toHaveBeenCalled();
        expect(removeLabels).toHaveBeenCalledWith(maps[0]);
    });

    it('removes existing labels when disabled while the style is unready', async () => {
        const h2 = make();
        loadMain();
        await flush();
        const places = [{ name: 'Ulus' }];
        h2.setLabels(true, places);
        expect(ensureLabels).toHaveBeenCalledWith(maps[0], { places });
        vi.clearAllMocks();
        maps[0].styleLoaded = false;
        h2.setLabels(false);
        expect(removeLabels).not.toHaveBeenCalled();
        maps[0].styleLoaded = true;
        maps[0].fire('styledata', {});
        expect(removeLabels).toHaveBeenCalledWith(maps[0]);
    });

    it('applies only the latest place list when it changes before readiness', async () => {
        const h2 = make();
        loadMain();
        await flush();
        vi.clearAllMocks();
        maps[0].styleLoaded = false;
        const a = [{ name: 'Ulus' }];
        const b = [{ name: 'Kızılay' }];
        h2.setLabels(true, a);
        h2.setLabels(true, b);
        maps[0].styleLoaded = true;
        maps[0].fire('idle');
        expect(ensureLabels.mock.calls).toEqual([[maps[0], { places: b }]]);
    });

    it('updates a ready map immediately and lets the unready one catch up independently', async () => {
        const h2 = make({ overlayContainer: { hidden: true } });
        loadMain();
        await flush();
        const turning = h2.setCompare(true);
        await flush();
        maps[1].fire('load');
        await flush();
        await turning;
        vi.clearAllMocks();
        const places = [{ name: 'Ulus' }];
        maps[1].styleLoaded = false;
        h2.setLabels(true, places);
        expect(ensureLabels.mock.calls).toEqual([[maps[0], { places }]]);
        maps[1].styleLoaded = true;
        maps[1].fire('data', {});
        expect(ensureLabels.mock.calls).toEqual([[maps[0], { places }], [maps[1], { places }]]);
    });

    it('does not apply stale labels to the hidden overlay after comparison closes', async () => {
        const h2 = make({ overlayContainer: { hidden: true } });
        loadMain();
        await flush();
        const turning = h2.setCompare(true);
        await flush();
        maps[1].fire('load');
        await flush();
        await turning;
        vi.clearAllMocks();
        maps[1].styleLoaded = false;
        h2.setLabels(true, [{ name: 'Ulus' }]);
        await h2.setCompare(false);
        expect(ensureLabels.mock.calls.every(([target]) => target !== maps[1])).toBe(true);
        maps[1].styleLoaded = true;
        maps[1].fire('idle');
        expect(ensureLabels.mock.calls.every(([target]) => target !== maps[1])).toBe(true);
        expect(removeLabels).toHaveBeenCalledWith(maps[1]);
    });

    it('does not rebuild labels on repeated readiness events', async () => {
        const h2 = make();
        loadMain();
        await flush();
        vi.clearAllMocks();
        maps[0].styleLoaded = false;
        const places = [{ name: 'Ulus' }];
        h2.setLabels(true, places);
        maps[0].styleLoaded = true;
        maps[0].fire('data', {});
        maps[0].fire('data', {});
        maps[0].fire('styledata', {});
        maps[0].fire('idle');
        expect(ensureLabels).toHaveBeenCalledTimes(1);
        expect(ensureLabels).toHaveBeenCalledWith(maps[0], { places });
    });

    it('detaches pending label listeners on destroy and ignores later events', async () => {
        const h2 = make({ overlayContainer: { hidden: true } });
        loadMain();
        await flush();
        const turning = h2.setCompare(true);
        await flush();
        maps[1].fire('load');
        await flush();
        await turning;
        vi.clearAllMocks();
        maps[0].styleLoaded = false;
        maps[1].styleLoaded = false;
        h2.setLabels(true, [{ name: 'Ulus' }]);
        const events = ['data', 'styledata', 'idle'];
        const pending = events.reduce((total, type) => total
            + (maps[0].handlers.get(type) || []).length
            + (maps[1].handlers.get(type) || []).length, 0);
        expect(pending).toBeGreaterThan(0);
        h2.destroy();
        events.forEach(type => {
            expect(maps[0].handlers.get(type) || []).toHaveLength(0);
            expect(maps[1].handlers.get(type) || []).toHaveLength(0);
        });
        vi.clearAllMocks();
        maps[0].styleLoaded = true;
        maps[1].styleLoaded = true;
        events.forEach(type => {
            maps[0].fire(type);
            maps[1].fire(type);
        });
        expect(ensureLabels).not.toHaveBeenCalled();
        expect(removeLabels).not.toHaveBeenCalled();
    });

    it('passes label group preferences to both maps', async () => {
        const h2 = make({ overlayContainer: { hidden: true } });
        loadMain();
        await flush();
        const turning = h2.setCompare(true);
        await flush();
        maps[1].fire('load');
        await flush();
        await turning;
        vi.clearAllMocks();
        const places = [{ name: 'Ulus' }];
        const toggles = { ilce: false, semt: true, street: true, yapi: true };
        h2.setLabels(true, places, toggles);
        expect(ensureLabels.mock.calls).toEqual([
            [maps[0], { places, toggles }],
            [maps[1], { places, toggles }]
        ]);
        ensureLabels.mockClear();
        const next = { ...toggles, street: false };
        h2.setLabels(true, places, next);
        expect(ensureLabels.mock.calls).toEqual([
            [maps[0], { places, toggles: next }],
            [maps[1], { places, toggles: next }]
        ]);
    });

    it('applies the latest label groups when a style becomes ready', async () => {
        const h2 = make();
        loadMain();
        await flush();
        vi.clearAllMocks();
        maps[0].styleLoaded = false;
        const places = [{ name: 'Ulus' }];
        const first = { ilce: false, semt: true, street: true, yapi: true };
        const second = { ilce: true, semt: true, street: false, yapi: true };
        h2.setLabels(true, places, first);
        h2.setLabels(true, places, second);
        expect(ensureLabels).not.toHaveBeenCalled();
        maps[0].styleLoaded = true;
        maps[0].fire('data', {});
        expect(ensureLabels.mock.calls).toEqual([[maps[0], { places, toggles: second }]]);
    });

    it('keeps the latest groups for an overlay that is not ready yet', async () => {
        const h2 = make({ overlayContainer: { hidden: true } });
        loadMain();
        await flush();
        const turning = h2.setCompare(true);
        await flush();
        maps[1].fire('load');
        await flush();
        await turning;
        vi.clearAllMocks();
        const places = [{ name: 'Ulus' }];
        const first = { ilce: false, semt: true, street: true, yapi: true };
        const second = { ilce: false, semt: false, street: true, yapi: true };
        maps[1].styleLoaded = false;
        h2.setLabels(true, places, first);
        expect(ensureLabels.mock.calls).toEqual([[maps[0], { places, toggles: first }]]);
        h2.setLabels(true, places, second);
        expect(ensureLabels.mock.calls).toEqual([
            [maps[0], { places, toggles: first }],
            [maps[0], { places, toggles: second }]
        ]);
        maps[1].styleLoaded = true;
        maps[1].fire('data', {});
        expect(ensureLabels).toHaveBeenCalledWith(maps[1], { places, toggles: second });
    });

    it('applies retained label groups when the overlay is created later', async () => {
        const h2 = make({ overlayContainer: { hidden: true } });
        loadMain();
        await flush();
        const places = [{ name: 'Ulus' }];
        const toggles = { ilce: true, semt: false, street: false, yapi: true };
        h2.setLabels(true, places, toggles);
        expect(ensureLabels).toHaveBeenCalledWith(maps[0], { places, toggles });
        vi.clearAllMocks();
        const turning = h2.setCompare(true);
        await flush();
        maps[1].fire('load');
        await flush();
        await turning;
        expect(ensureLabels).toHaveBeenCalledWith(maps[1], { places, toggles });
    });

    it('removes labels from both maps when off and keeps groups for the next enable', async () => {
        const h2 = make({ overlayContainer: { hidden: true } });
        loadMain();
        await flush();
        const turning = h2.setCompare(true);
        await flush();
        maps[1].fire('load');
        await flush();
        await turning;
        const places = [{ name: 'Ulus' }];
        const toggles = { ilce: false, semt: true, street: false, yapi: true };
        h2.setLabels(true, places, toggles);
        vi.clearAllMocks();
        h2.setLabels(false);
        expect(ensureLabels).not.toHaveBeenCalled();
        expect(removeLabels.mock.calls).toEqual([[maps[0]], [maps[1]]]);
        vi.clearAllMocks();
        h2.setLabels(true, places);
        expect(ensureLabels.mock.calls).toEqual([
            [maps[0], { places, toggles }],
            [maps[1], { places, toggles }]
        ]);
    });

    describe('rings', () => {
        const rings = () => markers.filter(m => m.on && m.options.element && m.options.element.className === 'isaret-halka');
        // FakeMap.project: 1/1000 degree is one pixel.
        const tiny = (id, lng) => ({ id, bounds: [lng, 39.9, lng + 0.01, 39.91] });
        const x = tiny('x', 32.1);
        const y = tiny('y', 32.5);
        const started = async () => {
            const h2 = make();
            loadMain();
            await flush();
            return h2;
        };

        it('mark sheets smaller than 44 px; rings closer than 44 px merge', async () => {
            const h2 = await started();
            h2.commit([x, y], { camera: 'never' });
            expect(rings()).toHaveLength(2);
            h2.commit([x, tiny('y', 32.12)], { camera: 'never' });
            expect(rings()).toHaveLength(1);
            h2.commit([x], { camera: 'never' });
            expect(rings()).toHaveLength(1);
            h2.commit([{ id: 'big', bounds: [32.1, 39.8, 32.3, 39.9] }], { camera: 'never' });
            expect(rings()).toHaveLength(0);
        });

        it('never show while the ruler is dragged', async () => {
            const h2 = await started();
            h2.commit([x, y], { camera: 'never' });
            h2.preview([x]);
            expect(rings()).toHaveLength(0);
            h2.commit([x], { camera: 'never', rest: false });
            expect(rings()).toHaveLength(0);
            maps[0].fire('move');
            maps[0].fire('moveend', {});
            expect(rings()).toHaveLength(0);
            h2.commit([x], { camera: 'never' });
            expect(rings()).toHaveLength(1);
        });

        it('wait for the end of our own camera move', async () => {
            const h2 = await started();
            maps[0].isMoving.mockReturnValue(true);
            h2.commit([x], { camera: 'always' });
            maps[0].fire('move');
            expect(rings()).toHaveLength(0);
            maps[0].fire('moveend', { pafta: true });
            expect(rings()).toHaveLength(1);
        });

        it('go away when a new preview starts before that move ends', async () => {
            const h2 = await started();
            maps[0].isMoving.mockReturnValue(true);
            h2.commit([x], { camera: 'always' });
            h2.preview([y]);
            maps[0].fire('moveend', { pafta: true });
            expect(rings()).toHaveLength(0);
        });

        it('are buttons that bring the map to their sheets', async () => {
            const h2 = await started();
            const beside = tiny('z', 32.12);
            h2.commit([x, beside, y], { camera: 'never' });
            const [shared, single] = rings().map(ring => ring.options.element);
            expect(shared.tagName).toBe('button');
            expect(shared.getAttribute('type')).toBe('button');
            expect(shared.getAttribute('aria-label')).toBe('2 görüntüye yaklaş');
            expect(single.getAttribute('aria-label')).toBe('Görüntüye yaklaş');
            expect(maps[0].fitBounds).not.toHaveBeenCalled();

            single.dispatch('click');
            expect(maps[0].canvas.focus).toHaveBeenCalledWith({ preventScroll: true });
            expect(maps[0].fitBounds).toHaveBeenLastCalledWith(
                [[32.5, 39.9], [32.51, 39.91]], expect.objectContaining({ essential: true }), { pafta: true }
            );
            shared.dispatch('click');
            expect(maps[0].fitBounds).toHaveBeenLastCalledWith(
                [[32.1, 39.9], [beside.bounds[2], 39.91]], expect.objectContaining({ essential: true }), { pafta: true }
            );
            // The map under the ring neither drags nor zooms with the press.
            ['pointerdown', 'mousedown', 'touchstart', 'dblclick'].forEach(type => {
                expect(single.dispatch(type).propagationStopped).toBe(true);
            });
        });

        it('hides rings while hidden and restores them from saved data', async () => {
            const h2 = await started();
            h2.commit([x, y], { camera: 'never' });
            expect(rings()).toHaveLength(2);
            h2.setOpacity(0);
            expect(rings()).toHaveLength(0);
            maps[0].fire('move');
            maps[0].fire('moveend', {});
            expect(rings()).toHaveLength(0);
            h2.setOpacity({ x: 0.8, y: 0.6 });
            expect(rings()).toHaveLength(2);
        });

        it('keeps delayed rings hidden across the camera move and shows them after restore', async () => {
            const h2 = await started();
            maps[0].isMoving.mockReturnValue(true);
            h2.commit([x], { camera: 'always' });
            expect(rings()).toHaveLength(0);
            h2.setOpacity(0);
            maps[0].fire('moveend', { pafta: true });
            expect(rings()).toHaveLength(0);
            h2.setOpacity({ x: 0.5 });
            expect(rings()).toHaveLength(1);
        });

        it('hides and restores tiny-sheet rings in comparison too', async () => {
            const h2 = await started();
            const turning = h2.setCompare(true);
            await flush();
            maps[1].fire('load');
            await flush();
            await turning;
            h2.commit([x], { camera: 'never' });
            expect(rings()).toHaveLength(1);
            h2.setOpacity(0);
            expect(rings()).toHaveLength(0);
            h2.setOpacity({ x: 0.7 });
            expect(rings()).toHaveLength(1);
        });
    });

    it('says how far the sheets reach across the map', () => {
        const at = (west, east) => ({ bounds: [west, 39.5, east, 39.6] });
        const h2 = make(); // 1000 px wide, 1/1000 degree is one pixel
        expect(h2.span([at(32.2, 32.4)]).map(Math.round)).toEqual([20, 40]);
        expect(h2.span([at(32.2, 32.4), at(32.6, 32.7)]).map(Math.round)).toEqual([20, 70]);
        expect(h2.span([at(31.5, 34)])).toEqual([0, 100]);
        expect(h2.span([at(33.5, 34)])).toEqual([100, 100]);
        expect(h2.span([])).toEqual([0, 100]);
        expect(h2.span([{ bounds: null }])).toEqual([0, 100]);
    });

    it('commit with auto fits the union of all sheets, and never does not fit', async () => {
        const h2 = make();
        loadMain();
        await flush();

        expect(h2.commit([A, B], { camera: 'auto' })).toBe(true);
        expect(maps[0].fitBounds).toHaveBeenCalledWith(
            [[33.5, 39.0], [33.8, 39.4]],
            expect.objectContaining({ maxZoom: 17.5, duration: 900, essential: true }),
            { pafta: true }
        );

        maps[0].fitBounds.mockClear();
        expect(h2.commit([A], { camera: 'never' })).toBe(false);
        expect(maps[0].fitBounds).not.toHaveBeenCalled();
    });

    it('fits without a duration when motion is reduced', async () => {
        const h2 = make({ reducedMotion: true });
        loadMain();
        await flush();

        expect(h2.commit([A], { camera: 'auto' })).toBe(true);
        expect(maps[0].fitBounds).toHaveBeenCalledWith(
            [[33.5, 39.0], [33.6, 39.1]],
            expect.objectContaining({ duration: 0 }),
            { pafta: true }
        );
    });

    it('marks programmatic moves with event data instead of a sticky flag', () => {
        const onMove = vi.fn();
        const h2 = make({ onMove });
        loadMain();

        maps[0].fire('moveend', { pafta: true });
        expect(onMove).toHaveBeenLastCalledWith({ programmatic: true });

        maps[0].fire('moveend', {});
        expect(onMove).toHaveBeenLastCalledWith({ programmatic: false });

        h2.fit([A]);
        expect(maps[0].fitBounds).toHaveBeenLastCalledWith(
            [[33.5, 39.0], [33.6, 39.1]],
            expect.anything(),
            { pafta: true }
        );
        maps[0].fire('moveend', {});
        expect(onMove).toHaveBeenLastCalledWith({ programmatic: false });

        h2.go([32.9, 39.9], 14);
        expect(maps[0].flyTo).toHaveBeenCalledWith(
            expect.objectContaining({ center: [32.9, 39.9], zoom: 14 }),
            { pafta: true }
        );
        maps[0].fire('moveend', {});
        expect(onMove).toHaveBeenLastCalledWith({ programmatic: false });

        h2.zoomBy(1);
        expect(maps[0].easeTo).toHaveBeenCalledWith(expect.objectContaining({ zoom: 15, duration: 260 }));
    });

    it('tells a new size of the resting map apart from a move by hand', () => {
        const onMove = vi.fn();
        make({ onMove });
        loadMain();

        maps[0].isMoving = () => false;
        maps[0].fire('resize');
        maps[0].fire('moveend', {});
        expect(onMove).toHaveBeenLastCalledWith({ programmatic: false, resized: true });
        maps[0].fire('moveend', {});
        expect(onMove).toHaveBeenLastCalledWith({ programmatic: false });

        // During a move the resize has no moveend of its own: the next one is the visitor's.
        maps[0].isMoving = () => true;
        maps[0].fire('resize');
        maps[0].fire('moveend', {});
        expect(onMove).toHaveBeenLastCalledWith({ programmatic: false });
    });

    it('a move the camera replaces ends inside the new call and still counts as programmatic', () => {
        const onMove = vi.fn();
        const h2 = make({ onMove });
        loadMain();

        // MapLibre ends an interrupted drag from inside fitBounds/flyTo, without event data.
        maps[0].fitBounds.mockImplementationOnce(() => maps[0].fire('moveend', { originalEvent: {} }));
        h2.fit([A]);
        expect(onMove).toHaveBeenLastCalledWith({ programmatic: true });

        maps[0].flyTo.mockImplementationOnce(() => maps[0].fire('moveend', { originalEvent: {} }));
        h2.go([32.9, 39.9], 14);
        expect(onMove).toHaveBeenLastCalledWith({ programmatic: true });

        maps[0].fire('moveend', {});
        expect(onMove).toHaveBeenLastCalledWith({ programmatic: false });
    });

    describe('home', () => {
        const START_CENTER = { lng: 32.854386, lat: 39.930696 };

        it('returns from a linked view to the responsive, north-up opening view', async () => {
            const container = { clientWidth: 1000, clientHeight: 800 };
            const h2 = make({
                container,
                view: { center: [32.9, 40], zoom: 14.5, bearing: 30, pitch: 25 }
            });
            loadMain();
            await flush();
            h2.home();
            const [options, data] = maps[0].flyTo.mock.calls[maps[0].flyTo.mock.calls.length - 1];
            expect(options.center).toEqual([32.854386, 39.930696]);
            expect(options.zoom).toBeCloseTo(12.4);
            expect(options.bearing).toBe(0);
            expect(options.pitch).toBe(0);
            expect(options.duration).toBe(1100);
            expect(options.essential).toBe(true);
            expect(data).toEqual({ pafta: true });
            expect(maps[0].getCenter()).toEqual(START_CENTER);
            expect(maps[0].getZoom()).toBeCloseTo(12.4);
            expect(maps[0].getBearing()).toBe(0);
            expect(maps[0].getPitch()).toBe(0);

            container.clientWidth = 500;
            maps[0].flyTo.mockClear();
            h2.home();
            const [narrow, narrowData] = maps[0].flyTo.mock.calls[maps[0].flyTo.mock.calls.length - 1];
            expect(narrow.center).toEqual([32.854386, 39.930696]);
            expect(narrow.zoom).toBeCloseTo(11.4);
            expect(narrow.bearing).toBe(0);
            expect(narrow.pitch).toBe(0);
            expect(narrowData).toEqual({ pafta: true });
            expect(maps[0].getCenter()).toEqual(START_CENTER);
            expect(maps[0].getZoom()).toBeCloseTo(11.4);
            expect(maps[0].getBearing()).toBe(0);
            expect(maps[0].getPitch()).toBe(0);
        });

        it('jumps home at once across 640px when motion is reduced', async () => {
            const container = { clientWidth: 500, clientHeight: 800 };
            const h2 = make({
                container,
                reducedMotion: true,
                view: { center: [32.9, 40], zoom: 14.5, bearing: 120, pitch: 40 }
            });
            loadMain();
            await flush();
            container.clientWidth = 1000;
            h2.home();
            const [options, data] = maps[0].jumpTo.mock.calls[maps[0].jumpTo.mock.calls.length - 1];
            expect(options.center).toEqual([32.854386, 39.930696]);
            expect(options.zoom).toBeCloseTo(12.4);
            expect(options.bearing).toBe(0);
            expect(options.pitch).toBe(0);
            expect(data).toEqual({ pafta: true });
            expect(maps[0].flyTo).not.toHaveBeenCalled();
            expect(maps[0].getCenter()).toEqual(START_CENTER);
            expect(maps[0].getZoom()).toBeCloseTo(12.4);
            expect(maps[0].getBearing()).toBe(0);
            expect(maps[0].getPitch()).toBe(0);
        });

        it('marks a move that ends inside home as programmatic', async () => {
            const onMove = vi.fn();
            const h2 = make({ onMove });
            loadMain();
            await flush();
            maps[0].flyTo.mockImplementationOnce(() => maps[0].fire('moveend', { originalEvent: {} }));
            h2.home();
            expect(onMove).toHaveBeenLastCalledWith({ programmatic: true });
        });
    });

    it('setCompare(true) before load waits for the main and overlay loads', async () => {
        const overlayContainer = { hidden: true };
        const h2 = make({ overlayContainer });
        const turning = h2.setCompare(true);
        await flush();
        expect(maps).toHaveLength(1);
        expect(overlayContainer.hidden).toBe(true);
        expect(stacks).toHaveLength(0);

        loadMain();
        await flush();
        expect(maps).toHaveLength(2);
        expect(stacks).toHaveLength(1);
        expect(overlayContainer.hidden).toBe(true);
        expect(stacks[0].setEnabled).not.toHaveBeenCalled();

        maps[1].fire('load');
        await flush();
        await turning;
        expect(overlayContainer.hidden).toBe(false);
        expect(stacks).toHaveLength(2);
        expect(stacks[1].setEnabled).toHaveBeenLastCalledWith(true);
        expect(stacks[1].enabled).toBe(true);
        expect(stacks[0].setEnabled).toHaveBeenLastCalledWith(false);
        expect(stacks[0].enabled).toBe(false);
        // The overlay was made in a hidden container (0 x 0): it takes its size the moment it is shown,
        // as the prototype does, before it is moved into place.
        expect(maps[1].resize).toHaveBeenCalledTimes(1);
        expect(maps[1].resize.mock.invocationCallOrder[0]).toBeLessThan(maps[1].jumpTo.mock.invocationCallOrder.slice(-1)[0]);
        expect(maps[0].resize).not.toHaveBeenCalled();
    });

    it('a later setCompare(true) then setCompare(false) stays off', async () => {
        const overlayContainer = { hidden: true };
        const h2 = make({ overlayContainer });
        const on = h2.setCompare(true);
        const off = h2.setCompare(false);
        await flush();
        loadMain();
        await flush();
        expect(maps).toHaveLength(2);
        maps[1].fire('load');
        await flush();
        await Promise.all([on, off]);
        expect(overlayContainer.hidden).toBe(true);
        expect(stacks[0].setEnabled).not.toHaveBeenCalledWith(false);
    });

    it('a later setCompare(true) after setCompare(false) ends on', async () => {
        const overlayContainer = { hidden: true };
        const h2 = make({ overlayContainer });
        const off = h2.setCompare(false);
        const on = h2.setCompare(true);
        await flush();
        loadMain();
        await flush();
        maps[1].fire('load');
        await flush();
        await Promise.all([off, on]);
        expect(overlayContainer.hidden).toBe(false);
        expect(stacks[0].enabled).toBe(false);
        expect(stacks[1].enabled).toBe(true);
    });

    it('setCompare(true) twice creates only one overlay', async () => {
        const overlayContainer = { hidden: true };
        const h2 = make({ overlayContainer });
        const first = h2.setCompare(true);
        const second = h2.setCompare(true);
        await flush();
        loadMain();
        await flush();
        expect(maps).toHaveLength(2);
        maps[1].fire('load');
        await flush();
        await Promise.all([first, second]);
        expect(maps).toHaveLength(2);
        expect(overlayContainer.hidden).toBe(false);
        expect(stacks[0].enabled).toBe(false);
        expect(stacks[1].enabled).toBe(true);
    });

    it('stops synchronizing the hidden overlay camera while comparison is closed', async () => {
        const overlayContainer = { hidden: true };
        const h2 = make({ overlayContainer });
        loadMain();
        await flush();
        const turning = h2.setCompare(true);
        await flush();
        maps[1].fire('load');
        await flush();
        await turning;
        const overlay = maps[1];

        await h2.setCompare(false);
        overlay.jumpTo.mockClear();
        for (let i = 0; i < 60; i += 1) maps[0].fire('move');
        expect(overlay.jumpTo).not.toHaveBeenCalled();

        maps[0].setCamera({ center: { lng: 33.5, lat: 40.5 }, zoom: 15, bearing: 30, pitch: 20 });
        overlay.resize.mockClear();
        await h2.setCompare(true);
        expect(overlay.resize).toHaveBeenCalledTimes(1);
        // The divider's map turns and tilts with the main one.
        expect(overlay.jumpTo).toHaveBeenLastCalledWith({ center: { lng: 33.5, lat: 40.5 }, zoom: 15, bearing: 30, pitch: 20 });

        overlay.jumpTo.mockClear();
        maps[0].setCamera({ center: { lng: 34, lat: 41 }, zoom: 16, bearing: -45, pitch: 50 });
        maps[0].fire('move');
        expect(overlay.jumpTo).toHaveBeenCalledWith({ center: { lng: 34, lat: 41 }, zoom: 16, bearing: -45, pitch: 50 });
    });

    describe('turn and tilt', () => {
        it('lets the map turn and lean back, but opens flat and north-up', () => {
            make();
            const options = maps[0].options;
            expect(options.bearing).toBe(0);
            expect(options.pitch).toBe(0);
            expect(options.maxPitch).toBe(60);
            expect(options.dragRotate).not.toBe(false);
            expect(options.touchPitch).not.toBe(false);
            expect(options.pitchWithRotate).not.toBe(false);
            expect(maps[0].touchZoomRotate.disableRotation).not.toHaveBeenCalled();
            expect(maps[0].keyboard.disableRotation).not.toHaveBeenCalled();
        });

        it('opens a link at its own turn and tilt, held to the limits', () => {
            make({ view: { center: [32.9, 40], zoom: 14, bearing: 370, pitch: 80 } });
            expect(maps[0].options.bearing).toBe(10);
            expect(maps[0].options.pitch).toBe(60);
        });

        it('reports the turn and tilt with the view', () => {
            const h2 = make();
            maps[0].setCamera({ center: { lng: 32.9, lat: 40 }, zoom: 13, bearing: -190, pitch: 33 });
            expect(h2.view()).toEqual({ center: [32.9, 40], zoom: 13, bearing: 170, pitch: 33 });
        });

        it('levels the map north-up and flat, at once when motion is reduced', () => {
            const h2 = make();
            maps[0].setCamera({ bearing: 40, pitch: 30 });
            h2.level();
            expect(maps[0].easeTo).toHaveBeenLastCalledWith(expect.objectContaining({ bearing: 0, pitch: 0, essential: true }));
            expect(maps[0].easeTo.mock.calls[0][0]).not.toHaveProperty('center');
            expect(maps[0].easeTo.mock.calls[0][0]).not.toHaveProperty('zoom');

            const still = make({ reducedMotion: true });
            maps[1].setCamera({ bearing: 40, pitch: 30 });
            still.level();
            expect(maps[1].jumpTo).toHaveBeenLastCalledWith({ bearing: 0, pitch: 0 });
        });

        it('keeps the turn and tilt when it frames sheets', async () => {
            const h2 = make();
            loadMain();
            await flush();
            maps[0].setCamera({ bearing: 25, pitch: 40 });
            h2.commit([{ id: 'a', bounds: [32.8, 39.9, 32.9, 40] }], { camera: 'always' });
            expect(maps[0].fitBounds).toHaveBeenCalled();
            const options = maps[0].fitBounds.mock.calls[maps[0].fitBounds.mock.calls.length - 1][1];
            expect(options.bearing).toBe(25);
            expect(options.pitch).toBe(40);
        });
    });

    it('forwards status only from the stack that holds the sheets', async () => {
        const onStatus = vi.fn();
        const h2 = make({ onStatus });
        loadMain();
        await flush();
        stacks[0].onStatus({ loading: true, error: false });
        expect(onStatus).toHaveBeenLastCalledWith({ loading: true, error: false });

        const turning = h2.setCompare(true);
        await flush();
        maps[1].fire('load');
        await flush();
        await turning;

        onStatus.mockClear();
        stacks[1].onStatus({ loading: true, error: false });
        expect(onStatus).toHaveBeenLastCalledWith({ loading: true, error: false });
        onStatus.mockClear();
        stacks[0].onStatus({ loading: false, error: true });
        expect(onStatus).not.toHaveBeenCalled();

        await h2.setCompare(false);
        onStatus.mockClear();
        stacks[0].onStatus({ loading: false, error: true });
        expect(onStatus).toHaveBeenLastCalledWith({ loading: false, error: true });
        onStatus.mockClear();
        stacks[1].onStatus({ loading: true, error: false });
        expect(onStatus).not.toHaveBeenCalled();
    });

    it('setOpacity reaches every existing stack before and after compare', async () => {
        const h2 = make();
        loadMain();
        await flush();
        h2.setOpacity(0.4);
        expect(stacks[0].setOpacity).toHaveBeenLastCalledWith(0.4);
        expect(stacks).toHaveLength(1);

        const turning = h2.setCompare(true);
        await flush();
        maps[1].fire('load');
        await flush();
        await turning;
        expect(stacks).toHaveLength(2);
        expect(stacks[1].opacity).toBe(0.4);

        h2.setOpacity(0.7);
        expect(stacks[0].setOpacity).toHaveBeenLastCalledWith(0.7);
        expect(stacks[1].setOpacity).toHaveBeenLastCalledWith(0.7);
    });

    it('hides both stacks and restores them when the overlay becomes ready later', async () => {
        const overlayContainer = { hidden: true };
        const h2 = make({ overlayContainer });
        loadMain();
        await flush();
        const values = { a: 0.4, b: 0.8 };
        h2.setOpacity(values);
        h2.setOpacity(0);
        expect(stacks[0].setOpacity).toHaveBeenLastCalledWith(0);
        expect(stacks[0].opacity).toBe(0);

        const turning = h2.setCompare(true);
        await flush();
        maps[1].fire('load');
        await flush();
        await turning;
        expect(stacks).toHaveLength(2);
        expect(stacks[1].setOpacity).toHaveBeenLastCalledWith(0);
        expect(stacks[1].opacity).toBe(0);
        expect(stacks[0].opacity).toBe(0);

        h2.setOpacity(values);
        expect(stacks[0].setOpacity).toHaveBeenLastCalledWith(values);
        expect(stacks[1].setOpacity).toHaveBeenLastCalledWith(values);
        expect(stacks[0].opacity).toEqual(values);
        expect(stacks[1].opacity).toEqual(values);
    });

    it('keeps hiding from before load through the delayed overlay and restores both stacks', async () => {
        const overlayContainer = { hidden: true };
        const h2 = make({ overlayContainer });
        h2.setOpacity(0);
        const turning = h2.setCompare(true);
        await flush();
        loadMain();
        await flush();
        expect(stacks).toHaveLength(1);
        expect(stacks[0].setOpacity).toHaveBeenLastCalledWith(0);
        expect(stacks[0].opacity).toBe(0);
        maps[1].fire('load');
        await flush();
        await turning;
        expect(stacks).toHaveLength(2);
        expect(stacks[1].setOpacity).toHaveBeenLastCalledWith(0);
        expect(stacks[1].opacity).toBe(0);
        const values = { a: 0.5 };
        h2.setOpacity(values);
        expect(stacks[0].setOpacity).toHaveBeenLastCalledWith(values);
        expect(stacks[1].setOpacity).toHaveBeenLastCalledWith(values);
        expect(stacks[0].opacity).toEqual(values);
        expect(stacks[1].opacity).toEqual(values);
    });

    it('preview draws every layer but frames only the focus', async () => {
        const rings = () => markers.filter(m => m.on && m.options.element && m.options.element.className === 'isaret-halka');
        const tiny = (id, lng) => ({ id, bounds: [lng, 39.9, lng + 0.01, 39.91] });
        const h2 = make();
        loadMain();
        await flush();
        const x = tiny('x', 32.1);
        const y = tiny('y', 32.5);
        h2.preview([x, y], { odak: [x] });
        expect(stacks[0].show).toHaveBeenLastCalledWith([x, y]);
        expect(stacks[0].frame).toHaveBeenLastCalledWith([x], { hold: true });
        expect(rings()).toHaveLength(0);
    });

    it('commit draws and rings every layer, and frames and fits only the focus', async () => {
        const rings = () => markers.filter(m => m.on && m.options.element && m.options.element.className === 'isaret-halka');
        const tiny = (id, lng) => ({ id, bounds: [lng, 39.9, lng + 0.01, 39.91] });
        const inside = { id: 'inside', bounds: [32.0, 39.2, 32.5, 39.7] };
        const far = { id: 'far', bounds: [34, 39, 36, 40] };
        const h2 = make();
        loadMain();
        await flush();
        const stack = stacks[0];
        expect(h2.commit([inside, far], { camera: 'auto', odak: [inside] })).toBe(false);
        expect(maps[0].fitBounds).not.toHaveBeenCalled();
        expect(stack.show).toHaveBeenLastCalledWith([inside, far]);
        expect(stack.frame).toHaveBeenLastCalledWith([inside]);
        expect(stack.commit).toHaveBeenLastCalledWith([inside, far]);
        expect(rings()).toHaveLength(0);
        maps[0].fitBounds.mockClear();
        expect(h2.commit([inside, far], { camera: 'always', odak: [inside] })).toBe(true);
        expect(maps[0].fitBounds).toHaveBeenCalledWith(
            [[32.0, 39.2], [32.5, 39.7]],
            expect.objectContaining({ maxZoom: 17.5 }),
            { pafta: true }
        );
        const x = tiny('x', 32.1);
        const y = tiny('y', 32.5);
        h2.commit([x, y], { camera: 'never', odak: [x] });
        expect(stack.frame).toHaveBeenLastCalledWith([x]);
        expect(rings()).toHaveLength(2);
    });

    it('keeps per-sheet opacities on both stacks when comparison is switched on', async () => {
        const overlayContainer = { hidden: true };
        const h2 = make({ overlayContainer });
        loadMain();
        await flush();
        const values = { a: 0.4, b: 0.8 };
        h2.setOpacity(values);
        expect(stacks[0].setOpacity).toHaveBeenLastCalledWith(values);
        const turning = h2.setCompare(true);
        await flush();
        maps[1].fire('load');
        await flush();
        await turning;
        expect(stacks).toHaveLength(2);
        expect(stacks[0].opacity).toEqual(values);
        expect(stacks[1].opacity).toEqual(values);
        expect(stacks[0].setOpacity).toHaveBeenLastCalledWith(values);
        expect(stacks[1].setOpacity).toHaveBeenLastCalledWith(values);
        const next = { a: 0.5, b: 0.7 };
        h2.setOpacity(next);
        expect(stacks[0].setOpacity).toHaveBeenLastCalledWith(next);
        expect(stacks[1].setOpacity).toHaveBeenLastCalledWith(next);
    });

    it('reports an empty failedIds list when nothing is on the map', async () => {
        const onStatus = vi.fn();
        const overlayContainer = { hidden: true };
        const h2 = make({ onStatus, overlayContainer });
        loadMain();
        await flush();
        h2.commit([]);
        expect(onStatus).toHaveBeenLastCalledWith({ loading: false, error: false, failed: 0, failedIds: [] });
        onStatus.mockClear();
        const turning = h2.setCompare(true);
        await flush();
        maps[1].fire('load');
        await flush();
        await turning;
        expect(onStatus).toHaveBeenLastCalledWith({ loading: false, error: false, failed: 0, failedIds: [] });
    });

    it('destroy removes maps and markers, makes every action a no-op, and is idempotent', async () => {
        const h2 = make();
        loadMain();
        await flush();

        h2.setPin({ name: 'Ankara', center: [32.85, 39.93] });
        h2.setMe([32.85, 39.93]);
        h2.commit([{ id: 'small', bounds: [33.5, 39.0, 33.51, 39.01] }]); // 10 px: gets a ring
        expect(markers).toHaveLength(3);

        const turning = h2.setCompare(true);
        await flush();
        const overlayMap = maps[1];
        const stackCount = stacks.length;

        h2.destroy();
        expect(maps[0].remove).toHaveBeenCalledTimes(1);
        expect(overlayMap.remove).toHaveBeenCalledTimes(1);
        expect(markers.every(marker => marker.remove.mock.calls.length === 1)).toBe(true);

        overlayMap.fire('load');
        await flush();
        await turning;
        expect(stacks).toHaveLength(stackCount);

        const cameraMocks = maps.flatMap(map => [map.fitBounds, map.flyTo, map.easeTo, map.jumpTo]);
        const callsBefore = cameraMocks.map(mock => mock.mock.calls.length);

        h2.preview([B]);
        expect(h2.commit([B], { camera: 'auto' })).toBe(false);
        h2.go([32.9, 39.9], 14);
        h2.home();
        h2.zoomBy(1);
        h2.fit([B]);
        h2.setOpacity(0.5);
        h2.setLabels(true, []);
        h2.setInsets({ top: 1 });
        h2.setPin(null);
        h2.setMe(null);
        h2.retry();
        h2.onceIdle(() => {});
        h2.prefetch([]);
        expect(h2.view()).toBeUndefined();
        expect(h2.viewBounds()).toBeUndefined();
        expect(h2.coverage([B])).toBeUndefined();
        expect(h2.isInsideCity([32.85, 39.93])).toBe(false);
        await h2.setCompare(false);
        expect(cameraMocks.map(mock => mock.mock.calls.length)).toEqual(callsBefore);
        expect(stacks).toHaveLength(stackCount);

        expect(() => h2.destroy()).not.toThrow();
        expect(maps[0].remove).toHaveBeenCalledTimes(1);
        expect(overlayMap.remove).toHaveBeenCalledTimes(1);
    });

    it('builds the removable pin with the exact structure, attributes and literal name', async () => {
        const h2 = make();
        loadMain();
        await flush();
        h2.setPin({ name: 'A < B', center: [32.85, 39.93] });
        const pin = markers.find(marker => marker.options.element && marker.options.element.className === 'isaret-yer');
        expect(pin).toBeTruthy();
        expect(pin.lngLat).toEqual([32.85, 39.93]);
        expect(pin.options.anchor).toBe('left');
        expect(pin.options.offset).toEqual([-7, 0]);

        const root = pin.options.element;
        expect(root.tagName).toBe('div');
        expect(root.children).toHaveLength(2);
        const dot = root.children[0];
        const name = root.children[1];
        expect(dot.className).toBe('isaret-yer__nokta');
        expect(dot.children).toHaveLength(0);
        expect(name.className).toBe('isaret-yer__ad');
        expect(name.textContent).toBe('A < B');
        expect(name.children).toHaveLength(1);

        const button = name.children[0];
        expect(button.tagName).toBe('button');
        expect(button.getAttribute('type')).toBe('button');
        expect(button.className).toBe('isaret-yer__kapat');
        expect(button.getAttribute('aria-label')).toBe('İşareti kaldır');
        expect(button.getAttribute('title')).toBe('İşareti kaldır');
        expect(button.children).toHaveLength(1);

        const svg = button.children[0];
        expect(svg.tagName).toBe('svg');
        expect(svg.namespaceURI).toBe('http://www.w3.org/2000/svg');
        expect(svg.getAttribute('class')).toBe('ikon');
        expect(svg.getAttribute('aria-hidden')).toBe('true');
        expect(svg.getAttribute('focusable')).toBe('false');
        expect(svg.children).toHaveLength(1);

        const use = svg.children[0];
        expect(use.tagName).toBe('use');
        expect(use.namespaceURI).toBe('http://www.w3.org/2000/svg');
        expect(use.getAttribute('href')).toBe('#i-kapat');
        expect(serializeElement(root)).toBe(
            '<div class="isaret-yer"><span class="isaret-yer__nokta"></span>'
            + '<span class="isaret-yer__ad">A < B<button type="button" class="isaret-yer__kapat" '
            + 'aria-label="İşareti kaldır" title="İşareti kaldır"><svg class="ikon" aria-hidden="true" '
            + 'focusable="false"><use href="#i-kapat"></use></svg></button></span></div>'
        );
    });

    it('stops press gestures, removes only the current pin on click and restores canvas focus', async () => {
        const h2 = make();
        loadMain();
        await flush();
        h2.setMe([32.8, 39.9]);
        const me = markers.find(marker => marker.options.element && marker.options.element.className === 'isaret-ben');
        const cameraMocks = maps.flatMap(map => [map.fitBounds, map.flyTo, map.easeTo, map.jumpTo]);
        cameraMocks.forEach(mock => mock.mockClear());
        maps[0].canvas.focus.mockClear();
        const before = { center: maps[0].getCenter(), zoom: maps[0].getZoom() };

        h2.setPin({ name: 'Ankara', center: [32.85, 39.93] });
        const pin = markers.find(marker => marker.options.element && marker.options.element.className === 'isaret-yer');
        const button = pin.options.element.children[1].children[0];
        for (const type of ['pointerdown', 'mousedown', 'touchstart', 'dblclick']) {
            const event = button.dispatch(type);
            expect(event.propagationStopped).toBe(true);
            expect(event.defaultPrevented).toBe(false);
        }
        const click = button.dispatch('click');
        expect(click.defaultPrevented).toBe(true);
        expect(click.propagationStopped).toBe(true);
        expect(pin.remove).toHaveBeenCalledTimes(1);
        expect(pin.on).toBe(false);
        expect(maps[0].canvas.focus).toHaveBeenCalledTimes(1);
        expect(maps[0].canvas.focus).toHaveBeenCalledWith({ preventScroll: true });
        expect(cameraMocks.every(mock => mock.mock.calls.length === 0)).toBe(true);
        expect(maps[0].getCenter()).toEqual(before.center);
        expect(maps[0].getZoom()).toBe(before.zoom);
        expect(me.on).toBe(true);
        expect(me.remove).not.toHaveBeenCalled();

        button.dispatch('click');
        expect(pin.remove).toHaveBeenCalledTimes(1);
        expect(maps[0].canvas.focus).toHaveBeenCalledTimes(1);
    });

    it('cleans up pin listeners when replacing or destroying a pin and ignores a stale button', async () => {
        const h2 = make();
        loadMain();
        await flush();
        h2.setPin({ name: 'First', center: [32.85, 39.93] });
        const first = markers.find(marker => marker.options.element && marker.options.element.className === 'isaret-yer');
        const firstButton = first.options.element.children[1].children[0];
        expect(firstButton.listeners.size).toBeGreaterThan(0);
        const staleClick = firstButton.listeners.get('click')[0];
        maps[0].canvas.focus.mockClear();

        h2.setPin({ name: 'Second', center: [32.86, 39.94] });
        expect(first.remove).toHaveBeenCalledTimes(1);
        expect(firstButton.listeners.size).toBe(0);
        const second = markers.filter(marker => marker.options.element && marker.options.element.className === 'isaret-yer').slice(-1)[0];
        expect(second).not.toBe(first);
        expect(second.on).toBe(true);
        const secondButton = second.options.element.children[1].children[0];
        expect(secondButton.listeners.size).toBeGreaterThan(0);

        staleClick({ preventDefault: vi.fn(), stopPropagation: vi.fn() });
        expect(second.remove).not.toHaveBeenCalled();
        expect(second.on).toBe(true);
        expect(maps[0].canvas.focus).not.toHaveBeenCalled();

        h2.destroy();
        expect(second.remove).toHaveBeenCalledTimes(1);
        expect(secondButton.listeners.size).toBe(0);
    });

    describe('scale bar', () => {
        it('measures metres per pixel across the middle row of the map', () => {
            const harita = make();
            // FakeMap: 1000 px per degree; the middle row is at 39.6 N.
            const expected = metresBetween({ lng: 32.45, lat: 39.6 }, { lng: 32.55, lat: 39.6 }) / 100;
            expect(harita.metresPerPx()).toBeCloseTo(expected, 6);
            expect(harita.metresPerPx()).toBeGreaterThan(85);
            expect(harita.metresPerPx()).toBeLessThan(86);
        });

        it('has nothing to measure without a size or after destroy', () => {
            expect(make({ container: { clientWidth: 0, clientHeight: 0 } }).metresPerPx()).toBeNull();
            const harita = make();
            harita.destroy();
            expect(harita.metresPerPx()).toBeNull();
        });
    });
});
