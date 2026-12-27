/**
 * casa.js — «La casa de Nexa»: encargos largos que siguen con el celular apagado.
 *
 * APAGADA mientras NEXA_CASA no sea «1»: sin eso ninguna ruta existe. Quién puede lo dice `puede(usuario)`, que llega de afuera:
 * devuelve null, o los límites de su plan { mes, espera, minutos, consultas, centavos } (sin `mes` cuando gastan de «Tu uso de Nexa»). Sin él, en la fase de prueba, solo entran
 * la cuenta del dueño y las de NEXA_CASA_CUENTAS (nombres de usuario separados por comas). Ver y borrar lo propio siempre se puede.
 *
 *  La persona, con su sesión normal:
 *    GET    /casa                               { puede, limites, llevas, apagada, casas, topes }
 *    DELETE /casa                               borra encargos, archivos y casas de la cuenta
 *    PUT    /casa/interruptor { apagada }       apaga la casa al momento, o la prende
 *    POST   /casa/equipos { nombre }            crea una casa; su clave se ve solo aquí · DELETE /casa/equipos/:id la anula
 *    POST   /casa/encargos { orden, pedido, topes? } · GET /casa/encargos?desde= (con `mirar`: en cuántos segundos volver a preguntar) · GET|DELETE /casa/encargos/:id
 *    POST   /casa/encargos/:id/pausar|seguir|cancelar
 *    POST   /casa/encargos/:id/permiso { permiso, huella, respuesta: si|no }
 *    GET    /casa/archivos/:id                  descarga
 *  El dueño, para la casa común (la que trabaja para muchas personas):
 *    GET    /casa/comunes                       { casas, apagada, encargos (cuántos), hoy: { centavos, tope } }, sin nombres ni contenidos
 *    POST   /casa/comunes { nombre, ip?, carriles } · DELETE /casa/comunes/:id · PUT /casa/comunes/interruptor { apagada }
 *  El dueño, desde su panel (sesión de /admin, no la llave maestra):
 *    GET    /admin/empresa/casa                 { encendida, casas, encargos, hoy, iaVuelve }
 *    POST   /admin/empresa/casa                 crea la clave de la casa (se ve solo aquí) y anula las de antes · DELETE /admin/empresa/casa/:id la anula
 *  La casa, con «Authorization: Casa <clave>» (esa clave no sirve en ninguna ruta de arriba):
 *    POST   /casa/trabajo/tomar                 → { encargo | null, espera }
 *    POST   /casa/trabajo/direccion { url }     → { puede }: antes de seguir un desvío a otra web
 *    POST   /casa/trabajo/:id/senal|pensar { ficha, vista? }
 *    POST   /casa/trabajo/:id/dejar { ficha }   se apaga con orden: el encargo vuelve a la fila
 */
'use strict';
const rateLimit = require('express-rate-limit');
const Buscador = require('../modulos/nexus/buscador');
const Limites = require('../modulos/limites');
const dueno = require('../modulos/dueno');
const Bolsa = require('../modulos/nexus/bolsa'), PlanApp = require('../modulos/nexus/planApp');

const { leida, sitio } = require('../modulos/casa/fuentes');

const encendida = (env = process.env) => env.NEXA_CASA === '1';
const cuentas = (env = process.env) => String(env.NEXA_CASA_CUENTAS || '').split(',').map(x => x.trim()).filter(Boolean);
const DIA = 864e5, NUEVOS_DIA = 30;

function registrar(app, { verificarToken, Usuario, logger, puede = null, buscar = Buscador.buscarEnWeb, verificarAdmin = null }) {
    // El panel (Empresa → Operación) también tiene que poder decir que está apagada
    if (!encendida()) { if (verificarAdmin) app.get('/admin/empresa/casa', verificarAdmin, (req, res) => res.json({ success: true, encendida: false })); return false; }
    const F = require('../modulos/casa/fila'), C = require('../modulos/casa/cerebro');   // aquí y no arriba: apagada, ni sus colecciones se crean
    F.indices().catch(e => logger.error(`[casa] índices: ${e.message}`));
    const esDueno = async usuario => { const u = await Usuario.findOne({ usuario }).select('email').lean(); return !!u?.email && dueno.correos().includes(String(u.email).toLowerCase()); };
    /** Los límites de esa cuenta, o null. Si no se puede averiguar, es no. */
    const derecho = async (usuario, req) => { try { return puede ? await puede(usuario, req) || null : cuentas().includes(usuario) || await esDueno(usuario) ? {} : null; } catch (e) { logger.error(`[casa] puede: ${e.message}`); return null; } };
    // Encendida solo para la versión de prueba del dueño: para los demás es como si no existiera, y así la app no la ofrece con un plan
    const sinAbrir = puede?.existe === false, noEsta = res => void res.status(404).json({ success: false, code: 'NO_ESTA', error: 'Esa ruta no existe.' });
    const conPlan = async (req, res, next) => { req.limites = await derecho(req.usuario, req); if (req.limites) return next(); if (sinAbrir) return noEsta(res); res.status(403).json({ success: false, ...(puede ? { code: 'SIN_PLAN', error: 'Los encargos largos no están en tu plan.' } : { code: 'EN_PRUEBA', error: 'La casa de Nexa todavía está en prueba.' }) }); };
    const soloDueno = async (req, res, next) => { try { if (await esDueno(req.usuario)) return next(); } catch (e) { logger.error(`[casa] ${e.message}`); } res.status(404).json({ success: false, code: 'NO_ESTA', error: 'Esa ruta no existe.' }); };
    const h = f => async (req, res) => { try { const r = await f(req, res); if (!res.headersSent) res.json({ success: true, ...r }); } catch (e) {
        if (e instanceof F.Fallo) return res.status(e.status).json({ success: false, code: e.code, error: e.message });
        logger.error(`[casa] ${req.method} ${req.route?.path}: ${e.message}`); res.status(500).json({ success: false, code: 'FALLO', error: 'No se pudo. Inténtalo otra vez.' }); } };
    const yo = [verificarToken], paga = [verificarToken, conPlan], jefe = [verificarToken, soloDueno], U = req => req.usuario;

    // «Tu uso de Nexa»: para empezar tiene que quedar algo; lo que gasta cada paso se suma mientras trabaja y nunca lo corta a la mitad.
    // Quien entra por su plan trae límites; el dueño, en su versión de prueba, llega sin ninguno y no gasta.
    const conLimites = l => !!l && Object.keys(l).length > 0;
    const cuentaDe = usuario => Usuario.findOne({ usuario }).select(PlanApp.CAMPOS).lean();
    const conUso = async (req, res, next) => {
        try { if (!Bolsa.activa() || !conLimites(req.limites) || await Bolsa.hayUso(req.usuario, await cuentaDe(req.usuario))) return next(); } catch (e) { logger.error(`[casa] bolsa: ${e.message}`); return res.status(503).json({ success: false, code: 'FALLO', error: 'No se pudo. Inténtalo otra vez.' }); }
        res.status(402).json({ success: false, code: 'IA_LIMITE', error: 'Se acabó tu uso de Nexa por ahora. Espera a que se renueve para este encargo.' });
    };
    const gasta = async (usuario, micro) => { if (!Bolsa.activa() || !(micro > 0)) return null; try { if (conLimites(await derecho(usuario))) return await Bolsa.gastar(usuario, await cuentaDe(usuario), micro); } catch (e) { logger.error(`[casa] bolsa: ${e.message}`); } return null; };
    const devuelve = async (usuario, gastos) => { if (gastos?.length) try { await Bolsa.devolver(usuario, gastos); } catch (e) { logger.error(`[casa] bolsa: ${e.message}`); } };
    app.get('/casa', ...yo, h(async (r, res) => { const l = await derecho(U(r), r); if (!l && sinAbrir) return noEsta(res); return { puede: !!l, limites: l, llevas: await F.llevaMes(U(r)), apagada: await F.apagada(U(r)) || await F.apagada(F.TODAS), casas: await F.casas(U(r)), topes: F.TOPES }; }));
    app.delete('/casa', ...yo, h(async r => { await F.borrarTodo(U(r)); }));
    app.put('/casa/interruptor', ...yo, h(async r => { if (typeof r.body?.apagada !== 'boolean') throw new F.Fallo(400, 'DATOS', 'Falta decir si la apago.'); await F.apagar(U(r), r.body.apagada); return { apagada: r.body.apagada }; }));
    app.post('/casa/equipos', ...paga, h(async r => ({ casa: await F.crearCasa(U(r), r.body?.nombre) })));
    app.delete('/casa/equipos/:id', ...yo, h(async r => { await F.anularCasa(U(r), r.params.id); }));
    app.post('/casa/encargos', ...paga, conUso, h(async r => {
        if (!(await Limites.permitir(`casa:nuevos:${U(r)}`, [[DIA, NUEVOS_DIA]]))) throw new F.Fallo(429, 'MUCHOS_HOY', 'Por hoy ya van muchos encargos. Mañana seguimos.');
        return { encargo: await F.encargar(U(r), r.body || {}, r.limites) };
    }));
    app.get('/casa/encargos', ...yo, h(async r => { const ahora = new Date(), encargos = await F.lista(U(r), typeof r.query.desde === 'string' ? r.query.desde : null); return { ahora, encargos, mirar: await F.mirar(U(r)) }; }));
    app.get('/casa/encargos/:id', ...yo, h(async r => ({ encargo: await F.ver(U(r), r.params.id) })));
    app.delete('/casa/encargos/:id', ...yo, h(async r => { await F.borrar(U(r), r.params.id); }));
    for (const que of ['pausar', 'seguir', 'cancelar']) app.post(`/casa/encargos/:id/${que}`, ...(que === 'seguir' ? [...paga, conUso] : yo), h(async r => { const encargo = await F.mover(U(r), r.params.id, que); await devuelve(U(r), encargo[F.DEVOLVER]); return { encargo }; }));
    app.post('/casa/encargos/:id/permiso', ...paga, h(async r => ({ encargo: await F.responder(U(r), r.params.id, r.body || {}) })));
    app.get('/casa/archivos/:id', ...yo, h(async (r, res) => {
        const a = await F.archivoDe(U(r), r.params.id);
        // Siempre como descarga: un archivo hecho con lo que dice una página ajena no corre dentro de Lurveta
        res.set({ 'Content-Type': `${a.tipo}; charset=utf-8`, 'Content-Disposition': `attachment; filename="${a.nombre}"`, 'X-Content-Type-Options': 'nosniff', 'Content-Security-Policy': "default-src 'none'; sandbox", 'Cache-Control': 'private, no-store' }).send(a.datos.buffer ? Buffer.from(a.datos.buffer) : a.datos);
    }));

    // ── El dueño: la casa común ──
    app.get('/casa/comunes', ...jefe, h(async () => ({ casas: await F.casas(null), ...await F.comoVa() })));
    app.post('/casa/comunes', ...jefe, h(async r => ({ casa: await F.crearComun(r.body || {}) })));
    app.put('/casa/comunes/interruptor', ...jefe, h(async r => { if (typeof r.body?.apagada !== 'boolean') throw new F.Fallo(400, 'DATOS', 'Falta decir si la apago.'); await F.apagar(F.TODAS, r.body.apagada); return { apagada: r.body.apagada }; }));
    app.delete('/casa/comunes/:id', ...jefe, h(async r => { await F.anularCasa(null, r.params.id); }));

    // ── El dueño, desde el panel ── verificarAdmin ya exige que sea él (/admin/empresa); la llave maestra no es su sesión
    if (verificarAdmin) {
        const suya = [verificarAdmin, (req, res, next) => req.admin?.rol === 'owner' && req.admin.email ? next() : res.status(403).json({ success: false, error: 'Entra al panel con tu cuenta de dueño, no con la llave maestra.' })];
        app.get('/admin/empresa/casa', ...suya, h(async () => ({ encendida: true, planes: process.env.NEXA_CASA_PLANES === '1', casas: await F.casas(null), ...await F.comoVa() })));
        app.post('/admin/empresa/casa', ...suya, h(async (r, res) => { res.set('Cache-Control', 'no-store'); const c = await F.crearComun({ nombre: 'Casa de los encargos', carriles: 1, unica: true }); logger.info(`[casa] @${r.admin.usuario} creó una clave de la casa; las de antes quedaron anuladas`); return { casa: c }; }));
        app.delete('/admin/empresa/casa/:id', ...suya, h(async r => { await F.anularCasa(null, r.params.id); logger.info(`[casa] @${r.admin.usuario} anuló una clave de la casa`); }));
    }

    // ── La casa ──
    const tope = rateLimit({ windowMs: 60_000, max: 1500, standardHeaders: true, legacyHeaders: false, message: { success: false, code: 'DESPACIO', error: 'Demasiadas llamadas.' } });
    const casa = async (req, res, next) => {
        try { const c = await F.entrar(/^Casa (\S+)$/.exec(req.get('authorization') || '')?.[1], req.ip); if (!c) return res.status(401).json({ success: false, code: 'CLAVE', error: 'Esa clave no sirve.' }); req.casa = c; next(); }
        catch (e) { logger.error(`[casa] entrar: ${e.message}`); res.status(500).json({ success: false, code: 'FALLO', error: 'No se pudo.' }); }
    };
    const deCasa = e => ({ id: String(e._id), ficha: e.prestamo?.ficha, orden: e.orden, pasos: e.pasos.map(p => ({ n: p.n, texto: p.texto, estado: p.estado })) });
    app.post('/casa/trabajo/tomar', tope, casa, h(async r => { const e = await F.tomar(r.casa, derecho); return { encargo: e ? deCasa(e) : null, espera: F.iaVuelve() ? 60 : 15 }; }));
    app.post('/casa/trabajo/direccion', tope, casa, h(async r => ({ puede: !!C.direccion(r.body?.url) })));
    /** Cierra un encargo con lo que haya comprobado. Sin nada útil no se cobra: ni el encargo del mes ni «Tu uso de Nexa». */
    async function cerrar(e, a) {
        const archivos = await F.Archivo.find({ encargo: e._id }).select('nombre').lean(), x = C.entrega(e, a, archivos.length);
        if (x.datos.length && !archivos.some(y => y.nombre.endsWith('.csv'))) await F.guardar(e, { nombre: 'precios.csv', tipo: 'text/csv', datos: Buffer.from(C.tabla(x.datos), 'utf8') });
        await F.terminar(e, { ...x, texto: x.texto + (!x.ok && (e.contado || e.gastos?.length) ? ' Este encargo no te gastó nada.' : '') });
        if (!x.ok) { await F.noCuenta(e); await devuelve(e.usuario, e.gastos); }
        return { sigue: false, estado: x.ok ? 'listo' : 'fallo' };
    }
    /** `F.seguir`, y si llegó a un tope lo cierra en vez de dejarlo en pausa con lo gastado. */
    const seguir = async (r, uso, mas) => { try { return await F.seguir(r.casa, r.params.id, r.body?.ficha, uso, mas); } catch (e) { if (e.encargo) await cerrar(e.encargo, { accion: 'cerrar' }); throw e; } };
    app.post('/casa/trabajo/:id/senal', tope, casa, h(async r => { await seguir(r); }));
    app.post('/casa/trabajo/:id/dejar', tope, casa, h(async r => { await F.soltar(await seguir(r), 'CASA_APAGADA'); }));
    app.post('/casa/trabajo/:id/pensar', tope, casa, h(async r => {
        let e = await seguir(r); const v = C.limpiarVista(r.body?.vista);
        if (v) e = await F.vio(e, [v.url, ...v.enlaces.map(x => x.u)].filter(Boolean));
        if (leida(v)) e = await F.leyo(e, v);
        const archivos = await F.Archivo.find({ encargo: e._id }).select('nombre').lean(), { accion: a, uso } = await C.pensar(e, v, archivos);
        const gastado = await gasta(e.usuario, uso.microUsd);
        e = await seguir(r, { ...uso, gastado }, { entrega: ['fin', 'no_puedo', 'cerrar'].includes(a?.accion) });   // lo gastado se cuenta aunque la acción no sirva
        if (a) e = await F.cambiar(e, { $set: { mudas: 0, tercas: a.accion === 'nada' || a.forzada ? (e.tercas || 0) + 1 : 0 } });
        if (!a) {
            const ms = C.sinCupo(); if (!ms) { const s = await F.muda(e); if (s) return { sigue: true, espera: s }; await F.sinIA(e, 600_000, 'La IA no contesta. Sigo solo cuando vuelva.'); throw new F.Fallo(409, 'SIN_IA', 'La IA no contesta por ahora. El encargo sigue solo cuando vuelva.'); } await F.sinIA(e, ms); throw new F.Fallo(409, 'SIN_IA', 'La IA no tiene cupo por ahora. El encargo sigue solo cuando vuelva.'); }
        switch (a.accion) {
            case 'plan': await F.planear(e, a.pasos); return { sigue: true };
            case 'paso': await F.paso(e, a.texto); return { sigue: true };
            case 'anotar': e = await F.anotar(e, a.texto); if (a.url) { e = await F.anotada(e, a.url, a.texto); if (!e.pasos?.at(-1)?.detalle) await F.detalle(e, `Anoté lo de ${sitio(a.url)}`); } return { sigue: true };
            case 'dato': e = await F.dato(e, a); await F.detalle(e, `${a.precio} en ${sitio(a.url)}`); return { sigue: true };
            case 'guardar': e = await F.usadas(e, a.de); await F.guardar(e, { nombre: a.nombre, tipo: a.tipo, datos: Buffer.from(a.contenido, 'utf8') }); await F.detalle(e, `Guardé ${a.nombre}`); return { sigue: true, archivo: { nombre: a.nombre, contenido: a.contenido } };
            case 'buscar': {
                e = await F.cambiar(e, { $set: { busquedas: (e.busquedas || 0) + 1 } }); await F.detalle(e, `Busco «${a.consulta}»`); let l = [], error = null;
                try { l = (await buscar(a.consulta)).slice(0, 12); } catch (x) { error = 'el buscador no respondió'; logger.warn(`[casa] buscar: ${x.message}`); }
                if (l.length < 3) { const t = C.enTiendas(e.orden, a.consulta); if (t.length) { l = [...l, ...t]; error = null; } }
                const vista = C.limpiarVista({ titulo: `Resultados de «${a.consulta}»`, texto: l.map((x, i) => `${i + 1}. ${x.titulo}: ${x.descripcion || ''}`).join('\n') || 'Sin resultados.', error, enlaces: l.map(x => ({ t: x.titulo, u: x.url })) });
                await F.vio(e, vista.enlaces.map(x => x.u)); return { sigue: true, vista };
            }
            case 'abrir': await F.detalle(e, `Leo ${sitio(a.url)}`); return { sigue: true, abrir: a.url };
            case 'leer_mas': return { sigue: true, leerMas: true };
            case 'pedir': await F.pedir(e, a); return { sigue: false, estado: 'espera_si' };
            case 'fin': case 'no_puedo': case 'cerrar': return cerrar(e, a);
            default: return { sigue: true };   // el modelo no dio con una acción válida: se intenta otra vez, contando en sus consultas
        }
    }));
    app.use('/casa', (req, res) => res.status(404).json({ success: false, code: 'NO_ESTA', error: 'Esa ruta no existe.' }));
    logger.info('[casa] la casa de Nexa está encendida');
    return true;
}
module.exports = { registrar, encendida };
