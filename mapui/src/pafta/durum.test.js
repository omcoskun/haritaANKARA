import { describe, it, expect, vi } from 'vitest';
import {
    ILK_DURUM, acikGoruntuler, cizilenler, coklu, comparing, createStore, duzen, ikiTarih, noticeOf, opakOf, ordinalsOf,
    sagda, sagdakiler, saydamliklar, secimler
} from './durum';
import { STOPS, TODAY, stopIndexByKey } from './katalog';

const of1939 = STOPS[stopIndexByKey('1939')];
const with1939 = sheets => ({ ...ILK_DURUM, index: stopIndexByKey('1939'), sheets });

describe('store', () => {
    it('starts at today with nothing on the map', () => {
        const store = createStore();
        expect(store.get().index).toBe(TODAY);
        expect(store.get().sheets).toEqual([]);
        expect(store.get()).not.toHaveProperty('labels');
        expect(store.get()).not.toHaveProperty('labelToggles');
    });

    it('merges a patch and tells its listeners once', () => {
        const store = createStore();
        const heard = vi.fn();
        store.subscribe(heard);
        store.set({ divider: 40, compare: true });
        expect(heard).toHaveBeenCalledTimes(1);
        expect(store.get()).toMatchObject({ divider: 40, compare: true, taraf: 'sol', sag: null });
    });

    it('stays quiet when nothing changed and after unsubscribing', () => {
        const store = createStore();
        const heard = vi.fn();
        const stop = store.subscribe(heard);
        store.set({ divider: 50 });
        stop();
        store.set({ divider: 40 });
        expect(heard).not.toHaveBeenCalled();
    });

    it('lets a listener unsubscribe while being told', () => {
        const store = createStore();
        const second = vi.fn();
        const stop = store.subscribe(() => stop());
        store.subscribe(second);
        store.set({ divider: 40 });
        expect(second).toHaveBeenCalledTimes(1);
    });
});

describe('questions about the state', () => {
    it('gives the positions of the shown sheets', () => {
        const ids = of1939.layers.map(layer => layer.id);
        expect(ordinalsOf(with1939([ids[2], ids[0]]))).toEqual([2, 0]);
        expect(ordinalsOf(ILK_DURUM)).toEqual([]);
    });

    it('compares only with something to compare', () => {
        expect(comparing({ ...ILK_DURUM, compare: true })).toBe(false);
        expect(comparing({ ...with1939([of1939.layers[0].id]), compare: true })).toBe(true);
    });

    it('puts a failure before a sheet out of sight, and has no notice for today', () => {
        const state = with1939([of1939.layers[0].id]);
        expect(noticeOf(state)).toBe(null);
        expect(noticeOf({ ...state, offscreen: true })).toBe('disarida');
        expect(noticeOf({ ...state, offscreen: true, error: true })).toBe('hata');
        expect(noticeOf({ ...ILK_DURUM, error: true, offscreen: true })).toBe(null);
    });
});

describe('several years at once', () => {
    const at = key => stopIndexByKey(key);
    const first = key => STOPS[at(key)].layers[0].id;
    const secim = (key, sheets = [first(key)]) => ({ index: at(key), sheets });
    const ids1939 = of1939.layers.map(layer => layer.id);
    const opak = { [first('1940')]: 50, ...Object.fromEntries(ids1939.map(id => [id, 60])) };
    const state = { ...ILK_DURUM, ...secim('1940'), opak, altta: [secim('1924'), secim('1939', ids1939)] };

    it('lists the selections bottom first, the ruler last', () => {
        expect(secimler(state).map(item => [item.stop.key, item.sheets.length])).toEqual([['1924', 1], ['1939', 5], ['1940', 1]]);
        expect(coklu(state)).toBe(true);
        expect(secimler(ILK_DURUM)).toEqual([]);
        expect(coklu({ ...ILK_DURUM, ...secim('1940') })).toBe(false);
    });

    it('hides, and does not lose, a lower year while the ruler stands on it', () => {
        const over = { ...state, ...secim('1924') };
        expect(secimler(over).map(item => item.stop.key)).toEqual(['1939', '1924']);
        expect(over.altta).toHaveLength(2);
    });

    it('shows nothing of them while the ruler passes over today', () => {
        expect(secimler({ ...state, index: TODAY, sheets: [] })).toEqual([]);
        expect(cizilenler({ ...state, index: TODAY, sheets: [] })).toEqual([]);
    });

    it('draws year over year, large sheets lowest within a year, each with its own strength', () => {
        const ids = cizilenler(state).map(layer => layer.id);
        expect(ids[0]).toBe(first('1924'));
        expect(ids.slice(1, -1)).toEqual(of1939.pile.map(layer => layer.id));
        expect(ids[ids.length - 1]).toBe(first('1940'));
        const strength = saydamliklar(state);
        expect(strength[first('1924')]).toBe(1);
        of1939.layers.forEach(layer => expect(strength[layer.id]).toBe(0.6));
        expect(strength[first('1940')]).toBe(0.5);
    });
});

describe('one strength per image', () => {
    it('is 100 until set, and kept by id', () => {
        const [a, b] = of1939.layers.map(layer => layer.id);
        const state = { ...with1939([a, b]), opak: { [a]: 35 } };
        expect(opakOf(state, a)).toBe(35);
        expect(opakOf(state, b)).toBe(100);
        expect(opakOf(ILK_DURUM, a)).toBe(100);
    });

    it('lets two images of one year differ', () => {
        const Y1924 = stopIndexByKey('1924');
        const [turkce, osmanlica] = STOPS[Y1924].layers.map(layer => layer.id);
        const state = { ...ILK_DURUM, index: Y1924, sheets: [osmanlica], altta: [], opak: { [turkce]: 35 } };
        expect(saydamliklar(state)).toEqual({ [osmanlica]: 1 });
        expect(saydamliklar({ ...state, sheets: [turkce] })).toEqual({ [turkce]: 0.35 });
    });
});

describe('two sides of a comparison', () => {
    const Y1924 = stopIndexByKey('1924');
    const [turkce, osmanlica] = STOPS[Y1924].layers.map(layer => layer.id);
    const base = { ...ILK_DURUM, index: Y1924, sheets: [turkce], compare: true, sag: { index: Y1924, sheets: [osmanlica] }, opak: { [osmanlica]: 70 } };

    it('compares an old right side even with nothing on the left', () => {
        expect(comparing({ ...base, index: TODAY, sheets: [] })).toBe(true);
        expect(ikiTarih(base)).toBe(true);
        expect(ikiTarih({ ...base, sag: null })).toBe(false);
    });

    it('draws the right side apart, with its own strengths', () => {
        expect(sagdakiler(base).map(layer => layer.id)).toEqual([osmanlica]);
        expect(sagdakiler({ ...base, compare: false })).toEqual([]);
        expect(saydamliklar(base)).toEqual({ [turkce]: 1, [osmanlica]: 0.7 });
    });

    it('lets the ruler see the side it changes', () => {
        expect(sagda(base)).toBe(false);
        expect(duzen(base)).toBe(base);
        const sag = { ...base, taraf: 'sag', sagPicks: { 1924: [osmanlica] }, altta: [{ index: 3, sheets: ['x'] }] };
        expect(sagda(sag)).toBe(true);
        expect(duzen(sag)).toMatchObject({ index: Y1924, sheets: [osmanlica], picks: { 1924: [osmanlica] }, altta: [] });
        expect(duzen({ ...sag, sag: null })).toMatchObject({ index: TODAY, sheets: [] });
        expect(acikGoruntuler(base)).toEqual([turkce, osmanlica]);
    });
});
