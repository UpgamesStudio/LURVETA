package com.lurveta.nexa;

import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Las órdenes de mensaje dichas como habla la gente: «pregúntale a mamita cómo está», «dile a Nati cómo amaneciste»,
 * «salúdame a mi papá», «abre Claude y pregúntale cómo estás», «envíale a mamita dos te amo». De cada frase saca tres
 * cosas: a quién, por dónde y qué. Reglas puras, sin Android: quién es el contacto, cuál app usa con esa persona y
 * cómo se escribe el texto (Redaccion) se resuelven en el teléfono al cumplir el paso.
 *
 * Lo que sale es un paso «whatsapp» como los de siempre, con piezas nuevas que solo van cuando hacen falta:
 *   modo     "pregunta" (el texto es una pregunta contada: «cómo está») o "saludo";
 *   destino  "app" (el destinatario es una app, no un contacto) o "aqui" (el chat que está a la vista);
 *   cola     las últimas palabras tras «a», por si son el destinatario dicho al final («dile hola a mamita»);
 *   literal  "si": va tal cual se dictó.
 * Las formas que ya entendía Ordenes («dile a mamá que ya voy», «envíale un mensaje a Juan por WhatsApp que diga…»)
 * no pasan por aquí y salen igual que antes.
 */
final class Recados {
    private Recados() {}

    private static final String WA = "whatsapp business|whatsapp|wasap|guasap";
    private static final String Q = "por que|para que|a que|de que|en que|con que|con quien|a quien|de quien|de donde|a donde|por donde|para donde|desde cuando|hasta cuando|que|como|cuando|donde|adonde|quien|quienes|cual|cuales|cuanto|cuanta|cuantos|cuantas";
    private static final String PREGUNTAR = "preguntale|preguntele|pregunta|pregunte|preguntarle";
    private static final String DECIR = "dile|digale|decile|avisale|avisele|cuentale|recuerdale|escribele|enviale|mandale";
    // Con «dile», «cuando llegue me avisa» es un recado y no una pregunta: solo cuentan las preguntas que se reconocen sin duda
    private static final String DILE_Q = "(?:que )?(?:si (?:ya|no|va|viene|vienes|puede|puedes|quiere|quieres|tiene|tienes|esta|estas|es|me|se|le|necesita|necesitas|sabe|sabes|hay|llego|comio|salio|todavia|aun)\\b.*"
        + "|como (?:esta|estas|amanecio|amaneciste|sigue|sigues|le fue|te fue|va|vas|le va|te va|se siente|te sientes|durmio|dormiste|anda|andas|paso|pasaste|llego|llegaste|le parece|te parece)\\b.*"
        + "|que (?:hace|haces|quiere|quieres|tal|necesita|necesitas|paso|opina|opinas|dice|dices|piensa|piensas)\\b.*|(?:donde|adonde|de donde|por donde) (?:esta|estas|anda|andas|va|vas|es|queda|viene|vienes)\\b.*"
        + "|a que horas? .+|por que .+|cuant[oa]s? .+|cual(?:es)? .+|cuando (?:viene|vienes|llega|llegas|vuelve|vuelves|sale|sales|puede|puedes|es|va|vas)\\b.*)";
    private static final String NUM = "un|una|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez|\\d{1,2}";
    private static final String NO_ES_TEXTO = "(?!(?:un |una )?(?:mensaje|mensajito|texto|whatsapp|nota|audio|foto|video|sticker|correo|ubicacion)\\b)";

    static String entender(String original) {
        String o = original == null ? "" : original.trim().replaceAll("[.]+$", "").trim();
        String antes;
        // «Dile que muchas gracias»: esas gracias son el mensaje; las de «dile que ya voy, gracias» son para Nexa
        do { antes = o; o = o.replaceAll("(?i)^(?:porfa|por favor|oye|mira|a ver|bueno|listo|ahora|entonces|y)[ ,]+", "").replaceAll("(?i)(?<!\\b(?:muchas|muchísimas|muchisimas|mil|tantas|que|las|dar|doy|no|sí|si))[ ,]+(?:por favor|porfa|porfis|gracias)$", "").trim(); } while (!o.equals(antes));
        String l = Ordenes.llano(o);
        if (l.length() != o.length() || l.isEmpty()) return null;
        Matcher x;

        // «a mamita siempre por Business», «a Nati háblale de tú»: cómo le escribe a cada quien. Se guarda en el teléfono.
        if ((x = m("a (?:mi |la |el )?(.+?) (?:(?:escribele|hablale|enviale|mandale|le escribo|le hablo) )?siempre (?:por|en|al) (" + WA + ")", l)) != null
            || (x = m("a (?:mi |la |el )?(.+?) (?:(?:escribele|hablale|enviale|mandale|le escribo|le hablo) )?(?:por|en|al) (" + WA + ") siempre", l)) != null)
            return "[" + Ordenes.paso("prefiere", "contacto", sub(o, x, 1), "app", x.group(2)) + "]";
        if ((x = m("a (?:mi |la |el )?(.+?) (?:(?:hablale|tratala|tratalo|tratale|escribele|le hablo|la trato|lo trato|le digo|dile) )?(?:siempre )?de (usted|tu|vos)", l)) != null)
            return "[" + Ordenes.paso("trato", "contacto", sub(o, x, 1), "trato", x.group(2).equals("usted") ? "usted" : "tu") + "]";

        // La app dicha al final («…cómo está por WhatsApp Business») se aparta antes de mirar el resto
        String app = null;
        if ((x = m("(.+) (?:por|en|al) (" + WA + ")", l)) != null && l.matches("^(?:" + PREGUNTAR + "|" + DECIR + "|saludame|saludeme|saluda|salude|envia|manda|escribe)\\b.*")
            && !x.group(1).matches(".*\\b(?:por|en|al) (?:" + WA + ")\\b.*")) {
            app = x.group(2); o = o.substring(0, x.end(1)); l = l.substring(0, x.end(1));
        }

        // «salúdame a Nati», «mándale saludos a mi papá»
        if ((x = m("(?:saludame|saludeme|saluda|salude)(?: de mi parte)? (?:a|al) (?:mi |la |el )?(.+?)(?: de mi parte)?", l)) != null
            || (x = m("(?:mandale|enviale|dale|dele)(?: mis| unos)? saludos? (?:a|al) (?:mi |la |el )?(.+?)(?: de mi parte)?", l)) != null) {
            String[] ca = conApp(o, l, x, 1, app);
            return "[" + Ordenes.paso("whatsapp", "contacto", ca[0], "app", ca[1], "modo", "saludo") + "]";
        }

        // «abre Claude y pregúntale cómo estás», «abre Claude Duet y dile que este mensaje lo envió Nexa»: el destinatario es esa app
        if ((x = m("(?:abre|abrir|abreme|entra a|entra en|ve a|vete a) (.+?) y (" + PREGUNTAR + "|" + DECIR + ")(?: esto| lo siguiente)?[: ,]+(?!(?:a|al) )(.+)", l)) != null && !x.group(1).matches("(?:" + WA + ")")) {
            String t = x.group(3);
            boolean pregunta = x.group(2).matches(PREGUNTAR) || t.matches(DILE_Q);
            return "[" + Ordenes.paso("whatsapp", "contacto", sub(o, x, 1), "texto", pregunta ? sub(o, x, 3) : sinQue(sub(o, x, 3)), "modo", pregunta ? "pregunta" : null, "destino", "app") + "]";
        }

        // «pregúntale a mamita cómo está», «pregúntale a Nati por WhatsApp si ya comió», «pregúntale a Claude sobre el trabajo»
        if ((x = m("(?:" + PREGUNTAR + ") (?:a|al) (?:mi |la |el )?(.+?)(?: (?:por|en|al) (" + WA + "))? ((?:que si|si|sobre|acerca de|" + Q + ")\\b.*)", l)) != null)
            return "[" + Ordenes.paso("whatsapp", "contacto", sub(o, x, 1), "app", x.group(2) != null ? x.group(2) : app, "texto", sub(o, x, 3), "modo", "pregunta") + "]";
        if ((x = m("(?:" + PREGUNTAR + ") (?:a|al) (?:mi |la |el )?(.+?)(?: (?:por|en|al) (" + WA + "))?", l)) != null && !l.matches(".*\\b(?:cuanto|cuanta|cuantos|cuantas|que|como|donde|cuando|si)\\b.*"))
            return "[" + Ordenes.paso("whatsapp", "contacto", sub(o, x, 1), "app", x.group(2) != null ? x.group(2) : app, "modo", "pregunta") + "]";
        // «pregúntale cómo está», sin decir a quién: va al chat que está a la vista (o a quien se dijo al final: «…a mamita»)
        if ((x = m("(?:preguntale|preguntele|preguntarle)(?: que)? ((?:que si|si|sobre|acerca de|" + Q + ")\\b.*)", l)) != null)
            return "[" + Ordenes.paso("whatsapp", "app", app, "texto", sub(o, x, 1), "modo", "pregunta", "destino", "aqui", "cola", cola(o, l)) + "]";

        // «mándale a Nati un mensaje que diga ya voy»: el «un mensaje» no es parte del nombre
        if ((x = m("(?:" + DECIR + "|envia|manda|escribe) (?:a|al) (?:mi |la |el )?((?:(?!\\b(?:que|y|un|una)\\b).)+?)(?: (?:por|en|al) (" + WA + "))? un(?:a)? (?:mensaje|mensajito|recado|recadito|texto|nota|(whatsapp|wasap|guasap))(?: (?:por|en|al) (" + WA + "))?(?: que diga(?: que)?| que dice(?: que)?| diciendole(?: que)?| diciendo(?: que)?| que|:|,) (.+)", l)) != null)
            return "[" + Ordenes.paso("whatsapp", "contacto", sub(o, x, 1), "app", x.group(2) != null ? x.group(2) : x.group(4) != null ? x.group(4) : x.group(3) != null ? "whatsapp" : app, "texto", sub(o, x, 5)) + "]";

        // «envíale a Claude Duet este mensaje: lo envió Nexa», «escríbele a mamá tal cual: …»: va como se dictó
        if ((x = m("(?:" + DECIR + "|envia|manda|escribe)(?: un)?(?: mensaje| mensajito)? (?:a|al) (?:mi |la |el )?(.+?)(?: (?:por|en|al) (" + WA + "))?(?: que diga| diciendo| que dice)? (?:este mensaje|esto|lo siguiente|tal cual|textualmente|literal|literalmente|asi)[: ,]+(.+)", l)) != null
            && !x.group(1).matches(".*\\b(?:que|y)\\b.*"))      // «dile a mamita que ya voy así no más»: ese «así» es del mensaje
            return "[" + Ordenes.paso("whatsapp", "contacto", sub(o, x, 1), "app", x.group(2) != null ? x.group(2) : app, "texto", sub(o, x, 3), "literal", "si") + "]";
        // «dile a Nati cómo amaneciste», «dile a mamita que cómo está»: es una pregunta aunque no se diga «pregúntale»
        if ((x = m("(?:" + DECIR + ") (?:a|al) (?:mi |la |el )?(.+?)(?: (?:por|en|al) (" + WA + "))? (" + DILE_Q + ")", l)) != null && !x.group(1).matches(".*\\bque\\b.*"))
            return "[" + Ordenes.paso("whatsapp", "contacto", sub(o, x, 1), "app", x.group(2) != null ? x.group(2) : app, "texto", sub(o, x, 3), "modo", "pregunta") + "]";
        // «envíale a mamita dos te amo»: tras el nombre viene la cantidad y el mensaje, sin «que»
        if ((x = m("(?:" + DECIR + ") (?:a|al) (?:mi |la |el )?(.+?)(?: (?:por|en|al) (" + WA + "))? " + NO_ES_TEXTO + "((?:" + NUM + ") .+)", l)) != null && !x.group(1).matches(".*\\b(?:que|y)\\b.*"))
            return "[" + Ordenes.paso("whatsapp", "contacto", sub(o, x, 1), "app", x.group(2) != null ? x.group(2) : app, "texto", sub(o, x, 3)) + "]";
        // La app dicha al final con una forma de siempre: «dile a mamita que ya voy por WhatsApp Business»
        if (app != null && (x = m("(?:" + DECIR + "|envia|manda|escribe)(?: un)?(?: mensaje| mensajito| texto)? (?:a|al) (?:mi |la |el )?(.+?)(?: que diga| diciendo| que dice| que|:|,) (.+)", l)) != null)
            return "[" + Ordenes.paso("whatsapp", "contacto", sub(o, x, 1), "app", app, "texto", sub(o, x, 2)) + "]";

        // «dile que llevo dos panes», «dile hola a mamita», «avísale que ya llegué»: sin destinatario al principio
        if ((x = m("(?:dile|digale|decile|avisale|avisele|cuentale|recuerdale)(?: (que))? (?!(?:a|al) )(.+)", l)) != null) {
            String t = l.substring(x.start(2));
            boolean pregunta = ((x.group(1) == null ? "" : "que ") + t).matches(DILE_Q);
            return "[" + Ordenes.paso("whatsapp", "app", app, "texto", sub(o, x, 2), "modo", pregunta ? "pregunta" : null, "destino", "aqui", "cola", cola(o, l)) + "]";
        }
        return null;
    }

    private static Matcher m(String re, String l) {
        Matcher x = Pattern.compile("^(?:" + re + ")$").matcher(l);
        return x.matches() ? x : null;
    }

    private static String sub(String o, Matcher x, int g) {
        return x.start(g) < 0 ? null : o.substring(x.start(g), x.end(g)).trim().replaceAll("^[\"'«“:, ]+|[\"'»”., ]+$", "").trim();
    }

    private static String sinQue(String t) { return t == null ? null : t.replaceAll("(?i)^que ", ""); }

    // «…a mamita por WhatsApp»: el nombre y la app, cuando la app quedó pegada al nombre
    private static String[] conApp(String o, String l, Matcher x, int g, String app) {
        String nombre = sub(o, x, g);
        Matcher a = Pattern.compile("(?i)^(.+?) (?:por|en|al) (" + WA + ")$").matcher(Ordenes.llano(nombre));
        if (a.matches()) return new String[] { nombre.substring(0, a.end(1)).trim(), a.group(2) };
        return new String[] { nombre, app };
    }

    // Las últimas una a tres palabras tras «a»: quizá el destinatario dicho al final. Quien cumple el paso mira si es un contacto.
    private static String cola(String o, String l) {
        Matcher x = Pattern.compile("^.+ (?:a|al) (?:mi |la |el )?((?:[a-zñ]+)(?: [a-zñ]+){0,2})$").matcher(l);
        return x.matches() ? o.substring(x.start(1), x.end(1)).trim() : null;
    }
}
