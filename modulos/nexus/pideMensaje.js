/**
 * nexus/pideMensaje.js — ¿La frase pide mandarle un mensaje a alguien? Para las formas que van más allá de «dile» y «mándale»:
 * «cuéntale a mi mamá que ya llegué», «quiero que le avises a Juan que…», «¿le puedes avisar a…?», «hazle saber…», «infórmale…».
 * Mandar algo que nadie pidió es lo grave: vale solo si la frase EMPIEZA pidiéndolo (antes, nada más que saludos y cortesías),
 * dice a quién y trae el mensaje con «que». Lo negado, pasado, preguntado, contado o condicionado no entra. En la duda, no.
 */
'use strict';
const llano = t => String(t ?? '').toLowerCase().replace(/ñ/g, '\u0001').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\u0001/g, 'ñ')
    .replace(/:/g, ' : ').replace(/[^a-z0-9ñ:]+/g, ' ').replace(/ +/g, ' ').trim();

// Lo único que puede ir antes del pedido
const ANTES = '(?:(?:nexa|oye|oiga|hey|ey|hola|ok|okay|bueno|listo|dale|pues|entonces|mira|mire|ahora|tambien|gracias|buen dia|buen[oa]s (?:dias|tardes|noches)|por favor|porfavor|porfa|porfis|un favor|(?:hazme|hagame|me haces|me hace|necesito|te pido|le pido) (?:un|el) favor(?: y| de)?|(?:no )+mejor|mejor) )*';
const IMPERATIVO = '(?:avis[ae]|cuent[ae]|inform[ae]|coment[ae]|comuni(?:ca|que)|notifi(?:ca|que))les?|(?:haz|haga)les? saber|(?:deja|deje)les? saber';
const SUBJUNTIVO = 'les? (?:avises?|cuentes?|informes?|comentes?|comuniques?|notifiques?|digas?|escribas?|mandes?|envies?|hagas? saber|dejes? saber)';
const VERBO = '(?:avisar|contar|informar|comentar|comunicar|notificar|decir|escribir|mandar|enviar|hacer saber|dejar saber)', CON_LE = '(?:avisar|contar|informar|comentar|comunicar|notificar|decir|escribir|mandar|enviar)les?|hacerles? saber|dejarles? saber';
const PUEDES = '(?:puedes?|podrias?|podes|pudieras?|quisieras?)';
const PEDIDO = `(?:${IMPERATIVO}|(?:(?:yo )?(?:quiero|quisiera|necesito|me gustaria)|te pido|le pido) que (?:(?:tu|usted) )?(?:me )?${SUBJUNTIVO}|(?:(?:tu|usted) )?(?:me )?les? ${PUEDES} ${VERBO}|(?:(?:tu|usted) )?(?:me )?${PUEDES} (?:${CON_LE})|me ayudas? a (?:${CON_LE}))`;
// «a mi mamá», «a Juan Pérez por WhatsApp»: hasta ocho palabras, sin nada que deje el mensaje para otro momento o hable de otra cosa
const NO_VA = '(?:que|lo|un|una|unos|unas|algo|todo|nada|no|ni|o|si|cuando|apenas|cuanto|luego|despues|antes|manana|noche|tarde|rato|horas?|minutos?|sobre|como|donde|porque|quien|solo)';
const QUIEN = `(?: (?:a|al|a la) (?<quien>(?:(?!${NO_VA} )[a-z0-9ñ]+ ){1,8}?))`;
const PIDE = new RegExp(`^${ANTES}(?:${PEDIDO})(?:${QUIEN}| )(?:(?:de )?que|:) (?<mensaje>.+)$`);
const SIN_MENSAJE = new RegExp(`^${ANTES}(?:${PEDIDO})(?: (?:a|al|a la) (?<quien>(?:(?!${NO_VA}(?: |$))[a-z0-9ñ]+ ?){1,8}))?$`);
// Se arrepintió, lo deja para otro momento o pregunta en vez de pedir
const SE_ARREPIENTE = /(?:^| )(?:(?:no )*mejor no|no no|olvidal[oa]|olvidate|dejal[oa] asi|(?<!se )cancela(?:lo|r)?|mentiras?|no (?:lo |la |le |se lo )*(?:mandes?|envies?|avises?|cuentes?|digas?|hagas?)(?: nada)?)(?: (?:nexa|por favor|gracias|todavia|aun))*$/;
const LUEGO = /(?:^| )(?:cuando|apenas|en cuanto|una vez que) (?:yo )?(?:te |le |lo )?(?:llegue|salga|termine|diga|avise|vaya|este|haya|pida)(?: |$)/;
const RESPUESTA_NO = /^(?:no|nada|ya no|mejor|cancela|olvid|deja|espera|para$|que$|como|cuando|quien|cual|donde|por que|que les?)(?: |$)/;

const palabras = t => llano(t).split(' ').filter(p => p.length > 1);
/** ¿Lo que puso el modelo está en lo que se dijo? Basta una palabra: solo frena lo inventado. */
const dicho = (dato, donde) => { const hay = new Set(palabras(donde)); return palabras(dato).some(p => hay.has(p)); };

/**
 * @param {object} paso el paso «whatsapp» o «responder» que devolvió el modelo
 * @param {string} frase lo que la persona acaba de decir
 * @param {{frase?: string, pregunta?: string}} [anterior] si contesta a una pregunta de Nexa («¿Qué le cuento a Juan?»), la frase de antes
 */
function pideMensaje(paso, frase, anterior) {
    const l = llano(frase); if (!l || !paso) return false;
    let m = PIDE.exec(l), quien, mensaje, donde;
    if (m) { quien = m.groups.quien; mensaje = m.groups.mensaje; donde = l; }
    else if (anterior && anterior.pregunta) {
        const antes = llano(anterior.frase); m = SIN_MENSAJE.exec(antes);
        if (!m || RESPUESTA_NO.test(l) || /[¿?]|^\s*qué\b/i.test(frase)) return false;
        quien = m.groups.quien || l; mensaje = l; donde = `${antes} ${l}`;
    } else return false;
    if (SE_ARREPIENTE.test(mensaje) || (LUEGO.test(mensaje) && !/^(?:por favor )?(?:me|nos|no) /.test(mensaje))) return false;
    // Un saludo no lleva texto; lo demás tiene que ser lo que se dijo
    if (paso.texto ? !dicho(paso.texto, mensaje) : true) return false;
    if (paso.tipo === 'responder') return !quien;      // contesta el chat que se acaba de leer: si nombró a alguien, no es para ese
    return paso.contacto ? !quien || dicho(paso.contacto, donde) : / (?:aqui|(?:este|ese) chat)(?: |$)/.test(` ${donde}`);
}

module.exports = { pideMensaje };
