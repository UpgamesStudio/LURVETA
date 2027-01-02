package com.lurveta.nexa;

/**
 * 0.7.2: cada cuánto puede volver a abrir el micrófono el oído de «nexa». Sin Android, para probarlo con un reloj de mentira.
 *
 * El oído es educado: si otra app graba, suelta el micrófono. Pero dos oídos educados a la vez (dos Nexa instaladas, o Nexa y
 * otro asistente que hace lo mismo) pueden soltarlo y volver a abrirlo los dos al mismo tiempo, y mientras más tarda el celular
 * en anotar quién graba, más se repite. En un micrófono que falla pasa igual: abrir, fallar y volver a abrir enseguida.
 *
 * La regla: si una apertura duró poco, la siguiente espera más, y esa espera se cuenta con el micrófono libre todo el rato. Un
 * poco de azar hace que dos que esperan no despierten juntos. Si se queda abierto un rato largo, todo vuelve a lo normal.
 */
final class TurnoMicro {
    /** Lo de siempre: tras hablar, dictar o una llamada, vuelve a oír enseguida. */
    static final long ENSEGUIDA = 400;
    /** Una apertura que duró esto o más fue buena. */
    static final long BUENA = 20000;
    private static final long[] TRAS_OTRA_APP = { 1000, 3000, 8000, 20000, 45000, 90000 };
    private static final long[] TRAS_FALLA = { 3000, 6000, 15000, 30000, 60000, 120000 };
    /** Tras esta cantidad de aperturas cortas seguidas, alguien le está quitando el micrófono una y otra vez. */
    static final int PELEA = 4;

    /** Por qué se cerró: porque Nexa o una llamada lo necesitaban, porque otra app graba, o porque el micrófono falló. */
    enum Cierre { PROPIO, OTRA_APP, FALLA }

    private volatile int cortas;
    private long espera = ENSEGUIDA, libreDesde = -1;
    private final java.util.ArrayDeque<Long> aperturas = new java.util.ArrayDeque<>();

    /** Aperturas cortas seguidas. */
    int cortas() { return cortas; }
    boolean pelea() { return cortas >= PELEA; }
    long espera() { return espera; }

    /** Lleva abierto un rato bueno: lo de antes ya no cuenta. */
    void seQuedo() { cortas = 0; }

    void abrio(long ahora) {
        libreDesde = -1;
        aperturas.addLast(ahora);
        while (aperturas.size() > 2000 || ahora - aperturas.peekFirst() > 3600000) aperturas.removeFirst();
    }
    /** Cuántas veces se abrió en la última hora: lo que dice si en un celular parpadea. */
    int enLaHora(long ahora) { int n = 0; for (long t : aperturas) if (ahora - t <= 3600000) n++; return n; }

    /** azar: de 0 a 1. */
    void cerro(Cierre por, long duro, double azar) {
        libreDesde = -1;
        if (duro >= BUENA) cortas = 0;
        if (por == Cierre.PROPIO) { espera = ENSEGUIDA; return; }      // lo pidió la propia Nexa o una llamada: no es pelea ni la borra
        cortas++;
        long[] escala = por == Cierre.FALLA ? TRAS_FALLA : TRAS_OTRA_APP;
        long base = escala[Math.min(cortas, escala.length) - 1];
        espera = base + (long) (base * Math.max(0, Math.min(1, azar)));
    }

    /** ¿Ya puede abrirlo? Se pregunta en cada vistazo con el micrófono libre; si en medio estuvo ocupado, la cuenta empieza otra vez. */
    boolean puede(boolean libre, long ahora) {
        if (!libre) { libreDesde = -1; return false; }
        if (libreDesde < 0) libreDesde = ahora;
        return ahora - libreDesde >= espera;
    }
}
