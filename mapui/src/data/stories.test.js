import { describe, expect, test } from 'vitest';
import { stories, getStory, adjacentStory } from './stories';
import { layers } from './layers';
import placesData from './places.json';

const placeByName = name => placesData.places.find(place => place.name === name);
const layerById = id => layers.find(layer => layer.id === id);

describe('stories data', () => {
    test('contains exactly the five verified stories in order', () => {
        expect(stories).toHaveLength(5);
        expect(stories.map(story => story.id)).toEqual([
            'rasattepe-1940',
            'asti-golf-plani',
            'kaybolan-dereler',
            'baglica-2000',
            'kizilay-1934'
        ]);
        expect(stories.map(story => story.title)).toEqual([
            "Anıtkabir'den önce Rasattepe",
            "AŞTİ'deki golf sahası planı",
            "Ankara'nın kaybolan dereleri",
            "Bağlıca'nın köy olduğu yıllar",
            "Kızılay'ın 1934'ten günümüze dönüşümü"
        ]);
    });

    test('every story points at a real catalog layer whose year matches', () => {
        const expected = {
            'rasattepe-1940': 'ibrahimsaricicek-1940',
            'asti-golf-plani': 'ibrahimsaricicek-uybadin',
            'kaybolan-dereler': 'ibrahimsaricicek-1924',
            'baglica-2000': 'ibrahimsaricicek-2000',
            'kizilay-1934': 'clbshfshp005214o7ad5sw4pi'
        };
        stories.forEach(story => {
            expect(story.layerId).toBe(expected[story.id]);
            const layer = layerById(story.layerId);
            expect(layer).toBeDefined();
            expect(story.year).toBe(layer.year);
            expect(story.thumbnail).toBeNull();
            expect(story.comparison).toBe(true);
            expect(typeof story.zoom).toBe('number');
            expect(typeof story.bearing).toBe('number');
            expect(typeof story.pitch).toBe('number');
            expect(story.description.length).toBeGreaterThan(20);
            expect(story.shortDescription.length).toBeGreaterThan(10);
            expect(Array.isArray(story.references)).toBe(true);
            expect(story.references.length).toBeGreaterThan(0);
            story.references.forEach(reference => {
                expect(reference.label.length).toBeGreaterThan(3);
            });
        });
    });

    test('coordinates and place sources come from places.json', () => {
        const expected = {
            'rasattepe-1940': ['Anıtkabir', [32.83656, 39.92674]],
            'asti-golf-plani': ['AŞTİ', [32.81437, 39.91825]],
            'kaybolan-dereler': ['İncesu Deresi', [32.86405, 39.92137]],
            'baglica-2000': ['Bağlıca', [32.64804, 39.89407]],
            'kizilay-1934': ['Kızılay', [32.85172, 39.92155]]
        };
        Object.entries(expected).forEach(([storyId, [placeName, center]]) => {
            const story = getStory(storyId);
            const place = placeByName(placeName);
            expect(place).toBeDefined();
            expect(story.placeName).toBe(placeName);
            expect(story.center).toEqual(center);
            expect(story.center).toEqual(place.center);
            expect(story.placeSource).toBe(place.source);
            expect(story.placeSource.length).toBeGreaterThan(5);
        });
        expect(getStory('kizilay-1934').zoom).toBe(15.3);
        expect(getStory('baglica-2000').zoom).toBe(14);
    });

    test('the AŞTİ story is clearly a plan proposal, not a built golf course', () => {
        const story = getStory('asti-golf-plani');
        expect(story.description).toContain('plan önerisidir');
        expect(story.description).toContain('otogar');
        expect(story.description).toContain('uydu');
        expect(story.description).not.toContain('golf sahası yapıldı');
    });

    test('the Kızılay description stays neutral and the Anıtkabir story cites Wikipedia', () => {
        const kizilay = getStory('kizilay-1934');
        expect(kizilay.description).toBe('1934 tarihli hava fotoğrafında Kızılay çevresini bugünkü görüntüyle karşılaştırın.');
        const rasattepe = getStory('rasattepe-1940');
        expect(rasattepe.description).toContain('1944–1953');
        expect(rasattepe.references.some(reference => reference.url.includes('tr.wikipedia.org'))).toBe(true);
    });

    test('previous and next story navigation stops at the ends', () => {
        expect(adjacentStory('rasattepe-1940', -1)).toBeNull();
        expect(adjacentStory('rasattepe-1940', 1).id).toBe('asti-golf-plani');
        expect(adjacentStory('kizilay-1934', 1)).toBeNull();
        expect(adjacentStory('kizilay-1934', -1).id).toBe('baglica-2000');
        expect(adjacentStory('unknown', 1)).toBeNull();
    });
});
