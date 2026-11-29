/**
 * Aceptación de los Términos y la Privacidad desde la biblioteca (banner «Antes de continuar»).
 *
 *   GET  /legal/aceptacion  → { version, aceptada, fecha }   ¿esta sesión ya aceptó la versión vigente?
 *   POST /legal/aceptacion  { version, acepto: true }       registra la constancia (cuenta + sesión)
 *
 * Solo cuenta una aceptación explícita: sin `acepto: true` o con una versión que no es la
 * vigente no se guarda nada. Los invitados aceptan en su navegador (no hay cuenta a la que asociarla).
 */
'use strict';

const Aceptacion = require('../modulos/aceptacionLegal');

function registrar(app, { verificarToken, tokenDePeticion, ipDe = req => req.ip, mongoose, logger }) {
    const Modelo = Aceptacion.modelo(mongoose);
    const { VERSION } = Aceptacion.Version;
    const sinCache = res => res.set('Cache-Control', 'private, no-store');

    app.get('/legal/aceptacion', verificarToken, async (req, res) => {
        sinCache(res);
        try {
            const c = await Aceptacion.buscar(Modelo, req.usuario, tokenDePeticion(req));
            res.json({ success: true, version: VERSION, aceptada: !!c, fecha: c?.fecha || null });
        } catch (e) {
            logger.error(`[legal] consultar aceptación: ${e.message}`);
            res.status(503).json({ success: false, error: 'No se pudo comprobar la aceptación. Reintenta.' });
        }
    });

    app.post('/legal/aceptacion', verificarToken, async (req, res) => {
        sinCache(res);
        if (req.body?.acepto !== true)
            return res.status(400).json({ success: false, code: 'ACEPTACION_EXPLICITA', error: 'Para continuar tienes que aceptar expresamente los Términos y la Política de privacidad.' });
        if (req.body?.version !== VERSION)
            return res.status(409).json({ success: false, code: 'VERSION_DESACTUALIZADA', version: VERSION, error: 'Los documentos legales cambiaron. Recarga la página para ver la versión vigente.' });
        try {
            const c = await Aceptacion.registrar(Modelo, {
                usuario: req.usuario, token: tokenDePeticion(req), datosToken: req.userTokenData,
                ip: ipDe(req), navegador: req.get('user-agent'), origen: req.get('origin'),
            });
            res.json({ success: true, version: VERSION, fecha: c?.fecha || new Date() });
        } catch (e) {
            logger.error(`[legal] registrar aceptación de @${req.usuario}: ${e.message}`);
            res.status(500).json({ success: false, error: 'No se pudo registrar tu aceptación. Reintenta.' });
        }
    });

    return { Modelo };
}

module.exports = { registrar };
