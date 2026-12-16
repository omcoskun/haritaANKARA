import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, it, expect } from 'vitest';
import Olcek from './Olcek.jsx';

describe('Olcek', () => {
    it('draws a bar as wide as the round length and names it once for screen readers', () => {
        const markup = renderToStaticMarkup(<Olcek olcek={{ width: 50, label: '500 m' }} />);
        expect(markup).toContain('id="olcek"');
        expect(markup).toContain('role="img"');
        expect(markup).toContain('aria-label="Ölçek: 500 m"');
        expect(markup).toContain('style="width:50px"');
        expect(markup).toMatch(/<span class="olcek__metin" aria-hidden="true">500 m<\/span>/);
    });

    it('renders nothing before the map has a size', () => {
        expect(renderToStaticMarkup(<Olcek olcek={null} />)).toBe('');
    });
});
