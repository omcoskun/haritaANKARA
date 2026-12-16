import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, it, expect, vi } from 'vitest';
import Plaka from './Plaka.jsx';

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
    it('renders the menu button with collapsed state and search button', () => {
        const markup = renderToStaticMarkup(
            <Plaka gizli={false} menuAcik={false} onMenu={() => {}} onAra={() => {}} />
        );
        expect(markup).toContain('<div class="plaka" id="plaka">');
        expect(markup).toContain('id="menu-dugme"');
        expect(markup).toContain('aria-haspopup="true"');
        expect(markup).toContain('aria-expanded="false"');
        expect(markup).toContain('aria-controls="menu"');
        expect(markup).toContain('<span>HARİTA ANKARA</span>');
        expect(markup).toContain('aria-label="Yer ara"');
        expect(markup).toContain('href="#i-menu"');
        expect(markup).toContain('href="#i-ara"');
    });

    it('marks the menu button expanded when menuAcik is true', () => {
        const markup = renderToStaticMarkup(
            <Plaka gizli={false} menuAcik onMenu={() => {}} onAra={() => {}} />
        );
        expect(markup).toContain('aria-expanded="true"');
        expect(markup).not.toContain('aria-expanded="false"');
    });

    it('hides the plate with hidden="" when gizli is true', () => {
        const gizli = renderToStaticMarkup(
            <Plaka gizli menuAcik={false} onMenu={() => {}} onAra={() => {}} />
        );
        expect(gizli).toContain('<div class="plaka" id="plaka" hidden="">');

        const acik = renderToStaticMarkup(
            <Plaka gizli={false} menuAcik={false} onMenu={() => {}} onAra={() => {}} />
        );
        expect(acik).not.toContain('hidden=""');
    });

    it('wires the menu and search click handlers', () => {
        const onMenu = vi.fn();
        const onAra = vi.fn();
        const tree = Plaka({ gizli: false, menuAcik: false, onMenu, onAra });

        findById(tree, 'menu-dugme').props.onClick();
        expect(onMenu).toHaveBeenCalledTimes(1);

        findById(tree, 'ara-dugme').props.onClick();
        expect(onAra).toHaveBeenCalledTimes(1);
    });
});
