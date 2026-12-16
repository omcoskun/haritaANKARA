import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, it, expect, vi } from 'vitest';
import Araclar from './Araclar';

const render = props => renderToStaticMarkup(
    <Araclar ipucuEk="37 görüntü, en eskisi 1924." onKiyas={vi.fn()} onKatman={vi.fn()} {...props} />
);

describe('Araclar', () => {
    it('shows the hint and only the layer button on today', () => {
        const html = render({ bugun: true });
        expect(html).toContain('<p class="ipucu" id="ipucu">');
        expect(html).not.toMatch(/<p[^>]*id="ipucu"[^>]*hidden/);
        expect(html).toContain('<strong>Bir yıl seçin, eski Ankara’yı görün.</strong>');
        expect(html).toContain('37 görüntü, en eskisi 1924.');
        expect(html).not.toContain('id="kiyas-dugme"');
        expect(html).toContain('id="katman-dugme"');
    });

    it('hides the hint during a comparison even at today', () => {
        const html = render({ bugun: true, kiyas: true });
        expect(html).toContain('id="ipucu" hidden=""');
        expect(html).toMatch(/<button[^>]*id="kiyas-dugme"[^>]*aria-pressed="true"/);
    });

    it('hides the hint and shows the compare state over an old sheet', () => {
        const html = render({ bugun: false, kiyas: true });
        expect(html).toContain('id="ipucu" hidden=""');
        expect(html).toMatch(/<button[^>]*id="kiyas-dugme"[^>]*aria-pressed="true"/);
        expect(html).toContain('aria-label="Karşılaştır" title="Karşılaştırmayı kapat"');
        expect(render({ bugun: false, kiyas: false })).toContain('aria-label="Karşılaştır" title="Bugünle karşılaştır"');
        expect(html).toContain('<span class="arac__ad">Karşılaştır</span>');
        expect(html).toContain('href="#i-kiyas"');
    });

    it('names the layer button in words and reports whether the list is open', () => {
        const closed = render({ bugun: false, katmanAcik: false });
        expect(closed).toMatch(/<button[^>]*id="katman-dugme"[^>]*aria-expanded="false"/);
        expect(closed).toContain('aria-controls="tumu"');
        expect(closed).toContain('<span class="arac__ad arac__ad--hep">Katmanlar</span>');
        expect(closed).toContain('href="#i-katman"');
        expect(render({ bugun: false, katmanAcik: true })).toMatch(/<button[^>]*id="katman-dugme"[^>]*aria-expanded="true"/);
    });

    it('counts the open layers from two on', () => {
        expect(render({ acikSayi: 0 })).toContain('aria-label="Katmanlar"');
        expect(render({ acikSayi: 1 })).not.toContain('arac__rozet');
        expect(render({ acikSayi: 1 })).toContain('aria-label="Katmanlar, 1 görüntü açık."');
        expect(render({ acikSayi: 3 })).toContain('aria-label="Katmanlar, 3 görüntü açık."');
        // The words come from the state when the page gives them (both sides while comparing).
        expect(render({ acikSayi: 5, katmanEtiketi: 'Katmanlar, toplam 5 görüntü açık. Sol tarafı düzenle.' }))
            .toContain('aria-label="Katmanlar, toplam 5 görüntü açık. Sol tarafı düzenle."');
        expect(render({ acikSayi: 3 })).toContain('<span class="arac__rozet" aria-hidden="true">3</span>');
    });
});
