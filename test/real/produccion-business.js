#!/usr/bin/env node
/**
 * Verificación de la cuenta profesional EN PRODUCCIÓN (https://lurveta.com + https://api.lurveta.com) con una
 * cuenta de prueba autorizada, por la interfaz real: login.html, perfil, selector, panel Business y vuelta.
 * Con el Service Worker de producción activo. No compra, no publica y no toca saldo: solo cambia la experiencia
 * (Personal/Profesional) de la cuenta de prueba y la deja en Personal al terminar.
 *
 * Credenciales SOLO por entorno (nunca en el código ni en el chat): LURVETA_PRUEBA_USUARIO y LURVETA_PRUEBA_CLAVE.
 * La cuenta no debe tener 2FA. Uso: node test/real/produccion-business.js  (CAPTURAS=dir para guardar capturas)
 */
'use strict';
const path = require('path'), fs = require('fs');
const { navegador, contador } = require('./util');

const WEB = process.env.LURVETA_WEB || 'https://lurveta.com', API = process.env.LURVETA_API || 'https://api.lurveta.com';
const USUARIO = process.env.LURVETA_PRUEBA_USUARIO, CLAVE = process.env.LURVETA_PRUEBA_CLAVE, CAPT = process.env.CAPTURAS;
const espera = ms => new Promise(r => setTimeout(r, ms));

(async () => {
  const C = contador('Producción · cuenta profesional de extremo a extremo');
  // Sin sesión: la API debe pedir sesión (401), no decir que Business está apagado (404 NO_DISPONIBLE)
  const salud = await (await fetch(API + '/salud')).json().catch(() => ({}));
  console.log(`API en producción: ${salud.commit || 'desconocido'}`);
  const anon = await fetch(API + '/business/me');
  const anonD = await anon.json().catch(() => ({}));
  C.prueba('sin sesión, GET /business/me pide sesión (401), no 404 NO_DISPONIBLE', anon.status === 401, `${anon.status} ${JSON.stringify(anonD)}`);
  if (!USUARIO || !CLAVE) { C.prueba('credenciales de la cuenta de prueba (LURVETA_PRUEBA_USUARIO/LURVETA_PRUEBA_CLAVE)', false, 'faltan: no se probó el flujo con sesión'); process.exit(C.fin() ? 1 : 0); }

  const b = await navegador();
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'allow' });
  const errores = [], http = [];
  const vigilar = (p, n) => {
    p.on('pageerror', e => errores.push(`${n}: ${e.message}`));
    p.on('response', r => { const u = r.url(); if (r.status() >= 400 && (u.startsWith(API + '/business') || u.startsWith(API + '/auth'))) http.push(`${n}: ${r.status()} ${r.request().method()} ${u.replace(API, '')}`); });
  };
  const foto = async (p, n) => { if (CAPT) { fs.mkdirSync(CAPT, { recursive: true }); await p.screenshot({ path: path.join(CAPT, n + '.png') }); } };
  const profVisibles = p => p.$$eval('[data-lv-prof]', es => es.filter(e => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0; }).map(e => e.id || (e.textContent || '').trim().slice(0, 30)));
  const yo = p => p.evaluate(async api => { const t = localStorage.getItem('token'); const r = await fetch(api + '/business/me', { cache: 'no-store', headers: { Authorization: 'Bearer ' + t } }); return { status: r.status, d: await r.json().catch(() => ({})) }; }, API);
  const elegir = async (p, modo) => {
    await p.locator('#pf-btn-ajustes').click(); await p.locator('#lvb-menu').click();
    await p.waitForSelector('dialog.lvb-dlg[open]');
    await p.waitForSelector('.lvb-pri:not([disabled]), .lvb-error:not([hidden])', { timeout: 15000 });
    if (await p.isVisible('.lvb-error')) throw new Error('el selector muestra un error: ' + await p.textContent('.lvb-error'));
    await p.check(`input[value="${modo}"]`); await p.click('.lvb-pri');
    await p.waitForSelector(`html[data-experiencia="${modo}"]`, { state: 'attached', timeout: 15000 });
    await p.waitForSelector('dialog.lvb-dlg[open]', { state: 'detached', timeout: 5000 }).catch(() => {});
  };

  let p;
  try {
    // 1. Iniciar sesión (login real)
    p = await ctx.newPage(); vigilar(p, 'biblioteca');
    await p.goto(WEB + '/login.html', { waitUntil: 'domcontentloaded' });
    await p.fill('#user', USUARIO); await p.fill('#pass', CLAVE);
    await Promise.all([p.waitForURL(/biblioteca\.html/, { timeout: 30000 }), p.click('#btnAction')]);
    C.prueba('1 · inicia sesión', true);
    // 2. Abrir el perfil: un inicio de sesión nuevo abre Personal
    await p.waitForSelector('#lvb-menu', { state: 'attached', timeout: 20000 });
    await p.locator('#bottom-nav .nav-tab[data-tab="profile"]').click();
    await espera(1500);
    let e = await yo(p);
    C.prueba('2 · perfil abierto; la sesión nueva empieza en Personal sin herramientas profesionales', e.status === 200 && e.d.modo !== 'business' && !(await profVisibles(p)).length, JSON.stringify({ status: e.status, modo: e.d.modo }));
    // 3-4. Elegir Profesional y guardar
    await elegir(p, 'business');
    e = await yo(p);
    const wsId = e.d.workspace && e.d.workspace.id;
    C.prueba('3-4 · Profesional guardado en el servidor, con espacio', e.d.modo === 'business' && !!wsId, JSON.stringify({ modo: e.d.modo, ws: wsId }));
    // 6a. Herramientas profesionales en el perfil
    C.prueba('6 · perfil profesional: Publicar, Ganancias y Panel profesional', await p.isVisible('#pf-btn-publicar') && await p.isVisible('.pf-acceso:has-text("Ganancias")') && await p.$eval('#lvb-menu-panel', x => x.style.display !== 'none'));
    await foto(p, 'prod-perfil-profesional');
    // 5-6b. Panel Business: todas las pestañas que da el rol cargan sin error
    const panel = await ctx.newPage(); vigilar(panel, 'panel');
    await panel.goto(WEB + '/public/business.html', { waitUntil: 'domcontentloaded' });
    await panel.waitForSelector('.lvp-tabs:not([hidden]) button', { timeout: 20000 });
    const destinos = await panel.$$eval('.lvp-tabs button', bs => bs.map(x => x.dataset.sec));
    // Todas las vistas (las de contexto también); la que tu rol no puede ver vuelve a Inicio sin error
    const secciones = ['resumen', 'servicios', 'seguridad', 'proyectos', 'equipo', 'analitica', 'plan', 'espacio', 'actividad'];
    const malas = [];
    for (const s of secciones) {
      await panel.evaluate(x => { location.hash = x; }, s);
      await espera(1500);
      if (await panel.$('.lvp-aviso.lvp-error:not([hidden]), .lvp-cargando')) malas.push(s);
    }
    C.prueba(`5-6 · panel Business: ${destinos.length} destinos (${destinos.join(', ')}) y ${secciones.length} vistas cargan sin error`, destinos.length >= 4 && !malas.length, malas.join(', '));
    await foto(panel, 'prod-panel');
    await panel.close();
    // 7-8. Volver a Personal: desaparecen las herramientas
    await elegir(p, 'personal');
    e = await yo(p);
    const prof = await profVisibles(p);
    C.prueba('7-8 · Personal guardado y sin herramientas profesionales en pantalla', e.d.modo === 'personal' && !prof.length, prof.join(' | '));
    await foto(p, 'prod-perfil-personal');
    // 9. Reactivar: mismo espacio
    await elegir(p, 'business');
    e = await yo(p);
    C.prueba('9 · reactivar Profesional recupera el mismo espacio', e.d.modo === 'business' && e.d.workspace && e.d.workspace.id === wsId, JSON.stringify(e.d.workspace));
    await elegir(p, 'personal');   // la cuenta de prueba queda en Personal
    // Service Worker: nada de Business ni de sesión en las cachés
    const cacheado = await p.evaluate(async () => { const urls = []; for (const k of await caches.keys()) for (const r of await (await caches.open(k)).keys()) urls.push(r.url); return { sw: !!navigator.serviceWorker.controller, privadas: urls.filter(u => /\/business\/|\/auth\/|\/economia\//.test(u) && !/^\/auth\/users\/public$/.test(new URL(u).pathname)) }; });   // /auth/users/public es pública (API_PUBLICA del SW)
    C.prueba('Service Worker activo y sin respuestas de Business, sesión ni economía en caché', cacheado.sw && !cacheado.privadas.length, JSON.stringify(cacheado));
  } catch (err) { C.prueba('ejecución', false, err.stack); if (p) await foto(p, 'prod-error'); }
  // 10. Sin errores HTTP ni JavaScript relacionados
  const propios = errores.filter(x => /lvb|lvp|LurvetaBusiness|business/i.test(x));
  C.prueba('10 · sin errores HTTP de Business/sesión', !http.length, http.join(' | '));
  C.prueba('10 · sin errores de JavaScript de Business', !propios.length, propios.join(' | '));
  await b.close();
  process.exit(C.fin() ? 1 : 0);
})();
