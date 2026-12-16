import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, it, expect, vi } from 'vitest';
import Menu from './Menu.jsx';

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

function menuProps(overrides = {}) {
    return {
        acik: false,
        sayi: 37,
        onTumu: () => {},
        onKonum: () => {},
        onUzaklastir: () => {},
        onYakinlastir: () => {},
        onHakkinda: () => {},
        ...overrides,
    };
}

describe('Menu', () => {
    it('renders a hidden labelled nav when acik is false', () => {
        const markup = renderToStaticMarkup(<Menu {...menuProps({ acik: false })} />);
        expect(markup).toContain('<nav class="menu" id="menu" hidden="" aria-label="Menü">');
    });

    it('does not hide the nav when acik is true', () => {
        const markup = renderToStaticMarkup(<Menu {...menuProps({ acik: true })} />);
        expect(markup).toContain('<nav class="menu" id="menu" aria-label="Menü">');
        expect(markup).not.toContain('hidden=""');
    });

    it('renders the sheet count in the all-layers row', () => {
        const markup = renderToStaticMarkup(<Menu {...menuProps({ sayi: 37 })} />);
        expect(markup).toContain('id="m-tumu-sayi">37</span>');
    });

    it('renders no place-name labels switch or group choices', () => {
        const markup = renderToStaticMarkup(<Menu {...menuProps({ acik: true })} />);
        expect(markup).not.toContain('id="m-etiket"');
        expect(markup).not.toContain('id="m-gruplar"');
        expect(markup).not.toContain('Bugünün yer adları');
    });

    it('renders the remaining rows in order', () => {
        const markup = renderToStaticMarkup(<Menu {...menuProps({ tamEkran: false })} />);
        const texts = [
            'Katmanlar',
            'Konumuma git',
            'Merkezdeki yılları göster',
            'Bütün şehir',
            'Tam ekran',
            'Yakınlık',
            'Hakkında',
        ];
        const indices = texts.map((text) => markup.indexOf(`<span>${text}</span>`));
        for (const index of indices) {
            expect(index).toBeGreaterThan(-1);
        }
        for (let i = 1; i < indices.length; i++) {
            expect(indices[i]).toBeGreaterThan(indices[i - 1]);
        }
    });

    it('asks about the map centre from the row under the location (E.1)', () => {
        const markup = renderToStaticMarkup(<Menu {...menuProps({ acik: true })} />);
        expect(markup).toContain('id="m-merkez" aria-label="Harita merkezini hangi yıllarda görebilirim?"');
        const row = markup.slice(markup.indexOf('id="m-merkez"'));
        expect(row.indexOf('href="#i-cerceve"')).toBeGreaterThan(-1);
        expect(row.indexOf('href="#i-cerceve"')).toBeLessThan(row.indexOf('</button>'));
    });

    it('places the zoom out button before the zoom in button', () => {
        const markup = renderToStaticMarkup(<Menu {...menuProps()} />);
        expect(markup).toContain('id="m-yakinlik" role="group" aria-label="Yakınlık"');
        const eksi = markup.indexOf('aria-label="Uzaklaştır"');
        const arti = markup.indexOf('aria-label="Yakınlaştır"');
        expect(eksi).toBeGreaterThan(-1);
        expect(arti).toBeGreaterThan(eksi);
        expect(markup).toContain('href="#i-eksi"');
        expect(markup).toContain('href="#i-arti"');
    });

    it('wires all click handlers', () => {
        const onTumu = vi.fn();
        const onKonum = vi.fn();
        const onMerkez = vi.fn();
        const onUzaklastir = vi.fn();
        const onYakinlastir = vi.fn();
        const onHakkinda = vi.fn();
        const tree = Menu({
            acik: true,
            sayi: 37,
            onTumu,
            onKonum,
            onMerkez,
            onUzaklastir,
            onYakinlastir,
            onHakkinda,
        });

        findById(tree, 'm-tumu').props.onClick();
        expect(onTumu).toHaveBeenCalledTimes(1);

        findById(tree, 'm-konum').props.onClick();
        expect(onKonum).toHaveBeenCalledTimes(1);

        findById(tree, 'm-merkez').props.onClick();
        expect(onMerkez).toHaveBeenCalledTimes(1);

        findById(tree, 'm-eksi').props.onClick();
        expect(onUzaklastir).toHaveBeenCalledTimes(1);

        findById(tree, 'm-arti').props.onClick();
        expect(onYakinlastir).toHaveBeenCalledTimes(1);

        findById(tree, 'm-hakkinda').props.onClick();
        expect(onHakkinda).toHaveBeenCalledTimes(1);
    });
});
