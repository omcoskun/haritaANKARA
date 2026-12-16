import React from 'react';
import Ikon from './Ikon';

export default function Kunye({ yil, ad, alt, sayi, secilebilir, etiket, acik, onAc }) {
    const icerik = (
        <>
            <span className="kunye__yil">{yil}</span>
            <span className="kunye__ad">{ad}</span>
            <span className="kunye__alt">{alt}</span>
            {secilebilir ? (
                <span className="kunye__sayi" aria-hidden="true">
                    <span className="kunye__sayi-metin">{sayi}</span>
                    <Ikon ad="asagi" />
                </span>
            ) : null}
        </>
    );

    return (
        <section className="kunye" id="kunye" aria-label="Ekrandaki görüntü">
            {secilebilir ? (
                <button
                    type="button"
                    className="kunye__sec"
                    id="kunye-sec"
                    aria-haspopup="true"
                    aria-expanded={acik ? 'true' : 'false'}
                    aria-controls="secici"
                    aria-label={etiket}
                    onClick={onAc}
                >
                    {icerik}
                </button>
            ) : (
                <div className="kunye__sec">{icerik}</div>
            )}
        </section>
    );
}
