/** La Nexa del panel: reglas de la economía al día, secciones que existen y avisos sin repetir. `node test/adminNexus.test.js` */
'use strict';
const assert = require('assert');
const fs = require('fs'), path = require('path');
const { reglasEconomia, SECCIONES, acciones } = require('../rutas/adminNexus');
const Reparto = require('../modulos/reparto');
let n = 0;
const test = (nombre, fn) => { fn(); n++; console.log('  ✓ ' + nombre); };
console.log('adminNexus');

test('la economía sale del reparto y los planes del servidor', () => {
    const t = reglasEconomia();
    assert.ok(t.includes(`el creador recibe el ${Math.round(Reparto.publico().regalos * 100)} %`), t);
    assert.ok(/Premium \(7, 30, 365 días\)/.test(t) && /Avanzado \(30, 365 días\)/.test(t), t);
    assert.ok(!/25 %|30 %|ilimitado y/.test(t), t);
});

test('las secciones que nombra Nexa son las del menú', () => {
    const html = fs.readFileSync(path.join(__dirname, '../admin/index.html'), 'utf8');
    const nav = html.slice(html.indexOf('const NAV = ['), html.indexOf('const grupoDe ='));
    const menu = [...nav.matchAll(/\bt: '([^']+)'/g)].map(m => m[1]);
    assert.ok(menu.length > 20);
    assert.deepStrictEqual(Object.keys(SECCIONES).sort(), menu.sort());
});

test('una publicación se avisa una sola vez', () => {
    const a = acciones({ agente: { publicacionesPorDecidir: 2, deEsasNoEstuvoSegura: 2 }, revision: { enRevision: 2, sinAnalizar: 2 } });
    assert.strictEqual(a.filter(x => x.vista === 'nxagente').length, 1);
    assert.strictEqual(a.filter(x => x.vista === 'revn').length, 1);
    assert.strictEqual(a[0].texto, 'Nexa te dejó 2 publicaciones para decidir: no estuvo segura');
    assert.strictEqual(a[1].texto, '2 publicaciones en Revisión, sin el análisis de Nexa');
});

test('con una sola, en singular; sin nada, sin avisos', () => {
    assert.strictEqual(acciones({ agente: { publicacionesPorDecidir: 1, deEsasNoEstuvoSegura: 0 } })[0].texto, 'Nexa te dejó 1 publicación para decidir');
    assert.deepStrictEqual(acciones({ agente: { publicacionesPorDecidir: 0 }, revision: { enRevision: 0, sinAnalizar: 0 } }), []);
});
test('los avisos concuerdan en número, sin «(es)»', () => {
    const datos = k => ({ revision: { vencenEnMenosDe12h: k, nexusRecomiendaRechazar: k, nexusRecomiendaAprobar: k, enRevision: k }, reportes: { conReportesDeMalware: k, publicacionesReportadas: k },
        pagos: { pendientes: k, totalPendienteUSD: 5, masAntiguoHaceDias: k }, usuarios: { alertasFraudeGraves: k, ipsConVariasCuentasNuevas: Array(k).fill({}) }, comentarios: { conEnlaces24h: k },
        economia: { revisionesPrioritariasPendientes: k, contracargosOReembolsos7d: k } });
    const uno = acciones(datos(1)).map(a => a.texto), dos = acciones(datos(2)).map(a => a.texto), todo = [...uno, ...dos].join('\n');
    assert.ok(uno.length >= 11 && !/\((s|es)\)/.test(todo) && !/undefined|NaN/.test(todo), todo);
    assert.ok(uno.includes('1 publicación en revisión vence en menos de 12 h y se marcará como caída') && uno.includes('1 pago pendiente por US$5 (el más antiguo, hace 1 día)'), uno.join('\n'));
    assert.ok(dos.includes('2 publicaciones tienen reportes de malware') && dos.includes('2 IP crearon 3 o más cuentas esta semana (posibles multicuentas)'), dos.join('\n'));
});

test('el panel ya no ofrece lo retirado ni usa el nombre viejo', () => {
    const html = fs.readFileSync(path.join(__dirname, '../admin/index.html'), 'utf8'), X = require('../modulos/extras');
    assert.ok(!/upgames\.games|csv\('[a-z]+-upgames'|Lurs comprados en cuentas|Catálogo de estilo|Promover lives con Lurs|ecfCpm/.test(html));
    assert.ok(!('ver_live' in X.tiposVigentes()) && 'comentar' in X.tiposVigentes() && 'ver_live' in X.TIPOS_MISION);
});
console.log(`  ${n} pruebas OK`);
setTimeout(() => process.exit(0), 50);
