package com.lurveta.os;

import java.util.ArrayList;
import java.util.List;
import java.util.Random;

/** Prueba la mano, las ventanas, el juego y el calor en el computador. */
public final class ManoPrueba {
    static int b, m; static void es(String q, boolean ok) { System.out.println((ok ? "✓ " : "✗ ") + q); if (ok) b++; else m++; }
    static final int W = 480, H = 640;
    /** Una mano con la palma de `palma` anchos, el cursor en x,y y los dedos separados `sep` palmas. */
    static float[] mano(double x, double y, double sep, double palma) {
        float[] p = new float[63]; double k = palma, f = (double) W / H; for (int i = 0; i < 21; i++) { p[i * 3] = (float) (x + .1 * k); p[i * 3 + 1] = (float) (y + .9 * k * f); }
        pon(p, 0, x + .2 * k, y + 1.5 * k * f); pon(p, 9, x + .2 * k, y + .5 * k * f); pon(p, 5, x, y + .5 * k * f); pon(p, 17, x + .6 * k, y + .6 * k * f);
        pon(p, 4, x - sep * k / 2, y); pon(p, 8, x + sep * k / 2, y); return p;
    }
    static void pon(float[] p, int i, double x, double y) { p[i * 3] = (float) x; p[i * 3 + 1] = (float) y; }
    static final class Libreta implements Mano.Oye { final List<String> l = new ArrayList<>(); double x, y; public void toca(double a, double c) { l.add("toca"); x = a; y = c; } public void agarra(double a, double c) { l.add("agarra"); x = a; y = c; } public void mueve(double a, double c) { if (l.isEmpty() || !l.get(l.size() - 1).equals("mueve")) l.add("mueve"); x = a; y = c; } public void suelta(double a, double c, boolean f) { l.add(f ? "suelta" : "pierde"); x = a; y = c; } }
    static long t; static void da(Mano q, double x, double y, double sep, int cuadros) { for (int i = 0; i < cuadros; i++) q.llega(mano(x, y, sep, .2), W, H, t += 33); }

    public static void main(String[] z) {
        Libreta l = new Libreta(); Mano q = new Mano(l); da(q, .4, .4, .8, 8); da(q, .4, .4, .1, 5); da(q, .4, .4, .8, 5);
        es("pellizco corto = elegir", l.l.equals(List.of("toca")) && Math.abs(l.x - .4) < .01 && Math.abs(l.y - .4) < .01);
        l = new Libreta(); q = new Mano(l); da(q, .3, .3, .8, 8); da(q, .3, .3, .1, 4); for (int i = 0; i < 20; i++) da(q, .3 + i * .02, .3, .1, 1); da(q, .68, .3, .1, 12); da(q, .68, .3, .8, 6);
        es("pellizco que se mueve = agarrar, mover y soltar", l.l.equals(List.of("agarra", "mueve", "suelta")) && Math.abs(l.x - .68) < .02);
        l = new Libreta(); q = new Mano(l); da(q, .3, .3, .8, 8); da(q, .3, .3, .1, 25); es("sostener sin mover también agarra", l.l.contains("agarra"));
        l = new Libreta(); q = new Mano(l); da(q, .3, .3, .8, 8); for (int i = 0; i < 60; i++) da(q, .3, .3, i % 2 == 0 ? .33 : .42, 1); es("dedos a medio cerrar: no elige solo", l.l.isEmpty());
        l = new Libreta(); q = new Mano(l); da(q, .3, .3, .8, 8); da(q, .3, .3, .1, 1); da(q, .3, .3, .8, 5); es("un cuadro malo suelto no cuenta", l.l.isEmpty());
        l = new Libreta(); q = new Mano(l); da(q, .3, .3, .1, 30); da(q, .3, .3, .8, 5); es("una mano que entra cerrada no elige", l.l.isEmpty()); da(q, .3, .3, .1, 5); da(q, .3, .3, .8, 5); es("y después de abrirse, sí", l.l.equals(List.of("toca")));
        l = new Libreta(); q = new Mano(l); da(q, .3, .3, .8, 8); da(q, .3, .3, .1, 20); for (int i = 0; i < 4; i++) q.llega(null, W, H, t += 33); da(q, .3, .3, .1, 3); es("un parpadeo del detector no suelta lo agarrado", !l.l.contains("pierde") && q.agarrando());
        for (int i = 0; i < 12; i++) q.llega(null, W, H, t += 33); es("si la mano se va, suelta sin elegir", l.l.get(l.l.size() - 1).equals("pierde") && !q.hay());
        l = new Libreta(); q = new Mano(l); for (int i = 0; i < 20; i++) q.llega(mano(.3, .3, i < 8 ? .8 : .1, .02), W, H, t += 33); es("una mano al fondo del cuarto no manda", l.l.isEmpty() && !q.hay());
        float[] nan = mano(.3, .3, .8, .2); nan[30] = Float.NaN; q.llega(nan, W, H, t += 33); q.llega(new float[9], W, H, t += 33); es("datos rotos: no se cae", !q.hay());
        l = new Libreta(); q = new Mano(l); for (int k = 0; k < 24; k++) q.llega(mano(.3, .3, k < 14 || k > 15 ? .8 : .1, .2), W, H, t += 330); es("en un celular lento, con tres miradas por segundo, también elige", l.l.equals(List.of("toca")));
        for (int i = 0; i < 6; i++) q.llega(null, W, H, t += 330); es("y si la mano se va, también lo nota", !q.hay());
        l = new Libreta(); q = new Mano(l); t += 5000; da(q, .3, .3, .8, 4); t += 2000; da(q, .7, .7, .8, 1); es("tras una pausa larga el cursor no se arrastra", Math.abs(q.x() - .7) < .001);

        Random r = new Random(4); q = new Mano(new Libreta()); double min = 9, max = -9; for (int i = 0; i < 90; i++) { q.llega(mano(.5 + r.nextGaussian() * .003, .5, .8, .2), W, H, t += 33); if (i > 20) { min = Math.min(min, q.x()); max = Math.max(max, q.x()); } } es("con la mano quieta el cursor casi no tiembla (" + Math.round((max - min) * 10000) / 100. + " % del ancho)", max - min < .009);
        q = new Mano(new Libreta()); da(q, .1, .5, .8, 5); double x = .1; for (int i = 0; i < 18; i++) da(q, x += .04, .5, .8, 1); es("moviéndola rápido se queda poco atrás (" + Math.round((x - q.x()) * 1000) / 10. + " % del ancho)", x - q.x() < .04);

        Ventanas v = new Ventanas(); v.lista.add(new Ventanas.V("a", .1, .1, .4, .3)); v.lista.add(new Ventanas.V("b", .3, .2, .4, .3)); v.lista.add(new Ventanas.V("c", .1, .6, .4, .2));
        es("se toma la ventana de encima", v.en(.35, .25).id.equals("b")); es("agarrarla la trae al frente", v.agarra(.15, .15) && v.lista.get(2).id.equals("a")); v.mueve(5, -5); es("no se sale de la pantalla", v.agarrada().x == .6 && v.agarrada().y == 0); v.suelta(); v.mueve(.2, .2); es("suelta, ya no se mueve", v.en(.7, .1).x == .6); es("en el aire no agarra nada", !v.agarra(.05, .95));

        Puntos g = new Puntos(7, 2.2); es("cinco puntos fuera del aro", g.puntos.size() == 5 && g.puntos.stream().allMatch(p -> Math.hypot(p.x - g.cx, (p.y - g.cy) * g.forma) > Puntos.ARO));
        Puntos.P p = g.puntos.get(0); es("lejos no lo atrapa", !g.agarra(-1, -1)); es("cerca sí", g.agarra(p.x + .01, p.y)); g.mueve(.5, .35); es("en el aro suma", g.suelta(true) && g.hechos() == 1 && g.puntos.size() == 5);
        p = g.puntos.get(1); g.agarra(p.x, p.y); g.mueve(.5, .35); es("si la mano se perdió, no suma", !g.suelta(false) && g.hechos() == 1); p = g.puntos.get(2); g.agarra(p.x, p.y); g.mueve(.02, .85); es("fuera del aro no suma", !g.suelta(true) && g.hechos() == 1);
        boolean dentro = true; for (int i = 0; i < 2000; i++) { g.pasa(33); for (Puntos.P o : g.puntos) dentro &= o.x > -.02 && o.x < 1.02 && o.y > .02 && o.y < .92; } es("los puntos no se escapan y el juego acaba", dentro && g.acabo() && !g.agarra(g.puntos.get(0).x, g.puntos.get(0).y));

        Calor c = new Calor(); es("fresco: sigue", c.mira(0, 32) == Calor.Que.SIGUE); es("tibio: baja el ritmo", c.mira(1, 37) == Calor.Que.MAS_LENTO && Calor.pausa(Calor.Que.MAS_LENTO) > Calor.pausa(Calor.Que.SIGUE)); es("caliente: avisa", c.mira(2, 40) == Calor.Que.AVISA && c.mira(0, 42) == Calor.Que.AVISA); es("de más: se apaga", c.mira(3, 40) == Calor.Que.APAGA); es("no se prende apenas baja un grado", c.mira(2, 42) == Calor.Que.APAGA); es("se enfrió: se puede otra vez", c.mira(0, 36) == Calor.Que.SIGUE); es("sin sensor de Android, por la batería", c.mira(-1, 45) == Calor.Que.APAGA); es("sin ningún dato no inventa calor", new Calor().mira(-1, Double.NaN) == Calor.Que.SIGUE);
        System.out.println("MANO: " + b + " bien · " + m + " mal"); if (m > 0) System.exit(1);
    }
}
