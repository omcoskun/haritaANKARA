import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, it, expect } from 'vitest';
import Secici from './Secici';

const satirlar = [
    { id: 'a', ad: 'Ankara Planı', alt: 'Plan · Ankara', current: true },
    { id: 'b', ad: 'Başka Plan', alt: 'Plan · İstanbul', current: false }
];

function render(acik) {
    return renderToStaticMarkup(
        <Secici
            acik={acik}
            baslik="1928 yılından 5 görüntü"
            satirlar={satirlar}
            onSec={() => {}}
            onKapat={() => {}}
            onTumu={() => {}}
        />
    );
}

describe('Secici', () => {
    it('renders hidden on the section when acik is false', () => {
        const html = render(false);
        expect(html).toContain('<section class="kart kart--secici" id="secici" hidden="" aria-labelledby="secici-baslik">');
    });

    it('does not render hidden when acik is true', () => {
        const html = render(true);
        expect(html).not.toContain('hidden=""');
    });

    it('renders the title, two rows and the current row marker', () => {
        const html = render(true);
        expect(html).toContain('<h2 class="kart__baslik" id="secici-baslik">1928 yılından 5 görüntü</h2>');
        expect(html.match(/class="satir"/g)).toHaveLength(2);
        expect(html.match(/aria-current="true"/g)).toHaveLength(1);
        expect(html).toContain('data-id="a"');
    });

    it('renders the all layers link and the close button', () => {
        const html = render(true);
        expect(html).toContain('<button type="button" class="kart__alt-bag" id="secici-tumu">Tüm katmanlar</button>');
        expect(html).toContain('<button type="button" class="dugme-ikon" aria-label="Kapat">');
    });
});
