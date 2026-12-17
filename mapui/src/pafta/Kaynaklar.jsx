import React from 'react';

export const KAYNAKLAR = [
    { href: 'https://www.mapbox.com/about/maps', metin: '© Mapbox' },
    { href: 'https://www.openstreetmap.org/copyright/', metin: '© OpenStreetMap' },
    { href: 'https://www.maxar.com/', metin: '© Maxar' },
    { href: 'https://maplibre.org/', metin: 'MapLibre' },
    { href: 'https://www.mapbox.com/contribute/', metin: 'Haritayı düzelt' },
];

// The two people behind the site, last in the box: nearest to the button.
export const KISILER = [
    { href: 'https://www.linkedin.com/in/ibrahimsaricicek/', ad: 'İbrahim Sarıçiçek' },
    { href: 'https://www.linkedin.com/in/mertc6', ad: 'Ömer Mert Coşkun' },
];

export const TANITIM = 'Ankara’nın eski haritaları, planları ve hava fotoğrafları, bugünün uydu görüntüsünün üzerinde. '
    + 'Görüntüler internetten derlendi ve tek tek koordinatlandırıldı.';

// The map licences ask for the credits to be seen at first; after that they may fold behind the "i".
export const ILK_SURE = 5000;

const YENI_SEKME = { target: '_blank', rel: 'noopener noreferrer' };

/*
 * The "i" at the bottom right (r6) and the small box it opens above itself, not modal: what the
 * site is, the credits of the map (with "Hakkında", which opens the long story of the site) and
 * the two people behind it. It closes on the button, on a
 * press outside or on Escape (the "kaynak" surface). On roomy mouse screens the credits alone
 * stand beside the button for the first seconds, or until the map is touched.
 */
export default class Kaynaklar extends React.Component {
    state = { ilk: true };

    kok = React.createRef();

    componentDidMount() {
        this.sayac = setInterval(this.katla, ILK_SURE);
        document.addEventListener('pointerdown', this.disariDokunuldu, true);
        document.addEventListener('wheel', this.disariDokunuldu, { capture: true, passive: true });
    }

    componentWillUnmount() {
        this.birak();
    }

    birak() {
        clearInterval(this.sayac);
        document.removeEventListener('pointerdown', this.disariDokunuldu, true);
        document.removeEventListener('wheel', this.disariDokunuldu, { capture: true });
    }

    // Never folds under the pointer or the focus: the timer tries again later.
    katla = () => {
        const { current } = this.kok;
        if (current && current.matches(':hover, :focus-within')) return;
        this.birak();
        this.setState({ ilk: false });
    };

    disariDokunuldu = (event) => {
        if (this.kok.current && this.kok.current.contains(event.target)) return;
        this.birak();
        this.setState({ ilk: false });
    };

    render() {
        const { acik, onToggle, onHakkinda } = this.props;
        const sinif = ['kaynak', this.state.ilk && 'ilk', acik && 'acik'].filter(Boolean).join(' ');
        return (
            <div className={sinif} id="kaynak" ref={this.kok}>
                <button
                    type="button"
                    className="kaynak__dugme"
                    id="kaynak-dugme"
                    aria-expanded={acik ? 'true' : 'false'}
                    aria-controls="kaynak-metin"
                    aria-label="Hakkında ve kaynaklar"
                    title="Hakkında ve kaynaklar"
                    onClick={onToggle}
                >
                    <span className="kaynak__harf" aria-hidden="true">i</span>
                </button>
                <div className="kaynak__metin" id="kaynak-metin" role="region" aria-labelledby="bilgi-baslik">
                    <div className="bilgi__ust">
                        <h2 className="bilgi__baslik" id="bilgi-baslik">Harita Ankara</h2>
                        <p className="bilgi__metin">{TANITIM}</p>
                    </div>
                    <p className="bilgi__kaynak">
                        {KAYNAKLAR.map(kaynak => (
                            <a key={kaynak.href} href={kaynak.href} {...YENI_SEKME}>{kaynak.metin}</a>
                        ))}
                        {onHakkinda ? (
                            <button type="button" className="bilgi__hakkinda" id="kaynak-hakkinda" aria-haspopup="dialog" onClick={onHakkinda}>Hakkında</button>
                        ) : null}
                    </p>
                    <ul className="bilgi__kisiler">
                        {KISILER.map(kisi => (
                            <li key={kisi.href}>
                                <a className="bilgi__kisi" href={kisi.href} {...YENI_SEKME}>
                                    <span className="bilgi__ad">{kisi.ad}</span>
                                    <span className="bilgi__bag">LinkedIn</span>
                                </a>
                            </li>
                        ))}
                    </ul>
                </div>
            </div>
        );
    }
}
