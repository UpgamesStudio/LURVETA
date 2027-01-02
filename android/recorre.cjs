// Maneja la APK real: toca la pantalla por adb y mira la página por dentro, cuadro por cuadro
const fs = require('fs'), { execSync, spawn } = require('child_process'), S = process.argv[2], ADB = process.env.ADB, sh = c => execSync(`${ADB} ${c}`, { encoding: 'utf8', maxBuffer: 1e8 }), espera = ms => new Promise(k => setTimeout(k, ms));
(async () => {
  let t; for (let i = 0; i < 20 && !t; i++) { try { t = (await (await fetch('http://127.0.0.1:9222/json')).json()).find(x => x.type === 'page'); } catch (_) { } if (!t) await espera(1000); }
  if (!t) return console.log('sin página');
  const w = new WebSocket(t.webSocketDebuggerUrl); await new Promise(k => w.onopen = k); let n = 0; const p = new Map(); w.onmessage = m => { const d = JSON.parse(m.data); if (p.has(d.id)) { p.get(d.id)(d); p.delete(d.id); } };
  const cdp = (method, params = {}) => new Promise(k => { p.set(++n, k); w.send(JSON.stringify({ id: n, method, params })); }), ev = async f => { const r = await cdp('Runtime.evaluate', { expression: `(${f})()`, awaitPromise: true, returnByValue: true }); if (r.result.exceptionDetails) console.log('ERROR', JSON.stringify(r.result.exceptionDetails).slice(0, 300)); return r.result.result && r.result.result.value; };
  console.log(await ev(() => JSON.stringify([navigator.userAgent, innerWidth, innerHeight, devicePixelRatio, document.body.innerText.slice(0, 80)])));
  await ev(() => { const [u, c] = document.querySelectorAll('input'); u.value = 'valentina'; c.value = 'x'.repeat(10); for (const x of [u, c]) x.dispatchEvent(new Event('input', { bubbles: true })); [...document.querySelectorAll('button')].find(b => /^Entrar/.test(b.textContent)).click(); });
  await espera(3500); console.log(await ev(() => document.querySelector('.ob-pantalla').dataset.pantalla + ' · ' + document.body.innerText.slice(0, 60)));
  await ev(() => { if (document.querySelector('.ob-pantalla').dataset.pantalla !== 'inicio') window.nexaAtras(); }); await espera(2000);
  // Testigo: en cada cuadro, qué pantallas hay, con qué opacidad, dónde está el campo y cuánto mide la app
  await ev(() => { const L = window.__L = []; let a = 0; const f = x => { const P = [...document.querySelectorAll('.ob-pantalla')]; L.push({ t: Math.round(x), d: Math.round(x - a), alto: Math.round(document.getElementById('app').clientHeight), p: P.map(y => { const c = y.querySelector('.ob-campo, .ob-escribe, .ob-conv'), r = c && c.getBoundingClientRect(); return [y.dataset.pantalla, y.style.opacity === '' ? 1 : +y.style.opacity, r ? Math.round(r.top) : null, Math.round(y.scrollTop)]; }) }); a = x; requestAnimationFrame(f); }; requestAnimationFrame(f); });
  const dp = await ev(() => devicePixelRatio), toca = async q => { const r = await ev(`() => { const e = ${q}; if (!e) return null; const r = e.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }`); if (!r) return console.log('no está:', q); sh(`shell input tap ${Math.round(r[0] * dp)} ${Math.round(r[1] * dp) + 128}`); };
  const marca = m => ev(`() => { window.__L.push({ marca: ${JSON.stringify(m)}, t: Math.round(performance.now()) }); }`);
  const rec = spawn(ADB, ['shell', 'screenrecord', '--bit-rate', '16000000', '--time-limit', '60', '/sdcard/v.mp4']); await espera(1500);
  await marca('tocar el campo'); await toca(`document.querySelector('.ob-campo-t')`); await espera(3000); sh(`exec-out screencap -p > ${S}/teclado.png`);
  sh('shell input text hola'); await espera(700); await marca('enviar hola'); await toca(`document.querySelector('.ob-escribe button')`); await espera(5000); sh(`exec-out screencap -p > ${S}/chat-1.png`);
  await marca('tocar el campo otra vez'); await toca(`document.querySelector('.ob-campo-t')`); await espera(3000);
  sh('shell input text que%sllevo%sal%sparamo'); await espera(700); await marca('enviar segundo'); await toca(`document.querySelector('.ob-escribe button')`); await espera(5000); sh(`exec-out screencap -p > ${S}/chat-2.png`);
  await marca('tocar el campo tercera'); await toca(`document.querySelector('.ob-campo-t')`); await espera(2500); await marca('atrás cierra teclado'); sh('shell input keyevent 4'); await espera(1800); await marca('atrás al dial'); sh('shell input keyevent 4'); await espera(2500);
  fs.writeFileSync(`${S}/cuadros.json`, JSON.stringify(await ev(() => window.__L)));
  sh('shell pkill -INT screenrecord'); await espera(2500); sh(`pull /sdcard/v.mp4 ${S}/video.mp4`); w.close(); process.exit(0);
})().catch(e => { console.log('FALLÓ', e.message.slice(0, 400)); process.exit(0); });
