import { describe, expect, test } from 'vitest';
import { resolveEscapeAction } from './escapePriority';

describe('resolveEscapeAction', () => {
    test('an open native dialog wins over everything', () => {
        expect(resolveEscapeAction({
            dialogOpen: true,
            controlsMenuOpen: true,
            searchListboxOpen: true,
            welcomeVisible: true,
            viewMode: 'swipe',
            compareHandleFocused: true,
            isMobile: true,
            sheetState: 'full',
            panelOpen: true
        })).toBe('none');
    });

    test('follows the agreed priority order', () => {
        const base = {
            controlsMenuOpen: true,
            searchListboxOpen: true,
            welcomeVisible: true,
            viewMode: 'swipe',
            compareHandleFocused: true,
            isMobile: true,
            sheetState: 'full',
            panelOpen: true
        };
        expect(resolveEscapeAction(base)).toBe('closeControlsMenu');
        expect(resolveEscapeAction({ ...base, controlsMenuOpen: false })).toBe('closeSearch');
        expect(resolveEscapeAction({
            ...base,
            controlsMenuOpen: false,
            searchListboxOpen: false
        })).toBe('closeWelcome');
        expect(resolveEscapeAction({
            ...base,
            controlsMenuOpen: false,
            searchListboxOpen: false,
            welcomeVisible: false
        })).toBe('exitComparison');
        expect(resolveEscapeAction({
            ...base,
            controlsMenuOpen: false,
            searchListboxOpen: false,
            welcomeVisible: false,
            compareHandleFocused: false
        })).toBe('collapseSheet');
        expect(resolveEscapeAction({
            controlsMenuOpen: false,
            searchListboxOpen: false,
            welcomeVisible: false,
            viewMode: 'normal',
            isMobile: false,
            panelOpen: true
        })).toBe('closePanel');
    });

    test('swipe mode only exits when the compare handle has focus', () => {
        expect(resolveEscapeAction({ viewMode: 'swipe', compareHandleFocused: false, panelOpen: true }))
            .toBe('closePanel');
    });
});
