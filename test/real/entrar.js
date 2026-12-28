#!/usr/bin/env node
/**
 * Entrar y volver a donde estabas (API simulada, celular):
 *  - Business sin sesión → login → la misma vista del panel; con la sesión caducada no queda dando vueltas
 *  - login: ?volver solo acepta páginas de Lurveta; un solo «¿Olvidaste tu contraseña?», que sigue abriendo la recuperación
 *  - El ojo de la contraseña: la muestra y la oculta con el dedo y el teclado, sin enviar nada
 *  - Academy: los contadores dicen «1 módulo», «1 sesión»…
 * Uso: node test/real/entrar.js   (CAPTURAS=dir · RAIZ=otra copia del repo, para comparar)
 */
'use strict';
const path = require('path'), fs = require('fs');
const { navegador, contador, servirRaiz, esErrorSandboxPlaywright } = require('./util');
const espera = ms => new Promise(r => setTimeout(r, ms));
const CAPT = process.env.CAPTURAS;
const FUERA = ['https://malo.test/', '//malo.test', '/\\malo.test', 'javascript:alert(1)', './/malo.test', './public/../../malo.test', './public/business.html#https://malo.test', './public/business.html?x=https://malo.test',
  '\n./public/business.html', './public/business.html\n//malo.test', 'https:malo.test', './public/%2f%2fmalo.test/a.html', './@malo.test', './public/x.html.malo.test/'];

(async () => {
  const C = contador('Entrar y volver a donde estabas; contadores de Academy');
  const web = await servirRaiz(process.env.RAIZ || undefined), b = await navegador(), err = [];
  const json = (r, status, d) => r.fulfill({ status, headers: { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*', 'Access-Control-Allow-Methods': '*' }, json: d });
  const curso = (slug, n) => ({ slug, titulo: n === 1 ? 'Curso corto' : 'Curso largo', descripcion: '', lenguaje: 'python', lenguajeNombre: 'Python', dificultad: 'inicial', modulos: n, sesiones: n, gratis: n, precioUC: 650, identidad: { color: '#F2A65A' } });
  async function nuevo({ sesion = {} } = {}) {
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
    // El panel de Business usa el mismo origen en local y el login, api.lurveta.com: aquí se responde a los dos
    await ctx.route(u => u.hostname === 'api.lurveta.com' || (u.origin === web.url && /^\/(auth|business|academy|errores|notificaciones|usuarios)\//.test(u.pathname)), r => {
      const u = new URL(r.request().url()), m = r.request().method();
      if (m === 'OPTIONS') return json(r, 200, {});
      if (u.pathname === '/auth/login') return json(r, 200, { success: true, token: 'x'.repeat(40), usuario: 'ana', datosUsuario: { usuario: 'ana' } });
      if (u.pathname.startsWith('/business/') && !/x{40}/.test(r.request().headers().authorization || '')) return json(r, 401, { success: false, code: 'TOKEN_EXPIRED', error: 'Sesión vencida' });
      const ws = { id: 'w1', nombre: 'Estudio Ana', estado: 'activo' };
      if (u.pathname === '/business/me') return json(r, 200, { success: true, modo: 'business', rev: 1, workspace: ws, espacios: [{ ...ws, rol: 'propietario' }], invitaciones: 0 });
      if (u.pathname === '/business/ws/w1') return json(r, 200, { success: true, workspace: ws, rol: 'propietario', usuario: 'ana', permisos: ['miembros.ver', 'plan.ver'], roles: [{ id: 'propietario', nombre: 'Propietario' }], matriz: [] });
      if (u.pathname === '/business/invitaciones') return json(r, 200, { success: true, invitaciones: [], transferencias: [] });
      if (u.pathname === '/business/ws/w1/miembros') return json(r, 200, { success: true, miembros: [{ id: 'propietario', usuario: 'ana', rol: 'propietario', estado: 'activo', desde: '2026-12-01T00:00:00.000Z' }] });
      if (u.pathname === '/business/ws/w1/equipos') return json(r, 200, { success: true, equipos: [] });
      if (u.pathname === '/academy/catalogo') return json(r, 200, { success: true, cursos: [curso('corto', 1), curso('largo', 2)], rutas: [], precioUC: 650, planes: [] });
      if (u.pathname.startsWith('/academy/cursos/')) { const n = u.pathname.endsWith('corto') ? 1 : 2; return json(r, 200, { success: true, curso: { ...curso(n === 1 ? 'corto' : 'largo', n), niveles: [], aprenderas: [], requisitos: [], tecnologias: [] }, acceso: { precioUC: 650, planes: [] }, progreso: null, siguiente: null, entregas: [], evaluaciones: [], recursos: [], certificacion: { estado: null, aviso: '', requisitos: { notaMinima: 70, proyectosModulo: 'entregados' } },
        temario: [{ clave: 'm01', titulo: 'Primeros pasos', sesiones: Array.from({ length: n }, (_, i) => ({ clave: 's' + i, titulo: 'Sesión ' + (i + 1), gratis: true })) }] }); }
      return json(r, 404, { success: false });
    });
    await ctx.route(u => ['fonts.googleapis.com', 'fonts.gstatic.com', 'unpkg.com'].includes(u.hostname), r => process.env.FUENTES ? fetch(r.request().url(), { headers: { 'User-Agent': 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/130 Safari/537.36' } }).then(async x => r.fulfill({ status: x.status, headers: { 'Content-Type': x.headers.get('content-type') || '', 'Access-Control-Allow-Origin': '*' }, body: Buffer.from(await x.arrayBuffer()) })).catch(() => r.abort()) : r.abort());
    const p = await ctx.newPage(); p.on('pageerror', e => { if (!esErrorSandboxPlaywright(e)) err.push(e.message); });
    if (Object.keys(sesion).length) { await p.goto(web.url + '/public/offline.html'); await p.evaluate(s => Object.entries(s).forEach(([k, v]) => localStorage.setItem(k, v)), sesion); }
    const foto = async n => { if (CAPT) { await espera(1200); await p.screenshot({ path: path.join(CAPT, n + '.png') }); } };
    return { ctx, p, foto, ruta: () => { const u = new URL(p.url()); return u.pathname + u.search + u.hash; } };
  }
  const entrar = async x => { await x.p.fill('#user', 'ana'); await x.p.fill('#pass', 'clave-de-prueba'); await x.p.click('#btnAction'); };
  const enlace = x => x.p.waitForSelector('#lvp-main a.lvp-pri', { timeout: 8000 });
  if (CAPT) fs.mkdirSync(CAPT, { recursive: true });
  try {
    C.seccion('Business');
    let x = await nuevo();
    await x.p.goto(web.url + '/public/business.html#equipo'); await (await enlace(x)).click(); await x.p.waitForURL(/login\.html/);
    C.prueba('«Iniciar sesión» lleva al login con la vista en la que estabas', new URL(x.p.url()).searchParams.get('volver') === './public/business.html?vista=equipo', x.ruta());
    await entrar(x); await x.p.waitForURL(u => !/login\.html/.test(u.pathname), { timeout: 8000 }).catch(() => {}); await espera(900);
    C.prueba('al entrar vuelve a esa vista del panel, con la dirección limpia', x.ruta() === '/public/business.html#equipo' && await x.p.locator('#lvp-titulo', { hasText: 'Equipo' }).count() === 1, x.ruta());
    await x.foto('business-al-entrar'); await x.ctx.close();
    x = await nuevo();
    await x.p.goto(web.url + '/public/business.html'); await enlace(x);
    C.prueba('sin vista: vuelve al panel', await x.p.getAttribute('#lvp-main a.lvp-pri', 'href') === '/login.html?volver=.%2Fpublic%2Fbusiness.html', await x.p.getAttribute('#lvp-main a.lvp-pri', 'href'));
    await x.p.goto(web.url + '/public/business.html?vista=' + encodeURIComponent('"><img src=x onerror=alert(1)>')); await enlace(x);
    C.prueba('una ?vista= rara se descarta', x.ruta() === '/public/business.html', x.ruta()); await x.ctx.close();
    for (const [n, sesion] of [['sesión caducada', { token: 'viejo-token-que-ya-no-sirve', user_admin: 'ana' }], ['queda el usuario sin sesión', { user_admin: 'ana' }]]) {
      x = await nuevo({ sesion });
      await x.p.goto(web.url + '/public/business.html#plan'); await (await enlace(x)).click(); await espera(1200);
      C.prueba(`${n}: el login deja entrar, sin devolverte de inmediato`, /^\/login\.html/.test(x.ruta()) && await x.p.isVisible('#pass'), x.ruta());
      if (/^\/login/.test(x.ruta())) { await entrar(x); await x.p.waitForURL(u => /business/.test(u.pathname), { timeout: 8000 }).catch(() => {}); await espera(500); }
      C.prueba(`${n}: y vuelve a la vista`, x.ruta() === '/public/business.html#plan', x.ruta()); await x.ctx.close();
    }
    C.seccion('?volver solo dentro de Lurveta');
    x = await nuevo(); const pasan = [];
    for (const v of FUERA) { await x.p.goto(web.url + '/login.html?volver=' + encodeURIComponent(v)); if (await x.p.evaluate(() => window.UG_VOLVER) !== './public/biblioteca.html') pasan.push(v); }
    C.prueba(`${FUERA.length} direcciones de fuera o manipuladas → la biblioteca`, !pasan.length, pasan.join(' · '));
    await x.p.goto(web.url + '/login.html?volver=' + encodeURIComponent('https://malo.test/')); await entrar(x); await x.p.waitForURL(u => /biblioteca/.test(u.pathname), { timeout: 8000 }).catch(() => {});
    C.prueba('entrar con una de ellas termina en la biblioteca', new URL(x.p.url()).origin === web.url && /biblioteca/.test(x.ruta()), x.p.url()); await x.ctx.close();
    C.seccion('Ver la contraseña');
    x = await nuevo(); const envios = []; x.p.on('request', r => /\/auth\/(login|register|reset-password)/.test(r.url()) && envios.push(r.url()));
    await x.p.goto(web.url + '/login.html'); await x.p.fill('#user', 'ana'); await x.p.fill('#pass', 'Clave-de-prueba'); await x.foto('ojo-oculta');
    const ojo = x.p.getByRole('button', { name: 'Mostrar la contraseña' }), estado = () => x.p.evaluate(() => { const c = document.getElementById('pass'), o = c.nextElementSibling; return [c.type, o.getAttribute('aria-pressed'), c.value, document.activeElement.id, c.selectionStart].join(); });
    C.prueba('empieza oculta, con un solo ojo a la vista', await ojo.count() === 1 && /^password,false,/.test(await estado()), await estado());
    await x.p.evaluate(() => document.getElementById('pass').setSelectionRange(5, 5)); await ojo.click(); await x.foto('ojo-visible');
    C.prueba('al tocarlo se ve, y el teclado y el cursor siguen donde estaban', await estado() === 'text,true,Clave-de-prueba,pass,5', await estado());
    await ojo.click(); C.prueba('otra vez: se oculta', await estado() === 'password,false,Clave-de-prueba,pass,5', await estado());
    await x.p.keyboard.press('Tab'); await x.p.keyboard.press('Space'); await espera(100);
    C.prueba('con el teclado: Tab llega al ojo y Espacio la muestra', /^text,true/.test(await estado()), await estado());
    await x.p.keyboard.press('Enter'); await espera(300); C.prueba('Intro sobre el ojo la oculta y no envía el formulario', /^password,false/.test(await estado()) && !envios.length, await estado() + envios.join());
    const caja = await ojo.boundingBox(); C.prueba('se toca fácil: 44 px o más', caja.width >= 44 && caja.height >= 44, JSON.stringify(caja));
    await ojo.click(); await x.p.click('#av3-crear'); C.prueba('al pasar a «Crear cuenta» queda oculta', /^password,false/.test(await estado()), await estado());
    await x.p.fill('#user', 'ana_nueva'); await x.p.fill('#email', 'ana@ejemplo.test'); await x.p.fill('#pass', 'Clave-de-prueba'); await ojo.click(); await x.foto('ojo-crear-cuenta'); C.prueba('y ahí también se puede ver', /^text,true/.test(await estado()), await estado());
    await x.p.goto(web.url + '/login.html?reset_token=abc'); await x.p.fill('#new-pass', 'Clave-nueva'); await ojo.first().click();
    C.prueba('en «Nueva contraseña», cada campo tiene el suyo', await ojo.count() === 2 && await x.p.getAttribute('#new-pass', 'type') === 'text' && await x.p.getAttribute('#new-pass2', 'type') === 'password');
    await x.p.goto(web.url + '/login.html'); await x.p.fill('#user', 'ana'); await x.p.fill('#pass', 'clave-de-prueba'); await ojo.click(); await x.p.click('#btnAction');
    C.prueba('al enviar vuelve a ocultarse, y entra', await x.p.getAttribute('#pass', 'type') === 'password' && await x.p.waitForURL(u => /biblioteca/.test(u.pathname), { timeout: 8000 }).then(() => true, () => false)); await x.ctx.close();
    C.seccion('Recuperar la contraseña');
    x = await nuevo(); await x.p.goto(web.url + '/login.html'); await espera(400); await x.foto('login');
    const n = await x.p.locator('#login-container a:visible', { hasText: '¿Olvidaste tu contraseña?' }).count();
    C.prueba('«¿Olvidaste tu contraseña?» sale una sola vez', n === 1, n);
    await x.p.click('#forgot-link'); C.prueba('abre la recuperación', await x.p.isVisible('#forgot-email') && !await x.p.isVisible('#pass')); await x.foto('login-recuperar');
    await x.p.click('#back-to-login'); C.prueba('«Volver a entrar» la deja otra vez', await x.p.isVisible('#forgot-link') && await x.p.isVisible('#pass'));
    await x.p.click('#av3-crear'); C.prueba('al crear cuenta no sale', !await x.p.isVisible('#forgot-link') && await x.p.isVisible('#email'));
    await x.p.click('#toggle-mode'); C.prueba('y al volver a «Entrar» sí', await x.p.isVisible('#forgot-link'));
    await x.p.goto(web.url + '/login.html?reset_token=abc'); C.prueba('el enlace del correo abre «Nueva contraseña» sin él', await x.p.isVisible('#reset-btn') && !await x.p.isVisible('#forgot-link')); await x.ctx.close();
    C.seccion('Academy');
    x = await nuevo(); await x.p.goto(web.url + '/public/academy.html'); await x.p.waitForSelector('.ac-curso'); const t = await x.p.$$eval('.ac-curso', s => s.map(e => e.innerText.replace(/\s+/g, ' ')));
    C.prueba('catálogo: «1 módulo · 1 sesión gratis» y «2 módulos · 2 sesiones gratis»', /1 módulo · 1 sesión gratis/.test(t[0]) && /2 módulos · 2 sesiones gratis/.test(t[1]), t.join(' | '));
    await x.p.evaluate(() => document.getElementById('catalogo').scrollIntoView()); await x.foto('academy-catalogo');
    for (const [slug, lead, mod, bot] of [['corto', /1 módulo · 1 sesión(?!e)/, /1 sesión(?!e)/, /\(1 sesión\)/], ['largo', /2 módulos · 2 sesiones/, /2 sesiones/, /\(2 sesiones\)/]]) {
      await x.p.goto(web.url + '/public/academy.html?c=' + slug); await x.p.waitForSelector('.ac-ficha', { timeout: 8000 }).catch(e => { throw new Error(err.join(' | ') || e.message); });
      const q = await x.p.evaluate(() => [document.querySelector('.ac-ficha-h').innerText, document.querySelector('.ac-mod summary small').innerText, document.querySelector('.ac-ficha').innerText]);
      C.prueba(`curso ${slug}: encabezado, módulo y botón concuerdan`, lead.test(q[0]) && mod.test(q[1]) && bot.test(q[2]), JSON.stringify(q).slice(0, 380));
      if (slug === 'corto') await x.foto('academy-curso');
    }
    const cuantos = await x.p.evaluate(() => window.AcademyApp.cuantos && [0, 1, '1', 2].map(k => window.AcademyApp.cuantos(k, 'turno', 'turnos')).join());
    C.prueba('0 turnos, 1 turno, 2 turnos', cuantos === '0 turnos,1 turno,1 turno,2 turnos', cuantos); await x.ctx.close();
    C.prueba('sin errores de JavaScript', !err.filter(e => e !== 'undefined').length, err.join(' | '));
  } finally { await b.close(); web.cerrar(); }
  process.exit(C.fin() ? 1 : 0);
})().catch(e => { console.error('FALLO', e); process.exit(1); });
