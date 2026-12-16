import React from 'react';
import Ikon from './Ikon';
import Satir from './Satir';

// The drawer with all sheets. `ekleme`: the same list, used to lay another year on the map.
// `yillar` (katmanListesi): a line on the years on the map; rows with a plus call onEkle.
export default function TumKatmanlar({
    acik, ekleme = false, sayiMetni, sekmeler, filtre, satirlar, yillar = null, onFiltre, onSec, onEkle, onDuzenle, onKapat
}) {
    return (
        <aside className="tumu" id="tumu" hidden={!acik} aria-labelledby="tumu-baslik">
            <header className="tumu__ust">
                <h2 className="tumu__baslik" id="tumu-baslik">{ekleme ? 'Başka yıl ekle' : 'Tüm katmanlar'}</h2>
                <span className="tumu__sayi" id="tumu-sayi" aria-live="polite">{sayiMetni}</span>
                <button type="button" className="dugme-ikon" aria-label={ekleme ? 'Eklemekten vazgeç' : 'Kapat'} onClick={onKapat}>
                    <Ikon ad="kapat" />
                </button>
            </header>
            {yillar ? (
                <div className="tumu__yillar">
                    <p className="tumu__yillar-metin" id="tumu-yillar" aria-live="polite">{yillar.metin}</p>
                    {yillar.duzenle ? (
                        <button type="button" className="tumu__duzenle" aria-label="Açık yılları düzenle" onClick={onDuzenle}>
                            Düzenle
                        </button>
                    ) : null}
                </div>
            ) : null}
            <div className="sekme" id="tumu-sekme" role="group" aria-label="Görüntü türü">
                {sekmeler.map(tab => (
                    <button
                        key={tab.id || 'hepsi'}
                        type="button"
                        className="sekme__dugme"
                        aria-pressed={filtre === tab.id ? 'true' : 'false'}
                        onClick={() => onFiltre(tab.id)}
                    >
                        {tab.ad}
                    </button>
                ))}
            </div>
            <ul className="liste liste--tumu" id="tumu-liste">
                {satirlar.map((item, index) => (
                    'ara' in item
                        ? <li key={'ara-' + index} className="liste__ara">{item.ara}</li>
                        : <Satir key={item.id} {...item} onSec={onSec} onEkle={onEkle} />
                ))}
            </ul>
        </aside>
    );
}
