import { describe, expect, test } from 'vitest';
import {
    copyTextToClipboard,
    isTouchDevice,
    legacyCopy,
    shareOrCopyUrl,
    SHARE_ARIA_LABEL,
    SHARE_COPIED_MESSAGE,
    SHARE_COPY_ERROR_MESSAGE,
    SHARE_RESULT,
    SHARE_TITLE,
    toastMessageForShareResult
} from './shareService';

function fakeDocument({ execResult = true, throwOnExec = false } = {}) {
    const created = [];
    const appended = [];
    const removed = [];
    const doc = {
        created,
        appended,
        removed,
        execCalls: [],
        execCommand(command) {
            this.execCalls.push(command);
            if (throwOnExec) throw new Error('blocked');
            return execResult;
        },
        createElement(tag) {
            const element = {
                tagName: tag,
                value: '',
                attributes: {},
                style: {},
                parentNode: null,
                focus() { this.focused = true; },
                select() { this.selected = true; },
                setAttribute(name, value) { this.attributes[name] = value; },
                setSelectionRange(start, end) { this.range = [start, end]; }
            };
            created.push(element);
            return element;
        },
        body: {
            appendChild(element) {
                element.parentNode = doc.body;
                appended.push(element);
            },
            removeChild(element) {
                removed.push(element);
                element.parentNode = null;
            }
        }
    };
    return doc;
}

describe('share messages', () => {
    test('uses the required Turkish texts', () => {
        expect(SHARE_TITLE).toBe('Harita Ankara');
        expect(SHARE_ARIA_LABEL).toBe('Bu görünümün bağlantısını paylaş');
        expect(SHARE_COPIED_MESSAGE).toBe('Bağlantı kopyalandı');
        expect(SHARE_COPY_ERROR_MESSAGE).toBe('Bağlantı kopyalanamadı');
        expect(toastMessageForShareResult('copied')).toBe('Bağlantı kopyalandı');
        expect(toastMessageForShareResult('failed')).toBe('Bağlantı kopyalanamadı');
        expect(toastMessageForShareResult('shared')).toBeNull();
        expect(toastMessageForShareResult('cancelled')).toBeNull();
    });
});

describe('touch detection', () => {
    test('detects touch through maxTouchPoints, coarse pointer or ontouchstart', () => {
        expect(isTouchDevice({ navigator: { maxTouchPoints: 5 }, window: {} })).toBe(true);
        expect(isTouchDevice({
            navigator: { maxTouchPoints: 0 },
            window: { matchMedia: () => ({ matches: true }) }
        })).toBe(true);
        expect(isTouchDevice({ navigator: { maxTouchPoints: 0 }, window: { ontouchstart: null } })).toBe(true);
        expect(isTouchDevice({
            navigator: { maxTouchPoints: 0 },
            window: { matchMedia: () => ({ matches: false }) }
        })).toBe(false);
        expect(isTouchDevice({ navigator: null, window: null })).toBe(false);
    });
});

describe('copying links', () => {
    test('uses navigator.clipboard.writeText when available', async () => {
        const calls = [];
        const env = {
            navigator: { clipboard: { writeText: text => { calls.push(text); return Promise.resolve(); } } },
            document: fakeDocument()
        };
        expect(await copyTextToClipboard('https://example.org/haritaankara/#v=1', env)).toBe(true);
        expect(calls).toEqual(['https://example.org/haritaankara/#v=1']);
        expect(env.document.created).toHaveLength(0);
    });

    test('falls back to a hidden textarea + execCommand and removes it afterwards', async () => {
        const doc = fakeDocument({ execResult: true });
        const env = {
            navigator: { clipboard: { writeText: () => Promise.reject(new Error('denied')) } },
            document: doc
        };
        expect(await copyTextToClipboard('https://example.org/x#v=1', env)).toBe(true);
        expect(doc.execCalls).toEqual(['copy']);
        expect(doc.created).toHaveLength(1);
        const textarea = doc.created[0];
        expect(textarea.tagName).toBe('textarea');
        expect(textarea.value).toBe('https://example.org/x#v=1');
        expect(textarea.attributes.readonly).toBe('');
        expect(textarea.style.position).toBe('fixed');
        expect(doc.appended).toContain(textarea);
        expect(doc.removed).toContain(textarea);
        expect(textarea.parentNode).toBeNull();
    });

    test('reports failure when no copy mechanism works and still cleans up', async () => {
        const doc = fakeDocument({ throwOnExec: true });
        expect(legacyCopy('x', doc)).toBe(false);
        expect(doc.removed).toHaveLength(1);
        const noExec = fakeDocument({ execResult: false });
        expect(legacyCopy('x', noExec)).toBe(false);
        expect(await copyTextToClipboard('x', { navigator: null, document: null })).toBe(false);
        expect(await copyTextToClipboard('', {})).toBe(false);
    });
});

describe('shareOrCopyUrl', () => {
    test('uses navigator.share with title and url on touch devices', async () => {
        const shareCalls = [];
        const env = {
            touch: true,
            navigator: {
                share: options => { shareCalls.push(options); return Promise.resolve(); },
                clipboard: { writeText: () => { throw new Error('should not copy'); } }
            },
            document: fakeDocument()
        };
        expect(await shareOrCopyUrl('https://example.org/haritaankara/#v=1', env))
            .toBe(SHARE_RESULT.SHARED);
        expect(shareCalls).toEqual([{ title: 'Harita Ankara', url: 'https://example.org/haritaankara/#v=1' }]);
    });

    test('does not use navigator.share on desktop touch-less devices', async () => {
        let shared = false;
        const copied = [];
        const env = {
            touch: false,
            navigator: {
                share: () => { shared = true; return Promise.resolve(); },
                clipboard: { writeText: text => { copied.push(text); return Promise.resolve(); } }
            },
            document: fakeDocument()
        };
        expect(await shareOrCopyUrl('https://example.org/x#v=1', env)).toBe(SHARE_RESULT.COPIED);
        expect(shared).toBe(false);
        expect(copied).toEqual(['https://example.org/x#v=1']);
    });

    test('treats a cancelled share sheet as cancellation and falls back to copy on other errors', async () => {
        const abort = new Error('cancelled');
        abort.name = 'AbortError';
        const cancelled = await shareOrCopyUrl('https://example.org/x', {
            touch: true,
            navigator: { share: () => Promise.reject(abort) },
            document: fakeDocument()
        });
        expect(cancelled).toBe(SHARE_RESULT.CANCELLED);

        const fallback = await shareOrCopyUrl('https://example.org/x', {
            touch: true,
            navigator: {
                share: () => Promise.reject(new Error('not allowed')),
                clipboard: { writeText: () => Promise.resolve() }
            },
            document: fakeDocument()
        });
        expect(fallback).toBe(SHARE_RESULT.COPIED);

        const failed = await shareOrCopyUrl('https://example.org/x', {
            touch: false,
            navigator: null,
            document: null
        });
        expect(failed).toBe(SHARE_RESULT.FAILED);
        expect(await shareOrCopyUrl('', {})).toBe(SHARE_RESULT.FAILED);
    });
});
