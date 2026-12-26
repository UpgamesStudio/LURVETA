package com.lurveta.nexa;

import java.util.ArrayList;
import java.util.List;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Dos órdenes con un solo verbo: «suba el volumen y el brillo», «dile a Nati que ya voy y a mamita que me espere». Antes se hacía una y la
 * otra se perdía, o iba dentro del mensaje de la primera. Cada mitad se arma entera y la entienden las reglas de siempre; si alguna no se
 * entiende, no se parte nada. También el despertador, que es una alarma y no una canción.
 * Java puro, sin Android: pruebas/NegacionPrueba.java.
 */
final class Varias {
    private Varias() {}

    // ── El despertador ──
    private static final String PONER = "(?:pon|ponga|pone|pongas|poner|programa|programe|programar|coloca|coloque|activa|active|cuadra|cuadre|gradua|gradue|ajusta|ajuste|prende|prenda|deja|deje|quiero|necesito|dame|deme)(?:me|le|nos)?";
    private static final Pattern RELOJ = Pattern.compile("(?<![a-zñ])(?<v>" + PONER + " )?(?<d>(?:(?:el|un|mi|otro) )?despertador)(?<r>$|(?= (?:para|pa|a|de|tipo|como|manana|hoy|todos|cada|por favor|porfa|en (?:una?|media|\\d+|dos|tres|cinco|diez|quince|veinte|treinta) ?)))");
    static String despertador(String texto) {
        if (texto == null) return null; String l = Ordenes.llano(texto); if (l.length() != texto.length() || !l.contains("despertador")) return texto;
        Matcher m = RELOJ.matcher(l); if (!m.find()) return texto;
        String antes = l.substring(0, m.start()).replaceAll("[ ,¿¡]+$", "");
        // «Pon la canción El despertador», «busca el despertador»: ahí es un nombre. Sin verbo, solo si abre la frase y trae la hora
        if (antes.matches(".*\\b(?:cancion|tema|video|busca\\w*|busque\\w*|dile|digale|que diga|escrib\\w*|recuerd\\w*|mensaje|abre|abra|app)\\b.*")) return texto;
        if (m.group("v") == null && !(antes.matches("(?:nexa|oye|por favor|porfa)?") && m.group("r").isEmpty() && l.substring(m.end()).matches(" (?:para|pa|a) .*"))) return texto;
        return texto.substring(0, m.start()) + (m.group("v") == null ? "" : "pon una ") + "alarma" + texto.substring(m.end());
    }

    // ── Un verbo y dos cosas ──
    private static final String COSA = "(?:(?:el|la|los|al|a la|del|de) )?(?:volumen|sonido|brillo|wifi|wi fi|bluetooth|linterna)", CORTES = "(?:(?:nexa|oye|oiga|por favor|porfa|parce|bueno|ya|listo)[ ,]+)*(?:(?:me |nos )?(?:puedes|puede|podrias|podria|podes) |(?:quiero|necesito|quisiera) que (?:me )?|me |nos )?";
    private static final Pattern AJUSTES = Pattern.compile("^(?<a>" + CORTES + "(?:sub|baj|aument|incrementa|incremente|reduc|reduzc|disminuy|pon|pong|dej|apag|prend|encend|enciend|activ|desactiv|quit|conect|desconect)[a-z]{0,8}(?: un poco| un poquito| mas| tanto)?)(?<o> " + COSA + "(?:, " + COSA + ")*),? (?:y|e|mas|como)(?: tambien)?(?: a)? (?<u>" + COSA + ")(?<s>(?: tambien)?(?: (?:al?|en|hasta|por|un poco|un poquito|bastante|del todo|ya|que|porque) ?.*)?)$");
    /** «Baja el volumen al 20 y el brillo al 50»: cada cosa con lo suyo. */
    private static final Pattern CADA = Pattern.compile("^(?<a>" + CORTES + "(?:sub|baj|pon|pong|dej)[a-z]{0,8})(?<o> " + COSA + " (?:al?|en|hasta) [a-z0-9%]+(?: por ciento)?),? y(?: tambien)? (?<u>" + COSA + " (?:al?|en|hasta) [a-z0-9%]+(?: por ciento)?)$");
    static String ajustes(String texto) {
        String t = texto.replaceAll("[¿?¡!]", " ").replaceAll("[.]+\\s*$", "").replaceAll("\\s*,\\s*", ", ").replaceAll("\\s+", " ").trim(), l = Ordenes.llano(t);
        if (l.length() != t.length()) return null; Matcher m = CADA.matcher(l);
        if (m.matches()) { String v = t.substring(0, m.end("a")), x = Ordenes.sinMirarElNo(v + t.substring(m.start("o"), m.end("o"))), y = Ordenes.sinMirarElNo(v + " " + t.substring(m.start("u"))); String si = "\\[\\{\"tipo\":\"(?:volumen|brillo)\",\"nivel\"[^{}]*\\}\\]"; return x == null || y == null || !x.matches(si) || !y.matches(si) ? null : x.substring(0, x.length() - 1) + "," + y.substring(1); }
        m = AJUSTES.matcher(l); if (!m.matches()) return null;
        String a = t.substring(0, m.end("a")).replaceFirst("(?i) tanto$", ""), s = t.substring(m.start("s"), m.end("s")).replaceFirst("(?i)^ tambi[eé]n", ""); List<String> o = new ArrayList<>(), p = new ArrayList<>();
        for (String x : t.substring(m.start("o"), m.end("o")).trim().split(", ")) o.add(x); o.add(t.substring(m.start("u"), m.end("u")));
        for (String x : o) { String q = Ordenes.sinMirarElNo(a + " " + x + s); if (q == null || !q.matches("\\[\\{\"tipo\":\"(?:volumen|brillo|linterna|ajuste)\"[^{}]*\\}\\]")) return null; p.add(q.substring(1, q.length() - 1)); }
        return "[" + String.join(",", p) + "]";
    }

    // ── Un verbo y dos personas ──
    private static final String Q = "que|si|como|cuando|donde|cuanto|cual|por que", DECIR = "(?:dile|digale|decile|avisale|avisele|escribele|escribale|mandale|mandele|enviale|enviele|contestale|contestele|respondele|respondale|preguntale|preguntele|cuentale|cuentele)(?: (?:un )?(?:mensaje|mensajito|whatsapp))?",
        QUIEN = "(?!(?:mi |la |el )?(?:las|los|una|eso|esto|veces|casa|oficina|tienda|calle|finca|escuela|colegio|trabajo|universidad|clase|misa|iglesia|parque|centro|banco|hospital|medico|gimnasio|gym|cine|mercado|farmacia|panaderia|restaurante|aeropuerto|terminal|fiesta|reunion|cita|playa) )(?:mi |la |el )?[a-zñ]+(?: (?!(?:" + Q + ") )[a-zñ]+){0,2}";
    private static final Pattern DOS = Pattern.compile("^(?<f>(?:(?:nexa|oye|oiga|por favor|porfa|parce|bueno|listo)[ ,]+)*)(?<v>" + DECIR + ") (?<a>(?:a|al) " + QUIEN + "?)(?<w> (?:por|en|al) (?:whatsapp business|whatsapp|wasap|guasap|business))? (?<t>(?:" + Q + ") .+?),? (?:y|e)(?: tambien)?(?: (?<v2>" + DECIR + "))? (?<b>(?:a|al) " + QUIEN + "?)(?: (?<v3>" + DECIR + "))? (?<u>(?:" + Q + ") .+)$");
    private static final Pattern JUNTOS = Pattern.compile("^(?:(?:nexa|oye|oiga|por favor|porfa|parce|bueno|listo)[ ,]+)*(?<v>" + DECIR + ") (?<a>(?:a|al) " + QUIEN + "?) y (?:tambien )?(?<b>(?:a|al) " + QUIEN + "?)(?<q>(?: (?:por|en|al) (?:whatsapp business|whatsapp|wasap|guasap|business))? (?:" + Q + ") .+)$");
    /** Lo que se le encarga a la primera persona ya es para otra («que le avise a mamá y a papá que…»): eso no se parte. */
    private static final Pattern ENCARGA = Pattern.compile("(?<![a-zñ])(?:(?:le|les) (?:dig|avis|cuent|pregunt|mand|escrib|recuerd|pid|llev|entreg|de|envi|contest|respond|expli)[a-z]*|(?:decir|avisar|contar|preguntar|mandar|escribir|recordar|pedir|llevar|entregar|enviar)les?|(?:llam|invit|recoj|recog|salud|visit|traig|busqu|ayud)[a-z]*) (?:a|al) .*");
    static String mensajes(String texto) {
        String t = texto.replaceAll("[¿?¡!]", " ").replaceAll("\\s+", " ").trim(), l = Ordenes.llano(t);
        if (l.length() != t.length()) return null; Matcher m = JUNTOS.matcher(l);
        if (m.matches()) {      // «dile a Nati y a mamita que ya voy»: el mismo mensaje a las dos
            String v = t.substring(m.start("v"), m.end("v")).replaceFirst("(?i)^decile", "dile"), q = t.substring(m.start("q")); return dos(Ordenes.sinMirarElNo(v + " " + t.substring(m.start("a"), m.end("a")) + q), Ordenes.sinMirarElNo(v + " " + t.substring(m.start("b"), m.end("b")) + q));
        }
        m = DOS.matcher(l); if (!m.matches() || ENCARGA.matcher(m.group("t")).find()) return null;
        String v = t.substring(m.start("v"), m.end("v")).replaceFirst("(?i)^decile", "dile"), w = m.group("w") == null ? "" : t.substring(m.start("w"), m.end("w")), v2 = m.group("v2") != null ? m.group("v2") : m.group("v3") != null ? m.group("v3") : v;
        String uno = Ordenes.sinMirarElNo(v + " " + t.substring(m.start("a"), m.end("a")) + w + " " + t.substring(m.start("t"), m.end("t")).replaceAll("[ ,.]+$", ""));
        String resto = v2 + " " + t.substring(m.start("b"), m.end("b")) + w + " " + t.substring(m.start("u"), m.end("u")), dos = mensajes(resto); if (dos == null) dos = Ordenes.sinMirarElNo(resto);
        return dos(uno, dos);
    }
    private static String dos(String uno, String dos) {
        if (uno == null || dos == null || !uno.matches("\\[\\{\"tipo\":\"(?:whatsapp|responder)\",\"(?:contacto|de)\":[^{}]*\\}\\]") || !dos.matches("\\[(?:,?\\{\"tipo\":\"(?:whatsapp|responder)\",\"(?:contacto|de)\":[^{}]*\\})+\\]")) return null;
        return uno.substring(0, uno.length() - 1) + "," + dos.substring(1);
    }
}
