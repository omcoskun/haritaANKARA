import React from 'react';
import { describe, expect, test, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import ViewModeSwitch, {
    findVisibleOpacitySlider,
    VIEW_MODE_DISCLOSURE_LABEL,
    VIEW_MODE_OPTIONS,
    viewModeLabel
} from './ViewModeSwitch';

describe('ViewModeSwitch disclosure', () => {
    test('keeps the four mode ids and presents the new Turkish labels', () => {
        expect(VIEW_MODE_OPTIONS.map(option => option.id)).toEqual(['normal', 'opacity', 'swipe', 'today']);
        expect(viewModeLabel('normal')).toBe('Katmanları göster');
        expect(viewModeLabel('opacity')).toBe('Saydamlığı ayarla');
        expect(viewModeLabel('swipe')).toBe('Karşılaştır');
        expect(viewModeLabel('today')).toBe('Yalnızca bugün');
        expect(VIEW_MODE_DISCLOSURE_LABEL).toBe('Görünüm');
    });

    test('renders a closed Görünüm disclosure and hides itself without an open historical layer', () => {
        const closed = renderToStaticMarkup(React.createElement(ViewModeSwitch, {
            viewMode: 'normal',
            hasOpenLayer: true,
            onChange: () => {}
        }));
        expect(closed).toContain('class="viewModeSwitch"');
        expect(closed).toContain('class="viewModeSwitchToggle"');
        expect(closed).toContain('Görünüm');
        expect(closed).toContain('aria-expanded="false"');
        expect(closed).not.toContain('Saydamlığı ayarla');

        expect(renderToStaticMarkup(React.createElement(ViewModeSwitch, {
            viewMode: 'normal',
            hasOpenLayer: false,
            onChange: () => {}
        }))).toBe('');
        expect(renderToStaticMarkup(React.createElement(ViewModeSwitch, {
            viewMode: 'swipe',
            hasOpenLayer: true,
            onChange: () => {}
        }))).toBe('');
    });

    test('shows a compact restore action in today mode when the disclosure is closed', () => {
        const markup = renderToStaticMarkup(React.createElement(ViewModeSwitch, {
            viewMode: 'today',
            hasOpenLayer: true,
            onChange: () => {}
        }));
        expect(markup).toContain('class="viewModeRestoreButton"');
        expect(markup).toContain('Katmanları göster');
    });

    test('lists the four 44 px options with a checkmark on the current selection when opened', () => {
        const instance = new ViewModeSwitch({
            viewMode: 'opacity',
            hasOpenLayer: true,
            onChange: () => {}
        });
        instance.state = { open: true };
        const markup = renderToStaticMarkup(instance.render());
        expect(markup).toContain('role="group"');
        expect(markup).toContain('Katmanları göster');
        expect(markup).toContain('Saydamlığı ayarla');
        expect(markup).toContain('Karşılaştır');
        expect(markup).toContain('Yalnızca bugün');
        expect(markup.match(/aria-pressed="true"/g)).toHaveLength(1);
        const buttons = markup.match(/viewModeSwitchButton/g) || [];
        expect(buttons.length).toBe(4);
    });

    test('selecting opacity calls onChange once and focuses the visible range control', () => {
        const changes = [];
        const focused = [];
        const instance = new ViewModeSwitch({
            viewMode: 'normal',
            hasOpenLayer: true,
            onChange: mode => changes.push(mode)
        });
        instance.state = { open: true };
        instance.setState = patch => {
            const next = typeof patch === 'function' ? patch(instance.state) : patch;
            if (next) Object.assign(instance.state, next);
        };
        instance.focusOpacityControl = () => focused.push('slider');
        instance.handleOptionClick(VIEW_MODE_OPTIONS[1]);
        expect(changes).toEqual(['opacity']);
        expect(focused).toEqual(['slider']);
        // Selecting the already-active option does not fire a redundant change.
        instance.props = { ...instance.props, viewMode: 'opacity' };
        instance.handleOptionClick(VIEW_MODE_OPTIONS[1]);
        expect(changes).toEqual(['opacity']);
    });

    test('ignores hidden range controls when looking for the visible slider', () => {
        const hidden = { getBoundingClientRect: () => ({ width: 0, height: 0 }) };
        const disabled = { disabled: true, getBoundingClientRect: () => ({ width: 100, height: 44 }) };
        const visible = { getBoundingClientRect: () => ({ width: 100, height: 44 }), focus: vi.fn() };
        const doc = { querySelectorAll: () => [hidden, disabled, visible] };
        expect(findVisibleOpacitySlider(doc)).toBe(visible);
        expect(findVisibleOpacitySlider({ querySelectorAll: () => [] })).toBeNull();
        expect(findVisibleOpacitySlider(null)).toBeNull();
    });
});
