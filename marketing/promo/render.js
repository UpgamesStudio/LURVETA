#!/usr/bin/env node
/**
 * Graba el video promocional cuadro a cuadro (3840×2160, 24 fps) en paralelo y le pone el sonido (audio.js).
 *   node render.js                         todo → lurveta-promo-4k.mp4 (+ versión 1080p con subtítulos y versión sin voz)
 *   PREVIEW="8.2,14.6,40" node render.js   solo esos instantes como PNG en previas/ (1920×1080)
 *   ESCALA=1 node render.js                graba a 1920×1080 en vez de 4K
 *   SOLO_AUDIO=1 node render.js            rehace el sonido sobre el video ya grabado (.sin-audio.mp4)
 * Sirve el repositorio por HTTP (el video carga el logotipo, capturas y portadas de otras carpetas). Necesita Playwright y ffmpeg.
 * Antes: python3 locucion.py --voces <carpeta>  (voz.wav, subtitulos.srt)
 */
'use strict';
const { chromium } = require('playwright');
const { spawn, execFileSync } = require('child_process');
const http = require('http'), path = require('path'), fs = require('fs'), os = require('os');
const RAIZ = path.resolve(__dirname, '..', '..');
const TIPOS = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.otf': 'font/otf', '.woff2': 'font/woff2' };
const ESCALA = +(process.env.ESCALA || 2);

function servidor() {
  return new Promise(ok => {
    const s = http.createServer((q, r) => {
      const f = path.join(RAIZ, decodeURIComponent(q.url.split('?')[0]));
      if (!f.startsWith(RAIZ) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); }
      r.writeHead(200, { 'Content-Type': TIPOS[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r);
    }).listen(0, '127.0.0.1', () => ok(s));
  });
}
async function pagina(url, escala) {
  const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: escala });
  p.on('pageerror', e => console.error('ERROR página:', e.message)); p.on('console', m => { if (m.type() === 'error') console.error('consola:', m.text()); });
  await p.goto(url); await p.evaluate(() => window.listo); return { b, p };
}

async function trabajador(url, a, b, dir, fps) {
  const { b: br, p } = await pagina(url, ESCALA);
  for (let i = a; i < b; i++) {
    await p.evaluate(t => window.render(t), i / fps);
    fs.writeFileSync(path.join(dir, String(i).padStart(5, '0') + '.jpg'), await p.screenshot({ type: 'jpeg', quality: 93 }));
    if ((i - a) % 120 === 0) console.log(`  [${a}-${b}] ${i - a}/${b - a}`);
  }
  await br.close();
}
const ff = args => execFileSync('ffmpeg', ['-y', '-loglevel', 'error', ...args], { stdio: 'inherit' });

(async () => {
  if (process.argv[2] === '--trabajador') { await trabajador(process.argv[3], +process.argv[4], +process.argv[5], process.argv[6], +process.argv[7]); return; }
  const fps = +(process.env.FPS || 24), salida = path.resolve(process.argv[2] || path.join(__dirname, 'lurveta-promo-4k.mp4'));
  const tmp = salida.replace(/\.mp4$/, '.sin-audio.mp4');
  const srv = await servidor(), url = `http://127.0.0.1:${srv.address().port}/marketing/promo/video.html`;
  const { b, p } = await pagina(url, 1);
  const dur = await p.evaluate(() => window.DURACION), cues = await p.evaluate(() => window.SFX);
  fs.writeFileSync(path.join(__dirname, 'sfx.json'), JSON.stringify(cues, null, 0));
  if (process.env.PREVIEW) {
    const dir = path.join(__dirname, 'previas'); fs.mkdirSync(dir, { recursive: true });
    for (const t of process.env.PREVIEW.split(',').map(Number)) { await p.evaluate(t => window.render(t), t); await p.screenshot({ path: path.join(dir, `p-${t.toFixed(2).padStart(5, '0')}.png`) }); }
    await b.close(); srv.close(); return;
  }
  await b.close();
  if (!process.env.SOLO_AUDIO) {
    const total = Math.round(dur * fps), n = +(process.env.WORKERS || Math.max(1, Math.min(4, os.cpus().length)));
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lurveta-promo-')), t0 = Date.now();
    console.log(`Grabando ${total} cuadros (${1920 * ESCALA}×${1080 * ESCALA}) con ${n} procesos en ${dir}`);
    await Promise.all(Array.from({ length: n }, (_, k) => new Promise((ok, no) => {
      const a = Math.floor(total * k / n), z = Math.floor(total * (k + 1) / n);
      const h = spawn('node', [__filename, '--trabajador', url, a, z, dir, fps], { stdio: 'inherit' }); h.on('close', c => c ? no(new Error('trabajador ' + k)) : ok());
    })));
    console.log(`Cuadros listos en ${((Date.now() - t0) / 60000).toFixed(1)} min. Codificando…`);
    ff(['-framerate', String(fps), '-i', path.join(dir, '%05d.jpg'), '-c:v', 'libx264', '-preset', 'medium', '-crf', '17', '-pix_fmt', 'yuv420p', '-profile:v', 'high', '-r', String(fps), tmp]);
    fs.rmSync(dir, { recursive: true, force: true });
  }
  srv.close();
  const srt = path.join(__dirname, 'subtitulos.srt'), conVoz = path.join(__dirname, 'sonido.wav'), sinVoz = path.join(__dirname, 'sonido-sin-voz.wav');
  execFileSync('node', [path.join(__dirname, 'audio.js'), conVoz, String(dur)], { stdio: 'inherit' });
  execFileSync('node', [path.join(__dirname, 'audio.js'), sinVoz, String(dur), 'sin-voz'], { stdio: 'inherit' });
  // Máster: video + sonido + subtítulos como pista (se activan en el reproductor)
  ff(['-i', tmp, '-i', conVoz, '-i', srt, '-map', '0:v', '-map', '1:a', '-map', '2:s', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '256k', '-ar', '48000', '-c:s', 'mov_text',
    '-metadata:s:a:0', 'language=spa', '-metadata:s:s:0', 'language=spa', '-t', String(dur), '-movflags', '+faststart', salida]);
  // Sin voz (para grabar una locución humana encima)
  ff(['-i', tmp, '-i', sinVoz, '-map', '0:v', '-map', '1:a', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '256k', '-ar', '48000', '-t', String(dur), '-movflags', '+faststart', salida.replace(/\.mp4$/, '-sin-voz.mp4')]);
  // Redes: 1080p con los subtítulos quemados (alto contraste, abajo, fuera de la interfaz)
  const estilo = 'FontName=Inter,FontSize=11,PrimaryColour=&H00F6F7F5,BorderStyle=3,OutlineColour=&H40050706,BackColour=&H40050706,Outline=5,Shadow=0,MarginV=9';
  ff(['-i', salida, '-vf', `scale=1920:1080:flags=lanczos,subtitles=${srt.replace(/([:\\'])/g, '\\$1')}:force_style='${estilo}'`, '-map', '0:v', '-map', '0:a', '-c:v', 'libx264', '-preset', 'medium', '-crf', '18', '-pix_fmt', 'yuv420p',
    '-c:a', 'copy', '-movflags', '+faststart', salida.replace(/-4k\.mp4$|\.mp4$/, '-1080p-subtitulado.mp4')]);
  console.log('Listo:', salida);
})();
