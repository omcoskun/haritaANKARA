import React from 'react';
import Ikon from './Ikon';

/*
 * One row of a list of sheets. `altta`: on the map, but under another year. While a year is being
 * added the row carries a plus (`ekle`), or says that its year is there already (`ekranda`); such
 * a row stays reachable, so the list can open on it, but does nothing.
 *
 * `arti` (the spoken name of the action) adds a second button at the end of the row: the row
 * still shows its sheet alone, the plus lays it over what is on the map (onEkle).
 */
export default function Satir({ id, ids, yil, ad, alt, current, altta, ekle, ekranda, etiket, arti, onSec, onEkle }) {
    const sec = () => {
        if (ekranda) return;
        if (ids) onSec(id, ids);
        else onSec(id);
    };
    const satir = (
        <button
            type="button"
            className={altta ? 'satir satir--altta' : 'satir'}
            aria-current={current ? 'true' : undefined}
            aria-disabled={ekranda ? 'true' : undefined}
            aria-label={etiket}
            data-id={id}
            onClick={sec}
        >
            {typeof yil === 'string' ? <span className="satir__yil">{yil}</span> : null}
            <span className="satir__metin">
                <span className="satir__ad">{ad}</span>
                {alt ? <span className="satir__alt">{alt}</span> : null}
            </span>
            {ekle ? <Ikon ad="arti" className="satir__ekle" /> : null}
            {ekranda ? <span className="satir__durum">Ekranda</span> : null}
        </button>
    );
    if (!arti) return <li>{satir}</li>;
    return (
        <li className="satir-ikili">
            {satir}
            <button
                type="button"
                className="satir__arti"
                aria-label={arti}
                title="Haritaya ekle"
                data-arti={id}
                onClick={() => onEkle(id)}
            >
                <Ikon ad="arti" />
            </button>
        </li>
    );
}
