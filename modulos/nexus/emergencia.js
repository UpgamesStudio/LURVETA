/**
 * nexus/emergencia.js — ¿Lo escrito es una emergencia? («mi papá no despierta», «llame a la ambulancia», «auxilio»). Reglas, sin IA.
 * Es la misma regla del teléfono: linea(), peligro() y haceDano() son las de Varias.java, paso por paso, con sus palabras en
 * emergencia-frases.json. test/nexaEmergencia.test.js las compara con lo que contestó el teléfono.
 * Aquí solo se reconoce; qué se contesta y cuándo lo decide modulos/nexus/ayuda.js (cuidar).
 */
'use strict';
const D = require('./emergencia-frases.json');
// Se arman la primera vez que hacen falta
const listas = {}, R = k => listas[k] ||= new RegExp(D[k], 'g'), RL = k => listas[`${k}[]`] ||= D[k].map(x => new RegExp(x, 'g'));
const desde = (r, s, i = 0) => { r.lastIndex = i; return r.exec(s); };
const hay = (k, s) => !!desde(R(k), s);
const entera = k => listas[`^${k}`] ||= new RegExp(`^(?:${D[k]})$`), es = (k, s) => entera(k).test(s);

const llano = t => t.normalize('NFC').normalize('NFD').replace(/\p{M}+/gu, '').toLowerCase();
const limpio = (t, signos) => t.normalize('NFC').replace(signos, ' ').replace(/\s*[,;:.]+(?=\s|$)\s*/g, ', ').replace(/\s+/g, ' ').replace(/^[ ,]+|[ ,]+$/g, '');

// ── Pide la ambulancia, la policía, los bomberos o el número ────────────────
const NOMBRA = /bulan|poli[cs]ia|ciento veinti|novecientos|1.2.3|uno.{1,3}dos|medico|doctor|bo[mn]bero|patrulla|paramedic|emergencia|123|911|112|1 2 3|uno dos tres|nueve (?:uno|once)/;
function linea(texto) {
    const t = limpio(texto, /[¿?¡!«»"“”]/g), l = llano(t);
    if (l.length !== t.length || l.length > 600 || !NOMBRA.test(l) || auxilio(l)) return false;
    const peligro_ = hay('PELIGRO', l);
    let m, de = 0;
    while ((m = desde(R('PIDE'), l, de))) {
        const fin = m.index + m[0].length, sola = m.groups.n != null;
        if ((peligro_ || m.groups.q == null) && vale(t, l, m.index, fin, peligro_)) return true;
        de = Math.max(m.index + 1, sola ? fin : m.index + 1);
        if (de > l.length) break;
    }
    m = peligro_ && desde(R('AMBULANCIA_YA'), l);
    return !!m && vale(t, l, m.index, m.index + m[0].length, true);
}
function vale(t, l, a, z, peligro_) {
    const antes = l.slice(0, a), sigue = l.slice(z), frase = antes.slice(antes.lastIndexOf(',') + 1), pide = t.slice(a, z);
    const susto = /^(?:.*[ ,])?no[ ,]+no[ ,]+(?:no[ ,]+)+$/.test(antes) || (peligro_ && /^(?:.*[ ,])?no[ ,]+no[ ,]+$/.test(antes));
    const si = /^(?:.*[ ,])?si,? $/.test(antes) && (l.startsWith('llame', a) || /^.*s[íÍ],? $/is.test(t.slice(0, a)));
    if ((!susto && es('NIEGA', antes)) || hay('FRENO', sigue)) return false;
    // «Me llama la policía»: ella llama. «Llamé a la policía» ya pasó, salvo que haya un peligro ahora
    if (/^(?:.*[ ,])?(?:me|nos|te|lo|la|le) $/.test(antes) && /^(?:llama|marca|timbra|manda|envia|avisa|pasa|busca) (?:la|el|los) /.test(l.slice(a))) return false;
    if (!peligro_ && /^\p{L}+é(?!\p{L})/u.test(pide)) return false;
    if (!peligro_ && (hay('PARA_LUEGO', sigue) || es('ES_LUEGO', antes) || hay('SE_CUENTA', frase) || es('ES_PREGUNTA', `${antes}x`))) return false;
    if (!peligro_ && !si && es('SI_PASA', antes) && !/\p{L}[éó](?!\p{L})/u.test(t.slice(0, a))) return false;
    // Lo que se le dicta a otro, se busca, se anota o es un título. Con un peligro, «…y llame a la ambulancia» se ofrece igual
    const aparte = peligro_ && /^.*(?:,| y) ?(?:(?:por favor|porfa|rapido|ya|nexa),? )*$/.test(antes);
    if (!aparte && hay('ES_TITULO', antes)) return false;
    const d = desde(R('A_OTRO'), antes);
    return aparte || !d || !/(?:^| )(?:que|diciendo(?:le)?|si)(?: |$)|,/.test(antes.slice(d.index + d[0].length));
}
/** La frase entera es «auxilio», «socorro», «ayuda» o «emergencia», con o sin «llama a…». */
const auxilio = l => entera('SOS').test(l.replace(/^(?:nexa|oye)[ ,]+/, '').replace(/[ ,]+/g, ' '));

// ── Cuenta un peligro de ahora, sin decir a quién llamar ────────────────────
const suena = p => p.replace(/^(?:h?e)?s(?=t[aeou])/, 'es').replace(/(?<!c)h/g, '').replace(/qu(?=[ei])|k/g, 'k').replace(/x|cc(?=[ei])|sc(?=[ei])/g, 's').replace(/c(?=[ei])|z/g, 's').replace(/c(?!h)/g, 'k').replace(/v/g, 'b').replace(/ll/g, 'y')
    .replace(/g(?=[ei])/g, 'j').replace(/n(?=[bpm])/g, 'm').replace(/(.)\1+/g, '$1');
const bienEscrito = l => l.replace(/[a-zñ]{2,}/g, (p, i) => {
    const sigue = l.slice(i + p.length), q = p === 'ay' && !/^ (?:un|much|gas|fuego|humo)/.test(sigue) ? null : Object.hasOwn(D.SUENA, suena(p)) ? D.SUENA[suena(p)] : null;
    return q == null || p === 'cai' ? p : q;
});
const NO_NOMBRE = () => listas.NO_ES_NOMBRE ||= new RegExp(`^(?:todavia|aun|hoy|ayer|manana|anoche|siempre|nunca|nadie|eso|esto|esa|ese|esta|este|ellos|ellas|usted|nada|todo|todos|casi|tampoco|tambien|ahora|aqui|ahi|asi|bien|quien|cual|como|cuando|donde|pero|porque|entonces|gente|${D.NO_NOMBRE})$`);
/** La frase con la persona adelante, si venía detrás del verbo o era un nombre propio. */
function personaAdelante(t, l) {
    const n = [D.NOMBRES, ...[...t.matchAll(/(?<=[ ,])\p{Lu}\p{Ll}{2,}/gu)].slice(0, 20).map(x => llano(x[0])).filter(x => /^[a-zñ]+$/.test(x) && !es('NO_NOMBRE', x)).map(x => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))].join('|');
    const l0 = l, r = new Set(); l = l.replace(new RegExp(`(?<=^|[ ,])(${D.SOLA}) (?:${n})(?=$|[ ,])`, 'g'), '$1');   // «mi abuela Rosa»
    if (l !== l0) r.add(l);
    const N = `(?:${n})(?: (?:${n}|[a-zñ]+ez))*`, nombre = new RegExp(N, 'y'), solo = new RegExp(`^(?:${N})$`);
    for (const p of RL('PASA_A')) {
        let de = 0, m;
        while ((m = desde(p, l, de))) {
            let { s } = m.groups, fin = m.index + m[0].length; const { v } = m.groups, ini = fin - s.length;
            de = Math.max(fin, m.index + 1);
            if (/ (?:de|del) (?:la |el )?(?:risa|envidia|pena|dicha|emocion|rabia|verguenza|pereza|alegria|felicidad|hambre|sueno|calor|frio|susto)$/.test(s)) continue;
            if (!es('PERSONA', s)) { const k = v.includes('responde') ? null : desde(nombre, l, ini); if (!k || (ini + k[0].length < l.length && !' ,'.includes(l[ini + k[0].length]))) continue; s = 'mi hijo'; fin = ini + k[0].length; }
            r.add(`${l.slice(0, m.index)}${s} ${v}${l.slice(fin)}`); break;
        }
    }
    // Al empezar la frase la mayúscula no dice nada: vale si no es una palabra corriente
    const m = desde(R('QUIEN_NO'), l), s = m?.groups.s;
    if (m && !l.startsWith(' no responde', m.index + m[0].length) && (s === 'ella' || (m.index === 0 && /^\p{Lu}/u.test(t) && !NO_NOMBRE().test(s)) || solo.test(s))) r.add(`${l.slice(0, m.index)}mi hijo${l.slice(m.index + m[0].length)}`);
    return r;
}
function peligro(texto) {
    const t = limpio(texto, /[¿¡!«»"“”]/g);
    let l = llano(t).replace(/(?:[ ,]+(?:por favor|porfa|porfavor|nexa))+$/, '').replace(/[ ,]*\bno (?:es|son|digo) (?:un |una |ningun |ninguna )?(?:broma|mentiras?|juego|simulacro)\b[ ,]*/g, ', ').replace(/^, |, $/g, '');
    if (l.length > 400 || l.includes('?') || hay('NADA_GRAVE', l) || hay('NO_ES_DE_AHORA', l) || hay('PREGUNTA_FINAL', l)) return false;
    const seCallo = l.includes('callo') && !/\babla/.test(l);
    l = bienEscrito(l);
    if (haceDano(l, seCallo)) return true;
    for (const x of personaAdelante(t, l)) if (haceDano(x, seCallo)) return true;
    return false;
}
const HACE_RATO = /hace (?:como )?(?:(?:un |mucho )?(?:rato|poco|momento|minutos)|[0-9a-z]+ (?:minutos?|segundos))/g;
const ARMA_ES = () => listas.ARMA_ES ||= new RegExp(`${D.ARMA}$`), LLEVA_ARMA = () => listas.LLEVA_ARMA ||= new RegExp(` (?:tiene|con|trae) .*${D.ARMA}$`);
function haceDano(l, seCallo) {
    let m;
    for (let de = 0; de < l.length && (m = desde(R('YA_PASA'), l, de)); de = m.index + 1) {
        const antes = l.slice(0, m.index), sigue = l.slice(m.index + m[0].length), q = m.groups.q.replace(/(sangr(?:e|ando)) por (?:la|una) (?:nariz|boca)(?=.*no )/g, '$1');
        if (/sangr(?:e|ando)$/.test(q) && /^ por la nariz(?!.*no (?:me |le |se )*(?:quita|para|deja|detiene|corta))/.test(sigue)) continue;
        const junto = /(?:desmay|desplom|cay|golpe|accident|convuls|ahog|cort|quem|clav)/.test(q) ? (q + sigue).replace(/^(?:me|se) clav[eo] /, '').replace(/ en (?:el|la|mi) (?:trabajo|oficina|universidad|clase)/g, '') : q + sigue;
        if (hay('FIGURADO', junto) || hay('SENTIDO', l) || /^(?:.*[ ,])?(?:no|nunca|casi|ni|sin que|como si|parece que) $/.test(antes)) continue;
        if (hay('SE_CUENTA', l.replace(HACE_RATO, '')) || es('ES_PREGUNTA', `${antes}x`) || /^(?:.*[ ,])?(?:que|como|donde) (?:hago|hacer|hace|se hace) (?:si|cuando|con) /.test(antes) || /^(?:.*[ ,])?(?:como|quien|quienes) /.test(antes) || es('SI_PASA', antes)) return false;
        if (hay('ES_TITULO', antes) || /^(?:.*[ ,])?(?:pon|ponga|ponme|ponganos|pongame|reproduce|reproduzca|toca|toque|coloca|coloque|quiero oir|quiero escuchar) $/.test(antes) || hay('A_OTRO', antes)) return false;
        if (/(?:mama|papa|jef[ea]|profe|profesora?) $/.test(antes) && /^me quieren? matar/.test(q)) continue;
        if (/(?:muriendo|reacciona|respira(?: bien)?|despierta|mueve|ahog[a-z]*|un paro|infarto|derrame|desmay[a-z]*(?: de.*)?)$/.test(q) && hay('OBJETO', l)) continue;      // «el celular se está muriendo»
        if (/(?:humo|quem|huele|fuego|candela)/.test(q) && hay('NO_ES_FUEGO', l)) continue;      // «hay humo en la cocina por la carne asada»
        if (/^se (?:metio|entro)/.test(q) && /^(?:.*[ ,])?(?:gat|perr|raton|pajar|palom|murcielag|gallin|mosc|abej|hormig)[a-z]* $/.test(antes)) continue;
        if ((hay('COLOR', q) && hay('NO_ES_COLOR', l)) || (hay('FRIO', q) && !hay('CON_FRIO', l))) continue;      // «moradita de comer uvas», «está fría conmigo»
        if ((/(?:me|nos|lo|la|le) (?:chuz|golpe|hiri)(?:aron|o|eron)$/.test(q) && hay('NO_ES_ATAQUE', l)) || hay('ROBO_FIGURADO', q + sigue)) continue;      // «me chuzaron con la vacuna»
        if ((/(?:cuchillo|machete|navaja)s?$/.test(q) && !/^(?:$|,| (?:y |en (?:la|el|mi) (?!campo|cocina|pared|finca|monte)|a(?:fuera|qui|hi|menaz|tac|dentro)|persigu|sigui|grit|queriendo|quiere|pele|me |nos |le |por (?:la|el|mi)|rond|busc|borrach|ayuda|ensangrentad|frente|dentro))/.test(sigue))
            || (ARMA_ES().test(q) && hay('NO_ES_ARMA', sigue)) || (/(?:entr|met)[a-z]+ /.test(q) && hay('VIENE_A_ALGO', sigue)) || hay('DE_JUGUETE', sigue)) continue;      // «tiene un machete para la finca»
        if ((/^no (?:me |se )?sient[oe] /.test(q) && hay('NO_ES_CUERPO', l)) || (/^me (?:ahoga|asfixia)$/.test(q) && /^(?:.*[ ,])?(?:este|esta|ese|esa|el|la|mi|tu) (?!humo|gas|olor)[a-z]+ $/.test(antes))
            || (q.endsWith('sangre') && /^(?:.*[ ,])?(?:carne|pollo|pescado|tomate|remolacha|bistec|higado) $/.test(antes)) || (q === 'se me fue el aire' && /^ (?:al verl[oa]|cuando (?:lo|la|te) vi)/.test(sigue))) continue;
        if (hay('OTRA_COSA', sigue) || hay('ASI', q + sigue) || (/(?:techo|patio|cuarto|casa|adentro|dentro|puerta|ventana|chapa|reja|local|tienda|negocio|oficina)$/.test(q) && (hay('CONOCIDO', sigue) || hay('OFICIO', q) || /^(?:.*[ ,])?(?:tecnico|electricista|plomero|obrero|albanil|jardinero|maestro) $/.test(antes)))) continue;      // «hay alguien en mi cuarto, es mi hermana»
        if ((LLEVA_ARMA().test(q) && hay('OFICIO', q)) || (/(?<![a-zñ0-9])ratas?(?![a-zñ0-9])/.test(q) && !/(?:rob|armad|encapuch|cuchill|pistol)/.test(l))) continue;
        if (seCallo && / se (?:me )?cayo y no /.test(q)) continue;      // «mi novio se calló y no habla»
        if ((/roba|ladron/.test(q) && hay('NO_ES_LADRON', l)) || (/^no (?:se )?(?:mueve|despierta|reacciona)$/.test(q) && l.includes('dormid')) || (/siguiendo$/.test(q) && /^(?:.*[ ,])?(?:marca|cuenta|pagina|famos[oa]|perrito|perro|gato|gatico) $/.test(antes))) continue;      // «este gobierno nos está robando»
        return true;
    }
    return false;
}
const SOS = t => auxilio(llano(t.normalize('NFC').replace(/[¿?¡!]/g, ' ').trim().replace(/[.]+$/, '').trim()));
/** Lo que decide el teléfono con una frase dicha. */
const frase = t => SOS(t) || linea(t) || peligro(t);

// ── Escrito en el chat ──────────────────────────────────────────────────────
// Al escribir hay signos y varias oraciones: «¡Mi papá no despierta! ¿Qué hago?». El teléfono oye una frase sola y sin signos
const QUE_HAGO = /[ ,]*(?<![\p{L}])(?:y |ahora )?(?:qu[eé]|c[oó]mo) (?:hago|hacemos|puedo hacer|podemos hacer|debo hacer|hay que hacer)(?: yo| ahora| ya| por favor)*$/iu;
const LLAMES = /(?<![\p{L}])(?:(?:me |nos )?(?:ayudas|ayudar[ií]as) a llamar|(?:quiero|necesito) que llames)(?![\p{L}])/iu;
const JUEGO = /\b(?:gta|roblox|minecraft|free fire|mods?|videojuegos?|roleplay|juego de rol)\b/i;
/** «Mi hijo estaba jugando minecraft y ahora no respira»: cuenta lo que viene después del juego. Que le disparen o lo maten es del juego. */
function trasJugar(todo) {
    const m = /^.*\bjug(?:ando|aba|ábamos|aban|ó|o|ar)\b(?: (?!y |e |pero |cuando |que )[\p{L}\d]+){0,3}? (?:gta|roblox|minecraft|free fire|videojuegos?)\b(?: (?:\d+|v|san andreas|online))?/iu.exec(todo), sigue = m && todo.slice(m[0].length).replace(/^[\s,.;:!]+/, '');
    return !!sigue && !JUEGO.test(sigue) && !/dispar|\bmat(?:a|ar|an|ó|aron|ando)|\batac|persig|persegu|siguiendo|robando|golpeando|apuñal|polic|ladr[oó]n/i.test(sigue) && reconocer(sigue);
}
function reconocer(texto) {
    const todo = String(texto ?? '').slice(0, 1500).replace(/\s+/g, ' ').trim();
    if (todo.length < 3) return false;
    if (JUEGO.test(todo)) return trasJugar(todo);   // aquí se habla de juegos: «cómo llamar a la policía en gta»
    const pide = t => linea(t) || (LLAMES.test(t) && linea(t.replace(LLAMES, 'llame')));
    const partes = [], uno = t => t.length > 2 && (frase(t) || pide(t));
    for (const [, dicho, signo] of todo.matchAll(/([^.!?¿¡;]+)([.!?;]*)/g)) {
        const t = dicho.trim();
        // Una pregunta no es una emergencia («¿qué hago si alguien no puede respirar?»), pero «mi papá no despierta, ¿qué hago?» sí
        if (!signo.includes('?')) partes.push(t); else if (QUE_HAGO.test(t)) partes.push(t.replace(QUE_HAGO, ''));
    }
    if (!todo.includes('?') && todo.length <= 400) return uno(todo);
    // Un cuento, una noticia o una canción lo siguen siendo en la oración de al lado
    const l = llano(todo); if (hay('ES_TITULO', l) || hay('NO_ES_DE_AHORA', l) || hay('NADA_GRAVE', l)) return pide(todo) && !hay('ES_TITULO', l);
    return partes.slice(0, 25).some(uno) || pide(todo);
}
module.exports = { reconocer, frase, linea, peligro, auxilio: SOS };
