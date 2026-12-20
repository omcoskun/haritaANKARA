// Sitenin davranışını değiştiren tek yer. Bir ayarı değiştirmek için yalnız buradaki değeri
// değiştirin; kodun geri kalanı bu nesneyi okur. Testler ayarı parametre olarak verir.

export const AYARLAR = Object.freeze({
    // İlk açılışta (adres çubuğunda bağlantı yokken) karşılaştırma açık mı başlasın.
    // Paylaşılmış bağlantılar (c=...) her durumda kendi söylediği gibi açılır.
    kiyasAcilista: false,
    // Karşılaştırma ayracı açık görüntünün kenarında dursun mu (false: tüm ekran boyunca gider).
    ayracSinirli: false,
    // Aşağıdakilerin kodu silinmedi: true yapılınca o parça eski hâliyle geri gelir.
    // Sol üst plakada "HARİTA ANKARA" yazısı görünsün mü (false: yalnız iki düğme).
    plakaYazi: false,
    // false: üç çizgi düğmesi doğrudan Katmanlar'ı açar; Menü ve Hakkında penceresi çizilmez.
    // true: üç çizgi eski menüyü açar.
    menuGorunur: false,
    // Alt bantta "Katmanlar" düğmesi görünsün mü.
    bantKatmanlar: false,
    // Alt bantta künye ("Harita seç" dahil) ve bir yılın görüntülerini seçen kart görünsün mü.
    bantKunye: false,
    // "Bugün"deyken bantta "Bir yıl seçin, eski Ankara’yı görün." ipucu görünsün mü.
    bantIpucu: false,
    // true: 768 px ve üstünde oransal zaman cetveli (yıllar aralarındaki zamana göre dizilir, iğne
    // imleci izler), telefonda kaydırılan yıl kayışı. false: her genişlikte yıl kayışı.
    oransalCetvel: true,
    // true: zaman cetvelinde (ve telefondaki yıl kayışında) her harita kendi durağında olur;
    // aynı yılın ikinci haritası 1924 II, üçüncüsü 1924 III diye Romen rakamıyla yazılır
    // (romen.js; paylaşım bağlantısında 1924-2, 1924-3 olarak kalır). false: bir yılın
    // haritaları tek durakta toplanır, birden çoksa kartla seçilir.
    haritaBasinaDurak: true,
    // Zaman cetvelinde yer darken yıllar kısaltılsın mı (1936 yerine ’36). false: yıllar hep
    // tam yazılır; sığmayan olursa yazı küçülür, en son bazı etiketler gizlenir.
    yilKisaltma: false,
    // Zaman cetvelinde bir yılın sonraki haritaları yalnız numarasıyla mı yazılsın ("1950 II"
    // yerine "II"). false: telefondaki gibi hep tam ad yazılır, sığmayan etiketler gizlenir.
    ekYalniz: false,
    // true: zaman cetvelinin satırında yalnız yıllar yazar, her yıl bir kez ve tam ("1939");
    // bir yılın haritaları adının altında yan yana çentiklerdir, her çentik yine bir duraktır.
    // Seçili durağın tam adı ("1939 III") iğnenin üstünde büyük ve koyu yazar. Yer darken
    // yazı küçülür, en son bazı yılların adı gizlenir (çentikleri kalır). false: satır her
    // durağın adını ayrı yazar (1939, 1939 II, 1939 III …); yilKisaltma ve ekYalniz yalnız
    // o durumda geçerlidir.
    cetvelYilSatiri: true,
    // Sağ üstteki + ve − (yakınlaştır, uzaklaştır) düğmeleri görünsün mü. Kapalıyken harita
    // parmakla, tekerle ve klavyedeki + / − tuşlarıyla yine yakınlaşır.
    yakinlikDugmeleri: false,
    // Sağ alttaki ölçek çubuğu ("500 m") görünsün mü.
    olcekGorunur: false,
    // Katmanlar listesinde her satırın sağında haritanın küçük resmi görünsün mü.
    katmanResimleri: false,
    // Telefonda yıl şeridi her yıl değişiminde hafifçe titreşsin mi (titreşimi destekleyen
    // telefonlarda; iPhone'da Safari 18 ve sonrasında, destekliyorsa).
    titresim: true,
    // Açık görüntü haritada ekranın dışına çıkınca "Bu görüntü ekranın dışında kaldı. Göster"
    // uyarısı görünsün mü.
    disaridaUyarisi: false,
    // Katmanlar listesinden bir harita açılınca harita ona yakınlaşıp gitsin mi. Kapalıyken
    // baktığın yer olduğu gibi kalır (alttaki yıl şeridi bundan etkilenmez).
    katmandanYakinlas: false,
});
