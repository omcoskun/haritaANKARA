import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, it, expect, vi } from 'vitest';
import Paylas from './Paylas.jsx';

describe('Paylas', () => {
    it('is a named button with the share icon', () => {
        const markup = renderToStaticMarkup(<Paylas onPaylas={() => {}} />);
        expect(markup).toContain('id="paylas-dugme"');
        expect(markup).toContain('aria-label="Bu görünümü paylaş"');
        expect(markup).toContain('href="#i-paylas"');
    });

    it('calls back when pressed', () => {
        const onPaylas = vi.fn();
        Paylas({ onPaylas }).props.onClick();
        expect(onPaylas).toHaveBeenCalledTimes(1);
    });
});
