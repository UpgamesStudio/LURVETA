package com.lurveta.nexa;

import java.util.Locale;

/**
 * 0.6.7: las actualizaciones de Nexa (Java puro, sin Android). Qué cuenta como versión nueva, cuándo una versión vieja
 * deja de poder usarse y qué se le cree al servidor. Lo que el servidor dice es un dato: con él solo se decide si hay
 * algo que descargar; lo que se instala lo decide la comprobación del archivo (tamaño, SHA-256, paquete, versión y la
 * misma firma de la app instalada), que hace ActualizarNexa. El servidor nunca puede hacer que se instale otra cosa.
 */
final class Version {
    private Version() {}

    static final long TOPE_BYTES = 200L * 1024 * 1024;
    /** Lo que se le cree a una consulta para bloquear: si la última que salió bien es más vieja, no se bloquea. */
    static final long VALE_PARA_BLOQUEAR = 48L * 3600 * 1000;

    static final class Info {
        int codigo, minimo;
        long bytes;
        String nombre = "", sha256 = "", cambios = "";
    }

    /** Lo que dijo GET /nexus/app/version, validado campo por campo; null si algo no cuadra (ActualizarNexa lee el JSON). */
    static Info crear(int codigo, String nombre, String sha256, long bytes, String cambios, int minimo) {
        Info i = new Info();
        i.codigo = codigo; i.minimo = Math.max(0, minimo); i.bytes = bytes;
        i.nombre = nombre == null ? "" : nombre.trim();
        i.sha256 = sha256 == null ? "" : sha256.trim().toLowerCase(Locale.ROOT);
        i.cambios = limpio(cambios);
        if (i.codigo < 1 || i.codigo > 2_000_000_000) return null;
        if (!i.nombre.matches("\\d{1,3}(?:\\.\\d{1,3}){1,3}")) return null;
        if (!i.sha256.matches("[0-9a-f]{64}")) return null;
        if (i.bytes < 1024 || i.bytes > TOPE_BYTES) return null;
        return i;
    }

    /** Lo que cambió, para decirlo en voz alta: una o dos frases, sin enlaces ni signos raros. */
    static String limpio(String t) {
        String s = (t == null ? "" : t).replaceAll("https?://\\S+", "").replaceAll("[<>`\\\\{}\\[\\]|*_#]", " ").replaceAll("[\\u0000-\\u001f\\u007f]", " ").replaceAll("\\s+", " ").trim();
        if (s.length() > 240) { int c = s.lastIndexOf('.', 240); s = c > 60 ? s.substring(0, c + 1) : s.substring(0, 239) + "…"; }
        return s;
    }

    static boolean hayNueva(int instalada, Info i) { return i != null && i.codigo > instalada; }

    /** El mínimo nunca pasa de la versión que de verdad está publicada: así nadie queda por fuera. */
    static int minimoReal(Info i) { return i == null ? 0 : Math.min(i.minimo, i.codigo); }

    /**
     * ¿Esta versión ya no se puede usar? Solo con una consulta que salió bien hace poco y la última que se intentó también
     * salió bien: sin internet o con el servidor caído no se bloquea.
     */
    static boolean bloquea(int instalada, Info i, long consultadaEn, boolean ultimaBien, long ahora) {
        if (i == null || !ultimaBien || consultadaEn <= 0 || ahora - consultadaEn > VALE_PARA_BLOQUEAR || ahora < consultadaEn - 60000) return false;
        return instalada < minimoReal(i);
    }

    /** Lo que se puede pedir con una versión bloqueada: actualizar, la emergencia y saber la hora. */
    static boolean sirveBloqueada(String tipo) {
        return tipo != null && tipo.matches("actualizar|emergencia|sos|decir");
    }

    /** «Hay una versión nueva de Nexa, la 0.6.8. Trae: … ¿La instalo?» */
    static String avisoNueva(Info i, boolean obligatoria) {
        String t = (obligatoria ? "Esta versión de Nexa ya no se puede usar: hay que pasar a la " : "Hay una versión nueva de Nexa, la ") + i.nombre + ".";
        if (!i.cambios.isEmpty()) t += " Trae: " + i.cambios + (i.cambios.matches(".*[.!?…]$") ? "" : ".");
        return t + " ¿La instalo?";
    }

    /** La obligatoria deja sin respuestas: el número de emergencias va antes de la pregunta. */
    static String conNumero(String aviso, String linea) { return aviso.replaceFirst("( ¿La instalo\\?)?$", java.util.regex.Matcher.quoteReplacement(" " + linea) + "$1"); }

    /** Megas, para decirlo: «23 MB». */
    static String megas(long b) { return Math.max(1, Math.round(b / 1048576.0)) + " MB"; }

    /** «Hex» de un resumen SHA-256. */
    static String hex(byte[] d) {
        StringBuilder b = new StringBuilder();
        for (byte x : d) b.append(String.format(Locale.ROOT, "%02x", x & 0xff));
        return b.toString();
    }
}
