import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, it, expect, vi } from 'vitest';
import Uyari from './Uyari';

function dugumBul(dugum, id) {
    if (!dugum || typeof dugum !== 'object') {
        return null;
    }
    if (dugum.props && dugum.props.id === id) {
        return dugum;
    }
    let bulunan = null;
    React.Children.forEach(dugum.props && dugum.props.children, cocuk => {
        if (!bulunan) {
            bulunan = dugumBul(cocuk, id);
        }
    });
    return bulunan;
}

describe('Uyari', () => {
    it('tur yokken gizlidir ve data-tur tasimaz', () => {
        const html = renderToStaticMarkup(<Uyari tur={null} metin="" dugme="" onDugme={() => {}} />);
        expect(html).toContain('id="uyari" hidden=""');
        expect(html).not.toContain('data-tur');
        expect(html).toContain('<span class="uyari__metin" id="uyari-metin" role="status"></span>');
        expect(html).toContain('<button type="button" class="uyari__dugme" id="uyari-dugme"></button>');
        const dolu = renderToStaticMarkup(<Uyari tur={null} metin="Gizli." dugme="Gizli" onDugme={() => {}} />);
        expect(dolu).toContain('<span class="uyari__metin" id="uyari-metin" role="status"></span>');
        expect(dolu).toContain('<button type="button" class="uyari__dugme" id="uyari-dugme"></button>');
    });

    it('hata turunde verilen mesaj ve dugmeyi gosterir', () => {
        const html = renderToStaticMarkup(
            <Uyari tur="hata" metin="Görüntü yüklenemedi." dugme="Yeniden dene" onDugme={() => {}} />
        );
        expect(html).toContain('data-tur="hata"');
        expect(html).not.toContain('hidden');
        expect(html).toContain('role="status"');
        expect(html).toContain('Görüntü yüklenemedi.');
        expect(html).toContain('Yeniden dene');
    });

    it('disarida turunde verilen mesaj ve dugmeyi gosterir', () => {
        const html = renderToStaticMarkup(
            <Uyari tur="disarida" metin="Görüntüler ekranın dışında kaldı." dugme="Göster" onDugme={() => {}} />
        );
        expect(html).toContain('data-tur="disarida"');
        expect(html).not.toContain('hidden');
        expect(html).toContain('Görüntüler ekranın dışında kaldı.');
        expect(html).toContain('Göster');
    });

    it('dugme tiklamasini onDugme ile baglar', () => {
        const onDugme = vi.fn();
        const agac = Uyari({ tur: 'hata', metin: 'Görüntü yüklenemedi.', dugme: 'Yeniden dene', onDugme });
        const dugme = dugumBul(agac, 'uyari-dugme');
        expect(dugme).toBeTruthy();
        expect(dugme.type).toBe('button');
        dugme.props.onClick();
        expect(onDugme).toHaveBeenCalledTimes(1);
    });
});
