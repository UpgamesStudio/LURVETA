package com.lurveta.nexa;

import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * 0.7: Nexa como asistente dentro de Lurveta, hablando: números, comentarios, mensajes, avisos, resumen, novedades, buscar,
 * recomendar, responder y publicar con una pregunta a la vez. Aquí solo se entiende lo que pidió; lo hace LurvetaNexa.
 * Java puro, sin Android: pruebas/EnLurvetaPrueba.java.
 *
 * La regla para no pisar otras cosas: la frase tiene que nombrar a Lurveta o algo que solo existe ahí (mis publicaciones, mis
 * seguidores). «Léeme los mensajes» a secas sigue siendo WhatsApp y «léeme los comentarios» lo que hay en la pantalla.
 */
final class EnLurveta {
    private EnLurveta() {}

    private static final String MIA = "(?:mi|la|esa|esta|lo)(?: mas)?(?: (?:ultima|ultimo|nueva|nuevo|reciente|penultima|que acabo de (?:subir|publicar)|que subi|que publique))*(?: (?:publicacion|publicaciones|app|aplicacion|juego|mod|post|proyecto|video|programa))?(?: (?:mas reciente|nueva|que (?:subi|publique)|de ayer|de hoy))*";
    private static final Pattern PUBLICACION = Pattern.compile("\\b(?:mi|mis|la|las|esa|lo) (?:(?:ultim[oa]s?|nuev[oa]s?|penultima|otra|primera) )?(?:publicacion(?:es)?|publicado|post)\\b|\\blo (?:ultimo )?que (?:subi|publique)\\b|\\bmi ultim[oa] (?:app|juego|mod|proyecto|video|programa)\\b");
    private static final Pattern LURVETA = Pattern.compile("\\b(?:lurveta|lurbeta|lurveda|lorveta|lurbetta|la plataforma)\\b");

    private static boolean hay(String re, String l) { return Pattern.compile("\\b(?:" + re + ")\\b").matcher(l).find(); }
    private static String esc(String t) { return t.replace("\\", "").replace("\"", "'").replaceAll("[\\u0000-\\u001f]", " ").trim(); }
    private static String paso(String que, String... kv) {
        StringBuilder b = new StringBuilder("{\"tipo\":\"lurveta\",\"que\":\"").append(que).append('"');
        for (int i = 0; i + 1 < kv.length; i += 2) if (kv[i + 1] != null && !kv[i + 1].trim().isEmpty()) b.append(",\"").append(kv[i]).append("\":\"").append(esc(kv[i + 1])).append('"');
        return b.append('}').toString();
    }

    /** Le quita lo que sobra al principio y al final, sin tocar lo demás. */
    static String limpio(String original) {
        String o = original == null ? "" : original.replaceAll("[¿?¡!]+", " ").replaceAll("[.,;:]+(?=\\s|$)", " ").replaceAll("\\s+", " ").trim(), antes;
        do { antes = o; o = o.replaceAll("(?i)^(?:nexa|oye|hey|porfa|por favor|a ver|bueno|listo|mira|ahora|y|pues|parce|me haces el favor (?:y|de)|quiero que|quisiera que|necesito que|puedes|podr[ií]as|me puedes)\\s+", "").replaceAll("(?i)(?<!\\bque|\\bmuchas|\\bmil|\\bde|\\bdecirle)\\s+(?:por favor|porfa|porfis|gracias|parce|pues|nexa|ahorita)$", "").trim(); } while (!o.equals(antes));
        return o;
    }

    private static final String ESCRIBE = "(?:escribele|escribile|escribale|mandale(?: un mensaje)?|mandele(?: un mensaje)?|enviale(?: un mensaje)?|enviele(?: un mensaje)?|dile|digale|respondele|respondale|contestale|contestele|escribe(?:le)? un mensaje|escriba un mensaje|manda un mensaje|mande un mensaje|responde(?:le)?(?: el mensaje)?)";
    private static final Pattern A_ALGUIEN = Pattern.compile("^" + ESCRIBE + " (?:a |al de |de )?@?(?<q>[\\wñ. -]{2,30}?) (?:en|por|del chat de|al chat de) (?:el chat de )?lurveta(?<s> que diga| diciendo(?:le)?| que|:)? (?<t>.+)$"),
        EN_LURVETA_A = Pattern.compile("^(?:en|por) lurveta " + ESCRIBE + " a @?(?<q>[\\wñ.-]{2,30})(?<s> que diga| diciendo(?:le)?| que|:)? (?<t>.+)$");

    /**
     * 0.7.2: «escríbele a Camila en Lurveta que…» se reconoce por cómo empieza, diga lo que diga el mensaje. Antes, si más adelante nombraba un comentario, una
     * publicación o una hora, otra regla se quedaba con la frase y el mensaje salía por otro lado, empezando con «En Lurveta que…».
     */
    static String escribirle(String original) { String o = limpio(original), l = Codigos.llano(o); return l.length() != o.length() ? null : escribirle(o, l, true); }
    private static String escribirle(String o, String l, boolean claro) {
        for (Pattern p : new Pattern[] { A_ALGUIEN, EN_LURVETA_A }) {
            Matcher x = p.matcher(l);
            if (!x.matches() || hay("comentarios?|publicacion|que|por|whatsapp|wasap|telegram", x.group("q"))
                    // «…en Lurveta mañana a las 8 que ya subí la app»: es para después, no se manda ya ni con la hora por delante
                    || x.group("s") == null && x.group("t").matches("(?:ma[nñ]ana|pasado ma[nñ]ana|hoy|esta (?:tarde|noche)|en (?:\\w+ )+(?:minutos?|horas?)|a las? \\w+)\\b.* (?:que|diciendo\\w*|:) .*")
                    || claro && (x.group("s") == null || hay("ma[nñ]ana|hoy|ahora|luego|tarde|noche|minutos?|horas?|a las?|en \\w+", x.group("q")))) continue;
            return paso("escribir", "a", o.substring(x.start("q"), x.end("q")), "texto", o.substring(x.start("t")));
        }
        return null;
    }

    /** El paso `lurveta`, o null si la frase no es de esto. */
    static String entender(String original) {
        String o = limpio(original), l = Codigos.llano(o);
        if (l.isEmpty() || l.length() != o.length()) return null;
        boolean lur = LURVETA.matcher(l).find(), mia = PUBLICACION.matcher(l).find();
        if (!lur && !mia && !hay("comentaron|comentado|comenten|comentan|mis comentarios|los comentarios|al \\w+ comentario|el (?:\\w+ )?comentario de|sin responder|seguidor(?:es)?|empezo a seguir|(?:descargas|vistas) (?:llevo|tuve|hice)|quienes? sigo|los que sigo|publicar|publico|publicacion nueva|nueva publicacion", l)) return null;
        // Un recado para alguien («dile a mamá que mi publicación…») o un recordatorio no son de aquí
        if (l.matches("(?:dile|digale|avisale|cuentale|mandale|enviale|recuerdame|acuerdame|anota|apunta|pregunta(?:le)?|abre (?:google|chrome|youtube|whatsapp)|busca en (?:google|youtube)|traduce|escribe) .*") && !l.matches("(?:dile|digale|mandale|enviale|escribe) .*\\b(?:en|por) lurveta\\b.*")) return null;
        Matcher x;

        // ── Escribirle a alguien en Lurveta ──
        String mensaje = escribirle(o, l, false);
        if (mensaje != null) return mensaje;

        // ── Responder un comentario ──
        x = Pattern.compile("^(?:responde(?:le)?|contesta(?:le)?|respondeme) (?:a |al |el |un )?(?:(?<n>primer|segundo|tercer|cuarto|ultimo) )?comentario(?: (?<m>primero|segundo|tercero|cuarto|ultimo))?(?: de(?:l)? @?(?<q>[\\wñ.-]{2,30}?))?(?: (?:en|de) (?:lurveta|mi (?:ultima )?publicacion))?(?:(?: que diga| diciendo(?:le)?| que|:)? (?<t>.+))?$").matcher(l);
        if (x.matches()) return paso("responder", "a", x.group("q") == null ? "" : o.substring(x.start("q"), x.end("q")), "cual", x.group("n") != null ? x.group("n") : x.group("m"), "texto", x.group("t") == null ? "" : o.substring(x.start("t")));

        // ── Avisos: encender, apagar, preguntar ──
        boolean pideAviso = l.matches("(?:avisa|avisame|avises|me avisas|dime|cuentame|anunciame|notificame) (?:si|cuando|apenas|en cuanto|cada (?:vez|que)|de|lo|cada vez que).*");
        if (l.matches("(?:ya )?(?:no me (?:avises|digas|anuncies)|deja de avisarme|para de avisarme|apaga|quita|silencia)\\b.*") && (lur || hay("comentarios?|comenten|seguidores|publicacion", l)) && hay("avis\\w+|digas|anuncies|notificaciones|comentarios?|comenten|seguidores", l)) return paso("avisos", "modo", "apagar");
        if (pideAviso && !l.matches("dime (?:lo|de) .*") && (lur || hay("comenten|comentan|comente|sigan|siga|tenga|seguidor|descarguen|publicacion", l)) && hay("comenten?|comentan|comentario|escriban?|escriben|mensajes?|sigan?|seguidor(?:es)?|descarguen?|descargas?|pase|pasa|haya|llegue|llega|lleguen|algo|lo de|avisos?|notificaciones|de lurveta", l)) return paso("avisos", "modo", "prender");
        if (l.matches("(?:prende|activa|enciende|pon) (?:los |las )?(?:avisos|notificaciones) de lurveta(?: en voz alta)?")) return paso("avisos", "modo", "prender");
        if (lur && hay("avisos|notificaciones|campana", l) && !hay("abre|entra", l)) return paso("avisos", "modo", "leer");

        // ── Publicar hablando ──
        if (l.matches("(?:ayudame|guiame|ensename|me ayudas|ayuda|acompaname)(?: a| para| con)? (?:a )?(?:publicar|publico|subir|una publicacion|la publicacion|mi publicacion)(?: .*)?") && !hay("whatsapp|facebook|instagram|tiktok|youtube|estado|historia", l)
            || l.matches("(?:quiero|vamos a|voy a|quisiera|necesito|como|deseo) (?:publicar|publico|subir|hacer una publicacion)(?: (?:algo|una? \\w+|mi \\w+|una cosa|un archivo|otra cosa|lo mio))?(?: (?:nuev[oa]))?(?: en lurveta)?") && (lur || l.matches(".*(?:publicar|publico|publicacion)(?: algo| una? \\w+| mi \\w+)?(?: nuev[oa])?")) && !hay("whatsapp|facebook|instagram|tiktok|youtube|estado|historia|foto", l)
            || l.matches("(?:publicar|una publicacion nueva|nueva publicacion|hacer una publicacion)(?: en lurveta)?") || l.matches("(?:haz|hagamos|hazme|crea|creame) una (?:nueva )?publicacion(?: nueva)?(?: en lurveta)?")) return paso("guia");

        // ── Comparar ──
        if ((mia || lur) && hay("frente a|comparad[ao] con|compar[ae]\\w*|contra la|que la (?:anterior|otra|pasada)|mejor o peor|le gano a la|supero a la|respecto a la", l)) return paso("numeros", "modo", "comparar", "titulo", titulo(o, l));

        // ── Comentarios ──
        if (hay("comentarios?|comentaron|comentado|han comentado|comento|dicen de|opinan de|dijeron de|opinaron de", l) && (lur || mia || hay("me (?:comentaron|han comentado)|mis comentarios|sin responder", l)) && !hay("escribe|deja|pon|publica|borra|elimina", l))
            return paso("comentarios", "modo", hay("sin responder|sin contestar|que no he (?:respondido|contestado)|me falta(?:n)? (?:por )?(?:responder|contestar)|pendientes", l) ? "pendientes" : "", "titulo", hay("ultim[oa]|nuev[oa]|reciente", l) && mia ? "ultima" : titulo(o, l));

        // ── Mensajes de Lurveta ──
        if (lur && hay("mensajes?|escribieron|escribio|han escrito|chats?|mandaron|inbox|bandeja", l) && !hay("envia|manda(?:le)?|escribele", l)) return paso("mensajes");

        // ── Resumen del día ──
        if (l.matches(".*\\b(?:resumen|resumeme|reporte|informe|balance)\\b.*") && (lur || mia)
            || (lur && l.matches("(?:como (?:me (?:fue|va|ha ido)|voy|va|estoy|estamos|vamos|amanecio|cerro)|que tal (?:me )?(?:va|voy|fue)|que (?:ha )?pas(?:o|ado|a)|ponme al dia|que me perdi|que hubo)\\b.*") && !mia && !l.matches(".*\\bva (?!hoy|ahora|todo|el dia)(?!lurveta|en |con )\\w+ en lurveta"))
            || l.matches("(?:cuantas descargas (?:llevo|hice|tuve|tengo|he tenido) (?:hoy|ayer)|cuantos seguidores (?:nuevos )?(?:tengo hoy|gane|llevo hoy|nuevos tengo|he ganado)|tengo seguidores nuevos|quien me (?:empezo a seguir|siguio)(?: hoy)?|como va mi dia|cuantas vistas (?:llevo|tuve) (?:hoy|ayer))(?: en lurveta)?")) return paso("resumen");

        // ── Abrir una de sus publicaciones ──
        if (mia && !hay("facebook|instagram|tiktok|youtube|whatsapp|twitter|telegram", l) && l.matches("(?:abre|abreme|muestra|muestrame|entra a|ve a|llevame a|ensename) .*")) return paso("abrir", "titulo", titulo(o, l));

        // ── Números ──
        if ((mia || lur) && (hay("numeros|estadisticas|descargas|vistas|visitas|favoritos|me gusta|likes|estrellas|resenas|cifras|datos|metricas|rendimiento", l) || l.matches("(?:como|que tal|cuanto) (?:le |me )?(?:va|esta|ha ido|le ha ido|sigue|fue|lleva|estuvo|anda)\\b.*") || l.matches(".*\\b(?:como va|como le va|que tal va|cuanto lleva|como vamos con)$"))
            && !hay("busca|recomienda|recomiendame|comprar|cuesta|precio|plan|planes|pagar|retirar|lurs", l)) {
            String t = titulo(o, l);
            // «¿Cuántas descargas tiene Lurveta?» no es de una publicación suya
            return !mia && t.isEmpty() ? null : paso("numeros", "titulo", t);
        }

        // ── Recomendar ──
        if (lur && hay("recomienda|recomiendame|recomiendas|recomendacion(?:es)?|sugiereme|sugieres|que (?:puedo|podria) (?:descargar|bajar|jugar|ver)|algo (?:bueno|chevere|bacano|interesante|para jugar)", l)) {
            x = Pattern.compile("\\b(juegos?|mods?|apps?|aplicacion(?:es)?|programas?|software|videos?|ajustes|optimizacion)\\b").matcher(l);
            return paso("recomendar", "categoria", x.find() ? x.group(1) : hay("jugar", l) ? "juego" : "");
        }
        // ── Buscar en Lurveta ──
        x = Pattern.compile("^(?:(?:mira )?si hay|busca(?:me)?|encuentra(?:me)?|consigueme|investiga|hay|tienen|tiene|quiero|muestrame|dame)(?: algun(?:os?|as?)?)? (?<q>.+?) (?:en|de|dentro de|por) lurveta$").matcher(l);
        boolean dentro = false;
        if (!x.matches()) { x = Pattern.compile("^(?:busca(?:me)?|encuentra(?:me)?|investiga|mira si hay)?(?: ?(?:en|dentro de) lurveta) (?:busca(?:me)?|encuentra(?:me)?|hay|mira si hay|tienen)?(?: ?algun(?:os?|as?)?)? ?(?<q>.+)$").matcher(l); dentro = x.matches() && l.matches(".*\\b(?:busca|buscame|encuentra|encuentrame|hay|investiga|tienen)\\b.*"); }
        else dentro = true;
        if (dentro && !hay("nuevo|novedades|que hay", l)) return paso("buscar", "texto", o.substring(x.start("q"), x.end("q")).replaceAll("(?i)^(?:un|una|unos|unas|el|la|los|las)\\s+", ""));

        // ── Qué hay nuevo ──
        if ((lur && hay("que hay|nuevo|nuevos|nueva|novedades|novedad|tendencia|lo ultimo|reciente|que salio|que han subido", l) && !hay("abre|cuenta nueva|version", l))
            || l.matches("(?:que (?:han )?(?:publicaron|publicado|subieron|subido)|hay algo nuevo de|novedades de|que hay de nuevo de|lo nuevo de) (?:los que|las que|quienes|la gente que|las personas que|los creadores que) sigo")) return paso("novedades");
        return null;
    }

    /** El nombre de la publicación si lo dijo; "" si es la última. */
    static String titulo(String o, String l) {
        if (hay("penultima|la anterior a la ultima", l)) return "penultima";
        Matcher x = Pattern.compile("(?:\\b(?:de|del|a|al|con|tiene|lleva|va|para|abre|abreme|compara|comparame)\\s+|«)\\s*(?:mi |la |el |una )?(?:(?:publicacion|app|aplicacion|juego|mod|post|programa|video) (?:de |llamad[oa] |que se llama )?)?«?(?<t>[A-Za-zÁÉÍÓÚÑáéíóúñ0-9][^«»]{1,60}?)»?(?=\\s+(?:en|dentro de|de|con|frente|contra|comparad[ao]|respecto|hoy|esta semana)\\b|$)").matcher(o);
        String mejor = "";
        while (x.find()) {
            String t = x.group("t").trim(), k = Codigos.llano(t);
            if (k.matches("(?:" + MIA + "|(?:mi |mis |la |las |los |el |ultim[oa]s? |nuev[oa]s? |anterior|otra|pasada|publicacion(?:es)?|lurveta|numeros|comentarios?|descargas?|vistas|estadisticas|bien|mal|mejor|peor|hoy|ayer|ahora|plataforma|semana|esta|esa|esto|eso|que|subi|publique|llevo|tengo|tiene|lleva|va|mia|mias|me gusta|likes|favoritos|sin responder|cuant[oa]s?|le va|resenas|estrellas|cifras|datos|reciente|mas|de|a|en|y|o|la|se|por|una?|post|app|juego|mod|video|programa|frente|numero|comparad[ao]|con|respecto|contra|cuentas)\\s*)+")) continue;
            if (k.length() < 2) continue;
            mejor = t.replaceAll("(?i)^(?:mi |la |el |una |mi [uú]ltima )+", "").replaceAll("(?i)\\s+(?:en lurveta|hoy|ahora)$", "").trim();
        }
        return Codigos.llano(mejor).matches("(?:ultima|publicacion|lurveta|mia|anterior|.*\\bpublicacion)") ? "" : mejor;
    }

    // ── Cuando ya se habló de algo de Lurveta ───────────────────────────────────
    static final String[] ORDEN = { "primer", "segund", "tercer", "cuart", "quint" };
    /** «la segunda», «el 3», «la última»: la posición (1…), -1 = la última, 0 = no lo dijo. */
    static int cual(String l) {
        for (int i = 0; i < ORDEN.length; i++) if (hay(ORDEN[i] + "(?:o|a|os|as)?", l)) return i + 1;
        if (hay("ultim[oa]", l)) return -1;
        Matcher m = Pattern.compile("\\b(?:el|la|numero|opcion|al) (uno|una|dos|tres|cuatro|cinco|[1-9])\\b").matcher(l);
        if (m.find()) { String[] n = { "uno|una|1", "dos|2", "tres|3", "cuatro|4", "cinco|5" }; for (int i = 0; i < n.length; i++) if (m.group(1).matches(n[i])) return i + 1; }
        return 0;
    }

    /**
     * Una frase corta justo después de algo de Lurveta. `tema`: "resultados" (buscar, recomendar, novedades), "comentarios",
     * "numeros" o "mensajes". Devuelve el paso, o null si la frase no sigue ese tema.
     */
    static String sigue(String original, String tema) {
        String o = limpio(original), l = Codigos.llano(o);
        if (l.isEmpty() || l.length() != o.length() || tema == null || tema.isEmpty()) return null;
        Matcher x;
        if (tema.equals("resultados") && l.matches("(?:abre(?:me|lo|la|melo|mela)?|muestra(?:me|melo|mela)?|entra (?:a|en)|ponme|quiero|ver|dale a|llevame a)(?: (?:el|la|al|a la|a el|ver))?(?: (?:el|la))? ?(?:numero |opcion )?(?:primer[oa]?|segund[oa]|tercer[oa]?|cuart[oa]|quint[oa]|ultim[oa]|uno|una|dos|tres|cuatro|cinco|[1-5])(?: (?:resultado|juego|app|opcion|publicacion))?")
            || tema.equals("resultados") && l.matches("(?:el|la) (?:primer[oa]?|segund[oa]|tercer[oa]?|cuart[oa]|quint[oa]|ultim[oa]|numero (?:uno|dos|tres|cuatro|cinco|[1-5]))")) return paso("abrir", "cual", String.valueOf(cual(l.replaceAll("(?<=abreme|abre|quiero|ver|ponme) (?=(?:uno|dos|tres|cuatro|cinco|[1-5])$)", " el "))));
        if (tema.equals("resultados") && l.matches("abre(?:lo|la|melo|mela)")) return paso("abrir", "cual", "1");
        if (tema.equals("numeros")) {
            if (l.matches("(?:y )?(?:como va |como le va |va mejor |le va mejor )?(?:frente a|contra|que|comparad[ao] con|respecto a) (?:la|el) (?:anterior|otra|pasada|otro)|(?:compara(?:la|lo)?|comparame(?:la)?)(?: con la (?:anterior|otra|pasada))?|(?:va |le va )?mejor o peor(?: que la (?:anterior|otra|pasada))?|y la anterior|y la otra")) return paso("numeros", "modo", "comparar", "misma", "1");
            if (l.matches("(?:y )?(?:los |sus |que )?comentarios|(?:lee|leeme|dime) (?:los |sus )?comentarios|(?:y )?que (?:le )?(?:dicen|comentan|comentaron)")) return paso("comentarios", "misma", "1");
            if (l.matches("abre(?:la|lo|mela|melo)")) return paso("abrir", "misma", "1");
        }
        if (tema.equals("comentarios") || tema.equals("mensajes")) {
            // «Escríbele a Camila en Lurveta que…» con los mensajes recién leídos: antes el «en Lurveta que» se iba dentro del mensaje
            String nuevo = l.startsWith("escrib") || tema.equals("mensajes") ? escribirle(o, l, true) : null;
            if (nuevo != null) return nuevo;
            x = Pattern.compile("^(?:responde(?:le)?|respondale|contesta(?:le)?|contestele|dile|digale|escribele|escribale)(?: (?:a |al |a la )(?:comentario |de )?(?:@?(?<q>(?!que\\b)[\\wñ.-]{2,30})))?(?: comentario)?(?: (?:en|por) lurveta(?= |$))?(?:(?<s> que diga| diciendo(?:le)?| que|:)? (?<t>.+))?$").matcher(l);
            // «Dile a mamá por WhatsApp que…» es por WhatsApp, y «…mañana a las 8 que…» es para después: ninguna de las dos sigue este tema
            if (x.matches() && x.group("s") == null && x.group("t") != null && x.group("t").matches("(?:por|en|a las?|al|ma[nñ]ana|hoy|esta|pasado) .{0,40}?\\b(?:que|diciendo\\w*) .+")) return null;
            if (x.matches()) {
                String q = x.group("q") == null ? "" : x.group("q");
                boolean orden = cual("el " + q) != 0 && q.matches("(?:primer|segund|tercer|cuart|quint|ultim)[oa]?|uno|dos|tres|cuatro|cinco|[1-5]");
                return paso(tema.equals("comentarios") ? "responder" : "escribir", "a", orden || q.isEmpty() ? "" : o.substring(x.start("q"), x.end("q")), "cual", orden ? q : "", "texto", x.group("t") == null ? "" : o.substring(x.start("t")));
            }
            if (l.matches("(?:el |la |lee el |leeme el |pasa al )?(?:siguiente|proximo)|(?:lee(?:me)? )?(?:los )?(?:mas|demas|otros|que faltan)|sigue|hay mas")) return paso(tema, "modo", "mas");
        }
        return null;
    }

    // ── Lo que se dice ─────────────────────────────────────────────────────────
    /** «A», «B» y «C» */
    static String titulos(java.util.List<String> l) {
        StringBuilder b = new StringBuilder();
        for (int i = 0; i < l.size(); i++) b.append(i == 0 ? "" : i == l.size() - 1 ? " y " : ", ").append('«').append(l.get(i)).append('»');
        return b.toString();
    }
    static String usuarios(java.util.List<String> l) {
        java.util.List<String> u = new java.util.ArrayList<>();
        for (String s : l) if (!u.contains("@" + s) && u.size() < 4) u.add("@" + s);
        StringBuilder b = new StringBuilder();
        for (int i = 0; i < u.size(); i++) b.append(i == 0 ? "" : i == u.size() - 1 ? " y " : ", ").append(u.get(i));
        return b.toString();
    }
    private static String cuantos(long n, String uno, String varios) { return n + " " + (n == 1 ? uno : varios); }
    /** «¿Cómo va frente a la anterior?»: solo cifras, sin inventar por qué. `dias` es cuánto lleva de más la anterior. */
    static String compara(String t, long[] a, String t2, long[] b, int dias) {
        String[][] que = { { "descarga", "descargas" }, { "favorito", "favoritos" }, { "comentario", "comentarios" } };
        StringBuilder s = new StringBuilder("«" + t + "» lleva ");
        for (int i = 0; i < 3; i++) s.append(i == 0 ? "" : i == 2 ? " y " : ", ").append(cuantos(a[i], que[i][0], que[i][1]));
        s.append(". La anterior, «").append(t2).append("», ");
        for (int i = 0; i < 3; i++) s.append(i == 0 ? "" : i == 2 ? " y " : ", ").append(cuantos(b[i], que[i][0], que[i][1]));
        long d = a[0] - b[0];
        s.append(d == 0 ? ". Van iguales en descargas." : ". En descargas va " + cuantos(Math.abs(d), "", "").trim() + (d > 0 ? " arriba." : " abajo."));
        if (dias > 0) s.append(" Ten en cuenta que la anterior lleva ").append(cuantos(dias, "día", "días")).append(" más publicada.");
        return s.toString();
    }
    /** De cuándo es una foto: «hoy a las 3:12 de la tarde», «ayer…», «el 3 de diciembre…». */
    static String cuando(long t, long ahora, java.util.TimeZone tz) {
        java.util.Calendar c = java.util.Calendar.getInstance(tz), h = java.util.Calendar.getInstance(tz); c.setTimeInMillis(t); h.setTimeInMillis(ahora);
        String dia, uno = c.get(java.util.Calendar.YEAR) + "-" + c.get(java.util.Calendar.DAY_OF_YEAR);
        if (uno.equals(h.get(java.util.Calendar.YEAR) + "-" + h.get(java.util.Calendar.DAY_OF_YEAR))) dia = "hoy";
        else { h.add(java.util.Calendar.DAY_OF_YEAR, -1); dia = uno.equals(h.get(java.util.Calendar.YEAR) + "-" + h.get(java.util.Calendar.DAY_OF_YEAR)) ? "ayer" : "el " + c.get(java.util.Calendar.DAY_OF_MONTH) + " de " + new String[] { "enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre" }[c.get(java.util.Calendar.MONTH)]; }
        return dia + ", " + Programadas.horaConA(t, tz);
    }
    private static String cierra(String t) { t = t.trim(); return t.matches("(?s).*[.!?…]$") ? t : t + "."; }
    /** De a tres comentarios: { quién, publicación, texto }. */
    static String leidos(java.util.List<String[]> l, int desde, int total, boolean primero) {
        StringBuilder b = new StringBuilder(primero ? "Tienes " + cuantos(total, "comentario", "comentarios") + ". " : "");
        boolean misma = true;
        for (String[] c : l) misma &= c[1].equals(l.get(0)[1]);
        if (primero && misma) b.append(total == 1 || l.size() == total ? "" : "Los más nuevos, ").append(total == 1 || l.size() == total ? "En" : "en").append(" «").append(l.get(0)[1]).append("». ");
        for (int i = 0; i < l.size(); i++) b.append(total > 1 ? (desde + i + 1) + ", " : "").append('@').append(l.get(i)[0]).append(primero && misma ? "" : " en «" + l.get(i)[1] + "»").append(": ").append(cierra(l.get(i)[2])).append(' ');
        int faltan = total - desde - l.size();
        return b.append(faltan > 0 ? "Quedan " + faltan + ". Di «léeme más», o «respóndele al primero que…»." : "Para responder, di «respóndele que…».").toString();
    }
    /** A cuál de la lista: por nombre, por orden, o el único. -1 = ese nombre no está; -2 = hay que preguntar. `vistos`: cuántos ya se leyeron. */
    static int aCual(String quien, int cual, java.util.List<String> quienes, int vistos) {
        if (quienes.isEmpty()) return quien == null || quien.isEmpty() ? -2 : -1;
        if (cual > 0) return cual <= quienes.size() ? cual - 1 : -2;
        if (cual == -1) return vistos > 0 ? Math.min(vistos, quienes.size()) - 1 : 0;
        String q = Codigos.llano(quien == null ? "" : quien).replaceAll("[^a-z0-9ñ]", "");
        if (q.isEmpty()) return quienes.size() == 1 || vistos == 1 ? 0 : -2;
        int hallado = -1, n = 0;
        for (int i = 0; i < quienes.size(); i++) {
            String u = Codigos.llano(quienes.get(i)).replaceAll("[^a-z0-9ñ]", "");
            if (u.equals(q)) return i;                                                          // el más nuevo de esa persona
            if (q.length() >= 3 && (u.startsWith(q) || u.replaceAll("\\d+$", "").equals(q))) { if (hallado < 0 || !u.equals(Codigos.llano(quienes.get(hallado)).replaceAll("[^a-z0-9ñ]", ""))) { hallado = i; n++; } }
        }
        return n == 1 ? hallado : n > 1 ? -2 : -1;
    }
    /** Varios avisos juntos en una frase corta. Cada uno: { tipo, título, lo que se dice, "1" si es urgente }. */
    static String junta(java.util.List<String[]> l) {
        if (l.isEmpty()) return "";
        java.util.LinkedHashMap<String, java.util.List<String[]>> por = new java.util.LinkedHashMap<>();
        StringBuilder b = new StringBuilder();
        for (String[] x : l) if ("1".equals(x[3])) b.append("Urgente. ").append(x[2]).append(' ');
        for (String[] x : l) if (!"1".equals(x[3])) { String k = x[0] + (x[0].equals("seguidor") || x[0].equals("sistema") ? "|" + (x[0].equals("sistema") ? x[2] : "") : "|" + x[1]); por.computeIfAbsent(k, z -> new java.util.ArrayList<>()).add(x); }
        int partes = 0, resto = 0;
        for (java.util.List<String[]> g : por.values()) {
            if (partes == 4) { resto += g.size(); continue; }
            partes++;
            String[] x = g.get(0);
            String varios = x[0].equals("comentario") ? g.size() + " comentarios en «" + x[1] + "»." : x[0].equals("seguidor") ? "Tienes " + g.size() + " seguidores nuevos." : x[0].equals("favorito") ? g.size() + " personas guardaron «" + x[1] + "»." : x[0].equals("descarga") ? g.size() + " descargas de «" + x[1] + "»." : "";
            if (g.size() == 1 || varios.isEmpty()) b.append(x[2]).append(' '); else b.append(varios).append(' ');
        }
        if (resto > 0) b.append("Y ").append(resto).append(" más.");
        return b.toString().trim();
    }
    /** Si lo último que se dijo fue un comentario o un mensaje, «respóndele que…» habla de él. */
    static String temaDe(java.util.List<String[]> l) {
        String[] x = l.get(l.size() - 1);
        return x[0].equals("comentario") ? "comentarios" : x[2].startsWith("Te escribió ") ? "mensajes" : "";
    }

    // ── Publicar hablando: lo que contesta a cada pregunta ──────────────────────
    static boolean noQuiere(String l) { return l.matches("(?:no|nada|ninguna?|sin (?:portada|foto|imagen|descripcion)|asi (?:no mas|nomas|esta bien)|dejalo sin|no quiero|no hace falta|despues|luego|mejor no)\\b.{0,30}"); }
    static boolean cancela(String l) { return l.matches("(?:(?:si|ok|listo|bueno|dale|no|ay|mejor)[ ,]+)*(?:cancel\\w*|olvid[ae]\\w*|ya no|dej[ae]l[oa]|deja asi|dejemoslo|no publiques(?: nada)?|para|parale|salir|no quiero publicar)\\b.{0,20}"); }
    /** «Se llama Musicor», «ponle Musicor»: solo el nombre. */
    static String respuesta(String campo, String dicho) {
        String o = dicho == null ? "" : dicho.trim().replaceAll("[.]+$", "");
        if ("titulo".equals(campo)) return o.replaceAll("(?i)^(?:se llama|se va a llamar|ll[aá]mal[oa]|ponle(?: de nombre| de t[ií]tulo)?|el (?:nombre|t[ií]tulo) es|con el nombre(?: de)?|que se llame|t[ií]tulo:?)\\s+", "").trim();
        if ("categoria".equals(campo)) return o.replaceAll("(?i)^(?:es|ser[ií]a|una?|en)\\s+", "").trim();
        if ("descripcion".equals(campo)) return o.replaceAll("(?i)^(?:ponle|escribe|di que|pon que|dice que|la descripci[oó]n es|que)\\s+", "").trim();
        if ("archivo".equals(campo)) return o.replaceAll("(?i)^(?:el archivo(?: se llama)?|se llama|es(?: el)?|el(?: de)?|publica(?: el)?|la|uno que se llama)\\s+", "").replaceAll("(?i)\\s+punto\\s+(apk|zip|rar|pdf|mp4|mp3)$", ".$1").trim();
        return o;
    }
    /** «Cambia el título», «mejor en juegos»: qué quiere cambiar del borrador ya leído, o "". */
    static String cambia(String l) {
        if (!l.matches("(?:no )?(?:cambia|cambiale|cambiar|corrige|modifica|arregla|quiero cambiar|ponle otr[oa]|otr[oa])\\b.*")) return "";
        return hay("titulo|nombre", l) ? "titulo" : hay("descripcion|texto|lo que dice", l) ? "descripcion" : hay("categoria|tipo|seccion", l) ? "categoria" : hay("portada|foto|imagen", l) ? "portada" : hay("archivo", l) ? "archivo" : "";
    }
}
