import { describe, expect, test } from 'vitest';
import { GEOREFERENCE_NOTE, getLayerInfoRows } from './LayerInfo';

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

    test('always provides the generic georeferencing note', () => {
        expect(GEOREFERENCE_NOTE).toBe(
            'Tarihî haritalar elle koordinatlandırıldığı için günümüz haritasıyla birkaç metre ile onlarca metre arasında kayma olabilir.'
        );
    });
});
