import React from 'react';
import Ikon from './Ikon';

export default function Menu({ acik, sayi, etiketler, onTumu, onEtiket, onKonum, onUzaklastir, onYakinlastir, onHakkinda }) {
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
            <button type="button" className="menu__satir" id="m-konum" onClick={onKonum}>
                <Ikon ad="konum" />
                <span>Konumuma git</span>
            </button>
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
