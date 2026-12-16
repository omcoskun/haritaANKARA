import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, it, expect } from 'vitest';
import Bildirim from './Bildirim';

describe('Bildirim', () => {
    it('acikken acik sinifini ve metni gosterir', () => {
        const html = renderToStaticMarkup(<Bildirim metin="Kopyalandı." acik />);
        expect(html).toContain('class="bildirim acik"');
        expect(html).toContain('id="bildirim"');
        expect(html).toContain('role="status"');
        expect(html).toContain('aria-live="polite"');
        expect(html).toContain('>Kopyalandı.</div>');
    });

    it('kapaliyken sadece bildirim sinifini tasir', () => {
        const html = renderToStaticMarkup(<Bildirim metin="" acik={false} />);
        expect(html).toContain('class="bildirim"');
        expect(html).not.toContain('class="bildirim acik"');
        expect(html).toContain('role="status"');
        expect(html).toContain('aria-live="polite"');
    });
});
