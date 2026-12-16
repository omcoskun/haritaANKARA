import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, it, expect, vi } from 'vitest';
import OpakKart from './OpakKart';

// The first node of the rendered tree that fits; function components are opened up.
function bul(node, kosul) {
    if (node && typeof node.type === 'function') return bul(node.type(node.props), kosul);
    if (!node || typeof node !== 'object') return null;
    if (Array.isArray(node)) {
        for (const cocuk of node) {
            const sonuc = bul(cocuk, kosul);
            if (sonuc) return sonuc;
        }
        return null;
    }
    if (kosul(node)) return node;
    if (node.props && node.props.children) return bul(node.props.children, kosul);
    return null;
}

describe('OpakKart', () => {
    it('acikken degeri, yili ve kaydiriciyi gosterir', () => {
        const html = renderToStaticMarkup(
            <OpakKart acik deger={70} yil="1940" />
        );
        expect(html).toContain('%70</output>');
        expect(html).toContain('aria-valuetext="Yüzde 70"');
        expect(html).toContain('value="70"');
        expect(html).toContain('min="10"');
        expect(html).toContain('max="100"');
        expect(html).toContain('step="5"');
        expect(html).toMatch(/--oran:\s*66\.6+\d*%/);
        expect(html).toContain('id="opak-uc-2">1940</span>');
        expect(html).toContain('>Bugün</span>');
        expect(html).not.toContain('hidden=""');
    });

    it('kapaliyken hidden niteligi tasir', () => {
        const html = renderToStaticMarkup(
            <OpakKart acik={false} deger={70} yil="1940" />
        );
        expect(html).toContain('hidden=""');
    });

    it('kaydirici degisiminde sayisal deger dondurur', () => {
        const onDeger = vi.fn();
        const agac = OpakKart({ acik: true, deger: 70, yil: '1940', onDeger, onKapat: vi.fn() });
        const girdi = bul(agac, node => node.type === 'input');
        expect(girdi).toBeTruthy();
        girdi.props.onChange({ target: { value: '55' } });
        expect(onDeger).toHaveBeenCalledWith(55);
    });

    const KATMANLAR = [
        { index: 9, yil: '1940', ad: 'Harita', opacity: 50, etiket: '1940, Harita' },
        { index: 5, yil: '~1930', ad: 'Harita', opacity: 100, etiket: 'yaklaşık 1930, Harita' }
    ];
    const dugme = (agac, id) => bul(agac, node => node.type === 'button' && node.props.id === id);

    it('tek secimde baska yil eklemeyi onerir', () => {
        const onEkle = vi.fn();
        const props = { acik: true, deger: 70, yil: '1940', katmanlar: KATMANLAR.slice(0, 1), onEkle };
        const html = renderToStaticMarkup(<OpakKart {...props} />);
        expect(html).toContain('Başka yıl ekle');
        expect(html).toContain('id="opak-girdi-2"');
        expect(html).not.toContain('Yalnız üsttekini göster');
        dugme(OpakKart(props), 'opak-ekle').props.onClick();
        expect(onEkle).toHaveBeenCalledTimes(1);
    });

    it('birkac yilda her birine kendi kaydiricisini verir', () => {
        const html = renderToStaticMarkup(<OpakKart acik deger={50} yil="Geçmiş" katmanlar={KATMANLAR} />);
        expect(html.match(/type="range"/g)).toHaveLength(2);
        expect(html).toContain('1940 · Harita');
        expect(html).toContain('aria-label="1940, Harita, görünürlük"');
        expect(html).toContain('aria-label="yaklaşık 1930, Harita, kaldır"');
        expect(html).toContain('%100</span>');
        expect(html.indexOf('1940 · Harita')).toBeLessThan(html.indexOf('~1930 · Harita'));
        expect(html).not.toContain('<output');
        expect(html).not.toContain('>Bugün<');
    });

    it('satirlar hangi yilin degistigini soyler', () => {
        const onDeger = vi.fn();
        const onKaldir = vi.fn();
        const onYalnizUst = vi.fn();
        const agac = OpakKart({ acik: true, deger: 50, yil: '', katmanlar: KATMANLAR, onDeger, onKaldir, onYalnizUst });
        bul(agac, node => node.type === 'input' && node.props['aria-label'].startsWith('yaklaşık'))
            .props.onChange({ target: { value: '35' } });
        expect(onDeger).toHaveBeenCalledWith(35, 5);
        bul(agac, node => node.type === 'button' && node.props['aria-label'] === 'yaklaşık 1930, Harita, kaldır').props.onClick();
        expect(onKaldir).toHaveBeenCalledWith(5, 1);
        dugme(agac, 'opak-yalniz').props.onClick();
        expect(onYalnizUst).toHaveBeenCalledTimes(1);
    });

    it('uc yil doluyken eklemenin yerine siniri yazar', () => {
        const html = renderToStaticMarkup(<OpakKart acik deger={50} yil="" katmanlar={KATMANLAR} doldu />);
        expect(html).toContain('En fazla 3 yıl');
        expect(html).not.toContain('Başka yıl ekle');
    });
});
