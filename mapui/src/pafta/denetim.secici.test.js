// [r5] The selector's pictures: "Ekranda", going to a picture's sheet, its outline on the map.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createDenetim } from './denetim';
import { createStore } from './durum';
import { STOPS, stopIndexByKey } from './katalog';
import { KOSELER } from './kapsam';

const Y1939 = stopIndexByKey('1939');
const pile1939 = STOPS[Y1939].pile.map(layer => layer.id);
const ULUS = 'ibrahimsaricicek-havaUlus';
const KIZILAY = 'ibrahimsaricicek-havaKizilay';
const KALE = 'ankara-hava-kale-okan';

const merkez = id => {
    const koseler = KOSELER[id];
    return [
        koseler.reduce((sum, p) => sum + p[0], 0) / koseler.length,
        koseler.reduce((sum, p) => sum + p[1], 0) / koseler.length
    ];
};

function setup({ raf = false } = {}) {
    const listeners = new Map();
    const sources = new Map();
    const layers = [];
    const camera = { center: merkez(ULUS), scale: 40000 }; // pixels per degree
    const container = { clientWidth: 400, clientHeight: 800 };
    const map = {
        isMoving: () => false,
        on: vi.fn((type, fn) => {
            if (!listeners.has(type)) listeners.set(type, []);
            listeners.get(type).push(fn);
        }),
        off: vi.fn((type, fn) => {
            listeners.set(type, (listeners.get(type) || []).filter(item => item !== fn));
        }),
        fire: type => (listeners.get(type) || []).slice().forEach(fn => fn({})),
        listeners,
        getContainer: () => container,
        project: ([lng, lat]) => ({
            x: (lng - camera.center[0]) * camera.scale + container.clientWidth / 2,
            y: (camera.center[1] - lat) * camera.scale * 1.3 + container.clientHeight / 2
        }),
        fitBounds: vi.fn(),
        getBearing: () => 12,
        getPitch: () => 30,
        isStyleLoaded: () => true,
        getSource: id => sources.get(id),
        addSource: vi.fn((id, spec) => sources.set(id, { spec, setData: vi.fn() })),
        addLayer: vi.fn(layer => layers.push(layer.id)),
        getLayer: id => (layers.includes(id) ? { id } : undefined),
        moveLayer: vi.fn()
    };
    const harita = {
        map,
        ready: Promise.resolve(),
        onceIdle: () => {},
        viewBounds: () => [32.8, 39.9, 32.9, 39.96],
        view: () => ({ center: [32.85, 39.93], zoom: 14 }),
        span: () => [0, 100],
        coverage: () => ({ cover: 0.5, shown: 0.5 }),
        isInsideCity: () => true,
        ...Object.fromEntries(['preview', 'commit', 'prefetch', 'retry', 'fit', 'setOpacity', 'setCompare',
            'setPin', 'setMe', 'go', 'home'].map(name => [name, vi.fn()]))
    };
    if (raf) vi.stubGlobal('requestAnimationFrame', fn => setTimeout(fn, 16));
    const store = createStore();
    const denetim = createDenetim({
        store, harita, loadPlaces: () => Promise.resolve({ places: [] }), loadStreets: () => Promise.resolve({ places: [] }),
        geolocation: null, shareCurrentView: () => Promise.resolve('copied')
    });
    return { store, harita, map, denetim, camera, container, sources };
}

const flush = async () => { for (let i = 0; i < 5; i += 1) await Promise.resolve(); };

beforeEach(() => vi.useFakeTimers());
afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
});

describe('Ekranda', () => {
    it('names the open photographs that show, after the change that opened them', async () => {
        const { store, denetim } = setup();
        denetim.selectTogether(Y1939, { camera: 'never' });
        await flush();
        expect(store.get().ekranda).toContain(ULUS);
        expect(store.get().ekranda).not.toContain(KIZILAY);
    });

    it('never names a closed photograph', async () => {
        const { store, denetim } = setup();
        denetim.selectTogether(Y1939, { camera: 'never' });
        await flush();
        denetim.toggleSheet(ULUS);
        await flush();
        expect(store.get().ekranda).not.toContain(ULUS);
    });

    it('follows the camera', async () => {
        const { store, denetim, map, camera } = setup();
        denetim.selectTogether(Y1939, { camera: 'never' });
        await flush();
        camera.center = merkez(KIZILAY);
        map.fire('move');
        expect(store.get().ekranda).toContain(KIZILAY);
        expect(store.get().ekranda).not.toContain(ULUS);
    });

    it('waits for the next frame while the map moves', async () => {
        const { store, denetim, map, camera } = setup({ raf: true });
        denetim.selectTogether(Y1939, { camera: 'never' });
        await flush();
        camera.center = merkez(KIZILAY);
        map.fire('move');
        map.fire('move');
        expect(store.get().ekranda).toContain(ULUS);
        vi.advanceTimersByTime(20);
        expect(store.get().ekranda).toContain(KIZILAY);
    });

    it('does not count what lies under the selector', async () => {
        const { store, denetim, container } = setup();
        denetim.selectTogether(Y1939, { camera: 'never' });
        await flush();
        expect(store.get().ekranda).toContain(ULUS);
        denetim.seciciOrtusu({ bottom: container.clientHeight / 2 + 400 });
        expect(store.get().ekranda).not.toContain(ULUS);
    });

    it('counts only the edited side of the divider while comparing', async () => {
        const { store, denetim } = setup();
        denetim.selectTogether(Y1939, { camera: 'never' });
        await flush();
        denetim.toggleCompare();
        denetim.setDivider(1);
        await flush();
        expect(store.get().ekranda).toEqual([]);
        denetim.setDivider(99);
        await flush();
        expect(store.get().ekranda).toContain(ULUS);
    });

    it('stops listening when destroyed', () => {
        const { denetim, map } = setup();
        denetim.destroy();
        expect(map.listeners.get('move')).toEqual([]);
        expect(map.listeners.get('resize')).toEqual([]);
    });
});

describe('a picture in the selector', () => {
    it('frames its sheet beside the selector and keeps the others open', async () => {
        const { store, denetim, map } = setup();
        denetim.selectTogether(Y1939, { camera: 'never' });
        denetim.seciciOrtusu({ bottom: 300 });
        denetim.resmeGit(KIZILAY);
        expect(store.get().sheets.slice().sort()).toEqual(pile1939.slice().sort());
        expect(map.fitBounds).toHaveBeenCalledTimes(1);
        const [box, options, data] = map.fitBounds.mock.calls[0];
        const lngs = KOSELER[KIZILAY].map(p => p[0]);
        expect(box[0][0]).toBe(Math.min(...lngs));
        expect(options.padding.bottom).toBeGreaterThanOrEqual(300);
        expect(options).toMatchObject({ bearing: 12, pitch: 30 });
        expect(data).toEqual({ pafta: true });
    });

    it('opens a closed sheet next to the open ones, without a camera move of its own', () => {
        const { store, denetim, harita } = setup();
        denetim.selectTogether(Y1939, { camera: 'never' });
        denetim.toggleSheet(KALE);
        expect(store.get().sheets).not.toContain(KALE);
        harita.commit.mockClear();
        denetim.resmeGit(KALE);
        expect(store.get().sheets.slice().sort()).toEqual(pile1939.slice().sort());
        harita.commit.mock.calls.forEach(call => expect(call[1].camera).toBe('never'));
    });

    it('ignores an unknown id', () => {
        const { denetim, map } = setup();
        denetim.resmeGit('yok');
        expect(map.fitBounds).not.toHaveBeenCalled();
    });
});

describe('the outline of a picture on the map', () => {
    it('draws a halo and a kiremit line along the real corners, and takes them away', () => {
        const { denetim, map, sources } = setup();
        denetim.vurgula(ULUS);
        expect(map.addLayer.mock.calls.map(call => call[0].paint['line-color'])).toEqual(['#FFFDF8', '#B4391F']);
        const data = sources.get('pafta-vurgu').spec.data;
        expect(data.features[0].geometry.coordinates).toHaveLength(5);
        expect(data.features[0].geometry.coordinates[0]).toEqual(KOSELER[ULUS][0]);
        denetim.vurgula(null);
        expect(sources.get('pafta-vurgu').setData).toHaveBeenLastCalledWith({ type: 'FeatureCollection', features: [] });
        expect(map.addLayer).toHaveBeenCalledTimes(2);
    });

    it('adds nothing for nothing, and waits for the style', () => {
        const { denetim, map } = setup();
        denetim.vurgula(null);
        map.isStyleLoaded = () => false;
        denetim.vurgula(ULUS);
        expect(map.addSource).not.toHaveBeenCalled();
    });
});

describe('a card of a year whose sheets take turns', () => {
    it('shows the sheet alone before framing it', () => {
        const { store, denetim, map } = setup();
        const [turkce, osmanlica] = STOPS[stopIndexByKey('1924')].layers;
        denetim.selectSheets([turkce.id], { camera: 'never' });
        denetim.resmeGit(osmanlica.id);
        expect(store.get().sheets).toEqual([osmanlica.id]);
        expect(map.fitBounds).toHaveBeenCalledTimes(1);
    });
});
