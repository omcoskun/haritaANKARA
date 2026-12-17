import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import Ikon, { IkonTanimlari } from './Ikon.jsx';

const IKON_ADLARI = [
    'menu', 'ara', 'arti', 'eksi', 'kapat', 'kiyas', 'bilgi', 'asagi', 'katman', 'konum', 'paylas', 'tik', 'cerceve',
    'pusula', 'ev', 'tamekran', 'tamekran-cik', 'harita', 'plan', 'hava', 'saydam'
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
        const pusula = markup.match(/<symbol id="i-pusula"[\s\S]*?<\/symbol>/)[0];
        const kiyas = markup.match(/<symbol id="i-kiyas"[\s\S]*?<\/symbol>/)[0];
        const bilgi = markup.match(/<symbol id="i-bilgi"[\s\S]*?<\/symbol>/)[0];
        expect(pusula).toContain('class="dolu"');
        expect(kiyas).toContain('class="ince"');
        expect(bilgi).toContain('class="kalin"');
    });

    it('r6: draws "paylaş" as the filled curved arrow, on its own 24 grid', () => {
        const markup = renderToStaticMarkup(<IkonTanimlari />);
        const paylas = markup.match(/<symbol id="i-paylas"[\s\S]*?<\/symbol>/)[0];
        expect(paylas).toContain('viewBox="0 0 24 24"');
        expect(paylas).toContain('d="M13.6 8.7V5.2l7 6.8-7 6.8v-3.6c-4.6 0-7.9 1.4-10.1 4.7.8-5 3.9-9.9 10.1-11.2z"');
        expect(paylas).toContain('fill="currentColor"');
    });

    it('renders an icon with the default class', () => {
        expect(renderToStaticMarkup(<Ikon ad="kapat" />)).toBe('<svg class="ikon" aria-hidden="true" focusable="false"><use href="#i-kapat"></use></svg>');
    });

    it('appends a custom className', () => {
        expect(renderToStaticMarkup(<Ikon ad="ara" className="buyuk" />)).toContain('class="ikon buyuk"');
    });
});
