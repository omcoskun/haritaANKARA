import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, it, expect, vi } from 'vitest';
import Kunye from './Kunye';

describe('Kunye', () => {
    it('renders a plain div without selection when secilebilir is false', () => {
        const html = renderToStaticMarkup(
            <Kunye
                yil="1928"
                ad="Jansen Angora"
                alt="Bölgeleme"
                sayi="3/5"
                secilebilir={false}
                etiket="Etiket"
                acik={false}
                onAc={vi.fn()}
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
                sayi=""
                secilebilir={false}
                etiket=""
                acik={false}
                onAc={vi.fn()}
            />
        );

        expect(html).toContain('<span class="kunye__alt"></span>');
    });

    it('renders a selectable button with the counter and down icon', () => {
        const etiket = '1928, Jansen Angora bölgeleme. 5 görüntüden 3. Başka görüntü seç';
        const html = renderToStaticMarkup(
            <Kunye
                yil="1928"
                ad="Jansen Angora bölgeleme"
                alt="Bölgeleme · Ankara"
                sayi="3/5"
                secilebilir
                etiket={etiket}
                acik={false}
                onAc={vi.fn()}
            />
        );

        expect(html).toContain('<button type="button" class="kunye__sec"');
        expect(html).toContain('aria-haspopup="true"');
        expect(html).toContain('aria-expanded="false"');
        expect(html).toContain('aria-controls="secici"');
        expect(html).toContain(`aria-label="${etiket}"`);
        expect(html).toContain('<span class="kunye__sayi" aria-hidden="true">');
        expect(html).toContain('<span class="kunye__sayi-metin">3/5</span>');
        expect(html).toContain('href="#i-asagi"');
    });

    it('reflects acik=true on aria-expanded', () => {
        const html = renderToStaticMarkup(
            <Kunye
                yil="1928"
                ad="Jansen Angora bölgeleme"
                alt="Bölgeleme"
                sayi="3/5"
                secilebilir
                etiket="Başka görüntü seç"
                acik
                onAc={vi.fn()}
            />
        );

        expect(html).toContain('aria-expanded="true"');
        expect(html).not.toContain('aria-expanded="false"');
    });
});
