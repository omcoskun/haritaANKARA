import { describe, expect, test } from 'vitest';
import { resolveEscapeAction } from './escapePriority';

describe('resolveEscapeAction', () => {
    test('an open native dialog wins over everything', () => {
        expect(resolveEscapeAction({
            dialogOpen: true,
            activeStoryId: 'story',
            storiesOpen: true,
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
            activeStoryId: 'story',
            storiesOpen: true,
            searchListboxOpen: true,
            welcomeVisible: true,
            viewMode: 'swipe',
            compareHandleFocused: true,
            isMobile: true,
            sheetState: 'full',
            panelOpen: true
        };
        expect(resolveEscapeAction(base)).toBe('closeStory');
        expect(resolveEscapeAction({ ...base, activeStoryId: null })).toBe('closeStories');
        expect(resolveEscapeAction({ ...base, activeStoryId: null, storiesOpen: false })).toBe('closeSearch');
        expect(resolveEscapeAction({
            ...base,
            activeStoryId: null,
            storiesOpen: false,
            searchListboxOpen: false
        })).toBe('closeWelcome');
        expect(resolveEscapeAction({
            ...base,
            activeStoryId: null,
            storiesOpen: false,
            searchListboxOpen: false,
            welcomeVisible: false
        })).toBe('exitComparison');
        expect(resolveEscapeAction({
            ...base,
            activeStoryId: null,
            storiesOpen: false,
            searchListboxOpen: false,
            welcomeVisible: false,
            compareHandleFocused: false
        })).toBe('collapseSheet');
        expect(resolveEscapeAction({
            activeStoryId: null,
            storiesOpen: false,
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
