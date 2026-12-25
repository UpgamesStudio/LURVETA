package com.lurveta.nexa;

import java.text.Normalizer;
import java.util.HashMap;
import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Cómo se escribe de verdad lo que la persona pide decir. «Pregúntale a mamita cómo está» no se envía como «cómo está»:
 * se envía «¿Cómo estás?». «Dile que la quiero» es «Te quiero». «Dos te amo» son dos mensajes que dicen «Te amo».
 * Reglas puras, sin Android: no inventan noticias, promesas ni saludos; solo pasan a segunda persona, abren y cierran
 * los signos, corrigen lo que el dictado pega («teamo») y separan la cantidad. Lo que no saben convertir con certeza
 * lo dejan como se dijo y lo marcan como dudoso, para que quien llama pueda pedirle la redacción al servidor.
 * El trato es "tu" o "usted": de usted, el verbo se queda como se dijo («¿Cómo está?»).
 */
final class Redaccion {
    private Redaccion() {}

    /** El resultado: el texto a enviar, cuántas veces, y si la regla quedó segura de la conversión. */
    static final class Texto {
        final String texto; final int veces; final boolean seguro;
        Texto(String t, int v, boolean s) { texto = t; veces = v; seguro = s; }
    }

    static final int TOPE_VECES = 5;

    /**
     * ¿Se puede usar lo que devolvió el servidor al pulir un recado? Solo si no trae nada que la persona no dijo:
     * una sola línea, sin enlaces, sin cifras nuevas, de un largo parecido, y con su «?» si era una pregunta.
     * El servidor ya lo revisa; el teléfono no se fía y lo vuelve a mirar antes de leerlo en voz alta.
     */
    static boolean pulidoVale(String dicho, String pulido, boolean pregunta) {
        if (dicho == null || pulido == null) return false;
        String p = pulido.trim();
        if (p.isEmpty() || p.length() > Math.max(60, dicho.length() * 2 + 20) || p.length() > 400) return false;
        if (p.matches("(?s).*[\\n\\r\\u0000-\\u001f].*")) return false;
        String l = p.toLowerCase(java.util.Locale.ROOT);
        if (l.contains("://") || l.contains("www.") || l.contains("@") || l.matches(".*[a-z0-9]\\.(?:com|co|net|org|app|ly|io|me|info|xyz|site|link)(?:[^a-z].*)?$")) return false;
        java.util.regex.Matcher m = java.util.regex.Pattern.compile("\\d+").matcher(p);
        String d = " " + dicho.replaceAll("\\D+", " ") + " ";
        while (m.find()) if (!d.contains(" " + m.group() + " ")) return false;
        if (pregunta && !p.contains("?")) return false;
        // Nada de caritas ni símbolos que no se dictaron
        for (int i = 0; i < p.length(); ) { int c = p.codePointAt(i); i += Character.charCount(c); if (c > 0x2000 && dicho.indexOf(new String(Character.toChars(c))) < 0) return false; }
        return true;
    }

    private static final String INTERROGATIVO = "por que|para que|a que|de que|en que|con que|con quien|a quien|de quien|de donde|a donde|por donde|para donde|desde cuando|hasta cuando|que|como|cuando|donde|adonde|quien|quienes|cual|cuales|cuanto|cuanta|cuantos|cuantas";
    private static final Pattern PREGUNTA = Pattern.compile("^(?:que )?(" + INTERROGATIVO + ")\\b(.*)$");
    private static final Pattern SI = Pattern.compile("^(?:que )?si (.+)$");
    private static final Pattern TEMA = Pattern.compile("^(?:sobre|acerca de) (.+)$");
    private static final Map<String, String> TILDE = new HashMap<>(), A_TU = new HashMap<>(), PEGADO = new HashMap<>(), NUM = new HashMap<>();
    static {
        for (String[] p : new String[][] { { "que", "qué" }, { "como", "cómo" }, { "cuando", "cuándo" }, { "donde", "dónde" }, { "adonde", "adónde" }, { "quien", "quién" }, { "quienes", "quiénes" },
            { "cual", "cuál" }, { "cuales", "cuáles" }, { "cuanto", "cuánto" }, { "cuanta", "cuánta" }, { "cuantos", "cuántos" }, { "cuantas", "cuántas" },
            { "en que", "en qué" }, { "con que", "con qué" }, { "de donde", "de dónde" }, { "a donde", "a dónde" }, { "por donde", "por dónde" }, { "para donde", "para dónde" }, { "desde cuando", "desde cuándo" }, { "hasta cuando", "hasta cuándo" },
            { "por que", "por qué" }, { "para que", "para qué" }, { "a que", "a qué" }, { "de que", "de qué" }, { "con quien", "con quién" }, { "a quien", "a quién" }, { "de quien", "de quién" } }) TILDE.put(p[0], p[1]);
        // Tercera persona → tú, cuando la terminación no alcanza (irregulares y cambios de raíz). Sin tildes a la izquierda.
        for (String[] p : new String[][] { { "es", "eres" }, { "esta", "estás" }, { "va", "vas" }, { "ha", "has" }, { "da", "das" }, { "ve", "ves" }, { "sabe", "sabes" },
            { "fue", "fuiste" }, { "hizo", "hiciste" }, { "dijo", "dijiste" }, { "tuvo", "tuviste" }, { "estuvo", "estuviste" }, { "pudo", "pudiste" }, { "puso", "pusiste" }, { "vino", "viniste" },
            { "quiso", "quisiste" }, { "supo", "supiste" }, { "trajo", "trajiste" }, { "dio", "diste" }, { "vio", "viste" }, { "durmio", "dormiste" }, { "pidio", "pediste" }, { "sintio", "sentiste" },
            { "siguio", "seguiste" }, { "consiguio", "conseguiste" }, { "leyo", "leíste" }, { "oyo", "oíste" }, { "cayo", "caíste" }, { "creyo", "creíste" }, { "murio", "moriste" }, { "prefirio", "preferiste" },
            { "anduvo", "anduviste" }, { "cupo", "cupiste" }, { "condujo", "condujiste" }, { "tradujo", "tradujiste" }, { "rio", "reíste" }, { "sonrio", "sonreíste" }, { "vistio", "vestiste" },
            { "sirvio", "serviste" }, { "repitio", "repetiste" }, { "eligio", "elegiste" }, { "midio", "mediste" }, { "divirtio", "divertiste" }, { "desperto", "despertaste" } }) A_TU.put(p[0], p[1]);
        for (String[] p : new String[][] { { "teamo", "te amo" }, { "tequiero", "te quiero" }, { "teadoro", "te adoro" }, { "teextraño", "te extraño" }, { "tkm", "te quiero mucho" }, { "tqm", "te quiero mucho" },
            { "porfa", "porfa" }, { "xfa", "porfa" }, { "xq", "porque" }, { "tb", "también" }, { "tmb", "también" } }) PEGADO.put(p[0], p[1]);
        String[] n = { "un", "una", "uno", "dos", "tres", "cuatro", "cinco", "seis", "siete", "ocho", "nueve", "diez", "veinte" };
        int[] v = { 1, 1, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 20 };
        for (int i = 0; i < n.length; i++) NUM.put(n[i], String.valueOf(v[i]));
    }
    // Verbos de estado: si después viene «su mamá», «el niño», «la abuela», ese es el sujeto y el verbo no se toca
    private static final String DE_ESTADO = "esta|sigue|amanecio|anda|va|quedo|salio|es|fue|estuvo|durmio|llego|viene|vino|esta[n]?|sigue[n]?|se siente|se encuentra|se llama";
    // Lo que se le dice a alguien de frente: «la quiero» es «te quiero» (solo con estos verbos; «lo llevo mañana» puede ser una cosa)
    private static final String DE_FRENTE = "quiero|amo|adoro|extrano|espero|llamo|aviso|mando|envio|escribo|veo|busco|recojo|necesito|invito|felicito|agradezco|debo|acompano|ayudo|cuento|digo|traigo|llevo un|llevo una|deseo|abrazo|beso|pienso|recuerdo|quiero mucho|amo mucho";
    private static final Pattern CLITICO = Pattern.compile("^(que )?(?:(no|ya|tambien|siempre) )?(la|lo|le|los|las|les) ((?:" + DE_FRENTE + ")\\b.*)$");
    private static final String NOMBRES = "hora|horas|dia|dias|fecha|numero|talla|color|ano|anos|tipo|clase|cosa|cosas|direccion|precio|cantidad|plata|tiempo|tal|mas|otra|otro|bus|ruta|carro|lado|parte|sitio|lugar|nombre|edad|medicina|comida|regalo";
    private static final String MENSAJITOS = "te amo|te quiero|te adoro|te extraño|te extrano|hola|gracias|besos?|abrazos?|buenos dias|buenas noches|feliz cumpleaños|feliz cumpleanos|perdon|lo siento|felicidades|te quiero mucho|te amo mucho";
    private static final Pattern VECES_FIN = Pattern.compile("^(.+?) (?:(\\w+) veces|(?:una|otra) vez)$");
    private static final Pattern VECES_INI = Pattern.compile("^(\\w+) veces (.+)$");
    private static final Pattern NUM_INI = Pattern.compile("^(\\w+) (.+)$");

    static String llano(String t) {
        return Normalizer.normalize(Normalizer.normalize(t == null ? "" : t, Normalizer.Form.NFC), Normalizer.Form.NFD).replaceAll("\\p{M}+", "").toLowerCase().replace("n\u0303", "ñ");
    }

    /** «cómo está», «si ya comió», «que si viene mañana», «sobre el trabajo» → la pregunta como se le escribe a la persona. */
    static Texto pregunta(String dicho, String trato) {
        String d = corregir(dicho);
        if (d.isEmpty()) return new Texto("", 1, false);
        String l = sinTilde(d);
        boolean usted = "usted".equals(trato);
        Matcher m = SI.matcher(l);
        if (m.matches()) {
            String resto = d.substring(m.start(1));
            Conv c = usted ? new Conv(resto, true) : aTu(resto, "si");
            return new Texto("¿" + mayus(c.texto) + "?", 1, c.seguro);
        }
        m = PREGUNTA.matcher(l);
        if (m.matches()) {
            String q = TILDE.get(m.group(1));
            String resto = d.substring(m.end(1)).trim();
            Conv c = usted || resto.isEmpty() ? new Conv(resto, true) : aTu(resto, m.group(1));
            return new Texto("¿" + mayus(q) + (c.texto.isEmpty() ? "" : " " + c.texto) + "?", 1, c.seguro);
        }
        m = TEMA.matcher(l);
        if (m.matches()) return new Texto("Cuéntame " + minus(d), 1, true);
        // No empieza como pregunta («pregúntale qué tal», ya cubierto; «pregúntale la hora del vuelo»): se pregunta tal cual
        Conv c = usted ? new Conv(d, true) : new Conv(d, false);
        return new Texto("¿" + mayus(c.texto) + "?", 1, false);
    }

    /** «la quiero», «llego tarde», «que si viene» → lo que se le escribe. Reconoce sola cuando en realidad es una pregunta. */
    static Texto recado(String dicho, String trato) {
        String d = corregir(dicho);
        if (d.isEmpty()) return new Texto("", 1, false);
        String l = sinTilde(d);
        if (l.matches("^que si .+") || PREGUNTA.matcher(l).matches() && l.matches("^(?:que )?(?:" + INTERROGATIVO + ")\\b.*") && !l.matches("^que (?!si |" + INTERROGATIVO.replace("|", " |") + " ).*") && esPregunta(l)) return pregunta(d, trato);
        if (l.startsWith("que ") && !esPregunta(l)) {
            // «que se apure» es una orden: se dice de frente, «Apúrate» (0.6.1). La de usted es la misma forma que se dictó.
            Texto o = orden(d.substring(4).trim(), "usted".equals(trato));
            if (o != null) return o;
            if (ordenDudosa(d)) return new Texto(mayus(d.substring(4).trim()), 1, false);     // que la pula el servidor
            d = d.substring(4).trim(); l = sinTilde(d);
        }
        Texto veces = cantidad(d);
        if (veces.veces > 1) return veces;
        d = veces.texto;
        l = sinTilde(d);
        if (!"usted".equals(trato)) {
            Matcher m = CLITICO.matcher(l);
            if (m.matches()) {
                String antes = m.group(2) == null ? "" : d.substring(m.start(2), m.end(2)) + " ";
                d = antes + "te " + d.substring(m.start(4));
            }
        }
        return new Texto(mayus(d), 1, true);
    }

    /** 0.6.1: el trato ya no se pregunta. De tú, como con la familia y los cercanos, salvo que lo dictado diga «usted». */
    static String tratoDicho(String dicho) {
        String l = sinTilde(corregir(dicho == null ? "" : dicho));
        return l.matches(".*\\busted(?:es)?\\b.*") ? "usted" : "tu";
    }

    // Órdenes que se dictan con «que»: el subjuntivo (3.ª persona) y su imperativo de tú. Los de usted son el subjuntivo mismo.
    private static final java.util.Map<String, String> IMPERATIVO = new java.util.HashMap<>();
    static {
        String[] p = {
            "apure", "apura", "apresure", "apresura", "demore", "demora", "venga", "ven", "llame", "llama", "marque", "marca",
            "escriba", "escribe", "conteste", "contesta", "responda", "responde", "espere", "espera", "cuide", "cuida",
            "abrigue", "abriga", "traiga", "trae", "compre", "compra", "lleve", "lleva", "recoja", "recoge", "busque", "busca",
            "pase", "pasa", "avise", "avisa", "acuerde", "acuerda", "olvide", "olvida", "preocupe", "preocupa", "ponga", "pon",
            "haga", "haz", "diga", "di", "vaya", "ve", "salga", "sal", "tenga", "ten", "quede", "queda", "coma", "come",
            "duerma", "duerme", "descanse", "descansa", "calme", "calma", "relaje", "relaja", "ayude", "ayuda", "mande", "manda",
            "envie", "envía", "revise", "revisa", "mire", "mira", "lea", "lee", "abra", "abre", "cierre", "cierra", "baje", "baja",
            "suba", "sube", "entre", "entra", "deje", "deja", "siga", "sigue", "vuelva", "vuelve", "regrese", "regresa",
            "llegue", "llega", "saque", "saca", "prenda", "prende", "apague", "apaga", "prepare", "prepara", "alcance", "alcanza",
            "acueste", "acuesta", "levante", "levanta", "bañe", "baña", "arregle", "arregla", "coja", "coge", "conecte", "conecta",
            "cuente", "cuenta", "piense", "piensa", "tome", "toma", "beba", "bebe", "pida", "pide", "pague", "paga", "mueva", "mueve",
            "devuelva", "devuelve", "guarde", "guarda", "limpie", "limpia", "aliste", "alista", "organice", "organiza", "salude", "saluda",
            "despierte", "despierta", "desconecte", "desconecta", "cargue", "carga", "pruebe", "prueba", "vea", "ve", "oiga", "oye",
            "sea", "sé", "disfrute", "disfruta", "maneje", "maneja", "vista", "viste", "almuerce", "almuerza", "cene", "cena",
            "desayune", "desayuna", "camine", "camina", "corra", "corre", "use", "usa", "consiga", "consigue", "cancele", "cancela",
            "confirme", "confirma", "aguante", "aguanta", "tranquilice", "tranquiliza", "anime", "anima", "cuelgue", "cuelga",
        };
        for (int i = 0; i + 1 < p.length; i += 2) IMPERATIVO.put(p[i], p[i + 1]);
    }
    private static final java.util.regex.Pattern ORDEN = java.util.regex.Pattern.compile(
        "^((?:ya|tambien|porfa|por favor) )?(no )?((?:se|me|nos|le|lo|la|los|las|les)(?: (?:lo|la|los|las))?) (\\p{L}+)(.*)$|^((?:ya|tambien|porfa|por favor) )?(no )?(\\p{L}+)(.*)$");

    /**
     * «que se apure» → «Apúrate», «que me traiga pan» → «Tráeme pan», «que no se demore» → «No te demores». null si no es
     * una de las órdenes que se saben (lo demás sigue como antes, y lo que parece orden y no se sabe va al servidor).
     */
    static Texto orden(String resto, boolean usted) {
        String d = resto.trim(), l = sinTilde(d);
        java.util.regex.Matcher m = ORDEN.matcher(l);
        if (!m.matches()) return null;
        boolean conPron = m.group(4) != null;
        String adv = conPron ? m.group(1) : m.group(6), no = conPron ? m.group(2) : m.group(7), pron = conPron ? m.group(3) : null;
        String verbo = conPron ? m.group(4) : m.group(8), cola = conPron ? m.group(5) : m.group(9);
        String imp = IMPERATIVO.get(verbo);
        if (imp == null) return null;
        // La cola se toma del dictado, con sus tildes y mayúsculas
        String colaDicha = cola.isEmpty() ? "" : d.substring(Math.max(0, d.length() - cola.length()));
        String p = pron == null ? "" : usted ? pron : pron.replaceFirst("^se\\b", "te");
        String vDicho = verboDicho(d, verbo);
        String r;
        if (no != null) r = "no " + (p.isEmpty() ? "" : p + " ") + (usted ? vDicho : vDicho + "s");          // «no te demores» / «no se demore»
        else r = enclitico(usted ? vDicho : imp, p.replace(" ", ""));                                          // «apúrate» / «apúrese»
        if (!usted) colaDicha = aTuEnCola(colaDicha);
        return new Texto(mayus((adv == null ? "" : adv) + r + colaDicha), 1, true);
    }

    private static final String SUBJ_COLA = "pueda|llegue|termine|tenga|salga|vea|este|esté|quiera|sepa|despierte|vuelva|venga|acabe|regrese|salga|entre|lea|mire|tenga tiempo";
    // «llámame cuando pueda» → «cuando puedas»: tras «cuando», «apenas», «en cuanto»… el verbo también va de tú
    private static String aTuEnCola(String cola) {
        java.util.regex.Matcher m = java.util.regex.Pattern.compile("(?iu)\\b(cuando|apenas|en cuanto|tan pronto|para que|antes de que|hasta que|mientras|si) (\\p{L}+)\\b").matcher(cola);
        StringBuffer b = new StringBuffer();
        while (m.find()) {
            String w = m.group(2), lw = sinTilde(w);
            boolean subj = !"si".equalsIgnoreCase(m.group(1)) && (IMPERATIVO.containsKey(lw) || lw.matches(SUBJ_COLA));
            m.appendReplacement(b, java.util.regex.Matcher.quoteReplacement(m.group(1) + " " + (subj ? w + "s" : w)));
        }
        m.appendTail(b);
        return b.toString();
    }

    /** ¿Parece una orden con «que» que no se sabe convertir? («que se esmere»): entonces la pule el servidor antes de enviarla. */
    static boolean ordenDudosa(String dicho) {
        String l = sinTilde(corregir(dicho == null ? "" : dicho));
        if (!l.startsWith("que ") || esPregunta(l)) return false;
        String r = l.substring(4);
        if (orden(r, false) != null) return false;
        return r.matches("^(?:no )?(?:se|me|nos) \\p{L}+[ae]\\b.*") && !r.matches("^(?:no )?(?:me|nos) (?:" + DE_FRENTE + ")\\b.*");
    }

    // El verbo como se dictó (con su tilde, si la tenía), o el de la lista
    private static String verboDicho(String d, String llanoVerbo) {
        for (String w : d.split("\\s+")) if (sinTilde(w).equals(llanoVerbo)) return w.toLowerCase();
        return llanoVerbo;
    }

    // Pega el pronombre al verbo y pone la tilde donde se oye: «apura» + «te» → «apúrate», «trae» + «me» → «tráeme».
    static String enclitico(String verbo, String pron) {
        if (pron.isEmpty()) return verbo;
        if (verbo.matches(".*[áéíóú].*")) return verbo + pron;
        java.util.List<int[]> nucleos = new java.util.ArrayList<>();
        String v = verbo.toLowerCase();
        for (int i = 0; i < v.length(); ) {
            if ("aeiouü".indexOf(v.charAt(i)) < 0) { i++; continue; }
            int j = i + 1;
            while (j < v.length() && "aeiouü".indexOf(v.charAt(j)) >= 0 && !("aeo".indexOf(v.charAt(j - 1)) >= 0 && "aeo".indexOf(v.charAt(j)) >= 0)) j++;
            nucleos.add(new int[] { i, j });
            i = j;
        }
        if (nucleos.size() < 2) return verbo + pron;                         // «ven» + «te» → «vente», «di» + «me» → «dime»
        int[] n = nucleos.get(nucleos.size() - 2);
        int k = -1;
        for (int i = n[0]; i < n[1]; i++) if ("aeo".indexOf(v.charAt(i)) >= 0) k = i;
        if (k < 0) k = n[1] - 1;                                               // «cuida»: la tilde va en la segunda débil
        char c = v.charAt(k);
        char t = c == 'a' ? 'á' : c == 'e' ? 'é' : c == 'i' ? 'í' : c == 'o' ? 'ó' : c == 'u' ? 'ú' : c;
        return verbo.substring(0, k) + t + verbo.substring(k + 1) + pron;
    }

    /** «salúdame a Nati». */
    static Texto saludo(String trato) {
        return new Texto("usted".equals(trato) ? "¡Hola! ¿Cómo está?" : "¡Hola! ¿Cómo estás?", 1, true);
    }

    /** Lo dictado para ir tal cual: solo se limpia lo que el dictado pega y se pone la mayúscula inicial. */
    static Texto literal(String dicho) {
        String d = corregir(dicho);
        return new Texto(mayus(d), 1, true);
    }

    /**
     * «dos te amo», «hola dos veces», «tres corazones»: la cantidad se separa del mensaje. Solo cuando lo que sigue al
     * número es un mensajito de los que se repiten, o cuando se dijo «veces»: «llevo dos panes» y «dos minutos y llego»
     * se quedan como están.
     */
    static Texto cantidad(String dicho) {
        String d = corregir(dicho), l = sinTilde(d);
        Matcher m = VECES_FIN.matcher(l);
        if (m.matches()) {
            int n = m.group(2) == null ? 1 : numero(m.group(2));
            if (n >= 1) return new Texto(mayus(d.substring(0, m.end(1))), Math.min(n, TOPE_VECES), true);
        }
        m = VECES_INI.matcher(l);
        if (m.matches() && numero(m.group(1)) >= 1) return new Texto(mayus(d.substring(m.start(2))), Math.min(numero(m.group(1)), TOPE_VECES), true);
        m = NUM_INI.matcher(l);
        if (m.matches() && numero(m.group(1)) >= 1) {
            String resto = l.substring(m.start(2));
            int n = Math.min(numero(m.group(1)), TOPE_VECES);
            if (resto.matches("^(?:corazon(?:es|citos?)?)$")) return new Texto("❤️", n, true);
            if (resto.matches("^(?:besos?|besitos?)$")) return new Texto("😘", n, true);
            if (resto.matches("^(?:" + MENSAJITOS + ")$")) return new Texto(mayus(d.substring(m.start(2))), n, true);
        }
        return new Texto(mayus(d), 1, true);
    }

    // ── Piezas ──────────────────────────────────────────────────────────────────
    private static final class Conv { final String texto; final boolean seguro; Conv(String t, boolean s) { texto = t; seguro = s; } }

    private static boolean esPregunta(String l) {
        return l.matches("^(?:que )?(?:si|" + INTERROGATIVO + ")\\b.*") && !l.matches("^que (?!(?:si|" + INTERROGATIVO + ")\\b).*");
    }

    /** Pasa a «tú» el verbo que abre la pregunta, con su «se/le» delante: «se siente bien» → «te sientes bien». */
    private static Conv aTu(String resto, String interrogativo) {
        String[] w = resto.trim().split("\\s+");
        if (w.length == 0 || w[0].isEmpty()) return new Conv(resto.trim(), true);
        int i = 0;
        StringBuilder b = new StringBuilder();
        // «¿a qué hora llega?», «¿cuántos años tiene?»: tras «qué», «cuánto» o «cuál» puede venir un nombre, y el verbo es el que sigue
        boolean conNombre = false;
        if (interrogativo.matches("que|a que|de que|en que|con que|para que|cual|cuales|cuanto|cuanta|cuantos|cuantas") && sinTilde(w[0]).matches(NOMBRES)) {
            conNombre = true;
            b.append(w[i++]).append(' ');
            if (i >= w.length) return new Conv(b.toString().trim(), true);
        }
        // «ya», «no», «todavía», «también», «me» van antes del verbo y se quedan
        while (i < w.length - 1 && sinTilde(w[i]).matches("ya|no|todavia|aun|tambien|siempre|nunca|casi|si|me|nos")) b.append(w[i++]).append(' ');
        String clit = sinTilde(w[i]);
        boolean experimenta = false;
        if (clit.matches("se|le|lo|la") && i < w.length - 1) {
            // «le fue», «le gustó», «le duele»: quien siente es la persona, el verbo no es suyo. «se siente», «se durmió»: sí.
            experimenta = clit.equals("le");
            if (clit.equals("se") || clit.equals("le")) { b.append("te "); i++; }
        }
        String verbo = w[i], lv = sinTilde(verbo);
        String cola = String.join(" ", java.util.Arrays.copyOfRange(w, i + 1, w.length));
        String lcola = sinTilde(cola);
        boolean seguro = true;
        boolean sujetoAparte = lcola.matches("^(?:su|sus|el|la|los|las|mi|mis|tu|tus) .+") && (clit + " " + lv).matches("(?:" + DE_ESTADO + ")")
            || lcola.matches("^(?:(?:su|sus|el|la|los|las|mi|mis) .+|(?:todo|todos|eso|esto|aquello|la cosa)(?: .+)?)$") && lv.matches(DE_ESTADO)
            // «¿qué hora es?», «¿cuál es su número?», «¿quién es?»: ahí «es» no habla de la persona
            || lv.matches("es|son|era|eran|fue|fueron|sera") && (conNombre || !interrogativo.matches("donde|adonde|de donde|como|si"))
            || interrogativo.equals("si") && lv.equals("es") && lcola.matches("^(?:verdad|cierto|necesario|posible|hoy|manana|el|la|los|las|que|un|una|muy tarde|tarde|temprano)\\b.*");
        if (!experimenta && !sujetoAparte) {
            String v2 = verboATu(verbo);
            // El dictado suele perder la tilde del pasado: «si ya llego» es «si ya llegó» → «¿Ya llegaste?», «si ya comio» → «¿Ya comiste?»
            boolean conYa = i > 0 && sinTilde(w[i - 1]).equals("ya");
            if (v2 == null && lv.matches("[a-zñ]{3,}io$")) { v2 = verbo.substring(0, verbo.length() - 2) + "iste"; seguro = conYa; }
            else if (v2 == null && lv.matches("[a-zñ]{3,}o$") && !lv.matches(".*oy$|^(?:tengo|vengo|digo|hago|pongo|salgo|traigo|oigo|pero|como|solo|todo|algo|mucho|poco|bueno|malo|cuanto|luego|lo|eso|esto|mismo|rato|ahorita)$")) { v2 = verbo.substring(0, verbo.length() - 1) + "aste"; seguro = conYa; }
            if (v2 == null) seguro = false; else verbo = v2;
        }
        b.append(verbo);
        if (!cola.isEmpty()) b.append(' ').append(cola.replaceAll("(?i)\\b(su)(s?)\\b", "tu$2").replaceAll("(?i)\\bconsigo\\b", "contigo").replaceAll("(?i)\\ba (?:el|ella|usted)\\b", "a ti"));
        return new Conv(b.toString().trim(), seguro);
    }

    /** «está» → «estás», «amaneció» → «amaneciste», «viene» → «vienes». null si no se sabe convertir. Lo que ya está en «tú» se queda. */
    static String verboATu(String verbo) {
        String l = sinTilde(verbo);
        if (l.matches(".*(?:ste|stes)$") || l.matches(".*[aei]s$") && !l.equals("es") || l.equals("eres")) return verbo;       // ya está en tú: «amaneciste», «vienes»
        String irregular = A_TU.get(l);
        if (irregular != null) return irregular;
        if (verbo.endsWith("ió")) return verbo.substring(0, verbo.length() - 2) + "iste";
        if (verbo.endsWith("ó")) return verbo.substring(0, verbo.length() - 1) + "aste";
        if (verbo.endsWith("á")) return verbo + "s";                                    // futuro: «vendrá» → «vendrás»
        if (l.matches(".*(?:aba|ia|ria)$")) return verbo + "s";                         // «estaba», «tenía», «podría»
        if (l.matches(".{2,}[ae]$")) return verbo + "s";                                // presente: «llega», «quiere», «puede»
        return null;
    }

    /** Lo que el dictado pega o escribe mal, sin cambiar las palabras ni el sentido. */
    static String corregir(String dicho) {
        String d = Normalizer.normalize(dicho == null ? "" : dicho, Normalizer.Form.NFC).replaceAll("[¿?¡!]+", " ").replaceAll("\\s+", " ").trim().replaceAll("[.,;:]+$", "").trim();
        if (d.isEmpty()) return d;
        StringBuilder b = new StringBuilder();
        for (String w : d.split(" ")) {
            String c = PEGADO.get(w.toLowerCase());
            b.append(b.length() == 0 ? "" : " ").append(c == null ? w : c);
        }
        d = b.toString();
        // «este mensaje lo envío nexa»: tras «lo/la/me/te/le» y con el sujeto después, es «envió»
        d = d.replaceAll("(?i)\\b(lo|la|los|las|me|te|le|se) envío (nexa|el|él|ella|mi|tu|su|[A-ZÁÉÍÓÚÑ]\\p{L}+)\\b", "$1 envió $2");
        d = d.replaceAll("(?i)\\bnexa\\b", "Nexa");
        return d;
    }

    private static String sinTilde(String t) { return llano(t).replaceAll("\\s+", " ").trim(); }

    private static String mayus(String t) {
        String s = t == null ? "" : t.trim();
        return s.isEmpty() ? s : s.substring(0, 1).toUpperCase() + s.substring(1);
    }

    private static String minus(String t) {
        String s = t == null ? "" : t.trim();
        return s.isEmpty() ? s : s.substring(0, 1).toLowerCase() + s.substring(1);
    }

    private static int numero(String w) {
        if (w == null) return -1;
        if (w.matches("\\d{1,2}")) return Integer.parseInt(w);
        String n = NUM.get(w);
        return n == null ? -1 : Integer.parseInt(n);
    }
}
