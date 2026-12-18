import React from 'react';
import './NoktaSorgu.css';
import Ikon from './Ikon';
import Onizleme from './Onizleme';
import DurakAdi from './DurakAdi';
import { ekYazisi, sesliAd } from './romen';
import { sheetName, sheetSub } from './katalog';
import { YAKLASIK, filtreMetni, sayiMetni } from './NoktaSorgu';

/*
 * "Bu noktadaki görüntüler" (design E.4, E.9, E.10): a non-modal dialog that lists the sheets
 * whose rectangle holds the point asked about, years from old to new, each sheet on its own row.
 * A row puts that sheet on the edited side of the map; the parent closes the panel and keeps the
 * point and its filter. The heading takes the focus when the panel opens.
 *   acik       the panel is the open surface
 *   gruplar    noktaGruplari(...): [{ index, stop, layers }]
 *   secili     ids of the images open on the map (a row says so)
 *   onSec(id)  a row was chosen
 *   onKapat    × : closes the panel only
 *   onKaldir   "Filtreyi kaldır": takes the point and its filter away
 */
export function NoktaSonuclari({ acik, gruplar, secili = [], onSec, onKapat, onKaldir }) {
    const sayi = sayiMetni(gruplar);
    const acikIdler = new Set(secili);
    return (
        <section
            className={gruplar.length ? 'nokta' : 'nokta nokta--bos'}
            id="nokta"
            role="dialog"
            aria-modal="false"
            aria-labelledby="nokta-baslik"
            hidden={!acik}
        >
            <div className="nokta__bas">
                <div className="nokta__basliklar">
                    <h2 className="nokta__baslik" id="nokta-baslik" tabIndex="-1">Bu noktadaki görüntüler</h2>
                    {sayi ? <p className="nokta__sayi" id="nokta-sayi">{sayi}</p> : null}
                    {sayi ? null : (
                        <p className="nokta__bos">
                            <span>Bu noktada görüntü bulunamadı.</span>
                            <span>Başka bir noktayı deneyin.</span>
                        </p>
                    )}
                    <p className="nokta__not">{YAKLASIK}</p>
                </div>
                <button type="button" className="dugme-ikon nokta__kapat" id="nokta-kapat" aria-label="Sonuçları kapat" onClick={onKapat}>
                    <Ikon ad="kapat" />
                </button>
            </div>
            {gruplar.length ? (
                <div className="nokta__liste" id="nokta-liste">
                    {gruplar.map(({ index, stop, layers }) => (
                        <section className="nokta__grup" key={stop.key} aria-labelledby={`nokta-yil-${index}`}>
                            <h3 className="nokta__yil" id={`nokta-yil-${index}`} aria-label={ekYazisi(stop) ? sesliAd(stop) : undefined}>
                                <DurakAdi stop={stop} koyu />
                            </h3>
                            <ul className="nokta__satirlar">
                                {layers.map(layer => {
                                    const acikMi = acikIdler.has(layer.id);
                                    return (
                                        <li key={layer.id}>
                                            <button
                                                type="button"
                                                className={acikMi ? 'nsatir nsatir--acik' : 'nsatir'}
                                                data-id={layer.id}
                                                aria-current={acikMi ? 'true' : undefined}
                                                onClick={() => onSec(layer.id)}
                                            >
                                                <Onizleme layer={layer} className="nsatir__resim" />
                                                <span className="nsatir__metin">
                                                    <span className="nsatir__ad">{sheetName(layer)}</span>
                                                    {sheetSub(layer) ? <span className="nsatir__tur">{sheetSub(layer)}</span> : null}
                                                </span>
                                                {acikMi ? <Ikon ad="tik" className="nsatir__tik" /> : null}
                                                {acikMi ? <span className="gizli-baslik">, haritada açık</span> : null}
                                            </button>
                                        </li>
                                    );
                                })}
                            </ul>
                        </section>
                    ))}
                </div>
            ) : null}
            <button type="button" className="nokta__kaldir" id="nokta-kaldir" onClick={onKaldir}>Filtreyi kaldır</button>
        </section>
    );
}

/*
 * The small control under the plate while the ruler is filtered (E.6): its text opens the
 * results again, its × takes the filter away. Hidden while the results are open.
 */
export function NoktaFiltresi({ gorunur, gruplar, onAc, onKaldir }) {
    return (
        <div className="nokta-filtre" id="nokta-filtre" hidden={!gorunur}>
            <button
                type="button"
                className="nokta-filtre__ac"
                id="nokta-filtre-ac"
                aria-haspopup="dialog"
                aria-controls="nokta"
                onClick={onAc}
            >
                <span className="nokta-filtre__isaret" aria-hidden="true" />
                <span>{filtreMetni(gruplar)}</span>
            </button>
            <button
                type="button"
                className="nokta-filtre__kapat"
                id="nokta-filtre-kapat"
                aria-label="Nokta filtresini kaldır"
                onClick={onKaldir}
            >
                <Ikon ad="kapat" />
            </button>
        </div>
    );
}
