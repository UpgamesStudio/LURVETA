package com.lurveta.os;

/**
 * Dónde cae cada punto de la pantalla: la óptica, el sitio de cada cámara y el panel de Nexa. Java puro (se prueba sin Android).
 * Ejes: x a la derecha, y hacia ABAJO, z al frente. Las direcciones van como tangentes (x/z, y/z). Milímetros y grados.
 */
final class Optica {
    static final double G = Math.PI / 180;

    // ── Lo que se ve la imagen ──
    /** true: gafas pantalla (su óptica ya entrega la imagen derecha). false: un celular detrás de dos lupas (visor). */
    boolean gafas = true;
    double diagonal = 46;                                   // campo de las gafas pantalla, en grados y de esquina a esquina
    double pantallaW = 146, pantallaH = 66;                 // visor: área encendida del celular acostado, mm
    double lentes = 63, alLente = 42, subeY = 0;            // visor: entre lentes, del lente a la pantalla, y corrido hacia arriba
    double k1 = .34, k2 = .55, veMax = 92;                  // visor: r' = r (1 + k1 r² + k2 r⁴), y dónde termina el lente (grados)

    // ── La cabeza y el panel ──
    double ojos = 63, calce = 1500, zoom = 1;               // entre pupilas; a qué distancia calzan las dos cámaras (mm); acercar
    double panelGrados = 37.5, panelLejos = 2500;           // ancho visto del panel de Nexa y a qué distancia parece estar

    // ── Cada cámara frente a su ojo [izquierda, derecha] ──
    final double[] cx = { 1.5, -1.5 }, cy = { -30, -30 }, cz = { 25, 25 }, rumbo = { 0, 0 }, cabeceo = { 5, 5 }, giro = { 0, 0 };
    double fx = .5457, fy = .9701;                          // foco en fracciones del ancho y del alto de la imagen de un ojo
    double c1 = 0, c2 = 0;                                  // curvatura del lente de la cámara

    /** De un punto de la mitad de un ojo (0 a 1) a la dirección en que lo ve. */
    double[] mira(int ojo, double u, double v, boolean dosImagenes) {
        if (gafas) {
            double d = Math.tan(diagonal / 2 * G), w = d * 16 / Math.hypot(16, 9), h = d * 9 / Math.hypot(16, 9);
            return new double[] { (2 * u - 1) * w, (2 * v - 1) * h };
        }
        double m = dosImagenes ? pantallaW / 2 : pantallaW, x, c;
        if (dosImagenes) { x = (ojo == 1 ? 0 : -m) + u * m; c = (ojo == 1 ? 1 : -1) * lentes / 2; } else { x = (u - .5) * m; c = 0; }
        double tx = (x - c) / alLente, ty = ((v - .5) * pantallaH + subeY) / alLente, r2 = tx * tx + ty * ty, k = 1 + k1 * r2 + k2 * r2 * r2;
        return new double[] { tx * k, ty * k };
    }

    /** Dónde está esa dirección en la imagen de la cámara de ese ojo (0 a 1). La cámara no está en el ojo: se corrige a la distancia de calce. */
    double[] enCamara(int o, double dx, double dy) {
        double x = dx / zoom * calce - cx[o], y = dy / zoom * calce - cy[o], z = calce - cz[o];
        double a = rumbo[o] * G, b = cabeceo[o] * G, g = giro[o] * G;
        double x1 = x * Math.cos(a) - z * Math.sin(a), z1 = x * Math.sin(a) + z * Math.cos(a);
        double y2 = y * Math.cos(b) - z1 * Math.sin(b), z2 = y * Math.sin(b) + z1 * Math.cos(b);
        if (z2 < 1e-3) return new double[] { -9, -9 };
        double p = x1 / z2, q = y2 / z2, xn = p * Math.cos(g) + q * Math.sin(g), yn = -p * Math.sin(g) + q * Math.cos(g);
        double r2 = xn * xn + yn * yn, k = 1 + c1 * r2 + c2 * r2 * r2;
        return new double[] { fx * xn * k + .5, fy * yn * k + .5 };
    }

    /** Dónde está esa dirección en el panel de Nexa (0 a 1). `plano`: los dos ojos ven la misma imagen, sin profundidad. */
    double[] enPanel(int o, double dx, double dy, boolean plano) {
        double w = 2 * panelLejos * Math.tan(panelGrados / 2 * G), h = w * Hud.H / Hud.W;
        double x = dx * panelLejos + (plano ? 0 : (o == 1 ? 1 : -1) * ojos / 2);
        return new double[] { x / w + .5, dy * panelLejos / h + .5 };
    }

    static final int POR_PUNTO = 7;                         // x, y, cámara u v, panel u v, luz

    /** Una malla de n × n cuadros para un ojo: x va de -1 a 1 en toda la pantalla si hay dos imágenes. */
    float[] malla(int ojo, int n, boolean dosImagenes) {
        float[] m = new float[(n + 1) * (n + 1) * POR_PUNTO]; int k = 0; double lim = Math.tan(veMax / 2 * G);
        for (int j = 0; j <= n; j++) for (int i = 0; i <= n; i++) {
            double u = (double) i / n, v = (double) j / n; double[] d = mira(ojo, u, v, dosImagenes), c = enCamara(ojo, d[0], d[1]), p = enPanel(ojo, d[0], d[1], !dosImagenes);
            m[k++] = (float) (dosImagenes ? (ojo == 1 ? u : u - 1) : 2 * u - 1); m[k++] = (float) (1 - 2 * v);
            m[k++] = (float) c[0]; m[k++] = (float) c[1]; m[k++] = (float) p[0]; m[k++] = (float) p[1];
            m[k++] = gafas || !dosImagenes ? 1 : (float) Math.max(0, Math.min(1, (lim - Math.hypot(d[0], d[1])) / .06));
        }
        return m;
    }
    static short[] triangulos(int n) {
        short[] t = new short[n * n * 6]; int k = 0;
        for (int j = 0; j < n; j++) for (int i = 0; i < n; i++) { int a = j * (n + 1) + i, b = a + 1, c = a + n + 1, d = c + 1; for (int x : new int[] { a, c, b, b, c, d }) t[k++] = (short) x; }
        return t;
    }
}
