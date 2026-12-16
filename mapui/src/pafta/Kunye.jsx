import React from 'react';
import Ikon from './Ikon';
import Onizleme from './Onizleme';
import { LAYER_CATEGORIES } from '../data/layers';

/*
 * The caption in the band (r5): the name of what is on the map, and on a year with several
 * images a small stack of prints and "Bölge seç ⌄" / "Harita seç ⌄" / "Plan seç ⌄" under the
 * name. The whole caption is then one button that opens the year's selector. The year itself is
 * printed only on the ruler; no counts are shown.
 *
 * Props: ad, eylem ("Bölge seç"…, only with secilebilir), katman (the sheet in the stack),
 * secilebilir, etiket (spoken), acik (the selector is open), onAc()
 */
export default function Kunye({ ad, eylem = '', katman = null, secilebilir = false, etiket = '', acik = false, onAc }) {
    if (!secilebilir) {
        return (
            <section className="kunye" id="kunye" aria-label="Ekrandaki görüntü">
                <div className="kunye__sec">
                    <span className="kunye__metin">
                        <span className="kunye__ad">{ad}</span>
                    </span>
                </div>
            </section>
        );
    }
    return (
        <section className="kunye" id="kunye" aria-label="Ekrandaki görüntü">
            <button
                type="button"
                id="kunye-sec"
                className={`kunye__sec kunye__sec--dugme${acik ? ' acik' : ''}`}
                aria-label={etiket || undefined}
                aria-expanded={acik ? 'true' : 'false'}
                aria-controls="secici"
                onClick={onAc}
            >
                <span className="kunye__baski" aria-hidden="true">
                    <Onizleme layer={katman} className="kunye__resim" />
                </span>
                <span className="kunye__metin">
                    <span className="kunye__ad">{ad}</span>
                    <span className="kunye__eylem">
                        {eylem || 'Görüntü seç'}
                        <Ikon ad="asagi" className="kunye__ok" />
                    </span>
                </span>
            </button>
        </section>
    );
}

const [HARITA, PLAN, HAVA] = LAYER_CATEGORIES.map(category => category.id);

/*
 * The caption's name without counts: one sheet keeps its own name; several sheets of one kind
 * are named by the kind ("Hava fotoğrafları", "Haritalar", "Planlar"); a mix keeps the words of
 * gorunum.js with the numbers taken out ("Harita ve hava fotoğrafı").
 */
export function kunyeAdi(sheets, ad) {
    if (!sheets || sheets.length < 2) return ad;
    const kinds = new Set(sheets.map(sheet => sheet.category));
    if (kinds.size === 1) {
        const kind = LAYER_CATEGORIES.find(category => kinds.has(category.id));
        if (kind) return kind.label;
    }
    const sade = String(ad || '').replace(/\d+\s+/g, '').trim();
    return sade ? sade.charAt(0).toLocaleUpperCase('tr-TR') + sade.slice(1) : ad;
}

// What the line under the name offers, by the kind of a year's images (null: nothing to pick).
// A stand-in for katalog.seciciEylemi until that is there.
const EYLEM = { [HAVA]: 'Bölge seç', [HARITA]: 'Harita seç', [PLAN]: 'Plan seç' };

export function yerelEylem(stop) {
    if (!stop || !stop.layers || stop.layers.length < 2) return null;
    const kinds = new Set(stop.layers.map(layer => layer.category));
    return kinds.size === 1 ? EYLEM[stop.layers[0].category] || 'Görüntü seç' : 'Görüntü seç';
}
