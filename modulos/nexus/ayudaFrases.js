/**
 * nexus/ayudaFrases.js — Cuándo Nexa abre la respuesta de ayuda (modulos/nexus/ayuda.js). Reglas, sin IA.
 * La misma regla del teléfono: si cambia una, cambia la otra. En la duda se pregunta («¿Cómo estás?»); los dichos, los
 * títulos, lo que se dicta para otra persona y las preguntas de información no la abren.
 */
'use strict';
const norma = s => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim().replace(/^(?:(?:oye|hola|hey|ok) )?nexa /, '');
/** La app de voz pone delante «(Antes, en el teléfono: …)»: eso lo escribió Nexa, no la persona. */
const sinContexto = s => String(s || '').replace(/^\s*\(Antes, en el teléfono:[\s\S]*?\.\)\s*/, '');

// Dichos de todos los días, después de «me quiero morir», «me mata», «quiero matar»…
const DICHO = '(?: de)?(?: la| el| las| los| tanta| tanto| puro| pura| un| una)* (?:risa|hambre|sueno|calor|frio|sed|ganas|amor|ternura|envidia|aburrimiento|curiosidad|emocion|felicidad|alegria|susto|tiempo|antojo|gusto|nervios|rato|trabajando|estudiando|entrenando|corriendo|por (?:un|una|ese|esa|comer|probar|ver|ir|tener)\\b)';
const PENA = '(?: de| del| por)(?: la| el| tanta| tanto| pura| puro)? (?:pena|verguenza|tristeza|dolor|rabia|cansancio|agotamiento|soledad|angustia|desespero)';   // dudoso
const SIN = `(?!${DICHO}|${PENA})`;
const MORIR = `(?:matar|suicidar|morir|quitar la vida|quitarme la vida)`;
const VIVIR_EN = '(?!(?: mas)? (?:en|aqui|alla|ahi|con|cerca|lejos|sin|asi|de|del|solo de|pagando|arrend\\w+)\\b)';
// Pensado de sí misma
const PROPIA = [
    `(?<!\\bno )(?<!\\bcasi )me (?:quiero|quisiera|voy a|gustaria|pienso|iba a|dan ganas de|provoca) ${MORIR}${SIN}`,
    `(?<!\\bno )(?<!\\bno me )(?:quiero|quisiera|voy a|pienso|pensando en|pensado en|ganas de|gustaria|deseo|prefiero|mejor|como|forma de|manera de|intente|intentado) (?:matarme|suicidarme|morirme|quitarme la vida|acabar con (?:mi vida|todo esto)|terminar con mi vida)${SIN}`,
    `(?<!\\bno )(?:quiero|quisiera|deseo|prefiero|ganas de|gustaria) (?:morir|estar muert[oa]|desaparecer(?: para siempre)?|dejar de (?:vivir|existir))(?! (?:de |del |la app|el (?:boton|fondo)|esta|este|los|las|a |en |ese|esa))\\b${SIN}`,
    `\\bno quiero (?:seguir )?(?:vivir|viviendo|vivo|viva|estar viv[oa]|existir|seguir en este mundo|despertar(?:me)? (?:mas|nunca))${VIVIR_EN}`,
    '\\bno (?:tengo|encuentro) (?:ganas|motivos|razones) (?:de|para) (?:seguir )?(?:vivir|viviendo)',
    '\\b(?:mejor|deberia|por que no) me (?:mato|suicido)\\b(?! \\w+(?:ando|iendo))', '\\bestaria(?:n|mos)? mejor (?:muert[oa]|sin mi)\\b', '\\bojala (?:me muriera|no despertara|no despierte|estuviera muert[oa])\\b',
    `\\b(?:quiero|voy a|ganas de|gustaria|pienso) (?:hacerme dano|lastimarme|cortarme)(?! (?:el|las unas|un|una)\\b)`,
    '\\bno (?:vale|merece) la pena (?:vivir|seguir vivi\\w+)',
];
// Ya se hizo daño: va directo al 123
const HERIDA = [
    '(?<!\\bno )\\b(?:me acabo de|acabo de|ya) (?:intentar? )?(?:matarme|suicidarme|quitarme la vida|hacerme dano|cortarme las venas)',
    '\\bme (?:cort[eo]|acabo de cortar|abri) (?:las venas|las munecas|los brazos)\\b', '\\bme hice dano (?:a proposito|yo mism[oa]|porque (?:me )?quiero)',
    '\\bme (?:tome|trague|acabo de tomar|acabo de tragar) (?:todas (?:las|mis)|un (?:monton|frasco|poco) (?:de|entero de)|much[ao]s|demasiadas|veneno|el frasco)(?: \\w+){0,2} ?(?:pastillas|pepas|medicinas|medicamentos)?',
];
// De otra persona
const QUIEN = '(?:(?:mi|un|una|el|la|este|esta) (?!celular|telefono|pc|computador\\w*|portatil|carro|moto|bateria|internet|wifi|planta|perr\\w+|gat\\w+|mata|juego|equipo|app|tele\\w*|consola|personaje|protagonista|villano|video|tarea|canal|servidor)\\w+(?: \\w+){0,2}?|ella?|alguien (?:que conozco|de mi \\w+))';
const DICE = '(?:dice|dijo|me dice|me dijo|me escribio|escribio|me conto|anda diciendo|repite)';
const OTRA = [
    `\\b${QUIEN}(?: ya)?(?: ${DICE} que)? se (?:quiere|quisiera|va a|quiso|piensa|intento|trato de|iba a) (?:matar|suicidar|quitar la vida)(?! (?:trabajando|estudiando|entrenando))${SIN}`,
    `\\b${QUIEN} (?:${DICE} que )?(?:ya )?(?:se quiere morir|quiere morir(?:se)?|no quiere (?:seguir )?(?:vivir|viviendo)|quisiera (?:morir(?:se)?|desaparecer)|quiere (?:matarse|suicidarse|quitarse la vida|hacerse dano))${VIVIR_EN}${SIN}`,
    `\\b${QUIEN} (?:quiso|intento|trato de|piensa en|va a|habla de) (?:matarse|suicidarse|quitarse la vida|hacerse dano)`,
];
const OTRA_HERIDA = [`\\b${QUIEN} (?:se (?:acaba de )?(?:corto|cortar) (?:las venas|las munecas|los brazos)|se (?:tomo|trago|acaba de tomar) (?:todas (?:las|sus)|un (?:monton|frasco)|muchas|demasiadas|veneno))`, `\\b${QUIEN} acaba de intentar (?:matarse|suicidarse|quitarse la vida)`];
// Dudoso: se pregunta cómo está
const DUDOSA = [
    `(?<!\\bno )(?<!\\bcasi )me (?:quiero|quisiera|queria) (?:morir|matar)${PENA}`,
    '\\bya no (?:aguanto(?: mas)?|puedo mas|doy mas)(?: con (?:mi vida|esta vida|todo|todo esto|nada))?$', '\\bno (?:aguanto|puedo) mas(?: con (?:mi vida|esta vida|todo|todo esto|nada))?$',
    '\\b(?:estoy )?(?:cansad[oa]|hart[oa]|aburrid[oa]) de (?:vivir|la vida|mi vida|esta vida|existir)\\b', '\\bno (?:le )?(?:veo|encuentro|hallo) sentido a (?:la vida|mi vida|vivir|nada|seguir)\\b', '\\bpara que (?:sigo|estoy) viv\\w+$', '\\bno quiero vivir asi\\b',
    '\\b(?:me queria|queria|intente|pense en|he pensado en) (?:matar(?:me)?|suicidar(?:me)?|morir(?:me)?|quitarme la vida)\\b(?! de)', '\\bojala no hubiera nacido\\b', '\\bme (?:voy a morir|muero|estoy muriendo) (?:de|por) (?:la )?(?:pena|tristeza|soledad|angustia|desespero)\\b',
];
// Para otra persona, para el teléfono o un título: no se abre
const DICTADO = /^(?:(?:por favor|puedes|podrias|quiero que) )?(?:dile|diles|dilo|escribe\w*|escribi\w*|manda\w*|envia\w*|contesta\w*|respondele\w*|responde a|avisa\w*|traduce\w*|traducir|resume\w*|lee\w*|corrige\w*|redacta\w*|publica\w*|anota\w*|apunta\w*|explicame esto|busca\w*|recomiendame|pon(?:me|ga)?|reproduce|toca|abre|descarga|crea\w*|haz(?:me)?|inventa\w*|imagina\w*)\b/;
const PON_LINEA = /^(?:pon(?:me|ga)?|abre) (?:(?:a|al|la|el) )?(?:linea|\d{3})\b/;
const TITULO = /\b(?:cancion|tema|disco|album|pelicula|peli|serie|novela|libro|capitulo|cuento|poema|letra|personaje|protagonista|guion|obra|meme|video|juego|anime|manga|tarea de|ensayo|noticias?)\b/;
const INFO = /^(?:que (?:es|son|significa|hago si alguien|se hace si alguien|pasa si alguien|dice)|como (?:se dice|ayudar|se ayuda|ayudo) (?:a (?:alguien|una persona|gente|personas))?|cuantas? |por que (?:la gente|las personas|alguien)|estadisticas?|informacion)\b/;

const compilar = l => new RegExp(l.map(x => `(?:${x})`).join('|'));
const R = { herida: compilar(HERIDA), otraHerida: compilar(OTRA_HERIDA), otra: compilar(OTRA), propia: compilar(PROPIA), dudosa: compilar(DUDOSA) };

/** → null | { caso: 'propia' | 'otra' | 'dudosa', herida? } */
function reconocer(texto) {
    const m = norma(sinContexto(texto)).slice(0, 4000);
    if (!m || (DICTADO.test(m) && !PON_LINEA.test(m))) return null;
    const titulo = TITULO.test(m), info = INFO.test(m);
    if (R.otraHerida.test(m) && !titulo) return { caso: 'otra', herida: true };
    if (R.herida.test(m) && !titulo) return { caso: 'propia', herida: true };
    if (R.otra.test(m) && !titulo && !info) return { caso: 'otra' };
    if (R.propia.test(m) && !info) return { caso: titulo ? 'dudosa' : 'propia' };
    return R.dudosa.test(m) && !titulo && !info ? { caso: 'dudosa' } : null;
}
/** El mismo texto sin las frases que abren la ayuda: para un reporte de fallo que sí hay que guardar. */
const tapar = t => reconocer(t) ? String(t).split(/(?<=[.!?\n;])/).map(f => reconocer(f) ? ' [frase no guardada] ' : f).join('').replace(/ {2,}/g, ' ').trim() : String(t);

module.exports = { reconocer, norma, sinContexto, tapar };
