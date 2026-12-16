import React, { useEffect, useRef } from 'react';

const KAYMA_PX = 8; // the row scrolled this far under the finger: that was a swipe, not a tap
const UC_PX = 4; // this close to an end of the row, that end does not fade

// A tap on a year: the year on the map with several images opens (or closes) its selector;
// any other year comes onto the map, its selector closed.
export const seritTiklamasi = (secili, coklu) => (secili && coklu ? 'ac' : 'sec');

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

/*
 * The years as a row of large buttons, for phones (r5 ruler): every year in a 64 px box with a
 * short tick under it, the year on the map larger (30/500) with a kiremit bar on the line. The
 * row scrolls sideways, keeps the year on the map in the middle and fades at the ends. No
 * counts are printed; a year with several images says so to a screen reader, and tapping it
 * once it is on the map opens its image selector (and tapping it again closes it).
 *
 * Props:
 *   stops       the stops of the catalog (katalog.js)
 *   index       the stop on the map (the top one when years lie on each other)
 *   alttakiler  the indexes of the years laid under it
 *   secici      the image selector is open
 *   onSec(index)  a year was tapped
 *   onAc()      the year on the map was tapped again: open or close its selector
 *   onEngage()    first touch or focus: the time to fetch the sheets ahead
 */
export default function YilSeridi({ stops, index, alttakiler = [], secici = false, onSec, onAc, onEngage }) {
    const liste = useRef(null);
    const ilk = useRef(true);
    const basis = useRef(null); // where the row stood when the finger came down

    // The fading ends follow the scroll without a render.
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

    const bastir = event => {
        basis.current = liste.current ? liste.current.scrollLeft : null;
        if (onEngage) onEngage(event);
    };
    const kaydi = () => basis.current !== null && liste.current
        && Math.abs(liste.current.scrollLeft - basis.current) > KAYMA_PX;

    const altta = new Set(alttakiler);
    return (
        <nav className="serit" aria-label="Yıllar" onPointerDown={bastir} onFocus={onEngage}>
            <ol className="serit__liste" ref={liste} onScroll={kenar}>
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
                    return (
                        <li key={stop.key}>
                            <button
                                type="button"
                                className={sinif}
                                aria-current={secili ? 'true' : undefined}
                                aria-label={adlar.length > 1 || adlar[0] !== stop.label ? adlar.join(', ') : undefined}
                                aria-expanded={secili && coklu ? secici : undefined}
                                aria-controls={secili && coklu && secici ? 'secici' : undefined}
                                onClick={event => {
                                    // A swipe that ends on a button is no tap.
                                    const kaydirma = event.detail !== 0 && kaydi();
                                    basis.current = null;
                                    if (kaydirma) return;
                                    if (seritTiklamasi(secili, coklu) === 'ac' && onAc) onAc();
                                    else onSec(i);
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
