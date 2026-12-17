import React from 'react';
import Ikon from './Ikon';
import { katmanAdi } from './Plaka';

// The tools at the end of the band. r6: "Karşılaştır" alone, an icon over its word on a phone
// and beside it on a computer; pressed, paper-2 and a kiremit line under the word. Today, with
// nothing to compare, it is not drawn, and with nothing else to draw the tools draw nothing.
// The settings bantKatmanlar and bantIpucu (ayarlar.js) bring back the r5 "Katmanlar" button
// and the hint that stood in place of the compare button. acikSayi is only spoken (the layer
// button's name), and so is the hint's ipucuEk ("37 görüntü, en eskisi 1924.", hidden from
// sight by pafta.css). katmanKimlik: the plate owns #katman-dugme unless the menu is back.
export default function Araclar({
    bugun, ipucuEk, kiyas, katmanAcik, acikSayi = 0, katmanEtiketi = '', onKiyas, onKatman,
    bantKatmanlar = false, bantIpucu = false, katmanKimlik = 'katman-dugme'
}) {
    const bos = bugun && !kiyas;
    if (bos && !bantKatmanlar && !bantIpucu) return null;
    return (
        <div className="araclar" id="araclar">
            {bantIpucu ? (
                <p className="ipucu" id="ipucu" hidden={!bos}>
                    <span className="ipucu__ok" aria-hidden="true">←</span>
                    <span>
                        <strong>Bir yıl seçin, eski Ankara’yı görün.</strong>{' '}
                        <span className="ipucu__ek" id="ipucu-ek">{ipucuEk}</span>
                    </span>
                </p>
            ) : null}
            {bos && !bantKatmanlar ? null : (
                <div className="arac-grup" id="arac-grup">
                    <div className="arac-dizi">
                        {bos ? null : (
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
                        {bantKatmanlar ? (
                            <button
                                type="button"
                                className="arac arac--katman"
                                id={katmanKimlik}
                                aria-expanded={katmanAcik ? 'true' : 'false'}
                                aria-controls="tumu"
                                aria-label={katmanAdi(katmanEtiketi, acikSayi)}
                                title="Katmanlar"
                                onClick={onKatman}
                            >
                                <Ikon ad="katman" />
                                <span className="arac__ad arac__ad--hep">Katmanlar</span>
                            </button>
                        ) : null}
                    </div>
                </div>
            )}
        </div>
    );
}
