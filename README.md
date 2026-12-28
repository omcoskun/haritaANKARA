# Harita Ankara — önizleme sitesi (yalnızca fork)

Bu dal (`preview-site`) uygulama kodu içermez; yalnızca fork'taki GitHub Pages önizlemesini üretir.
Önizlenen dallara (ve upstream'e açılacak PR'a) hiçbir şey eklenmez.

- Site kökü: https://omcoskun.github.io/haritaANKARA/ → https://saricicekibrahim.github.io/haritaankara/ (`preview/index.html`)
- Her sürüm: https://omcoskun.github.io/haritaANKARA/<slug>/
- Sayfaların üstündeki "Sürüm:" çubuğu dağıtım sırasında enjekte edilir (`preview/switcher.js`); sekmeler arası geçişte `?arama` ve `#hash` korunur.

## Nasıl çalışır
`.github/workflows/preview.yml` her 10 dakikada (ve elle) `preview/previews.json` içindeki dalların SHA'sına bakar.
Değişen dalı klonlar, geçici kopyada router `basename`'ini `/haritaANKARA/<slug>` yapar, `vite build --base=/haritaANKARA/<slug>/`
ile derler, `switcher.js`'i enjekte eder ve `gh-pages` dalına normal commit olarak koyar (diğer klasörler korunur, force push yok).
Kök `index.html` her yayında `preview/index.html` dosyasından kopyalanır; böylece önizleme derlemesi kök yönlendirmeyi silmez.
Mapbox belirteci uygulamanın kendi kaynağındaki (Constants.jsx) genel belirteçtir; CI'a gizli anahtar gerekmez.

## Yenile / dal ekle
- Hemen yenile: `./preview/refresh.sh` (hepsini zorla: `./preview/refresh.sh --force`) veya
  `gh workflow run preview.yml -R omcoskun/haritaANKARA`. Aksi halde bir dala push'tan en geç ~10 dk sonra yayımlanır.
- Yeni dal: `preview/previews.json`'a `{slug,label,note,repo,ref}` ekleyip `preview-site` dalına push edin (workflow otomatik çalışır).
- Dal fork'ta ya da herhangi bir herkese açık depoda olabilir (`repo` alanı).
- Yerelde: `git worktree add /tmp/gp gh-pages && node preview/build.mjs --site /tmp/gp --only <slug>` (Node 20+ ve yarn).
