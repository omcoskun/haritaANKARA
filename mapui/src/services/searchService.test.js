import { describe, expect, test } from 'vitest';
import {
    foldTurkish,
    isInsideBounds,
    matchRank,
    placeKindLabel,
    placesWithinBounds,
    preparePlaces,
    searchPlaces,
    searchPrepared,
    zoomForPlace,
    zoomForPlaceType
} from './searchService';
import { MAP_CONSTANTS } from '../Constants';

const point = name => ({
    name,
    type: 'Semt',
    aliases: [],
    ilce: 'Çankaya',
    mahalle: '',
    rank: 2,
    center: [32.85, 39.92],
    osm: `node/${name}`
});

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

describe('matchRank', () => {
    test('ranks exact, prefix, word prefix and substring in that order', () => {
        expect(matchRank('kizilay', 'kizilay')).toBe(0);
        expect(matchRank('kizilaylar', 'kizilay')).toBe(1);
        expect(matchRank('yeni kizilay', 'kizilay')).toBe(2);
        expect(matchRank('buyukkizilay', 'kizilay')).toBe(3);
        expect(matchRank('ankara', 'kizilay')).toBe(Infinity);
    });

    test('hot-path ranking agrees with matchRank on word separators', () => {
        const places = [
            { ...point('Kızılay'), aliases: ['Kızılay Meydanı'] },
            { ...point('Yeni-Kızılay'), aliases: [] },
            { ...point('Güvenpark'), aliases: ['Kızılay/Park'] }
        ];
        const prepared = preparePlaces(places);
        expect(prepared[0].keys).toEqual(['kizilay', 'kizilay meydani']);
        expect(prepared[1].keys).toEqual(['yeni-kizilay']);
        expect(prepared[2].keys).toEqual(['guvenpark', 'kizilay/park']);
        expect(searchPrepared(prepared, 'kizilay').map(place => place.name)).toEqual([
            'Kızılay',
            'Güvenpark',
            'Yeni-Kızılay'
        ]);
    });
});

describe('searchPlaces ranking', () => {
    test('ranks exact, prefix, word prefix, substring, then rank, then shorter name', () => {
        const places = [
            { ...point('BuyukKizilay'), rank: 2 },
            { ...point('Yeni Kizilay'), rank: 2 },
            { ...point('Kizilaylar'), rank: 2 },
            { ...point('Kizilay'), rank: 2 },
            { ...point('Kizilay Meydanı Sokak'), type: 'Cadde', rank: 5 },
            { ...point('Kizilay Caddesi'), type: 'Cadde', rank: 4 }
        ];
        expect(searchPlaces(places, 'kizilay').map(place => place.name)).toEqual([
            'Kizilay',
            'Kizilaylar',
            'Kizilay Caddesi',
            'Kizilay Meydanı Sokak',
            'Yeni Kizilay',
            'BuyukKizilay'
        ]);
    });

    test('prefers bigger places when the match and name length tie', () => {
        const places = [
            { ...point('Fatih A'), type: 'Cadde', rank: 4 },
            { ...point('Fatih B'), type: 'Mahalle', rank: 2 }
        ];
        expect(searchPlaces(places, 'fatih').map(place => place.type)).toEqual(['Mahalle', 'Cadde']);
    });

    test('searches aliases and folds Turkish characters', () => {
        const places = [
            { ...point('AŞTİ'), type: 'Yer', aliases: ['Ankara Şehirlerarası Terminal', 'Otogar'], rank: 2 },
            { ...point('Atatürk Orman Çiftliği'), type: 'Yer', aliases: ['AOÇ'], rank: 2 },
            { ...point('Keçiören'), type: 'İlçe', aliases: [], rank: 1, center: [32.86698, 39.97771] },
            { ...point('Anıtkabir'), type: 'Yer', aliases: ['Rasattepe'], rank: 2 }
        ];
        expect(searchPlaces(places, 'asti')[0].name).toBe('AŞTİ');
        expect(searchPlaces(places, 'otogar')[0].name).toBe('AŞTİ');
        expect(searchPlaces(places, 'aoc')[0].name).toBe('Atatürk Orman Çiftliği');
        expect(searchPlaces(places, 'rasattepe')[0].name).toBe('Anıtkabir');
        expect(searchPlaces(places, 'kecioren')[0].name).toBe('Keçiören');
        expect(searchPlaces(places, 'KECİÖREN')[0].name).toBe('Keçiören');
    });

    test('keeps only results inside the Ankara bounds and supports custom bounds', () => {
        const places = [
            { ...point('Kızılay'), center: [32.85172, 39.92155] },
            { ...point('Kızılay dışı'), center: [28.9784, 41.0082] }
        ];
        expect(placesWithinBounds(places, MAP_CONSTANTS.MAX_BOUNDS).map(place => place.name)).toEqual(['Kızılay']);
        expect(searchPlaces(places, 'kizilay')).toHaveLength(1);
        expect(searchPlaces(places, 'kizilay disi')).toEqual([]);
        expect(searchPlaces(places, 'kizilay', { bounds: [28, 40, 30, 42] }).map(place => place.name)).toEqual(['Kızılay dışı']);
        expect(isInsideBounds([32.85, 39.92])).toBe(true);
        expect(isInsideBounds([10, 10])).toBe(false);
    });

    test('returns nothing for empty queries and respects maxResults', () => {
        const places = [
            { ...point('Ankara Kalesi'), type: 'Yer', rank: 2 },
            { ...point('Ankara Garı'), type: 'Yer', rank: 2 },
            { ...point('Ankara Caddesi'), type: 'Cadde', rank: 4 }
        ];
        expect(searchPlaces(places, '')).toEqual([]);
        expect(searchPlaces(places, '   ')).toEqual([]);
        expect(searchPlaces(places, 'a', { maxResults: 2 })).toHaveLength(2);
    });
});

describe('result mix rule', () => {
    const street = (name, index) => ({
        ...point(name),
        type: 'Cadde',
        rank: 4,
        osm: `way/${index}`,
        ilce: 'Çankaya',
        mahalle: 'Kızılay'
    });

    test('streets cannot hide a mahalle that matches more weakly', () => {
        const places = [
            ...Array.from({ length: 30 }, (_, index) => street(`Kizilay ${index + 1}`, index + 1)),
            { ...point('BuyukKizilay'), type: 'Mahalle', rank: 2 }
        ];
        const results = searchPlaces(places, 'kizilay', { maxResults: 12 });
        expect(results).toHaveLength(12);
        expect(results.some(place => place.type === 'Mahalle' && place.name === 'BuyukKizilay')).toBe(true);
        // Sorted order is preserved: the stronger street matches still lead.
        expect(results[0].type).toBe('Cadde');
        expect(results[results.length - 1].name).toBe('BuyukKizilay');
    });

    test('still fills the list with streets when there are no place matches', () => {
        const places = Array.from({ length: 20 }, (_, index) => street(`Kizilay ${index + 1}`, index + 1));
        const results = searchPlaces(places, 'kizilay', { maxResults: 12 });
        expect(results).toHaveLength(12);
        expect(results.every(place => place.type === 'Cadde')).toBe(true);
    });

    test('a mix with several places shows all of them ahead of weaker streets', () => {
        const places = [
            ...Array.from({ length: 20 }, (_, index) => street(`Kizilay ${index + 1}`, index + 1)),
            { ...point('Kizilay'), type: 'Mahalle', rank: 2 },
            { ...point('Kizilay Semti'), type: 'Semt', rank: 2 }
        ];
        const results = searchPlaces(places, 'kizilay', { maxResults: 12 });
        expect(results).toHaveLength(12);
        expect(results.map(place => place.name).slice(0, 2)).toEqual(['Kizilay', 'Kizilay Semti']);
        expect(results.some(place => place.type === 'Mahalle')).toBe(true);
        expect(results.some(place => place.type === 'Semt')).toBe(true);
    });
});

describe('presentation helpers', () => {
    test('zoom depends on the type (districts 12, areas 14.5, landmarks 15.5, streets 16)', () => {
        expect(zoomForPlaceType('İlçe')).toBe(12);
        expect(zoomForPlaceType('Şehir')).toBe(12);
        expect(zoomForPlaceType('Mahalle')).toBe(14.5);
        expect(zoomForPlaceType('Semt')).toBe(14.5);
        expect(zoomForPlaceType('Köy')).toBe(14.5);
        expect(zoomForPlaceType('Yer')).toBe(15.5);
        expect(zoomForPlaceType('Bulvar')).toBe(16);
        expect(zoomForPlaceType('Cadde')).toBe(16);
        expect(zoomForPlaceType('Sokak')).toBe(16);
        expect(zoomForPlaceType('Yol')).toBe(16);
        expect(zoomForPlaceType('bilinmeyen')).toBe(15);
        expect(zoomForPlace({ type: 'Cadde' })).toBe(16);
        expect(placeKindLabel('Cadde')).toBe('Cadde');
    });
});

describe('streets as people write them', () => {
    const street = (name, center, type = 'Sokak') => ({ name, type, aliases: [], center, rank: 4, ilce: '', mahalle: '', osm: name });
    const places = [
        street('Karanfil Sokak', [32.58, 39.97]),
        street('Karanfil Sokağı', [32.856, 39.919]),
        street('Tunalı Hilmi Caddesi', [32.861, 39.907], 'Cadde')
    ];

    test('finds Sokağı and Sokak with either word, the one nearest to the old city first', () => {
        ['karanfil', 'karanfil sokak', 'Karanfil Sokağı', 'karanfil sok'].forEach(query => {
            expect(searchPlaces(places, query).map(place => place.name)).toEqual(['Karanfil Sokağı', 'Karanfil Sokak']);
        });
    });

    test('finds a street by its full, short or half-typed name', () => {
        ['tunalı hilmi cadde', 'tunalı hilmi caddesi', 'tunalı hilmi caddes', 'tunali'].forEach(query => {
            expect(searchPlaces(places, query)).toHaveLength(1);
        });
    });
});

describe('search performance', () => {
    test('stays under 10 ms per query on 50k prepared entries', () => {
        const places = [];
        const types = ['Cadde', 'Sokak', 'Bulvar', 'Mahalle', 'Semt', 'Yer', 'Köy'];
        const words = ['Atatürk', 'Kızılay', 'Çankaya', 'Keçiören', 'Bağlıca', 'Ulus', 'Bahçelievler', 'Sıhhiye', 'Dikmen', 'Kale'];
        for (let i = 0; i < 50000; i++) {
            const word = words[i % words.length];
            const type = types[i % types.length];
            const isStreet = type === 'Cadde' || type === 'Sokak' || type === 'Bulvar';
            const name = isStreet ? `${word} ${type === 'Sokak' ? 'Sokak' : 'Caddesi'} ${i}` : `${word} ${i}`;
            places.push({
                name,
                type,
                aliases: i % 7 === 0 ? [`${word} eski ad ${i}`] : [],
                ilce: 'Çankaya',
                mahalle: isStreet ? 'Kızılay' : '',
                rank: isStreet ? 4 : 2,
                center: [32.8 + (i % 100) * 0.001, 39.9 + (i % 100) * 0.001],
                osm: isStreet ? `way/${i}` : `relation/${i}`
            });
        }
        const prepared = preparePlaces(places);
        const queries = ['kizilay', 'ataturk', 'cadde', 'a', 'cankaya 12', 'sokak 999', 'bulvar', 'kecioren', 'zzzz'];
        // warm-up
        searchPrepared(prepared, 'kizilay');
        // The best of five rounds: one slow round only says that the computer was busy.
        let checksum = 0;
        let average = Infinity;
        for (let round = 0; round < 5; round++) {
            const start = performance.now();
            queries.forEach(query => {
                checksum += searchPrepared(prepared, query).length;
            });
            average = Math.min(average, (performance.now() - start) / queries.length);
        }
        expect(checksum).toBeGreaterThan(0);
        expect(average).toBeLessThan(10);
    });
});
