import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, it, expect, vi } from 'vitest';
import Araclar from './Araclar';

describe('Araclar', () => {
    it('shows the hint and hides the tool group when bugun is true', () => {
        const html = renderToStaticMarkup(
            <Araclar
                bugun
                ipucuEk="37 görüntü, en eskisi 1924."
                kiyas={false}
                opakAcik={false}
                opakDegisik={false}
                bilgiAcik={false}
                onKiyas={vi.fn()}
                onOpak={vi.fn()}
                onBilgi={vi.fn()}
            />
        );

        expect(html).toContain('<p class="ipucu" id="ipucu">');
        expect(html).not.toMatch(/<p[^>]*id="ipucu"[^>]*hidden/);
        expect(html).toContain('id="arac-grup" hidden=""');
        expect(html).toContain('<strong>Bir yıl seçin, eski Ankara’yı görün.</strong>');
        expect(html).toContain('37 görüntü, en eskisi 1924.');
    });

    it('hides the hint and reflects tool states when bugun is false', () => {
        const html = renderToStaticMarkup(
            <Araclar
                bugun={false}
                ipucuEk="37 görüntü, en eskisi 1924."
                kiyas
                opakAcik
                opakDegisik
                bilgiAcik={false}
                onKiyas={vi.fn()}
                onOpak={vi.fn()}
                onBilgi={vi.fn()}
            />
        );

        expect(html).toContain('id="ipucu" hidden=""');
        expect(html).toContain('aria-pressed="true"');
        expect(html).toContain('class="arac arac--opak degisik"');
        expect(html).toMatch(/<button[^>]*id="opak-dugme"[^>]*aria-expanded="true"/);
        expect(html).toMatch(/<button[^>]*id="bilgi-dugme"[^>]*aria-expanded="false"/);

        expect(html).toContain('aria-label="Karşılaştır" title="Bugünle karşılaştır"');
        expect(html).toContain('<span class="arac__ad">Karşılaştır</span>');
        expect(html).toContain('aria-label="Görünürlük" title="Görünürlük"');
        expect(html).toContain('<span class="arac__ad">Görünürlük</span>');
        expect(html).toContain('aria-label="Bilgi" title="Bu görüntü hakkında"');
        expect(html).toContain('<span class="arac__ad">Bilgi</span>');
        expect(html).toContain('href="#i-kiyas"');
        expect(html).toContain('href="#i-opak"');
        expect(html).toContain('href="#i-bilgi"');
    });

    it('counts the years on the map from two on', () => {
        const render = secimSayisi => renderToStaticMarkup(<Araclar bugun={false} secimSayisi={secimSayisi} />);
        expect(render(1)).not.toContain('arac__rozet');
        expect(render(1)).toContain('aria-label="Görünürlük"');
        expect(render(3)).toContain('aria-label="Görünürlük, 3 seçim"');
        expect(render(3)).toContain('<span class="arac__rozet" aria-hidden="true">3</span>');
    });
});
