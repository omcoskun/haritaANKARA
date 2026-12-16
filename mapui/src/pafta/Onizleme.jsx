import React, { useEffect, useRef, useState } from 'react';
import Ikon from './Ikon';
import { pictureAddress, readyAddress } from './kucukResim';
import './Onizleme.css';

/*
 * A sheet's small picture in a list row (design F.2): the same file the map's preview uses,
 * downloaded once for the whole visit (kucukResim.js). The picture is asked for only when the
 * row comes near the visible part of its list, so a closed list or a long one costs nothing
 * until it is seen. Until then the row shows the sheet's type icon on paper; a picture that
 * cannot be had shows the hatched paper. Decorative: the row says what the sheet is.
 *
 *   layer      the catalog sheet
 *   className  the row's own class for the box (size, corners)
 *   style      optional, for the box (r5: the selector's cards pass where to crop)
 */

const SIMGE = { map: 'harita', plan: 'plan', aerialPhoto: 'hava' };
const YAKIN = '120px'; // rows this close to the visible part load too: the next ones are ready

// The nearest ancestor that scrolls: its edges, not the window's, decide what is seen.
function kaydirilan(node) {
    for (let el = node && node.parentElement; el; el = el.parentElement) {
        const { overflowY } = window.getComputedStyle(el);
        if (overflowY === 'auto' || overflowY === 'scroll') return el;
    }
    return null;
}

export default function Onizleme({ layer, className = '', style = undefined }) {
    const id = layer ? layer.id : null;
    const [adres, setAdres] = useState(() => (id ? readyAddress(id) : null));
    const [yok, setYok] = useState(!layer);
    const kutu = useRef(null);

    useEffect(() => {
        if (!layer) {
            setYok(true);
            return undefined;
        }
        const hazir = readyAddress(layer.id);
        setAdres(hazir);
        setYok(false);
        if (hazir) return undefined;
        let canli = true;
        const yukle = () => pictureAddress(layer).then(gelen => {
            if (!canli) return;
            if (gelen) setAdres(gelen);
            else setYok(true);
        });
        const node = kutu.current;
        if (!node || typeof window.IntersectionObserver !== 'function') {
            yukle();
            return () => { canli = false; };
        }
        const gozcu = new window.IntersectionObserver(girdiler => {
            if (!girdiler.some(girdi => girdi.isIntersecting)) return;
            gozcu.disconnect();
            yukle();
        }, { root: kaydirilan(node), rootMargin: YAKIN });
        gozcu.observe(node);
        return () => {
            canli = false;
            gozcu.disconnect();
        };
    }, [id]);

    const durum = adres ? 'hazir' : yok ? 'yok' : 'bekliyor';
    const sinif = ['onizleme', `onizleme--${durum}`, className].filter(Boolean).join(' ');
    return (
        <span ref={kutu} className={sinif} style={style} aria-hidden="true">
            {adres ? (
                <img
                    src={adres}
                    alt=""
                    decoding="async"
                    onError={() => {
                        setAdres(null);
                        setYok(true);
                    }}
                />
            ) : null}
            {durum === 'bekliyor' ? <Ikon ad={SIMGE[layer.category] || 'harita'} className="onizleme__simge" /> : null}
        </span>
    );
}
