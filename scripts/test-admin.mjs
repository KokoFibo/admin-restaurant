// Uji logika admin tanpa browser: dialog kustom, sub-tab Pengaturan per peran, tak ada dialog bawaan browser, kelengkapan terjemahan EN.
import { build } from 'esbuild';
import { readFileSync, readdirSync, statSync, writeFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
let pass = 0, fail = 0; const ok = (n, c, x = '') => { c ? pass++ : fail++; console.log(c ? '  ✔' : '  ✘', n, c ? '' : x); };
const bundle = async f => { const d = mkdtempSync(join(tmpdir(), 'ta-')), o = join(d, 'm.mjs'); writeFileSync(o, (await build({ entryPoints: [f], bundle: true, format: 'esm', write: false, target: 'es2022', external: ['vue'] })).outputFiles[0].text.replace(/from "vue"/g, `from "${pathToFileURL(join(process.cwd(), 'node_modules/vue/index.mjs')).href}"`)); return import(pathToFileURL(o).href); };
const walk = d => readdirSync(d).flatMap(f => { const p = join(d, f); return statSync(p).isDirectory() ? walk(p) : [p]; });
const src = walk('src').filter(f => /\.(vue|ts)$/.test(f));

console.log('\n[1] tidak ada dialog bawaan browser');
{
  const bad = [];
  const noComments = t => t.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|\s)\/\/.*$/gm, '$1');   // komentar boleh menyebut confirm()/prompt()
  for (const f of src) { const s = noComments(readFileSync(f, 'utf8')); for (const m of s.matchAll(/(^|[^.\w])(confirm|prompt|alert)\(/g)) bad.push(f + ': ' + m[2] + '('); for (const m of s.matchAll(/window\.(confirm|prompt|alert)\(/g)) bad.push(f + ': window.' + m[1]); }
  ok('tidak ada confirm()/prompt()/alert() di src (e.prompt() milik PWA install dikecualikan)', bad.length === 0, bad.join(', '));
  ok('DialogHost terpasang di App.vue', /<DialogHost\s*\/>/.test(readFileSync('src/App.vue', 'utf8')));
}

console.log('\n[2] dialog kustom (lib/dialog.ts)');
{
  const { askConfirm, askPrompt, settleDialog, dlg } = await bundle('src/lib/dialog.ts');
  const tick = () => new Promise(r => setTimeout(r, 0));
  let p = askConfirm('Hapus?', { danger: true, title: 'Konfirmasi', ok: 'Hapus' }); await tick();
  ok('confirm: dialog terbuka dengan pesan, judul, tombol, mode bahaya', dlg.open && dlg.kind === 'confirm' && dlg.message === 'Hapus?' && dlg.danger && dlg.ok === 'Hapus');
  settleDialog(true); ok('OK → true, dialog tertutup', (await p) === true && !dlg.open);
  p = askConfirm('Lanjut?'); await tick(); settleDialog(false); ok('Batal/Esc → false', (await p) === false && !dlg.open);
  p = askPrompt('Alasan?', { placeholder: 'opsional', value: 'awal' }); await tick();
  ok('prompt: isian awal & placeholder', dlg.kind === 'prompt' && dlg.input === 'awal' && dlg.placeholder === 'opsional');
  dlg.input = 'stok habis'; settleDialog(true); ok('prompt OK → teks isian', (await p) === 'stok habis');
  p = askPrompt('Alasan?'); await tick(); settleDialog(true); ok('prompt OK tanpa isi → string kosong (bukan null: "tanpa alasan" tetap lanjut)', (await p) === '');
  p = askPrompt('Alasan?'); await tick(); dlg.input = 'abaikan'; settleDialog(false); ok('prompt batal → null', (await p) === null);
  // antrean: dua panggilan serempak tidak saling menimpa
  const a = askConfirm('A'), b = askConfirm('B'); await tick();
  ok('antrean: yang kedua menunggu', dlg.message === 'A'); settleDialog(true); await tick();
  ok('antrean: setelah yang pertama selesai, yang kedua tampil', dlg.open && dlg.message === 'B' && (await a) === true); settleDialog(false); ok('antrean: jawaban masing-masing benar', (await b) === false);
  ok('opsi bawaan dibersihkan antar-dialog (danger tidak "menempel")', (askConfirm('C'), await tick(), dlg.danger === false)); settleDialog(false);
}

console.log('\n[3] sub-tab Pengaturan per peran (lib/settings.ts)');
{
  const { settingsFor } = await bundle('src/lib/settings.ts');
  const OWNER = ['profil', 'situs', 'menu', 'istilah', 'pajak', 'online', 'konfig', 'perangkat', 'banner'];
  ok('Owner: urutan persis seperti permintaan (tanpa Hapus Data Tenant)', JSON.stringify(settingsFor('owner', false)) === JSON.stringify(OWNER), settingsFor('owner', false).join(','));
  ok('Super Admin: sama + Hapus Data Tenant paling akhir', JSON.stringify(settingsFor('super_admin', true)) === JSON.stringify([...OWNER, 'hapus']), settingsFor('super_admin', true).join(','));
  ok('Konfigurasi Restoran tersedia untuk Owner (bukan hanya Super Admin)', settingsFor('owner', false).includes('konfig'));
  ok('Manager: Perangkat Ini dan Banner saja', JSON.stringify(settingsFor('manager', false)) === JSON.stringify(['perangkat', 'banner']));
  for (const r of ['cashier', 'kitchen', 'service']) ok(`${r}: hanya Perangkat Ini`, JSON.stringify(settingsFor(r, false)) === JSON.stringify(['perangkat']));
  ok('Hapus Data Tenant tidak muncul untuk Owner biasa', !settingsFor('owner', false).includes('hapus'));
  ok('Tampilan Website & Banner tidak lagi tab utama (Shell)', !/\['site',|\['banner',/.test(readFileSync('src/components/Shell.vue', 'utf8')));
}

console.log('\n[4] terjemahan EN lengkap');
{
  const en = readFileSync('src/lib/admin-en.ts', 'utf8'), have = new Set();
  for (const m of en.matchAll(/^\s*(?:"((?:[^"\\]|\\.)*)"|'((?:[^'\\]|\\.)*)')\s*:/gm)) have.add((m[1] ?? m[2]).replace(/\\"/g, '"').replace(/\\'/g, "'").replace(/\\\\/g, '\\'));
  const miss = new Set();
  for (const f of src) { if (f.endsWith('admin-en.ts')) continue; for (const m of readFileSync(f, 'utf8').matchAll(/\bt\(\s*'((?:[^'\\]|\\.)*)'/g)) { const k = m[1].replace(/\\'/g, "'").replace(/\\\\/g, '\\'); if (!have.has(k) && !k.includes('&quot;')) miss.add(k); } }
  ok('semua teks t() punya terjemahan Inggris', miss.size === 0, [...miss].slice(0, 5).join(' | '));
}

console.log('\n[5] PrimeVue edisi MIT tanpa dialog/toast bawaan library');
{
  const pkg = JSON.parse(readFileSync('package.json', 'utf8'));
  ok('PrimeVue dikunci ke jalur MIT 4.5.5', pkg.dependencies?.primevue === '4.5.5' && pkg.dependencies?.['@primeuix/themes'] === '2.0.3');
  const forbidden = src.flatMap(f => {
    const s = readFileSync(f, 'utf8');
    return [...s.matchAll(/from\s+['"]primevue\/(dialog|drawer|toast|confirmdialog|confirmpopup)['"]/g)].map(m => `${f}: ${m[1]}`);
  });
  ok('tidak memakai Dialog/Drawer/Toast/Confirm PrimeVue', forbidden.length === 0, forbidden.join(', '));
  const app = readFileSync('src/App.vue', 'utf8');
  ok('toast dan dialog konfirmasi tetap milik proyek', /id="toast"/.test(app) && /<DialogHost\s*\/>/.test(app));
}

console.log('\n[6] kontras teks utama (WCAG AA)');
{
  const css = readFileSync('src/styles.css', 'utf8');
  const vars = block => Object.fromEntries([...block.matchAll(/--([\w-]+):(#[0-9a-fA-F]{6})/g)].map(m => [m[1], m[2]]));
  const light = vars(css.match(/:root\{([^}]+)\}/)[1]), dark = vars(css.match(/html\[data-theme=dark\]\{([^}]+)\}/)[1]);
  const lum = h => { const a = [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255).map(x => x <= .04045 ? x / 12.92 : ((x + .055) / 1.055) ** 2.4); return .2126 * a[0] + .7152 * a[1] + .0722 * a[2]; };
  const ratio = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + .05) / (Math.min(x, y) + .05); };
  const pairs = [['ink', 'bg'], ['ink', 'bg2'], ['ink2', 'bg'], ['ink2', 'bg2'], ['jade', 'bg'], ['jade', 'bg2'], ['vm', 'bg'], ['vm', 'bg2'], ['gold', 'bg'], ['gold', 'bg2'], ['bg', 'jade'], ['bg', 'vm']];
  for (const [name, p] of [['terang', light], ['gelap', dark]]) {
    const low = pairs.filter(([a, b]) => ratio(p[a], p[b]) < 4.5).map(([a, b]) => `${a}/${b} ${ratio(p[a], p[b]).toFixed(2)}`);
    ok(`semua pasangan teks/latar utama mode ${name} ≥ 4,5:1`, low.length === 0, low.join(', '));
  }
  ok('tombol utama PrimeVue mode terang ≥ 4,5:1', ratio('#ffffff', '#2b5b47') >= 4.5);
  ok('tombol utama PrimeVue mode gelap ≥ 4,5:1', ratio('#171F1B', '#93c2a8') >= 4.5);
}

console.log('\n[7] seluruh kontrol yang terlihat memakai PrimeVue');
{
  const native = [];
  for (const f of src.filter(x => x.endsWith('.vue'))) {
    const s = readFileSync(f, 'utf8'), template = (s.match(/<template>([\s\S]*)<\/template>/) || [])[1] || '';
    for (const m of template.matchAll(/<(button|select|textarea)\b|<input\b[^>]*>/g)) {
      if (m[0].startsWith('<input') && /\bhidden\b/.test(m[0])) continue;   // pemicu file picker tersembunyi
      native.push(`${f}: ${m[1] || 'input'}`);
    }
  }
  ok('tidak ada button/select/textarea/input native yang terlihat', native.length === 0, native.slice(0, 8).join(', '));
}
console.log(`\nHasil: ${pass} lulus, ${fail} gagal`); process.exit(fail ? 1 : 0);
