import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import BilgiKart from './BilgiKart';

describe('BilgiKart', () => {
    it('[R2] one sheet: a short label line, notes and "Tamamını göster"; no table, no link to the original', () => {
        const html = renderToStaticMarkup(
            <BilgiKart acik baslik="1940 · Harita" kunye="Harita · 1940" liste={null}
                notlar={['Not bir.']} />
        );
        expect(html).toContain('<p class="bilgi__kunye">Harita · 1940</p>');
        expect(html).not.toContain('<dl');
        expect(html).toContain('<p>Not bir.</p>');
        expect(html).toContain('Tamamını göster');
        expect(html).not.toContain('<a');
        expect(html).not.toMatch(/orijinal/i);
    });

    it('[R2] a year together: every sheet without a link, then notes and only "Tamamını göster"', () => {
        const liste = [
            { id: 'a', ad: 'Ulus', tur: 'Hava fotoğrafı' },
            { id: 'b', ad: 'Hava fotoğrafı', tur: '' }
        ];
        const html = renderToStaticMarkup(<BilgiKart acik baslik="1939 · 2 hava fotoğrafı" kunye="" liste={liste} notlar={['Birlikte.']} />);
        expect(html).toContain('<ul class="bilgi__liste">');
        expect(html.match(/class="bilgi__yaprak"/g)).toHaveLength(2);
        expect(html).toContain('<span class="bilgi__yaprak-ad">Ulus</span><span class="bilgi__yaprak-tur">Hava fotoğrafı</span>');
        expect(html).not.toContain('<a');
        expect(html).not.toMatch(/orijinal/i);
        expect(html).not.toContain('bilgi__yaprak-tur"></span>');
        expect(html).not.toContain('bilgi__kunye');
        expect(html.indexOf('bilgi__liste')).toBeLessThan(html.indexOf('bilgi__not'));
    });

    it('kapaliyken hidden niteligi tasir', () => {
        const html = renderToStaticMarkup(<BilgiKart acik={false} baslik="1940" kunye="" notlar={[]} />);
        expect(html).toContain('hidden=""');
    });
});
