import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, it, expect, vi } from 'vitest';
import Arama from './Arama';

afterEach(() => {
    vi.unstubAllGlobals();
});

function makeProps(extra) {
    return {
        acik: true,
        durum: 'hazir',
        ara: vi.fn(() => []),
        baglam: vi.fn(() => 'Çankaya'),
        onSec: vi.fn(),
        onKapat: vi.fn(),
        ...extra
    };
}

function makeInstance(extra, state) {
    const props = makeProps(extra);
    const a = new Arama(props);
    a.state = { sorgu: '', secili: null, ...state };
    a.setState = next => {
        const patch = typeof next === 'function' ? next(a.state) : next;
        a.state = { ...a.state, ...patch };
    };
    return a;
}

function press(a, key) {
    const event = { preventDefault: vi.fn(), key };
    a.tusaBas(event);
    return event;
}

function submit(a) {
    const event = { preventDefault: vi.fn() };
    a.gonder(event);
    return event;
}

function highlighted(html) {
    const tag = (html.match(/<li[^>]*aria-selected="true"[^>]*>/) || [])[0];
    if (!tag) return -1;
    return Number(tag.match(/id="sonuc-(\d+)"/)[1]);
}

const place = (name, osm, center = [32.85, 39.93], type = 'Mahalle') => ({
    name,
    osm,
    center,
    type
});

describe('Arama', () => {
    it('renders closed with hidden and open without it, with empty list markup', () => {
        const closed = new Arama(makeProps({ acik: false }));
        const closedHtml = renderToStaticMarkup(closed.render());
        expect(closedHtml).toMatch(/<form[^>]*hidden=""/);

        const open = new Arama(makeProps({ acik: true }));
        const openHtml = renderToStaticMarkup(open.render());
        expect(openHtml).not.toContain('hidden=""');

        expect(openHtml).toContain('placeholder="Mahalle, semt, cadde…"');
        expect(openHtml).toContain('aria-label="Yer ara"');
        expect(openHtml).toContain('aria-label="Aramayı kapat"');
        expect(openHtml).toContain('role="listbox"');
        expect(openHtml).toContain('aria-label="Arama sonuçları"');
        expect(openHtml).toContain('role="search"');
        expect(openHtml).toContain('<ul class="arama__sonuc" id="arama-sonuc" role="listbox" aria-label="Arama sonuçları"></ul>');
    });

    it('exposes combobox semantics and a valid active descendant', () => {
        const places = [place('Kızılay', '1'), place('Kızılcahamam', '2')];
        const a = makeInstance({ ara: vi.fn(() => places) }, { sorgu: 'kız', secili: places[1] });
        const html = renderToStaticMarkup(a.render());
        const input = html.match(/<input[^>]*id="arama-girdi"[^>]*>/)[0];
        expect(input).toContain('role="combobox"');
        expect(input).toContain('aria-autocomplete="list"');
        expect(input).toContain('aria-controls="arama-sonuc"');
        expect(input).toContain('aria-expanded="true"');
        expect(input).toContain('aria-activedescendant="sonuc-1"');
        const activeId = input.match(/aria-activedescendant="([^"]+)"/)[1];
        expect(html).toContain(`id="${activeId}"`);
    });

    it('shows the list error note', () => {
        const a = new Arama(makeProps({ durum: 'hata' }));
        const html = renderToStaticMarkup(a.render());
        expect(html).toContain('Yer listesi yüklenemedi.');
    });

    it('shows the loading note while the list is not ready and does not search', () => {
        const ara = vi.fn(() => [{ name: 'Kızılay' }]);
        const a = makeInstance({ durum: 'yukleniyor', ara }, { sorgu: 'kız', secili: null });
        const html = renderToStaticMarkup(a.render());
        expect(html).toContain('Yükleniyor…');
        expect(ara).not.toHaveBeenCalled();
    });

    it('shows the no-results note when ready and empty', () => {
        const a = makeInstance({ durum: 'hazir', ara: vi.fn(() => []) }, { sorgu: 'kız', secili: null });
        const html = renderToStaticMarkup(a.render());
        expect(html).toContain('Sonuç bulunamadı.');
    });

    it('says what the streets are doing only when nothing is found yet', () => {
        const html = (sokaklar, found) => renderToStaticMarkup(
            makeInstance({ sokaklar, ara: vi.fn(() => found) }, { sorgu: 'kar', secili: null }).render()
        );
        expect(html('yukleniyor', [])).toContain('>Sokaklar aranıyor…<');
        expect(html('hata', [])).toContain('>Sonuç bulunamadı. Sokak listesi yüklenemedi.<');
        expect(html('hazir', [])).toContain('>Sonuç bulunamadı.<');
        expect(html('yukleniyor', [{ name: 'Karşıyaka' }])).not.toContain('aranıyor');
    });

    it('renders results with context and expanded state', () => {
        const places = [{ name: 'Kızılay' }, { name: 'Kızılcahamam' }];
        const ara = vi.fn(() => places);
        const baglam = vi.fn(() => 'Çankaya');
        const a = makeInstance({ ara, baglam }, { sorgu: 'kız', secili: null });
        const html = renderToStaticMarkup(a.render());
        expect((html.match(/role="option"/g) || []).length).toBe(2);
        expect(html).toContain('id="sonuc-0"');
        expect(html).toContain('id="sonuc-1"');
        expect(html).toContain('>Kızılay<');
        expect(html).toContain('>Kızılcahamam<');
        expect(html).toContain('>Çankaya<');
        expect(html).toContain('aria-expanded="true"');
        expect(ara).toHaveBeenCalledWith('kız');
    });

    it('marks the highlighted result and sets aria-activedescendant', () => {
        const places = [{ name: 'Kızılay' }, { name: 'Kızılcahamam' }];
        const a = makeInstance({ ara: vi.fn(() => places) }, { sorgu: 'kız', secili: places[1] });
        const html = renderToStaticMarkup(a.render());
        expect(html).toMatch(/<li role="option" id="sonuc-0"[^>]*aria-selected="false"/);
        expect(html).toMatch(/<li role="option" id="sonuc-1"[^>]*aria-selected="true"/);
        expect(html).toContain('aria-activedescendant="sonuc-1"');
    });

    it('starts unselected and selects the last result on the first ArrowUp and the first on ArrowDown', () => {
        const places = [place('A', '1'), place('B', '2'), place('C', '3')];
        const up = makeInstance({ ara: vi.fn(() => places) }, { sorgu: 'a' });
        const upEvent = press(up, 'ArrowUp');
        expect(upEvent.preventDefault).toHaveBeenCalled();
        expect(highlighted(renderToStaticMarkup(up.render()))).toBe(2);

        const down = makeInstance({ ara: vi.fn(() => places) }, { sorgu: 'a' });
        const downEvent = press(down, 'ArrowDown');
        expect(downEvent.preventDefault).toHaveBeenCalled();
        expect(highlighted(renderToStaticMarkup(down.render()))).toBe(0);
    });

    it('wraps the highlight in both directions, with one result and with none', () => {
        const places = [place('A', '1'), place('B', '2'), place('C', '3')];
        const a = makeInstance({ ara: vi.fn(() => places) }, { sorgu: 'a' });
        for (const expected of [0, 1, 2, 0]) {
            press(a, 'ArrowDown');
            expect(highlighted(renderToStaticMarkup(a.render()))).toBe(expected);
        }
        for (const expected of [2, 1, 0, 2]) {
            press(a, 'ArrowUp');
            expect(highlighted(renderToStaticMarkup(a.render()))).toBe(expected);
        }

        const single = makeInstance({ ara: vi.fn(() => [places[0]]) }, { sorgu: 'a' });
        press(single, 'ArrowUp');
        expect(highlighted(renderToStaticMarkup(single.render()))).toBe(0);
        press(single, 'ArrowDown');
        expect(highlighted(renderToStaticMarkup(single.render()))).toBe(0);

        const none = makeInstance({ ara: vi.fn(() => []) }, { sorgu: 'a' });
        for (const key of ['ArrowDown', 'ArrowUp']) {
            const event = press(none, key);
            expect(event.preventDefault).not.toHaveBeenCalled();
            expect(none.state.secili).toBe(null);
            expect(highlighted(renderToStaticMarkup(none.render()))).toBe(-1);
        }
    });

    it('scrolls the active option into view when keyboard navigation changes it', () => {
        const places = [place('A', '1'), place('B', '2'), place('C', '3')];
        const a = makeInstance({ ara: vi.fn(() => places) }, { sorgu: 'a' });
        const options = {};
        places.forEach((_, index) => {
            options[`sonuc-${index}`] = { scrollIntoView: vi.fn() };
        });
        vi.stubGlobal('document', { getElementById: id => options[id] || null });

        press(a, 'ArrowDown');
        a.componentDidUpdate(a.props);
        expect(options['sonuc-0'].scrollIntoView).toHaveBeenCalledWith({ block: 'nearest' });

        press(a, 'ArrowDown');
        a.componentDidUpdate(a.props);
        expect(options['sonuc-1'].scrollIntoView).toHaveBeenCalledWith({ block: 'nearest' });
        expect(options['sonuc-0'].scrollIntoView).toHaveBeenCalledTimes(1);
    });

    it('keeps the selected result when late streets shift its index', () => {
        const a = place('A', '1');
        const b = place('B', '2');
        const c = place('C', '3');
        const d = place('D', '4');
        const street = place('A Cadde', '5', [32.9, 40], 'Cadde');
        let results = [a, b, c, d];
        const onSec = vi.fn();
        const comp = makeInstance(
            { ara: vi.fn(() => results), onSec, sokaklar: 'yukleniyor' },
            { sorgu: 'bahçelievler' }
        );
        press(comp, 'ArrowUp');
        expect(highlighted(renderToStaticMarkup(comp.render()))).toBe(3);
        const prevProps = { ...comp.props };

        results = [a, b, c, street, d];
        comp.props.sokaklar = 'hazir';
        comp.componentDidUpdate(prevProps);
        expect(highlighted(renderToStaticMarkup(comp.render()))).toBe(4);
        submit(comp);
        expect(onSec).toHaveBeenCalledWith(d);
    });

    it('scrolls the active option again when late results move it', () => {
        const a = place('A', '1');
        const b = place('B', '2');
        const d = place('D', '4');
        const street = place('S', '5');
        let results = [a, b, d];
        const comp = makeInstance({ ara: vi.fn(() => results) }, { sorgu: 'b' });
        const options = {};
        [0, 1, 2, 3].forEach(index => {
            options[`sonuc-${index}`] = { scrollIntoView: vi.fn() };
        });
        vi.stubGlobal('document', { getElementById: id => options[id] || null });
        press(comp, 'ArrowUp');
        comp.componentDidUpdate(comp.props);
        expect(options['sonuc-2'].scrollIntoView).toHaveBeenCalledWith({ block: 'nearest' });

        const prevProps = { ...comp.props };
        results = [a, b, street, d];
        comp.componentDidUpdate(prevProps);
        expect(options['sonuc-3'].scrollIntoView).toHaveBeenCalledWith({ block: 'nearest' });
    });

    it('tells two places with the same name apart by their OSM id', () => {
        const first = place('Bahçelievler', '10', [32.85, 39.92]);
        const second = place('Bahçelievler', '20', [32.95, 40.05], 'Cadde');
        let results = [second, first];
        const onSec = vi.fn();
        const comp = makeInstance({ ara: vi.fn(() => results), onSec }, { sorgu: 'bahçelievler' });
        press(comp, 'ArrowDown');
        expect(highlighted(renderToStaticMarkup(comp.render()))).toBe(0);

        results = [first, second];
        comp.componentDidUpdate(comp.props);
        expect(highlighted(renderToStaticMarkup(comp.render()))).toBe(1);
        submit(comp);
        expect(onSec).toHaveBeenCalledWith(second);
    });

    it('falls back to the name, type and centre when fixtures have no OSM id', () => {
        const first = { name: 'Kızılay', type: 'Semt', center: [32.85, 39.92] };
        const second = { name: 'Kızılay', type: 'Semt', center: [32.86, 39.93] };
        let results = [first, second];
        const onSec = vi.fn();
        const comp = makeInstance({ ara: vi.fn(() => results), onSec }, { sorgu: 'kızılay' });
        press(comp, 'ArrowDown');
        press(comp, 'ArrowDown');
        expect(highlighted(renderToStaticMarkup(comp.render()))).toBe(1);

        const secondCopy = { ...second, center: [32.86, 39.93] };
        results = [secondCopy, { ...first, center: [32.85, 39.92] }];
        comp.componentDidUpdate(comp.props);
        expect(highlighted(renderToStaticMarkup(comp.render()))).toBe(0);
        submit(comp);
        expect(onSec).toHaveBeenCalledWith(secondCopy);
    });

    it('clears the highlight and active descendant when the selected record disappears', () => {
        const places = [place('A', '1'), place('B', '2'), place('C', '3')];
        const comp = makeInstance({ ara: vi.fn(() => places) }, { sorgu: 'a' });
        press(comp, 'ArrowDown');
        press(comp, 'ArrowDown');
        expect(highlighted(renderToStaticMarkup(comp.render()))).toBe(1);
        const prevProps = { ...comp.props };

        const remaining = [places[0], places[2]];
        comp.props.ara = vi.fn(() => remaining);
        const html = renderToStaticMarkup(comp.render());
        expect(highlighted(html)).toBe(-1);
        expect(html).not.toContain('aria-activedescendant');
        comp.componentDidUpdate(prevProps);
        expect(comp.state.secili).toBe(null);
    });

    it('does not submit when there are no results', () => {
        const onSec = vi.fn();
        const a = makeInstance({ ara: vi.fn(() => []), onSec }, { sorgu: 'kız' });
        const event = submit(a);
        expect(event.preventDefault).toHaveBeenCalled();
        expect(onSec).not.toHaveBeenCalled();
    });

    it('submits the highlighted or first result', () => {
        const places = [place('Kızılay', '1'), place('Kızılcahamam', '2')];
        const onSec = vi.fn();
        const a = makeInstance({ ara: vi.fn(() => places), onSec }, { sorgu: 'kız' });

        const first = submit(a);
        expect(first.preventDefault).toHaveBeenCalled();
        expect(onSec).toHaveBeenCalledWith(places[0]);

        onSec.mockClear();
        press(a, 'ArrowDown');
        press(a, 'ArrowDown');
        const second = submit(a);
        expect(second.preventDefault).toHaveBeenCalled();
        expect(onSec).toHaveBeenCalledWith(places[1]);
    });

    it('resets state when closing', () => {
        const a = makeInstance({ acik: false }, { sorgu: 'kız', secili: { name: 'Kızılay' } });
        a.componentDidUpdate({ acik: true });
        expect(a.state).toEqual({ sorgu: '', secili: null });
    });

    it('updates query and clears the selection on input change', () => {
        const a = makeInstance({}, { sorgu: '', secili: { name: 'Kızılay' } });
        a.degisti({ target: { value: 'kız' } });
        expect(a.state).toEqual({ sorgu: 'kız', secili: null });
    });
});
