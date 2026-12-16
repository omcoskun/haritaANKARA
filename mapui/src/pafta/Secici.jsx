import React from 'react';
import Ikon from './Ikon';
import Onizleme from './Onizleme';
import { layerById } from './katalog';
import './secici.css';

/*
 * The image picker of one year (r5, tasarim t2, t3 and the computer card). It lives in the band
 * and the band places it (pafta.css): on a phone it takes the place of the caption and tools over
 * the map (the map keeps its size, the ruler stays where it is); on a computer it is a card 14 px
 * above the band with a notch towards the caption. A non-modal dialog: the map behind it keeps working,
 * Escape or a press on the map closes it.
 *
 * Two forms, by the year (gorunum.seciciBilgisi):
 *   serit  a year shown together (1939): its pictures north to south. A picture takes the map to
 *          its sheet and leaves the others open; a closed picture (faded) is opened. "Ekranda"
 *          under the open ones that show. "Tümünü aç" only while one is closed. Opening and
 *          closing one by one stays in Katmanlar.
 *   kart   a year whose sheets take turns (1924, 1928): cards cut from the same place, the
 *          chosen one framed and underlined; a year of two offers "İki haritayı karşılaştır".
 *
 *   acik       open
 *   bilgi      gorunum.seciciBilgisi(state) (null: nothing to pick)
 *   telefon    the phone panel instead of the card
 *   yatay      a phone held sideways: the card, smaller
 *   sol        the card's left edge in stage pixels (computer); r5: kept for the props' sake, the
 *              card stands over the caption by CSS
 *   onSatir(id)   a card: show this image of the year alone, camera untouched
 *   onGoster(id)  bring an image into view (used by a picture when onResim is not given)
 *   onTumu()      "Tümünü aç": every image of a year whose images go together
 *   onKiyas(id)   "İki haritayı karşılaştır": open the other image on the other side
 *   onBugun()     "Bugün’e dön" (now in the divider's menu; kept for the props' sake)
 *   onKapat()
 * New in r5, all optional:
 *   onResim(id)   a picture of the strip: open it if closed and bring it into view, the others
 *                 stay open (denetim.resmeGit). Default: onGoster.
 *   onVurgu(id)   the pointer is over a picture (null: no longer): outline it on the map
 *                 (denetim.vurgula). Default: nothing.
 *   onOrtu(insets) how much of the map the open selector covers, { top, right, bottom, left } in
 *                 px from the map's edges, zeros when closed (denetim.seciciOrtusu): "Ekranda"
 *                 does not count it and a picture's sheet is framed above it. Default: nothing.
 */

// Left and right (and up and down), Home and End walk the pictures or the cards.
export function satirTusu(key, simdiki, sayi) {
    if (!sayi) return null;
    if (key === 'ArrowDown' || key === 'ArrowRight') return Math.min(sayi - 1, simdiki + 1);
    if (key === 'ArrowUp' || key === 'ArrowLeft') return Math.max(0, simdiki - 1);
    if (key === 'Home') return 0;
    if (key === 'End') return sayi - 1;
    return null;
}

// The cards of a year are cut from the same place (t3): the middle of what all its sheets cover,
// about 800 m across. A card's picture is its sheet's small picture (it spans the sheet's
// bounds), made larger and moved so that this place is in the middle of the card. Sheets that
// share no place keep the whole picture (null).
const KART_ALANI_KM = 0.8;
// No more than four times larger: the small pictures are about 500 px wide.
const YAKIN_EN = 4;
const KM_DERECE = 111.32;

export function kartKesimi(layers) {
    const sinirli = (layers || []).filter(layer => layer && Array.isArray(layer.bounds) && layer.bounds.length === 4);
    if (sinirli.length < 2 || sinirli.length !== (layers || []).length) return null;
    const w = Math.max(...sinirli.map(layer => layer.bounds[0]));
    const s = Math.max(...sinirli.map(layer => layer.bounds[1]));
    const e = Math.min(...sinirli.map(layer => layer.bounds[2]));
    const n = Math.min(...sinirli.map(layer => layer.bounds[3]));
    if (!(e > w && n > s)) return null;
    const lng = (w + e) / 2;
    const lat = (s + n) / 2;
    const kesim = {};
    sinirli.forEach(layer => {
        const [bw, bs, be, bn] = layer.bounds;
        const enKm = (be - bw) * Math.cos((lat * Math.PI) / 180) * KM_DERECE;
        const yakin = Math.max(1, Math.min(YAKIN_EN, enKm / KART_ALANI_KM));
        const yuvarla = value => Math.round(value * 1000) / 1000;
        kesim[layer.id] = {
            '--odak-x': yuvarla((lng - bw) / (be - bw)),
            '--odak-y': yuvarla((bn - lat) / (bn - bs)),
            '--yakin': yuvarla(yakin)
        };
    });
    return kesim;
}

const SIFIR = { top: 0, right: 0, bottom: 0, left: 0 };
const ayni = (a, b) => ['top', 'right', 'bottom', 'left'].every(key => a[key] === b[key]);

// What the open selector covers of the map: everything below its top edge.
export function seciciOrtusu(harita, kutu) {
    if (!harita || !kutu || !kutu.height) return SIFIR;
    const bottom = Math.max(0, Math.round(harita.bottom - kutu.top));
    return { ...SIFIR, bottom: Math.min(bottom, Math.round(harita.height)) };
}

export default class Secici extends React.Component {
    constructor(props) {
        super(props);
        this.kok = React.createRef();
        this.liste = React.createRef();
        this.ortu = SIFIR;
        this.vurgu = null;
        this.tusaBasildi = this.tusaBasildi.bind(this);
        this.olc = this.olc.bind(this);
    }

    componentDidMount() {
        window.addEventListener('resize', this.olc);
        this.olc();
    }

    componentDidUpdate(once) {
        const simdi = this.gorunur();
        const onceGorunur = Boolean(once.acik && once.bilgi);
        if (!simdi && onceGorunur) this.vurgula(null);
        this.olc();
    }

    componentWillUnmount() {
        window.removeEventListener('resize', this.olc);
        this.vurgula(null);
        this.bildir(SIFIR);
    }

    gorunur() {
        return Boolean(this.props.acik && this.props.bilgi);
    }

    // Where it stands is the band's business (pafta.css); what it covers goes to the controller.
    olc() {
        const kok = this.kok.current;
        if (!kok) return;
        if (!this.gorunur()) {
            this.bildir(SIFIR);
            return;
        }
        const belge = kok.ownerDocument || (typeof document !== 'undefined' ? document : null);
        const harita = belge && (belge.getElementById('harita') || belge.getElementById('sahne'));
        this.bildir(seciciOrtusu(harita && harita.getBoundingClientRect(), kok.getBoundingClientRect()));
    }

    bildir(ortu) {
        if (ayni(ortu, this.ortu)) return;
        this.ortu = ortu;
        if (this.props.onOrtu) this.props.onOrtu(ortu);
    }

    vurgula(id) {
        if (this.vurgu === id) return;
        this.vurgu = id;
        if (this.props.onVurgu) this.props.onVurgu(id);
    }

    tusaBasildi(event) {
        const list = this.liste.current;
        if (!list) return;
        const buttons = Array.from(list.querySelectorAll('.sresim__dugme, .skart'));
        const simdiki = buttons.indexOf(event.target);
        if (simdiki < 0) return;
        const next = satirTusu(event.key, simdiki, buttons.length);
        if (next === null) return;
        event.preventDefault();
        buttons[next].focus();
    }

    resmeGit(id) {
        const { onResim, onGoster } = this.props;
        if (onResim) onResim(id);
        else if (onGoster) onGoster(id);
    }

    // A card: the image alone; one out of sight is also brought into view.
    kartSec(satir) {
        const { onSatir, onResim } = this.props;
        onSatir(satir.id);
        if (satir.disarida && onResim) onResim(satir.id);
    }

    // Only a mouse outlines: a tap would leave the outline behind.
    uzerinde(id) {
        return {
            onPointerEnter: event => {
                if (!event || event.pointerType === 'mouse') this.vurgula(id);
            },
            onPointerLeave: () => this.vurgula(null),
            onFocus: () => this.vurgula(id),
            onBlur: () => this.vurgula(null)
        };
    }

    resim(satir) {
        let sinif = 'sresim';
        if (satir.kapali) sinif += ' sresim--kapali';
        if (satir.ekranda) sinif += ' sresim--ekranda';
        const durum = satir.kapali ? 'kapalı, açmak için dokunun' : satir.ekranda ? 'ekranda' : 'açık';
        return (
            <li className={sinif} key={satir.id} data-id={satir.id}>
                <button
                    type="button"
                    className="sresim__dugme"
                    aria-label={`${satir.ad}, ${durum}`}
                    onClick={() => this.resmeGit(satir.id)}
                    {...this.uzerinde(satir.id)}
                >
                    <Onizleme layer={layerById(satir.id)} className="sresim__resim" />
                    <span className="sresim__ad" aria-hidden="true">{satir.ad}</span>
                    {satir.ekranda ? <span className="sresim__ekranda" aria-hidden="true">Ekranda</span> : null}
                </button>
            </li>
        );
    }

    kart(satir, kesim) {
        const odak = kesim && kesim[satir.id];
        return (
            <li className={satir.secili ? 'skart-kap skart-kap--secili' : 'skart-kap'} key={satir.id} data-id={satir.id}>
                <button
                    type="button"
                    className={satir.secili ? 'skart skart--secili' : 'skart'}
                    aria-pressed={satir.secili ? 'true' : 'false'}
                    onClick={() => this.kartSec(satir)}
                    {...this.uzerinde(satir.id)}
                >
                    <Onizleme
                        layer={layerById(satir.id)}
                        className={odak ? 'skart__resim skart__resim--kesik' : 'skart__resim'}
                        style={odak || undefined}
                    />
                    <span className="skart__ad"><span className="skart__yazi">{satir.kart}</span></span>
                </button>
            </li>
        );
    }

    govde(bilgi) {
        const { onKiyas } = this.props;
        if (bilgi.tur === 'serit') {
            return (
                <ul className="secici__serit" id="secici-liste" ref={this.liste} onKeyDown={this.tusaBasildi}>
                    {bilgi.satirlar.map(satir => this.resim(satir))}
                </ul>
            );
        }
        const kesim = kartKesimi(bilgi.satirlar.map(satir => layerById(satir.id)));
        return (
            <div className="secici__kartlar">
                <ul className="secici__kart-sira" id="secici-liste" ref={this.liste} onKeyDown={this.tusaBasildi}>
                    {bilgi.satirlar.map(satir => this.kart(satir, kesim))}
                </ul>
                {bilgi.kiyas ? (
                    <button type="button" className="secici__kiyas" onClick={() => onKiyas(bilgi.kiyas.id)}>
                        <Ikon ad="kiyas" />
                        {bilgi.kiyas.metin}
                    </button>
                ) : null}
            </div>
        );
    }

    render() {
        const { bilgi, telefon, yatay, onTumu, onKapat } = this.props;
        const gorunur = this.gorunur();
        let sinif = 'secici';
        if (telefon) sinif += ' secici--telefon';
        else if (yatay) sinif += ' secici--yatay';
        if (gorunur) sinif += ` secici--${bilgi.tur || 'kart'}`;
        return (
            <section
                className={sinif}
                id="secici"
                role="dialog"
                aria-labelledby="secici-baslik"
                aria-describedby="secici-sayi"
                hidden={!gorunur}
                ref={this.kok}
                onAnimationEnd={this.olc}
            >
                {gorunur ? (
                    <>
                        <div className="secici__bas">
                            <h2 className="secici__baslik" id="secici-baslik">
                                {bilgi.baslikYil ? (
                                    <>
                                        {bilgi.baslikYil}
                                        {' '}
                                        <span className="secici__nokta">·</span>
                                        {' '}
                                        {bilgi.baslikAd}
                                    </>
                                ) : (bilgi.baslikAd || bilgi.baslik)}
                            </h2>
                            {bilgi.tumuAc ? (
                                <button type="button" className="secici__tumu" id="secici-tumu" onClick={onTumu}>
                                    Tümünü aç
                                </button>
                            ) : null}
                            <button type="button" className="secici__kapat" aria-label="Görüntü seçiciyi kapat" onClick={onKapat}>
                                <Ikon ad="kapat" />
                            </button>
                        </div>
                        <p className="secici__sayi" id="secici-sayi">{bilgi.sayac}</p>
                        {this.govde(bilgi)}
                    </>
                ) : null}
            </section>
        );
    }
}

Secici.defaultProps = {
    onResim: null,
    onVurgu: null,
    onOrtu: null,
    onGoster: null
};
