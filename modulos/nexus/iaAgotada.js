/**
 * nexus/iaAgotada.js — Lo que Nexa dice cuando el proveedor de IA se queda sin cupo (llm.sinCupo()). Es el límite de todo
 * Lurveta, no el de la persona: nunca se ofrece un plan ni Lurs por esto, y no se promete una hora, porque Groq no la da.
 */
'use strict';
const CODE = 'IA_SIN_CUPO';
const MINUTO = 'Hay mucha gente hablando conmigo ahora mismo. Prueba otra vez en un minuto.';
const LARGO = 'Por ahora se me acabó la inteligencia artificial. Es el límite de todo Lurveta, no el tuyo, y no te desconté nada. Prueba más tarde.';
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
const texto = (limite, donde) => limite === 'minuto' ? MINUTO : limite === 'tope' ? TOPE(donde) : limite === 'cuentas' ? CUENTAS(donde) : LARGO + (SIGUE[donde] || '');
const cuerpo = (limite, donde) => ({ ok: false, code: CODE, limite, error: texto(limite, donde) });

module.exports = { CODE, texto, cuerpo };
