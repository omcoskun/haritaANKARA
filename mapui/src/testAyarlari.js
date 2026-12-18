// Runs before every test file (vite.config.js). AYARLAR.haritaBasinaDurak (r13) puts every map
// on a stop of its own; the suites written before it describe the ruler with a year's maps on
// one stop, so they run with that setting off. The site's setting is tested on its own in
// pafta/katalog.haritaBasina.test.js, which turns it back on.
import { vi } from 'vitest';

vi.mock('./pafta/ayarlar', async importOriginal => {
    const asil = await importOriginal();
    // yilKisaltma, ekYalniz: the ruler suites were written when narrow rows wrote ’36 and II; the whole-year
    // setting is tested in pafta/cetvelCizimi.test.js (kisaltmali).
    // cetvelYilSatiri (r18): they describe the row that names every stop; the row of years is
    // tested in pafta/cetvelYilSatiri.test.js and, drawn, in pafta/cetvelCizimi.test.js.
    // disaridaUyarisi (r19): the notice suites describe the off-screen notice; the site has it off.
    return {
        AYARLAR: Object.freeze({
            ...asil.AYARLAR, haritaBasinaDurak: false, yilKisaltma: true, ekYalniz: true, cetvelYilSatiri: false,
            disaridaUyarisi: true
        })
    };
});
