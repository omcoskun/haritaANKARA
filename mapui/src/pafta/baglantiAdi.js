// The short names sheets go by in a shared link: the year, and one word where a year has more
// than one sheet. Catalog ids are tied to the tile sources and stay as they are; links that
// were shared with them keep opening. A name in use is never changed or given to another sheet.
const ADLAR = {
    'ibrahimsaricicek-1924': '1924',
    'ankara-1924-orijinal': '1924-2',
    'ankara-jansen-22584': '1928-yenisehir',
    'ankara-jansen-4000': '1928-imar',
    'ankara-jansen-angora': '1928-angora',
    'ankara-jansen-22598': '1928-bolgeler',
    'ankara-jansen-22581': '1928-genel',
    'ankara-gazi-ciftlikleri': '1929',
    'ankara-1930-umumi-insaat': '1933',
    'ankara-1932-hava': '1932',
    'ibrahimsaricicek-1934': '1934',
    'clbshfshp005214o7ad5sw4pi': '1934-kizilay',
    'ankara-jansen-aoc': '1936-ciftlik',
    'ankara-jansen-500-kale': '1936-kale',
    'ibrahimsaricicek-jansen2k': '1937-ayrinti',
    'ibrahimsaricicek-jansen10k': '1937-genel',
    'ankara-jansen-500-pazar': '1938',
    'ibrahimsaricicek-havaUlus': '1939-ulus',
    'ibrahimsaricicek-havaYenisehir': '1939-yenisehir',
    'ibrahimsaricicek-havaKizilay': '1939-kizilay',
    'ankara-hava-gar-okan': '1939-gar',
    'ankara-hava-kale-okan': '1939-kale',
    'ibrahimsaricicek-1940': '1940',
    'ibrahimsaricicek-1950': '1950',
    'ankara-1960s': '1950-2',
    'ibrahimsaricicek-uybadin': '1957-plan',
    'ankara-1957-hava': '1957-hava',
    'ibrahimsaricicek-1960': '1960',
    'ibrahimsaricicek-1967': '1967',
    'ibrahimsaricicek-1972': '1972',
    'ankara-hacettepe': '1975',
    'ibrahimsaricicek-1982': '1982',
    'ibrahimsaricicek-1998': '1998',
    'ibrahimsaricicek-2000': '2000',
    'clbmjmh92000e14rx6s6rq7gz': '2011',
    'clbmhv89d000d14pg66gc1vz9': '2018',
    'ankara-resimli-eglenceli': '1965'
};

// Names a sheet went by before it got its year; links shared with them keep opening.
// '1925': the Ottoman original while it was shown as 1925 (r6-r12); since r13 it is 1924-2 again.
// '1930' and '1960-2': the Umumi İnşaat Planı and the 1/15000 Ankara map while their years were
// estimates (~1930, 1960'lar), before they got 1933 and 1950 (r11).
const ESKI_ADLAR = {
    resimli: 'ankara-resimli-eglenceli',
    1925: 'ankara-1924-orijinal',
    1930: 'ankara-1930-umumi-insaat',
    '1960-2': 'ankara-1960s'
};

const KIMLIKLER = new Map([...Object.entries(ESKI_ADLAR), ...Object.entries(ADLAR).map(([id, ad]) => [ad, id])]);

// A sheet added to the catalog without a short name is still shared, by its id.
export const adOf = id => (Object.hasOwn(ADLAR, id) ? ADLAR[id] : id);

export const kimlikOf = ad => KIMLIKLER.get(ad) || ad;

// Every name a link may still carry, the old ones included.
export const ESKI_AD_LISTESI = Object.keys(ESKI_ADLAR);
