import React, { useEffect, useRef, useState } from 'react';
import Ikon from './Ikon';
import Onizleme from './Onizleme';
import { AYARLAR } from './ayarlar';
import { layerById } from './katalog';
import './katmanlar.css';

/*
 * The list of layers (r6): the three kinds as tabs (Haritalar · Planlar · Hava fotoğrafları),
 * one kind in sight at a time. Every row is one line: the box, the date (the largest word of the
 * row) and the sheet's own name when it has one; no pictures (AYARLAR.katmanResimleri). A ticked row
 * opens a strength slider under it. A kiremit dot on a tab says that kind has an image open.
 *
 * On a phone the list is a sheet over the bottom of the map, 70% of its height: drag its top
 * down to put it away, up to give it the whole height (the grip does the same with a tap or the
 * keyboard).
 *
 *   gruplar  [{ id, ad, not?, satirlar: [{ id, yil, yilSesli, ad, tur, tarihsiz, secili, opak,
 *              index, etkin, digerTaraf }] }]
 *   baslik   { taraf, alt }: the side being edited while comparing, and the limit of years
 *            ('' until it is reached), printed by "Hepsini kapat"
 *   onDegistir(id)     tick or untick a sheet
 *   onOpak(id, value)  strength of that one image (10-100)
 *   onHepsiniKapat()   untick them all
 *
 * The tab on opening is the kind of the topmost open image (Haritalar when nothing is open); a
 * tab chosen by hand is forgotten when the list closes. Every time the list opens, the topmost
 * open image's row and its slider are scrolled into the middle of the list (the list alone
 * scrolls, once per opening); another tab starts at the top.
 */

// Where the build put the small pictures (scripts/build-thumbnails.mjs): thumbs/<id>.webp. The
// rows themselves load them through Onizleme.jsx, once per visit and only when seen.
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

// Scroll the list so the row and its slider sit in its middle; nothing else moves.
export function satiriOrtala(liste, satir) {
    if (!liste || !satir) return;
    const ust = satir.getBoundingClientRect().top - liste.getBoundingClientRect().top + liste.scrollTop;
    const hedef = ust + satir.offsetHeight / 2 - liste.clientHeight / 2;
    liste.scrollTop = Math.max(0, Math.round(hedef));
}

// The tab the list opens on: the kind of the topmost open image, otherwise the first kind.
export function acilisSekmesi(gruplar) {
    const etkin = gruplar.find(grup => grup.satirlar.some(satir => satir.etkin));
    if (etkin) return etkin.id;
    return gruplar.length ? gruplar[0].id : null;
}

// The tab an arrow key, Home or End goes to from `index` (the arrows go round; null: no move).
export function sekmeHedefi(key, index, count) {
    if (!count) return null;
    if (key === 'ArrowLeft') return (index - 1 + count) % count;
    if (key === 'ArrowRight') return (index + 1) % count;
    if (key === 'Home') return 0;
    if (key === 'End') return count - 1;
    return null;
}

// Rows whose date differs from the row above start a new block (a thin line over them); the
// five photographs of 1939 read as one.
export const tarihBasi = (satirlar, sira) => sira > 0 && satirlar[sira - 1].yil !== satirlar[sira].yil;

const BOS_BASLIK = { taraf: '', alt: '' };

export default function Katmanlar({ acik, gruplar, baslik = BOS_BASLIK, onDegistir, onOpak, onHepsiniKapat, onKapat }) {
    // The tab chosen on opening or by hand; null until then. Forgotten every time the list closes.
    const [sekme, setSekme] = useState(null);
    const [tam, setTam] = useState(false);
    const panel = useRef(null);
    const surukleme = useRef(null);
    const tiklamayiYut = useRef(false);
    const liste = useRef(null);
    const sekmeler = useRef(null);

    const acilis = acilisSekmesi(gruplar);
    const secili = gruplar.some(grup => grup.id === sekme) ? sekme : acilis;

    // Once per opening: the tab of the active row, and that row in the middle of the list. The
    // tab stays put while the list is open, whatever is ticked on it or on the year strip.
    useEffect(() => {
        if (!acik) return;
        setSekme(acilis);
        if (liste.current) satiriOrtala(liste.current, liste.current.querySelector('.ksatir--etkin'));
    }, [acik]);

    useEffect(() => {
        if (acik) return;
        setSekme(null);
        setTam(false);
        if (panel.current) {
            panel.current.classList.remove('kpanel--cikis', 'kpanel--suruk');
            panel.current.style.transform = '';
        }
    }, [acik]);

    const seciliSayi = grup => grup.satirlar.filter(satir => satir.secili).length;
    const toplam = gruplar.reduce((sum, grup) => sum + seciliSayi(grup), 0);

    const sekmeyeGec = id => {
        if (id === secili) return;
        setSekme(id);
        if (liste.current) liste.current.scrollTop = 0;
    };

    const sekmeTusu = event => {
        const index = gruplar.findIndex(grup => grup.id === secili);
        const hedef = sekmeHedefi(event.key, index, gruplar.length);
        if (hedef === null) return;
        event.preventDefault();
        sekmeyeGec(gruplar[hedef].id);
        const dugme = sekmeler.current && sekmeler.current.querySelector(`#ksekme-${gruplar[hedef].id}`);
        if (dugme) dugme.focus();
    };

    // The bar goes with the images; the keyboard lands on the tab in sight.
    const hepsiniKapat = () => {
        onHepsiniKapat();
        const dugme = sekmeler.current && sekmeler.current.querySelector('[aria-selected="true"]');
        if (dugme) dugme.focus();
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
                    <h2 className="tumu__baslik" id="tumu-baslik">
                        Katmanlar
                        {baslik.taraf ? (
                            <span className="kpanel__taraf">
                                {/* The spaces are read, not drawn: the dot keeps its own 8/6 px. */}
                                <span className="kpanel__ayrim">
                                    <span className="gizli-baslik"> </span>·<span className="gizli-baslik"> </span>
                                </span>
                                {baslik.taraf}
                            </span>
                        ) : null}
                    </h2>
                    <span className="tumu__sayi gizli-baslik" id="tumu-sayi" aria-live="polite">{toplam ? `${toplam} açık` : ''}</span>
                    <button type="button" className="dugme-ikon kpanel__kapat-x" aria-label="Katmanları kapat" onClick={onKapat}>
                        <Ikon ad="kapat" />
                    </button>
                </header>
            </div>
            <div className="ksekme" role="tablist" aria-label="Görüntü türü" ref={sekmeler}>
                {gruplar.map(grup => {
                    const bu = grup.id === secili;
                    const acikVar = seciliSayi(grup) > 0;
                    return (
                        <button
                            type="button"
                            className="ksekme__dugme"
                            role="tab"
                            id={`ksekme-${grup.id}`}
                            key={grup.id}
                            aria-selected={bu ? 'true' : 'false'}
                            aria-controls={`kgrup-${grup.id}`}
                            tabIndex={bu ? 0 : -1}
                            onClick={() => sekmeyeGec(grup.id)}
                            onKeyDown={sekmeTusu}
                        >
                            <span className="ksekme__ad" data-ad={grup.ad}>{grup.ad}</span>
                            {acikVar ? <span className="ksekme__nokta" aria-hidden="true" /> : null}
                            {acikVar ? <span className="gizli-baslik">, açık görüntü var</span> : null}
                        </button>
                    );
                })}
            </div>
            <div className="kpanel__liste" id="tumu-liste" ref={liste}>
                {gruplar.map(grup => (
                    <section
                        className="kgrup"
                        id={`kgrup-${grup.id}`}
                        key={grup.id}
                        role="tabpanel"
                        aria-labelledby={`ksekme-${grup.id}`}
                        hidden={grup.id !== secili}
                    >
                        {grup.not ? <p className="kgrup__not">{grup.not}</p> : null}
                        <ul className="kgrup__liste">
                            {grup.satirlar.map((satir, sira) => (
                                <KatmanSatiri
                                    key={satir.id}
                                    {...satir}
                                    tarihBasi={tarihBasi(grup.satirlar, sira)}
                                    onDegistir={onDegistir}
                                    onOpak={onOpak}
                                />
                            ))}
                        </ul>
                    </section>
                ))}
            </div>
            {toplam >= 2 ? (
                <footer className="kpanel__alt">
                    <button type="button" className="kpanel__kapat" id="hepsini-kapat" onClick={hepsiniKapat}>
                        Hepsini kapat
                    </button>
                    {baslik.alt ? <p className="kpanel__sinir">{baslik.alt}</p> : null}
                </footer>
            ) : null}
        </aside>
    );
}

/*
 * One sheet: the box, the date, the name (only a name of its own; a row without one says its
 * kind to a screen reader: "1960 harita"), what the other side shows while comparing, and, only with
 * AYARLAR.katmanResimleri, the small picture at the right end. The whole row is the box's label. Ticked, a strength slider
 * follows under it.
 */
export function KatmanSatiri({
    id, yil, yilSesli = yil, ad, tur = '', tarihsiz = false, secili, opak, etkin, digerTaraf, tarihBasi: basi = false,
    resim = AYARLAR.katmanResimleri, onDegistir, onOpak
}) {
    const kutu = `k-${id}`;
    const adi = [yilSesli, ad || tur].filter(Boolean).join(' ');
    const sinif = ['ksatir', secili && 'ksatir--acik', etkin && 'ksatir--etkin', basi && 'ksatir--tarih-basi']
        .filter(Boolean)
        .join(' ');
    const okunur = yilSesli && yilSesli !== yil;
    return (
        <li className={sinif} data-id={id}>
            <input
                type="checkbox"
                className="ksatir__girdi"
                id={kutu}
                checked={secili}
                onChange={() => onDegistir(id)}
            />
            <label className={resim ? 'ksatir__ana ksatir__ana--resimli' : 'ksatir__ana'} htmlFor={kutu}>
                <span className="ksatir__kutu" aria-hidden="true">
                    <Ikon ad="tik" />
                </span>
                {yil ? <span className="ksatir__yil" aria-hidden={okunur ? 'true' : undefined}>{yil}</span> : null}
                {okunur ? <span className="gizli-baslik">{yilSesli}</span> : null}
                <span className="ksatir__metin">
                    {ad ? <span className="ksatir__ad">{ad}</span> : <span className="gizli-baslik">{` ${tur}`}</span>}
                    {tarihsiz ? <span className="ksatir__tarihsiz">tarihsiz</span> : null}
                    {digerTaraf ? <span className="ksatir__diger-taraf">{digerTaraf}</span> : null}
                </span>
                {resim ? <Onizleme layer={layerById(id)} className="ksatir__resim" /> : null}
            </label>
            {secili ? (
                <div className="ksatir__ayar">
                    <span className="ksatir__ayar-ad" aria-hidden="true">Görünürlük</span>
                    <input
                        type="range"
                        className="kaydir ksatir__opak"
                        min="10"
                        max="100"
                        step="5"
                        value={opak}
                        style={{ '--oran': (opak - 10) / 90 }}
                        aria-label={`${adi} görünürlüğü`}
                        aria-valuetext={`Yüzde ${opak}`}
                        onChange={event => onOpak(id, Number(event.target.value))}
                    />
                    <span className="ksatir__deger" aria-hidden="true">%{opak}</span>
                </div>
            ) : null}
        </li>
    );
}
