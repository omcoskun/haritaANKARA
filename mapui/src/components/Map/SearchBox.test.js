import { describe, expect, test } from 'vitest';
import { chipLabelFor, countYears } from './SearchBox';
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
