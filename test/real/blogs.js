#!/usr/bin/env node
/**
 * Lurveta Blogs de extremo a extremo: el servidor REAL (index.js) contra MongoDB real (en memoria).
 * Crea cuentas, blogs, entradas, comentarios y comprueba Premium, avisos a seguidores, el bloque
 * de descarga, la CSP del marco de comentarios y que el botón «Comprar» ya no existe.
 * Uso: node test/real/blogs.js   (necesita: cd test/real && npm install)
 */
'use strict';
const { requerir } = require('./util');
const { MongoMemoryServer } = requerir('mongodb-memory-server');
const { spawn } = require('child_process'); const path = require('path');
const REPO = path.join(__dirname, '..', '..');
const mongoose = require(REPO + '/node_modules/mongoose'); const jwt = require(REPO + '/node_modules/jsonwebtoken'); const bcrypt = require(REPO + '/node_modules/bcryptjs');
const SECRET = 'e2e-secreto-largo-para-pruebas-0123456789abcdef', PORT = 10077, A = `http://127.0.0.1:${PORT}`;
let ok = 0, mal = 0; const prueba = (n, c, extra = '') => { c ? ok++ : mal++; console.log(`${c ? '  ✓' : '  ✗'} ${n}${!c && extra ? ' → ' + extra : ''}`); };
const espera = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const m = await MongoMemoryServer.create(); const uri = m.getUri('upgames');
  const srv = spawn('node', ['index.js'], { cwd: REPO, env: { ...process.env, MONGODB_URI: uri, JWT_SECRET: SECRET, PORT: String(PORT), NODE_ENV: 'development', RAILWAY_PUBLIC_DOMAIN: '', GROQ_API_KEY: '', APP_URL: 'https://lurveta.com', HTTPS_PROXY: '', HTTP_PROXY: '' }, stdio: ['ignore', 'pipe', 'pipe'] });
  let log = ''; srv.stdout.on('data', d => log += d); srv.stderr.on('data', d => log += d);
  for (let i = 0; i < 60; i++) { try { await fetch(A + '/blogs/temas'); break; } catch (_) { await espera(500); } }
  await mongoose.connect(uri); const db = mongoose.connection.db;
  const hash = await bcrypt.hash('x', 4);
  const mkU = (u, extra = {}) => db.collection('usuarios').insertOne({ usuario: u, email: `${u}@t.test`, password: hash, emailVerificado: true, listaSeguidores: [], seguidos: [], saldo: 0, createdAt: new Date(), ...extra });
  await mkU('kale', { listaSeguidores: ['lena', 'kio'] }); await mkU('lena'); await mkU('kio'); await mkU('vip', { planHasta: new Date(Date.now() + 864e6) });
  const tok = u => jwt.sign({ usuario: u, email: `${u}@t.test`, sv: 0 }, SECRET, { expiresIn: '1h' });
  const api = async (ruta, { m = 'GET', u, body } = {}) => { const r = await fetch(A + ruta, { method: m, headers: { 'Content-Type': 'application/json', ...(u ? { Authorization: `Bearer ${tok(u)}` } : {}) }, body: body ? JSON.stringify(body) : undefined }); let d; const t = await r.text(); try { d = JSON.parse(t); } catch (_) { d = t; } return { s: r.status, d }; };
  const juego = (await db.collection('juegos').insertOne({ title: 'Mod de prueba', usuario: 'leo', status: 'aprobado', category: 'Mod', image: 'https://res.cloudinary.com/x/image/upload/a.jpg', link: 'https://x.test', description: 'Mejora el rendimiento', createdAt: new Date() })).insertedId.toString();

  console.log('Privacidad y tamaños de solicitud');
  const registrado = await api('/auth/register', { m: 'POST', body: { usuario: 'correoexistente', email: 'kale@t.test', password: 'clave-de-prueba', legal: { acepto: true, version: 'T9.3-P4.8' } } });
  const registroNuevo = await api('/auth/register', { m: 'POST', body: { usuario: 'altanueva', email: 'alta@t.test', password: 'clave-de-prueba', legal: { acepto: true, version: 'T9.3-P4.8' } } });
  prueba('registro con correo usado y con correo nuevo devuelven la misma respuesta 202, sin token', registrado.s === 202 && registroNuevo.s === 202 && JSON.stringify(registrado.d) === JSON.stringify(registroNuevo.d) && !registroNuevo.d.token, JSON.stringify({ registrado, registroNuevo }));
  const disp = await api('/auth/disponibilidad?usuario=altanueva&email=kale%40t.test');
  prueba('la consulta solo revela el nombre público y el alta pendiente no lo ocupa', disp.d?.usuario?.disponible && !('email' in disp.d), JSON.stringify(disp.d));
  const registro = db.collection('registropendientes');
  const tokenAlta = 'a'.repeat(64);
  const tokenHash = require('node:crypto').createHash('sha256').update(tokenAlta).digest('hex');
  const pendiente = await registro.updateOne({ usuario: 'altanueva' }, { $set: { tokenHash } });
  prueba('el registro nuevo espera verificación', pendiente.modifiedCount === 1 && !(await db.collection('usuarios').findOne({ usuario: 'altanueva' })));
  const confirmacion = await fetch(A + '/auth/verify-email/' + tokenAlta, { redirect: 'manual' });
  prueba('abrir el enlace muestra confirmación y no activa la cuenta', confirmacion.status === 200 && (await confirmacion.text()).includes('Confirmar registro') && !(await db.collection('usuarios').findOne({ usuario: 'altanueva' })));
  const activada = await fetch(A + '/auth/activar-registro', { method: 'POST', headers: { Origin: `http://localhost:${PORT}` }, body: new URLSearchParams({ token: tokenAlta }), redirect: 'manual' });
  prueba('confirmar el registro crea la cuenta verificada', activada.status === 303 && activada.headers.get('location')?.includes('verif=ok') && (await db.collection('usuarios').findOne({ usuario: 'altanueva' }))?.emailVerificado === true);
  const constancia = await db.collection('aceptaciones_legales').findOne({ usuario: 'altanueva' });
  prueba('queda la constancia de los Términos y la Privacidad que aceptó al registrarse', constancia?.uid && constancia.uid === String((await db.collection('usuarios').findOne({ usuario: 'altanueva' }))._id) && constancia.sesion === `registro:${constancia.uid}` && constancia.version === 'T9.3-P4.8' && constancia.terminos === '9.3' && constancia.privacidad === '4.8' && constancia.fecha instanceof Date, JSON.stringify(constancia));
  const altaSinAceptar = await api('/auth/register', { m: 'POST', body: { usuario: 'sinaceptar', email: 'sin@t.test', password: 'clave-de-prueba' } });
  prueba('sin aceptar los Términos no se crea la cuenta', altaSinAceptar.s === 400 && altaSinAceptar.d.code === 'ACEPTACION_EXPLICITA' && !(await registro.findOne({ usuario: 'sinaceptar' })), JSON.stringify(altaSinAceptar.d));
  const sesionWeb = await fetch(A + '/auth/login', { method: 'POST', headers: { Origin: 'https://lurveta.com', 'Content-Type': 'application/json' }, body: JSON.stringify({ usuario: 'altanueva', password: 'clave-de-prueba' }) }).then(r => r.json());
  const datosWeb = sesionWeb.token && jwt.decode(sesionWeb.token);
  prueba('el login web emite un JWT de 24 h sin correo', datosWeb && datosWeb.exp - datosWeb.iat === 86400 && !datosWeb.email);
  const grande = { dato: 'x'.repeat(1100000) };
  const rechazado = await api('/auth/login', { m: 'POST', body: grande });
  prueba('la API ordinaria devuelve 413 para más de 1 MB', rechazado.s === 413 && rechazado.d.code === 'BODY_TOO_LARGE');
  const anonimo = await api('/chat/imagen', { m: 'POST', body: grande });
  prueba('la carga anónima se rechaza con 401', anonimo.s === 401);
  const carga = await api('/chat/imagen', { m: 'POST', u: 'kale', body: grande });
  prueba('la carga autenticada pasa el límite general y llega a la validación de imagen', carga.s === 400 && /imagen/i.test(carga.d.error || ''));

  console.log('Blog y Premium');
  let sinAceptar = await api('/blogs', { m: 'POST', u: 'kale', body: { titulo: 'Sin aceptar', direccion: 'sin-aceptar', tema: 'neon' } });
  prueba('no se crea un blog sin aceptar los términos (400)', sinAceptar.s === 400 && sinAceptar.d.code === 'TERMINOS', JSON.stringify(sinAceptar.d));
  let r = await api('/blogs', { m: 'POST', u: 'kale', body: { titulo: 'Blog de Kale', direccion: 'kale-mods', tema: 'neon', aceptaTerminos: true } });
  prueba('crear blog', r.d.success, JSON.stringify(r.d)); const blog = r.d.blog;
  const reg = await db.collection('blogs').findOne({ direccion: 'kale-mods' });
  prueba('queda registrada la aceptación (versión y fecha)', reg?.terminos?.version === '8.0' && reg.terminos.fecha, JSON.stringify(reg?.terminos));
  r = await api(`/blogs/${blog.id}`, { m: 'PUT', u: 'kale', body: { tema: 'cristal' } });
  prueba('tema Premium rechazado sin Premium (403)', r.s === 403 && r.d.code === 'PREMIUM', `${r.s} ${JSON.stringify(r.d)}`);
  r = await api('/blogs', { m: 'POST', u: 'kale', body: { titulo: 'Otro', direccion: 'kale-dos', tema: 'cristal', aceptaTerminos: true } });
  prueba('crear con tema Premium sin Premium (403)', r.s === 403, `${r.s}`);
  r = await api('/blogs', { m: 'POST', u: 'vip', body: { titulo: 'Blog VIP', direccion: 'vip-blog', tema: 'cristal', aceptaTerminos: true } });
  prueba('Premium sí puede usar Cristal', r.d.success && r.d.blog.tema === 'cristal', JSON.stringify(r.d));
  r = await api('/blogs/mios', { u: 'vip' }); prueba('Premium: máximo 10 blogs', r.d.maximo === 10 && r.d.premium === true, JSON.stringify(r.d).slice(0, 120));
  r = await api('/blogs/mios', { u: 'kale' }); prueba('Gratis: máximo 3 blogs', r.d.maximo === 3 && r.d.premium === false);

  console.log('Entrada con descarga y aviso a seguidores');
  r = await api(`/blogs/${blog.id}/entradas`, { m: 'POST', u: 'kale', body: { tipo: 'entrada', titulo: 'Reseña del mod', estado: 'publicada', bloques: [{ tipo: 'texto', texto: 'Una reseña larga del mod para probar que todo funciona bien en el blog.' }, { tipo: 'descarga', id: juego }, { tipo: 'juego', id: juego }] } });
  prueba('publicar entrada', r.d.success, JSON.stringify(r.d).slice(0, 200)); const ent = r.d.entrada;
  await espera(1500);
  const notifs = await db.collection('notificaciones').find({ tipo: 'nueva_entrada' }).toArray();
  prueba('aviso a los 2 seguidores', notifs.length === 2 && notifs.every(n => /^http/.test(n.itemId)), JSON.stringify(notifs.map(n => [n.destinatario, n.itemId])));
  await api(`/blogs/${blog.id}/entradas/${ent.id}`, { m: 'PUT', u: 'kale', body: { titulo: 'Reseña del mod (v2)', estado: 'publicada', bloques: [{ tipo: 'texto', texto: 'Texto editado y más largo para que pase la revisión del contenido.' }] } });
  await espera(1200);
  prueba('editar no vuelve a avisar', (await db.collection('notificaciones').countDocuments({ tipo: 'nueva_entrada' })) === 2);
  const pag = await fetch(`${A}/b/kale-mods/e/${ent.slug}`); const html = await pag.text(); const csp = pag.headers.get('content-security-policy') || '';
  await api(`/blogs/${blog.id}/entradas/${ent.id}`, { m: 'PUT', u: 'kale', body: { titulo: 'Reseña del mod', estado: 'publicada', bloques: [{ tipo: 'texto', texto: 'Una reseña larga del mod para probar que todo funciona bien en el blog.' }, { tipo: 'descarga', id: juego }] } });
  const html2 = await (await fetch(`${A}/b/kale-mods/e/${ent.slug}?x=1`)).text();
  prueba('página de la entrada responde 200', pag.status === 200, pag.status);
  prueba('marco de comentarios en la página', html.includes('/public/blog-comentarios.html?e=' + ent.id), html.slice(0, 100));
  prueba('CSP permite el marco de Lurveta', /frame-src[^;]*https:\/\/lurveta\.com/.test(csp), csp);
  prueba('bloque Descarga → descarga directa (sin página puente)', /\/descargas\/[a-f0-9]{24}"/.test(html2) && !/puente\.html/.test(html2), '');
  prueba('«Hecho con Lurveta» en blog gratis', html.includes('Hecho con'));
  const vipHtml = await (await fetch(`${A}/b/vip-blog/`)).text();
  prueba('Premium: sin «Hecho con Lurveta» y con tema Cristal', !vipHtml.includes('Hecho con') && vipHtml.includes('#7C5CFF'));

  console.log('Comentarios');
  r = await api(`/blogs/comentarios/${ent.id}`, { m: 'POST', u: 'lena', body: { texto: '¡Corre perfecto en mi celular!' } });
  prueba('comentar con sesión', r.s === 201, JSON.stringify(r.d)); const cid = r.d.comentario?.id;
  r = await api(`/blogs/comentarios/${ent.id}`, { m: 'POST', body: { texto: 'anónimo' } }); prueba('sin sesión no comenta (401)', r.s === 401);
  r = await api(`/blogs/comentarios/${ent.id}`, { m: 'POST', u: 'lena', body: { texto: 'mira https://bit.ly/abc' } }); prueba('enlace acortado rechazado', r.s === 400, JSON.stringify(r.d));
  r = await api(`/blogs/comentarios/${ent.id}`); prueba('listar comentarios', r.d.comentarios?.length === 1 && r.d.dueno === 'kale', JSON.stringify(r.d));
  await espera(500);
  prueba('el dueño recibe la notificación', (await db.collection('notificaciones').countDocuments({ destinatario: 'kale', tipo: 'comentario' })) === 1);
  r = await api(`/blogs/comentarios/${ent.id}/${cid}`, { m: 'DELETE', u: 'kio' }); prueba('otro usuario no puede borrarlo', r.d.success === false);
  r = await api(`/blogs/comentarios/${ent.id}/${cid}`, { m: 'DELETE', u: 'kale' }); prueba('el dueño del blog sí lo borra', r.d.success === true);

  console.log('NEW · descubrir entradas (/blogs/descubrir)');
  const vipBlog = (await api('/blogs/mios', { u: 'vip' })).d.blogs?.[0];
  r = await api(`/blogs/${vipBlog?.id}/entradas`, { m: 'POST', u: 'vip', body: { tipo: 'entrada', titulo: 'Guía VIP de rendimiento', estado: 'publicada', bloques: [{ tipo: 'texto', texto: 'Una guía completa para sacar más FPS en cualquier equipo, paso a paso.' }] } });
  prueba('Premium publica una entrada', r.d.success, JSON.stringify(r.d).slice(0, 160));
  await db.collection('usuarios').updateOne({ usuario: 'lena' }, { $set: { siguiendo: ['kale'] } });
  const anon = await api('/blogs/descubrir');
  const todas = Object.values(anon.d.secciones || {}).flat();
  prueba('responde sin sesión, con secciones', anon.s === 200 && anon.d.success && anon.d.conSesion === false && Array.isArray(anon.d.secciones?.nexus), JSON.stringify(anon.d).slice(0, 200));
  const deKale = todas.find(e => e.usuario === 'kale');
  prueba('tarjeta con título, resumen, creador, fecha y enlace al artículo completo', deKale && deKale.titulo && deKale.resumen && deKale.blog === 'Blog de Kale' && deKale.fecha && /\/b\/kale-mods\/e\//.test(deKale.url), JSON.stringify(deKale));
  prueba('sin bloques ni datos internos en la respuesta', deKale && !('bloques' in deKale) && !('versiones' in deKale));
  prueba('la entrada de un creador Premium sale como destacada (o ya en Nexa)', [...anon.d.secciones.destacadas, ...anon.d.secciones.nexus].some(e => e.usuario === 'vip' && e.premium), JSON.stringify(anon.d.secciones.destacadas));
  prueba('sin sesión no hay «siguiendo»', anon.d.secciones.siguiendo.length === 0);
  const conLena = await api('/blogs/descubrir', { u: 'lena' });
  prueba('con sesión: «siguiendo» trae lo de los creadores que sigue', conLena.d.conSesion && conLena.d.secciones.siguiendo.some(e => e.usuario === 'kale') && conLena.d.secciones.siguiendo.every(e => e.usuario === 'kale'), JSON.stringify(conLena.d.secciones?.siguiendo));
  const abre = deKale && await fetch(deKale.url.replace(/^https?:\/\/[^/]+/, A));
  prueba('el enlace de la tarjeta abre el artículo (200)', abre && abre.status === 200, abre && abre.status);

  console.log('Nexa escritor');
  r = await api('/blogs/nexus/escribir', { m: 'POST', u: 'kale', body: { juegoId: juego } });
  prueba('sin clave de IA responde 503 con mensaje claro', r.s === 503 && /plantilla/.test(r.d.error), `${r.s} ${JSON.stringify(r.d)}`);

  console.log('Ficha: sin botón Comprar');
  r = await api('/items/detect-game', { m: 'POST', body: { title: 'GTA V mod' } }); prueba('detect-game ya no envía purchaseLink', r.d.detected && !('purchaseLink' in r.d), JSON.stringify(r.d));
  r = await api(`/items/buy-intent/${juego}`, { m: 'POST', body: {} }); prueba('buy-intent eliminado (404)', r.s === 404, r.s);

  console.log(`\n${ok} bien · ${mal} mal`);
  if (mal) console.log(log.split('\n').filter(l => /error|Error/.test(l)).slice(-10).join('\n'));
  srv.kill(); await mongoose.disconnect(); await m.stop(); process.exit(mal ? 1 : 0);
})().catch(e => { console.error('FALLO', e); process.exit(1); });
