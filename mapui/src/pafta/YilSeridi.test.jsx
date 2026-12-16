import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, it, expect, vi } from 'vitest';
import YilSeridi from './YilSeridi';
import { STOPS, TODAY, stopIndexByKey } from './katalog';

const render = props => renderToStaticMarkup(<YilSeridi stops={STOPS} index={TODAY} onSec={vi.fn()} {...props} />);
const buttons = html => Array.from(html.matchAll(/<button[^>]*>([^<]*)<\/button>/g), match => match[1]);

describe('YilSeridi', () => {
    it('gives every stop a button with its label, in ruler order', () => {
        const html = render();
        expect(html).toMatch(/^<nav class="serit" aria-label="Yıllar"><ol class="serit__liste">/);
        expect(buttons(html)).toEqual(STOPS.map(stop => stop.label));
        expect(buttons(html)[buttons(html).length - 1]).toBe('Bugün');
    });

    it('marks the year on the map, and only that one', () => {
        const Y1924 = stopIndexByKey('1924');
        const html = render({ index: Y1924 });
        expect(html.match(/aria-current="true"/g)).toHaveLength(1);
        expect(html).toContain('<button type="button" class="serit__yil secili" aria-current="true">1924</button>');
    });

    it('marks and names the years laid under it', () => {
        const Y1940 = stopIndexByKey('1940');
        const Y1950 = stopIndexByKey('1950');
        const html = render({ index: Y1950, alttakiler: [Y1940] });
        expect(html).toContain('<button type="button" class="serit__yil altta" aria-label="1940, altta açık">1940</button>');
    });
});
