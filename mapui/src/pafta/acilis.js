// The opening view of a plain visit (no link in the address): the yellow 1924 map over Ulus,
// with the compare line already in the middle, so the first look shows old and new together.

import { okuBaglanti } from './baglanti';

export const ACILIS = '#v=1&m=15/39.9405/32.855&l=1924&c=s50';

// Phones see a narrower stage; half a level out keeps Hükümet Konağı, Taşhan and the citadel in view.
export const TELEFON_GENISLIK = 640;
const TELEFON_FARK = 0.5;

export function acilisBaglantisi(stageWidth) {
    const link = okuBaglanti(ACILIS);
    if (!link) return null;
    const zoom = stageWidth < TELEFON_GENISLIK ? link.view.zoom - TELEFON_FARK : link.view.zoom;
    return { ...link, view: { ...link.view, zoom } };
}
