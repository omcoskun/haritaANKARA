import React from 'react';
import Ikon from './Ikon';

export const TUM_EN = [0, 100];

// The divider stays where there is something to compare: within the sheets (aralik, from-to in
// percent of the map), and never closer to the edge of the map than its knob needs.
export function sinirla(konum, genislik, aralik = TUM_EN) {
    const edge = genislik ? Math.min(50, Math.max(5, (30 / genislik) * 100)) : 5;
    const inMap = value => Math.min(100 - edge, Math.max(edge, value));
    return Math.min(inMap(aralik[1]), Math.max(inMap(aralik[0]), konum));
}

export function tusKonumu(key, shift, konum) {
    const step = shift ? 10 : 2;
    if (key === 'ArrowLeft' || key === 'ArrowDown') return konum - step;
    if (key === 'ArrowRight' || key === 'ArrowUp') return konum + step;
    if (key === 'Home') return 5;
    if (key === 'End') return 95;
    return null;
}

// A tag steps aside when it would not fit between the knob and the edge of the map, or [R2]
// when an open surface (ortu, a box in stage pixels) would cut into it. The tags sit at 34 %
// of the stage height and are 26 px tall (44 px to press, the box drawn smaller).
export function darKenarlar(konum, genislik, solEn, sagEn, ortu = null, yukseklik = 0) {
    const x = (konum / 100) * genislik;
    const top = yukseklik * 0.34 - 13;
    const cut = (from, to) => Boolean(ortu)
        && ortu.left < to + 8 && ortu.right > from - 8 && ortu.top < top + 26 + 8 && ortu.bottom > top - 8;
    return {
        sol: x - 30 - solEn < 8 || cut(x - 30 - solEn, x - 30),
        sag: genislik - x - 30 - sagEn < 8 || cut(x + 30, x + 30 + sagEn)
    };
}

// [R3] When a label does not fit beside the knob (C.8 step 4), both labels go together in one
// row above it, kept 8 px inside the stage. The row's press area is 44 px tall and stands 8 px
// above the knob's. Where the top controls (engeller: boxes in stage pixels) or an open surface
// (ortu) are in the way, the row goes 8 px below the knob instead (alta); where both places are
// taken it hides.
export function ustSira(konum, genislik, solEn, sagEn, ortu = null, yukseklik = 0, engeller = []) {
    const genis = darKenarlar(konum, genislik, solEn, sagEn);
    if (!genis.sol && !genis.sag) return { ustte: false, alta: false, kaydir: 0, gizli: false };
    const x = (konum / 100) * genislik;
    const en = solEn + 8 + sagEn;
    const sol = x - en / 2;
    const yeri = Math.max(8, Math.min(genislik - 8 - en, sol));
    const kaydir = Math.round(en > genislik - 16 ? 8 - sol : yeri - sol);
    const left = sol + kaydir;
    const kutular = [ortu, ...engeller].filter(Boolean);
    const bos = top => !kutular.some(kutu => kutu.left < left + en + 8 && kutu.right > left - 8
        && kutu.top < top + 44 + 8 && kutu.bottom > top - 8);
    const knob = yukseklik * 0.34;
    if (bos(knob - 22 - 8 - 44)) return { ustte: true, alta: false, kaydir, gizli: false };
    if (bos(knob + 22 + 8)) return { ustte: true, alta: true, kaydir, gizli: false };
    return { ustte: true, alta: false, kaydir, gizli: true };
}

// The labels when the page gives only the left year (older callers and tests).
const yalinBilgi = sol => ({
    sol: { kisa: sol || '', etiket: `Sol taraf, ${sol || ''}. Cetvel bu tarafı değiştiriyor.` },
    sag: { kisa: 'Bugün', etiket: 'Sağ taraf, Bugün. Bu tarafı değiştir.', bugun: true },
    taraf: 'sol',
    degerMetni: divider => `Geçmiş yüzde ${Math.round(divider)}, bugün yüzde ${100 - Math.round(divider)}`
});

/*
 * The compare divider. Its two labels are buttons: they say what each side shows and choose the
 * side the ruler changes (the active one is underlined in brick red). Pressing the active right
 * label of a historic right side offers "Bugün’e dön" just below it.
 */
export default class Ayrac extends React.Component {
    constructor(props) {
        super(props);
        this.state = { suruklenirken: false, solDar: false, sagDar: false, ustte: false, alta: false, kaydir: 0, duyuru: '' };
        this.surukleniyor = false;
        this.kok = React.createRef();
        this.solEtiket = React.createRef();
        this.sagEtiket = React.createRef();
        this.tutamak = React.createRef();
        this.onPointerDown = this.onPointerDown.bind(this);
        this.onPointerMove = this.onPointerMove.bind(this);
        this.onPointerUp = this.onPointerUp.bind(this);
        this.onPointerCancel = this.onPointerCancel.bind(this);
        this.onKeyDown = this.onKeyDown.bind(this);
        this.solaBasildi = this.etiketeBasildi.bind(this, 'sol');
        this.sagaBasildi = this.etiketeBasildi.bind(this, 'sag');
    }

    bilgi() {
        return this.props.bilgi || yalinBilgi(this.props.sol);
    }

    onPointerDown(event) {
        this.surukleniyor = true;
        this.setState({ suruklenirken: true });
        try {
            event.currentTarget.setPointerCapture(event.pointerId);
        } catch (error) {
            /* synthetic pointer events may not support capture */
        }
        event.preventDefault();
        if (this.tutamak.current) {
            this.tutamak.current.focus({ preventScroll: true });
        }
    }

    onPointerMove(event) {
        if (!this.surukleniyor) return;
        const rect = this.kok.current.parentElement.getBoundingClientRect();
        if (!rect.width) return;
        const next = ((event.clientX - rect.left) / rect.width) * 100;
        this.props.onKonum(sinirla(next, this.props.genislik, this.props.aralik));
    }

    bitirSurukleme() {
        if (!this.surukleniyor) return;
        this.surukleniyor = false;
        this.setState({ suruklenirken: false });
        this.props.onBitti();
    }

    onPointerUp() {
        this.bitirSurukleme();
    }

    onPointerCancel() {
        this.bitirSurukleme();
    }

    onKeyDown(event) {
        const next = tusKonumu(event.key, event.shiftKey, this.props.konum);
        if (next === null) return;
        event.preventDefault();
        this.props.onKonum(sinirla(next, this.props.genislik, this.props.aralik));
        this.props.onBitti();
    }

    // A label chooses its side; the active right label of an old right side offers "Bugün’e dön".
    etiketeBasildi(taraf) {
        const bilgi = this.bilgi();
        if (bilgi.taraf !== taraf) {
            if (this.props.onTaraf) this.props.onTaraf(taraf);
            this.setState({ duyuru: `${taraf === 'sag' ? 'Sağ' : 'Sol'} taraf seçildi. Yıl seçin.` });
            return;
        }
        if (taraf === 'sag' && !bilgi.sag.bugun && this.props.onBugunAc) this.props.onBugunAc();
    }

    // The controls over the top of the map (title bar, share and zoom), in stage pixels.
    engeller() {
        const kok = this.kok.current;
        const sahne = kok && kok.parentElement;
        if (!sahne || typeof sahne.querySelectorAll !== 'function') return [];
        const st = sahne.getBoundingClientRect();
        return Array.from(sahne.querySelectorAll('.ust > *, .kose > *'))
            .map(el => el.getBoundingClientRect())
            .filter(r => r.width > 2 && r.height > 2)
            .map(r => ({ left: r.left - st.left, right: r.right - st.left, top: r.top - st.top, bottom: r.bottom - st.top }));
    }

    etiketleriAyarla() {
        if (!this.props.acik) return;
        const solEn = this.solEtiket.current ? this.solEtiket.current.offsetWidth : 0;
        const sagEn = this.sagEtiket.current ? this.sagEtiket.current.offsetWidth : 0;
        const { konum, genislik, ortu, yukseklik } = this.props;
        const sira = ustSira(konum, genislik, solEn, sagEn, ortu, yukseklik, this.engeller());
        let yeni;
        if (sira.ustte) {
            yeni = { solDar: sira.gizli, sagDar: sira.gizli, ustte: true, alta: sira.alta, kaydir: sira.kaydir };
        } else {
            const { sol, sag } = darKenarlar(konum, genislik, solEn, sagEn, ortu, yukseklik);
            yeni = { solDar: sol, sagDar: sag, ustte: false, alta: false, kaydir: 0 };
        }
        if (Object.keys(yeni).some(key => yeni[key] !== this.state[key])) this.setState(yeni);
    }

    componentDidMount() {
        this.etiketleriAyarla();
    }

    componentDidUpdate(onceki = {}) {
        this.etiketleriAyarla();
        if (onceki.acik && !this.props.acik && this.state.duyuru) this.setState({ duyuru: '' });
    }

    etiket(taraf, bilgi) {
        const kendi = bilgi[taraf];
        const etkin = bilgi.taraf === taraf;
        let sinif = `ayrac__etiket ayrac__etiket--${taraf}`;
        if (etkin) sinif += ' ayrac__etiket--etkin';
        const sag = taraf === 'sag';
        return (
            <button
                type="button"
                className={sinif}
                id={sag ? 'ayrac-sag' : 'ayrac-sol'}
                aria-pressed={etkin ? 'true' : 'false'}
                aria-label={kendi.etiket}
                aria-expanded={sag && !kendi.bugun && etkin ? Boolean(this.props.bugunAcik) : undefined}
                aria-controls={sag && !kendi.bugun && etkin ? 'ayrac-bugun' : undefined}
                onClick={sag ? this.sagaBasildi : this.solaBasildi}
                ref={sag ? this.sagEtiket : this.solEtiket}
            >
                {etkin ? <Ikon ad="tik" className="ayrac__tik" /> : null}
                <span className="ayrac__yazi">{kendi.kisa}</span>
            </button>
        );
    }

    render() {
        const { acik, konum, genislik, aralik, bugunAcik, onBugun } = this.props;
        const { suruklenirken, solDar, sagDar, ustte, alta, kaydir, duyuru } = this.state;
        const bilgi = this.bilgi();
        const past = Math.round(konum);
        let sinif = 'ayrac';
        if (suruklenirken) sinif += ' suruklenirken';
        if (solDar) sinif += ' sol-dar';
        if (sagDar) sinif += ' sag-dar';
        if (ustte) sinif += ' ayrac--etiketler-ustte';
        if (ustte && alta) sinif += ' ayrac--etiketler-altta';
        return (
            <div className={sinif} id="ayrac" hidden={!acik} ref={this.kok}>
                <div className="ayrac__cizgi" aria-hidden="true" />
                <div
                    className="ayrac__secim"
                    role="group"
                    aria-label="Cetvelle değiştirilecek taraf"
                    style={ustte && kaydir ? { '--kaydir': `${kaydir}px` } : undefined}
                >
                    {this.etiket('sol', bilgi)}
                    {this.etiket('sag', bilgi)}
                </div>
                <button
                    type="button"
                    className="ayrac__bugun"
                    id="ayrac-bugun"
                    hidden={!(acik && bugunAcik && !bilgi.sag.bugun)}
                    aria-label="Sağ tarafı bugüne döndür"
                    onClick={onBugun}
                >
                    Bugün’e dön
                </button>
                <div
                    className="ayrac__tutamak"
                    id="ayrac-tutamak"
                    role="slider"
                    tabIndex={0}
                    aria-label="Karşılaştırma çizgisi"
                    aria-orientation="horizontal"
                    aria-valuemin={Math.round(sinirla(0, genislik, aralik))}
                    aria-valuemax={Math.round(sinirla(100, genislik, aralik))}
                    aria-valuenow={past}
                    aria-valuetext={bilgi.degerMetni(past)}
                    onPointerDown={this.onPointerDown}
                    onPointerMove={this.onPointerMove}
                    onPointerUp={this.onPointerUp}
                    onPointerCancel={this.onPointerCancel}
                    onKeyDown={this.onKeyDown}
                    ref={this.tutamak}
                >
                    <Ikon ad="kiyas" />
                </div>
                <span className="gizli-baslik" aria-live="polite">{acik ? duyuru : ''}</span>
            </div>
        );
    }
}
