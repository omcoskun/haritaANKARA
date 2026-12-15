import { describe, expect, test } from 'vitest';
import {
    chipLabelFor,
    completeRowsHeight,
    countYears,
    noResultsMessage,
    placeHeading,
    searchPlaceholder,
    searchResultsMaxHeight,
    searchStatusAnnouncement,
    stepActiveResult,
    SEARCH_LOAD_ERROR_TEXT,
    SEARCH_LOADING_TEXT,
    SEARCH_PLACEHOLDER,
    SEARCH_PLACEHOLDER_SHORT,
    SEARCH_STREETS_LOADING_TEXT,
    SEARCH_STREETS_UNAVAILABLE_TEXT
} from './SearchBox';
import { layers } from '../../data/layers';

describe('search coverage chips', () => {
    const samples = {
        exact: { id: 'a', year: 1940, shortName: '1940', displayName: '1940' },
        repeated: { id: 'b', year: 1934, shortName: 'Kızılay 1934', displayName: '1934 Kızılay' },
        approximate: {
            id: 'c', year: 1928, yearApproximate: true,
            shortName: 'Jansen genel plan', displayName: '~1928 Jansen — genel plan'
        },
        unknownYear: {
            id: 'd', year: null, shortName: 'Gar hava fotoğrafı', displayName: 'Gar (hava fotoğrafı)'
        }
    };

    test('shows null-year layers with their short name and no "null" year', () => {
        const counts = countYears([samples.unknownYear, samples.exact]);
        expect(counts[null]).toBeUndefined();
        expect(chipLabelFor(samples.unknownYear, counts)).toBe('Gar hava fotoğrafı');
        expect(chipLabelFor(samples.unknownYear, counts)).not.toContain('null');
    });

    test('keeps the year label for single layers and short names for repeated years', () => {
        expect(chipLabelFor(samples.exact, {})).toBe('1940');
        expect(chipLabelFor(samples.repeated, { 1934: 2 })).toBe('Kızılay 1934');
    });

    test('marks approximate years with a tilde', () => {
        expect(chipLabelFor(samples.approximate, {})).toBe('~1928');
        expect(chipLabelFor(samples.approximate, { 1928: 5 })).toBe('~1928 Jansen genel plan');
    });

    test('all catalog layers produce a non-empty chip label without "null"', () => {
        const counts = countYears(layers);
        layers.forEach(layer => {
            const label = chipLabelFor(layer, counts);
            expect(label.length).toBeGreaterThan(0);
            expect(label).not.toContain('null');
        });
    });
});

describe('search field and results layout helpers', () => {
    test('shortens the placeholder below 260 px but keeps the full text at 260 px', () => {
        expect(searchPlaceholder(259)).toBe(SEARCH_PLACEHOLDER_SHORT);
        expect(searchPlaceholder(260)).toBe(SEARCH_PLACEHOLDER);
        expect(searchPlaceholder(420)).toBe(SEARCH_PLACEHOLDER);
        expect(searchPlaceholder(0)).toBe(SEARCH_PLACEHOLDER);
        expect(SEARCH_PLACEHOLDER).toBe('Mahalle, semt veya yer ara');
        expect(SEARCH_PLACEHOLDER_SHORT).toBe('Yer ara');
    });

    test('limits results to 320 px, 40% of usable height and available space', () => {
        expect(searchResultsMaxHeight({ usableHeight: 1000, availableSpace: 600 })).toBe(320);
        expect(searchResultsMaxHeight({ usableHeight: 600, availableSpace: 600 })).toBe(240);
        expect(searchResultsMaxHeight({ usableHeight: 844, availableSpace: 200 })).toBe(200);
        expect(searchResultsMaxHeight({ usableHeight: 844, availableSpace: 0 })).toBe(0);
        expect(searchResultsMaxHeight({ usableHeight: 844 })).toBe(320);
    });

    test('fits complete measured result rows inside the available height', () => {
        const sixRows = [56, 56, 56, 56, 56, 56];
        expect(completeRowsHeight({ rowHeights: sixRows, available: 320 })).toBe(280);
        expect(completeRowsHeight({ rowHeights: sixRows, available: 227 })).toBe(224);
        expect(completeRowsHeight({ rowHeights: sixRows, available: 315 })).toBe(280);
        expect(completeRowsHeight({ rowHeights: [60, 60, 60], available: 180 })).toBe(180);
        expect(completeRowsHeight({ rowHeights: [60, 60, 60], available: 170 })).toBe(120);
        expect(completeRowsHeight({ available: 120 })).toBe(112);
        expect(completeRowsHeight({ available: 0 })).toBe(0);
    });

    test('builds the compact selected-place heading from name and location', () => {
        expect(placeHeading({ name: 'Kızılay', type: 'Semt', mahalle: null, ilce: 'Çankaya' }))
            .toBe('Kızılay · Çankaya');
        expect(placeHeading({ name: 'Kızılay Mahallesi', type: 'Mahalle', ilce: 'Çankaya' }))
            .toBe('Kızılay Mahallesi · Çankaya');
        expect(placeHeading({ name: 'Keçiören', type: 'İlçe' })).toBe('Keçiören');
        expect(placeHeading(null)).toBe('');
    });

    test('moves through results with wrap-around and handles closed lists', () => {
        expect(stepActiveResult({ activeIndex: -1, count: 3, direction: 1, open: false })).toBe(0);
        expect(stepActiveResult({ activeIndex: -1, count: 3, direction: -1, open: false })).toBe(2);
        expect(stepActiveResult({ activeIndex: 0, count: 3, direction: 1, open: true })).toBe(1);
        expect(stepActiveResult({ activeIndex: 2, count: 3, direction: 1, open: true })).toBe(0);
        expect(stepActiveResult({ activeIndex: 0, count: 3, direction: -1, open: true })).toBe(2);
        expect(stepActiveResult({ count: 0, direction: 1, open: true })).toBe(-1);
    });

    test('announces result count and loading/failure through one message', () => {
        expect(searchStatusAnnouncement({ coreStatus: 'loading' })).toBe(SEARCH_LOADING_TEXT);
        expect(searchStatusAnnouncement({ coreStatus: 'error' })).toBe(SEARCH_LOAD_ERROR_TEXT);
        expect(searchStatusAnnouncement({
            open: true, query: 'kizilay', resultCount: 4, coreStatus: 'ready', streetsStatus: 'loading'
        })).toBe('4 sonuç bulundu.');
        expect(searchStatusAnnouncement({
            open: true, query: 'kizilay', resultCount: 0, coreStatus: 'ready', streetsStatus: 'loading'
        })).toBe(SEARCH_STREETS_LOADING_TEXT);
        expect(searchStatusAnnouncement({
            open: true, query: 'kizilay', resultCount: 0, coreStatus: 'ready', streetsStatus: 'ready'
        })).toBe(noResultsMessage('kizilay'));
        expect(noResultsMessage('kizilay')).toBe('“kizilay” için yer bulunamadı.');
        const streetError = searchStatusAnnouncement({
            open: true, query: 'kizilay', resultCount: 0, coreStatus: 'ready', streetsStatus: 'error'
        });
        expect(streetError).toContain(SEARCH_STREETS_UNAVAILABLE_TEXT);
        expect(searchStatusAnnouncement({ open: true, query: '', resultCount: 0 })).toBe('');
    });
});
