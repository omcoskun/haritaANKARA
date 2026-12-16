import React, { useEffect, useRef, useState } from 'react';
import Ikon from './Ikon';

/*
 * The list of layers, as the first Harita Ankara had it: three groups, one box per sheet, now
 * with a small picture of every sheet. A ticked row opens a strength slider and a button that
 * brings the sheet into view.
 *
 * On a phone the list is a sheet over the bottom of the map: drag its top down to put it away,
 * up to give it the whole height (the grip does the same with a tap or the keyboard).
 *
 *   gruplar  [{ id, ad, not?, satirlar: [{ id, yil, ad, secili, opak, index }] }]
 *   onDegistir(id)        tick or untick a sheet
 *   onOpak(index, value)  strength of the year the sheet belongs to (0-100)
 *   onGit(id)             bring the sheet into view
 */

const GRUP_IKONU = { map: 'harita', plan: 'plan', aerialPhoto: 'hava' };

// Where the build put the small pictures (scripts/build-thumbnails.mjs): thumbs/<id>.webp.
const kok = () => {
    const env = typeof import.meta !== 'undefined' && import.meta.env ? import.meta.env.BASE_URL : './';
    const value = env || './';
    return value.endsWith('/') ? value : `${value}/`;
};
export const kucukResimAdresi = id => `${kok()}thumbs/${id}.webp`;

// The drag: past this far down (or flung down) the sheet goes away; this far up it grows.
export const KAPAT_ESIGI = 96;
export const BUYUT_ESIGI = 40;
const FIRLATMA = 0.55; // px per ms

/*
 * Where a drag ends, from how far it went (dy, down is positive) and how fast it was moving at
 * the end (vy, px/ms): 'kapat', 'kucult' (back from the whole height), 'buyut' or 'kal'.
 */
export function suruklemeSonu(dy, vy, tam) {
    const asagi = dy > KAPAT_ESIGI || (vy > FIRLATMA && dy > 12);
    if (asagi) return tam && dy < KAPAT_ESIGI * 2.5 && vy < FIRLATMA * 2 ? 'kucult' : 'kapat';
    if (tam && dy > BUYUT_ESIGI) return 'kucult';
    if (!tam && (dy < -BUYUT_ESIGI || (vy < -FIRLATMA && dy < -12))) return 'buyut';
    return 'kal';
}

const telefonda = () => typeof window !== 'undefined' && window.matchMedia && window.matchMedia('(max-width: 767px)').matches;
const azHareket = () => typeof window !== 'undefined' && window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

export default function Katmanlar({ acik, gruplar, onDegistir, onOpak, onGit, onHepsiniKapat, onKapat }) {
    // Groups opened or closed by hand; until then, the groups with a ticked sheet are open
    // (or the first group when nothing is ticked). Forgotten every time the list closes.
    const [elle, setElle] = useState(null);
    const [tam, setTam] = useState(false);
    const panel = useRef(null);
    const surukleme = useRef(null);
    const tiklamayiYut = useRef(false);

    useEffect(() => {
        if (acik) return;
        setElle(null);
        setTam(false);
        if (panel.current) {
            panel.current.classList.remove('kpanel--cikis', 'kpanel--suruk');
            panel.current.style.transform = '';
        }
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

    // The sheet slides out of sight first, then closes.
    const kaydirarakKapat = () => {
        const node = panel.current;
        if (!node || azHareket()) {
            onKapat();
            return;
        }
        node.classList.add('kpanel--cikis');
        window.setTimeout(onKapat, 220);
    };

    const basla = event => {
        if ((event.button && event.button > 0) || !telefonda() || !panel.current) return;
        if (event.target.closest('button:not(.kpanel__tutamac), input, a')) return;
        tiklamayiYut.current = false;
        const simdi = event.timeStamp || performance.now();
        surukleme.current = { id: event.pointerId, y0: event.clientY, dy: 0, vy: 0, sonY: event.clientY, sonT: simdi, tutuldu: false };
    };

    const tasi = event => {
        const s = surukleme.current;
        if (!s || s.id !== event.pointerId) return;
        const simdi = event.timeStamp || performance.now();
        const gecen = Math.max(1, simdi - s.sonT);
        s.vy = 0.8 * ((event.clientY - s.sonY) / gecen) + 0.2 * s.vy;
        s.sonY = event.clientY;
        s.sonT = simdi;
        s.dy = event.clientY - s.y0;
        // A tap stays a tap (the grip's click); the sheet is held only once the finger moves.
        if (!s.tutuldu) {
            if (Math.abs(s.dy) < 5) return;
            s.tutuldu = true;
            if (event.currentTarget.setPointerCapture) event.currentTarget.setPointerCapture(event.pointerId);
            panel.current.classList.add('kpanel--suruk');
        }
        // Down follows the finger; up gives a little and holds (rubber band).
        const kayma = s.dy >= 0 ? s.dy : -Math.min(48, Math.sqrt(-s.dy) * 4);
        panel.current.style.transform = `translateY(${kayma}px)`;
    };

    const birak = event => {
        const s = surukleme.current;
        if (!s || s.id !== event.pointerId) return;
        surukleme.current = null;
        if (!s.tutuldu) return;
        const node = panel.current;
        node.classList.remove('kpanel--suruk');
        if (Math.abs(s.dy) > 6) tiklamayiYut.current = true;
        const sonuc = event.type === 'pointercancel' ? 'kal' : suruklemeSonu(s.dy, s.vy, tam);
        if (sonuc === 'kapat') {
            kaydirarakKapat();
            return;
        }
        node.style.transform = '';
        if (sonuc === 'buyut') setTam(true);
        if (sonuc === 'kucult') setTam(false);
    };

    const tutamac = () => {
        if (tiklamayiYut.current) {
            tiklamayiYut.current = false;
            return;
        }
        setTam(!tam);
    };

    const surukle = { onPointerDown: basla, onPointerMove: tasi, onPointerUp: birak, onPointerCancel: birak };

    return (
        <aside
            className={tam ? 'tumu kpanel kpanel--tam' : 'tumu kpanel'}
            id="tumu"
            hidden={!acik}
            aria-labelledby="tumu-baslik"
            ref={panel}
        >
            <div className="kpanel__tepe" {...surukle}>
                <button
                    type="button"
                    className="kpanel__tutamac"
                    aria-label={tam ? 'Listeyi küçült' : 'Listeyi büyüt'}
                    aria-expanded={tam ? 'true' : 'false'}
                    onClick={tutamac}
                />
                <header className="tumu__ust">
                    <div className="tumu__baslik-blok">
                        <h2 className="tumu__baslik" id="tumu-baslik">Katmanlar</h2>
                        <p className="kpanel__giris">Açmak istediğiniz görüntüyü işaretleyin; birkaçı üst üste açılabilir.</p>
                    </div>
                    <span className="tumu__sayi" id="tumu-sayi" aria-live="polite">{toplam ? `${toplam} açık` : ''}</span>
                    <button type="button" className="dugme-ikon kpanel__kapat-x" aria-label="Kapat" onClick={onKapat}>
                        <Ikon ad="kapat" />
                    </button>
                </header>
            </div>
            <div className="kpanel__liste" id="tumu-liste">
                {gruplar.map(grup => {
                    const grupAcik = aciklar.has(grup.id);
                    const sayi = seciliSayi(grup);
                    return (
                        <section className={grupAcik ? 'kgrup kgrup--acik' : 'kgrup'} key={grup.id}>
                            <h3 className="kgrup__baslik">
                                <button
                                    type="button"
                                    className="kgrup__dugme"
                                    aria-expanded={grupAcik ? 'true' : 'false'}
                                    aria-controls={`kgrup-${grup.id}`}
                                    onClick={() => cevir(grup.id)}
                                >
                                    <span className="kgrup__simge" aria-hidden="true">
                                        <Ikon ad={GRUP_IKONU[grup.id] || 'katman'} />
                                    </span>
                                    <span className="kgrup__yazi">
                                        <span className="kgrup__ad">{grup.ad}</span>
                                        <span className="kgrup__sayi">{grup.satirlar.length} görüntü</span>
                                    </span>
                                    {sayi ? <span className="kgrup__secili">{sayi} açık</span> : null}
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
                        <Ikon ad="kapat" />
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
    const [resimYok, setResimYok] = useState(false);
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
                <span className={resimYok ? 'ksatir__resim ksatir__resim--yok' : 'ksatir__resim'} aria-hidden="true">
                    {resimYok ? null : (
                        <img src={kucukResimAdresi(id)} alt="" loading="lazy" decoding="async" onError={() => setResimYok(true)} />
                    )}
                </span>
                <span className="ksatir__metin">
                    {yil ? <span className="ksatir__yil">{yil}</span> : null}
                    <span className="ksatir__ad">{ad}</span>
                </span>
            </label>
            {secili ? (
                <div className="ksatir__ayar">
                    <Ikon ad="saydam" className="ksatir__simge" />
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
