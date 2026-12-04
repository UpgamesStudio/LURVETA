/**
 * Centro económico y banner de Premium (public/lurveta-economia.js, public/lurveta-promo.js).
 * Lógica de presentación (sin DOM), reloj simulado para la frecuencia del banner y conservación
 * de la estructura de la página (todos los ids de la Economía anterior siguen existiendo).
 *
 *   node test/economiaCentro.test.js
 */
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { execFileSync } = require('child_process');
const E = require('../public/lurveta-economia.js');
const P = require('../public/lurveta-promo.js');
const Tienda = require('../rutas/tienda.js');

let n = 0;
const prueba = (nombre, fn) => { fn(); n++; console.log('  ✓ ' + nombre); };
const DIA = 864e5;

// Planes como los publica /tienda/catalogo con los precios de Academy y con los anteriores
const NUEVOS = [
  { id: 'pase7', nombre: 'Premium 7 días', dias: 7, usd: 1.99, monedas: 100, monedasRegalo: 25, academy: false },
  { id: 'pase30', nombre: 'Premium 30 días', dias: 30, usd: 9.99, monedas: 500, monedasRegalo: 100, academy: true },
  { id: 'pase365', nombre: 'Premium 1 año', dias: 365, usd: 59.99, monedas: 3000, monedasRegalo: 1250, academy: true },
];
const ANTERIORES = [
  { id: 'pase30', nombre: 'Premium 30 días', dias: 30, usd: 4.99, monedas: 250, academy: false },
  { id: 'pase365', nombre: 'Premium 1 año', dias: 365, usd: 39.99, monedas: 2000, academy: false },
];

console.log('Centro económico · presentación');
prueba('ahorro anual calculado con los precios vigentes: 119,88 − 59,99 = 59,89 (50 %), 5,00 al mes', () => {
  const { ahorro, filas } = E.compararPlanes(NUEVOS);
  assert.deepStrictEqual({ doce: ahorro.doce, anual: ahorro.anual, dif: ahorro.dif, pct: ahorro.pct, porMes: ahorro.porMes }, { doce: 119.88, anual: 59.99, dif: 59.89, pct: 50, porMes: 5 });
  assert.strictEqual(filas.find(p => p.id === 'pase365').mejorValor, true);
  assert.strictEqual(filas.filter(p => p.mejorValor).length, 1, 'solo un plan destacado');
});
prueba('el semanal nunca se presenta con Academy', () => {
  const { filas } = E.compararPlanes(NUEVOS);
  assert.strictEqual(filas.find(p => p.id === 'pase7').academy, false);
  assert.strictEqual(filas.find(p => p.id === 'pase7').porMes, null, 'no se inventa un "precio mensual" del semanal');
  assert.strictEqual(filas.find(p => p.id === 'pase365').porMes, 5, 'el equivalente del anual coincide con el aviso de ahorro');
});
prueba('con los precios anteriores el ahorro sale de los datos (59,88 − 39,99) y no se promete Academy', () => {
  const { ahorro, filas } = E.compararPlanes(ANTERIORES);
  assert.strictEqual(ahorro.dif, 19.89); assert.strictEqual(ahorro.pct, 33);
  assert.ok(filas.every(p => p.academy === false));
});
prueba('sin ahorro real no se anuncia ahorro ni "mejor valor"', () => {
  const { ahorro, filas } = E.compararPlanes([{ id: 'pase30', dias: 30, usd: 5 }, { id: 'pase365', dias: 365, usd: 80 }]);
  assert.strictEqual(ahorro, null); assert.ok(filas.every(p => !p.mejorValor));
});
prueba('los planes del catálogo del servidor coinciden con lo que muestra la comparación', () => {
  const { filas } = E.compararPlanes(Tienda.PLANES);
  assert.deepStrictEqual(filas.map(f => [f.id, f.usd, f.academy]), Tienda.PLANES.map(p => [p.id, p.usd, p.academy === true]));
});
prueba('bono de paquete: solo el que calcula el servidor y solo con Premium activo', () => {
  const p = { id: 'p500', monedas: 250, usd: 5.49, bonoPase: 24 };
  assert.strictEqual(E.describirPaquete(p).bono, 0);
  assert.strictEqual(E.describirPaquete(p, { premium: true }).total, 274);
  assert.strictEqual(E.describirPaquete({ ...p, bonoPase: 0 }, { premium: true }).bono, 0, 'no se inventa el +10 %');
  assert.strictEqual(E.describirPaquete(p).ucPorDolar, 45.5);
});
prueba('"desde" sale del paquete más barato real', () => {
  assert.strictEqual(E.desde([{ usd: 10.99 }, { usd: 5.49 }, { usd: 54.99 }]).usd, 5.49);
  assert.strictEqual(E.desde([]), null);
});
prueba('estado del usuario: invitado, gratis, activo y vencido', () => {
  assert.strictEqual(E.estadoUsuario(null), 'invitado');
  assert.strictEqual(E.estadoUsuario({ plan: null, vencido: null }), 'gratis');
  assert.strictEqual(E.estadoUsuario({ plan: { id: 'pase30' } }), 'activo');
  assert.strictEqual(E.estadoUsuario({ plan: null, vencido: { id: 'pase7' } }), 'vencido');
});
prueba('historial: conceptos, montos y categorías', () => {
  assert.strictEqual(E.concepto({ tipo: 'plan', planId: 'pase365' }, NUEVOS), 'Premium 1 año');
  assert.strictEqual(E.concepto({ tipo: 'compra', planId: 'ia:ia5' }), 'Mensajes de NEXUS IA');
  assert.strictEqual(E.montoOp({ metodo: 'upcoins', monedas: 500 }), '🪙 500 UC');
  assert.strictEqual(E.montoOp({ metodo: 'tarjeta_mp', usd: 9.99 }), 'US$9,99');
  assert.strictEqual(E.categoria({ tipo: 'compra', metodo: 'paypal' }), 'recargas');
  assert.strictEqual(E.categoria({ tipo: 'compra', metodo: 'upcoins', planId: 'ia:ia5' }), 'compras');
  assert.strictEqual(E.categoria({ tipo: 'plan' }), 'premium');
});

console.log('Banner de Premium · reloj simulado');
const cfg = P.configurar({});
const T0 = Date.parse('2026-12-01T12:00:00Z');
const base = { cfg, ahora: T0, usuario: 'ana', plan: 'gratis', registro: {}, contexto: { tab: 'main' } };
prueba('primera impresión: se muestra a una cuenta gratuita en el inicio', () => assert.deepStrictEqual(P.decidir(base), { mostrar: true, variante: 'promo', motivo: 'ok' }));
prueba('recargar después de verlo o cerrarlo no lo repite; vuelve a los 7 días', () => {
  assert.strictEqual(P.decidir({ ...base, ahora: T0 + 60e3, registro: { ultima: T0 } }).motivo, 'frecuencia');
  assert.strictEqual(P.decidir({ ...base, ahora: T0 + 7 * DIA - 1, registro: { ultima: T0 } }).mostrar, false);
  assert.strictEqual(P.decidir({ ...base, ahora: T0 + 7 * DIA, registro: { ultima: T0 } }).mostrar, true);
});
prueba('intervalo configurable (3 días) y valores inválidos ignorados', () => {
  const c3 = P.configurar({ cadaDias: 3 });
  assert.strictEqual(P.decidir({ ...base, cfg: c3, ahora: T0 + 3 * DIA, registro: { ultima: T0 } }).mostrar, true);
  assert.strictEqual(P.configurar({ cadaDias: 0 }).cadaDias, 7);
  assert.strictEqual(P.configurar({ cadaDias: 'x', destino: 'javascript:' }).destino, 'premium');
  assert.strictEqual(P.configurar({ textos: { cta: '<b>x</b>' } }).textos.cta, '<b>x</b>', 'se pinta con textContent, no como HTML');
});
prueba('Premium activo nunca lo ve; vencido ve la variante de renovación', () => {
  assert.strictEqual(P.decidir({ ...base, plan: 'activo' }).motivo, 'premium activo');
  assert.strictEqual(P.decidir({ ...base, plan: 'vencido' }).variante, 'renovar');
});
prueba('invitados, estado desconocido, tareas críticas y otras pestañas: no se muestra', () => {
  assert.strictEqual(P.decidir({ ...base, usuario: '' }).motivo, 'invitado');
  assert.strictEqual(P.decidir({ ...base, plan: null }).motivo, 'estado desconocido');
  assert.strictEqual(P.decidir({ ...base, contexto: { tab: 'main', critico: true } }).motivo, 'tarea crítica');
  assert.strictEqual(P.decidir({ ...base, contexto: { tab: 'economia' } }).motivo, 'fuera del inicio');
});
prueba('campaña desactivada o fuera de vigencia: se oculta', () => {
  assert.strictEqual(P.decidir({ ...base, cfg: P.configurar({ activo: false }) }).motivo, 'campaña inactiva');
  assert.strictEqual(P.decidir({ ...base, cfg: P.configurar({ hasta: '2026-11-30T00:00:00Z' }) }).motivo, 'campaña terminada');
  assert.strictEqual(P.decidir({ ...base, cfg: P.configurar({ desde: '2026-12-05T00:00:00Z' }) }).motivo, 'campaña aún no empieza');
  assert.strictEqual(P.decidir({ ...base, cfg: null }).mostrar, false, 'configuración rota: no se muestra');
});
prueba('el texto del banner no atribuye Academy a todos los planes ni lleva precios o urgencia', () => {
  const t = Object.values(P.PREDETERMINADA.textos).join(' ');
  assert.ok(/planes elegibles/.test(t));
  assert.ok(!/US\$|\d+ ?%|solo hoy|últim|expira|quedan/i.test(t));
});

console.log('Página · conservación de la Economía anterior');
const repo = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(repo, 'public/biblioteca.html'), 'utf8');
const vista = html.slice(html.indexOf('<div id="economia-view"'), html.indexOf('</div><!-- /#economia-view -->'));
prueba('todos los ids que usaba la Economía anterior siguen dentro de la vista', () => {
  const ids = ['eco-bar-chart', 'eco-cat-list', 'eco-chart-badge', 'eco-cobro', 'eco-cvr', 'eco-funnel-nota', 'eco-gauge-arc', 'eco-goals', 'eco-h-active', 'eco-h-caidos', 'eco-h-reports', 'eco-health-grade', 'eco-health-rows', 'eco-health-val', 'eco-hero-extra', 'eco-kpi-content-total', 'eco-kpi-dl-delta', 'eco-kpi-followers', 'eco-kpi-rpm', 'eco-leaderboard', 'eco-monedas', 'eco-plan', 'eco-pub-rango', 'eco-pubstats', 'eco-rb-dl', 'eco-rb-earn', 'eco-rb-interact', 'eco-rb-views', 'eco-retenido', 'eco-retirables', 'eco-retirables-usd', 'eco-ring-fill', 'eco-ring-grad', 'eco-ring-pct', 'eco-rv-dl', 'eco-rv-earn', 'eco-rv-interact', 'eco-rv-views', 'eco-subnav', 'eco-tienda', 'eco-trend-badge', 'eco-trend-txt', 'pf-btn-solicitar-pago', 'pf-descargas-totales', 'pf-estado-verificacion', 'pf-juegos-elegibles', 'pf-saldo-display', 'pf-solicitud-pendiente', 'ugx-hub', 'ugx-promo-live', 'ugx-referidos'];
  const faltan = ids.filter(id => (vista.match(new RegExp(`id="${id}"`, 'g')) || []).length !== 1);
  assert.deepStrictEqual(faltan, []);
});
prueba('pestañas accesibles: cada tab controla un panel que existe', () => {
  const tabs = [...vista.matchAll(/role="tab" id="([^"]+)" aria-controls="([^"]+)" data-sec="([^"]+)"/g)];
  assert.strictEqual(tabs.length, 6);
  for (const [, tab, panel, sec] of tabs) assert.ok(vista.includes(`data-sec="${sec}" id="${panel}" role="tabpanel" aria-labelledby="${tab}"`), sec);
});
prueba('los nombres de sección anteriores siguen funcionando (resumen, publicaciones, cobros)', () => {
  const src = fs.readFileSync(path.join(repo, 'public/js/15-extras.js'), 'utf8');
  for (const v of ['resumen', 'publicaciones', 'cobros']) assert.ok(new RegExp(`${v}: '(creador)'`).test(src), v);
});
prueba('los archivos nuevos se cargan en la biblioteca y tienen sintaxis válida', () => {
  assert.ok(html.includes('/public/lurveta-economia.js?v=') && html.includes('/public/lurveta-promo.js?v=') && html.includes('/public/lurveta-economia.css?v='));
  for (const f of ['public/lurveta-economia.js', 'public/lurveta-promo.js']) new vm.Script(fs.readFileSync(path.join(repo, f), 'utf8'), { filename: f });
});
prueba('ningún precio, paquete o importe escrito a mano en el centro económico', () => {
  const src = fs.readFileSync(path.join(repo, 'public/lurveta-economia.js'), 'utf8') + vista;
  const precios = src.match(/US\$\s?\d+[.,]\d{2}/g) || [];
  // US$0,02 = 1 UC; US$1,50 = tarifa CPM del creador (texto existente de Creator Studio, igual a CPM_VALUE)
  assert.deepStrictEqual(precios.filter(p => p !== 'US$0,02' && p !== 'US$1,50'), [], 'ningún precio de venta escrito a mano');
});
prueba('el centro no acredita saldo en el navegador: solo vuelve a pedirlo al servidor', () => {
  const src = fs.readFileSync(path.join(repo, 'public/lurveta-economia.js'), 'utf8');
  assert.ok(!/monedas\s*[+-]=|saldo\s*[+-]=|\.total\s*[+-]=/.test(src));
  assert.ok(/refrescar\(true\)/.test(src));
});

execFileSync(process.execPath, [path.join(repo, 'scripts/unir-js.js'), '--check'], { stdio: 'pipe' });
console.log(`\n${n} pruebas OK`);
