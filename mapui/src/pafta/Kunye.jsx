import React from 'react';
import Ikon from './Ikon';

/*
 * The caption in the band: the year, the name and the line under it, of the side the ruler
 * changes. A year with several images is a button that opens their selector.
 *
 * Props: yil, ad, alt, taraf ('Sol' | 'Sağ' | ''), secilebilir, etiket (spoken), acik (the
 * selector is open), onAc()
 */
export default function Kunye({ yil, ad, alt, taraf = '', secilebilir = false, etiket = '', acik = false, onAc }) {
    const icerik = (
        <>
            <span className="kunye__yil">
                {yil}
                {taraf ? <span className="kunye__taraf">{taraf}</span> : null}
            </span>
            <span className="kunye__ad">{ad}</span>
            <span className="kunye__alt">{alt}</span>
        </>
    );
    return (
        <section className="kunye" id="kunye" aria-label="Ekrandaki görüntü">
            {secilebilir ? (
                <button
                    type="button"
                    id="kunye-sec"
                    className={`kunye__sec kunye__sec--dugme${acik ? ' acik' : ''}`}
                    aria-label={etiket}
                    aria-expanded={acik ? 'true' : 'false'}
                    aria-controls="secici"
                    onClick={onAc}
                >
                    {icerik}
                    <Ikon ad="asagi" className="kunye__ok" />
                </button>
            ) : (
                <div className="kunye__sec">{icerik}</div>
            )}
        </section>
    );
}
