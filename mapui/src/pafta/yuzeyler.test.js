import { describe, it, expect, vi } from 'vitest';
import { SUANKI, YUZEYLER, odakHedefi, odaklan, disariBasildi, kapatilanAlan } from './yuzeyler';

describe('YUZEYLER', () => {
    it('maps every surface name to element ids', () => {
        expect(Object.keys(YUZEYLER)).toEqual(['menu', 'arama', 'secici', 'opak', 'bilgi', 'tumu', 'ekle', 'kaynak']);
        Object.values(YUZEYLER).forEach(ids => {
            expect(typeof ids.node).toBe('string');
            expect(typeof ids.trigger).toBe('string');
            expect(ids.node.length).toBeGreaterThan(0);
            expect(ids.trigger.length).toBeGreaterThan(0);
        });
    });

    it('uses the prototype ids', () => {
        expect(YUZEYLER.menu).toEqual({ node: 'menu', trigger: 'menu-dugme' });
        expect(YUZEYLER.arama).toEqual({ node: 'arama', trigger: 'ara-dugme' });
        expect(YUZEYLER.secici).toEqual({ node: 'secici', trigger: 'kunye-sec' });
        expect(YUZEYLER.opak).toEqual({ node: 'opak-kart', trigger: 'opak-dugme' });
        expect(YUZEYLER.bilgi).toEqual({ node: 'bilgi-kart', trigger: 'bilgi-dugme' });
        expect(YUZEYLER.tumu).toEqual({ node: 'tumu', trigger: 'menu-dugme' });
        expect(YUZEYLER.kaynak).toEqual({ node: 'kaynak', trigger: 'kaynak-dugme' });
    });
});

describe('odakHedefi', () => {
    it('returns null for kaynak without querying', () => {
        const node = { querySelector: vi.fn() };
        expect(odakHedefi('kaynak', node)).toBeNull();
        expect(node.querySelector).not.toHaveBeenCalled();
    });

    it('returns null when there is no node', () => {
        expect(odakHedefi('menu', null)).toBeNull();
        expect(odakHedefi('arama', null)).toBeNull();
        expect(odakHedefi('opak', undefined)).toBeNull();
    });

    it('queries an input for arama', () => {
        const input = { id: 'arama-girdi' };
        const node = { querySelector: vi.fn(sel => (sel === 'input' ? input : null)) };
        expect(odakHedefi('arama', node)).toBe(input);
        expect(node.querySelector).toHaveBeenCalledWith('input');
        expect(node.querySelector).toHaveBeenCalledTimes(1);
    });

    it('queries a range input for opak', () => {
        const range = { id: 'opak-girdi-2' };
        const node = { querySelector: vi.fn(sel => (sel === 'input[type="range"]' ? range : null)) };
        expect(odakHedefi('opak', node)).toBe(range);
        expect(node.querySelector).toHaveBeenCalledWith('input[type="range"]');
        expect(node.querySelector).toHaveBeenCalledTimes(1);
    });

    it('prefers the current item in other surfaces', () => {
        const current = { id: 'current' };
        const fallback = { id: 'fallback' };
        const map = { [SUANKI]: current, 'button, a, input': fallback };
        const node = { querySelector: vi.fn(sel => map[sel] || null) };
        expect(odakHedefi('menu', node)).toBe(current);
        expect(node.querySelector).toHaveBeenCalledWith(SUANKI);
        expect(node.querySelector).not.toHaveBeenCalledWith('button, a, input');
    });

    it('falls back to button, a, input when there is no current item', () => {
        const fallback = { id: 'fallback' };
        const map = { 'button, a, input': fallback };
        const node = { querySelector: vi.fn(sel => map[sel] || null) };
        expect(odakHedefi('tumu', node)).toBe(fallback);
        expect(node.querySelector.mock.calls.map(call => call[0])).toEqual([SUANKI, 'button, a, input']);
    });

    it('returns null when neither query finds anything', () => {
        const node = { querySelector: vi.fn(() => null) };
        expect(odakHedefi('bilgi', node)).toBeNull();
    });
});

describe('odaklan', () => {
    it('focuses a visible element without scrolling and returns true', () => {
        const element = { offsetParent: {}, focus: vi.fn() };
        expect(odaklan(element)).toBe(true);
        expect(element.focus).toHaveBeenCalledTimes(1);
        expect(element.focus).toHaveBeenCalledWith({ preventScroll: true });
    });

    it('does not focus an element whose offsetParent is null', () => {
        const element = { offsetParent: null, focus: vi.fn() };
        expect(odaklan(element)).toBe(false);
        expect(element.focus).not.toHaveBeenCalled();
    });

    it('returns false for a missing element', () => {
        expect(odaklan(null)).toBe(false);
        expect(odaklan(undefined)).toBe(false);
    });
});

describe('disariBasildi', () => {
    const target = { id: 'target' };

    it('returns false when no surface is open', () => {
        expect(disariBasildi(null, target, { node: null, trigger: null, band: null })).toBe(false);
        expect(disariBasildi(undefined, target, {})).toBe(false);
    });

    it('never closes tumu from a press', () => {
        expect(disariBasildi('tumu', target, { node: null, trigger: null, band: null })).toBe(false);
    });

    it('returns false for a press inside the surface node', () => {
        const inner = { id: 'inner' };
        const node = { contains: t => [target, inner].includes(t) };
        expect(disariBasildi('menu', target, { node, trigger: null, band: null })).toBe(false);
        expect(disariBasildi('menu', inner, { node, trigger: null, band: null })).toBe(false);
    });

    it('returns false for a press inside the trigger', () => {
        const trigger = { contains: t => t === target };
        expect(disariBasildi('menu', target, { node: null, trigger, band: null })).toBe(false);
    });

    it('returns true for a press outside node and trigger', () => {
        const node = { contains: () => false };
        const trigger = { contains: () => false };
        expect(disariBasildi('menu', target, { node, trigger, band: null })).toBe(true);
        expect(disariBasildi('kaynak', target, { node, trigger, band: null })).toBe(true);
    });

    it('handles missing node, trigger and band', () => {
        expect(disariBasildi('menu', target, { node: null, trigger: null, band: null })).toBe(true);
        expect(disariBasildi('kaynak', target, { node: null, trigger: null, band: null })).toBe(true);
        expect(disariBasildi('bilgi', target, {})).toBe(true);
    });

    it('keeps bilgi and secici open when the press is in the band', () => {
        const band = { contains: t => t === target };
        expect(disariBasildi('bilgi', target, { node: null, trigger: null, band })).toBe(false);
        expect(disariBasildi('secici', target, { node: null, trigger: null, band })).toBe(false);
    });

    it('ignores the band for opak and menu', () => {
        const band = { contains: t => t === target };
        expect(disariBasildi('opak', target, { node: null, trigger: null, band })).toBe(true);
        expect(disariBasildi('menu', target, { node: null, trigger: null, band })).toBe(true);
    });

    it('closes bilgi and secici for a press outside the band', () => {
        const band = { contains: () => false };
        expect(disariBasildi('bilgi', target, { node: null, trigger: null, band })).toBe(true);
        expect(disariBasildi('secici', target, { node: null, trigger: null, band })).toBe(true);
    });
});

describe('kapatilanAlan', () => {
    const stage = { left: 0, right: 1000, top: 0, bottom: 800, width: 1000, height: 800 };

    it('gives bottom only for a bottom sheet as wide as the stage', () => {
        const box = { left: 0, right: 1000, top: 500, bottom: 800, width: 1000, height: 300 };
        expect(kapatilanAlan('opak', stage, box, false)).toEqual({ top: 0, right: 0, bottom: 300, left: 0 });
        expect(kapatilanAlan('bilgi', stage, box, false)).toEqual({ top: 0, right: 0, bottom: 300, left: 0 });
    });

    it('gives right only for a card docked right', () => {
        const box = { left: 700, right: 1000, top: 100, bottom: 400, width: 300, height: 300 };
        expect(kapatilanAlan('bilgi', stage, box, false)).toEqual({ top: 0, right: 300, bottom: 0, left: 0 });
        expect(kapatilanAlan('opak', stage, box, false)).toEqual({ top: 0, right: 300, bottom: 0, left: 0 });
    });

    it('gives left only for a drawer docked left', () => {
        const box = { left: 0, right: 300, top: 0, bottom: 800, width: 300, height: 800 };
        expect(kapatilanAlan('tumu', stage, box, false)).toEqual({ top: 0, right: 0, bottom: 0, left: 300 });
    });

    it('gives zeros for menu and arama', () => {
        const box = { left: 0, right: 1000, top: 0, bottom: 400, width: 1000, height: 400 };
        expect(kapatilanAlan('menu', stage, box, false)).toEqual({ top: 0, right: 0, bottom: 0, left: 0 });
        expect(kapatilanAlan('arama', stage, box, false)).toEqual({ top: 0, right: 0, bottom: 0, left: 0 });
    });

    it('gives zeros for kaynak', () => {
        const box = { left: 0, right: 1000, top: 0, bottom: 400, width: 1000, height: 400 };
        expect(kapatilanAlan('kaynak', stage, box, false)).toEqual({ top: 0, right: 0, bottom: 0, left: 0 });
    });

    it('gives zeros for tumu on a phone even though it covers the map', () => {
        const box = { left: 0, right: 400, top: 0, bottom: 800, width: 400, height: 800 };
        expect(kapatilanAlan('tumu', stage, box, true)).toEqual({ top: 0, right: 0, bottom: 0, left: 0 });
    });

    it('gives zeros when the box is missing', () => {
        expect(kapatilanAlan('opak', stage, null, false)).toEqual({ top: 0, right: 0, bottom: 0, left: 0 });
        expect(kapatilanAlan('secici', stage, undefined, false)).toEqual({ top: 0, right: 0, bottom: 0, left: 0 });
        expect(kapatilanAlan('tumu', stage, null, false)).toEqual({ top: 0, right: 0, bottom: 0, left: 0 });
    });
});
