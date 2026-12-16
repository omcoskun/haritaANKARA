// The state of the Pafta interface: one small store, its starting value and the questions the
// rest of the code asks about it. Nothing here knows about the map, React or the browser.
import { STOPS, TODAY, drawOrder, layerById } from './katalog';
import { DEFAULT_LABEL_TOGGLES } from '../services/labelsService';

export const EN_COK = 3; // how many selections (years) may lie on the map at once

export const ILK_DURUM = {
    index: TODAY, // the stop on the ruler
    sheets: [], // ids of the sheets shown, all of that stop; empty only for today
    picks: {}, // stop key -> ids chosen by hand in this visit
    opacity: 100, // percent, one value for the whole set
    // Years laid under the one on the ruler, bottom first: { index, sheets, opacity }. The fields
    // above always describe the top one. An entry of the same stop as the ruler is kept but not
    // shown (see secimler), so passing over its year on the ruler loses nothing.
    altta: [],
    compare: false,
    hiddenAt: null, // stop where the old sheets were hidden from the open visibility card
    divider: 50, // percent from the left
    labels: false,
    labelToggles: { ...DEFAULT_LABEL_TOGGLES },
    surface: null, // the one open surface (see yuzeyler.js)
    filter: null, // category shown in "Tüm katmanlar", null for all
    loading: false,
    error: false,
    failed: 0, // how many sheets of the set could not be loaded (plural notice)
    failedIds: [], // and which ones
    offscreen: false,
    places: 'yukleniyor', // the place list: 'yukleniyor' | 'hazir' | 'hata'
    streets: 'bekliyor', // the street list, loaded by the search: 'bekliyor' until then, then as places
    toast: { metin: '', acik: false },
    ready: false // the map can draw
};

export function createStore(initial = ILK_DURUM) {
    let state = { ...initial };
    const listeners = new Set();
    return {
        get: () => state,
        // Merges a patch; listeners hear about it only if something changed.
        set(patch) {
            const changed = Object.keys(patch).some(key => patch[key] !== state[key]);
            if (!changed) return;
            state = { ...state, ...patch };
            Array.from(listeners).forEach(listener => listener(state));
        },
        subscribe(listener) {
            listeners.add(listener);
            return () => listeners.delete(listener);
        }
    };
}

export const stopOf = state => STOPS[state.index];

export const layersOf = state => state.sheets.map(layerById).filter(Boolean);

// Everything on the map as the visitor chose it, bottom first, the ruler's own year last:
// [{ index, stop, sheets, layers, opacity }]. Empty for today.
export function secimler(state) {
    if (!state.sheets.length) return [];
    return [
        ...state.altta.filter(secim => secim.index !== state.index),
        { index: state.index, sheets: state.sheets, opacity: state.opacity }
    ].map(secim => ({ ...secim, stop: STOPS[secim.index], layers: secim.sheets.map(layerById).filter(Boolean) }));
}

// Years lie on top of each other, not just the sheets of one.
export const coklu = state => secimler(state).length > 1;

// The sheets to draw, bottom first. Within a year the large ones lie lowest; a year never
// reaches into the one above it.
export const cizilenler = state => secimler(state).flatMap(secim => drawOrder(secim.layers));

// How strongly each of them is drawn, as a fraction by sheet id.
export const saydamliklar = state => Object.fromEntries(
    secimler(state).flatMap(secim => secim.sheets.map(id => [id, secim.opacity / 100]))
);

// Positions of the shown sheets in their stop's list (the ruler marks them).
export function ordinalsOf(state) {
    const { layers } = stopOf(state);
    return layersOf(state).map(layer => layers.indexOf(layer));
}

// [R2] The sheets of the ruler's year are on the map together (not one of them picked alone).
export const birlikte = state => Boolean(stopOf(state).together) && state.sheets.length > 1;

export const comparing = state => state.compare && state.sheets.length > 0;

// Which notice stands over the map: a failed sheet matters more than one out of sight.
export function noticeOf(state) {
    if (!state.sheets.length) return null;
    if (state.error) return 'hata';
    return state.offscreen ? 'disarida' : null;
}

// Cards about the current sheets have nothing to say once the stop no longer fits them.
export function surfaceFits(surface, state) {
    if (surface === 'secici') return stopOf(state).count > 1;
    if (surface === 'ekle') return state.sheets.length > 0 && secimler(state).length < EN_COK;
    if (surface === 'bilgi' || surface === 'opak') return state.sheets.length > 0;
    return true;
}
