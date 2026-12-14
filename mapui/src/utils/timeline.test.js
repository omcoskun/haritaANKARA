import { describe, expect, test } from 'vitest';
import { layers } from '../data/layers';
import {
    adjacentYearKey,
    buildTimeline,
    candidatesFor,
    categoryLabel,
    compareLayersForSelection,
    GO_TO_COVERAGE_LABEL,
    OUT_OF_COVERAGE_MESSAGE,
    PLAN_NOTE,
    pickLayerForYear,
    planNoteForLayer,
    timelineForCategory,
    timelineYearKeys,
    TODAY_KEY,
    TODAY_LABEL,
    UNKNOWN_COVERAGE_NOTE
} from './timeline';

const timeline = buildTimeline(layers);
const groupFor = year => timeline.find(group => group.year === year);

describe('buildTimeline', () => {
    test('groups the catalog years in order without duplicates', () => {
        expect(timelineYearKeys(timeline)).toEqual([
            1924, 1928, 1929, 1930, 1932, 1934, 1936, 1937, 1938, 1939, 1940,
            1950, 1957, 1960, 1967, 1972, 1982, 1998, 2000, 2011, 2018
        ]);
        expect(TODAY_KEY).toBe('today');
        expect(TODAY_LABEL).toBe('Bugün');
    });

    test('keeps null-year catalog layers out of the timeline but marks approximate groups', () => {
        const nullYears = layers.filter(layer => layer.year === null).map(layer => layer.id).sort();
        expect(nullYears).toEqual([
            'ankara-hacettepe',
            'ankara-hava-gar-okan',
            'ankara-hava-kale-okan',
            'ankara-resimli-eglenceli'
        ]);
        const timelineLayerIds = new Set(timeline.flatMap(group => group.layers.map(layer => layer.id)));
        nullYears.forEach(id => expect(timelineLayerIds.has(id)).toBe(false));
        expect(groupFor(1928).yearApproximate).toBe(true);
        expect(groupFor(1930).yearApproximate).toBe(true);
        expect(groupFor(1960).yearApproximate).toBe(true);
        expect(groupFor(1934).yearApproximate).toBe(false);
    });

    test('keeps several layers of the same year together', () => {
        const group1934 = groupFor(1934);
        expect(group1934.layers.map(layer => layer.id).sort()).toEqual([
            'clbshfshp005214o7ad5sw4pi',
            'ibrahimsaricicek-1934'
        ]);
        expect(groupFor(1939).layers).toHaveLength(3);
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
        expect(plans.map(group => group.year)).toEqual([1928, 1930, 1936, 1937, 1938, 1950, 1957]);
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

    test('has the Turkish coverage texts from the brief', () => {
        expect(OUT_OF_COVERAGE_MESSAGE).toBe('Bu yıl için bulunduğunuz bölgede görüntü bulunmuyor.');
        expect(GO_TO_COVERAGE_LABEL).toBe('Haritanın kapsadığı alana git');
        expect(UNKNOWN_COVERAGE_NOTE).toContain('Kapsamı bilinmiyor');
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
