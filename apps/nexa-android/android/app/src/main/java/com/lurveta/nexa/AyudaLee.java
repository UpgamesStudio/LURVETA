package com.lurveta.nexa;

import static com.lurveta.nexa.AyudaPatrones.*;

import java.util.ArrayList;
import java.util.List;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * 0.7: qué contestó la persona a una pregunta de la respuesta de ayuda. Lo mismo del servidor (modulos/nexus/ayudaRespuestas.js),
 * sin IA y sin guardar nada: se quitan las muletillas y se mira qué queda (un sí, un no, un número, la línea o una persona).
 * Solo un «no» claro cierra: lo que no se entiende es «duda» y nunca se toma como un no.
 * Los ejemplos con lo que se espera son los mismos allá y aquí: pruebas/apoyo/ayuda-respuestas.txt.
 */
final class AyudaLee {
    private static final Pattern NEXA = Pattern.compile("^(?:(?:oye|hola|hey|ok) )?nexa(?: |$)");
    /** Lo que contestó, como lo mira la regla: limpio igual que en Apoyo, pero seguido, sin separar las oraciones. */
    static String norma(String s) { return NEXA.matcher(Apoyo.norma(s).replace('|', ' ').replaceAll(" +", " ").trim()).replaceFirst("").trim(); }

    private AyudaLee() {}

    /** tipo: si, no, nose, linea, persona, falla o duda. `quien`: a quién («» si no dijo a quién). `n`: qué número pidió. */
    static final class R { final String tipo, quien, n; R(String tipo, String quien, String n) { this.tipo = tipo; this.quien = quien; this.n = n; } }
    private static R r(String tipo) { return new R(tipo, null, null); }

    private static boolean es(Pattern p, String m) { return p.matcher(m).find(); }
    private static Pattern p(String s) { return Pattern.compile(s); }
    private static final Pattern SII = p("\\bs+i+\\b"), NOO = p("\\bn+o+\\b"), UN_SI = p("\\b(?:sicito|sisito|sip|sep|sisas|simon)\\b"), UN_NO = p("\\b(?:nop|nou|nel|nanay)\\b"),
        ICO = p("\\b(moment|ahorit|mism|rat)(?:ic|it)([oa])\\b"), REPITE = p("\\b(\\w+)(?: \\1\\b)+");

    /** Normaliza y quita lo que no cambia la respuesta: letras repetidas («siii»), palabras repetidas («sí sí»), diminutivos del sí. */
    static String llano(String t) {
        String m = UN_NO.matcher(UN_SI.matcher(NOO.matcher(SII.matcher(norma(t)).replaceAll("si")).replaceAll("no")).replaceAll("si")).replaceAll("no");
        for (int i = 0; i < CIFRAS.length; i++) m = CIFRAS[i].matcher(m).replaceAll(CIFRA[i]);
        Matcher x = ICO.matcher(m); StringBuffer b = new StringBuffer();
        while (x.find()) x.appendReplacement(b, x.group(1).equals("ahorit") ? "ahorita" : x.group(1) + x.group(2));
        x.appendTail(b);
        return REPITE.matcher(b).replaceAll("$1");
    }
    private static final Pattern NO_MEJOR = Pattern.compile("(\\S\\s+no)\\s+(?=(?:no\\s+)?(?:mejor|m[aá]s\\s+bien|bueno|esper[ae]|pong[ao]|pon|marque|marca|llam[ea])\\b)", Pattern.CASE_INSENSITIVE | Pattern.UNICODE_CASE),
        MEJOR_A = Pattern.compile("\\s(?=(?:bueno\\s+)?(?:mejor|m[aá]s\\s+bien)\\s+(?:a|al|con|la|el|mi|s[ií])\\s)", Pattern.CASE_INSENSITIVE | Pattern.UNICODE_CASE);
    /** Lo dicho, por trozos: donde hay signos y donde se corrige sin ellos («a mi papá no, mejor a mi abuela» aunque venga sin coma). */
    private static List<String> trozos(String t) {
        String s = MEJOR_A.matcher(NO_MEJOR.matcher(java.text.Normalizer.normalize(t == null ? "" : t, java.text.Normalizer.Form.NFC)).replaceAll("$1, ")).replaceAll(", ");
        String[] l = s.split("[,.;:!¡?¿\\n…]+", -1); List<String> o = new ArrayList<>();
        for (int i = 0; i < l.length && i < 25; i++) o.add(l[i]);
        return o;
    }
    private static String pelar(String m) { String a; do { a = m; m = DELANTE.matcher(m).replaceFirst(""); } while (!a.equals(m)); return m; }
    private static String podar(String m) { String a; do { a = m; m = DETRAS.matcher(m).replaceFirst(""); } while (!a.equals(m)); return m; }

    // ── Una persona ──
    private static final class W { final String suya, m; final boolean mayus; W(String suya, String m, boolean mayus) { this.suya = suya; this.m = m; this.mayus = mayus; } }
    private static final Pattern MAYUS = p("^\\p{Lu}\\p{Ll}"), RARO = p("[^\\p{L}\\p{N}\\s]");
    /** Las palabras tal como las dijo, a la par de las normalizadas: el nombre sale con sus tildes. */
    private static List<W> palabras(String dicho) {
        List<W> o = new ArrayList<>(); String[] l = dicho.split("\\s+");
        for (int i = 0; i < l.length; i++) {
            String m = norma(l[i]); if (m.isEmpty() && l[i].equalsIgnoreCase("nexa")) m = "nexa";
            if (!m.isEmpty() && !m.contains(" ")) o.add(new W(l[i], m, i > 0 && es(MAYUS, l[i])));
        }
        return o;
    }
    private static String m(List<W> w, int i) { return i >= 0 && i < w.size() ? w.get(i).m : ""; }
    private static String une(List<W> w, int a, int b) { StringBuilder s = new StringBuilder(); for (int i = Math.max(0, a); i < Math.min(b, w.size()); i++) s.append(s.length() > 0 ? " " : "").append(w.get(i).m); return s.toString(); }
    private static boolean nombrado(W x) { return x != null && (es(FAMILIA, x.m) || NOMBRES.contains(x.m) || x.mayus); }
    private static final Pattern ALGUIEN = p("^(?:alguien|cualquiera)$"), UN = p("^(?:un|una|algun|alguna|mis)$"), AMIG = p("^amig"), EL_LA = p("^(?:el|la)$"), NO_NI = p("^(?:no|ni)$");
    /** A quién nombra desde la palabra `i`: las palabras del nombre, "" si es vago («una amiga») o null. */
    private static String nombre(List<W> w, int i, boolean soloSeguro) {
        List<W> j = new ArrayList<>(); int k = i; boolean seguro = false; int n = w.size();
        if (k >= n) return null;
        String todo = une(w, k, n);
        if (es(VAGO, todo) || es(ALGUIEN, m(w, k)) || es(UN, m(w, k)) && k + 1 < n && es(VAGO, m(w, k) + " " + m(w, k + 1))) return "";
        if (es(NO_ES_NADIE, todo) || es(URGENCIAS, une(w, k, k + 2)) || COSAS_MIAS.contains(m(w, k + 1)) && m(w, k).equals("mi")) return null;
        if (es(DET, m(w, k)) && k + 1 < n) j.add(w.get(k++));
        if (m(w, k).equals("mejor") && es(AMIG, m(w, k + 1))) { j.add(w.get(k++)); j.add(w.get(k++)); seguro = true; }
        while (es(TITULO, m(w, k)) && k + 1 < n && !NO_SIGUE.contains(m(w, k + 1))) { j.add(w.get(k++)); seguro = true; }
        for (; k < n && j.size() < 5; k++) {
            W x = w.get(k);
            // «mi primo el Mono», «mi hija la mayor»
            if (seguro && es(EL_LA, x.m) && k + 1 < n && !NO_SIGUE.contains(m(w, k + 1)) && (k + 2 >= n || NO_SIGUE.contains(m(w, k + 2)))) { j.add(x); j.add(w.get(++k)); k++; break; }
            if (NO_SIGUE.contains(x.m)) break;
            if (nombrado(x)) { j.add(x); seguro = true; continue; }
            // Una palabra que no se conoce: vale si es la única que falta y ahí termina lo dicho («a Yurany», «Ana María Gómez»)
            if (k + 1 < n && !NO_SIGUE.contains(m(w, k + 1)) || x.m.matches(".*\\d.*")) break;
            j.add(x); k++; break;
        }
        if (es(NO_NI, m(w, k)) && k + 1 < n) return null;      // «a mi mamá no le…», «a mi hermana ni loca»
        if (j.isEmpty() || j.size() == 1 && es(DET, j.get(0).m) || soloSeguro && !seguro && !(j.get(0).m.equals("mi") && j.size() > 1)) return null;
        StringBuilder s = new StringBuilder(); for (W x : j) s.append(s.length() > 0 ? " " : "").append(x.suya);
        return s.length() > 60 ? s.substring(0, 60) : s.toString();
    }
    private static final Pattern A_AL = p("^(?:a|al|con)$"), PIDE_YA = p("^(?:llam|marc|marqu|busc|avis|dil|timbr)"), NO_PIDE = p("^(?:miedo|pena|verguenza|puedo|hable|llame|hablar|voy|gusta|soy|estoy|vivo|peleo?|pelee)$"),
        SOLO_ESO = p("^(?:(?:si|no|mejor|dale|bueno|listo|ok|claro|mas|bien|solo|sino|tambien|tal|vez|creo|y|pero|primero|hagale|x) ?)+$"),
        ANTES = p("^(?:si|no|mejor|dale|bueno|listo|ok|claro|que|venga|llama|llame|llamame|busca|prefiero|solo|mas|bien|pero|y|tambien|es|seria|creo)$");
    /** «mejor a mi mamá, por favor» → «mi mamá»; "" si no dijo a quién («a una amiga»); null si no nombra a nadie. */
    static String persona(String dicho, boolean pregunto) {
        if (es(PASADO, dicho)) return null;
        String sale = null; List<String> partes = trozos(dicho);
        boolean nose = false; if (pregunto) for (String x : partes) nose |= es(NO_SE, pelar(norma(x)));
        for (String parte : partes) {
            List<W> w = palabras(RARO.matcher(parte).replaceAll(" ").trim()); int n = w.size();
            if (n == 0 || n < 7 && m(w, n - 1).equals("no") && n > 1) continue;      // «a mi mamá no»
            boolean hubo = false;
            for (int i = 0; i < Math.min(n, 120); i++) {
                if (!es(A_AL, m(w, i)) || i + 1 >= n) continue;
                // De ahí hacia atrás: el verbo de pedir, sin un «no» ni un «me da miedo» que lo frene
                int v = i - 1; while (v >= 0 && !es(VERBO, m(w, v)) && es(ENLACE, m(w, v))) v--;
                if (v >= 0 && es(VERBO, m(w, v))) {
                    int f = v - 1; while (f >= 0 && es(ENLACE, m(w, f))) f--;
                    if (f >= 0 && es(FRENO, m(w, f)) && !(m(w, f).equals("si") || m(w, f).equals("no") && f == v - 1 && !es(ENLACE, m(w, v)) && es(PIDE_YA, m(w, v)))) continue;
                } else if (i > 0 && es(NO_PIDE, m(w, i - 1))) continue;
                else if (i > 0 && !es(SOLO_ESO, pelar(une(w, 0, i) + " x"))) continue;
                String q = nombre(w, i + 1, false); hubo |= q != null; sale = guarda(sale, q);
            }
            if (hubo) continue;
            // Sin «a»: «mi hermana», «mejor Camila», «llama Camila»
            int k = Math.max(0, Math.min(n - pelar(une(w, 0, n) + " x").split(" ", -1).length + 1, n - 1));
            while (k < n - 1 && es(ANTES, m(w, k)) && !(m(w, k).equals("mejor") && es(AMIG, m(w, k + 1)))) k++;
            // «Simón», «clarín»: aquí son un sí; solo son un nombre con «a» o si se preguntó a quién
            if (!pregunto && n <= 3 && es(SI_DE_CALLE, m(w, k))) continue;
            List<W> resto = new ArrayList<>(w.subList(k, n)); while (resto.size() > 1 && es(DETRAS, " " + m(resto, resto.size() - 1))) resto.remove(resto.size() - 1);
            if (!resto.isEmpty() && resto.size() <= 4) {
                String q = nombre(resto, 0, true); int quedan = 0; for (W x : resto) if (!NO_SIGUE.contains(x.m)) quedan++;
                if (q != null && (q.isEmpty() || q.split(" ").length >= quedan)) { sale = guarda(sale, q); continue; }
            }
            if (pregunto && k == 0 && !nose && !resto.isEmpty() && resto.size() <= 3 && !es(NO_NOMBRE, m(resto, 0))) {
                String t = une(resto, 0, resto.size());
                if (!es(SI, t) && !es(NO, t) && !es(PIDE, t) && !es(AYUDA, t) && !es(LINEA, t) && !es(NO_ES_NADIE, t)) sale = guarda(sale, nombre(resto, 0, false));
            }
        }
        return sale;
    }
    private static String guarda(String sale, String q) { return q != null && (!q.isEmpty() || sale == null) ? q : sale; }

    // ── Un recado u otra orden: «dile a Camila que ya voy» nombra a Camila y no pide llamarla ──
    private static final String LE = "(?:dil|dig[ae]l|decil|escrib[ae]l|escribil|mand[ae]l|envi[ae]l|reenvi[ae]l|avis[ae]l|cuent[ae]l|contal|coment[ae]l|respond[ae]l|contest[ae]l|pregunt[ae]l|recuerd[ae]l|dej[ae]l)es?";
    private static final Pattern DILE = p("\\b" + LE + "\\b|\\b(?:mand[ae]|envi[ae]|escrib[ae]|dej[ae]|mandar|enviar|escribir|dejar)(?:me|les?)? (?:(?:un|una|el|la|este|esta|otro|otra) )?(?:mensaj(?:e|ito)|recad(?:o|ito)|razon|audio|nota|whatsapp|texto|correo)\\b|\\bescrib[ae] a\\b"
            + "|\\b(?:pued[eo]s?|podrias?|quiero|quisiera|necesito)(?: (?:que|me|hacer|el|favor|de))* (?:decir|escribir|mandar|enviar|avisar|contar|responder|contestar|preguntar)les?\\b.* (?:que|si)\\b|\\bles? (?:dig|avis|escrib|mand|cuent|pregunt|respond|contest)[ae]s? (?:a|al) .*\\b(?:que|si)\\b"),
        LLAMA = p("(?<!\\bno )(?<!\\bno (?:la|lo|le|me) )\\b(?:llam|marc|marqu|timbr|comuniq|comunic)[a-z]*\\b"), DILE_A_ALGUIEN = p("\\b(?:a|al) (?:alguien|cualquiera|una persona|quien sea)\\b"),
        NO_LE = p("\\bno (?:\\w+ ){0,3}$"), SIN_RECADO = p("^(?:dil|dig[ae]l|avis[ae]l)e (?:a|al) (?!.*\\b(?:que|si|dile|digale)\\b)"), LLAMAR = p("\"tipo\":\"(?:llamar|emergencia|decir)\""), PONE_O_BUSCA = p("\"tipo\":\"(?:musica|buscar)\"");
    /** «Escríbele a mamá que llego tarde», «a Camila dile que ya voy»: es un mensaje. «Llama a mi mamá y dile que venga» es llamarla, y «avísale a mi mamá» contesta a «¿a quién llamo?». */
    static boolean recado(String dicho, String paso) {
        String m = pelar(norma(dicho)); Matcher x = DILE.matcher(m); if (!x.find()) return false;
        if (x.group().startsWith("le") && es(NO_LE, m.substring(0, x.start()))) return false;      // «no quiero que le avises a mi mamá»
        if (es(LLAMA, m.substring(0, x.start())) || es(DILE_A_ALGUIEN, m) || es(URGENCIAS, m) || es(LINEA, m)) return false;
        return !((paso.equals("quien") || paso.equals("confianza")) && es(SIN_RECADO, m.substring(x.start())));
    }
    /** «Pon a Shakira», «busca a Shakira en YouTube», «recuérdame llamar a Camila mañana»: se entiende como otra orden, no como a quién llamar. «Busca a mi mamá» sí es a quién. */
    private static boolean otraOrden(String dicho, String quien) {
        String o = Ordenes.entender(dicho); if (o == null || es(LLAMAR, o)) return false;
        if (!es(PONE_O_BUSCA, o)) return true;
        for (String x : norma(quien).split(" ")) if (es(FAMILIA, x)) return false;
        return true;
    }

    /** El número que pidió, si es uno de los que se ofrecen aquí. */
    private static String numero(String m, AyudaCaso.Linea l) {
        Matcher x = p("\\d[\\d ]*").matcher(m); List<String> d = new ArrayList<>(); while (x.find()) d.add(x.group().replace(" ", ""));
        for (String y : new String[] { l.a, l.n }) if (y != null && d.contains(y.replaceAll("\\D", ""))) return y;
        return null;
    }

    private static final Pattern NO_SABE = p("^no (?:se(?! siente)|sabria)\\b"), ES_SI = p("^si$"), ES_NO = p("^no$"),
        NO_ENTRA = p("\\bno (?:me )?(?:entra|contestan?|sirve|funciona|sale|timbra|suena|responden?|cae)\\b|\\b(?:ocupad[oa]|error|se corta|se cayo la llamada|sin senal)\\b"),
        NADIE_ME = p("\\bnadie (?:me|se|quiere|contesta|escucha)\\b|\\bno me quieren?\\b"), NO_MEJOR_LINEA = p("^(?:no )+mejor (?:(?:a|con) )?la linea\\b(?! no)"), NADIE = p("\\bnadie\\b"),
        NO_LINEA = p("^no (?:mejor|prefiero|quiero) (?:la|esa) linea\\b"), NO_QUIERO = p("^no (?:quiero|me|la|lo)\\b"), TRES = p("\\d{3}");
    private static boolean pideLinea(String x, String dicho) { return es(LINEA, x) || es(PON_LINEA, x) || es(PIDE, x) && !es(PASADO, dicho); }

    /** `paso`: qué se le había preguntado. En «¿Estás en peligro?» un «no» vale aunque diga algo más, pero tiene que ser claro. */
    static R leer(String dicho, AyudaCaso.Linea l, String paso) {
        String ll = pelar(llano(dicho)), m = podar(ll);
        if (m.isEmpty() || recado(dicho, paso)) return r("duda");
        // Entera primero; si no se entiende, frase por frase: «no, peligro no, es que estoy aburrido»
        List<String> crudos = trozos(dicho), partes = new ArrayList<>(); for (String x : crudos) { String y = pelar(llano(x)); if (!y.isEmpty()) partes.add(y); }
        boolean si = es(SI, m) || !partes.isEmpty() && es(SI, partes.get(0)) || ll.endsWith(" si") && m.split(" ").length < 5;
        if (!si && !es(NO, m)) for (String x : partes) si |= es(ES_SI, podar(x));
        if (paso.equals("peligro")) {
            if (es(NO_SABE, m)) return r("nose");
            if (es(SIN_PELIGRO, m)) return r("no");
            if (es(PELIGRO, m) || es(MUCHO, m) || es(AYUDA, m) && !es(NO, m)) return r("si");
            if (es(NO_SE, m)) return r("nose");
            if (es(NO_ES_NO, m)) return r("duda");
            // Tiene que ser un «no» claro: «no quiero hablar» o «no mucho» no dicen que esté a salvo
            boolean soloNo = es(NO, m) && !es(NO_QUIERO_ESO, m); if (soloNo) for (String x : m.split(" ")) soloNo &= DEL_NO.contains(x);
            if (es(NO_CLARO, m) || es(NO_AL_FINAL, m) || es(A_SALVO, m) || !partes.isEmpty() && es(ES_NO, podar(partes.get(0))) || soloNo) return r("no");
            if (si) return r("si");
            for (String x : partes) if (es(NO_SE, x) || es(NO_SE, podar(x))) return r("nose");
            for (String x : partes) if (!es(NO_ES_NO, x) && (es(ES_NO, podar(x)) || es(NO_AL_FINAL, podar(x))) || es(A_SALVO, x) || es(A_SALVO, podar(x))) return r("no");
            return r("duda");
        }
        if (es(NO_LLAMES, m)) { boolean otro = false; for (int i = 1; i < partes.size(); i++) { String q = persona(partes.get(i), false); otro |= q != null && !q.isEmpty(); } if (!otro) return r("no"); }
        String quien = persona(dicho, paso.equals("quien")), n = numero(m, l);
        if (quien != null && !quien.isEmpty()) return otraOrden(dicho, quien) ? r("duda") : new R("persona", quien, null);
        if (paso.equals("puesto") && es(NO_ENTRA, m)) return r("falla");
        if (n != null && !es(NO, m)) return new R("linea", null, n);
        if (quien != null) { for (String x : partes) if (pideLinea(podar(x), dicho)) return r("linea"); return new R("persona", "", null); }
        if (es(NO_SE, m)) return r("nose");
        if (es(NO_ES_NO, m) || es(NADIE_ME, m)) return r("duda");
        if (es(NO_MEJOR_LINEA, m)) return r("linea");
        if (es(NO, m) || es(NO_AL_FINAL, m) || es(NADIE, m)) {
            boolean soloNo = true; for (String x : m.split(" ")) soloNo &= DEL_NO.contains(x);
            if (soloNo) return r("no");
            String luego = null;
            for (int i = 1; i < partes.size() && luego == null; i++) { String x = podar(partes.get(i)); if (!es(NO, x) && (pideLinea(x, dicho) || es(URGENCIAS, x) || numero(x, l) != null)) luego = x; }
            if (luego != null || es(NO_LINEA, m)) { String x = luego == null ? null : numero(luego, l) != null ? numero(luego, l) : es(URGENCIAS, luego) ? l.n != null ? l.n : l.a : null; return new R("linea", null, x); }
            return n != null && !es(NO_QUIERO, m) ? new R("linea", null, n) : r("duda");
        }
        if (es(URGENCIAS, m)) return new R("linea", null, l.n != null ? l.n : l.a);
        if (pideLinea(m, dicho) || es(AYUDA, m) || es(TRES, m)) return r("linea");
        for (String x : partes) if (pideLinea(podar(x), dicho)) return r("linea");
        return r(si ? "si" : "duda");
    }
}
