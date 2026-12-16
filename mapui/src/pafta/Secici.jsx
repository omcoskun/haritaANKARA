import React from 'react';
import Ikon from './Ikon';
import Onizleme from './Onizleme';
import { layerById } from './katalog';

/*
 * The image picker of one year (tasarim.md B): a small card above the ruler on a computer, a
 * short panel at the bottom of the map on a phone; the band stays in sight under both. It is a
 * non-modal dialog: the map behind it keeps working, Escape or a press on the map closes it.
 *
 *   acik       open
 *   bilgi      gorunum.seciciBilgisi(state): header, counter, rows (null: nothing to pick)
 *   telefon    the phone panel instead of the card
 *   yatay      a phone held sideways: the smaller card
 *   sol        the card's left edge in stage pixels (computer), already kept inside the stage
 *   onSatir(id)   the row: show this image of the year, camera untouched
 *   onGoster(id)  "Göster": show it and bring it into view
 *   onTumu()      "Tümünü göster": every image of a year whose images go together
 *   onKiyas(id)   "Karşılaştır": open it on the other side of the divider
 *   onBugun()     "Bugün’e dön": the right side back to today
 *   onKapat()
 */

// "2 görüntüden 1’i açık": the open count stands out.
function Sayac({ metin }) {
    const parca = /^(.* görüntüden )(\S+)( açık)$/.exec(metin);
    if (!parca) return metin;
    return (
        <>
            {parca[1]}
            <strong>{parca[2]}</strong>
            {parca[3]}
        </>
    );
}

// Up and down, Home and End walk the rows' main buttons.
export function satirTusu(key, simdiki, sayi) {
    if (!sayi) return null;
    if (key === 'ArrowDown') return Math.min(sayi - 1, simdiki + 1);
    if (key === 'ArrowUp') return Math.max(0, simdiki - 1);
    if (key === 'Home') return 0;
    if (key === 'End') return sayi - 1;
    return null;
}

export default class Secici extends React.Component {
    constructor(props) {
        super(props);
        this.liste = React.createRef();
        this.tusaBasildi = this.tusaBasildi.bind(this);
    }

    tusaBasildi(event) {
        const list = this.liste.current;
        if (!list) return;
        const buttons = Array.from(list.querySelectorAll('.gsatir__ana'));
        const simdiki = buttons.indexOf(event.target);
        if (simdiki < 0) return;
        const next = satirTusu(event.key, simdiki, buttons.length);
        if (next === null) return;
        event.preventDefault();
        buttons[next].focus();
    }

    satir(satir) {
        const { onSatir, onGoster, onKiyas } = this.props;
        let sinif = 'gsatir';
        if (satir.secili) sinif += ' gsatir--acik';
        if (satir.disarida) sinif += ' gsatir--disarida';
        return (
            <li className={sinif} key={satir.id} data-id={satir.id}>
                <button
                    type="button"
                    className="gsatir__ana"
                    aria-pressed={satir.secili ? 'true' : 'false'}
                    onClick={() => onSatir(satir.id)}
                >
                    <Onizleme layer={layerById(satir.id)} className="gsatir__resim" />
                    <span className="gsatir__metin">
                        <span className="gsatir__ad">{satir.ad}</span>
                        <span className="gsatir__tur">{satir.tur}</span>
                    </span>
                    {satir.secili ? <Ikon ad="tik" className="gsatir__tik" /> : null}
                </button>
                {satir.disarida ? (
                    <button
                        type="button"
                        className="gsatir__goster"
                        aria-label={`${satir.ad}: göster`}
                        onClick={() => onGoster(satir.id)}
                    >
                        Göster
                    </button>
                ) : null}
                {satir.kiyas ? (
                    <button
                        type="button"
                        className={satir.kiyas.pasif ? 'gsatir__kiyas gsatir__kiyas--pasif' : 'gsatir__kiyas'}
                        aria-disabled={satir.kiyas.pasif ? 'true' : undefined}
                        aria-label={satir.kiyas.pasif ? `${satir.ad}: ${satir.kiyas.metin.toLowerCase()}` : `${satir.ad}: karşılaştır`}
                        onClick={satir.kiyas.pasif ? undefined : () => onKiyas(satir.id)}
                    >
                        {satir.kiyas.metin}
                    </button>
                ) : null}
            </li>
        );
    }

    render() {
        const { acik, bilgi, telefon, yatay, sol, onTumu, onBugun, onKapat } = this.props;
        const gorunur = Boolean(acik && bilgi);
        let sinif = 'secici';
        if (telefon) sinif += ' secici--telefon';
        else if (yatay) sinif += ' secici--yatay';
        const style = !telefon && Number.isFinite(sol) ? { left: `${Math.round(sol)}px` } : undefined;
        return (
            <section
                className={sinif}
                id="secici"
                role="dialog"
                aria-labelledby="secici-baslik"
                aria-describedby="secici-sayi"
                hidden={!gorunur}
                style={style}
            >
                {gorunur ? (
                    <>
                        <div className="secici__ust">
                            <div className="secici__ust-metin">
                                <h2 className="secici__baslik" id="secici-baslik">{bilgi.baslik}</h2>
                                <p className="secici__sayi" id="secici-sayi" aria-live="polite">
                                    <Sayac metin={bilgi.sayac} />
                                </p>
                            </div>
                            {bilgi.bugun ? (
                                <button type="button" className="secici__bugun" aria-label="Sağ tarafı bugüne döndür" onClick={onBugun}>
                                    Bugün’e dön
                                </button>
                            ) : null}
                            <button type="button" className="secici__kapat" aria-label="Görüntü seçiciyi kapat" onClick={onKapat}>
                                <Ikon ad="kapat" />
                            </button>
                        </div>
                        <ul className="secici__liste" ref={this.liste} onKeyDown={this.tusaBasildi}>
                            {bilgi.tumu ? (
                                <li className={bilgi.tumu.acik ? 'gsatir secici__tumu gsatir--acik' : 'gsatir secici__tumu'}>
                                    <button
                                        type="button"
                                        className="gsatir__ana"
                                        aria-pressed={bilgi.tumu.acik ? 'true' : 'false'}
                                        onClick={onTumu}
                                    >
                                        <span className="gsatir__simge" aria-hidden="true"><Ikon ad="katman" /></span>
                                        <span className="gsatir__metin">
                                            <span className="gsatir__ad">{bilgi.tumu.acik ? 'Tümü açık' : 'Tümünü göster'}</span>
                                        </span>
                                        {bilgi.tumu.acik ? <Ikon ad="tik" className="gsatir__tik" /> : null}
                                    </button>
                                </li>
                            ) : null}
                            {bilgi.satirlar.map(satir => this.satir(satir))}
                        </ul>
                    </>
                ) : null}
            </section>
        );
    }
}
