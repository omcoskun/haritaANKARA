import { AYARLAR } from './ayarlar';

// A short tick under the finger when the year changes (phones only). Android browsers have
// navigator.vibrate; iPhone Safari has none, but since Safari 18 a native switch
// (<input type="checkbox" switch>) gives a light tick when it is toggled, so a hidden one is
// toggled instead. Where neither works nothing happens.

const SURE_MS = 8;
let anahtar = null;

export function dokunmatik(win = typeof window === 'undefined' ? null : window) {
    if (!win || typeof win.matchMedia !== 'function') return false;
    return win.matchMedia('(pointer: coarse)').matches;
}

function gizliAnahtar(doc) {
    if (anahtar && anahtar.isConnected) return anahtar;
    const etiket = doc.createElement('label');
    const kutu = doc.createElement('input');
    kutu.type = 'checkbox';
    kutu.setAttribute('switch', '');
    kutu.tabIndex = -1;
    etiket.setAttribute('aria-hidden', 'true');
    etiket.style.cssText = 'position:fixed;left:0;top:0;width:1px;height:1px;overflow:hidden;'
        + 'clip-path:inset(50%);opacity:0;pointer-events:none';
    etiket.appendChild(kutu);
    doc.body.appendChild(etiket);
    anahtar = etiket;
    return etiket;
}

export function titret(ayar = AYARLAR.titresim, win = typeof window === 'undefined' ? null : window) {
    if (!ayar || !win || !dokunmatik(win)) return false;
    const nav = win.navigator;
    try {
        if (nav && typeof nav.vibrate === 'function') return nav.vibrate(SURE_MS) !== false;
        if (win.document && win.document.body) {
            gizliAnahtar(win.document).click();
            return true;
        }
    } catch (hata) {
        // A browser that refuses (no user gesture yet) simply stays still.
    }
    return false;
}
