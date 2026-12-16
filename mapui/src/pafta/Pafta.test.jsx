import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, it, expect, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
    createHarita: vi.fn(),
    createDenetim: vi.fn()
}));

vi.mock('./harita', () => ({ createHarita: mocks.createHarita }));
vi.mock('./denetim', () => ({ createDenetim: mocks.createDenetim }));
vi.mock('../services/gazetteerService', () => ({ loadCorePlaces: vi.fn(), loadStreetPlaces: vi.fn(), placeContext: () => '' }));

import Pafta from './Pafta';
import { stopIndexByKey } from './katalog';

afterEach(() => {
    vi.unstubAllGlobals();
    mocks.createHarita.mockReset();
    mocks.createDenetim.mockReset();
});

// Ids the frozen prototype has in its HTML that the app renders differently or not at all.
const ONLY_IN_PROTOTYPE = [
    // Cetvel.jsx renders the ruler as .cetvel without the prototype's id.
    'cetvel',
    // Cetvel.jsx renders the ruler input as .cetvel__girdi without the prototype's id.
    'cetvel-girdi'
];

// Every id in the frozen prototype's index.html (design-base snapshot of 2026-12-15 17:37), kept here so the
// test does not depend on a scratch folder. Update it together with the revised design.
const PROTOTYPE_IDS = [
    'i-menu', 'i-ara', 'i-arti', 'i-eksi', 'i-kapat', 'i-kiyas', 'i-opak', 'i-bilgi', 'i-asagi',
    'i-katman', 'i-etiket', 'i-konum', 'i-paylas', 'i-dis', 'i-tik', 'i-cerceve', 'pafta', 'sahne',
    'ust', 'plaka', 'menu-dugme', 'ara-dugme', 'arama', 'arama-girdi', 'arama-kapat', 'arama-sonuc',
    'arama-not', 'menu', 'm-tumu', 'm-tumu-sayi', 'm-etiket', 'm-konum', 'm-yakinlik',
    'm-eksi', 'm-arti', 'm-hakkinda', 'yakinlik', 'y-arti', 'y-eksi', 'paylas-dugme', 'harita', 'harita-ust',
    'ayrac', 'ayrac-sol', 'ayrac-tutamak', 'alt', 'uyari', 'uyari-metin', 'uyari-dugme',
    'mapbox-logo', 'yuva-sol', 'secici', 'secici-baslik', 'secici-liste', 'secici-tumu', 'kaynak',
    'kaynak-dugme', 'kaynak-metin', 'yuva-sag', 'opak-kart', 'opak-baslik', 'opak-deger-2',
    'opak-girdi-2', 'opak-uc-2', 'bilgi-kart', 'bilgi-baslik', 'bilgi-govde', 'tumu', 'tumu-baslik',
    'tumu-sayi', 'tumu-sekme', 'tumu-liste', 'bant', 'ilerleme', 'kunye', 'cetvel', 'cetvel-girdi',
    'araclar', 'ipucu', 'ipucu-ek', 'arac-grup', 'kiyas-dugme', 'opak-dugme', 'bilgi-dugme',
    'hakkinda', 'hakkinda-baslik', 'hakkinda-kapat', 'bildirim'
];
const RENDERED = renderToStaticMarkup(<Pafta />);

function idsIn(html) {
    return Array.from(html.matchAll(/\bid="([^"]+)"/g), match => match[1]);
}

function tagFor(html, id) {
    const match = html.match(new RegExp(`<[^>]+ id="${id}"[^>]*>`));
    if (!match) throw new Error(`No tag with id="${id}"`);
    return match[0];
}

function at(html, needle) {
    const index = html.indexOf(needle);
    expect(index, needle).toBeGreaterThan(-1);
    return index;
}

describe('Pafta', () => {
    it('renders every id of the frozen prototype, except the allow-list', () => {
        const renderedIds = new Set(idsIn(RENDERED));
        const missing = PROTOTYPE_IDS.filter(id => !ONLY_IN_PROTOTYPE.includes(id) && !renderedIds.has(id));
        expect(missing).toEqual([]);
        // An allow-listed id must really be absent, so the list stays honest.
        expect(ONLY_IN_PROTOTYPE.filter(id => renderedIds.has(id))).toEqual([]);
    });

    it('never renders the same id twice', () => {
        const ids = idsIn(RENDERED);
        const duplicates = ids.filter((id, index) => ids.indexOf(id) !== index);
        expect(duplicates).toEqual([]);
    });

    it('keeps the landmark structure of the prototype in order', () => {
        const pafta = at(RENDERED, '<div class="pafta" id="pafta"');
        const sahne = at(RENDERED, '<main class="sahne" id="sahne"');
        const ust = at(RENDERED, '<header class="ust" id="ust"');
        const harita = at(RENDERED, '<div id="harita" class="harita"');
        const haritaUst = at(RENDERED, '<div id="harita-ust" class="harita harita--ust" hidden=""');
        const alt = at(RENDERED, '<div class="alt" id="alt"');
        const altSol = at(RENDERED, '<div class="alt__sol"');
        const altSag = at(RENDERED, '<div class="alt__sag"');
        const tumu = at(RENDERED, '<aside class="tumu" id="tumu"');
        const mainEnd = at(RENDERED, '</main>');
        const bant = at(RENDERED, '<footer class="bant" id="bant"');
        const dialog = at(RENDERED, '<dialog class="hakkinda" id="hakkinda"');
        const bildirim = at(RENDERED, '<div class="bildirim" id="bildirim"');

        expect(pafta).toBeLessThan(sahne);
        expect(sahne).toBeLessThan(ust);
        expect(ust).toBeLessThan(harita);
        expect(harita).toBeLessThan(haritaUst);
        expect(haritaUst).toBeLessThan(alt);
        expect(alt).toBeLessThan(altSol);
        expect(altSol).toBeLessThan(altSag);
        expect(altSag).toBeLessThan(tumu);
        expect(tumu).toBeLessThan(mainEnd);
        expect(mainEnd).toBeLessThan(bant);
        // The dialog and the notification live after the root .pafta div.
        expect(RENDERED).toContain('</footer></div><dialog');
        expect(bant).toBeLessThan(dialog);
        expect(dialog).toBeLessThan(bildirim);
    });

    it('starts on today with the surface closed and no ready class', () => {
        const root = tagFor(RENDERED, 'pafta');
        expect(root).toContain('class="pafta"');
        expect(root).not.toContain('hazir');
        expect(root).toContain('data-durum="bugun"');
        expect(root).toContain('data-yuzey=""');
        expect(root).toContain('data-uyari=""');
        for (const id of ['menu', 'arama', 'secici', 'opak-kart', 'bilgi-kart', 'tumu']) {
            expect(tagFor(RENDERED, id)).toContain('hidden=""');
        }
        // data-durum="gecmis" and class "pafta hazir" need the store to change first; the browser QA covers them.
    });

    it('renders the Turkish texts of the static frame', () => {
        const texts = [
            'HARİTA ANKARA',
            'Zaman cetveli',
            'Bugün',
            'Uydu görüntüsü',
            'Günümüz Ankara’sı',
            'Bir yıl seçin, eski Ankara’yı görün.',
            'Karşılaştır',
            'Görünürlük',
            'Bilgi',
            'Tüm katmanlar',
            'Harita Ankara nedir?'
        ];
        for (const text of texts) expect(RENDERED).toContain(text);
    });

    it('omits the texts the owner removed', () => {
        expect(RENDERED).not.toContain('<dt>Kaynak</dt>');
        expect(RENDERED).not.toContain('Kapsam');
        expect(RENDERED).not.toMatch(/×[^<]*km/);
    });
});

function fakeElement(extra = {}) {
    const attributes = new Map();
    const el = {
        inert: false,
        hidden: false,
        offsetParent: {},
        clientWidth: 390,
        clientHeight: 700,
        scrollTop: 0,
        focus: vi.fn(),
        querySelector: () => null,
        contains: () => false,
        getBoundingClientRect: () => ({ left: 0, right: 0, top: 0, bottom: 0, width: 0, height: 0 }),
        hasAttribute: name => attributes.has(name),
        getAttribute: name => (attributes.has(name) ? attributes.get(name) : null),
        setAttribute: (name, value) => { attributes.set(name, String(value)); },
        removeAttribute: name => { attributes.delete(name); },
        ...extra
    };
    return el;
}

function makePafta({ width = 390, surface = null } = {}) {
    let viewport = width;
    const main = fakeElement();
    const overlay = fakeElement({ hidden: true });
    overlay.setAttribute('aria-hidden', 'true');
    const sahne = fakeElement({ clientWidth: width });
    const trigger = fakeElement();
    const drawer = fakeElement();
    const list = fakeElement();
    const seciciList = fakeElement();
    const cetvel = fakeElement();
    const elements = new Map([
        ['menu-dugme', trigger],
        ['tumu', drawer],
        ['tumu-liste', list],
        ['secici-liste', seciciList],
        ['cetvel', cetvel]
    ]);
    vi.stubGlobal('window', {
        matchMedia: vi.fn(query => ({ matches: query === '(max-width: 767px)' && viewport <= 767 })),
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        location: { hash: '', href: 'https://example.org/haritaankara/', pathname: '/haritaankara/', search: '' },
        history: { state: null, replaceState: vi.fn() }
    });
    vi.stubGlobal('document', {
        title: '',
        getElementById: id => elements.get(id) || null,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn()
    });
    vi.stubGlobal('navigator', { geolocation: null, maxTouchPoints: 0 });

    const a = new Pafta({});
    a.setState = next => {
        const patch = typeof next === 'function' ? next(a.state) : next;
        a.state = { ...a.state, ...patch };
    };
    a.harita = { current: main };
    a.haritaUst = { current: overlay };
    a.sahne = { current: sahne };
    a.map = {
        setInsets: vi.fn(),
        span: vi.fn(() => [0, 100]),
        zoomBy: vi.fn(),
        view: () => ({ center: [32.85, 39.93], zoom: 14 }),
        destroy: vi.fn()
    };
    a.denetim = {
        openSurface: vi.fn(),
        closeSurface: vi.fn(() => a.store.set({ surface: null })),
        selectSheets: vi.fn()
    };
    a.store.set({ surface });
    return {
        a, main, overlay, sahne, trigger, drawer, list, cetvel,
        setWidth: value => { viewport = value; }
    };
}

describe('phone drawer and map inertness', () => {
    it('makes the map containers inert while the phone drawer is open and restores them on close', () => {
        const ctx = makePafta({ width: 390, surface: 'tumu' });
        ctx.a.yuzeyDegisti(null, 'tumu');
        expect(ctx.main.inert).toBe(true);
        expect(ctx.main.hasAttribute('inert')).toBe(true);
        expect(ctx.overlay.inert).toBe(true);
        expect(ctx.overlay.hasAttribute('inert')).toBe(true);
        expect(ctx.overlay.hidden).toBe(true);
        expect(ctx.overlay.getAttribute('aria-hidden')).toBe('true');
        expect(ctx.sahne.inert).toBe(false);
        expect(ctx.sahne.hasAttribute('inert')).toBe(false);
        expect(ctx.cetvel.inert).toBe(false);
        expect(ctx.cetvel.hasAttribute('inert')).toBe(false);

        ctx.a.kapat();
        ctx.a.yuzeyDegisti('tumu', null);
        expect(ctx.main.inert).toBe(false);
        expect(ctx.main.hasAttribute('inert')).toBe(false);
        expect(ctx.overlay.inert).toBe(false);
        expect(ctx.overlay.hasAttribute('inert')).toBe(false);
        expect(ctx.trigger.focus).toHaveBeenCalledWith({ preventScroll: true });
    });

    it('restores interactivity when a phone row closes the drawer through the focus-return path', () => {
        const ctx = makePafta({ width: 390, surface: 'tumu' });
        ctx.a.yuzeyDegisti(null, 'tumu');
        ctx.a.katmanSec('sheet-1');
        expect(ctx.a.denetim.selectSheets).toHaveBeenCalledWith(['sheet-1'], { alone: true });
        expect(ctx.a.denetim.closeSurface).toHaveBeenCalledTimes(1);
        ctx.a.yuzeyDegisti('tumu', null);
        expect(ctx.main.inert).toBe(false);
        expect(ctx.main.hasAttribute('inert')).toBe(false);
        expect(ctx.overlay.inert).toBe(false);
        expect(ctx.trigger.focus).toHaveBeenCalledWith({ preventScroll: true });
    });

    it('keeps desktop row selection open and does not disable the map', () => {
        const ctx = makePafta({ width: 1024, surface: 'tumu' });
        ctx.a.yuzeyDegisti(null, 'tumu');
        expect(ctx.main.inert).toBe(false);
        expect(ctx.main.hasAttribute('inert')).toBe(false);
        expect(ctx.overlay.inert).toBe(false);
        ctx.a.katmanSec('sheet-1');
        expect(ctx.a.denetim.selectSheets).toHaveBeenCalledWith(['sheet-1'], { alone: true });
        expect(ctx.a.denetim.closeSurface).not.toHaveBeenCalled();
        expect(ctx.a.odakDonecek).toBe(false);
    });

    it('keeps the desktop list open after a plus and gives its row the focus', () => {
        const ctx = makePafta({ width: 1024, surface: 'tumu' });
        const row = fakeElement();
        ctx.list.querySelector = vi.fn(() => row);
        ctx.a.denetim.addSelection = vi.fn(() => ctx.a.store.set({ sheets: ['sheet-2'] }));
        ctx.a.ustuneEkle('sheet-2');
        expect(ctx.a.denetim.addSelection).toHaveBeenCalledWith(['sheet-2'], { kart: false });
        expect(ctx.a.denetim.closeSurface).not.toHaveBeenCalled();
        ctx.a.state.durum = ctx.a.store.get();
        ctx.a.duzenle = vi.fn();
        ctx.a.componentDidUpdate({}, { durum: ctx.a.state.durum });
        expect(ctx.list.querySelector).toHaveBeenCalledWith('.satir[data-id="sheet-2"]');
        expect(row.focus).toHaveBeenCalledWith({ preventScroll: true });
        expect(ctx.a.odakSatir).toBe(null);
    });

    it('leaves the focus alone when a desktop plus changed nothing', () => {
        const ctx = makePafta({ width: 1024, surface: 'tumu' });
        ctx.a.denetim.addSelection = vi.fn();
        ctx.a.ustuneEkle('sheet-2');
        expect(ctx.a.odakSatir).toBe(null);
    });

    it('gives the first slider the focus once after raising a lower year to the top', () => {
        const ctx = makePafta({ width: 1024, surface: 'opak' });
        const Y1940 = stopIndexByKey('1940');
        const Y1950 = stopIndexByKey('1950');
        ctx.a.denetim.raiseSelection = vi.fn();
        ctx.a.yilUsteAl(Y1940, 1);
        expect(ctx.a.denetim.raiseSelection).not.toHaveBeenCalled();
        expect(ctx.a.odakKatman).toBe(null);

        ctx.a.store.set({
            index: Y1950,
            sheets: ['sheet-1950'],
            opacity: 50,
            altta: [{ index: Y1940, sheets: ['sheet-1940'], opacity: 100 }]
        });
        ctx.a.denetim.raiseSelection.mockImplementation(() => ctx.a.store.set({
            index: Y1940,
            sheets: ['sheet-1940'],
            opacity: 100,
            altta: [{ index: Y1950, sheets: ['sheet-1950'], opacity: 50 }]
        }));
        const first = fakeElement();
        const second = fakeElement();
        const opak = fakeElement({ querySelectorAll: vi.fn(() => [first, second]) });
        const getElementById = globalThis.document.getElementById;
        globalThis.document.getElementById = id => (id === 'opak-kart' ? opak : getElementById(id));

        ctx.a.yilUsteAl(Y1940, 1);
        expect(ctx.a.denetim.raiseSelection).toHaveBeenCalledWith(Y1940);
        expect(ctx.a.odakKatman).toBe(0);
        expect(ctx.a.store.get().surface).toBe('opak');
        ctx.a.state.durum = ctx.a.store.get();
        ctx.a.duzenle = vi.fn();
        ctx.a.componentDidUpdate({}, { durum: ctx.a.state.durum });
        expect(opak.querySelectorAll).toHaveBeenCalledWith('input[type="range"]');
        expect(first.focus).toHaveBeenCalledTimes(1);
        expect(first.focus).toHaveBeenCalledWith({ preventScroll: true });
        expect(second.focus).not.toHaveBeenCalled();
        expect(ctx.a.odakKatman).toBe(null);

        ctx.a.componentDidUpdate({}, { durum: ctx.a.state.durum });
        expect(first.focus).toHaveBeenCalledTimes(1);
    });

    it('on a phone, the first year closes the list and further years hand it to the visibility card', () => {
        const first = makePafta({ width: 390, surface: 'tumu' });
        first.a.denetim.addSelection = vi.fn();
        first.a.ustuneEkle('sheet-1');
        expect(first.a.denetim.addSelection).toHaveBeenCalledWith(['sheet-1']);
        expect(first.a.denetim.closeSurface).toHaveBeenCalledTimes(1);
        expect(first.a.odakDonecek).toBe(true);

        const more = makePafta({ width: 390, surface: 'tumu' });
        more.a.denetim.addSelection = vi.fn(() => more.a.store.set({ surface: 'opak' }));
        more.a.ustuneEkle('sheet-2');
        expect(more.a.denetim.closeSurface).not.toHaveBeenCalled();
        expect(more.a.store.get().surface).toBe('opak');
    });

    it('updates the state when resizing across 767 and 768 px with the drawer open', () => {
        const ctx = makePafta({ width: 767, surface: 'tumu' });
        ctx.a.yuzeyDegisti(null, 'tumu');
        expect(ctx.main.inert).toBe(true);
        ctx.setWidth(768);
        ctx.a.olc();
        expect(ctx.main.inert).toBe(false);
        expect(ctx.main.hasAttribute('inert')).toBe(false);
        expect(ctx.overlay.inert).toBe(false);
        ctx.setWidth(767);
        ctx.a.olc();
        expect(ctx.main.inert).toBe(true);
        expect(ctx.overlay.hasAttribute('inert')).toBe(true);
    });

    it('does not disable the map for other phone surfaces', () => {
        for (const surface of ['menu', 'arama', 'secici', 'opak', 'bilgi', 'kaynak']) {
            const ctx = makePafta({ width: 390, surface });
            ctx.a.yuzeyDegisti(null, surface);
            expect(ctx.main.inert).toBe(false);
            expect(ctx.main.hasAttribute('inert')).toBe(false);
            expect(ctx.overlay.inert).toBe(false);
            expect(ctx.overlay.hasAttribute('inert')).toBe(false);
        }
    });
});

describe('sharing from Pafta', () => {
    it('flushes the address before reading and sharing the current view', async () => {
        const order = [];
        const href = 'https://example.org/haritaankara/#v=1';
        const location = { hash: '', pathname: '/haritaankara/', search: '' };
        Object.defineProperty(location, 'href', {
            get() {
                order.push('read');
                return href;
            }
        });
        vi.stubGlobal('window', {
            matchMedia: vi.fn(() => ({ matches: false })),
            addEventListener: vi.fn(),
            removeEventListener: vi.fn(),
            location,
            history: { state: null, replaceState: vi.fn() }
        });
        vi.stubGlobal('document', {
            title: '',
            getElementById: vi.fn(),
            addEventListener: vi.fn(),
            removeEventListener: vi.fn()
        });
        const writeText = vi.fn(url => {
            order.push(`share:${url}`);
            return Promise.resolve();
        });
        vi.stubGlobal('navigator', { geolocation: null, maxTouchPoints: 0, clipboard: { writeText } });
        mocks.createHarita.mockReturnValue({ view: () => ({ center: [32.85, 39.93], zoom: 14 }) });
        mocks.createDenetim.mockReturnValue({ start: vi.fn(), destroy: vi.fn() });

        const a = new Pafta({});
        a.sahne = { current: fakeElement() };
        a.harita = { current: fakeElement() };
        a.haritaUst = { current: fakeElement() };
        a.setState = vi.fn();
        a.olc = vi.fn();
        a.componentDidMount();

        expect(mocks.createDenetim).toHaveBeenCalledTimes(1);
        const deps = mocks.createDenetim.mock.calls[0][0];
        expect(deps.copyLink).toBeUndefined();
        expect(typeof deps.shareCurrentView).toBe('function');

        a.baglanti = {
            flush: vi.fn(() => { order.push('flush'); }),
            schedule: vi.fn(),
            dispose: vi.fn()
        };
        const pending = deps.shareCurrentView();
        expect(order).toEqual(['flush', 'read', `share:${href}`]);
        await expect(pending).resolves.toBe('copied');
        expect(writeText).toHaveBeenCalledWith(href);
    });
});

function mountPafta({ document: documentExtra = {}, documentElement: elementExtra = {} } = {}) {
    const listeners = new Map();
    const documentElement = {
        requestFullscreen: vi.fn(() => Promise.resolve()),
        webkitRequestFullscreen: vi.fn(),
        ...elementExtra
    };
    const doc = {
        title: '',
        getElementById: vi.fn(),
        documentElement,
        ...documentExtra,
        addEventListener: vi.fn((type, handler) => {
            const list = listeners.get(type) || [];
            list.push(handler);
            listeners.set(type, list);
        }),
        removeEventListener: vi.fn((type, handler) => {
            const list = listeners.get(type) || [];
            listeners.set(type, list.filter(item => item !== handler));
        }),
        fire: type => (listeners.get(type) || []).slice().forEach(handler => handler({ type })),
        listenerCount: type => (listeners.get(type) || []).length
    };
    vi.stubGlobal('window', {
        matchMedia: vi.fn(() => ({ matches: false })),
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        location: { hash: '', pathname: '/haritaankara/', search: '', href: 'https://example.org/haritaankara/' },
        history: { state: null, replaceState: vi.fn() }
    });
    vi.stubGlobal('document', doc);
    vi.stubGlobal('navigator', { geolocation: null, maxTouchPoints: 0 });
    mocks.createHarita.mockReturnValue({
        view: () => ({ center: [32.85, 39.93], zoom: 14, bearing: 0, pitch: 0 }),
        destroy: vi.fn()
    });
    mocks.createDenetim.mockReturnValue({ start: vi.fn(), destroy: vi.fn() });
    const a = new Pafta({});
    a.sahne = { current: fakeElement() };
    a.harita = { current: fakeElement() };
    a.haritaUst = { current: fakeElement() };
    a.setState = vi.fn(next => {
        const patch = typeof next === 'function' ? next(a.state) : next;
        a.state = { ...a.state, ...patch };
    });
    a.olc = vi.fn();
    a.componentDidMount();
    return { a, doc, documentElement };
}

describe('full screen', () => {
    it('enters and exits with the standard API, following change events without closing the menu', () => {
        const exitFullscreen = vi.fn(() => Promise.resolve());
        const { a, doc, documentElement } = mountPafta({
            document: { fullscreenEnabled: true, fullscreenElement: null, exitFullscreen }
        });
        expect(a.state.tamEkran).toBe(false);
        expect(doc.listenerCount('fullscreenchange')).toBe(1);
        a.store.set({ surface: 'menu' });

        a.tamEkranDegistir();
        expect(documentElement.requestFullscreen).toHaveBeenCalledTimes(1);
        expect(a.state.tamEkran).toBe(false);
        expect(a.store.get().surface).toBe('menu');

        doc.fullscreenElement = documentElement;
        doc.fire('fullscreenchange');
        expect(a.state.tamEkran).toBe(true);

        a.tamEkranDegistir();
        expect(exitFullscreen).toHaveBeenCalledTimes(1);
        expect(a.state.tamEkran).toBe(true);
        expect(a.store.get().surface).toBe('menu');

        // The browser leaves full screen on Esc and reports it as a change event.
        doc.fullscreenElement = null;
        doc.fire('fullscreenchange');
        expect(a.state.tamEkran).toBe(false);
        expect(a.store.get().surface).toBe('menu');
    });

    it('reads an already full-screen document on mount', () => {
        const { a } = mountPafta({
            document: { fullscreenEnabled: true, fullscreenElement: {}, exitFullscreen: vi.fn() }
        });
        expect(a.state.tamEkran).toBe(true);
    });

    it('uses the WebKit API and events and tolerates void return values', () => {
        const webkitExitFullscreen = vi.fn();
        const { a, doc, documentElement } = mountPafta({
            documentElement: { webkitRequestFullscreen: vi.fn() },
            document: {
                webkitFullscreenEnabled: true,
                webkitFullscreenElement: null,
                webkitExitFullscreen
            }
        });
        expect(a.state.tamEkran).toBe(false);
        expect(doc.listenerCount('webkitfullscreenchange')).toBe(1);
        expect(doc.listenerCount('fullscreenchange')).toBe(0);
        a.store.set({ surface: 'menu' });

        a.tamEkranDegistir();
        expect(documentElement.webkitRequestFullscreen).toHaveBeenCalledTimes(1);
        expect(a.state.tamEkran).toBe(false);
        doc.webkitFullscreenElement = documentElement;
        doc.fire('webkitfullscreenchange');
        expect(a.state.tamEkran).toBe(true);

        a.tamEkranDegistir();
        expect(webkitExitFullscreen).toHaveBeenCalledTimes(1);
        expect(a.state.tamEkran).toBe(true);
        doc.webkitFullscreenElement = null;
        doc.fire('webkitfullscreenchange');
        expect(a.state.tamEkran).toBe(false);
        expect(a.store.get().surface).toBe('menu');
    });

    it('leaves full screen unavailable when unsupported or disabled', () => {
        const unsupported = mountPafta();
        expect(unsupported.a.state.tamEkran).toBeNull();
        expect(unsupported.doc.listenerCount('fullscreenchange')).toBe(0);
        expect(unsupported.doc.listenerCount('webkitfullscreenchange')).toBe(0);
        expect(() => unsupported.a.tamEkranDegistir()).not.toThrow();
        expect(unsupported.documentElement.requestFullscreen).not.toHaveBeenCalled();

        const disabled = mountPafta({
            document: { fullscreenEnabled: false, fullscreenElement: null, exitFullscreen: vi.fn() }
        });
        expect(disabled.a.state.tamEkran).toBeNull();
        expect(disabled.doc.listenerCount('fullscreenchange')).toBe(0);
        disabled.a.tamEkranDegistir();
        expect(disabled.documentElement.requestFullscreen).not.toHaveBeenCalled();
        expect(disabled.doc.exitFullscreen).not.toHaveBeenCalled();

        const webkitDisabled = mountPafta({
            documentElement: { webkitRequestFullscreen: vi.fn() },
            document: {
                webkitFullscreenEnabled: false,
                webkitFullscreenElement: null,
                webkitExitFullscreen: vi.fn()
            }
        });
        expect(webkitDisabled.a.state.tamEkran).toBeNull();
        expect(webkitDisabled.doc.listenerCount('webkitfullscreenchange')).toBe(0);

        const unusable = mountPafta({
            document: { fullscreenEnabled: true, fullscreenElement: null }
        });
        expect(unusable.a.state.tamEkran).toBeNull();
    });

    it('keeps its state when a full-screen request rejects or throws', async () => {
        const { a, doc, documentElement } = mountPafta({
            document: { fullscreenEnabled: true, fullscreenElement: null, exitFullscreen: vi.fn() }
        });
        a.store.set({ surface: 'menu' });
        documentElement.requestFullscreen.mockReturnValueOnce(Promise.reject(new Error('reddedildi')));
        a.tamEkranDegistir();
        await Promise.resolve();
        await Promise.resolve();
        expect(a.state.tamEkran).toBe(false);
        expect(a.store.get().surface).toBe('menu');

        documentElement.requestFullscreen.mockImplementationOnce(() => { throw new Error('yok'); });
        expect(() => a.tamEkranDegistir()).not.toThrow();
        expect(a.state.tamEkran).toBe(false);
        expect(a.store.get().surface).toBe('menu');
        expect(doc.listenerCount('fullscreenchange')).toBe(1);
    });

    it('removes its full-screen listener on unmount', () => {
        const { a, doc } = mountPafta({
            document: { fullscreenEnabled: true, fullscreenElement: null, exitFullscreen: vi.fn() }
        });
        expect(doc.listenerCount('fullscreenchange')).toBe(1);
        const before = a.setState.mock.calls.length;
        a.componentWillUnmount();
        expect(doc.listenerCount('fullscreenchange')).toBe(0);
        doc.fullscreenElement = {};
        doc.fire('fullscreenchange');
        expect(a.setState.mock.calls.length).toBe(before);
    });
});

describe('keyboard after levelling or going home', () => {
    it('puts the keyboard on the map canvas after the compass levels the map', () => {
        const ctx = makePafta({ width: 1280 });
        const canvas = fakeElement();
        ctx.main.querySelector = selector => (selector === 'canvas' ? canvas : null);
        ctx.a.map.level = vi.fn();
        ctx.a.duzle();
        expect(ctx.a.map.level).toHaveBeenCalledTimes(1);
        expect(canvas.focus).toHaveBeenCalledWith({ preventScroll: true });
    });

    it('goes home and puts the keyboard on the map canvas, not the page', () => {
        const ctx = makePafta({ width: 1280, surface: 'menu' });
        const canvas = fakeElement();
        ctx.main.querySelector = selector => (selector === 'canvas' ? canvas : null);
        ctx.a.denetim.home = vi.fn(() => ctx.a.store.set({ surface: null }));
        ctx.a.baslangic();
        expect(ctx.a.denetim.home).toHaveBeenCalledTimes(1);
        expect(canvas.focus).toHaveBeenCalledWith({ preventScroll: true });
    });
});

describe('scale bar', () => {
    it('follows the map and only re-renders when the bar changes', () => {
        const ctx = makePafta({ width: 1280 });
        let metresPerPx = 10;
        ctx.a.map.metresPerPx = () => metresPerPx;
        const setState = vi.spyOn(ctx.a, 'setState');
        ctx.a.olcekOlc();
        expect(ctx.a.state.olcek).toEqual({ width: 50, label: '500 m' });
        expect(setState).toHaveBeenCalledTimes(1);
        ctx.a.olcekOlc();
        expect(setState).toHaveBeenCalledTimes(1);
        metresPerPx = 40;
        ctx.a.olcekOlc();
        expect(ctx.a.state.olcek).toEqual({ width: 75, label: '3 km' });
        metresPerPx = null;
        ctx.a.olcekOlc();
        expect(ctx.a.state.olcek).toBeNull();
    });
});
