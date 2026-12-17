import React from 'react';
import Ikon from './Ikon';

// The words the layer button speaks: what the page gives (both sides while comparing), else the
// count of open images.
export const katmanAdi = (katmanEtiketi, acikSayi) => (
    katmanEtiketi || (acikSayi ? `Katmanlar, ${acikSayi} görüntü açık.` : 'Katmanlar')
);

/*
 * The plate at the top left (r6): two 44 px buttons on one sheet of paper, three lines and a
 * magnifier, no words. The three lines open and close the layer list itself; with
 * menuGorunur (ayarlar.js) they open the old menu again, and plakaYazi brings back the name.
 *
 * Props:
 *   gizli          the search field stands in the plate's place
 *   menuGorunur    the three lines open the menu (the old plate)
 *   plakaYazi      "HARİTA ANKARA" beside the three lines
 *   menuAcik, onMenu                    the menu (menuGorunur)
 *   katmanAcik, acikSayi, katmanEtiketi, onKatman   the layer list (otherwise)
 *   onAra          the search
 */
export default function Plaka({
    gizli, menuGorunur = false, plakaYazi = false, menuAcik = false, onMenu,
    katmanAcik = false, acikSayi = 0, katmanEtiketi = '', onKatman, onAra
}) {
    const sol = menuGorunur ? {
        id: 'menu-dugme',
        // Without the name beside it the button still needs words.
        'aria-label': plakaYazi ? undefined : 'Menü',
        'aria-haspopup': 'true',
        'aria-expanded': menuAcik ? 'true' : 'false',
        'aria-controls': 'menu',
        onClick: onMenu
    } : {
        id: 'katman-dugme',
        'aria-label': katmanAdi(katmanEtiketi, acikSayi),
        title: 'Katmanlar',
        'aria-expanded': katmanAcik ? 'true' : 'false',
        'aria-controls': 'tumu',
        onClick: onKatman
    };
    return (
        <div className="plaka" id="plaka" hidden={gizli}>
            <button type="button" className={plakaYazi ? 'plaka__ad' : 'plaka__ad plaka__ad--ikon'} {...sol}>
                <Ikon ad="menu" />
                {plakaYazi ? <span>HARİTA ANKARA</span> : null}
            </button>
            <button
                type="button"
                className="plaka__ara"
                id="ara-dugme"
                aria-label="Yer ara"
                title="Yer ara"
                onClick={onAra}
            >
                <Ikon ad="ara" />
            </button>
        </div>
    );
}
