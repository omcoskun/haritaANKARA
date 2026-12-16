import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, it, expect, vi } from 'vitest';
import Kaynaklar, { KAYNAKLAR } from './Kaynaklar';

describe('Kaynaklar', () => {
    it('kapaliyken kaynak sinifini ve aria-expanded false tasir', () => {
        const html = renderToStaticMarkup(<Kaynaklar acik={false} onToggle={() => {}} />);
        expect(html).toContain('class="kaynak ilk"');
        expect(html).not.toContain('acik"');
        expect(html).toContain('aria-expanded="false"');
        expect(html).toContain('aria-label="Kaynaklar"');
        expect(html).toContain('aria-controls="kaynak-metin"');
    });

    it('acikken acik sinifini ve aria-expanded true tasir', () => {
        const html = renderToStaticMarkup(<Kaynaklar acik onToggle={() => {}} />);
        expect(html).toContain('class="kaynak ilk acik"');
        expect(html).toContain('aria-expanded="true"');
        expect(html).toContain('aria-label="Kaynaklar"');
    });

    it('alti kaynagi sirayla ve dogru hreflerle gosterir', () => {
        const metinler = [
            '© Mapbox',
            '© OpenStreetMap',
            '© Maxar',
            'Haritayı düzelt',
            'İbrahim SARIÇİÇEK',
            'MapLibre',
        ];
        const hrefler = [
            'https://www.mapbox.com/about/maps',
            'https://www.openstreetmap.org/copyright/',
            'https://www.maxar.com/',
            'https://www.mapbox.com/contribute/',
            'https://www.linkedin.com/in/ibrahimsaricicek/',
            'https://maplibre.org/',
        ];
        expect(KAYNAKLAR.map(kaynak => kaynak.metin)).toEqual(metinler);
        const html = renderToStaticMarkup(<Kaynaklar acik={false} onToggle={() => {}} />);
        const panel = html.slice(html.indexOf('id="kaynak-metin"'));
        let onceki = -1;
        metinler.forEach((metin, sira) => {
            const konum = panel.indexOf(`>${metin}</a>`);
            expect(konum).toBeGreaterThan(onceki);
            onceki = konum;
            expect(panel).toContain(`href="${hrefler[sira]}"`);
        });
        expect(panel.match(/target="_blank"/g)).toHaveLength(6);
        expect(panel.match(/rel="noopener noreferrer"/g)).toHaveLength(6);
    });

    it('dugme tiklamasini onToggle ile baglar', () => {
        const onToggle = vi.fn();
        const html = renderToStaticMarkup(<Kaynaklar acik={false} onToggle={onToggle} />);
        expect(html).toContain('id="kaynak-dugme"');
        expect(html).toContain('>©</button>');
    });
});
