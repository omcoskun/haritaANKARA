// The state of the Pafta interface: one small store, its starting value and the questions the
// rest of the code asks about it. Nothing here knows about the map, React or the browser.
import { STOPS, TODAY, drawOrder, layerById } from './katalog';
import { AYARLAR } from './ayarlar';

export const EN_COK = 3; // how many selections (years) may lie on the map at once

export const ILK_DURUM = {
    index: TODAY, // the stop on the ruler
    sheets: [], // ids of the sheets shown, all of that stop; empty only for today
    picks: {}, // stop key -> ids chosen by hand in this visit
    // Percent by sheet id, kept for the whole visit: a sheet put back on the map comes back as
    // strong as it was. A sheet without an entry is drawn at 100.
    opak: {},
    // Years laid under the one on the ruler, bottom first: { index, sheets }. The fields above
    // always describe the top one. An entry of the same stop as the ruler is kept but not shown
    // (see secimler), so passing over its year on the ruler loses nothing.
    altta: [],
    compare: false,
    divider: 50, // percent from the left
    // The right side of the comparison: null is today, otherwise one year { index, sheets }. The
    // left side is the ordinary state above.
    sag: null,
    sagPicks: {}, // picks made for the right side, apart from the left's
    taraf: 'sol', // the side the ruler, the year selector and the layer list change
    // The ordinary layout as it was when the right side first showed an old sheet; leaving the
    // comparison puts it back: { index, sheets, altta, picks, opak }.
    onceki: null,
    // The point asked about ("Bu noktayı hangi yıllarda görebilirim?") and the ids of the sheets
    // whose rectangle holds it: { lng, lat, idler }. While set, the ruler shows only those years.
    // Not part of a shared link.
    nokta: null,
    surface: null, // the one open surface (see yuzeyler.js)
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

// How strong one sheet is drawn, in percent.
export const opakOf = (state, id) => {
    const value = state.opak && state.opak[id];
    return Number.isFinite(value) ? value : 100;
};

// Everything on the map as the visitor chose it, bottom first, the ruler's own year last:
// [{ index, stop, sheets, layers }]. Empty for today.
export function secimler(state) {
    if (!state.sheets.length) return [];
    return [
        ...state.altta.filter(secim => secim.index !== state.index),
        { index: state.index, sheets: state.sheets }
    ].map(secim => ({
        index: secim.index,
        sheets: secim.sheets,
        stop: STOPS[secim.index],
        layers: secim.sheets.map(layerById).filter(Boolean)
    }));
}

// Years lie on top of each other, not just the sheets of one.
export const coklu = state => secimler(state).length > 1;

// The sheets to draw, bottom first. Within a year the large ones lie lowest; a year never
// reaches into the one above it.
export const cizilenler = state => secimler(state).flatMap(secim => drawOrder(secim.layers));

// The right side's sheets while comparing, bottom first; none for today.
export const sagdakiler = state => (state.compare && state.sag
    ? drawOrder(state.sag.sheets.map(layerById).filter(Boolean))
    : []);

// How strongly each sheet on the map is drawn, as a fraction by sheet id, both sides.
export const saydamliklar = state => Object.fromEntries(
    [...cizilenler(state), ...sagdakiler(state)].map(layer => [layer.id, opakOf(state, layer.id) / 100])
);

// Positions of the shown sheets in their stop's list (the ruler marks them).
export function ordinalsOf(state) {
    const { layers } = stopOf(state);
    return layersOf(state).map(layer => layers.indexOf(layer));
}

// [R2] The sheets of the ruler's year are on the map together (not one of them picked alone).
export const birlikte = state => Boolean(stopOf(state).together) && state.sheets.length > 1;

// The divider is on the screen: there is something old on at least one side.
export const comparing = state => state.compare && (state.sheets.length > 0 || Boolean(state.sag));

// The right side shows an old sheet: two pasts side by side.
export const ikiTarih = state => comparing(state) && Boolean(state.sag);

// The side the ruler and the selector work on.
export const sagda = state => comparing(state) && state.taraf === 'sag';

/*
 * The state as the edited side sees it: the left is the state itself; the right is its one year
 * with its own picks and nothing under it. Everything that describes "the year on the ruler"
 * (caption, ruler, strip, selector) reads this.
 */
export function duzen(state) {
    if (!sagda(state)) return state;
    const sag = state.sag;
    return {
        ...state,
        index: sag ? sag.index : TODAY,
        sheets: sag ? sag.sheets : [],
        picks: state.sagPicks,
        altta: []
    };
}

// The images open on either side, each once.
export function acikGoruntuler(state) {
    const ids = secimler(state).flatMap(secim => secim.sheets);
    if (comparing(state) && state.sag) ids.push(...state.sag.sheets);
    return Array.from(new Set(ids));
}

// Which notice stands over the map: a failed sheet matters more than one out of sight.
export function noticeOf(state) {
    if (!state.sheets.length && !(comparing(state) && state.sag)) return null;
    if (state.error) return 'hata';
    // AYARLAR.disaridaUyarisi off: an image out of sight says nothing (r19).
    return state.offscreen && AYARLAR.disaridaUyarisi ? 'disarida' : null;
}

// ---- the point query (design E) ----------------------------------------------------------
// Patches for store.set. Asking never changes what is on the map; the results open as the one
// open surface. Closing the results keeps the point and its filter; removing the filter takes
// both away and leaves the sheets, the camera and the divider as they are.

export const noktaSor = (lng, lat, idler) => ({ nokta: { lng, lat, idler: Array.from(idler || []) }, surface: 'nokta' });

export const noktaSonuclari = state => (state.nokta ? { surface: 'nokta' } : {});

export const noktaKapat = state => (state.surface === 'nokta' ? { surface: null } : {});

export const noktaKaldir = state => (state.nokta || state.surface === 'nokta'
    ? { nokta: null, ...(state.surface === 'nokta' && { surface: null }) }
    : {});
