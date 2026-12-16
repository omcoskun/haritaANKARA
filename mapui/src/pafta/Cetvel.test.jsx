import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import Cetvel, { samePicks } from './Cetvel';
import { createCetvel } from './cetvelCizimi';

vi.mock('./cetvelCizimi', () => ({ createCetvel: vi.fn() }));

let sahteApi;
let secenekler;

beforeEach(() => {
    vi.clearAllMocks();
    createCetvel.mockImplementation((root, options) => {
        secenekler = options;
        sahteApi = {
            index: options.index,
            set: vi.fn(function (i) {
                this.index = i;
            }),
            setPicks: vi.fn(),
            setAltta: vi.fn(),
            setValueText: vi.fn(),
            setLabel: vi.fn(),
            focus: vi.fn(),
            destroy: vi.fn()
        };
        return sahteApi;
    });
});

function kur(props = {}) {
    const tamProps = {
        stops: [1940, 1960, 1980, 2000, 2026],
        thisYear: 2026,
        index: 2,
        picks: [1, 3],
        valueText: '1980',
        onPreview: vi.fn(),
        onCommit: vi.fn(),
        onEngage: vi.fn(),
        ...props
    };
    const c = new Cetvel(tamProps);
    c.root.current = {};
    c.componentDidMount();
    return { c, api: sahteApi, options: secenekler };
}

function guncelle(c, nextProps) {
    const sonuc = c.shouldComponentUpdate(nextProps);
    c.props = nextProps;
    return sonuc;
}

function temizle(api) {
    api.set.mockClear();
    api.setPicks.mockClear();
    api.setValueText.mockClear();
}

describe('Cetvel markup', () => {
    it('cetvel, iz, svg ve range girdisini basar', () => {
        const html = renderToStaticMarkup(
            <Cetvel stops={[1940, 2026]} thisYear={2026} index={0} picks={[0]} valueText="1940" />
        );
        expect(html).toContain('<div class="cetvel"><div class="cetvel__iz"><svg class="cetvel__cizim" aria-hidden="true"');
        expect(html).toContain(
            '<input type="range" class="cetvel__girdi" aria-label="Zaman cetveli" aria-orientation="horizontal"'
        );
    });
});

describe('Cetvel yasam dongusu', () => {
    it('componentDidMount cetveli kurar ve secimleri hemen yazar', () => {
        const { c, api, options } = kur();
        expect(createCetvel).toHaveBeenCalledTimes(1);
        expect(createCetvel.mock.calls[0][0]).toBe(c.root.current);
        expect(options.stops).toEqual([1940, 1960, 1980, 2000, 2026]);
        expect(options.thisYear).toBe(2026);
        expect(options.index).toBe(2);
        expect(api.setPicks).toHaveBeenCalledWith(2, [1, 3]);
        expect(api.setValueText).toHaveBeenCalledWith('1980');
        expect(api.set).not.toHaveBeenCalled();
    });

    it('picks yokken [0] kullanir', () => {
        const { api } = kur({ picks: undefined });
        expect(api.setPicks).toHaveBeenCalledWith(2, [0]);
    });

    it('shouldComponentUpdate her zaman false doner', () => {
        const { c } = kur();
        expect(c.shouldComponentUpdate(c.props)).toBe(false);
        expect(c.shouldComponentUpdate({ ...c.props, index: 3 })).toBe(false);
        expect(c.shouldComponentUpdate({ ...c.props, picks: [2], valueText: 'x' })).toBe(false);
    });

    it('yeni indeks set, setPicks ve setValueText cagirir', () => {
        const { c, api } = kur();
        temizle(api);
        const next = { ...c.props, index: 3 };
        guncelle(c, next);
        expect(api.set).toHaveBeenCalledWith(3);
        expect(api.setPicks).toHaveBeenCalledWith(3, next.picks);
        expect(api.setValueText).toHaveBeenCalledWith('1980');
    });

    it('ayni indeks, esit picks ve ayni metinle hicbir sey cagirmaz', () => {
        const { c, api } = kur();
        temizle(api);
        guncelle(c, { ...c.props, picks: [1, 3] });
        expect(api.set).not.toHaveBeenCalled();
        expect(api.setPicks).not.toHaveBeenCalled();
        expect(api.setValueText).not.toHaveBeenCalled();
    });

    it('ayni indekste yeni picks setPicks cagirir ama set cagirmaz', () => {
        const { c, api } = kur();
        temizle(api);
        guncelle(c, { ...c.props, picks: [0, 2] });
        expect(api.setPicks).toHaveBeenCalledWith(2, [0, 2]);
        expect(api.set).not.toHaveBeenCalled();
    });

    it('yalniz yeni deger metni setValueText cagirir', () => {
        const { c, api } = kur();
        temizle(api);
        guncelle(c, { ...c.props, valueText: 'yeni deger' });
        expect(api.setValueText).toHaveBeenCalledWith('yeni deger');
        expect(api.set).not.toHaveBeenCalled();
        expect(api.setPicks).not.toHaveBeenCalled();
    });

    it('cetvel modulu zaten yeni indekse tasindiysa set cagirmaz', () => {
        const { c, api } = kur();
        temizle(api);
        api.index = 3;
        guncelle(c, { ...c.props, index: 3 });
        expect(api.set).not.toHaveBeenCalled();
        expect(api.setPicks).toHaveBeenCalledWith(3, c.props.picks);
    });

    it('createCetvel geri cagrilari guncel props uzerinden cagirir', () => {
        const { c, options } = kur();
        const onPreview = vi.fn();
        const onCommit = vi.fn();
        const onEngage = vi.fn();
        c.props = { ...c.props, onPreview, onCommit, onEngage };

        options.onPreview(3);
        expect(onPreview).toHaveBeenCalledWith(3);
        options.onCommit(3, { final: true });
        expect(onCommit).toHaveBeenCalledWith(3, { final: true });
        options.onEngage();
        expect(onEngage).toHaveBeenCalledTimes(1);
    });

    it('names the range after the side it changes, only when that changes', () => {
        const { c, api } = kur();
        expect(api.setLabel).not.toHaveBeenCalled();
        guncelle(c, { ...c.props, label: 'Zaman cetveli, sağ taraf' });
        expect(api.setLabel).toHaveBeenCalledWith('Zaman cetveli, sağ taraf');
        guncelle(c, { ...c.props });
        expect(api.setLabel).toHaveBeenCalledTimes(1);
        guncelle(c, { ...c.props, label: undefined });
        expect(api.setLabel).toHaveBeenLastCalledWith('Zaman cetveli');
    });

    it('hands the opening of the image picker to the page', () => {
        const { c, options } = kur();
        const onOpen = vi.fn();
        c.props = { ...c.props, onOpen };
        options.onOpen();
        expect(onOpen).toHaveBeenCalledTimes(1);
        c.props = { ...c.props, onOpen: undefined };
        expect(() => options.onOpen()).not.toThrow();
    });

    it('eksik geri cagrilar hata firlatmaz', () => {
        const { options } = kur({ onPreview: undefined, onCommit: undefined, onEngage: undefined });
        expect(() => options.onPreview(3)).not.toThrow();
        expect(() => options.onCommit(3, { final: true })).not.toThrow();
        expect(() => options.onEngage()).not.toThrow();
    });

    it('focus api.focus cagirir, unmount destroy eder ve sonrasi guvenlidir', () => {
        const { c, api } = kur();
        c.focus();
        expect(api.focus).toHaveBeenCalledTimes(1);

        c.componentWillUnmount();
        expect(api.destroy).toHaveBeenCalledTimes(1);

        expect(() => {
            c.focus();
            guncelle(c, { ...c.props, index: 4 });
        }).not.toThrow();

        c.componentWillUnmount();
        expect(api.destroy).toHaveBeenCalledTimes(1);
    });
});

describe('samePicks', () => {
    it('ayni referans, esit icerik ve bos durumlari dogru karsilastirir', () => {
        const dizi = [1, 2];
        expect(samePicks(dizi, dizi)).toBe(true);
        expect(samePicks([1, 2], [1, 2])).toBe(true);
        expect(samePicks([], [])).toBe(true);
        expect(samePicks(undefined, undefined)).toBe(true);
    });

    it('farkli uzunluk, icerik ve tanimsiz degerlerde false doner', () => {
        expect(samePicks([1, 2], [1, 2, 3])).toBe(false);
        expect(samePicks([1, 2], [1, 3])).toBe(false);
        expect(samePicks(undefined, [])).toBe(false);
        expect(samePicks([], undefined)).toBe(false);
    });
});

describe('Cetvel alttaki yillar', () => {
    it('yalniz degisince cizime aktarir', () => {
        const alttakiler = [{ index: 0, picks: [0] }];
        const { c, api } = kur({ alttakiler });
        expect(api.setAltta).toHaveBeenCalledTimes(1);
        expect(api.setAltta).toHaveBeenCalledWith(alttakiler);
        expect(guncelle(c, { ...c.props, alttakiler: [{ index: 0, picks: [0] }] })).toBe(false);
        expect(api.setAltta).toHaveBeenCalledTimes(1);
        guncelle(c, { ...c.props, alttakiler: [] });
        expect(api.setAltta).toHaveBeenLastCalledWith([]);
    });

    it('alttaki yil yoksa hic dokunmaz', () => {
        const { api } = kur();
        expect(api.setAltta).not.toHaveBeenCalled();
    });
});
