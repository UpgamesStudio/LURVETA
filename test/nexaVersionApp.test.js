/**
 * 0.6.7: versiones de la app Android de Nexa. El bloqueo del servidor (426 a la app vieja, nunca a la web), la mínima
 * que nunca pasa de la publicada y vuelve atrás, y publicar con el SHA-256 calculado por el servidor.
 * Autónomo: `node test/nexaVersionApp.test.js`.
 */
'use strict';
const crypto = require('crypto');
const V = require('../modulos/nexus/versionApp');
let bien = 0, mal = 0;
const nota = (ok, n, det = '') => { ok ? bien++ : mal++; console.log(`  ${ok ? '✓' : '✗'} ${n}${ok || !det ? '' : `\n      ${det}`}`); };

// Almacenamiento de mentira que sí guarda el contenido (para el SHA-256)
function almacenFalso() {
    // Comprueba las claves con la misma regla del almacenamiento real (R2), para que una clave mala falle aquí y no en producción
    const { claveValida: cv } = require('../modulos/almacenamiento');
    const subidas = {}, objetos = {};
    return {
        objetos,
        iniciar: async clave => { cv(clave); const id = 's' + Object.keys(subidas).length; subidas[id] = { clave, partes: {} }; return id; },
        urlParte: async (clave, subida, n) => `https://cuenta.r2.cloudflarestorage.com/cuarentena/${cv(clave)}?parte=${n}&subida=${subida}`,
        subir: (subida, n, buf) => { subidas[subida].partes[n] = buf; },
        partes: async (clave, subida) => Object.entries(subidas[subida].partes).map(([n, b]) => ({ n: +n, bytes: b.length, etag: 'e' + n })),
        cerrar: async (clave, subida) => { cv(clave); const s = subidas[subida]; objetos['cuarentena:' + clave] = Buffer.concat(Object.keys(s.partes).sort((a, b) => a - b).map(k => s.partes[k])); },
        cabecera: async (zona, clave) => objetos[zona + ':' + cv(clave)] ? { bytes: objetos[zona + ':' + clave].length, etag: 'x' } : null,
        leer: async (zona, clave) => (async function* () { yield objetos[zona + ':' + cv(clave)]; })(),
        promover: async (de, a) => { objetos['definitivo:' + cv(a)] = objetos['cuarentena:' + cv(de)]; },
        borrar: async (zona, clave) => { delete objetos[zona + ':' + cv(clave)]; },
        urlDescarga: async (clave, { ttl }) => `https://cuenta.r2.cloudflarestorage.com/definitivo/${cv(clave)}?ttl=${ttl}`,
    };
}
const respuesta = () => { const r = { codigo: 200, cuerpo: null }; r.status = c => { r.codigo = c; return r; }; r.json = j => { r.cuerpo = j; return r; }; return r; };
const pedir = (cab = {}, extra = {}) => ({ headers: cab, usuario: 'dueno', ...extra });
async function pasa(api, req) { let siguio = false; const res = respuesta(); await api.exigir(req, res, () => { siguio = true; }); return { siguio, res }; }

(async () => {
    const repo = V.repoMemoria(), A = almacenFalso();
    const api = V.crear({ repo, almacen: () => A, logger: { info() {}, warn() {} }, env: {} });
    const H = api.handlers;

    // ── Quién es la app ──
    nota(V.esApp(pedir({ 'x-nexa-version': '13' })) && V.esApp(pedir({ 'user-agent': 'NexaAndroid' })) && V.esApp(pedir({ origin: 'https://localhost' })), 'la app se reconoce por su versión, por su parte nativa o por el origen de su interfaz');
    nota(!V.esApp(pedir({ origin: 'https://lurveta.com', 'user-agent': 'Mozilla/5.0 (Linux; Android 14) Chrome/130' })), 'la web de Nexa no es la app');
    nota(V.versionDe(pedir({ 'x-nexa-version': '13' })) === 13 && V.versionDe(pedir({})) === -1 && V.versionDe(pedir({ 'x-nexa-version': '13; DROP' })) === -1 && V.versionDe(pedir({ 'x-nexa-version': '-5' })) === -1, 'versión: número válido, o -1 si falta o es inventada');

    // ── Sin nada publicado no se bloquea a nadie ──
    nota((await pasa(api, pedir({ 'user-agent': 'NexaAndroid' }))).siguio, 'sin versión publicada ni mínima, pasa todo');

    // ── Publicar: el servidor calcula el SHA-256 ──
    const apk = crypto.randomBytes(25 * 1024 * 1024 + 123), sha = crypto.createHash('sha256').update(apk).digest('hex');
    let r = respuesta(); await H.iniciar({ usuario: 'dueno', body: { codigo: 14, nombre: '0.6.8', sha256: sha, bytes: apk.length, cambios: 'Programar acciones <b>y</b> avisos de batería' } }, r);
    nota(r.cuerpo?.ok && r.cuerpo.partes.length === 3, 'iniciar: da las direcciones para subir en 3 partes de 10 MB', JSON.stringify(r.cuerpo));
    const sub = r.cuerpo.subida;
    for (let i = 0; i < 3; i++) A.subir(sub, i + 1, apk.subarray(i * 10485760, (i + 1) * 10485760));
    r = respuesta(); await H.completar({ usuario: 'dueno', body: { codigo: 14, subida: sub } }, r);
    nota(r.cuerpo?.ok && r.cuerpo.version.sha256 === sha && r.cuerpo.version.cambios === 'Programar acciones b y /b avisos de batería' && !!A.objetos['definitivo:nexa-app/nexa-14'], 'completar: comprueba el SHA-256 con lo subido, limpia los cambios y la deja en su sitio', JSON.stringify(r.cuerpo));
    // Una subida con otro contenido no se publica
    r = respuesta(); await H.iniciar({ usuario: 'dueno', body: { codigo: 15, nombre: '0.6.9', sha256: sha, bytes: 2048 } }, r);
    A.subir(r.cuerpo.subida, 1, crypto.randomBytes(2048));
    const r2 = respuesta(); await H.completar({ usuario: 'dueno', body: { codigo: 15, subida: r.cuerpo.subida } }, r2);
    nota(r2.codigo === 400 && !(await repo.version(15)), 'con un SHA-256 que no es el anunciado, no se publica y se borra');
    r = respuesta(); await H.iniciar({ usuario: 'dueno', body: { codigo: 13, nombre: '0.6.7', sha256: sha, bytes: 2048 } }, r);
    nota(r.codigo === 409, 'no se publica una versión que no sea mayor que la publicada');
    r = respuesta(); await H.iniciar({ usuario: 'dueno', body: { codigo: 16, nombre: 'x', sha256: 'z', bytes: 1 } }, r);
    nota(r.codigo === 400, 'datos inválidos se rechazan');

    // ── Consultar y descargar ──
    r = respuesta(); await H.version({}, r);
    nota(r.cuerpo.version?.codigo === 14 && r.cuerpo.version.minimo === 0, 'GET /nexus/app/version da la publicada y su mínima', JSON.stringify(r.cuerpo));
    r = respuesta(); await H.apk({ params: { codigo: '14' } }, r);
    nota(r.cuerpo.url?.startsWith('https://cuenta.r2.cloudflarestorage.com/definitivo/nexa-app/nexa-14?') && /ttl=600/.test(r.cuerpo.url), 'la descarga es una dirección firmada del almacenamiento, de 10 minutos');
    r = respuesta(); await H.apk({ params: { codigo: '99' } }, r);
    nota(r.codigo === 404, 'una versión no publicada no se descarga');

    // ── La mínima ──
    r = respuesta(); await H.minimo({ usuario: 'dueno', body: { codigo: 20 } }, r);
    nota(r.codigo === 400, 'la mínima no puede pasar de la publicada');
    r = respuesta(); await H.minimo({ usuario: 'dueno', body: { codigo: 13 } }, r);
    nota(r.cuerpo?.minimo === 13 && (await repo.ajuste()).historial.length === 1, 'la mínima queda en 13, con registro');

    // ── El bloqueo ──
    const vieja = await pasa(api, pedir({ 'x-nexa-version': '12', 'user-agent': 'NexaAndroid' }));
    nota(!vieja.siguio && vieja.res.codigo === 426 && vieja.res.cuerpo.code === 'ACTUALIZACION_REQUERIDA' && vieja.res.cuerpo.version.codigo === 14, 'vieja (12): 426 «actualización requerida» con la versión nueva', JSON.stringify(vieja.res.cuerpo));
    nota((await pasa(api, pedir({ 'x-nexa-version': '13' }))).siguio, 'igual a la mínima (13): pasa');
    nota((await pasa(api, pedir({ 'x-nexa-version': '14' }))).siguio, 'nueva (14): pasa');
    nota((await pasa(api, pedir({ origin: 'https://localhost' }, { query: { nexa_v: '13' } }))).siguio && !(await pasa(api, pedir({ origin: 'https://localhost' }, { query: { nexa_v: '12' } }))).siguio, 'la interfaz de la app manda su versión en la dirección (?nexa_v=): 13 pasa, 12 no');
    nota(!(await pasa(api, pedir({ 'user-agent': 'NexaAndroid' }))).siguio, 'la app sin versión (las viejas, que no la mandan) cuenta como vieja');
    nota(!(await pasa(api, pedir({ origin: 'https://localhost' }))).siguio, 'la interfaz de una app vieja tampoco pasa');
    nota(!(await pasa(api, pedir({ 'x-nexa-version': 'abc', 'user-agent': 'NexaAndroid' }))).siguio, 'una versión inventada cuenta como vieja');
    nota((await pasa(api, pedir({ origin: 'https://lurveta.com' }))).siguio && (await pasa(api, pedir({}))).siguio, 'la web de Nexa nunca se bloquea');
    const apagado = V.crear({ repo, almacen: () => A, logger: { info() {}, warn() {} }, env: { NEXA_APP_SIN_BLOQUEO: '1' } });
    nota((await pasa(apagado, pedir({ 'user-agent': 'NexaAndroid' }))).siguio, 'NEXA_APP_SIN_BLOQUEO=1 lo apaga del todo');
    const caido = V.crear({ repo: { ...repo, publicada: async () => { throw new Error('sin base'); } }, almacen: () => A, logger: { info() {}, warn() {} }, env: {} });
    nota((await pasa(caido, pedir({ 'user-agent': 'NexaAndroid' }))).siguio, 'con la base caída no se deja a nadie por fuera');

    // ── Volver atrás ──
    r = respuesta(); await H.atras({ usuario: 'dueno' }, r);
    nota(r.cuerpo?.minimo === 0 && (await pasa(api, pedir({ 'user-agent': 'NexaAndroid' }))).siguio, 'volver atrás: la mínima vuelve a 0 y la vieja pasa otra vez');
    nota((await repo.ajuste()).historial.length === 2, 'volver atrás también queda en el registro');

    // ── Las rutas que se bloquean y las que no ──
    nota(V.RUTAS_APP.includes('/nexus/plan') && V.RUTAS_APP.includes('/nexus/manos') && V.RUTAS_APP.includes('/nexus/chat') && V.RUTAS_APP.includes('/nexus/pantalla') && V.RUTAS_APP.includes('/nexus/atender'), 'plan, manos, charla, imágenes y «contesto por ti» se bloquean');
    nota(!V.RUTAS_APP.some(x => x.startsWith('/auth') || x.startsWith('/nexus/app') || x === '/nexus/status'), 'la sesión, la actualización y el estado quedan abiertos');

    // ── Publicar desde GitHub con la clave que solo sirve para publicar ──
    const CLAVE = 'k'.repeat(20) + crypto.randomBytes(16).toString('hex');
    const repoG = V.repoMemoria(), AG = almacenFalso(), avisos = [];
    const apiG = V.crear({ repo: repoG, almacen: () => AG, logger: { info() {}, warn: x => avisos.push(String(x)) }, env: { NEXA_APP_PUBLICAR_CLAVE: CLAVE } });
    const rutas = {};
    const sesion = (req, res, next) => req.headers.authorization === 'Bearer dueno' ? (req.usuario = 'dueno', next()) : res.status(401).json({ ok: false });
    const dueno_ = (req, res, next) => req.usuario === 'dueno' ? next() : res.status(403).json({ ok: false });
    apiG.registrar({ get: (p, ...f) => { rutas['GET ' + p] = f; }, post: (p, ...f) => { rutas['POST ' + p] = f; } }, { verificarToken: sesion, soloDueno: dueno_ });
    const llamar = async (clave, headers, body = {}, ip = '1.2.3.4', params = {}) => {
        const res = respuesta(), f = rutas[clave], req = { headers, body, ip, params };
        let i = 0; const next = async () => { const fn = f[++i]; if (fn) await fn(req, res, next); };
        await f[0](req, res, next); return { res, req };
    };
    nota(V.clavePublicarValida(CLAVE, { NEXA_APP_PUBLICAR_CLAVE: CLAVE }) && !V.clavePublicarValida(CLAVE + 'x', { NEXA_APP_PUBLICAR_CLAVE: CLAVE }) && !V.clavePublicarValida('corta', { NEXA_APP_PUBLICAR_CLAVE: 'corta' }) && !V.clavePublicarValida(CLAVE, {}), 'la clave se compara completa, pide 32 caracteres o más y sin la variable está apagada');
    const apkG = crypto.randomBytes(12 * 1024 * 1024 + 7), shaG = crypto.createHash('sha256').update(apkG).digest('hex');
    let x = await llamar('POST /nexus/app/publicar/iniciar', { 'x-nexa-publicar': CLAVE }, { codigo: 16, nombre: '0.6.9', sha256: shaG, bytes: apkG.length, cambios: 'Burbuja Horizonte' });
    nota(x.res.cuerpo?.ok && x.res.cuerpo.partes.length === 2 && x.req.usuario === 'github', 'con la clave, GitHub inicia la subida (sin sesión)', JSON.stringify(x.res.cuerpo));
    AG.subir(x.res.cuerpo.subida, 1, apkG.subarray(0, 10485760)); AG.subir(x.res.cuerpo.subida, 2, apkG.subarray(10485760));
    x = await llamar('POST /nexus/app/publicar/completar', { 'x-nexa-publicar': CLAVE }, { codigo: 16, subida: x.res.cuerpo.subida });
    nota(x.res.cuerpo?.ok && x.res.cuerpo.version.codigo === 16 && (await repoG.version(16)).por === 'github', 'y la completa: queda publicada, con «github» como quien la subió');
    nota((await repoG.ajuste()).minimo === 0, 'publicar no cambia la versión mínima: no bloquea ninguna anterior');
    x = await llamar('POST /nexus/app/minimo', { 'x-nexa-publicar': CLAVE }, { codigo: 16 });
    nota(x.res.codigo === 401 && (await repoG.ajuste()).minimo === 0, 'la clave no sirve para cambiar la mínima');
    x = await llamar('GET /nexus/app/version', { 'x-nexa-publicar': CLAVE });
    nota(x.res.codigo === 401, 'ni para leer versiones');
    x = await llamar('GET /nexus/app/apk/:codigo', { 'x-nexa-publicar': CLAVE }, {}, '1.2.3.4', { codigo: '16' });
    nota(x.res.codigo === 401, 'ni para descargar la APK');
    x = await llamar('POST /nexus/app/publicar/iniciar', { 'x-nexa-publicar': 'otra-clave-que-no-es-la-buena-1234567890' }, { codigo: 17, nombre: '0.7.0', sha256: shaG, bytes: 4096 });
    nota(x.res.codigo === 403 && !(await repoG.ajuste()).pendiente, 'con otra clave: 403 y no empieza nada');
    nota(!avisos.some(a => a.includes(CLAVE) || a.includes('otra-clave')), 'ninguna clave queda en los registros');
    for (let i = 0; i < 10; i++) await llamar('POST /nexus/app/publicar/iniciar', { 'x-nexa-publicar': 'mala' + i }, {}, '9.9.9.9');
    x = await llamar('POST /nexus/app/publicar/iniciar', { 'x-nexa-publicar': CLAVE }, { codigo: 17, nombre: '0.7.0', sha256: shaG, bytes: 4096 }, '9.9.9.9');
    nota(x.res.codigo === 429, 'diez claves malas desde la misma dirección la frenan una hora');
    x = await llamar('POST /nexus/app/publicar/iniciar', { authorization: 'Bearer dueno' }, { codigo: 17, nombre: '0.7.0', sha256: shaG, bytes: 4096 });
    nota(x.res.cuerpo?.ok, 'la sesión del dueño sigue publicando como antes');
    const sinClaveSrv = V.crear({ repo: V.repoMemoria(), almacen: () => AG, logger: { info() {}, warn() {} }, env: {} });
    const r3 = {}; sinClaveSrv.registrar({ get() {}, post: (p, ...f) => { r3[p] = f; } }, { verificarToken: sesion, soloDueno: dueno_ });
    const res3 = respuesta(); await r3['/nexus/app/publicar/iniciar'][0]({ headers: { 'x-nexa-publicar': CLAVE }, body: {}, ip: '5.5.5.5' }, res3, () => {});
    nota(res3.codigo === 403, 'sin NEXA_APP_PUBLICAR_CLAVE en el servidor, publicar con clave está apagado');

    // ── El script que usa GitHub (scripts/publicar-apk-nexa.js), contra un servidor simulado ──
    const P = require('../scripts/publicar-apk-nexa');
    const GRADLE = "android {\n  defaultConfig {\n        versionCode 18\n        versionName \"0.7.1\"\n  }\n}\n";
    nota(P.versionDe(GRADLE).codigo === 18 && P.versionDe(GRADLE).nombre === '0.7.1', 'lee versionCode y versionName del build.gradle');
    let sinVersion = false; try { P.versionDe('nada'); } catch (_) { sinVersion = true; }
    nota(sinVersion, 'sin versión en el build.gradle no publica');
    const vistos = [];
    const fetchFalso = async (url, o) => {
        vistos.push({ url, metodo: o.method, cab: o.headers });
        if (url.endsWith('/nexus/app/publicar/iniciar') || url.endsWith('/nexus/app/publicar/completar')) {
            const { res } = await llamar('POST ' + url.replace('https://api.prueba', ''), Object.fromEntries(Object.entries(o.headers).map(([k, v]) => [k.toLowerCase(), v])), JSON.parse(o.body), '7.7.7.7');
            return { ok: res.codigo === 200, status: res.codigo, json: async () => res.cuerpo };
        }
        const u = new URL(url); AG.subir(u.searchParams.get('subida'), Number(u.searchParams.get('parte')), Buffer.from(o.body));
        return { ok: true, status: 200 };
    };
    const lineas = [];
    const apk18 = crypto.randomBytes(3 * 1024 * 1024);
    const pub = await P.publicar({ apk: apk18, gradle: GRADLE, cambios: 'Nexa en Lurveta', api: 'https://api.prueba', clave: CLAVE, fetch: fetchFalso, log: l => lineas.push(l) });
    nota(pub.codigo === 18 && (await repoG.version(18)).sha256 === crypto.createHash('sha256').update(apk18).digest('hex'), 'el script sube la APK por partes y el servidor la publica con su SHA-256', lineas.join(' | '));
    nota(!lineas.some(l => l.includes(CLAVE)) && vistos.filter(v => v.metodo === 'PUT').every(v => !JSON.stringify(v.cab).includes(CLAVE)), 'la clave no se imprime ni viaja al almacenamiento');
    let sinClave = false; try { await P.publicar({ apk: apk18, gradle: GRADLE, clave: '', fetch: fetchFalso, log() {} }); } catch (_) { sinClave = true; }
    nota(sinClave, 'sin la clave, el script no intenta nada');

    console.log(`\nVersiones de la app: ${bien} bien · ${mal} mal`);
    process.exit(mal ? 1 : 0);
})();
