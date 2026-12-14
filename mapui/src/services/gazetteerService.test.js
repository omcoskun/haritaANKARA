import { describe, expect, test } from 'vitest';
import fs from 'node:fs';
import {
    dataFileUrl,
    decodeGazetteer,
    kindForType,
    OSM_ATTRIBUTION,
    OSM_ATTRIBUTION_LINK,
    OSM_ATTRIBUTION_SHORT,
    placeContext
} from './gazetteerService';
import { foldTurkish } from './searchService';

const payload = {
    format: 1,
    fields: ['name', 'alt', 'type', 'ilce', 'mahalle', 'lon', 'lat', 'rank', 'osm'],
    types: ['İlçe', 'Mahalle', 'Yer', 'Cadde'],
    ilceler: ['Çankaya'],
    mahalleler: ['Kızılay'],
    attribution: '© OpenStreetMap katkıcıları, ODbL',
    source: 'OpenStreetMap (Overpass API)',
    generated: '2026-12-14',
    counts: { total: 3 },
    rows: [
        ['Çankaya', '', 0, -1, -1, 3285550, 3988533, 1, 'relation/1812321'],
        ['Kızılay', 'Kızılay Mahallesi|Merkez', 1, 0, -1, 3285120, 3992300, 2, 'relation/6777210'],
        ['Atatürk Caddesi', 'Atatürk Cd.', 3, 0, 0, 3285000, 3992000, 4, 'way/12345']
    ]
};

describe('compact gazetteer decoder', () => {
    test('decodes rows, dictionaries, aliases and coordinates', () => {
        const decoded = decodeGazetteer(payload);
        expect(decoded.places).toHaveLength(3);
        expect(decoded.meta.attribution).toBe(OSM_ATTRIBUTION);
        expect(decoded.meta.generated).toBe('2026-12-14');

        const [cankaya, kizilay, street] = decoded.places;
        expect(cankaya).toMatchObject({
            name: 'Çankaya',
            type: 'İlçe',
            kind: 'ilçe',
            ilce: '',
            mahalle: '',
            center: [32.8555, 39.88533],
            rank: 1,
            osm: 'relation/1812321'
        });
        expect(cankaya.aliases).toEqual([]);
        expect(kizilay.aliases).toEqual(['Kızılay Mahallesi', 'Merkez']);
        expect(kizilay.kind).toBe('mahalle');
        expect(street).toMatchObject({
            name: 'Atatürk Caddesi',
            type: 'Cadde',
            kind: 'cadde',
            ilce: 'Çankaya',
            mahalle: 'Kızılay',
            center: [32.85, 39.92],
            rank: 4,
            osm: 'way/12345'
        });
    });

    test('rejects malformed payloads', () => {
        expect(() => decodeGazetteer(null)).toThrow();
        expect(() => decodeGazetteer({ fields: ['name'], rows: [] })).toThrow();
    });

    test('maps source types to lowercase kinds', () => {
        expect(kindForType('İlçe')).toBe('ilçe');
        expect(kindForType('Mahalle')).toBe('mahalle');
        expect(kindForType('Yer')).toBe('yer');
        expect(kindForType('Köy')).toBe('köy');
        expect(kindForType('Cadde')).toBe('cadde');
        expect(kindForType('bilinmeyen')).toBe('yer');
    });
});

describe('place context strings', () => {
    test('formats mahalle, street, district and landmark contexts', () => {
        expect(placeContext({ type: 'Mahalle', ilce: 'Çankaya', mahalle: '' })).toBe('Mahalle · Çankaya');
        expect(placeContext({ type: 'Cadde', ilce: 'Çankaya', mahalle: 'Kızılay' })).toBe('Cadde · Kızılay, Çankaya');
        expect(placeContext({ type: 'Bulvar', ilce: 'Çankaya', mahalle: 'Kızılay' })).toBe('Bulvar · Kızılay, Çankaya');
        expect(placeContext({ type: 'İlçe', ilce: '', mahalle: '' })).toBe('İlçe');
        expect(placeContext({ type: 'Yer', ilce: 'Altındağ', mahalle: 'Kale' })).toBe('Yer · Kale, Altındağ');
        expect(placeContext({ type: 'Semt', ilce: 'Çankaya', mahalle: '' })).toBe('Semt · Çankaya');
        expect(placeContext({ type: 'Şehir', ilce: '', mahalle: '' })).toBe('Şehir');
        expect(placeContext(null)).toBe('');
    });
});

describe('lazy data URLs and attribution', () => {
    test('resolves data files relative to the Vite base (subpath-safe)', () => {
        expect(dataFileUrl('places-core.json', './')).toBe('./data/places-core.json');
        expect(dataFileUrl('places-streets.json', '/haritaankara/')).toBe('/haritaankara/data/places-streets.json');
        expect(dataFileUrl('places-core.json', '/haritaankara')).toBe('/haritaankara/data/places-core.json');
    });

    test('has the OpenStreetMap credit text and link', () => {
        expect(OSM_ATTRIBUTION).toBe('© OpenStreetMap katkıcıları, ODbL');
        expect(OSM_ATTRIBUTION_SHORT).toBe('© OpenStreetMap katkıcıları');
        expect(OSM_ATTRIBUTION_LINK).toContain('https://www.openstreetmap.org/copyright');
        expect(OSM_ATTRIBUTION_LINK).toContain('© OpenStreetMap katkıcıları');
    });
});

describe('generated gazetteer files', () => {
    const readJson = file => JSON.parse(fs.readFileSync(new URL(`../../public/data/${file}`, import.meta.url), 'utf8'));
    const core = decodeGazetteer(readJson('places-core.json'));
    const streets = decodeGazetteer(readJson('places-streets.json'));

    test('core has ilçe, mahalle, semt, köy and yer entries with attribution', () => {
        expect(core.meta.attribution).toContain('OpenStreetMap');
        expect(core.meta.attribution).toContain('ODbL');
        expect(core.meta.generated).toMatch(/^\d{4}-\d{2}-\d{2}$/);
        const counts = {};
        core.places.forEach(place => { counts[place.type] = (counts[place.type] || 0) + 1; });
        expect(counts['İlçe']).toBe(25);
        expect(counts['Mahalle']).toBeGreaterThan(900);
        expect(counts['Semt']).toBeGreaterThan(0);
        expect(counts['Köy']).toBeGreaterThan(0);
        expect(counts['Yer']).toBeGreaterThan(50);
        core.places.forEach(place => {
            expect(place.name.length).toBeGreaterThan(0);
            expect(place.center.every(Number.isFinite)).toBe(true);
            expect(place.osm).toMatch(/^(node|way|relation|legacy)\//);
        });
    });

    test('core includes the required landmarks', () => {
        const required = [
            'Anıtkabir', 'Ankara Garı', 'AŞTİ', 'Atatürk Orman Çiftliği', 'Ankara Kalesi',
            'Hamamönü', 'Gençlik Parkı', 'TBMM', 'Kocatepe Camii'
        ];
        required.forEach(name => {
            const wanted = foldTurkish(name);
            const found = core.places.some(place => [place.name, ...place.aliases]
                .some(value => {
                    const folded = foldTurkish(value);
                    return folded === wanted || folded.includes(wanted) || wanted.includes(folded);
                }));
            expect(found, name).toBe(true);
        });
    });

    test('streets are named, typed and have a mahalle or ilçe context', () => {
        expect(streets.places.length).toBeGreaterThan(5000);
        const types = new Set(streets.places.map(place => place.type));
        expect(types.has('Cadde')).toBe(true);
        expect(types.has('Sokak')).toBe(true);
        expect(types.has('Bulvar')).toBe(true);
        const sample = streets.places.find(place => place.mahalle && place.ilce);
        expect(sample).toBeDefined();
        expect(sample.osm).toMatch(/^way\/\d+$/);
        streets.places.slice(0, 200).forEach(place => {
            expect(place.name.length).toBeGreaterThan(0);
            expect(['Bulvar', 'Cadde', 'Sokak', 'Yol']).toContain(place.type);
            expect(place.ilce.length).toBeGreaterThan(0);
            expect(place.center.every(Number.isFinite)).toBe(true);
        });
    });
});
