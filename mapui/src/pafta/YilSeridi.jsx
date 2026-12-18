import React, { useEffect, useLayoutEffect, useRef } from 'react';
import { titret } from './titresim';
import DurakAdi from './DurakAdi';
import { ekYazisi, sesliAd } from './romen';

const KAYMA_PX = 8; // the belt scrolled this far under the finger: that was a swipe, not a tap
const SATIR_PX = 16; // a wheel that counts in lines: about one line of text per line
const DURDU_MS = 140; // no scroll for this long (and no finger on the belt): a swipe has come to rest
const SURUKLE_PX = 4; // the mouse moved this far with the button down: a drag, not a click
const ORNEK_MS = 100; // the speed of a drag is read from its last 100 ms
const DURGUN_MS = 60; // a pointer that stood still this long before it let go throws nothing
const HIZ_ESIK = 0.15; // px/ms: slower than this is a let-go, not a throw
const HIZ_UST = 5; // px/ms: no throw is faster than this
const FIRLATMA_MS = 300; // a thrown belt runs on for about this long at the speed it was let go with
const SONUM_ALT_MS = 120; // the time constant of the slowing down, kept between these two
const SONUM_UST_MS = 380;
const SONUM_ALT_K = 1.5; // the least steepness of the slowing down (a short throw)
const OTUR_MS = 240; // the soft settle onto the nearest year
const ADIM_MS = 200; // one notch of a mouse wheel
const ESNEME_MS = 300; // a belt pulled past its end springs back
const LASTIK = 0.55; // how much of the pull past an end the belt gives (as on an iPhone)
const CENTIK_PX = 50; // a wheel turn that starts with this much at once is a notch of a mouse wheel
const TEKER_ARA_MS = 250; // a pause this long starts a new turn of the wheel
const TEKER_DUR_MS = 110; // a trackpad silent for this long has let the belt go
const ITME_PX = 4; // a trackpad or a smooth wheel that moved the belt this far moves it a year at least
const YERINDE_PX = 50; // the year on the map is already this close to the needle: no roll, it is set

// The server has no layout to wait for (and React warns about a layout effect there).
const duzenEtkisi = typeof window === 'undefined' ? useEffect : useLayoutEffect;
const sinirla = (deger, alt, ust) => Math.min(ust, Math.max(alt, deger));
const yumusak = p => 1 - (1 - p) ** 3;

// A tap on a year. With a selector to open (acilir: the band shows the r5 caption and picker),
// the year on the map with several images opens (or closes) it. Without one (r6), the year on
// the map does nothing ('yok'): another tap would only start the same year over. Any other year
// comes onto the map.
export function seritTiklamasi(secili, coklu, acilir = true) {
    if (!acilir) return secili ? 'yok' : 'sec';
    return secili && coklu ? 'ac' : 'sec';
}

// The year whose middle lies nearest the middle of the row: the one a swipe comes to rest on.
// merkezler: the middles of the years, in the same units as `orta`.
export function ortadaki(orta, merkezler) {
    let en = -1;
    let fark = Infinity;
    merkezler.forEach((merkez, i) => {
        const d = Math.abs(merkez - orta);
        if (d < fark) {
            fark = d;
            en = i;
        }
    });
    return en;
}

// One notch of a mouse wheel: the year before or after `index`, or null at an end. From no year
// at all the first step goes to the first or the last year.
export function adimHedefi(index, yon, count) {
    if (!count || !yon) return null;
    if (index < 0 || index >= count) return yon > 0 ? 0 : count - 1;
    const hedef = Math.min(count - 1, Math.max(0, index + yon));
    return hedef === index ? null : hedef;
}

// The year an arrow key, Home or End goes to from `index` (null: the key moves nothing).
export function tusHedefi(key, index, count) {
    if (!count) return null;
    const simdi = index >= 0 && index < count ? index : -1;
    let hedef = null;
    if (key === 'ArrowLeft') hedef = simdi === -1 ? 0 : Math.max(0, simdi - 1);
    else if (key === 'ArrowRight') hedef = simdi === -1 ? 0 : Math.min(count - 1, simdi + 1);
    else if (key === 'Home') hedef = 0;
    else if (key === 'End') hedef = count - 1;
    return hedef === null || hedef === simdi ? null : hedef;
}

// How far the belt shows itself pulled when it is dragged `tasma` px past an end: less and less,
// never more than `boy` (the formula of the iPhone's rubber band).
export function lastik(tasma, boy) {
    if (!(tasma > 0) || !(boy > 0)) return 0;
    return (1 - 1 / ((tasma * LASTIK) / boy + 1)) * boy;
}

// The speed a drag was let go with, in px/ms. ornekler: [{ t, x }] in the order they came; only
// the last ORNEK_MS count, and a pointer that then stood still has no speed.
export function birakmaHizi(ornekler, simdi) {
    const yeni = ornekler.filter(ornek => simdi - ornek.t <= ORNEK_MS);
    if (yeni.length < 2) return 0;
    const ilk = yeni[0];
    const son = yeni[yeni.length - 1];
    if (simdi - son.t > DURGUN_MS || son.t <= ilk.t) return 0;
    return sinirla((son.x - ilk.x) / (son.t - ilk.t), -HIZ_UST, HIZ_UST);
}

// The year a belt let go at `orta` with the speed `hiz` (px/ms, in the units of `merkezler`)
// comes to rest on: the one nearest to where it would run out. A throw away from the year under
// the needle moves at least one year, however short it was.
export function durak(orta, hiz, merkezler) {
    const simdi = ortadaki(orta, merkezler);
    if (simdi < 0) return -1;
    const hedef = ortadaki(orta + hiz * FIRLATMA_MS, merkezler);
    if (hedef !== simdi || Math.abs(hiz) < HIZ_ESIK) return hedef;
    const yon = Math.sign(hiz);
    if ((orta - merkezler[simdi]) * yon < 0) return simdi; // thrown back onto its own year
    return sinirla(simdi + yon, 0, merkezler.length - 1);
}

// The slowing down of a thrown belt that has `genlik` px to go and was let go at `hiz` px/ms:
// it starts at that speed (within reason) and dies away. { sure, k }: how long it runs, and the
// steepness for sonum(). null: nothing to throw (no speed, or the year lies the other way).
export function firlatma(genlik, hiz) {
    if (Math.abs(hiz) < HIZ_ESIK || genlik * hiz <= 0 || Math.abs(genlik) < 1) return null;
    const tau = sinirla(genlik / hiz, SONUM_ALT_MS, SONUM_UST_MS);
    // It runs until some 4 px would be left (sonum() closes them on the way): a longer tail
    // only keeps the map waiting.
    const k = Math.max(SONUM_ALT_K, Math.log(Math.abs(genlik) / 4));
    return { sure: tau * k, k };
}

// The share of the way a thrown belt has gone at the share `p` of its time: 0 at 0, 1 at 1.
export function sonum(p, k) {
    if (p <= 0) return 0;
    if (p >= 1) return 1;
    return (1 - Math.exp(-k * p)) / (1 - Math.exp(-k));
}

// What turns the wheel, told from how a turn starts: a mouse wheel comes in notches ('centik':
// lines, pages or many pixels at once), a trackpad or a smooth wheel in a stream of small steps
// ('surekli').
export function tekerTuru(deltaMode, fark) {
    return deltaMode !== 0 || Math.abs(fark) >= CENTIK_PX ? 'centik' : 'surekli';
}

// The year a trackpad leaves the belt on: the nearest one, but a belt that was moved `yol` px
// from the year `bas` and would fall back onto it goes one year on instead.
export function itme(yakin, bas, yol, count) {
    if (yakin !== bas || Math.abs(yol) < ITME_PX) return yakin;
    const hedef = adimHedefi(bas, Math.sign(yol), count);
    return hedef === null ? yakin : hedef;
}

/*
 * The years as a belt under a needle (r9): the band of a phone, and of every width when the
 * proportional ruler is off (AYARLAR.oransalCetvel; from 768 px the ruler, Cetvel.jsx, takes its
 * place by CSS). Every year in its own box on a ruled line, and a fixed needle in the middle of
 * the row. The year on the map lies under the needle,
 * larger (30/500) with a kiremit bar; the belt is pulled sideways to bring another year there,
 * and the year it comes to rest on comes onto the map. Only a year at rest is chosen: choosing
 * loads sheets, so the years that only pass the needle darken and, on a phone, give a short tick
 * each (titresim.js), and no more.
 *
 * A finger scrolls the belt natively (the browser's own momentum, rubber band and snap). The
 * mouse and the wheel move it by script, with the snap switched off meanwhile (data-motor):
 *   mouse     press and drag; let go with speed and it runs on, slows down and settles on a year;
 *             pulled past an end it gives like rubber and springs back
 *   wheel     a mouse wheel steps one year a notch; a trackpad or a smooth wheel moves the belt
 *             freely, either way, and it settles on the nearest year when it is let go
 *   tap       a tapped year rolls under the needle (and gives a tick)
 *   keyboard  one tab stop, the year on the map; the arrow keys choose the year before or after
 *             it, Home and End the first and the last
 * Only a gesture of the visitor may choose a year: the belt's own rolls, a clamp after the years
 * were filtered or a resize choose nothing, and with no year of the row on the map (index -1,
 * a point filter that leaves it out) the belt just lies where it is.
 * No counts are printed; a year with several images says so to a screen reader.
 *
 * Props:
 *   stops       the stops of the catalog (katalog.js)
 *   index       the stop on the map (the top one when years lie on each other), or -1
 *   alttakiler  the indexes of the years laid under it
 *   ad          the row's name ("Yıllar", "Yıllar, sol taraf" while comparing)
 *   secici      the image selector is open
 *   onSec(index)  a year was chosen
 *   onAc()      the year on the map was tapped again: open or close its selector (r5 band only;
 *               without it that tap does nothing)
 *   onEngage()    first touch or focus: the time to fetch the sheets ahead
 */
export default function YilSeridi({
    stops, index, alttakiler = [], ad = 'Yıllar', secici = false, onSec, onAc, onEngage
}) {
    const liste = useRef(null);
    const ilk = useRef(true);
    const basis = useRef(null); // where the belt stood when the finger came down
    // A native scroll chooses a year only if the visitor made it: a finger on the belt (dokunma)
    // that then moved it (elle).
    const dokunma = useRef(false);
    const elle = useRef(false);
    const parmak = useRef(false); // a finger is on the belt
    const durdu = useRef(null); // the timer that waits for a swipe to come to rest
    const ortaRef = useRef(-1); // the year under the needle while the belt moves
    const merkezRef = useRef(null); // the middles of the years along the belt, until the next layout
    const motor = useRef(null); // what moves the belt by script: 'surukle' | 'anim' | 'teker'
    const kare = useRef(null); // the running animation: { id, kullanici }
    const esneme = useRef(0); // how far the belt shows itself pulled past an end, in px
    const surukle = useRef(null); // a press of the mouse on the belt
    const tikEngel = useRef(false); // a drag just ended: the click it sends chooses nothing
    const cark = useRef({ px: 0, zaman: 0, tur: '', hedef: -1, bas: -1, yol: 0, sayac: null }); // the wheel
    const sonDeger = useRef({ index, onSec });
    sonDeger.current = { index, onSec };

    // Everything below reads only refs: the listeners of the first render stay good.

    const azHareket = () => typeof window.matchMedia === 'function'
        && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const esnet = px => {
        const node = liste.current;
        if (!node || px === esneme.current) return;
        esneme.current = px;
        if (px) node.style.setProperty('--serit-esneme', `${px}px`);
        else node.style.removeProperty('--serit-esneme');
    };

    // The middles of the years, measured along the belt from its start (so they do not change
    // while it moves).
    const merkezler = () => {
        const node = liste.current;
        if (merkezRef.current) return merkezRef.current;
        if (!node || !node.clientWidth) return [];
        const sifir = node.getBoundingClientRect().left + node.clientLeft - node.scrollLeft + esneme.current;
        merkezRef.current = Array.from(node.children).map(li => {
            const r = li.getBoundingClientRect();
            return r.left + r.width / 2 - sifir;
        });
        return merkezRef.current;
    };

    const sonKonum = () => (liste.current ? Math.max(0, liste.current.scrollWidth - liste.current.clientWidth) : 0);

    // Where the belt stands with the year `i` under the needle.
    const yeri = i => sinirla(merkezler()[i] - liste.current.clientWidth / 2, 0, sonKonum());

    // The year now under the needle (-1 while nothing is laid out).
    const ortaBul = () => {
        const node = liste.current;
        if (!node || !node.clientWidth) return -1;
        return ortadaki(node.scrollLeft + node.clientWidth / 2, merkezler());
    };

    const ortayiIsaretle = i => {
        const node = liste.current;
        if (!node || i === ortaRef.current) return false;
        const eski = node.children[ortaRef.current];
        if (eski) eski.classList.remove('ortada');
        ortaRef.current = i;
        const yeni = node.children[i];
        if (yeni) yeni.classList.add('ortada');
        return true;
    };

    // The belt moved: the year passing the needle darkens, with a tick if the visitor moves it.
    const gecis = kullanici => {
        const i = ortaBul();
        if (kullanici && i >= 0 && ortaRef.current !== -1 && i !== ortaRef.current) titret();
        ortayiIsaretle(i);
    };

    const motorKur = tur => {
        motor.current = tur;
        if (liste.current && liste.current.dataset.motor !== tur) liste.current.dataset.motor = tur;
    };

    // Stops what moves the belt by itself (an animation, a trackpad about to let go) where it is.
    // Says whose it was: 'kullanici' (a throw, a wheel), 'kendi' (the belt's own roll) or null.
    const iptal = () => {
        let kimin = null;
        if (kare.current) {
            cancelAnimationFrame(kare.current.id);
            kimin = kare.current.kullanici ? 'kullanici' : 'kendi';
            kare.current = null;
        }
        if (cark.current.sayac) {
            clearTimeout(cark.current.sayac);
            cark.current.sayac = null;
            kimin = 'kullanici';
        }
        return kimin;
    };

    // The belt is at rest and the script lets it go (the snap is the browser's again). If the
    // visitor brought it here, the year under the needle comes onto the map.
    const dinlen = kullanici => {
        const node = liste.current;
        motor.current = null;
        cark.current.hedef = -1;
        if (!node) return;
        delete node.dataset.motor;
        ortayiIsaretle(-1);
        if (!kullanici) return;
        const i = ortaBul();
        const { index: simdi, onSec: sec } = sonDeger.current;
        if (i >= 0 && i !== simdi) sec(i);
    };

    // Moves the belt to `hedef` in `sure` ms along `egri`, a pull past an end easing off with it.
    const git = (hedef, { sure, egri = yumusak, kullanici = false, esnek = 0 }) => {
        const node = liste.current;
        if (!node) return;
        iptal();
        const bas = node.scrollLeft;
        const fark = hedef - bas;
        if (azHareket() || !(sure > 0) || (Math.abs(fark) < 0.5 && !esnek)) {
            node.scrollLeft = hedef;
            esnet(0);
            dinlen(kullanici);
            return;
        }
        motorKur('anim');
        let t0 = null;
        const adim = simdi => {
            if (t0 === null) t0 = simdi;
            const p = Math.min(1, (simdi - t0) / sure);
            const e = egri(p);
            node.scrollLeft = p < 1 ? bas + fark * e : hedef;
            esnet(p < 1 ? esnek * (1 - e) : 0);
            gecis(kullanici);
            if (p < 1) {
                kare.current.id = requestAnimationFrame(adim);
                return;
            }
            kare.current = null;
            dinlen(kullanici);
        };
        kare.current = { id: requestAnimationFrame(adim), kullanici };
    };

    // The visitor let the belt go: it settles softly on the year `i` (the nearest, if none is given).
    const otur = (i = ortaBul()) => {
        if (i < 0) return dinlen(false);
        return git(yeri(i), { sure: OTUR_MS, kullanici: true });
    };

    // Let go with the speed `hiz` (px/ms along the belt): it runs on, slows down and settles.
    const firlat = hiz => {
        const node = liste.current;
        const i = durak(node.scrollLeft + node.clientWidth / 2, hiz, merkezler());
        if (i < 0) return dinlen(false);
        const hedef = yeri(i);
        const atis = firlatma(hedef - node.scrollLeft, hiz);
        if (!atis) return otur(i);
        return git(hedef, { sure: atis.sure, egri: p => sonum(p, atis.k), kullanici: true });
    };

    // A swipe of a finger has come to rest: the year under the needle comes onto the map.
    const yerlesti = () => {
        clearTimeout(durdu.current);
        durdu.current = null;
        if (!liste.current || parmak.current || motor.current) return;
        const elden = elle.current;
        elle.current = false;
        dokunma.current = false;
        dinlen(elden);
    };

    // A native scroll: a finger, the browser's snap, a focus that scrolled into view.
    const kaydirildi = () => {
        if (motor.current) return; // the script moves the belt and looks after it
        if (dokunma.current) elle.current = true;
        if (elle.current) gecis(true);
        clearTimeout(durdu.current);
        durdu.current = setTimeout(yerlesti, DURDU_MS);
    };

    // A mouse wheel or a trackpad over the belt turns the belt, never the page (nor the browser's
    // history), whichever way it is turned. A mouse wheel steps one year a notch; a trackpad
    // moves the belt as far as the fingers go (and its own momentum runs on), and the belt
    // settles on a year once the trackpad is silent.
    const teker = event => {
        const node = liste.current;
        if (!node || event.ctrlKey) return; // a pinch is the browser's
        const ham = Math.abs(event.deltaY) >= Math.abs(event.deltaX) ? event.deltaY : event.deltaX;
        if (!ham) return;
        event.preventDefault();
        if (surukle.current && surukle.current.basladi) return;
        const fark = event.deltaMode === 1 ? ham * SATIR_PX : ham;
        const c = cark.current;
        if (event.timeStamp - c.zaman > TEKER_ARA_MS) {
            c.px = 0;
            c.hedef = -1;
            c.tur = tekerTuru(event.deltaMode, fark);
        }
        c.zaman = event.timeStamp;
        const say = node.children.length;
        if (c.tur === 'centik') {
            c.px += fark;
            // A wheel that counts in lines or pages steps with every event.
            if (event.deltaMode === 0 && Math.abs(c.px) < CENTIK_PX) return;
            const hedef = adimHedefi(c.hedef >= 0 ? c.hedef : ortaBul(), Math.sign(c.px), say);
            c.px = 0;
            if (hedef === null) return;
            git(yeri(hedef), { sure: ADIM_MS, kullanici: true });
            c.hedef = hedef; // after git: a belt that comes to rest forgets where it was going
            return;
        }
        iptal();
        if (c.bas < 0) {
            c.bas = ortaBul();
            c.yol = 0;
        }
        motorKur('teker');
        c.yol += fark;
        node.scrollLeft = sinirla(node.scrollLeft + fark, 0, sonKonum());
        gecis(true);
        c.sayac = setTimeout(() => {
            c.sayac = null;
            const i = itme(ortaBul(), c.bas, c.yol, say);
            c.bas = -1;
            otur(i);
        }, TEKER_DUR_MS);
    };

    useEffect(() => {
        const node = liste.current;
        if (!node) return undefined;
        // A finger scrolls the belt natively. One that comes down on a belt still moving by
        // script takes it over, and where it then rests is the visitor's choice.
        const bas = () => {
            parmak.current = true;
            dokunma.current = true;
            if (iptal() || motor.current) {
                motor.current = null;
                delete node.dataset.motor;
                esnet(0);
                elle.current = true;
            }
            ortayiIsaretle(ortaBul());
        };
        const birak = () => {
            parmak.current = false;
            clearTimeout(durdu.current);
            durdu.current = setTimeout(yerlesti, DURDU_MS);
        };
        // The mouse takes hold of the belt. A press on a belt still running stops it there
        // (yakalanan: whose run it was).
        const surukBas = event => {
            tikEngel.current = false;
            if (event.pointerType !== 'mouse' || event.button !== 0) return;
            surukle.current = {
                id: event.pointerId, x: event.clientX, sol: node.scrollLeft, basladi: false,
                yakalanan: iptal(), ornekler: [{ t: event.timeStamp, x: event.clientX }]
            };
        };
        const surukGit = event => {
            const s = surukle.current;
            if (!s || event.pointerId !== s.id) return;
            if (!s.basladi) {
                if (Math.abs(event.clientX - s.x) < SURUKLE_PX) return;
                s.basladi = true;
                s.x = event.clientX; // the belt starts from where it is: no jump
                try { node.setPointerCapture(event.pointerId); } catch (hata) { /* gone already */ }
                motorKur('surukle');
                ortayiIsaretle(ortaBul());
            }
            const son = sonKonum();
            const konum = s.sol - (event.clientX - s.x);
            const tasma = konum < 0 ? konum : Math.max(0, konum - son);
            node.scrollLeft = sinirla(konum, 0, son);
            esnet(tasma ? -Math.sign(tasma) * lastik(Math.abs(tasma), node.clientWidth) : 0);
            s.ornekler.push({ t: event.timeStamp, x: event.clientX });
            while (s.ornekler.length > 2 && event.timeStamp - s.ornekler[0].t > ORNEK_MS) s.ornekler.shift();
            gecis(true);
        };
        const surukBit = event => {
            const s = surukle.current;
            if (!s || event.pointerId !== s.id) return;
            surukle.current = null;
            if (!s.basladi) {
                // A press that only stopped the belt. A throw it stopped settles where it is (and
                // its click chooses nothing); the belt's own roll goes on to the year on the map,
                // unless the click chooses another.
                if (s.yakalanan === 'kullanici') {
                    tikEngel.current = event.type === 'pointerup';
                    otur();
                } else if (s.yakalanan) ortala(true);
                return;
            }
            tikEngel.current = event.type === 'pointerup';
            if (esneme.current) {
                git(node.scrollLeft, { sure: ESNEME_MS, kullanici: true, esnek: esneme.current });
                return;
            }
            firlat(azHareket() ? 0 : -birakmaHizi(s.ornekler, event.timeStamp));
        };
        // The click a drag ends with is no choice of its own.
        const tikla = event => {
            if (!tikEngel.current) return;
            tikEngel.current = false;
            event.stopPropagation();
            event.preventDefault();
        };
        node.addEventListener('touchstart', bas, { passive: true });
        node.addEventListener('touchend', birak, { passive: true });
        node.addEventListener('touchcancel', birak, { passive: true });
        node.addEventListener('pointerdown', surukBas);
        node.addEventListener('pointermove', surukGit);
        node.addEventListener('pointerup', surukBit);
        node.addEventListener('pointercancel', surukBit);
        node.addEventListener('click', tikla, true);
        node.addEventListener('wheel', teker, { passive: false }); // not passive: see teker
        return () => {
            node.removeEventListener('touchstart', bas);
            node.removeEventListener('touchend', birak);
            node.removeEventListener('touchcancel', birak);
            node.removeEventListener('pointerdown', surukBas);
            node.removeEventListener('pointermove', surukGit);
            node.removeEventListener('pointerup', surukBit);
            node.removeEventListener('pointercancel', surukBit);
            node.removeEventListener('click', tikla, true);
            node.removeEventListener('wheel', teker);
            clearTimeout(durdu.current);
            iptal();
        };
    }, []);

    // Brings the year on the map under the needle (by itself: no tick, no new year): rolled
    // there if it is far, set there if it is near (a year the belt came to rest on only grows in
    // its place). With no year of the row on the map the belt lies where it is. A belt the
    // visitor holds is left alone.
    const ortala = yuvarla => {
        const node = liste.current;
        if (!node) return;
        merkezRef.current = null;
        if (parmak.current || (surukle.current && surukle.current.basladi)) return;
        const { index: i } = sonDeger.current;
        if (!node.clientWidth || i < 0 || i >= node.children.length) return;
        const hedef = yeri(i);
        const uzak = Math.abs(hedef - node.scrollLeft);
        if (yuvarla && uzak > YERINDE_PX) {
            git(hedef, { sure: sinirla(200 + uzak * 0.25, 260, 520) });
            return;
        }
        iptal();
        dokunma.current = false;
        elle.current = false;
        node.scrollLeft = hedef;
        esnet(0);
        dinlen(false);
    };

    // Before the paint: the year that just grew under the needle never shows off it.
    duzenEtkisi(() => {
        const yuvarla = !ilk.current;
        ilk.current = false;
        ortala(yuvarla);
    }, [index, stops.map(stop => stop.key).join(' ')]); // a filtered row is another row

    // Another width: the needle is elsewhere along the belt.
    useEffect(() => {
        const node = liste.current;
        if (!node || typeof ResizeObserver !== 'function') return undefined;
        let genislik = node.clientWidth;
        const izle = new ResizeObserver(() => {
            if (node.clientWidth === genislik) return;
            genislik = node.clientWidth;
            ortala(false);
        });
        izle.observe(node);
        return () => izle.disconnect();
    }, []);

    const bastir = event => {
        basis.current = liste.current ? liste.current.scrollLeft : null;
        if (onEngage) onEngage(event);
    };
    const kaydi = () => basis.current !== null && liste.current
        && Math.abs(liste.current.scrollLeft - basis.current) > KAYMA_PX;

    // The arrow keys choose a year and take the focus with them.
    const tus = event => {
        if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
        const hedef = tusHedefi(event.key, index, stops.length);
        if (hedef === null) {
            if (['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) event.preventDefault();
            return;
        }
        event.preventDefault();
        onSec(hedef);
        const dugme = liste.current && liste.current.children[hedef] && liste.current.children[hedef].querySelector('button');
        if (dugme) dugme.focus({ preventScroll: true });
    };

    const altta = new Set(alttakiler);
    const odakta = index >= 0 && index < stops.length ? index : 0; // the row's one tab stop
    return (
        <nav className="serit" aria-label={ad} onPointerDown={bastir} onFocus={onEngage}>
            <ol className="serit__liste" ref={liste} onScroll={kaydirildi} onKeyDown={tus}>
                {stops.map((stop, i) => {
                    const secili = i === index;
                    const coklu = stop.count > 1;
                    const sinif = [
                        'serit__yil',
                        secili ? 'secili' : '',
                        altta.has(i) ? 'altta' : ''
                    ].filter(Boolean).join(' ');
                    // r15: "1939 III" is read out as "1939, 3. harita".
                    const adlar = [sesliAd(stop)];
                    if (coklu) adlar.push(`${stop.count} görüntü`);
                    if (altta.has(i)) adlar.push('altta açık');
                    const acilir = Boolean(onAc) && secili && coklu;
                    return (
                        <li key={stop.key} className={[secili ? 'secili' : '', ekYazisi(stop) ? 'sayili' : ''].filter(Boolean).join(' ') || undefined}>
                            <button
                                type="button"
                                className={sinif}
                                tabIndex={i === odakta ? 0 : -1}
                                aria-current={secili ? 'true' : undefined}
                                aria-label={adlar.length > 1 || adlar[0] !== stop.label ? adlar.join(', ') : undefined}
                                aria-expanded={acilir ? secici : undefined}
                                aria-controls={acilir && secici ? 'secici' : undefined}
                                onClick={event => {
                                    // A swipe that ends on a button is no tap.
                                    const kaydirma = event.detail !== 0 && kaydi();
                                    basis.current = null;
                                    if (kaydirma) return;
                                    const eylem = seritTiklamasi(secili, coklu, Boolean(onAc));
                                    if (eylem === 'ac') onAc();
                                    else if (eylem === 'sec') {
                                        if (event.detail !== 0) titret();
                                        onSec(i);
                                    }
                                }}
                            >
                                <span className="serit__etiket"><DurakAdi stop={stop} /></span>
                            </button>
                        </li>
                    );
                })}
            </ol>
        </nav>
    );
}
