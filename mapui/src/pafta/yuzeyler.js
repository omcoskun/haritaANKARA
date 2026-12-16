// Pure rules for the Pafta surfaces: which element receives focus when a surface
// opens, whether a pointer press outside closes it, and how much map area the
// open surface covers. Framework-free, with no window or document globals; the
// caller supplies elements, event targets and rectangles.

import { insetsFor } from './kamera';

export const YUZEYLER = {
    menu: { node: 'menu', trigger: 'menu-dugme' },
    arama: { node: 'arama', trigger: 'ara-dugme' },
    tumu: { node: 'tumu', trigger: 'katman-dugme' },
    kaynak: { node: 'kaynak', trigger: 'kaynak-dugme' }
};

// The drawer with all sheets.
export const cekmece = name => name === 'tumu';

export function odakHedefi(name, node) {
    if (name === 'kaynak') return null;
    if (!node) return null;
    if (name === 'arama') return node.querySelector('input');
    return node.querySelector('button, a, input');
}

export function odaklan(element) {
    if (!element || element.offsetParent === null) return false;
    element.focus({ preventScroll: true });
    return true;
}

export function disariBasildi(name, target, { node, trigger } = {}) {
    if (!name) return false;
    if (cekmece(name)) return false;
    if (node && node.contains(target)) return false;
    if (trigger && trigger.contains(target)) return false;
    return true;
}

export function kapatilanAlan(name, stageRect, boxRect, phone) {
    const zeros = { top: 0, right: 0, bottom: 0, left: 0 };
    if (!boxRect) return zeros;
    if (!cekmece(name)) return zeros;
    return insetsFor(stageRect, boxRect);
}
