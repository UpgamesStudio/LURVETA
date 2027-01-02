/**
 * Dos APK, dos canales (scripts/publicar-apk-nexa.js): cada una solo puede salir por el suyo.
 * Autónomo: `node test/nexaPublicarCanal.test.js`. Las APK de aquí son de mentira: un zip con un manifiesto binario mínimo.
 */
'use strict';
const zlib = require('zlib');
const P = require('../scripts/publicar-apk-nexa');
let bien = 0, mal = 0;
const nota = (ok, n, det = '') => { ok ? bien++ : mal++; console.log(`  ${ok ? '✓' : '✗'} ${n}${ok || !det ? '' : `\n      ${det}`}`); };
const falla = async (f, con) => { try { await f(); return false; } catch (e) { return !con || e.message.includes(con); } };

function manifiesto({ paquete, codigo, nombre, depurable, utf8 }) {
    const T = ['manifest', 'package', 'versionCode', 'versionName', 'application', 'debuggable', paquete, nombre], partes = [], en = [];
    let largo = 0;
    for (const t of T) {
        const c = Buffer.from(t, utf8 ? 'utf8' : 'utf16le'), b = utf8 ? Buffer.concat([Buffer.from([t.length, c.length]), c, Buffer.from([0])]) : Buffer.concat([Buffer.from([t.length & 255, t.length >> 8]), c, Buffer.from([0, 0])]);
        en.push(largo); partes.push(b); largo += b.length;
    }
    const relleno = Buffer.alloc((4 - largo % 4) % 4), cab = Buffer.alloc(28 + T.length * 4);
    cab.writeUInt16LE(1, 0); cab.writeUInt16LE(28, 2); cab.writeUInt32LE(cab.length + largo + relleno.length, 4); cab.writeUInt32LE(T.length, 8); cab.writeUInt32LE(utf8 ? 0x100 : 0, 16); cab.writeUInt32LE(cab.length, 20);
    en.forEach((o, i) => cab.writeUInt32LE(o, 28 + i * 4));
    const etiqueta = (nombreEn, attrs) => {
        const b = Buffer.alloc(36 + attrs.length * 20, 0xff);
        b.writeUInt16LE(0x0102, 0); b.writeUInt16LE(16, 2); b.writeUInt32LE(b.length, 4); b.writeUInt32LE(nombreEn, 20); b.writeUInt16LE(20, 24); b.writeUInt16LE(20, 26); b.writeUInt16LE(attrs.length, 28);
        attrs.forEach(([de, tipo, dato], i) => { const a = 36 + i * 20; b.writeUInt32LE(de, a + 4); b[a + 15] = tipo; b.writeUInt32LE(dato, a + 16); });
        return b;
    };
    const cuerpo = Buffer.concat([cab, ...partes, relleno, etiqueta(0, [[2, 0x10, codigo], [3, 3, 7], [1, 3, 6]]), etiqueta(4, depurable ? [[5, 0x12, 0xffffffff]] : [])]);
    const x = Buffer.alloc(8); x.writeUInt16LE(3, 0); x.writeUInt16LE(8, 2); x.writeUInt32LE(8 + cuerpo.length, 4);
    return Buffer.concat([x, cuerpo]);
}
function apk(o, guardado = false) {
    const n = Buffer.from('AndroidManifest.xml'), m = manifiesto(o), d = guardado ? m : zlib.deflateRawSync(m);
    const l = Buffer.alloc(30); l.writeUInt32LE(0x04034b50, 0); l.writeUInt16LE(n.length, 26);
    const c = Buffer.alloc(46); c.writeUInt32LE(0x02014b50, 0); c.writeUInt16LE(guardado ? 0 : 8, 10); c.writeUInt32LE(d.length, 20); c.writeUInt32LE(m.length, 24); c.writeUInt16LE(n.length, 28);
    const f = Buffer.alloc(22); f.writeUInt32LE(0x06054b50, 0); f.writeUInt16LE(1, 10); f.writeUInt32LE(30 + n.length + d.length, 16);
    return Buffer.concat([l, n, d, c, n, f]);
}
const GRADLE = 'android {\n  defaultConfig {\n        versionCode 20\n        versionName "0.7.0"\n  }\n}\n', CLAVE = 'c'.repeat(40);
const SUYA = { paquete: 'com.lurveta.nexa', codigo: 20, nombre: '0.7.0' }, GENTE = { paquete: 'com.lurveta.nexa.app', codigo: 20, nombre: '0.7.0' };

(async () => {
    for (const utf8 of [true, false]) { const i = P.identidad(apk({ ...GENTE, utf8 }, utf8)); nota(i.paquete === GENTE.paquete && i.codigo === 20 && i.nombre === '0.7.0' && !i.depurable, `lee paquete y versión de la APK (${utf8 ? 'utf-8' : 'utf-16'})`, JSON.stringify(i)); }
    nota(P.revisar({ apk: apk(SUYA), gradle: GRADLE, canal: 'prueba' }).paquete === SUYA.paquete, 'la de prueba sale por «prueba»');
    nota(P.revisar({ apk: apk(GENTE), gradle: GRADLE, canal: 'publica' }).paquete === GENTE.paquete, 'la pública sale por «publica»');
    nota(await falla(() => P.revisar({ apk: apk(SUYA), gradle: GRADLE, canal: 'publica' }), 'com.lurveta.nexa.app'), 'la de prueba NO sale por el canal público');
    nota(await falla(() => P.revisar({ apk: apk(GENTE), gradle: GRADLE, canal: 'prueba' }), 'com.lurveta.nexa.app'), 'la pública NO sale por el canal de prueba');
    nota(await falla(() => P.revisar({ apk: apk({ ...GENTE, codigo: 19 }), gradle: GRADLE, canal: 'publica' }), '19'), 'una APK de otra versión no se publica');
    for (const x of [SUYA, GENTE]) nota(await falla(() => P.revisar({ apk: apk({ ...x, depurable: true }), gradle: GRADLE, canal: x === SUYA ? 'prueba' : 'publica' }), 'depurar'), `${x.paquete}: con las piezas de prueba no se reparte`);
    for (const c of ['', 'Publica', 'toString', undefined]) nota(await falla(() => P.revisar({ apk: apk(GENTE), gradle: GRADLE, canal: c })), `canal «${c}»: no`);
    nota(await falla(() => P.revisar({ apk: Buffer.from('no soy una apk, soy un texto cualquiera'), gradle: GRADLE, canal: 'prueba' })), 'lo que no es una APK no se publica');

    // De punta a punta, contra un servidor simulado
    const servidor = nuevo => { const vistos = []; return { vistos, fetch: async (url, o) => {
        vistos.push(`${o.method} ${url.replace('https://api.prueba', '')}`);
        if (url.endsWith('/nexus/publica')) return nuevo ? { ok: true, status: 200, json: async () => ({ ok: true, abierta: false, version: null }) } : { ok: false, status: 404, json: async () => ({}) };
        if (url.endsWith('/iniciar')) { vistos.canal = JSON.parse(o.body).canal; return { ok: true, status: 200, json: async () => ({ ok: true, subida: 's', partes: ['https://disco/1'] }) }; }
        if (url.endsWith('/completar')) return { ok: true, status: 200, json: async () => ({ ok: true, version: { nombre: '0.7.0', codigo: 20 } }) };
        return { ok: true, status: 200 };
    } }; };
    const pub = (s, a, canal) => P.publicarRevisada({ apk: a, gradle: GRADLE, canal, api: 'https://api.prueba', clave: CLAVE, fetch: s.fetch, log() {} });
    let s = servidor(false);
    nota(await falla(() => pub(s, apk(GENTE), 'publica'), 'no conoce el canal') && s.vistos.length === 1, 'con un servidor que no conoce el canal público no sube nada', s.vistos.join(', '));
    s = servidor(true); await pub(s, apk(GENTE), 'publica');
    nota(s.vistos.canal === 'publica' && s.vistos.length === 4, 'con el servidor nuevo, la pública va a su canal', s.vistos.join(', '));
    s = servidor(false); await pub(s, apk(SUYA), 'prueba');
    nota(s.vistos.canal === undefined && !s.vistos.some(v => v.includes('/nexus/publica')), 'la de prueba se publica como siempre');
    s = servidor(true);
    nota(await falla(() => pub(s, apk(SUYA), 'publica')) && await falla(() => pub(s, apk(GENTE), 'prueba')) && !s.vistos.length, 'cruzadas: se paran antes de tocar la red');

    console.log(`\nDos canales: ${bien} bien · ${mal} mal`);
    process.exit(mal ? 1 : 0);
})();
