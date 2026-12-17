// The opening view of a plain visit (no link in the address): the yellow 1924 map over Ulus.
// Whether the compare line is already in the middle is a setting (AYARLAR.kiyasAcilista); a
// shared link never comes here, it opens as it says.

import { okuBaglanti } from './baglanti';
import { AYARLAR } from './ayarlar';

export const ACILIS = '#v=1&m=15/39.9405/32.855&l=1924';
// The compare line of an opening that starts compared, in the middle.
export const ACILIS_KIYAS = '&c=s50';

// Phones see a narrower stage; half a level out keeps Hükümet Konağı, Taşhan and the citadel in view.
export const TELEFON_GENISLIK = 640;
const TELEFON_FARK = 0.5;

export function acilisAdresi(ayarlar = AYARLAR) {
    return ayarlar.kiyasAcilista ? `${ACILIS}${ACILIS_KIYAS}` : ACILIS;
}

export function acilisBaglantisi(stageWidth, ayarlar = AYARLAR) {
    const link = okuBaglanti(acilisAdresi(ayarlar));
    if (!link) return null;
    const zoom = stageWidth < TELEFON_GENISLIK ? link.view.zoom - TELEFON_FARK : link.view.zoom;
    return { ...link, view: { ...link.view, zoom } };
}
