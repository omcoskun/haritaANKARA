import { describe, expect, it } from 'vitest';
import { ACILIS, acilisAdresi, acilisBaglantisi } from './acilis';
import { AYARLAR } from './ayarlar';
import { okuBaglanti } from './baglanti';
import { STOPS } from './katalog';

const KIYASLI = { ...AYARLAR, kiyasAcilista: true };
const KIYASSIZ = { ...AYARLAR, kiyasAcilista: false };

describe('acilis', () => {
    it('opens the yellow 1924 map over Ulus without the compare line by default', () => {
        expect(AYARLAR.kiyasAcilista).toBe(false);
        const link = acilisBaglantisi(1200);
        expect(link.view).toEqual({ center: [32.855, 39.9405], zoom: 15 });
        expect(link.sheets).toEqual(['ibrahimsaricicek-1924']);
        expect(STOPS[link.stop].layers.map(layer => layer.id)).toContain('ibrahimsaricicek-1924');
        expect(link.divider).toBeNull();
        expect(link.altta).toEqual([]);
        expect(acilisBaglantisi(1200, KIYASSIZ)).toEqual(link);
        expect(acilisAdresi(KIYASSIZ)).not.toMatch(/c=/);
    });

    it('opens with the compare line in the middle when the setting asks for it', () => {
        const link = acilisBaglantisi(1200, KIYASLI);
        expect(link.view).toEqual({ center: [32.855, 39.9405], zoom: 15 });
        expect(link.sheets).toEqual(['ibrahimsaricicek-1924']);
        expect(link.divider).toBe(50);
        expect(link.altta).toEqual([]);
        expect(acilisAdresi(KIYASLI)).toMatch(/&c=s50$/);
    });

    it('steps half a level out on a phone, either way', () => {
        [KIYASSIZ, KIYASLI].forEach(ayarlar => {
            expect(acilisBaglantisi(390, ayarlar).view.zoom).toBe(14.5);
            expect(acilisBaglantisi(639, ayarlar).view.zoom).toBe(14.5);
            expect(acilisBaglantisi(640, ayarlar).view.zoom).toBe(15);
        });
    });

    it('is a link the reader accepts as it is, either way', () => {
        expect(okuBaglanti(ACILIS)).not.toBeNull();
        expect(okuBaglanti(acilisAdresi(KIYASLI))).not.toBeNull();
    });

    it('leaves a shared link alone: its own c= decides, whatever the setting', () => {
        const kiyasli = okuBaglanti('#v=1&m=15/39.9405/32.855&l=1939-kizilay&c=s30');
        const duz = okuBaglanti('#v=1&m=15/39.9405/32.855&l=1939-kizilay');
        expect(kiyasli.divider).toBe(30);
        expect(duz.divider).toBeNull();
    });
});
