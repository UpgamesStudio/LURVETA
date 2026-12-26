package com.lurveta.nexa;

import java.util.ArrayList;
import java.util.List;
import java.util.TimeZone;

/**
 * 0.7, lámina 13-4: dejar una publicación armada para una hora. A esa hora Nexa la muestra y pregunta; sin el «sí» no sale nada.
 * Aquí solo se entiende lo dicho y se lleva la lista. Java puro, sin Android: pruebas/LuegoPrueba.java.
 */
final class Luego {
    private Luego() {}
    static final int MAX = 10;

    /** Una publicación guardada: su título, su hora y, en `pub`, lo mismo que espera el «sí» de siempre (lo lee LuegoNexa). */
    static final class P { String id = "", titulo = "", pub = ""; long cuando; boolean avisada; }

    // ── El momento ───────────────────────────────────────────────────────────────
    /** El momento que dice la frase, o -1 si no dice ninguno, o -2 si faltó la hora («mañana»). resto[0]: la frase sin él. */
    static long momento(String frase, long ahora, TimeZone tz, String[] resto) {
        String o = (frase == null ? "" : frase).replaceAll("\\b(\\d{1,2}) (\\d{2})\\b(?!:)", "$1:$2").replaceAll("[,;¿?¡!]|\\.(?=\\s|$)", " ").replaceAll("\\s+", " ").trim(), l = Codigos.llano(o).replace('ñ', 'n');
        if (l.length() != o.length()) { l = Parecido.llano(o); o = l; }
        Recordatorios.Pedido p = Recordatorios.soloTiempo(l, o, ahora, tz, resto);
        if (p == null) return -1;
        if (p.hora < 0 && p.enSegundos <= 0) return !p.dia.isEmpty() || !p.parte.isEmpty() ? -2 : -1;
        long t = Programadas.cuando(p.dia, p.hora, p.minuto, p.duda, p.enSegundos, ahora, tz);
        if (t < 0 && p.duda) { int h = p.hora % 12; t = Recordatorios.cuando(p.dia, h < 7 ? h + 12 : h == 0 ? 12 : h, p.minuto, ahora, tz); }     // «el viernes a las 6»: se publica de día, no a las 6 de la mañana
        if (p.duda && t > 0) { java.util.Calendar c = java.util.Calendar.getInstance(tz); c.setTimeInMillis(t); if (c.get(java.util.Calendar.HOUR_OF_DAY) < 6) t += 12 * 3600000L; }
        return t;
    }
    /** La hora suelta que contesta «¿a qué hora?»: «a las 8», «8 de la noche», «mañana a las 9», «en dos horas». -1 si no trae. */
    static long hora(String respuesta, String dia, long ahora, TimeZone tz) {
        long t = momento(respuesta, ahora, tz, new String[1]); if (t > 0) return t;
        Recordatorios.Pedido p = new Recordatorios.Pedido(); p.dia = dia == null ? "" : dia;
        if (!Recordatorios.completar(p, respuesta, ahora, tz) || p.hora < 0 && p.enSegundos <= 0) return -1;
        t = Programadas.cuando(p.dia, p.hora, p.minuto, p.duda, p.enSegundos, ahora, tz); return t;
    }

    // ── Lo que se entiende ───────────────────────────────────────────────────────
    private static final String COSA = "(?:(?:la|las|mi|mis|una|esa|esas|el|lo|los|otra) )?(?:publicacion(?:es)?|lanzamientos?|post|posts)", PROG = "(?:programad[ao]s?|pendientes?|listas?|guardad[ao]s?|para (?:mas tarde|despues|luego|hoy|manana|publicar|salir|una hora))";
    private static String paso(String que, String... x) { String[] y = new String[x.length + 2]; y[0] = "que"; y[1] = que; System.arraycopy(x, 0, y, 2, x.length); return "[" + Ordenes.paso("luego", y) + "]"; }

    /** Lo que se pide de las guardadas, o «publica X a tal hora» de una vez. null si no es de esto. */
    static String entender(String original, long ahora, TimeZone tz) {
        String o = original == null ? "" : original.trim(), l = Parecido.llano(o).replaceAll("[¿?¡!,.;]+", " ").replaceAll("\\s+", " ").trim().replaceAll("^(?:nexa|oye|hey|hola|por favor|porfa|me puedes|puedes|quiero que|necesito que) ", "").replaceAll(" (?:por favor|porfa|nexa)$", "");
        if (l.isEmpty() || l.matches(".*\\b(?:facebook|instagram|tiktok|youtube|whatsapp|estado|historia|twitter)\\b.*")) return null;
        if (l.matches("(?:que|cuales|cuantas|muestrame|dime|lee|leeme|lista|a ver|ver|hay|tengo)(?: (?:que|cuales))?(?: (?:tengo|hay|tienes|me quedan|estan|son))?(?: algo)? (?:" + COSA + "(?: (?:que )?(?:tengo|hay|tienes|deje|estan))? " + PROG + "|" + PROG + " (?:para publicar|en lurveta|" + COSA + ")|(?:para|por) publicar)(?: en lurveta)?(?: tengo| hay)?")
            || l.matches("a que hora (?:sale|se publica|publicas|vas a publicar)n? .{2,60}")) return paso("lista");
        java.util.regex.Matcher x = java.util.regex.Pattern.compile("(?:ya no |no |mejor no |cancela(?:me|r)?|quita(?:me|r)?|borra(?:me|r)?|olvida(?:te de)?|anula|elimina|descarta)(?: (?:publiques|publicar|vayas a publicar|saques))? ?" + "(.{0,60})").matcher(l);
        if (x.matches() && (l.matches(".*\\bpubli(?:ques|car|cacion|caciones)\\b.*")) && !l.matches(".*\\b(?:de lurveta|ya publicad[ao]s?|que (?:subi|publique))\\b.*") && (l.matches("(?:ya no|no|mejor no) .*") || l.matches(".*\\b" + PROG + "\\b.*|.* de las? \\w+.*|.* de (?:hoy|manana).*"))) {
            String q = x.group(1).replaceAll("^" + COSA + "\\b", "").replaceAll("\\b" + PROG + "\\b", "").trim().replaceAll("^(?:de(?:l)?|la|el|lo|que|tengo|deje) ", "").replaceAll("^(?:las? .*|hoy|manana|todavia|nada|aun|tengo|que tengo)$", "").trim();
            return paso("quitar", "de", q);
        }
        x = java.util.regex.Pattern.compile("(?:cambia(?:me|r)?|mueve|pasa|corre|deja|atrasa|adelanta) (?:la hora de )?" + COSA + "(?: " + PROG + ")?(?: de (?!las?\\b)(?<q>.{2,40}?))? (?:para |a )?(?<c>(?:las? |manana|hoy|el |en |pasado ).*)").matcher(l);
        if (x.matches()) { long t = momento((x.group("c").matches("las? .*") ? "a " : "") + x.group("c"), ahora, tz, new String[1]); if (t > 0) return paso("mover", "de", x.group("q") == null ? "" : x.group("q"), "cuando", String.valueOf(t)); }
        if (l.matches("(?:publica|publicame|saca|sube|manda)(?:la)?(?: ya| ahora| de una)* " + "(?:(?:la|lo|esa|el)(?: publicacion)?(?: que)? (?:tengo |deje |tenia |esta |estaba |quedo )?" + PROG + "|la publicacion " + PROG + ")(?: ya| ahora| de una)*")) return paso("ya");
        // «Publica musicor.apk a las 6», «a las 6 sube Musicor a Lurveta», «mañana a las 9 publicas la app Musicor»
        String[] r = new String[1]; long t = l.matches("(?:.* )?(?:publica|publicame|publicas|publiques|publicar|sube|subeme|subes|subir)\\b.*") ? momento(o, ahora, tz, r) : -1;
        if (t == -1) return null;
        String sin = r[0].replaceAll("(?i)^[\\s,.;:]+|[\\s,.;:]+$", "").replaceAll("(?i)^(?:(?:nexa|oye|por favor|quiero|necesito|que|y|para|programa|programar|deja|dejame|agenda)[ ,]+)+", "").replaceAll("(?i)^me (?=publi|sub)", ""), sl = Parecido.llano(sin);
        if (!sl.matches("(?:publica|publicame|publicas|publiques|publicar)\\b.*|(?:sube|subeme|subes|subir)\\b.*\\blurveta\\b.*")) return null;
        sin = sin.replaceAll("(?i)^(?:publicas|publiques|publicar)\\b", "publica").replaceAll("(?i)^(?:subes|subir)\\b", "sube"); sl = Parecido.llano(sin);
        if (sl.matches("(?:publica|publicame)(?: (?:algo|una cosa|en lurveta))*")) return paso("nada");
        String archivo = Ordenes.archivoDe(sin); if (archivo.isEmpty()) return null;
        return "[" + Ordenes.paso("publicar", "orden", sin, "archivo", archivo, "cuando", String.valueOf(t)) + "]";
    }

    /** Con el borrador leído y la pregunta «¿lo publico?»: lo quiere a otra hora. El momento, o -2 si falta la hora (en dia[0], el día si lo dijo), o 0 si no habla de eso. */
    static long enVezDeSi(String dicho, long ahora, TimeZone tz, String[] dia) {
        String l = Codigos.llano(dicho == null ? "" : dicho).replace('ñ', 'n').replaceAll("[¿?¡!,.;]+", " ").replaceAll("\\s+", " ").trim();
        String antes = "(?:(?:si|no|mejor|pero|dale|listo|bueno|ok|claro|asi esta bien|esta bien|ahora no|todavia no|ya no|espera|y|perfecta?) )*";
        String verbo = "(?:(?:publica(?:l[ao])?|publicame(?:l[ao])?|saca(?:l[ao])?|sube(?:l[ao])?|deja(?:l[ao])?|dejame(?:l[ao])?|programa(?:l[ao])?|guarda(?:l[ao])?|pon(?:l[ao])?|que salga|que sea|sal(?:e|ga)|agenda(?:l[ao])?|hazlo|publicar(?:l[ao])?|la publicas|lo publicas|la quiero|lo quiero|quiero que salga|quiero publicarl[ao]|prefiero)(?: lista| listo| programada| guardada)?(?: (?:para|a|como|en lurveta))? ?)?";
        dia[0] = "";
            if (l.matches(antes + verbo + "(?:para )?(?:mas tarde|despues|luego|mas ratico|al rato|mas rato|otra hora|otro momento)(?: por favor| gracias)?")) return -2;
            String[] r = new String[1]; String o = l; long t = momento(o, ahora, tz, r); if (t == -1) { if (l.matches(antes + verbo + "(?:las? )?\\d{1,2}(?::\\d{2})?")) { t = hora(l.replaceAll(".*?((?:las? )?\\d.*)", "$1"), "", ahora, tz); return t > 0 ? t : 0; } return 0; }
            String s = Parecido.llano(r[0]).replaceAll("\\b(?:para|a|como|en|mas tarde|por favor|gracias)$", "").trim();
            if (!s.isEmpty() && !(s + " ").matches(antes + verbo + "(?:para |a |mas tarde |como |tipo |por la |de la )*")) return 0;
            if (t > 0) return t;
            Recordatorios.Pedido p = Recordatorios.soloTiempo(l, l, ahora, tz, new String[1]); dia[0] = p == null ? "" : p.dia; return -2;
    }

    // ── Lo que se dice ───────────────────────────────────────────────────────────
    /** «hoy a las 6 de la tarde», «mañana a las 9 de la mañana», «el viernes 2 a las 6 y media de la tarde». */
    static String dicho(long t, long ahora, TimeZone tz) {
        java.util.Calendar c = java.util.Calendar.getInstance(tz), h = java.util.Calendar.getInstance(tz); c.setTimeInMillis(t); h.setTimeInMillis(ahora);
        String hora = "a " + Creador.horaDicha(c.get(java.util.Calendar.HOUR_OF_DAY) * 60 + c.get(java.util.Calendar.MINUTE));
        long dias = dia(c) - dia(h); return (dias == 0 ? "hoy " : dias == 1 ? "mañana " : "el " + new String[] { "domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado" }[c.get(java.util.Calendar.DAY_OF_WEEK) - 1] + " " + c.get(java.util.Calendar.DAY_OF_MONTH) + " ") + hora;
    }
    /** Para cuándo la dejó, en la pregunta y en su hoja: «esta hora» solo si de verdad es a esa hora; si salió tarde o la pidió antes, cuál era. */
    static String para(long t, long ahora, TimeZone tz) { return Math.abs(ahora - t) < 10 * 60000L ? "esta hora" : dicho(t, ahora, tz).replaceFirst("^hoy a ", ""); }
    private static long dia(java.util.Calendar c) { return Math.floorDiv(c.getTimeInMillis() + c.get(java.util.Calendar.ZONE_OFFSET) + c.get(java.util.Calendar.DST_OFFSET), 86400000L); }
    /** La cabeza de la hoja: «Son las 6 de la tarde», «Es la 1 de la tarde». */
    static String son(long t, TimeZone tz) { java.util.Calendar c = java.util.Calendar.getInstance(tz); c.setTimeInMillis(t); String h = Creador.horaDicha(c.get(java.util.Calendar.HOUR_OF_DAY) * 60 + c.get(java.util.Calendar.MINUTE)); return (h.startsWith("la ") ? "Es " : "Son ") + h; }
    static String lista(List<P> l, long ahora, TimeZone tz) {
        if (l.isEmpty()) return "No tienes publicaciones para más tarde. Cuando armes una, dime a qué hora la dejo.";
        StringBuilder b = new StringBuilder(l.size() == 1 ? "Tienes una lista: " : "Tienes " + l.size() + " listas: ");
        for (int i = 0; i < Math.min(5, l.size()); i++) { P p = l.get(i); b.append(i == 0 ? "" : i == Math.min(5, l.size()) - 1 ? " y " : ", ").append("«").append(p.titulo).append("», ").append(p.cuando < ahora ? "que quedó esperando tu «sí»" : dicho(p.cuando, ahora, tz)); }
        return b + ". A la hora te pregunto; sin tu «sí» no sale.";
    }
    /** La que nombró. Sin nombre, la única que haya. null si no se sabe cuál. */
    static P cual(List<P> l, String de) {
        String q = Codigos.llano(de == null ? "" : de); if (q.isEmpty()) return l.size() == 1 ? l.get(0) : null;
        P una = null; for (P p : l) { String t = Codigos.llano(p.titulo); if (t.contains(q) || q.contains(t)) { if (una != null) return null; una = p; } } return una;
    }
}
