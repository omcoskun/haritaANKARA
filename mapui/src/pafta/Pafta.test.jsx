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

import Pafta, { katmanSecenegi } from './Pafta';
import { STOPS } from './katalog';
import { AYARLAR } from './ayarlar';
import { TUM_EN } from './Ayrac';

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
    'cetvel-girdi',
    // The owner removed today's place-name labels and their menu switch.
    'i-etiket',
    'm-etiket',
    // The simplified design (2026-12-16) replaced the year picker, the visibility and info cards and the
    // two-tab drawer with one checkbox list of layers (Katmanlar.jsx).
    // The image picker of a year (Secici.jsx) came back as #secici; its inside is drawn only
    // while it is open, for a year of several images.
    'yuva-sol', 'secici-baslik', 'secici-liste', 'secici-tumu',
    'yuva-sag', 'opak-kart', 'opak-baslik', 'opak-deger-2', 'opak-girdi-2', 'opak-uc-2',
    'bilgi-kart', 'bilgi-govde', 'tumu-sekme', 'opak-dugme', 'bilgi-dugme',
    // Ikon.jsx no longer renders the removed icons that only the old cards used.
    'i-opak', 'i-dis',
    // Karşılaştır shows only over an old sheet; the first render is today.
    'kiyas-dugme',
    // r11: the "i" box lost its heading ("Harita Ankara"); Hakkında tells what the site is.
    'bilgi-baslik'
];
// r6 (2026-12-17): the parts the settings in ayarlar.js leave out by default. Their code stays;
// with every setting on (ESKI below) they are all drawn again.
const ONLY_WITH_SETTINGS = [
    // menuGorunur: the menu; the three lines open Katmanlar instead. The about dialog stays (r8):
    // "Hakkında" in the "i" box opens it.
    'menu-dugme', 'menu', 'm-tumu', 'm-tumu-sayi', 'm-konum', 'm-yakinlik', 'm-eksi', 'm-arti', 'm-hakkinda',
    // bantKunye: the caption and the image picker of a year.
    'kunye', 'secici',
    // bantIpucu, bantKatmanlar: with neither, today draws no tools at all.
    'araclar', 'ipucu', 'ipucu-ek', 'arac-grup',
    // yakinlikDugmeleri (r8e): the + and − buttons in the top right corner.
    'yakinlik', 'y-arti', 'y-eksi'
];
// The "i" box (r6) has its own "Hakkında" button. (Its heading, which shared an id with the
// prototype's info card, went in r11: the box no longer says what the site is.)
const R6_ONLY = ['kaynak-hakkinda'];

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
    'opak-girdi-2', 'opak-uc-2', 'bilgi-kart', 'bilgi-govde', 'tumu', 'tumu-baslik',
    'tumu-sayi', 'tumu-sekme', 'tumu-liste', 'bant', 'ilerleme', 'kunye', 'cetvel', 'cetvel-girdi',
    'araclar', 'ipucu', 'ipucu-ek', 'arac-grup', 'kiyas-dugme', 'opak-dugme', 'bilgi-dugme',
    'hakkinda', 'hakkinda-baslik', 'hakkinda-kapat', 'bildirim'
];
const RENDERED = renderToStaticMarkup(<Pafta />);
// Every r6 setting on: the r5 frame again.
const ESKI_AYARLAR = {
    ...AYARLAR,
    plakaYazi: true,
    menuGorunur: true,
    bantKatmanlar: true,
    bantKunye: true,
    bantIpucu: true,
    oransalCetvel: true,
    olcekGorunur: true,
    yakinlikDugmeleri: true
};
const ESKI = renderToStaticMarkup(<Pafta ayarlar={ESKI_AYARLAR} />);
const ile = ayar => renderToStaticMarkup(<Pafta ayarlar={{ ...AYARLAR, ...ayar }} />);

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

const bandOf = html => html.slice(html.indexOf('<footer class="bant'), html.indexOf('</footer>'));

describe('Pafta', () => {
    it('renders every id of the frozen prototype, except the allow-list', () => {
        const renderedIds = new Set(idsIn(RENDERED));
        const yok = [...ONLY_IN_PROTOTYPE, ...ONLY_WITH_SETTINGS];
        const missing = PROTOTYPE_IDS.filter(id => !yok.includes(id) && !renderedIds.has(id));
        expect(missing).toEqual([]);
        // An allow-listed id must really be absent, so the list stays honest.
        expect(yok.filter(id => renderedIds.has(id))).toEqual([]);
    });

    it('r6: with every setting on, draws the r5 frame again, id for id', () => {
        const renderedIds = new Set(idsIn(ESKI));
        const missing = PROTOTYPE_IDS.filter(id => !ONLY_IN_PROTOTYPE.includes(id) && !renderedIds.has(id));
        expect(missing).toEqual([]);
        // The ruler of r5 is drawn too (Cetvel.jsx, by class).
        expect(ESKI).toContain('class="cetvel');
        expect(ONLY_IN_PROTOTYPE.filter(id => !R6_ONLY.includes(id) && renderedIds.has(id))).toEqual([]);
    });

    it('never renders the same id twice', () => {
        for (const html of [RENDERED, ESKI, ile({ bantKatmanlar: true })]) {
            const ids = idsIn(html);
            const duplicates = ids.filter((id, index) => ids.indexOf(id) !== index);
            expect(duplicates).toEqual([]);
        }
    });

    it('keeps the landmark structure of the prototype in order', () => {
        for (const html of [RENDERED, ESKI]) {
            const pafta = at(html, '<div class="pafta" id="pafta"');
            const sahne = at(html, '<main class="sahne" id="sahne"');
            const ust = at(html, '<header class="ust" id="ust"');
            const harita = at(html, '<div id="harita" class="harita"');
            const haritaUst = at(html, '<div id="harita-ust" class="harita harita--ust" hidden=""');
            const alt = at(html, '<div class="alt" id="alt"');
            const altSol = at(html, '<div class="alt__sol"');
            const altSag = at(html, '<div class="alt__sag"');
            const tumu = at(html, '<aside class="tumu kpanel" id="tumu"');
            const mainEnd = at(html, '</main>');
            const bant = at(html, '<footer class="bant');
            const bildirim = at(html, '<div class="bildirim" id="bildirim"');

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
            expect(bant).toBeLessThan(bildirim);
        }
        // r6: the years alone on one line; r9: the ruler and the belt are both there (CSS shows
        // one). r8: the about dialog is there without the menu too,
        // after the root .pafta div as in r5.
        at(RENDERED, '<footer class="bant bant--sade" id="bant"');
        expect(RENDERED).toContain('</footer></div><dialog');
        at(ESKI, '<footer class="bant" id="bant"');
        expect(ESKI).toContain('</footer></div><dialog');
        expect(at(ESKI, '<dialog class="hakkinda" id="hakkinda"')).toBeLessThan(at(ESKI, '<div class="bildirim" id="bildirim"'));
    });

    it('starts on today with the surface closed and no ready class', () => {
        const root = tagFor(RENDERED, 'pafta');
        expect(root).toContain('class="pafta"');
        expect(root).not.toContain('hazir');
        expect(root).toContain('data-durum="bugun"');
        expect(root).toContain('data-yuzey=""');
        expect(root).toContain('data-uyari=""');
        for (const id of ['arama', 'tumu']) {
            expect(tagFor(RENDERED, id)).toContain('hidden=""');
        }
        expect(tagFor(ESKI, 'menu')).toContain('hidden=""');
        // data-durum="gecmis" and class "pafta hazir" need the store to change first; the browser QA covers them.
    });

    it('r6: the three lines open Katmanlar; the plate has no words but the page keeps its <h1>', () => {
        const dugme = tagFor(RENDERED, 'katman-dugme');
        expect(dugme).toContain('class="plaka__ad plaka__ad--ikon"');
        expect(dugme).toContain('aria-controls="tumu"');
        expect(dugme).toContain('aria-expanded="false"');
        expect(RENDERED.indexOf('id="katman-dugme"')).toBeLessThan(RENDERED.indexOf('id="ara-dugme"'));
        expect(RENDERED).not.toContain('HARİTA ANKARA');
        expect(RENDERED).toMatch(/<h1[^>]*>[^<]*Harita Ankara/);
        // The scale bar is not drawn.
        expect(RENDERED).not.toContain('class="olcek');
    });

    it('renders the Turkish texts of the static frame', () => {
        const texts = ['Bugün', 'Katmanlar', 'Yıllar', 'Zaman cetveli', 'Hakkında ve kaynaklar', 'Ömer Mert COŞKUN', 'Harita Ankara nedir?'];
        for (const text of texts) expect(RENDERED).toContain(text);
        // r6: no name on the plate, no hint, no caption in the band (r9: the ruler is back).
        for (const text of ['HARİTA ANKARA', 'Bir yıl seçin, eski Ankara’yı görün.']) {
            expect(RENDERED).not.toContain(text);
        }
        // With every setting on, the r5 texts come back.
        const eski = [
            'HARİTA ANKARA',
            'Zaman cetveli',
            'Bugün',
            'Uydu görüntüsü',
            'Bir yıl seçin, eski Ankara’yı görün.',
            'Katmanlar',
            'Harita Ankara nedir?'
        ];
        for (const text of eski) expect(ESKI).toContain(text);
        // r5: the caption is the name alone; no sub line, no large year in the band.
        expect(ESKI).not.toContain('Günümüz Ankara’sı');
        expect(ESKI).not.toContain('kunye__yil');
    });

    it('r5: keeps the selector in the band, after the tools, so it grows the band over the map (bantKunye)', () => {
        const bant = bandOf(ESKI);
        expect(bant).toContain('id="secici"');
        expect(bant.indexOf('id="araclar"')).toBeLessThan(bant.indexOf('id="secici"'));
        const sahne = ESKI.slice(ESKI.indexOf('<main class="sahne"'), ESKI.indexOf('</main>'));
        expect(sahne).not.toContain('id="secici"');
    });

    it('omits the texts the owner removed', () => {
        for (const html of [RENDERED, ESKI]) {
            expect(html).not.toContain('<dt>Kaynak</dt>');
            expect(html).not.toContain('Kapsam');
            expect(html).not.toMatch(/×[^<]*km/);
        }
    });
});

describe('r6: each setting brings its part back alone (ayarlar.js)', () => {
    it('plakaYazi writes the name on the plate', () => {
        expect(ile({ plakaYazi: true })).toContain('<span>HARİTA ANKARA</span>');
    });

    it('menuGorunur brings the menu and the about dialog back, and the band keeps "Katmanlar"', () => {
        const html = ile({ menuGorunur: true });
        expect(tagFor(html, 'menu-dugme')).toContain('aria-controls="menu"');
        expect(html).toContain('id="menu"');
        expect(html).toContain('<dialog class="hakkinda" id="hakkinda"');
        expect(html).not.toContain('class="plaka__ad plaka__ad--ikon" id="katman-dugme"');
    });

    it('bantKatmanlar brings the band button back under its own id while the plate has #katman-dugme', () => {
        const html = ile({ bantKatmanlar: true });
        expect(bandOf(html)).toContain('id="katman-dugme-bant"');
        expect(tagFor(html, 'katman-dugme')).toContain('plaka__ad--ikon');
        expect(bandOf(ile({ bantKatmanlar: true, menuGorunur: true }))).toContain('id="katman-dugme"');
        expect(bandOf(RENDERED)).not.toContain('katman-dugme');
    });

    it('bantKunye brings the caption and the image picker back into the band', () => {
        const bant = bandOf(ile({ bantKunye: true }));
        expect(bant).toContain('id="kunye"');
        expect(bant).toContain('id="secici"');
        expect(bandOf(RENDERED)).not.toContain('id="kunye"');
    });

    it('bantIpucu brings the hint back on today', () => {
        expect(bandOf(ile({ bantIpucu: true }))).toContain('Bir yıl seçin, eski Ankara’yı görün.');
    });

    it('oransalCetvel: the proportional ruler (from 768 px, by CSS) beside the belt, or the belt alone', () => {
        // r9: on by default, on the one line of r6 (no caption).
        expect(AYARLAR.oransalCetvel).toBe(true);
        expect(RENDERED).toContain('<footer class="bant bant--sade" id="bant"');
        expect(bandOf(RENDERED)).toContain('class="cetvel');
        expect(bandOf(RENDERED)).toContain('class="serit');
        expect(bandOf(RENDERED)).not.toContain('id="kunye"');
        const html = ile({ oransalCetvel: false });
        expect(html).toContain('<footer class="bant bant--serit bant--sade" id="bant"');
        expect(bandOf(html)).not.toContain('class="cetvel');
        expect(html).not.toContain('Zaman cetveli');
        expect(bandOf(html)).toContain('class="serit');
    });

    it('olcekGorunur brings the scale bar back', () => {
        const olcekli = ayar => {
            const pafta = new Pafta({ ayarlar: { ...AYARLAR, ...ayar } });
            pafta.state = { ...pafta.state, olcek: { width: 50, label: '500 m' } };
            return renderToStaticMarkup(pafta.render());
        };
        expect(olcekli({ olcekGorunur: true })).toContain('aria-label="Ölçek: 500 m"');
        expect(olcekli({})).not.toContain('Ölçek');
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

function makePafta({ width = 390, surface = null, ayarlar } = {}) {
    let viewport = width;
    const main = fakeElement();
    const overlay = fakeElement({ hidden: true });
    overlay.setAttribute('aria-hidden', 'true');
    const sahne = fakeElement({ clientWidth: width });
    const trigger = fakeElement();
    const drawer = fakeElement();
    const list = fakeElement();
    const cetvel = fakeElement();
    const elements = new Map([
        ['katman-dugme', trigger],
        ['tumu', drawer],
        ['tumu-liste', list],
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

    const a = new Pafta(ayarlar ? { ayarlar } : {});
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

describe('the layer list', () => {
    it('never makes the map inert, so the map stays usable above the phone sheet', () => {
        for (const width of [390, 1024]) {
            const ctx = makePafta({ width, surface: 'tumu' });
            ctx.a.yuzeyDegisti(null, 'tumu');
            expect(ctx.main.inert).toBe(false);
            expect(ctx.main.hasAttribute('inert')).toBe(false);
            expect(ctx.overlay.inert).toBe(false);
        }
    });

    it('gives the focus back to the layer button when it closes on purpose', () => {
        const ctx = makePafta({ width: 390, surface: 'tumu' });
        ctx.a.kapat();
        expect(ctx.a.denetim.closeSurface).toHaveBeenCalledTimes(1);
        ctx.a.yuzeyDegisti('tumu', null);
        expect(ctx.trigger.focus).toHaveBeenCalledWith({ preventScroll: true });
    });
    // r6: the list has no "Görüntüye git" any more (Katmanlar.jsx), so Pafta no longer passes onGit.
});

describe('r6: the three lines and the image picker', () => {
    it('the three lines open Katmanlar and close it again, and the focus goes back to them', () => {
        const ctx = makePafta({ width: 390 });
        ctx.a.degistir('tumu');
        expect(ctx.a.denetim.openSurface).toHaveBeenCalledWith('tumu');
        ctx.a.store.set({ surface: 'tumu' });
        ctx.a.degistir('tumu');
        expect(ctx.a.denetim.closeSurface).toHaveBeenCalledTimes(1);
        ctx.a.yuzeyDegisti('tumu', null);
        expect(ctx.trigger.focus).toHaveBeenCalledWith({ preventScroll: true });
    });

    it('opens no image picker unless bantKunye is on', () => {
        const stop = STOPS.findIndex(item => item.kind === 'year' && item.count > 1 && !item.together);
        const secili = ctx => ctx.a.store.set({ index: stop, sheets: [STOPS[stop].layers[0].id] });
        const yeni = makePafta({ width: 390 });
        vi.stubGlobal('document', { ...document, activeElement: null, body: {} });
        secili(yeni);
        yeni.a.seciciDegistir();
        expect(yeni.a.denetim.openSurface).not.toHaveBeenCalled();
        const eski = makePafta({ width: 390, ayarlar: { ...AYARLAR, bantKunye: true } });
        vi.stubGlobal('document', { ...document, activeElement: null, body: {} });
        secili(eski);
        eski.a.seciciDegistir();
        expect(eski.a.denetim.openSurface).toHaveBeenCalledWith('secici');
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

function mountPafta({ document: documentExtra = {}, documentElement: elementExtra = {}, hash = '', props = {} } = {}) {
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
        location: { hash, pathname: '/haritaankara/', search: '', href: `https://example.org/haritaankara/${hash}` },
        history: { state: null, replaceState: vi.fn() }
    });
    vi.stubGlobal('document', doc);
    vi.stubGlobal('navigator', { geolocation: null, maxTouchPoints: 0 });
    mocks.createHarita.mockReturnValue({
        view: () => ({ center: [32.85, 39.93], zoom: 14, bearing: 0, pitch: 0 }),
        destroy: vi.fn()
    });
    mocks.createDenetim.mockReturnValue({ start: vi.fn(), destroy: vi.fn() });
    const a = new Pafta(props);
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

describe('the filtered ruler and strip (design E.6)', () => {
    // Real catalogue: the first year with several images, which take turns, and two other years.
    const a = STOPS.findIndex(stop => stop.kind === 'year' && stop.layers.length > 1 && !stop.together);
    const b = STOPS.findIndex((stop, i) => stop.kind === 'year' && i !== a);
    const c = STOPS.findIndex((stop, i) => stop.kind === 'year' && i !== a && i !== b);
    const eslesen = STOPS[a].layers[1].id;
    const nokta = { lng: 32.85, lat: 39.94, idler: [eslesen] };

    it('lists the matching years and today; the ruler keeps the year it stood on', () => {
        const pafta = new Pafta({});
        const bant = pafta.noktaBandi({ nokta }, b);
        expect(bant.serit.stops.map(stop => stop.key)).toEqual([STOPS[a].key, STOPS[STOPS.length - 1].key]);
        expect(bant.serit.stops[0].count).toBe(1);
        expect(bant.serit.yerel(b)).toBe(-1);
        expect(bant.cetvel.yerel(b)).not.toBe(-1);
        // Moving onto a match keeps the ruler as it is (no rebuild under a dragging finger).
        expect(pafta.noktaBandi({ nokta }, a)).toBe(bant);
        // Moved elsewhere by other means: the ruler takes that year instead.
        const sonra = pafta.noktaBandi({ nokta }, c);
        expect(sonra).not.toBe(bant);
        expect(sonra.cetvel.yerel(c)).not.toBe(-1);
        expect(sonra.cetvel.yerel(b)).toBe(-1);
        expect(pafta.noktaBandi({ nokta: null }, c)).toBeNull();
    });

    it('settling on a filtered year shows its matching image without moving the camera', () => {
        const pafta = new Pafta({});
        pafta.denetim = { commit: vi.fn(), selectSheets: vi.fn() };
        pafta.noktaBandi({ nokta }, b);
        pafta.noktaYili(a, { final: false });
        expect(pafta.denetim.commit).toHaveBeenCalledWith(a, { final: false });
        pafta.noktaYili(a, { final: true });
        expect(pafta.denetim.selectSheets).toHaveBeenCalledWith([eslesen], { camera: 'never', kume: true });
        // A year without matches (today, the kept year) settles as always.
        pafta.noktaYili(b, { final: true });
        expect(pafta.denetim.commit).toHaveBeenLastCalledWith(b, { final: true });
    });
});

describe('the site settings (ayarlar.js)', () => {
    const KIYASLI = { ...AYARLAR, kiyasAcilista: true };
    const KIYASSIZ = { ...AYARLAR, kiyasAcilista: false };
    const SINIRLI = { ...AYARLAR, ayracSinirli: true };
    const SERBEST = { ...AYARLAR, ayracSinirli: false };
    const startedWith = a => a.denetim.start.mock.calls[0][0];
    const SHARED = '#v=1&m=15/39.9405/32.855&l=1939-kizilay';

    it('hands the settings to the controller', () => {
        mountPafta();
        expect(mocks.createDenetim.mock.calls[0][0].ayarlar).toBe(AYARLAR);
        mocks.createDenetim.mockClear();
        mountPafta({ props: { ayarlar: SINIRLI } });
        expect(mocks.createDenetim.mock.calls[0][0].ayarlar).toBe(SINIRLI);
    });

    it('a plain visit opens 1924 over Ulus without the divider by default', () => {
        expect(AYARLAR.kiyasAcilista).toBe(false);
        for (const props of [{}, { ayarlar: KIYASSIZ }]) {
            const { a } = mountPafta({ props });
            const link = startedWith(a);
            expect(link.sheets).toEqual(['ibrahimsaricicek-1924']);
            expect(link.view.center).toEqual([32.855, 39.9405]);
            expect(link.divider).toBeNull();
        }
    });

    it('a plain visit opens compared when kiyasAcilista is on', () => {
        const { a } = mountPafta({ props: { ayarlar: KIYASLI } });
        const link = startedWith(a);
        expect(link.sheets).toEqual(['ibrahimsaricicek-1924']);
        expect(link.divider).toBe(50);
    });

    it('a shared link opens as it says, whatever kiyasAcilista says', () => {
        for (const ayarlar of [KIYASLI, KIYASSIZ]) {
            expect(startedWith(mountPafta({ hash: `${SHARED}&c=s30`, props: { ayarlar } }).a).divider).toBe(30);
            expect(startedWith(mountPafta({ hash: SHARED, props: { ayarlar } }).a).divider).toBeNull();
        }
    });

    const comparingPafta = ayarlar => {
        const ctx = makePafta({ width: 390, ayarlar });
        const stop = STOPS.findIndex(item => item.kind === 'year' && item.count === 1);
        ctx.a.store.set({ index: stop, sheets: [STOPS[stop].layers[0].id], compare: true });
        ctx.a.map.span.mockReturnValue([20, 60]);
        return ctx;
    };

    it('bounds the divider to the open sheets when ayracSinirli is on', () => {
        const { a } = comparingPafta(SINIRLI);
        a.aralikOlc();
        expect(a.map.span).toHaveBeenCalled();
        expect(a.state.aralik).toEqual([20, 60]);
    });

    it('lets the divider go across the whole map by default', () => {
        expect(AYARLAR.ayracSinirli).toBe(false);
        for (const ayarlar of [undefined, SERBEST]) {
            const { a } = comparingPafta(ayarlar);
            a.aralikOlc();
            expect(a.map.span).not.toHaveBeenCalled();
            expect(a.state.aralik).toEqual(TUM_EN);
        }
    });
});

describe('r20: a box in Katmanlar keeps the view (AYARLAR.katmandanYakinlas)', () => {
    it('is off on the site', async () => {
        const { AYARLAR: asil } = await vi.importActual('./ayarlar');
        expect(asil.katmandanYakinlas).toBe(false);
    });

    it('keeps the camera when off and lets the usual rule fly when on', () => {
        expect(katmanSecenegi({ katmandanYakinlas: false })).toEqual({ camera: 'never' });
        expect(katmanSecenegi({})).toEqual({ camera: 'never' });
        expect(katmanSecenegi({ katmandanYakinlas: true })).toEqual({});
    });
});
