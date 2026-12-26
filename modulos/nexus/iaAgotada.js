/**
 * nexus/iaAgotada.js — Lo que Nexa dice cuando el proveedor de IA se queda sin cupo (llm.sinCupo()). Es el límite de todo
 * Lurveta, no el de la persona: nunca se ofrece un plan ni Lurs por esto. La hora se dice solo si el proveedor la dio, y como aproximada.
 */
'use strict';
const CODE = 'IA_SIN_CUPO';
const MINUTO = 'Hay mucha gente hablando conmigo ahora mismo. Prueba otra vez en un minuto.';
const LARGO = 'Por ahora se me acabó la inteligencia artificial. Es el límite de todo Lurveta, no el tuyo, y no te desconté nada. Prueba más tarde.';
/** «Prueba otra vez hacia las 4:20 p. m.»: redondeada hacia arriba, de a 10 minutos. */
const conHora = vision => { const v = require('./llm').vuelve({ vision }); if (!v || v > Date.now() + 864e5) return LARGO; const d = new Date(Math.ceil(v / 6e5) * 6e5), dia = x => new Date(x - 5 * 36e5).toISOString().slice(0, 10), h = d.toLocaleTimeString('es-CO', { timeZone: 'America/Bogota', hour: 'numeric', minute: '2-digit' });
    return LARGO.replace('Prueba más tarde.', `Prueba otra vez${dia(d) === dia(Date.now()) ? '' : ' mañana'} hacia ${/^1:/.test(h) ? 'la' : 'las'} ${h}, hora de Colombia.`); };
// El tope diario de gasto entre todas las cuentas (topeDia.js): ahí la hora sí se sabe
const TOPE = donde => `Por hoy se acabó la inteligencia artificial para ${donde ? 'conversar' : 'esto'}. Es el límite de todo Lurveta, no el tuyo, y no te desconté nada. Vuelve a estar disponible a las 12 de la noche, hora de Colombia.`
    + (donde === 'telefono' ? ' Leerte la pantalla, mirar con la cámara, llamar, abrir tus apps, los recordatorios y la emergencia siguen funcionando.' : SIGUE[donde] || '');
// Muchas cuentas nuevas de una misma persona (grupos.js)
const CUENTAS = donde => `Hoy se usaron muchas cuentas nuevas desde este mismo celular o conexión. Por eso ${donde ? 'no puedo conversar' : 'esto no está disponible'} en esta cuenta hasta las 12 de la noche, hora de Colombia. No te desconté nada.`
    + (donde === 'telefono' ? ' Leerte la pantalla, mirar con la cámara, llamar, abrir tus apps, los recordatorios y la emergencia siguen funcionando.' : SIGUE[donde] || '');
const SIGUE = {
    telefono: ' Llamar, abrir tus apps, los recordatorios y la emergencia siguen funcionando.',
    chat: ' Todavía puedo buscar en el catálogo, mostrarte los cursos de Academy o revisar tu cuenta.',
};
/** limite: 'minuto' | 'dia' | 'pausa' (corte por gasto) | 'tope' (el nuestro) | 'cuentas' (esta cuenta). donde: qué sigue funcionando ahí ('telefono', 'chat' o nada). */
const texto = (limite, donde, vision) => limite === 'minuto' ? MINUTO : limite === 'tope' ? TOPE(donde) : limite === 'cuentas' ? CUENTAS(donde) : (limite === 'dia' ? conHora(vision) : LARGO) + (SIGUE[donde] || '');
const cuerpo = (limite, donde, vision) => ({ ok: false, code: CODE, limite, error: texto(limite, donde, vision) });

module.exports = { CODE, texto, cuerpo };
