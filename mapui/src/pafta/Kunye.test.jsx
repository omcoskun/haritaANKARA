import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, it, expect } from 'vitest';
import Kunye from './Kunye';

describe('Kunye', () => {
    it('renders the plain caption without selection', () => {
        const html = renderToStaticMarkup(
            <Kunye
                yil="1928"
                ad="Jansen Angora"
                alt="Bölgeleme"
            />
        );

        expect(html).toContain('<section class="kunye" id="kunye" aria-label="Ekrandaki görüntü">');
        expect(html).toContain('<div class="kunye__sec">');
        expect(html).toContain('<span class="kunye__yil">1928</span>');
        expect(html).toContain('<span class="kunye__ad">Jansen Angora</span>');
        expect(html).toContain('<span class="kunye__alt">Bölgeleme</span>');
        expect(html).not.toContain('<button');
        expect(html).not.toContain('kunye__sayi');
        expect(html).not.toContain('aria-haspopup');
    });

    it('renders an empty alt span when alt is empty', () => {
        const html = renderToStaticMarkup(
            <Kunye
                yil="2026"
                ad="Uydu görüntüsü"
                alt=""
            />
        );

        expect(html).toContain('<span class="kunye__alt"></span>');
    });

    it('is a button that opens the selector for a year with several images', () => {
        const html = renderToStaticMarkup(
            <Kunye
                yil="1939"
                ad="4 hava fotoğrafı"
                alt="Ulus · Yenişehir · Kızılay · Gar"
                secilebilir
                etiket="1939, 4 hava fotoğrafı. 5 görüntüden 4’ü açık. Görüntü seç."
                acik
            />
        );
        expect(html).toContain('<button type="button" id="kunye-sec" class="kunye__sec kunye__sec--dugme acik" aria-label="1939, 4 hava fotoğrafı. 5 görüntüden 4’ü açık. Görüntü seç." aria-expanded="true" aria-controls="secici">');
        expect(html).toContain('<span class="kunye__ad">4 hava fotoğrafı</span>');
        expect(html).toContain('kunye__ok');
    });

    it('names the side it describes while comparing', () => {
        const html = renderToStaticMarkup(<Kunye yil="1924" ad="Osmanlıca aslı" alt="Harita" taraf="Sağ" />);
        expect(html).toContain('<span class="kunye__yil">1924<span class="kunye__taraf">Sağ</span></span>');
    });
});
