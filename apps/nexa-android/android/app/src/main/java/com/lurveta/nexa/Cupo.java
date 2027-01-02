package com.lurveta.nexa;

/**
 * 0.7: la IA de Lurveta se quedó sin cupo (429 IA_SIN_CUPO). No es el límite de la persona ni lo arregla un plan: se dice una vez, con lo
 * que sí sigue funcionando, y no se busca otro camino con IA. Lo que Nexa hace sola en segundo plano (contestar por ti) descansa: un minuto
 * si fue el límite del minuto, diez si fue el del día o una pausa. Lo que pide la persona sí se intenta: una vez por pedido.
 * Java puro, sin Android: pruebas/CupoPrueba.java. Quien lo llena es Red.
 */
final class Cupo {
    private Cupo() {}
    static final String CODIGO = "IA_SIN_CUPO";
    static final String MINUTO = "Hay mucha gente hablando conmigo ahora mismo. Prueba otra vez en un minuto.",
        DIA = "Por ahora se me acabó la inteligencia artificial. Es el límite de todo Lurveta, no el tuyo. Llamar, abrir tus apps, los recordatorios y la emergencia siguen funcionando.";
    private static volatile long descansaHasta;

    static boolean esIA(String ruta) { return ruta != null && ruta.matches("/nexus/(?:plan|manos|pantalla|asistir|atender|chat)"); }
    static boolean es(int status, String code) { return status == 429 && CODIGO.equals(code); }
    /** Lo que contestó el servidor en una ruta con IA. */
    static void vio(String ruta, int status, String code, String limite, long ahora) {
        if (!esIA(ruta)) return; if (es(status, code)) descansaHasta = ahora + ("minuto".equals(limite) ? 60000L : 600000L); else if (status >= 200 && status < 300) descansaHasta = 0;
    }
    /** ¿Descansa lo que Nexa hace sola? Lo que pide la persona no pregunta aquí. */
    static boolean descansa(long ahora) { return ahora < descansaHasta; }
    /** Lo que se dice: el texto del servidor si vino, sin nada que venda ni direcciones; si no, el de aquí. */
    static String aviso(String error, String limite) {
        String e = error == null ? "" : error.replaceAll("\\s+", " ").trim(), l = Parecido.llano(e);
        if (e.length() < 8 || e.length() > 400 || e.matches("(?i).*(?:https?:|www\\.).*") || l.matches(".*\\b(?:compra\\w*|premium|avanzado|suscri\\w*|mejora tu plan|cambia de plan|lurs)\\b.*")) return "minuto".equals(limite) ? MINUTO : DIA;
        return e;
    }
    /** ¿Sin esa ruta la persona se queda sin respuesta? Entonces el aviso termina con el número de emergencias. */
    static String conNumero(String ruta, String aviso, String linea) { aviso = LineasPais.alDia(aviso, linea); return ruta.matches("/nexus/(?:plan|manos|chat)") && !aviso.contains("Si estás en peligro, ") ? aviso + " " + linea : aviso; }
    static void olvida() { descansaHasta = 0; }
}
