// Pure rules for the Pafta surfaces: which element receives focus when a surface
// opens, whether a pointer press outside closes it, and how much map area the
// open surface covers. Framework-free, with no window or document globals; the
// caller supplies elements, event targets and rectangles.

import { insetsFor } from './kamera';

export const YUZEYLER = {
    menu: { node: 'menu', trigger: 'menu-dugme' },
    arama: { node: 'arama', trigger: 'ara-dugme' },
    secici: { node: 'secici', trigger: 'kunye-sec' },
    opak: { node: 'opak-kart', trigger: 'opak-dugme' },
    bilgi: { node: 'bilgi-kart', trigger: 'bilgi-dugme' },
    tumu: { node: 'tumu', trigger: 'menu-dugme' },
    ekle: { node: 'tumu', trigger: 'opak-dugme' }, // the same drawer, adding a year to the map
    kaynak: { node: 'kaynak', trigger: 'kaynak-dugme' }
};

// The drawer with all sheets, in either of its two uses.
export const cekmece = name => name === 'tumu' || name === 'ekle';

// The row of the sheet on the map, the top one when years lie on each other (Satir.jsx).
export const SUANKI = '[aria-current="true"]:not(.satir--altta)';

export function odakHedefi(name, node) {
    if (name === 'kaynak') return null;
    if (!node) return null;
    if (name === 'arama') return node.querySelector('input');
    if (name === 'opak') return node.querySelector('input[type="range"]');
    return node.querySelector(SUANKI) || node.querySelector('button, a, input');
}

export function odaklan(element) {
    if (!element || element.offsetParent === null) return false;
    element.focus({ preventScroll: true });
    return true;
}

export function disariBasildi(name, target, { node, trigger, band } = {}) {
    if (!name) return false;
    if (cekmece(name)) return false;
    if (node && node.contains(target)) return false;
    if (trigger && trigger.contains(target)) return false;
    if ((name === 'bilgi' || name === 'secici') && band && band.contains(target)) return false;
    return true;
}

export function kapatilanAlan(name, stageRect, boxRect, phone) {
    const zeros = { top: 0, right: 0, bottom: 0, left: 0 };
    if (!boxRect) return zeros;
    if (cekmece(name) && phone) return zeros;
    if (!cekmece(name) && !['secici', 'bilgi', 'opak'].includes(name)) return zeros;
    return insetsFor(stageRect, boxRect);
}
