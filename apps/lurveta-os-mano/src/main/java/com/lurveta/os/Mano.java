package com.lurveta.os;

/**
 * De los 21 puntos de la mano a algo que se puede usar: dónde apunta y si junta el pulgar y el índice (pellizco).
 * No sabe de Android ni de cámaras: así se prueba en el computador y sirve igual en el celular y en las gafas.
 */
final class Mano {
    static final int MUNECA = 0, PULGAR = 4, INDICE_BASE = 5, INDICE = 8, MEDIO_BASE = 9, MENIQUE_BASE = 17, PUNTOS = 21;
    /** Se cierra por debajo de una medida y se abre por encima de otra mayor: si no, tiembla en el borde. */
    static final double CIERRA = .30, ABRE = .45;
    static final long SEGUROS = 40, PIERDE = 250, TOQUE = 450, ATRAS = 120;
    static final double QUIETO = .045;

    interface Oye {
        /** Pellizco corto sin mover: elegir. */ default void toca(double x, double y) { }
        /** Pellizco que se mueve o se sostiene: agarrar lo que hay en ese punto. */ default void agarra(double x, double y) { }
        default void mueve(double x, double y) { }
        /** fue = false si la mano se perdió: lo agarrado queda donde estaba y no se elige nada. */ default void suelta(double x, double y, boolean fue) { }
    }

    private final Oye oye; private final Filtro fx = new Filtro(), fy = new Filtro();
    private boolean hay, cerrada, agarrando, firme; private long visto = -1, cambio = -1, desde; private double x, y, x0, y0, medida = 1;
    /** Los últimos puntos: al cerrar los dedos el cursor se corre, así que se elige donde estaba un instante antes. */
    private final double[][] antes = new double[16][3]; private int n;

    Mano(Oye o) { oye = o; }
    boolean hay() { return hay; } boolean cerrada() { return cerrada; } boolean agarrando() { return agarrando; }
    double x() { return x; } double y() { return y; }
    /** Separación de los dedos medida en palmas: 0 juntos, cerca de 1 abiertos. */
    double medida() { return medida; }

    /**
     * p: x,y,z de cada punto, en fracciones de la imagen (z en la escala de x, como los da el detector); ancho y alto de la imagen;
     * t en milisegundos. p nulo = no se ve ninguna mano.
     */
    void llega(float[] p, int ancho, int alto, long t) {
        if (ultimo >= 0 && t > ultimo) paso += .3 * (Math.min(t - ultimo, 600) - paso); ultimo = t;
        if (p == null || p.length < PUNTOS * 3) { sinMano(t); return; }
        for (float v : p) if (Float.isNaN(v) || Float.isInfinite(v)) { sinMano(t); return; }
        double palma = Math.max(lejos(p, MUNECA, MEDIO_BASE, ancho, alto), 1.35 * lejos(p, INDICE_BASE, MENIQUE_BASE, ancho, alto));
        if (palma < ancho * .03) { sinMano(t); return; }        // una mano al fondo del cuarto no manda
        if (hay && t - visto > espera()) perder();
        double cx = (p[PULGAR * 3] + p[INDICE * 3]) / 2, cy = (p[PULGAR * 3 + 1] + p[INDICE * 3 + 1]) / 2;
        if (!hay) { fx.nuevo(); fy.nuevo(); n = 0; hay = true; firme = false; cambio = -1; }
        x = fx.pasa(cx, t); y = fy.pasa(cy, t); visto = t; medida = lejos(p, PULGAR, INDICE, ancho, alto) / palma;
        double[] a = antes[n++ % antes.length]; a[0] = x; a[1] = y; a[2] = t;

        boolean quiere = cerrada ? medida < ABRE : medida < CIERRA;
        // Una mano que entra ya cerrada (un puño, algo agarrado) no elige nada hasta que se abra una vez
        if (!firme) { if (medida > ABRE) firme = true; return; }
        if (quiere == cerrada) cambio = -1; else if (cambio < 0) cambio = t; else if (t - cambio >= SEGUROS) { cambio = -1; if (quiere) cerrar(t); else abrir(t); }
        if (cerrada && !agarrando && (Math.hypot(x - x0, (y - y0) * alto / ancho) > QUIETO || t - desde > TOQUE)) { agarrando = true; oye.agarra(x0, y0); }
        if (cerrada && agarrando) oye.mueve(x, y);
    }

    private void cerrar(long t) { cerrada = true; agarrando = false; desde = t; double[] b = hace(t - ATRAS); x0 = b[0]; y0 = b[1]; }
    private void abrir(long t) { cerrada = false; if (agarrando) { double[] b = hace(t - ATRAS); agarrando = false; oye.suelta(b[0], b[1], true); } else oye.toca(x0, y0); }
    private double[] hace(long t) { double[] m = null; for (int i = Math.max(0, n - antes.length); i < n; i++) { double[] a = antes[i % antes.length]; if (m == null || a[2] <= t) m = a; } return m.clone(); }
    /** Un cuadro sin mano no la da por perdida: el detector parpadea. */
    private void sinMano(long t) { if (hay && t - visto > espera()) perder(); }
    /** En un celular lento o caliente pasan más de 250 ms entre una mirada y otra: ahí la mano no se ha perdido, es que no se ha mirado. */
    private long ultimo = -1; private double paso = 33; private long espera() { return Math.max(PIERDE, (long) Math.min(900, paso * 2.5)); }
    void perder() { boolean a = agarrando; hay = cerrada = agarrando = firme = false; cambio = -1; medida = 1; if (a) oye.suelta(x, y, false); }

    static double lejos(float[] p, int a, int b, int w, int h) { double dx = (p[a * 3] - p[b * 3]) * w, dy = (p[a * 3 + 1] - p[b * 3 + 1]) * h, dz = (p[a * 3 + 2] - p[b * 3 + 2]) * w; return Math.sqrt(dx * dx + dy * dy + dz * dz); }

    /** Filtro «one euro»: quieto no tiembla, rápido no se queda atrás. */
    static final class Filtro {
        private double v, d; private long t; private boolean hay; private static final double MIN = 1.4, BETA = 9, DC = 1;
        void nuevo() { hay = false; }
        double pasa(double x, long ahora) {
            if (!hay) { hay = true; v = x; d = 0; t = ahora; return v; }
            double s = Math.max(.001, (ahora - t) / 1000.); t = ahora; d += alfa(DC, s) * ((x - v) / s - d); v += alfa(MIN + BETA * Math.abs(d), s) * (x - v); return v;
        }
        private static double alfa(double corte, double s) { double r = 1 / (2 * Math.PI * corte); return 1 / (1 + r / s); }
    }
}
