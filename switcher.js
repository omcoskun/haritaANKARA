/* Sürüm seçici: her önizleme sayfasına dağıtım sırasında eklenir (uygulama kodunda yoktur).
   branches.json'dan sürümleri okur, sekme şeklinde gösterir; geçişte adres çubuğundaki
   ?arama ve #harita-durumu kısımlarını korur. */
(function () {
  var me = document.currentScript;
  if (!me || window.__surumSecici) return;
  window.__surumSecici = true;
  var slug = me.getAttribute('data-slug') || '';
  var base = me.getAttribute('data-base') || '/haritaANKARA';
  var KEY = 'surumSecici.kucuk';

  fetch(base + '/branches.json', { cache: 'no-cache' })
    .then(function (r) { return r.ok ? r.json() : Promise.reject(); })
    .then(function (m) { build((m.previews || []).filter(function (p) { return p.status === 'ok'; })); })
    .catch(function () { /* sürüm listesi yoksa (ör. yerel geliştirme) hiçbir şey gösterme */ });

  function target(s) { return base + '/' + s + '/' + location.search + location.hash; }

  function build(list) {
    if (list.length < 2) return;
    var host = document.createElement('div');
    host.setAttribute('data-surum-secici', '');
    // Masaüstünde sol altta (Mapbox logosunun yanında), dar ekranda üst kenarda ortada küçük bir hap.
    function place() {
      var narrow = window.innerWidth < 900;
      host.style.cssText = 'position:fixed;z-index:2147483000;max-width:94vw;' +
        (narrow ? 'top:0;left:50%;transform:translateX(-50%);' : 'bottom:10px;left:116px;');
    }
    place(); window.addEventListener('resize', place);
    var root = host.attachShadow({ mode: 'open' });
    root.innerHTML =
      '<style>' +
      ':host{all:initial}' +
      '.bar{display:flex;align-items:center;gap:2px;background:rgba(13,17,23,.78);backdrop-filter:blur(8px);-webkit-backdrop-filter:blur(8px);' +
      'border:1px solid rgba(255,255,255,.14);border-radius:999px;padding:3px;font:12px/1 system-ui,-apple-system,Segoe UI,sans-serif;color:#cbd5e1;box-shadow:0 2px 10px rgba(0,0,0,.35)}' +
      '.lab{padding:0 6px 0 9px;color:#94a3b8;white-space:nowrap}' +
      '.tabs{display:flex;gap:2px;overflow-x:auto;scrollbar-width:none}.tabs::-webkit-scrollbar{display:none}' +
      'a,button{font:inherit;color:inherit;text-decoration:none;border:0;background:transparent;cursor:pointer;border-radius:999px;padding:6px 10px;white-space:nowrap}' +
      'a:hover,button:hover{background:rgba(255,255,255,.1)}a[aria-current="page"]{background:#2563eb;color:#fff;cursor:default}' +
      '.min{padding:6px 8px;color:#94a3b8}.pill{padding:4px 10px;font-size:11px}' +
      '.hide{display:none}' +
      '</style><div class="bar"></div>';
    var bar = root.querySelector('.bar');
    var current = list.filter(function (p) { return p.slug === slug; })[0];

    function render() {
      var small = false;
      try { small = localStorage.getItem(KEY) === '1'; } catch (e) {}
      if (small) {
        bar.innerHTML = '<button class="pill" title="Sürümleri göster">Sürüm: ' + esc(current ? current.label : slug) + ' ▾</button>';
        bar.firstChild.onclick = function () { set(false); };
        return;
      }
      bar.innerHTML = '<span class="lab">Sürüm:</span><div class="tabs"></div><button class="min" title="Küçült" aria-label="Küçült">✕</button>';
      var tabs = bar.querySelector('.tabs');
      list.forEach(function (p) {
        var a = document.createElement('a');
        a.textContent = p.label;
        a.href = target(p.slug);
        a.title = p.ref + (p.sha ? ' @ ' + p.sha.slice(0, 7) : '') + (p.note ? ' — ' + p.note : '');
        if (p.slug === slug) a.setAttribute('aria-current', 'page');
        else {
          var upd = function () { a.href = target(p.slug); };
          a.addEventListener('pointerenter', upd); a.addEventListener('focus', upd); a.addEventListener('pointerdown', upd);
          a.addEventListener('click', function (e) {
            if (e.metaKey || e.ctrlKey || e.shiftKey || e.button) return;
            e.preventDefault(); location.href = target(p.slug);
          });
        }
        tabs.appendChild(a);
      });
      bar.querySelector('.min').onclick = function () { set(true); };
    }
    function set(v) { try { localStorage.setItem(KEY, v ? '1' : '0'); } catch (e) {} render(); }
    function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
    render();
    // Dar ekranda varsayılan olarak küçük başla
    try { if (localStorage.getItem(KEY) === null && window.innerWidth < 900) set(true); } catch (e) {}
    document.body.appendChild(host);
  }
})();
