/**
 * Lurveta Business — rutas HTTP. El dominio está en modulos/business.js.
 *
 *   GET    /business/me                         { modo, workspace }
 *   PATCH  /business/me/experience              { modo, nombre?, actividad? }
 *   PATCH  /business/me/workspace               { rev, nombre?, actividad?, perfil?{descripcion,sitioWeb} }
 *   POST   /business/me/workspace/desactivar    vuelve a Personal y desactiva (se reactiva al elegir Business)
 *   DELETE /business/me/workspace               { confirmar: <nombre del espacio> } borra espacio y proyectos
 *   GET    /business/me/resumen                 cifras reales del dueño (publicaciones, proyectos, alertas)
 *   GET    /business/me/proyectos?estado=       lista
 *   POST   /business/me/proyectos               { nombre, descripcion?, recursos?[] }
 *   PATCH  /business/me/proyectos/:proyecto           { rev, nombre?, descripcion?, recursos?, estado? }
 *
 * Experiencia ≠ capacidades ≠ suscripción ≠ rol admin. Nada aquí toca saldo, compras, Premium,
 * publicaciones, verificación ni permisos; no cobra nada. Misma sesión que el resto (verificarToken:
 * Bearer o cookie HttpOnly opt-in); Business no tiene autenticación propia.
 *
 * Bandera BUSINESS_EXPERIENCE_ENABLED: apagada salvo '1' en todos los entornos.
 * Apagada → 404 en el servidor (no es un control de la interfaz). Apagarla no borra nada.
 */
'use strict';

const B = require('../modulos/business');

const MODOS = ['personal', 'business'];
const VERSION_ONBOARDING = 1;
const habilitado = (env = process.env) => env.BUSINESS_EXPERIENCE_ENABLED === '1';

function registrar(app, { verificarToken, verificarAdmin, Usuario, Juego, logger }) {
    const err = (res, status, code, error, extra) => res.status(status).json({ success: false, code, error, ...extra });
    const ok = (res, datos) => res.set('Cache-Control', 'private, no-store').json({ success: true, ...datos });
    const puerta = (req, res, next) => habilitado() ? next() : err(res, 404, 'NO_DISPONIBLE', 'No disponible');
    const yo = usuario => Usuario.findOne({ usuario }).select('_id usuario experiencia').lean();

    async function estado(u) {
        const w = await B.deDueno(u._id);
        // modo null = nunca eligió: la interfaz lo trata como Personal y puede ofrecer el onboarding
        return { modo: MODOS.includes(u.experiencia?.modo) ? u.experiencia.modo : null, workspace: B.vistaWs(w) };
    }
    const fijarModo = (u, modo) => Usuario.updateOne({ _id: u._id }, { $set: { experiencia: { modo, version: VERSION_ONBOARDING, actualizado: new Date() } } });

    /** Envuelve una ruta: cuenta del token, errores de negocio → su código, el resto → 500 sin detalles. */
    const ruta = (nombre, fn) => async (req, res) => {
        try {
            const u = await yo(req.usuario);
            if (!u) return err(res, 404, 'NO_ENCONTRADO', 'Cuenta no encontrada');
            await fn(req, res, u);
        } catch (e) {
            if (e instanceof B.ErrorNegocio) return err(res, e.status, e.code, e.message, e.actual ? { actual: e.actual } : undefined);
            logger.error(`[business] ${nombre}: ${e.message}`);
            err(res, 500, 'ERROR', 'No se pudo completar la operación. Inténtalo de nuevo.');
        }
    };
    const espacio = async u => {
        const w = await B.deDueno(u._id);
        if (!w) throw new B.ErrorNegocio(404, 'SIN_ESPACIO', 'Aún no tienes un espacio Business');
        if (w.estado === 'suspendido') throw new B.ErrorNegocio(403, 'SUSPENDIDO', 'Tu espacio Business está suspendido');
        return w;
    };
    const base = [puerta, verificarToken];

    app.get('/business/me', ...base, ruta('me', async (req, res, u) => ok(res, await estado(u))));

    app.patch('/business/me/experience', ...base, ruta('experience', async (req, res, u) => {
        const { modo } = req.body || {};
        if (!MODOS.includes(modo)) return err(res, 400, 'MODO_INVALIDO', 'Elige Personal o Business');
        const actividad = typeof req.body.actividad === 'string' && B.ACTIVIDADES.includes(req.body.actividad) ? req.body.actividad : '';
        // Orden recuperable: primero el espacio (idempotente), después el modo. Un corte entre ambos deja
        // un espacio sin usar, nunca un modo Business sin espacio.
        if (modo === 'business') await B.asegurarWorkspace(u, B.limpiarNombre(req.body.nombre), actividad);
        await fijarModo(u, modo);   // solo el subdocumento de experiencia
        ok(res, await estado({ ...u, experiencia: { modo } }));
    }));

    app.patch('/business/me/workspace', ...base, ruta('workspace', async (req, res, u) => {
        const b = req.body || {};
        const cambios = { rev: b.rev };
        for (const k of ['nombre', 'actividad', 'perfil']) if (k in b) cambios[k] = b[k];
        await B.editarWorkspace(u._id, cambios);
        ok(res, await estado(u));
    }));

    app.post('/business/me/workspace/desactivar', ...base, ruta('desactivar', async (req, res, u) => {
        const w = await espacio(u);
        await fijarModo(u, 'personal');   // primero el modo: un corte deja Personal con espacio activo (inofensivo)
        await B.Workspace.updateOne({ _id: w._id, estado: 'activo' }, { $set: { estado: 'desactivado' }, $inc: { rev: 1 } });
        ok(res, await estado({ ...u, experiencia: { modo: 'personal' } }));
    }));

    app.delete('/business/me/workspace', ...base, ruta('eliminar', async (req, res, u) => {
        const w = await espacio(u);
        if (String(req.body?.confirmar ?? '').trim() !== w.nombre) return err(res, 400, 'CONFIRMAR', 'Escribe el nombre exacto del espacio para confirmar');
        await fijarModo(u, 'personal');
        await B.eliminarWorkspace(w);
        logger.info(`[business] espacio ${w._id} eliminado por su dueño`);
        ok(res, await estado({ ...u, experiencia: { modo: 'personal' } }));
    }));

    app.get('/business/me/resumen', ...base, ruta('resumen', async (req, res, u) => ok(res, await B.resumen(await espacio(u), Juego, u.usuario))));

    app.get('/business/me/proyectos', ...base, ruta('proyectos', async (req, res, u) => {
        ok(res, { proyectos: (await B.proyectosDe(await espacio(u), req.query.estado)).map(B.vistaProyecto) });
    }));

    app.post('/business/me/proyectos', ...base, ruta('crear-proyecto', async (req, res, u) => {
        res.status(201);
        ok(res, { proyecto: B.vistaProyecto(await B.crearProyecto(await espacio(u), Juego, u.usuario, req.body || {})) });
    }));

    app.patch('/business/me/proyectos/:proyecto', ...base, ruta('editar-proyecto', async (req, res, u) => {
        ok(res, { proyecto: B.vistaProyecto(await B.editarProyecto(await espacio(u), Juego, u.usuario, req.params.proyecto, req.body || {})) });
    }));

    // ── Panel admin: permisos (rutas/adminPanel.js → /admin/business) y auditoría automática en verificarAdmin.
    // No dependen de la bandera: los espacios existentes se pueden revisar aunque la función esté apagada.
    if (verificarAdmin) {
        const adm = (nombre, fn) => async (req, res) => {
            try { await fn(req, res); }
            catch (e) {
                if (e instanceof B.ErrorNegocio) return err(res, e.status, e.code, e.message);
                logger.error(`[business] admin ${nombre}: ${e.message}`); err(res, 500, 'ERROR', 'No se pudo completar la operación');
            }
        };
        app.get('/admin/business/estado', verificarAdmin, adm('estado', async (req, res) => ok(res, { bandera: habilitado(), ...(await B.estadoGlobal()) })));
        app.get('/admin/business/espacios', verificarAdmin, adm('espacios', async (req, res) => ok(res, { espacios: await B.listarAdmin(Usuario, { q: req.query.q, estado: req.query.estado, antes: req.query.antes }) })));
        for (const accion of ['suspender', 'reactivar'])
            app.post(`/admin/business/espacios/:ws/${accion}`, verificarAdmin, adm(accion, async (req, res) => {
                const w = await B.moderar(req.params.ws, accion, { motivo: req.body?.motivo, por: req.admin?.usuario || 'admin' });
                logger.info(`[business] espacio ${w._id} → ${w.estado} por @${req.admin?.usuario}`);
                ok(res, { espacio: { id: w._id, estado: w.estado } });
            }));
    }

    B.Workspace.init().catch(e => logger.warn(`[business] índices: ${e.message}`));
    B.Proyecto.init().catch(e => logger.warn(`[business] índices: ${e.message}`));
    // Ciclo de vida: termina eliminaciones interrumpidas y borra espacios de cuentas eliminadas
    const rec = () => B.reconciliar(Usuario).then(n => n && logger.info(`[business] reconciliación: ${n} espacio(s)/proyecto(s) sin dueño eliminados`)).catch(e => logger.warn(`[business] reconciliación: ${e.message}`));
    setTimeout(rec, 90e3).unref();
    setInterval(rec, 6 * 3600e3).unref();
    return { habilitado };
}

module.exports = { registrar, habilitado, MODOS, Workspace: B.Workspace, limpiarNombre: B.limpiarNombre, ACTIVIDADES: B.ACTIVIDADES };
