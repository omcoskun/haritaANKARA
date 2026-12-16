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
// of the stage height and are 26 px tall.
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

// [R2] A card that stands under the knob (x, same coordinates) stays below it.
export const ayracAltta = (kart, x) => Boolean(kart) && kart.left < x + 30 && kart.right > x - 30;

export default class Ayrac extends React.Component {
    constructor(props) {
        super(props);
        this.state = { suruklenirken: false, solDar: false, sagDar: false };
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

    etiketleriAyarla() {
        if (!this.props.acik) return;
        const solEn = this.solEtiket.current ? this.solEtiket.current.offsetWidth : 0;
        const sagEn = this.sagEtiket.current ? this.sagEtiket.current.offsetWidth : 0;
        const { sol, sag } = darKenarlar(this.props.konum, this.props.genislik, solEn, sagEn, this.props.ortu, this.props.yukseklik);
        if (sol !== this.state.solDar || sag !== this.state.sagDar) {
            this.setState({ solDar: sol, sagDar: sag });
        }
    }

    componentDidMount() {
        this.etiketleriAyarla();
    }

    componentDidUpdate() {
        this.etiketleriAyarla();
    }

    render() {
        const { acik, konum, sol, genislik, aralik } = this.props;
        const { suruklenirken, solDar, sagDar } = this.state;
        const past = Math.round(konum);
        let sinif = 'ayrac';
        if (suruklenirken) sinif += ' suruklenirken';
        if (solDar) sinif += ' sol-dar';
        if (sagDar) sinif += ' sag-dar';
        return (
            <div className={sinif} id="ayrac" hidden={!acik} ref={this.kok}>
                <div className="ayrac__cizgi" aria-hidden="true" />
                <span className="ayrac__etiket ayrac__etiket--sol" id="ayrac-sol" aria-hidden="true" ref={this.solEtiket}>{sol}</span>
                <span className="ayrac__etiket ayrac__etiket--sag" aria-hidden="true" ref={this.sagEtiket}>Bugün</span>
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
                    aria-valuetext={`Geçmiş yüzde ${past}, bugün yüzde ${100 - past}`}
                    onPointerDown={this.onPointerDown}
                    onPointerMove={this.onPointerMove}
                    onPointerUp={this.onPointerUp}
                    onPointerCancel={this.onPointerCancel}
                    onKeyDown={this.onKeyDown}
                    ref={this.tutamak}
                >
                    <Ikon ad="kiyas" />
                </div>
            </div>
        );
    }
}
