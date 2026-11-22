# Araçlar

## Katman listesi: `mapui/src/layers.json`

Uygulamada görünen haritalar artık kodda değil, bu dosyada. Her katman için:

| Alan | Anlamı |
|---|---|
| `id` | Haritadaki katman adı (değiştirmeyin, uygulama bununla tanır) |
| `displayName` | Menüde görünen ad |
| `type` | Hangi başlık altında görüneceği: `map` (Haritalar), `plan` (Planlar), `aerialPhoto` (Hava Fotoğrafları) |
| `source` | Mapbox tileset adresi, `mapbox://kullanıcı.tileset` |
| `minzoom`, `maxzoom` | Katmanın görüneceği zoom aralığı |
| `tileset` | Yüklemede oluşturulacak tileset adı (küçük harf, rakam, `-` ve `_`, en fazla 32 karakter) |
| `file` | Yüklenecek GeoTIFF dosyasının adı |
| `fromRawScan` | `true`: dosya `rawImages/` içindeki ham taramadan üretildi. `false`: ham tarama yok, dosya yayındaki Mapbox karolarından toparlandı |

Yeni bir harita eklemek için listeye bir kayıt ekleyin, GeoTIFF'i veri klasörüne koyun ve aşağıdaki yükleme komutunu çalıştırın.
Script yüklemeyi bitirince `source` alanını kendisi yazar.

## Mapbox'a yükleme: `mapbox_upload.py`

Script, katman listesindeki her GeoTIFF'i Mapbox Uploads API ile hesabınıza yükler ve `source` alanını yeni tileset'e çevirir.
Yarıda kesilirse aynı komutu tekrar çalıştırın; bitmiş katmanları atlar.

### 1. Gizli anahtar (secret token)

Yükleme için açık (`pk.`) anahtar yetmez, gizli (`sk.`) anahtar gerekir.
https://console.mapbox.com/account/access-tokens/ → **Create a token** → *Secret scopes* altında
`UPLOADS:READ` ve `UPLOADS:WRITE` işaretleyin. Anahtar yalnızca bir kez gösterilir.

Bu anahtarı hiçbir dosyaya yazmayın, commit etmeyin. Terminale ekranda görünmeden girmek için:

```bash
read -rs MAPBOX_SECRET_TOKEN && export MAPBOX_SECRET_TOKEN
```

(Komutu çalıştırınca anahtarı yapıştırıp Enter'a basın. Bu terminal kapanınca anahtar unutulur.)

### 2. Kurulum (bir kez)

```bash
python3 -m venv .venv
.venv/bin/pip install -r tools/requirements.txt
```

### 3. Önce deneme, sonra yükleme

```bash
.venv/bin/python tools/mapbox_upload.py --data localdata/fixed --dry-run
```

`--dry-run` hiçbir şey yüklemez; neyin yükleneceğini ve neyin neden atlanacağını gösterir. Uygunsa:

```bash
.venv/bin/python tools/mapbox_upload.py --data localdata/fixed
```

Seçenekler:

- `--only ankara-1924 ankara-1934`: yalnızca bu katmanlar (tileset, `id` ya da `displayName` yazılabilir)
- `--force`: zaten bu hesaba yüklenmiş katmanı yeniden yükler (aynı tileset'in üzerine yazar)
- `--include-derived`: `fromRawScan: false` olan katmanları da yükler (aşağıya bakın)
- `--user`: Mapbox kullanıcı adı; verilmezse `layers.json` içindeki `mapboxUser` kullanılır

Bittiğinde `mapui/src/layers.json` değişmiş olur; bunu commit edin.

### Ham taraması olmayan 6 katman

1972, 1998, 1950, 1934 Kızılay, 2011 ve 2018'in `rawImages/` içinde ham taraması yok. Bunların dosyaları orijinal
yazarın Mapbox'taki karolarından toparlandı, yani görüntü onun yayını. Bu yüzden script bunları varsayılan olarak yüklemez.
Yazardan izin alırsanız `--include-derived` ile yükleyebilirsiniz. Yüklemezseniz bu katmanlar `layers.json` içinde
orijinal yazarın tileset'ini göstermeye devam eder; o tileset'ler sizin anahtarınızla açılmazsa uygulamada boş görünürler.

### Maliyet

Kartlı hesapta her ay ücretsiz kota var; yükleme ve işleme bu kotadan düşer. Kota aşılırsa ücret kesilir, Mapbox yalnızca
e-posta ile uyarır. Büyük hava fotoğraflarından önce https://console.mapbox.com/ üzerindeki kullanım sayfasına bakın.

### Testler

```bash
.venv/bin/python -m pytest tools/
```

## Uygulamanın anahtarı

Uygulama Mapbox açık anahtarını koddan değil ortam değişkeninden okur. `mapui/.env.example` dosyasını `mapui/.env.local`
olarak kopyalayın ve kendi `pk.` anahtarınızı yazın (`.env.local` git'e girmez). Açık anahtarı Mapbox konsolunda sitenizin
adresiyle sınırlayın (*URL restrictions*), yerelde denemek için `http://localhost:3000` da ekleyin.
