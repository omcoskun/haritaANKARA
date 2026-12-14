import { describe, expect, test } from 'vitest';
import {
    PLACES,
    PLACES_ABOUT,
    PLACE_KIND_LABELS,
    foldTurkish,
    isInsideBounds,
    matchRank,
    placeKindLabel,
    placesWithinBounds,
    searchPlaces,
    zoomForPlaceKind
} from './searchService';
import { MAP_CONSTANTS } from '../Constants';

describe('foldTurkish', () => {
    test('folds Turkish letters and case differences', () => {
        expect(foldTurkish('Kızılay')).toBe('kizilay');
        expect(foldTurkish('KIZILAY')).toBe('kizilay');
        expect(foldTurkish('İSTANBUL')).toBe('istanbul');
        expect(foldTurkish('Keçiören')).toBe('kecioren');
        expect(foldTurkish('AŞTİ')).toBe('asti');
        expect(foldTurkish('Çankaya')).toBe('cankaya');
        expect(foldTurkish('Söğütözü')).toBe('sogutozu');
        expect(foldTurkish('Hamamönü')).toBe('hamamonu');
        expect(foldTurkish('Dil ve Tarih-Coğrafya')).toBe('dil ve tarih-cografya');
        expect(foldTurkish('  Çok   boşluk  ')).toBe('cok bosluk');
        expect(foldTurkish('â î û')).toBe('a i u');
        expect(foldTurkish(null)).toBe('');
    });
});

describe('places data', () => {
    test('keeps the source note and a verifiable source for every place', () => {
        expect(typeof PLACES_ABOUT).toBe('string');
        expect(PLACES_ABOUT.length).toBeGreaterThan(20);
        expect(PLACES.length).toBeGreaterThan(30);
        const names = PLACES.map(place => place.name);
        expect(new Set(names).size).toBe(names.length);
        PLACES.forEach(place => {
            expect(place.name.length).toBeGreaterThan(0);
            expect(Object.keys(PLACE_KIND_LABELS)).toContain(place.kind);
            expect(typeof place.source).toBe('string');
            expect(place.source.length).toBeGreaterThan(5);
            expect(Array.isArray(place.center)).toBe(true);
            expect(place.center).toHaveLength(2);
            place.center.forEach(value => {
                expect(typeof value).toBe('number');
                expect(Number.isFinite(value)).toBe(true);
            });
            expect(isInsideBounds(place.center, MAP_CONSTANTS.MAX_BOUNDS)).toBe(true);
        });
    });

    test('filters places outside the Ankara bounds', () => {
        const places = [
            { name: 'Kızılay', kind: 'semt', center: [32.85172, 39.92155], aliases: [] },
            { name: 'Kızılay dışı', kind: 'semt', center: [28.9784, 41.0082], aliases: [] }
        ];
        expect(placesWithinBounds(places, MAP_CONSTANTS.MAX_BOUNDS).map(place => place.name)).toEqual(['Kızılay']);
        expect(searchPlaces(places, 'kizilay')).toHaveLength(1);
        expect(searchPlaces(places, 'kizilay disi')).toEqual([]);
    });
});

describe('searchPlaces', () => {
    test('finds Turkish places without Turkish characters on the keyboard', () => {
        expect(searchPlaces(PLACES, 'Kizilay')[0].name).toBe('Kızılay');
        expect(searchPlaces(PLACES, 'Kecioren')[0].name).toBe('Keçiören');
        expect(searchPlaces(PLACES, 'asti')[0].name).toBe('AŞTİ');
        expect(searchPlaces(PLACES, 'cankaya')[0].name).toBe('Çankaya');
        expect(searchPlaces(PLACES, 'kizilay')[0].name).toBe('Kızılay');
        expect(searchPlaces(PLACES, 'KIZILAY')[0].name).toBe('Kızılay');
        expect(searchPlaces(PLACES, 'İncesu Deresi')[0].name).toBe('İncesu Deresi');
        expect(searchPlaces(PLACES, 'incesu')[0].name).toBe('İncesu Deresi');
    });

    test('matches the example searches from the brief', () => {
        const queries = {
            'Kızılay': 'Kızılay',
            'Bahçelievler': 'Bahçelievler',
            'Ulus': 'Ulus',
            'Keçiören': 'Keçiören',
            'Anıtkabir': 'Anıtkabir',
            'Ankara Garı': 'Ankara Garı',
            'AŞTİ': 'AŞTİ',
            'Bağlıca': 'Bağlıca',
            'Sıhhiye': 'Sıhhiye',
            'Atatürk Orman Çiftliği': 'Atatürk Orman Çiftliği',
            'Hamamönü': 'Hamamönü',
            'Ankara Kalesi': 'Ankara Kalesi'
        };
        Object.entries(queries).forEach(([query, expected]) => {
            const results = searchPlaces(PLACES, query);
            expect(results.length).toBeGreaterThan(0);
            expect(results[0].name).toBe(expected);
        });
    });

    test('matches aliases', () => {
        expect(searchPlaces(PLACES, 'otogar')[0].name).toBe('AŞTİ');
        expect(searchPlaces(PLACES, 'meclis')[0].name).toBe('TBMM');
        expect(searchPlaces(PLACES, 'aoc')[0].name).toBe('Atatürk Orman Çiftliği');
        expect(searchPlaces(PLACES, 'rasattepe')[0].name).toBe('Anıtkabir');
        expect(searchPlaces(PLACES, 'dtcf')[0].name).toBe('Dil ve Tarih-Coğrafya Fakültesi');
    });

    test('ranks exact, prefix, word prefix and substring in that order', () => {
        const places = [
            { name: 'BuyukKizilay', kind: 'semt', center: [32.85, 39.92], aliases: [] },
            { name: 'Yeni Kizilay', kind: 'semt', center: [32.85, 39.92], aliases: [] },
            { name: 'Kizilaylar', kind: 'semt', center: [32.85, 39.92], aliases: [] },
            { name: 'Kizilay', kind: 'semt', center: [32.85, 39.92], aliases: [] }
        ];
        expect(searchPlaces(places, 'kizilay').map(place => place.name)).toEqual([
            'Kizilay',
            'Kizilaylar',
            'Yeni Kizilay',
            'BuyukKizilay'
        ]);
        expect(matchRank('kizilay', 'kizilay')).toBe(0);
        expect(matchRank('kizilaylar', 'kizilay')).toBe(1);
        expect(matchRank('yeni kizilay', 'kizilay')).toBe(2);
        expect(matchRank('buyukkizilay', 'kizilay')).toBe(3);
        expect(matchRank('ankara', 'kizilay')).toBe(Infinity);
    });

    test('returns nothing for empty queries and respects maxResults', () => {
        expect(searchPlaces(PLACES, '')).toEqual([]);
        expect(searchPlaces(PLACES, '   ')).toEqual([]);
        expect(searchPlaces(PLACES, 'a', { maxResults: 2 })).toHaveLength(2);
    });
});

describe('place presentation helpers', () => {
    test('zoom depends on the kind of place', () => {
        expect(zoomForPlaceKind('ilçe')).toBe(12.5);
        expect(zoomForPlaceKind('semt')).toBe(15);
        expect(zoomForPlaceKind('yapı')).toBe(15);
        expect(zoomForPlaceKind('mahalle')).toBe(15);
        expect(zoomForPlaceKind('bilinmeyen')).toBe(15);
    });

    test('has Turkish labels for all kinds', () => {
        expect(placeKindLabel('ilçe')).toBe('İlçe');
        expect(placeKindLabel('semt')).toBe('Semt');
        expect(placeKindLabel('yapı')).toBe('Yapı');
        expect(placeKindLabel('dere')).toBe('Dere');
    });
});
