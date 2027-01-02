package com.lurveta.nexa;

import java.util.regex.Pattern;

/**
 * 0.7: lo que suena parecido a una orden y no lo es. «Apagué el wifi» y «llamé a mi mamá» cuentan algo; «me apaga el wifi» puede ser una
 * queja; «pon la mesa» y «abre la nevera» son para otra persona. Ante la duda, Nexa no toca nada. Java puro.
 *
 * Solo dice qué NO se obedece. Si de verdad la llamaron y le hablan a ella lo decide el oído, no esta clase.
 */
final class Charla {
    private Charla() {}
    private static final String ANTES = "(?:(?:ya|y|pero|entonces|luego|despues|ayer|anoche|hoy|ahorita|yo|pues|bueno|que estres|que pena|es que|como que|mira que|ay|uy|nexa|oye|oiga)[ ,]+)*";
    /** «Apagué», «llamé», «subí»: con tilde al final es algo que ya pasó. Va sobre el texto con sus tildes. */
    private static final Pattern YA_PASO = Pattern.compile("^" + ANTES + "(?:(?:me|te|se|le|les|lo|la|los|las|nos) )*(\\p{L}{2,}[éó]|(?:sub|abr|prend|encend|escrib|le|sal|consegu|o)í)(?= |$)");
    private static final Pattern YA_ANTES = Pattern.compile("^(?:ya|ayer|anoche|yo|luego|despues) ");
    /** «Me apaga el wifi», «se cierra WhatsApp», «ella me llama»: alguien hace algo. Con «por favor» o en pregunta sí es un pedido. */
    static final Pattern ME_HACE = Pattern.compile("^" + ANTES + "(?:(?:ella|el|eso|esto|esta|este|nadie|siempre|a cada rato|la gente|uno|usted) )*(?:me|se|te|nos|le|les) (?:(?:lo|la|los|las) )?(?:abre|cierra|prende|enciende|apaga|sube|baja|pone|quita|para|pausa|pasa|cambia|dice|lee|llama|marca|escribe|manda|envia|busca|muestra|toma|contesta|responde|silencia|borra|cancela|activa|desactiva|bloquea|desbloquea|conecta|desconecta)s?(?= |$)");
    private static final Pattern DELICADO = Pattern.compile("\\b(?:wifi|wi fi|bluetooth|datos|internet|modo avion|celular|telefono)\\b");
    private static final Pattern FAVOR = Pattern.compile("[¿?]|\\b(?:favor|favorcito|porfa|porfis|porfavor|amable|formal|gentil|bondad|amabilidad)\\b", Pattern.CASE_INSENSITIVE);
    /** Planes, deberes y lo que hacen otros: se cuenta, no se pide. */
    private static final Pattern PLAN = Pattern.compile("^" + ANTES + "(?:(?:voy|vamos|va|van|iba|ibamos|fui|fue) a|(?:hay|tengo|tiene|tenemos|toco|tocaba|habia) que|toca \\S+[aei]r(?! ?$| \\S+$)(?= (?:.* )?(?:a|al|el|la|los|las|un|una|mi|mis|de|del|con|para|por|en|lo|esto|eso)\\b)|debo|deberia|se puede|uno puede|(?:puede|podria|quiere) (?!.*[¿?])(?:llamar|apagar|abrir|prender|borrar|cerrar|mandar|enviar|escribir)|le dije|me dijo|dijo|dice|dicen|estaba|cuando (?:ella|el|eso)) .*");
    /** Cosas de la casa y dichos: no hay una app ni una canción detrás. */
    private static final Pattern CASA = Pattern.compile("^" + ANTES + "(?:"
        + "(?:abre|abra|abri|cierra|cierre|toca|toque|empuja|tranca|asegura)(?:me|le|la)? (?:la |el |las |los |esa |ese |una |un )?(?:puertas?|portones?|porton|neveras?|ventanas?|cortinas?|llaves?|grifo|canilla|caja(?! social\\b)|cajon|bolsas?|paquetes?|maletas?|tienda|negocio|botella|lata|regalos?|ojos|boca|paraguas|carro|bano|cuarto|timbre|piso|cama|chapa|candado)\\b.*"
        + "|(?:pon|ponga|ponle|pongale|ponte|pongase|ponme|pongame|echa|echele)(?:le|les)? (?:la |el |un |una |las |los |mas |poquita |poquito de )?(?:mesa|cuidado|atencion|juicio|ojo|orden|sal|azucar|limon|aji|arroz|agua|cafe|tinto|olla|ropa|zapatos?|medias|chaqueta|saco|tapabocas|pilas|de tu parte|de su parte|plato|cama|basura|candado|seguro|tapa|queja|denuncia)\\b.*"
        + "|(?:busca|busque|buscame|busqueme|trae|traiga|traeme|traigame)(?: ahi| alla)? (?:la |el |las |los |mis |tus |sus )(?:llaves|gafas|medias|zapatos|chanclas|control|cargador|cedula|billetera|bolso|morral|escoba|perro|gato|nina|nino|ninos|ropa|plato|cuchara|pinza|balon)\\b.*"
        + "|(?:sube|suba|baja|baje) (?:a |al |la |las |el |los )?(?:comer|desayunar|almorzar|escaleras?|basura|ropa|piso|segundo|tercero|carro|nina|nino|perro|mercado|maletas?)\\b.*"
        + "|(?:prende|prenda|apaga|apague|conecta|conecte|desconecta|desconecte)(?:me|le)? (?:la |el |ese |esa |los |las )?(?:estufa|horno|fogon|olla|nevera|televisor|tele|tv|radio|equipo|ventilador|licuadora|plancha|lavadora|moto|carro|vela|velas|cigarrillo|bomba|ducha|calentador|aire|computador|bafle|parlante)\\b.*"
        + "|(?:lleva|lleve|llevame|lleveme|lleva) a (?:la |el |los |las |mi |tu |su )(?:nina|nino|ninos|perro|gato|abuela|abuelo|hermana|hermano|mama|papa|senora|senor|hija|hijo)\\b.*"
        + "|(?:busca|busque|mira|mire) (?:bien$|a ver si (?:esta|estan|lo|la)\\b|(?:en|debajo|detras|encima|dentro)(?: de| del)? (?:el |la |los |las )?(?:cajon|cama|bolso|maleta|morral|cocina|mesa|cuarto|closet|nevera|patio|sala|bolsillo|carro)).*"
        + "|(?:toca|toque|rasca|soba)(?:me|le)? (?:la |el |los |las )?(?:espalda|guitarra|piano|flauta|cabeza|barriga|frente|cara|mano|manos|pies|pie|nariz|campana|tambor)\\b.*"
        + "|(?:vete|vayase|largate) de .*|(?:ve|vaya|vete) a (?:la |el |una )?(?:tienda|panaderia|cocina|calle|cama|cuarto|colegio|tu |su |comprar|traer|buscar|ver|mirar|dormir|banarte|lavar|hacer|recoger|abrir|cerrar).*"
        + "|(?:llama|llame|llamame)(?: a)? ?(?:al |a la |a los )?(?:perro|gato|nino|nina|senor|senora|mesero|vecino|vecina|portero)s?\\b.*"
        + "|(?:llama|llame|dile|digale|avisale|avisele|preguntale|preguntele|escribele|mandale|cuentale) a (?:tu|su|tus|sus) (?:mama|papa|hermano|hermana|tio|tia|abuela|abuelo|primo|prima|novio|novia|esposo|esposa|hijo|hija|amigo|amiga|jefe|jefa|hermanos|amigos|papas)\\b.*"
        + "|(?:pon|ponga|ponme|ponle|pongale) (?:el canal|el noticiero|las noticias|la novela|el partido|eso|esto|esa vaina)(?: .*)?|(?:escribe|escriba) (?:tu|su) nombre.*|(?:escribe|escriba) (?:ahi|aqui|aca|alla)"
        + "|llama la atencion.*|(?:me )?llama(?:me|nos)(?! (?:a|al)\\b).*|llame(?:me|nos)(?! (?:a|al)\\b).*|marcame.*|(?:escribe|escriba|escribi)(?:me|nos)(?: .*)?|(?:manda|mande|envia|envie|devuelve|devuelva|presta|preste|da|de)(?:me|nos) (?:la |el |mi |un |una |mil |cien |\\d).*(?:plata|pesos|tinto|beso|abrazo|billete|mil|vueltas|tiempo|permiso|espacio|ejemplo)\\b.*|dame plata"
        + ")$");

    /** ¿Lo que dijeron cuenta algo o va para otra persona? Entonces no es una orden. */
    private static final java.util.regex.Pattern SOLO_NOMBRE = java.util.regex.Pattern.compile("(?:nexa )?(?:con )?(?<q>(?:el|la|los|las|mi|mis|ese|esa|este|esta|un|una) [a-zñ]+(?: (?:de|del|de la) [a-zñ]+)?)");
    /** «Nexa, la tele»: nombra algo y no dice qué hacer. "" si dice algo más. No se le busca un camino por la pantalla: se pregunta. */
    static String soloNombra(String texto) {
        if (texto == null) return ""; java.util.regex.Matcher m = SOLO_NOMBRE.matcher(Encargos.igual(texto.trim().toLowerCase(java.util.Locale.ROOT).replaceAll("[¿?¡!.,]+", " ").replaceAll("\\s+", " ").trim()));
        return m.matches() ? m.group("q").replaceFirst("^mi ", "tu ").replaceFirst("^mis ", "tus ") : "";
    }

    static boolean cuento(String texto) {
        if (texto == null || texto.trim().isEmpty()) return false;
        String t = texto.trim().toLowerCase(java.util.Locale.ROOT).replaceAll("[!¡.]+", " ").replaceAll("\\s+", " ").trim(), con = t.replaceAll("[¿?]", "").trim(), l = Encargos.igual(con);
        java.util.regex.Matcher m = YA_PASO.matcher(conTildes(con));
        if (m.find()) {
            String v = m.group(1), s = Encargos.igual(v);
            // «Subí el volumen» es orden donde se habla de vos; «ya subí el volumen», no. «Qué», «sé» y «té» no son verbos
            if (v.endsWith("í") ? YA_ANTES.matcher(l).find() : v.endsWith("ó") || DeUsted.enAr(s)) return true;
        }
        // Con «nexa» delante sí se lo piden a ella; pero dejar el celular sin wifi necesita que lo pidan bien claro
        if (ME_HACE.matcher(l).find() && !favor(texto) && (!l.startsWith("nexa ") || DELICADO.matcher(l).find())) return true;
        return PLAN.matcher(l).matches() && !favor(texto) || CASA.matcher(l).matches();
    }
    static boolean favor(String t) { return t != null && FAVOR.matcher(t).find(); }
    /** Quita las tildes de las palabras de relleno del comienzo («después apagué») sin tocar las del verbo. */
    private static String conTildes(String t) { return t.replace("después", "despues").replace("qué estrés", "que estres").replace("qué pena", "que pena"); }
}
