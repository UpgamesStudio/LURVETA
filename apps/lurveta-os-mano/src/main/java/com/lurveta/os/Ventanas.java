package com.lurveta.os;

import java.util.ArrayList;
import java.util.List;

/** Las ventanas que flotan sobre la cámara. Fracciones de la pantalla; la última de la lista es la que está encima. Sin Android. */
final class Ventanas {
    static final class V { final String id; double x, y, w, h; V(String id, double x, double y, double w, double h) { this.id = id; this.x = x; this.y = y; this.w = w; this.h = h; } boolean tiene(double a, double b) { return a >= x && a <= x + w && b >= y && b <= y + h; } }
    final List<V> lista = new ArrayList<>(); private V en; private double dx, dy;
    V agarrada() { return en; }
    V en(double x, double y) { for (int i = lista.size() - 1; i >= 0; i--) if (lista.get(i).tiene(x, y)) return lista.get(i); return null; }
    boolean agarra(double x, double y) { en = en(x, y); if (en == null) return false; dx = x - en.x; dy = y - en.y; lista.remove(en); lista.add(en); return true; }
    /** Nunca se sale del todo: siempre queda dentro y se puede volver a agarrar. */
    void mueve(double x, double y) { if (en == null) return; en.x = dentro(x - dx, 1 - en.w); en.y = dentro(y - dy, 1 - en.h); }
    void suelta() { en = null; }
    private static double dentro(double v, double max) { return Math.max(0, Math.min(Math.max(0, max), v)); }
}
