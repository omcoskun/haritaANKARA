import { afterEach, beforeEach, describe, it, expect, vi } from 'vitest';
import { createDenetim, PREFETCH_DELAY_MS, TOAST_MS } from './denetim';
import { SHARE_RESULT } from '../services/shareService';
import { okuBaglanti, yazBaglanti } from './baglanti';
import { birlikte, cizilenler, createStore, EN_COK, opakOf, saydamliklar, secimler } from './durum';
import { KATALOG, STOPS, TODAY, drawOrder, layerById, stopIndexByKey } from './katalog';
import { AYARLAR } from './ayarlar';

const Y1939 = stopIndexByKey('1939');
const ids1939 = STOPS[Y1939].layers.map(layer => layer.id);
const pile1939 = STOPS[Y1939].pile.map(layer => layer.id);
const Y1928 = stopIndexByKey('1928');
const SINGLE = STOPS.findIndex(stop => stop.kind === 'year' && stop.count === 1);
const singleId = STOPS[SINGLE].layers[0].id;
const PLACE = { name: 'Kızılay', type: 'Semt', center: [32.854, 39.92], aliases: [] };

const STREET = { name: 'Karanfil Sokak', type: 'Sokak', center: [32.855, 39.921], aliases: [] };

// The divider bound to the open sheets (AYARLAR.ayracSinirli true), and free across the map.
const SINIRLI = { ...AYARLAR, ayracSinirli: true };
const SERBEST = { ...AYARLAR, ayracSinirli: false };

function setup({
    places = () => Promise.resolve({ places: [PLACE] }),
    streets = () => Promise.resolve({ places: [STREET] }),
    geolocation = null,
    shareResult = SHARE_RESULT.COPIED,
    shareCurrentView,
    ayarlar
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
            'setPin', 'setMe', 'go', 'home'].map(name => [name, vi.fn()]))
    };
    const store = createStore();
    const onLinkChange = vi.fn();
    const loadPlaces = vi.fn(places);
    const loadStreets = vi.fn(streets);
    const share = vi.fn(shareCurrentView || (() => Promise.resolve(shareResult)));
    const denetim = createDenetim({
        store, harita, loadPlaces, loadStreets, geolocation, onLinkChange, shareCurrentView: share,
        ...(ayarlar && { ayarlar })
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
        expect(harita.commit.mock.calls[0][1]).toEqual({ camera: 'auto', odak: [layerById(singleId)], sag: [] });
        expect(onLinkChange).toHaveBeenCalled();
    });

    it('only rescues the camera mid-drag', () => {
        const { harita, denetim } = setup();
        denetim.preview(SINGLE);
        denetim.commit(SINGLE, { final: false });
        expect(harita.commit.mock.calls[0][1]).toEqual({ camera: 'rescue', odak: [layerById(singleId)], sag: [], rest: false });
        // Let go on the same stop: the map is at rest, its rings may come.
        denetim.commit(SINGLE, { final: true });
        expect(harita.commit.mock.calls[1][1]).toEqual({ camera: 'auto', odak: [layerById(singleId)], sag: [] });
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

    it('fetches the small pictures of the open images and the neighbouring years only', () => {
        const { store, harita, denetim } = setup();
        denetim.selectSheets([ids1939[1]]);
        denetim.prefetchAll();
        denetim.prefetchAll();
        expect(harita.prefetch).toHaveBeenCalledTimes(1);
        const order = shown(harita.prefetch.mock.calls[0]);
        expect(order[0]).toBe(ids1939[1]);
        expect(new Set(order).size).toBe(order.length);
        expect(order.length).toBeLessThan(KATALOG.length);
        const { index } = store.get();
        const allowed = new Set([ids1939[1], ...[index - 1, index + 1]
            .flatMap(i => (STOPS[i] ? STOPS[i].layers.map(layer => layer.id) : []))]);
        order.forEach(id => expect(allowed.has(id)).toBe(true));

        // The ruler moves on: the new neighbours are asked for.
        denetim.commit(index + 1, { final: true });
        denetim.prefetchAll();
        expect(harita.prefetch).toHaveBeenCalledTimes(2);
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
            { camera: 'auto', odak: [layerById(ids1939[1])], sag: [] }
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
        expect(options).toEqual({ camera: 'auto', odak: drawOrder(pile1939.map(layerById)), sag: [] });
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

    it('keeps just some sheets of a together year when asked (kume: the images at a point, E.6)', () => {
        const { store, denetim } = setup();
        denetim.selectSheets([ids1939[3], ids1939[1], ids1939[2]], { kume: true, camera: 'never' });
        expect(store.get()).toMatchObject({ index: Y1939, sheets: [ids1939[1], ids1939[2], ids1939[3]] });
        expect(store.get().picks['1939']).toEqual([ids1939[1], ids1939[2], ids1939[3]]);
        // The whole year is still the year together.
        denetim.selectSheets(ids1939, { kume: true });
        expect(store.get()).toMatchObject({ index: Y1939, sheets: pile1939 });
        expect(store.get().picks['1939']).toBeUndefined();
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
    it('closes the open surface and rests while today is shown', () => {
        const { store, harita, denetim } = setup();
        denetim.selectSheets([singleId]);
        denetim.openSurface('menu');
        denetim.toggleCompare();
        expect(store.get()).toMatchObject({ compare: true, surface: null });
        expect(harita.setCompare).toHaveBeenLastCalledWith(true);
        denetim.commit(TODAY, { final: true });
        expect(harita.setCompare).toHaveBeenLastCalledWith(false);
        expect(store.get().compare).toBe(true);
    });
});

describe('where the divider starts (bound to the sheets)', () => {
    const start = span => {
        const { store, harita, denetim } = setup({ ayarlar: SINIRLI });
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

describe('repositioning the divider (bound to the sheets)', () => {
    const Y1940 = stopIndexByKey('1940');
    const Y1950 = stopIndexByKey('1950');
    const firstOf = stop => STOPS[stop].layers[0].id;
    const comparingAt = (divider, span = [0, 100]) => {
        const ctx = setup({ ayarlar: SINIRLI });
        ctx.denetim.selectSheets([singleId]);
        ctx.denetim.toggleCompare();
        ctx.denetim.setDivider(divider);
        ctx.harita.span.mockReturnValue(span);
        return ctx;
    };

    it('moves a divider that no longer cuts the new sheets', () => {
        const { store, harita, denetim } = setup({ ayarlar: SINIRLI });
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
        const pile = setup({ ayarlar: SINIRLI });
        pile.denetim.selectSheets([ids1939[0]]);
        pile.denetim.toggleCompare();
        pile.denetim.setDivider(8);
        pile.harita.span.mockReturnValue([17, 100]);
        pile.denetim.selectTogether();
        expect(pile.store.get().divider).toBe(58.5);

        const photo = setup({ ayarlar: SINIRLI });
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
        const { store, harita, denetim, open } = setup({ ayarlar: SINIRLI });
        harita.span.mockReturnValue([17, 100]);
        const pending = denetim.start({
            view: { center: [32.85, 39.93], zoom: 14 },
            stop: Y1939,
            sheets: [ids1939[0]],
            opacity: null,
            divider: 8
        });
        open();
        await pending;
        expect(store.get().divider).toBe(8);
    });
});

describe('the divider free across the map (AYARLAR.ayracSinirli false)', () => {
    const Y1940 = stopIndexByKey('1940');
    const Y1950 = stopIndexByKey('1950');
    const firstOf = stop => STOPS[stop].layers[0].id;

    it('is the default setting', () => {
        expect(AYARLAR.ayracSinirli).toBe(false);
        const { store, harita, denetim } = setup();
        denetim.selectSheets([singleId]);
        harita.span.mockReturnValue([10, 40]);
        denetim.toggleCompare();
        expect(store.get().divider).toBe(50);
        expect(harita.span).not.toHaveBeenCalled();
    });

    it('opens where it was, even beside the sheets', () => {
        [[10, 40], [70, 100], [0, 0]].forEach(span => {
            const { store, harita, denetim } = setup({ ayarlar: SERBEST });
            denetim.selectSheets([singleId]);
            harita.span.mockReturnValue(span);
            denetim.toggleCompare();
            expect(store.get().divider).toBe(50);
        });
    });

    it('stays outside the new sheets when the year, the pile or the photo changes', () => {
        const year = setup({ ayarlar: SERBEST });
        year.denetim.selectSheets([firstOf(Y1950)]);
        year.denetim.toggleCompare();
        year.denetim.setDivider(8);
        year.harita.span.mockReturnValue([17, 100]);
        year.denetim.selectSheets([firstOf(Y1940)]);
        expect(year.store.get().divider).toBe(8);

        const pile = setup({ ayarlar: SERBEST });
        pile.denetim.selectSheets([ids1939[0]]);
        pile.denetim.toggleCompare();
        pile.denetim.setDivider(92);
        pile.harita.span.mockReturnValue([17, 60]);
        pile.denetim.selectTogether();
        expect(pile.store.get().divider).toBe(92);
    });

    it('is not corrected when the camera settles or a preview passes', () => {
        const { store, harita, denetim } = setup({ ayarlar: SERBEST });
        denetim.selectSheets([singleId]);
        denetim.toggleCompare();
        denetim.setDivider(8);
        harita.map.isMoving.mockReturnValue(true);
        harita.commit.mockReturnValue(true);
        harita.span.mockReturnValue([60, 90]);
        denetim.preview(Y1940);
        denetim.commit(Y1940, { final: true });
        harita.map.isMoving.mockReturnValue(false);
        denetim.mapMoved({ programmatic: true });
        expect(store.get().divider).toBe(8);
    });

    it('keeps the explicit divider of a comparison link outside its sheets', async () => {
        const { store, harita, denetim, open } = setup({ ayarlar: SERBEST });
        harita.span.mockReturnValue([17, 60]);
        const pending = denetim.start({
            view: { center: [32.85, 39.93], zoom: 14 },
            stop: Y1939,
            sheets: [ids1939[0]],
            opacity: null,
            divider: 90
        });
        open();
        await pending;
        expect(store.get().divider).toBe(90);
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
    const link = { view: {}, stop: Y1939, sheets: ids1939.slice(0, 2), opacity: 70, divider: 30 };

    it('shows the linked sheets with the camera of the link', async () => {
        const { store, harita, denetim, open } = setup();
        denetim.start(link);
        expect(store.get()).toMatchObject({
            index: Y1939, opak: Object.fromEntries(ids1939.slice(0, 2).map(id => [id, 70])), compare: true, divider: 30, ready: false
        });
        open();
        await flush();
        // Several sheets of a together year in a link: exactly those sheets, nothing more.
        const listed = ids1939.slice(0, 2);
        expect(shown(harita.commit.mock.calls[0]).sort()).toEqual(listed.slice().sort());
        expect(harita.commit.mock.calls[0][1]).toEqual({ camera: 'never', odak: drawOrder(listed.map(layerById)), sag: [] });
        expect(harita.setOpacity).toHaveBeenCalledWith(
            Object.fromEntries(listed.map(id => [id, 0.7]))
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
        expect(harita.commit.mock.calls[0][1]).toEqual({ camera: 'auto', odak: [layerById(singleId)], sag: [] });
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
        expect(year.store.get().opak).toEqual({});
        expect(opakOf(year.store.get(), pile1939[0])).toBe(100);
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
        { name: 'opens today from c=t', suffix: `l=${A}*40&c=t`, stop: TODAY, sheets: [], opak: {}, compare: false, divider: 50 },
        { name: 'uses the explicit cl sheet and its opacity in a swipe', suffix: `l=${A}*35,${B}*80&c=s40&cl=${A}`, stop: Y1940, sheets: [A], opak: { [A]: 35 }, compare: true, divider: 40 },
        { name: 'prefers explicit cl over a matching active year', suffix: `l=${A}*35,${B}*80&y=1950&c=s40&cl=${A}`, stop: Y1940, sheets: [A], opak: { [A]: 35 }, compare: true, divider: 40 },
        { name: 'ignores unknown cl and uses the top layer year', suffix: `l=${A},${B}&c=s40&cl=unknown`, stop: Y1950, sheets: [B], opak: { [B]: 100 }, compare: true, divider: 40 },
        { name: 'opens every listed sheet of a take-turns year, each with its own opacity', suffix: `l=${P}*20,${Q}*80`, stop: Y1928, sheets: [P, Q], opak: { [P]: 20, [Q]: 80 }, compare: false, divider: 50 },
        { name: 'keeps catalog order for the listed take-turns sheets', suffix: `l=${Q}*80,${P}*20`, stop: Y1928, sheets: [P, Q], opak: { [P]: 20, [Q]: 80 }, compare: false, divider: 50 },
        { name: 'defaults a listed take-turns sheet without opacity to 100', suffix: `l=${P}*20,${Q}`, stop: Y1928, sheets: [P, Q], opak: { [P]: 20, [Q]: 100 }, compare: false, divider: 50 },
        { name: 'opens every year of an old multi-year link, the top one on the ruler', lower: [A], suffix: `l=${A}*25,${B}*65`, stop: Y1950, sheets: [B], opak: { [A]: 25, [B]: 65 }, compare: false, divider: 50 },
        { name: 'a two-photo 1939 link opens just those two photographs', suffix: `l=${U}*35,${K}*75`, stop: Y1939, sheets: [U, K], opak: { [U]: 35, [K]: 75 }, compare: false, divider: 50 },
        { name: 'a two-photo 1939 swipe opens just those two photographs', suffix: `l=${U}*35,${K}*75&c=s30`, stop: Y1939, sheets: [U, K], opak: { [U]: 35, [K]: 75 }, compare: true, divider: 30 },
        { name: 'explicit 1939 cl opens only that photograph', suffix: `l=${U}*35,${K}*75&c=s30&cl=${U}`, stop: Y1939, sheets: [U], opak: { [U]: 35 }, compare: true, divider: 30 },
        { name: 'reads a short name with opacity in a swipe', suffix: 'l=1940*70&c=s45', stop: Y1940, sheets: [A], opak: { [A]: 70 }, compare: true, divider: 45 },
        { name: 'reads a short name of one sheet in a together year', suffix: 'l=1939-kizilay', stop: Y1939, sheets: [K], opak: { [K]: 100 }, compare: false, divider: 50 },
        { name: 'keeps year-only opacity, swipe divider and together year', suffix: 'y=1939&o=65&c=s72', stop: Y1939, sheets: pile1939, opak: Object.fromEntries(pile1939.map(id => [id, 65])), compare: true, divider: 72 },
        { name: 'reads c=o as opacity comparison without a swipe', suffix: `l=${A}*80&c=o`, stop: Y1940, sheets: [A], opak: { [A]: 80 }, compare: false, divider: 50 }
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
            Object.keys(row.opak).forEach(id => expect(opakOf(state, id)).toBe(row.opak[id]));
            expect(state.compare).toBe(row.compare);
            expect(state.divider).toBe(row.divider);
            expect(state.ready).toBe(true);
            // A whole together year is remembered as the year; any other choice as its sheets.
            const wholeYear = STOPS[row.stop].together && row.sheets.length === STOPS[row.stop].pile.length;
            const expectedPicks = row.sheets.length && !wholeYear ? { [STOPS[row.stop].key]: row.sheets } : {};
            expect(state.picks).toEqual(expectedPicks);
            expect(harita.commit).toHaveBeenCalledTimes(1);
            const [layers, options] = harita.commit.mock.calls[0];
            const lower = (row.lower || []).map(layerById);
            expect(layers).toEqual([...lower, ...drawOrder(row.sheets.map(layerById))]);
            expect(options).toEqual({ camera: 'never', odak: drawOrder(row.sheets.map(layerById)), sag: [] });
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
        divider: null
    };
    // 1940 below, 1950 on the ruler at half strength.
    const withTwo = (ayarlar = SINIRLI) => {
        const ctx = setup({ ayarlar });
        ctx.denetim.toggleSheet(A1940);
        ctx.denetim.toggleSheet(A1950);
        ctx.denetim.setOpacity(50);
        return ctx;
    };

    it('draws all selections bottom first and hands the top as odak', () => {
        // Bound to the sheets, so the divider's span is measured over every drawn one.
        const { store, harita, denetim } = setup({ ayarlar: SINIRLI });
        denetim.toggleSheet(A1940);
        denetim.toggleSheet(A1950);
        expect(drawnIds(store.get())).toEqual([A1940, A1950]);
        expect(shown(lastCall(harita.commit))).toEqual([A1940, A1950]);
        expect(lastCall(harita.commit)[1]).toEqual({ camera: 'rescue', odak: [layerById(A1950)], sag: [] });

        denetim.preview(Y1939);
        const state = store.get();
        expect(shown(lastCall(harita.preview))).toEqual(drawnIds(state));
        expect(lastCall(harita.preview)[1]).toEqual({
            odak: drawOrder(state.sheets.map(layerById).filter(Boolean)),
            sag: []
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
        denetim.toggleSheet(A1950);
        expect(lastCall(harita.setOpacity)[0]).toEqual(saydamliklar(store.get()));
        expect(calledBefore(harita.setOpacity, harita.commit)).toBe(true);

        harita.setOpacity.mockClear();
        harita.commit.mockClear();
        denetim.toggleSheet(A1940);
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
        denetim.toggleSheet(A1940);
        expect(store.get().altta).toEqual([]);
        expect(store.get().divider).toBe(58.5);
        expect(shown(lastCall(harita.span))).toEqual([A1950]);
    });

    it('leaves a free divider where it is when a lower year leaves', () => {
        const { store, harita, denetim } = withTwo(SERBEST);
        denetim.toggleCompare();
        denetim.setDivider(8);
        harita.span.mockReturnValue([17, 100]);
        denetim.toggleSheet(A1940);
        expect(store.get().altta).toEqual([]);
        expect(store.get().divider).toBe(8);
        expect(harita.span).not.toHaveBeenCalled();
    });

    it('keeps lower years while the ruler passes over them and over today, and restores them on leaving', () => {
        const { store, denetim } = withTwo();
        const lower = store.get().altta[0];
        expect(lower).toEqual({ index: Y1940, sheets: [A1940] });

        denetim.preview(Y1940);
        expect(store.get().altta).toEqual([lower]);
        expect(secimler(store.get()).map(secim => secim.index)).toEqual([Y1940]);

        denetim.preview(Y1950);
        expect(secimler(store.get()).map(secim => [secim.index, opakOf(store.get(), secim.sheets[0])]))
            .toEqual([[Y1940, 100], [Y1950, 50]]);

        denetim.preview(TODAY);
        expect(store.get().altta).toEqual([lower]);
        expect(secimler(store.get())).toEqual([]);

        denetim.preview(Y1950);
        expect(secimler(store.get()).map(secim => [secim.index, opakOf(store.get(), secim.sheets[0])]))
            .toEqual([[Y1940, 100], [Y1950, 50]]);
    });

    it('rescues the camera with several years on commit and clears lower years only on a final commit at today', () => {
        const multi = withTwo();
        multi.harita.commit.mockClear();
        multi.denetim.commit(Y1950, { final: true });
        expect(lastCall(multi.harita.commit)[1]).toEqual({ camera: 'rescue', odak: [layerById(A1950)], sag: [] });

        multi.denetim.preview(TODAY);
        multi.denetim.commit(TODAY, { final: false });
        expect(multi.store.get().altta).toEqual([{ index: Y1940, sheets: [A1940] }]);

        multi.denetim.commit(TODAY, { final: true });
        expect(multi.store.get().altta).toEqual([]);
        // Strengths belong to the images and last the whole visit.
        expect(opakOf(multi.store.get(), A1950)).toBe(50);

        const direct = withTwo();
        direct.denetim.commit(TODAY, { final: true });
        expect(direct.store.get().altta).toEqual([]);

        const noLower = setup();
        noLower.denetim.selectSheets([singleId]);
        noLower.denetim.setOpacity(60);
        noLower.denetim.preview(TODAY);
        noLower.denetim.commit(TODAY, { final: true });
        expect(noLower.store.get().altta).toEqual([]);
        expect(opakOf(noLower.store.get(), singleId)).toBe(60);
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
        expect(together.store.get().altta).toEqual([{ index: Y1940, sheets: [A1940] }]);

        const alone = withTwo();
        alone.denetim.selectSheets([firstOf(Y1928)], { alone: true });
        expect(alone.store.get().index).toBe(Y1928);
        expect(alone.store.get().sheets).toEqual([firstOf(Y1928)]);
        expect(alone.store.get().altta).toEqual([]);
        expect(opakOf(alone.store.get(), firstOf(Y1928))).toBe(100);
        expect(shown(lastCall(alone.harita.commit))).toEqual([firstOf(Y1928)]);

        const aloneYear = withTwo();
        aloneYear.denetim.selectSheets([ids1939[2], ids1939[0]], { alone: true });
        expect(aloneYear.store.get().index).toBe(Y1939);
        expect(aloneYear.store.get().sheets).toEqual(pile1939);
        expect(aloneYear.store.get().altta).toEqual([]);
        expect(pile1939.map(id => opakOf(aloneYear.store.get(), id))).toEqual(pile1939.map(() => 100));

        const noLower = setup();
        noLower.denetim.selectSheets([A1940]);
        noLower.denetim.setOpacity(40);
        noLower.denetim.selectSheets([A1950], { alone: true });
        expect(noLower.store.get().altta).toEqual([]);
        expect(opakOf(noLower.store.get(), A1950)).toBe(100);
        expect(opakOf(noLower.store.get(), A1940)).toBe(40);
    });

    it('changes one selection opacity per slider step with one store change, one map call and one link update', () => {
        const { store, harita, denetim, onLinkChange } = setup();
        denetim.toggleSheet(A1940);
        denetim.setOpacity(80);
        denetim.toggleSheet(A1950);
        denetim.setOpacity(50);
        denetim.toggleSheet(firstOf(Y1928));
        denetim.setOpacity(50);
        const beforeAltta = store.get().altta;
        const heard = vi.fn();
        store.subscribe(heard);
        harita.setOpacity.mockClear();
        harita.commit.mockClear();
        onLinkChange.mockClear();

        denetim.setOpacity(35, Y1940);
        const state = store.get();
        expect(opakOf(state, A1940)).toBe(35);
        expect(opakOf(state, firstOf(Y1928))).toBe(50);
        expect(state.altta).toBe(beforeAltta);
        expect(heard).toHaveBeenCalledTimes(1);
        expect(harita.setOpacity).toHaveBeenCalledTimes(1);
        expect(harita.setOpacity).toHaveBeenCalledWith(saydamliklar(state));
        expect(harita.commit).not.toHaveBeenCalled();
        expect(onLinkChange).toHaveBeenCalledTimes(1);

        harita.setOpacity.mockClear();
        onLinkChange.mockClear();
        heard.mockClear();
        denetim.setOpacity(65);
        expect(opakOf(store.get(), firstOf(Y1928))).toBe(65);
        expect(opakOf(store.get(), A1940)).toBe(35);
        expect(heard).toHaveBeenCalledTimes(1);
        expect(harita.setOpacity).toHaveBeenCalledTimes(1);
        expect(harita.setOpacity).toHaveBeenCalledWith(saydamliklar(store.get()));
        expect(onLinkChange).toHaveBeenCalledTimes(1);

        // By id: one image of a year, the others of that year stay; the same value is no change.
        heard.mockClear();
        denetim.setOpacity(20, A1950);
        expect(opakOf(store.get(), A1950)).toBe(20);
        denetim.setOpacity(20, A1950);
        expect(heard).toHaveBeenCalledTimes(1);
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
        expect(opakOf(state, A1940)).toBe(70);
        expect(state.picks).toEqual({ 1940: [A1940] });
        expect(state.altta).toEqual([
            { index: Y1950, sheets: [A1950] },
            { index: Y1939, sheets: [ids1939[0]] }
        ]);
        expect(opakOf(state, A1950)).toBe(45);
        expect(opakOf(state, ids1939[0])).toBe(30);
        expect(drawnIds(state)).toEqual([A1950, ids1939[0], A1940]);
        expect(shown(lastCall(harita.commit))).toEqual([A1950, ids1939[0], A1940]);
        expect(lastCall(harita.commit)[1]).toEqual({ camera: 'never', odak: [layerById(A1940)], sag: [] });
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
        fromLower.denetim.toggleSheet(A1950);
        fromLower.denetim.mapStatus({ loading: false, error: true, failed: 1, failedIds: [A1940] });
        fromLower.denetim.selectSheets([A1940]);
        expect(fromLower.harita.retry).toHaveBeenCalledTimes(1);

        const stillLower = setup();
        stillLower.denetim.selectSheets([A1940]);
        stillLower.denetim.toggleSheet(A1950);
        stillLower.denetim.mapStatus({ loading: false, error: true, failed: 1, failedIds: [A1950] });
        stillLower.denetim.toggleSheet(firstOf(Y1928));
        expect(stillLower.harita.retry).toHaveBeenCalledTimes(1);
    });

    it('can add a year from the list without leaving it', () => {
        const { store, denetim } = setup();
        denetim.selectSheets([A1940]);
        denetim.openSurface('tumu');
        denetim.toggleSheet(A1950);
        expect(secimler(store.get())).toHaveLength(2);
        expect(store.get().surface).toBe('tumu');
        expect(opakOf(store.get(), A1950)).toBe(100);
        denetim.toggleSheet(firstOf(Y1928));
        expect(secimler(store.get())).toHaveLength(EN_COK);
        expect(store.get().surface).toBe('tumu');
    });

    it('schedules the link after changing the boxes and round-trips the stack', () => {
        const { store, denetim, onLinkChange } = setup();
        denetim.toggleSheet(firstOf(Y1928));
        denetim.setOpacity(30);
        denetim.toggleSheet(A1950);
        denetim.setOpacity(50);
        denetim.toggleCompare();
        denetim.setDivider(35);
        denetim.openSurface('tumu');
        onLinkChange.mockClear();

        denetim.toggleSheet(A1940);
        denetim.setOpacity(80);
        expect(onLinkChange).toHaveBeenCalledTimes(2);
        const state = store.get();
        expect(state.compare).toBe(true);
        expect(state.surface).toBe('tumu');
        const view = linkBase.view;
        const yaz = st => okuBaglanti(yazBaglanti({
            view,
            stop: st.index,
            sheets: st.sheets,
            opak: st.opak,
            altta: st.altta,
            compare: st.compare,
            divider: st.divider,
            sag: st.sag
        }));
        const opened = yaz(state);
        expect(opened.stop).toBe(Y1940);
        expect(opened.sheets).toEqual([A1940]);
        expect(opened.altta.map(({ index, sheets }) => ({ index, sheets }))).toEqual([
            { index: Y1928, sheets: [firstOf(Y1928)] },
            { index: Y1950, sheets: [A1950] }
        ]);
        expect(opened.opak).toMatchObject({ [firstOf(Y1928)]: 30, [A1950]: 50, [A1940]: 80 });
        expect(opened.divider).toBe(35);
        expect(opened.view).toEqual(view);

        const full = setup();
        full.denetim.toggleSheet(A1950);
        full.denetim.setOpacity(50);
        full.onLinkChange.mockClear();
        full.denetim.toggleSheet(A1940);
        expect(full.onLinkChange).toHaveBeenCalledTimes(1);
        const fullState = full.store.get();
        expect(opakOf(fullState, A1940)).toBe(100);
        const reopened = yaz(fullState);
        expect(reopened.stop).toBe(Y1940);
        expect(reopened.sheets).toEqual([A1940]);
        expect(opakOf(reopened, A1940)).toBe(100);
        expect(reopened.altta.map(({ index, sheets }) => ({ index, sheets }))).toEqual([{ index: Y1950, sheets: [A1950] }]);
        expect(reopened.opak[A1950]).toBe(50);
        expect(reopened.divider).toBeNull();
    });
});

describe('the layer boxes', () => {
    const Y1924 = stopIndexByKey('1924');
    const Y1940 = stopIndexByKey('1940');
    const Y1950 = stopIndexByKey('1950');
    const firstOf = index => STOPS[index].layers[0].id;
    const A1924 = firstOf(Y1924);
    const A1940 = firstOf(Y1940);
    const A1950 = firstOf(Y1950);
    const ids1928 = STOPS[Y1928].layers.map(layer => layer.id);
    const lastCall = mock => mock.mock.calls[mock.mock.calls.length - 1];
    const years = state => secimler(state).map(secim => ({ index: secim.index, sheets: secim.sheets }));

    it('puts the first box on the map alone and takes it off again back to today', () => {
        const { store, harita, denetim } = setup();
        denetim.toggleSheet(A1940);
        expect(store.get()).toMatchObject({ index: Y1940, sheets: [A1940], opak: {}, altta: [] });
        expect(lastCall(harita.commit)[1]).toMatchObject({ camera: 'auto' });
        denetim.toggleSheet(A1940);
        expect(store.get()).toMatchObject({ index: TODAY, sheets: [], altta: [] });
        expect(lastCall(harita.commit)[1]).toMatchObject({ camera: 'never' });
    });

    it('keeps the camera for a box ticked from Katmanlar (katmanSecenegi, r20)', () => {
        const { store, harita, denetim } = setup();
        denetim.toggleSheet(A1940, { camera: 'never' });
        expect(store.get()).toMatchObject({ index: Y1940, sheets: [A1940] });
        expect(lastCall(harita.commit)[1]).toMatchObject({ camera: 'never' });
        denetim.toggleSheet(A1950, { camera: 'never' });
        expect(lastCall(harita.commit)[1]).toMatchObject({ camera: 'never' });
        denetim.toggleSheet(ids1928[1], { camera: 'never' });
        expect(lastCall(harita.commit)[1]).toMatchObject({ camera: 'never' });
    });

    it('lays a new year on top at full strength and keeps the strength of the others', () => {
        const { store, harita, denetim } = setup();
        denetim.toggleSheet(A1940);
        denetim.setOpacity(60);
        denetim.toggleSheet(A1950);
        expect(years(store.get())).toEqual([
            { index: Y1940, sheets: [A1940] },
            { index: Y1950, sheets: [A1950] }
        ]);
        expect(store.get()).toMatchObject({ index: Y1950, opak: { [A1940]: 60 }, altta: [{ index: Y1940 }] });
        expect(opakOf(store.get(), A1950)).toBe(100);
        expect(lastCall(harita.commit)[1]).toMatchObject({ camera: 'rescue' });
    });

    it('takes off a lower year without touching the top one', () => {
        const { store, denetim } = setup();
        denetim.toggleSheet(A1940);
        denetim.toggleSheet(A1950);
        denetim.toggleSheet(A1940);
        expect(store.get()).toMatchObject({ index: Y1950, sheets: [A1950], altta: [] });
    });

    it('adds and removes sheets of one year in catalog order', () => {
        const { store, denetim } = setup();
        denetim.toggleSheet(ids1928[3]);
        denetim.toggleSheet(ids1928[1]);
        expect(store.get()).toMatchObject({ index: Y1928, sheets: [ids1928[1], ids1928[3]], altta: [] });
        denetim.toggleSheet(ids1928[3]);
        expect(store.get()).toMatchObject({ index: Y1928, sheets: [ids1928[1]] });
    });

    it('draws a whole together year in its pile order', () => {
        const { store, denetim } = setup();
        ids1939.forEach(id => denetim.toggleSheet(id));
        expect(store.get().index).toBe(Y1939);
        expect(store.get().sheets).toEqual(pile1939);
    });

    it(`closes the lowest year past ${EN_COK} years and says so`, () => {
        const { store, denetim } = setup();
        denetim.toggleSheet(A1924);
        denetim.toggleSheet(A1940);
        denetim.toggleSheet(A1950);
        denetim.toggleSheet(ids1928[0]);
        expect(years(store.get()).map(year => year.index)).toEqual([Y1940, Y1950, Y1928]);
        expect(store.get().toast.metin).toBe(`En fazla ${EN_COK} yıl birlikte açılabilir. ${STOPS[Y1924].label} kapatıldı.`);
    });

    it('ignores unknown sheets', () => {
        const { store, harita, denetim } = setup();
        denetim.toggleSheet('yok');
        denetim.showSheet('yok');
        expect(store.get()).toMatchObject({ index: TODAY, sheets: [] });
        expect(harita.fit).not.toHaveBeenCalled();
    });

    it('turns every box off at once', () => {
        const { store, denetim } = setup();
        denetim.toggleSheet(A1940);
        denetim.toggleSheet(A1950);
        denetim.clearSheets();
        expect(store.get()).toMatchObject({ index: TODAY, sheets: [], altta: [] });
    });

    it('brings one sheet into view', () => {
        const { store, harita, denetim } = setup();
        store.set({ offscreen: true });
        denetim.showSheet(A1940);
        expect(harita.fit).toHaveBeenCalledWith([layerById(A1940)]);
        expect(store.get().offscreen).toBe(false);
    });
});

describe('R3: two old images side by side', () => {
    const Y1937 = stopIndexByKey('1937');
    const [ayrinti, genel] = STOPS[Y1937].layers.map(layer => layer.id);
    const Y1940 = stopIndexByKey('1940');
    const A1940 = STOPS[Y1940].layers[0].id;
    const lastCall = mock => mock.mock.calls[mock.mock.calls.length - 1];

    const ikiHarita = () => {
        const ctx = setup();
        ctx.denetim.selectSheets([ayrinti]);
        ctx.denetim.compareWith(genel);
        return ctx;
    };

    it('"Karşılaştır" opens the divider with the other 1937 plan on the right', () => {
        const { store, harita, denetim } = ikiHarita();
        const state = store.get();
        expect(state).toMatchObject({
            compare: true, index: Y1937, sheets: [ayrinti], sag: { index: Y1937, sheets: [genel] }, taraf: 'sol'
        });
        expect(state.onceki).toMatchObject({ index: Y1937, sheets: [ayrinti] });
        const [left, options] = lastCall(harita.commit);
        expect(left.map(layer => layer.id)).toEqual([ayrinti]);
        expect(options.sag.map(layer => layer.id)).toEqual([genel]);
        expect(harita.setCompare).toHaveBeenLastCalledWith(true);
        expect(denetim).toBeTruthy();
    });

    it('moves the side being edited and the ruler with it, and keeps the other side', () => {
        const { store, denetim } = ikiHarita();
        denetim.setTaraf('sol');
        expect(store.get().taraf).toBe('sol');
        denetim.preview(Y1940);
        denetim.commit(Y1940, { final: true });
        expect(store.get()).toMatchObject({ index: Y1940, sheets: [A1940], sag: { index: Y1937, sheets: [genel] } });
        denetim.setTaraf('sag');
        denetim.preview(SINGLE);
        expect(store.get()).toMatchObject({ index: Y1940, sag: { index: SINGLE, sheets: [singleId] } });
        // The ruler on today for the right side is "Bugün" again.
        denetim.commit(TODAY, { final: true });
        expect(store.get()).toMatchObject({ index: Y1940, sag: null });
    });

    it('takes the right side back to today with "Bugün’e dön" and closes its surface', () => {
        const { store, denetim } = ikiHarita();
        denetim.openSurface('buguneDon');
        denetim.buguneDon();
        expect(store.get()).toMatchObject({ compare: true, sag: null, surface: null, sheets: [ayrinti] });
        denetim.openSurface('buguneDon');
        denetim.buguneDon();
        expect(store.get().surface).toBe(null);
    });

    it('keeps each image its own strength on both sides, across a year change and back', () => {
        const { store, harita, denetim } = ikiHarita();
        denetim.setOpacity(35, ayrinti);
        expect(lastCall(harita.setOpacity)[0]).toEqual({ [ayrinti]: 0.35, [genel]: 1 });
        denetim.setTaraf('sol');
        denetim.preview(Y1940);
        denetim.commit(Y1940, { final: true });
        denetim.preview(Y1937);
        denetim.commit(Y1937, { final: true });
        expect(store.get().sheets).toEqual([ayrinti]);
        expect(opakOf(store.get(), ayrinti)).toBe(35);
        expect(opakOf(store.get(), genel)).toBe(100);
        expect(saydamliklar(store.get())).toEqual({ [ayrinti]: 0.35, [genel]: 1 });
    });

    it('puts back the layout from before the comparison when the divider closes', () => {
        const { store, denetim } = setup();
        denetim.toggleSheet(A1940);
        denetim.toggleSheet(ayrinti);
        denetim.setOpacity(60, A1940);
        const before = secimler(store.get()).map(secim => secim.index);
        denetim.compareWith(genel);
        expect(store.get().altta).toEqual([{ index: Y1940, sheets: [A1940] }]);
        denetim.setTaraf('sol');
        denetim.selectSheets([singleId], { alone: true });
        expect(store.get().altta).toEqual([]);
        denetim.toggleCompare();
        const after = store.get();
        expect(after).toMatchObject({ compare: false, sag: null, onceki: null, taraf: 'sol' });
        expect(secimler(after).map(secim => secim.index)).toEqual(before);
        expect(opakOf(after, A1940)).toBe(60);
    });

    it('selects a picture of the right side from the selector without touching the left', () => {
        const { store, denetim } = ikiHarita();
        denetim.setTaraf('sag');
        denetim.selectSheets([ayrinti], { camera: 'never' });
        // The detailed plan is now on both sides: the right shows it, the left keeps its own.
        expect(store.get()).toMatchObject({ sheets: [ayrinti], sag: { index: Y1937, sheets: [ayrinti] } });
        expect(store.get().sagPicks['1937']).toEqual([ayrinti]);
        expect(store.get().picks['1937']).toEqual([ayrinti]);
    });

    it('writes and reads both sides, their strengths and the divider in the link', async () => {
        const { store, denetim } = ikiHarita();
        denetim.setOpacity(35, ayrinti);
        denetim.setDivider(42);
        const state = store.get();
        const link = okuBaglanti(yazBaglanti({
            view: { center: [32.85, 39.93], zoom: 14 },
            stop: state.index,
            sheets: state.sheets,
            altta: state.altta,
            opak: state.opak,
            compare: state.compare,
            divider: state.divider,
            sag: state.sag
        }));
        const reopened = setup();
        const pending = reopened.denetim.start(link);
        reopened.open();
        await pending;
        expect(reopened.store.get()).toMatchObject({
            index: Y1937, sheets: [ayrinti], sag: { index: Y1937, sheets: [genel] }, compare: true, divider: 42
        });
        expect(opakOf(reopened.store.get(), ayrinti)).toBe(35);
        expect(opakOf(reopened.store.get(), genel)).toBe(100);
    });
});
