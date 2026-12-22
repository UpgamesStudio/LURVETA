/**
 * ══════════════════════════════════════════════════════════════════
 *  nexus/intencion.js — Qué quiere realmente quien escribe
 *
 *  Nexa no trata cualquier frase como una búsqueda en el catálogo. Aquí
 *  se estima la intención por SEÑALES PONDERADAS (frases y combinaciones,
 *  no una palabra suelta) y con el contexto de la conversación: una
 *  réplica corta («¿y cuánto cuesta?») hereda el tema del turno anterior.
 *
 *  Con el modelo disponible es solo una pista que se le pasa; sin modelo,
 *  decide qué responde el modo de respaldo (cerebro.js). Si ninguna señal
 *  es clara devuelve «general» y el respaldo pide una aclaración en vez de
 *  improvisar una lista de publicaciones.
 * ══════════════════════════════════════════════════════════════════
 */
'use strict';

const norm = s => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[¿?¡!.,;:()"«»]/g, ' ').replace(/\s+/g, ' ').trim();

// Temas que se pueden aprender (para academy_cursos) y marcas de ayuda técnica
const TEMA_APRENDER = /\b(python|javascript|js|typescript|html|css|java|c\+\+|c#|php|sql|react|node|web|programacion|programar|codigo|desarrollo|backend|frontend|algoritmos?|bases? de datos|git|unity|godot|ingles|matematicas?|diseno|modding)\b/;
const CODIGO = /\b(programar|programacion|codigo|script|funcion|bug|error de (codigo|sintaxis|compilacion)|compila|depurar|debug|algoritmo|python|javascript|typescript|html|css|java|php|sql|react|node|api|regex|json|array|bucle|variable|clase)\b/;

// [intención, patrón, peso]. Gana la suma mayor; un patrón de frase pesa más que una palabra.
const SENALES = [
    ['saludo', /^(hola|buenas|buenos dias|buenas tardes|buenas noches|hey|que tal|holi|saludos)( nexa)?$/, 5],
    ['gracias', /^(muchas )?gracias|^(ok|vale|listo|perfecto|genial)( gracias)?$/, 5],

    ['educativa', /\b(quiero|quisiera|me gustaria|necesito|como puedo|donde puedo|ayudame a)\s+(aprender|estudiar|formarme|capacitarme)\b/, 6],
    ['educativa', /\b(aprender|aprendo|estudiar|ensename|ensenarme|enseñame)\b/, 3],
    ['educativa', /\b(cursos?|clases?|tutorial(es)?|leccion(es)?|certificado|formacion)\b/, 3],
    ['educativa', /\bacademy\b/, 5],
    ['educativa', /\bque (me )?recomiendas (aprender|estudiar)\b|\baprender algo nuevo\b/, 6],

    ['tecnica', /\b(ayudame|ayudarme|ayuda|puedes ayudar)\b.*\b(programar|codigo|script|error|bug|funcion)\b/, 6],
    ['tecnica', /\b(como (hago|se hace|creo|escribo)|por que (falla|no funciona|me da error))\b.*/, 2],
    ['tecnica', /\b(no (me )?(funciona|abre|inicia|carga|instala)|se (cierra|congela|traba)|pantalla negra|crashea|lag)\b/, 4],
    ['tecnica', CODIGO, 2],

    ['lurveta', /\bque (puedo hacer|se puede hacer|hay|ofrece|servicios)\b.*\b(lurveta|aqui|la plataforma|esta app)\b/, 7],
    ['lurveta', /\b(que es|para que sirve|como funciona) (lurveta|esto|esta plataforma|la plataforma)\b/, 7],
    ['lurveta', /\bpor donde (empiezo|empezar|comienzo)\b|\bexplorar lurveta\b|\bservicios\b/, 4],

    ['shield', /\bshield( cloud| core)?\b/, 8],
    ['business', /\b(lurveta )?business\b|\bmodo profesional\b|\bpanel profesional\b|\bpost studio\b|\b(mi )?(equipo|empresa|negocio)\b/, 5],
    ['premium', /\bpremium\b|\bsuscripcion(es)?\b|\b(plan|planes)\b/, 5],
    ['premium', /\bque incluye\b|\bcuanto (cuesta|vale)\b|\bbeneficios\b/, 1],

    ['retiros', /\b(retir(o|ar|arlo|arlos|os)|cobrar|sacar (mi |el )?(dinero|plata|saldo)|paypal|mercado pago)\b/, 6],
    ['mi_cuenta', /\b(cuanto|cuanta)\s+(dinero|plata|saldo|upcoins?|lurs?|uc|llevo|tengo|he ganado|gane)\b/, 7],
    ['mi_cuenta', /\bmi (saldo|dinero|cuenta|plata)\b|\bmis (upcoins|lurs|ganancias|monedas)\b/, 6],
    ['mis_publicaciones', /\bmis (publicaciones|mods|aportes|juegos|videos|apps)\b|\bcomo van mis\b|\b(por que|porque) (rechazaron|me rechazaron)\b/, 7],
    ['economia', /\b(upcoins?|lurs?|uc|monedas?|gan(o|ar|e|as|amos) (dinero|plata)|monetiz|ganancias?|cpm|visualizaciones de publicidad|cuanto pagan?)\b/, 4],
    ['pagos', /\b(recargar?|comprar (upcoins|lurs|monedas)|pagar con|tarjeta|metodos? de pago|reembolso|retracto)\b/, 5],

    ['publicar', /\bcomo (publico|subo|publicar|subir|comparto)\b|\b(publicar|subir) (una?|mi|el|la)\b/, 7],
    ['publicar', /\b(publicar|publicacion|subir)\b.*\b(aplicacion|app|juego|mod|video|software|enlace|link)\b/, 4],
    ['normas', /\b(normas?|reglas?|prohibido|permitido|esta permitido|se puede subir|pirateria|crack|baneo|sancion)\b/, 5],
    ['verificacion', /\b(verific(ar|acion|ado|arme)|insignia)\b/, 6],
    ['descargar', /\bcomo (descargo|descargar|bajo|bajar)\b|\bpagina puente\b|\banuncios?\b|\b(enlace|link) (caido|roto|no funciona)\b/, 6],
    ['cuenta', /\b(cambiar|editar) (mi )?(nombre|avatar|foto|portada|bio|contrasena|correo|email)\b|\bnotificaciones\b|\bcerrar sesion\b|\beliminar (mi )?cuenta\b/, 6],
    ['soporte', /\b(soporte|contactar|reportar|denunciar|me (hackearon|robaron)|estafa|acoso|ayuda humana|hablar con (alguien|una persona))\b/, 6],
    ['soporte', /\b(seguridad|privacidad|datos personales)\b/, 3],
    ['live', /\b(live|lives|en vivo|transmitir|transmision|stream|regalos|super chat)\b/, 5],
    ['blogs', /\b(blogs?|mi sitio|landing|dominio propio)\b/, 5],
    ['chats', /\b(chats?|mensajes privados|grupos?)\b/, 4],
    ['videos', /\bvideos?\b/, 2],

    // «¿Funciona en mi celular?» y «¿cómo consigo más descargas?»: tienen herramientas propias
    ['compatibilidad', /\b(funciona|funcionara|corre|correra|sirve|servira|anda|va|ira|aguanta|soporta|jala)\b.*\b(en )?(mi|el) (celular|cel|telefono|movil|android|iphone|pc|computador|computadora|portatil|laptop|equipo|tablet)\b/, 8],
    ['compatibilidad', /\b(mi|el) (celular|telefono|movil|pc|computador|portatil|equipo)\b.*\b(aguanta|soporta|corre|mueve|puede con)\b/, 8],
    ['compatibilidad', /\b(requisitos|compatible|compatibilidad|cuanta ram|gama baja)\b/, 5],
    ['consejos', /\b(mas|conseguir|tener|ganar|aumentar)\s+(descargas|likes|seguidores|visitas)\b/, 7],
    ['consejos', /\bmejorar (mi|mis|la|esta) (publicacion|publicaciones|mod|mods|juego|app|video|portada|descripcion)\b|\bpor que (nadie descarga|no descargan|tiene pocas descargas)\b/, 7],
    ['contenido', /\b(recomiendame|recomienda|busco|buscar|buscame|muestrame|dame|tienes|hay)\b.*\b(mods?|juegos?|apps?|aplicaciones|software|programas?|herramientas?|texturas?|shaders?|optimizacion|emuladores?)\b/, 7],
    ['contenido', /\b(mods?|juegos?|texturas?|shaders?|emuladores?|skins?|addons?|parches?)\b/, 3],
    ['contenido', /\b(lo mas (descargado|popular|nuevo)|tendencias|populares|novedades)\b/, 6],
    ['recomendacion', /\b(recomiendame algo|que me recomiendas|sorprendeme|algo para mi|para mi)\b/, 4],
];

// Qué tema del conocimiento responde cada intención
const TEMA = { lurveta: 'servicios', shield: 'shield', business: 'business', premium: 'premium', retiros: 'retiros', economia: 'economia', pagos: 'pagos', publicar: 'publicar', normas: 'normas', verificacion: 'verificacion', descargar: 'descargar', cuenta: 'cuenta', soporte: 'soporte', live: 'live', blogs: 'blogs', chats: 'chats', videos: 'videos', educativa: 'academy' };

function puntuar(texto) {
    const m = norm(texto), p = {};
    for (const [i, re, w] of SENALES) if (re.test(m)) p[i] = (p[i] || 0) + w;
    // «aprender a hacer mods» es aprender, no buscar mods: la intención de aprender anula el peso de las palabras del catálogo
    if (p.educativa >= 3 && p.contenido && p.contenido < 7) delete p.contenido;
    // «recomiéndame» + aprender/curso → educativa, no recomendación de publicaciones
    if (p.educativa && p.recomendacion) delete p.recomendacion;
    // «¿este mod funciona en mi celular?» pregunta por el equipo, no busca más mods ni pide ayuda técnica
    if (p.compatibilidad >= 8) { delete p.contenido; delete p.tecnica; }
    if (p.consejos) delete p.mis_publicaciones;
    return { m, p };
}

/**
 * @param {string} mensaje
 * @param {Array<{rol,texto}>} historial turnos anteriores (opcional)
 * @returns {{ intencion: string, tema: string|null, aprender: string|null, confianza: number, heredada: boolean }}
 */
function clasificar(mensaje, historial = []) {
    const { m, p } = puntuar(mensaje);
    let orden = Object.entries(p).sort((a, b) => b[1] - a[1]);
    let heredada = false;
    // Réplica corta o sin señal propia: se interpreta con el último mensaje del usuario
    if ((!orden.length || (orden[0][1] < 3 && m.split(' ').length <= 6)) && historial?.length) {
        const previo = [...historial].reverse().find(h => h?.rol === 'user' && h.texto);
        if (previo) {
            const ant = puntuar(previo.texto).p;
            for (const [k, v] of Object.entries(ant)) p[k] = (p[k] || 0) + v * 0.8;
            orden = Object.entries(p).sort((a, b) => b[1] - a[1]); heredada = orden.length > 0;
        }
    }
    const [intencion, puntos] = orden[0] || ['general', 0];
    const previoUsuario = heredada ? norm([...historial].reverse().find(h => h?.rol === 'user' && h.texto)?.texto) : '';
    const aprender = (m.match(TEMA_APRENDER) || previoUsuario.match(TEMA_APRENDER) || [])[1] || null;
    return { intencion: puntos >= 2 ? intencion : 'general', tema: TEMA[puntos >= 2 ? intencion : ''] || null, aprender: ['educativa', 'tecnica'].includes(intencion) ? aprender : null, confianza: puntos, heredada };
}

module.exports = { clasificar, norm, TEMA };
