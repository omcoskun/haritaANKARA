import React from 'react';
import './pafta.css';

import { createHarita } from './harita';
import { createDenetim } from './denetim';
import { cizilenler, comparing, createStore, noticeOf, ordinalsOf, secimler, stopOf } from './durum';
import { okuBaglanti, yazBaglanti } from './baglanti';
import { acilisBaglantisi } from './acilis';
import { scaleBar } from './kamera';
import { KATALOG, STOPS, hintText } from './katalog';
import {
    baslikMetni, cetvelMetni, katmanGruplari, kunyeBilgisi, uyariBilgisi, yilMetni
} from './gorunum';
import { YUZEYLER, cekmece, disariBasildi, kapatilanAlan, odakHedefi, odaklan } from './yuzeyler';

import { IkonTanimlari } from './Ikon';
import Araclar from './Araclar';
import Arama from './Arama';
import Ayrac, { TUM_EN, sinirla } from './Ayrac';
import Bildirim from './Bildirim';
import Cetvel from './Cetvel';
import YilSeridi from './YilSeridi';
import Hakkinda from './Hakkinda';
import Katmanlar from './Katmanlar';
import Kaynaklar from './Kaynaklar';
import Kunye from './Kunye';
import Menu from './Menu';
import Olcek from './Olcek';
import Paylas from './Paylas';
import Plaka from './Plaka';
import Pusula from './Pusula';
import Uyari from './Uyari';
import Yakinlik from './Yakinlik';

import { loadCorePlaces, loadStreetPlaces, placeContext } from '../services/gazetteerService';
import { shareOrCopyUrl } from '../services/shareService';
import { createUrlSync } from '../utils/urlSync';

const THIS_YEAR = new Date().getFullYear();
const IPUCU = hintText();
const PHONE = '(max-width: 767px)';

// The years under the ruler's own, as the ruler marks them.
const alttakiler = durum => secimler(durum).slice(0, -1).map(({ index, stop, layers }) => (
    { index, picks: layers.map(layer => stop.layers.indexOf(layer)) }
));

const byId = id => document.getElementById(id);
const matches = query => window.matchMedia(query).matches;

// The browser's usable full-screen API: standard first, then the WebKit-prefixed methods.
function tamEkranApi(doc) {
    const root = doc && doc.documentElement;
    if (!root) return null;
    if (doc.fullscreenEnabled === true
        && typeof root.requestFullscreen === 'function'
        && typeof doc.exitFullscreen === 'function') {
        return { request: 'requestFullscreen', exit: 'exitFullscreen', element: 'fullscreenElement', event: 'fullscreenchange' };
    }
    if (doc.webkitFullscreenEnabled === true
        && typeof root.webkitRequestFullscreen === 'function'
        && typeof doc.webkitExitFullscreen === 'function') {
        return { request: 'webkitRequestFullscreen', exit: 'webkitExitFullscreen', element: 'webkitFullscreenElement', event: 'webkitfullscreenchange' };
    }
    return null;
}

/*
 * The whole interface. It renders the state of the store and joins the parts that live outside
 * React: the map, the address bar, the keyboard and presses outside an open surface. What an
 * action means is decided in denetim.js.
 */
export default class Pafta extends React.Component {
    constructor(props) {
        super(props);
        this.store = createStore();
        this.state = { durum: this.store.get(), genislik: 0, yukseklik: 0, ortu: null, aralik: TUM_EN, yon: 0, egim: 0, tamEkran: null, olcek: null };
        this.sahne = React.createRef();
        this.harita = React.createRef();
        this.haritaUst = React.createRef();
        this.hakkinda = React.createRef();
        this.odakDonecek = false; // the surface closes on purpose: its trigger gets the focus
    }

    componentDidMount() {
        // A plain visit opens on the 1924 map over Ulus; a shared link keeps its own view.
        const link = okuBaglanti(window.location.hash) || acilisBaglantisi(this.harita.current.clientWidth);
        this.baglanti = createUrlSync({
            readHash: () => {
                const { index, ...durum } = this.store.get();
                return yazBaglanti({ ...durum, stop: index, view: this.map.view() });
            }
        });
        this.map = createHarita({
            container: this.harita.current,
            overlayContainer: this.haritaUst.current,
            view: link ? link.view : null,
            reducedMotion: matches('(prefers-reduced-motion: reduce)'),
            onStatus: status => this.denetim.mapStatus(status),
            onMove: move => this.denetim.mapMoved(move),
            onCamera: () => {
                this.aralikOlc();
                this.yonOlc();
                this.olcekOlc();
            }
        });
        this.denetim = createDenetim({
            store: this.store,
            harita: this.map,
            loadPlaces: () => loadCorePlaces(),
            loadStreets: () => loadStreetPlaces(),
            shareCurrentView: () => {
                this.baglanti.flush();
                return shareOrCopyUrl(window.location.href);
            },
            geolocation: navigator.geolocation || null,
            onLinkChange: () => this.baglanti.schedule()
        });
        this.unsubscribe = this.store.subscribe(durum => this.setState({ durum }));
        // Only for the browser QA scripts in development; Vite drops it from production builds.
        if (import.meta.env.DEV) window.__pafta = { store: this.store, denetim: this.denetim, harita: this.map, STOPS };
        this.denetim.start(link);
        this.olc();
        this.yonOlc(); // a shared link may open the map turned or tilted
        this.olcekOlc();
        window.addEventListener('resize', this.olc);
        document.addEventListener('keydown', this.tusaBasildi);
        document.addEventListener('pointerdown', this.basildi, true);
        this.tamEkranKur();
        document.title = baslikMetni(this.store.get());
    }

    componentDidUpdate(prevProps, { durum: once }) {
        const { durum } = this.state;
        document.title = baslikMetni(durum);
        if (once.surface !== durum.surface) this.yuzeyDegisti(once.surface, durum.surface);
        this.aralikOlc();
        this.duzenle();
    }

    // The scale bar follows zoom, latitude, tilt and the size of the map.
    olcekOlc() {
        const metresPerPx = this.map && this.map.metresPerPx ? this.map.metresPerPx() : null;
        const olcek = scaleBar(metresPerPx);
        const once = this.state.olcek;
        if (olcek === once || (olcek && once && olcek.width === once.width && olcek.label === once.label)) return;
        this.setState({ olcek });
    }

    // The compass follows the map's turn and tilt, to a tenth of a degree.
    yonOlc() {
        const view = this.map.view();
        if (!view) return;
        const yon = Math.round(view.bearing * 10) / 10;
        const egim = Math.round(view.pitch * 10) / 10;
        if (yon !== this.state.yon || egim !== this.state.egim) this.setState({ yon, egim });
    }

    // The compass goes away once the map is flat: the keyboard stays on the map.
    duzle = () => {
        this.map.level();
        this.haritayaOdaklan();
    };

    // The menu closes on its way home, so the keyboard lands on the map, not the page.
    baslangic = () => {
        this.denetim.home();
        this.haritayaOdaklan();
    };

    haritayaOdaklan() {
        const canvas = this.harita.current && this.harita.current.querySelector('canvas');
        if (canvas) odaklan(canvas);
    }

    tamEkranKur() {
        const api = tamEkranApi(document);
        if (!api) return;
        this.tamEkranApi = api;
        document.addEventListener(api.event, this.tamEkranDegisti);
        this.setState({ tamEkran: Boolean(document[api.element]) });
    }

    tamEkranDegisti = () => {
        const api = this.tamEkranApi;
        if (!api) return;
        this.setState({ tamEkran: Boolean(document[api.element]) });
    };

    // State follows the browser's change event, never the click itself.
    tamEkranDegistir = () => {
        const api = this.tamEkranApi;
        if (!api) return;
        try {
            const pending = document[api.element]
                ? document[api.exit]()
                : document.documentElement[api.request]();
            if (pending && typeof pending.then === 'function') Promise.resolve(pending).catch(() => {});
        } catch (error) {
            // Refused by policy or without a gesture; the change event still owns the state.
        }
    };

    // How far the divider may go: to the ends of the sheets, as they lie on the screen now.
    aralikOlc() {
        const durum = this.store.get();
        const [from, to] = comparing(durum) ? this.map.span(cizilenler(durum)) : TUM_EN;
        const { aralik } = this.state;
        if (from !== aralik[0] || to !== aralik[1]) this.setState({ aralik: [from, to] });
    }

    // [R2] Measured after every render. While comparing, a divider tag an open surface would
    // cut into steps aside (8.6). A card that lies over
    // the Mapbox logo takes the logo out of the tab order and away from screen readers (R2.2).
    duzenle() {
        const sahne = this.sahne.current;
        if (!sahne) return;
        const durum = this.store.get();
        const stage = sahne.getBoundingClientRect();
        const name = durum.surface;
        const node = name && byId(YUZEYLER[name].node);
        const open = node && !node.hidden ? node.getBoundingClientRect() : null;
        const kiyas = comparing(durum);
        const ortu = kiyas && open ? {
            left: Math.round(open.left - stage.left),
            right: Math.round(open.right - stage.left),
            top: Math.round(open.top - stage.top),
            bottom: Math.round(open.bottom - stage.top)
        } : null;
        const yukseklik = Math.round(stage.height);
        if (JSON.stringify(ortu) !== JSON.stringify(this.state.ortu) || yukseklik !== this.state.yukseklik) {
            this.setState({ ortu, yukseklik });
            this.paylariBildir();
        }

        const logo = byId('mapbox-logo');
        if (!logo) return;
        const l = logo.getBoundingClientRect();
        const covered = Boolean(open) && l.width > 0
            && open.left < l.right && open.right > l.left && open.top < l.bottom && open.bottom > l.top;
        if (covered !== logo.hasAttribute('inert')) {
            logo.inert = covered;
            if (covered) logo.setAttribute('inert', '');
            else logo.removeAttribute('inert');
        }
    }

    componentWillUnmount() {
        window.removeEventListener('resize', this.olc);
        document.removeEventListener('keydown', this.tusaBasildi);
        document.removeEventListener('pointerdown', this.basildi, true);
        if (this.tamEkranApi) {
            document.removeEventListener(this.tamEkranApi.event, this.tamEkranDegisti);
            this.tamEkranApi = null;
        }
        this.unsubscribe();
        this.baglanti.dispose();
        this.denetim.destroy();
        this.map.destroy();
        if (import.meta.env.DEV) delete window.__pafta;
    }

    // ---- surfaces ------------------------------------------------------------------------

    yuzeyDegisti(once, simdi) {
        this.paylariBildir();
        if (simdi) {
            const target = odakHedefi(simdi, byId(YUZEYLER[simdi].node));
            if (target) target.focus({ preventScroll: true });
        } else if (this.odakDonecek) {
            odaklan(byId(YUZEYLER[once].trigger));
        }
        this.odakDonecek = false;
    }

    // Tell the map which part of it lies under the open card or drawer.
    paylariBildir() {
        const { surface } = this.store.get();
        const node = surface && byId(YUZEYLER[surface].node);
        this.map.setInsets(kapatilanAlan(
            surface,
            this.sahne.current.getBoundingClientRect(),
            node && node.getBoundingClientRect(),
            matches(PHONE)
        ));
    }

    olc = () => {
        this.setState({ genislik: this.sahne.current.clientWidth });
        this.paylariBildir();
        this.olcekOlc();
    };

    kapat = () => {
        this.odakDonecek = true;
        this.denetim.closeSurface();
    };

    degistir = name => {
        if (this.store.get().surface === name) this.kapat();
        else this.denetim.openSurface(name);
    };

    tusaBasildi = event => {
        if (event.key !== 'Escape' || !this.store.get().surface) return;
        event.preventDefault();
        this.kapat();
    };

    basildi = event => {
        const { surface } = this.store.get();
        if (!surface) return;
        const { node, trigger } = YUZEYLER[surface];
        const parts = { node: byId(node), trigger: byId(trigger) };
        if (disariBasildi(surface, event.target, parts)) this.denetim.closeSurface();
    };

    // ---- actions that need more than the controller ----------------------------------------

    // "Görüntüye git" by a ticked row. On a phone the list covers the map, so it steps aside.
    katmanaGit = id => {
        if (matches(PHONE)) this.kapat();
        this.denetim.showSheet(id);
    };

    uyariDugmesi = () => {
        if (noticeOf(this.store.get()) === 'hata') this.denetim.retry();
        else this.denetim.showSheets();
    };

    hakkindaAc = () => {
        this.denetim.closeSurface();
        this.hakkinda.current.showModal();
    };

    render() {
        const { durum, genislik } = this.state;
        const { surface } = durum;
        const stop = stopOf(durum);
        const yil = yilMetni(durum);
        const uyari = uyariBilgisi(durum);
        const konum = sinirla(durum.divider, genislik, this.state.aralik);
        const yakinlastir = () => this.map.zoomBy(1);
        const uzaklastir = () => this.map.zoomBy(-1);
        return (
            <>
                <IkonTanimlari />
                <div
                    className={durum.ready ? 'pafta hazir' : 'pafta'}
                    id="pafta"
                    data-durum={stop.kind === 'today' ? 'bugun' : 'gecmis'}
                    data-yuzey={cekmece(surface) ? 'tumu' : surface || ''}
                    data-uyari={uyari.tur ? '1' : ''}
                >
                    <main className="sahne" id="sahne" ref={this.sahne} style={{ '--ayrac': `${konum}%` }}>
                        <header className="ust" id="ust">
                            <h1 className="gizli-baslik">Harita Ankara</h1>
                            <Plaka
                                gizli={surface === 'arama'}
                                menuAcik={surface === 'menu'}
                                onMenu={() => this.degistir('menu')}
                                onAra={() => this.denetim.openSurface('arama')}
                            />
                            <Arama
                                acik={surface === 'arama'}
                                durum={durum.places}
                                sokaklar={durum.streets}
                                ara={query => this.denetim.search(query)}
                                baglam={placeContext}
                                onSec={place => this.denetim.choosePlace(place)}
                                onKapat={this.kapat}
                            />
                            <Menu
                                acik={surface === 'menu'}
                                sayi={KATALOG.length}
                                tamEkran={this.state.tamEkran}
                                onTumu={() => this.denetim.openSurface('tumu')}
                                onKonum={() => this.denetim.locate()}
                                onBaslangic={this.baslangic}
                                onTamEkran={this.tamEkranDegistir}
                                onUzaklastir={uzaklastir}
                                onYakinlastir={yakinlastir}
                                onHakkinda={this.hakkindaAc}
                            />
                        </header>

                        <div className="kose">
                            <Yakinlik onYakinlastir={yakinlastir} onUzaklastir={uzaklastir} />
                            <Paylas onPaylas={() => this.denetim.shareLink()} />
                            <Pusula yon={this.state.yon} egim={this.state.egim} onDuzle={this.duzle} />
                        </div>

                        <div id="harita" className="harita" ref={this.harita} />
                        <div id="harita-ust" className="harita harita--ust" hidden aria-hidden="true" ref={this.haritaUst} />

                        <Ayrac
                            acik={comparing(durum)}
                            konum={konum}
                            genislik={genislik}
                            aralik={this.state.aralik}
                            yukseklik={this.state.yukseklik}
                            ortu={this.state.ortu}
                            sol={yil}
                            onKonum={divider => this.denetim.setDivider(divider)}
                            onBitti={() => this.denetim.dividerDone()}
                        />

                        <div className="alt" id="alt">
                            <div className="alt__sol">
                                <Uyari {...uyari} onDugme={this.uyariDugmesi} />
                                <a className="mapbox-logo" id="mapbox-logo" href="https://www.mapbox.com/" target="_blank" rel="noopener noreferrer" aria-label="Mapbox"> </a>
                            </div>
                            <div className="alt__sag">
                                <Olcek olcek={this.state.olcek} />
                                <Kaynaklar acik={surface === 'kaynak'} onToggle={() => this.degistir('kaynak')} />
                            </div>
                        </div>

                        <Katmanlar
                            acik={cekmece(surface)}
                            gruplar={katmanGruplari(durum)}
                            onDegistir={id => this.denetim.toggleSheet(id)}
                            onOpak={(index, value) => this.denetim.setOpacity(value, index)}
                            onGit={this.katmanaGit}
                            onHepsiniKapat={() => this.denetim.clearSheets()}
                            onKapat={this.kapat}
                        />
                    </main>

                    <footer className={durum.loading ? 'bant yukleniyor' : 'bant'} id="bant">
                        <div className="bant__ilerleme" id="ilerleme" aria-hidden="true" />
                        <Kunye {...kunyeBilgisi(durum)} />
                        <Cetvel
                            stops={STOPS}
                            thisYear={THIS_YEAR}
                            index={durum.index}
                            picks={ordinalsOf(durum)}
                            alttakiler={alttakiler(durum)}
                            valueText={cetvelMetni(durum)}
                            onPreview={index => this.denetim.preview(index)}
                            onCommit={(index, info) => this.denetim.commit(index, info)}
                            onEngage={() => this.denetim.prefetchAll()}
                        />
                        <YilSeridi
                            stops={STOPS}
                            index={durum.index}
                            alttakiler={alttakiler(durum).map(alt => alt.index)}
                            onSec={index => this.denetim.commit(index, { final: true })}
                            onEngage={() => this.denetim.prefetchAll()}
                        />
                        <Araclar
                            bugun={stop.kind === 'today'}
                            ipucuEk={IPUCU}
                            kiyas={durum.compare}
                            katmanAcik={cekmece(surface)}
                            acikSayi={secimler(durum).reduce((sum, secim) => sum + secim.sheets.length, 0)}
                            onKiyas={() => this.denetim.toggleCompare()}
                            onKatman={() => this.degistir('tumu')}
                        />
                    </footer>
                </div>

                <Hakkinda
                    kutu={this.hakkinda}
                    onKapat={() => this.hakkinda.current.close()}
                    onKapandi={() => odaklan(byId(YUZEYLER.menu.trigger))}
                />
                <Bildirim {...durum.toast} />
            </>
        );
    }
}
