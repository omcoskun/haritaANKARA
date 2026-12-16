import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, it, expect, vi } from 'vitest';
import Yakinlik from './Yakinlik.jsx';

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

describe('Yakinlik', () => {
    it('renders the labelled group with zoom in before zoom out', () => {
        const markup = renderToStaticMarkup(
            <Yakinlik onYakinlastir={() => {}} onUzaklastir={() => {}} />
        );
        expect(markup).toContain('class="yakinlik" id="yakinlik" role="group" aria-label="Yakınlık"');
        const arti = markup.indexOf('id="y-arti"');
        const eksi = markup.indexOf('id="y-eksi"');
        expect(arti).toBeGreaterThan(-1);
        expect(eksi).toBeGreaterThan(arti);
        expect(markup).toContain('title="Yakınlaştır"');
        expect(markup).toContain('title="Uzaklaştır"');
        expect(markup).toContain('href="#i-arti"');
        expect(markup).toContain('href="#i-eksi"');
    });

    it('wires the zoom click handlers', () => {
        const onYakinlastir = vi.fn();
        const onUzaklastir = vi.fn();
        const tree = Yakinlik({ onYakinlastir, onUzaklastir });

        findById(tree, 'y-arti').props.onClick();
        expect(onYakinlastir).toHaveBeenCalledTimes(1);

        findById(tree, 'y-eksi').props.onClick();
        expect(onUzaklastir).toHaveBeenCalledTimes(1);
    });
});
