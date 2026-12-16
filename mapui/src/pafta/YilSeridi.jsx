import React, { useEffect, useRef } from 'react';

/*
 * The years as a row of large buttons, for phones, where the ruler is too small for a finger.
 * The row scrolls sideways and keeps the year on the map in the middle.
 *
 * Props:
 *   stops       the stops of the catalog (katalog.js)
 *   index       the stop on the map (the top one when years lie on each other)
 *   alttakiler  the indexes of the years laid under it
 *   onSec(index)  a year was tapped
 *   onEngage()    first touch or focus: the time to fetch the sheets ahead
 */
export default function YilSeridi({ stops, index, alttakiler = [], onSec, onEngage }) {
    const liste = useRef(null);
    const ilk = useRef(true);

    useEffect(() => {
        const node = liste.current;
        const secili = node && node.querySelector('[aria-current="true"]');
        if (!secili || !node.clientWidth) return;
        const left = secili.offsetLeft - (node.clientWidth - secili.offsetWidth) / 2;
        const yumusak = !ilk.current && !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        ilk.current = false;
        if (typeof node.scrollTo === 'function') node.scrollTo({ left: Math.max(0, left), behavior: yumusak ? 'smooth' : 'auto' });
        else node.scrollLeft = Math.max(0, left);
    }, [index]);

    const altta = new Set(alttakiler);
    return (
        <nav className="serit" aria-label="Yıllar" onPointerDown={onEngage} onFocus={onEngage}>
            <ol className="serit__liste" ref={liste}>
                {stops.map((stop, i) => {
                    const secili = i === index;
                    const sinif = ['serit__yil', secili ? 'secili' : '', altta.has(i) ? 'altta' : ''].filter(Boolean).join(' ');
                    return (
                        <li key={stop.key}>
                            <button
                                type="button"
                                className={sinif}
                                aria-current={secili ? 'true' : undefined}
                                aria-label={altta.has(i) ? `${stop.label}, altta açık` : undefined}
                                onClick={() => onSec(i)}
                            >
                                {stop.label}
                            </button>
                        </li>
                    );
                })}
            </ol>
        </nav>
    );
}
