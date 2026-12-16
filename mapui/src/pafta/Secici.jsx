import React from 'react';
import Ikon from './Ikon';
import Satir from './Satir';

export default function Secici({ acik, baslik, satirlar, onSec, onKapat, onTumu }) {
    return (
        <section className="kart kart--secici" id="secici" hidden={!acik} aria-labelledby="secici-baslik">
            <header className="kart__ust">
                <h2 className="kart__baslik" id="secici-baslik">{baslik}</h2>
                <button type="button" className="dugme-ikon" aria-label="Kapat" onClick={onKapat}>
                    <Ikon ad="kapat" />
                </button>
            </header>
            <ul className="liste" id="secici-liste">
                {satirlar.map(row => (
                    <Satir key={row.id} {...row} onSec={onSec} />
                ))}
            </ul>
            <button type="button" className="kart__alt-bag" id="secici-tumu" onClick={onTumu}>Tüm katmanlar</button>
        </section>
    );
}
