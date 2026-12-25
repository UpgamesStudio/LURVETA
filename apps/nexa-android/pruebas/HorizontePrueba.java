package com.lurveta.nexa;

import java.util.ArrayList;
import java.util.List;

// 0.6.9: la burbuja Horizonte (Horizonte.java), sin Android:
//   java -cp /tmp/ordenes com.lurveta.nexa.HorizontePrueba
// Lo que más importa: mientras oye, nunca se ve quieta, y no dice «te oigo» antes de que el micrófono de verdad se abra.
public class HorizontePrueba {
    static int bien = 0, mal = 0;
    static void ok(String que, boolean v) { if (v) bien++; else { mal++; System.out.println("  ✗ " + que); } }

    /** Un lápiz que no pinta: resume cada cuadro en un número, para saber si el dibujo cambió. */
    static class Huella implements Horizonte.Lapiz {
        long h = 17; int textos;
        void m(double x) { h = h * 31 + Math.round(x * 10); }
        public void guardar() { m(1); } public void restaurar() { m(2); }
        public void alfa(double a) { m(a * 100); }
        public void sombra(double b, double dy, double a) { m(b); m(dy); m(a * 100); } public void sinSombra() { m(3); }
        public void empezar() { m(4); } public void mover(double x, double y) { m(x); m(y); } public void linea(double x, double y) { m(x); m(y); }
        public void curva(double cx, double cy, double x, double y) { m(cx); m(cy); m(x); m(y); }
        public void arco(double cx, double cy, double r, double a0, double a1) { m(cx); m(cy); m(r); m(a0 * 100); m(a1 * 100); }
        public void cerrar() { m(5); } public void rect(double x, double y, double w, double h2) { m(x); m(y); m(w); m(h2); }
        public void llenar(int c, boolean p) { m(c); } public void trazo(int c, double w) { m(c); m(w); }
        public void recortar(boolean p) { m(6); } public void recortarRect(double x, double y, double w, double h2) { m(x); m(y); m(w); m(h2); }
        public void rellenoRect(double x, double y, double w, double h2, int c) { m(c); }
        public void texto(String s, double x, double y, double z, int c, char al) { textos++; m(s.hashCode()); m(x); m(y); }
        public double ancho(String s, double z) { return s.length() * z * .52; }
    }
    static final class Oye implements Horizonte.Oyente {
        final List<String> sonidos = new ArrayList<>(); int toques, cierres, paradas;
        public void aviso(String q, String t) { sonidos.add(q); }
        public void toque() { toques++; } public void cierra() { cierres++; } public void para() { paradas++; }
        public void sostiene() { } public void suelta(boolean e) { } public void atajo(String c) { } public void elige(int i) { } public void movida(int l, double y) { }
    }
    static long cuadro(Horizonte m, double dt) { m.tick(dt); Huella h = new Huella(); m.dibuja(h); return h.h; }
    static Horizonte nueva(Oye o) { Horizonte m = new Horizonte(411, 914); m.al = o; Huella h = new Huella(); m.medidor(h); m.lugar(1, 457); for (int i = 0; i < 120; i++) cuadro(m, 1 / 60.0); return m; }
    /** ¿Cambia el dibujo en cada uno de los próximos `n` cuadros? */
    static boolean semueve(Horizonte m, int n) {
        long antes = cuadro(m, 1 / 60.0);
        for (int i = 0; i < n; i++) { long ya = cuadro(m, 1 / 60.0); if (ya == antes) return false; antes = ya; }
        return !m.quieta();
    }

    public static void main(String[] a) {
        Oye o = new Oye(); Horizonte m = nueva(o);
        ok("en reposo se queda quieta (no gasta batería)", m.quieta());
        double[] z = m.zona();
        ok("en reposo su zona de toque es 44 × 72 dp, en la orilla derecha", Math.round(z[2]) == 44 && Math.round(z[3]) == 72 && Math.round(z[0] + z[2]) == 411);

        // Empieza a oír: el micrófono aún no se abre. Se mueve ya, pero no suenan las dos notas
        m.oir(false);
        ok("al empezar a oír, se mueve desde el primer cuadro", semueve(m, 30));
        ok("antes de que se abra el micrófono, no suenan las dos notas de «te oigo»", !o.sonidos.contains("abre"));
        for (int i = 0; i < 90; i++) cuadro(m, 1 / 60.0);
        ok("si el micrófono tarda, sigue moviéndose (girando como cuando piensa)", semueve(m, 60));
        // Se abre: dos notas una sola vez, y la ola respira aunque no haya voz
        m.abrio(); m.abrio();
        int abre = 0; for (String s : o.sonidos) if ("abre".equals(s)) abre++;
        ok("al abrirse el micrófono suenan las dos notas, una sola vez", abre == 1);
        m.nivel(0);
        ok("en silencio, con el micrófono abierto, la ola sigue moviéndose", semueve(m, 180));
        m.nivel(.8);
        ok("con voz, la ola se mueve", semueve(m, 30));
        m.palabras("llama a mamita");
        for (int i = 0; i < 40; i++) cuadro(m, 1 / 60.0);
        ok("las palabras que oye se ven", conTexto(m, "mamita"));

        // Piensa, hace, termina
        m.pensar(); ok("pensando se mueve", semueve(m, 40));
        m.hacer("Abro WhatsApp", .2); ok("haciendo se mueve", semueve(m, 40));
        m.acabar(); for (int i = 0; i < 300; i++) cuadro(m, 1 / 60.0);
        ok("al acabar vuelve sola al reposo y se queda quieta", "reposo".equals(m.est) && m.quieta());
        ok("al acabar suena «hecho»", o.sonidos.contains("hecho"));

        // Habla: el texto sale en la lengüeta
        m.decir("Listo, ya se lo mandé a Nati.", 1.5);
        for (int i = 0; i < 40; i++) cuadro(m, 1 / 60.0);
        ok("lo que dice se ve", conTexto(m, "Nati"));
        m.dijo(); for (int i = 0; i < 200; i++) cuadro(m, 1 / 60.0);
        ok("después de hablar se recoge", "reposo".equals(m.est));

        // Tocarla
        m.toque(); ok("tocarla en reposo es oír", o.toques == 1);
        m.oir(false); m.abrio(); m.toque(); ok("tocarla mientras oye la cierra", o.cierres == 1);
        m.cerrar(true); m.pensar(); m.toque(); ok("tocarla mientras piensa para lo que hace", o.paradas == 1);
        m.cerrar(true);

        // Sin oído y banco
        m.sorda(true); ok("sin oído suena distinto", o.sonidos.contains("sorda"));
        m.sorda(false);
        m.banco(true); ok("con una app de banco delante, no se puede tocar", !m.tocable()); ok("y suena su aviso", o.sonidos.contains("banco"));
        m.banco(false);
        m.escena("juego"); for (int i = 0; i < 60; i++) cuadro(m, 1 / 60.0); ok("en un juego no recibe toques en reposo", !m.tocable());
        m.escena("normal");

        // Las animaciones apagadas en Android: nada se mueve, pero el estado se ve
        Oye o2 = new Oye(); Horizonte q = nueva(o2); q.quieto = true; q.oir(false); q.abrio(); cuadro(q, 1 / 60.0);
        ok("con las animaciones apagadas, se ve que oye igual", "oyendo".equals(q.est));

        // La versión ligera (ahorro de batería, teléfono caliente o lento): sin sombras ni olas, pero oír se sigue viendo moverse
        Oye o3 = new Oye(); Horizonte g = nueva(o3); g.ligera = true; g.oir(false);
        ok("ligera: antes de abrirse el micrófono se mueve", semueve(g, 30));
        g.abrio(); g.nivel(0);
        ok("ligera: en silencio, con el micrófono abierto, se mueve", semueve(g, 180));
        g.pensar(); ok("ligera: pensando se mueve", semueve(g, 40));

        // Primer atajo, decidido en el teléfono
        ok("texto en inglés: el primer atajo es Traducir", "otro".equals(Horizonte.queHay("Hello, are you coming to the party with your friends? It is at the beach", false)));
        ok("texto en español: Repetir", "normal".equals(Horizonte.queHay("Hola, ¿vienes a la fiesta con tus amigos? Es en la playa de la casa", false)));
        ok("casi sin letra y una imagen grande: Describir", "imagen".equals(Horizonte.queHay("Foto", true)));

        System.out.println("Horizonte: " + bien + " bien · " + mal + " mal");
        if (mal > 0) System.exit(1);
    }
    static boolean conTexto(Horizonte m, String s) {
        final boolean[] v = { false };
        Huella h = new Huella() { @Override public void texto(String t, double x, double y, double zz, int c, char al) { if (t.contains(s)) v[0] = true; } };
        m.dibuja(h); return v[0];
    }
}
