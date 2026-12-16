import React from 'react';

export const KAYNAKLAR = [
    { href: 'https://www.mapbox.com/about/maps', metin: '© Mapbox' },
    { href: 'https://www.openstreetmap.org/copyright/', metin: '© OpenStreetMap' },
    { href: 'https://www.maxar.com/', metin: '© Maxar' },
    { href: 'https://www.mapbox.com/contribute/', metin: 'Haritayı düzelt' },
    { href: 'https://www.linkedin.com/in/ibrahimsaricicek/', metin: 'İbrahim SARIÇİÇEK' },
    { href: 'https://maplibre.org/', metin: 'MapLibre' },
];

// The map licences ask for the credits to be seen at first; after that they may fold behind the ©.
export const ILK_SURE = 5000;

// On roomy mouse screens the credits stand in full for the first seconds, or until the map is
// touched. Elsewhere (see the CSS) only the © button is shown, with everything in its panel.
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
        const { acik, onToggle } = this.props;
        const sinif = ['kaynak', this.state.ilk && 'ilk', acik && 'acik'].filter(Boolean).join(' ');
        return (
            <div className={sinif} id="kaynak" ref={this.kok}>
                <button type="button" className="kaynak__dugme" id="kaynak-dugme" aria-expanded={acik ? 'true' : 'false'} aria-controls="kaynak-metin" aria-label="Kaynaklar" onClick={onToggle}>©</button>
                <p className="kaynak__metin" id="kaynak-metin">
                    {KAYNAKLAR.map(kaynak => (
                        <a key={kaynak.href} href={kaynak.href} target="_blank" rel="noopener noreferrer">{kaynak.metin}</a>
                    ))}
                </p>
            </div>
        );
    }
}
