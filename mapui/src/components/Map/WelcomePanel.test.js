import React from 'react';
import { describe, expect, test, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import WelcomePanel, {
    WELCOME_CLOSE_LABEL,
    WELCOME_PRIMARY_LABEL,
    WELCOME_SECONDARY_LABEL,
    WELCOME_TEXT,
    WELCOME_TITLE
} from './WelcomePanel';

describe('WelcomePanel copy and actions', () => {
    test('uses the exact Turkish copy from the specification', () => {
        expect(WELCOME_TITLE).toBe("Ankara'nın geçmişini keşfet");
        expect(WELCOME_TEXT).toBe('Eski haritaları, planları ve hava fotoğraflarını bugünle karşılaştır.');
        expect(WELCOME_PRIMARY_LABEL).toBe("1934 Kızılay'ı keşfet");
        expect(WELCOME_SECONDARY_LABEL).toBe('Haritaya başla');
        expect(WELCOME_CLOSE_LABEL).toBe('Tanıtımı kapat');

        const markup = renderToStaticMarkup(React.createElement(WelcomePanel, {
            open: true,
            onClose: () => {},
            onExploreExample: () => {}
        }));
        expect(markup).toContain('Ankara&#x27;nın geçmişini keşfet');
        expect(markup).toContain('Eski haritaları, planları ve hava fotoğraflarını bugünle karşılaştır.');
        expect(markup).toContain('1934 Kızılay&#x27;ı keşfet');
        expect(markup).toContain('Haritaya başla');
        expect(markup).toContain('class="welcomePanel"');
        expect(markup).toContain('role="dialog"');
        expect(markup).toContain('aria-label="Tanıtımı kapat"');
    });

    test('renders nothing when closed', () => {
        expect(renderToStaticMarkup(React.createElement(WelcomePanel, {
            open: false,
            onClose: () => {},
            onExploreExample: () => {}
        }))).toBe('');
    });

    test('passes the keyboard flag when the primary action is activated from the keyboard', () => {
        const onExploreExample = vi.fn();
        const panel = new WelcomePanel({ open: true, onExploreExample });
        panel.restoreFocus = () => {};
        panel.handleExplore({ detail: 0 });
        expect(onExploreExample).toHaveBeenCalledWith({ keyboard: true });
        panel.handleExplore({ detail: 1 });
        expect(onExploreExample).toHaveBeenLastCalledWith({ keyboard: false });
    });

    test('restores focus and closes through the secondary action', () => {
        const onClose = vi.fn();
        const target = { focus: vi.fn(), isConnected: true };
        const panel = new WelcomePanel({ open: true, onClose });
        panel.previousFocus = target;
        panel.handleClose();
        expect(target.focus).toHaveBeenCalledTimes(1);
        expect(onClose).toHaveBeenCalledTimes(1);
        expect(panel.previousFocus).toBeNull();
    });
});
