import React from 'react';
import './ayrac.css';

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

// r5 (tasarim t4): the labels stand under the top bar, 70 px from the map's top, 10 px either
// side of the line; 36 px seen, 44 px to press. The knob (40 x 48) is half way down the map.
export const ETIKET_UST = 70;
export const ETIKET_ARA = 10;
const ETIKET_Y = 36;
const BASMA_PAYI = 4; // (44 - 36) / 2
export const MENU_EN = 214;
const MENU_PAYI = 12;

// A label steps aside when it would not fit between the line and the edge of the map, or when
// an open surface (ortu, a box in stage pixels) would cut into it.
export function darKenarlar(konum, genislik, solEn, sagEn, ortu = null) {
    const x = (konum / 100) * genislik;
    const top = ETIKET_UST - BASMA_PAYI;
    const bottom = ETIKET_UST + ETIKET_Y + BASMA_PAYI;
    const cut = (from, to) => Boolean(ortu)
        && ortu.left < to + 8 && ortu.right > from - 8 && ortu.top < bottom + 8 && ortu.bottom > top - 8;
    return {
        sol: x - ETIKET_ARA - solEn < 8 || cut(x - ETIKET_ARA - solEn, x - ETIKET_ARA),
        sag: genislik - x - ETIKET_ARA - sagEn < 8 || cut(x + ETIKET_ARA, x + ETIKET_ARA + sagEn)
    };
}

// When a label does not fit beside the line, both go together in one row across it, kept 8 px
// inside the stage, at the same height. Where the top controls (engeller: boxes in stage
// pixels) or an open surface (ortu) are in the way, the row goes one row lower (alta); where
// both places are taken it hides.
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
        && kutu.top < top + ETIKET_Y + BASMA_PAYI + 8 && kutu.bottom > top - BASMA_PAYI - 8);
    if (bos(ETIKET_UST)) return { ustte: true, alta: false, kaydir, gizli: false };
    if (bos(ETIKET_UST + ETIKET_Y + 16)) return { ustte: true, alta: true, kaydir, gizli: false };
    return { ustte: true, alta: false, kaydir, gizli: true };
}

// The right label's menu opens under it, at its left edge, but keeps 12 px inside the map.
// sagSol: the right label's left edge from the line; the result: the menu's, from the line.
export function menuKonumu(konum, genislik, sagSol = ETIKET_ARA) {
    const x = (konum / 100) * genislik;
    const left = Math.max(MENU_PAYI, Math.min(genislik - MENU_PAYI - MENU_EN, x + sagSol));
    return Math.round(left - x);
}

// The labels when the page gives only the left year (older callers and tests).
const yalinBilgi = sol => ({
    sol: { kisa: sol || '', etiket: `Sol taraf, ${sol || ''}. Cetvel bu tarafı değiştiriyor.` },
    sag: { kisa: 'Bugün', etiket: 'Sağ taraf, Bugün. Bu tarafı değiştir.', bugun: true },
    taraf: 'sol',
    degerMetni: divider => `Geçmiş yüzde ${Math.round(divider)}, bugün yüzde ${100 - Math.round(divider)}`
});

// "1924 · Türkçe": the dot is quieter than the words.
function yazi(kisa) {
    const parcalar = String(kisa || '').split(' · ');
    if (parcalar.length < 2) return kisa;
    return parcalar.map((parca, i) => (i ? [' ', <span className="ayrac__nokta" key={i}>·</span>, ` ${parca}`] : parca));
}

const KOL = (
    <svg className="ayrac__kol" width="20" height="14" viewBox="0 0 20 14" fill="none" stroke="#1A2130" strokeWidth="1.4" aria-hidden="true" focusable="false">
        <path d="M6.5 2L2 7l4.5 5M13.5 2L18 7l-4.5 5" />
    </svg>
);

const OK = (
    <svg className="ayrac__ok" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="square" aria-hidden="true" focusable="false">
        <path d="M7 10l5 5 5-5" />
    </svg>
);

const SAAT = (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="square" aria-hidden="true" focusable="false">
        <circle cx="12" cy="12" r="8" />
        <path d="M12 7.5V12l3 2" />
    </svg>
);

const CETVEL = (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="square" aria-hidden="true" focusable="false">
        <path d="M3 16h18M6 16v-3M10 16v-5M14 16v-3M18 16v-3" />
    </svg>
);

/*
 * The compare divider (r5, tasarim t4 and t4b). A white line, a knob half way down that drags it
 * and two labels under the top bar that say what each side shows; the active one (the side the
 * ruler changes) is underlined in brick red. The left label hands the ruler to the left side.
 * The right label of an old right side carries a small ⌄ and opens a menu under it ("Sağ
 * taraf": "Bugün’e dön", "Sağ tarafa yıl seç"); a right side of today has nothing to go back
 * to, its label hands the ruler to the right side straight away.
 *
 * The knob keeps its presses to itself: a drag of the line is neither a pan of the map nor a
 * point query, and a press on the map does not move the line.
 *
 *   bugunAcik     the menu is open (surface 'buguneDon')
 *   onBugunAc()   open or close the menu
 *   onBugun()     "Bugün’e dön"
 *   onTaraf(t)    the ruler changes side t ('sol' | 'sag')
 */
export default class Ayrac extends React.Component {
    constructor(props) {
        super(props);
        this.state = {
            suruklenirken: false, solDar: false, sagDar: false, ustte: false, alta: false, kaydir: 0, menuSol: ETIKET_ARA, duyuru: ''
        };
        this.surukleniyor = false;
        this.suruklendi = false;
        this.kok = React.createRef();
        this.solEtiket = React.createRef();
        this.sagEtiket = React.createRef();
        this.tutamak = React.createRef();
        this.menu = React.createRef();
        this.onPointerDown = this.onPointerDown.bind(this);
        this.onPointerMove = this.onPointerMove.bind(this);
        this.onPointerUp = this.onPointerUp.bind(this);
        this.onPointerCancel = this.onPointerCancel.bind(this);
        this.onKeyDown = this.onKeyDown.bind(this);
        this.onClick = this.onClick.bind(this);
        this.menuTusu = this.menuTusu.bind(this);
        this.yilSec = this.yilSec.bind(this);
        this.solaBasildi = this.etiketeBasildi.bind(this, 'sol');
        this.sagaBasildi = this.etiketeBasildi.bind(this, 'sag');
    }

    bilgi() {
        return this.props.bilgi || yalinBilgi(this.props.sol);
    }

    // The right label has a menu while there is an old year to go back from.
    menuVar(bilgi = this.bilgi()) {
        return !bilgi.sag.bugun && Boolean(this.props.onBugunAc);
    }

    onPointerDown(event) {
        if (event.stopPropagation) event.stopPropagation();
        if (event.button !== undefined && event.button !== 0) return;
        this.surukleniyor = true;
        this.suruklendi = false;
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
        if (event.stopPropagation) event.stopPropagation();
        const rect = this.kok.current.parentElement.getBoundingClientRect();
        if (!rect.width) return;
        const next = ((event.clientX - rect.left) / rect.width) * 100;
        this.suruklendi = true;
        this.props.onKonum(sinirla(next, this.props.genislik, this.props.aralik));
    }

    bitirSurukleme(event) {
        if (event && event.stopPropagation) event.stopPropagation();
        if (!this.surukleniyor) return;
        this.surukleniyor = false;
        this.setState({ suruklenirken: false });
        this.props.onBitti();
    }

    onPointerUp(event) {
        this.bitirSurukleme(event);
    }

    onPointerCancel(event) {
        this.bitirSurukleme(event);
    }

    // The click that ends a drag goes no further (no point query under the knob).
    onClick(event) {
        if (event && event.stopPropagation) event.stopPropagation();
        this.suruklendi = false;
    }

    onKeyDown(event) {
        const next = tusKonumu(event.key, event.shiftKey, this.props.konum);
        if (next === null) return;
        event.preventDefault();
        this.props.onKonum(sinirla(next, this.props.genislik, this.props.aralik));
        this.props.onBitti();
    }

    // The left label hands the ruler to the left; the right one opens its menu, or, for a right
    // side of today, hands the ruler to the right.
    etiketeBasildi(taraf) {
        const bilgi = this.bilgi();
        if (taraf === 'sag' && this.menuVar(bilgi)) {
            this.props.onBugunAc();
            return;
        }
        if (bilgi.taraf === taraf) return;
        this.tarafSec(taraf);
    }

    tarafSec(taraf) {
        if (this.props.onTaraf) this.props.onTaraf(taraf);
        this.setState({ duyuru: `${taraf === 'sag' ? 'Sağ' : 'Sol'} taraf seçildi. Yıl seçin.` });
    }

    // "Sağ tarafa yıl seç": the ruler goes to the right side and the menu closes.
    yilSec() {
        if (this.bilgi().taraf !== 'sag') this.tarafSec('sag');
        else this.setState({ duyuru: 'Sağ taraf seçili. Yıl seçin.' });
        if (this.props.bugunAcik && this.props.onBugunAc) this.props.onBugunAc();
    }

    // Up and down walk the menu.
    menuTusu(event) {
        if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp' && event.key !== 'Home' && event.key !== 'End') return;
        const menu = this.menu.current;
        if (!menu) return;
        const ogeler = Array.from(menu.querySelectorAll('[role="menuitem"]'));
        if (!ogeler.length) return;
        event.preventDefault();
        const simdiki = ogeler.indexOf(event.target);
        let next;
        if (event.key === 'Home') next = 0;
        else if (event.key === 'End') next = ogeler.length - 1;
        else if (simdiki < 0) next = 0;
        else next = (simdiki + (event.key === 'ArrowDown' ? 1 : -1) + ogeler.length) % ogeler.length;
        ogeler[next].focus();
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
            const en = solEn + 8 + sagEn;
            yeni = {
                solDar: sira.gizli,
                sagDar: sira.gizli,
                ustte: true,
                alta: sira.alta,
                kaydir: sira.kaydir,
                menuSol: menuKonumu(konum, genislik, sira.kaydir - en / 2 + solEn + 8)
            };
        } else {
            const { sol, sag } = darKenarlar(konum, genislik, solEn, sagEn, ortu, yukseklik);
            yeni = { solDar: sol, sagDar: sag, ustte: false, alta: false, kaydir: 0, menuSol: menuKonumu(konum, genislik) };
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
        const sag = taraf === 'sag';
        const menulu = sag && this.menuVar(bilgi);
        const acikMenu = menulu && Boolean(this.props.bugunAcik);
        let sinif = `ayrac__etiket ayrac__etiket--${taraf}`;
        if (etkin) sinif += ' ayrac__etiket--etkin';
        if (menulu) sinif += ' ayrac__etiket--menulu';
        if (acikMenu) sinif += ' ayrac__etiket--basili';
        return (
            <button
                type="button"
                className={sinif}
                id={sag ? 'ayrac-sag' : 'ayrac-sol'}
                aria-pressed={etkin ? 'true' : 'false'}
                aria-label={kendi.etiket}
                aria-haspopup={menulu ? 'menu' : undefined}
                aria-expanded={menulu ? acikMenu : undefined}
                aria-controls={menulu ? 'ayrac-bugun' : undefined}
                onClick={sag ? this.sagaBasildi : this.solaBasildi}
                ref={sag ? this.sagEtiket : this.solEtiket}
            >
                <span className="ayrac__yazi">{yazi(kendi.kisa)}</span>
                {menulu ? OK : null}
            </button>
        );
    }

    render() {
        const { acik, konum, genislik, aralik, bugunAcik, onBugun } = this.props;
        const { suruklenirken, solDar, sagDar, ustte, alta, kaydir, menuSol, duyuru } = this.state;
        const bilgi = this.bilgi();
        const past = Math.round(konum);
        const menuAcik = Boolean(acik && bugunAcik && this.menuVar(bilgi));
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
                <div
                    className="ayrac__menu"
                    id="ayrac-bugun"
                    role="menu"
                    aria-label="Sağ taraf"
                    tabIndex={-1}
                    hidden={!menuAcik}
                    style={{ '--menu-sol': `${menuSol}px` }}
                    onKeyDown={this.menuTusu}
                    ref={this.menu}
                >
                    <p className="ayrac__menu-bas" aria-hidden="true">Sağ taraf</p>
                    <button type="button" className="ayrac__og" role="menuitem" onClick={onBugun}>
                        {SAAT}
                        Bugün’e dön
                    </button>
                    <button type="button" className="ayrac__og" role="menuitem" onClick={this.yilSec}>
                        {CETVEL}
                        Sağ tarafa yıl seç
                    </button>
                </div>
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
                    onClick={this.onClick}
                    onKeyDown={this.onKeyDown}
                    ref={this.tutamak}
                >
                    {KOL}
                </div>
                <span className="gizli-baslik" aria-live="polite">{acik ? duyuru : ''}</span>
            </div>
        );
    }
}
