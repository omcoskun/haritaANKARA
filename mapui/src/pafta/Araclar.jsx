import React from 'react';
import Ikon from './Ikon';

// The tools at the end of the band: the compare line (over an old sheet, and all through a
// comparison) and the list of layers, always there. Today shows a hint in place of the compare
// button, never during a comparison. The badge counts the images open on both sides.
export default function Araclar({
    bugun, ipucuEk, kiyas, katmanAcik, acikSayi = 0, katmanEtiketi = '', onKiyas, onKatman
}) {
    const ipucu = bugun && !kiyas;
    return (
        <div className="araclar" id="araclar">
            <p className="ipucu" id="ipucu" hidden={!ipucu}>
                <span className="ipucu__ok" aria-hidden="true">←</span>
                <span>
                    <strong>Bir yıl seçin, eski Ankara’yı görün.</strong>{' '}
                    <span className="ipucu__ek" id="ipucu-ek">{ipucuEk}</span>
                </span>
            </p>
            <div className="arac-grup" id="arac-grup">
                <div className="arac-dizi">
                    {ipucu ? null : (
                        <button
                            type="button"
                            className="arac"
                            id="kiyas-dugme"
                            aria-pressed={kiyas ? 'true' : 'false'}
                            aria-label="Karşılaştır"
                            title={kiyas ? 'Karşılaştırmayı kapat' : 'Bugünle karşılaştır'}
                            onClick={onKiyas}
                        >
                            <Ikon ad="kiyas" />
                            <span className="arac__ad">Karşılaştır</span>
                        </button>
                    )}
                    <button
                        type="button"
                        className="arac arac--katman"
                        id="katman-dugme"
                        aria-expanded={katmanAcik ? 'true' : 'false'}
                        aria-controls="tumu"
                        aria-label={katmanEtiketi || (acikSayi ? `Katmanlar, ${acikSayi} görüntü açık.` : 'Katmanlar')}
                        title="Katmanlar"
                        onClick={onKatman}
                    >
                        <Ikon ad="katman" />
                        <span className="arac__ad arac__ad--hep">Katmanlar</span>
                        {acikSayi > 1 ? <span className="arac__rozet" aria-hidden="true">{acikSayi}</span> : null}
                    </button>
                </div>
            </div>
        </div>
    );
}
