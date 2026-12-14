import { describe, expect, test } from 'vitest';
import { GEOREFERENCE_NOTE, GEOREFERENCE_SUMMARY, getLayerInfoRows } from './LayerInfo';

describe('layer info metadata rows', () => {
    test('renders only catalog fields that exist and omits empty metadata', () => {
        const rows = getLayerInfoRows({
            id: 'x',
            displayName: '1934',
            year: 1934,
            category: 'map',
            source: 'mapbox://example.tileset',
            institution: undefined,
            scale: '',
            description: undefined,
            originalImage: 'https://example.org/original.jpg',
            georefNotes: undefined,
            accuracyNotes: 'Not'
        });
        expect(rows.map(row => row.label)).toEqual([
            'Harita adı', 'Yıl', 'Kategori', 'Kaynak', 'Orijinal görüntü', 'Veri doğruluğu notları'
        ]);
        expect(rows.find(row => row.label === 'Kategori').value).toBe('Haritalar');
        expect(rows.find(row => row.label === 'Orijinal görüntü').href).toBe('https://example.org/original.jpg');
    });

    test('shows approximate years with a tilde and omits missing years', () => {
        const approxRows = getLayerInfoRows({
            id: 'a', displayName: '~1928 Jansen — genel plan', year: 1928, yearApproximate: true,
            category: 'plan', source: 'mapbox://example.a'
        });
        expect(approxRows.find(row => row.label === 'Yıl').value).toBe('~1928');
        const noYearRows = getLayerInfoRows({
            id: 'b', displayName: 'Gar (hava fotoğrafı)', year: null,
            category: 'aerialPhoto', source: 'mapbox://example.b'
        });
        expect(noYearRows.some(row => row.label === 'Yıl')).toBe(false);
    });

    test('always provides the generic georeferencing note', () => {
        expect(GEOREFERENCE_NOTE).toBe(
            'Tarihî haritalar elle koordinatlandırıldığı için günümüz haritasıyla birkaç metre ile onlarca metre arasında kayma olabilir.'
        );
        expect(GEOREFERENCE_SUMMARY).toBe(
            'Eski haritalar elle hizalandığı için günümüzle aralarında birkaç metre veya daha fazla fark olabilir.'
        );
    });
});
