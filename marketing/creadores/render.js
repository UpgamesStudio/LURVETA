#!/usr/bin/env node
/**
 * Graba el film para creadores cuadro a cuadro (30 fps, en paralelo) y le pone la música (audio.js).
 *   node render.js h                      horizontal 1920×1080 → lurveta-creadores-horizontal.mp4
 *   node render.js v                      vertical 1080×1920 → lurveta-creadores-vertical.mp4
 *   PREVIEW="2,13.5,36" node render.js v  solo esos instantes como PNG en previas/
 *   EXTRA="&n=4"                          añade opciones a la página: con n=4, previas más rápidas
 *   SOLO_AUDIO=1 node render.js h         rehace solo el sonido
 *   node render.js b plataforma           bucle horizontal del encabezado (?v=2)
 *   node render.js v mundos               graba otra carpeta de marketing/ con el mismo motor (video.html + audio.js)
 * Mismo motor de grabación que ../lanzamiento/render.js. Necesita Playwright y ffmpeg.
 */
'use strict';
const { chromium } = require('playwright');
const { spawn, execFileSync } = require('child_process');
const http = require('http'), path = require('path'), fs = require('fs'), os = require('os');
const RAIZ = path.resolve(__dirname, '..', '..');
const TIPOS = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.woff2': 'font/woff2' };
const ARGS = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];

function servidor() {
  return new Promise(ok => {
    const s = http.createServer((q, r) => {
      const f = path.join(RAIZ, decodeURIComponent(q.url.split('?')[0]));
      if (!f.startsWith(RAIZ) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); }
      r.writeHead(200, { 'Content-Type': TIPOS[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r);
    }).listen(0, '127.0.0.1', () => ok(s));
  });
}
async function pagina(url) {
  const b = await chromium.launch({ args: ARGS }), p = await b.newPage({ viewport: /v=1/.test(url) ? { width: 1080, height: 1920 } : { width: 1920, height: 1080 }, deviceScaleFactor: 1 });
  p.on('pageerror', e => console.error('ERROR página:', e.message)); p.on('console', m => { if (m.type() === 'error') console.error('consola:', m.text()); });
  await p.goto(url); await p.waitForFunction(() => window.render && window.listo); await p.evaluate(() => window.listo); return { b, p };
}

async function trabajador(url, a, b, dir, fps) {
  const { b: br, p } = await pagina(url);
  for (let i = a; i < b; i++) {
    await p.evaluate(t => window.render(t), i / fps);
    fs.writeFileSync(path.join(dir, String(i).padStart(5, '0') + '.jpg'), await p.screenshot({ type: 'jpeg', quality: 95 }));
    if ((i - a) % 150 === 0) console.log(`  [${a}-${b}] ${i - a}/${b - a}`);
  }
  await br.close();
}

(async () => {
  if (process.argv[2] === '--trabajador') { await trabajador(process.argv[3], +process.argv[4], +process.argv[5], process.argv[6], +process.argv[7]); return; }
  const f = process.argv[2]; if (!['h', 'v', 'b'].includes(f)) { console.error('Uso: node render.js h|v|b [carpeta]'); process.exit(1); }
  const nombre = process.argv[3] || 'creadores', DIR = path.join(__dirname, '..', nombre);
  const salida = path.join(DIR, `lurveta-${nombre}-${{ v: 'vertical', h: 'horizontal', b: 'bucle' }[f]}.mp4`), tmp = salida.replace('.mp4', '.sin-audio.mp4');
  const srv = await servidor(), url = `http://127.0.0.1:${srv.address().port}/marketing/${nombre}/video.html?v=${{ v: 1, h: 0, b: 2 }[f]}${process.env.EXTRA || ''}`;
  const { b, p } = await pagina(url), dur = await p.evaluate(() => window.DURACION), fps = await p.evaluate(() => window.FPS || 30);
  if (process.env.PREVIEW) {
    const dir = path.join(DIR, 'previas'); fs.mkdirSync(dir, { recursive: true });
    for (const t of process.env.PREVIEW.split(',').map(Number)) { await p.evaluate(t => window.render(t), t); await p.screenshot({ path: path.join(dir, `${f}-${t.toFixed(2).padStart(5, '0')}.png`) }); }
    await b.close(); srv.close(); return;
  }
  await b.close();
  if (!process.env.SOLO_AUDIO) {
    const total = Math.round(dur * fps), n = +(process.env.WORKERS || Math.max(1, Math.min(4, os.cpus().length))), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lurveta-')), t0 = Date.now();
    await Promise.all(Array.from({ length: n }, (_, k) => new Promise((ok, no) => {
      const h = spawn('node', [__filename, '--trabajador', url, Math.floor(total * k / n), Math.floor(total * (k + 1) / n), dir, fps], { stdio: 'inherit' }); h.on('close', c => c ? no(new Error('trabajador ' + k)) : ok());
    })));
    console.log(`Cuadros listos en ${((Date.now() - t0) / 60000).toFixed(1)} min. Codificando…`);
    execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', String(fps), '-i', path.join(dir, '%05d.jpg'), '-vf', 'scale=out_color_matrix=bt709:out_range=tv', '-c:v', 'libx264', '-preset', 'slow', '-crf', '19', '-pix_fmt', 'yuv420p', '-profile:v', 'high', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', tmp]);
    fs.rmSync(dir, { recursive: true, force: true });
  }
  srv.close();
  const wav = path.join(DIR, 'sonido.wav');
  if (!fs.existsSync(wav) || process.env.SOLO_AUDIO) execFileSync('node', [path.join(DIR, 'audio.js'), wav], { stdio: 'inherit' });
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', tmp, '-i', wav, '-map', '0:v', '-map', '1:a', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '256k', '-t', String(dur), '-movflags', '+faststart', salida]);
  console.log('Listo:', salida);
})();
