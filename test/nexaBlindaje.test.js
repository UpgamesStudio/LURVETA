/**
 * Blindaje del servidor de Nexa y de las sesiones. Autónomo: `node test/nexaBlindaje.test.js`
 * (Groq, GitHub, los límites y la base simulados).
 */
'use strict';
process.env.OWNER_EMAIL = 'dueno@lurveta.test';
delete process.env.NEXA_MANOS_TODOS; delete process.env.NEXA_GITHUB_TOKEN;
const mongoose = require('mongoose');
const jwt = require('jsonwebtoken');
const llm = require('../modulos/nexus/llm');
const Limites = require('../modulos/limites');
let bien = 0, mal = 0;
const nota = (ok, n, det = '') => { ok ? bien++ : mal++; console.log(`  ${ok ? '✓' : '✗'} ${n}${ok || !det ? '' : `\n      ${det}`}`); };
const cadena = v => { const c = { select: () => c, sort: () => c, limit: () => c, lean: async () => v, then: (a, b) => Promise.resolve(v).then(a, b) }; return c; };
mongoose.models.Juego = mongoose.models.Juego || { findById: () => cadena(null) };

// Límites en memoria con la misma forma que los de Mongo
const cuenta = new Map(); let reglasVistas = null;
Limites.permitir = async (clave, reglas) => { reglasVistas = reglas; const n = (cuenta.get(clave) || 0) + 1; if (n > Math.min(...reglas.map(r => r[1]))) return false; cuenta.set(clave, n); return true; };

const V = require('../modulos/nexus/vetadas');
const Plan = require('../modulos/nexus/plan');
const GH = require('../modulos/nexus/github');
const M = require('../rutas/nexusManos');
const Sesiones = require('../modulos/sesiones');
const Cookies = require('../modulos/cookiesSesion');
const { paraRegistro } = require('../modulos/rutaSegura');

const rutas = {}, registros = [];
const app = { get: (r, ...f) => { rutas['GET ' + r] = f; }, post: (r, ...f) => { rutas['POST ' + r] = f; } };
const Usuario = { findOne: f => cadena({ usuario: f.usuario, email: f.usuario === 'jhonatan' ? 'dueno@lurveta.test' : 'otro@x.test' }) };
const anota = m => registros.push(String(m));
M.registrar(app, { verificarToken: (q, r, n) => n(), Usuario, logger: { info: anota, warn: anota, error: anota } });
async function llamar(clave, usuario, body = {}) {
    const res = { c: 200, b: null, status(c) { this.c = c; return this; }, json(b) { this.b = b; return this; } };
    const f = rutas[clave], req = { usuario, body, params: {} };
    let i = 0; const next = async () => { const fn = f[++i]; if (fn) await fn(req, res, next); };
    await f[0](req, res, next); return res;
}

(async () => {
    console.log('\nBlindaje · apps de bancos, de dinero y de claves');
    const si = ['com.nequi.MobileApp', 'com.bancolombia.app', 'co.com.bancodebogota.movil', 'com.davivienda.daviplataapp', 'com.mercadopago.wallet', 'com.google.android.apps.walletnfcrel', 'com.nu.production', 'com.paypal.android.p2pmobile', 'com.binance.dev', 'com.samsung.android.spay', 'com.azure.authenticator', 'com.x8bit.bitwarden'];
    const no = ['com.whatsapp', 'com.whatsapp.w4b', 'com.spotify.music', 'com.google.android.youtube', 'com.zhiliaoapp.musically', 'com.android.settings', 'com.mercadolibre', 'com.google.android.apps.maps', 'com.android.launcher', 'com.android.wallpaper', 'com.lurveta.nexa', 'com.android.chrome', 'com.android.vending', 'com.google.android.apps.photos', ''];
    nota(si.every(V.paqueteVetado), 'reconoce bancos, billeteras, cripto y gestores de claves', si.filter(p => !V.paqueteVetado(p)).join());
    nota(!no.some(V.paqueteVetado), 'no confunde las apps de todos los días', no.filter(V.paqueteVetado).join());
    nota(['Nequi', 'Banco de Bogotá', 'BBVA Colombia', 'Mercado Pago', 'Nu', 'Itaú', 'Google Pay'].every(V.nombreVetado) && !['WhatsApp', 'Mercado Libre', 'Nube', 'Cámara', 'Notas', 'Spotify', ''].some(V.nombreVetado), 'también por el nombre que dice la persona');

    let pedidas = [], respuesta = {};
    llm.disponible = () => true;
    llm.completar = async o => { pedidas.push(o); return { modelo: 'm', uso: {}, mensaje: { content: JSON.stringify(respuesta) } }; };
    const pantalla = (paquete, nodos = [{ i: 0, t: 'Saldo disponible 1.234.567', k: 1 }]) => ({ paquete, ancho: 1080, alto: 2400, nodos });
    let r = await llamar('POST /nexus/manos', 'jhonatan', { tarea: 'pasa plata', paso: 2, pantalla: pantalla('com.nequi.MobileApp') });
    nota(r.b.accion.tipo === 'fin' && r.b.accion.vetada && !pedidas.length, 'con un banco delante, la pantalla no llega al modelo y no hay acción');
    r = await llamar('POST /nexus/manos', 'jhonatan', { tarea: 'entra', paso: 2, pantalla: pantalla('com.android.chrome', [{ i: 0, c: 'EditText', t: 'sucursal.bancolombia.com/login', e: 1 }]) });
    nota(r.b.accion.vetada && !pedidas.length, 'la web de un banco abierta en el navegador, tampoco');
    respuesta = { accion: { tipo: 'atras' } };
    r = await llamar('POST /nexus/manos', 'jhonatan', { tarea: 'lee la noticia', paso: 2, pantalla: pantalla('com.android.chrome', [{ i: 0, c: 'EditText', t: 'eltiempo.com', e: 1 }, ...Array.from({ length: 10 }, (_, k) => ({ i: k + 1, t: 'Noticia' })), { i: 20, t: 'www.bancolombia.com' }]) });
    nota(r.b.accion.tipo === 'atras', 'un banco nombrado dentro de otra página no la bloquea');
    pedidas = [];
    for (const [accion, p, n] of [
        [{ tipo: 'abrir_app', paquete: 'com.bancolombia.app' }, pantalla('com.whatsapp'), 'el modelo propone abrir un banco'],
        [{ tipo: 'abrir_app', app: 'Nequi' }, pantalla('com.whatsapp'), 'o lo propone por su nombre'],
        [{ tipo: 'abrir_app', app: 'Mi Plata' }, pantalla('com.whatsapp'), 'o con un nombre que solo delata su paquete'],
        [{ tipo: 'tocar', i: 0 }, pantalla('com.android.launcher', [{ i: 0, t: 'Nequi', k: 1 }]), 'o toca su icono en la pantalla de inicio'],
        [{ tipo: 'tocar', x: 50, y: 50 }, pantalla('com.android.systemui', [{ i: 0, d: 'Banco de Bogotá', r: [0, 0, 100, 100] }]), 'o su aviso, por coordenadas'],
    ]) {
        respuesta = { accion };
        r = await llamar('POST /nexus/manos', 'jhonatan', { tarea: 't', paso: 0, pantalla: p, apps: [{ nombre: 'Mi Plata', paquete: 'co.fintech.miplata' }, { nombre: 'WhatsApp', paquete: 'com.whatsapp' }] });
        nota(r.b.accion.vetada === true, `${n}: no sale`, JSON.stringify(r.b));
    }
    nota(pedidas.every(o => !/miplata/.test(o.mensajes[1].content) && /com\.whatsapp/.test(o.mensajes[1].content)), 'al modelo no se le cuenta qué apps de dinero tiene el teléfono');
    const acciones = ['abrir_app', 'tocar', 'escribir', 'pantalla', 'decir', 'inicio', 'rutina', 'linterna'];
    const plan = async (pasos, contexto, lista = acciones) => { respuesta = { pasos }; return Plan.planear({ frase: 'x', contexto, acciones: lista }); };
    r = await plan([{ tipo: 'linterna', estado: 'encender' }, { tipo: 'abrir_app', app: 'Daviplata' }]);
    nota(r.pasos.length === 1 && r.pasos[0].tipo === 'decir' && r.pasos[0].texto === V.AVISO, 'un plan que abre un banco no se hace a medias: solo lo explica');
    r = await plan([{ tipo: 'abrir_app', app: 'Daviplata' }], {}, ['abrir_app']);
    nota(!r.pasos.length && r.pregunta === V.AVISO && !r.improvisar, 'una app que no sabe «decir» recibe la explicación como pregunta');
    r = await plan([{ tipo: 'pantalla', modo: 'leer' }], { paquete: 'com.nequi.MobileApp' });
    nota(r.pasos[0].tipo === 'decir', 'no lee la pantalla de un banco');
    r = await plan([{ tipo: 'inicio' }, { tipo: 'abrir_app', app: 'WhatsApp' }], { paquete: 'com.nequi.MobileApp' });
    nota(r.pasos.length === 2, 'sí puede salir del banco y seguir en otra app');
    r = await plan([{ tipo: 'rutina', nombre: 'pagos', pasos: [{ tipo: 'abrir_app', app: 'Nequi' }] }]);
    nota(r.pasos[0].tipo === 'decir', 'tampoco escondido dentro de una rutina');

    console.log('\nBlindaje · topes de uso');
    nota(reglasVistas.length === 2 && reglasVistas[0][0] === Limites.MIN && reglasVistas[0][1] === 30 && reglasVistas[1][0] === Limites.DIA, 'los topes son por minuto y por día, y van en la base');
    cuenta.set('nexa-manos:jhonatan', 30); pedidas = [];
    const codigos = [];
    for (const [ruta, b] of [['plan', { frase: 'hola' }], ['manos', { tarea: 't', pantalla: pantalla('com.whatsapp') }], ['github', { repo: 'a/b' }], ['publicar/preparar', { orden: 'x', archivo: { nombre: 'a.apk' } }]]) codigos.push((await llamar('POST /nexus/' + ruta, 'jhonatan', b)).c);
    nota(codigos.every(c => c === 429) && !pedidas.length, 'al llegar al tope, ninguna de las cuatro rutas gasta en el modelo', codigos.join());
    cuenta.clear();

    console.log('\nBlindaje · el token de GitHub es solo del dueño');
    process.env.NEXA_GITHUB_TOKEN = 'token-de-prueba'; process.env.NEXA_MANOS_TODOS = '1';
    const vistas = [];
    global.fetch = async (url, o) => {
        const auth = o.headers.Authorization || ''; vistas.push(auth);
        if (!auth) return { ok: false, status: 404, json: async () => ({}), text: async () => '' };   // privado: sin token no existe
        const v = url.includes('/pulls') ? [] : { full_name: 'dueno/privado', description: 'secreto', html_url: 'https://github.com/dueno/privado', private: true };
        return { ok: true, status: 200, json: async () => v, text: async () => 'README privado' };
    };
    r = await llamar('POST /nexus/github', 'jhonatan', { repo: 'dueno/privado' });
    nota(r.c === 200 && r.b.repo.privado && vistas.every(Boolean), 'el dueño lee su repositorio privado');
    vistas.length = 0;
    r = await llamar('POST /nexus/github', 'otra', { repo: 'dueno/privado' });
    nota(r.c === 404 && vistas.length && !vistas.some(Boolean) && !/secreto|README/.test(JSON.stringify(r.b)), 'otra cuenta no usa el token ni recibe lo que quedó en la caché');
    nota((await GH.leer({ repo: 'dueno/privado' }).catch(e => e)).status === 404, 'sin pedirlo expresamente, nunca se usa el token');
    delete process.env.NEXA_GITHUB_TOKEN; delete process.env.NEXA_MANOS_TODOS;

    console.log('\nBlindaje · claves fuera de los registros');
    const clave = 'Clave_de-prueba.que~no+es=real';
    nota(paraRegistro('/mcp/' + clave) === '/mcp/[oculto]' && paraRegistro('/MCP//' + clave + '/x') === '/MCP//[oculto]/x', 'la del conector MCP');
    nota(paraRegistro('/auth/verify-email/' + 'ab12'.repeat(16)) === '/auth/verify-email/[oculto]' && paraRegistro('/otra/' + 'ab12'.repeat(8)) === '/otra/[oculto]', 'la de verificar el correo y cualquier clave hexadecimal larga');
    nota(paraRegistro('/items/64b7f0c2a1b2c3d4e5f60718/ver') === '/items/64b7f0c2a1b2c3d4e5f60718/ver' && paraRegistro('/mcp') === '/mcp', 'las rutas normales se siguen leyendo igual');
    nota(/\$\{paraRegistro\(req\.path\)\}/.test(require('fs').readFileSync(require('path').join(__dirname, '../index.js'), 'utf8')), 'el registro de peticiones la usa');

    console.log('\nBlindaje · cerrar la sesión de la app en el servidor');
    const cerradas = new Map(), secreto = 'solo-pruebas';
    const validar = Sesiones.crear({ secreto, buscarCuenta: async () => ({}), estaSuspendido: () => false, revocada: async id => cerradas.has(id) });
    const salir = Sesiones.salir({ tokenDePeticion: q => q.t, revocar: async (id, expira) => { cerradas.set(id, expira); } });
    const cerrar = async (t, datos) => { const res = { c: 200, status(c) { this.c = c; return this; }, json() { return this; } }; await salir({ t, usuario: 'ana', userTokenData: datos }, res, e => { throw e; }); return res.c; };
    const nuevo = jwt.sign({ usuario: 'ana', jti: 'a1' }, secreto, { expiresIn: '30d' }), otro = jwt.sign({ usuario: 'ana', jti: 'b2' }, secreto, { expiresIn: '30d' }), viejo = jwt.sign({ usuario: 'ana' }, secreto, { expiresIn: '29d' });
    const { datos } = await validar(nuevo);
    nota(datos.usuario === 'ana' && await cerrar(nuevo, datos) === 200 && (await validar(nuevo)).code === 'SESSION_REVOKED', 'el token cerrado deja de servir');
    nota((await validar(otro)).datos?.usuario === 'ana', 'los otros dispositivos siguen dentro');
    await cerrar(viejo, (await validar(viejo)).datos);
    nota((await validar(viejo)).code === 'SESSION_REVOKED', 'también se puede cerrar un token anterior a este cambio');
    nota([...cerradas.values()].every(f => f > new Date()) && ![...cerradas.keys()].some(k => k.includes(viejo)), 'se guarda una huella hasta que caduque, nunca el token');
    nota(await cerrar('x', { cookie: true, jti: 'c' }) === 400, 'la sesión web conserva su propio cierre');
    const caida = Sesiones.crear({ secreto, buscarCuenta: async () => ({}), estaSuspendido: () => false, revocada: async () => { throw new Error('sin base'); } });
    nota((await caida(otro)).status === 503, 'si no se puede comprobar, no se deja pasar');

    console.log('\nBlindaje · la sesión por cookie es solo de la web');
    const lista = ['https://lurveta.com', 'https://localhost', 'capacitor://localhost', 'http://localhost:3000'];
    nota(Cookies.origenesWeb(lista, true).join() === 'https://lurveta.com', 'en producción, ningún origen local');
    nota(Cookies.origenesWeb(lista, false).includes('http://localhost:3000'), 'en desarrollo se puede seguir probando');

    nota(!registros.some(x => /Saldo|1\.234\.567|token-de-prueba/.test(x)), 'nada privado en los registros');
    console.log(`\n  ${bien} bien, ${mal} mal\n`);
    setTimeout(() => process.exit(mal ? 1 : 0), 30);
})().catch(e => { console.error(e); process.exit(1); });
