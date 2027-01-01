package com.lurveta.nexa;

import java.text.Normalizer;
import java.util.ArrayList;
import java.util.List;

/**
 * Qué tanto se parece un nombre (de una app, de un contacto) a lo que la persona dijo o escribió.
 * Sin Android, para poder probarlo solo. Tolera mayúsculas, acentos, espacios de más o de menos
 * («tik tok» = «TikTok»), nombres a medias («tik»), la forma en que suena en español («wasap», «yutub»,
 * «espotifai») y una o dos letras cambiadas por el dictado.
 */
final class Parecido {
    private Parecido() {}

    /** Nota mínima para aceptar una coincidencia. */
    static final int MINIMO = 52;

    // Cómo se le dice en español a apps cuyo nombre en el teléfono puede estar en inglés (o al revés).
    private static final String[][] ALIAS = {
        { "whatsapp business", "wa business", "whatsapp business" },
        { "wasap", "whatsapp" }, { "guasap", "whatsapp" }, { "wpp", "whatsapp" }, { "wa", "whatsapp" },
        { "feis", "facebook" }, { "feisbuk", "facebook" }, { "face", "facebook" }, { "insta", "instagram" }, { "ig", "instagram" },
        { "camara", "camera", "camara" }, { "ajustes", "settings", "ajustes", "configuracion" }, { "configuracion", "settings", "ajustes", "configuracion" },
        { "galeria", "gallery", "galeria", "photos", "fotos" }, { "fotos", "photos", "fotos", "gallery", "galeria" },
        { "mapas", "maps" }, { "navegador", "chrome", "navegador", "browser", "internet" }, { "correo", "gmail", "correo", "email" },
        { "telefono", "phone", "telefono" }, { "llamadas", "phone", "telefono" }, { "mensajes", "messages", "mensajes" },
        { "calculadora", "calculator", "calculadora" }, { "reloj", "clock", "reloj" }, { "alarma", "clock", "reloj" },
        { "calendario", "calendar", "calendario" }, { "contactos", "contacts", "contactos" }, { "archivos", "files", "archivos", "mis archivos" },
        { "tienda", "play store" }, { "la tienda", "play store" }, { "notas", "notes", "notas", "keep" }, { "tiempo", "weather", "clima" }, { "clima", "weather", "clima" },
    };

    /** Lo pedido y sus otras formas de llamarse, sin acentos y en minúsculas. */
    static List<String> formas(String pedido) {
        List<String> out = new ArrayList<>();
        String q = llano(pedido);
        if (q.isEmpty()) return out;
        out.add(q);
        String c = compacto(q);
        // también a medias: «ajus» → ajustes, «calcu» → calculadora
        for (String[] a : ALIAS) if (compacto(a[0]).equals(c) || (c.length() >= 4 && compacto(a[0]).startsWith(c))) for (int i = 1; i < a.length; i++) if (!out.contains(a[i])) out.add(a[i]);
        return out;
    }

    // Formas de decirle a la familia: si el contacto está como «Mamita», «llama a mamá» también lo encuentra
    private static final String[][] FAMILIA = {
        { "mama", "mami", "mamita", "ma", "madre", "mom", "mamacita" }, { "papa", "papi", "papito", "pa", "padre", "dad" },
        { "abuela", "abuelita", "abue", "nona", "lita" }, { "abuelo", "abuelito", "nono", "lito" },
        { "hermano", "hermanito", "mano", "bro" }, { "hermana", "hermanita", "mana", "sis" },
        { "tia", "tita" }, { "tio", "tito" }, { "esposa", "mujer", "amor", "mi amor" }, { "esposo", "marido", "amor", "mi amor" },
    };

    /** Qué tanto se parece el nombre de un contacto a quien se pidió, contando las formas familiares. */
    static int notaPersona(String nombre, String pedido) {
        int mejor = nota(nombre, pedido);
        String q = compacto(pedido);
        for (String[] g : FAMILIA) {
            boolean es = false;
            for (String f : g) if (compacto(f).equals(q)) { es = true; break; }
            if (!es) continue;
            for (String f : g) { int p = nota(nombre, f); if (p >= 78 && p - 6 > mejor) mejor = p - 6; }
        }
        if (mejor < 85 && esOtraPersona(nombre, pedido)) return 0;
        return mejor < 75 && llano(pedido).matches(".+ (?:de|del) .+") && !llano(nombre).isEmpty() ? 75 : mejor;      // trae a quien pidió y de quién es: «Papi Nati» para «el papá de Nati»
    }

    private static final java.util.Set<String> SUELTAS = new java.util.HashSet<>(java.util.Arrays.asList("de", "del", "la", "el", "los", "las", "un", "una", "mi", "mis", "su", "tu", "a", "al", "y"));
    private static final java.util.Set<String> CARINO = new java.util.HashSet<>(java.util.Arrays.asList("linda", "lindo", "hermosa", "hermoso", "bella", "querida", "querido", "mia", "mio", "preciosa", "adorada", "adorado", "celular", "cel", "casa", "movil", "whatsapp"));
    private static String[] grupo(String palabra) { for (String[] g : FAMILIA) for (String f : g) if (f.equals(palabra)) return g; return null; }
    private static boolean esta(String[] ns, String q) {
        String[] g = grupo(q);
        for (String n : ns) {
            if (n.startsWith(q) && q.length() >= 2 || clave(n).equals(clave(q)) || Math.max(n.length(), q.length()) >= 5 && distancia(n, q) <= 1) return true;
            if (g != null && grupo(n) == g) return true;
        }
        return false;
    }
    /** «La mamá de Juan» no es «Mamá», ni «Juan»; «tía Rosa» no es «Tía». Lo pedido trae a alguien más, y el nombre guardado no lo dice. */
    static boolean esOtraPersona(String nombre, String pedido) {
        String q = llano(pedido).replaceAll("^(?:(?:a|al|mi|mis|la|el|los|las|un|una) )+", ""), n = llano(nombre);
        String[] ns = n.split(" ");
        java.util.regex.Matcher m = java.util.regex.Pattern.compile("^(.+?) (?:de|del) (.+)$").matcher(q);
        if (m.matches()) {
            boolean quien = false; for (String x : m.group(1).split(" ")) if (!SUELTAS.contains(x) && esta(ns, x)) quien = true;
            if (!quien) return true;
            for (String x : m.group(2).split(" ")) if (!SUELTAS.contains(x) && !CARINO.contains(x) && !esta(ns, x)) return true;
            return false;
        }
        String[] qs = q.split(" "), g = qs.length < 2 ? null : grupo(qs[0]);
        if (g == null || grupo(compacto(n)) != g) return false;
        for (int i = 1; i < qs.length; i++) if (!SUELTAS.contains(qs[i]) && !CARINO.contains(qs[i]) && grupo(qs[i]) != g) return true;
        return false;
    }

    /** ¿Ese nombre es tal cual el que se pidió (o su forma familiar: «mamá» y «Mamita»)? Si no, se dice el nombre completo y se da tiempo de frenar. */
    static boolean esElNombre(String nombre, String pedido) {
        String q = llano(pedido).replaceAll("^(?:(?:a|al|mi|la|el) )+", "");
        return nota(nombre, q) >= 92 || grupo(q) != null && grupo(q) == grupo(compacto(nombre));
    }

    // ── Dos contactos con el mismo nombre ── Se distinguen por cómo termina su número
    private static final java.util.regex.Pattern TERMINA = java.util.regex.Pattern.compile("^(?:(.*?) ?\\b)?(?:(?:el|la|al|a la|a el|es el|es la) )?(?:que )?(?:termina|terminado|terminada|acaba|acabado|acabada)(?: con| en)?(?: el| la)? ((?:\\d+|cero|un|uno|dos|tres|cuatro|cinco|seis|siete|ocho|nueve)(?: (?:\\d+|cero|uno|dos|tres|cuatro|cinco|seis|siete|ocho|nueve))*)$");
    private static final String[] CIFRAS = { "cero", "uno", "dos", "tres", "cuatro", "cinco", "seis", "siete", "ocho", "nueve" };
    /** «Mamá terminado en 0 1 0 3» → { «mama», «0103» }; null si no habla de cómo termina el número. */
    static String[] termina(String pedido) {
        String l = llano(pedido); java.util.regex.Matcher m = TERMINA.matcher(l);
        boolean solo = l.matches("(?:(?:a|al|el|la|del) )*\\d[\\d ]{1,8}");
        if (!solo && !m.matches()) return null;
        String d = solo ? l : m.group(2); for (int i = 0; i < 10; i++) d = d.replaceAll("\\b" + CIFRAS[i] + "\\b", "" + i);
        d = d.replaceAll("\\D", ""); if (d.length() < 2 || d.length() > 7) return null;
        return new String[] { solo || m.group(1) == null ? "" : m.group(1).replaceAll("^(?:(?:a|al|el|la|mi)(?: |$))+", "").trim(), d };
    }
    /** Cómo se nombra a cada uno: «Mamá terminado en 0 1 0 3». Las cifras que hagan falta para que no queden dos iguales. */
    static java.util.List<String> distintos(String nombre, java.util.List<String> numeros) {
        for (int k = 4; ; k++) {
            java.util.List<String> l = new ArrayList<>();
            for (String x : numeros) { String d = x.replaceAll("\\D", ""); d = d.substring(Math.max(0, d.length() - k)); l.add(nombre + " terminado en " + d.replaceAll("(?<=.)(?=.)", " ")); }
            if (k >= 7 || new java.util.HashSet<>(l).size() == l.size()) return l;
        }
    }
    /** ¿Es el mismo número, con o sin el prefijo del país? */
    static boolean mismoNumero(String a, String b) {
        String x = a == null ? "" : a.replaceAll("\\D", ""), y = b == null ? "" : b.replaceAll("\\D", ""); int k = Math.min(9, Math.min(x.length(), y.length()));
        return k >= 6 && x.substring(x.length() - k).equals(y.substring(y.length() - k));
    }

    /** De 0 (nada que ver) a 100 (el mismo nombre). */
    static int nota(String nombre, String pedido) {
        String N = llano(nombre), Q = llano(pedido), n = compacto(N), q = compacto(Q);
        if (n.isEmpty() || q.isEmpty()) return 0;
        if (n.equals(q)) return 100;
        String kn = clave(n), kq = clave(q);
        if (kn.equals(kq)) return 92;
        if (q.length() >= 3 && n.startsWith(q)) return 88 - Math.min(8, (n.length() - q.length()) / 2);
        if (palabras(N, Q)) return 78;
        if (q.length() >= 3 && n.contains(q)) return 70;
        if (kq.length() >= 3 && kn.startsWith(kq)) return 68;
        int largo = Math.max(kn.length(), kq.length()), d = distancia(kn, kq);
        if (largo >= 5 && d <= 1) return 66;
        if (Math.max(n.length(), q.length()) >= 5 && distancia(n, q) <= 1) return 64;
        if (n.length() >= 4 && (" " + Q + " ").contains(" " + N + " ")) return 62;
        if (largo >= 7 && d <= 2) return 58;
        if (largo >= 10 && d <= 3) return 52;
        // nombre a medias con una letra cambiada: «espoti» → «spotify»
        if (kq.length() >= 5 && kn.length() > kq.length() && distancia(kn.substring(0, kq.length()), kq) <= 1) return 54;
        return 0;
    }

    /** La mejor nota entre lo pedido y sus otras formas de llamarse. */
    static int notaConAlias(String nombre, String pedido) {
        int mejor = 0;
        boolean primera = true;
        for (String f : formas(pedido)) {
            int p = nota(nombre, f);
            if (!primera && p > 0) p = Math.max(1, p - 3);      // lo que la persona dijo tal cual gana a su alias
            if (p > mejor) mejor = p;
            primera = false;
        }
        // «los ajustes», «mis notas»: si con el artículo no aparece, se busca sin él. «Los Simpson» se encontró antes, completa
        if (mejor < MINIMO && pedido != null) { String sin = pedido.trim().replaceFirst("(?i)^(?:los|las|mis?) +(?=\\S)", ""); if (!sin.equals(pedido.trim())) return notaConAlias(nombre, sin); }
        return mejor;
    }

    static String llano(String t) {
        return Normalizer.normalize(Normalizer.normalize(t == null ? "" : t, Normalizer.Form.NFC), Normalizer.Form.NFD)
            .replaceAll("\\p{M}+", "").toLowerCase().replaceAll("[^a-z0-9ñ]+", " ").trim();
    }

    /**
     * ¿Lo oído puede ser la cola de lo que Nexa acaba de decir, que el micrófono alcanzó a oír al abrirse? Solo cuenta el
     * final de la frase: es lo único que puede colarse. Un «no», «espera» o «cancela» nunca se descarta, porque frenan y
     * no envían nada; así, tras «…dime sí o no», el «no» de la persona siempre se oye.
     */
    static boolean eco(String oido, String dicho) {
        String a = llano(oido), b = llano(dicho);
        if (a.isEmpty() || b.isEmpty()) return false;
        if (a.matches("(?:no|nada|ya no|no gracias|mejor no|todavia no|cancela|cancelar|cancelalo|espera|esperate|para|alto|detente)(?: nexa)?")) return false;
        return b.equals(a) || b.endsWith(" " + a);
    }

    static String compacto(String t) {
        return llano(t).replace(" ", "");
    }

    // Cada palabra de lo pedido empieza, en orden, alguna palabra del nombre: «juan per» → «Juan Carlos Pérez»
    private static boolean palabras(String nombre, String pedido) {
        String[] ns = nombre.split(" "), qs = pedido.split(" ");
        int i = 0;
        for (String q : qs) {
            if (q.length() < 2 && qs.length == 1) return false;
            boolean ok = false;
            while (i < ns.length && !ok) ok = ns[i++].startsWith(q);
            if (!ok) return false;
        }
        return compacto(pedido).length() >= 3;
    }

    /** Cómo suena, más o menos, leído en español: «whatsapp» y «guasap» dan lo mismo. */
    static String clave(String t) {
        String s = compacto(t);
        s = s.replace("wh", "w").replaceAll("^gua", "wa").replaceAll("^hua", "wa").replace("ph", "f").replace("ck", "k").replace("qu", "k")
            .replace("oo", "u").replace("ou", "u").replace("ee", "i").replace("ts", "s").replace("sh", "ch")
            .replaceAll("c(?=[ei])", "s").replace("c", "k").replace("q", "k").replace("z", "s").replace("y", "i").replace("v", "b").replace("x", "ks")
            .replace("h", "").replaceAll("^es(?=[bcdfgklmnpqrst])", "s").replaceAll("ai$", "i").replaceAll("e$", "");
        return s.replaceAll("(.)\\1+", "$1");
    }

    static int distancia(String a, String b) {
        int[] antes = new int[b.length() + 1], ahora = new int[b.length() + 1];
        for (int j = 0; j <= b.length(); j++) antes[j] = j;
        for (int i = 1; i <= a.length(); i++) {
            ahora[0] = i;
            for (int j = 1; j <= b.length(); j++)
                ahora[j] = Math.min(Math.min(ahora[j - 1], antes[j]) + 1, antes[j - 1] + (a.charAt(i - 1) == b.charAt(j - 1) ? 0 : 1));
            int[] t = antes; antes = ahora; ahora = t;
        }
        return antes[b.length()];
    }
}
