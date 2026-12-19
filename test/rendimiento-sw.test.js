'use strict';
// El service worker sirve del caché los JS/CSS propios con ?v= y los revalida en segundo plano;
// los que no llevan versión siguen yendo primero a la red.
const assert = require('assert');
const fs = require('fs');
const vm = require('vm');

const codigo = fs.readFileSync('service-worker.js', 'utf8');

function entorno({ red }) {
  const almacen = new Map();   // nombre de caché → Map(url → Response)
  const abrir = nombre => {
    if (!almacen.has(nombre)) almacen.set(nombre, new Map());
    const m = almacen.get(nombre);
    return {
      match: async (req, o = {}) => {
        const u = typeof req === 'string' ? req : req.url;
        if (m.has(u)) return m.get(u).clone();
        if (o.ignoreSearch) for (const [k, v] of m) if (k.split('?')[0] === u.split('?')[0]) return v.clone();
        return undefined;
      },
      put: async (req, res) => { m.set(typeof req === 'string' ? req : req.url, res); },
      add: async () => {}, keys: async () => [...m.keys()], delete: async k => m.delete(k),
    };
  };
  const oyentes = {};
  const pedidas = [];
  const ctx = {
    console: { log() {}, warn() {} }, URL, Response, Headers, Request, Promise, setTimeout,
    importScripts() {},
    caches: {
      open: async n => abrir(n),
      match: async (req, o) => { for (const n of almacen.keys()) { const r = await abrir(n).match(req, o); if (r) return r; } },
      keys: async () => [...almacen.keys()], delete: async n => almacen.delete(n),
    },
    fetch: async req => { const u = typeof req === 'string' ? req : req.url; pedidas.push(u); return red(u); },
    clients: { claim: async () => {}, matchAll: async () => [] },
  };
  ctx.self = { location: { origin: 'https://lurveta.com', href: 'https://lurveta.com/service-worker.js' }, addEventListener: (t, f) => { oyentes[t] = f; }, skipWaiting() {}, registration: {} };
  ctx.addEventListener = ctx.self.addEventListener;
  vm.createContext(ctx);
  vm.runInContext(codigo, ctx, { filename: 'service-worker.js' });
  async function pedir(url, destino) {
    let respuesta, pendientes = [];
    const req = { url, method: 'GET', mode: 'no-cors', destination: destino, credentials: 'same-origin', headers: new Headers() };
    oyentes.fetch({ request: req, respondWith: p => { respuesta = p; }, waitUntil: p => pendientes.push(p) });
    const r = await respuesta;
    await Promise.all(pendientes);
    return r;
  }
  return { pedir, pedidas, abrir, almacen };
}

(async () => {
  const VERSION = codigo.match(/const CACHE_VERSION\s*=\s*'([^']+)'/)[1];
  let cuerpo = 'v1';
  const e = entorno({ red: async () => new Response(cuerpo, { status: 200 }) });

  // 1) Sin copia: espera a la red y guarda la versión exacta
  let r = await e.pedir('https://lurveta.com/public/script.js?v=abc', 'script');
  assert.equal(await r.text(), 'v1');
  assert.equal(e.pedidas.length, 1);

  // 2) Con copia: responde al instante con la copia y la actualiza en segundo plano
  cuerpo = 'v2';
  r = await e.pedir('https://lurveta.com/public/script.js?v=abc', 'script');
  assert.equal(await r.text(), 'v1', 'la copia del caché se sirve sin esperar a la red');
  assert.equal(e.pedidas.length, 2, 'y se revalida en segundo plano');
  r = await e.pedir('https://lurveta.com/public/script.js?v=abc', 'script');
  assert.equal(await r.text(), 'v2', 'la siguiente visita recibe la copia revalidada');
  assert.ok(e.almacen.has(`${VERSION}-static`));

  // 3) Una versión nueva (?v= distinto, como tras un despliegue) nunca recibe la copia vieja
  cuerpo = 'nuevo';
  r = await e.pedir('https://lurveta.com/public/script.js?v=def', 'script');
  assert.equal(await r.text(), 'nuevo');

  // 4) Sin versión: siempre a la red primero (como antes)
  cuerpo = 'a';
  await e.pedir('https://lurveta.com/public/upgames-blog-imagen.js', 'script');
  cuerpo = 'b';
  r = await e.pedir('https://lurveta.com/public/upgames-blog-imagen.js', 'script');
  assert.equal(await r.text(), 'b');

  // 5) Sin conexión y sin copia exacta: otra copia del mismo archivo
  const offline = entorno({ red: async () => { throw new TypeError('sin red'); } });
  await offline.abrir(`${VERSION}-static`).put('https://lurveta.com/public/x.css?v=1', new Response('vieja'));
  r = await offline.pedir('https://lurveta.com/public/x.css?v=2', 'style');
  assert.equal(await r.text(), 'vieja');
  r = await offline.pedir('https://lurveta.com/public/y.css?v=2', 'style');
  assert.equal(r.status, 503);

  console.log('Service worker: JS/CSS con ?v= del caché al instante y revalidados; sin versión, red primero: OK');
})().catch(e => { console.error(e); process.exit(1); });
