import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, it, expect, vi } from 'vitest';
import Hakkinda from './Hakkinda';

describe('Hakkinda', () => {
    it('diyalog yapisini ve metinleri dogru render eder', () => {
        const html = renderToStaticMarkup(<Hakkinda onKapat={() => {}} />);
        expect(html).toContain('<dialog class="hakkinda" id="hakkinda" aria-labelledby="hakkinda-baslik"');
        expect(html).toContain('Harita Ankara nedir?');
        expect(html).toContain('Neler görebilirsiniz?');
        expect(html).toContain('Nasıl yapıldı?');
        expect(html).toContain('Bana ulaşın');
        const maddeler = [
            'Tüm akarsuların bugün yol olduğunu,',
            'AŞTİ’nin bulunduğu alanın 1957 planında golf sahası olarak bırakıldığını,',
            '1940’ta Anıtkabir’in henüz olmadığını,',
            '2000’de Bağlıca’nın henüz bir köy olduğunu.',
        ];
        let onceki = -1;
        for (const madde of maddeler) {
            const konum = html.indexOf(`<li>${madde}</li>`);
            expect(konum).toBeGreaterThan(onceki);
            onceki = konum;
        }
        expect(html).toContain('“Harita Ankara” keyfekeder yaptığım bir çalışma');
        expect(html).toContain('Yazı tipi: Jost, SIL Open Font License.');
        expect(html).toContain('href="mailto:ibrahimsaricicek@gmail.com"');
        expect(html).toContain('href="https://www.linkedin.com/in/ibrahimsaricicek/"');
        expect(html).toContain('href="https://github.com/saricicekibrahim/haritaANKARA"');
        // r8: the footer names both people; Ömer Mert COŞKUN comes after İbrahim SARIÇİÇEK, with
        // his own e-mail, LinkedIn and GitHub.
        const alt = html.slice(html.indexOf('<footer class="hakkinda__alt">'));
        expect(alt.indexOf('İbrahim SARIÇİÇEK')).toBeGreaterThan(-1);
        const omer = alt.indexOf('Ömer Mert COŞKUN');
        expect(omer).toBeGreaterThan(alt.indexOf('href="https://github.com/saricicekibrahim/haritaANKARA"'));
        const sonrasi = alt.slice(omer);
        expect(sonrasi).toContain('href="mailto:mertc0604@gmail.com"');
        expect(sonrasi).toContain('href="https://www.linkedin.com/in/omcoskun/"');
        expect(sonrasi).toContain('href="https://github.com/omcoskun"');
        expect(html).not.toContain('mertc6"');
        expect(html).toContain('aria-label="Kapat"');
        expect(html).toContain('id="hakkinda-kapat"');
    });

    it('arka plana tiklamak kapatmayi cagirir', () => {
        const onKapat = vi.fn();
        const agac = Hakkinda({ onKapat });
        const ayni = {};
        agac.props.onClick({ target: ayni, currentTarget: ayni });
        expect(onKapat).toHaveBeenCalledTimes(1);
        agac.props.onClick({ target: {}, currentTarget: ayni });
        expect(onKapat).toHaveBeenCalledTimes(1);
    });

    it('kapat dugmesi onKapat ile baglidir', () => {
        const onKapat = vi.fn();
        const agac = Hakkinda({ onKapat });
        const bul = dugum => {
            if (!dugum || typeof dugum !== 'object') {
                return null;
            }
            if (dugum.props && dugum.props.id === 'hakkinda-kapat') {
                return dugum;
            }
            let sonuc = null;
            React.Children.forEach(dugum.props && dugum.props.children, cocuk => {
                if (!sonuc) {
                    sonuc = bul(cocuk);
                }
            });
            return sonuc;
        };
        const dugme = bul(agac);
        expect(dugme).toBeTruthy();
        dugme.props.onClick();
        expect(onKapat).toHaveBeenCalledTimes(1);
    });
});
