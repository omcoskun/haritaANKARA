import React from 'react';
import './pafta.css';

import { createHarita } from './harita';
import { createDenetim } from './denetim';
import { cizilenler, comparing, createStore, duzen, layersOf, noticeOf, ordinalsOf, sagda, sagdakiler, secimler, stopOf } from './durum';
import { okuBaglanti, yazBaglanti } from './baglanti';
import { acilisBaglantisi } from './acilis';
import { AYARLAR } from './ayarlar';
import { isOffscreen, scaleBar } from './kamera';
import { KATALOG, STOPS, hintText, seciciEylemi } from './katalog';
import {
    araclarBilgisi, ayracBilgisi, baslikMetni, cetvelMetni, katmanBasligi, katmanGruplari, kunyeBilgisi,
    seciciBilgisi, uyariBilgisi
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
import Kunye, { kunyeAdi, yerelEylem } from './Kunye';
import Menu from './Menu';
import Secici from './Secici';
import Olcek from './Olcek';
import Paylas from './Paylas';
import Plaka from './Plaka';
import Pusula from './Pusula';
import Uyari from './Uyari';
import Yakinlik from './Yakinlik';
import { acikGoruntuler, noktaKaldir, noktaKapat, noktaSonuclari, noktaSor } from './durum';
import { baglaNoktaJesti, duyuruMetni, noktaDuraklari, noktaGruplari, noktaIsareti, noktaKaydirma, noktaSecimi, noktadakiler } from './NoktaSorgu';
import { NoktaFiltresi, NoktaSonuclari } from './NoktaSorguPaneli';

import { loadCorePlaces, loadStreetPlaces, placeContext } from '../services/gazetteerService';
import { shareOrCopyUrl } from '../services/shareService';
import { createUrlSync } from '../utils/urlSync';

const THIS_YEAR = new Date().getFullYear();
const IPUCU = hintText();
const PHONE = '(max-width: 767px)';
const YATAY = '(max-height: 480px) and (min-width: 640px)';
const SECICI_SOL = 16; // r5: the selector card stands over the caption, 16 px from the left

// A box in Katmanlar keeps the camera where the visitor looks, unless AYARLAR.katmandanYakinlas
// lets it fly to the sheet as the ruler does.
export const katmanSecenegi = ayar => (ayar && ayar.katmandanYakinlas ? {} : { camera: 'never' });

// [r5] The caption: the name without counts, what the selector offers ("Bölge seç"…) and the
// sheet on top of the print stack.
function kunyeOf(durum) {
    const bilgi = kunyeBilgisi(durum);
    const duz = duzen(durum);
    const sheets = layersOf(duz);
    const stop = stopOf(duz);
    return {
        ...bilgi,
        ad: kunyeAdi(sheets, bilgi.ad),
        eylem: seciciEylemi(stop) || yerelEylem(stop) || '',
        katman: sheets[sheets.length - 1] || (stop.layers && stop.layers[0]) || null
    };
}

// The years under the ruler's own, as the ruler marks them (of the side the ruler changes).
const alttakiler = durum => secimler(duzen(durum)).slice(0, -1).map(({ index, stop, layers }) => (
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
        this.state = { durum: this.store.get(), genislik: 0, yukseklik: 0, ortu: null, aralik: TUM_EN, yon: 0, egim: 0, tamEkran: null, olcek: null, telefon: false, yatay: false, kamera: 0, noktaDuyuru: '' };
        this.sahne = React.createRef();
        this.harita = React.createRef();
        this.haritaUst = React.createRef();
        this.hakkinda = React.createRef();
        this.isaret = React.createRef(); // the point query's mark
        this.noktaKaynagi = 'harita'; // where the point was asked from: 'menu' | 'harita'
        this.odakDonecek = false; // the surface closes on purpose: its trigger gets the focus
        this.seciciAcan = null; // what opened the picker (ruler, strip or caption) gets the focus back
    }

    componentDidMount() {
        // A plain visit opens on the 1924 map over Ulus; a shared link keeps its own view.
        const link = okuBaglanti(window.location.hash) || acilisBaglantisi(this.harita.current.clientWidth, this.ayarlar());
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
            onMove: move => {
                this.denetim.mapMoved(move);
                // The picker's "Göster" buttons follow what is in sight.
                if (this.store.get().surface === 'secici') this.setState(({ kamera }) => ({ kamera: kamera + 1 }));
            },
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
            onLinkChange: () => this.baglanti.schedule(),
            ayarlar: this.ayarlar()
        });
        this.unsubscribe = this.store.subscribe(durum => this.setState({ durum }));
        this.noktaKur();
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
        // The picker belongs to a year of several images; on any other it closes.
        if (durum.surface === 'secici' && !seciciBilgisi(durum)) this.denetim.closeSurface();
        if (durum.surface === 'buguneDon' && !(comparing(durum) && durum.sag)) this.denetim.closeSurface();
        this.aralikOlc();
        this.duzenle();
        this.noktaDegisti(once, durum);
        this.onizlemeleriHazirla(once, durum);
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

    // The site settings (ayarlar.js); a test may hand its own in as a prop.
    ayarlar() {
        return this.props.ayarlar || AYARLAR;
    }

    // How far the divider may go: to the ends of the sheets, as they lie on the screen now; the
    // whole map when the divider is not bound to them (AYARLAR.ayracSinirli false).
    aralikOlc() {
        const durum = this.store.get();
        const [from, to] = comparing(durum) && this.ayarlar().ayracSinirli ? this.map.span([...cizilenler(durum), ...sagdakiler(durum)]) : TUM_EN;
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
        // "Bugün’e dön" is the divider's own: it does not push the divider's tags aside.
        const ortu = kiyas && open && name !== 'buguneDon' ? {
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
        this.seciciPayi(stage, name === 'secici' ? open : null);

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

    // [r5] The open selector lives in the band and grows it upwards over the map, which keeps its
    // size (the map never jumps). What it covers of the stage lifts the scale, © and the Mapbox
    // logo above it (--secici-ust); on a computer the logo steps to the right of the card
    // (--secici-sag).
    seciciPayi(stage, kart) {
        const sahne = this.sahne.current;
        const ust = kart ? Math.max(0, Math.round(stage.bottom - kart.top)) : 0;
        const sag = kart && !this.state.telefon ? Math.max(0, Math.round(kart.right - stage.left)) : 0;
        const yaz = (ad, deger) => {
            const metin = deger ? `${deger}px` : '';
            if (sahne.style.getPropertyValue(ad) !== metin) {
                if (metin) sahne.style.setProperty(ad, metin);
                else sahne.style.removeProperty(ad);
            }
        };
        yaz('--secici-ust', ust);
        yaz('--secici-sag', sag);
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
        this.noktaBirak();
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
            const acan = once === 'secici' ? this.seciciAcan : null;
            if (!(acan && document.contains(acan) && odaklan(acan))) {
                // Katmanlar opens from the plate, the band or the menu (AYARLAR): with no button
                // of its own in sight, the menu's button takes the focus back.
                if (!odaklan(byId(YUZEYLER[once].trigger)) && once === 'tumu') odaklan(byId(YUZEYLER.menu.trigger));
            }
        }
        if (once === 'secici' && simdi !== 'secici') this.seciciAcan = null;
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
        this.setState({ genislik: this.sahne.current.clientWidth, telefon: matches(PHONE), yatay: matches(YATAY) });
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

    // The picker opens from the ruler, the strip or the caption, and goes back to it. r6: only
    // while the band shows the caption (AYARLAR.bantKunye); otherwise the list holds a year's images.
    seciciDegistir = () => {
        if (this.store.get().surface === 'secici') {
            this.kapat();
            return;
        }
        if (!this.ayarlar().bantKunye) return;
        if (!seciciBilgisi(this.store.get())) return;
        const active = document.activeElement;
        this.seciciAcan = active && active !== document.body ? active : null;
        this.denetim.openSurface('secici');
    };

    // Is the image out of sight? The picker then offers "Göster".
    disarida = layer => {
        const cov = this.map && this.map.coverage ? this.map.coverage([layer]) : null;
        return Boolean(cov) && isOffscreen(cov);
    };

    // "Göster": show the image and bring it into view; on a phone the panel steps aside first.
    seciciGoster = id => {
        if (this.state.telefon) this.kapat();
        this.denetim.selectSheets([id], { camera: 'never' });
        this.denetim.showSheet(id);
    };

    // "Karşılaştır" and "Bugün’e dön" close what they were pressed in.
    seciciKiyas = id => {
        this.odakDonecek = true;
        this.denetim.compareWith(id);
    };

    bugune = () => {
        this.odakDonecek = true;
        this.denetim.buguneDon();
    };

    tusaBasildi = event => {
        if (event.key !== 'Escape') return;
        if (!this.store.get().surface) {
            this.noktaEscape(event);
            return;
        }
        event.preventDefault();
        this.kapat();
    };

    basildi = event => {
        const { surface } = this.store.get();
        if (!surface) return;
        const { node, trigger, alan } = YUZEYLER[surface];
        const parts = { node: byId(node), trigger: byId(trigger), alan: alan ? byId(alan) : null };
        if (disariBasildi(surface, event.target, parts)) this.denetim.closeSurface();
    };

    // ---- the point query (design E) --------------------------------------------------------
    // Asking never changes the sheets or the camera: it opens the results, marks the point and
    // filters the ruler. A chosen row goes through the controller like any other choice.

    noktaKur() {
        const harita = this.map && this.map.map;
        if (!harita || typeof harita.getCanvas !== 'function') return;
        this.noktaJestiBirak = baglaNoktaJesti({
            hedef: harita.getCanvas(),
            map: harita,
            onSorgu: yer => this.noktayiSor(yer, 'harita')
        });
        this.isaretci = noktaIsareti(harita, this.isaret.current);
    }

    noktaBirak() {
        if (this.noktaJestiBirak) this.noktaJestiBirak();
        if (this.isaretci) this.isaretci.birak();
        this.noktaJestiBirak = null;
        this.isaretci = null;
    }

    noktayiSor = ({ lng, lat }, kaynak) => {
        this.noktaKaynagi = kaynak;
        const idler = noktadakiler(lng, lat);
        // Said once per question, even when the answer is the same as the last one.
        const metin = duyuruMetni(noktaGruplari(idler));
        const once = this.state.noktaDuyuru || '';
        this.setState({ noktaDuyuru: once.trim() === metin && !once.endsWith('\u00a0') ? `${metin}\u00a0` : metin });
        this.store.set(noktaSor(lng, lat, idler));
    };

    // "Merkezdeki yılları göster" in the menu: the middle of the map, for the keyboard.
    merkeziSor = () => {
        const view = this.map.view();
        const center = view && view.center;
        if (!center) return;
        const lng = Array.isArray(center) ? center[0] : center.lng;
        const lat = Array.isArray(center) ? center[1] : center.lat;
        this.noktayiSor({ lng, lat }, 'menu');
    };

    noktaSec = id => {
        this.denetim.selectSheets([id], { camera: 'never' });
        this.odakDonecek = true; // to the "Bu nokta" control
        this.store.set(noktaKapat(this.store.get()));
    };

    noktaSonuclariniAc = () => {
        this.store.set(noktaSonuclari(this.store.get()));
    };

    // The filter goes, and with it the mark; the sheets, the camera and the divider stay. The
    // keyboard goes back to where the question came from.
    noktaFiltresiniKaldir = () => {
        if (!this.store.get().nokta && this.store.get().surface !== 'nokta') return;
        this.odakDonecek = false;
        this.store.set(noktaKaldir(this.store.get()));
        this.setState({ noktaDuyuru: '' });
        if (this.noktaKaynagi === 'menu') odaklan(byId(YUZEYLER.menu.trigger));
        else this.haritayaOdaklan();
    };

    // Escape with nothing open: the second Escape after the results, it takes the filter away.
    noktaEscape(event) {
        if (!this.store.get().nokta || event.defaultPrevented) return;
        if (this.hakkinda.current && this.hakkinda.current.open) return;
        event.preventDefault();
        this.noktaFiltresiniKaldir();
    }

    noktaDegisti(once, durum) {
        if (once.nokta !== durum.nokta && this.isaretci) this.isaretci.goster(durum.nokta);
        if (!durum.nokta) return;
        const acik = durum.surface === 'nokta';
        // A new question while the results were open already: the heading speaks for it again.
        if (acik && once.surface === 'nokta' && once.nokta !== durum.nokta) odaklan(byId('nokta-baslik'));
        // The point stays in sight: under the results while they are open, and after them.
        if (acik !== (once.surface === 'nokta') || once.nokta !== durum.nokta) this.noktayiGoster();
    }

    // Moves the map only as much as the point needs to keep PAY px from the edges and from what
    // lies over the map; never a fit to the sheet.
    noktayiGoster() {
        const { nokta } = this.store.get();
        const harita = this.map && this.map.map;
        const kap = this.harita.current;
        if (!nokta || !harita || !kap || typeof harita.project !== 'function') return;
        const kutu = kap.getBoundingClientRect();
        if (!kutu.width || !kutu.height) return;
        const engeller = ['plaka', 'nokta-filtre', 'arama', 'menu', 'nokta', 'ayrac-tutamak', 'yakinlik', 'paylas-dugme']
            .map(byId)
            .filter(el => el && !el.hidden && el.offsetParent !== null)
            .map(el => el.getBoundingClientRect())
            .filter(r => r.width > 0 && r.height > 0)
            .map(r => ({ left: r.left - kutu.left, top: r.top - kutu.top, right: r.right - kutu.left, bottom: r.bottom - kutu.top }));
        const yer = harita.project([nokta.lng, nokta.lat]);
        const { dx, dy } = noktaKaydirma(yer, { width: kutu.width, height: kutu.height }, engeller);
        if (!dx && !dy) return;
        harita.panBy([-dx, -dy], { duration: matches('(prefers-reduced-motion: reduce)') ? 0 : 300 });
    }

    // E.6: while a point filters them, the ruler and the strip list only the years that hold it
    // (and today). The year the ruler stood on when the point was asked stays on the ruler although
    // it holds no match: a range always stands somewhere, and nothing is chosen behind the
    // visitor's back. Kept for the life of the filter, so a drag never rebuilds the ruler under the
    // finger; rebuilt only when the year is changed elsewhere to one the ruler lacks.
    noktaBandi(durum, index) {
        const { nokta } = durum;
        if (!nokta) {
            this.bant = null;
            return null;
        }
        const once = this.bant;
        if (once && once.nokta === nokta && (!once.cetvel || once.cetvel.yerel(index) !== -1)) return once;
        const serit = noktaDuraklari(nokta.idler, STOPS);
        const tut = serit && serit.yerel(index) === -1 ? index : null;
        this.bant = { nokta, serit, cetvel: tut === null ? serit : noktaDuraklari(nokta.idler, STOPS, tut) };
        return this.bant;
    }

    // A year settled on the filtered ruler or strip shows the images there that hold the point:
    // the visitor's own pick if it does, otherwise the matches. The camera stays on the point.
    noktaYili = (index, info) => {
        const eslesen = this.bant && this.bant.serit ? this.bant.serit.eslesen(index) : [];
        if (!info.final || !eslesen.length) {
            this.denetim.commit(index, info);
            return;
        }
        const duz = duzen(this.store.get());
        this.denetim.selectSheets(noktaSecimi(eslesen, duz.picks && duz.picks[STOPS[index].key]), { camera: 'never', kume: true });
    };

    // ---- small pictures --------------------------------------------------------------------

    // The small pictures follow the ruler: the open images and the years next to them
    // (denetim.prefetchAll), asked for again whenever the year or the side changes.
    onizlemeleriHazirla(once, durum) {
        if (!durum.ready || !this.denetim || typeof this.denetim.prefetchAll !== 'function') return;
        if (once.index === durum.index && once.sag === durum.sag && once.taraf === durum.taraf && once.ready) return;
        this.denetim.prefetchAll();
    }

    // ---- actions that need more than the controller ----------------------------------------

    uyariDugmesi = () => {
        if (noticeOf(this.store.get()) === 'hata') this.denetim.retry();
        else this.denetim.showSheets();
    };

    // Opened from the menu or from the "i" box: the focus goes back to the button it came from.
    hakkindaAc = () => {
        const { surface } = this.store.get();
        this.hakkindaDonus = YUZEYLER[surface === 'kaynak' ? 'kaynak' : 'menu'].trigger;
        this.denetim.closeSurface();
        this.hakkinda.current.showModal();
    };

    render() {
        const { durum, genislik } = this.state;
        const { surface } = durum;
        const stop = stopOf(durum);
        const duz = duzen(durum);
        const uyari = uyariBilgisi(durum);
        const araclar = araclarBilgisi(durum);
        const secici = seciciBilgisi(durum, { disarida: this.disarida });
        const kiyasta = comparing(durum);
        const ayar = this.ayarlar();
        const tarafEki = kiyasta ? (sagda(durum) ? ', sağ taraf' : ', sol taraf') : '';
        const cetvelAdi = `Zaman cetveli${tarafEki}`;
        // r6: the band is the years alone (and Karşılaştır) on one line, unless a setting brings
        // back the caption and its r5 grid. r9: the years are the proportional ruler from 768 px
        // and the belt on a phone (CSS), or the belt at every width (bant--serit).
        const bantSinifi = [
            'bant',
            ayar.oransalCetvel ? '' : 'bant--serit',
            ayar.bantKunye ? '' : 'bant--sade',
            durum.loading ? 'yukleniyor' : ''
        ].filter(Boolean).join(' ');
        const konum = sinirla(durum.divider, genislik, this.state.aralik);
        const nokta = durum.nokta ? noktaGruplari(durum.nokta.idler) : [];
        // E.6: the ruler's and the strip's own stops while a point filters them (null: all).
        const bant = this.noktaBandi(durum, duz.index);
        const cetvelBandi = bant && bant.cetvel;
        const seritBandi = bant && bant.serit;
        const altlar = alttakiler(durum);
        const yerelAltlar = b => (b ? altlar.map(alt => ({ ...alt, index: b.yerel(alt.index) })).filter(alt => alt.index !== -1) : altlar);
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
                                menuGorunur={ayar.menuGorunur}
                                plakaYazi={ayar.plakaYazi}
                                menuAcik={surface === 'menu'}
                                onMenu={() => this.degistir('menu')}
                                katmanAcik={cekmece(surface)}
                                acikSayi={araclar.sayi}
                                katmanEtiketi={araclar.etiket}
                                onKatman={() => this.degistir('tumu')}
                                onAra={() => this.denetim.openSurface('arama')}
                            />
                            <NoktaFiltresi
                                gorunur={Boolean(durum.nokta) && !['nokta', 'menu', 'arama'].includes(surface)}
                                gruplar={nokta}
                                onAc={this.noktaSonuclariniAc}
                                onKaldir={this.noktaFiltresiniKaldir}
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
                            {ayar.menuGorunur ? (
                            <Menu
                                acik={surface === 'menu'}
                                sayi={KATALOG.length}
                                tamEkran={this.state.tamEkran}
                                onTumu={() => this.denetim.openSurface('tumu')}
                                onKonum={() => this.denetim.locate()}
                                onMerkez={this.merkeziSor}
                                onBaslangic={this.baslangic}
                                onTamEkran={this.tamEkranDegistir}
                                onUzaklastir={uzaklastir}
                                onYakinlastir={yakinlastir}
                                onHakkinda={this.hakkindaAc}
                            />
                            ) : null}
                        </header>

                        <div className="kose">
                            {ayar.yakinlikDugmeleri
                                ? <Yakinlik onYakinlastir={yakinlastir} onUzaklastir={uzaklastir} />
                                : null}
                            <Paylas onPaylas={() => this.denetim.shareLink()} />
                            <Pusula yon={this.state.yon} egim={this.state.egim} onDuzle={this.duzle} />
                        </div>

                        <div id="harita" className="harita" ref={this.harita} />
                        <div id="harita-ust" className="harita harita--ust" hidden aria-hidden="true" ref={this.haritaUst} />
                        <div className="isaret-nokta" id="isaret-nokta" hidden aria-hidden="true" ref={this.isaret} />

                        <Ayrac
                            acik={kiyasta}
                            konum={konum}
                            genislik={genislik}
                            aralik={this.state.aralik}
                            yukseklik={this.state.yukseklik}
                            ortu={this.state.ortu}
                            bilgi={ayracBilgisi(durum)}
                            bugunAcik={surface === 'buguneDon'}
                            onTaraf={taraf => this.denetim.setTaraf(taraf)}
                            onBugunAc={() => this.degistir('buguneDon')}
                            onBugun={this.bugune}
                            onKonum={divider => this.denetim.setDivider(divider)}
                            onBitti={() => this.denetim.dividerDone()}
                        />

                        <div className="alt" id="alt">
                            <div className="alt__sol">
                                <Uyari {...uyari} onDugme={this.uyariDugmesi} />
                                <a className="mapbox-logo" id="mapbox-logo" href="https://www.mapbox.com/" target="_blank" rel="noopener noreferrer" aria-label="Mapbox"> </a>
                            </div>
                            <div className="alt__sag">
                                {ayar.olcekGorunur ? <Olcek olcek={this.state.olcek} /> : null}
                                <Kaynaklar acik={surface === 'kaynak'} onToggle={() => this.degistir('kaynak')} onHakkinda={this.hakkindaAc} />
                            </div>
                        </div>

                        {durum.nokta ? (
                            <NoktaSonuclari
                                acik={surface === 'nokta'}
                                gruplar={nokta}
                                secili={acikGoruntuler(durum)}
                                onSec={this.noktaSec}
                                onKapat={this.kapat}
                                onKaldir={this.noktaFiltresiniKaldir}
                            />
                        ) : null}
                        <p className="gizli-baslik" id="nokta-duyuru" role="status">{this.state.noktaDuyuru}</p>

                        <Katmanlar
                            acik={cekmece(surface)}
                            gruplar={katmanGruplari(durum)}
                            baslik={katmanBasligi(durum)}
                            onDegistir={id => this.denetim.toggleSheet(id, katmanSecenegi(ayar))}
                            onOpak={(id, value) => this.denetim.setOpacity(value, id)}
                            onHepsiniKapat={() => this.denetim.clearSheets()}
                            onKapat={this.kapat}
                        />
                    </main>

                    <footer className={bantSinifi} id="bant">
                        <div className="bant__ilerleme" id="ilerleme" aria-hidden="true" />
                        {ayar.bantKunye ? <Kunye {...kunyeOf(durum)} acik={surface === 'secici'} onAc={this.seciciDegistir} /> : null}
                        {ayar.oransalCetvel ? (
                        <Cetvel
                            key={cetvelBandi ? `nokta-${cetvelBandi.anahtar}` : 'tum'}
                            stops={cetvelBandi ? cetvelBandi.stops : STOPS}
                            thisYear={THIS_YEAR}
                            index={cetvelBandi ? cetvelBandi.yerel(duz.index) : duz.index}
                            picks={ordinalsOf(duz)}
                            alttakiler={yerelAltlar(cetvelBandi)}
                            valueText={cetvelMetni(durum)}
                            label={cetvelAdi}
                            onOpen={this.seciciDegistir}
                            onPreview={index => this.denetim.preview(cetvelBandi ? cetvelBandi.kuresel(index) : index)}
                            onCommit={(index, info) => this.noktaYili(cetvelBandi ? cetvelBandi.kuresel(index) : index, info)}
                            onEngage={() => this.denetim.prefetchAll()}
                        />
                        ) : null}
                        <YilSeridi
                            stops={seritBandi ? seritBandi.stops : STOPS}
                            index={seritBandi ? seritBandi.yerel(duz.index) : duz.index}
                            alttakiler={yerelAltlar(seritBandi).map(alt => alt.index)}
                            ad={`Yıllar${tarafEki}`}
                            secici={surface === 'secici'}
                            onSec={index => this.noktaYili(seritBandi ? seritBandi.kuresel(index) : index, { final: true })}
                            onAc={ayar.bantKunye ? this.seciciDegistir : undefined}
                            onEngage={() => this.denetim.prefetchAll()}
                        />
                        <Araclar
                            bugun={stop.kind === 'today'}
                            ipucuEk={IPUCU}
                            kiyas={kiyasta}
                            katmanAcik={cekmece(surface)}
                            acikSayi={araclar.sayi}
                            katmanEtiketi={araclar.etiket}
                            onKiyas={() => this.denetim.toggleCompare()}
                            onKatman={() => this.degistir('tumu')}
                            bantKatmanlar={ayar.bantKatmanlar}
                            bantIpucu={ayar.bantIpucu}
                            katmanKimlik={ayar.menuGorunur ? 'katman-dugme' : 'katman-dugme-bant'}
                        />
                        {/* r5: the selector grows the band upwards; the ruler stays at the bottom. */}
                        {ayar.bantKunye ? (
                        <Secici
                            acik={surface === 'secici'}
                            bilgi={secici}
                            telefon={this.state.telefon}
                            yatay={this.state.yatay}
                            sol={SECICI_SOL}
                            onSatir={id => this.denetim.selectSheets([id], { camera: 'never' })}
                            onGoster={this.seciciGoster}
                            onTumu={() => (secici && secici.tumu && secici.tumu.ids
                                ? this.denetim.selectSheets(secici.tumu.ids, { camera: 'never', kume: true })
                                : this.denetim.selectTogether(duz.index, { camera: 'never' }))}
                            onKiyas={this.seciciKiyas}
                            onBugun={this.bugune}
                            onKapat={this.kapat}
                            onResim={id => this.denetim.resmeGit(id)}
                            onVurgu={id => this.denetim.vurgula(id)}
                            onOrtu={ortu => this.denetim.seciciOrtusu(ortu)}
                        />
                        ) : null}
                    </footer>
                </div>

                <Hakkinda
                    kutu={this.hakkinda}
                    onKapat={() => this.hakkinda.current.close()}
                    onKapandi={() => odaklan(byId(this.hakkindaDonus || YUZEYLER.menu.trigger))}
                />
                <Bildirim {...durum.toast} />
            </>
        );
    }
}
