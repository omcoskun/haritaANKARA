import { describe, expect, test } from 'vitest';
import { layers } from '../data/layers';
import {
    KIZILAY_1934_EXAMPLE,
    markWelcomeSeen,
    readWelcomeSeen,
    resolveWelcomeOpen,
    shouldShowWelcome,
    WELCOME_SEEN_KEY
} from './welcome';

function memoryStorage(initial = {}) {
    const values = { ...initial };
    return {
        getItem: key => (Object.prototype.hasOwnProperty.call(values, key) ? values[key] : null),
        setItem: (key, value) => { values[key] = String(value); },
        dump: () => ({ ...values })
    };
}

describe('welcome visibility', () => {
    test('is shown on a first visit without a shared link', () => {
        expect(shouldShowWelcome()).toBe(true);
        expect(shouldShowWelcome({ seen: false, hash: '' })).toBe(true);
        expect(shouldShowWelcome({ seen: false, hash: '#' })).toBe(true);
        expect(resolveWelcomeOpen({ storage: memoryStorage(), hash: '' })).toBe(true);
    });

    test('is not shown again once it was closed', () => {
        const storage = memoryStorage();
        markWelcomeSeen(storage);
        expect(storage.getItem(WELCOME_SEEN_KEY)).toBe('1');
        expect(readWelcomeSeen(storage)).toBe(true);
        expect(shouldShowWelcome({ seen: readWelcomeSeen(storage) })).toBe(false);
        expect(resolveWelcomeOpen({ storage, hash: '' })).toBe(false);
    });

    test('never blocks a shared link', () => {
        expect(shouldShowWelcome({ seen: false, hash: '#map=15/39.92/32.85' })).toBe(false);
        expect(resolveWelcomeOpen({ storage: memoryStorage(), hash: '#map=15/39.92/32.85' })).toBe(false);
    });

    test('storage failures do not throw and simply show the card again', () => {
        const broken = {
            getItem: () => { throw new Error('blocked'); },
            setItem: () => { throw new Error('blocked'); }
        };
        expect(readWelcomeSeen(broken)).toBe(false);
        expect(markWelcomeSeen(broken)).toBe(false);
        expect(readWelcomeSeen(null)).toBe(false);
        expect(markWelcomeSeen(null)).toBe(false);
        // No localStorage at all (tests, private mode) is not an error.
        expect(readWelcomeSeen()).toBe(false);
    });
});

describe('welcome example', () => {
    test('opens the 1934 Kızılay aerial photo that exists in the catalog', () => {
        expect(KIZILAY_1934_EXAMPLE.layerId).toBe('clbshfshp005214o7ad5sw4pi');
        expect(layers.some(layer => layer.id === KIZILAY_1934_EXAMPLE.layerId)).toBe(true);
    });

    test('uses the Kızılay coordinates from OpenStreetMap and a street-level zoom', () => {
        expect(KIZILAY_1934_EXAMPLE.center).toEqual([32.85172, 39.92155]);
        expect(KIZILAY_1934_EXAMPLE.zoom).toBeCloseTo(15.3, 5);
    });
});
