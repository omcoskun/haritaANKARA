import { describe, expect, test } from 'vitest';
import { ICON_GEOMETRY, iconSvg } from './icons';

const REQUIRED = [
    'layers', 'search', 'share', 'close', 'info', 'plus', 'minus', 'north',
    'location', 'maximize', 'minimize', 'home', 'flatView', 'labels', 'more',
    'timeline', 'compare', 'chevronLeft', 'chevronRight', 'externalLink', 'filter', 'opacity',
    'bringForward', 'layerExtent', 'loading', 'error', 'retry', 'success'
];

describe('shared icon set', () => {
    test('contains every icon from the design specification', () => {
        REQUIRED.forEach(name => {
            expect(ICON_GEOMETRY[name], name).toBeTruthy();
            expect(ICON_GEOMETRY[name].length).toBeGreaterThan(10);
        });
    });

    test('DOM markup uses the uniform 24px outline contract', () => {
        const markup = iconSvg('search', 20);
        expect(markup).toContain('viewBox="0 0 24 24"');
        expect(markup).toContain('fill="none"');
        expect(markup).toContain('stroke="currentColor"');
        expect(markup).toContain('stroke-width="1.8"');
        expect(markup).toContain('stroke-linecap="round"');
        expect(markup).toContain('stroke-linejoin="round"');
        expect(markup).toContain('aria-hidden="true"');
        expect(markup).toContain('focusable="false"');
        expect(markup).toContain('width="20"');
        expect(iconSvg('missing')).toBe('');
    });
});
