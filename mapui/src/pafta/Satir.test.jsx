import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, it, expect, vi } from 'vitest';
import Satir from './Satir';

describe('Satir', () => {
    it('renders the year, name, sub and current marker', () => {
        const html = renderToStaticMarkup(
            <ul>
                <Satir id="a" yil="1928" ad="Ankara" alt="Harita" current onSec={() => {}} />
            </ul>
        );
        expect(html).toContain('<li><button type="button" class="satir" aria-current="true" data-id="a">');
        expect(html).toContain('<span class="satir__yil">1928</span>');
        expect(html).toContain('<span class="satir__ad">Ankara</span>');
        expect(html).toContain('<span class="satir__alt">Harita</span>');
    });

    it('omits the year when yil is not a string and omits aria-current when current is false', () => {
        const html = renderToStaticMarkup(
            <ul>
                <Satir id="b" ad="Plan" alt="" current={false} onSec={() => {}} />
            </ul>
        );
        expect(html).not.toContain('satir__yil');
        expect(html).not.toContain('aria-current');
        expect(html).toContain('data-id="b"');
    });

    it('calls onSec with the id when the button is clicked', () => {
        const onSec = vi.fn();
        const li = Satir({ id: 'a', ad: 'x', alt: '', current: false, onSec });
        li.props.children.props.onClick();
        expect(onSec).toHaveBeenCalledWith('a');
    });

    it('marks a sheet under another year without claiming the top', () => {
        const html = renderToStaticMarkup(<Satir id="a" ad="x" current altta onSec={() => {}} />);
        expect(html).toContain('class="satir satir--altta" aria-current="true"');
    });

    it('adds a whole year with its sheets', () => {
        const onSec = vi.fn();
        const li = Satir({ id: 'yil-1939', ids: ['a', 'b'], ad: 'Hepsi birlikte', ekle: true, onSec });
        li.props.children.props.onClick();
        expect(onSec).toHaveBeenCalledWith('yil-1939', ['a', 'b']);
    });

    it('carries a separate plus that lays the sheet over the map', () => {
        const onSec = vi.fn();
        const onEkle = vi.fn();
        const html = renderToStaticMarkup(
            <ul><Satir id="a" yil="1924" ad="Harita" arti="1924, Harita, üstüne ekle" onSec={onSec} onEkle={onEkle} /></ul>
        );
        expect(html).toContain('<li class="satir-ikili"><button type="button" class="satir" data-id="a">');
        expect(html).toContain('<button type="button" class="satir__arti" aria-label="1924, Harita, üstüne ekle" title="Haritaya ekle" data-arti="a">');
        const [row, plus] = Satir({ id: 'a', ad: 'Harita', arti: 'x', onSec, onEkle }).props.children;
        row.props.onClick();
        expect(onSec).toHaveBeenCalledWith('a');
        expect(onEkle).not.toHaveBeenCalled();
        plus.props.onClick();
        expect(onEkle).toHaveBeenCalledWith('a');
        expect(onSec).toHaveBeenCalledTimes(1);
    });

    it('does nothing for a year that is on the map already, but stays focusable', () => {
        const onSec = vi.fn();
        const li = Satir({ id: 'a', ad: 'x', ekranda: true, etiket: '1940, x, ekranda', onSec });
        li.props.children.props.onClick();
        expect(onSec).not.toHaveBeenCalled();
        expect(li.props.children.props['aria-disabled']).toBe('true');
        expect(li.props.children.props.disabled).toBeUndefined();
    });
});
