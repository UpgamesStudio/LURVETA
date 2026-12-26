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
        // 0.6.11: al tocarla, los atajos (con «Escribir») se quedan aunque oiga palabras o ruido; despertada con la voz, salen las palabras
        ok("al tocarla, los atajos siguen a la vista aunque oiga palabras", m.conAcc() && conTexto(m, "Escribir"));
        m.palabras("eh"); for (int i = 0; i < 40; i++) cuadro(m, 1 / 60.0);
        ok("…y con ruido tampoco se van", m.conAcc());
        m.oir(true); m.abrio(); m.nivel(.8); m.palabras("llama a mamita");
        for (int i = 0; i < 40; i++) cuadro(m, 1 / 60.0);
        ok("despertada con la voz, las palabras que oye se ven", conTexto(m, "mamita") && !m.conAcc());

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

        // 0.6.10: con la letra del teléfono y la de Ajustes (hasta el doble), nada de lo escrito se corta ni se monta
        for (boolean clara : new boolean[] { false, true }) for (double letra : new double[] { 1, 1.15, 1.3, 1.5, 2 }) for (double w : new double[] { 320, 360, 411 }) {
            if (!clara && letra == 1) continue;         // es el diseño aprobado, tal cual
            Tema.poner(clara, 1f); String caso = (clara ? "clara, " : "") + "letra " + letra + ", ancho " + (int) w;
            Horizonte b = new Horizonte(w, 800); b.letra = letra; b.al = new Oye(); b.medidor(new Huella()); b.lugar(1, 400);
            b.oir(false); b.abrio(); String mal1 = cabe(b, "Repetir Leer Escribir");
            ok(caso + ": los atajos caben (" + mal1 + ")", mal1 == null);
            b.oir(true); b.abrio(); b.palabras("recuérdame mañana comprar los medicamentos"); mal1 = cabe(b, "medicamentos"); ok(caso + ": lo que va entendiendo cabe (" + mal1 + ")", mal1 == null);
            b.preguntar("¿Le escribo a Camila Rojas por WhatsApp Business?", new String[] { "Sí, escríbele", "No, espera" }, false, ""); String todo = "¿Le escribo a Camila Rojas por WhatsApp Business? Sí, escríbele No, espera";
            mal1 = cabe(b, todo); ok(caso + ": la pregunta sale entera y sus dos respuestas (" + mal1 + ")", mal1 == null);
            b.fallar("No encontré a Camila en tus contactos"); mal1 = cabe(b, "No encontré a Camila en tus contactos"); ok(caso + ": el aviso sale entero (" + mal1 + ")", mal1 == null);
        }
        Tema.poner(false, 1f);

        System.out.println("Horizonte: " + bien + " bien · " + mal + " mal");
        if (mal > 0) System.exit(1);
    }
    /** null si cada palabra pedida se ve y todo lo escrito queda dentro de su lengüeta y de la pantalla; si no, qué falló. */
    static String cabe(Horizonte m, String pedido) {
        for (int i = 0; i < 150; i++) m.tick(1 / 60.0);
        final List<double[]> cajas = new ArrayList<>(); final StringBuilder visto = new StringBuilder(" "); final String[] falla = { null }; final double W = m.W;
        Huella h = new Huella() {
            double[] rec = null; final List<double[]> pila = new ArrayList<>();
            @Override public void guardar() { pila.add(rec); } @Override public void restaurar() { rec = pila.remove(pila.size() - 1); }
            @Override public void recortarRect(double x, double y, double w, double hh) { rec = new double[] { x, y, w, hh }; }
            @Override public void texto(String t, double x, double y, double z, int c, char al) {
                double an = ancho(t, z), x0 = al == 'c' ? x - an / 2 : x, y0 = y - z * .78, y1 = y + z * .24; visto.append(t).append(' ');
                if (x0 < 4 || x0 + an > W - 4) falla[0] = "«" + t + "» se sale de la pantalla";
                if (rec != null && (x0 < rec[0] - .5 || x0 + an > rec[0] + rec[2] + .5 || y0 < rec[1] - .5 || y1 > rec[1] + rec[3] + .5)) falla[0] = "«" + t + "» se corta";
                for (double[] q : cajas) if (x0 < q[2] - .5 && x0 + an > q[0] + .5 && y0 < q[3] - .5 && y1 > q[1] + .5) falla[0] = "«" + t + "» se monta";
                cajas.add(new double[] { x0, y0, x0 + an, y1 });
            }
        };
        m.dibuja(h);
        for (String p : pedido.split(" ")) if (!visto.toString().contains(p)) return "falta «" + p + "»";
        return falla[0];
    }
    static boolean conTexto(Horizonte m, String s) {
        final boolean[] v = { false };
        Huella h = new Huella() { @Override public void texto(String t, double x, double y, double zz, int c, char al) { if (t.contains(s)) v[0] = true; } };
        m.dibuja(h); return v[0];
    }
}
