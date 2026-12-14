// Ankara'nın Hikâyeleri. Coordinates come from data/places.json (each entry keeps its source),
// and every story points at a real layer id from the catalog. Historical statements are limited
// to the repository's README/"Bu nedir?" text and well-documented facts; the README statements
// are presented as the project author's observation.
import placesData from './places.json';

const PROJECT_REFERENCE = {
    label: 'Harita Ankara README ve “Bu nedir?” metni',
    url: 'https://github.com/saricicekibrahim/haritaANKARA'
};

const ANITKABIR_REFERENCE = {
    label: 'Anıtkabir — Vikipedi (Türkçe)',
    url: 'https://tr.wikipedia.org/wiki/An%C4%B1tkabir'
};

const storyDefinitions = [
    {
        id: 'rasattepe-1940',
        title: "Anıtkabir'den önce Rasattepe",
        year: 1940,
        layerId: 'ibrahimsaricicek-1940',
        placeName: 'Anıtkabir',
        zoom: 15,
        bearing: 0,
        pitch: 0,
        comparison: true,
        shortDescription: "1940'ta Anıtkabir'in henüz olmadığını görebilirsiniz.",
        description: "Proje sahibinin 1940 haritasındaki gözlemi: Anıtkabir henüz yok. Anıtkabir, Rasattepe'de 1944–1953 yılları arasında inşa edildi. Haritayı günümüz uydu görüntüsüyle karşılaştırarak tepedeki değişimi görebilirsiniz.",
        thumbnail: null,
        references: [ANITKABIR_REFERENCE, PROJECT_REFERENCE]
    },
    {
        id: 'asti-golf-plani',
        title: "AŞTİ'deki golf sahası planı",
        year: 1957,
        layerId: 'ibrahimsaricicek-uybadin',
        placeName: 'AŞTİ',
        zoom: 14.5,
        bearing: 0,
        pitch: 0,
        comparison: true,
        shortDescription: "1957 planında AŞTİ'nin bulunduğu alan golf sahası olarak önerilmişti.",
        description: "Proje sahibinin aktardığına göre 1957 Uybadin–Yücel planında AŞTİ'nin bulunduğu alan golf sahası olarak bırakılmıştır. Bu bir plan önerisidir; alanın bugün otogar olarak kullanıldığını uydu görüntüsünde görebilirsiniz.",
        thumbnail: null,
        references: [PROJECT_REFERENCE]
    },
    {
        id: 'kaybolan-dereler',
        title: "Ankara'nın kaybolan dereleri",
        year: 1924,
        layerId: 'ibrahimsaricicek-1924',
        placeName: 'İncesu Deresi',
        zoom: 13.5,
        bearing: 0,
        pitch: 0,
        comparison: true,
        shortDescription: "Proje sahibine göre Ankara'nın dereleri bugün yolların altında.",
        description: "Proje sahibi, “Ankara'nın Altında Dereler Var” belgeselini izledikten sonra tüm akarsuların bugün yol olduğunu söylüyor. İncesu Deresi çevresini 1924 haritasında inceleyip bugünkü sokak dokusuyla karşılaştırın. Bu ifade proje sahibinin gözlemidir.",
        thumbnail: null,
        references: [PROJECT_REFERENCE]
    },
    {
        id: 'baglica-2000',
        title: "Bağlıca'nın köy olduğu yıllar",
        year: 2000,
        layerId: 'ibrahimsaricicek-2000',
        placeName: 'Bağlıca',
        zoom: 14,
        bearing: 0,
        pitch: 0,
        comparison: true,
        shortDescription: "2000'de Bağlıca'nın henüz bir köy olduğunu görebilirsiniz.",
        description: "Proje sahibinin gözlemi: 2000 haritasında Bağlıca henüz bir köydür. Bugünkü kent dokusuyla karşılaştırmak için haritayı sürükleyerek inceleyin.",
        thumbnail: null,
        references: [PROJECT_REFERENCE]
    },
    {
        id: 'kizilay-1934',
        title: "Kızılay'ın 1934'ten günümüze dönüşümü",
        year: 1934,
        layerId: 'clbshfshp005214o7ad5sw4pi',
        placeName: 'Kızılay',
        zoom: 15.3,
        bearing: 0,
        pitch: 0,
        comparison: true,
        shortDescription: "1934 Kızılay hava fotoğrafını günümüz uydu görüntüsüyle karşılaştırın.",
        description: "1934 tarihli hava fotoğrafında Kızılay çevresini bugünkü görüntüyle karşılaştırın.",
        thumbnail: null,
        references: [
            {
                label: 'Kızılay konumu — OpenStreetMap',
                url: 'https://www.openstreetmap.org/relation/6777210'
            }
        ]
    }
];

function findPlace(name) {
    const place = placesData.places.find(item => item.name === name);
    if (!place) {
        throw new Error(`Hikâye için yer bulunamadı: ${name}`);
    }
    return place;
}

export const stories = storyDefinitions.map(definition => {
    const place = findPlace(definition.placeName);
    return {
        ...definition,
        center: place.center.slice(),
        placeSource: place.source
    };
});

export function getStory(storyId) {
    return stories.find(story => story.id === storyId) || null;
}

export function adjacentStory(storyId, step) {
    const index = stories.findIndex(story => story.id === storyId);
    if (index === -1) return null;
    const nextIndex = index + step;
    if (nextIndex < 0 || nextIndex >= stories.length) return null;
    return stories[nextIndex];
}
