import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, it, expect, vi } from 'vitest';
import Kaynaklar, { KAYNAKLAR, KISILER } from './Kaynaklar';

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

    it('r11: kutu baslik ve tanitim olmadan, kaynaklarla acilir; bolge olarak adlanir', () => {
        const html = renderToStaticMarkup(<Kaynaklar acik onToggle={() => {}} />);
        expect(html).toContain('<div class="kaynak__metin" id="kaynak-metin" role="region" aria-label="Kaynaklar"><p class="bilgi__kaynak">');
        expect(html).not.toContain('bilgi__baslik');
        expect(html).not.toContain('bilgi__metin');
        expect(html).not.toContain('Harita Ankara');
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
            { href: 'https://www.linkedin.com/in/ibrahimsaricicek/', ad: 'İbrahim SARIÇİÇEK' },
            { href: 'https://www.linkedin.com/in/omcoskun/', ad: 'Ömer Mert COŞKUN' },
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
        // The last row of the box: İbrahim SARIÇİÇEK, then Ömer Mert COŞKUN; the name is the link.
        expect(panel).not.toContain('>LinkedIn<');
        const satirlar = Array.from(panel.matchAll(/<li><a class="bilgi__kisi" href="([^"]*)"[^>]*>([^<]*)<\/a><\/li>/g),
            match => [match[2], match[1]]);
        expect(satirlar).toEqual([
            ['İbrahim SARIÇİÇEK', 'https://www.linkedin.com/in/ibrahimsaricicek/'],
            ['Ömer Mert COŞKUN', 'https://www.linkedin.com/in/omcoskun/'],
        ]);
        expect(panel.indexOf('İbrahim SARIÇİÇEK')).toBeGreaterThan(panel.indexOf('Haritayı düzelt'));
        expect(panel.match(/target="_blank"/g)).toHaveLength(7);
        expect(panel.match(/rel="noopener noreferrer"/g)).toHaveLength(7);
    });

    it('r8: "Hakkında" kaynaklarin sonunda bir dugme, eski aciklama kutusunu acar', () => {
        const yok = renderToStaticMarkup(<Kaynaklar acik={false} onToggle={() => {}} />);
        expect(yok).not.toContain('kaynak-hakkinda');
        const onHakkinda = vi.fn();
        const html = renderToStaticMarkup(<Kaynaklar acik onToggle={() => {}} onHakkinda={onHakkinda} />);
        const satir = html.slice(html.indexOf('class="bilgi__kaynak"'), html.indexOf('class="bilgi__kisiler"'));
        expect(satir).toContain('<button type="button" class="bilgi__hakkinda" id="kaynak-hakkinda" aria-haspopup="dialog">Hakkında</button>');
        expect(satir.indexOf('Hakkında')).toBeGreaterThan(satir.indexOf('Haritayı düzelt'));
        const bul = dugum => {
            if (!dugum || typeof dugum !== 'object') return null;
            if (dugum.props && dugum.props.id === 'kaynak-hakkinda') return dugum;
            let sonuc = null;
            React.Children.forEach(dugum.props && dugum.props.children, cocuk => { if (!sonuc) sonuc = bul(cocuk); });
            return sonuc;
        };
        const dugme = bul(new Kaynaklar({ acik: true, onToggle() {}, onHakkinda }).render());
        dugme.props.onClick();
        expect(onHakkinda).toHaveBeenCalledTimes(1);
    });

    it('dugmede yalnizca "i" harfi gorunur, adi sozle verilir', () => {
        const html = renderToStaticMarkup(<Kaynaklar acik={false} onToggle={() => {}} />);
        expect(html).toContain('id="kaynak-dugme"');
        expect(html).toContain('title="Hakkında ve kaynaklar"');
        expect(html).toContain('<span class="kaynak__harf" aria-hidden="true">i</span></button>');
        expect(html).not.toContain('>©</button>');
    });
});
