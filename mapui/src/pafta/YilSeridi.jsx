import React, { useEffect, useRef } from 'react';

const KAYMA_PX = 8; // the row scrolled this far under the finger: that was a swipe, not a tap
const UC_PX = 4; // this close to an end of the row, that end does not fade
const SATIR_PX = 16; // a wheel that counts in lines: about one line of text per line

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

    // The fading ends follow the scroll and the size of the row without a render.
    const kenar = () => {
        const node = liste.current;
        if (!node) return;
        const durum = kenarDurumu(node.scrollLeft, node.clientWidth, node.scrollWidth);
        if (node.dataset.kenar !== durum) node.dataset.kenar = durum;
    };

    useEffect(() => {
        const node = liste.current;
        const secili = node && node.querySelector('[aria-current="true"]');
        if (!secili || !node.clientWidth) return;
        const left = secili.offsetLeft - (node.clientWidth - secili.offsetWidth) / 2;
        const yumusak = !ilk.current && !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        ilk.current = false;
        if (typeof node.scrollTo === 'function') node.scrollTo({ left: Math.max(0, left), behavior: yumusak ? 'smooth' : 'auto' });
        else node.scrollLeft = Math.max(0, left);
        kenar();
    }, [index]);

    // A window made wider may fit the whole row (or no longer fit it).
    useEffect(() => {
        const node = liste.current;
        if (!node || typeof ResizeObserver !== 'function') return undefined;
        const izle = new ResizeObserver(kenar);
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

    // A mouse wheel turns vertically; while the row scrolls, it moves the row sideways.
    const teker = event => {
        const node = liste.current;
        if (!node || node.scrollWidth <= node.clientWidth) return;
        if (Math.abs(event.deltaY) <= Math.abs(event.deltaX)) return;
        node.scrollLeft += event.deltaMode === 1 ? event.deltaY * SATIR_PX : event.deltaY;
    };

    const altta = new Set(alttakiler);
    const odakta = index >= 0 && index < stops.length ? index : 0; // the row's one tab stop
    return (
        <nav className="serit" aria-label={ad} onPointerDown={bastir} onFocus={onEngage}>
            <ol className="serit__liste" ref={liste} onScroll={kenar} onKeyDown={tus} onWheel={teker}>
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
                                    else if (eylem === 'sec') onSec(i);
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
