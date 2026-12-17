import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, it, expect, vi } from 'vitest';
import Plaka, { katmanAdi } from './Plaka.jsx';

function findById(tree, id) {
    if (!tree || typeof tree !== 'object') {
        return null;
    }
    if (Array.isArray(tree)) {
        for (const child of tree) {
            const found = findById(child, id);
            if (found) {
                return found;
            }
        }
        return null;
    }
    if (tree.props && tree.props.id === id) {
        return tree;
    }
    if (tree.props && tree.props.children !== undefined) {
        return findById(tree.props.children, id);
    }
    return null;
}

describe('Plaka', () => {
    it('r6: the three lines are the layer button, with no words on the plate', () => {
        const markup = renderToStaticMarkup(
            <Plaka gizli={false} katmanAcik={false} onKatman={() => {}} onAra={() => {}} />
        );
        expect(markup).toContain('<div class="plaka" id="plaka">');
        expect(markup).toContain('id="katman-dugme"');
        expect(markup).toContain('class="plaka__ad plaka__ad--ikon"');
        expect(markup).toContain('aria-label="Katmanlar"');
        expect(markup).toContain('title="Katmanlar"');
        expect(markup).toContain('aria-controls="tumu"');
        expect(markup).toContain('aria-expanded="false"');
        expect(markup).not.toContain('aria-haspopup');
        expect(markup).not.toContain('id="menu-dugme"');
        expect(markup).not.toContain('HARİTA ANKARA');
        expect(markup).toContain('aria-label="Yer ara"');
        expect(markup).toContain('href="#i-menu"');
        expect(markup).toContain('href="#i-ara"');
    });

    it('r6: speaks the open images and whether the list is open', () => {
        expect(katmanAdi('', 0)).toBe('Katmanlar');
        expect(katmanAdi('', 3)).toBe('Katmanlar, 3 görüntü açık.');
        expect(katmanAdi('Katmanlar, toplam 2 görüntü açık. Sol tarafı düzenle.', 2))
            .toBe('Katmanlar, toplam 2 görüntü açık. Sol tarafı düzenle.');
        const markup = renderToStaticMarkup(
            <Plaka gizli={false} katmanAcik acikSayi={3} onKatman={() => {}} onAra={() => {}} />
        );
        expect(markup).toContain('aria-label="Katmanlar, 3 görüntü açık."');
        expect(markup).toContain('aria-expanded="true"');
    });

    it('menuGorunur brings the old menu button back, named in words when the plate has no name', () => {
        const markup = renderToStaticMarkup(
            <Plaka gizli={false} menuGorunur menuAcik={false} onMenu={() => {}} onAra={() => {}} />
        );
        expect(markup).toContain('id="menu-dugme"');
        expect(markup).toContain('aria-haspopup="true"');
        expect(markup).toContain('aria-controls="menu"');
        expect(markup).toContain('aria-label="Menü"');
        expect(markup).not.toContain('id="katman-dugme"');
        const acik = renderToStaticMarkup(
            <Plaka gizli={false} menuGorunur menuAcik onMenu={() => {}} onAra={() => {}} />
        );
        expect(acik).toContain('aria-expanded="true"');
        expect(acik).not.toContain('aria-expanded="false"');
    });

    it('plakaYazi brings the name back, as the old plate had it', () => {
        const markup = renderToStaticMarkup(
            <Plaka gizli={false} menuGorunur plakaYazi menuAcik={false} onMenu={() => {}} onAra={() => {}} />
        );
        expect(markup).toContain('<span>HARİTA ANKARA</span>');
        expect(markup).toContain('class="plaka__ad"');
        expect(markup).not.toContain('plaka__ad--ikon');
        expect(markup).not.toContain('aria-label="Menü"');
    });

    it('hides the plate with hidden="" when gizli is true', () => {
        const gizli = renderToStaticMarkup(
            <Plaka gizli onKatman={() => {}} onAra={() => {}} />
        );
        expect(gizli).toContain('<div class="plaka" id="plaka" hidden="">');

        const acik = renderToStaticMarkup(
            <Plaka gizli={false} onKatman={() => {}} onAra={() => {}} />
        );
        expect(acik).not.toContain('hidden=""');
    });

    it('wires the layer, menu and search click handlers', () => {
        const onKatman = vi.fn();
        const onMenu = vi.fn();
        const onAra = vi.fn();
        findById(Plaka({ gizli: false, onKatman, onMenu, onAra }), 'katman-dugme').props.onClick();
        expect(onKatman).toHaveBeenCalledTimes(1);
        expect(onMenu).not.toHaveBeenCalled();

        const eski = Plaka({ gizli: false, menuGorunur: true, menuAcik: false, onKatman, onMenu, onAra });
        findById(eski, 'menu-dugme').props.onClick();
        expect(onMenu).toHaveBeenCalledTimes(1);

        findById(eski, 'ara-dugme').props.onClick();
        expect(onAra).toHaveBeenCalledTimes(1);
    });
});
