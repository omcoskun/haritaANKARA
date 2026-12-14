// First-visit intro rules. The welcome card is shown once, unless the visitor arrived through
// a shared link: then the map link is what they asked for and the card would only be in the way.

export const WELCOME_SEEN_KEY = 'haritaankara.welcomeSeen';

// Layer opened by "1934 Kızılay'ı keşfet".
export const KIZILAY_1934_EXAMPLE = Object.freeze({
    layerId: 'clbshfshp005214o7ad5sw4pi',
    // Kızılay, Ankara. Coordinates from OpenStreetMap relation 6777210 (Kızılay).
    center: [32.85172, 39.92155],
    zoom: 15.3
});

export function shouldShowWelcome({ seen = false, hash = '' } = {}) {
    if (seen) return false;
    const location = typeof hash === 'string' ? hash.replace(/^#/, '').trim() : '';
    // A shared link carries map state in the hash; the intro must not cover or change it.
    return location === '';
}

function defaultStorage() {
    try {
        return typeof window !== 'undefined' && window.localStorage ? window.localStorage : null;
    } catch (error) {
        // Private mode or blocked storage: the card is shown again next time, which is harmless.
        return null;
    }
}

export function readWelcomeSeen(storage) {
    const target = storage === undefined ? defaultStorage() : storage;
    if (!target) return false;
    try {
        return target.getItem(WELCOME_SEEN_KEY) === '1';
    } catch (error) {
        return false;
    }
}

export function markWelcomeSeen(storage) {
    const target = storage === undefined ? defaultStorage() : storage;
    if (!target) return false;
    try {
        target.setItem(WELCOME_SEEN_KEY, '1');
        return true;
    } catch (error) {
        return false;
    }
}

export function resolveWelcomeOpen({ storage, hash = '' } = {}) {
    return shouldShowWelcome({
        seen: readWelcomeSeen(storage),
        hash
    });
}
