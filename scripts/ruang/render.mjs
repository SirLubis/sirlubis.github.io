// Merender adegan/ruang.js di Edge, dengan pelacak sinar di WebGPU. Dipakai buat.mjs.
import { chromium } from '@playwright/test';
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
import { O } from './tempat.mjs';
const roots = { bahan: O + 'bahan-3d', model: O + 'model', tekstur: O + 'tekstur' };

/** Menyimpan `out` di folder kerja. `query`: pilihan adegannya, lihat ruang.js dan hp.js. */
export async function render(out, query, limit = 60, page = 'ruang') {
const type = { '.js': 'text/javascript', '.html': 'text/html', '.jpg': 'image/jpeg', '.png': 'image/png', '.wasm': 'application/wasm' };
const server = http.createServer((a, r) => { const u = decodeURIComponent(a.url.split('?')[0]).slice(1); const [first, ...rest] = u.split('/'); const f = roots[first] ? path.join(roots[first], ...rest) : path.join(import.meta.dirname, 'adegan', u); if (!fs.existsSync(f)) return r.writeHead(404).end(); r.writeHead(200, { 'content-type': type[path.extname(f)] ?? 'application/octet-stream' }); fs.createReadStream(f).pipe(r); });
await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
const b = await chromium.launch({ channel: 'msedge', args: ['--enable-unsafe-webgpu', '--enable-gpu', '--ignore-gpu-blocklist', '--force_high_performance_gpu'] });
const p = await b.newPage({ viewport: { width: 1200, height: 800 } }); let err;
p.on('pageerror', (e) => (err = e.message)); p.on('response', (r) => r.status() > 399 && !/favicon/.test(r.url()) && console.log('404', r.url())); p.on('console', (m) => m.type() === 'error' && !/favicon|404/.test(m.text()) && console.log('konsol:', m.text().slice(0, 300)));
await p.goto(`http://127.0.0.1:${server.address().port}/${page}.html?${query}`);
const t0 = Date.now(); let s;
do { await new Promise((w) => setTimeout(w, 400)); s = await p.evaluate(() => window.state); err ??= s?.error; } while (!err && !s?.done && Date.now() - t0 < limit * 1000);
if (err || !s?.done) { await b.close(); server.close(); throw new Error(`${out}: ${err ?? 'belum selesai'}`); } {
  await p.evaluate(() => (window.state.stop = true)); const size = await p.evaluate(() => { const c = document.querySelector('canvas'); document.body.style.background = 'transparent'; return { width: c.width, height: c.height }; });
  await p.setViewportSize(size); await p.waitForTimeout(150); await p.locator('canvas').screenshot({ path: O + out, omitBackground: true });
  console.log(out, ((Date.now() - t0) / 1000).toFixed(1) + 's', 'sampel', s.samples, JSON.stringify(Object.fromEntries(Object.entries(s).filter(([k]) => /uji|letak/.test(k)).map(([k, v]) => [k, v.map((n) => +n.toFixed(3))]))));
}
await b.close(); server.close();
}
