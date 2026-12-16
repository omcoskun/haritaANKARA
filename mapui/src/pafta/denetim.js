// What the visitor can do, in one place. Every action changes the store, tells the map and
// keeps the link up to date; the React components only call these functions.
//
// The map (harita.js) and everything that touches the browser are passed in, so the rules can
// be tested without either.
import { STOPS, TODAY, drawOrder, layerById, stopIndexOf } from './katalog';
import { bestSheet, isOffscreen } from './kamera';
import { EN_COK, cizilenler, coklu, comparing, layersOf, saydamliklar, secimler, surfaceFits } from './durum';
import { preparePlaces, searchPrepared, zoomForPlace } from '../services/searchService';
import { SHARE_RESULT } from '../services/shareService';
import { LABEL_GROUPS } from '../services/labelsService';

export const TOAST_MS = 2600;
export const PREFETCH_DELAY_MS = 400;
export const LOCATE_ZOOM = 15;
const LOCATE_OPTIONS = { timeout: 8000, maximumAge: 60000 };
const MAX_RESULTS = 8;

/*
 *   store         from durum.js
 *   harita        from harita.js
 *   loadPlaces    () => Promise<{ places }>, districts, quarters and landmarks
 *   loadStreets   () => Promise<{ places }>, the much longer list of streets
 *   shareCurrentView () => Promise<SHARE_RESULT>, shares or copies the current view
 *   geolocation   navigator.geolocation, or null
 *   onLinkChange  something the link carries has changed
 */
export function createDenetim({ store, harita, loadPlaces, loadStreets, shareCurrentView, geolocation, onLinkChange = () => {} }) {
    let places = null;
    let streets = null;
    let prepared = null;
    let prefetched = false;
    let destroyed = false;
    let toastTimer = null;
    let prefetchTimer = null;

    // Controller-only bookkeeping: the sheet set last seen, the divider preference of the current
    // ruler gesture, a divider correction waiting for the camera, navigation and location requests.
    const keyOf = state => secimler(state)
        .map(secim => `${secim.index}\u0001${secim.sheets.slice().sort().join('\u0000')}`)
        .join('\u0002');
    let selectedKey = keyOf(store.get());
    let gestureDivider = null;
    let pendingDivider = null; // { key, preference }
    let dividerDirty = false;
    let committing = false;
    let navigating = false;
    let navigationMoved = false;
    let navigationToken = 0;
    let navigation = null;
    let locationGeneration = 0;

    const mapIsMoving = () => Boolean(
        harita.map && typeof harita.map.isMoving === 'function' && harita.map.isMoving()
    );

    // A drag by the visitor starts before its moveend: what they asked for earlier is off. A divider
    // still waiting for the camera keeps waiting, for the place where the visitor stops.
    const onMoveStart = event => {
        if (!event || !event.originalEvent) return;
        locationGeneration += 1;
        navigation = null;
    };
    const listening = Boolean(harita.map && typeof harita.map.on === 'function');
    if (listening) harita.map.on('movestart', onMoveStart);

    // ---- sheets --------------------------------------------------------------------------

    const drawn = () => cizilenler(store.get());
    const odakOf = state => drawOrder(layersOf(state));

    // A changed set must get its strengths before it is shown, never after.
    function syncOpacity(state) {
        if (!state.sheets.length) return; // today shows no sheets of its own
        harita.setOpacity(state.hiddenAt === null ? saydamliklar(state) : 0);
    }

    // What a stop shows: the sheet the visitor picked there, shown alone; otherwise the whole
    // year together where that is possible (R2); otherwise the sheet that suits the view.
    function sheetsFor(index) {
        const stop = STOPS[index];
        if (!stop.layers.length) return [];
        const picked = store.get().picks[stop.key];
        if (picked) return picked;
        if (stop.together) return stop.pile.map(layer => layer.id);
        if (stop.layers.length === 1) return [stop.layers[0].id];
        return [bestSheet(stop.layers, harita.viewBounds(), harita.view().center).id];
    }

    // Where the divider cuts the sheets: where it was strictly inside them, otherwise the middle.
    // An empty span (no width yet) has nothing to say and leaves the preference alone.
    function dividerInSheets(preference = store.get().divider) {
        const [from, to] = harita.span(drawn());
        if (!(to > from)) return null;
        return preference > from && preference < to ? preference : (from + to) / 2;
    }

    function applyDivider(preference) {
        if (!comparing(store.get())) return;
        const next = dividerInSheets(preference);
        if (next !== null && next !== store.get().divider) store.set({ divider: next });
    }

    function finishDivider() {
        if (!pendingDivider) return;
        const { key, preference } = pendingDivider;
        if (keyOf(store.get()) !== key || !comparing(store.get())) {
            pendingDivider = null;
            dividerDirty = false;
            return;
        }
        const next = dividerInSheets(preference);
        if (next === null) return;
        pendingDivider = null;
        dividerDirty = false;
        if (next !== store.get().divider) store.set({ divider: next });
    }

    // Puts the sheets of the state on the map at full resolution. dragging: the ruler is still
    // held, so the map keeps its rings away.
    function settle(camera, { retryFrom = null, dragging = false } = {}) {
        const state = store.get();
        const fits = surfaceFits(state.surface, state);
        const nextSurface = fits ? state.surface : null;
        const leaving = state.hiddenAt !== null && nextSurface !== 'opak';
        store.set({
            offscreen: false,
            surface: nextSurface,
            ...(leaving ? { hiddenAt: null } : {})
        });
        navigation = null;
        const key = keyOf(state);
        if (!comparing(state)) {
            pendingDivider = null;
            dividerDirty = false;
        } else if (dividerDirty || gestureDivider !== null || (pendingDivider && pendingDivider.key === key)) {
            const preference = gestureDivider !== null
                ? gestureDivider
                : (pendingDivider && pendingDivider.key === key ? pendingDivider.preference : state.divider);
            pendingDivider = { key, preference };
        }
        syncOpacity(store.get());
        committing = true;
        let moved = false;
        try {
            moved = Boolean(harita.commit(drawn(), { camera, odak: odakOf(store.get()), ...(dragging && { rest: false }) }));
        } finally {
            committing = false;
        }
        harita.setCompare(comparing(store.get()));
        if (pendingDivider && (!moved || !mapIsMoving())) finishDivider();
        if (retryFrom && retryFrom.failed) {
            const now = store.get();
            const sheets = secimler(now).flatMap(secim => secim.sheets);
            const retained = sheets.some(id => retryFrom.sheets.includes(id));
            if (retained && (now.error || now.failed > 0)) harita.retry();
        }
        // A camera still on its way reports its end to mapMoved, which writes the link then.
        if (!pendingDivider || !mapIsMoving()) onLinkChange();
    }

    function preview(index) {
        const before = store.get();
        const sheets = sheetsFor(index);
        const key = keyOf({ ...before, index, sheets });
        const changed = key !== selectedKey;
        if (changed && gestureDivider === null) gestureDivider = before.divider;
        store.set({ index, sheets, offscreen: false });
        syncOpacity(store.get());
        harita.preview(drawn(), { odak: odakOf(store.get()) });
        if (!changed) return;
        selectedKey = key;
        pendingDivider = null;
        dividerDirty = comparing(store.get());
        if (dividerDirty) applyDivider(gestureDivider);
    }

    // Mid-drag the camera stays put, unless nothing of the sheets is on screen.
    function commit(index, { final }) {
        if (index !== store.get().index) preview(index);
        const state = store.get();
        const patch = {};
        if (final && state.index === TODAY && state.altta.length) {
            patch.altta = [];
            patch.opacity = 100;
        }
        if (state.hiddenAt !== null && state.index !== state.hiddenAt) patch.hiddenAt = null;
        if (Object.keys(patch).length) store.set(patch);
        settle(final && !coklu(store.get()) ? 'auto' : 'rescue', { dragging: !final });
        if (final) gestureDivider = null;
    }

    // Keeps only known sheets of the first known sheet's stop, once each, in catalogue order.
    function normalize(ids) {
        const known = ids.map(layerById).filter(Boolean);
        if (!known.length) return null;
        const index = stopIndexOf(known[0]);
        const order = new Map(STOPS[index].layers.map((layer, position) => [layer.id, position]));
        const sheets = Array.from(new Set(known.map(layer => layer.id).filter(id => order.has(id))))
            .sort((a, b) => order.get(a) - order.get(b));
        return { index, sheets };
    }

    function failureSnapshot() {
        const state = store.get();
        const sheets = secimler(state).flatMap(secim => secim.sheets);
        return { sheets, failed: Boolean(state.error || state.failed > 0) };
    }

    // Every selection change ends the same way: patch the store, keep the divider key in step
    // and redraw, asking again for any failed sheet still on the map.
    function applySelection(patch, { camera = 'auto' } = {}) {
        const retryFrom = failureSnapshot();
        const key = keyOf({ ...store.get(), ...patch });
        const changed = key !== selectedKey;
        gestureDivider = null;
        if (changed) pendingDivider = null;
        store.set({ ...patch, hiddenAt: null });
        if (changed) {
            selectedKey = key;
            dividerDirty = comparing(store.get());
        }
        settle(camera, { retryFrom });
    }

    // Jump straight to sheets of one stop (chooser, all layers, a link). One sheet is shown alone
    // and counts as the visitor's pick for its year. Several sheets are the year together where
    // that year can be shown so, otherwise the first of them alone: a set is never built by hand.
    function selectSheets(ids, { alone = false } = {}) {
        const choice = normalize(ids);
        if (!choice) return;
        const stop = STOPS[choice.index];
        if (choice.sheets.length > 1 && stop.together) {
            selectTogether(choice.index, { alone });
            return;
        }
        const before = store.get();
        const sheets = choice.sheets.slice(0, 1);
        const patch = {
            index: choice.index,
            sheets,
            picks: { ...before.picks, [stop.key]: sheets }
        };
        if (alone && before.altta.length) {
            patch.altta = [];
            patch.opacity = 100;
        }
        applySelection(patch);
    }

    // "Hepsi birlikte": back to the whole year, forgetting the pick made there.
    function selectTogether(index = store.get().index, { alone = false } = {}) {
        const stop = STOPS[index];
        if (!stop || !stop.together) return;
        const before = store.get();
        const sheets = stop.pile.map(layer => layer.id);
        const picks = { ...before.picks };
        delete picks[stop.key];
        const patch = { index, picks, sheets };
        if (alone && before.altta.length) {
            patch.altta = [];
            patch.opacity = 100;
        }
        applySelection(patch);
    }

    // Puts another year on top at half strength, keeping the visible years under it. The
    // visibility card opens to show the years, unless `kart` is false (the list on a wide
    // screen stays open beside the map, so more years can follow from it).
    function addSelection(ids, { kart = true } = {}) {
        const choice = normalize(ids);
        if (!choice) return;
        const before = store.get();
        const visible = secimler(before);
        if (visible.length >= EN_COK) return;
        if (visible.some(secim => secim.index === choice.index)) return;
        if (!visible.length) {
            selectSheets(ids);
            return;
        }
        const stop = STOPS[choice.index];
        const wholeYear = choice.sheets.length > 1 && stop.together;
        const sheets = wholeYear ? stop.pile.map(layer => layer.id) : choice.sheets.slice(0, 1);
        const picks = { ...before.picks };
        if (wholeYear) delete picks[stop.key];
        else picks[stop.key] = sheets.slice();
        applySelection({
            index: choice.index,
            sheets,
            opacity: 50,
            altta: visible.map(secim => ({
                index: secim.index,
                sheets: secim.sheets.slice(),
                opacity: secim.opacity
            })),
            picks,
            ...(kart ? { surface: 'opak' } : {})
        });
    }

    // Takes one year off the map; removing the top promotes the next visible one.
    function removeSelection(index) {
        const before = store.get();
        const visible = secimler(before);
        if (visible.length < 2) return;
        const top = visible[visible.length - 1];
        if (index === top.index) {
            const promoted = visible[visible.length - 2];
            const picks = { ...before.picks };
            if (promoted.sheets.length === 1) picks[promoted.stop.key] = promoted.sheets.slice();
            else delete picks[promoted.stop.key];
            applySelection({
                index: promoted.index,
                sheets: promoted.sheets.slice(),
                opacity: promoted.opacity,
                altta: visible.slice(0, -2).map(secim => ({
                    index: secim.index,
                    sheets: secim.sheets.slice(),
                    opacity: secim.opacity
                })),
                picks
            }, { camera: 'never' });
            return;
        }
        if (!visible.some(secim => secim.index === index)) return;
        applySelection({
            altta: visible.slice(0, -1)
                .filter(secim => secim.index !== index)
                .map(secim => ({
                    index: secim.index,
                    sheets: secim.sheets.slice(),
                    opacity: secim.opacity
                }))
        }, { camera: 'never' });
    }

    // Swaps a lower year with the top one, carrying its sheets and opacity up with it.
    function raiseSelection(index) {
        const before = store.get();
        const visible = secimler(before);
        if (visible.length < 2) return;
        const top = visible[visible.length - 1];
        const lower = visible.slice(0, -1);
        const at = lower.findIndex(secim => secim.index === index);
        if (at === -1) return;
        const promoted = lower[at];
        const altta = lower.map((secim, position) => {
            const entry = position === at ? top : secim;
            return {
                index: entry.index,
                sheets: entry.sheets.slice(),
                opacity: entry.opacity
            };
        });
        const picks = { ...before.picks };
        if (promoted.sheets.length === 1) picks[promoted.stop.key] = promoted.sheets.slice();
        else delete picks[promoted.stop.key];
        applySelection({
            index: promoted.index,
            sheets: promoted.sheets.slice(),
            opacity: promoted.opacity,
            altta,
            picks
        }, { camera: 'rescue' });
    }

    function onlyTop() {
        applySelection({ altta: [], opacity: 100 }, { camera: 'never' });
    }

    // The small pictures of all sheets: the nearest stops first, and of each stop the sheets
    // it would show before the others.
    function prefetchAll() {
        if (prefetched || destroyed) return;
        prefetched = true;
        const { index } = store.get();
        const near = STOPS
            .map((stop, i) => ({ stop, i, distance: Math.abs(i - index) }))
            .sort((a, b) => a.distance - b.distance);
        const first = near.flatMap(({ i }) => sheetsFor(i)).map(layerById);
        const rest = near.flatMap(({ stop }) => stop.layers).filter(layer => !first.includes(layer));
        harita.prefetch([...first, ...rest]);
    }

    // ---- the map's own news --------------------------------------------------------------

    function mapStatus({ loading, error, failed = 0, failedIds = [] }) {
        store.set({ loading, error, failed, failedIds });
    }

    function applyOffscreen(allowNotice) {
        const visible = secimler(store.get());
        if (!visible.length) return;
        const offscreen = visible
            .map(secim => isOffscreen(harita.coverage(secim.layers)))
            .every(Boolean);
        if (!allowNotice && offscreen) return;
        if (offscreen !== store.get().offscreen) store.set({ offscreen });
    }

    // resized: the map changed size and did not move; that is nobody's action.
    function mapMoved({ programmatic, resized = false }) {
        if (programmatic) {
            if (committing) return;
            if (navigating) {
                navigationMoved = true;
                return;
            }
            if (pendingDivider) finishDivider();
            if (navigation !== null) {
                navigation = null;
                applyOffscreen(true);
            } else {
                applyOffscreen(false);
            }
            onLinkChange();
            return;
        }
        // A move by hand supersedes navigation and location requests.
        if (!resized) {
            navigation = null;
            locationGeneration += 1;
        }
        if (pendingDivider) finishDivider();
        applyOffscreen(true);
        onLinkChange();
    }

    function showSheets() {
        navigation = null;
        store.set({ offscreen: false });
        harita.fit(drawn());
    }

    function retry() {
        harita.retry();
    }

    // ---- opacity, comparison -------------------------------------------------------------

    function setOpacity(opacity, index = store.get().index) {
        const state = store.get();
        const patch = index === state.index
            ? { opacity }
            : {
                altta: state.altta.map(secim => (
                    secim.index === index ? { ...secim, opacity } : secim
                ))
            };
        if (state.hiddenAt !== null) patch.hiddenAt = null;
        store.set(patch);
        syncOpacity(store.get());
        onLinkChange();
    }

    // The eye in the visibility card: all old sheets off at once, or back as they were.
    function toggleHidden() {
        const state = store.get();
        if (state.surface !== 'opak' || !state.sheets.length) return;
        store.set({ hiddenAt: state.hiddenAt === null ? state.index : null });
        syncOpacity(store.get());
    }

    function toggleCompare() {
        const state = store.get();
        const compare = !state.compare;
        const hidden = state.hiddenAt !== null;
        pendingDivider = null;
        dividerDirty = false;
        const patch = { compare };
        if (compare) {
            const next = dividerInSheets();
            patch.surface = null;
            if (next !== null && next !== state.divider) patch.divider = next;
        }
        if (hidden) patch.hiddenAt = null;
        store.set(patch);
        if (hidden) syncOpacity(store.get());
        harita.setCompare(comparing(store.get()));
        onLinkChange();
    }

    // ---- surfaces ------------------------------------------------------------------------

    function openSurface(surface) {
        if (!surfaceFits(surface, store.get())) return;
        const state = store.get();
        if (state.hiddenAt !== null && surface !== 'opak') {
            store.set({ surface, hiddenAt: null });
            syncOpacity(store.get());
        } else {
            store.set({ surface });
        }
        // A failed list is asked for again the next time the search opens.
        if (surface === 'arama') ensurePlaces().then(ensureStreets).catch(() => {});
    }

    const closeSurface = () => {
        const state = store.get();
        if (state.hiddenAt !== null) {
            store.set({ surface: null, hiddenAt: null });
            syncOpacity(store.get());
            return;
        }
        store.set({ surface: null });
    };

    // ---- places: search, labels, location ------------------------------------------------

    function ensurePlaces() {
        if (places) return Promise.resolve(places);
        store.set({ places: 'yukleniyor' });
        return loadPlaces().then(result => {
            places = result.places;
            store.set({ places: 'hazir' });
            return places;
        }, error => {
            store.set({ places: 'hata' });
            throw error;
        });
    }

    // The streets join the search when they arrive; until then, and if they never do, the search
    // works with the places alone.
    function ensureStreets() {
        if (streets || store.get().streets === 'yukleniyor') return Promise.resolve();
        store.set({ streets: 'yukleniyor' });
        return loadStreets().then(result => {
            streets = result.places;
            prepared = null;
            store.set({ streets: 'hazir' });
        }, () => store.set({ streets: 'hata' }));
    }

    function search(query) {
        if (!places) return [];
        if (!prepared) prepared = preparePlaces(streets ? [...places, ...streets] : places);
        return searchPrepared(prepared, query, { maxResults: MAX_RESULTS });
    }

    // A camera move asked for by the visitor (a search place or their location). Its completion
    // may raise the off-screen notice; automatic fits never do.
    function navigate(center, zoom) {
        const token = ++navigationToken;
        navigation = token;
        pendingDivider = null;
        dividerDirty = false;
        navigating = true;
        navigationMoved = false;
        try {
            harita.go(center, zoom);
        } finally {
            navigating = false;
        }
        if (navigation === token && navigationMoved && !mapIsMoving()) {
            navigation = null;
            applyOffscreen(true);
        }
        if (navigationMoved) onLinkChange();
    }

    function choosePlace(place) {
        closeSurface();
        locationGeneration += 1;
        harita.setPin(place);
        navigate(place.center, zoomForPlace(place));
    }

    function setLabels(labels) {
        store.set({ labels });
        onLinkChange();
        if (!labels) {
            harita.setLabels(false);
            return;
        }
        ensurePlaces().then(list => {
            // Switched off again while the list was loading; read the latest group choices.
            if (!destroyed && store.get().labels) harita.setLabels(true, list, store.get().labelToggles);
        }, () => {
            if (destroyed || !store.get().labels) return;
            store.set({ labels: false });
            onLinkChange();
            toast('Yer adları yüklenemedi.');
        });
    }

    // Each kind of today's names can be turned off independently of the master switch.
    function toggleLabelGroup(id) {
        if (!LABEL_GROUPS.some(group => group.id === id)) return;
        const state = store.get();
        const labelToggles = { ...state.labelToggles, [id]: state.labelToggles[id] === false };
        store.set({ labelToggles });
        if (state.labels && places) harita.setLabels(true, places, labelToggles);
    }

    // Back to the opening view without borrowing navigate's notice rule.
    function home() {
        closeSurface();
        locationGeneration += 1;
        navigation = null;
        store.set({ offscreen: false });
        harita.home();
    }

    function locate() {
        closeSurface();
        const generation = ++locationGeneration;
        const current = () => !destroyed && generation === locationGeneration;
        const failed = () => {
            if (!current()) return;
            toast('Konum alınamadı.');
        };
        if (!geolocation) {
            failed();
            return;
        }
        geolocation.getCurrentPosition(({ coords }) => {
            if (!current()) return;
            const point = [coords.longitude, coords.latitude];
            if (!harita.isInsideCity(point)) {
                toast('Konumunuz haritanın kapsadığı alanın dışında.');
                return;
            }
            harita.setMe(point);
            navigate(point, LOCATE_ZOOM);
        }, failed, LOCATE_OPTIONS);
    }

    // ---- link, toast ---------------------------------------------------------------------

    function shareLink() {
        closeSurface();
        let pending;
        try {
            pending = shareCurrentView();
        } catch (error) {
            toast('Bağlantı kopyalanamadı.');
            return Promise.resolve();
        }
        return Promise.resolve(pending).then(result => {
            if (result === SHARE_RESULT.COPIED) toast('Bağlantı kopyalandı.');
            else if (result === SHARE_RESULT.FAILED) toast('Bağlantı kopyalanamadı.');
        }, () => {
            toast('Bağlantı kopyalanamadı.');
        });
    }

    function toast(metin) {
        if (destroyed) return;
        clearTimeout(toastTimer);
        store.set({ toast: { metin, acik: true } });
        toastTimer = setTimeout(() => store.set({ toast: { metin, acik: false } }), TOAST_MS);
    }

    // ---- start and end -------------------------------------------------------------------

    // The sheets a link opens: one sheet alone (and the visitor's pick); several sheets of a
    // together year are that year together; no sheets, the stop as the ruler opens it.
    function linkedSheets(index, ids) {
        const stop = STOPS[index];
        if (!ids.length || (ids.length > 1 && stop.together)) return { sheets: sheetsFor(index), picks: {} };
        const id = ids[ids.length - 1];
        return { sheets: [id], picks: { [stop.key]: [id] } };
    }

    // The topmost two lower years a link carries, bottom first: valid sheets only, no duplicate
    // year, never the ruler's year.
    function linkAltta(entries, topIndex) {
        const kept = [];
        const seen = new Set();
        for (let i = (entries || []).length - 1; i >= 0 && kept.length < EN_COK - 1; i -= 1) {
            const entry = entries[i];
            if (!entry || entry.index === topIndex || seen.has(entry.index)) continue;
            const stop = STOPS[entry.index];
            if (!stop || !Array.isArray(entry.sheets)) continue;
            const valid = new Set(stop.layers.map(layer => layer.id));
            const sheets = Array.from(new Set(entry.sheets.filter(id => valid.has(id))));
            if (!sheets.length) continue;
            seen.add(entry.index);
            kept.unshift({
                index: entry.index,
                sheets,
                opacity: Number.isFinite(entry.opacity) ? entry.opacity : 100
            });
        }
        return kept;
    }

    // link: what baglanti.js read from the address, or null for a plain visit.
    function start(link) {
        if (link) {
            const withoutStop = link.stop === null || link.stop === undefined;
            const index = withoutStop ? TODAY : link.stop;
            store.set({
                index,
                ...linkedSheets(index, link.sheets),
                opacity: link.opacity === null ? 100 : link.opacity,
                compare: link.divider !== null,
                divider: link.divider === null ? 50 : link.divider,
                altta: withoutStop ? [] : linkAltta(link.altta, index)
            });
            // An explicit link divider is already the visitor's choice; later changes may move it.
            selectedKey = keyOf(store.get());
            gestureDivider = null;
            pendingDivider = null;
            dividerDirty = false;
        }
        const opened = store.get().sheets;
        return harita.ready.then(() => {
            if (destroyed) return;
            const state = store.get();
            // A link carries its own camera; keep it unless the visitor has moved on already.
            settle(link && state.sheets === opened ? 'never' : 'auto');
            if (link && link.labels) setLabels(true);
            store.set({ ready: true });
            harita.onceIdle(() => {
                if (!destroyed) prefetchTimer = setTimeout(prefetchAll, PREFETCH_DELAY_MS);
            });
        });
    }

    function destroy() {
        destroyed = true;
        navigation = null;
        navigationToken += 1;
        locationGeneration += 1;
        gestureDivider = null;
        pendingDivider = null;
        dividerDirty = false;
        clearTimeout(toastTimer);
        clearTimeout(prefetchTimer);
        if (listening && typeof harita.map.off === 'function') harita.map.off('movestart', onMoveStart);
    }

    return {
        start,
        destroy,
        preview,
        commit,
        selectSheets,
        selectTogether,
        addSelection,
        removeSelection,
        raiseSelection,
        onlyTop,
        prefetchAll,
        mapStatus,
        mapMoved,
        showSheets,
        retry,
        setOpacity,
        toggleHidden,
        toggleCompare,
        setDivider: divider => {
            gestureDivider = null;
            pendingDivider = null;
            dividerDirty = false;
            store.set({ divider });
        },
        dividerDone: onLinkChange,
        setFilter: filter => store.set({ filter }),
        openSurface,
        closeSurface,
        toggleSurface: name => (store.get().surface === name ? closeSurface() : openSurface(name)),
        search,
        choosePlace,
        setLabels,
        toggleLabelGroup,
        locate,
        home,
        shareLink
    };
}
