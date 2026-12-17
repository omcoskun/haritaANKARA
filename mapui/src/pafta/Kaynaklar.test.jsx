import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, it, expect } from 'vitest';
import Kaynaklar, { KAYNAKLAR, KISILER, TANITIM } from './Kaynaklar';

describe('Kaynaklar', () => {
    it('kapaliyken kaynak sinifini ve aria-expanded false tasir', () => {
        const html = renderToStaticMarkup(<Kaynaklar acik={false} onToggle={() => {}} />);
        expect(html).toContain('class="kaynak ilk"');
        expect(html).not.toContain('acik"');
        expect(html).toContain('aria-expanded="false"');
        expect(html).toContain('aria-label="Hakkında ve kaynaklar"');
        expect(html).toContain('aria-controls="kaynak-metin"');
    });

    it('acikken acik sinifini ve aria-expanded true tasir', () => {
        const html = renderToStaticMarkup(<Kaynaklar acik onToggle={() => {}} />);
        expect(html).toContain('class="kaynak ilk acik"');
        expect(html).toContain('aria-expanded="true"');
        expect(html).toContain('aria-label="Hakkında ve kaynaklar"');
    });

    it('r6: kutu baslik ve tanitimla acilir, bolge olarak adlanir', () => {
        const html = renderToStaticMarkup(<Kaynaklar acik onToggle={() => {}} />);
        expect(html).toContain('<div class="kaynak__metin" id="kaynak-metin" role="region" aria-labelledby="bilgi-baslik">');
        expect(html).toContain('<h2 class="bilgi__baslik" id="bilgi-baslik">Harita Ankara</h2>');
        expect(html).toContain(`<p class="bilgi__metin">${TANITIM}</p>`);
    });

    it('kaynaklari sirayla, son iki satiri kisilere ayirarak gosterir', () => {
        const metinler = ['© Mapbox', '© OpenStreetMap', '© Maxar', 'MapLibre', 'Haritayı düzelt'];
        const hrefler = [
            'https://www.mapbox.com/about/maps',
            'https://www.openstreetmap.org/copyright/',
            'https://www.maxar.com/',
            'https://maplibre.org/',
            'https://www.mapbox.com/contribute/',
        ];
        expect(KAYNAKLAR.map(kaynak => kaynak.metin)).toEqual(metinler);
        expect(KISILER).toEqual([
            { href: 'https://www.linkedin.com/in/ibrahimsaricicek/', ad: 'İbrahim Sarıçiçek' },
            { href: 'https://www.linkedin.com/in/mertc6', ad: 'Ömer Mert Coşkun' },
        ]);
        const html = renderToStaticMarkup(<Kaynaklar acik={false} onToggle={() => {}} />);
        const panel = html.slice(html.indexOf('id="kaynak-metin"'));
        let onceki = -1;
        metinler.forEach((metin, sira) => {
            const konum = panel.indexOf(`>${metin}</a>`);
            expect(konum).toBeGreaterThan(onceki);
            onceki = konum;
            expect(panel).toContain(`href="${hrefler[sira]}"`);
        });
        // The last two rows of the box: İbrahim Sarıçiçek, then Ömer Mert Coşkun.
        const satirlar = Array.from(panel.matchAll(/<li><a class="bilgi__kisi" href="([^"]*)"[^>]*><span class="bilgi__ad">([^<]*)<\/span><span class="bilgi__bag">LinkedIn<\/span><\/a><\/li>/g),
            match => [match[2], match[1]]);
        expect(satirlar).toEqual([
            ['İbrahim Sarıçiçek', 'https://www.linkedin.com/in/ibrahimsaricicek/'],
            ['Ömer Mert Coşkun', 'https://www.linkedin.com/in/mertc6'],
        ]);
        expect(panel.indexOf('İbrahim Sarıçiçek')).toBeGreaterThan(panel.indexOf('Haritayı düzelt'));
        expect(panel.match(/target="_blank"/g)).toHaveLength(7);
        expect(panel.match(/rel="noopener noreferrer"/g)).toHaveLength(7);
    });

    it('dugmede yalnizca "i" harfi gorunur, adi sozle verilir', () => {
        const html = renderToStaticMarkup(<Kaynaklar acik={false} onToggle={() => {}} />);
        expect(html).toContain('id="kaynak-dugme"');
        expect(html).toContain('title="Hakkında ve kaynaklar"');
        expect(html).toContain('<span class="kaynak__harf" aria-hidden="true">i</span></button>');
        expect(html).not.toContain('>©</button>');
    });
});
