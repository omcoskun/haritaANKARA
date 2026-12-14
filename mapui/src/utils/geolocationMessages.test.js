import { describe, expect, test } from 'vitest';
import {
    GEOLOCATION_MESSAGES,
    geolocationErrorMessage,
    geolocationMessageForEvent
} from './geolocationMessages';

describe('geolocation messages', () => {
    test('explains a denied permission and where to change it', () => {
        expect(geolocationErrorMessage({ code: 1 })).toBe(
            'Konum izni verilmedi. Tarayıcı ayarlarından konum iznini açabilirsiniz.'
        );
    });

    test('a position that cannot be found or times out has its own message', () => {
        expect(geolocationErrorMessage({ code: 2 })).toBe('Konumunuz şu an bulunamadı.');
        expect(geolocationErrorMessage({ code: 3 })).toBe('Konumunuz şu an bulunamadı.');
        // Unknown or missing codes still say something useful instead of nothing.
        expect(geolocationErrorMessage({ code: 0 })).toBe('Konumunuz şu an bulunamadı.');
        expect(geolocationErrorMessage(undefined)).toBe('Konumunuz şu an bulunamadı.');
    });

    test('a position outside Ankara says the map covers Ankara only', () => {
        expect(GEOLOCATION_MESSAGES.outOfBounds).toBe(
            'Konumunuz Ankara harita sınırlarının dışında. Harita yalnızca Ankara ve çevresini gösterir.'
        );
        expect(geolocationMessageForEvent('outofmaxbounds', {})).toBe(GEOLOCATION_MESSAGES.outOfBounds);
    });

    test('routes MapLibre geolocate events to the matching message', () => {
        expect(geolocationMessageForEvent('error', { code: 1 })).toBe(GEOLOCATION_MESSAGES.permissionDenied);
        expect(geolocationMessageForEvent('error', { code: 3 })).toBe(GEOLOCATION_MESSAGES.unavailable);
        // A string code ("1") as some wrappers pass it still counts as a denial.
        expect(geolocationMessageForEvent('error', { code: '1' })).toBe(GEOLOCATION_MESSAGES.permissionDenied);
    });
});
