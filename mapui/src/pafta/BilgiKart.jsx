import React from 'react';
import Ikon from './Ikon';

// The info card (R2). One sheet: a short label line ("type · year"), the notes and "Tamamını
// göster". A year together: its sheets, the notes and "Tamamını göster". The original scan is
// not linked (owner's decision).
export default function BilgiKart({ acik, baslik, kunye, liste, notlar = [], onTamami, onKapat }) {
    const tamami = (
        <button type="button" className="dugme" onClick={onTamami}>
            <Ikon ad="cerceve" />
            <span>Tamamını göster</span>
        </button>
    );
    const notKutusu = (
        <div className="bilgi__not">
            {notlar.map(not => (
                <p key={not}>{not}</p>
            ))}
        </div>
    );

    return (
        <section className="kart kart--bilgi" id="bilgi-kart" hidden={!acik} aria-labelledby="bilgi-baslik">
            <header className="kart__ust">
                <h2 className="kart__baslik" id="bilgi-baslik">{baslik}</h2>
                <button type="button" className="dugme-ikon" aria-label="Kapat" onClick={onKapat}>
                    <Ikon ad="kapat" />
                </button>
            </header>
            {liste ? (
                <div className="kart__govde" id="bilgi-govde">
                    <ul className="bilgi__liste">
                        {liste.map(yaprak => (
                            <li className="bilgi__yaprak" key={yaprak.id}>
                                <span className="bilgi__yaprak-metin">
                                    <span className="bilgi__yaprak-ad">{yaprak.ad}</span>
                                    {yaprak.tur ? <span className="bilgi__yaprak-tur">{yaprak.tur}</span> : null}
                                </span>
                            </li>
                        ))}
                    </ul>
                    {notKutusu}
                    <div className="bilgi__eylem">{tamami}</div>
                </div>
            ) : (
                <div className="kart__govde" id="bilgi-govde">
                    {kunye ? <p className="bilgi__kunye">{kunye}</p> : null}
                    {notKutusu}
                    <div className="bilgi__eylem">{tamami}</div>
                </div>
            )}
        </section>
    );
}
