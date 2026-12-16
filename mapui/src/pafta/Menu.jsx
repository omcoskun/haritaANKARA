import React from 'react';
import Ikon from './Ikon';

/*
 * The menu under the title plate.
 *   tamEkran       true / false; null where the browser cannot go full screen (the row is left out)
 */
export default function Menu({
    acik, sayi, tamEkran = null,
    onTumu, onKonum, onMerkez, onBaslangic, onTamEkran, onUzaklastir, onYakinlastir, onHakkinda
}) {
    return (
        <nav className="menu" id="menu" hidden={!acik} aria-label="Menü">
            <button type="button" className="menu__satir" id="m-tumu" onClick={onTumu}>
                <Ikon ad="katman" />
                <span>Katmanlar</span>
                <span className="menu__ek" id="m-tumu-sayi">{String(sayi)}</span>
            </button>
            <button type="button" className="menu__satir" id="m-konum" onClick={onKonum}>
                <Ikon ad="konum" />
                <span>Konumuma git</span>
            </button>
            <button
                type="button"
                className="menu__satir"
                id="m-merkez"
                aria-label="Harita merkezini hangi yıllarda görebilirim?"
                onClick={onMerkez}
            >
                <Ikon ad="cerceve" />
                <span>Merkezdeki yılları göster</span>
            </button>
            <button type="button" className="menu__satir" id="m-baslangic" onClick={onBaslangic}>
                <Ikon ad="ev" />
                <span>Bütün şehir</span>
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
