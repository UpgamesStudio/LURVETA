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
        return mejor;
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
