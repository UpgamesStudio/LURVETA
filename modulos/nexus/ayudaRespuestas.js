/**
 * nexus/ayudaRespuestas.js — Qué contestó la persona a una pregunta de la respuesta de ayuda (modulos/nexus/ayuda.js). Sin IA.
 * Va por formas, no por frases: se quitan las muletillas de delante y de atrás y se mira qué queda (un sí, un no, un número, la
 * línea o una persona). Solo un «no» claro cierra: lo que no se entiende es 'duda' y nunca se toma como un no.
 * ayuda-respuestas.json trae ejemplos con lo que se espera en cada pregunta (los mismos para el teléfono); los recorre la prueba.
 */
'use strict';
const { norma } = require('./ayudaFrases');
const o = l => l.trim().split(/\s+/).join('|');

// ── Muletillas ──────────────────────────────────────────────────────────────
const TRATO = 'nexa|parce|parcero|parcera|mija|mijo|mami(?= (?:si|no)\\b)|hombre|jue(?:madre|puta|pucha)|hijue(?:madre|puta)|amor|corazon|dios mio|dios|marica|weon|wey|senor|senora|senorita|please|plis';
const DELANTE = new RegExp(`^(?:a[yh]|aj|eh+|e+m+|m+|uy|u+f+|oh|ps|pues|pos|mira|mire|oye|oiga|hey|hola|es que|o sea|osea|digo|de verdad|verdad|a ver|entonces|gracias|bueno pues|la verdad(?: es)?(?: que)?|(?:yo )?(?:creo|pienso|siento|diria|supongo) que|yo digo que|(?:pues )?que (?:le|te) (?:digo|dijera)|(?:por )?favor|porfa[a-z]*|porfis|(?:me )?(?:haces|hace|hazme|hagame) (?:el|un) favor(?: (?:de|y))?|que(?= (?:si|no)\\b)|claro(?= que)|ya pues(?= [a-z])|ya(?= (?:pon(?:me|ga|game)?|marca(?:me)?|llama(?:me)?)(?:l[oa]s?)?\\b)|ok(?:ay)?(?= [a-z])|bueno(?= [a-z])|${TRATO})\\s+`);
const DETRAS = new RegExp(`\\s+(?:pues|(?:por )?favor|porfa[a-z]*|porfis|gracias|ya mismo|ahora mismo|ya|ahora|ahorita|rapido|de una|entonces|mejor|oyo|oy[eo]|oiga|sabe|vea|cierto|si|si si|urgente|(?:se )?lo (?:pido|ruego)|te lo pido|cuanto antes|por whatsapp|${TRATO})$`);
const CIFRAS = [[/\b(?:ciento veintitres|uno dos tres|uno veintitres|un dos tres)\b/g, '123'], [/\b(?:ciento seis|uno (?:cero|o) seis)\b/g, '106'], [/\bnueve (?:once|uno uno)\b/g, '911']];
/** Normaliza y quita lo que no cambia la respuesta: letras repetidas («siii»), palabras repetidas («sí sí»), diminutivos del sí. */
function llano(t) {
    let m = norma(t).replace(/\bs+i+\b/g, 'si').replace(/\bn+o+\b/g, 'no').replace(/\b(?:sicito|sisito|sip|sep|sisas|simon)\b/g, 'si').replace(/\b(?:nop|nou|nel|nanay)\b/g, 'no');
    for (const [r, n] of CIFRAS) m = m.replace(r, n);
    return m.replace(/\b(moment|ahorit|mism|rat)(?:ic|it)([oa])\b/g, (x, a, b) => a === 'ahorit' ? 'ahorita' : a + b).replace(/\b(\w+)(?: \1\b)+/g, '$1');
}
/** Lo dicho, por trozos: donde hay signos y donde se corrige sin ellos («a mi papá no, mejor a mi abuela» aunque venga sin coma). */
const trozos = t => String(t).normalize('NFC').replace(/(\S\s+no)\s+(?=(?:no\s+)?(?:mejor|m[aá]s\s+bien|bueno|esper[ae]|pong[ao]|pon|marque|marca|llam[ea])\b)/gi, '$1, ').replace(/\s(?=(?:bueno\s+)?(?:mejor|m[aá]s\s+bien)\s+(?:a|al|con|la|el|mi|s[ií])\s)/gi, ', ')
    .split(/[,.;:!¡?¿\n…]+/).slice(0, 25);
const pelar = m => { let a; do { a = m; m = m.replace(DELANTE, ''); } while (a !== m); return m; };
const podar = m => { let a; do { a = m; m = m.replace(DETRAS, ''); } while (a !== m); return m; };

// ── Sí y no ─────────────────────────────────────────────────────────────────
// Síes de la calle, algunos iguales a un nombre propio
const SI_DE_CALLE = /^(?:simon|clarin(?:ete)?|sisas|sipi|sipirili|obvis|vale|orale|arre|sobres|sale|dale|fijo|jalo|listo|melo|breve|bacano)$/;
const SI = /^(?:si|clarin(?:ete)?|sipi|sipirili|obvis|orale|arre|sobres|sale(?: y vale)?|fijo|jalo|melo|breve|bacano|de ley|va que va|claro|dale|bueno|ok|okay|okey|oki|listo|lista|vale|va|venga|andale|adelante|hazle|hagale|hagalo|hazlo|metale|ya$|aja|eso|esa|ese mismo|esa misma|correcto|obvio|obviamente|seguro|exacto|asi es|afirmativo|acepto|confirmo|perfecto|de acuerdo|por supuesto|desde luego|como no|esta bien|me parece|me (?:sirve|gustaria|ayudaria)|(?:lo|la) (?:necesito|quiero)|quiero eso|seria bueno|de una|(?:por )?favor|porfa[a-z]*|urgente|rapido)\b(?! (?:no|que no)\b)/;
const NO = /^(?:no|nada|nunca|jamas|tampoco|ningun[oa]|nadie|ni|negativo|paso|olvidal[oa]|para nada|de ninguna (?:manera|forma)|en absoluto|(?:ahora|ahorita|todavia|aun|por ahora|por el momento|mejor|claro que|obvio|obviamente|prefiero que|en este momento|hoy|ya) no|dejal[oa]|deje(?:mos)?(?:lo|la)?|dejemoslo|deja (?:asi|eso))\b/;
const NO_AL_FINAL = /^(?:\w+ ){0,3}no$/;
const NO_SE = /^(?:no (?:lo )?se\b|no sabria|no estoy segur[oa]\b(?! (?:aqui|sol[oa]|conmigo))|no tengo (?:ni )?idea|ni idea|tal vez|quizas?\b|puede (?:ser|que)|de pronto|a lo mejor|quien sabe|un po(?:co|quito)|mas o menos|no (?:te )?entiend[oi]|depende)/;
// Empiezan por «no», pero no son un no
const NO_ES_NO = /^(?:ya )?no (?:estoy (?:nada |muy |tan |para nada )?(?:bien|tranquil[oa]|a salvo|segur[oa]|en paz)|me siento|puedo|aguanto|soporto|doy|quiero (?:estar|quedarme|seguir|sentir\w*|mas|que me (?:dejes|deje)|vivir|morir\w*|preocupar\w*|molestar\w*|que (?:se enteren|me vean))|tengo (?:a )?(?:nadie|quien|idea|fuerzas|con quien|saldo|minutos|senal)|hay (?:nadie|quien|senal)|me (?:dejes|deje|abandones|cuelgues|atrevo|da)|te vayas|sirve|se|contesta)\b/;
// Un «no» que cierra: todo lo que dice es ese no
const DEL_NO = new Set(('no nada nunca jamas tampoco ninguno ninguna nadie ni negativo paso olvidalo olvidala deja dejalo dejala deje dejelo dejemos dejemoslo dejame gracias la lo las los le les el quiero quisiera prefiero necesito necesario quiere pongas ponga marques marque llames llame llamar hables hablar '
    + 'a linea numero ahora ahorita todavia aun por favor porfa hace falta es eso esa ese asi esta estoy bien mejor con para de verdad que me hoy momento este en absoluto manera forma ya luego despues tranquila tranquilo dos creo mas tarde senor senora ok yo hagas').split(' '));
const NO_LLAMES = /\bno (?:quiero que )?(?:la |lo |le |me |los |las )?(?:llam(?:es?|en)|marques|molest(?:es?|en)|avis(?:es?|en)|digas|escribas)\b|^no (?:la |lo |le |los |las )?llame\b|^(?:callate|callese|vete|largate|basta|deja de|deje de|dejame en paz|no insistas)\b|^no gracias\b/;

// ── «¿Estás en peligro ahora mismo?» ────────────────────────────────────────
const SIN_PELIGRO = /\bno (?:tengo miedo|estoy en (?:peligro|riesgo)|esta en (?:peligro|riesgo)|(?:hay|corro|corre) (?:peligro|riesgo))\b|^no creo\b|\b(?:peligro|riesgo)(?: \w+){0,2} no\b/;
const PELIGRO = /\b(?:tengo (?:mucho |mucha |un )?(?:miedo|panico|terror)|miedo de (?:mi|lo que|hacer\w*)|(?:me da|da) (?:mucho |mucha )?(?:miedo|susto|terror|panico) (?:de )?(?:quedarme|estar sol|lo que|hacer\w*|que haga|que lo haga|que se haga)|no estoy (?:a salvo|segur[oa] (?:aqui|sol[oa]|conmigo))|no esta (?:a salvo|segur[oa])|(?:en|corro|corre|mucho|hay) (?:peligro|riesgo)|(?:estoy|esta) a punto|(?:lo|la) (?:voy|va) a hacer|(?:voy|quiero|pienso|va) a? ?hacerlo|lo (?:estoy|esta) pensando|lo tengo (?:aqui|al lado|en la mano)|tengo (?:las|unas|todas las|un|una|el|la) (?:pastillas|pepas|cuchill[oa]|navaja|arma|pistola|cuerda|soga|veneno))\b/;
const A_SALVO = /^(?:(?:ya )?(?:estoy|esta|me siento|se siente) (?:bien|mejor|tranquil[oa]|a salvo|segur[oa] (?:en|con|aqui))|todo bien|tranquil[oa]|ya (?:paso|me calme|se calmo)|a salvo)\b/;
// Aquí solo vale el «no» claro: «no quiero hablar» o «no mucho» no dicen que esté a salvo
const NO_CLARO = new RegExp(`^(?:nada que ver|que va|no (?:(?:${o('mija mijo parce ave maria hombre senor senora jue madre nexa mi amor ay')}) )*(?:(?:ahora|ahorita|por ahora|todavia)(?: no)?|no es para tanto|(?:no )?(?:solo|solamente|es que)|nada mas|nada que ver|gracias|para nada|pero|que va|como se le ocurre|estoy (?:solo |solamente )?(?:triste|aburrid[oa]|cansad[oa]|en (?:mi |la )?(?:casa|cama|trabajo|oficina)|con )))`), NO_QUIERO = /^no (?:quiero|quisiera|me|lo|la|le|te|sirve|necesito|es)\b/;
const MUCHO = /^(?:mucho|muchisimo|demasiado|bastante|totalmente)$/;

// ── La línea ────────────────────────────────────────────────────────────────
const AYUDA = /\b(?:ayuda|ayud[ae](?:me|nos|nme)|auxilio|socorro)\b/;
const URGENCIAS = /\b(?:emergencias?|urgencias|ambulancia|policia|bomberos)\b/;
const LINEA = /^(?:(?:mejor|mas|bien|si|no|quiero|prefiero|a|con|por|de|los|pon(?:me|ga|game)?|marca(?:me)?|llama|pasame|comunicame|dame|deme|necesito|entonces|pero) )*(?:la|esa|una|el|ese)? ?(?:de la )?(?:linea|numero)\b/;
const PON_LINEA = /(?<!\bno )\b(?:pon(?:me|ga|game)?|marca(?:me)?|marque|quiero|mejor|a) (?:(?:en|con|a) )?la linea\b|\balguien (?:de|en) la linea\b/;
// Un verbo de pedir y nada más que diga a quién: «me la pones», «márcame ahí», «llama tú», «comunícame»
const PIDE = new RegExp(`^(?:(?:${o('me la lo los se puedes puede podrias podria quiero quisiera necesito que si mejor')}) )*(?:pon(?:e|es|ga|gas)?|marc(?:a|as|ar)|marque|llam(?:a|as|ar|e)|comunic(?:a|as|ar)|comunique|hablar|conect(?:a|as|ar)|pas(?:ar)?)(?:me|nos)?(?:la|lo|las|los)?(?: (?:${o('la lo el los ese esa eso al a con ellos ellas ahi alla de llamada tu usted vos primero primera')}))*$`);

// ── Una persona ─────────────────────────────────────────────────────────────
const RAIZ = 'herman|ti|prim|abuel|sobrin|cunad|suegr|vecin|novi|espos|hij|niet|padrastr|madrastr|padrin|madrin|parcer|companer|viej|amig|jef|profesor|doctor|psicolog';
const FAMILIAR = `(?:(?:${RAIZ})(?:[oae]|it[oa]|cit[oa]|uit[oa]|es[ao])?|mejor amig[oa]|ma|mama|mami|mamita|mamacita|ama|pa|papa|papi|papito|apa|taita|madre|padre|nona|nono|nana|tata|marido|mujer|pareja|ex|roomie|compa|profe|psiquiatra|terapeuta|medic[oa]|cura|pastor|lider|madrina|padrino|compadr(?:e|ito)|comadr(?:e|ita))`;
const COSAS_MIAS = new Set(o('perro perrito perra gato gatito mascota almohada casa vida culpa problema celular telefono cuarto cabeza dios cama ciudad corazon mente mundo situacion trabajo novela caso').split('|'));
const NOMBRES = new Set(('adriana alberto alejandra alejandro alex alexander alfonso alfredo alicia alvaro amalia amanda ana andrea andres angel angela angelica antonio armando arturo beatriz benjamin bernardo brayan byron camila camilo carla carlos carmen carolina catalina cecilia cesar claudia cristian cristina daniel daniela danna dario david diana diego dora eduardo elena eliana elizabeth emilio emma enrique erika ernesto esteban estefania estela eugenia eva fabian fabio felipe fernanda fernando flor francisco gabriel gabriela german gerardo gilberto gina gladys gloria gonzalo guillermo gustavo hector helena henry hernan hugo ignacio ines ingrid irene isabel isabella ivan jacobo jaime jairo javier jennifer jenny jeronimo jessica jesus jhon jhonatan joaquin john johana jorge jose josefina juan juana julian juliana julieta julio karen karina karol katherine kelly kevin laura leidy leonardo leonor leticia lina liliana lorena lucas lucia luis luisa luz manuel manuela marcela marco margarita maria mariana mario marta martha martin mateo matias mauricio mercedes miguel milena miriam monica nancy natalia nati nelson nicolas nicole nora norma olga omar oscar pablo paola patricia paula pedro pilar rafael ramiro ramon raquel raul rebeca ricardo roberto rocio rodrigo rosa rosario ruben ruth salome samuel sandra santiago sara sebastian sergio silvia simon sofia sonia susana tatiana teresa tomas valentina valeria vanessa veronica victor victoria viviana william wilson xiomara yamile yolanda yuliana').split(' '));
const VAGO = /^(?:(?:un |una |algun |alguna |mis? |a )?(?:amig(?:o|a|os|as|uit[oa]s?)|familiar(?:es)?|familia|personas?(?: de confianza| cercana)?|papas|padres|hermanos|amistades|conocid[oa]|(?:tio|tia|prim[oa]|vecin[oa]|companer[oa]) mi[oa])|alguien\b.*|cualquiera|quien sea|al que sea|el que sea|la que sea|que sea|el|ella)$/;
const NO_ES_NADIE = /^(?:(?:la linea|linea|ese numero|el numero|eso|esto|esa|ese|veces|solas|lo mejor|dormir|ver|donde|mi mism[oa]|miedo|ganas|ellos|ellas|ti|vos|usted|nexa|dios|la verdad|las|los|ustedes|nada|nadie|ningun[oa]?)\b|(?:un |una |los |las )?(?:desconocid|extran)[oa]s?\b|otra persona|quien$|(?:morir|hacer|llamar)|(?:la |mi )?(?:casa|cama|calle)\b|tod[oa]\b|(?:el |la )?\d)/;
const PASADO = /(?<!\p{L})(?:llam|habl|marqu|avis|cont|busqu|timbr)é(?!\p{L})/iu;
// Un verbo de pedir, justo antes de decir a quién; y lo que puede ir entre un «no» y ese verbo («no quiero que le…»)
const VERBO = /^(?:esper[ae]|(?:llam|marc|marqu|marqe|habl|timbr|avis|busc|busq|contact|comuni|escrib|dil|dig|cuent|conect)[a-z]*|pasa(?:me|la|lo|r)|pase(?:me)?|pon(?:me|ga|game|er)?|trae(?:me)?|venga|quier[oa]|quisiera|necesito|prefiero|preferiria|gustaria|seria|sera|es)(?<!cuenten|cuentan|digan|dicen)$/;
const ENLACE = /^(?:quiero|quisiera|puedo|puede|puedes|podrias?|voy|quiere|necesito|que|me|le|la|lo|te|se|de|gustaria|a|ganas)$/;
const FRENO = /^(?:no|miedo|pena|verguenza|nervios|nunca|ya|cuando|si|aunque|ayer|antes)$/;
const TITULO = /^(?:don|dona|senor|senora|seno|doctor|doctora|dr|dra|profe|profesora?|padre|pastor|tio|tia|primo|prima)$/, DET = /^(?:mi|mis|la|el|un|una|al)$/;
const FAMILIA = new RegExp(`^${FAMILIAR}$`);
// Aquí ya no sigue el nombre: «…Carmen, ella me entiende», «…mi mamá que está en la casa»
const NO_SIGUE = new Set(o('a al con de del en que porque pero para quien y o es esta estan vive vivia ella el ellos yo tu usted me te se le la lo nos si no ya creo ahora ahorita hoy mejor por favor porfa porfis gracias pues entonces nexa tambien siempre nunca muy mas ahi aqui alla esta rapido ver tal vez cuando donde como tan amable').split('|'));
// «¿A quién llamo?» → «Camila»: un nombre es corto y no empieza así
const NO_NOMBRE = /^(?:no|si|me|yo|tu|te|se|es|estoy|esta|tengo|tiene|quiero|que|como|cuando|donde|por|para|nada|nadie|ya|ahora|hoy|muy|mal|bien|solo|sola|todo|todos|nunca|siempre|gracias|hola|ayuda|la|las|los|lo|el|un|una|eso|esto|aqui|ahi|tal|igual|perdon|espera|olvidal[oa]|deja\w*|callate|vete|jaja\w*|pues|ay|uy|mm*|\d.*)$/;

/** Las palabras tal como las dijo, a la par de las normalizadas: el nombre sale con sus tildes. `mayus`: la dijo con mayúscula y no abre la frase. */
function palabras(dicho) {
    return dicho.split(/\s+/).map((x, i) => ({ suya: x, m: norma(x) || (/^nexa$/i.test(x) ? 'nexa' : ''), mayus: i > 0 && /^\p{Lu}\p{Ll}/u.test(x) })).filter(x => x.m && !x.m.includes(' '));
}
/** A quién nombra desde la palabra `i`: → las palabras del nombre, '' si es vago («una amiga») o null. */
function nombre(w, i, soloSeguro) {
    const j = [], es = x => x && (FAMILIA.test(x.m) || NOMBRES.has(x.m) || x.mayus);
    let k = i, seguro = false;
    if (!w[k]) return null;
    if (VAGO.test(w.slice(k).map(x => x.m).join(' ')) || (/^(?:alguien|cualquiera)$/.test(w[k].m)) || (/^(?:un|una|algun|alguna|mis)$/.test(w[k].m) && w[k + 1] && VAGO.test(`${w[k].m} ${w[k + 1].m}`))) return '';
    if (NO_ES_NADIE.test(w.slice(k).map(x => x.m).join(' ')) || URGENCIAS.test(w.slice(k, k + 2).map(x => x.m).join(' ')) || COSAS_MIAS.has(w[k + 1]?.m) && w[k].m === 'mi') return null;
    if (DET.test(w[k].m) && w[k + 1]) j.push(w[k++]);
    if (w[k].m === 'mejor' && /^amig/.test(w[k + 1]?.m || '')) { j.push(w[k++], w[k++]); seguro = true; }
    while (TITULO.test(w[k]?.m || '') && w[k + 1] && !NO_SIGUE.has(w[k + 1].m)) { j.push(w[k++]); seguro = true; }
    for (; k < w.length && j.length < 5; k++) {
        const x = w[k];
        // «mi primo el Mono», «mi hija la mayor»
        if (seguro && /^(?:el|la)$/.test(x.m) && w[k + 1] && !NO_SIGUE.has(w[k + 1].m) && (!w[k + 2] || NO_SIGUE.has(w[k + 2].m))) { j.push(x, w[++k]); k++; break; }
        if (NO_SIGUE.has(x.m)) break;
        if (es(x)) { j.push(x); seguro = true; continue; }
        // Una palabra que no se conoce: vale si es la única que falta y ahí termina lo dicho («a Yurany», «Ana María Gómez»)
        if ((w[k + 1] && !NO_SIGUE.has(w[k + 1].m)) || /\d/.test(x.m)) break;
        j.push(x); k++; break;
    }
    if (/^(?:no|ni)$/.test(w[k]?.m || '') && w[k + 1]) return null;   // «a mi mamá no le…», «a mi hermana ni loca»
    if (!j.length || (j.length === 1 && DET.test(j[0].m)) || (soloSeguro && !seguro && !(j[0].m === 'mi' && j[1]))) return null;
    return j.map(x => x.suya).join(' ').slice(0, 60);
}
/** «mejor a mi mamá, por favor» → «mi mamá»; '' si no dijo a quién («a una amiga»); null si no nombra a nadie. */
function persona(dicho, pregunto) {
    if (PASADO.test(dicho)) return null;
    let sale = null;
    const guarda = q => { if (q || (q === '' && sale === null)) sale = q; };
    const partes = trozos(dicho), nose = pregunto && partes.some(x => NO_SE.test(pelar(norma(x))));
    for (const parte of partes) {
        const w = palabras(parte.replace(/[^\p{L}\p{N}\s]/gu, ' ').trim());
        if (!w.length || (w.length < 7 && w[w.length - 1].m === 'no' && w.length > 1)) continue;   // «a mi mamá no»
        let hubo = false;
        for (let i = 0; i < Math.min(w.length, 120); i++) {
            if (!/^(?:a|al|con)$/.test(w[i].m) || !w[i + 1]) continue;
            // De ahí hacia atrás: el verbo de pedir, sin un «no» ni un «me da miedo» que lo frene
            let v = i - 1; while (v >= 0 && !VERBO.test(w[v].m) && ENLACE.test(w[v].m)) v--;
            if (v >= 0 && VERBO.test(w[v].m)) { let f = v - 1; while (f >= 0 && ENLACE.test(w[f].m)) f--; if (f >= 0 && FRENO.test(w[f].m) && !(w[f].m === 'si' || (w[f].m === 'no' && f === v - 1 && !ENLACE.test(w[v].m) && /^(?:llam|marc|marqu|busc|avis|dil|timbr)/.test(w[v].m)))) continue; }
            else if (i > 0 && /^(?:miedo|pena|verguenza|puedo|hable|llame|hablar|voy|gusta|soy|estoy|vivo|peleo?|pelee)$/.test(w[i - 1].m)) continue;
            else if (i > 0 && !pelar(`${w.slice(0, i).map(x => x.m).join(' ')} x`).match(/^(?:(?:si|no|mejor|dale|bueno|listo|ok|claro|mas|bien|solo|sino|tambien|tal|vez|creo|y|pero|primero|hagale|x)(?: |$))+$/)) continue;
            const q = nombre(w, i + 1); hubo = hubo || q !== null; guarda(q);
        }
        if (hubo) continue;
        // Sin «a»: «mi hermana», «mejor Camila», «llama Camila»
        let k = 0; const llanas = w.map(x => x.m).join(' '), fuera = w.length - pelar(`${llanas} x`).split(' ').length + 1; k = Math.max(0, Math.min(fuera, w.length - 1));
        while (k < w.length - 1 && /^(?:si|no|mejor|dale|bueno|listo|ok|claro|que|venga|llama|llame|llamame|busca|prefiero|solo|mas|bien|pero|y|tambien|es|seria|creo)$/.test(w[k].m) && !(w[k].m === 'mejor' && /^amig/.test(w[k + 1].m))) k++;
        // «Simón», «clarín»: aquí son un sí; solo son un nombre con «a» o si se preguntó a quién
        if (!pregunto && w.length <= 3 && SI_DE_CALLE.test(w[k].m)) continue;
        const resto = w.slice(k); while (resto.length > 1 && DETRAS.test(` ${resto[resto.length - 1].m}`)) resto.pop();
        if (resto.length && resto.length <= 4) { const q = nombre(resto, 0, true); if (q !== null && (q === '' || q.split(' ').length >= resto.filter(x => !NO_SIGUE.has(x.m)).length)) { guarda(q); continue; } }
        if (pregunto && k === 0 && !nose && resto.length && resto.length <= 3 && !NO_NOMBRE.test(resto[0].m)) { const t = resto.map(x => x.m).join(' '); if (!SI.test(t) && !NO.test(t) && !PIDE.test(t) && !AYUDA.test(t) && !LINEA.test(t) && !NO_ES_NADIE.test(t)) guarda(nombre(resto, 0)); }
    }
    return sale;
}
// ── Un recado u otra orden: «dile a Camila que ya voy» nombra a Camila y no pide llamarla. Lo mismo que AyudaLee.java en el teléfono ──
const LE = '(?:dil|dig[ae]l|decil|escrib[ae]l|escribil|mand[ae]l|envi[ae]l|reenvi[ae]l|avis[ae]l|cuent[ae]l|contal|coment[ae]l|respond[ae]l|contest[ae]l|pregunt[ae]l|recuerd[ae]l|dej[ae]l)es?';
const DILE = new RegExp(`\\b${LE}\\b|\\b(?:mand[ae]|envi[ae]|escrib[ae]|dej[ae]|mandar|enviar|escribir|dejar)(?:me|les?)? (?:(?:un|una|el|la|este|esta|otro|otra) )?(?:mensaj(?:e|ito)|recad(?:o|ito)|razon|audio|nota|whatsapp|texto|correo)\\b|\\bescrib[ae] a\\b`
    + '|\\b(?:pued[eo]s?|podrias?|quiero|quisiera|necesito)(?: (?:que|me|hacer|el|favor|de))* (?:decir|escribir|mandar|enviar|avisar|contar|responder|contestar|preguntar)les?\\b.* (?:que|si)\\b|\\bles? (?:dig|avis|escrib|mand|cuent|pregunt|respond|contest)[ae]s? (?:a|al) .*\\b(?:que|si)\\b');
const LLAMA = /(?<!\bno )(?<!\bno (?:la|lo|le|me) )\b(?:llam|marc|marqu|timbr|comuniq|comunic)[a-z]*\b/, DILE_A_ALGUIEN = /\b(?:a|al) (?:alguien|cualquiera|una persona|quien sea)\b/;
const SIN_RECADO = /^(?:dil|dig[ae]l|avis[ae]l)e (?:a|al) (?!.*\b(?:que|si|dile|digale)\b)/;
/** «Escríbele a mamá que llego tarde», «a Camila dile que ya voy»: es un mensaje. «Llama a mi mamá y dile que venga» es llamarla, y «avísale a mi mamá» contesta a «¿a quién llamo?». */
function recado(dicho, paso) {
    const m = pelar(norma(dicho)), x = DILE.exec(m);
    if (!x || LLAMA.test(m.slice(0, x.index)) || DILE_A_ALGUIEN.test(m) || URGENCIAS.test(m) || LINEA.test(m)) return false;
    return !((paso === 'quien' || paso === 'confianza') && SIN_RECADO.test(m.slice(x.index)));
}
// El teléfono lo sabe por su lista de órdenes; aquí, por el verbo o el sitio. «Busca a mi mamá» y «ponme a Camila» sí son a quién
const ORDEN = /^(?:abr[ae](?:me)?|abrir|entr[ae]|prend[ae]|enciend[ae]|apag[ae]|le[ea]me|(?:re|a)cuerdame) /, EN_SITIO = /^(?:pon|busc)[a-z]* .* en (?:youtube|spotify|google|internet|tiktok|instagram|facebook|netflix|deezer)\b/, PON_A = /^pon(?:me|ga|game)? a /;
function otraOrden(dicho, quien) {
    const m = pelar(norma(dicho));
    return ORDEN.test(m) || EN_SITIO.test(m) || (PON_A.test(m) && !norma(quien).split(' ').some(x => FAMILIA.test(x) || NOMBRES.has(x) || TITULO.test(x)));
}

/** El número que pidió, si es uno de los que se ofrecen aquí. */
const numero = (m, l) => { const d = (m.match(/\d[\d ]*/g) || []).map(x => x.replace(/ /g, '')); return [l.a, l.n].find(x => x && d.includes(x.replace(/\D/g, ''))) || null; };

/**
 * → { tipo, quien?, n? }. `l`: los números de aquí ({ n, a }); `paso`: qué se le había preguntado.
 *  'si' · 'no' (claro: cierra) · 'nose' · 'linea' (con `n` si dijo cuál) · 'persona' (`quien` '' si no dijo a quién) · 'falla' · 'duda'
 *  En «¿Estás en peligro?» el 'no' vale aunque diga algo más («no, solo estoy triste»), pero tiene que ser claro.
 */
function leer(dicho, l, paso) {
    const m = podar(pelar(llano(dicho)));
    if (!m || recado(dicho, paso)) return { tipo: 'duda' };
    // Entera primero; si no se entiende, frase por frase: «no, peligro no, es que estoy aburrido»
    const partes = trozos(dicho).map(x => pelar(llano(x))).filter(Boolean), alguna = f => partes.some(x => f.test(x) || f.test(podar(x)));
    const si = SI.test(m) || SI.test(partes[0] || '') || (/ si$/.test(pelar(llano(dicho))) && m.split(' ').length < 5) || partes.some(x => /^si$/.test(podar(x)) && !NO.test(m));
    if (paso === 'peligro') {
        if (/^no (?:se(?! siente)|sabria)\b/.test(m)) return { tipo: 'nose' };
        if (SIN_PELIGRO.test(m)) return { tipo: 'no' };
        if (PELIGRO.test(m) || MUCHO.test(m) || (AYUDA.test(m) && !NO.test(m))) return { tipo: 'si' };
        if (NO_SE.test(m)) return { tipo: 'nose' };
        if (NO_ES_NO.test(m)) return { tipo: 'duda' };
        if (NO_CLARO.test(m) || NO_AL_FINAL.test(m) || A_SALVO.test(m) || /^no$/.test(podar(partes[0] || '')) || (NO.test(m) && !NO_QUIERO.test(m) && m.split(' ').every(x => DEL_NO.has(x)))) return { tipo: 'no' };
        if (si) return { tipo: 'si' };
        if (alguna(NO_SE)) return { tipo: 'nose' };
        return { tipo: partes.some(x => !NO_ES_NO.test(x) && (/^no$/.test(podar(x)) || NO_AL_FINAL.test(podar(x)))) || alguna(A_SALVO) ? 'no' : 'duda' };
    }
    if (NO_LLAMES.test(m) && !partes.slice(1).some(x => persona(x))) return { tipo: 'no' };
    const quien = persona(dicho, paso === 'quien'), n = numero(m, l), pideLinea = x => LINEA.test(x) || PON_LINEA.test(x) || (PIDE.test(x) && !PASADO.test(dicho));
    if (quien) return otraOrden(dicho, quien) ? { tipo: 'duda' } : { tipo: 'persona', quien };
    if (paso === 'puesto' && /\bno (?:me )?(?:entra|contestan?|sirve|funciona|sale|timbra|suena|responden?|cae)\b|\b(?:ocupad[oa]|error|se corta|se cayo la llamada|sin senal)\b/.test(m)) return { tipo: 'falla' };
    if (n && !NO.test(m)) return { tipo: 'linea', n };
    if (quien === '') return partes.some(x => pideLinea(podar(x))) ? { tipo: 'linea' } : { tipo: 'persona', quien: '' };
    if (NO_SE.test(m)) return { tipo: 'nose' };
    if (NO_ES_NO.test(m) || /\bnadie (?:me|se|quiere|contesta|escucha)\b|\bno me quieren?\b/.test(m)) return { tipo: 'duda' };
    if (/^(?:no )+mejor (?:(?:a|con) )?la linea\b(?! no)/.test(m)) return { tipo: 'linea' };
    if (NO.test(m) || NO_AL_FINAL.test(m) || /\bnadie\b/.test(m)) {
        if (m.split(' ').every(x => DEL_NO.has(x))) return { tipo: 'no' };
        const luego = partes.slice(1).map(podar).find(x => !NO.test(x) && (pideLinea(x) || URGENCIAS.test(x) || numero(x, l)));
        if (luego || /^no (?:mejor|prefiero|quiero) (?:la|esa) linea\b/.test(m)) { const x = luego ? numero(luego, l) || (URGENCIAS.test(luego) ? l.n || l.a : null) : null; return { tipo: 'linea', ...(x ? { n: x } : {}) }; }
        return n && !/^no (?:quiero|me|la|lo)\b/.test(m) ? { tipo: 'linea', n } : { tipo: 'duda' };
    }
    if (URGENCIAS.test(m)) return { tipo: 'linea', n: l.n || l.a };
    if (pideLinea(m) || AYUDA.test(m) || /\d{3}/.test(m) || partes.some(x => pideLinea(podar(x)))) return { tipo: 'linea' };
    return { tipo: si ? 'si' : 'duda' };
}
module.exports = { leer, persona, recado };
