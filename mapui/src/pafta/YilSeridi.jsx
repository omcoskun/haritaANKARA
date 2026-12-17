import React, { useEffect, useRef } from 'react';
import { titret } from './titresim';

const KAYMA_PX = 8; // the row scrolled this far under the finger: that was a swipe, not a tap
const UC_PX = 4; // this close to an end of the row, that end does not fade
const SATIR_PX = 16; // a wheel that counts in lines: about one line of text per line
const DURDU_MS = 140; // no scroll for this long (and no finger on the row): the row has come to rest
const TEKER_ADIM_PX = 40; // this much vertical wheel or trackpad turns the wheel by one year
const TEKER_ARA_MS = 250; // a pause this long starts a new turn of the wheel

// A tap on a year. With a selector to open (acilir: the band shows the r5 caption and picker),
// the year on the map with several images opens (or closes) it. Without one (r6), the year on
// the map does nothing ('yok'): another tap would only start the same year over. Any other year
// comes onto the map.
export function seritTiklamasi(secili, coklu, acilir = true) {
    if (!acilir) return secili ? 'yok' : 'sec';
    return secili && coklu ? 'ac' : 'sec';
}

// Which ends of the row fade (r5: "kenarlarda maske ile solma"): an end fades only while there
// is more of the row behind it. '' | 'bas' (at the start) | 'son' (at the end) | 'tam' (all fits).
export function kenarDurumu(scrollLeft, clientWidth, scrollWidth) {
    const basta = scrollLeft <= UC_PX;
    const sonda = scrollLeft + clientWidth >= scrollWidth - UC_PX;
    if (basta && sonda) return 'tam';
    if (basta) return 'bas';
    if (sonda) return 'son';
    return '';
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

// Whether the years overflow the row even at their narrowest (then the row turns like a wheel).
// genislikler: the boxes as they are now; bosluk: the row's own padding at its narrowest.
export function sigmiyor(genislikler, satir, bosluk = 20) {
    const toplam = genislikler.reduce((a, b) => a + b, 0);
    return toplam + bosluk > satir + 1;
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

/*
 * The years as a row of large buttons, at every width (r6): every year in its own box over a
 * short tick, the year on the map larger (30/500) with a kiremit bar on the line, so no year
 * ever lies over another or is hidden. Where the row fits, the boxes share the width (CSS);
 * where it does not, it scrolls sideways, keeps the year on the map in the middle and fades at
 * the ends. No counts are printed; a year with several images says so to a screen reader.
 * Where the row scrolls it turns like a wheel (data-teker): its ends make room so every year can
 * reach the middle, a swipe comes to rest with a year in the middle and that year comes onto the
 * map; while it turns, the year in the middle darkens and, on a phone, each new one gives a short
 * tick (titresim.js). A tapped year rolls to the middle with a tick.
 * One tab stop: the year on the map; the arrow keys choose the year before or after it, Home and
 * End the first and the last. A vertical wheel scrolls the row sideways.
 *
 * Props:
 *   stops       the stops of the catalog (katalog.js)
 *   index       the stop on the map (the top one when years lie on each other)
 *   alttakiler  the indexes of the years laid under it
 *   ad          the row's name ("Yıllar", "Yıllar, sol taraf" while comparing)
 *   secici      the image selector is open
 *   onSec(index)  a year was tapped
 *   onAc()      the year on the map was tapped again: open or close its selector (r5 band only;
 *               without it that tap does nothing)
 *   onEngage()    first touch or focus: the time to fetch the sheets ahead
 */
export default function YilSeridi({
    stops, index, alttakiler = [], ad = 'Yıllar', secici = false, onSec, onAc, onEngage
}) {
    const liste = useRef(null);
    const ilk = useRef(true);
    const basis = useRef(null); // where the row stood when the finger came down
    // Only a scroll the visitor made may choose a year: a finger or a wheel on the row (dokunma)
    // that then moved it (elle). The row's own rolls, a clamp after the years were filtered or a
    // resize choose nothing.
    const dokunma = useRef(false);
    const elle = useRef(false);
    const parmak = useRef(false); // a finger is on the row
    const birikim = useRef({ px: 0, zaman: 0, hedef: -1 }); // a wheel turning one year at a time
    const durdu = useRef(null); // the timer that waits for the row to come to rest
    const ortaRef = useRef(-1); // the year in the middle while the row turns
    const sonDeger = useRef({ index, onSec });
    sonDeger.current = { index, onSec };

    // The fading ends follow the scroll and the size of the row without a render.
    const kenar = () => {
        const node = liste.current;
        if (!node) return;
        const kutular = Array.from(node.children);
        const teker = sigmiyor(kutular.map(li => li.offsetWidth), node.clientWidth);
        if (teker && node.dataset.teker !== '1') node.dataset.teker = '1';
        else if (!teker && node.dataset.teker) delete node.dataset.teker;
        const durum = kenarDurumu(node.scrollLeft, node.clientWidth, node.scrollWidth);
        if (node.dataset.kenar !== durum) node.dataset.kenar = durum;
    };

    // The year now in the middle of the row (-1 while nothing is laid out).
    const ortaBul = () => {
        const node = liste.current;
        if (!node || !node.clientWidth) return -1;
        const kutu = node.getBoundingClientRect();
        const orta = kutu.left + node.clientWidth / 2;
        return ortadaki(orta, Array.from(node.children).map(li => {
            const r = li.getBoundingClientRect();
            return r.left + r.width / 2;
        }));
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

    // The row has come to rest: the year in the middle comes onto the map.
    const yerlesti = () => {
        clearTimeout(durdu.current);
        durdu.current = null;
        const node = liste.current;
        if (!node || parmak.current) return;
        const elden = elle.current;
        elle.current = false;
        dokunma.current = false;
        birikim.current.hedef = -1;
        ortayiIsaretle(-1);
        if (!elden || node.dataset.teker !== '1') return;
        const i = ortaBul();
        const { index: simdi, onSec: sec } = sonDeger.current;
        if (i >= 0 && i !== simdi) sec(i);
    };

    const kaydirildi = () => {
        kenar();
        const node = liste.current;
        if (!node || node.dataset.teker !== '1') return;
        if (dokunma.current) elle.current = true;
        if (elle.current) {
            const i = ortaBul();
            if (i >= 0 && ortaRef.current !== -1 && i !== ortaRef.current) titret();
            ortayiIsaretle(i);
        }
        clearTimeout(durdu.current);
        durdu.current = setTimeout(yerlesti, DURDU_MS);
    };

    useEffect(() => {
        const node = liste.current;
        if (!node) return undefined;
        const bas = () => {
            parmak.current = true;
            dokunma.current = true;
            ortayiIsaretle(ortaBul());
        };
        const birak = () => {
            parmak.current = false;
            clearTimeout(durdu.current);
            durdu.current = setTimeout(yerlesti, DURDU_MS);
        };
        node.addEventListener('touchstart', bas, { passive: true });
        node.addEventListener('touchend', birak, { passive: true });
        node.addEventListener('touchcancel', birak, { passive: true });
        return () => {
            node.removeEventListener('touchstart', bas);
            node.removeEventListener('touchend', birak);
            node.removeEventListener('touchcancel', birak);
            clearTimeout(durdu.current);
        };
    }, []);

    // Rolls the year on the map to the middle of the row (by itself: no tick, no new year). With
    // no year of the row on the map (a point filter that leaves it out) the row only settles.
    const ortala = yumusak => {
        const node = liste.current;
        if (!node) return;
        kenar();
        if (!parmak.current) {
            dokunma.current = false;
            elle.current = false;
        }
        const secili = node.querySelector('[aria-current="true"]');
        if (!secili || !node.clientWidth) return;
        const left = Math.max(0, secili.offsetLeft - (node.clientWidth - secili.offsetWidth) / 2);
        if (typeof node.scrollTo === 'function') node.scrollTo({ left, behavior: yumusak ? 'smooth' : 'auto' });
        else node.scrollLeft = left;
        kenar();
        // A row already in place sends no scroll: it is at rest now.
        clearTimeout(durdu.current);
        durdu.current = setTimeout(yerlesti, yumusak ? 400 : DURDU_MS);
    };

    useEffect(() => {
        const yumusak = !ilk.current && !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        ilk.current = false;
        ortala(yumusak);
    }, [index, stops.map(stop => stop.key).join(' ')]); // a filtered row is another row

    // A window made wider may fit the whole row (or no longer fit it).
    useEffect(() => {
        const node = liste.current;
        if (!node || typeof ResizeObserver !== 'function') return undefined;
        let genislik = node.clientWidth;
        const izle = new ResizeObserver(() => {
            if (node.clientWidth === genislik) return kenar();
            genislik = node.clientWidth;
            return ortala(false);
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

    // A mouse wheel or a trackpad turns vertically; while the row scrolls, it moves the row
    // sideways. As a wheel the row snaps to every year, so small steps would snap straight back:
    // they add up, and every TEKER_ADIM_PX turns it by one year. A sideways swipe scrolls natively.
    const teker = event => {
        const node = liste.current;
        if (!node || node.scrollWidth <= node.clientWidth) return;
        dokunma.current = true;
        if (Math.abs(event.deltaY) <= Math.abs(event.deltaX)) return;
        const fark = event.deltaMode === 1 ? event.deltaY * SATIR_PX : event.deltaY;
        if (node.dataset.teker !== '1') {
            node.scrollLeft += fark;
            return;
        }
        const b = birikim.current;
        const simdi = Date.now();
        if (simdi - b.zaman > TEKER_ARA_MS) b.px = 0;
        b.zaman = simdi;
        b.px += fark;
        if (Math.abs(b.px) < TEKER_ADIM_PX) return;
        const yon = Math.sign(b.px);
        b.px = 0;
        const son = node.children.length - 1;
        const nereden = b.hedef >= 0 ? b.hedef : ortaBul();
        const hedef = Math.min(son, Math.max(0, nereden + yon));
        if (hedef === nereden || !node.children[hedef]) return;
        b.hedef = hedef;
        const kutu = node.getBoundingClientRect();
        const li = node.children[hedef].getBoundingClientRect();
        const kay = li.left + li.width / 2 - (kutu.left + node.clientWidth / 2);
        if (typeof node.scrollBy === 'function') node.scrollBy({ left: kay, behavior: 'smooth' });
        else node.scrollLeft += kay;
    };

    const altta = new Set(alttakiler);
    const odakta = index >= 0 && index < stops.length ? index : 0; // the row's one tab stop
    return (
        <nav className="serit" aria-label={ad} onPointerDown={bastir} onFocus={onEngage}>
            <ol className="serit__liste" ref={liste} onScroll={kaydirildi} onKeyDown={tus} onWheel={teker}>
                {stops.map((stop, i) => {
                    const secili = i === index;
                    const coklu = stop.count > 1;
                    const sinif = [
                        'serit__yil',
                        secili ? 'secili' : '',
                        altta.has(i) ? 'altta' : ''
                    ].filter(Boolean).join(' ');
                    const adlar = [stop.label.replace(/^~\s*/, 'yaklaşık ')];
                    if (coklu) adlar.push(`${stop.count} görüntü`);
                    if (altta.has(i)) adlar.push('altta açık');
                    const acilir = Boolean(onAc) && secili && coklu;
                    return (
                        <li key={stop.key} className={secili ? 'secili' : undefined}>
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
                                <span className="serit__etiket">{stop.label}</span>
                            </button>
                        </li>
                    );
                })}
            </ol>
        </nav>
    );
}
