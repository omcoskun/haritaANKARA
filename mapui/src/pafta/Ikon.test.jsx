import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import Ikon, { IkonTanimlari } from './Ikon.jsx';

const IKON_ADLARI = [
    'menu', 'ara', 'arti', 'eksi', 'kapat', 'kiyas', 'opak', 'bilgi', 'asagi', 'katman', 'etiket', 'konum', 'paylas', 'dis', 'tik', 'cerceve',
    'pusula', 'ev', 'tamekran', 'tamekran-cik', 'yukari', 'goz', 'goz-kapali'
];

describe('Ikon', () => {
    it('IkonTanimlari renders one symbol per icon name, with matching ids and aria-hidden', () => {
        const markup = renderToStaticMarkup(<IkonTanimlari />);
        expect((markup.match(/<symbol/g) || []).length).toBe(IKON_ADLARI.length);
        for (const name of IKON_ADLARI) {
            expect(markup).toContain(`id="i-${name}"`);
        }
        expect(markup).toContain('aria-hidden="true"');
    });

    it('symbols carry the expected className values', () => {
        const markup = renderToStaticMarkup(<IkonTanimlari />);
        const opak = markup.match(/<symbol id="i-opak"[\s\S]*?<\/symbol>/)[0];
        const kiyas = markup.match(/<symbol id="i-kiyas"[\s\S]*?<\/symbol>/)[0];
        const bilgi = markup.match(/<symbol id="i-bilgi"[\s\S]*?<\/symbol>/)[0];
        expect(opak).toContain('class="dolu"');
        expect(kiyas).toContain('class="ince"');
        expect(bilgi).toContain('class="kalin"');
    });

    it('renders an icon with the default class', () => {
        expect(renderToStaticMarkup(<Ikon ad="kapat" />)).toBe('<svg class="ikon" aria-hidden="true" focusable="false"><use href="#i-kapat"></use></svg>');
    });

    it('appends a custom className', () => {
        expect(renderToStaticMarkup(<Ikon ad="ara" className="buyuk" />)).toContain('class="ikon buyuk"');
    });
});
