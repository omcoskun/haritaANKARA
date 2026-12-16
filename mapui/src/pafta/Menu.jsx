import React from 'react';
import Ikon from './Ikon';

// The kinds of today's names, in the order of LABEL_GROUPS (labelsService.js), with the short
// names the menu shows. Shown under the switch while it is on.
export const ETIKET_GRUPLARI = [
    { id: 'ilce', ad: 'İlçeler' },
    { id: 'semt', ad: 'Mahalle ve semtler' },
    { id: 'street', ad: 'Cadde ve bulvarlar' },
    { id: 'yapi', ad: 'Önemli yapılar' }
];

/*
 * The menu under the title plate.
 *   gruplar        { ilce: true, ... }: which kinds of today's names are drawn
 *   tamEkran       true / false; null where the browser cannot go full screen (the row is left out)
 */
export default function Menu({
    acik, sayi, etiketler, gruplar = {}, tamEkran = null,
    onTumu, onEtiket, onGrup, onKonum, onBaslangic, onTamEkran, onUzaklastir, onYakinlastir, onHakkinda
}) {
    return (
        <nav className="menu" id="menu" hidden={!acik} aria-label="Menü">
            <button type="button" className="menu__satir" id="m-tumu" onClick={onTumu}>
                <Ikon ad="katman" />
                <span>Tüm katmanlar</span>
                <span className="menu__ek" id="m-tumu-sayi">{String(sayi)}</span>
            </button>
            <button
                type="button"
                className="menu__satir"
                id="m-etiket"
                role="switch"
                aria-checked={etiketler ? 'true' : 'false'}
                onClick={onEtiket}
            >
                <Ikon ad="etiket" />
                <span>Bugünün yer adları</span>
                <span className="anahtar" aria-hidden="true" />
            </button>
            {etiketler ? (
                <div className="menu__gruplar" id="m-gruplar" role="group" aria-label="Gösterilecek yer adları">
                    {ETIKET_GRUPLARI.map(grup => (
                        <button
                            key={grup.id}
                            type="button"
                            className="menu__secenek"
                            id={`m-grup-${grup.id}`}
                            role="checkbox"
                            aria-checked={gruplar[grup.id] === false ? 'false' : 'true'}
                            onClick={() => onGrup(grup.id)}
                        >
                            <span className="kutu" aria-hidden="true"><Ikon ad="tik" /></span>
                            <span>{grup.ad}</span>
                        </button>
                    ))}
                </div>
            ) : null}
            <button type="button" className="menu__satir" id="m-konum" onClick={onKonum}>
                <Ikon ad="konum" />
                <span>Konumuma git</span>
            </button>
            <button type="button" className="menu__satir" id="m-baslangic" onClick={onBaslangic}>
                <Ikon ad="ev" />
                <span>Başlangıç görünümü</span>
            </button>
            {tamEkran === null ? null : (
                <button
                    type="button"
                    className="menu__satir"
                    id="m-tamekran"
                    role="switch"
                    aria-checked={tamEkran ? 'true' : 'false'}
                    onClick={onTamEkran}
                >
                    <Ikon ad={tamEkran ? 'tamekran-cik' : 'tamekran'} />
                    <span>Tam ekran</span>
                    <span className="anahtar" aria-hidden="true" />
                </button>
            )}
            <div className="menu__satir menu__satir--yakinlik" id="m-yakinlik" role="group" aria-label="Yakınlık">
                <span>Yakınlık</span>
                <span className="menu__cift">
                    <button
                        type="button"
                        className="dugme-ikon dugme-ikon--cizgili"
                        id="m-eksi"
                        aria-label="Uzaklaştır"
                        onClick={onUzaklastir}
                    >
                        <Ikon ad="eksi" />
                    </button>
                    <button
                        type="button"
                        className="dugme-ikon dugme-ikon--cizgili"
                        id="m-arti"
                        aria-label="Yakınlaştır"
                        onClick={onYakinlastir}
                    >
                        <Ikon ad="arti" />
                    </button>
                </span>
            </div>
            <button type="button" className="menu__satir" id="m-hakkinda" onClick={onHakkinda}>
                <Ikon ad="bilgi" />
                <span>Hakkında</span>
            </button>
        </nav>
    );
}
