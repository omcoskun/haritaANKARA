import React from 'react';
import Ikon from './Ikon';

/*
 * "Görünürlük": how strongly what is on the map covers today.
 *
 * One selection: its slider between "Bugün" and its year. Several years on top of each other:
 * one row each, the top one first. `katmanlar` comes from katmanlarBilgisi (gorunum.js).
 *   onDeger(value, index)   index: the stop of the row (left out with a single selection)
 *   onKaldir(index, row)    row: its place in the card, so the focus can stay near it
 */
export default function OpakKart({
    acik, deger, yil, katmanlar = [], doldu = false, onDeger, onKaldir, onEkle, onYalnizUst, onKapat
}) {
    const coklu = katmanlar.length > 1;
    return (
        <section className="kart kart--opak" id="opak-kart" hidden={!acik} aria-labelledby="opak-baslik">
            <header className="kart__ust">
                <h2 className="kart__baslik" id="opak-baslik">Görünürlük</h2>
                {coklu ? null : <output className="kart__deger" id="opak-deger-2" htmlFor="opak-girdi-2">{`%${deger}`}</output>}
                <button type="button" className="dugme-ikon" aria-label="Kapat" onClick={onKapat}>
                    <Ikon ad="kapat" />
                </button>
            </header>
            {coklu ? (
                <ul className="katmanlar" id="opak-katmanlar">
                    {katmanlar.map((katman, sira) => (
                        <li key={katman.index} className="katman">
                            <span className="katman__ad" aria-hidden="true">{`${katman.yil} · ${katman.ad}`}</span>
                            <span className="katman__deger" aria-hidden="true">{`%${katman.opacity}`}</span>
                            <Kaydirici
                                deger={katman.opacity}
                                aria-label={`${katman.etiket}, görünürlük`}
                                onDeger={value => onDeger(value, katman.index)}
                            />
                            <button
                                type="button"
                                className="dugme-ikon katman__kaldir"
                                aria-label={`${katman.etiket}, kaldır`}
                                title="Kaldır"
                                onClick={() => onKaldir(katman.index, sira)}
                            >
                                <Ikon ad="kapat" />
                            </button>
                        </li>
                    ))}
                </ul>
            ) : (
                <div className="opak opak--genis">
                    <span className="opak__uc" aria-hidden="true">Bugün</span>
                    <Kaydirici id="opak-girdi-2" deger={deger} aria-labelledby="opak-baslik" onDeger={value => onDeger(value)} />
                    <span className="opak__uc" aria-hidden="true" id="opak-uc-2">{yil}</span>
                </div>
            )}
            <footer className="opak__alt">
                {doldu ? <p className="opak__dolu">En fazla 3 yıl</p> : (
                    <button type="button" className="opak__ekle" id="opak-ekle" onClick={onEkle}>
                        <Ikon ad="arti" />
                        <span>Başka yıl ekle</span>
                    </button>
                )}
                {coklu ? (
                    <button type="button" className="opak__yalniz" id="opak-yalniz" onClick={onYalnizUst}>
                        Yalnız üsttekini göster
                    </button>
                ) : null}
            </footer>
        </section>
    );
}

function Kaydirici({ deger, onDeger, ...rest }) {
    return (
        <input
            type="range"
            className="kaydir"
            min="10"
            max="100"
            step="5"
            value={deger}
            aria-valuetext={`Yüzde ${deger}`}
            style={{ '--oran': `${((deger - 10) / 90) * 100}%` }}
            onChange={event => onDeger(Number(event.target.value))}
            {...rest}
        />
    );
}
