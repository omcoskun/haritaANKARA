import { describe, expect, it } from 'vitest';
import { ACILIS, acilisBaglantisi } from './acilis';
import { okuBaglanti } from './baglanti';
import { STOPS } from './katalog';

describe('acilis', () => {
    it('opens the yellow 1924 map over Ulus with the compare line in the middle', () => {
        const link = acilisBaglantisi(1200);
        expect(link.view).toEqual({ center: [32.855, 39.9405], zoom: 15 });
        expect(link.sheets).toEqual(['ibrahimsaricicek-1924']);
        expect(STOPS[link.stop].layers.map(layer => layer.id)).toContain('ibrahimsaricicek-1924');
        expect(link.divider).toBe(50);
        expect(link.altta).toEqual([]);
    });

    it('steps half a level out on a phone', () => {
        expect(acilisBaglantisi(390).view.zoom).toBe(14.5);
        expect(acilisBaglantisi(639).view.zoom).toBe(14.5);
        expect(acilisBaglantisi(640).view.zoom).toBe(15);
    });

    it('is a link the reader accepts as it is', () => {
        expect(okuBaglanti(ACILIS)).not.toBeNull();
    });
});
