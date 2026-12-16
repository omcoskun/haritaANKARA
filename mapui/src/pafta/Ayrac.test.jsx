import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, it, expect, vi } from 'vitest';
import Ayrac, { sinirla, tusKonumu, darKenarlar, ustSira } from './Ayrac';

function kur(props = {}) {
    const tamProps = {
        acik: true,
        konum: 50,
        genislik: 1000,
        sol: '1940',
        onKonum: vi.fn(),
        onBitti: vi.fn(),
        ...props
    };
    const a = new Ayrac(tamProps);
    a.setState = next => {
        a.state = { ...a.state, ...next };
    };
    a.kok = {
        current: {
            parentElement: {
                getBoundingClientRect: () => ({ left: 100, width: 400 })
            }
        }
    };
    a.solEtiket = { current: { offsetWidth: 60 } };
    a.sagEtiket = { current: { offsetWidth: 60 } };
    a.tutamak = { current: { focus: vi.fn() } };
    return a;
}

function olay(ek = {}) {
    return {
        currentTarget: { setPointerCapture: vi.fn() },
        pointerId: 1,
        clientX: 0,
        preventDefault: vi.fn(),
        ...ek
    };
}

describe('sinirla', () => {
    it('konumu haritanın sınırları içinde tutar', () => {
        expect(sinirla(50, 1000)).toBe(50);
        expect(sinirla(0, 1000)).toBe(5);
        expect(sinirla(100, 1000)).toBe(95);
        expect(sinirla(0, 300)).toBe(10);
        expect(sinirla(3, 0)).toBe(5);
        expect(sinirla(3, null)).toBe(5);
        expect(sinirla(3, undefined)).toBe(5);
    });

    it('390 piksel telefonda Home/End uçları %5/%95 değil, kenardan 30 piksel içeridedir (tasarim.md: 5–95 %, kenara 30 px)', () => {
        expect(sinirla(tusKonumu('Home', false, 50), 390)).toBeCloseTo(100 * 30 / 390, 6);
        expect(sinirla(tusKonumu('End', false, 50), 390)).toBeCloseTo(100 - 100 * 30 / 390, 6);
        expect(sinirla(0, 600)).toBe(5);
    });

    it('haritanın değil, açık paftanın ucunda durur', () => {
        expect(sinirla(90, 1000, [20, 73.5])).toBe(73.5);
        expect(sinirla(3, 1000, [20, 73.5])).toBe(20);
        expect(sinirla(50, 1000, [20, 73.5])).toBe(50);
        expect(sinirla(100, 1000, [0, 100])).toBe(95);
    });

    it('pafta ekranın dışındaysa o taraftaki kenarda bekler', () => {
        expect(sinirla(50, 1000, [100, 100])).toBe(95);
        expect(sinirla(50, 1000, [0, 0])).toBe(5);
    });

    it('40 piksel genişlikte tam ortada kalır', () => {
        expect(sinirla(0, 40)).toBe(50);
        expect(sinirla(20, 40)).toBe(50);
        expect(sinirla(100, 40)).toBe(50);
    });
});

describe('tusKonumu', () => {
    it('ok tuşları ve Shift ile adım atar', () => {
        expect(tusKonumu('ArrowLeft', false, 50)).toBe(48);
        expect(tusKonumu('ArrowDown', false, 50)).toBe(48);
        expect(tusKonumu('ArrowRight', false, 50)).toBe(52);
        expect(tusKonumu('ArrowUp', false, 50)).toBe(52);
        expect(tusKonumu('ArrowLeft', true, 50)).toBe(40);
        expect(tusKonumu('ArrowDown', true, 50)).toBe(40);
        expect(tusKonumu('ArrowRight', true, 50)).toBe(60);
        expect(tusKonumu('ArrowUp', true, 50)).toBe(60);
    });

    it('Home ve End uç konumlara gider', () => {
        expect(tusKonumu('Home', false, 50)).toBe(5);
        expect(tusKonumu('End', false, 50)).toBe(95);
        expect(tusKonumu('Home', true, 50)).toBe(5);
        expect(tusKonumu('End', true, 50)).toBe(95);
    });

    it('diğer tuşlar için null döner', () => {
        expect(tusKonumu('a', false, 50)).toBeNull();
        expect(tusKonumu('a', true, 50)).toBeNull();
    });
});

describe('darKenarlar', () => {
    it('ortada iki etiket de sığar', () => {
        expect(darKenarlar(50, 1000, 60, 60)).toEqual({ sol: false, sag: false });
    });

    it('sol kenarda sol etiket dardır', () => {
        expect(darKenarlar(5, 1000, 60, 60)).toEqual({ sol: true, sag: false });
    });

    it('sağ kenarda sağ etiket dardır', () => {
        expect(darKenarlar(95, 1000, 60, 60)).toEqual({ sol: false, sag: true });
    });
});

describe('Ayrac markup', () => {
    it('kapalıyken gizlidir', () => {
        const html = renderToStaticMarkup(
            <Ayrac acik={false} konum={40} genislik={1000} sol="1940" onKonum={vi.fn()} onBitti={vi.fn()} />
        );
        expect(html).toContain('id="ayrac"');
        expect(html).toContain('hidden=""');
    });

    it('slider ve etiketleri doğru basar', () => {
        const html = renderToStaticMarkup(
            <Ayrac acik konum={40} genislik={1000} sol="1940" onKonum={vi.fn()} onBitti={vi.fn()} />
        );
        expect(html).not.toContain('id="ayrac" hidden=""');
        expect(html).toContain('role="slider"');
        expect(html).toContain('aria-valuenow="40"');
        expect(html).toContain('aria-valuetext="Geçmiş yüzde 40, bugün yüzde 60"');
        expect(html).toContain('1940');
        expect(html).toContain('Bugün');
        expect(html).toContain('#i-kiyas');
    });
});

describe('Ayrac sürükleme', () => {
    it('sürükleme olmadan gelen hareketi yok sayar', () => {
        const a = kur();
        a.onPointerMove({ clientX: 300 });
        expect(a.props.onKonum).not.toHaveBeenCalled();
    });

    it('aşağı, hareket ve yukarı akışını yürütür', () => {
        const a = kur();
        const down = olay({ pointerId: 7 });
        a.onPointerDown(down);
        expect(a.state.suruklenirken).toBe(true);
        expect(a.surukleniyor).toBe(true);
        expect(down.currentTarget.setPointerCapture).toHaveBeenCalledWith(7);
        expect(down.preventDefault).toHaveBeenCalledTimes(1);
        expect(a.tutamak.current.focus).toHaveBeenCalledWith({ preventScroll: true });

        a.onPointerMove({ clientX: 300 });
        expect(a.props.onKonum).toHaveBeenCalledWith(50);

        a.onPointerUp();
        expect(a.state.suruklenirken).toBe(false);
        expect(a.props.onBitti).toHaveBeenCalledTimes(1);

        a.onPointerUp();
        expect(a.props.onBitti).toHaveBeenCalledTimes(1);
    });

    it('setPointerCapture hata verse de sürüklemeye devam eder', () => {
        const a = kur();
        const down = olay({
            currentTarget: {
                setPointerCapture: vi.fn(() => {
                    throw new Error('synthetic');
                })
            }
        });
        expect(() => a.onPointerDown(down)).not.toThrow();
        expect(a.surukleniyor).toBe(true);
        expect(down.preventDefault).toHaveBeenCalledTimes(1);
        expect(a.tutamak.current.focus).toHaveBeenCalledWith({ preventScroll: true });

        a.onPointerMove({ clientX: 300 });
        expect(a.props.onKonum).toHaveBeenCalledWith(50);
    });
});

describe('Ayrac ve paftanın uçları', () => {
    it('sürükleme ve klavye paftanın ucunu geçmez', () => {
        const a = kur({ aralik: [20, 60], konum: 59 });
        a.onPointerDown(olay());
        a.onPointerMove({ clientX: 480 });
        expect(a.props.onKonum).toHaveBeenLastCalledWith(60);
        a.onKeyDown({ key: 'End', preventDefault: vi.fn() });
        expect(a.props.onKonum).toHaveBeenLastCalledWith(60);
        a.onKeyDown({ key: 'Home', preventDefault: vi.fn() });
        expect(a.props.onKonum).toHaveBeenLastCalledWith(20);
    });

    it('uçları ekran okuyucuya söyler', () => {
        const html = renderToStaticMarkup(<Ayrac acik konum={40} genislik={1000} aralik={[20, 60]} sol="1940" onKonum={vi.fn()} onBitti={vi.fn()} />);
        expect(html).toContain('aria-valuemin="20"');
        expect(html).toContain('aria-valuemax="60"');
    });
});

describe('Ayrac klavye', () => {
    it('ArrowRight konumu artırır ve bitirir', () => {
        const a = kur();
        const event = { key: 'ArrowRight', shiftKey: false, preventDefault: vi.fn() };
        a.onKeyDown(event);
        expect(a.props.onKonum).toHaveBeenCalledWith(52);
        expect(event.preventDefault).toHaveBeenCalledTimes(1);
        expect(a.props.onBitti).toHaveBeenCalledTimes(1);
    });

    it('ilgisiz tuşta hiçbir şey yapmaz', () => {
        const a = kur();
        const event = { key: 'a', shiftKey: false, preventDefault: vi.fn() };
        a.onKeyDown(event);
        expect(a.props.onKonum).not.toHaveBeenCalled();
        expect(a.props.onBitti).not.toHaveBeenCalled();
        expect(event.preventDefault).not.toHaveBeenCalled();
    });
});

describe('Ayrac kenar ölçümü', () => {
    it('etiketlerin genişliği gerçek düğümlerden okunur', () => {
        const a = new Ayrac({ acik: true, konum: 50, genislik: 1000, sol: '1940' });
        const refs = [];
        const topla = dugum => React.Children.toArray(dugum.props.children).forEach(cocuk => {
            if (!React.isValidElement(cocuk)) return;
            refs.push(cocuk.ref);
            topla(cocuk);
        });
        topla(a.render());
        expect(refs).toContain(a.solEtiket);
        expect(refs).toContain(a.sagEtiket);
        expect(refs).toContain(a.tutamak);
    });

    it('componentDidUpdate durumu bir kez günceller ve değişmeyince setState çağırmaz', () => {
        const a = kur({ konum: 5 });
        const setState = vi.fn(next => {
            a.state = { ...a.state, ...next };
        });
        a.setState = setState;

        a.componentDidUpdate();
        expect(setState).toHaveBeenCalledTimes(1);
        // [R3] A label that does not fit beside the knob no longer hides: both go above it.
        expect(a.state).toMatchObject({ ustte: true, solDar: false, sagDar: false });

        a.componentDidUpdate();
        expect(setState).toHaveBeenCalledTimes(1);
    });
});

describe('[R2] the divider and an open card keep out of each other\'s way (8.6)', () => {

    it('a tag that an open surface would cut into steps aside', () => {
        // Stage 1000 x 600: tags sit at 34 % of the height (top 191, 26 px tall).
        const ortu = { left: 520, right: 800, top: 150, bottom: 400 };
        expect(darKenarlar(50, 1000, 40, 40, ortu, 600)).toEqual({ sol: false, sag: true });
        expect(darKenarlar(50, 1000, 40, 40, { ...ortu, top: 300 }, 600)).toEqual({ sol: false, sag: false });
        expect(darKenarlar(50, 1000, 40, 40, null, 600)).toEqual({ sol: false, sag: false });
    });
});

describe('the labels choose the side the ruler changes', () => {
    const bilgi = (taraf, bugun = false) => ({
        sol: { kisa: '1924 · Türkçe', etiket: `Sol taraf, 1924, Ankara Şehir Haritası. ${taraf === 'sol' ? 'Cetvel bu tarafı değiştiriyor.' : 'Bu tarafı değiştir.'}` },
        sag: { kisa: bugun ? 'Bugün' : '1924 · Osmanlıca', etiket: 'Sağ taraf, …', bugun },
        taraf,
        degerMetni: d => `Sol 1924 Türkçe yüzde ${d}, sağ 1924 Osmanlıca yüzde ${100 - d}`
    });

    it('renders two pressed-state buttons in a named group, the active one ticked', () => {
        const html = renderToStaticMarkup(<Ayrac acik konum={50} genislik={1000} bilgi={bilgi('sol')} onKonum={vi.fn()} onBitti={vi.fn()} />);
        expect(html).toContain('role="group" aria-label="Cetvelle değiştirilecek taraf"');
        expect(html).toMatch(/<button type="button" class="ayrac__etiket ayrac__etiket--sol ayrac__etiket--etkin" id="ayrac-sol" aria-pressed="true" aria-label="Sol taraf, 1924, Ankara Şehir Haritası. Cetvel bu tarafı değiştiriyor."/);
        expect(html).toContain('id="ayrac-sag" aria-pressed="false"');
        expect(html).toContain('#i-tik');
        expect(html).toContain('1924 · Türkçe');
        expect(html).toContain('1924 · Osmanlıca');
        expect(html).toContain('aria-valuetext="Sol 1924 Türkçe yüzde 50, sağ 1924 Osmanlıca yüzde 50"');
    });

    it('a press on the other label hands it the ruler and says so', () => {
        const onTaraf = vi.fn();
        const a = kur({ bilgi: bilgi('sol'), onTaraf });
        a.sagaBasildi();
        expect(onTaraf).toHaveBeenCalledWith('sag');
        expect(a.state.duyuru).toBe('Sağ taraf seçildi. Yıl seçin.');
    });

    it('a second press on an old right side offers "Bugün’e dön"; a right side of today does not', () => {
        const onBugunAc = vi.fn();
        const onTaraf = vi.fn();
        kur({ bilgi: bilgi('sag'), onBugunAc, onTaraf }).sagaBasildi();
        expect(onBugunAc).toHaveBeenCalledTimes(1);
        expect(onTaraf).not.toHaveBeenCalled();
        kur({ bilgi: bilgi('sag', true), onBugunAc, onTaraf }).sagaBasildi();
        expect(onBugunAc).toHaveBeenCalledTimes(1);
        kur({ bilgi: bilgi('sol'), onBugunAc, onTaraf }).solaBasildi();
        expect(onTaraf).not.toHaveBeenCalled();
    });

    it('shows the action only when it is asked for', () => {
        const kapali = renderToStaticMarkup(<Ayrac acik konum={50} genislik={1000} bilgi={bilgi('sag')} onKonum={vi.fn()} onBitti={vi.fn()} />);
        expect(kapali).toMatch(/id="ayrac-bugun" hidden=""/);
        const acik = renderToStaticMarkup(<Ayrac acik bugunAcik konum={50} genislik={1000} bilgi={bilgi('sag')} onKonum={vi.fn()} onBitti={vi.fn()} />);
        expect(acik).not.toMatch(/id="ayrac-bugun" hidden=""/);
        expect(acik).toContain('aria-label="Sağ tarafı bugüne döndür"');
        expect(acik).toContain('Bugün’e dön');
        expect(acik).toContain('aria-expanded="true" aria-controls="ayrac-bugun"');
    });
});

describe('[R3] labels that do not fit beside the knob go above it together (C.8)', () => {
    it('stays beside the knob while both labels fit', () => {
        expect(ustSira(50, 1000, 120, 140)).toEqual({ ustte: false, alta: false, kaydir: 0, gizli: false });
    });

    it('a 360 px phone with two long labels: one row above the knob, centred on the line', () => {
        // 150 + 8 + 150 = 308 px, centred at 180: from 26 to 334, inside 8..352.
        expect(ustSira(50, 360, 150, 150, null, 600)).toEqual({ ustte: true, alta: false, kaydir: 0, gizli: false });
    });

    it('near an edge the row is pushed back 8 px inside the stage', () => {
        // Knob at 36 px: the row would start at -118, it moves to 8.
        const sira = ustSira(10, 360, 150, 150, null, 600);
        expect(sira.ustte).toBe(true);
        expect(sira.kaydir).toBe(126);
        // Knob at 324 px: the row would end at 478, it ends at 352.
        expect(ustSira(90, 360, 150, 150, null, 600).kaydir).toBe(-126);
    });

    it('goes under the knob when the top controls are in the way, hides when both places are taken', () => {
        // 844 x 319 (a phone held sideways): above, the row's press area is 34..78, under the
        // share button (16..62); below the knob it is 138..182.
        const paylas = { left: 782, right: 828, top: 16, bottom: 62 };
        const sira = ustSira(95, 844, 101, 139, null, 319, [paylas]);
        expect(sira).toMatchObject({ ustte: true, alta: true, gizli: false });
        const kart = { left: 400, right: 844, top: 150, bottom: 311 };
        expect(ustSira(95, 844, 101, 139, kart, 319, [paylas])).toMatchObject({ ustte: true, gizli: true });
        expect(ustSira(95, 844, 101, 139, null, 319, [])).toMatchObject({ ustte: true, alta: false, gizli: false });
    });

    it('hides only when an open surface cuts into the row above and below', () => {
        // Row press area: 600 * 0.34 - 74 = 130 .. 174 above, 234 .. 278 below.
        expect(ustSira(50, 360, 150, 150, { left: 0, right: 360, top: 160, bottom: 600 }, 600).gizli).toBe(true);
        expect(ustSira(50, 360, 150, 150, { left: 0, right: 360, top: 160, bottom: 200 }, 600)).toMatchObject({ alta: true, gizli: false });
        expect(ustSira(50, 360, 150, 150, { left: 0, right: 360, top: 300, bottom: 600 }, 600).gizli).toBe(false);
    });

    it('marks the divider and passes the shift to the group', () => {
        const ayrac = new Ayrac({ acik: true, konum: 50, genislik: 360, onKonum() {}, onBitti() {} });
        ayrac.state = { ...ayrac.state, ustte: true, kaydir: 12 };
        const html = renderToStaticMarkup(ayrac.render());
        expect(html).toContain('ayrac ayrac--etiketler-ustte"');
        expect(html).toContain('--kaydir:12px');
        ayrac.state = { ...ayrac.state, alta: true };
        expect(renderToStaticMarkup(ayrac.render())).toContain('ayrac ayrac--etiketler-ustte ayrac--etiketler-altta"');
    });
});
