import { describe, it, expect, vi } from 'vitest';
import { titret, dokunmatik } from './titresim';

const pencere = ({ kaba = true, vibrate } = {}) => ({
    matchMedia: () => ({ matches: kaba }),
    navigator: vibrate ? { vibrate } : {},
    document: null
});

describe('titret', () => {
    it('ticks on a phone that can vibrate', () => {
        const vibrate = vi.fn(() => true);
        expect(titret(true, pencere({ vibrate }))).toBe(true);
        expect(vibrate).toHaveBeenCalledWith(8);
    });

    it('stays still with the setting off, on a computer, or with no window', () => {
        const vibrate = vi.fn(() => true);
        expect(titret(false, pencere({ vibrate }))).toBe(false);
        expect(titret(true, pencere({ kaba: false, vibrate }))).toBe(false);
        expect(titret(true, null)).toBe(false);
        expect(vibrate).not.toHaveBeenCalled();
    });

    it('on a phone with no vibrate (iPhone), toggles a hidden switch and reuses it', () => {
        const ogeler = [];
        const oge = tag => {
            const el = {
                tag, style: {}, attrs: {}, children: [], isConnected: false, click: vi.fn(),
                setAttribute(k, v) { this.attrs[k] = v; },
                appendChild(c) { this.children.push(c); c.isConnected = true; }
            };
            ogeler.push(el);
            return el;
        };
        const body = { appendChild: el => { el.isConnected = true; } };
        const win = { matchMedia: () => ({ matches: true }), navigator: {}, document: { body, createElement: oge } };
        expect(titret(true, win)).toBe(true);
        expect(titret(true, win)).toBe(true);
        const etiketler = ogeler.filter(el => el.tag === 'label');
        expect(etiketler.length).toBe(1);
        expect(etiketler[0].click).toHaveBeenCalledTimes(2);
        expect(etiketler[0].children[0].attrs.switch).toBe('');
        expect(etiketler[0].attrs['aria-hidden']).toBe('true');
    });

    it('knows a touch screen by its coarse pointer', () => {
        expect(dokunmatik(pencere())).toBe(true);
        expect(dokunmatik(pencere({ kaba: false }))).toBe(false);
        expect(dokunmatik(null)).toBe(false);
    });
});
