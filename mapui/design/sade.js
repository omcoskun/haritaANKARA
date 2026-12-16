// "Pafta" prototype: state and interface. The map lives in harita.js, the ruler in cetvel.js.
import { layers as KATALOG, LAYER_CATEGORIES, formatLayerYear } from '../src/data/layers';
import { buildTimeline, categoryShortLabel, candidateDisplayName, PLAN_NOTE } from '../src/utils/timeline';
import { getLayerPresentation } from '../src/utils/layerPresentation';
import { loadCorePlaces, loadStreetPlaces, placeContext } from '../src/services/gazetteerService';
import { preparePlaces, searchPrepared, zoomForPlace } from '../src/services/searchService';
import { createHarita, simulateFailure } from './harita.js';
import { createCetvel } from './cetvel.js';
import { pileOf } from './grup.js';

const $ = id => document.getElementById(id);
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const THIS_YEAR = new Date().getFullYear();
const GEOREF_NOTE = 'Eski haritalar elle hizalandığı için günümüzle aralarında birkaç metre veya daha fazla fark olabilir.';

// ---- the catalog, as stops on the ruler -------------------------------------------------------

const undated = KATALOG.filter(layer => layer.year === null);
const STOPS = [];
if (undated.length) {
    // On the scale the undated pile is marked "?"; the handle and the caption say "Tarihsiz".
    STOPS.push({ key: 'tarihsiz', kind: 'undated', label: 'Tarihsiz', tick: '?', year: null, layers: undated, count: undated.length });
}
buildTimeline(KATALOG).forEach(group => {
    // pile: the year's sheets in drawing order (largest first, smallest on top).
    // together: whether they can all be seen at once (grup.js). Only a year can be shown
    // together; the undated sheets share no moment.
    const pile = pileOf(group.layers);
    STOPS.push({
        key: String(group.year),
        kind: 'year',
        year: group.year,
        label: `${group.layers.every(layer => layer.yearApproximate) ? '~' : ''}${group.year}`,
        layers: group.layers,
        count: group.layers.length,
        pile: pile.sheets,
        together: pile.together
    });
});
STOPS.push({ key: 'bugun', kind: 'today', label: 'Bugün', year: null, layers: [], count: 0 });
const TODAY = STOPS.length - 1;
const FIRST_YEAR = STOPS.find(stop => stop.kind === 'year');
const LAST_YEAR = [...STOPS].reverse().find(stop => stop.kind === 'year');

const byId = id => KATALOG.find(layer => layer.id === id) || null;
const stopOf = layer => STOPS.findIndex(stop => stop.layers.includes(layer));

// ---- words -----------------------------------------------------------------------------------------

const typeName = layer => categoryShortLabel(layer.category);

// The sheet's own name without its year, or '' when it has none ("1940" is just "Harita").
function ownName(layer) {
    const display = String(layer.displayName || '');
    if (/\d{4}'lar/.test(display)) return display.replace("'", '’');
    const name = candidateDisplayName(layer);
    return name === typeName(layer) ? '' : name;
}

const lower = text => text.toLocaleLowerCase('tr-TR');
const capital = text => text.charAt(0).toLocaleUpperCase('tr-TR') + text.slice(1);

// What a group is made of: "3 hava fotoğrafı", "2 plan", "Harita ve hava fotoğrafı".
function groupText(layers) {
    const parts = LAYER_CATEGORIES
        .map(category => layers.filter(layer => layer.category === category.id))
        .filter(list => list.length);
    if (parts.length === 1) return `${parts[0].length} ${lower(typeName(parts[0][0]))}`;
    const words = parts.map(list => `${list.length > 1 ? `${list.length} ` : ''}${lower(typeName(list[0]))}`);
    return capital(`${words.slice(0, -1).join(', ')} ve ${words[words.length - 1]}`);
}

// The sheets of a group by name, in list order: "Ulus · Yenişehir · Kızılay".
const groupNames = stop => stop.layers.map(layer => ownName(layer) || typeName(layer)).join(' · ');

function yearText(stop, layer) {
    if (stop.kind === 'today') return 'Bugün';
    if (stop.kind === 'undated') return 'Tarihsiz';
    return formatLayerYear(layer);
}

/* The year as it is spoken: "~1930" is printed, "yaklaşık 1930" is read out. */
function spokenYear(stop, layer) {
    return yearText(stop, layer).replace(/^~\s*/, 'yaklaşık ');
}

function valueText(stop, layer) {
    if (stop.kind === 'today') return 'Bugün, uydu görüntüsü';
    if (!layer) return `${stop.label.replace(/^~\s*/, 'yaklaşık ')}, ${lower(groupText(stop.layers))} birlikte.`;
    const name = ownName(layer);
    let text = `${spokenYear(stop, layer)}, ${typeName(layer)}${name ? `: ${name}` : ''}`;
    if (stop.count > 1) text += `, ${stop.count} görüntüden ${stop.layers.indexOf(layer) + 1}.`;
    return text;
}

// ---- state -------------------------------------------------------------------------------------------

const S = {
    stop: TODAY,
    sheets: [], // what is on the map, lowest first: nothing (today), one sheet, or a year together
    layer: null, // the sheet, when exactly one is shown alone
    together: false, // the sheets of the year are shown together
    picks: new Map(), // stop key -> layer id chosen in this visit (none: the stop's default)
    opacity: 100,
    compare: false,
    divider: 50,
    labels: false,
    surface: null,
    trigger: null,
    filter: null,
    loading: false,
    error: false,
    failed: 0,
    offscreen: false,
    places: null
};

function readHash() {
    const params = new URLSearchParams(window.location.hash.replace(/^#/, ''));
    const out = {};
    const layer = byId(params.get('katman'));
    if (layer) out.layer = layer;
    else if (params.get('yil')) {
        const index = STOPS.findIndex(stop => stop.key === params.get('yil'));
        if (index !== -1) out.stop = index;
    }
    const opacity = Number(params.get('opak'));
    if (opacity >= 10 && opacity <= 100) out.opacity = opacity;
    const divider = Number(params.get('kiyas'));
    if (params.has('kiyas') && divider >= 5 && divider <= 95) out.divider = divider;
    if (params.get('ad') === '1') out.labels = true;
    const view = (params.get('k') || '').split(',').map(Number);
    if (view.length === 3 && view.every(Number.isFinite)) out.view = { center: [view[0], view[1]], zoom: view[2] };
    if (params.get('ac')) out.surface = params.get('ac');
    if (params.get('hata')) out.fail = params.get('hata');
    return out;
}

let hashTimer = null;
function writeHash() {
    window.clearTimeout(hashTimer);
    hashTimer = window.setTimeout(() => {
        const params = new URLSearchParams();
        // A year together is addressed by the year, one sheet by its id.
        if (S.together) params.set('yil', STOPS[S.stop].key);
        else if (S.layer) params.set('katman', S.layer.id);
        if (S.opacity !== 100) params.set('opak', String(S.opacity));
        if (S.compare) params.set('kiyas', String(Math.round(S.divider)));
        if (S.labels) params.set('ad', '1');
        const view = harita.view();
        params.set('k', `${view.center[0].toFixed(5)},${view.center[1].toFixed(5)},${view.zoom.toFixed(2)}`);
        window.history.replaceState(null, '', `#${params.toString()}`);
    }, 250);
}

// ---- elements ----------------------------------------------------------------------------------------

const el = {
    pafta: $('pafta'), sahne: $('sahne'), bant: $('bant'), kunye: $('kunye'), ipucu: $('ipucu'), ipucuEk: $('ipucu-ek'),
    aracGrup: $('arac-grup'), kiyas: $('kiyas-dugme'), opakDugme: $('opak-dugme'), bilgiDugme: $('bilgi-dugme'),
    opak2: $('opak-girdi-2'), opakDeger2: $('opak-deger-2'), opakUc2: $('opak-uc-2'),
    ilerleme: $('ilerleme'), uyari: $('uyari'), uyariMetin: $('uyari-metin'), uyariDugme: $('uyari-dugme'),
    ayrac: $('ayrac'), ayracTutamak: $('ayrac-tutamak'), ayracSol: $('ayrac-sol'),
    menu: $('menu'), menuDugme: $('menu-dugme'), araDugme: $('ara-dugme'), arama: $('arama'), aramaGirdi: $('arama-girdi'),
    aramaSonuc: $('arama-sonuc'), aramaNot: $('arama-not'), plaka: $('plaka'),
    secici: $('secici'), seciciBaslik: $('secici-baslik'), seciciListe: $('secici-liste'),
    opakKart: $('opak-kart'), bilgiKart: $('bilgi-kart'), bilgiBaslik: $('bilgi-baslik'), bilgiGovde: $('bilgi-govde'),
    tumu: $('tumu'), tumuSekme: $('tumu-sekme'), tumuListe: $('tumu-liste'), tumuSayi: $('tumu-sayi'),
    logo: $('mapbox-logo'), kaynak: $('kaynak'), kaynakDugme: $('kaynak-dugme'), hakkinda: $('hakkinda'), bildirim: $('bildirim')
};

function h(tag, attrs, ...children) {
    const node = document.createElement(tag);
    Object.keys(attrs || {}).forEach(name => {
        const value = attrs[name];
        if (value === false || value === null || value === undefined) return;
        if (name === 'class') node.className = value;
        else if (name === 'text') node.textContent = value;
        else if (name.startsWith('on')) node.addEventListener(name.slice(2), value);
        else node.setAttribute(name, value === true ? '' : value);
    });
    children.flat().forEach(child => {
        if (child === null || child === undefined || child === false) return;
        node.append(child);
    });
    return node;
}

function icon(name) {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('class', 'ikon');
    svg.setAttribute('aria-hidden', 'true');
    const use = document.createElementNS('http://www.w3.org/2000/svg', 'use');
    use.setAttribute('href', `#i-${name}`);
    svg.append(use);
    return svg;
}

// ---- map and ruler -----------------------------------------------------------------------------------

const initial = readHash();
if (initial.fail) {
    KATALOG.forEach(layer => {
        if (initial.fail === 'hepsi' || initial.fail === layer.id) simulateFailure(layer.id);
    });
}

const harita = createHarita({
    container: $('harita'),
    overlayContainer: $('harita-ust'),
    view: initial.view,
    reducedMotion,
    onStatus(status) {
        S.loading = status.loading;
        S.error = status.error;
        S.failed = status.failed || 0;
        renderStatus();
    },
    onMove({ programmatic }) {
        writeHash();
        if (!S.sheets.length || programmatic) return;
        const { cover, shown } = harita.coverage(S.sheets);
        const off = cover < 0.01 && shown < 0.25;
        if (off !== S.offscreen) {
            S.offscreen = off;
            renderStatus();
        }
    }
});

// What a stop shows: the sheet picked in this visit; otherwise the whole year together where
// that is possible; otherwise one sheet, chosen by bestFor.
function viewFor(stop) {
    if (stop.kind === 'today') return { sheets: [], layer: null, together: false };
    const picked = byId(S.picks.get(stop.key));
    if (!picked && stop.together) return { sheets: stop.pile, layer: null, together: true };
    const layer = picked || bestFor(stop);
    return { sheets: [layer], layer, together: false };
}

function enter(index) {
    S.stop = index;
    Object.assign(S, viewFor(STOPS[index]));
}

// For a year whose sheets take turns: the one that covers most of what is on screen (the
// largest sheet when several do; the nearest when none does).
function bestFor(stop) {
    if (stop.layers.length === 1) return stop.layers[0];
    const view = harita.view();
    let best = stop.layers[0];
    let bestScore = -Infinity;
    stop.layers.forEach(layer => {
        const { cover } = harita.coverage(layer);
        const b = layer.bounds;
        const area = b ? (b[2] - b[0]) * (b[3] - b[1]) : 0;
        let score = cover * 10 + Math.min(area, 1);
        if (cover === 0 && b) {
            const dx = (b[0] + b[2]) / 2 - view.center[0];
            const dy = (b[1] + b[3]) / 2 - view.center[1];
            score = -Math.hypot(dx, dy);
        }
        if (score > bestScore) {
            bestScore = score;
            best = layer;
        }
    });
    return best;
}

const cetvel = createCetvel($('cetvel'), {
    stops: STOPS,
    thisYear: THIS_YEAR,
    onEngage() {
        prefetchAll();
    },
    onPreview(index) {
        enter(index);
        S.offscreen = false;
        S.error = false;
        renderBand();
        harita.preview(S.sheets);
    },
    onCommit(index, { final }) {
        // Mid-drag the camera stays put, unless nothing of the stop is on screen.
        commit({ camera: final ? 'auto' : 'rescue' });
    }
});

// The small pictures of all sheets, nearest years first. Asked for once the map is idle (or
// at the first touch of the ruler, whichever comes first).
let prefetched = false;
function prefetchAll() {
    if (prefetched) return;
    prefetched = true;
    const order = STOPS
        .map((stop, index) => ({ stop, distance: Math.abs(index - S.stop) }))
        .sort((a, b) => a.distance - b.distance);
    const first = [];
    const rest = [];
    order.forEach(({ stop }) => {
        if (!stop.layers.length) return;
        const chosen = viewFor(stop).sheets;
        first.push(...chosen);
        stop.layers.forEach(layer => { if (!chosen.includes(layer)) rest.push(layer); });
    });
    harita.prefetch([...first, ...rest]);
}

function commit({ camera = 'auto' } = {}) {
    S.offscreen = false;
    harita.commit(S.sheets, { camera });
    syncCompare();
    renderStatus();
    renderOpenSurfaces();
    writeHash();
}

// Jump straight to one sheet, shown alone (chooser, all layers, deep link).
function selectLayer(layer, { camera = 'auto', remember = true } = {}) {
    const index = stopOf(layer);
    if (index === -1) return;
    if (remember) S.picks.set(STOPS[index].key, layer.id);
    S.stop = index;
    S.sheets = [layer];
    S.layer = layer;
    S.together = false;
    cetvel.set(index);
    renderBand();
    commit({ camera });
}

// Back to the whole year (the first row of the chooser).
function selectTogether(index = S.stop, { camera = 'auto' } = {}) {
    const stop = STOPS[index];
    if (!stop || !stop.together) return;
    S.picks.delete(stop.key);
    enter(index);
    cetvel.set(index);
    renderBand();
    commit({ camera });
}

function goToday() {
    enter(TODAY);
    cetvel.set(TODAY);
    renderBand();
    commit();
}

// ---- band ----------------------------------------------------------------------------------------------

const kunyeDugme = h('button', { type: 'button', class: 'kunye__sec', 'aria-haspopup': 'true', 'aria-expanded': 'false', 'aria-controls': 'secici' });
const kunyeDuz = h('div', { class: 'kunye__sec' });
[kunyeDugme, kunyeDuz].forEach(node => {
    node.append(
        h('span', { class: 'kunye__yil' }),
        h('span', { class: 'kunye__ad' }),
        h('span', { class: 'kunye__alt' }),
        h('span', { class: 'kunye__sayi', 'aria-hidden': 'true' }, h('span', { class: 'kunye__sayi-metin' }), icon('asagi'))
    );
    el.kunye.append(node);
});
kunyeDugme.addEventListener('click', () => toggleSurface('secici', kunyeDugme));

function renderBand() {
    const stop = STOPS[S.stop];
    const layer = S.layer;
    const today = stop.kind === 'today';
    const multi = stop.count > 1;
    const node = multi ? kunyeDugme : kunyeDuz;
    kunyeDugme.hidden = !multi;
    kunyeDuz.hidden = multi;

    // Three lines: the year; the name (or the type, for a sheet without a name); and, where
    // there is room, the type under a name. A year shown together: what it is made of, then
    // the names of its sheets.
    const year = S.together ? stop.label : yearText(stop, layer);
    let name;
    let sub;
    if (today) {
        name = 'Uydu görüntüsü';
        sub = 'Günümüz Ankara’sı';
    } else if (S.together) {
        name = groupText(stop.layers);
        sub = groupNames(stop);
    } else {
        const own = ownName(layer);
        name = own || typeName(layer);
        sub = own ? typeName(layer) : '';
    }
    node.querySelector('.kunye__yil').textContent = year;
    node.querySelector('.kunye__ad').textContent = name;
    node.querySelector('.kunye__alt').textContent = sub;
    node.querySelector('.kunye__sayi').hidden = !multi;
    if (multi && S.together) {
        node.querySelector('.kunye__sayi-metin').textContent = 'Hepsi';
        node.setAttribute('aria-label', `${year.replace(/^~\s*/, 'yaklaşık ')}, ${lower(name)} birlikte gösteriliyor. Görüntü seç`);
    } else if (multi) {
        const ordinal = stop.layers.indexOf(layer) + 1;
        node.querySelector('.kunye__sayi-metin').textContent = `${ordinal}/${stop.count}`;
        node.setAttribute('aria-label', `${spokenYear(stop, layer)}, ${name}. ${stop.count} görüntüden ${ordinal}. Başka görüntü seç`);
    }

    el.pafta.dataset.durum = today ? 'bugun' : 'gecmis';
    el.ipucu.hidden = !today;
    el.aracGrup.hidden = today;
    el.opakUc2.textContent = today ? '' : year;
    el.ayracSol.textContent = today ? '' : year;
    placeDividerTags();

    // On the ruler, the marks of the sheets that are on the map are filled.
    cetvel.setPick(S.stop, S.sheets.map(sheet => stop.layers.indexOf(sheet)));
    cetvel.setValueText(valueText(stop, layer));
    document.title = today ? 'Harita Ankara' : `${year} · ${name} — Harita Ankara`;
}

function renderStatus() {
    el.bant.classList.toggle('yukleniyor', S.loading && !S.error);
    const several = S.sheets.length > 1;
    if (S.error && S.sheets.length) {
        el.uyari.hidden = false;
        el.uyari.dataset.tur = 'hata';
        el.uyariMetin.textContent = !several
            ? 'Görüntü yüklenemedi.'
            : S.failed >= S.sheets.length ? 'Görüntüler yüklenemedi.' : `${S.failed} görüntü yüklenemedi.`;
        el.uyariDugme.textContent = 'Yeniden dene';
        el.uyariDugme.onclick = () => {
            S.error = false;
            renderStatus();
            harita.retry();
        };
    } else if (S.offscreen && S.sheets.length) {
        el.uyari.hidden = false;
        el.uyari.dataset.tur = 'disarida';
        el.uyariMetin.textContent = several ? 'Görüntüler ekranın dışında kaldı.' : 'Bu görüntü ekranın dışında kaldı.';
        el.uyariDugme.textContent = 'Göster';
        el.uyariDugme.onclick = () => {
            S.offscreen = false;
            renderStatus();
            harita.fit(S.sheets);
        };
    } else {
        el.uyari.hidden = true;
    }
    el.pafta.dataset.uyari = el.uyari.hidden ? '' : '1';
}

// ---- opacity ---------------------------------------------------------------------------------------------

function setOpacity(value) {
    S.opacity = value;
    el.opak2.value = String(value);
    el.opak2.style.setProperty('--oran', `${((value - 10) / 90) * 100}%`);
    el.opak2.setAttribute('aria-valuetext', `Yüzde ${value}`);
    el.opakDeger2.textContent = `%${value}`;
    el.opakDugme.classList.toggle('degisik', value < 100);
    harita.setOpacity(value / 100);
    writeHash();
}
el.opak2.addEventListener('input', () => setOpacity(Number(el.opak2.value)));

// ---- compare ---------------------------------------------------------------------------------------------

function sheetSpan(width) {
    const boxes = S.sheets.map(layer => layer.bounds).filter(Boolean);
    if (!boxes.length) return [0, 100];
    const lat = harita.map.getCenter().lat;
    const at = lng => Math.min(100, Math.max(0, (harita.map.project([lng, lat]).x / width) * 100));
    return [at(Math.min(...boxes.map(b => b[0]))), at(Math.max(...boxes.map(b => b[2])))];
}

function setDivider(value) {
    // The knob never leaves the map: 5–95 %, and at least its own half width from the edges.
    const width = el.sahne.clientWidth || 1;
    const edge = Math.max(5, (30 / width) * 100);
    const inMap = x => Math.min(100 - edge, Math.max(edge, x));
    // Nor does it leave the sheets: beyond their ends there is nothing to compare.
    const [from, to] = sheetSpan(width);
    S.divider = Math.min(inMap(to), Math.max(inMap(from), value));
    el.sahne.style.setProperty('--ayrac', `${S.divider}%`);
    placeDividerTags();
    const past = Math.round(S.divider);
    el.ayracTutamak.setAttribute('aria-valuenow', String(past));
    el.ayracTutamak.setAttribute('aria-valuetext', `Geçmiş yüzde ${past}, bugün yüzde ${100 - past}`);
}

// The divider and whatever is open keep out of each other's way.
//  - A card that stands under the knob stays below it (it gives up height).
//  - A tag that would not fit between the knob and the edge of the map steps aside; so does
//    a tag that an open surface would cut into.
function placeDividerTags() {
    if (el.ayrac.hidden) {
        el.sahne.classList.remove('ayrac-altta');
        return;
    }
    const stage = el.sahne.getBoundingClientRect();
    const x = stage.left + (S.divider / 100) * stage.width;
    const right = el.ayrac.querySelector('.ayrac__etiket--sag');
    const node = S.surface && SURFACES[S.surface].node;
    const open = node && !node.hidden ? node : null;
    const card = open && ['secici', 'opak', 'bilgi'].includes(S.surface) ? open.getBoundingClientRect() : null;
    el.sahne.classList.toggle('ayrac-altta', Boolean(card) && card.left < x + 30 && card.right > x - 30);

    // Measured after the card has taken its new height.
    const cover = open ? open.getBoundingClientRect() : null;
    const top = stage.top + stage.height * 0.34 - 13;
    const cut = (from, to) => Boolean(cover)
        && cover.left < to + 8 && cover.right > from - 8 && cover.top < top + 26 + 8 && cover.bottom > top - 8;
    const leftWidth = el.ayracSol.offsetWidth;
    const rightWidth = right.offsetWidth;
    el.ayrac.classList.toggle('sol-dar', x - 30 - leftWidth - stage.left < 8 || cut(x - 30 - leftWidth, x - 30));
    el.ayrac.classList.toggle('sag-dar', stage.right - x - 30 - rightWidth < 8 || cut(x + 30, x + 30 + rightWidth));
}

function syncCompare() {
    const on = S.compare && S.sheets.length > 0;
    el.kiyas.setAttribute('aria-pressed', String(S.compare));
    el.ayrac.hidden = !on;
    el.sahne.classList.toggle('kiyasta', on);
    if (on) setDivider(S.divider);
    else placeDividerTags();
    updateInsets();
    harita.setCompare(on);
}

el.kiyas.addEventListener('click', () => {
    S.compare = !S.compare;
    if (S.compare) closeSurface();
    syncCompare();
    writeHash();
});

(function dividerDrag() {
    let dragging = false;
    const move = event => {
        if (!dragging) return;
        const rect = el.sahne.getBoundingClientRect();
        setDivider(((event.clientX - rect.left) / rect.width) * 100);
    };
    el.ayracTutamak.addEventListener('pointerdown', event => {
        dragging = true;
        el.ayrac.classList.add('suruklenirken');
        try { el.ayracTutamak.setPointerCapture(event.pointerId); } catch (error) { /* synthetic */ }
        event.preventDefault();
        el.ayracTutamak.focus({ preventScroll: true });
    });
    el.ayracTutamak.addEventListener('pointermove', move);
    const end = () => {
        dragging = false;
        el.ayrac.classList.remove('suruklenirken');
        updateInsets();
        writeHash();
    };
    el.ayracTutamak.addEventListener('pointerup', end);
    el.ayracTutamak.addEventListener('pointercancel', end);
    el.ayracTutamak.addEventListener('keydown', event => {
        const step = event.shiftKey ? 10 : 2;
        let next = null;
        if (event.key === 'ArrowLeft' || event.key === 'ArrowDown') next = S.divider - step;
        else if (event.key === 'ArrowRight' || event.key === 'ArrowUp') next = S.divider + step;
        else if (event.key === 'Home') next = 5;
        else if (event.key === 'End') next = 95;
        if (next === null) return;
        event.preventDefault();
        setDivider(next);
        writeHash();
    });
})();

// ---- surfaces: one at a time ---------------------------------------------------------------------------

const SURFACES = {
    menu: { node: el.menu, trigger: () => el.menuDugme },
    arama: { node: el.arama, trigger: () => el.araDugme },
    secici: { node: el.secici, trigger: () => kunyeDugme },
    opak: { node: el.opakKart, trigger: () => el.opakDugme },
    bilgi: { node: el.bilgiKart, trigger: () => el.bilgiDugme },
    tumu: { node: el.tumu, trigger: () => el.menuDugme },
    kaynak: { node: null, trigger: () => el.kaynakDugme }
};

function closeSurface({ focus = false } = {}) {
    const name = S.surface;
    if (!name) return;
    const surface = SURFACES[name];
    if (surface.node) surface.node.hidden = true;
    const trigger = surface.trigger();
    if (trigger && trigger.hasAttribute('aria-expanded')) trigger.setAttribute('aria-expanded', 'false');
    if (name === 'kaynak') el.kaynak.classList.remove('acik');
    if (name === 'arama') el.plaka.hidden = false;
    S.surface = null;
    el.pafta.dataset.yuzey = '';
    placeDividerTags();
    updateInsets();
    if (focus && trigger && trigger.offsetParent !== null) trigger.focus({ preventScroll: true });
}

function openSurface(name) {
    if (S.surface === name) return;
    closeSurface();
    const surface = SURFACES[name];
    S.surface = name;
    el.pafta.dataset.yuzey = name;
    const trigger = surface.trigger();
    if (trigger && trigger.hasAttribute('aria-expanded')) trigger.setAttribute('aria-expanded', 'true');
    if (name === 'secici') renderSecici();
    if (name === 'bilgi') renderBilgi();
    if (name === 'tumu') renderTumu();
    if (name === 'kaynak') el.kaynak.classList.add('acik');
    if (name === 'arama') {
        el.plaka.hidden = true;
        prepareSearch();
    }
    if (surface.node) surface.node.hidden = false;
    placeDividerTags();
    updateInsets();
    if (name === 'tumu') scrollTumu();
    if (name === 'secici') scrollSecici();
    // Move focus into the surface so that keyboard and screen reader users land in it.
    const target = name === 'arama'
        ? el.aramaGirdi
        : name === 'opak'
            ? el.opak2
            : surface.node && (surface.node.querySelector('[aria-current="true"]') || surface.node.querySelector('button, a, input'));
    if (target && name !== 'kaynak') target.focus({ preventScroll: true });
}

// Tell the map which part of it lies under the open card or drawer, so that "is the sheet in
// view" and "fit the sheet" mean the part the visitor can see.
function updateInsets() {
    const insets = { top: 0, right: 0, bottom: 0, left: 0 };
    const node = S.surface && SURFACES[S.surface].node;
    const phoneSheet = S.surface === 'tumu' && window.matchMedia('(max-width: 767px)').matches;
    if (node && !node.hidden && !phoneSheet && ['tumu', 'secici', 'bilgi', 'opak'].includes(S.surface)) {
        const stage = el.sahne.getBoundingClientRect();
        const box = node.getBoundingClientRect();
        if (box.width > stage.width * 0.6) insets.bottom = Math.max(0, stage.bottom - box.top);
        else if (box.left - stage.left < stage.right - box.right) insets.left = Math.max(0, box.right - stage.left);
        else insets.right = Math.max(0, stage.right - box.left);
    }
    harita.setInsets(insets);
    // The logo keeps its place; a card that opens over it covers it. While it is covered it
    // is out of reach of the keyboard and of screen readers too.
    const logo = el.logo.getBoundingClientRect();
    const cover = node && !node.hidden ? node.getBoundingClientRect() : null;
    el.logo.inert = Boolean(cover) && logo.width > 0
        && cover.left < logo.right && cover.right > logo.left && cover.top < logo.bottom && cover.bottom > logo.top;
}

function toggleSurface(name) {
    if (S.surface === name) closeSurface({ focus: true });
    else openSurface(name);
}

function renderOpenSurfaces() {
    if (S.surface === 'secici') {
        if (STOPS[S.stop].count > 1) renderSecici();
        else closeSurface();
    }
    if (S.surface === 'bilgi') {
        if (S.sheets.length) renderBilgi();
        else closeSurface();
    }
    if (S.surface === 'opak' && !S.sheets.length) closeSurface();
    if (S.surface === 'tumu') markTumu();
    // A card that was drawn again may have another height.
    placeDividerTags();
    updateInsets();
}

document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && S.surface) {
        event.preventDefault();
        closeSurface({ focus: true });
    }
});
document.addEventListener('pointerdown', event => {
    if (!S.surface || S.surface === 'tumu') return;
    const surface = SURFACES[S.surface];
    const inside = (surface.node && surface.node.contains(event.target))
        || (S.surface === 'kaynak' && el.kaynak.contains(event.target));
    const trigger = surface.trigger();
    if (inside || (trigger && trigger.contains(event.target))) return;
    // The ruler stays usable while a card about the current sheet is open.
    if ((S.surface === 'bilgi' || S.surface === 'secici') && el.bant.contains(event.target)) return;
    closeSurface();
}, true);
document.querySelectorAll('[data-kapat]').forEach(button => {
    button.addEventListener('click', () => closeSurface({ focus: true }));
});

el.menuDugme.addEventListener('click', () => toggleSurface('menu'));
el.araDugme.addEventListener('click', () => openSurface('arama'));
$('arama-kapat').addEventListener('click', () => closeSurface({ focus: true }));
el.opakDugme.addEventListener('click', () => toggleSurface('opak'));
el.bilgiDugme.addEventListener('click', () => toggleSurface('bilgi'));
el.kaynakDugme.addEventListener('click', () => toggleSurface('kaynak'));

// The credits stand in full at first; they fold behind the © after 5 s or at the first press on the map.
const foldCredits = () => el.kaynak.classList.remove('ilk');
const foldTimer = setInterval(() => {
    if (el.kaynak.matches(':hover, :focus-within')) return;
    clearInterval(foldTimer);
    foldCredits();
}, 5000);
['pointerdown', 'wheel'].forEach((type) => document.addEventListener(type, (event) => {
    if (!el.kaynak.contains(event.target)) foldCredits();
}, { capture: true, passive: true }));
$('secici-tumu').addEventListener('click', () => openSurface('tumu'));

// ---- chooser for a year with several sheets ----------------------------------------------------------

function layerRow(layer, { showYear = false, active, onPick }) {
    const own = ownName(layer);
    return h('li', {},
        h('button', {
            type: 'button',
            class: 'satir',
            'aria-current': active ? 'true' : null,
            'data-id': layer.id,
            onclick: () => onPick(layer)
        },
        showYear ? h('span', { class: 'satir__yil', text: layer.year === null ? '—' : formatLayerYear(layer) }) : null,
        h('span', { class: 'satir__metin' },
            h('span', { class: 'satir__ad', text: own || typeName(layer) }),
            own ? h('span', { class: 'satir__alt', text: typeName(layer) }) : null
        ))
    );
}

function renderSecici() {
    const stop = STOPS[S.stop];
    el.seciciBaslik.textContent = stop.kind === 'undated'
        ? `Tarihi bilinmeyen ${stop.count} görüntü`
        : `${stop.year} yılından ${stop.count} görüntü`;
    const refocus = () => {
        const current = el.seciciListe.querySelector('[aria-current="true"]');
        if (current) current.focus({ preventScroll: true });
    };
    const rows = stop.layers.map(layer => layerRow(layer, {
        active: S.layer === layer,
        onPick: picked => {
            selectLayer(picked);
            refocus();
        }
    }));
    // A year that can be shown together: one more choice, first in the list. Still a list to
    // pick one from, not a set of switches.
    if (stop.together) {
        rows.unshift(h('li', {},
            h('button', {
                type: 'button',
                class: 'satir',
                'aria-current': S.together ? 'true' : null,
                'data-id': 'hepsi',
                onclick: () => {
                    selectTogether();
                    refocus();
                }
            },
            h('span', { class: 'satir__metin' },
                h('span', { class: 'satir__ad', text: 'Hepsi birlikte' }),
                h('span', { class: 'satir__alt', text: groupText(stop.layers) })
            ))
        ));
    }
    el.seciciListe.replaceChildren(...rows);
}

// On a small phone the card shows two or three rows: start at the sheet that is on the map.
function scrollSecici() {
    const list = el.seciciListe;
    const current = list.querySelector('[aria-current="true"]');
    if (!current) return;
    const row = current.parentElement;
    list.scrollTop = row.offsetTop - list.offsetTop - (list.clientHeight - row.offsetHeight) / 2;
}

// ---- info ------------------------------------------------------------------------------------------------

const dateText = layer => (layer.year === null
    ? 'tarihi bilinmiyor'
    : layer.yearApproximate ? `yaklaşık ${layer.year}` : String(layer.year));

// What the title does not say yet: the kind, a date that is not a plain year.
function extraInfo(layer, title) {
    const type = typeName(layer);
    const said = title.toLocaleLowerCase('tr').includes(type.toLocaleLowerCase('tr'));
    const line = [said ? '' : type, layer.year !== null && !layer.yearApproximate ? '' : dateText(layer)]
        .filter(Boolean).join(' · ');
    return line.charAt(0).toLocaleUpperCase('tr') + line.slice(1);
}

function renderBilgi() {
    if (!S.sheets.length) return;
    const stop = STOPS[S.stop];
    const fitButton = h('button', { type: 'button', class: 'dugme', onclick: () => harita.fit(S.sheets) },
        icon('cerceve'), h('span', { text: 'Tamamını göster' }));
    const notes = [];
    if (S.sheets.some(sheet => sheet.category === 'plan')) notes.push(PLAN_NOTE);

    if (S.together) {
        // The year together: what it is made of, then its sheets.
        el.bilgiBaslik.textContent = `${stop.label} · ${groupText(stop.layers)}`;
        notes.unshift('Bu yılın görüntüleri birlikte gösteriliyor. Üst üste geldikleri yerde küçük olan üstte durur.');
        notes.push(GEOREF_NOTE);
        el.bilgiGovde.replaceChildren(
            h('ul', { class: 'bilgi__liste' }, stop.layers.map(layer => {
                const own = ownName(layer);
                return h('li', { class: 'bilgi__yaprak' },
                    h('span', { class: 'bilgi__yaprak-metin' },
                        h('span', { class: 'bilgi__yaprak-ad', text: own || typeName(layer) }),
                        own ? h('span', { class: 'bilgi__yaprak-tur', text: typeName(layer) }) : null));
            })),
            h('div', { class: 'bilgi__not' }, notes.map(note => h('p', { text: note }))),
            h('div', { class: 'bilgi__eylem' }, fitButton)
        );
        return;
    }

    // One sheet: its name, one line that says what it is and from when, how to read it, and
    // one button. The original scan is not linked (owner's decision).
    const layer = S.layer;
    notes.push(GEOREF_NOTE);
    const title = getLayerPresentation(layer).title.replace("'", '’');
    const extra = extraInfo(layer, title);
    el.bilgiBaslik.textContent = title;
    el.bilgiGovde.replaceChildren(
        ...(extra ? [h('p', { class: 'bilgi__kunye', text: extra })] : []),
        h('div', { class: 'bilgi__not' }, notes.map(note => h('p', { text: note }))),
        h('div', { class: 'bilgi__eylem' },
            fitButton
        )
    );
}

// ---- all layers --------------------------------------------------------------------------------------

const FILTER_NAMES = { map: 'Haritalar', plan: 'Planlar', aerialPhoto: 'Fotoğraflar' };

function renderTumu() {
    const tabs = [{ id: null, label: 'Tümü' }, ...LAYER_CATEGORIES.map(category => ({ id: category.id, label: FILTER_NAMES[category.id] || category.label }))];
    el.tumuSekme.replaceChildren(...tabs.map(tab => h('button', {
        type: 'button',
        class: 'sekme__dugme',
        'aria-pressed': String(S.filter === tab.id),
        onclick: () => {
            S.filter = tab.id;
            renderTumu();
            scrollTumu();
            const pressed = el.tumuSekme.querySelector('[aria-pressed="true"]');
            if (pressed) pressed.focus({ preventScroll: true });
        }
    }, tab.label)));
    const shown = KATALOG.filter(layer => !S.filter || layer.category === S.filter).length;
    el.tumuSayi.textContent = `${shown} görüntü`;
    const dated = [];
    STOPS.forEach(stop => {
        if (stop.kind === 'year') stop.layers.forEach(layer => dated.push(layer));
    });
    const wanted = layer => !S.filter || layer.category === S.filter;
    const onPick = layer => {
        selectLayer(layer);
        if (window.matchMedia('(max-width: 767px)').matches) closeSurface();
        else markTumu();
    };
    const row = layer => layerRow(layer, { showYear: true, active: S.sheets.includes(layer), onPick });
    const items = dated.filter(wanted).map(row);
    const loose = undated.filter(wanted);
    if (loose.length) {
        items.push(h('li', { class: 'liste__ara', text: 'Tarihsiz' }));
        loose.forEach(layer => items.push(row(layer)));
    }
    el.tumuListe.replaceChildren(...items);
}

// Bring the sheet on the map (the first of them, for a year together) into the middle of the list.
function scrollTumu() {
    const current = el.tumuListe.querySelector('[aria-current="true"]');
    if (current) el.tumuListe.scrollTop = current.offsetTop - el.tumuListe.offsetTop - (el.tumuListe.clientHeight - current.offsetHeight) / 2;
    else el.tumuListe.scrollTop = 0;
}

function markTumu() {
    // Every sheet that is on the map is marked: one, or all the sheets of a year together.
    el.tumuListe.querySelectorAll('.satir').forEach(row => {
        if (S.sheets.some(sheet => sheet.id === row.dataset.id)) row.setAttribute('aria-current', 'true');
        else row.removeAttribute('aria-current');
    });
}

// ---- menu ------------------------------------------------------------------------------------------------

$('m-tumu-sayi').textContent = String(KATALOG.length);
$('m-tumu').addEventListener('click', () => openSurface('tumu'));
$('m-hakkinda').addEventListener('click', () => {
    closeSurface();
    el.hakkinda.showModal();
});
$('hakkinda-kapat').addEventListener('click', () => el.hakkinda.close());
el.hakkinda.addEventListener('click', event => {
    if (event.target === el.hakkinda) el.hakkinda.close();
});
el.hakkinda.addEventListener('close', () => el.menuDugme.focus({ preventScroll: true }));

function loadPlaces() {
    if (S.places) return Promise.resolve(S.places);
    return loadCorePlaces({ baseUrl: '../' }).then(result => {
        S.places = result.places;
        return S.places;
    });
}

function setLabels(on) {
    S.labels = on;
    $('m-etiket').setAttribute('aria-checked', String(on));
    if (!on) {
        harita.setLabels(false);
        writeHash();
        return;
    }
    loadPlaces()
        .then(places => harita.setLabels(true, places))
        .catch(() => {
            S.labels = false;
            $('m-etiket').setAttribute('aria-checked', 'false');
            toast('Yer adları yüklenemedi.');
        });
    writeHash();
}
$('m-etiket').addEventListener('click', () => setLabels(!S.labels));

$('paylas-dugme').addEventListener('click', () => {
    closeSurface();
    const done = () => toast('Bağlantı kopyalandı.');
    const failed = () => toast('Bağlantı kopyalanamadı.');
    window.clearTimeout(hashTimer);
    writeHash();
    window.setTimeout(() => {
        if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(window.location.href).then(done, failed);
        else failed();
    }, 300);
});

$('m-konum').addEventListener('click', () => {
    closeSurface();
    if (!navigator.geolocation) {
        toast('Konum alınamadı.');
        return;
    }
    navigator.geolocation.getCurrentPosition(position => {
        const point = [position.coords.longitude, position.coords.latitude];
        if (!harita.isInsideCity(point)) {
            toast('Konumunuz haritanın kapsadığı alanın dışında.');
            return;
        }
        harita.setMe(point);
        harita.go(point, 15);
    }, () => toast('Konum alınamadı.'), { timeout: 8000, maximumAge: 60000 });
});

['y-arti', 'm-arti'].forEach(id => $(id).addEventListener('click', () => harita.zoomBy(1)));
['y-eksi', 'm-eksi'].forEach(id => $(id).addEventListener('click', () => harita.zoomBy(-1)));

let toastTimer = null;
function toast(text) {
    el.bildirim.textContent = text;
    el.bildirim.classList.add('acik');
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => el.bildirim.classList.remove('acik'), 2600);
}

// ---- search --------------------------------------------------------------------------------------------

let prepared = null;
let results = [];
let cursorIndex = -1;

function prepareSearch() {
    el.aramaGirdi.value = '';
    renderResults([]);
    el.aramaNot.textContent = '';
    if (prepared) return;
    loadPlaces()
        .then(places => {
            prepared = preparePlaces(places);
            if (el.aramaGirdi.value) runSearch();
            loadStreetPlaces({ baseUrl: '../' }).then(streets => {
                prepared = preparePlaces([...places, ...streets.places]);
                if (el.aramaGirdi.value) runSearch();
            }, () => {});
        })
        .catch(() => {
            el.aramaNot.textContent = 'Yer listesi yüklenemedi.';
        });
}

function renderResults(list) {
    results = list;
    cursorIndex = -1;
    el.aramaSonuc.replaceChildren(...list.map((place, index) => h('li', {
        role: 'option',
        id: `sonuc-${index}`,
        class: 'arama__secenek',
        'aria-selected': 'false',
        onclick: () => choosePlace(place)
    },
    h('span', { class: 'arama__ad', text: place.name }),
    h('span', { class: 'arama__baglam', text: placeContext(place) }))));
    el.aramaGirdi.setAttribute('aria-expanded', String(list.length > 0));
}

function runSearch() {
    const query = el.aramaGirdi.value.trim();
    if (!query) {
        renderResults([]);
        el.aramaNot.textContent = '';
        return;
    }
    if (!prepared) {
        el.aramaNot.textContent = 'Yükleniyor…';
        return;
    }
    const list = searchPrepared(prepared, query, { maxResults: 8 });
    renderResults(list);
    el.aramaNot.textContent = list.length ? '' : 'Sonuç bulunamadı.';
}

function choosePlace(place) {
    closeSurface();
    harita.setPin(place);
    harita.go(place.center, zoomForPlace(place));
}

el.aramaGirdi.addEventListener('input', runSearch);
el.aramaGirdi.addEventListener('keydown', event => {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
        if (!results.length) return;
        event.preventDefault();
        cursorIndex = (cursorIndex + (event.key === 'ArrowDown' ? 1 : -1) + results.length) % results.length;
        el.aramaSonuc.querySelectorAll('.arama__secenek').forEach((node, index) => {
            node.setAttribute('aria-selected', String(index === cursorIndex));
        });
        el.aramaGirdi.setAttribute('aria-activedescendant', `sonuc-${cursorIndex}`);
    }
});
el.arama.addEventListener('submit', event => {
    event.preventDefault();
    const place = results[cursorIndex >= 0 ? cursorIndex : 0];
    if (place) choosePlace(place);
});

window.addEventListener('resize', () => {
    setDivider(S.divider);
    updateInsets();
});

// ---- start ---------------------------------------------------------------------------------------------

el.ipucuEk.textContent = `${KATALOG.length} görüntü, en eskisi ${FIRST_YEAR.year}.`;
setDivider(initial.divider || 50);
renderBand();
renderStatus();

harita.ready.then(() => {
    if (initial.opacity) setOpacity(initial.opacity);
    else setOpacity(100);
    if (initial.divider) S.compare = true;
    if (initial.layer) selectLayer(initial.layer, { camera: initial.view ? 'never' : 'auto', remember: true });
    else if (initial.stop !== undefined && initial.stop !== TODAY) {
        enter(initial.stop);
        cetvel.set(initial.stop);
        renderBand();
        commit({ camera: initial.view ? 'never' : 'auto' });
    }
    if (initial.labels) setLabels(true);
    if (initial.surface === 'hakkinda') el.hakkinda.showModal();
    else if (initial.surface && SURFACES[initial.surface]) openSurface(initial.surface);
    el.pafta.classList.add('hazir');
    harita.map.once('idle', () => window.setTimeout(prefetchAll, 400));
});

// Prototype-only handle for the screenshot and overlap scripts.
window.__sade = {
    S,
    STOPS,
    harita,
    cetvel,
    selectLayer,
    selectTogether,
    viewFor,
    // Go to a stop as the ruler does: its default view, or what was picked there.
    goStop(index, { camera = 'auto' } = {}) {
        enter(index);
        cetvel.set(index);
        renderBand();
        commit({ camera });
    },
    goToday,
    openSurface,
    closeSurface,
    setOpacity,
    setLabels,
    renderStatus,
    names: () => KATALOG.map(layer => ({ id: layer.id, year: layer.year, own: ownName(layer), type: typeName(layer), title: getLayerPresentation(layer).title }))
};
