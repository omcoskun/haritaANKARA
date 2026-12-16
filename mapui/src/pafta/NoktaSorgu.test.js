import { describe, it, expect, vi } from 'vitest';
import { KATALOG, STOPS } from './katalog';
import {
    BASMA_MS, PAY, TOLERANS, YAKLASIK, baglaNoktaJesti, duyuruMetni, filtreMetni, kapsar, noktaDuraklari,
    noktaGruplari, noktaIsareti, noktaKatmanlari, noktaKaydirma, noktaSayilari, noktaSecimi, noktadakiler, sayiMetni
} from './NoktaSorgu';

// A small catalogue of rectangles: two years and the undated sheets, then today.
const katman = (id, bounds) => ({ id, bounds });
const DURAKLAR = [
    { key: 'tarihsiz', kind: 'undated', label: 'Tarihsiz', count: 1, layers: [katman('t1', [0, 0, 10, 10])] },
    { key: '1924', kind: 'year', label: '1924', count: 2, layers: [katman('a', [0, 0, 10, 10]), katman('b', [5, 5, 6, 6])] },
    { key: '1939', kind: 'year', label: '1939', count: 3, layers: [katman('c', [20, 20, 30, 30]), katman('d', [0, 0, 2, 2]), katman('e')] },
    { key: 'bugun', kind: 'today', label: 'Bugün', count: 0, layers: [] }
];

describe('which sheets hold a point', () => {
    it('reads the rectangle edges inclusively and refuses a missing rectangle', () => {
        expect(kapsar([0, 0, 10, 10], 10, 0)).toBe(true);
        expect(kapsar([0, 0, 10, 10], 10.0001, 5)).toBe(false);
        expect(kapsar(undefined, 1, 1)).toBe(false);
        expect(kapsar([1, 2, 3], 1, 2)).toBe(false);
    });

    it('lists the matches in ruler order and claims nothing for a sheet without a rectangle', () => {
        expect(noktadakiler(1, 1, DURAKLAR)).toEqual(['t1', 'a', 'd']);
        expect(noktadakiler(5.5, 5.5, DURAKLAR)).toEqual(['t1', 'a', 'b']);
        expect(noktadakiler(50, 50, DURAKLAR)).toEqual([]);
        expect(noktadakiler(NaN, 1, DURAKLAR)).toEqual([]);
    });

    it('groups years old to new with the undated sheets last', () => {
        const gruplar = noktaGruplari(['d', 'a', 't1', 'b'], DURAKLAR);
        expect(gruplar.map(grup => grup.stop.key)).toEqual(['1924', '1939', 'tarihsiz']);
        expect(gruplar[0].layers.map(layer => layer.id)).toEqual(['a', 'b']);
        expect(gruplar.map(grup => grup.index)).toEqual([1, 2, 0]);
        expect([...noktaSayilari(['d', 'a', 'b'], DURAKLAR)]).toEqual([[1, 2], [2, 1]]);
    });

    it('works on the real catalogue: every match has a rectangle that holds the point', () => {
        const ulus = [32.855, 39.941];
        const ids = noktadakiler(...ulus);
        expect(ids.length).toBeGreaterThan(0);
        expect(ids.length).toBeLessThanOrEqual(KATALOG.length);
        noktaKatmanlari(ids).forEach(layer => expect(kapsar(layer.bounds, ...ulus)).toBe(true));
        const years = noktaGruplari(ids).filter(grup => grup.stop.kind === 'year').map(grup => grup.stop.year);
        expect(years).toEqual([...years].sort((a, b) => a - b));
        expect(noktadakiler(0, 0)).toEqual([]);
    });

    it('drops unknown and repeated ids', () => {
        const first = KATALOG[0].id;
        expect(noktaKatmanlari([first, first, 'yok']).map(layer => layer.id)).toEqual([first]);
    });
});

describe('the words of the results', () => {
    const gruplar = ids => noktaGruplari(ids, DURAKLAR);

    it('counts years and images, the undated sheets as images only', () => {
        expect(sayiMetni(gruplar(['a', 'b', 'd', 't1']))).toBe('2 yıl · 4 görüntü');
        expect(sayiMetni(gruplar(['t1']))).toBe('1 görüntü');
        expect(sayiMetni(gruplar([]))).toBe('');
    });

    it('announces once with the approximate note', () => {
        expect(duyuruMetni(gruplar(['a', 'b', 'd']))).toBe(`Bu noktada 2 yıldan 3 görüntü bulundu. ${YAKLASIK}`);
        expect(duyuruMetni(gruplar([]))).toBe(`Bu noktada görüntü bulunamadı. ${YAKLASIK}`);
        expect(YAKLASIK).toBe('Kapsam sınırları yaklaşık gösterilir.');
    });

    it('names the filter control', () => {
        expect(filtreMetni(gruplar(['a', 'd']))).toBe('Bu nokta · 2 yıl');
        expect(filtreMetni(gruplar(['t1']))).toBe('Bu nokta · 1 görüntü');
        expect(filtreMetni([])).toBe('Bu nokta');
    });
});

describe('the filtered ruler and strip (E.6)', () => {
    it('keeps the matching years with their own counts and today', () => {
        const f = noktaDuraklari(['a', 'b', 'd'], DURAKLAR);
        expect(f.stops.map(stop => stop.key)).toEqual(['1924', '1939', 'bugun']);
        expect(f.stops.map(stop => stop.count)).toEqual([2, 1, 0]);
        expect(f.stops[1].layers).toBe(DURAKLAR[2].layers); // only the count changes
        expect(f.kuresel(0)).toBe(1);
        expect(f.kuresel(2)).toBe(3);
        expect(f.kuresel(9)).toBe(-1);
        expect(f.yerel(2)).toBe(1);
        expect(f.yerel(0)).toBe(-1);
        expect(f.eslesen(2)).toEqual(['d']);
        expect(f.anahtar).toBe('1,2,3');
    });

    it('keeps the ruler on its own year even when that year does not hold the point', () => {
        const f = noktaDuraklari(['d'], DURAKLAR, 1);
        expect(f.stops.map(stop => stop.key)).toEqual(['1924', '1939', 'bugun']);
        expect(f.stops[0].count).toBe(2); // not a match: its own count
        expect(f.eslesen(1)).toEqual([]);
    });

    it('leaves the full list when nothing was found', () => {
        expect(noktaDuraklari([], DURAKLAR)).toBeNull();
        expect(noktaDuraklari(['yok'], DURAKLAR)).toBeNull();
    });

    it('keeps a pick that holds the point, otherwise offers the matches', () => {
        expect(noktaSecimi(['a', 'b'], ['b'])).toEqual(['b']);
        expect(noktaSecimi(['a'], ['b'])).toEqual(['a']);
        expect(noktaSecimi(['a', 'b'], undefined)).toEqual(['a', 'b']);
    });

    it('works with the real stops', () => {
        const ids = noktadakiler(32.855, 39.941);
        const f = noktaDuraklari(ids);
        expect(f.stops[f.stops.length - 1].kind).toBe('today');
        expect(f.stops.length).toBeLessThanOrEqual(STOPS.length);
        f.stops.forEach((stop, j) => {
            if (stop.kind !== 'today') expect(stop.count).toBe(f.eslesen(f.kuresel(j)).length);
        });
    });
});

describe('keeping the point in sight', () => {
    const boyut = { width: 1000, height: 600 };

    it('does not move a point that is in sight already', () => {
        expect(noktaKaydirma({ x: 500, y: 300 }, boyut)).toEqual({ dx: 0, dy: 0 });
    });

    it('brings a point PAY px in from the edges, no further', () => {
        expect(noktaKaydirma({ x: 5, y: 300 }, boyut)).toEqual({ dx: PAY - 5, dy: 0 });
        expect(noktaKaydirma({ x: 990, y: 598 }, boyut)).toEqual({ dx: 1000 - PAY - 990, dy: 600 - PAY - 598 });
    });

    it('takes the shortest way out from under a panel', () => {
        const panel = { left: 16, top: 300, right: 376, bottom: 592 };
        expect(noktaKaydirma({ x: 100, y: 320 }, boyut, [panel])).toEqual({ dx: 0, dy: 300 - PAY - 320 });
        expect(noktaKaydirma({ x: 370, y: 500 }, boyut, [panel])).toEqual({ dx: 376 + PAY - 370, dy: 0 });
    });

    it('goes above a phone panel that spans the whole width', () => {
        const panel = { left: 0, top: 400, right: 1000, bottom: 600 };
        expect(noktaKaydirma({ x: 500, y: 450 }, boyut, [panel])).toEqual({ dx: 0, dy: 400 - PAY - 450 });
    });
});

// ---- gestures --------------------------------------------------------------------------------

function kur() {
    const dinleyiciler = {};
    const haritaDinleyicileri = {};
    const zamanlayicilar = [];
    let simdi = 1000;
    const hedef = {
        addEventListener: vi.fn((tur, f) => { dinleyiciler[tur] = f; }),
        removeEventListener: vi.fn((tur) => { delete dinleyiciler[tur]; }),
        getBoundingClientRect: () => ({ left: 10, top: 20 })
    };
    const map = {
        unproject: ([x, y]) => ({ lng: x, lat: y }),
        getCenter: () => ({ lng: 32.85, lat: 39.93 }),
        on: vi.fn((tur, f) => { haritaDinleyicileri[tur] = f; }),
        off: vi.fn((tur) => { delete haritaDinleyicileri[tur]; })
    };
    const zaman = {
        kur: (f, ms) => { const z = { f, ms, iptal: false }; zamanlayicilar.push(z); return z; },
        sil: z => { if (z) z.iptal = true; },
        simdi: () => simdi
    };
    const onSorgu = vi.fn();
    const birak = baglaNoktaJesti({ hedef, map, onSorgu, zaman });
    const olay = (tur, alanlar = {}) => {
        const e = { preventDefault: vi.fn(), stopPropagation: vi.fn(), pointerId: 1, isPrimary: true, button: 0, ...alanlar };
        dinleyiciler[tur](e);
        return e;
    };
    const sure = () => zamanlayicilar.filter(z => !z.iptal).forEach(z => { z.iptal = true; z.f(); });
    return {
        hedef, map, onSorgu, birak, olay, sure, dinleyiciler, haritaDinleyicileri,
        ileri: ms => { simdi += ms; },
        bekleyen: () => zamanlayicilar.filter(z => !z.iptal)
    };
}

const parmak = (x, y, alanlar = {}) => ({ pointerType: 'touch', clientX: x, clientY: y, ...alanlar });
const fare = (x, y, alanlar = {}) => ({ pointerType: 'mouse', clientX: x, clientY: y, ...alanlar });

describe('a long press on a phone', () => {
    it('asks about the point under a finger that rests BASMA_MS', () => {
        const t = kur();
        t.olay('pointerdown', parmak(110, 220));
        expect(t.bekleyen()[0].ms).toBe(BASMA_MS);
        t.olay('pointermove', parmak(110 + TOLERANS - 1, 220));
        t.sure();
        expect(t.onSorgu).toHaveBeenCalledWith({ lng: 100, lat: 200 }, 'dokunma');
    });

    it('eats the menu and the click the same press brings afterwards', () => {
        const t = kur();
        t.olay('pointerdown', parmak(110, 220));
        t.sure();
        const menu = t.olay('contextmenu', parmak(110, 220));
        expect(menu.preventDefault).toHaveBeenCalled();
        t.olay('pointerup', parmak(110, 220));
        const click = t.olay('click', parmak(110, 220));
        expect(click.preventDefault).toHaveBeenCalled();
        expect(click.stopPropagation).toHaveBeenCalled();
        expect(t.onSorgu).toHaveBeenCalledTimes(1);
        // The next ordinary click goes through.
        const next = t.olay('click', parmak(110, 220));
        expect(next.preventDefault).not.toHaveBeenCalled();
    });

    it('eats the mouse press a lifted long press may bring, so the focus stays on the results', () => {
        const t = kur();
        t.olay('pointerdown', parmak(110, 220));
        t.sure();
        t.olay('pointerup', parmak(110, 220));
        const fareBasisi = t.olay('mousedown', { clientX: 110, clientY: 220 });
        expect(fareBasisi.preventDefault).toHaveBeenCalled();
        expect(fareBasisi.stopPropagation).toHaveBeenCalled();
        expect(t.olay('click', parmak(110, 220)).preventDefault).toHaveBeenCalled();
        // A real mouse afterwards is left alone.
        t.olay('pointerdown', fare(110, 220));
        expect(t.olay('mousedown', { clientX: 110, clientY: 220 }).preventDefault).not.toHaveBeenCalled();
    });

    it('leaves the mouse press of an ordinary tap alone', () => {
        const t = kur();
        t.olay('pointerdown', parmak(110, 220));
        t.olay('pointerup', parmak(110, 220));
        expect(t.olay('mousedown', { clientX: 110, clientY: 220 }).preventDefault).not.toHaveBeenCalled();
    });

    it('is cancelled by a drag past the tolerance', () => {
        const t = kur();
        t.olay('pointerdown', parmak(110, 220));
        t.olay('pointermove', parmak(110 + TOLERANS + 1, 220));
        t.sure();
        expect(t.onSorgu).not.toHaveBeenCalled();
    });

    it('is cancelled by a second finger, and the pinch asks nothing', () => {
        const t = kur();
        t.olay('pointerdown', parmak(110, 220, { pointerId: 1 }));
        t.olay('pointerdown', parmak(200, 220, { pointerId: 2, isPrimary: false }));
        t.sure();
        expect(t.onSorgu).not.toHaveBeenCalled();
    });

    it('is cancelled by lifting early, by the browser and by a zoom or turn', () => {
        const erken = kur();
        erken.olay('pointerdown', parmak(110, 220));
        erken.olay('pointerup', parmak(110, 220));
        erken.sure();
        expect(erken.onSorgu).not.toHaveBeenCalled();

        const iptal = kur();
        iptal.olay('pointerdown', parmak(110, 220));
        iptal.olay('pointercancel', parmak(110, 220));
        iptal.sure();
        expect(iptal.onSorgu).not.toHaveBeenCalled();

        for (const tur of ['zoomstart', 'rotatestart', 'pitchstart']) {
            const t = kur();
            t.olay('pointerdown', parmak(110, 220));
            t.haritaDinleyicileri[tur]({ originalEvent: {} });
            t.sure();
            expect(t.onSorgu).not.toHaveBeenCalled();
        }
    });

    it('is not cancelled by a zoom the program made', () => {
        const t = kur();
        t.olay('pointerdown', parmak(110, 220));
        t.haritaDinleyicileri.zoomstart({});
        t.sure();
        expect(t.onSorgu).toHaveBeenCalledTimes(1);
    });
});

describe('a right click on a computer', () => {
    it('asks when the menu comes after the release (Windows)', () => {
        const t = kur();
        t.olay('pointerdown', fare(110, 220, { button: 2 }));
        t.olay('pointerup', fare(110, 220, { button: 2 }));
        const menu = t.olay('contextmenu', fare(110, 220, { button: 2 }));
        expect(menu.preventDefault).toHaveBeenCalled();
        expect(t.onSorgu).toHaveBeenCalledWith({ lng: 100, lat: 200 }, 'fare');
    });

    it('waits for an unmoved release when the menu comes with the press (macOS, Linux)', () => {
        const t = kur();
        t.olay('pointerdown', fare(110, 220, { button: 2 }));
        t.olay('contextmenu', fare(110, 220, { button: 2 }));
        expect(t.onSorgu).not.toHaveBeenCalled();
        t.olay('pointerup', fare(110, 220, { button: 2 }));
        expect(t.onSorgu).toHaveBeenCalledWith({ lng: 100, lat: 200 }, 'fare');
    });

    it('never asks after a right drag that turns the map', () => {
        const once = kur();
        once.olay('pointerdown', fare(110, 220, { button: 2 }));
        once.olay('contextmenu', fare(110, 220, { button: 2 }));
        once.olay('pointermove', fare(160, 220, { button: 2 }));
        once.olay('pointerup', fare(160, 220, { button: 2 }));
        expect(once.onSorgu).not.toHaveBeenCalled();

        const sonra = kur();
        sonra.olay('pointerdown', fare(110, 220, { button: 2 }));
        sonra.haritaDinleyicileri.rotatestart({ originalEvent: {} });
        sonra.olay('pointerup', fare(112, 220, { button: 2 }));
        sonra.olay('contextmenu', fare(112, 220, { button: 2 }));
        expect(sonra.onSorgu).not.toHaveBeenCalled();
    });

    it('leaves the left button alone', () => {
        const t = kur();
        t.olay('pointerdown', fare(110, 220, { button: 0 }));
        t.olay('pointerup', fare(110, 220, { button: 0 }));
        t.sure();
        expect(t.onSorgu).not.toHaveBeenCalled();
    });
});

describe('the keyboard', () => {
    it('asks about the centre with Shift+F10 or the context-menu key, once', () => {
        const t = kur();
        const tus = t.olay('keydown', { key: 'F10', shiftKey: true });
        expect(tus.preventDefault).toHaveBeenCalled();
        expect(t.onSorgu).toHaveBeenCalledWith({ lng: 32.85, lat: 39.93 }, 'klavye');
        t.olay('contextmenu', { clientX: 0, clientY: 0 }); // the menu event the keys bring
        expect(t.onSorgu).toHaveBeenCalledTimes(1);

        t.ileri(2000);
        t.olay('keydown', { key: 'ContextMenu' });
        expect(t.onSorgu).toHaveBeenCalledTimes(2);
        t.olay('keydown', { key: 'F10' });
        t.olay('keydown', { key: 'Escape' });
        expect(t.onSorgu).toHaveBeenCalledTimes(2);
    });

    it('treats a menu event with no press before it as the keyboard', () => {
        const t = kur();
        t.olay('contextmenu', { clientX: 0, clientY: 0 });
        expect(t.onSorgu).toHaveBeenCalledWith({ lng: 32.85, lat: 39.93 }, 'klavye');
    });
});

describe('stopping', () => {
    it('removes every listener and cancels a waiting press', () => {
        const t = kur();
        t.olay('pointerdown', parmak(110, 220));
        t.birak();
        expect(t.bekleyen()).toHaveLength(0);
        expect(Object.keys(t.dinleyiciler)).toEqual([]);
        expect(Object.keys(t.haritaDinleyicileri)).toEqual([]);
    });

    it('does nothing without a canvas', () => {
        expect(baglaNoktaJesti({ hedef: null, map: {}, onSorgu: vi.fn() })()).toBeUndefined();
    });
});

describe('the browser timers', () => {
    it('calls setTimeout and clearTimeout on their own, as browsers require ("Illegal invocation")', () => {
        const kendi = globalThis.setTimeout;
        const kendiSil = globalThis.clearTimeout;
        const sahte = [];
        // Browsers throw when the timers are called as methods of another object.
        globalThis.setTimeout = function (f, ms) {
            if (this !== undefined && this !== globalThis) throw new TypeError('Illegal invocation');
            sahte.push({ f, ms });
            return sahte.length;
        };
        globalThis.clearTimeout = function (id) {
            if (this !== undefined && this !== globalThis) throw new TypeError('Illegal invocation');
            if (sahte[id - 1]) sahte[id - 1].f = null;
        };
        try {
            const dinleyiciler = {};
            const hedef = { addEventListener: (tur, f) => { dinleyiciler[tur] = f; }, removeEventListener() {}, getBoundingClientRect: () => ({ left: 0, top: 0 }) };
            const map = { unproject: ([x, y]) => ({ lng: x, lat: y }), getCenter: () => ({ lng: 1, lat: 2 }), on() {}, off() {} };
            const onSorgu = vi.fn();
            const birak = baglaNoktaJesti({ hedef, map, onSorgu });
            const e = { pointerType: 'touch', pointerId: 1, isPrimary: true, clientX: 5, clientY: 6 };
            dinleyiciler.pointerdown(e);
            dinleyiciler.pointerup(e); // early lift clears the timer
            dinleyiciler.pointerdown(e);
            expect(sahte.map(z => z.ms)).toEqual([BASMA_MS, BASMA_MS]);
            expect(sahte[0].f).toBeNull();
            sahte[1].f();
            expect(onSorgu).toHaveBeenCalledWith({ lng: 5, lat: 6 }, 'dokunma');
            birak();
        } finally {
            globalThis.setTimeout = kendi;
            globalThis.clearTimeout = kendiSil;
        }
    });
});

describe('the mark', () => {
    function isaretKur() {
        const dinleyiciler = {};
        const map = {
            project: ([lng, lat]) => ({ x: lng * 10 + 0.4, y: lat * 10 }),
            on: vi.fn((tur, f) => { dinleyiciler[tur] = f; }),
            off: vi.fn(tur => { delete dinleyiciler[tur]; })
        };
        const siniflar = new Set();
        const el = {
            hidden: true,
            style: {},
            classList: { add: c => siniflar.add(c), remove: c => siniflar.delete(c) }
        };
        return { map, el, siniflar, dinleyiciler, isaret: noktaIsareti(map, el) };
    }

    it('stands on the point, follows the map and goes away', () => {
        vi.stubGlobal('requestAnimationFrame', f => f());
        const t = isaretKur();
        t.isaret.goster({ lng: 3, lat: 4 });
        expect(t.el.hidden).toBe(false);
        expect(t.el.style.transform).toBe('translate(30px, 40px)');
        expect(t.siniflar.has('isaret-nokta--acik')).toBe(true);
        t.map.project = ([lng, lat]) => ({ x: lng, y: lat });
        t.dinleyiciler.move();
        expect(t.el.style.transform).toBe('translate(3px, 4px)');
        t.isaret.goster(null);
        expect(t.el.hidden).toBe(true);
        expect(t.siniflar.has('isaret-nokta--acik')).toBe(false);
        t.isaret.birak();
        expect(Object.keys(t.dinleyiciler)).toEqual([]);
        vi.unstubAllGlobals();
    });

    it('is harmless without a map', () => {
        const isaret = noktaIsareti(null, null);
        expect(() => { isaret.goster({ lng: 1, lat: 1 }); isaret.birak(); }).not.toThrow();
    });
});

describe('the point in the store (durum.js)', () => {
    it('asks, closes the results, opens them again and takes the filter away', async () => {
        const { ILK_DURUM, createStore, noktaKaldir, noktaKapat, noktaSonuclari, noktaSor } = await import('./durum');
        expect(ILK_DURUM.nokta).toBeNull();
        const store = createStore();
        store.set({ index: 3, sheets: ['x'], divider: 40 });
        const ids = ['a', 'b'];
        store.set(noktaSor(1, 2, ids));
        ids.push('c'); // the store keeps its own copy
        expect(store.get()).toMatchObject({ nokta: { lng: 1, lat: 2, idler: ['a', 'b'] }, surface: 'nokta', index: 3, sheets: ['x'] });
        store.set(noktaKapat(store.get()));
        expect(store.get()).toMatchObject({ surface: null, nokta: { lng: 1 } });
        expect(noktaKapat(store.get())).toEqual({});
        store.set(noktaSonuclari(store.get()));
        expect(store.get().surface).toBe('nokta');
        store.set(noktaKaldir(store.get()));
        expect(store.get()).toMatchObject({ nokta: null, surface: null, index: 3, sheets: ['x'], divider: 40 });
        expect(noktaSonuclari(store.get())).toEqual({});
        expect(noktaKaldir(store.get())).toEqual({});
    });

    it('takes the filter away without closing another open surface', async () => {
        const { createStore, noktaKaldir, noktaSor } = await import('./durum');
        const store = createStore();
        store.set(noktaSor(1, 2, []));
        store.set({ surface: 'menu' });
        store.set(noktaKaldir(store.get()));
        expect(store.get()).toMatchObject({ nokta: null, surface: 'menu' });
    });
});
