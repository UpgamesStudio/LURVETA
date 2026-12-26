package com.lurveta.os;

import java.util.ArrayList;
import java.util.List;
import java.util.Random;

/** El juego: puntos ámbar que dan vueltas por el cuarto; se atrapan con los dedos y se llevan al aro. Original de Lurveta. Sin Android. */
final class Puntos {
    static final long DURA = 40_000; static final int VIVOS = 5; static final double ARO = .27, DEDOS = .085, ALTO = .145, BAJO = .85;   // entre el reloj del juego y «Salir»
    static final class P { double x, y, vx, vy, r; boolean cogido; }
    final List<P> puntos = new ArrayList<>(); final double cx = .5, cy = .35, forma; private final Random azar; private long queda = DURA; private int hechos; private P en;
    /** forma: alto entre ancho de la pantalla, para que el aro sea redondo. */
    Puntos(long semilla, double forma) { azar = new Random(semilla); this.forma = forma; for (int i = 0; i < VIVOS; i++) puntos.add(nace()); }
    int hechos() { return hechos; } long queda() { return queda; } boolean acabo() { return queda <= 0; } P cogido() { return en; }
    private P nace() { P p = new P(); do { p.x = .08 + azar.nextDouble() * .84; p.y = .16 + azar.nextDouble() * .66; } while (alAro(p.x, p.y) < ARO + .06); double g = azar.nextDouble() * 6.2832, v = .05 + .008 * Math.min(12, hechos); p.vx = Math.cos(g) * v; p.vy = Math.sin(g) * v / forma; p.r = .018 + azar.nextDouble() * .014; return p; }
    private double alAro(double x, double y) { return Math.hypot(x - cx, (y - cy) * forma); }
    void pasa(long ms) {
        if (acabo()) return; ms = Math.max(0, Math.min(ms, 100)); queda = Math.max(0, queda - ms); double s = ms / 1000.;
        for (P p : puntos) { if (p.cogido) continue; p.x += p.vx * s; p.y += p.vy * s; if (p.x < p.r && p.vx < 0 || p.x > 1 - p.r && p.vx > 0) p.vx = -p.vx; if (p.y < ALTO && p.vy < 0 || p.y > BAJO && p.vy > 0) p.vy = -p.vy; }
        if (acabo()) suelta(false);
    }
    boolean agarra(double x, double y) { if (acabo() || en != null) return false; P m = null; double d = DEDOS; for (P p : puntos) { double q = Math.hypot(p.x - x, (p.y - y) * forma); if (q < d) { d = q; m = p; } } if (m == null) return false; en = m; m.cogido = true; return true; }
    void mueve(double x, double y) { if (en != null) { en.x = Math.max(0, Math.min(1, x)); en.y = Math.max(0, Math.min(1, y)); } }
    /** Suma solo si se soltó a propósito dentro del aro; si la mano se perdió, el punto sigue suelto. */
    boolean suelta(boolean fue) { P p = en; en = null; if (p == null) return false; p.cogido = false; if (!fue || acabo() || alAro(p.x, p.y) > ARO) return false; hechos++; puntos.set(puntos.indexOf(p), nace()); return true; }
}
