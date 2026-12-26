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

    /**
     * «Llama a la ambulancia que no respira», «llama a la policía, espere»: lo que se diga después no le quita la línea a quien la pide.
     * Solo la frena un «mejor no», «no la llame», «cancele» o decir que era para otra persona; y una hora la deja para esa hora.
     */
    private static final Pattern LINEA = Pattern.compile("^(?<a>(?:(?:nexa|oye|oiga|hey|por favor|porfa|rapido|urgente|ya|ay|dios mio)[ ,]+)*(?:llama|llame|llamen|marca|marque|marquele)(?:me|le)? (?:a |al )?(?:la |el |los |una |un )?(?:policia|ambulancia|bomberos|123|112|911))(?<r>(?:,| (?:que|por|ya|rapido|urgente|y|porque|es que|no|ah|ay|esper[ae]|un momento|aqui|de una|pronto|era|es)(?![a-zñ])).*)$"),
        FRENO = Pattern.compile("(?<![a-zñ])(?:mejor (?:ya )?no|no (?:la|lo|los|las|le)? ?(?:llam|marqu)[a-zñ]*|cancel[a-z]*|olvid[a-z]*|falsa alarma|mentiras?|broma|perdon|digo|(?:a|para) (?:las? (?:\\d|una|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez|once|doce))|manana|cuando|si (?!no respira))(?![a-zñ])");
    static String linea(String texto) {
        String l = Ordenes.llano(texto.replaceAll("[¿?¡!.]", " ").replaceAll("\\s*,\\s*", ", ").replaceAll("\\s+", " ").trim()); if (!l.matches(".*(?:policia|ambulancia|bomberos|123|112|911).*")) return null;
        Matcher m = LINEA.matcher(l); if (!m.matches() || FRENO.matcher(m.group("r")).find() || texto.contains("?")) return null;
        String p = Ordenes.sinMirarElNo(m.group("a")); return p != null && p.startsWith("[{\"tipo\":\"emergencia\"") ? p : null;
    }
    /** Los pasos de una frase con más de una orden, o null para que siga como siempre. */
    static String entender(String texto) {
        String p = plan(texto);
        if (p == null) p = alarmas(texto);
        if (p == null) p = ajustes(texto);
        if (p == null) p = mensajes(texto);
        if (p == null) p = recordatorios(texto);
        return p == null ? llamadas(texto) : p;
    }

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

    // ── Lo que el micrófono escribe pegado o con otra letra, y las formas de decir lo mismo ──
    private static final String ANTES = "(?:(?:nexa|oye|oiga|hey|por favor|porfa|parce|bueno|listo|pues|entonces|ah|y)[ ,]+)*";
    private static final Pattern A_OTRO = Pattern.compile("(?<![a-zñ])(?:dile|digale|decile|diles|escribel[ea]s?|escribal[ea]s?|mandal[ea]s?|mandel[ea]s?|enviale|enviele|avisale|avisele|contestale|contestele|respondele|respondale|preguntale|preguntele|cuentale|cuentele|que diga|publi[a-z]+|escrib[ae])(?![a-zñ])");
    private static final Pattern NO_OLVIDE = Pattern.compile("^(?<x>" + ANTES + "(?:que )?)(?:no (?:me )?(?:dejes?|vaya[s]? a dejar|permitas?) (?:que )?(?:(?:se )?me )?olvid(?:ar|e|es)(?:me|se(?:me)?)?(?: de)?|no (?:te |se )?(?:le |te )?(?:olvides?|vaya[s]? a olvidar(?:te|se)?)(?: de)? (?:recordar|acordar|avisar)me(?: de)?)(?= )");
    private static final Pattern DE_VOS = Pattern.compile("^(?<x>" + ANTES + ")(?<v>escribi|respondi)(?=l[eo]s? )");
    private static final Pattern WASAP = Pattern.compile("^(?<x>" + ANTES + ")(?<v>mandal?e|mandel?e|enviale|enviele|escribele|escribale|manda|mande|envia|envie)(?<n>(?: un| otro| el)? (?:whats?app|wasap|guasap|wasa|mensaje (?:de|por) (?:whats?app|wasap|guasap)))(?<a> (?:a|al) [a-zñ ]+?)(?= (?:que|diciendole que|diciendo que|para decirle que|y (?:digale|dile|le dices|le dice|digame|dime) que) )(?<q> (?:diciendole|diciendo|para decirle|y (?:digale|dile|le dices|le dice)))?(?= que )");
    /** «Póngale a Nati que ya voy» es escribirle, no poner música. */
    private static final Pattern PONGALE = Pattern.compile("^(?<x>" + ANTES + ")(?<v>ponle|pongale|ponele)(?= (?:a|al) (?!la |el |los |las |mi (?:musica|celular|telefono)|todo |ese |esa |eso |esto )[a-zñ]+(?: [a-zñ]+){0,2}? que )");
    private static final Pattern UN_WASAP = Pattern.compile("^(?<a>" + ANTES + "(?:mandale|mandele|enviale|enviele|escribele|escribale|manda|mande|envia|envie) (?:a|al) [a-zñ]+(?: (?!que )[a-zñ]+){0,2}?) (?:un|otro|el) (?:whats?app|wasap|guasap|wasa|mensaje (?:de|por) (?:whats?app|wasap|guasap))(?: diciendo(?:le)?)?(?=$| que )");
    private static final Pattern Y_DIGALE = Pattern.compile("^(?<a>" + ANTES + "(?:mandale|mandele|enviale|enviele|escribele|escribale|manda|mande|escriba|escribe)(?:(?: un)? (?:mensaje|mensajito))? (?:a|al) [a-zñ]+(?: [a-zñ]+){0,2}?(?: (?:por|en|al) (?:whats?app business|whats?app|wasap|guasap|business))?)(?<y>,? y (?:digale|dile|le dices|le dice|decile))(?= que )");
    /** La misma frase, escrita como la entienden las reglas de siempre. Lo que se dicta para otra persona no cambia ni una letra. */
    static String comun(String texto) {
        if (texto == null) return null; String t = texto, l = Ordenes.llano(t); if (l.length() != t.length()) return texto;
        boolean aOtro = A_OTRO.matcher(l).find();
        if (!aOtro) {
            if (l.matches(".*\\blarma\\b.*")) { t = cambia(t, "(?<![a-zñ])(?:una? )?l[ae]rma(?![a-zñ])", l.contains("una larma") || l.contains("un larma") ? "una alarma" : "alarma"); t = despertador(t); l = Ordenes.llano(t); }
            if (l.matches(".*\\b(?:temporisador|tempori[sz]ado|temporizado|tenporizador|temporisadora)\\b.*")) t = cambia(t, "(?<![a-zñ])(?:tem|ten)pori[sz]ado(?:ra?)?(?![a-zñ])", "temporizador");
            if (Ordenes.llano(t).contains("temporizador")) t = cambia(cambia(cambia(t, "(?<![a-zñ])dies(?![a-zñ])", "diez"), "(?<![a-zñ])(?:sinco)(?![a-zñ])", "cinco"), "(?<![a-zñ])(?:quinse)(?![a-zñ])", "quince");
            t = cambia(t, "(?<![a-zñ])al? medio dia(?![a-zñ])", "al mediodía");
            t = cambia(t, "^(?:nexa,? |oye,? |por favor,? )*pong(?:a|ale|ame|as) (?=(?:la |tu |su )?(?:burbuja|bolita)(?![a-zñ]))", "pon ");
            l = Ordenes.llano(t);
        }
        if (l.length() != t.length()) return t; Matcher m = DE_VOS.matcher(l);      // «escribile a Nati que ya voy», de vos
        if (m.find()) { t = t.substring(0, m.end("x")) + (m.group("v").startsWith("escrib") ? "escríbe" : "respónde") + t.substring(m.end("v")); l = Ordenes.llano(t); if (l.length() != t.length()) return t; }
        m = NO_OLVIDE.matcher(l);
        if (m.find()) return "recuérdame" + t.substring(m.end());
        m = UN_WASAP.matcher(l); if (m.find()) return t.substring(0, m.end("a")) + " por WhatsApp" + t.substring(m.end());      // «mándele a Nati un wasap que ya voy»
        m = WASAP.matcher(l); if (m.find() && !m.group("a").matches(".* (?:que|y|si) .*")) return t.substring(0, m.end("v")) + t.substring(m.start("a"), m.end("a")) + " por WhatsApp" + t.substring(m.end());
        m = PONGALE.matcher(l); if (m.find()) return t.substring(0, m.end("x")) + "escríbele" + t.substring(m.end("v"));
        m = Y_DIGALE.matcher(l); if (m.find()) return t.substring(0, m.end("a")) + t.substring(m.end());
        return t;
    }
    private static String cambia(String t, String busca, String pon) { String l = Ordenes.llano(t); if (l.length() != t.length()) return t; Matcher m = Pattern.compile(busca).matcher(l); return m.find() ? t.substring(0, m.start()) + pon + t.substring(m.end()) : t; }

    // ── No molestar ──
    private static final String HASTA = "(?<h> hasta (?:(?:las?|el|que|la) .+|manana.*|nuevo aviso|mediodia|medianoche)| (?:por|durante) (?:un rato|(?:una?|dos|tres|cuatro|cinco|\\d+|media) .+|toda? la .+|la noche|hoy)| un rato| en toda la noche| hoy| esta noche)",
        CALLA = "(?:(?:quita|quite|apaga|apague|baja|baje)(?:le|me|lo)? (?:todo )?(?:el )?(?:sonido|volumen)|(?:silencia|silencie|calla|calle)(?:me|lo|le)?|(?:pon|ponga|deja|deje)(?:lo|le|me)? en silencio)(?: (?:el|al|del?|este|mi) ?(?:celular|telefono|cel|aparato|movil|todo))?",
        MOLESTE = "(?:que )?no me (?:molest(?:es?|en)|interrump(?:as?|an)|fastidi(?:es?|en)|jod(?:as?|an)|pase(?:s|n)? llamadas)(?: (?:nadie|mas|con nada|para nada))*";
    private static final Pattern MODO = Pattern.compile("^" + ANTES + "(?:quiero |necesito )?(?:pon|ponga|poner|active|activa|activar|prende|prenda|enciende|encienda|deja|deje|coloca|coloque)(?:me|le|lo|nos)?(?: (?:el|en|a))?(?: (?:celular|telefono|cel) en)?(?: modo)?(?: de)? no molest(?:ar|es?|en)(?: (?:en|al|del?) (?:el |mi )?(?:celular|telefono|cel))?" + HASTA + "?(?:[ ,]+(?:por favor|porfa|gracias|ya|ahora))*$");
    private static final String FIN = "(?:[ ,]+(?:por favor|porfa|gracias))*$";
    private static final Pattern[] NO_MES = { Pattern.compile("^" + ANTES + MOLESTE + HASTA + FIN), Pattern.compile("^" + ANTES + "que no me (?:moleste|interrumpa) nadie" + HASTA + "?" + FIN), Pattern.compile("^" + ANTES + CALLA + HASTA + FIN), Pattern.compile("^" + ANTES + CALLA + ",? (?:y|e) " + MOLESTE + HASTA + "?" + FIN) };
    /** Silencio de verdad y ya: Nexa no sabe todavía encender «No molestar» ni devolver el sonido a una hora, y lo dice. */
    static String silencio(String texto) {
        String t = texto.replaceAll("[¿?¡!]", " ").replaceAll("[.]+\\s*$", "").replaceAll("\\s+", " ").trim(), l = Ordenes.llano(t); if (l.length() != t.length()) return null;
        if (!l.contains("molest") && !l.contains(" hasta ") && !l.contains("interrump") && !l.matches(".*(?:sonido|volumen|silen|call).*(?:rato|por|durante|noche|hoy).*")) return null;
        String h = null; boolean si = false; Matcher m = MODO.matcher(l); if (m.matches()) { si = true; h = m.group("h"); } else for (Pattern p : NO_MES) { m = p.matcher(l); if (m.matches()) { si = true; h = m.group("h"); break; } }
        if (!si) return null;
        String calla = "{\"tipo\":\"volumen\",\"nivel\":\"0\",\"todo\":\"si\"}"; if (h == null) return "[" + calla + (m.pattern() == MODO ? "," + Ordenes.paso("decir", "texto", "Eso es silencio: el modo No molestar de Android todavía no lo sé prender.") : "") + "]";
        int en = l.lastIndexOf(h); String a = h.startsWith(" hasta la") ? " a" + t.substring(en + 6, en + h.length()) : h.matches(" hasta (?:manana.*|el .*)") ? t.substring(en + 6, en + h.length()) : " después";
        return "[" + calla + "," + Ordenes.paso("decir", "texto", "El sonido lo devuelves tú" + a + ": todavía no sé hacerlo sola.") + "]";
    }

    // ── Su plan ──
    private static final Pattern PLAN = Pattern.compile("^" + ANTES + "(?:(?:quiero|necesito|quisiera|como|puedo|me ayudas? a) )?(?:cancel(?:a|e|ar|o|es)|quit(?:a|e|ar|o)|anul(?:a|e|ar|o)|dar de baja|da de baja|de de baja)(?:me)? (?:(?:mi|el) plan (?:premium|avanzado|de nexa|de lurveta)|mi plan|(?:mi|la) suscripcion(?: (?:a|de|en) (?:nexa|lurveta|premium))?|mi (?:premium|avanzado))(?:[ ,]+(?:por favor|porfa|gracias|ya))*$");
    static String plan(String texto) { return PLAN.matcher(Ordenes.llano(texto.replaceAll("[¿?¡!.]", " ").replaceAll("\\s+", " ").trim())).matches() ? "[" + Ordenes.paso("planes", "cual", "mio") + "]" : null; }

    // ── Dos alarmas ──
    private static final String LAS = "(?:a|para|pa) las? [a-z0-9:]+(?: y (?!(?:a|para|pa|otra|una) )[a-z0-9]+(?: y [a-z0-9]+)?| menos [a-z]+| en punto)?(?: ?[ap] ?m)?", PARTE = "(?: (?:de|en|por) la (?:manana|tarde|noche|madrugada)| del mediodia)";
    private static final Pattern ALARMAS = Pattern.compile("^" + ANTES + "(?:(?:" + PONER + ") (?:(?:dos|tres|cuatro|varias|unas|las) alarmas|una alarma|alarmas?)|(?:despiert[ae]|despertar|levant[ae]|quiero que me despiertes?)(?:me)?)(?<d> manana| hoy)? (?<r>" + LAS + PARTE + "?(?:(?:, | y |, y )(?:(?:la )?otra |una )?" + LAS + PARTE + "?)+)(?<f> manana| hoy)?(?:[ ,]+(?:por favor|porfa|gracias))*$");
    static String alarmas(String texto) {
        String l = Ordenes.llano(texto.replaceAll("[¿?¡!]", " ").replaceAll("[.]+\\s*$", "").replaceAll("\\s*,\\s*", ", ").replaceAll("\\s+", " ").trim()); if (!l.contains("alarma") && !l.contains("despier") && !l.contains("levant")) return null;
        Matcher m = ALARMAS.matcher(l); if (!m.matches()) return null; String d = m.group("d") != null ? m.group("d") : m.group("f") != null ? m.group("f") : "";
        String[] x = m.group("r").split("(?:, | y |, y )(?:(?:la )?otra |una )?(?=(?:a|para|pa) las? )"); List<String> o = new ArrayList<>(); String parte = "";
        for (int i = x.length - 1; i >= 0; i--) { Matcher k = Pattern.compile("^(?<h>" + LAS + ")(?<p>" + PARTE + ")?$").matcher(x[i]); if (!k.matches()) return null; if (k.group("p") != null) parte = k.group("p"); String q = Ordenes.sinMirarElNo("pon una alarma" + d + " " + k.group("h") + parte); if (q == null || !q.matches("\\[\\{\"tipo\":\"alarma\"[^{}]*\\}\\]")) return null; o.add(0, q.substring(1, q.length() - 1)); }
        return o.size() < 2 ? null : "[" + String.join(",", o) + "]";
    }

    // ── Dos recordatorios, o un recordatorio y otra orden ──
    private static final Pattern RECUERDA = Pattern.compile("^(?<v>" + ANTES + "(?:recuerda ?me|recuerde ?me|recordame|acuerda ?me|acuerde ?me|acordame|me (?:lo )?(?:recuerdas?|recuerdes?|acuerdas?)|quiero que me (?:recuerdes?|acuerdes?)|que no se me olvide|no me dejes olvidar|(?:pon|ponga|crea|cree|hazme|hagame|programa|programe)(?:me)?(?: un| dos| unos| otro)? recordatorios?(?: (?:de|para))?))(?= )");
    private static final Pattern RELOJ_DICHO = Pattern.compile("(?<![a-zñ])(?<!(?:antes|despues) de |desde |hasta |entre )(?:a las? (?!(?:\\w+ )?(?:casa|tienda|oficina|finca|calle|universidad|clase|misa))(?:\\d|una(?![a-zñ])|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez|once|doce)|al mediodia|al medio dia|a medianoche)");
    private static final String INFINITIVO = "(?:[a-zñ]+(?:ar|er|ir)(?:me|le|les|lo|la|los|las|se|nos|selo|sela)?)", SUELTAS = "(?:recordatorio|alarma|temporizador|volumen|brillo|linterna|ajuste|media)";
    private static final Pattern OTRA_ORDEN = Pattern.compile("^(?:(?:me |le )?(?:pon|ponga|sube|suba|baja|baje|prende|prenda|enciende|encienda|apaga|apague|activa|active|desactiva|desactive|quita|quite|silencia|silencie|recuerda|recuerde|despierta|despierte|acuerda|acuerde|avisa|avise|llama|llame|marca|marque|dile|digale|escribe|escriba|manda|mande|envia|envie|abre|abra|publica|publique|borra|borre|programa|programe)(?:me|le|lo|la|los|las|les)?)(?= |$).*");
    private static String uno(String q) { return q == null || !q.matches("(?s)\\[\\{\"tipo\":\"recordatorio\"[^{}]*\\}\\]") ? null : q.substring(1, q.length() - 1); }
    private static String dato(String p, String k) { Matcher m = Pattern.compile("\"" + k + "\":\"?([^\",}]*)").matcher(p); return m.find() ? m.group(1) : null; }
    static String recordatorios(String texto) {
        String t = texto.replaceAll("[¿?¡!]", " ").replaceAll("[.]+\\s*$", "").replaceAll("\\s*,\\s*", ", ").replaceAll("\\s+", " ").trim(), l = Ordenes.llano(t); if (l.length() != t.length() || !l.contains(" y ") && !l.contains(", ")) return null;
        Matcher v = RECUERDA.matcher(l); boolean rec = v.find(); if (!rec && !l.matches(".*(?:alarma|temporizador|recuerd|acuerd|recordame|despiert).*")) return null;
        Matcher y = Pattern.compile(",? y |, ").matcher(l);
        while (y.find()) {
            String a = t.substring(0, y.start()), b = t.substring(y.end()), lb = Ordenes.llano(b), la = Ordenes.llano(a); if (lb.isEmpty()) continue;
            // «…y baja el volumen»: es otra orden, y no parte de lo que hay que recordar
            if (OTRA_ORDEN.matcher(lb).matches()) {
                String p = Ordenes.sinMirarElNo(a), q = Ordenes.entender(b); if (p == null || q == null || vacio(p) || vacio(q) || !p.matches("(?s)\\[(?:,?\\{\"tipo\":\"" + SUELTAS + "\"[^{}]*\\})+\\]") || !(p + q).matches("(?s).*\"tipo\":\"(?:recordatorio|alarma|temporizador)\".*")) continue;
                if (p.contains("\"recordatorio\"") && dato(p, "hora") == null && dato(p, "segundos") == null && q.matches("(?s)\\[(?:,?\\{\"tipo\":\"" + SUELTAS + "\"[^{}]*\\})+\\]")) return q.substring(0, q.length() - 1) + "," + p.substring(1);      // lo que pregunta la hora va de último
                if (q.matches("(?s)\\[(?:,?\\{\"tipo\":\"" + SUELTAS + "\"[^{}]*\\})+\\]")) return p.substring(0, p.length() - 1) + "," + q.substring(1);
                // Enviar, llamar o publicar: primero se confirma que no era parte del recordatorio
                if (p.contains("\"recordatorio\"") && q.matches("(?s).*\"tipo\":\"(?:whatsapp|responder|llamar|publicar|borrar\\w*|programar)\".*")) return p.substring(0, p.length() - 1) + "," + Ordenes.paso("decir", "texto", "Lo otro no lo hice, por si era parte del recordatorio. Si lo quieres ya, dímelo solo.") + "]";
                continue;
            }
            if (!rec || y.start() < v.end()) continue; Matcher ra = RELOJ_DICHO.matcher(la), rb = RELOJ_DICHO.matcher(lb); if (!ra.find() || !rb.find()) continue;
            boolean corto = lb.replaceFirst("^(?:tambien |otra vez |luego |despues )*", "").matches("(?:a las? [a-z0-9:]+(?: y [a-z0-9]+)?|al mediodia)" + PARTE + "?"), primero = rb.start() == 0;
            String que = lb.replaceFirst("^(?:tambien |que |luego |despues )+", "");
            if (!corto && !primero && !que.matches(INFINITIVO + " .*") && !(que.matches("(?:el|la|lo|los|las|mi|una?) .*") && !la.substring(v.end()).matches(" que .*"))) continue;
            String verbo = t.substring(v.start("v"), v.end("v")).replaceFirst("(?i)recordatorios$", "recordatorio").replaceFirst("(?i) (?:dos|unos) (?=recordatorio)", " un ");
            String p = uno(Ordenes.sinMirarElNo(verbo + a.substring(v.end()))), q = uno(Ordenes.sinMirarElNo("recuérdame " + b.replaceFirst("(?i)^(?:tambi[eé]n |luego |despu[eé]s )+", ""))); if (p == null) continue;
            String resto = q == null || dato(q, "hora") == null ? recordatorios("recuérdame " + b) : null; if (q == null && resto == null) continue;
            if (resto == null) resto = recordatorios("recuérdame " + b); if (resto != null) return "[" + p + "," + resto.substring(1);
            if (dato(p, "hora") == null || dato(q, "hora") == null) continue;
            // «A las 3 y a las 5 tomar agua»: es lo mismo a dos horas
            String tp = texto(p), tq = texto(q); if (tp.isEmpty() && tq.isEmpty()) continue; if (tp.isEmpty()) p = conTexto(p, tq); if (tq.isEmpty()) q = conTexto(q, tp);
            if (dato(q, "dia") == null && dato(p, "dia") != null) q = q.substring(0, q.length() - 1) + ",\"dia\":\"" + dato(p, "dia") + "\"}";
            boolean dp = dato(p, "duda") != null, dq = dato(q, "duda") != null; int hp = Integer.parseInt(dato(p, "hora")) * 60 + min(p), hq = Integer.parseInt(dato(q, "hora")) * 60 + min(q);
            if (dq && !dp) q = hora(q, hq % 720 + (hq % 720 > hp ? 0 : 720)); else if (dp && !dq) p = hora(p, hp % 720 + 720 < hq ? hp % 720 + 720 : hp % 720);
            else if (dp && hp % 720 / 60 >= 1 && hp % 720 / 60 <= 6 && hq % 720 / 60 >= 1 && hq % 720 / 60 <= 6) { /* las dos son de la tarde: Recordatorios.sinDuda lo sabe */ }
            else if (dp) return "[" + Ordenes.paso("decir", "texto", "Son dos recordatorios y no sé si son de la mañana o de la tarde. Dímelos otra vez con eso.") + "]";
            return "[" + p + "," + q + "]";
        }
        return null;
    }
    private static boolean vacio(String p) { return p.contains("\"recordatorio\"") && texto(p).trim().isEmpty(); }
    private static int min(String p) { String m = dato(p, "minuto"); return m == null ? 0 : Integer.parseInt(m); }
    private static String hora(String p, int m) { m = Math.min(m, 1439); return p.replaceFirst("\"hora\":\\d+", "\"hora\":" + m / 60).replaceFirst(",\"duda\":(?:true|\"[^\"]*\")", ""); }
    private static final Pattern TEXTO = Pattern.compile("\"texto\":\"((?:[^\"\\\\]|\\\\.)*)\"");
    private static String texto(String p) { Matcher m = TEXTO.matcher(p); return m.find() ? m.group(1) : ""; }
    private static String conTexto(String p, String t) { return p.contains("\"texto\":") ? TEXTO.matcher(p).replaceFirst(Matcher.quoteReplacement("\"texto\":\"" + t + "\"")) : p.substring(0, p.length() - 1) + ",\"texto\":\"" + t + "\"}"; }
    /** «La cita del martes» quedaba en «la cita del»: el día se fue a la fecha y dejó el enlace colgando. */
    static String sinCola(String p, String texto) {
        if (p != null && Ordenes.llano(texto).contains(" que asi ") && p.contains(" que\",\"texto\":\"")) p = p.replaceAll("(\"contacto\":\"[^\"]+?) que\",\"texto\":\"([^\"]*)\",\"literal\":\"si\"", "$1\",\"texto\":\"así $2\"");      // «dile a Nati que así está bien»
        return p == null || !p.contains("\"tipo\":\"recordatorio\"") ? p : p.replaceAll("(\"tipo\":\"recordatorio\",\"texto\":\"[^\"]*?[^\" ]) (?:del?|el|la|para|para el|para la|por|al?|en|en la)\"", "$1\""); }

    // ── «Llama a mamita y a papá» ──
    private static final Pattern LLAMADAS = Pattern.compile("^" + ANTES + "(?:llama|llame|marca|marque)(?:me|le)? (?<a>(?:a|al) [a-zñ]+(?: [a-zñ]+){0,2}?),? y (?:tambien |despues |luego )?(?:llama |llame )?(?<b>(?:a|al) [a-zñ]+(?: [a-zñ]+){0,2}?)(?:[ ,]+(?:por favor|porfa|gracias))*$");
    /** «Llame a mamita y dígale que ya voy», «…y si no contesta a Nati», «…que no me contesta el chat»: a quién se llama es solo la persona. */
    private static final Pattern LLAMA_Y = Pattern.compile("^" + ANTES + "(?:llama|llame|marca|marque)(?:me|le)? (?<a>(?:a|al) (?:mi |la |el )?[a-zñ]+(?: (?!que |y )[a-zñ]+){0,2}?)(?:(?<r>,? y (?:digale|dile|avisale|avisele|preguntale|preguntele|cuentale|cuentele)(?= ).*)|(?<s>,? y si no (?:contesta|responde)[a-z ,]*)|(?<q> que (?:no me|ya no|me (?:llamo|escribio|timbro)|esta|es) .*))$");
    private static String llamaY(String t, String l) {
        Matcher m = LLAMA_Y.matcher(l); if (!m.matches()) return null; String p = Ordenes.sinMirarElNo("llama " + t.substring(m.start("a"), m.end("a"))); if (p == null || !p.startsWith("[{\"tipo\":\"llamar\"")) return null;
        String d = m.group("r") != null ? "Yo llamo; el recado se lo das tú." : m.group("s") != null ? "Llamo primero. Si no contesta, dime a quién más." : null;
        return d == null ? p : "[" + Ordenes.paso("decir", "texto", d) + "," + p.substring(1);
    }
    static String llamadas(String texto) {
        String t = texto.replaceAll("[¿?¡!.]", " ").replaceAll("\\s+", " ").trim(), l = Ordenes.llano(t); if (l.length() != t.length()) return null; Matcher m = LLAMADAS.matcher(l); if (!m.matches()) return llamaY(t, l);
        String a = t.substring(m.start("a"), m.end("a")), b = t.substring(m.start("b"), m.end("b")); return "[" + Ordenes.paso("decir", "texto", "Hago una llamada a la vez. ¿Llamo primero " + a + " o " + b + "? Dímelo así: «llama " + a + "».") + "]";
    }

    // ── Un verbo y dos cosas ──
    private static final String COSA = "(?:(?:el|la|los|al|a la|del|de) )?(?:volumen|sonido|brillo|wifi|wi fi|bluetooth|linterna|musica|pantalla)", CORTES = "(?:(?:nexa|oye|oiga|por favor|porfa|parce|bueno|ya|listo)[ ,]+)*(?:(?:me |nos )?(?:puedes|puede|podrias|podria|podes) |(?:quiero|necesito|quisiera) que (?:me )?|me |nos )?";
    private static final Pattern AJUSTES = Pattern.compile("^(?<a>" + CORTES + "(?:sub|baj|aument|incrementa|incremente|reduc|reduzc|disminuy|pon|pong|dej|apag|prend|encend|enciend|activ|desactiv|quit|conect|desconect)[a-z]{0,8}(?: un poco| un poquito| mas| tanto)?)(?<o> " + COSA + "(?:, " + COSA + ")*),? (?:y|e|mas|como)(?: tambien)?(?: a)? (?<u>" + COSA + ")(?<s>(?: tambien)?(?: (?:al?|en|hasta|por|un poco|un poquito|bastante|del todo|ya|que|porque) ?.*)?)$");
    /** «Baja el volumen al 20 y el brillo al 50»: cada cosa con lo suyo. */
    private static final Pattern CADA = Pattern.compile("^(?<a>" + CORTES + "(?:sub|baj|pon|pong|dej)[a-z]{0,8}|)(?<o> ?" + COSA + " (?:al?|en|hasta) [a-z0-9%]+(?: por ciento)?)(?:,? y(?: tambien)?|,) (?<u>" + COSA + " (?:al?|en|hasta) [a-z0-9%]+(?: por ciento)?)$");
    static String ajustes(String texto) {
        String t = texto.replaceAll("[¿?¡!]", " ").replaceAll("[.]+\\s*$", "").replaceAll("\\s*,\\s*", ", ").replaceAll("\\s+", " ").trim(), l = Ordenes.llano(t);
        if (l.length() != t.length()) return null; Matcher m = CADA.matcher(l);
        if (m.matches()) { String v = t.substring(0, m.end("a")), x = Ordenes.sinMirarElNo(v + t.substring(m.start("o"), m.end("o"))), y = Ordenes.sinMirarElNo(v + " " + t.substring(m.start("u"))); String si = "\\[\\{\"tipo\":\"(?:volumen|brillo)\",\"nivel\"[^{}]*\\}\\]"; return x == null || y == null || !x.matches(si) || !y.matches(si) ? null : x.substring(0, x.length() - 1) + "," + y.substring(1); }
        m = AJUSTES.matcher(l); if (!m.matches()) return null;
        String a = t.substring(0, m.end("a")).replaceFirst("(?i) tanto$", ""), s = t.substring(m.start("s"), m.end("s")).replaceFirst("(?i)^ tambi[eé]n", ""); String cola = null; List<String> o = new ArrayList<>(), p = new ArrayList<>();
        for (String x : t.substring(m.start("o"), m.end("o")).trim().split(", ")) o.add(x); o.add(t.substring(m.start("u"), m.end("u")));
        for (String x : o) { String q = Ordenes.sinMirarElNo(a + " " + x + s); if (q == null || !q.matches("\\[\\{\"tipo\":\"(?:volumen|brillo|linterna|ajuste|media|bloquear)\"[^{}]*\\}\\]")) return null; q = q.substring(1, q.length() - 1); if (cola == null && q.contains("bloquear")) cola = q; else p.add(q); }
        if (cola != null) p.add(cola);      // bloquear va de último: lo demás se hace con la pantalla prendida
        return "[" + String.join(",", p) + "]";
    }

    // ── Un verbo y dos personas ──
    private static final String Q = "que|si|como|cuando|donde|cuanto|cual|por que", DECIR = "(?:dile|digale|decile|avisale|avisele|escribele|escribale|mandale|mandele|enviale|enviele|contestale|contestele|respondele|respondale|preguntale|preguntele|cuentale|cuentele)(?: (?:un )?(?:mensaje|mensajito|whatsapp))?",
        QUIEN = "(?!(?:mi |la |el )?(?:las|los|una|eso|esto|veces|casa|oficina|tienda|calle|finca|escuela|colegio|trabajo|universidad|clase|misa|iglesia|parque|centro|banco|hospital|medico|gimnasio|gym|cine|mercado|farmacia|panaderia|restaurante|aeropuerto|terminal|fiesta|reunion|cita|playa) )(?:mi |la |el )?[a-zñ]+(?: (?!(?:" + Q + ") )[a-zñ]+){0,2}";
    private static final Pattern DOS = Pattern.compile("^(?<f>(?:(?:nexa|oye|oiga|por favor|porfa|parce|bueno|listo)[ ,]+)*)(?<v>" + DECIR + ") (?<a>(?:a|al) " + QUIEN + "?)(?<w> (?:por|en|al) (?:whatsapp business|whatsapp|wasap|guasap|business))? (?<t>(?:" + Q + ") .+?),? (?:y|e)(?: tambien)?(?: (?<v2>" + DECIR + "))? (?<b>(?:a|al) " + QUIEN + "?)(?: (?<v3>" + DECIR + "))? (?<u>(?:" + Q + ") .+)$");
    private static final Pattern JUNTOS = Pattern.compile("^(?:(?:nexa|oye|oiga|por favor|porfa|parce|bueno|listo)[ ,]+)*(?<v>" + DECIR + ") (?<a>(?:a|al) " + QUIEN + "?) y (?:tambien )?(?<b>(?:a|al) " + QUIEN + "?)(?<q>(?: (?:por|en|al) (?:whatsapp business|whatsapp|wasap|guasap|business))? (?:" + Q + ") .+)$");
    /** «…y a mamita recuérdale la cita»: es para otra persona, y no cabe dentro del mensaje de la primera. */
    private static final Pattern OTRO_ENCARGO = Pattern.compile("^" + ANTES + DECIR + " (?:a|al) " + QUIEN + "? (?:" + Q + ") .+?,? (?:y|e) (?:tambien )?(?:a|al) " + QUIEN + "? (?:" + DECIR + "|recuerdale|recuerdele|pidele|pidale|mandale|mandele)(?= |$).*");
    /** Lo que se le encarga a la primera persona ya es para otra («que le avise a mamá y a papá que…»): eso no se parte. */
    private static final Pattern ENCARGA = Pattern.compile("(?<![a-zñ])(?:(?:le|les) (?:dig|avis|cuent|pregunt|mand|escrib|recuerd|pid|llev|entreg|de|envi|contest|respond|expli)[a-z]*|(?:decir|avisar|contar|preguntar|mandar|escribir|recordar|pedir|llevar|entregar|enviar)les?|(?:llam|invit|recoj|recog|salud|visit|traig|busqu|ayud)[a-z]*) (?:a|al) .*");
    static String mensajes(String texto) {
        String t = texto.replaceAll("[¿?¡!]", " ").replaceAll("\\s+", " ").trim(), l = Ordenes.llano(t);
        if (l.length() != t.length()) return null; Matcher m = JUNTOS.matcher(l);
        if (m.matches()) {      // «dile a Nati y a mamita que ya voy»: el mismo mensaje a las dos
            String v = t.substring(m.start("v"), m.end("v")).replaceFirst("(?i)^decile", "dile"), q = t.substring(m.start("q")); return dos(Ordenes.sinMirarElNo(v + " " + t.substring(m.start("a"), m.end("a")) + q), Ordenes.sinMirarElNo(v + " " + t.substring(m.start("b"), m.end("b")) + q));
        }
        if (OTRO_ENCARGO.matcher(l).matches() && !ENCARGA.matcher(l.replaceFirst("^" + ANTES + DECIR + " ", "").replaceFirst(" (?:y|e) (?:tambien )?(?:a|al) .*", "")).find()) { String d = DOS.matcher(l).matches() ? null : ""; if (d != null) return "[" + Ordenes.paso("decir", "texto", "No mandé nada: me pediste dos cosas y solo entendí la primera. Dímelas una por una.") + "]"; }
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
