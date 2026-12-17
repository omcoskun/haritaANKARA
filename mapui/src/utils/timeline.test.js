import { describe, expect, test } from 'vitest';
import { layers } from '../data/layers';
import {
    activeTimelineKey,
    adjacentYearKey,
    buildTimeline,
    candidatesFor,
    candidateDisplayName,
    candidateOptionLabel,
    categoryDots,
    categoryLabel,
    categoryMenuItems,
    centerScrollTarget,
    chosenLayerForGroup,
    compareLayersForSelection,
    edgeFadeGeometry,
    FAILED_MESSAGE,
    FILTER_TITLE,
    GO_TO_COVERAGE_LABEL,
    isShortTimelineHeight,
    LOADING_MESSAGE,
    orderedYearKeys,
    OUT_OF_COVERAGE_MESSAGE,
    PLAN_NOTE,
    PLAN_NOTICE_LABEL,
    pickLayerForYear,
    planNoteForLayer,
    pointerVelocity,
    RETRY_LABEL,
    scrollEdgeFlags,
    spacerWidths,
    timelineForCategory,
    timelineNavKey,
    timelineSnapTarget,
    timelineYearKeys,
    TIMELINE_PLAYBACK_ENABLED,
    todayAriaLabel,
    TODAY_KEY,
    TODAY_LABEL,
    UNKNOWN_COVERAGE_NOTE,
    yearAriaLabel,
    yearVisualLabel
} from './timeline';

const timeline = buildTimeline(layers);
const groupFor = year => timeline.find(group => group.year === year);

describe('buildTimeline', () => {
    test('groups the catalog years in order without duplicates', () => {
        expect(timelineYearKeys(timeline)).toEqual([
            1924, 1925, 1928, 1929, 1932, 1933, 1934, 1936, 1937, 1938, 1939, 1940,
            1950, 1957, 1960, 1965, 1967, 1972, 1975, 1982, 1998, 2000, 2011, 2018
        ]);
        expect(TODAY_KEY).toBe('today');
        expect(TODAY_LABEL).toBe('Bugün');
    });

    test('keeps null-year catalog layers out of the timeline but marks approximate groups', () => {
        // r11: the catalog has no estimated year left; one is marked here to keep the rule tested.
        const catalog = layers.map(layer => {
            if (layer.id === 'ankara-resimli-eglenceli') return { ...layer, year: null, yearApproximate: false };
            if (layer.id === 'ankara-hacettepe') return { ...layer, yearApproximate: true };
            return layer;
        });
        const nullYears = catalog.filter(layer => layer.year === null).map(layer => layer.id).sort();
        expect(nullYears).toEqual(['ankara-resimli-eglenceli']);
        const timeline = buildTimeline(catalog);
        const groupFor = year => timeline.find(group => group.year === year);
        const timelineLayerIds = new Set(timeline.flatMap(group => group.layers.map(layer => layer.id)));
        nullYears.forEach(id => expect(timelineLayerIds.has(id)).toBe(false));
        expect(groupFor(1975).yearApproximate).toBe(true);
        expect(groupFor(1928).yearApproximate).toBe(false);
        expect(groupFor(1933).yearApproximate).toBe(false);
        expect(groupFor(1934).yearApproximate).toBe(false);
    });

    test('keeps several layers of the same year together', () => {
        const group1934 = groupFor(1934);
        expect(group1934.layers.map(layer => layer.id).sort()).toEqual([
            'clbshfshp005214o7ad5sw4pi',
            'ibrahimsaricicek-1934'
        ]);
        expect(groupFor(1939).layers).toHaveLength(5);
        expect(groupFor(1937).layers).toHaveLength(2);
    });

    test('ignores layers without a year', () => {
        const result = buildTimeline([
            { id: 'a', year: 1940 },
            { id: 'b', year: null },
            { id: 'c', year: undefined },
            null
        ]);
        expect(result).toHaveLength(1);
        expect(result[0].layers.map(layer => layer.id)).toEqual(['a']);
    });
});

describe('category filters', () => {
    test('filters the years that have a layer in the category', () => {
        const plans = timelineForCategory(timeline, 'plan');
        expect(plans.map(group => group.year)).toEqual([1928, 1933, 1936, 1937, 1938, 1950, 1957]);
        plans.forEach(group => {
            group.layers.forEach(layer => expect(layer.category).toBe('plan'));
        });
    });

    test('candidates per year and category', () => {
        expect(candidatesFor(groupFor(1934), 'map').map(layer => layer.id)).toEqual(['ibrahimsaricicek-1934']);
        expect(candidatesFor(groupFor(1934), 'aerialPhoto').map(layer => layer.id)).toEqual(['clbshfshp005214o7ad5sw4pi']);
        expect(candidatesFor(groupFor(1934), 'plan')).toEqual([]);
        expect(candidatesFor(groupFor(1934), null)).toHaveLength(2);
    });

    test('picks the preferred layer and keeps a chosen one when still available', () => {
        expect(pickLayerForYear(groupFor(1934), 'aerialPhoto').id).toBe('clbshfshp005214o7ad5sw4pi');
        expect(pickLayerForYear(groupFor(1934), null).id).toBe('ibrahimsaricicek-1934');
        expect(pickLayerForYear(groupFor(1934), null, {
            keepLayerId: 'clbshfshp005214o7ad5sw4pi'
        }).id).toBe('clbshfshp005214o7ad5sw4pi');
        expect(pickLayerForYear(groupFor(1934), 'plan')).toBeNull();
    });

    test('reads category labels from the catalog headings', () => {
        expect(categoryLabel('map', [
            { id: 'map', label: 'Haritalar' }
        ])).toBe('Haritalar');
        expect(categoryLabel('missing', [])).toBe('');
    });
});

describe('timeline details', () => {
    test('marks plans as proposals, not built city fabric', () => {
        const plan = layers.find(layer => layer.category === 'plan');
        const mapLayer = layers.find(layer => layer.category === 'map');
        expect(planNoteForLayer(plan)).toBe(PLAN_NOTE);
        expect(planNoteForLayer(mapLayer)).toBeNull();
        expect(PLAN_NOTE).toContain('imar planıdır');
        expect(PLAN_NOTE).toContain('gerçekleşmiş kent dokusunu değil');
    });

    test('has the Turkish coverage and notice texts from the spec', () => {
        expect(OUT_OF_COVERAGE_MESSAGE).toBe('Bu yıl için bulunduğunuz bölgede görüntü bulunmuyor.');
        expect(GO_TO_COVERAGE_LABEL).toBe('Haritanın kapsadığı alana git');
        expect(UNKNOWN_COVERAGE_NOTE).toBe('Bu konumdaki kapsam bilinmiyor.');
        expect(PLAN_NOTICE_LABEL).toBe('İmar planı · Önerilen düzenleme');
        expect(LOADING_MESSAGE).toBe('Görüntü yükleniyor…');
        expect(FAILED_MESSAGE).toBe('Görüntü yüklenemedi.');
        expect(RETRY_LABEL).toBe('Tekrar dene');
        expect(FILTER_TITLE).toBe('Görüntü türü');
    });

    test('does not enable automatic playback in this redesign', () => {
        expect(TIMELINE_PLAYBACK_ENABLED).toBe(false);
    });

    test('finds the previous and next year in the filtered timeline', () => {
        expect(adjacentYearKey(timeline, null, 1940, -1)).toBe(1939);
        expect(adjacentYearKey(timeline, null, 1940, 1)).toBe(1950);
        expect(adjacentYearKey(timeline, 'plan', 1950, -1)).toBe(1938);
        expect(adjacentYearKey(timeline, 'plan', 1950, 1)).toBe(1957);
        expect(adjacentYearKey(timeline, 'plan', 1928, -1)).toBeNull();
        expect(adjacentYearKey(timeline, 'plan', 1937, -1)).toBe(1936);
        expect(adjacentYearKey(timeline, 'plan', 1957, 1)).toBeNull();
        expect(adjacentYearKey(timeline, null, null, 1)).toBe(1924);
        expect(adjacentYearKey(timeline, null, null, -1)).toBe(2018);
    });

    test('selects the historical layer as the left side of swipe compare', () => {
        expect(compareLayersForSelection('swipe', 'layer-a')).toEqual(['layer-a', null]);
        expect(compareLayersForSelection('normal', 'layer-a')).toBeNull();
        expect(compareLayersForSelection('opacity', 'layer-a')).toBeNull();
        expect(compareLayersForSelection('swipe', null)).toBeNull();
    });
});

describe('previous and next with Bugün', () => {
    test('next after the last historical year selects Bugün and Bugün goes back to the latest year', () => {
        expect(timelineNavKey(timeline, null, 2018, 1)).toBe(TODAY_KEY);
        expect(timelineNavKey(timeline, null, TODAY_KEY, -1)).toBe(2018);
        expect(timelineNavKey(timeline, null, TODAY_KEY, 1)).toBeNull();
        expect(timelineNavKey(timeline, null, 1924, -1)).toBeNull();
        expect(timelineNavKey(timeline, null, 1924, 1)).toBe(1925); // r6: the Ottoman original is 1925
        expect(timelineNavKey(timeline, null, 1925, 1)).toBe(1928);
    });

    test('respects the active category filter', () => {
        expect(timelineNavKey(timeline, 'plan', 1957, 1)).toBe(TODAY_KEY);
        expect(timelineNavKey(timeline, 'plan', TODAY_KEY, -1)).toBe(1957);
        expect(timelineNavKey(timeline, 'plan', 1950, -1)).toBe(1938);
        expect(timelineNavKey(timeline, 'plan', 1950, 1)).toBe(1957);
        expect(timelineNavKey(timeline, 'plan', 1928, -1)).toBeNull();
        expect(activeTimelineKey(null)).toBe(TODAY_KEY);
        expect(activeTimelineKey(1940)).toBe(1940);
        expect(orderedYearKeys(timelineForCategory(timeline, 'plan')))
            .toEqual([1928, 1933, 1936, 1937, 1938, 1950, 1957, TODAY_KEY]);
    });
});

describe('year chip presentation', () => {
    test('builds visual labels with formatYearLabel and approximate markers', () => {
        expect(yearVisualLabel(groupFor(1928))).toBe('1928');
        expect(yearVisualLabel({ ...groupFor(1928), yearApproximate: true })).toBe('~1928');
        expect(yearVisualLabel(groupFor(1934))).toBe('1934');
        expect(yearVisualLabel(null)).toBe('');
    });

    test('derives candidate names and chooser option labels from the catalog', () => {
        const map1934 = groupFor(1934).layers.find(layer => layer.category === 'map');
        const aerial1934 = groupFor(1934).layers.find(layer => layer.category === 'aerialPhoto');
        const plan1937 = groupFor(1937).layers.find(layer => layer.category === 'plan');
        expect(candidateDisplayName(map1934)).toBe('Harita');
        expect(candidateDisplayName(aerial1934)).toBe('Kızılay');
        expect(candidateOptionLabel(aerial1934)).toBe('Kızılay · Hava fotoğrafı');
        expect(candidateOptionLabel(map1934)).toBe('Harita');
        expect(candidateDisplayName(plan1937)).toBe('Jansen 1/2k');
        expect(candidateOptionLabel(plan1937)).toBe('Jansen 1/2k · Plan');
        expect(candidateOptionLabel(null)).toBe('');
    });

    test('renders up to three category dots; the active chip uses the selected candidate category', () => {
        const group1934 = groupFor(1934);
        expect(categoryDots(group1934, { category: 'plan' })).toEqual([]);
        expect(categoryDots(group1934)).toEqual(['map', 'aerialPhoto']);
        const aerial1934 = group1934.layers.find(layer => layer.category === 'aerialPhoto');
        expect(categoryDots(group1934, {
            selectedLayerId: aerial1934.id,
            isActive: true
        })).toEqual(['aerialPhoto']);
        expect(categoryDots(group1934, { category: 'map' })).toEqual(['map']);
        const synthetic = {
            year: 2000,
            layers: ['a', 'b', 'c', 'd'].map(category => ({ id: category, category }))
        };
        expect(categoryDots(synthetic)).toEqual(['a', 'b', 'c']);
    });

    test('uses the accessible year labels from the spec', () => {
        expect(yearAriaLabel({
            year: 1924,
            yearApproximate: false,
            count: 2,
            categoryId: 'map'
        })).toBe('1924, 2 görüntü');
        expect(yearAriaLabel({
            year: 1928,
            yearApproximate: true,
            count: 5,
            categoryId: 'plan'
        })).toBe('Yaklaşık 1928, 5 görüntü');
        expect(yearAriaLabel({
            year: 1934,
            yearApproximate: false,
            count: 2,
            selected: true
        })).toBe('1934, 2 görüntü, seçili');
        expect(yearAriaLabel({
            year: 1940,
            yearApproximate: false,
            count: 1,
            categoryId: 'map'
        })).toBe('1940, harita');
        expect(todayAriaLabel()).toBe('Bugün, uydu görüntüsü');
        expect(todayAriaLabel(true)).toBe('Bugün, uydu görüntüsü, seçili');
    });

    test('lists category filter options with Tümü first', () => {
        const items = categoryMenuItems([
            { id: 'map', label: 'Haritalar' },
            { id: 'plan', label: 'Planlar' },
            { id: 'aerialPhoto', label: 'Hava fotoğrafları' }
        ], 'plan');
        expect(items.map(item => item.label)).toEqual([
            'Tümü', 'Haritalar', 'Planlar', 'Hava fotoğrafları'
        ]);
        expect(items.map(item => item.selected)).toEqual([false, false, true, false]);
        expect(categoryMenuItems([{ id: 'map', label: 'Haritalar' }], null)[0].selected).toBe(true);
    });

    test('keeps describing the current map when a filter excludes the selected year', () => {
        const group1934 = groupFor(1934);
        const aerial1934 = group1934.layers.find(layer => layer.category === 'aerialPhoto');
        expect(chosenLayerForGroup(group1934, { category: 'plan' })).toBeNull();
        expect(chosenLayerForGroup(group1934, {
            category: 'plan',
            selectedLayerId: aerial1934.id
        }).id).toBe(aerial1934.id);
        expect(chosenLayerForGroup(group1934, {
            category: null,
            openLayers: ['missing', aerial1934.id]
        }).id).toBe(aerial1934.id);
        expect(chosenLayerForGroup(group1934, {
            category: null,
            selectedLayerId: aerial1934.id
        }).id).toBe(aerial1934.id);
    });
});

describe('horizontal rail geometry and gestures', () => {
    test('edge fade flags use the >2 px threshold at both ends', () => {
        expect(scrollEdgeFlags({ scrollLeft: 0, scrollWidth: 500, clientWidth: 200 }))
            .toEqual({ canScrollLeft: false, canScrollRight: true });
        expect(scrollEdgeFlags({ scrollLeft: 2, scrollWidth: 500, clientWidth: 200 }))
            .toEqual({ canScrollLeft: false, canScrollRight: true });
        expect(scrollEdgeFlags({ scrollLeft: 2.5, scrollWidth: 500, clientWidth: 200 }))
            .toEqual({ canScrollLeft: true, canScrollRight: true });
        expect(scrollEdgeFlags({ scrollLeft: 300, scrollWidth: 500, clientWidth: 200 }))
            .toEqual({ canScrollLeft: true, canScrollRight: false });
        expect(scrollEdgeFlags({ scrollLeft: 298, scrollWidth: 500, clientWidth: 200 }))
            .toEqual({ canScrollLeft: true, canScrollRight: false });
        expect(scrollEdgeFlags({ scrollLeft: 297.5, scrollWidth: 500, clientWidth: 200 }))
            .toEqual({ canScrollLeft: true, canScrollRight: true });
    });

    test('edge fade geometry hides clipped chips and ramps before the next label', () => {
        expect(edgeFadeGeometry({
            railLeft: 100,
            railRight: 500,
            chips: [
                { left: 60, right: 132 },
                { left: 136, right: 208 },
                { left: 470, right: 542 }
            ]
        })).toEqual({
            leftHide: 32,
            leftRamp: 4,
            rightHide: 30,
            rightRamp: 4
        });
        expect(edgeFadeGeometry({
            railLeft: 100,
            railRight: 500,
            chips: [{ left: 120, right: 192 }, { left: 400, right: 472 }]
        })).toEqual({
            leftHide: 0,
            leftRamp: 0,
            rightHide: 0,
            rightRamp: 0
        });
        expect(edgeFadeGeometry()).toEqual({
            leftHide: 0,
            leftRamp: 0,
            rightHide: 0,
            rightRamp: 0
        });
    });

    test('edge fade keeps mostly visible neighbouring chips under an 18 px fade', () => {
        expect(edgeFadeGeometry({
            railLeft: 0,
            railRight: 208,
            chips: [
                { left: -10, right: 62 },
                { left: 112, right: 184 },
                { left: 144, right: 216 }
            ]
        })).toEqual({
            leftHide: 0,
            leftRamp: 18,
            rightHide: 0,
            rightRamp: 18
        });
        // A small clipped fragment (less than half visible) is still fully hidden.
        expect(edgeFadeGeometry({
            railLeft: 0,
            railRight: 208,
            chips: [
                { left: -60, right: 12 },
                { left: 16, right: 88 }
            ]
        })).toEqual({
            leftHide: 12,
            leftRamp: 6,
            rightHide: 0,
            rightRamp: 0
        });
    });

    test('dynamic start and end spacers center the first and last chips', () => {
        expect(spacerWidths({ railWidth: 300, firstChipWidth: 68, lastChipWidth: 88 }))
            .toEqual({ start: 112, end: 102 });
        expect(spacerWidths({
            railWidth: 300,
            firstChipWidth: 68,
            lastChipWidth: 88,
            gap: 0
        })).toEqual({ start: 116, end: 106 });
        expect(spacerWidths({ railWidth: 100, firstChipWidth: 68, lastChipWidth: 88, gap: 4 }))
            .toEqual({ start: 12, end: 2 });
        expect(spacerWidths({ railWidth: 40, firstChipWidth: 68, lastChipWidth: 88 }))
            .toEqual({ start: 0, end: 0 });
        expect(spacerWidths()).toEqual({ start: 0, end: 0 });
    });

    test('centering target follows the spec formula and clamps to the scroll range', () => {
        expect(centerScrollTarget({
            railScrollLeft: 100,
            railClientWidth: 400,
            railLeft: 50,
            chipLeft: 250,
            chipWidth: 88,
            scrollWidth: 1000
        })).toBe(144);
        expect(centerScrollTarget({
            railScrollLeft: 0,
            railClientWidth: 400,
            railLeft: 50,
            chipLeft: 1500,
            chipWidth: 88,
            scrollWidth: 1000
        })).toBe(600);
        expect(centerScrollTarget({
            railScrollLeft: 0,
            railClientWidth: 400,
            railLeft: 50,
            chipLeft: 60,
            chipWidth: 88,
            scrollWidth: 1000
        })).toBe(0);
    });

    test('short layout is detected from the layout height including the safe area', () => {
        expect(isShortTimelineHeight(56, 0)).toBe(true);
        expect(isShortTimelineHeight(112, 0)).toBe(false);
        expect(isShortTimelineHeight(90, 34)).toBe(true);
        expect(isShortTimelineHeight(146, 34)).toBe(false);
        expect(isShortTimelineHeight(undefined, 0)).toBe(false);
    });

    test('velocity uses an 80 ms sampling window and stationary releases are zero', () => {
        expect(pointerVelocity([
            { x: 100, time: 0 },
            { x: 130, time: 40 },
            { x: 160, time: 80 }
        ], 90)).toBeCloseTo(0.75, 5);
        expect(pointerVelocity([
            { x: 100, time: 0 },
            { x: 130, time: 40 },
            { x: 160, time: 80 }
        ], 200)).toBe(0);
        expect(pointerVelocity([{ x: 10, time: 0 }], 10)).toBe(0);
        expect(pointerVelocity([], 10)).toBe(0);
    });

    test('snap target projects velocity and chooses the nearest centered chip', () => {
        const base = {
            clientWidth: 300,
            maxScroll: 600,
            chipCenters: [150, 300, 450]
        };
        expect(timelineSnapTarget({ ...base, scrollLeft: 140, velocity: 0 })).toBe(150);
        expect(timelineSnapTarget({ ...base, scrollLeft: 140, velocity: 1 })).toBe(300);
        expect(timelineSnapTarget({ ...base, scrollLeft: 75, velocity: 0 })).toBe(0);
        expect(timelineSnapTarget({ ...base, scrollLeft: 500, velocity: 5 })).toBe(300);
        expect(timelineSnapTarget({ ...base, scrollLeft: 100, chipCenters: [] })).toBe(100);
    });
});
