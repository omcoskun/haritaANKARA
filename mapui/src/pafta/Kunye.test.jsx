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
});
