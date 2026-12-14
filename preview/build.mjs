#!/usr/bin/env node
// Builds every preview listed in previews.json and lays the result out as a Pages site:
//   <site>/<slug>/...   one folder per preview (built with base <siteBase>/<slug>/)
//   <site>/index.html   landing page,  <site>/branches.json,  <site>/switcher.js
// A preview is only rebuilt when its branch moved (or with --force). A failed build keeps the
// previous folder. The same script runs in GitHub Actions and on a Mac:
//   node preview/build.mjs --site <checkout of gh-pages> [--only slug] [--force]
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const opt = (name, def) => { const i = args.indexOf('--' + name); return i < 0 ? def : (args[i + 1] ?? true); };
const siteDir = path.resolve(opt('site', ''));
const work = path.resolve(opt('work', fs.mkdtempSync(path.join(os.tmpdir(), 'previews-'))));
const force = args.includes('--force');
const only = opt('only', '') || '';
if (!opt('site', '')) { console.error('usage: build.mjs --site <dir> [--work <dir>] [--only slug] [--force]'); process.exit(2); }

const config = JSON.parse(fs.readFileSync(path.join(here, 'previews.json'), 'utf8'));
const base = config.siteBase;
const manifestPath = path.join(siteDir, 'branches.json');
const previous = fs.existsSync(manifestPath) ? JSON.parse(fs.readFileSync(manifestPath, 'utf8')) : { previews: [] };
const prevBySlug = Object.fromEntries((previous.previews || []).map(p => [p.slug, p]));

const run = (cmd, argv, cwd, env = {}) => {
  console.log('$ ' + [cmd, ...argv].join(' '));
  const r = spawnSync(cmd, argv, { cwd, stdio: 'inherit', env: { ...process.env, ...env } });
  if (r.status !== 0) throw new Error(cmd + ' ' + argv[0] + ' failed (' + r.status + ')');
};
const yarn = spawnSync('yarn', ['--version']).status === 0 ? ['yarn'] : ['npx', '--yes', 'yarn@1'];
const runYarn = (argv, cwd, env) => run(yarn[0], [...yarn.slice(1), ...argv], cwd, env);

const walk = (dir, fn) => { for (const e of fs.readdirSync(dir, { withFileTypes: true })) { const p = path.join(dir, e.name); e.isDirectory() ? walk(p, fn) : fn(p); } };

function buildOne(p, sha) {
  const dir = path.join(work, p.slug);
  fs.rmSync(dir, { recursive: true, force: true });
  run('git', ['clone', '--quiet', '--depth', '1', '--branch', p.ref, 'https://github.com/' + p.repo + '.git', dir], work);
  const app = path.join(dir, 'mapui');
  const pkg = JSON.parse(fs.readFileSync(path.join(app, 'package.json'), 'utf8'));
  const prefix = base + '/' + p.slug;

  // The app's router expects to live at /haritaankara. Point it at the preview folder instead,
  // in this throw-away clone only; the branch itself is not touched.
  let patched = 0;
  walk(path.join(app, 'src'), f => {
    if (!/\.(jsx?|tsx?)$/.test(f)) return;
    const s = fs.readFileSync(f, 'utf8');
    const t = s.replace(/basename=(\{?)(["'])\/haritaankara\/?\2(\}?)/g, (_, a, q, b) => 'basename=' + a + q + prefix + q + b);
    if (t !== s) { fs.writeFileSync(f, t); patched++; }
  });
  console.log('router basename patched in ' + patched + ' file(s)');

  runYarn(['install', '--non-interactive'], app);
  if (pkg.devDependencies && pkg.devDependencies.vite || pkg.dependencies && pkg.dependencies.vite) {
    runYarn(['build', '--base=' + prefix + '/'], app);
  } else {
    runYarn(['build'], app, { PUBLIC_URL: prefix, NODE_OPTIONS: '--openssl-legacy-provider', CI: '' });
  }
  const out = path.join(app, 'build');
  const indexPath = path.join(out, 'index.html');
  let html = fs.readFileSync(indexPath, 'utf8');
  const tag = '<script src="' + base + '/switcher.js?v=' + Date.now().toString(36) + '" data-slug="' + p.slug + '" data-base="' + base + '" defer><\/script>';
  html = html.includes('</body>') ? html.replace('</body>', tag + '</body>') : html + tag;
  fs.writeFileSync(indexPath, html);

  const dest = path.join(siteDir, p.slug);
  fs.rmSync(dest, { recursive: true, force: true });
  fs.cpSync(out, dest, { recursive: true });
  fs.rmSync(dir, { recursive: true, force: true });
}

if (!process.env.VITE_MAPBOX_TOKEN_OMCOSKUN) {
  console.log('::warning::VITE_MAPBOX_TOKEN_OMCOSKUN yok: omcoskun.* tilesetleri yedek token ile 404 verir');
}

fs.mkdirSync(siteDir, { recursive: true });
fs.mkdirSync(work, { recursive: true });
// A preview that was dropped from previews.json disappears from the site too.
for (const old of previous.previews || []) {
  if (!config.previews.some(p => p.slug === old.slug)) fs.rmSync(path.join(siteDir, old.slug), { recursive: true, force: true });
}
const results = [];
let failed = 0;
for (const p of config.previews) {
  const old = prevBySlug[p.slug];
  let sha = '';
  try {
    sha = execFileSync('git', ['ls-remote', 'https://github.com/' + p.repo + '.git', 'refs/heads/' + p.ref], { encoding: 'utf8' }).split(/\s/)[0];
    if (!sha) throw new Error('branch ' + p.repo + '@' + p.ref + ' not found');
  } catch (e) { console.log('::error::' + p.slug + ': ' + e.message); failed++; results.push({ ...p, ...(old || {}), status: 'missing' }); continue; }
  const upToDate = old && old.sha === sha && old.status === 'ok' && fs.existsSync(path.join(siteDir, p.slug, 'index.html'));
  if ((only && only !== p.slug) || (upToDate && !force)) {
    console.log('== ' + p.slug + ': ' + (only && only !== p.slug ? 'skipped (--only)' : 'up to date ' + sha.slice(0, 7)));
    results.push({ ...p, sha: old ? old.sha : '', builtAt: old ? old.builtAt : '', status: old ? old.status : 'pending' });
    continue;
  }
  console.log('== ' + p.slug + ': building ' + p.repo + '@' + p.ref + ' ' + sha.slice(0, 7));
  try {
    buildOne(p, sha);
    results.push({ ...p, sha, builtAt: new Date().toISOString(), status: 'ok' });
  } catch (e) {
    failed++;
    console.log('::error::' + p.slug + ' build failed: ' + e.message);
    results.push({ ...p, sha: old ? old.sha : '', builtAt: old ? old.builtAt : '', status: old && old.status === 'ok' ? 'ok' : 'failed', lastError: e.message });
  }
}

// Root files. The root used to hold the old react-scripts build of the "site" branch (now
// published under /site/); drop those leftovers once.
for (const name of fs.readdirSync(siteDir)) {
  if (/^(static|asset-manifest\.json|favicon\.ico|logo\d+\.png|manifest\.json|precache-manifest\..*\.js|robots\.txt|service-worker\.js)$/.test(name)) {
    fs.rmSync(path.join(siteDir, name), { recursive: true, force: true });
  }
}
const manifest = { base, default: config.default, generatedAt: new Date().toISOString(), previews: results };
fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + '\n');
fs.copyFileSync(path.join(here, 'switcher.js'), path.join(siteDir, 'switcher.js'));
fs.writeFileSync(path.join(siteDir, '.nojekyll'), '');
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const fmt = iso => iso ? new Intl.DateTimeFormat('tr-TR', { timeZone: 'Europe/Istanbul', dateStyle: 'medium', timeStyle: 'short' }).format(new Date(iso)) + ' (TSİ)' : '—';
const cards = results.map(r => {
  const ok = r.status === 'ok';
  const rec = r.slug === config.default ? '<span class="rec">Önerilen</span>' : '';
  return '<a class="card' + (ok ? '' : ' off') + '" ' + (ok ? 'href="' + base + '/' + r.slug + '/"' : '') + '>' +
    '<b>' + esc(r.label) + rec + '</b><span>' + esc(r.note || '') + '</span>' +
    '<small>' + esc(r.repo) + ' · <code>' + esc(r.ref) + '</code> · ' + esc((r.sha || '').slice(0, 7)) + '</small>' +
    '<small>' + (ok ? 'Yayınlandı: ' + fmt(r.builtAt) : 'Bu sürüm şu an yayında değil') + '</small></a>';
}).join('\n');
fs.writeFileSync(path.join(siteDir, 'index.html'), '<!DOCTYPE html>\n<html lang="tr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">' +
  '<title>Harita Ankara — Önizleme sürümleri</title><style>' +
  'body{margin:0;min-height:100vh;background:#0d1117;color:#e6edf3;font:15px/1.45 system-ui,-apple-system,Segoe UI,sans-serif;display:flex;justify-content:center}' +
  'main{width:min(640px,92vw);padding:40px 0}h1{font-size:22px;margin:0 0 4px}p{color:#9aa7b4;margin:0 0 20px}' +
  '.card{display:block;text-decoration:none;color:inherit;background:#161b22;border:1px solid #30363d;border-radius:10px;padding:12px 14px;margin-bottom:10px}' +
  '.card:hover{border-color:#58a6ff}.card.off{opacity:.5;pointer-events:none}.card b{display:block;font-size:16px}.card span{display:block;color:#9aa7b4}' +
  '.card small{display:block;color:#7d8590;margin-top:2px}.rec{display:inline-block;margin-left:8px;vertical-align:1px;font-size:11px;font-weight:600;background:#1f6feb;color:#fff;border-radius:99px;padding:1px 8px}' +
  'code{font-size:12px}</style></head><body><main><h1>Harita Ankara — Önizleme sürümleri</h1>' +
  '<p>Bir sürümü açın; haritanın üstündeki “Sürüm” çubuğundan diğerlerine geçebilirsiniz.</p>\n' + cards + '\n</main></body></html>\n');

console.log('\nSummary:'); for (const r of results) console.log('  ' + r.slug.padEnd(36) + r.status.padEnd(8) + (r.sha || '').slice(0, 7));
process.exit(failed ? 1 : 0);
