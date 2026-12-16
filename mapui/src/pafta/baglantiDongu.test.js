import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { okuBaglanti, yazBaglanti } from './baglanti';
import { createDenetim } from './denetim';
import { createStore, opakOf } from './durum';
import { STOPS, TODAY, stopIndexByKey } from './katalog';

const view = { center: [32.85, 39.93], zoom: 14 };

function setup() {
    let open;
    const harita = {
        ready: new Promise(resolve => { open = resolve; }),
        onceIdle: vi.fn(),
        span: vi.fn(() => [0, 100]),
        viewBounds: () => [32.8, 39.9, 32.9, 39.96],
        view: () => ({ center: [32.85, 39.93], zoom: 14 }),
        ...Object.fromEntries(['preview', 'commit', 'prefetch', 'retry', 'fit', 'setOpacity', 'setCompare',
            'setPin', 'setMe', 'go', 'home'].map(name => [name, vi.fn()]))
    };
    const store = createStore();
    const denetim = createDenetim({
        store,
        harita,
        loadPlaces: () => Promise.resolve({ places: [] }),
        loadStreets: () => Promise.resolve({ places: [] }),
        shareCurrentView: () => Promise.resolve()
    });
    return { store, harita, denetim, open };
}

async function startWith(link) {
    const ctx = setup();
    const pending = ctx.denetim.start(link);
    ctx.open();
    await pending;
    return ctx;
}

async function expectRoundTrip(input) {
    const link = okuBaglanti(yazBaglanti(input));
    expect(link).not.toBeNull();
    expect(link.view).toEqual(input.view);
    const ctx = await startWith(link);
    const state = ctx.store.get();
    expect(state.index).toBe(input.stop);
    expect(state.sheets).toEqual(input.sheets);
    // Every sheet keeps the strength its year had.
    const strength = value => (value === undefined ? 100 : value);
    input.sheets.forEach(id => expect(opakOf(state, id)).toBe(strength(input.opacity)));
    expect(state.altta).toEqual((input.altta || []).map(entry => ({
        index: entry.index,
        sheets: entry.sheets
    })));
    (input.altta || []).forEach(entry => entry.sheets
        .forEach(id => expect(opakOf(state, id)).toBe(strength(entry.opacity))));
    const compared = Boolean(input.compare && input.sheets.length);
    expect(state.compare).toBe(compared);
    expect(state.divider).toBe(compared ? Math.round(input.divider === undefined ? 50 : input.divider) : 50);
    return ctx;
}

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe('link round trips into the store', () => {
    const Y1928 = stopIndexByKey('1928');
    const Y1939 = stopIndexByKey('1939');
    const Y1940 = stopIndexByKey('1940');
    const ids1928 = STOPS[Y1928].layers.map(layer => layer.id);
    const ids1939 = STOPS[Y1939].layers.map(layer => layer.id);
    const pile1939 = STOPS[Y1939].pile.map(layer => layer.id);
    const pair1928 = [ids1928[0], ids1928[2]];
    const pair1939 = [ids1939[0], ids1939[2]];

    it('round trips today and a single sheet unchanged', async () => {
        const today = await expectRoundTrip({
            view,
            stop: TODAY,
            sheets: [],
            opacity: 100,
            compare: true,
            divider: 40
        });
        expect(today.store.get().picks).toEqual({});

        const single = await expectRoundTrip({
            view,
            stop: Y1940,
            sheets: ['ibrahimsaricicek-1940'],
            opacity: 70,
            compare: true,
            divider: 40
        });
        expect(single.store.get().picks).toEqual({ 1940: ['ibrahimsaricicek-1940'] });
    });

    it('round trips a single non-together year with two sheets', async () => {
        const ctx = await expectRoundTrip({
            view,
            stop: Y1928,
            sheets: pair1928,
            opacity: 70,
            compare: true,
            divider: 40
        });
        expect(ctx.store.get().picks).toEqual({ 1928: pair1928 });
    });

    it('round trips a subset of a together year', async () => {
        const ctx = await expectRoundTrip({
            view,
            stop: Y1939,
            sheets: pair1939,
            opacity: 60,
            compare: true,
            divider: 30
        });
        expect(ctx.store.get().picks).toEqual({ 1939: pair1939 });
    });

    it('round trips a whole together year as the whole pile', async () => {
        const ctx = await expectRoundTrip({
            view,
            stop: Y1939,
            sheets: pile1939,
            opacity: 80,
            compare: true,
            divider: 40
        });
        expect(ctx.store.get().picks).toEqual({});
    });

    it('round trips three years with different opacities and multi-sheet years', async () => {
        const ctx = await expectRoundTrip({
            view,
            stop: Y1940,
            sheets: ['ibrahimsaricicek-1940'],
            opacity: 50,
            altta: [
                { index: Y1928, sheets: pair1928, opacity: 80 },
                { index: Y1939, sheets: pair1939, opacity: 60 }
            ],
            compare: true,
            divider: 40
        });
        expect(ctx.store.get().picks).toEqual({ 1940: ['ibrahimsaricicek-1940'] });
    });
});
