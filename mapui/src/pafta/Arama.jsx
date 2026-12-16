import React from 'react';
import Ikon from './Ikon';

// Decoded places carry an OSM id; fixtures without one fall back to the fields that identify them.
function yerKimligi(place) {
    if (!place) return '';
    if (place.osm !== undefined && place.osm !== null && String(place.osm) !== '') {
        return `osm:${place.osm}`;
    }
    const center = Array.isArray(place.center) ? place.center : [];
    return `yer:${place.name || ''}|${place.type || ''}|${center[0]}|${center[1]}`;
}

function ayniYer(a, b) {
    if (!a || !b) return false;
    if (a === b) return true;
    return yerKimligi(a) === yerKimligi(b);
}

export default class Arama extends React.Component {
    constructor(props) {
        super(props);
        this.state = { sorgu: '', secili: null };
        this.sonGorunen = '';
        this.degisti = this.degisti.bind(this);
        this.tusaBas = this.tusaBas.bind(this);
        this.gonder = this.gonder.bind(this);
    }

    sonuclar() {
        const q = this.state.sorgu.trim();
        return q && this.props.durum === 'hazir' ? this.props.ara(q) : [];
    }

    seciliIndex(results = this.sonuclar()) {
        const { secili } = this.state;
        if (!secili) return -1;
        const sameObject = results.indexOf(secili);
        if (sameObject >= 0) return sameObject;
        return results.findIndex(place => ayniYer(secili, place));
    }

    aktifGoster(results = this.sonuclar()) {
        const index = this.seciliIndex(results);
        const place = index >= 0 ? results[index] : null;
        const key = place ? `${index}\u0000${yerKimligi(place)}` : '';
        if (key === this.sonGorunen) return;
        this.sonGorunen = key;
        if (index < 0 || typeof document === 'undefined' || typeof document.getElementById !== 'function') return;
        const option = document.getElementById(`sonuc-${index}`);
        if (option && typeof option.scrollIntoView === 'function') {
            option.scrollIntoView({ block: 'nearest' });
        }
    }

    degisti(event) {
        this.sonGorunen = '';
        this.setState({ sorgu: event.target.value, secili: null });
    }

    tusaBas(event) {
        if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
        const results = this.sonuclar();
        if (!results.length) return;
        event.preventDefault();
        const current = this.seciliIndex(results);
        const step = event.key === 'ArrowDown' ? 1 : -1;
        const next = current < 0
            ? (step > 0 ? 0 : results.length - 1)
            : (current + step + results.length) % results.length;
        this.setState({ secili: results[next] });
    }

    gonder(event) {
        event.preventDefault();
        const results = this.sonuclar();
        const index = this.seciliIndex(results);
        const place = results[index >= 0 ? index : 0];
        if (place) {
            this.props.onSec(place);
        }
    }

    componentDidUpdate(prevProps) {
        if (prevProps.acik && !this.props.acik) {
            this.sonGorunen = '';
            this.setState({ sorgu: '', secili: null });
            return;
        }
        const results = this.sonuclar();
        if (this.state.secili && this.seciliIndex(results) < 0) {
            this.sonGorunen = '';
            this.setState({ secili: null });
            return;
        }
        this.aktifGoster(results);
    }

    render() {
        const { acik, durum, sokaklar, baglam, onSec, onKapat } = this.props;
        const { sorgu } = this.state;
        const results = this.sonuclar();
        const imlec = this.seciliIndex(results);
        const q = sorgu.trim();
        let not = '';
        if (durum === 'hata') {
            not = 'Yer listesi yüklenemedi.';
        } else if (q && durum !== 'hazir') {
            not = 'Yükleniyor…';
        } else if (q && results.length === 0) {
            not = 'Sonuç bulunamadı.';
            if (sokaklar === 'yukleniyor') not = 'Sokaklar aranıyor…';
            else if (sokaklar === 'hata') not = 'Sonuç bulunamadı. Sokak listesi yüklenemedi.';
        }

        return (
            <form className="arama" id="arama" role="search" hidden={!acik} autoComplete="off" onSubmit={this.gonder}>
                <div className="arama__satir">
                    <Ikon ad="ara" />
                    <input type="search" id="arama-girdi" className="arama__girdi" role="combobox" placeholder="Mahalle, semt, cadde…" aria-label="Yer ara" aria-autocomplete="list" aria-controls="arama-sonuc" aria-expanded={results.length > 0 ? 'true' : 'false'} aria-activedescendant={imlec >= 0 ? `sonuc-${imlec}` : undefined} enterkeyhint="search" spellCheck="false" value={sorgu} onChange={this.degisti} onKeyDown={this.tusaBas} />
                    <button type="button" className="dugme-ikon" id="arama-kapat" aria-label="Aramayı kapat" onClick={onKapat}><Ikon ad="kapat" /></button>
                </div>
                <ul className="arama__sonuc" id="arama-sonuc" role="listbox" aria-label="Arama sonuçları">
                    {results.map((place, index) => (
                        <li role="option" id={`sonuc-${index}`} className="arama__secenek" aria-selected={index === imlec ? 'true' : 'false'} key={`${index}-${place.name}`} onClick={() => onSec(place)}>
                            <span className="arama__ad">{place.name}</span>
                            <span className="arama__baglam">{baglam(place)}</span>
                        </li>
                    ))}
                </ul>
                <p className="arama__not" id="arama-not" role="status">{not}</p>
            </form>
        );
    }
}
