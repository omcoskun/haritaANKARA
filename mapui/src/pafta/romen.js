// r15: the second, third … map of a year is counted in Roman numerals: 1928, 1928 II, 1928 III.
// This is the one place that says how such a stop is written and read out. Only what the
// visitor reads changes: a stop's key and its share link stay 1928-3 (katalog.js, baglanti.js).

const BASAMAKLAR = [
    [1000, 'M'], [900, 'CM'], [500, 'D'], [400, 'CD'], [100, 'C'], [90, 'XC'],
    [50, 'L'], [40, 'XL'], [10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I']
];

// 3 -> "III". What is no whole number from 1 to 3999 is written as it came.
export function romen(n) {
    let kalan = Number(n);
    if (!Number.isInteger(kalan) || kalan < 1 || kalan > 3999) return String(n);
    let yazi = '';
    BASAMAKLAR.forEach(([deger, harfler]) => {
        while (kalan >= deger) {
            yazi += harfler;
            kalan -= deger;
        }
    });
    return yazi;
}

// How the numeral is set beside its year: Jost's own capitals as small capitals. It is smaller
// than the year (`oran`, about the height of a small capital), a weight heavier so that its
// strokes are as thick as the year's (`agirlik` beside a year at 400, `koyu` beside one in ink),
// its letters a little apart (`aralik`), and it stands a thin space after the year (`ara`:
// about a sixth of the year's size). aralik and ara are in em of the numeral itself.
// pafta.css keeps the same numbers as --romen-* (romen.test.jsx holds the two together); the
// ruler needs them here to measure its row (cetvelCizimi.js).
export const ROMEN = Object.freeze({ oran: 0.72, aralik: 0.08, ara: 0.24, agirlik: 500, koyu: 700 });

// The numeral of a stop: "III" for a year's third map, '' for its first and for every stop
// that is not counted (a year with one map, Tarihsiz, Bugün).
export const ekYazisi = stop => (stop && stop.sira > 1 ? romen(stop.sira) : '');

// The name of a year's map as it is printed: the first keeps the year alone, "1928"; the next
// ones carry their numeral after a space, without a hyphen, "1928 III" (as in "Mehmed II").
export const siraliAd = (yil, sira) => (sira > 1 ? `${yil} ${romen(sira)}` : String(yil));

// A stop's name in its two parts, for where the numeral is set in its own hand:
// ["1928", "III"], ["~1930", "II"], ["1940", ""], ["Bugün", ""].
export function adParcalari(stop) {
    const ad = String(stop.label);
    const ek = ekYazisi(stop);
    return ek && ad.endsWith(` ${ek}`) ? [ad.slice(0, -ek.length - 1), ek] : [ad, ''];
}

// A stop's name as it is read out: "1939, 3. harita", "yaklaşık 1930, 2. harita", "1940".
export function sesliAd(stop) {
    const [yil, ek] = adParcalari(stop);
    const okunan = yil.replace(/^~\s*/, 'yaklaşık ');
    return ek ? `${okunan}, ${stop.sira}. harita` : okunan;
}
