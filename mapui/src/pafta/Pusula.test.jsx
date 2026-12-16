import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, it, expect } from 'vitest';
import Pusula from './Pusula.jsx';

describe('Pusula', () => {
    it('stays hidden while the map is flat and north-up', () => {
        const markup = renderToStaticMarkup(<Pusula yon={0} egim={0} onDuzle={() => {}} />);
        expect(markup).toContain('id="pusula"');
        expect(markup).toContain('hidden=""');
        // A hair of turn or tilt left by a gesture does not count.
        expect(renderToStaticMarkup(<Pusula yon={0.3} egim={0.2} />)).toContain('hidden=""');
        expect(renderToStaticMarkup(<Pusula yon={359.8} egim={0} />)).toContain('hidden=""');
    });

    it('shows a named button once the map turns or tilts', () => {
        [[30, 0], [0, 25], [-120, 45]].forEach(([yon, egim]) => {
            const markup = renderToStaticMarkup(<Pusula yon={yon} egim={egim} />);
            expect(markup).not.toContain('hidden=""');
            expect(markup).toContain('aria-label="Kuzeyi göster, haritayı düzle"');
            expect(markup).toContain('href="#i-pusula"');
        });
    });

    it('points its needle to north and leans back with the map', () => {
        const markup = renderToStaticMarkup(<Pusula yon={30} egim={40} />);
        expect(markup).toContain('rotateX(40deg) rotate(-30deg)');
    });
});
