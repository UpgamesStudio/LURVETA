package com.lurveta.os;

import java.awt.image.BufferedImage;
import java.util.stream.IntStream;

/** Un cuarto inventado (mesa, taza, manzana, planta y ventana) para probar la vista sin cámara. Milímetros; y hacia abajo, z al frente. */
final class Escena {
    static final double[] MANZANA = { 20, 88, 700 }, TAZA = { -130, 81, 760 };
    private static double len(double x, double y, double z) { return Math.sqrt(x * x + y * y + z * z); }
    private static double caja(double x, double y, double z, double a, double b, double c, double r) { double q = Math.abs(x) - a, w = Math.abs(y) - b, e = Math.abs(z) - c; return len(Math.max(q, 0), Math.max(w, 0), Math.max(e, 0)) + Math.min(Math.max(q, Math.max(w, e)), 0) - r; }
    private static double cil(double x, double y, double z, double r, double h, double k) { double q = Math.hypot(x, z) - r + k, w = Math.abs(y) - h + k; return Math.min(Math.max(q, w), 0) + Math.hypot(Math.max(q, 0), Math.max(w, 0)) - k; }

    /** distancia y material */
    private static double[] mundo(double x, double y, double z) {
        double d = 1300 - y, m = 1;                                                     // piso
        double q = 3200 - z; if (q < d) { d = q; m = 2; }                               // pared del fondo
        q = Math.min(x + 1700, 1900 - x); if (q < d) { d = q; m = 2; }                  // paredes
        q = y + 1250; if (q < d) { d = q; m = 3; }                                      // techo
        q = caja(x - 20, y - 144, z - 900, 620, 14, 330, 6); if (q < d) { d = q; m = 4; }
        for (int i = 0; i < 4; i++) { q = cil(x - 20 - (i % 2 == 0 ? -560 : 560), y - 646, z - 900 - (i < 2 ? -270 : 270), 22, 490, 4); if (q < d) { d = q; m = 4; } }
        double tx = x - TAZA[0], ty = y - TAZA[1], tz = z - TAZA[2];
        q = Math.max(cil(tx, ty, tz, 40, 46, 6), -cil(tx, ty + 8, tz, 35, 46, 4)); q = Math.min(q, Math.hypot(Math.hypot(tx + 44, ty) - 22, tz) - 6); if (q < d) { d = q; m = 5; }
        q = cil(tx, ty + 32, tz, 35, 2, 1); if (q < d) { d = q; m = 6; }
        double ax = x - MANZANA[0], ay = y - MANZANA[1], az = z - MANZANA[2]; q = len(ax, ay * 1.06, az) - 38 + 9 * Math.exp(-(ax * ax + az * az) / 160) * (ay < 0 ? 1 : 0); if (q < d) { d = q; m = 7; }
        q = cil(ax - 2, ay + 38, az, 2, 13, 1); if (q < d) { d = q; m = 8; }
        double px = x - 175, py = y - 51, pz = z - 960; q = cil(px, py - 25, pz, 58 - py * .12, 54, 8); if (q < d) { d = q; m = 9; }
        for (int i = 0; i < 9; i++) { double a = i * 2.4, r = 24 + 9 * (i % 3), hx = px - Math.cos(a) * r * 1.7, hz = pz - Math.sin(a) * r * 1.7, hy = py + 95 + i * 13; double u = hx * Math.cos(a) + hz * Math.sin(a), w = -hx * Math.sin(a) + hz * Math.cos(a); double uy = hy * .8 + u * .6, uu = u * .8 - hy * .6; q = (len(uu / 58, uy / 9, w / 25) - 1) * 8; if (q < d) { d = q; m = 10; } }
        q = caja(x + 520, y + 260, z - 3190, 640, 520, 8, 4); if (q < d) { d = q; m = 11; }   // ventana
        q = Math.min(caja(x + 520, y + 260, z - 3170, 12, 520, 12, 3), caja(x + 520, y + 220, z - 3170, 640, 12, 12, 3)); if (q < d) { d = q; m = 12; }
        q = caja(x - 1050, y - 330, z - 3180, 380, 970, 30, 4); if (q < d) { d = q; m = 13; }  // puerta
        return new double[] { d, m };
    }
    private static double h(double x, double y) { double s = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453; return s - Math.floor(s); }
    private static double[] color(double m, double x, double y, double z) {
        switch ((int) m) {
            case 1: { double k = Math.floor(x / 190), v = .9 + .12 * h(k, Math.floor((z + k * 300) / 900)) + .03 * Math.sin(x * .12 + 3 * Math.sin(z * .004)); return new double[] { .43 * v, .29 * v, .19 * v }; }
            case 2: return new double[] { .74, .71, .66 }; case 3: return new double[] { .85, .84, .82 };
            case 4: { double v = .92 + .08 * Math.sin(x * .05 + 2.5 * Math.sin(z * .012 + x * .004)); return new double[] { .62 * v, .44 * v, .28 * v }; }
            case 5: return new double[] { .92, .90, .86 }; case 6: return new double[] { .16, .08, .04 }; case 7: return new double[] { .72, .10 + .10 * Math.max(0, Math.sin(Math.atan2(z - 700, x - 20) * 5)), .07 };
            case 8: return new double[] { .25, .16, .08 }; case 9: return new double[] { .82, .45, .30 }; case 10: return new double[] { .17, .42, .17 };
            case 12: return new double[] { .9, .9, .88 }; default: return new double[] { .50, .36, .25 };
        }
    }
    /** Lo que se ve desde `o` en la dirección (dx, dy, 1). */
    static int ver(double ox, double oy, double oz, double dx, double dy, double dz) {
        double n = len(dx, dy, dz); dx /= n; dy /= n; dz /= n; double t = 5; double[] w = null;
        for (int i = 0; i < 160; i++) { w = mundo(ox + dx * t, oy + dy * t, oz + dz * t); if (w[0] < .12 + t * 1e-4) break; t += w[0] * .8; if (t > 9000) break; }
        double x = ox + dx * t, y = oy + dy * t, z = oz + dz * t; if (w[1] == 11) { double v = Math.max(0, Math.min(1, (y + 780) / 1040)), cerro = -40 + 60 * Math.sin(x * .006) + 25 * Math.sin(x * .017); return y > cerro ? rgb(.30 + .1 * v, .46, .32) : rgb(.62 + .3 * v, .80 + .12 * v, .96); }
        double e = .6, d0 = w[0], nx = mundo(x + e, y, z)[0] - d0, ny = mundo(x, y + e, z)[0] - d0, nz = mundo(x, y, z + e)[0] - d0, k = len(nx, ny, nz); nx /= k; ny /= k; nz /= k;
        double lx = -.42, ly = -.72, lz = -.30, q = len(lx, ly, lz); lx /= q; ly /= q; lz /= q; double s = 1, tt = 8; for (int i = 0; i < 40 && tt < 1500; i++) { double a = mundo(x + lx * tt, y + ly * tt, z + lz * tt)[0]; s = Math.min(s, 9 * a / tt); if (s < .01) break; tt += Math.max(6, a); }
        double ao = 0; for (int i = 1; i < 5; i++) { double g = i * 16; ao += (g - mundo(x + nx * g, y + ny * g, z + nz * g)[0]) / Math.pow(2, i) / 16; } ao = Math.max(.25, 1 - .75 * ao);
        double dif = Math.max(0, nx * lx + ny * ly + nz * lz) * Math.max(0, s), cielo = .5 - .5 * ny, ven = Math.max(0, nz * .6 - nx * .2) * .0 + Math.max(0, -nz) * .06, l = .30 * ao * (.55 + .45 * cielo) + .85 * dif + ven;
        double rx = dx - 2 * (dx * nx + dy * ny + dz * nz) * nx, ry = dy - 2 * (dx * nx + dy * ny + dz * nz) * ny, rz = dz - 2 * (dx * nx + dy * ny + dz * nz) * nz, br = (w[1] == 5 || w[1] == 7 || w[1] == 9 ? .5 : .05) * Math.pow(Math.max(0, rx * lx + ry * ly + rz * lz), 28) * s;
        double[] c = color(w[1], x, y, z); return rgb(c[0] * l * 1.06 + br, c[1] * l + br, c[2] * l * .93 + br);
    }
    private static int g(double v) { v = Math.max(0, v); v = v * 1.35 / (1 + v * .55); return (int) Math.min(255, 255 * Math.pow(Math.min(1, v), 1 / 2.1)); }
    private static int rgb(double r, double g, double b) { return 0xFF000000 | g(r) << 16 | g(g) << 8 | g(b); }

    /** Lo que daría la cámara estéreo: las dos imágenes, una al lado de la otra. Misma óptica que Optica.enCamara, al revés. */
    static BufferedImage camara(Optica o, int w, int h) {
        BufferedImage im = new BufferedImage(w * 2, h, BufferedImage.TYPE_INT_RGB);
        IntStream.range(0, h).parallel().forEach(j -> { for (int e = 0; e < 2; e++) for (int i = 0; i < w; i++) {
            double p = ((i + .5) / w - .5) / o.fx, q = ((j + .5) / h - .5) / o.fy, b = o.cabeceo[e] * Optica.G;
            double y = q * Math.cos(b) + Math.sin(b), z = -q * Math.sin(b) + Math.cos(b);       // la cámara mira un poco hacia abajo
            im.setRGB(e * w + i, j, ver((e == 1 ? 1 : -1) * o.ojos / 2 + o.cx[e], o.cy[e], o.cz[e], p, y, z));
        } });
        return im;
    }
    /** Lo que ve ese ojo a través de unas gafas transparentes. */
    static BufferedImage ojo(Optica o, int e, int w, int h) {
        BufferedImage im = new BufferedImage(w, h, BufferedImage.TYPE_INT_RGB);
        IntStream.range(0, h).parallel().forEach(j -> { for (int i = 0; i < w; i++) { double[] d = o.mira(e, (i + .5) / w, (j + .5) / h, true); im.setRGB(i, j, ver((e == 1 ? 1 : -1) * o.ojos / 2, 0, 0, d[0], d[1], 1)); } });
        return im;
    }
}
