import { afterEach, beforeEach, describe, it, expect, vi } from 'vitest';
import { createDenetim, PREFETCH_DELAY_MS, TOAST_MS } from './denetim';
import { SHARE_RESULT } from '../services/shareService';
import { DEFAULT_LABEL_TOGGLES, LABEL_GROUPS } from '../services/labelsService';
import { okuBaglanti, yazBaglanti } from './baglanti';
import { birlikte, cizilenler, createStore, EN_COK, ordinalsOf, saydamliklar, secimler } from './durum';
import { KATALOG, STOPS, TODAY, drawOrder, layerById, stopIndexByKey } from './katalog';

const Y1939 = stopIndexByKey('1939');
const ids1939 = STOPS[Y1939].layers.map(layer => layer.id);
const pile1939 = STOPS[Y1939].pile.map(layer => layer.id);
const Y1928 = stopIndexByKey('1928');
const SINGLE = STOPS.findIndex(stop => stop.kind === 'year' && stop.count === 1);
const singleId = STOPS[SINGLE].layers[0].id;
const PLACE = { name: 'Kızılay', type: 'Semt', center: [32.854, 39.92], aliases: [] };

const STREET = { name: 'Karanfil Sokak', type: 'Sokak', center: [32.855, 39.921], aliases: [] };

function setup({
    places = () => Promise.resolve({ places: [PLACE] }),
    streets = () => Promise.resolve({ places: [STREET] }),
    geolocation = null,
    shareResult = SHARE_RESULT.COPIED,
    shareCurrentView
} = {}) {
    let open;
    const idle = [];
    const listeners = new Map();
    const map = {
        isMoving: vi.fn(() => false),
        on: vi.fn((type, fn) => {
            if (!listeners.has(type)) listeners.set(type, []);
            listeners.get(type).push(fn);
        }),
        off: vi.fn((type, fn) => {
            if (!listeners.has(type)) return;
            listeners.set(type, listeners.get(type).filter(item => item !== fn));
        }),
        fire: (type, event) => {
            (listeners.get(type) || []).slice().forEach(fn => fn(event));
        }
    };
    const harita = {
        map,
        ready: new Promise(resolve => { open = resolve; }),
        onceIdle: callback => idle.push(callback),
        viewBounds: () => [32.8, 39.9, 32.9, 39.96],
        view: () => ({ center: [32.85, 39.93], zoom: 14 }),
        span: vi.fn(() => [0, 100]),
        coverage: vi.fn(() => ({ cover: 0.5, shown: 0.5 })),
        isInsideCity: () => true,
        ...Object.fromEntries(['preview', 'commit', 'prefetch', 'retry', 'fit', 'setOpacity', 'setCompare',
            'setLabels', 'setPin', 'setMe', 'go', 'home'].map(name => [name, vi.fn()]))
    };
    const store = createStore();
    const onLinkChange = vi.fn();
    const loadPlaces = vi.fn(places);
    const loadStreets = vi.fn(streets);
    const share = vi.fn(shareCurrentView || (() => Promise.resolve(shareResult)));
    const denetim = createDenetim({
        store, harita, loadPlaces, loadStreets, geolocation, onLinkChange, shareCurrentView: share
    });
    return {
        store, harita, denetim, onLinkChange, loadPlaces, loadStreets, open, idle,
        shareCurrentView: share
    };
}

const shown = call => call[0].map(layer => layer.id);
const flush = async () => { for (let i = 0; i < 5; i += 1) await Promise.resolve(); };

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe('moving along the ruler', () => {
    it('previews at once and asks for full resolution on commit', () => {
        const { store, harita, denetim, onLinkChange } = setup();
        denetim.preview(SINGLE);
        expect(store.get()).toMatchObject({ index: SINGLE, sheets: [singleId] });
        expect(shown(harita.preview.mock.calls[0])).toEqual([singleId]);
        expect(harita.commit).not.toHaveBeenCalled();
        denetim.commit(SINGLE, { final: true });
        expect(harita.commit.mock.calls[0][1]).toEqual({ camera: 'auto', odak: [layerById(singleId)] });
        expect(onLinkChange).toHaveBeenCalled();
    });

    it('only rescues the camera mid-drag', () => {
        const { harita, denetim } = setup();
        denetim.preview(SINGLE);
        denetim.commit(SINGLE, { final: false });
        expect(harita.commit.mock.calls[0][1]).toEqual({ camera: 'rescue', odak: [layerById(singleId)], rest: false });
        // Let go on the same stop: the map is at rest, its rings may come.
        denetim.commit(SINGLE, { final: true });
        expect(harita.commit.mock.calls[1][1]).toEqual({ camera: 'auto', odak: [layerById(singleId)] });
    });

    it('[R2] opens a together year with its whole pile, a take-turns year with one sheet', () => {
        const { store, denetim } = setup();
        denetim.preview(Y1939);
        expect(store.get().sheets).toEqual(pile1939);
        expect(birlikte(store.get())).toBe(true);
        denetim.preview(Y1928);
        expect(store.get().sheets).toHaveLength(1);
        expect(birlikte(store.get())).toBe(false);
    });

    it('drops sheets of other stops from a set and ignores an unknown sheet', () => {
        const { store, denetim } = setup();
        denetim.selectSheets([ids1939[0], singleId]);
        expect(store.get()).toMatchObject({ index: Y1939, sheets: [ids1939[0]] });
        denetim.selectSheets(['yok']);
        expect(store.get().index).toBe(Y1939);
    });

    it('closes cards that no longer fit and keeps the others', () => {
        const { store, denetim } = setup();
        denetim.selectSheets([ids1939[0]]);
        denetim.openSurface('secici');
        denetim.commit(SINGLE, { final: true });
        expect(store.get().surface).toBe(null);
        denetim.openSurface('bilgi');
        denetim.commit(Y1939, { final: true });
        expect(store.get().surface).toBe('bilgi');
        denetim.commit(TODAY, { final: true });
        expect(store.get().surface).toBe(null);
    });

    it('fetches every small picture once, the current stop first', () => {
        const { harita, denetim } = setup();
        denetim.selectSheets([ids1939[1]]);
        denetim.prefetchAll();
        denetim.prefetchAll();
        expect(harita.prefetch).toHaveBeenCalledTimes(1);
        const order = shown(harita.prefetch.mock.calls[0]);
        expect(order[0]).toBe(ids1939[1]);
        expect(order).toHaveLength(KATALOG.length);
        expect(new Set(order).size).toBe(KATALOG.length);
    });
});

describe('[R2] a year together, or one of its sheets alone', () => {
    const drawnIds = layers => drawOrder(layers).map(layer => layer.id);

    it('one sheet of a together year is shown alone and remembered as the pick', () => {
        const { store, harita, denetim } = setup();
        denetim.selectSheets([ids1939[1]]);
        expect(store.get()).toMatchObject({ index: Y1939, sheets: [ids1939[1]] });
        expect(store.get().picks['1939']).toEqual([ids1939[1]]);
        expect(birlikte(store.get())).toBe(false);
        expect(harita.commit).toHaveBeenLastCalledWith(
            [layerById(ids1939[1])],
            { camera: 'auto', odak: [layerById(ids1939[1])] }
        );
        denetim.preview(TODAY);
        denetim.preview(Y1939);
        expect(store.get().sheets).toEqual([ids1939[1]]);
    });

    it('"Hepsi birlikte" forgets the pick and shows the pile again', () => {
        const { store, harita, denetim } = setup();
        denetim.selectSheets([ids1939[0]]);
        denetim.selectTogether();
        const state = store.get();
        expect(state.sheets).toEqual(pile1939);
        expect(state.picks['1939']).toBeUndefined();
        expect(birlikte(state)).toBe(true);
        const [layers, options] = harita.commit.mock.calls[harita.commit.mock.calls.length - 1];
        expect(layers.map(layer => layer.id)).toEqual(drawnIds(pile1939.map(layerById)));
        expect(options).toEqual({ camera: 'auto', odak: drawOrder(pile1939.map(layerById)) });
    });

    it('does nothing for "Hepsi birlikte" where a year takes turns or at today', () => {
        const { store, harita, denetim } = setup();
        denetim.preview(Y1928);
        const before = store.get();
        denetim.selectTogether();
        expect(store.get()).toBe(before);
        denetim.preview(TODAY);
        denetim.selectTogether();
        expect(harita.commit).not.toHaveBeenCalled();
    });

    it('a list of sheets is the year together where it can be, otherwise its first sheet alone', () => {
        const { store, denetim } = setup();
        denetim.selectSheets([ids1939[2], ids1939[0], ids1939[2]]);
        expect(store.get()).toMatchObject({ index: Y1939, sheets: pile1939 });
        expect(store.get().picks['1939']).toBeUndefined();
        const ids1928 = STOPS[Y1928].layers.map(layer => layer.id);
        denetim.selectSheets([ids1928[3], ids1928[1]]);
        expect(store.get()).toMatchObject({ index: Y1928, sheets: [ids1928[1]] });
    });

    it('ignores lists with no known sheet', () => {
        const { store, harita, denetim } = setup();
        const before = store.get();
        denetim.selectSheets(['yok']);
        denetim.selectSheets([]);
        expect(store.get()).toBe(before);
        expect(harita.commit).not.toHaveBeenCalled();
    });
});

describe('notices', () => {
    it('reports a sheet out of sight only after a move by hand', () => {
        const { store, harita, denetim } = setup();
        denetim.selectSheets([singleId]);
        harita.coverage.mockReturnValue({ cover: 0, shown: 0 });
        denetim.mapMoved({ programmatic: true });
        expect(store.get().offscreen).toBe(false);
        denetim.mapMoved({ programmatic: false });
        expect(store.get().offscreen).toBe(true);
        denetim.showSheets();
        expect(store.get().offscreen).toBe(false);
        expect(shown(harita.fit.mock.calls[0])).toEqual([singleId]);
    });

    it('[R2] keeps the number of sheets that failed', () => {
        const { store, denetim } = setup();
        denetim.mapStatus({ loading: false, error: true, failed: 2 });
        expect(store.get()).toMatchObject({ error: true, failed: 2 });
        denetim.mapStatus({ loading: true, error: false });
        expect(store.get().failed).toBe(0);
    });

    it('leaves the status to the map while trying again', () => {
        const { store, harita, denetim } = setup();
        denetim.mapStatus({ loading: false, error: true, failed: 1 });
        harita.retry.mockImplementation(() => {
            denetim.mapStatus({ loading: true, error: false, failed: 0 });
        });
        denetim.retry();
        expect(store.get()).toMatchObject({ loading: true, error: false, failed: 0 });
        expect(harita.retry).toHaveBeenCalled();
    });
});

describe('failed sheets', () => {
    it('retries a failed sheet when it is selected again', () => {
        const { store, harita, denetim } = setup();
        denetim.selectSheets([singleId]);
        denetim.mapStatus({ loading: false, error: true, failed: 1 });
        denetim.selectSheets([singleId]);
        expect(harita.retry).toHaveBeenCalledTimes(1);
        expect(store.get()).toMatchObject({ error: true, failed: 1 });
    });

    it('keeps the error visible until a status update arrives', () => {
        const { store, harita, denetim } = setup();
        denetim.selectSheets([singleId]);
        denetim.mapStatus({ loading: false, error: true, failed: 1 });
        denetim.selectSheets([singleId]);
        expect(harita.retry).toHaveBeenCalledTimes(1);
        expect(store.get().error).toBe(true);
        denetim.mapStatus({ loading: true, error: false, failed: 0 });
        expect(store.get().error).toBe(false);
    });

    it('follows the retry status through success or another failure', () => {
        const first = setup();
        first.denetim.selectSheets([singleId]);
        first.denetim.mapStatus({ loading: false, error: true, failed: 1 });
        first.denetim.selectSheets([singleId]);
        first.denetim.mapStatus({ loading: true, error: false, failed: 0 });
        expect(first.store.get()).toMatchObject({ loading: true, error: false, failed: 0 });
        first.denetim.mapStatus({ loading: false, error: false, failed: 0 });
        expect(first.store.get()).toMatchObject({ loading: false, error: false, failed: 0 });

        const second = setup();
        second.denetim.selectSheets([singleId]);
        second.denetim.mapStatus({ loading: false, error: true, failed: 1 });
        second.denetim.selectSheets([singleId]);
        second.denetim.mapStatus({ loading: true, error: false, failed: 0 });
        second.denetim.mapStatus({ loading: false, error: true, failed: 1 });
        expect(second.store.get()).toMatchObject({ loading: false, error: true, failed: 1 });
    });

    it('retries a failed member of a group, never unrelated healthy sheets', () => {
        const group = setup();
        group.denetim.selectTogether(Y1939);
        group.denetim.mapStatus({ loading: false, error: true, failed: 1 });
        group.denetim.selectSheets([pile1939[0]]);
        expect(group.harita.retry).toHaveBeenCalledTimes(1);

        const healthy = setup();
        healthy.denetim.selectSheets([ids1939[0]]);
        healthy.denetim.mapStatus({ loading: false, error: true, failed: 1 });
        healthy.denetim.selectSheets([singleId]);
        expect(healthy.harita.retry).not.toHaveBeenCalled();

        const preview = setup();
        preview.denetim.selectSheets([singleId]);
        preview.denetim.mapStatus({ loading: false, error: true, failed: 1 });
        preview.denetim.preview(Y1928);
        preview.denetim.mapMoved({ programmatic: true });
        expect(preview.harita.retry).not.toHaveBeenCalled();
    });
});

describe('comparison', () => {
    it('closes the open card and rests while today is shown', () => {
        const { store, harita, denetim } = setup();
        denetim.selectSheets([singleId]);
        denetim.openSurface('opak');
        denetim.toggleCompare();
        expect(store.get()).toMatchObject({ compare: true, surface: null });
        expect(harita.setCompare).toHaveBeenLastCalledWith(true);
        denetim.commit(TODAY, { final: true });
        expect(harita.setCompare).toHaveBeenLastCalledWith(false);
        expect(store.get().compare).toBe(true);
    });
});

describe('where the divider starts', () => {
    const start = span => {
        const { store, harita, denetim } = setup();
        denetim.selectSheets([singleId]);
        harita.span.mockReturnValue(span);
        denetim.toggleCompare();
        return store.get().divider;
    };

    it('stays where it was when it cuts through the sheets', () => {
        expect(start([0, 100])).toBe(50);
        expect(start([20, 60])).toBe(50);
    });

    it('goes to the middle of the sheets when they lie beside it', () => {
        expect(start([10, 40])).toBe(25);
        expect(start([70, 100])).toBe(85);
    });
});

describe('repositioning the divider', () => {
    const Y1940 = stopIndexByKey('1940');
    const Y1950 = stopIndexByKey('1950');
    const firstOf = stop => STOPS[stop].layers[0].id;
    const comparingAt = (divider, span = [0, 100]) => {
        const ctx = setup();
        ctx.denetim.selectSheets([singleId]);
        ctx.denetim.toggleCompare();
        ctx.denetim.setDivider(divider);
        ctx.harita.span.mockReturnValue(span);
        return ctx;
    };

    it('moves a divider that no longer cuts the new sheets', () => {
        const { store, harita, denetim } = setup();
        denetim.selectSheets([firstOf(Y1950)]);
        denetim.toggleCompare();
        denetim.setDivider(8);
        harita.span.mockReturnValue([17, 100]);
        denetim.selectSheets([firstOf(Y1940)]);
        expect(store.get().divider).toBe(58.5);
    });

    it('keeps a divider strictly inside and moves one on the edge to the middle', () => {
        const inside = comparingAt(40, [20, 80]);
        inside.denetim.selectSheets([ids1939[0]]);
        expect(inside.store.get().divider).toBe(40);

        const low = comparingAt(20, [20, 80]);
        low.denetim.selectSheets([ids1939[0]]);
        expect(low.store.get().divider).toBe(50);

        const high = comparingAt(80, [20, 80]);
        high.denetim.selectSheets([ids1939[0]]);
        expect(high.store.get().divider).toBe(50);
    });

    it('applies the same rule within a year when the pile or the photo changes', () => {
        const pile = setup();
        pile.denetim.selectSheets([ids1939[0]]);
        pile.denetim.toggleCompare();
        pile.denetim.setDivider(8);
        pile.harita.span.mockReturnValue([17, 100]);
        pile.denetim.selectTogether();
        expect(pile.store.get().divider).toBe(58.5);

        const photo = setup();
        photo.denetim.selectSheets([ids1939[0]]);
        photo.denetim.toggleCompare();
        photo.denetim.setDivider(8);
        photo.harita.span.mockReturnValue([17, 100]);
        photo.denetim.selectSheets([ids1939[1]]);
        expect(photo.store.get().divider).toBe(58.5);
    });

    it('ignores an empty span until a meaningful one arrives', () => {
        const { store, harita, denetim } = comparingAt(8, [0, 0]);
        denetim.selectSheets([ids1939[0]]);
        expect(store.get().divider).toBe(8);
        harita.span.mockReturnValue([60, 90]);
        denetim.mapMoved({ programmatic: true });
        expect(store.get().divider).toBe(75);
    });

    it('waits for an animated commit before correcting the divider', () => {
        const { store, harita, denetim } = comparingAt(8, [0, 0]);
        harita.map.isMoving.mockReturnValue(true);
        harita.commit.mockReturnValue(true);
        denetim.preview(Y1940);
        denetim.commit(Y1940, { final: true });
        expect(store.get().divider).toBe(8);
        harita.span.mockReturnValue([60, 90]);
        denetim.mapMoved({ programmatic: true });
        expect(store.get().divider).toBe(75);
    });

    it('corrects a camera that completes synchronously inside commit', () => {
        const { store, harita, denetim } = comparingAt(8, [0, 0]);
        denetim.preview(Y1940);
        harita.commit.mockImplementation(() => {
            harita.span.mockReturnValue([60, 90]);
            denetim.mapMoved({ programmatic: true });
            return true;
        });
        denetim.commit(Y1940, { final: true });
        expect(store.get().divider).toBe(75);
    });

    it('ignores a synchronous end of an interrupted move', () => {
        const { store, harita, denetim } = comparingAt(8, [0, 0]);
        harita.map.isMoving.mockReturnValue(true);
        denetim.preview(Y1940);
        harita.commit.mockImplementation(() => {
            harita.span.mockReturnValue([20, 40]);
            denetim.mapMoved({ programmatic: true });
            return true;
        });
        denetim.commit(Y1940, { final: true });
        expect(store.get().divider).toBe(8);
        harita.span.mockReturnValue([60, 90]);
        denetim.mapMoved({ programmatic: true });
        expect(store.get().divider).toBe(75);
    });

    it('corrects the divider where the visitor stops a fit by hand', () => {
        const { store, harita, denetim, onLinkChange } = comparingAt(8, [0, 0]);
        harita.map.isMoving.mockReturnValue(true);
        harita.commit.mockReturnValue(true);
        denetim.preview(Y1940);
        denetim.commit(Y1940, { final: true });
        onLinkChange.mockClear();
        harita.map.fire('movestart', { originalEvent: { type: 'pointerdown' } });
        harita.map.isMoving.mockReturnValue(false);
        harita.span.mockReturnValue([60, 90]);
        denetim.mapMoved({ programmatic: false });
        expect(store.get().divider).toBe(75);
        expect(onLinkChange).toHaveBeenCalled();
    });

    it('writes the link when the camera stays and the sheets have no width to correct for', () => {
        const { denetim, onLinkChange } = comparingAt(8, [0, 0]);
        denetim.preview(Y1940);
        onLinkChange.mockClear();
        denetim.commit(Y1940, { final: true });
        expect(onLinkChange).toHaveBeenCalled();
    });

    it('keeps the gesture preference across several previews', () => {
        const { store, harita, denetim } = comparingAt(25);
        harita.span.mockReturnValue([30, 90]);
        denetim.preview(Y1940);
        expect(store.get().divider).toBe(60);
        harita.span.mockReturnValue([0, 100]);
        denetim.preview(Y1950);
        expect(store.get().divider).toBe(25);
        denetim.commit(Y1950, { final: true });
        expect(store.get().divider).toBe(25);
    });

    it('lets a manual divider win over a pending correction', () => {
        const { store, harita, denetim } = comparingAt(8, [0, 0]);
        harita.map.isMoving.mockReturnValue(true);
        harita.commit.mockReturnValue(true);
        denetim.preview(Y1940);
        denetim.commit(Y1940, { final: true });
        harita.span.mockReturnValue([60, 90]);
        denetim.setDivider(30);
        denetim.mapMoved({ programmatic: true });
        expect(store.get().divider).toBe(30);
        harita.span.mockReturnValue([10, 20]);
        denetim.mapMoved({ programmatic: false });
        expect(store.get().divider).toBe(30);
        denetim.mapMoved({ programmatic: true });
        expect(store.get().divider).toBe(30);
    });

    it('keeps the explicit divider of a restored comparison link', async () => {
        const { store, harita, denetim, open } = setup();
        harita.span.mockReturnValue([17, 100]);
        const pending = denetim.start({
            view: { center: [32.85, 39.93], zoom: 14 },
            stop: Y1939,
            sheets: [ids1939[0]],
            opacity: null,
            divider: 8,
            labels: false
        });
        open();
        await pending;
        expect(store.get().divider).toBe(8);
    });
});

describe('streets', () => {
    it('join the search after the places and are loaded once', async () => {
        const { store, denetim, loadStreets } = setup();
        expect(loadStreets).not.toHaveBeenCalled();
        denetim.openSurface('arama');
        await flush();
        expect(store.get()).toMatchObject({ places: 'hazir', streets: 'hazir' });
        expect(denetim.search('karanfil').map(place => place.name)).toEqual(['Karanfil Sokak']);
        expect(denetim.search('kizilay').map(place => place.name)).toEqual(['Kızılay']);
        denetim.closeSurface();
        denetim.openSurface('arama');
        await flush();
        expect(loadStreets).toHaveBeenCalledTimes(1);
    });

    it('are added to a search already in use', async () => {
        let arrive;
        const { store, denetim } = setup({ streets: () => new Promise(resolve => { arrive = resolve; }) });
        denetim.openSurface('arama');
        await flush();
        expect(store.get().streets).toBe('yukleniyor');
        expect(denetim.search('kizilay')).toHaveLength(1);
        expect(denetim.search('karanfil')).toEqual([]);
        arrive({ places: [STREET] });
        await flush();
        expect(denetim.search('karanfil')).toHaveLength(1);
    });

    it('leave the places searchable when they fail, and are asked for again', async () => {
        let fail = true;
        const { store, denetim } = setup({
            streets: () => (fail ? Promise.reject(new Error('ağ')) : Promise.resolve({ places: [STREET] }))
        });
        denetim.openSurface('arama');
        await flush();
        expect(store.get()).toMatchObject({ places: 'hazir', streets: 'hata' });
        expect(denetim.search('kizilay')).toHaveLength(1);
        fail = false;
        denetim.openSurface('arama');
        await flush();
        expect(denetim.search('karanfil')).toHaveLength(1);
    });

    it('are not loaded for the names on the map', async () => {
        const { denetim, loadStreets } = setup();
        denetim.setLabels(true);
        await flush();
        expect(loadStreets).not.toHaveBeenCalled();
    });
});

describe('places', () => {
    it('loads the list when the search opens and finds a place', async () => {
        const { store, harita, denetim } = setup();
        denetim.openSurface('arama');
        expect(denetim.search('kız')).toEqual([]);
        await flush();
        expect(store.get().places).toBe('hazir');
        const [found] = denetim.search('kizilay');
        expect(found.name).toBe('Kızılay');
        denetim.choosePlace(found);
        expect(store.get().surface).toBe(null);
        expect(harita.setPin).toHaveBeenCalledWith(found);
        expect(harita.go.mock.calls[0][0]).toEqual(PLACE.center);
    });

    it('tries a failed list again the next time', async () => {
        let fail = true;
        const { store, denetim, loadPlaces } = setup({
            places: () => (fail ? Promise.reject(new Error('ağ')) : Promise.resolve({ places: [PLACE] }))
        });
        denetim.openSurface('arama');
        await flush();
        expect(store.get().places).toBe('hata');
        fail = false;
        denetim.closeSurface();
        denetim.openSurface('arama');
        await flush();
        expect(store.get().places).toBe('hazir');
        expect(loadPlaces).toHaveBeenCalledTimes(2);
    });

    it('does not turn the names on when they were switched off while loading', async () => {
        const { harita, denetim } = setup();
        denetim.setLabels(true);
        denetim.setLabels(false);
        await flush();
        expect(harita.setLabels.mock.calls).toEqual([[false]]);
    });

    it('switches back and says so when the names cannot be loaded', async () => {
        const { store, denetim } = setup({ places: () => Promise.reject(new Error('ağ')) });
        denetim.setLabels(true);
        await flush();
        expect(store.get().labels).toBe(false);
        expect(store.get().toast).toEqual({ metin: 'Yer adları yüklenemedi.', acik: true });
    });

    it('starts with all four label groups on, as a copy of the defaults', () => {
        const { store } = setup();
        expect(store.get().labelToggles).toEqual({ ilce: true, semt: true, street: true, yapi: true });
        expect(store.get().labelToggles).not.toBe(DEFAULT_LABEL_TOGGLES);
    });

    it('toggles any group immutably and ignores unknown ids', () => {
        const { store, denetim } = setup();
        for (const { id } of LABEL_GROUPS) {
            const before = store.get().labelToggles;
            denetim.toggleLabelGroup(id);
            const after = store.get().labelToggles;
            expect(after[id]).toBe(false);
            expect(before[id]).toBe(true);
            expect(after).not.toBe(before);
            Object.keys(before)
                .filter(key => key !== id)
                .forEach(key => expect(after[key]).toBe(before[key]));
            denetim.toggleLabelGroup(id);
            expect(store.get().labelToggles[id]).toBe(true);
        }
        const before = store.get();
        denetim.toggleLabelGroup('yok');
        expect(store.get()).toBe(before);
    });

    it('refreshes labels from cached places on a group change without loading or updating the link', async () => {
        const { store, harita, denetim, loadPlaces, onLinkChange } = setup();
        denetim.setLabels(true);
        await flush();
        harita.setLabels.mockClear();
        loadPlaces.mockClear();
        onLinkChange.mockClear();

        denetim.toggleLabelGroup('street');
        expect(store.get().labels).toBe(true);
        expect(store.get().labelToggles).toEqual({ ilce: true, semt: true, street: false, yapi: true });
        expect(harita.setLabels).toHaveBeenCalledTimes(1);
        expect(harita.setLabels).toHaveBeenCalledWith(true, [PLACE], {
            ilce: true, semt: true, street: false, yapi: true
        });
        expect(loadPlaces).not.toHaveBeenCalled();
        expect(onLinkChange).not.toHaveBeenCalled();
    });

    it('keeps group preferences while labels are off and applies them when they return', async () => {
        const { store, harita, denetim, onLinkChange } = setup();
        denetim.setLabels(true);
        await flush();
        denetim.setLabels(false);
        expect(harita.setLabels).toHaveBeenLastCalledWith(false);
        harita.setLabels.mockClear();
        onLinkChange.mockClear();

        const before = store.get().labelToggles;
        denetim.toggleLabelGroup('ilce');
        expect(store.get().labels).toBe(false);
        expect(store.get().labelToggles).toEqual({ ilce: false, semt: true, street: true, yapi: true });
        expect(store.get().labelToggles).not.toBe(before);
        expect(harita.setLabels).not.toHaveBeenCalled();
        expect(onLinkChange).not.toHaveBeenCalled();

        denetim.setLabels(true);
        expect(onLinkChange).toHaveBeenCalledTimes(1);
        await flush();
        expect(store.get().labels).toBe(true);
        expect(store.get().labelToggles).toEqual({ ilce: false, semt: true, street: true, yapi: true });
        expect(harita.setLabels).toHaveBeenCalledWith(true, [PLACE], {
            ilce: false, semt: true, street: true, yapi: true
        });
    });

    it('applies group changes made while places are loading when the list arrives', async () => {
        let arrive;
        const { store, harita, denetim, onLinkChange } = setup({
            places: () => new Promise(resolve => { arrive = resolve; })
        });
        denetim.setLabels(true);
        onLinkChange.mockClear();
        denetim.toggleLabelGroup('yapi');
        expect(store.get().labelToggles.yapi).toBe(false);
        expect(harita.setLabels).not.toHaveBeenCalled();
        expect(onLinkChange).not.toHaveBeenCalled();

        arrive({ places: [PLACE] });
        await flush();
        expect(harita.setLabels).toHaveBeenCalledTimes(1);
        expect(harita.setLabels).toHaveBeenCalledWith(true, [PLACE], {
            ilce: true, semt: true, street: true, yapi: false
        });
        expect(onLinkChange).not.toHaveBeenCalled();
    });
});

describe('coverage after navigation', () => {
    const geolocation = done => done({ coords: { longitude: 32.8, latitude: 39.9 } });

    it('shows the notice after a chosen search place moves off the sheet', async () => {
        const { store, harita, denetim } = setup();
        denetim.selectSheets([singleId]);
        denetim.openSurface('arama');
        await flush();
        const [found] = denetim.search('kizilay');
        harita.coverage.mockReturnValue({ cover: 0, shown: 0 });
        denetim.choosePlace(found);
        denetim.mapMoved({ programmatic: true });
        expect(store.get().offscreen).toBe(true);
        harita.coverage.mockReturnValue({ cover: 0.5, shown: 0.5 });
        denetim.choosePlace(found);
        denetim.mapMoved({ programmatic: true });
        expect(store.get().offscreen).toBe(false);
    });

    it('shows the notice after a successful location move', () => {
        const { store, harita, denetim } = setup({ geolocation: { getCurrentPosition: geolocation } });
        denetim.selectSheets([singleId]);
        harita.coverage.mockReturnValue({ cover: 0, shown: 0 });
        denetim.locate();
        denetim.mapMoved({ programmatic: true });
        expect(store.get().offscreen).toBe(true);
    });

    it('never lets an automatic fit create a notice, but lets it clear one', () => {
        const { store, harita, denetim } = setup();
        denetim.selectSheets([singleId]);
        harita.coverage.mockReturnValue({ cover: 0, shown: 0 });
        denetim.mapMoved({ programmatic: true });
        expect(store.get().offscreen).toBe(false);
        denetim.mapMoved({ programmatic: false });
        expect(store.get().offscreen).toBe(true);
        harita.coverage.mockReturnValue({ cover: 0.5, shown: 0.5 });
        denetim.mapMoved({ programmatic: true });
        expect(store.get().offscreen).toBe(false);
    });

    it('handles a synchronous go completion', () => {
        const { store, harita, denetim } = setup();
        denetim.selectSheets([singleId]);
        harita.coverage.mockReturnValue({ cover: 0, shown: 0 });
        harita.go.mockImplementation(() => denetim.mapMoved({ programmatic: true }));
        denetim.choosePlace(PLACE);
        expect(store.get().offscreen).toBe(true);
    });

    it('drops navigation intent when a newer action supersedes it', () => {
        const { store, harita, denetim } = setup();
        denetim.selectSheets([singleId]);
        denetim.choosePlace(PLACE);
        harita.coverage.mockReturnValue({ cover: 0, shown: 0 });
        denetim.selectSheets([ids1939[0]]);
        denetim.mapMoved({ programmatic: true });
        expect(store.get().offscreen).toBe(false);
    });
});

describe('home view', () => {
    it('closes the menu, clears an off-screen notice and keeps the selection', () => {
        const { store, harita, denetim, onLinkChange } = setup();
        denetim.selectSheets([singleId]);
        harita.coverage.mockReturnValue({ cover: 0, shown: 0 });
        denetim.mapMoved({ programmatic: false });
        expect(store.get().offscreen).toBe(true);
        denetim.openSurface('menu');
        const before = secimler(store.get());
        onLinkChange.mockClear();

        denetim.home();
        expect(store.get().surface).toBe(null);
        expect(store.get().offscreen).toBe(false);
        expect(secimler(store.get())).toEqual(before);
        expect(store.get().sheets).toEqual([singleId]);
        expect(harita.home).toHaveBeenCalledTimes(1);
        expect(harita.go).not.toHaveBeenCalled();
        expect(onLinkChange).not.toHaveBeenCalled();
    });

    it('never raises the notice when home completes synchronously after navigation', () => {
        const { store, harita, denetim } = setup();
        denetim.selectSheets([singleId]);
        denetim.choosePlace(PLACE);
        harita.coverage.mockReturnValue({ cover: 0, shown: 0 });
        harita.home.mockImplementation(() => denetim.mapMoved({ programmatic: true }));

        denetim.home();
        expect(store.get().offscreen).toBe(false);
        expect(harita.home).toHaveBeenCalledTimes(1);
        expect(harita.go).toHaveBeenCalledTimes(1);
    });

    it('never raises the notice when home completes later after navigation', () => {
        const { store, harita, denetim } = setup();
        denetim.selectSheets([singleId]);
        denetim.choosePlace(PLACE);
        harita.coverage.mockReturnValue({ cover: 0, shown: 0 });

        denetim.home();
        expect(store.get().offscreen).toBe(false);
        denetim.mapMoved({ programmatic: true });
        expect(store.get().offscreen).toBe(false);
    });

    it('cancels a pending location request', () => {
        let answer;
        const { harita, denetim } = setup({
            geolocation: { getCurrentPosition: done => { answer = done; } }
        });
        denetim.locate();
        denetim.home();
        answer({ coords: { longitude: 32.8, latitude: 39.9 } });
        expect(harita.setMe).not.toHaveBeenCalled();
        expect(harita.go).not.toHaveBeenCalled();
        expect(harita.home).toHaveBeenCalledTimes(1);
    });
});

describe('location', () => {
    const at = { getCurrentPosition: done => done({ coords: { longitude: 32.8, latitude: 39.9 } }) };

    it('marks the place and goes there', () => {
        const { harita, denetim } = setup({ geolocation: at });
        denetim.locate();
        expect(harita.setMe).toHaveBeenCalledWith([32.8, 39.9]);
        expect(harita.go).toHaveBeenCalledWith([32.8, 39.9], 15);
    });

    it('explains why it cannot', () => {
        const outside = setup({ geolocation: at });
        outside.harita.isInsideCity = () => false;
        outside.denetim.locate();
        expect(outside.store.get().toast.metin).toBe('Konumunuz haritanın kapsadığı alanın dışında.');
        expect(outside.harita.go).not.toHaveBeenCalled();
        const none = setup();
        none.denetim.locate();
        expect(none.store.get().toast.metin).toBe('Konum alınamadı.');
    });

    const waiting = () => {
        const calls = [];
        return {
            calls,
            geolocation: { getCurrentPosition: (success, failure, options) => calls.push({ success, failure, options }) }
        };
    };

    it('ignores a location answer overtaken by choosing a place', () => {
        const geo = waiting();
        const { store, harita, denetim } = setup({ geolocation: geo.geolocation });
        denetim.locate();
        const first = geo.calls[0];
        denetim.choosePlace(PLACE);
        first.success({ coords: { longitude: 32.8, latitude: 39.9 } });
        first.failure(new Error('yok'));
        expect(harita.setMe).not.toHaveBeenCalled();
        expect(harita.go).toHaveBeenCalledTimes(1);
        expect(store.get().toast.acik).toBe(false);
    });

    it('keeps only the newest of two location requests', () => {
        const geo = waiting();
        const { store, harita, denetim } = setup({ geolocation: geo.geolocation });
        denetim.locate();
        denetim.locate();
        const [first, second] = geo.calls;
        second.success({ coords: { longitude: 32.81, latitude: 39.91 } });
        first.success({ coords: { longitude: 32.8, latitude: 39.9 } });
        first.failure(new Error('yok'));
        expect(harita.setMe).toHaveBeenCalledTimes(1);
        expect(harita.setMe).toHaveBeenCalledWith([32.81, 39.91]);
        expect(harita.go).toHaveBeenCalledTimes(1);
        expect(harita.go).toHaveBeenCalledWith([32.81, 39.91], 15);
        expect(store.get().toast.acik).toBe(false);
    });

    it('ignores a location answer after a manual move, but not after a fit', () => {
        const moved = waiting();
        const manual = setup({ geolocation: moved.geolocation });
        manual.denetim.locate();
        manual.denetim.mapMoved({ programmatic: false });
        moved.calls[0].success({ coords: { longitude: 32.8, latitude: 39.9 } });
        moved.calls[0].failure(new Error('yok'));
        expect(manual.harita.setMe).not.toHaveBeenCalled();
        expect(manual.harita.go).not.toHaveBeenCalled();
        expect(manual.store.get().toast.acik).toBe(false);

        const dragging = waiting();
        const drag = setup({ geolocation: dragging.geolocation });
        drag.denetim.locate();
        drag.harita.map.fire('movestart', { originalEvent: { type: 'pointerdown' } });
        dragging.calls[0].success({ coords: { longitude: 32.8, latitude: 39.9 } });
        expect(drag.harita.setMe).not.toHaveBeenCalled();

        const fitting = waiting();
        const fit = setup({ geolocation: fitting.geolocation });
        fit.denetim.locate();
        fit.harita.map.fire('movestart', {});
        fit.denetim.mapMoved({ programmatic: true });
        fitting.calls[0].success({ coords: { longitude: 32.8, latitude: 39.9 } });
        expect(fit.harita.setMe).toHaveBeenCalledWith([32.8, 39.9]);
        expect(fit.harita.go).toHaveBeenCalledWith([32.8, 39.9], 15);
    });

    it('still goes to the location when only the size of the map changed', () => {
        const geo = waiting();
        const { denetim, harita } = setup({ geolocation: geo.geolocation });
        denetim.locate();
        harita.map.fire('movestart', {});
        denetim.mapMoved({ programmatic: false, resized: true });
        geo.calls[0].success({ coords: { longitude: 32.8, latitude: 39.9 } });
        expect(harita.go).toHaveBeenCalledWith([32.8, 39.9], 15);
    });

    it('ignores location answers after destruction and removes its listener', () => {
        const geo = waiting();
        const { store, harita, denetim } = setup({ geolocation: geo.geolocation });
        denetim.locate();
        denetim.destroy();
        expect(harita.map.off).toHaveBeenCalledWith('movestart', expect.any(Function));
        geo.calls[0].success({ coords: { longitude: 32.8, latitude: 39.9 } });
        geo.calls[0].failure(new Error('yok'));
        expect(harita.setMe).not.toHaveBeenCalled();
        expect(harita.go).not.toHaveBeenCalled();
        expect(store.get().toast.acik).toBe(false);
    });
});

describe('toast', () => {
    it('stays its full time after the last message', async () => {
        const { store, denetim } = setup();
        await denetim.shareLink();
        expect(store.get().toast).toEqual({ metin: 'Bağlantı kopyalandı.', acik: true });
        vi.advanceTimersByTime(TOAST_MS - 100);
        await denetim.shareLink();
        vi.advanceTimersByTime(TOAST_MS - 100);
        expect(store.get().toast.acik).toBe(true);
        vi.advanceTimersByTime(100);
        expect(store.get().toast.acik).toBe(false);
    });

    it('says when the link could not be copied or shared', async () => {
        const failed = setup({ shareResult: SHARE_RESULT.FAILED });
        await failed.denetim.shareLink();
        expect(failed.store.get().toast.metin).toBe('Bağlantı kopyalanamadı.');

        const rejected = setup({ shareCurrentView: () => Promise.reject(new Error('ağ')) });
        await rejected.denetim.shareLink();
        expect(rejected.store.get().toast.metin).toBe('Bağlantı kopyalanamadı.');
    });

    it('stays quiet after a native share or a cancelled share', async () => {
        for (const result of [SHARE_RESULT.SHARED, SHARE_RESULT.CANCELLED]) {
            const { store, denetim } = setup({ shareResult: result });
            await denetim.shareLink();
            expect(store.get().toast).toEqual({ metin: '', acik: false });
        }
    });

    it('calls the injected share function synchronously during shareLink', async () => {
        const order = [];
        const { store, denetim, shareCurrentView } = setup({
            shareCurrentView: () => {
                order.push('share');
                return Promise.resolve(SHARE_RESULT.COPIED);
            }
        });
        denetim.openSurface('menu');
        const pending = denetim.shareLink();
        expect(order).toEqual(['share']);
        expect(shareCurrentView).toHaveBeenCalledTimes(1);
        expect(store.get().surface).toBe(null);
        expect(typeof pending.then).toBe('function');
        await pending;
        expect(store.get().toast).toEqual({ metin: 'Bağlantı kopyalandı.', acik: true });
    });
});

describe('start', () => {
    const link = { view: {}, stop: Y1939, sheets: ids1939.slice(0, 2), opacity: 70, divider: 30, labels: false };

    it('shows the linked sheets with the camera of the link', async () => {
        const { store, harita, denetim, open } = setup();
        denetim.start(link);
        expect(store.get()).toMatchObject({ index: Y1939, opacity: 70, compare: true, divider: 30, ready: false });
        open();
        await flush();
        // Several sheets of a together year in an old link: the year together.
        expect(shown(harita.commit.mock.calls[0]).sort()).toEqual(pile1939.slice().sort());
        expect(harita.commit.mock.calls[0][1]).toEqual({ camera: 'never', odak: drawOrder(pile1939.map(layerById)) });
        expect(harita.setOpacity).toHaveBeenCalledWith(
            Object.fromEntries(pile1939.map(id => [id, 0.7]))
        );
        expect(harita.setCompare).toHaveBeenCalledWith(true);
        expect(store.get().ready).toBe(true);
    });

    it('follows the visitor who moved the ruler before the map was ready', async () => {
        const { harita, denetim, open } = setup();
        denetim.start(link);
        denetim.preview(SINGLE);
        open();
        await flush();
        expect(shown(harita.commit.mock.calls[0])).toEqual([singleId]);
        expect(harita.commit.mock.calls[0][1]).toEqual({ camera: 'auto', odak: [layerById(singleId)] });
    });

    it('[R2] a link with one sheet of a together year shows it alone and keeps it as the pick', async () => {
        const { store, denetim } = setup();
        denetim.start({ ...link, sheets: [ids1939[2]] });
        expect(store.get()).toMatchObject({ index: Y1939, sheets: [ids1939[2]], picks: { 1939: [ids1939[2]] } });
    });

    it('opens a link with only a year as the ruler would, and stays at today without a link', async () => {
        const year = setup();
        year.denetim.start({ ...link, sheets: [], opacity: null, divider: null });
        expect(year.store.get().sheets).toEqual(pile1939);
        const turns = setup();
        turns.denetim.start({ ...link, stop: Y1928, sheets: [], opacity: null, divider: null });
        expect(turns.store.get().sheets).toHaveLength(1);
        expect(year.store.get().opacity).toBe(100);
        const plain = setup();
        plain.denetim.start(null);
        expect(plain.store.get().index).toBe(TODAY);
    });

    it('fetches the small pictures once the map is idle, unless it is gone', async () => {
        const { harita, denetim, open, idle } = setup();
        denetim.start(null);
        open();
        await flush();
        idle.forEach(callback => callback());
        vi.advanceTimersByTime(PREFETCH_DELAY_MS - 1);
        expect(harita.prefetch).not.toHaveBeenCalled();
        vi.advanceTimersByTime(1);
        expect(harita.prefetch).toHaveBeenCalledTimes(1);

        const gone = setup();
        gone.denetim.start(null);
        gone.denetim.destroy();
        gone.open();
        await flush();
        expect(gone.harita.commit).not.toHaveBeenCalled();
    });
});

describe('opening old share links', () => {
    const A = 'ibrahimsaricicek-1940';
    const B = 'ibrahimsaricicek-1950';
    const P = 'ankara-jansen-22584';
    const Q = 'ankara-jansen-4000';
    const U = 'ibrahimsaricicek-havaUlus';
    const K = 'ibrahimsaricicek-havaKizilay';
    const Y1940 = stopIndexByKey('1940');
    const Y1950 = stopIndexByKey('1950');
    const Y1928 = stopIndexByKey('1928');
    const prefix = '#v=1&m=14/39.93/32.85&';
    const rows = [
        { name: 'opens today from c=t', suffix: `l=${A}*40&c=t`, stop: TODAY, sheets: [], opacity: 100, compare: false, divider: 50 },
        { name: 'opens today with labels on', suffix: `l=${A},${B}&y=1940&c=t&n=1`, stop: TODAY, sheets: [], opacity: 100, compare: false, divider: 50, labels: true },
        { name: 'uses the explicit cl sheet and its opacity in a swipe', suffix: `l=${A}*35,${B}*80&c=s40&cl=${A}`, stop: Y1940, sheets: [A], opacity: 35, compare: true, divider: 40 },
        { name: 'prefers explicit cl over a matching active year', suffix: `l=${A}*35,${B}*80&y=1950&c=s40&cl=${A}`, stop: Y1940, sheets: [A], opacity: 35, compare: true, divider: 40 },
        { name: 'ignores unknown cl and uses the top layer year', suffix: `l=${A},${B}&c=s40&cl=unknown`, stop: Y1950, sheets: [B], opacity: 100, compare: true, divider: 40 },
        { name: 'picks the last listed sheet of a take-turns year with its opacity', suffix: `l=${P}*20,${Q}*80`, stop: Y1928, sheets: [Q], opacity: 80, compare: false, divider: 50 },
        { name: 'keeps URL order when picking the last take-turns sheet', suffix: `l=${Q}*80,${P}*20`, stop: Y1928, sheets: [P], opacity: 20, compare: false, divider: 50 },
        { name: 'defaults the last take-turns sheet opacity to 100', suffix: `l=${P}*20,${Q}`, stop: Y1928, sheets: [Q], opacity: 100, compare: false, divider: 50 },
        { name: 'opens every year of an old multi-year link, the top one on the ruler', lower: [A], suffix: `l=${A}*25,${B}*65`, stop: Y1950, sheets: [B], opacity: 65, compare: false, divider: 50 },
        { name: 'a two-photo 1939 subset intentionally opens all three photographs', suffix: `l=${U}*35,${K}*75`, stop: Y1939, sheets: pile1939, opacity: 75, compare: false, divider: 50 },
        { name: 'a two-photo 1939 swipe opens all three photographs', suffix: `l=${U}*35,${K}*75&c=s30`, stop: Y1939, sheets: pile1939, opacity: 75, compare: true, divider: 30 },
        { name: 'explicit 1939 cl opens only that photograph', suffix: `l=${U}*35,${K}*75&c=s30&cl=${U}`, stop: Y1939, sheets: [U], opacity: 35, compare: true, divider: 30 },
        { name: 'reads a short name with opacity in a swipe', suffix: 'l=1940*70&c=s45', stop: Y1940, sheets: [A], opacity: 70, compare: true, divider: 45 },
        { name: 'reads a short name of one sheet in a together year', suffix: 'l=1939-kizilay', stop: Y1939, sheets: [K], opacity: 100, compare: false, divider: 50 },
        { name: 'keeps year-only opacity, swipe divider and together year', suffix: 'y=1939&o=65&c=s72', stop: Y1939, sheets: pile1939, opacity: 65, compare: true, divider: 72 },
        { name: 'reads c=o as opacity comparison without a swipe', suffix: `l=${A}*80&c=o`, stop: Y1940, sheets: [A], opacity: 80, compare: false, divider: 50 }
    ];

    rows.forEach(row => {
        it(row.name, async () => {
            const { denetim, store, harita, open } = setup();
            const pending = denetim.start(okuBaglanti(prefix + row.suffix));
            open();
            await pending;
            const state = store.get();
            expect(state.index).toBe(row.stop);
            expect(state.sheets).toEqual(row.sheets);
            expect(state.opacity).toBe(row.opacity);
            expect(state.compare).toBe(row.compare);
            expect(state.divider).toBe(row.divider);
            expect(state.labels).toBe(Boolean(row.labels));
            expect(state.ready).toBe(true);
            const expectedPicks = row.sheets.length === 1 ? { [STOPS[row.stop].key]: row.sheets } : {};
            expect(state.picks).toEqual(expectedPicks);
            expect(harita.commit).toHaveBeenCalledTimes(1);
            const [layers, options] = harita.commit.mock.calls[0];
            const lower = (row.lower || []).map(layerById);
            expect(layers).toEqual([...lower, ...drawOrder(row.sheets.map(layerById))]);
            expect(options).toEqual({ camera: 'never', odak: drawOrder(row.sheets.map(layerById)) });
        });
    });
});

describe('several years at once', () => {
    const Y1940 = stopIndexByKey('1940');
    const Y1950 = stopIndexByKey('1950');
    const firstOf = index => STOPS[index].layers[0].id;
    const A1940 = firstOf(Y1940);
    const A1950 = firstOf(Y1950);
    const ids1928 = STOPS[Y1928].layers.map(layer => layer.id);
    const drawnIds = state => cizilenler(state).map(layer => layer.id);
    const lastCall = mock => mock.mock.calls[mock.mock.calls.length - 1];
    const calledBefore = (first, second) => {
        const a = first.mock.invocationCallOrder[first.mock.calls.length - 1];
        const b = second.mock.invocationCallOrder[second.mock.calls.length - 1];
        return a < b;
    };
    const linkBase = {
        view: { center: [32.85, 39.93], zoom: 14 },
        stop: Y1940,
        sheets: [A1940],
        opacity: 70,
        divider: null,
        labels: false
    };
    // 1940 below, 1950 on the ruler at half strength.
    const withTwo = () => {
        const ctx = setup();
        ctx.denetim.selectSheets([A1940]);
        ctx.denetim.addSelection([A1950]);
        return ctx;
    };
    // 1940, 1950, 1928 bottom first, each at a strength of its own.
    const withThree = () => {
        const ctx = setup();
        ctx.denetim.selectSheets([A1940]);
        ctx.denetim.setOpacity(80);
        ctx.denetim.addSelection([A1950]);
        ctx.denetim.addSelection([firstOf(Y1928)]);
        ctx.denetim.setOpacity(30);
        return ctx;
    };

    it('draws all selections bottom first and hands the top as odak', () => {
        const { store, harita, denetim } = setup();
        denetim.selectSheets([A1940]);
        denetim.addSelection([A1950]);
        expect(drawnIds(store.get())).toEqual([A1940, A1950]);
        expect(shown(lastCall(harita.commit))).toEqual([A1940, A1950]);
        expect(lastCall(harita.commit)[1]).toEqual({ camera: 'auto', odak: [layerById(A1950)] });

        denetim.preview(Y1939);
        const state = store.get();
        expect(shown(lastCall(harita.preview))).toEqual(drawnIds(state));
        expect(lastCall(harita.preview)[1]).toEqual({
            odak: drawOrder(state.sheets.map(layerById).filter(Boolean))
        });

        denetim.showSheets();
        expect(shown(lastCall(harita.fit))).toEqual(drawnIds(state));

        denetim.toggleCompare();
        expect(shown(lastCall(harita.span))).toEqual(drawnIds(state));
    });

    it('sets each sheet opacity before preview and commit, except while today is shown', () => {
        const { store, harita, denetim } = setup();
        denetim.preview(SINGLE);
        expect(lastCall(harita.setOpacity)[0]).toEqual(saydamliklar(store.get()));
        expect(calledBefore(harita.setOpacity, harita.preview)).toBe(true);

        harita.setOpacity.mockClear();
        harita.commit.mockClear();
        denetim.commit(SINGLE, { final: true });
        expect(lastCall(harita.setOpacity)[0]).toEqual(saydamliklar(store.get()));
        expect(calledBefore(harita.setOpacity, harita.commit)).toBe(true);

        harita.setOpacity.mockClear();
        harita.preview.mockClear();
        harita.commit.mockClear();
        denetim.preview(TODAY);
        expect(harita.setOpacity).not.toHaveBeenCalled();
        denetim.commit(TODAY, { final: true });
        expect(harita.setOpacity).not.toHaveBeenCalled();

        denetim.selectSheets([A1940]);
        expect(lastCall(harita.setOpacity)[0]).toEqual(saydamliklar(store.get()));
        expect(calledBefore(harita.setOpacity, harita.commit)).toBe(true);

        harita.setOpacity.mockClear();
        harita.commit.mockClear();
        denetim.addSelection([A1950]);
        expect(lastCall(harita.setOpacity)[0]).toEqual(saydamliklar(store.get()));
        expect(calledBefore(harita.setOpacity, harita.commit)).toBe(true);

        harita.setOpacity.mockClear();
        harita.commit.mockClear();
        denetim.removeSelection(Y1940);
        expect(lastCall(harita.setOpacity)[0]).toEqual(saydamliklar(store.get()));
        expect(calledBefore(harita.setOpacity, harita.commit)).toBe(true);

        harita.setOpacity.mockClear();
        harita.commit.mockClear();
        denetim.onlyTop();
        expect(lastCall(harita.setOpacity)[0]).toEqual(saydamliklar(store.get()));
        expect(calledBefore(harita.setOpacity, harita.commit)).toBe(true);
    });

    it('sets opacity before the first commit of a link, and skips it for a plain visit', async () => {
        const linked = setup();
        const pending = linked.denetim.start({ ...linkBase, altta: [] });
        linked.open();
        await pending;
        expect(lastCall(linked.harita.setOpacity)[0]).toEqual(saydamliklar(linked.store.get()));
        expect(calledBefore(linked.harita.setOpacity, linked.harita.commit)).toBe(true);

        const plain = setup();
        const ready = plain.denetim.start(null);
        plain.open();
        await ready;
        expect(plain.harita.setOpacity).not.toHaveBeenCalled();
    });

    it('keeps the divider key over all drawn years and corrects the divider when a lower one leaves', () => {
        const { store, harita, denetim } = withTwo();
        denetim.toggleCompare();
        denetim.setDivider(8);
        harita.span.mockReturnValue([17, 100]);
        denetim.removeSelection(Y1940);
        expect(store.get().altta).toEqual([]);
        expect(store.get().divider).toBe(58.5);
        expect(shown(lastCall(harita.span))).toEqual([A1950]);
    });

    it('keeps lower years while the ruler passes over them and over today, and restores them on leaving', () => {
        const { store, denetim } = withTwo();
        const lower = store.get().altta[0];
        expect(lower).toEqual({ index: Y1940, sheets: [A1940], opacity: 100 });

        denetim.preview(Y1940);
        expect(store.get().altta).toEqual([lower]);
        expect(secimler(store.get()).map(secim => secim.index)).toEqual([Y1940]);

        denetim.preview(Y1950);
        expect(secimler(store.get()).map(secim => [secim.index, secim.opacity]))
            .toEqual([[Y1940, 100], [Y1950, 50]]);

        denetim.preview(TODAY);
        expect(store.get().altta).toEqual([lower]);
        expect(secimler(store.get())).toEqual([]);

        denetim.preview(Y1950);
        expect(secimler(store.get()).map(secim => [secim.index, secim.opacity]))
            .toEqual([[Y1940, 100], [Y1950, 50]]);
    });

    it('rescues the camera with several years on commit and clears lower years only on a final commit at today', () => {
        const multi = withTwo();
        multi.harita.commit.mockClear();
        multi.denetim.commit(Y1950, { final: true });
        expect(lastCall(multi.harita.commit)[1]).toEqual({ camera: 'rescue', odak: [layerById(A1950)] });

        multi.denetim.preview(TODAY);
        multi.denetim.commit(TODAY, { final: false });
        expect(multi.store.get().altta).toEqual([{ index: Y1940, sheets: [A1940], opacity: 100 }]);

        multi.denetim.commit(TODAY, { final: true });
        expect(multi.store.get().altta).toEqual([]);
        expect(multi.store.get().opacity).toBe(100);

        const direct = withTwo();
        direct.denetim.commit(TODAY, { final: true });
        expect(direct.store.get().altta).toEqual([]);
        expect(direct.store.get().opacity).toBe(100);

        const noLower = setup();
        noLower.denetim.selectSheets([singleId]);
        noLower.denetim.setOpacity(60);
        noLower.denetim.preview(TODAY);
        noLower.denetim.commit(TODAY, { final: true });
        expect(noLower.store.get().altta).toEqual([]);
        expect(noLower.store.get().opacity).toBe(60);
    });

    it('keeps lower years for the chooser and for a whole year together, and clears them when alone', () => {
        const chooser = withTwo();
        const lower = chooser.store.get().altta;
        chooser.denetim.selectSheets([firstOf(Y1928)]);
        expect(chooser.store.get().index).toBe(Y1928);
        expect(chooser.store.get().altta).toEqual(lower);
        expect(secimler(chooser.store.get()).map(secim => secim.index)).toEqual([Y1940, Y1928]);

        const together = withTwo();
        together.denetim.selectTogether(Y1939);
        expect(together.store.get().index).toBe(Y1939);
        expect(together.store.get().sheets).toEqual(pile1939);
        expect(together.store.get().altta).toEqual([{ index: Y1940, sheets: [A1940], opacity: 100 }]);

        const alone = withTwo();
        alone.denetim.selectSheets([firstOf(Y1928)], { alone: true });
        expect(alone.store.get().index).toBe(Y1928);
        expect(alone.store.get().sheets).toEqual([firstOf(Y1928)]);
        expect(alone.store.get().altta).toEqual([]);
        expect(alone.store.get().opacity).toBe(100);
        expect(shown(lastCall(alone.harita.commit))).toEqual([firstOf(Y1928)]);

        const aloneYear = withTwo();
        aloneYear.denetim.selectSheets([ids1939[2], ids1939[0]], { alone: true });
        expect(aloneYear.store.get().index).toBe(Y1939);
        expect(aloneYear.store.get().sheets).toEqual(pile1939);
        expect(aloneYear.store.get().altta).toEqual([]);
        expect(aloneYear.store.get().opacity).toBe(100);

        const noLower = setup();
        noLower.denetim.selectSheets([A1940]);
        noLower.denetim.setOpacity(40);
        noLower.denetim.selectSheets([A1950], { alone: true });
        expect(noLower.store.get().altta).toEqual([]);
        expect(noLower.store.get().opacity).toBe(40);
    });

    it('adds another year on top at half strength, keeping the visible years below', () => {
        const { store, harita, denetim } = setup();
        denetim.selectSheets([A1940]);
        denetim.setOpacity(70);
        harita.setOpacity.mockClear();
        harita.commit.mockClear();

        denetim.addSelection([A1950]);
        const state = store.get();
        expect(state.index).toBe(Y1950);
        expect(state.sheets).toEqual([A1950]);
        expect(state.opacity).toBe(50);
        expect(state.altta).toEqual([{ index: Y1940, sheets: [A1940], opacity: 70 }]);
        expect(state.picks['1940']).toEqual([A1940]);
        expect(state.picks['1950']).toEqual([A1950]);
        expect(state.surface).toBe('opak');
        expect(drawnIds(state)).toEqual([A1940, A1950]);
        expect(shown(lastCall(harita.commit))).toEqual([A1940, A1950]);
        expect(lastCall(harita.commit)[1]).toEqual({ camera: 'auto', odak: [layerById(A1950)] });
        expect(lastCall(harita.setOpacity)[0]).toEqual({ [A1940]: 0.7, [A1950]: 0.5 });
        expect(lastCall(harita.setOpacity)[0]).toEqual(saydamliklar(state));
        expect(calledBefore(harita.setOpacity, harita.commit)).toBe(true);
    });

    it('adds a together year whole and a take-turns year as its first sheet', () => {
        const together = setup();
        together.denetim.selectSheets([A1940]);
        together.denetim.addSelection([ids1939[2], ids1939[0]]);
        expect(together.store.get()).toMatchObject({ index: Y1939, sheets: pile1939, opacity: 50 });
        expect(together.store.get().picks['1939']).toBeUndefined();
        expect(together.store.get().altta).toEqual([{ index: Y1940, sheets: [A1940], opacity: 100 }]);

        const turns = setup();
        turns.denetim.selectSheets([A1940]);
        turns.denetim.addSelection([ids1928[3], ids1928[1], ids1928[3]]);
        expect(turns.store.get()).toMatchObject({ index: Y1928, sheets: [ids1928[1]], opacity: 50 });
        expect(turns.store.get().picks['1928']).toEqual([ids1928[1]]);
    });

    it('ignores an add with no valid sheet, an already visible year, or a fourth year', () => {
        const none = setup();
        const beforeNone = none.store.get();
        none.denetim.addSelection(['yok']);
        none.denetim.addSelection([]);
        expect(none.store.get()).toBe(beforeNone);
        expect(none.harita.commit).not.toHaveBeenCalled();

        const same = withTwo();
        same.harita.setOpacity.mockClear();
        same.harita.commit.mockClear();
        const beforeSame = same.store.get();
        same.denetim.addSelection([A1950]);
        same.denetim.addSelection([A1940]);
        expect(same.store.get()).toBe(beforeSame);
        expect(same.harita.setOpacity).not.toHaveBeenCalled();
        expect(same.harita.commit).not.toHaveBeenCalled();

        const full = setup();
        full.denetim.selectSheets([A1940]);
        full.denetim.addSelection([A1950]);
        full.denetim.addSelection([firstOf(Y1928)]);
        expect(secimler(full.store.get())).toHaveLength(EN_COK);
        full.harita.commit.mockClear();
        const beforeFull = full.store.get();
        full.denetim.addSelection([firstOf(Y1939)]);
        expect(full.store.get()).toBe(beforeFull);
        expect(full.harita.commit).not.toHaveBeenCalled();
    });

    it('acts like the chooser when nothing is on the map', () => {
        const fresh = setup();
        fresh.denetim.addSelection([A1940]);
        expect(fresh.store.get()).toMatchObject({
            index: Y1940,
            sheets: [A1940],
            opacity: 100,
            altta: [],
            surface: null
        });
        expect(fresh.store.get().picks['1940']).toEqual([A1940]);
        expect(lastCall(fresh.harita.commit)[1]).toEqual({ camera: 'auto', odak: [layerById(A1940)] });

        const together = setup();
        together.denetim.addSelection([ids1939[2], ids1939[0]]);
        expect(together.store.get()).toMatchObject({ index: Y1939, sheets: pile1939, opacity: 100, altta: [] });
        expect(together.store.get().surface).toBe(null);
    });

    it('removes a lower year by filtering it, and drops hidden entries too', () => {
        const { store, harita, denetim } = setup();
        denetim.selectSheets([A1940]);
        denetim.setOpacity(80);
        denetim.addSelection([A1950]);
        denetim.addSelection([firstOf(Y1928)]);
        harita.setOpacity.mockClear();
        harita.commit.mockClear();

        denetim.removeSelection(Y1940);
        const state = store.get();
        expect(state.index).toBe(Y1928);
        expect(state.sheets).toEqual([firstOf(Y1928)]);
        expect(state.opacity).toBe(50);
        expect(state.altta.map(secim => secim.index)).toEqual([Y1950]);
        expect(drawnIds(state)).toEqual([A1950, firstOf(Y1928)]);
        expect(shown(lastCall(harita.commit))).toEqual([A1950, firstOf(Y1928)]);
        expect(lastCall(harita.commit)[1]).toEqual({ camera: 'never', odak: [layerById(firstOf(Y1928))] });
        expect(lastCall(harita.setOpacity)[0]).toEqual(saydamliklar(state));
        expect(calledBefore(harita.setOpacity, harita.commit)).toBe(true);

        const hidden = setup();
        hidden.denetim.selectSheets([A1940]);
        hidden.denetim.setOpacity(80);
        hidden.denetim.addSelection([A1950]);
        hidden.denetim.addSelection([firstOf(Y1928)]);
        hidden.denetim.preview(Y1950);
        expect(hidden.store.get().altta).toHaveLength(2);
        hidden.denetim.removeSelection(Y1940);
        expect(hidden.store.get().index).toBe(Y1950);
        expect(hidden.store.get().altta).toEqual([]);
    });

    it('removing the top promotes the next visible year with its sheets, opacity and pick', () => {
        const { store, harita, denetim } = setup();
        denetim.selectSheets([A1940]);
        denetim.setOpacity(80);
        denetim.addSelection([A1950]);
        denetim.addSelection([firstOf(Y1928)]);
        denetim.setOpacity(30);
        denetim.openSurface('bilgi');
        harita.setOpacity.mockClear();
        harita.commit.mockClear();

        denetim.removeSelection(Y1928);
        const state = store.get();
        expect(state.index).toBe(Y1950);
        expect(state.sheets).toEqual([A1950]);
        expect(state.opacity).toBe(50);
        expect(state.altta).toEqual([{ index: Y1940, sheets: [A1940], opacity: 80 }]);
        expect(state.picks['1950']).toEqual([A1950]);
        expect(state.surface).toBe('bilgi');
        expect(drawnIds(state)).toEqual([A1940, A1950]);
        expect(shown(lastCall(harita.commit))).toEqual([A1940, A1950]);
        expect(lastCall(harita.commit)[1]).toEqual({ camera: 'never', odak: [layerById(A1950)] });
        expect(lastCall(harita.setOpacity)[0]).toEqual(saydamliklar(state));
        expect(calledBefore(harita.setOpacity, harita.commit)).toBe(true);

        const year = setup();
        year.denetim.selectTogether(Y1939);
        year.denetim.addSelection([A1940]);
        year.store.set({ picks: { ...year.store.get().picks, 1939: [ids1939[0]] } });
        year.denetim.removeSelection(Y1940);
        expect(year.store.get().index).toBe(Y1939);
        expect(year.store.get().sheets).toEqual(pile1939);
        expect(year.store.get().opacity).toBe(100);
        expect(year.store.get().picks['1939']).toBeUndefined();
    });

    it('does nothing when fewer than two years are visible or the year is not among them', () => {
        const alone = setup();
        alone.denetim.selectSheets([A1940]);
        alone.harita.setOpacity.mockClear();
        alone.harita.commit.mockClear();
        const beforeAlone = alone.store.get();
        alone.denetim.removeSelection(Y1940);
        expect(alone.store.get()).toBe(beforeAlone);
        expect(alone.harita.setOpacity).not.toHaveBeenCalled();
        expect(alone.harita.commit).not.toHaveBeenCalled();

        const other = withTwo();
        other.harita.setOpacity.mockClear();
        other.harita.commit.mockClear();
        const beforeOther = other.store.get();
        other.denetim.removeSelection(Y1928);
        expect(other.store.get()).toBe(beforeOther);
        expect(other.harita.commit).not.toHaveBeenCalled();
    });

    it('onlyTop keeps just the ruler year at full strength without moving the camera', () => {
        const { store, harita, denetim } = setup();
        denetim.selectSheets([A1940]);
        denetim.addSelection([A1950]);
        denetim.addSelection([firstOf(Y1928)]);
        denetim.setOpacity(30);
        denetim.openSurface('bilgi');
        harita.setOpacity.mockClear();
        harita.commit.mockClear();

        denetim.onlyTop();
        const state = store.get();
        expect(state.index).toBe(Y1928);
        expect(state.sheets).toEqual([firstOf(Y1928)]);
        expect(state.opacity).toBe(100);
        expect(state.altta).toEqual([]);
        expect(state.surface).toBe('bilgi');
        expect(drawnIds(state)).toEqual([firstOf(Y1928)]);
        expect(shown(lastCall(harita.commit))).toEqual([firstOf(Y1928)]);
        expect(lastCall(harita.commit)[1]).toEqual({ camera: 'never', odak: [layerById(firstOf(Y1928))] });
        expect(lastCall(harita.setOpacity)[0]).toEqual(saydamliklar(state));
        expect(calledBefore(harita.setOpacity, harita.commit)).toBe(true);
    });

    it('changes one selection opacity per slider step with one store change, one map call and one link update', () => {
        const { store, harita, denetim, onLinkChange } = setup();
        denetim.selectSheets([A1940]);
        denetim.setOpacity(80);
        denetim.addSelection([A1950]);
        denetim.addSelection([firstOf(Y1928)]);
        const beforeAltta = store.get().altta;
        const heard = vi.fn();
        store.subscribe(heard);
        harita.setOpacity.mockClear();
        harita.commit.mockClear();
        onLinkChange.mockClear();

        denetim.setOpacity(35, Y1940);
        const state = store.get();
        expect(state.opacity).toBe(50);
        expect(state.altta[0]).toEqual({ index: Y1940, sheets: [A1940], opacity: 35 });
        expect(state.altta[1]).toBe(beforeAltta[1]);
        expect(beforeAltta[0].opacity).toBe(80);
        expect(state.altta).not.toBe(beforeAltta);
        expect(state.altta[0]).not.toBe(beforeAltta[0]);
        expect(heard).toHaveBeenCalledTimes(1);
        expect(harita.setOpacity).toHaveBeenCalledTimes(1);
        expect(harita.setOpacity).toHaveBeenCalledWith(saydamliklar(state));
        expect(harita.commit).not.toHaveBeenCalled();
        expect(onLinkChange).toHaveBeenCalledTimes(1);

        harita.setOpacity.mockClear();
        onLinkChange.mockClear();
        heard.mockClear();
        denetim.setOpacity(65);
        expect(store.get().opacity).toBe(65);
        expect(store.get().altta[0].opacity).toBe(35);
        expect(heard).toHaveBeenCalledTimes(1);
        expect(harita.setOpacity).toHaveBeenCalledTimes(1);
        expect(harita.setOpacity).toHaveBeenCalledWith(saydamliklar(store.get()));
        expect(onLinkChange).toHaveBeenCalledTimes(1);
    });

    it('keeps the failed sheet ids with the map status', () => {
        const { store, denetim } = setup();
        denetim.mapStatus({ loading: false, error: true, failed: 2, failedIds: ['a', 'b'] });
        expect(store.get()).toMatchObject({
            loading: false,
            error: true,
            failed: 2,
            failedIds: ['a', 'b']
        });
        denetim.mapStatus({ loading: true, error: false });
        expect(store.get()).toMatchObject({
            loading: true,
            error: false,
            failed: 0,
            failedIds: []
        });
    });

    it('raises the off-screen notice only when every visible year is off screen', () => {
        const { store, harita, denetim } = withTwo();
        const visible = secimler(store.get());
        const expectedCalls = visible.map(secim => secim.layers.map(layer => layer.id));
        harita.coverage.mockImplementation(layers => (
            layers.some(layer => layer.id === A1940)
                ? { cover: 0, shown: 0 }
                : { cover: 0.5, shown: 0.5 }
        ));
        denetim.mapMoved({ programmatic: false });
        expect(store.get().offscreen).toBe(false);
        expect(harita.coverage.mock.calls.map(call => call[0].map(layer => layer.id))).toEqual(expectedCalls);

        harita.coverage.mockReturnValue({ cover: 0, shown: 0 });
        denetim.mapMoved({ programmatic: false });
        expect(store.get().offscreen).toBe(true);

        harita.coverage.mockImplementation(layers => (
            layers.some(layer => layer.id === A1950)
                ? { cover: 0.5, shown: 0.5 }
                : { cover: 0, shown: 0 }
        ));
        denetim.mapMoved({ programmatic: false });
        expect(store.get().offscreen).toBe(false);
    });

    it('opens a link with lower years, dropping invalid, top, duplicate and older entries', async () => {
        const { store, harita, denetim, open } = setup();
        const pending = denetim.start({
            ...linkBase,
            altta: [
                { index: Y1928, sheets: [ids1928[0]], opacity: 60 },
                { index: Y1939, sheets: ['yok'], opacity: 70 },
                { index: Y1940, sheets: [A1940], opacity: 80 },
                { index: Y1950, sheets: [A1950], opacity: 65 },
                { index: Y1950, sheets: [A1950], opacity: 45 },
                { index: Y1939, sheets: [ids1939[0]], opacity: 30 }
            ]
        });
        open();
        await pending;
        const state = store.get();
        expect(state.index).toBe(Y1940);
        expect(state.sheets).toEqual([A1940]);
        expect(state.opacity).toBe(70);
        expect(state.picks).toEqual({ 1940: [A1940] });
        expect(state.altta).toEqual([
            { index: Y1950, sheets: [A1950], opacity: 45 },
            { index: Y1939, sheets: [ids1939[0]], opacity: 30 }
        ]);
        expect(drawnIds(state)).toEqual([A1950, ids1939[0], A1940]);
        expect(shown(lastCall(harita.commit))).toEqual([A1950, ids1939[0], A1940]);
        expect(lastCall(harita.commit)[1]).toEqual({ camera: 'never', odak: [layerById(A1940)] });
        expect(lastCall(harita.setOpacity)[0]).toEqual(saydamliklar(state));
        expect(calledBefore(harita.setOpacity, harita.commit)).toBe(true);

        const noStop = setup();
        const ready = noStop.denetim.start({
            ...linkBase,
            stop: null,
            sheets: [],
            opacity: null,
            divider: null,
            altta: [{ index: Y1950, sheets: [A1950], opacity: 50 }]
        });
        expect(noStop.store.get().altta).toEqual([]);
        noStop.open();
        await ready;
    });

    it('checks failures against every visible sheet when retrying', () => {
        const fromLower = setup();
        fromLower.denetim.selectSheets([A1940]);
        fromLower.denetim.addSelection([A1950]);
        fromLower.denetim.mapStatus({ loading: false, error: true, failed: 1, failedIds: [A1940] });
        fromLower.denetim.selectSheets([A1940]);
        expect(fromLower.harita.retry).toHaveBeenCalledTimes(1);

        const stillLower = setup();
        stillLower.denetim.selectSheets([A1940]);
        stillLower.denetim.addSelection([A1950]);
        stillLower.denetim.mapStatus({ loading: false, error: true, failed: 1, failedIds: [A1950] });
        stillLower.denetim.addSelection([firstOf(Y1928)]);
        expect(stillLower.harita.retry).toHaveBeenCalledTimes(1);
    });

    it('can add a year from the list without leaving it', () => {
        const { store, denetim } = setup();
        denetim.selectSheets([A1940]);
        denetim.openSurface('tumu');
        denetim.addSelection([A1950], { kart: false });
        expect(secimler(store.get())).toHaveLength(2);
        expect(store.get()).toMatchObject({ surface: 'tumu', opacity: 50 });
        denetim.addSelection([firstOf(Y1928)], { kart: false });
        expect(secimler(store.get())).toHaveLength(EN_COK);
        expect(store.get().surface).toBe('tumu');
    });

    it('opens the add drawer next to two years and keeps the opacity card after a third', () => {
        const { store, denetim } = setup();
        denetim.selectSheets([A1940]);
        denetim.addSelection([A1950]);
        denetim.openSurface('ekle');
        expect(store.get().surface).toBe('ekle');

        denetim.addSelection([firstOf(Y1928)]);
        expect(secimler(store.get())).toHaveLength(EN_COK);
        expect(store.get().surface).toBe('opak');
        denetim.openSurface('ekle');
        expect(store.get().surface).toBe('opak');
    });

    it('swaps a lower year with the current top, keeping its sheets, opacity and pick', () => {
        const { store, harita, denetim } = withTwo();
        denetim.setOpacity(80, Y1940);
        store.set({ picks: { 1950: [A1950] } });
        const before = store.get();
        const beforeAltta = before.altta;
        const beforePicks = before.picks;
        harita.setOpacity.mockClear();
        harita.commit.mockClear();

        denetim.raiseSelection(Y1940);
        const state = store.get();
        expect(state.index).toBe(Y1940);
        expect(state.sheets).toEqual([A1940]);
        expect(state.opacity).toBe(80);
        expect(state.altta).toEqual([{ index: Y1950, sheets: [A1950], opacity: 50 }]);
        expect(state.surface).toBe('opak');
        expect(state.picks).toEqual({ 1940: [A1940], 1950: [A1950] });
        expect(before.altta).toEqual([{ index: Y1940, sheets: [A1940], opacity: 80 }]);
        expect(before.picks).toEqual({ 1950: [A1950] });
        expect(before.altta).toBe(beforeAltta);
        expect(before.picks).toBe(beforePicks);
        expect(state.altta).not.toBe(before.altta);
        expect(state.altta[0]).not.toBe(before.altta[0]);
        expect(state.sheets).not.toBe(before.altta[0].sheets);
        expect(state.altta[0].sheets).not.toBe(before.sheets);
        expect(drawnIds(state)).toEqual([A1950, A1940]);
        expect(shown(lastCall(harita.commit))).toEqual([A1950, A1940]);
        expect(lastCall(harita.commit)[1]).toEqual({ camera: 'rescue', odak: [layerById(A1940)] });
        expect(lastCall(harita.setOpacity)[0]).toEqual(saydamliklar(state));
        expect(calledBefore(harita.setOpacity, harita.commit)).toBe(true);
    });

    it('swaps a lower year with the top in a three-year stack without changing any opacity', () => {
        const raiseA = withThree();
        const opacityA = saydamliklar(raiseA.store.get());
        raiseA.harita.setOpacity.mockClear();
        raiseA.harita.commit.mockClear();
        raiseA.denetim.raiseSelection(Y1940);
        const stateA = raiseA.store.get();
        expect(stateA.index).toBe(Y1940);
        expect(stateA.sheets).toEqual([A1940]);
        expect(stateA.opacity).toBe(80);
        expect(stateA.altta).toEqual([
            { index: Y1928, sheets: [firstOf(Y1928)], opacity: 30 },
            { index: Y1950, sheets: [A1950], opacity: 50 }
        ]);
        expect(saydamliklar(stateA)).toEqual(opacityA);
        expect(saydamliklar(stateA)).toEqual({
            [A1940]: 0.8,
            [A1950]: 0.5,
            [firstOf(Y1928)]: 0.3
        });
        expect(shown(lastCall(raiseA.harita.commit))).toEqual(drawnIds(stateA));
        expect(shown(lastCall(raiseA.harita.commit))).toEqual([firstOf(Y1928), A1950, A1940]);
        expect(lastCall(raiseA.harita.commit)[1]).toEqual({ camera: 'rescue', odak: [layerById(A1940)] });
        expect(lastCall(raiseA.harita.setOpacity)[0]).toEqual(opacityA);
        expect(calledBefore(raiseA.harita.setOpacity, raiseA.harita.commit)).toBe(true);

        const raiseB = withThree();
        const opacityB = saydamliklar(raiseB.store.get());
        raiseB.harita.setOpacity.mockClear();
        raiseB.harita.commit.mockClear();
        raiseB.denetim.raiseSelection(Y1950);
        const stateB = raiseB.store.get();
        expect(stateB.index).toBe(Y1950);
        expect(stateB.sheets).toEqual([A1950]);
        expect(stateB.opacity).toBe(50);
        expect(stateB.altta).toEqual([
            { index: Y1940, sheets: [A1940], opacity: 80 },
            { index: Y1928, sheets: [firstOf(Y1928)], opacity: 30 }
        ]);
        expect(saydamliklar(stateB)).toEqual(opacityB);
        expect(shown(lastCall(raiseB.harita.commit))).toEqual(drawnIds(stateB));
        expect(shown(lastCall(raiseB.harita.commit))).toEqual([A1940, firstOf(Y1928), A1950]);
        expect(lastCall(raiseB.harita.commit)[1]).toEqual({ camera: 'rescue', odak: [layerById(A1950)] });
        expect(lastCall(raiseB.harita.setOpacity)[0]).toEqual(opacityB);
        expect(calledBefore(raiseB.harita.setOpacity, raiseB.harita.commit)).toBe(true);
    });

    it('raises a whole 1939 pile and drops its pick', () => {
        const { store, harita, denetim } = setup();
        denetim.selectTogether(Y1939);
        denetim.setOpacity(65);
        denetim.addSelection([A1940]);
        store.set({ picks: { ...store.get().picks, 1939: [ids1939[0]] } });
        harita.setOpacity.mockClear();
        harita.commit.mockClear();

        denetim.raiseSelection(Y1939);
        const state = store.get();
        expect(state.index).toBe(Y1939);
        expect(state.sheets).toEqual(pile1939);
        expect(state.opacity).toBe(65);
        expect(state.altta).toEqual([{ index: Y1940, sheets: [A1940], opacity: 50 }]);
        expect(state.picks['1939']).toBeUndefined();
        expect(state.picks['1940']).toEqual([A1940]);
        expect(drawnIds(state)).toEqual([A1940, ...drawOrder(pile1939.map(layerById)).map(layer => layer.id)]);
        expect(shown(lastCall(harita.commit))).toEqual(drawnIds(state));
        expect(lastCall(harita.commit)[1]).toEqual({
            camera: 'rescue',
            odak: drawOrder(pile1939.map(layerById))
        });
        expect(lastCall(harita.setOpacity)[0]).toEqual(saydamliklar(state));
        expect(calledBefore(harita.setOpacity, harita.commit)).toBe(true);
    });

    it('raises an individually picked sheet and keeps related picks', () => {
        const { store, harita, denetim } = setup();
        denetim.selectSheets([ids1939[1]]);
        denetim.setOpacity(70);
        denetim.addSelection([A1940]);
        store.set({ picks: { 1940: [A1940], 1928: [ids1928[0]] } });
        harita.setOpacity.mockClear();
        harita.commit.mockClear();

        denetim.raiseSelection(Y1939);
        const state = store.get();
        expect(state.index).toBe(Y1939);
        expect(state.sheets).toEqual([ids1939[1]]);
        expect(state.opacity).toBe(70);
        expect(state.altta).toEqual([{ index: Y1940, sheets: [A1940], opacity: 50 }]);
        expect(state.picks).toEqual({
            1939: [ids1939[1]],
            1940: [A1940],
            1928: [ids1928[0]]
        });
        expect(drawnIds(state)).toEqual([A1940, ids1939[1]]);
        expect(shown(lastCall(harita.commit))).toEqual([A1940, ids1939[1]]);
        expect(lastCall(harita.commit)[1]).toEqual({ camera: 'rescue', odak: [layerById(ids1939[1])] });
        expect(lastCall(harita.setOpacity)[0]).toEqual(saydamliklar(state));
        expect(calledBefore(harita.setOpacity, harita.commit)).toBe(true);
    });

    it('raises a lower year restored from a link and records its pick', async () => {
        const { store, harita, denetim, open } = setup();
        const pending = denetim.start({
            ...linkBase,
            stop: Y1940,
            sheets: [A1940],
            opacity: 70,
            altta: [
                { index: Y1928, sheets: [ids1928[0]], opacity: 25 },
                { index: Y1950, sheets: [A1950], opacity: 35 }
            ]
        });
        open();
        await pending;
        expect(store.get().altta).toEqual([
            { index: Y1928, sheets: [ids1928[0]], opacity: 25 },
            { index: Y1950, sheets: [A1950], opacity: 35 }
        ]);
        harita.setOpacity.mockClear();
        harita.commit.mockClear();

        denetim.raiseSelection(Y1950);
        const state = store.get();
        expect(state.index).toBe(Y1950);
        expect(state.sheets).toEqual([A1950]);
        expect(state.opacity).toBe(35);
        expect(state.altta).toEqual([
            { index: Y1928, sheets: [ids1928[0]], opacity: 25 },
            { index: Y1940, sheets: [A1940], opacity: 70 }
        ]);
        expect(state.picks['1950']).toEqual([A1950]);
        expect(state.picks['1940']).toEqual([A1940]);
        expect(state.picks['1928']).toBeUndefined();
        expect(drawnIds(state)).toEqual([ids1928[0], A1940, A1950]);
        expect(shown(lastCall(harita.commit))).toEqual([ids1928[0], A1940, A1950]);
        expect(lastCall(harita.commit)[1]).toEqual({ camera: 'rescue', odak: [layerById(A1950)] });
        expect(lastCall(harita.setOpacity)[0]).toEqual(saydamliklar(state));
        expect(calledBefore(harita.setOpacity, harita.commit)).toBe(true);
    });

    it('raises a lower year over a ruler preview without keeping its hidden duplicate', () => {
        const { store, harita, denetim } = setup();
        denetim.selectSheets([A1940]);
        denetim.setOpacity(80);
        denetim.addSelection([A1950]);
        denetim.addSelection([firstOf(Y1928)]);
        denetim.setOpacity(30);
        denetim.preview(Y1950);
        expect(store.get().altta).toEqual([
            { index: Y1940, sheets: [A1940], opacity: 80 },
            { index: Y1950, sheets: [A1950], opacity: 50 }
        ]);
        harita.setOpacity.mockClear();
        harita.commit.mockClear();

        denetim.raiseSelection(Y1940);
        const state = store.get();
        expect(state.index).toBe(Y1940);
        expect(state.sheets).toEqual([A1940]);
        expect(state.opacity).toBe(80);
        expect(state.altta).toEqual([{ index: Y1950, sheets: [A1950], opacity: 30 }]);
        expect(secimler(state).map(secim => [secim.index, secim.opacity])).toEqual([
            [Y1950, 30],
            [Y1940, 80]
        ]);
        expect(drawnIds(state)).toEqual([A1950, A1940]);
        expect(shown(lastCall(harita.commit))).toEqual([A1950, A1940]);
        expect(lastCall(harita.commit)[1]).toEqual({ camera: 'rescue', odak: [layerById(A1940)] });
        expect(lastCall(harita.setOpacity)[0]).toEqual(saydamliklar(state));
        expect(calledBefore(harita.setOpacity, harita.commit)).toBe(true);
    });

    it('ignores raising today, a single visible year, the current top or an unknown stop', () => {
        const today = setup();
        const beforeToday = today.store.get();
        today.denetim.raiseSelection(TODAY);
        today.denetim.raiseSelection(Y1940);
        expect(today.store.get()).toBe(beforeToday);
        expect(today.harita.setOpacity).not.toHaveBeenCalled();
        expect(today.harita.commit).not.toHaveBeenCalled();

        const alone = setup();
        alone.denetim.selectSheets([A1940]);
        alone.harita.setOpacity.mockClear();
        alone.harita.commit.mockClear();
        const beforeAlone = alone.store.get();
        alone.denetim.raiseSelection(Y1940);
        alone.denetim.raiseSelection(Y1950);
        alone.denetim.raiseSelection(-1);
        expect(alone.store.get()).toBe(beforeAlone);
        expect(alone.harita.setOpacity).not.toHaveBeenCalled();
        expect(alone.harita.commit).not.toHaveBeenCalled();

        const two = withTwo();
        two.harita.setOpacity.mockClear();
        two.harita.commit.mockClear();
        const beforeTwo = two.store.get();
        two.denetim.raiseSelection(Y1950);
        two.denetim.raiseSelection(TODAY);
        two.denetim.raiseSelection(999);
        expect(two.store.get()).toBe(beforeTwo);
        expect(two.harita.setOpacity).not.toHaveBeenCalled();
        expect(two.harita.commit).not.toHaveBeenCalled();
    });

    it('schedules the link after raising and round-trips the reordered stack', () => {
        const { store, harita, denetim, onLinkChange } = setup();
        denetim.selectSheets([A1940]);
        denetim.setOpacity(80);
        denetim.addSelection([A1950]);
        denetim.addSelection([firstOf(Y1928)]);
        denetim.setOpacity(30);
        denetim.toggleCompare();
        denetim.setDivider(35);
        denetim.openSurface('opak');
        onLinkChange.mockClear();
        harita.setOpacity.mockClear();
        harita.commit.mockClear();

        denetim.raiseSelection(Y1940);
        expect(onLinkChange).toHaveBeenCalledTimes(1);
        const state = store.get();
        expect(state.compare).toBe(true);
        expect(state.surface).toBe('opak');
        const view = linkBase.view;
        const opened = okuBaglanti(yazBaglanti({
            view,
            stop: state.index,
            sheets: state.sheets,
            opacity: state.opacity,
            altta: state.altta,
            compare: state.compare,
            divider: state.divider,
            labels: state.labels
        }));
        expect(opened.stop).toBe(Y1940);
        expect(opened.sheets).toEqual([A1940]);
        expect(opened.opacity).toBe(80);
        expect(opened.altta).toEqual([
            { index: Y1928, sheets: [firstOf(Y1928)], opacity: 30 },
            { index: Y1950, sheets: [A1950], opacity: 50 }
        ]);
        expect(opened.divider).toBe(35);
        expect(opened.labels).toBe(false);
        expect(opened.view).toEqual(view);

        const full = setup();
        full.denetim.selectSheets([A1940]);
        full.denetim.addSelection([A1950]);
        full.onLinkChange.mockClear();
        full.denetim.raiseSelection(Y1940);
        expect(full.onLinkChange).toHaveBeenCalledTimes(1);
        const fullState = full.store.get();
        expect(fullState.opacity).toBe(100);
        const reopened = okuBaglanti(yazBaglanti({
            view,
            stop: fullState.index,
            sheets: fullState.sheets,
            opacity: fullState.opacity,
            altta: fullState.altta,
            compare: fullState.compare,
            divider: fullState.divider,
            labels: fullState.labels
        }));
        expect(reopened.stop).toBe(Y1940);
        expect(reopened.sheets).toEqual([A1940]);
        expect(reopened.opacity).toBeNull();
        expect(reopened.altta).toEqual([{ index: Y1950, sheets: [A1950], opacity: 50 }]);
        expect(reopened.divider).toBeNull();
    });

    describe('temporarily hiding the old sheets', () => {
        const snap = ({ store }) => {
            const { index, sheets, picks, altta, opacity, compare, divider, surface } = store.get();
            return { index, sheets, picks, altta, opacity, compare, divider, surface };
        };
        const withSingle = () => {
            const ctx = setup();
            ctx.denetim.selectSheets([A1940]);
            ctx.denetim.setOpacity(70);
            ctx.denetim.openSurface('opak');
            return ctx;
        };
        const withTogether = () => {
            const ctx = setup();
            ctx.denetim.selectTogether(Y1939);
            ctx.denetim.setOpacity(65);
            ctx.denetim.openSurface('opak');
            return ctx;
        };

        it('hides and restores single, multi-sheet and three-year selections without touching their data', () => {
            const single = withSingle();
            const together = withTogether();
            const three = withThree();
            three.denetim.toggleCompare();
            three.denetim.openSurface('opak');
            const cases = [
                { ctx: single, expected: { [A1940]: 0.7 } },
                { ctx: together, expected: Object.fromEntries(pile1939.map(id => [id, 0.65])) },
                {
                    ctx: three,
                    expected: { [A1940]: 0.8, [A1950]: 0.5, [firstOf(Y1928)]: 0.3 }
                }
            ];
            cases.forEach(({ ctx, expected }) => {
                const { store, harita, denetim, onLinkChange } = ctx;
                const before = snap(ctx);
                const ruler = ordinalsOf(store.get());
                expect(saydamliklar(store.get())).toEqual(expected);
                expect(store.get().surface).toBe('opak');
                harita.setOpacity.mockClear();
                harita.commit.mockClear();
                harita.preview.mockClear();
                harita.prefetch.mockClear();
                harita.retry.mockClear();
                harita.fit.mockClear();
                harita.setCompare.mockClear();
                onLinkChange.mockClear();
                for (let round = 0; round < 2; round += 1) {
                    denetim.toggleHidden();
                    expect(store.get().hiddenAt).toBe(before.index);
                    expect(snap(ctx)).toEqual(before);
                    expect(ordinalsOf(store.get())).toEqual(ruler);
                    expect(saydamliklar(store.get())).toEqual(expected);
                    expect(store.get().sheets).toBe(before.sheets);
                    expect(store.get().picks).toBe(before.picks);
                    expect(lastCall(harita.setOpacity)[0]).toBe(0);
                    expect(harita.commit).not.toHaveBeenCalled();
                    expect(harita.preview).not.toHaveBeenCalled();
                    expect(harita.prefetch).not.toHaveBeenCalled();
                    expect(harita.retry).not.toHaveBeenCalled();
                    expect(harita.fit).not.toHaveBeenCalled();
                    expect(harita.setCompare).not.toHaveBeenCalled();
                    expect(onLinkChange).not.toHaveBeenCalled();

                    denetim.toggleHidden();
                    expect(store.get().hiddenAt).toBe(null);
                    expect(snap(ctx)).toEqual(before);
                    expect(ordinalsOf(store.get())).toEqual(ruler);
                    expect(saydamliklar(store.get())).toEqual(expected);
                    expect(lastCall(harita.setOpacity)[0]).toEqual(expected);
                    expect(harita.commit).not.toHaveBeenCalled();
                    expect(harita.preview).not.toHaveBeenCalled();
                    expect(harita.prefetch).not.toHaveBeenCalled();
                    expect(harita.retry).not.toHaveBeenCalled();
                    expect(harita.fit).not.toHaveBeenCalled();
                    expect(harita.setCompare).not.toHaveBeenCalled();
                    expect(onLinkChange).not.toHaveBeenCalled();
                }
                expect(harita.setOpacity).toHaveBeenCalledTimes(4);
            });
        });

        it('treats stop zero as a hidden stop too', () => {
            const zero = STOPS.findIndex(stop => stop.kind === 'undated');
            expect(zero).toBe(0);
            const id = STOPS[zero].layers[0].id;
            const ctx = setup();
            ctx.denetim.selectSheets([id]);
            ctx.denetim.setOpacity(60);
            ctx.denetim.openSurface('opak');
            const values = saydamliklar(ctx.store.get());
            ctx.denetim.toggleHidden();
            expect(ctx.store.get().hiddenAt).toBe(0);
            expect(lastCall(ctx.harita.setOpacity)[0]).toBe(0);
            ctx.denetim.toggleHidden();
            expect(ctx.store.get().hiddenAt).toBe(null);
            expect(lastCall(ctx.harita.setOpacity)[0]).toEqual(values);
        });

        it('ignores the eye unless the visibility card is open with historical sheets', () => {
            const closed = withSingle();
            closed.denetim.closeSurface();
            closed.harita.setOpacity.mockClear();
            closed.denetim.toggleHidden();
            expect(closed.store.get().hiddenAt).toBe(null);
            expect(closed.harita.setOpacity).not.toHaveBeenCalled();

            const other = withSingle();
            other.denetim.openSurface('bilgi');
            other.harita.setOpacity.mockClear();
            other.denetim.toggleHidden();
            expect(other.store.get().hiddenAt).toBe(null);
            expect(other.harita.setOpacity).not.toHaveBeenCalled();

            const today = setup();
            today.store.set({ surface: 'opak' });
            today.harita.setOpacity.mockClear();
            today.denetim.toggleHidden();
            expect(today.store.get().hiddenAt).toBe(null);
            expect(today.harita.setOpacity).not.toHaveBeenCalled();
        });

        it('ends hiding on explicit close, switching surfaces and reopening the card', () => {
            const closed = withSingle();
            const closedValues = saydamliklar(closed.store.get());
            closed.denetim.toggleHidden();
            closed.harita.setOpacity.mockClear();
            closed.harita.commit.mockClear();
            closed.denetim.closeSurface();
            expect(closed.store.get()).toMatchObject({ surface: null, hiddenAt: null });
            expect(lastCall(closed.harita.setOpacity)[0]).toEqual(closedValues);
            expect(closed.harita.commit).not.toHaveBeenCalled();

            const switched = withSingle();
            const switchedValues = saydamliklar(switched.store.get());
            switched.denetim.toggleHidden();
            switched.harita.setOpacity.mockClear();
            switched.harita.commit.mockClear();
            switched.denetim.openSurface('bilgi');
            expect(switched.store.get()).toMatchObject({ surface: 'bilgi', hiddenAt: null });
            expect(lastCall(switched.harita.setOpacity)[0]).toEqual(switchedValues);
            expect(switched.harita.commit).not.toHaveBeenCalled();

            const reopened = withSingle();
            reopened.denetim.toggleHidden();
            reopened.denetim.closeSurface();
            reopened.harita.setOpacity.mockClear();
            reopened.denetim.openSurface('opak');
            expect(reopened.store.get()).toMatchObject({ surface: 'opak', hiddenAt: null });
            expect(reopened.harita.setOpacity).not.toHaveBeenCalled();
            reopened.denetim.toggleHidden();
            expect(reopened.store.get().hiddenAt).toBe(Y1940);
        });

        it('ends hiding on a different committed stop, including dwell commits and today', () => {
            const afterPreview = withTwo();
            afterPreview.denetim.toggleHidden();
            afterPreview.denetim.preview(Y1940);
            expect(afterPreview.store.get().hiddenAt).toBe(Y1950);
            expect(afterPreview.store.get().sheets).toEqual([A1940]);
            expect(lastCall(afterPreview.harita.setOpacity)[0]).toBe(0);
            afterPreview.harita.setOpacity.mockClear();
            afterPreview.harita.commit.mockClear();
            afterPreview.denetim.commit(Y1940, { final: true });
            expect(afterPreview.store.get().hiddenAt).toBe(null);
            expect(lastCall(afterPreview.harita.setOpacity)[0]).toEqual(saydamliklar(afterPreview.store.get()));
            expect(calledBefore(afterPreview.harita.setOpacity, afterPreview.harita.commit)).toBe(true);

            const direct = withTwo();
            direct.denetim.toggleHidden();
            direct.harita.setOpacity.mockClear();
            direct.harita.commit.mockClear();
            direct.denetim.commit(Y1940, { final: true });
            expect(direct.store.get().hiddenAt).toBe(null);
            expect(lastCall(direct.harita.setOpacity)[0]).toEqual(saydamliklar(direct.store.get()));
            expect(calledBefore(direct.harita.setOpacity, direct.harita.commit)).toBe(true);

            const dwell = withTwo();
            dwell.denetim.toggleHidden();
            dwell.denetim.preview(Y1940);
            expect(dwell.store.get().hiddenAt).toBe(Y1950);
            dwell.harita.setOpacity.mockClear();
            dwell.harita.commit.mockClear();
            dwell.denetim.commit(Y1940, { final: false });
            expect(dwell.store.get().hiddenAt).toBe(null);
            expect(lastCall(dwell.harita.setOpacity)[0]).toEqual(saydamliklar(dwell.store.get()));
            expect(calledBefore(dwell.harita.setOpacity, dwell.harita.commit)).toBe(true);
            expect(lastCall(dwell.harita.commit)[1]).toEqual({ camera: 'rescue', odak: [layerById(A1940)], rest: false });

            const today = withTwo();
            today.denetim.toggleHidden();
            today.harita.setOpacity.mockClear();
            today.harita.commit.mockClear();
            today.denetim.commit(TODAY, { final: true });
            expect(today.store.get()).toMatchObject({
                index: TODAY,
                sheets: [],
                altta: [],
                opacity: 100,
                surface: null,
                hiddenAt: null
            });
            expect(today.harita.setOpacity).not.toHaveBeenCalled();
            expect(today.harita.commit).toHaveBeenCalledTimes(1);
        });

        it('ends hiding on selection changes through the card, including raise and onlyTop', () => {
            const added = withSingle();
            added.denetim.toggleHidden();
            added.harita.setOpacity.mockClear();
            added.harita.commit.mockClear();
            added.denetim.addSelection([A1950]);
            expect(added.store.get()).toMatchObject({ surface: 'opak', hiddenAt: null });
            expect(lastCall(added.harita.setOpacity)[0]).toEqual(saydamliklar(added.store.get()));
            expect(calledBefore(added.harita.setOpacity, added.harita.commit)).toBe(true);

            const removed = withThree();
            removed.denetim.toggleHidden();
            removed.harita.setOpacity.mockClear();
            removed.harita.commit.mockClear();
            removed.denetim.removeSelection(Y1940);
            expect(removed.store.get().hiddenAt).toBe(null);
            expect(removed.store.get().altta.map(secim => secim.index)).not.toContain(Y1940);
            expect(lastCall(removed.harita.setOpacity)[0]).toEqual(saydamliklar(removed.store.get()));
            expect(calledBefore(removed.harita.setOpacity, removed.harita.commit)).toBe(true);

            const raised = withThree();
            raised.denetim.toggleHidden();
            raised.harita.setOpacity.mockClear();
            raised.harita.commit.mockClear();
            raised.denetim.raiseSelection(Y1940);
            const raisedState = raised.store.get();
            expect(raisedState.hiddenAt).toBe(null);
            expect(raisedState.index).toBe(Y1940);
            expect(raisedState.sheets).toEqual([A1940]);
            expect(raisedState.opacity).toBe(80);
            expect(raisedState.altta).toEqual([
                { index: Y1928, sheets: [firstOf(Y1928)], opacity: 30 },
                { index: Y1950, sheets: [A1950], opacity: 50 }
            ]);
            expect(lastCall(raised.harita.setOpacity)[0]).toEqual(saydamliklar(raisedState));
            expect(calledBefore(raised.harita.setOpacity, raised.harita.commit)).toBe(true);

            const top = withThree();
            top.denetim.toggleHidden();
            top.harita.setOpacity.mockClear();
            top.harita.commit.mockClear();
            top.denetim.onlyTop();
            expect(top.store.get()).toMatchObject({ hiddenAt: null, opacity: 100, altta: [] });
            expect(lastCall(top.harita.setOpacity)[0]).toEqual(saydamliklar(top.store.get()));
            expect(calledBefore(top.harita.setOpacity, top.harita.commit)).toBe(true);

            const chosen = withTwo();
            chosen.denetim.toggleHidden();
            chosen.denetim.selectSheets([firstOf(Y1928)]);
            expect(chosen.store.get().hiddenAt).toBe(null);
            const together = withTwo();
            together.denetim.toggleHidden();
            together.denetim.selectTogether(Y1939);
            expect(together.store.get().hiddenAt).toBe(null);
        });

        it('ends hiding on either comparison transition and restores before comparing', () => {
            const turnedOn = withTwo();
            turnedOn.denetim.toggleHidden();
            expect(turnedOn.store.get().hiddenAt).toBe(Y1950);
            turnedOn.harita.setOpacity.mockClear();
            turnedOn.harita.setCompare.mockClear();
            turnedOn.onLinkChange.mockClear();
            turnedOn.denetim.toggleCompare();
            const onState = turnedOn.store.get();
            expect(onState).toMatchObject({ compare: true, surface: null, hiddenAt: null });
            expect(lastCall(turnedOn.harita.setOpacity)[0]).toEqual(saydamliklar(onState));
            expect(turnedOn.harita.setCompare).toHaveBeenCalledWith(true);
            expect(calledBefore(turnedOn.harita.setOpacity, turnedOn.harita.setCompare)).toBe(true);
            expect(turnedOn.onLinkChange).toHaveBeenCalledTimes(1);

            const turnedOff = withTwo();
            turnedOff.denetim.toggleCompare();
            turnedOff.denetim.openSurface('opak');
            turnedOff.denetim.toggleHidden();
            expect(turnedOff.store.get()).toMatchObject({ compare: true, surface: 'opak', hiddenAt: Y1950 });
            turnedOff.harita.setOpacity.mockClear();
            turnedOff.harita.setCompare.mockClear();
            turnedOff.onLinkChange.mockClear();
            turnedOff.denetim.toggleCompare();
            const offState = turnedOff.store.get();
            expect(offState).toMatchObject({ compare: false, surface: 'opak', hiddenAt: null });
            expect(lastCall(turnedOff.harita.setOpacity)[0]).toEqual(saydamliklar(offState));
            expect(turnedOff.harita.setCompare).toHaveBeenCalledWith(false);
            expect(calledBefore(turnedOff.harita.setOpacity, turnedOff.harita.setCompare)).toBe(true);
            expect(turnedOff.onLinkChange).toHaveBeenCalledTimes(1);
        });

        it('moving either slider ends hiding with the adjusted value and one normal link update', () => {
            const top = withThree();
            top.denetim.toggleHidden();
            const topBefore = top.store.get();
            const heardTop = vi.fn();
            top.store.subscribe(heardTop);
            top.harita.setOpacity.mockClear();
            top.harita.commit.mockClear();
            top.onLinkChange.mockClear();
            top.denetim.setOpacity(45);
            const topState = top.store.get();
            expect(topState.hiddenAt).toBe(null);
            expect(topState.opacity).toBe(45);
            expect(topState.altta).toBe(topBefore.altta);
            expect(topBefore.hiddenAt).toBe(Y1928);
            expect(saydamliklar(topState)).toEqual({
                [A1940]: 0.8,
                [A1950]: 0.5,
                [firstOf(Y1928)]: 0.45
            });
            expect(heardTop).toHaveBeenCalledTimes(1);
            expect(top.harita.setOpacity).toHaveBeenCalledTimes(1);
            expect(top.harita.setOpacity).toHaveBeenCalledWith(saydamliklar(topState));
            expect(top.harita.commit).not.toHaveBeenCalled();
            expect(top.onLinkChange).toHaveBeenCalledTimes(1);

            const lower = withThree();
            lower.denetim.toggleHidden();
            const heardLower = vi.fn();
            lower.store.subscribe(heardLower);
            lower.harita.setOpacity.mockClear();
            lower.harita.commit.mockClear();
            lower.onLinkChange.mockClear();
            lower.denetim.setOpacity(35, Y1940);
            const lowerState = lower.store.get();
            expect(lowerState.hiddenAt).toBe(null);
            expect(lowerState.opacity).toBe(30);
            expect(lowerState.altta).toEqual([
                { index: Y1940, sheets: [A1940], opacity: 35 },
                { index: Y1950, sheets: [A1950], opacity: 50 }
            ]);
            expect(saydamliklar(lowerState)).toEqual({
                [A1940]: 0.35,
                [A1950]: 0.5,
                [firstOf(Y1928)]: 0.3
            });
            expect(heardLower).toHaveBeenCalledTimes(1);
            expect(lower.harita.setOpacity).toHaveBeenCalledTimes(1);
            expect(lower.harita.setOpacity).toHaveBeenCalledWith(saydamliklar(lowerState));
            expect(lower.harita.commit).not.toHaveBeenCalled();
            expect(lower.onLinkChange).toHaveBeenCalledTimes(1);
        });

        it('keeps the link output identical while hidden', () => {
            const ctx = withThree();
            ctx.denetim.toggleCompare();
            ctx.denetim.openSurface('opak');
            const write = () => {
                const { index, ...durum } = ctx.store.get();
                return yazBaglanti({ ...durum, stop: index, view: linkBase.view });
            };
            const before = write();
            ctx.denetim.toggleHidden();
            expect(ctx.store.get().hiddenAt).toBe(ctx.store.get().index);
            expect(write()).toBe(before);
            ctx.denetim.toggleHidden();
            expect(write()).toBe(before);
        });

        it('keeps hiding through previews and same-stop commits', () => {
            const ctx = withTwo();
            ctx.denetim.toggleHidden();
            ctx.harita.setOpacity.mockClear();
            ctx.denetim.preview(Y1940);
            expect(ctx.store.get()).toMatchObject({ index: Y1940, hiddenAt: Y1950, surface: 'opak' });
            expect(lastCall(ctx.harita.setOpacity)[0]).toBe(0);

            ctx.denetim.preview(Y1950);
            expect(ctx.store.get()).toMatchObject({ index: Y1950, hiddenAt: Y1950, surface: 'opak' });
            expect(lastCall(ctx.harita.setOpacity)[0]).toBe(0);

            ctx.denetim.preview(TODAY);
            expect(ctx.store.get()).toMatchObject({ index: TODAY, sheets: [], hiddenAt: Y1950, surface: 'opak' });
            ctx.denetim.preview(Y1950);
            expect(ctx.store.get()).toMatchObject({ index: Y1950, hiddenAt: Y1950 });
            expect(lastCall(ctx.harita.setOpacity)[0]).toBe(0);

            ctx.harita.setOpacity.mockClear();
            ctx.harita.commit.mockClear();
            ctx.denetim.commit(Y1950, { final: false });
            expect(ctx.store.get().hiddenAt).toBe(Y1950);
            expect(lastCall(ctx.harita.setOpacity)[0]).toBe(0);
            ctx.denetim.commit(Y1950, { final: true });
            expect(ctx.store.get()).toMatchObject({ hiddenAt: Y1950, surface: 'opak' });
            expect(lastCall(ctx.harita.setOpacity)[0]).toBe(0);
            ctx.denetim.preview(Y1940);
            ctx.denetim.commit(Y1950, { final: true });
            expect(ctx.store.get()).toMatchObject({ index: Y1950, hiddenAt: Y1950, surface: 'opak' });
            expect(lastCall(ctx.harita.setOpacity)[0]).toBe(0);
        });

        it('keeps hiding through invalid selection actions and unrelated updates', () => {
            const ctx = withThree();
            ctx.denetim.toggleHidden();
            const hiddenAt = ctx.store.get().index;
            const before = snap(ctx);
            ctx.harita.setOpacity.mockClear();
            ctx.harita.commit.mockClear();
            ctx.harita.setCompare.mockClear();
            ctx.onLinkChange.mockClear();
            ctx.denetim.selectSheets(['yok']);
            ctx.denetim.selectSheets([]);
            ctx.denetim.selectTogether(Y1928);
            ctx.denetim.addSelection(['yok']);
            ctx.denetim.addSelection([A1940]);
            ctx.denetim.addSelection([firstOf(Y1939)]);
            ctx.denetim.removeSelection(999);
            ctx.denetim.raiseSelection(Y1928);
            ctx.denetim.raiseSelection(999);
            ctx.denetim.raiseSelection(TODAY);
            expect(ctx.store.get().hiddenAt).toBe(hiddenAt);
            expect(snap(ctx)).toEqual(before);
            expect(ctx.harita.setOpacity).not.toHaveBeenCalled();
            expect(ctx.harita.commit).not.toHaveBeenCalled();
            expect(ctx.harita.setCompare).not.toHaveBeenCalled();
            expect(ctx.onLinkChange).not.toHaveBeenCalled();

            ctx.denetim.mapStatus({ loading: true, error: false, failed: 0, failedIds: [] });
            ctx.denetim.setFilter('map');
            ctx.denetim.setDivider(40);
            ctx.denetim.mapMoved({ programmatic: false });
            ctx.denetim.openSurface('opak');
            expect(ctx.store.get()).toMatchObject({ hiddenAt, surface: 'opak' });
            expect(ctx.harita.setOpacity).not.toHaveBeenCalled();
            expect(ctx.harita.commit).not.toHaveBeenCalled();
        });
    });
});
