/**
 * Aceptación de los Términos y la Privacidad: la biblioteca (banner «Antes de continuar») y la app de Nexa.
 *
 *   GET  /legal/aceptacion  → { version, aceptada, anterior, enSesion, fecha, documentos, resumen, contacto }
 *        aceptada: la CUENTA ya aceptó la versión vigente, en cualquier sesión. Es lo que mira la app.
 *        anterior: la última versión anterior que aceptó la cuenta («T9.3-P4.8»), o null si nunca aceptó o ya aceptó la vigente.
 *        enSesion: esta sesión ya la aceptó. Es lo que mira la biblioteca, que la pide en cada inicio de sesión.
 *        documentos, resumen y contacto: para que la app los muestre y los lea en voz alta sin escribirlos adentro.
 *   POST /legal/aceptacion  { version, acepto: true }       registra la constancia (cuenta + sesión)
 *
 * Solo cuenta una aceptación explícita: sin `acepto: true` o con una versión que no es la vigente (409) no se guarda nada, y
 * solo responde bien cuando la constancia quedó guardada. Los invitados aceptan en su navegador (no hay cuenta a la que asociarla).
 */
'use strict';

const Aceptacion = require('../modulos/aceptacionLegal');

/** La app dice su versión en la dirección (?nexa_v=) o, desde su parte nativa, en una cabecera. Solo sirve para saber de dónde vino. */
const deLaApp = req => { const v = String(req.query?.nexa_v ?? req.get('x-nexa-version') ?? ''); return /^\d{1,7}$/.test(v) ? `app Nexa ${v}` : null; };

function registrar(app, { verificarToken, tokenDePeticion, ipDe = req => req.ip, cuentaDe = async () => null, mongoose, logger }) {
    const Modelo = Aceptacion.modelo(mongoose);
    const { VERSION } = Aceptacion.Version;
    const uidDe = async req => req.userTokenData?.uid || String((await cuentaDe(req.usuario))?._id || '');   // un pase viejo puede no traerlo
    const sinCache = res => res.set('Cache-Control', 'private, no-store');

    app.get('/legal/aceptacion', verificarToken, async (req, res) => {
        sinCache(res);
        try {
            const { DOCUMENTOS, RESUMEN_APP, CONTACTO } = Aceptacion.Version;
            const [c, cuenta] = await Promise.all([Aceptacion.buscar(Modelo, req.usuario, tokenDePeticion(req)), uidDe(req).then(uid => Aceptacion.deLaCuenta(Modelo, req.usuario, uid))]);
            res.json({ success: true, version: VERSION, aceptada: !!(c || cuenta.vigente), anterior: c ? null : cuenta.anterior, enSesion: !!c, fecha: c?.fecha || cuenta.vigente, documentos: DOCUMENTOS, resumen: RESUMEN_APP, contacto: CONTACTO });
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
                usuario: req.usuario, uid: await uidDe(req), token: tokenDePeticion(req), datosToken: req.userTokenData,
                ip: ipDe(req), navegador: req.get('user-agent'), origen: deLaApp(req) || req.get('origin'),
            });
            if (c?.version !== VERSION) throw new Error('la constancia no quedó guardada');
            res.json({ success: true, version: VERSION, fecha: c.fecha });
        } catch (e) {
            logger.error(`[legal] registrar aceptación de @${req.usuario}: ${e.message}`);
            res.status(500).json({ success: false, error: 'No se pudo registrar tu aceptación. Reintenta.' });
        }
    });

    return { Modelo };
}

module.exports = { registrar };
