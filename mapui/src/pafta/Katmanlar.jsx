import React, { useEffect, useState } from 'react';
import Ikon from './Ikon';

/*
 * The list of layers, as the first Harita Ankara had it: three groups, one box per sheet. A ticked
 * row opens a strength slider and a button that brings the sheet into view.
 *
 *   gruplar  [{ id, ad, not?, satirlar: [{ id, yil, ad, secili, opak, index }] }]
 *   onDegistir(id)        tick or untick a sheet
 *   onOpak(index, value)  strength of the year the sheet belongs to (0-100)
 *   onGit(id)             bring the sheet into view
 */
export default function Katmanlar({ acik, gruplar, onDegistir, onOpak, onGit, onHepsiniKapat, onKapat }) {
    // Groups opened or closed by hand; until then, the groups with a ticked sheet are open
    // (or the first group when nothing is ticked). Forgotten every time the list closes.
    const [elle, setElle] = useState(null);
    useEffect(() => {
        if (!acik) setElle(null);
    }, [acik]);

    const seciliSayi = grup => grup.satirlar.filter(satir => satir.secili).length;
    const toplam = gruplar.reduce((sum, grup) => sum + seciliSayi(grup), 0);
    const kendiliginden = new Set(gruplar.filter(grup => seciliSayi(grup) > 0).map(grup => grup.id));
    if (!kendiliginden.size && gruplar.length) kendiliginden.add(gruplar[0].id);
    const aciklar = elle || kendiliginden;

    const cevir = id => {
        const next = new Set(aciklar);
        if (next.has(id)) next.delete(id);
        else next.add(id);
        setElle(next);
    };

    return (
        <aside className="tumu kpanel" id="tumu" hidden={!acik} aria-labelledby="tumu-baslik">
            <header className="tumu__ust">
                <h2 className="tumu__baslik" id="tumu-baslik">Katmanlar</h2>
                <span className="tumu__sayi" id="tumu-sayi" aria-live="polite">{toplam ? `${toplam} açık` : ''}</span>
                <button type="button" className="dugme-ikon" aria-label="Kapat" onClick={onKapat}>
                    <Ikon ad="kapat" />
                </button>
            </header>
            <p className="kpanel__giris">Açmak istediğiniz görüntüyü işaretleyin; birkaçı üst üste açılabilir.</p>
            <div className="kpanel__liste" id="tumu-liste">
                {gruplar.map(grup => {
                    const grupAcik = aciklar.has(grup.id);
                    const sayi = seciliSayi(grup);
                    return (
                        <section className="kgrup" key={grup.id}>
                            <h3 className="kgrup__baslik">
                                <button
                                    type="button"
                                    className="kgrup__dugme"
                                    aria-expanded={grupAcik ? 'true' : 'false'}
                                    aria-controls={`kgrup-${grup.id}`}
                                    onClick={() => cevir(grup.id)}
                                >
                                    <span className="kgrup__ad">{grup.ad}</span>
                                    {sayi ? <span className="kgrup__secili">{sayi} açık</span> : null}
                                    <span className="kgrup__sayi">{grup.satirlar.length}</span>
                                    <Ikon ad="asagi" className="kgrup__ok" />
                                </button>
                            </h3>
                            <div className="kgrup__icerik" id={`kgrup-${grup.id}`} hidden={!grupAcik}>
                                {grup.not ? <p className="kgrup__not">{grup.not}</p> : null}
                                <ul className="kgrup__liste">
                                    {grup.satirlar.map(satir => (
                                        <KatmanSatiri key={satir.id} {...satir} onDegistir={onDegistir} onOpak={onOpak} onGit={onGit} />
                                    ))}
                                </ul>
                            </div>
                        </section>
                    );
                })}
            </div>
            {toplam ? (
                <footer className="kpanel__alt">
                    <button type="button" className="kpanel__kapat" id="hepsini-kapat" onClick={onHepsiniKapat}>
                        Hepsini kapat
                    </button>
                </footer>
            ) : null}
        </aside>
    );
}

export function KatmanSatiri({ id, yil, ad, secili, opak, index, onDegistir, onOpak, onGit }) {
    const kutu = `k-${id}`;
    const adi = yil ? `${yil} ${ad}` : ad;
    return (
        <li className={secili ? 'ksatir ksatir--acik' : 'ksatir'} data-id={id}>
            <input
                type="checkbox"
                className="ksatir__girdi"
                id={kutu}
                checked={secili}
                onChange={() => onDegistir(id)}
            />
            <label className="ksatir__ana" htmlFor={kutu}>
                <span className="ksatir__kutu" aria-hidden="true">
                    <Ikon ad="tik" />
                </span>
                {yil ? <span className="ksatir__yil">{yil}</span> : null}
                <span className="ksatir__ad">{ad}</span>
            </label>
            {secili ? (
                <div className="ksatir__ayar">
                    <input
                        type="range"
                        className="kaydir ksatir__opak"
                        min="10"
                        max="100"
                        step="5"
                        value={opak}
                        style={{ '--oran': `${((opak - 10) / 90) * 100}%` }}
                        aria-label={`${adi} görünürlüğü`}
                        aria-valuetext={`%${opak}`}
                        onChange={event => onOpak(index, Number(event.target.value))}
                    />
                    <span className="ksatir__deger" aria-hidden="true">%{opak}</span>
                    <button
                        type="button"
                        className="ksatir__git"
                        aria-label={`${adi}: görüntüye git`}
                        title="Görüntüye git"
                        onClick={() => onGit(id)}
                    >
                        <Ikon ad="cerceve" />
                    </button>
                </div>
            ) : null}
        </li>
    );
}
