import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, it, expect } from 'vitest';
import Kunye, { kunyeAdi, yerelEylem } from './Kunye';
import { KATALOG, STOPS, TODAY, stopIndexByKey } from './katalog';
import { LAYER_CATEGORIES } from '../data/layers';

const [HARITA, , HAVA] = LAYER_CATEGORIES.map(category => category.id);

describe('Kunye', () => {
    it('a single image: only its name, no stack, no arrow, no year', () => {
        const html = renderToStaticMarkup(<Kunye ad="Ankara haritası" />);

        expect(html).toBe('<section class="kunye" id="kunye" aria-label="Ekrandaki görüntü"><div class="kunye__sec"><span class="kunye__metin"><span class="kunye__ad">Ankara haritası</span></span></div></section>');
        expect(html).not.toContain('<button');
        expect(html).not.toContain('kunye__yil');
        expect(html).not.toContain('kunye__baski');
        expect(html).not.toContain('kunye__ok');
    });

    it('a year with several images: one button with the stack, the name and "… seç ⌄"', () => {
        const html = renderToStaticMarkup(
            <Kunye
                ad="Hava fotoğrafları"
                eylem="Bölge seç"
                katman={KATALOG[0]}
                secilebilir
                etiket="1939, 4 hava fotoğrafı. 5 görüntüden 4’ü açık. Görüntü seç."
                acik
            />
        );
        expect(html).toContain('<button type="button" id="kunye-sec" class="kunye__sec kunye__sec--dugme acik" aria-label="1939, 4 hava fotoğrafı. 5 görüntüden 4’ü açık. Görüntü seç." aria-expanded="true" aria-controls="secici">');
        expect(html).toContain('<span class="kunye__baski" aria-hidden="true"><span class="onizleme onizleme--bekliyor kunye__resim" aria-hidden="true">');
        expect(html).toContain('<span class="kunye__ad">Hava fotoğrafları</span>');
        expect(html).toContain('<span class="kunye__eylem">Bölge seç<svg class="ikon kunye__ok"');
        expect(html).not.toContain('kunye__yil');
        // Counts are only spoken: nothing printed carries a digit.
        expect(html.replace(/<[^>]*>/g, ' ')).not.toMatch(/\d/);
    });

    it('reports the closed selector', () => {
        const html = renderToStaticMarkup(<Kunye ad="Ankara Şehir Haritası" eylem="Harita seç" secilebilir />);
        expect(html).toContain('class="kunye__sec kunye__sec--dugme" aria-expanded="false"');
        expect(html).toContain('Harita seç');
    });
});

describe('kunyeAdi', () => {
    const hava = { category: HAVA };
    const harita = { category: HARITA };

    it('keeps the name of a single sheet', () => {
        expect(kunyeAdi([harita], 'Ankara haritası')).toBe('Ankara haritası');
        expect(kunyeAdi([], 'Uydu görüntüsü')).toBe('Uydu görüntüsü');
    });

    it('names several sheets of one kind by the kind, without a count', () => {
        expect(kunyeAdi([hava, hava, hava], '3 hava fotoğrafı')).toBe('Hava fotoğrafları');
        expect(kunyeAdi([harita, harita], '2 harita')).toBe('Haritalar');
    });

    it('takes the numbers out of a mix', () => {
        expect(kunyeAdi([harita, hava, hava], 'Harita ve 2 hava fotoğrafı')).toBe('Harita ve hava fotoğrafı');
    });
});

describe('yerelEylem', () => {
    it('offers a region for photographs, a map for maps, a plan for plans', () => {
        expect(yerelEylem(STOPS[stopIndexByKey('1939')])).toBe('Bölge seç');
        // r11: no year has two maps any more (the 1/15000 map went to 1950, beside a plan); two
        // maps are made up here.
        expect(yerelEylem({ layers: [{ category: HARITA }, { category: HARITA }] })).toBe('Harita seç');
        expect(yerelEylem(STOPS[stopIndexByKey('1960')])).toBe(null);
        // r13: 1924 holds the city map and its Ottoman original again.
        expect(yerelEylem(STOPS[stopIndexByKey('1924')])).toBe('Harita seç');
        expect(yerelEylem(STOPS[stopIndexByKey('1928')])).toBe('Plan seç');
    });

    it('offers an image for a year that mixes kinds (r11: 1950, a plan and a map)', () => {
        expect(yerelEylem(STOPS[stopIndexByKey('1950')])).toBe('Görüntü seç');
    });

    it('offers nothing for a single image or today', () => {
        expect(yerelEylem(STOPS[stopIndexByKey('1967')])).toBe(null);
        expect(yerelEylem(STOPS[TODAY])).toBe(null);
    });
});
