import React from 'react';
import { adParcalari } from './romen';

/*
 * A stop's name as it is printed (r15): the year, and after it the Roman numeral of a year's
 * next map in its own, smaller hand ("1928 III"; .romen in pafta.css). A stop without a numeral
 * is its plain name. The two parts are not joined by a space in the text, so whoever prints
 * this names it for a screen reader with sesliAd (romen.js).
 *   koyu  the year stands in ink and heavy (a heading): the numeral is heavier too
 */
export default function DurakAdi({ stop, koyu = false }) {
    const [ad, ek] = adParcalari(stop);
    if (!ek) return ad;
    return (
        <span className="durak-adi">
            {ad}
            <span className={koyu ? 'romen romen--koyu' : 'romen'}>{ek}</span>
        </span>
    );
}
