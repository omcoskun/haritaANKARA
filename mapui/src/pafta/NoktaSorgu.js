// "Bu noktayı hangi yıllarda görebilirim?" (design E): which sheets cover a point, the words the
// result panel says, how far the camera must move to keep the point in sight, and the gestures
// that ask (a long press on a phone, a right click or the context-menu key on a computer).
//
// Coverage comes from the sheets' own rectangles in the catalog (layer.bounds), nothing else:
// no request is made and no picture is read. A rectangle is larger than the scanned sheet's
// real edge, so every answer is approximate and the panel says so.
import { STOPS, layerById } from './katalog';

export const BASMA_MS = 550; // how long a finger must rest
export const TOLERANS = 8; // px a resting finger or a right click may wander
export const PAY = 32; // px kept between the point and the edges or a panel
const SAG_TIK_MS = 1000; // a context menu this soon after a right click belongs to it

export const YAKLASIK = 'Kapsam sınırları yaklaşık gösterilir.';

// Whether [west, south, east, north] holds the point, edges included.
export function kapsar(bounds, lng, lat) {
    if (!Array.isArray(bounds) || bounds.length !== 4) return false;
    const [w, s, e, n] = bounds;
    return lng >= w && lng <= e && lat >= s && lat <= n;
}

/*
 * The ids of the sheets whose rectangle holds the point, in the order of the ruler (oldest year
 * first) and within a year in the catalog's order. A sheet without a known rectangle is left out:
 * nothing is claimed for it.
 */
export function noktadakiler(lng, lat, stops = STOPS) {
    if (!Number.isFinite(lng) || !Number.isFinite(lat)) return [];
    return stops.flatMap(stop => stop.layers.filter(layer => kapsar(layer.bounds, lng, lat)).map(layer => layer.id));
}

/*
 * The result as the panel lists it: [{ index, stop, layers }] with only the stops that matched,
 * years from old to new and the undated sheets, which belong to no year, last.
 */
export function noktaGruplari(idler, stops = STOPS) {
    const ids = new Set(idler || []);
    const gruplar = stops
        .map((stop, index) => ({ index, stop, layers: stop.layers.filter(layer => ids.has(layer.id)) }))
        .filter(grup => grup.layers.length);
    return [
        ...gruplar.filter(grup => grup.stop.kind !== 'undated'),
        ...gruplar.filter(grup => grup.stop.kind === 'undated')
    ];
}

// How many of each stop's sheets cover the point, by stop index (the filtered ruler, E.6).
export function noktaSayilari(idler, stops = STOPS) {
    return new Map(noktaGruplari(idler, stops).map(grup => [grup.index, grup.layers.length]));
}

/*
 * The ruler and the strip while a point is asked about (E.6): only the years that hold it, each
 * with the number of its images there (so a year with one match shows no number), and today, so
 * a comparison stays possible. Nothing found: null, and the full list stays.
 *   tut   a stop kept although it holds no match: the ruler's own year, since a range always
 *         stands somewhere. The strip passes none and shows the matches only.
 * Returns { stops, kuresel(local) -> index, yerel(index) -> local or -1, eslesen(index) -> ids,
 * anahtar } with the stops' own fields, layers included, kept: only the count changes.
 */
export function noktaDuraklari(idler, stops = STOPS, tut = null) {
    const gruplar = noktaGruplari(idler, stops);
    if (!gruplar.length) return null;
    const eslesen = new Map(gruplar.map(grup => [grup.index, grup.layers.map(layer => layer.id)]));
    const sira = stops.map((stop, i) => i).filter(i => eslesen.has(i) || stops[i].kind === 'today' || i === tut);
    const yerel = new Map(sira.map((i, j) => [i, j]));
    return {
        stops: sira.map(i => (eslesen.has(i) ? { ...stops[i], count: eslesen.get(i).length } : stops[i])),
        kuresel: j => (j >= 0 && j < sira.length ? sira[j] : -1),
        yerel: i => (yerel.has(i) ? yerel.get(i) : -1),
        eslesen: i => eslesen.get(i) || [],
        anahtar: sira.join(',')
    };
}

/*
 * The sheets a filtered year puts on the map when it is chosen on the ruler or the strip: the
 * visitor's own pick there if it holds the point, otherwise the year's matches (a together year
 * shows them together, any other year the first of them).
 */
export function noktaSecimi(eslesenler, secilmis) {
    const uygun = new Set(eslesenler);
    if (Array.isArray(secilmis) && secilmis.length && secilmis.every(id => uygun.has(id))) return secilmis;
    return eslesenler;
}

const yilSayisi = gruplar => gruplar.filter(grup => grup.stop.kind !== 'undated').length;
const goruntuSayisi = gruplar => gruplar.reduce((sum, grup) => sum + grup.layers.length, 0);

// "8 yıl · 12 görüntü"; "1 görüntü" when only undated sheets match; '' for none.
export function sayiMetni(gruplar) {
    const n = goruntuSayisi(gruplar);
    if (!n) return '';
    const yil = yilSayisi(gruplar);
    return yil ? `${yil} yıl · ${n} görüntü` : `${n} görüntü`;
}

// What a screen reader hears once when the panel opens (E.10).
export function duyuruMetni(gruplar) {
    const n = goruntuSayisi(gruplar);
    if (!n) return `Bu noktada görüntü bulunamadı. ${YAKLASIK}`;
    const yil = yilSayisi(gruplar);
    return yil
        ? `Bu noktada ${yil} yıldan ${n} görüntü bulundu. ${YAKLASIK}`
        : `Bu noktada ${n} görüntü bulundu. ${YAKLASIK}`;
}

// The small control under the plate: "Bu nokta · 8 yıl", "Bu nokta · 1 görüntü", "Bu nokta".
export function filtreMetni(gruplar) {
    const yil = yilSayisi(gruplar);
    if (yil) return `Bu nokta · ${yil} yıl`;
    const n = goruntuSayisi(gruplar);
    return n ? `Bu nokta · ${n} görüntü` : 'Bu nokta';
}

// Known sheets only, once each (a link or an old state may hold anything).
export const noktaKatmanlari = idler => Array.from(new Set(idler || [])).map(layerById).filter(Boolean);

/*
 * How far to pan so that a point on the screen keeps PAY px from the edges of the map and from
 * every rectangle over it (an open panel, the plate, the divider's handle). Returns { dx, dy },
 * the screen distance the point must travel; { 0, 0 } when it is in sight already. Only as much
 * as needed: never a move to the middle.
 *   nokta    { x, y } in map pixels
 *   boyut    { width, height } of the map
 *   engeller [{ left, top, right, bottom }] in map pixels
 */
export function noktaKaydirma(nokta, boyut, engeller = [], pay = PAY) {
    const sinir = (deger, alt, ust) => (ust < alt ? (alt + ust) / 2 : Math.min(ust, Math.max(alt, deger)));
    let x = sinir(nokta.x, pay, boyut.width - pay);
    let y = sinir(nokta.y, pay, boyut.height - pay);
    engeller.filter(Boolean).forEach(kutu => {
        const icinde = x > kutu.left - pay && x < kutu.right + pay && y > kutu.top - pay && y < kutu.bottom + pay;
        if (!icinde) return;
        // The nearest way out that stays on the map.
        const yollar = [
            { x, y: kutu.top - pay },
            { x, y: kutu.bottom + pay },
            { x: kutu.left - pay, y },
            { x: kutu.right + pay, y }
        ].filter(yol => yol.x >= pay && yol.x <= boyut.width - pay && yol.y >= pay && yol.y <= boyut.height - pay);
        if (!yollar.length) return;
        const uzaklik = yol => Math.abs(yol.x - x) + Math.abs(yol.y - y);
        const en = yollar.reduce((a, b) => (uzaklik(b) < uzaklik(a) ? b : a));
        x = en.x;
        y = en.y;
    });
    return { dx: Math.round(x - nokta.x), dy: Math.round(y - nokta.y) };
}

/*
 * Listens on the map's own canvas for the gestures that ask about a point, so presses on the
 * divider, a ring, a panel or the band never ask. Returns a function that stops listening.
 *   hedef     the map canvas
 *   map       the MapLibre map: unproject, getCenter, on/off (a drag, zoom or turn cancels)
 *   onSorgu({ lng, lat }, kaynak)  kaynak: 'dokunma' | 'fare' | 'klavye'
 *   zaman     timers, replaceable in tests
 *
 * Touch and pen: one finger resting BASMA_MS within TOLERANS px. A second finger, a drag, a
 * pinch or turn, a cancelled touch or lifting early cancels it; so does a drag past TOLERANS. The click and context menu the
 * same press may cause afterwards are swallowed.
 * Mouse: a right click that does not move (a right drag turns the map). The menu event comes on
 * the press on some systems and after the release on others; either way the answer waits for an
 * unmoved release. The browser's menu is kept away from the map canvas only.
 * Keyboard: the context-menu key or Shift+F10 on the focused map asks about its centre.
 */
// The browser's timers must be called on their own, not as methods of another object.
const SAAT = { kur: (f, ms) => setTimeout(f, ms), sil: id => clearTimeout(id), simdi: () => Date.now() };

export function baglaNoktaJesti({ hedef, map, onSorgu, zaman = SAAT }) {
    if (!hedef || !map || typeof hedef.addEventListener !== 'function') return () => {};
    let basis = null; // { id, x, y, timer }
    const parmaklar = new Set();
    let yut = false; // a long press has answered: eat what the same press brings
    let sag = null; // { x, y, moved, up, at, bekliyor }
    let klavyeAt = -Infinity; // when the keys asked: the menu event they may bring is theirs

    const sorgula = (clientX, clientY, kaynak) => {
        const kutu = hedef.getBoundingClientRect();
        const yer = map.unproject([clientX - kutu.left, clientY - kutu.top]);
        onSorgu({ lng: yer.lng, lat: yer.lat }, kaynak);
    };

    const iptal = () => {
        if (!basis) return;
        zaman.sil(basis.timer);
        basis = null;
    };

    const uzak = (a, b) => Math.hypot(a.x - b.x, a.y - b.y) > TOLERANS;

    const basildi = event => {
        if (event.pointerType === 'mouse') {
            yut = false; // a real mouse: nothing of an earlier finger is left to eat
            sag = event.button === 2 ? { x: event.clientX, y: event.clientY, moved: false, up: false, at: 0, bekliyor: false } : null;
            return;
        }
        yut = false;
        parmaklar.add(event.pointerId);
        iptal();
        if (parmaklar.size !== 1 || event.isPrimary === false) return;
        const { clientX: x, clientY: y } = event;
        basis = {
            id: event.pointerId,
            x,
            y,
            timer: zaman.kur(() => {
                basis = null;
                yut = true;
                sorgula(x, y, 'dokunma');
            }, BASMA_MS)
        };
    };

    const kaydi = event => {
        const yer = { x: event.clientX, y: event.clientY };
        if (event.pointerType === 'mouse') {
            if (sag && !sag.up && uzak(yer, sag)) sag.moved = true;
            return;
        }
        if (basis && event.pointerId === basis.id && uzak(yer, basis)) iptal();
    };

    const kalkti = event => {
        if (event.pointerType === 'mouse') {
            if (!sag || event.button !== 2) return;
            sag.up = true;
            sag.at = zaman.simdi();
            if (sag.bekliyor) {
                const once = sag;
                sag = null;
                if (!once.moved) sorgula(once.x, once.y, 'fare');
            }
            return;
        }
        parmaklar.delete(event.pointerId);
        if (basis && basis.id === event.pointerId) iptal();
    };

    const vazgecildi = event => {
        parmaklar.delete(event.pointerId);
        iptal();
    };

    const merkezi = () => {
        const merkez = map.getCenter();
        onSorgu({ lng: merkez.lng, lat: merkez.lat }, 'klavye');
    };

    // The context-menu key or Shift+F10 while the map has the focus.
    const tus = event => {
        const menuTusu = event.key === 'ContextMenu' || (event.key === 'F10' && event.shiftKey);
        if (!menuTusu || event.altKey || event.ctrlKey || event.metaKey) return;
        event.preventDefault();
        klavyeAt = zaman.simdi();
        merkezi();
    };

    const menu = event => {
        event.preventDefault();
        if (yut || basis || parmaklar.size) return; // a finger's press: the timer decides
        if (zaman.simdi() - klavyeAt < SAG_TIK_MS) return; // already answered on the key
        if (sag && !sag.up) {
            sag.bekliyor = true; // the menu came with the press: wait for an unmoved release
            return;
        }
        if (sag && zaman.simdi() - sag.at < SAG_TIK_MS) {
            const once = sag;
            sag = null;
            if (!once.moved) sorgula(once.x, once.y, 'fare');
            return;
        }
        merkezi();
    };

    // Some browsers follow a lifted long press with mouse events, as after a tap; the press
    // would take the focus from the results back to the map and start a mouse drag.
    const fareBasti = event => {
        if (!yut) return;
        event.preventDefault();
        event.stopPropagation();
    };

    const tiklandi = event => {
        if (!yut) return;
        yut = false;
        event.preventDefault();
        event.stopPropagation();
    };

    // A pinch, a turn or a tilt of the map by the visitor: no question was meant. A drag is
    // caught by the distance above (MapLibre starts dragging after 3 px; a resting finger
    // wanders that much).
    const hareket = event => {
        if (!event || !event.originalEvent) return;
        iptal();
        if (sag) sag.moved = true; // a right drag that turns the map
    };

    const olaylar = [
        ['pointerdown', basildi],
        ['pointermove', kaydi],
        ['pointerup', kalkti],
        ['pointercancel', vazgecildi],
        ['contextmenu', menu],
        ['mousedown', fareBasti],
        ['click', tiklandi],
        ['keydown', tus]
    ];
    olaylar.forEach(([tur, dinleyici]) => hedef.addEventListener(tur, dinleyici, true));
    const haritaOlaylari = ['zoomstart', 'rotatestart', 'pitchstart'];
    haritaOlaylari.forEach(tur => map.on(tur, hareket));

    return () => {
        iptal();
        olaylar.forEach(([tur, dinleyici]) => hedef.removeEventListener(tur, dinleyici, true));
        haritaOlaylari.forEach(tur => map.off(tur, hareket));
    };
}

/*
 * Keeps the point's mark (an element of the stage, over both maps and under the divider) on its
 * place while the map moves. MapLibre's own markers live inside the main map, under the old
 * sheets of the top map while comparing; this one does not. It is never interactive.
 *   map    the MapLibre map: project, on/off
 *   isaret the element
 * Returns { goster(lngLat | null), birak() }.
 */
export function noktaIsareti(map, isaret) {
    if (!map || !isaret || typeof map.project !== 'function') return { goster() {}, birak() {} };
    let yer = null;
    const yerlestir = () => {
        if (!yer) return;
        const p = map.project([yer.lng, yer.lat]);
        isaret.style.transform = `translate(${Math.round(p.x)}px, ${Math.round(p.y)}px)`;
    };
    map.on('move', yerlestir);
    map.on('resize', yerlestir);
    return {
        goster(lngLat) {
            const once = yer;
            yer = lngLat && Number.isFinite(lngLat.lng) && Number.isFinite(lngLat.lat) ? lngLat : null;
            yerlestir();
            isaret.hidden = !yer;
            if (!yer) {
                isaret.classList.remove('isaret-nokta--acik');
                return;
            }
            if (once) return;
            // Fades in from where it stands, not from the corner.
            const ac = () => isaret.classList.add('isaret-nokta--acik');
            if (typeof requestAnimationFrame === 'function') requestAnimationFrame(ac);
            else ac();
        },
        birak() {
            yer = null;
            map.off('move', yerlestir);
            map.off('resize', yerlestir);
        }
    };
}
