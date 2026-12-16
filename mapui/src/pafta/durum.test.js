import { describe, it, expect, vi } from 'vitest';
import { EN_COK, ILK_DURUM, cizilenler, coklu, comparing, createStore, noticeOf, ordinalsOf, saydamliklar, secimler, surfaceFits } from './durum';
import { STOPS, TODAY, stopIndexByKey } from './katalog';

const of1939 = STOPS[stopIndexByKey('1939')];
const with1939 = sheets => ({ ...ILK_DURUM, index: stopIndexByKey('1939'), sheets });

describe('store', () => {
    it('starts at today with nothing on the map', () => {
        const store = createStore();
        expect(store.get().index).toBe(TODAY);
        expect(store.get().sheets).toEqual([]);
    });

    it('merges a patch and tells its listeners once', () => {
        const store = createStore();
        const heard = vi.fn();
        store.subscribe(heard);
        store.set({ opacity: 40, labels: true });
        expect(heard).toHaveBeenCalledTimes(1);
        expect(store.get()).toMatchObject({ opacity: 40, labels: true, divider: 50 });
    });

    it('stays quiet when nothing changed and after unsubscribing', () => {
        const store = createStore();
        const heard = vi.fn();
        const stop = store.subscribe(heard);
        store.set({ opacity: 100 });
        stop();
        store.set({ opacity: 50 });
        expect(heard).not.toHaveBeenCalled();
    });

    it('lets a listener unsubscribe while being told', () => {
        const store = createStore();
        const second = vi.fn();
        const stop = store.subscribe(() => stop());
        store.subscribe(second);
        store.set({ opacity: 50 });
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

    it('knows which cards fit the stop', () => {
        const single = STOPS.findIndex(stop => stop.count === 1);
        const one = { ...ILK_DURUM, index: single, sheets: [STOPS[single].layers[0].id] };
        expect(surfaceFits('secici', one)).toBe(false);
        expect(surfaceFits('bilgi', one)).toBe(true);
        expect(surfaceFits('opak', ILK_DURUM)).toBe(false);
        expect(surfaceFits('menu', ILK_DURUM)).toBe(true);
        expect(surfaceFits(null, ILK_DURUM)).toBe(true);
    });
});

describe('several years at once', () => {
    const at = key => stopIndexByKey(key);
    const first = key => STOPS[at(key)].layers[0].id;
    const secim = (key, opacity, sheets = [first(key)]) => ({ index: at(key), sheets, opacity });
    const state = { ...ILK_DURUM, ...secim('1940', 50), altta: [secim('1924', 100), secim('1939', 60, of1939.layers.map(layer => layer.id))] };

    it('lists the selections bottom first, the ruler last', () => {
        expect(secimler(state).map(item => [item.stop.key, item.opacity])).toEqual([['1924', 100], ['1939', 60], ['1940', 50]]);
        expect(coklu(state)).toBe(true);
        expect(secimler(ILK_DURUM)).toEqual([]);
        expect(coklu({ ...ILK_DURUM, ...secim('1940', 50) })).toBe(false);
    });

    it('hides, and does not lose, a lower year while the ruler stands on it', () => {
        const over = { ...state, ...secim('1924', 50) };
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

    it('offers another year only next to one, and up to the limit', () => {
        expect(EN_COK).toBe(3);
        expect(surfaceFits('ekle', ILK_DURUM)).toBe(false);
        expect(surfaceFits('ekle', { ...ILK_DURUM, ...secim('1940', 100) })).toBe(true);
        expect(surfaceFits('ekle', state)).toBe(false);
    });
});
