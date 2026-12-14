import { afterEach, describe, expect, test, vi } from 'vitest';
import ShareButton from './ShareButton';

function createButton(props) {
    const button = new ShareButton(props);
    button.setState = patch => {
        const next = typeof patch === 'function' ? patch(button.state) : patch;
        if (next) Object.assign(button.state, next);
    };
    return button;
}

afterEach(() => {
    vi.unstubAllGlobals();
});

describe('ShareButton', () => {
    test('copies the link and reports the success toast through the map toast', async () => {
        const copied = [];
        vi.stubGlobal('navigator', {
            maxTouchPoints: 0,
            clipboard: { writeText: text => { copied.push(text); return Promise.resolve(); } }
        });
        vi.stubGlobal('window', { matchMedia: () => ({ matches: false }) });
        const toasts = [];
        const button = createButton({
            getShareUrl: () => 'https://saricicekibrahim.github.io/haritaankara/#v=1&m=15/39.9/32.8',
            showToast: message => toasts.push(message)
        });
        await button.handleClick();
        expect(copied).toEqual(['https://saricicekibrahim.github.io/haritaankara/#v=1&m=15/39.9/32.8']);
        expect(toasts).toEqual(['Bağlantı kopyalandı']);
        expect(button.state.busy).toBe(false);
    });

    test('uses the system share sheet on touch devices without a copy toast', async () => {
        const shared = [];
        vi.stubGlobal('navigator', {
            maxTouchPoints: 5,
            share: options => { shared.push(options); return Promise.resolve(); },
            clipboard: { writeText: () => Promise.reject(new Error('should not copy')) }
        });
        const toasts = [];
        const button = createButton({
            url: 'https://saricicekibrahim.github.io/haritaankara/#v=1',
            showToast: message => toasts.push(message)
        });
        await button.handleClick();
        expect(shared).toEqual([{ title: 'Harita Ankara', url: 'https://saricicekibrahim.github.io/haritaankara/#v=1' }]);
        expect(toasts).toEqual([]);
    });

    test('reports the error toast when neither sharing nor copying works', async () => {
        vi.stubGlobal('navigator', { maxTouchPoints: 0 });
        vi.stubGlobal('window', {});
        vi.stubGlobal('document', null);
        const toasts = [];
        const button = createButton({
            url: 'https://saricicekibrahim.github.io/haritaankara/#v=1',
            showToast: message => toasts.push(message)
        });
        await button.handleClick();
        expect(toasts).toEqual(['Bağlantı kopyalanamadı']);
    });
});
