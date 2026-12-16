import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, it, expect, vi } from 'vitest';
import { NoktaFiltresi, NoktaSonuclari } from './NoktaSorguPaneli';
import Onizleme from './Onizleme';
import { noktaGruplari, noktadakiler } from './NoktaSorgu';
import { layerById } from './katalog';

const ULUS = noktadakiler(32.855, 39.941);
const GRUPLAR = noktaGruplari(ULUS);

const panel = (props = {}) => renderToStaticMarkup(
    <NoktaSonuclari acik gruplar={GRUPLAR} secili={[]} onSec={() => {}} onKapat={() => {}} onKaldir={() => {}} {...props} />
);

describe('the point results (E.4, E.10)', () => {
    it('is a titled non-modal dialog with its count, the approximate note and the two ways out', () => {
        const html = panel();
        expect(html).toContain('<section class="nokta" id="nokta" role="dialog" aria-modal="false" aria-labelledby="nokta-baslik">');
        expect(html).toContain('<h2 class="nokta__baslik" id="nokta-baslik" tabindex="-1">Bu noktadaki görüntüler</h2>');
        expect(html).toMatch(/<p class="nokta__sayi" id="nokta-sayi">\d+ yıl · \d+ görüntü<\/p>/);
        expect(html).toContain('<p class="nokta__not">Kapsam sınırları yaklaşık gösterilir.</p>');
        expect(html).toContain('aria-label="Sonuçları kapat"');
        expect(html).toContain('id="nokta-kaldir">Filtreyi kaldır</button>');
        expect(panel({ acik: false })).toContain('aria-labelledby="nokta-baslik" hidden=""');
    });

    it('lists every matching image on its own row, years from old to new, under plain headings', () => {
        const html = panel();
        const rows = Array.from(html.matchAll(/data-id="([^"]+)"/g), m => m[1]);
        expect(rows.slice().sort()).toEqual(ULUS.slice().sort());
        const headings = Array.from(html.matchAll(/<h3 class="nokta__yil" id="nokta-yil-\d+">([^<]+)<\/h3>/g), m => m[1]);
        expect(headings).toEqual(GRUPLAR.map(grup => grup.stop.label));
        expect(headings.length).toBe(GRUPLAR.length);
        // Headings are not controls; rows are native buttons with a 44 px picture.
        expect(html).not.toMatch(/<button[^>]*nokta__yil/);
        expect(html).toContain('class="onizleme onizleme--bekliyor nsatir__resim"');
    });

    it('marks the images open on the map', () => {
        const open = ULUS[0];
        const html = panel({ secili: [open] });
        expect(html).toContain(`class="nsatir nsatir--acik" data-id="${open}" aria-current="true"`);
        expect(html.match(/nsatir--acik/g)).toHaveLength(1);
        expect(html).toContain('href="#i-tik"');
    });

    it('says when nothing was found and keeps the way out', () => {
        const html = panel({ gruplar: [] });
        expect(html).toContain('<section class="nokta nokta--bos" id="nokta"');
        expect(html).toContain('Bu noktada görüntü bulunamadı.');
        expect(html).toContain('Başka bir noktayı deneyin.');
        expect(html).toContain('Kapsam sınırları yaklaşık gösterilir.');
        expect(html).not.toContain('nokta__sayi');
        expect(html).not.toContain('nokta-liste');
        expect(html).toContain('Filtreyi kaldır');
    });

    it('wires a row, the × and the footer', () => {
        const onSec = vi.fn();
        const onKapat = vi.fn();
        const onKaldir = vi.fn();
        const tree = NoktaSonuclari({ acik: true, gruplar: GRUPLAR, secili: [], onSec, onKapat, onKaldir });
        const all = [];
        const walk = node => {
            if (!node || typeof node !== 'object') return;
            if (Array.isArray(node)) { node.forEach(walk); return; }
            all.push(node);
            if (node.props) walk(node.props.children);
        };
        walk(tree);
        all.find(node => node.props && node.props.id === 'nokta-kapat').props.onClick();
        all.find(node => node.props && node.props.id === 'nokta-kaldir').props.onClick();
        const row = all.find(node => node.props && node.props['data-id']);
        row.props.onClick();
        expect(onKapat).toHaveBeenCalledTimes(1);
        expect(onKaldir).toHaveBeenCalledTimes(1);
        expect(onSec).toHaveBeenCalledWith(row.props['data-id']);
    });
});

describe('the filter control (E.6)', () => {
    it('says how many years hold the point and offers its own way out', () => {
        const html = renderToStaticMarkup(<NoktaFiltresi gorunur gruplar={GRUPLAR} onAc={() => {}} onKaldir={() => {}} />);
        expect(html).toContain('<div class="nokta-filtre" id="nokta-filtre">');
        expect(html).toMatch(/<span>Bu nokta · \d+ yıl<\/span>/);
        expect(html).toContain('id="nokta-filtre-ac" aria-haspopup="dialog" aria-controls="nokta"');
        expect(html).toContain('id="nokta-filtre-kapat" aria-label="Nokta filtresini kaldır"');
        const hidden = renderToStaticMarkup(<NoktaFiltresi gorunur={false} gruplar={[]} onAc={() => {}} onKaldir={() => {}} />);
        expect(hidden).toContain('id="nokta-filtre" hidden=""');
        expect(hidden).toContain('<span>Bu nokta</span>');
    });
});

describe('a small picture in a list (F.2)', () => {
    it('waits on paper with the sheet type icon, and is decorative', () => {
        const layer = layerById(ULUS[0]);
        const html = renderToStaticMarkup(<Onizleme layer={layer} className="ksatir__resim" />);
        expect(html).toMatch(/^<span class="onizleme onizleme--bekliyor ksatir__resim" aria-hidden="true"><svg class="ikon onizleme__simge"/);
        expect(html).not.toContain('<img');
    });

    it('shows hatched paper for an unknown sheet', () => {
        expect(renderToStaticMarkup(<Onizleme layer={null} />)).toBe('<span class="onizleme onizleme--yok" aria-hidden="true"></span>');
    });
});
