import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, it, expect, vi } from 'vitest';
import Araclar from './Araclar';

// r6 draws only "Karşılaştır"; the r5 band (hint and "Katmanlar") comes back with the two settings,
// and the tests below it keep the r5 behaviour exactly.
const yeni = props => renderToStaticMarkup(
    <Araclar ipucuEk="37 görüntü, en eskisi 1924." onKiyas={vi.fn()} onKatman={vi.fn()} {...props} />
);
const render = props => yeni({ bantKatmanlar: true, bantIpucu: true, ...props });

describe('Araclar (r6)', () => {
    it('draws nothing on today, with nothing to compare', () => {
        expect(yeni({ bugun: true })).toBe('');
    });

    it('draws "Karşılaştır" alone over an old sheet, and during a comparison at today', () => {
        const html = yeni({ bugun: false });
        expect(html).toMatch(/<button[^>]*id="kiyas-dugme"[^>]*aria-pressed="false"/);
        expect(html).not.toContain('id="katman-dugme"');
        expect(html).not.toContain('id="ipucu"');
        expect(html).not.toContain('Bir yıl seçin');
        expect(yeni({ bugun: true, kiyas: true })).toMatch(/<button[^>]*id="kiyas-dugme"[^>]*aria-pressed="true"/);
    });

    it('bantIpucu alone brings back the hint on today', () => {
        const html = yeni({ bugun: true, bantIpucu: true });
        expect(html).toContain('<p class="ipucu" id="ipucu">');
        expect(html).not.toContain('id="katman-dugme"');
    });

    it('bantKatmanlar alone brings back the layer button, under the id the page gives', () => {
        const html = yeni({ bugun: true, bantKatmanlar: true, katmanKimlik: 'katman-dugme-bant' });
        expect(html).toContain('id="katman-dugme-bant"');
        expect(html).toContain('aria-controls="tumu"');
        expect(html).not.toContain('id="ipucu"');
        expect(yeni({ bugun: false, bantKatmanlar: true })).toContain('id="katman-dugme"');
    });
});

describe('Araclar (r5, both settings on)', () => {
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

    it('speaks the count of open layers but never prints it (r5: no badge)', () => {
        expect(render({ acikSayi: 0 })).toContain('aria-label="Katmanlar"');
        expect(render({ acikSayi: 1 })).not.toContain('arac__rozet');
        expect(render({ acikSayi: 1 })).toContain('aria-label="Katmanlar, 1 görüntü açık."');
        expect(render({ acikSayi: 3 })).toContain('aria-label="Katmanlar, 3 görüntü açık."');
        // The words come from the state when the page gives them (both sides while comparing).
        expect(render({ acikSayi: 5, katmanEtiketi: 'Katmanlar, toplam 5 görüntü açık. Sol tarafı düzenle.' }))
            .toContain('aria-label="Katmanlar, toplam 5 görüntü açık. Sol tarafı düzenle."');
        expect(render({ acikSayi: 3 })).not.toContain('arac__rozet');
        expect(render({ acikSayi: 3 })).not.toMatch(/>3</);
    });

    it('keeps the count of the hint out of sight (spoken only)', async () => {
        const { readFileSync } = await import('node:fs');
        const css = readFileSync(new URL('./pafta.css', import.meta.url), 'utf8');
        const kurallar = [...css.matchAll(/\.ipucu__ek\s*\{([^}]*)\}/g)].map(m => m[1]);
        expect(kurallar).toHaveLength(1);
        expect(kurallar[0]).toMatch(/clip-path:\s*inset\(50%\)/);
        expect(kurallar[0]).not.toMatch(/display:\s*block/);
    });

    it('keeps the word of both tools in the markup, icon first', () => {
        const html = render({ bugun: false });
        expect(html).toMatch(/id="kiyas-dugme"[^>]*><svg[^>]*><use href="#i-kiyas"><\/use><\/svg><span class="arac__ad">Karşılaştır<\/span>/);
        expect(html).toMatch(/id="katman-dugme"[^>]*><svg[^>]*><use href="#i-katman"><\/use><\/svg><span class="arac__ad arac__ad--hep">Katmanlar<\/span><\/button>/);
    });
});
