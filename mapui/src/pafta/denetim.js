// What the visitor can do, in one place. Every action changes the store, tells the map and
// keeps the link up to date; the React components only call these functions.
//
// The map (harita.js) and everything that touches the browser are passed in, so the rules can
// be tested without either.
import { STOPS, TODAY, drawOrder, layerById, stopIndexOf } from './katalog';
import { FIT_MAX_ZOOM, bestSheet, fitPadding, isOffscreen } from './kamera';
import { ekrandakiler, kapsam } from './kapsam';
import {
    EN_COK, acikGoruntuler, cizilenler, coklu, comparing, duzen, layersOf, sagda, sagdakiler,
    saydamliklar, secimler
} from './durum';
import { preparePlaces, searchPrepared, zoomForPlace } from '../services/searchService';
import { SHARE_RESULT } from '../services/shareService';
import { AYARLAR } from './ayarlar';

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
 *   ayarlar       the site settings (ayarlar.js); tests pass their own
 */
export function createDenetim({
    store, harita, loadPlaces, loadStreets, shareCurrentView, geolocation, onLinkChange = () => {}, ayarlar = AYARLAR
}) {
    let places = null;
    let streets = null;
    let prepared = null;
    let destroyed = false;
    let toastTimer = null;
    let prefetchTimer = null;
    let prefetched = ''; // the ids last asked for

    // Controller-only bookkeeping: the sheet set last seen, the divider preference of the current
    // ruler gesture, a divider correction waiting for the camera, navigation and location requests.
    const keyOf = state => {
        const left = secimler(state)
            .map(secim => `${secim.index}\u0001${secim.sheets.slice().sort().join('\u0000')}`)
            .join('\u0002');
        const right = state.compare && state.sag ? `\u0003${state.sag.index}\u0001${state.sag.sheets.slice().sort().join('\u0000')}` : '';
        return left + right;
    };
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

    // ---- sides ---------------------------------------------------------------------------

    const sideOf = state => (sagda(state) ? 'sag' : 'sol');

    // The patch that puts a stop's sheets on one side. The right side has one year and no
    // other: today there is no sheet at all.
    function sidePatch(side, index, sheets) {
        if (side === 'sag') return { sag: index === TODAY || !sheets.length ? null : { index, sheets } };
        return { index, sheets };
    }

    // The ordinary layout is kept the moment the right side first shows an old sheet.
    function snapshot(state) {
        return {
            index: state.index,
            sheets: state.sheets,
            altta: state.altta,
            picks: state.picks,
            opak: state.opak
        };
    }

    // The left side never stays empty beside an old right side: that sheet moves to the left
    // and the right is today again.
    function balanced(next) {
        if (!(next.compare && next.sag && !next.sheets.length)) return {};
        return { index: next.sag.index, sheets: next.sag.sheets, altta: [], sag: null, taraf: 'sag' };
    }

    function put(patch) {
        const before = store.get();
        const next = { ...before, ...patch };
        const extra = {};
        if (next.compare && next.sag && !before.onceki && !('onceki' in patch)) extra.onceki = snapshot(before);
        store.set({ ...patch, ...extra });
    }

    // ---- sheets --------------------------------------------------------------------------

    const drawn = () => cizilenler(store.get());
    const drawnRight = () => sagdakiler(store.get());
    const odakOf = state => (sagda(state) ? sagdakiler(state) : drawOrder(layersOf(state)));

    // A changed set must get its strengths before it is shown, never after.
    function syncOpacity(state) {
        if (!state.sheets.length && !sagdakiler(state).length) return; // today shows no sheets of its own
        harita.setOpacity(saydamliklar(state));
    }

    // What a stop shows: the sheet the visitor picked there, shown alone; otherwise the whole
    // year together where that is possible (R2); otherwise the sheet that suits the view. Each
    // side of a comparison keeps its own picks.
    function sheetsFor(index, side = sideOf(store.get())) {
        const stop = STOPS[index];
        if (!stop || !stop.layers.length) return [];
        const state = store.get();
        const picked = (side === 'sag' ? state.sagPicks : state.picks)[stop.key];
        if (picked) return picked;
        if (stop.together) return stop.pile.map(layer => layer.id);
        if (stop.layers.length === 1) return [stop.layers[0].id];
        return [bestSheet(stop.layers, harita.viewBounds(), harita.view().center).id];
    }

    // Where the divider cuts the sheets: where it was strictly inside them, otherwise the middle.
    // An empty span (no width yet) has nothing to say and leaves the preference alone. When the
    // divider is not bound to the sheets (AYARLAR.ayracSinirli false) it stays where it is.
    function dividerInSheets(preference = store.get().divider) {
        if (!ayarlar.ayracSinirli) return preference;
        const [from, to] = harita.span([...drawn(), ...drawnRight()]);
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
        store.set({ offscreen: false });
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
            moved = Boolean(harita.commit(drawn(), {
                camera,
                odak: odakOf(store.get()),
                sag: drawnRight(),
                ...(dragging && { rest: false })
            }));
        } finally {
            committing = false;
        }
        harita.setCompare(comparing(store.get()));
        if (pendingDivider && (!moved || !mapIsMoving())) finishDivider();
        if (retryFrom && retryFrom.failed) {
            const now = store.get();
            const retained = acikGoruntuler(now).some(id => retryFrom.sheets.includes(id));
            if (retained && (now.error || now.failed > 0)) harita.retry();
        }
        // A camera still on its way reports its end to mapMoved, which writes the link then.
        if (!pendingDivider || !mapIsMoving()) onLinkChange();
    }

    function preview(index) {
        const before = store.get();
        const side = sideOf(before);
        const sheets = sheetsFor(index, side);
        const patch = sidePatch(side, index, sheets);
        const key = keyOf({ ...before, ...patch });
        const changed = key !== selectedKey;
        if (changed && gestureDivider === null) gestureDivider = before.divider;
        put({ ...patch, offscreen: false });
        syncOpacity(store.get());
        harita.preview(drawn(), { odak: odakOf(store.get()), sag: drawnRight() });
        if (!changed) return;
        selectedKey = key;
        pendingDivider = null;
        dividerDirty = comparing(store.get());
        if (dividerDirty) applyDivider(gestureDivider);
    }

    // Mid-drag the camera stays put, unless nothing of the sheets is on screen.
    function commit(index, { final }) {
        if (index !== duzen(store.get()).index) preview(index);
        const state = store.get();
        let patch = {};
        if (final && !sagda(state) && state.index === TODAY) {
            if (state.compare && state.sag) patch = balanced({ ...state, sheets: [] });
            else if (state.altta.length) patch.altta = [];
        }
        if (Object.keys(patch).length) {
            store.set(patch);
            selectedKey = keyOf(store.get());
        }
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
        return { sheets: acikGoruntuler(state), failed: Boolean(state.error || state.failed > 0) };
    }

    // Every selection change ends the same way: patch the store, keep the divider key in step
    // and redraw, asking again for any failed sheet still on the map.
    function applySelection(patch, { camera = 'auto' } = {}) {
        const retryFrom = failureSnapshot();
        const merged = { ...store.get(), ...patch };
        const full = { ...patch, ...balanced(merged) };
        const key = keyOf({ ...store.get(), ...full });
        const changed = key !== selectedKey;
        gestureDivider = null;
        if (changed) pendingDivider = null;
        put(full);
        if (changed) {
            selectedKey = key;
            dividerDirty = comparing(store.get());
        }
        settle(camera, { retryFrom });
    }

    // Jump straight to sheets of one stop (selector, all layers, a link) on the side being
    // edited. One sheet is shown alone and counts as the visitor's pick for its year. Several
    // sheets are the year together where that year can be shown so, otherwise the first of them
    // alone. camera: 'never' keeps the view (the selector), the notice tells about a sheet out of
    // sight. kume: several sheets of a together year stay just those (the images that hold a
    // point, E.6) instead of becoming the whole year; they count as the pick for the year.
    function selectSheets(ids, { alone = false, camera = 'auto', side = sideOf(store.get()), kume = false } = {}) {
        const choice = normalize(ids);
        if (!choice) return;
        const stop = STOPS[choice.index];
        const parca = kume && stop.together && choice.sheets.length > 1 && choice.sheets.length < stop.layers.length;
        if (choice.sheets.length > 1 && stop.together && !parca) {
            selectTogether(choice.index, { alone, camera, side });
            return;
        }
        const before = store.get();
        const sheets = parca ? yearOrder(stop, choice.sheets) : choice.sheets.slice(0, 1);
        let patch;
        if (side === 'sag') {
            patch = { sag: { index: choice.index, sheets }, sagPicks: { ...before.sagPicks, [stop.key]: sheets } };
        } else {
            patch = {
                index: choice.index,
                sheets,
                picks: { ...before.picks, [stop.key]: sheets }
            };
            if (alone && before.altta.length) patch.altta = [];
        }
        applySelection(patch, { camera });
        if (camera === 'never') applyOffscreen(true);
    }

    // "Tümünü göster": back to the whole year, forgetting the pick made there.
    function selectTogether(index = duzen(store.get()).index, { alone = false, camera = 'auto', side = sideOf(store.get()) } = {}) {
        const stop = STOPS[index];
        if (!stop || !stop.together) return;
        const before = store.get();
        const sheets = stop.pile.map(layer => layer.id);
        let patch;
        if (side === 'sag') {
            const sagPicks = { ...before.sagPicks };
            delete sagPicks[stop.key];
            patch = { sag: { index, sheets }, sagPicks };
        } else {
            const picks = { ...before.picks };
            delete picks[stop.key];
            patch = { index, picks, sheets };
            if (alone && before.altta.length) patch.altta = [];
        }
        applySelection(patch, { camera });
        if (camera === 'never') applyOffscreen(true);
    }

    // ---- the list of layers: one box per sheet -------------------------------------------

    // The sheets of a stop in the order the year keeps them: a whole together year as its pile,
    // any other choice in catalogue order.
    function yearOrder(stop, ids) {
        if (stop.together && ids.length === stop.layers.length) return stop.pile.map(layer => layer.id);
        return stop.layers.map(layer => layer.id).filter(id => ids.includes(id));
    }

    // Lays the years of the list on the map, bottom first; an empty list is today.
    function applyYears(entries, camera) {
        const before = store.get();
        if (!entries.length) {
            applySelection({ index: TODAY, sheets: [], altta: [] }, { camera: 'never' });
            return;
        }
        const picks = { ...before.picks };
        entries.forEach(entry => {
            const stop = STOPS[entry.index];
            if (stop.together && entry.sheets.length === stop.layers.length) delete picks[stop.key];
            else picks[stop.key] = entry.sheets.slice();
        });
        const top = entries[entries.length - 1];
        applySelection({
            index: top.index,
            sheets: top.sheets,
            altta: entries.slice(0, -1).map(({ index, sheets }) => ({ index, sheets })),
            picks
        }, { camera });
    }

    // The right side holds one year: a box of another year takes its place, a box of the same
    // year joins or leaves it, the last box off is today.
    function toggleRight(id, index, stop, forced) {
        const before = store.get();
        const sag = before.sag;
        const sagPicks = { ...before.sagPicks };
        let sheets;
        if (!sag || sag.index !== index) {
            sheets = [id];
        } else {
            const adding = !sag.sheets.includes(id);
            sheets = yearOrder(stop, adding ? [...sag.sheets, id] : sag.sheets.filter(sheet => sheet !== id));
        }
        if (stop.together && sheets.length === stop.layers.length) delete sagPicks[stop.key];
        else if (sheets.length) sagPicks[stop.key] = sheets.slice();
        applySelection({ sag: sheets.length ? { index, sheets } : null, sagPicks }, { camera: forced || (sheets.length ? 'auto' : 'never') });
    }

    // A box in the list: puts its sheet on the map or takes it off. Sheets of one year share
    // their place; a new year goes on top, and a year past EN_COK takes the place of the lowest
    // one. Every sheet keeps its own strength. camera: how the camera may move instead of the
    // usual (the selector's pictures move it themselves).
    function toggleSheet(id, { camera: forced } = {}) {
        const layer = layerById(id);
        if (!layer) return;
        const index = stopIndexOf(layer);
        const stop = STOPS[index];
        if (sagda(store.get())) {
            toggleRight(id, index, stop, forced);
            return;
        }
        const entries = secimler(store.get()).map(secim => ({
            index: secim.index,
            sheets: secim.sheets.slice()
        }));
        const at = entries.findIndex(entry => entry.index === index);
        if (at === -1) {
            if (entries.length >= EN_COK) {
                const [dropped] = entries.splice(0, 1);
                toast(`En fazla ${EN_COK} yıl birlikte açılabilir. ${STOPS[dropped.index].label} kapatıldı.`);
            }
            entries.push({ index, sheets: [id] });
            applyYears(entries, forced || (entries.length > 1 ? 'rescue' : 'auto'));
            return;
        }
        const own = entries[at];
        const adding = !own.sheets.includes(id);
        const sheets = adding ? yearOrder(stop, [...own.sheets, id]) : own.sheets.filter(sheet => sheet !== id);
        if (sheets.length) entries[at] = { ...own, sheets: yearOrder(stop, sheets) };
        else entries.splice(at, 1);
        applyYears(entries, forced || (adding ? (entries.length > 1 ? 'rescue' : 'auto') : 'never'));
    }

    // "Hepsini kapat": every box of the edited side off; the right side goes back to today.
    function clearSheets() {
        if (sagda(store.get())) {
            applySelection({ sag: null }, { camera: 'never' });
            return;
        }
        applyYears([], 'never');
    }

    // The frame by a ticked row: brings that one sheet into view.
    function showSheet(id) {
        const layer = layerById(id);
        if (!layer) return;
        navigation = null;
        store.set({ offscreen: false });
        harita.fit([layer]);
    }

    // ---- the selector's pictures (r5) ----------------------------------------------------

    // The part of the map hidden under the open selector, in pixels from each edge of the map:
    // "Ekranda" does not count what lies under it and a picture's sheet is framed beside it.
    let ortu = { top: 0, right: 0, bottom: 0, left: 0 };
    const haritaVar = () => Boolean(harita.map && typeof harita.map.project === 'function'
        && typeof harita.map.getContainer === 'function');

    function seciciOrtusu(next) {
        const value = { top: 0, right: 0, bottom: 0, left: 0, ...(next || {}) };
        if (['top', 'right', 'bottom', 'left'].every(key => value[key] === ortu[key])) return;
        ortu = value;
        ekrandaHesapla();
    }

    // The part of the map the visitor sees for the side being edited: the whole map less the
    // selector, and while comparing only the edited side of the divider.
    function gorunenKutu(state) {
        const container = harita.map.getContainer();
        const width = container ? container.clientWidth : 0;
        const height = container ? container.clientHeight : 0;
        const kutu = { x0: ortu.left, y0: ortu.top, x1: width - ortu.right, y1: height - ortu.bottom };
        if (comparing(state)) {
            const line = (width * state.divider) / 100;
            if (sagda(state)) kutu.x0 = Math.max(kutu.x0, line);
            else kutu.x1 = Math.min(kutu.x1, line);
        }
        return kutu;
    }

    // [r5] "Ekranda": the open sheets of the edited year that show in the visible map, by their
    // real corners. Kept in state.ekranda (ids), set only when it changes; a closed sheet is never
    // on screen. Follows the camera, the divider, the side and the selector's cover.
    function ekrandaHesapla() {
        if (destroyed || !haritaVar()) return;
        const state = store.get();
        const ids = duzen(state).sheets;
        let next = [];
        if (ids.length) {
            const project = lngLat => {
                const point = harita.map.project(lngLat);
                return point ? [point.x, point.y] : null;
            };
            next = ekrandakiler(ids, project, gorunenKutu(state));
        }
        const before = state.ekranda || [];
        if (before.length === next.length && before.every((id, i) => id === next[i])) {
            if (state.ekranda) return;
        }
        store.set({ ekranda: next });
    }

    let ekrandaFrame = null;
    const raf = typeof requestAnimationFrame === 'function' ? requestAnimationFrame : null;
    const caf = typeof cancelAnimationFrame === 'function' ? cancelAnimationFrame : null;
    function ekrandaSonra() {
        if (!raf) {
            ekrandaHesapla();
            return;
        }
        if (ekrandaFrame !== null) return;
        ekrandaFrame = raf(() => {
            ekrandaFrame = null;
            ekrandaHesapla();
        });
    }

    // Recount when what decides it changes: the sheets, the side, the divider.
    const ekrandaAnahtari = state => {
        const edited = duzen(state);
        return [edited.index, edited.sheets.join(','), comparing(state) ? `${state.divider}|${sideOf(state)}` : ''].join(';');
    };
    // Counted after the change that caused it has reached every listener, never inside it.
    let sonEkranda = ekrandaAnahtari(store.get());
    let ekrandaBekliyor = false;
    const ekrandaDinle = store.subscribe(state => {
        const key = ekrandaAnahtari(state);
        if (key === sonEkranda || ekrandaBekliyor) return;
        ekrandaBekliyor = true;
        Promise.resolve().then(() => {
            ekrandaBekliyor = false;
            sonEkranda = ekrandaAnahtari(store.get());
            ekrandaHesapla();
        });
    });
    if (listening) {
        harita.map.on('move', ekrandaSonra);
        harita.map.on('resize', ekrandaSonra);
    }

    // [r5] A picture in the selector: its sheet comes into view above the selector. A closed
    // sheet is opened first, next to the open ones of its year; the others stay as they are.
    function resmeGit(id) {
        const layer = layerById(id);
        if (!layer) return;
        if (!duzen(store.get()).sheets.includes(id)) {
            // A year shown together takes it in beside the others; any other year shows it alone.
            if (STOPS[stopIndexOf(layer)].together) toggleSheet(id, { camera: 'never' });
            else selectSheets([id], { camera: 'never' });
        }
        const koseler = kapsam(layer);
        if (!koseler || !haritaVar() || typeof harita.map.fitBounds !== 'function') {
            showSheet(id);
            return;
        }
        navigation = null;
        store.set({ offscreen: false });
        const lngs = koseler.map(point => point[0]);
        const lats = koseler.map(point => point[1]);
        const container = harita.map.getContainer();
        const size = { width: container.clientWidth, height: container.clientHeight };
        const reduced = typeof window !== 'undefined' && window.matchMedia
            && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        harita.map.fitBounds([[Math.min(...lngs), Math.min(...lats)], [Math.max(...lngs), Math.max(...lats)]], {
            padding: fitPadding(size, ortu),
            maxZoom: FIT_MAX_ZOOM,
            bearing: harita.map.getBearing(),
            pitch: harita.map.getPitch(),
            duration: reduced ? 0 : 600,
            essential: true
        }, { pafta: true });
    }

    // [r5] The outline of one sheet on the map while its picture is under the pointer: a white
    // halo and a kiremit line along its real corners. null takes it away.
    const VURGU = 'pafta-vurgu';
    function vurgula(id) {
        if (destroyed || !harita.map || typeof harita.map.getSource !== 'function') return;
        const map = harita.map;
        const koseler = id ? kapsam(id) : null;
        const data = {
            type: 'FeatureCollection',
            features: koseler ? [{
                type: 'Feature',
                properties: {},
                geometry: { type: 'LineString', coordinates: [...koseler, koseler[0]] }
            }] : []
        };
        const source = map.getSource(VURGU);
        if (source) {
            source.setData(data);
        } else {
            if (!koseler) return;
            if (typeof map.isStyleLoaded === 'function' && !map.isStyleLoaded()) return;
            map.addSource(VURGU, { type: 'geojson', data });
            map.addLayer({
                id: `${VURGU}-hale`,
                type: 'line',
                source: VURGU,
                layout: { 'line-join': 'round' },
                paint: { 'line-color': '#FFFDF8', 'line-width': 6, 'line-opacity': 0.95 }
            });
            map.addLayer({
                id: `${VURGU}-cizgi`,
                type: 'line',
                source: VURGU,
                layout: { 'line-join': 'round' },
                paint: { 'line-color': '#B4391F', 'line-width': 2.5 }
            });
        }
        // Sheets drawn later lie above it: the outline goes back on top.
        if (koseler && typeof map.moveLayer === 'function') {
            [`${VURGU}-hale`, `${VURGU}-cizgi`].forEach(layerId => {
                if (map.getLayer(layerId)) map.moveLayer(layerId);
            });
        }
    }

    // ---- small pictures ------------------------------------------------------------------

    // The small pictures worth having before they are asked for: the images open on either side,
    // then what the neighbouring years of the edited side would show. Called again whenever the
    // ruler moves; the newest call replaces what is still waiting (kucukResim.js), so a fast drag
    // never queues the whole catalogue. Everything else loads when it is needed: on the map when
    // its year comes, in a list when its row comes into view (Onizleme.jsx).
    function prefetchAll() {
        if (destroyed) return;
        const state = store.get();
        const { index } = duzen(state);
        const ids = [...acikGoruntuler(state), ...[index - 1, index + 1].flatMap(i => sheetsFor(i))];
        const layers = Array.from(new Set(ids)).map(layerById).filter(Boolean);
        const key = layers.map(layer => layer.id).join(',');
        if (key === prefetched) return;
        prefetched = key;
        harita.prefetch(layers);
    }

    // ---- the map's own news --------------------------------------------------------------

    function mapStatus({ loading, error, failed = 0, failedIds = [] }) {
        store.set({ loading, error, failed, failedIds });
    }

    function applyOffscreen(allowNotice) {
        const state = store.get();
        const visible = secimler(state).map(secim => secim.layers);
        const right = drawnRight();
        if (right.length) visible.push(right);
        if (!visible.length) return;
        const offscreen = visible
            .map(layers => isOffscreen(harita.coverage(layers)))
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
        const state = store.get();
        harita.fit(sagda(state) ? drawnRight() : [...drawn(), ...drawnRight()]);
    }

    function retry() {
        harita.retry();
    }

    // ---- opacity, comparison -------------------------------------------------------------

    // One sheet's strength (target: its id), or of every sheet of a year on the edited side
    // (target: the stop index; none: the year on the ruler).
    function setOpacity(opacity, target) {
        const state = store.get();
        let ids;
        if (typeof target === 'string') {
            ids = [target];
        } else {
            const edited = duzen(state);
            const index = Number.isInteger(target) ? target : edited.index;
            const entry = index === edited.index
                ? { sheets: edited.sheets }
                : edited.altta.find(secim => secim.index === index);
            ids = entry ? entry.sheets : [];
        }
        if (!ids.length || ids.every(id => state.opak[id] === opacity)) return;
        const opak = { ...state.opak };
        ids.forEach(id => { opak[id] = opacity; });
        store.set({ opak });
        syncOpacity(store.get());
        onLinkChange();
    }

    // The divider on or off. Leaving a comparison of two old sheets puts back the layout that
    // was on the map before it began.
    function toggleCompare() {
        const state = store.get();
        pendingDivider = null;
        dividerDirty = false;
        if (!state.compare) {
            const patch = { compare: true, surface: null, taraf: 'sol', sag: null, onceki: null };
            store.set(patch);
            selectedKey = keyOf(store.get());
            const next = dividerInSheets();
            if (next !== null && next !== state.divider) store.set({ divider: next });
            harita.setCompare(comparing(store.get()));
            harita.commit(drawn(), { camera: 'never', odak: odakOf(store.get()), sag: drawnRight() });
            onLinkChange();
            return;
        }
        const patch = { compare: false, taraf: 'sol', sag: null, onceki: null };
        if (state.onceki) {
            const { index, sheets, altta, picks, opak } = state.onceki;
            Object.assign(patch, { index, sheets, altta, picks, opak });
        }
        applySelection(patch, { camera: 'never' });
    }

    // Which side the ruler, the selector and the list change.
    function setTaraf(taraf) {
        const state = store.get();
        if (!comparing(state) || state.taraf === taraf) return;
        store.set({ taraf });
    }

    // The right side back to today; the left and the divider stay as they are.
    function buguneDon() {
        const state = store.get();
        if (!state.sag) {
            if (state.surface === 'buguneDon') store.set({ surface: null });
            return;
        }
        applySelection({ sag: null, surface: null }, { camera: 'never' });
    }

    // "Karşılaştır" by a row of the selector: the sheet goes to the side across from the one
    // being edited, whose sheet stays as it is. Without a divider the divider opens, the sheet
    // on the right. The edited side does not change (t4: the left label keeps its underline;
    // the right one is reached by its menu).
    function compareWith(id) {
        const layer = layerById(id);
        if (!layer) return;
        const index = stopIndexOf(layer);
        const stop = STOPS[index];
        const state = store.get();
        const sheets = [id];
        const toRight = !comparing(state) || !sagda(state);
        let patch;
        if (toRight) {
            patch = {
                sag: { index, sheets },
                sagPicks: { ...state.sagPicks, [stop.key]: sheets },
                taraf: 'sol',
                surface: null
            };
            if (!comparing(state)) Object.assign(patch, { compare: true, onceki: snapshot(state) });
        } else {
            patch = {
                index,
                sheets,
                picks: { ...state.picks, [stop.key]: sheets },
                taraf: 'sag',
                surface: null
            };
        }
        applySelection(patch, { camera: 'rescue' });
    }

    // ---- surfaces ------------------------------------------------------------------------

    function openSurface(surface) {
        store.set({ surface });
        // A failed list is asked for again the next time the search opens.
        if (surface === 'arama') ensurePlaces().then(ensureStreets).catch(() => {});
    }

    const closeSurface = () => {
        store.set({ surface: null });
    };

    // ---- places: search, location ---------------------------------------------------------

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
    function linkedSheets(index, ids, side = 'sol') {
        const stop = STOPS[index];
        const wanted = new Set(Array.isArray(ids) ? ids : []);
        const sheets = stop
            ? stop.layers.map(layer => layer.id).filter(id => wanted.has(id))
            : [];
        if (!sheets.length) return { sheets: sheetsFor(index, side), picks: {} };
        if (stop.together && sheets.length === stop.layers.length) {
            return { sheets: stop.pile.map(layer => layer.id), picks: {} };
        }
        return { sheets, picks: { [stop.key]: sheets.slice() } };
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
            kept.unshift({ index: entry.index, sheets });
        }
        return kept;
    }

    // Per-sheet strengths of a link: its own map, or the older one value per year.
    function linkOpak(link, index, sheets, altta) {
        const opak = {};
        const valid = value => Number.isFinite(value) && value >= 0 && value <= 100;
        (link.altta || []).forEach(entry => {
            if (!entry || !valid(entry.opacity) || entry.opacity === 100) return;
            const kept = altta.find(secim => secim.index === entry.index);
            if (kept) kept.sheets.forEach(id => { opak[id] = entry.opacity; });
        });
        if (valid(link.opacity) && link.opacity !== 100) sheets.forEach(id => { opak[id] = link.opacity; });
        if (link.opak) {
            Object.keys(link.opak).forEach(id => {
                if (layerById(id) && valid(link.opak[id])) opak[id] = link.opak[id];
            });
        }
        Object.keys(opak).forEach(id => { if (opak[id] === 100) delete opak[id]; });
        return opak;
    }

    // link: what baglanti.js read from the address, or null for a plain visit.
    function start(link) {
        if (link) {
            const withoutStop = link.stop === null || link.stop === undefined;
            const index = withoutStop ? TODAY : link.stop;
            const left = linkedSheets(index, link.sheets);
            const altta = withoutStop ? [] : linkAltta(link.altta, index);
            const compare = link.divider !== null && link.divider !== undefined;
            const patch = {
                index,
                ...left,
                opak: linkOpak(link, index, left.sheets, altta),
                compare,
                divider: compare ? link.divider : 50,
                altta
            };
            const right = compare && link.sag && STOPS[link.sag.index] && link.sag.index !== TODAY ? link.sag : null;
            if (right) {
                const sag = linkedSheets(right.index, right.sheets, 'sag');
                if (sag.sheets.length) {
                    patch.sag = { index: right.index, sheets: sag.sheets };
                    patch.sagPicks = sag.picks;
                    // A shared comparison has no layout of its own to go back to: its left side is it.
                    patch.onceki = { index, sheets: left.sheets, altta, picks: left.picks, opak: patch.opak };
                }
            }
            store.set({ ...patch, ...balanced({ ...store.get(), ...patch }) });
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
        if (listening && typeof harita.map.off === 'function') {
            harita.map.off('movestart', onMoveStart);
            harita.map.off('move', ekrandaSonra);
            harita.map.off('resize', ekrandaSonra);
        }
        ekrandaDinle();
        if (ekrandaFrame !== null && caf) caf(ekrandaFrame);
        ekrandaFrame = null;
    }

    return {
        start,
        destroy,
        preview,
        commit,
        selectSheets,
        selectTogether,
        toggleSheet,
        clearSheets,
        showSheet,
        prefetchAll,
        mapStatus,
        mapMoved,
        showSheets,
        retry,
        setOpacity,
        toggleCompare,
        setTaraf,
        buguneDon,
        compareWith,
        resmeGit,
        vurgula,
        seciciOrtusu,
        ekrandaHesapla,
        setDivider: divider => {
            gestureDivider = null;
            pendingDivider = null;
            dividerDirty = false;
            store.set({ divider });
        },
        dividerDone: onLinkChange,
        openSurface,
        closeSurface,
        search,
        choosePlace,
        locate,
        home,
        shareLink
    };
}
