import { describe, expect, test } from 'vitest';
import { layers, LAYER_CATEGORIES } from '../data/layers';
import {
    getCategoryIcon,
    getCategoryLabel,
    getLayerPresentation,
    getLayerTitle,
    halfSheetLayout,
    moveLayerInOrder,
    QUICK_CHOICE_IDS,
    reorderAnnouncement,
    sortLayersChronologically,
    sortedLayersForCategory,
    turkishOrdinal
} from './layerPresentation';

const byId = Object.fromEntries(layers.map(layer => [layer.id, layer]));

describe('layer presentation titles', () => {
    test('constructs readable titles from the verified category for bare years', () => {
        expect(getLayerTitle(byId['ibrahimsaricicek-1940'])).toBe('1940 · Harita');
        expect(getLayerTitle(byId['ibrahimsaricicek-1950'])).toBe('1950 · Plan');
        expect(getLayerTitle(byId['clbmhv89d000d14pg66gc1vz9'])).toBe('2018 · Hava fotoğrafı');
    });

    test('formats named and approximate entries without repeating the year', () => {
        expect(getLayerTitle(byId['clbshfshp005214o7ad5sw4pi'])).toBe('1934 · Kızılay');
        expect(getLayerTitle(byId['ankara-jansen-22581'])).toBe('1928 · Jansen genel plan');
        expect(getLayerTitle({ ...byId['ankara-jansen-22581'], yearApproximate: true })).toBe('~1928 · Jansen genel plan');
        expect(getLayerTitle(byId['ibrahimsaricicek-jansen2k'])).toBe('1937 · Jansen 1/2k');
        expect(getLayerTitle(byId['ibrahimsaricicek-1924'])).toBe('1924 · Harita');
        expect(getLayerTitle(byId['ankara-1960s'])).toBe('1950 · Ankara haritası 1/15000');
        expect(getLayerTitle(byId['ankara-1957-hava'])).toBe('1957 · Hava fotoğrafı');
        expect(getLayerPresentation(byId['ibrahimsaricicek-1940']).rowTitle).toBe('Harita');
        expect(getLayerPresentation(byId['clbshfshp005214o7ad5sw4pi']).rowTitle).toBe('Kızılay');
        expect(getLayerPresentation(byId['ankara-jansen-22581']).rowTitle).toBe('Jansen genel plan');
    });

    test('keeps unknown years on the original short name with explicit metadata', () => {
        // Resimli Ankara as it was before its year (1965) was known.
        const presentation = getLayerPresentation({ ...byId['ankara-resimli-eglenceli'], displayName: 'Resimli Ankara haritası (eğlenceli)', year: null, yearApproximate: false });
        expect(presentation.title).toBe('Resimli Ankara');
        expect(presentation.rowTitle).toBe('Resimli Ankara');
        expect(presentation.yearBadge).toBe('—');
        expect(presentation.metadata).toBe('Tarihi bilinmiyor');
        expect(presentation.unknownYear).toBe(true);
    });

    test('every catalog layer has a non-empty title and a year badge', () => {
        layers.forEach(layer => {
            const presentation = getLayerPresentation(layer);
            expect(presentation.title.length).toBeGreaterThan(0);
            expect(presentation.title).not.toContain('null');
            expect(presentation.title).not.toContain('undefined');
            expect(presentation.yearBadge.length).toBeGreaterThan(0);
            expect(presentation.categoryLabel).toBeTruthy();
            expect(presentation.categorySingular).toBeTruthy();
        });
    });

    test('maps categories to labels and icons', () => {
        expect(LAYER_CATEGORIES.map(category => getCategoryLabel(category.id))).toEqual([
            'Haritalar', 'Planlar', 'Hava fotoğrafları'
        ]);
        expect(getCategoryIcon('map')).toBe('layers');
        expect(getCategoryIcon('plan')).toBe('flatView');
        expect(getCategoryIcon('aerialPhoto')).toBe('opacity');
        expect(getCategoryLabel('unknown')).toBe('');
        expect(getCategoryIcon('unknown')).toBe('layers');
    });
});

describe('chronological catalog ordering', () => {
    test('sorts a copy by year, undated last, stable within a year', () => {
        const source = [
            { id: 'u1', year: null },
            { id: 'b', year: 1940 },
            { id: 'a', year: 1924 },
            { id: 'c1', year: 1924 },
            { id: 'u2', year: null }
        ];
        const sorted = sortLayersChronologically(source);
        expect(sorted.map(layer => layer.id)).toEqual(['a', 'c1', 'b', 'u1', 'u2']);
        expect(source.map(layer => layer.id)).toEqual(['u1', 'b', 'a', 'c1', 'u2']);
    });

    test('sorts each category copy and keeps original within-year order', () => {
        const maps = sortedLayersForCategory(layers, 'map');
        expect(maps.every(layer => layer.category === 'map')).toBe(true);
        const years = maps.map(layer => layer.year).filter(year => year !== null);
        expect(years).toEqual(years.slice().sort((a, b) => a - b));
        expect(maps.every(layer => layer.year !== null)).toBe(true);
        const first1924Index = layers.filter(layer => layer.category === 'map').findIndex(layer => layer.year === 1924);
        const sortedFirst1924 = maps.findIndex(layer => layer.year === 1924);
        expect(sortedFirst1924).toBe(0);
        expect(first1924Index).toBeGreaterThanOrEqual(0);
    });
});

describe('layer reordering helpers', () => {
    test('moves one position up or down in the bottom-to-top array', () => {
        const open = ['a', 'b', 'c'];
        expect(moveLayerInOrder(open, 'b', 'up')).toEqual(['a', 'c', 'b']);
        expect(moveLayerInOrder(open, 'b', 'down')).toEqual(['b', 'a', 'c']);
        expect(moveLayerInOrder(open, 'c', 'up')).toBe(open);
        expect(moveLayerInOrder(open, 'a', 'down')).toBe(open);
        expect(moveLayerInOrder(open, 'missing', 'up')).toBe(open);
        expect(open).toEqual(['a', 'b', 'c']);
    });

    test('announces top and ordinal moves in Turkish', () => {
        expect(turkishOrdinal(1)).toBe('birinci');
        expect(turkishOrdinal(2)).toBe('ikinci');
        expect(turkishOrdinal(3)).toBe('üçüncü');
        expect(turkishOrdinal(11)).toBe('11.');
        expect(reorderAnnouncement({ id: 'b', displayName: '1940' }, ['a', 'b'])).toBe('1940 en üste taşındı.');
        expect(reorderAnnouncement({ id: 'c', displayName: '1934 Kızılay' }, ['c', 'b', 'a']))
            .toBe('1934 Kızılay üçüncü sıraya taşındı.');
        expect(reorderAnnouncement({ id: 'a', displayName: '1934 Kızılay' }, ['a', 'b']))
            .toBe('1934 Kızılay ikinci sıraya taşındı.');
    });
});

describe('half sheet content fitting', () => {
    test('fits all categories and two quick choices at the primary phone height', () => {
        const layout = halfSheetLayout({ halfHeight: 380 });
        expect(layout.bodyHeight).toBe(316);
        expect(layout.categoryRowHeight).toBe(52);
        expect(layout.showQuickHeading).toBe(true);
        expect(layout.quickChoiceCount).toBe(2);
        expect(layout.showShowAll).toBe(false);
    });

    test('omits the heading at half heights of 300 px and below', () => {
        const layout = halfSheetLayout({ halfHeight: 300 });
        expect(layout.categoryRowHeight).toBe(52);
        expect(layout.showQuickHeading).toBe(false);
        expect(layout.quickChoiceCount).toBe(1);
        expect(layout.showShowAll).toBe(false);
    });

    test('shows all three quick choices on the large phone and tablet', () => {
        expect(halfSheetLayout({ halfHeight: 419 }).quickChoiceCount).toBe(3);
        expect(halfSheetLayout({ halfHeight: 460 }).quickChoiceCount).toBe(3);
    });

    test('shows no partial rows on the smallest phone', () => {
        const layout = halfSheetLayout({ halfHeight: 256 });
        expect(layout.bodyHeight).toBe(192);
        expect(layout.categoryRowHeight).toBe(52);
        expect(layout.quickChoiceCount).toBe(0);
        expect(layout.showQuickHeading).toBe(false);
        expect(layout.showShowAll).toBe(false);
    });

    test('offers Tümünü göster only when no complete row fits but a 44 px action does', () => {
        // body 200 - 156 = 44: room for Tümünü göster but not a 48 px row.
        const layout = halfSheetLayout({ halfHeight: 264 });
        expect(layout.bodyHeight).toBe(200);
        expect(layout.categoryRowHeight).toBe(52);
        expect(layout.quickChoiceCount).toBe(0);
        expect(layout.showShowAll).toBe(true);
    });

    test('replaces quick choices with compact active summaries when layers are open', () => {
        const layout = halfSheetLayout({
            halfHeight: 380,
            hasOpenLayers: true,
            openLayerCount: 3
        });
        expect(layout.quickChoiceCount).toBe(0);
        expect(layout.showQuickHeading).toBe(false);
        expect(layout.activeSummaryCount).toBe(3);
        expect(layout.showShowAll).toBe(false);
        const tight = halfSheetLayout({
            halfHeight: 300,
            hasOpenLayers: true,
            openLayerCount: 2
        });
        expect(tight.activeSummaryCount).toBe(1);
    });

    test('reserves the comparison action row in the half sheet and shortens rows when needed', () => {
        const large = halfSheetLayout({ halfHeight: 380, compareActive: true });
        expect(large.bodyHeight).toBe(380 - 64 - 52);
        expect(large.categoryRowHeight).toBe(52);
        expect(large.quickChoiceCount).toBe(1);
        expect(large.showShowAll).toBe(false);

        const phone = halfSheetLayout({ halfHeight: 300, compareActive: true });
        expect(phone.bodyHeight).toBe(300 - 64 - 52);
        expect(phone.categoryRowHeight).toBe(44);
        expect(phone.quickChoiceCount).toBe(1);
        expect(phone.showShowAll).toBe(false);

        const smallest = halfSheetLayout({ halfHeight: 256, compareActive: true });
        expect(smallest.bodyHeight).toBe(256 - 64 - 52);
        expect(smallest.categoryRowHeight).toBe(44);
        expect(smallest.quickChoiceCount).toBe(0);
        expect(smallest.showShowAll).toBe(false);
    });

    test('uses 44 px categories when three 52 px rows cannot fit', () => {
        const layout = halfSheetLayout({ halfHeight: 200 });
        expect(layout.bodyHeight).toBe(136);
        expect(layout.categoryRowHeight).toBe(44);
    });

    test('subtracts the bottom safe area from the body height', () => {
        const layout = halfSheetLayout({ halfHeight: 380 + 34, safeBottom: 34 });
        expect(layout.bodyHeight).toBe(316);
        expect(layout.quickChoiceCount).toBe(2);
    });

    test('quick choices use the three verified catalog entries', () => {
        expect(QUICK_CHOICE_IDS.map(id => byId[id].displayName)).toEqual([
            '1934 Kızılay', '1940', '1937 Jansen 1/2k'
        ]);
    });
});
