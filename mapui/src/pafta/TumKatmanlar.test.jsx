import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, it, expect } from 'vitest';
import TumKatmanlar from './TumKatmanlar';

const sekmeler = [
    { id: null, ad: 'Tümü' },
    { id: 'map', ad: 'Haritalar' },
    { id: 'plan', ad: 'Planlar' },
    { id: 'aerialPhoto', ad: 'Fotoğraflar' }
];

const satirlar = [
    { id: 'a', yil: '1928', ad: 'Ankara', alt: 'Harita', current: true },
    { id: 'b', yil: '—', ad: 'Bir plan', alt: '', current: false },
    { ara: 'Tarihsiz' }
];

function render(acik) {
    return renderToStaticMarkup(
        <TumKatmanlar
            acik={acik}
            sayiMetni="37 görüntü"
            sekmeler={sekmeler}
            filtre="plan"
            satirlar={satirlar}
            onFiltre={() => {}}
            onSec={() => {}}
            onKapat={() => {}}
        />
    );
}

describe('TumKatmanlar', () => {
    it('renders four tabs with only Planlar pressed', () => {
        const html = render(true);
        expect(html.match(/class="sekme__dugme"/g)).toHaveLength(4);
        expect(html.match(/aria-pressed="true"/g)).toHaveLength(1);
        expect(html).toMatch(/<button type="button" class="sekme__dugme" aria-pressed="true"[^>]*>Planlar<\/button>/);
        expect(html).toContain('<button type="button" class="sekme__dugme" aria-pressed="false"');
    });

    it('renders the count inside tumu-sayi', () => {
        const html = render(true);
        expect(html).toContain('<span class="tumu__sayi" id="tumu-sayi" aria-live="polite">37 görüntü</span>');
    });

    it('renders the divider and rows with their years', () => {
        const html = render(true);
        expect(html).toContain('<li class="liste__ara">Tarihsiz</li>');
        expect(html).toContain('<span class="satir__yil">1928</span>');
        expect(html).toContain('<span class="satir__yil">—</span>');
    });

    it('renders the filter group label', () => {
        const html = render(true);
        expect(html).toContain('role="group"');
        expect(html).toContain('aria-label="Görüntü türü"');
    });

    it('renders hidden on the aside when acik is false', () => {
        const html = render(false);
        expect(html).toContain('<aside class="tumu" id="tumu" hidden="" aria-labelledby="tumu-baslik">');
    });

    it('says which years are on the map, offers to edit several and shows each plus', () => {
        const html = renderToStaticMarkup(
            <TumKatmanlar
                acik sayiMetni="2 görüntü" sekmeler={sekmeler} filtre={null}
                yillar={{ metin: 'Haritada 1940, 1939. 1 yıl daha eklenebilir.', duzenle: true }}
                satirlar={[
                    { id: 'a', yil: '1940', ad: 'Harita', current: true },
                    { id: 'b', yil: '1924', ad: 'Harita', arti: '1924, Harita, üstüne ekle' }
                ]}
            />
        );
        expect(html).toContain('<p class="tumu__yillar-metin" id="tumu-yillar" aria-live="polite">Haritada 1940, 1939. 1 yıl daha eklenebilir.</p>');
        expect(html).toContain('aria-label="Açık yılları düzenle"');
        expect(html.match(/class="satir__arti"/g)).toHaveLength(1);
        expect(html.indexOf('tumu-yillar')).toBeLessThan(html.indexOf('tumu-sekme'));
        const one = renderToStaticMarkup(
            <TumKatmanlar acik sayiMetni="1 görüntü" sekmeler={sekmeler} filtre={null} satirlar={[]}
                yillar={{ metin: 'Haritada 1940.', duzenle: false }} />
        );
        expect(one).not.toContain('Düzenle');
        expect(render(true)).not.toContain('tumu__yillar');
    });

    it('turns into the list for adding another year', () => {
        const html = renderToStaticMarkup(
            <TumKatmanlar
                acik ekleme sayiMetni="2 görüntü" sekmeler={sekmeler} filtre={null}
                satirlar={[
                    { id: 'a', yil: '1928', ad: 'Ankara', current: true, ekranda: true, etiket: '1928, Ankara, ekranda' },
                    { id: 'b', yil: '1940', ad: 'Harita', ekle: true, etiket: '1940, Harita, ekle' }
                ]}
            />
        );
        expect(html).toContain('>Başka yıl ekle</h2>');
        expect(html).toContain('aria-label="Eklemekten vazgeç"');
        expect(html).not.toContain('Tüm katmanlar');
        expect(html.match(/#i-arti/g)).toHaveLength(1);
        expect(html.match(/>Ekranda</g)).toHaveLength(1);
    });
});
