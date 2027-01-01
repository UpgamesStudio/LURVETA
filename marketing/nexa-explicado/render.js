#!/usr/bin/env node
/**
 * Graba «Cómo funciona Nexa» cuadro a cuadro y le pone la voz y la música.
 *   node render.js                        todo → nexa-explicado.mp4 (1920×1080, 60 fps; FPS=30 para la mitad)
 *   PREVIEW="8.2,14.6,40" node render.js  solo esos instantes como PNG en previas/
 *   SOLO_AUDIO=1 node render.js           rehace el sonido sobre el video ya grabado
 * Necesita Playwright (Chromium), ffmpeg y python3 con numpy y scipy. Antes: narracion.py (narracion.flac y tiempos.json).
 */
'use strict';
const { chromium } = require('playwright'), { spawn, execFileSync } = require('child_process');
const http = require('http'), path = require('path'), fs = require('fs'), os = require('os');
const RAIZ = path.resolve(__dirname, '..', '..'), FPS = +(process.env.FPS || 60), N = +(process.env.WORKERS || os.cpus().length);
const TIPOS = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.css': 'text/css', '.woff2': 'font/woff2' };
const en = f => path.join(__dirname, f), ff = (...a) => execFileSync('ffmpeg', ['-y', '-loglevel', 'error', ...a], { stdio: 'inherit' });

const servidor = () => new Promise(ok => { const s = http.createServer((q, r) => {
  const f = path.join(RAIZ, decodeURIComponent(q.url.split('?')[0]));
  if (!f.startsWith(RAIZ + path.sep) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { 'Content-Type': TIPOS[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r);
}).listen(0, '127.0.0.1', () => ok(s)); });
async function pagina(url) {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }), p = await b.newPage({ viewport: { width: 1920, height: 1080 } });
  p.on('pageerror', e => { console.error('ERROR página:', e.message); process.exitCode = 1; }); p.on('console', m => { if (['error', 'warning'].includes(m.type()) && !/GPU stall|GL Driver/.test(m.text())) console.error('consola:', m.text()); });
  await p.goto(url); await p.waitForFunction(() => window.listo, null, { timeout: 60000 }); return { b, p };
}
const foto = async (p, t, o) => { await p.evaluate(t => window.render(t), t); return p.screenshot(o); };

async function trabajador(url, k, dir, total) {   // los cuadros se reparten salteados: todos los procesos acaban a la vez
  const { b, p } = await pagina(url);
  for (let i = k; i < total; i += N) { fs.writeFileSync(path.join(dir, String(i).padStart(5, '0') + '.jpg'), await foto(p, i / FPS, { type: 'jpeg', quality: 97 })); if (!k && i % 300 < N) console.log(`  ${i}/${total}`); }
  await b.close();
}
(async () => {
  if (process.argv[2] === '--trabajador') return trabajador(process.argv[3], +process.argv[4], process.argv[5], +process.argv[6]);
  const mudo = en('nexa-explicado.mudo.mp4'), final = en('nexa-explicado.mp4'), srv = await servidor(), url = `http://127.0.0.1:${srv.address().port}/marketing/nexa-explicado/video.html`;
  const { b, p } = await pagina(url), { dur, sfx, cortes } = await p.evaluate(() => ({ dur: window.DURACION, sfx: window.SFX, cortes: window.CORTES }));
  fs.writeFileSync(en('sfx.json'), JSON.stringify({ dur, sfx, cortes }));
  if (process.env.PREVIEW) { fs.mkdirSync(en('previas'), { recursive: true }); for (const t of process.env.PREVIEW.split(',').map(Number)) await foto(p, t, { path: en(`previas/p-${t.toFixed(2).padStart(6, '0')}.png`) }); await b.close(); srv.close(); return; }
  await b.close();
  if (!process.env.SOLO_AUDIO) {
    const total = Math.round(dur * FPS), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'nexa-')); console.log(`Grabando ${total} cuadros con ${N} procesos`);
    await Promise.all(Array.from({ length: N }, (_, k) => new Promise((ok, no) => spawn('node', [__filename, '--trabajador', url, k, dir, total], { stdio: 'inherit' }).on('close', c => c ? no(new Error('falló el proceso ' + k)) : ok()))));
    ff('-framerate', FPS, '-i', path.join(dir, '%05d.jpg'), '-c:v', 'libx264', '-preset', 'slow', '-crf', '19', '-maxrate', '9M', '-bufsize', '18M', '-x264-params', 'aq-mode=3', '-pix_fmt', 'yuv420p', '-vf', 'scale=out_color_matrix=bt709:out_range=tv:flags=accurate_rnd+full_chroma_int+full_chroma_inp', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', mudo); fs.rmSync(dir, { recursive: true });
  }
  srv.close();
  execFileSync('python3', [en('sonido.py')], { stdio: 'inherit' });
  ff('-i', mudo, '-i', en('sonido.wav'), '-i', en('subtitulos.srt'), '-map', '0:v', '-map', '1:a', '-map', '2:s', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '256k', '-c:s', 'mov_text', '-metadata:s:s:0', 'language=spa', '-metadata:s:a:0', 'language=spa', '-metadata', 'title=Cómo funciona Nexa', '-movflags', '+faststart', final);
  console.log('Listo:', final);
})();
