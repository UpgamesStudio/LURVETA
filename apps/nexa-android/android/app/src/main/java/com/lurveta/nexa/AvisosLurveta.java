package com.lurveta.nexa;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * 0.7: qué hacer con los avisos de Lurveta que faltan por decir. Java puro: pruebas/AvisosLurvetaPrueba.java. Lo usa LurvetaNexa.
 *
 * El cursor es lo único que queda guardado y solo avanza cuando los avisos se dicen (o cuando ya no queda ninguno por decir). Mientras no se
 * puedan decir (bloqueado, en llamada, en silencio, hablando), la siguiente consulta los vuelve a traer junto con los nuevos: así no se pierde
 * ninguno, salen en un solo grupo, siguen ahí tras un reinicio y sus textos no quedan guardados en el celular.
 */
final class AvisosLurveta {
    enum Paso { SOLTAR, ESPERAR, AVISAR, MIRAR, DECIR }
    /** Lo consultado hace más de esto se vuelve a mirar antes de decirlo: pudo leerlo en la app mientras tanto. */
    static final long FRESCO = 15000;
    private static final long HOLGURA = 5000;                 // el aviso se escribe un momento después del comentario

    private long avisado = Long.MIN_VALUE;                    // para cuál cursor ya se dijo «Te llegó algo de Lurveta»
    private final Map<String, Long> oidos = new LinkedHashMap<>();   // comentarios y mensajes que la persona ya pidió y oyó: de quién, y hasta cuándo

    /**
     * Qué hacer con un grupo ya consultado. desde: el cursor con que se pidió; cursor: el de ahora; sigue: los avisos están encendidos y la cuenta es
     * la misma; edad: hace cuánto se consultó. Si el cursor ya es otro, esos avisos se dijeron por otro camino.
     */
    synchronized Paso paso(long desde, long cursor, boolean sigue, boolean llamada, boolean bloqueado, long edad) {
        if (!sigue || desde != cursor) return Paso.SOLTAR;
        if (llamada) return Paso.ESPERAR;
        if (bloqueado) { if (avisado == desde) return Paso.ESPERAR; avisado = desde; return Paso.AVISAR; }
        return edad > FRESCO ? Paso.MIRAR : Paso.DECIR;
    }

    /** ¿Este aviso todavía hay que decirlo? No si lo leyó en la app, ni si habla de un comentario o de un mensaje que ya le leí. */
    synchronized boolean falta(boolean leido, String tipo, String titulo, String quien, String donde, String fecha) {
        if (leido) return false;
        String de = "comentario".equals(tipo) ? clave(quien, donde) : "sistema".equals(tipo) && titulo.startsWith("Mensaje de @") ? clave(quien, "") : null;
        Long oido = de == null ? null : oidos.get(de);
        long t = ms(fecha);
        return oido == null || t == 0 || t > oido + HOLGURA;
    }
    /** Le leí un comentario de esa persona en esa publicación, o sus mensajes (donde vacío). */
    synchronized void oyo(String quien, String donde, String fecha) {
        long t = ms(fecha);
        if (t == 0 || quien == null || quien.isEmpty()) return;
        if (oidos.size() > 200) oidos.clear();
        Long antes = oidos.get(clave(quien, donde));
        if (antes == null || antes < t) oidos.put(clave(quien, donde), t);
    }
    synchronized void otraCuenta() { avisado = Long.MIN_VALUE; oidos.clear(); }

    /** Lo que queda en el celular sobre las cuentas: la huella de la última y si cada una tenía los avisos prendidos. Nunca el usuario. */
    private static final String NADIE = "-";
    interface Guardado { String lee(String que); void pon(String que, String vale); }
    /**
     * La cuenta abierta, por su huella. null si es la misma de antes. Si entró otra: si para ella van prendidos los avisos, que es como los dejó la
     * última vez que estuvo aquí, o apagados si es nueva. `prendidos`: cómo están ahora, que es de la anterior. La primera vez que se mira (se acaba de
     * actualizar a esta versión) no hay anterior: si hay una sesión abierta, sigue como estaba; si no la hay (`de` vacío), no se sabe de quién era el
     * ajuste, así que se apagan y la que entre primero empieza de cero. Después, cerrar la sesión no cambia nada.
     */
    synchronized Boolean entra(String de, boolean prendidos, Guardado g) {
        String antes = g.lee("de");
        if (de.isEmpty()) { if (!antes.isEmpty()) return null; g.pon("de", NADIE); return false; }
        if (de.equals(antes)) return null;
        if (!antes.isEmpty() && !antes.equals(NADIE)) g.pon("voz_" + antes, prendidos ? "1" : "");
        g.pon("de", de);
        if (antes.isEmpty()) return null;
        otraCuenta();
        return "1".equals(g.lee("voz_" + de));
    }

    private static String clave(String quien, String donde) { return quien.toLowerCase(java.util.Locale.ROOT) + "|" + (donde == null ? "" : donde); }
    /** «2026-12-26T17:32:26.123Z» en milisegundos; 0 si no es una fecha. */
    static long ms(String iso) {
        if (iso == null || !iso.matches("\\d{4}-\\d\\d-\\d\\dT\\d\\d:\\d\\d:\\d\\d(?:\\.\\d{1,3})?Z")) return 0;
        try {
            java.text.SimpleDateFormat f = new java.text.SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss", java.util.Locale.ROOT); f.setTimeZone(java.util.TimeZone.getTimeZone("UTC"));
            int p = iso.indexOf('.');
            return f.parse(iso.substring(0, 19)).getTime() + (p < 0 ? 0 : Integer.parseInt((iso.substring(p + 1, iso.length() - 1) + "00").substring(0, 3)));
        } catch (Exception e) { return 0; }
    }
}
