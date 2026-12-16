import React from 'react';
import Ikon from './Ikon';

export default function Araclar({ bugun, ipucuEk, kiyas, opakAcik, opakDegisik, secimSayisi = 1, bilgiAcik, onKiyas, onOpak, onBilgi }) {
    return (
        <div className="araclar" id="araclar">
            <p className="ipucu" id="ipucu" hidden={!bugun}>
                <span className="ipucu__ok" aria-hidden="true">←</span>
                <span>
                    <strong>Bir yıl seçin, eski Ankara’yı görün.</strong>{' '}
                    <span className="ipucu__ek" id="ipucu-ek">{ipucuEk}</span>
                </span>
            </p>
            <div className="arac-grup" id="arac-grup" hidden={bugun}>
                <div className="arac-dizi">
                    <button
                        type="button"
                        className="arac"
                        id="kiyas-dugme"
                        aria-pressed={kiyas ? 'true' : 'false'}
                        aria-label="Karşılaştır"
                        title="Bugünle karşılaştır"
                        onClick={onKiyas}
                    >
                        <Ikon ad="kiyas" />
                        <span className="arac__ad">Karşılaştır</span>
                    </button>
                    <button
                        type="button"
                        className={opakDegisik ? 'arac arac--opak degisik' : 'arac arac--opak'}
                        id="opak-dugme"
                        aria-expanded={opakAcik ? 'true' : 'false'}
                        aria-controls="opak-kart"
                        aria-label={secimSayisi > 1 ? `Görünürlük, ${secimSayisi} seçim` : 'Görünürlük'}
                        title="Görünürlük"
                        onClick={onOpak}
                    >
                        <Ikon ad="opak" />
                        {secimSayisi > 1 ? <span className="arac__rozet" aria-hidden="true">{secimSayisi}</span> : null}
                        <span className="arac__ad">Görünürlük</span>
                    </button>
                    <button
                        type="button"
                        className="arac"
                        id="bilgi-dugme"
                        aria-expanded={bilgiAcik ? 'true' : 'false'}
                        aria-controls="bilgi-kart"
                        aria-label="Bilgi"
                        title="Bu görüntü hakkında"
                        onClick={onBilgi}
                    >
                        <Ikon ad="bilgi" />
                        <span className="arac__ad">Bilgi</span>
                    </button>
                </div>
            </div>
        </div>
    );
}
