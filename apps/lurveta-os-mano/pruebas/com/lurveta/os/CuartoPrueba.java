package com.lurveta.os;

import java.io.File;
import javax.imageio.ImageIO;

/** Las pantallas de «Cámara con la mano» sin Android: que estén completas y que nada se salga. Con carpeta, también las pinta. */
public final class CuartoPrueba {
    static int bien, mal; static void es(String n, boolean si) { if (si) bien++; else mal++; System.out.println((si ? "✓ " : "✗ ") + n); }
    static Cuarto nuevo() { Cuarto q = new Cuarto(null); q.hora = "3:45"; q.dia = "Viernes 25"; q.que = "Turno"; q.cuando = "6:00 p. m."; for (String s : new String[] { "WhatsApp", "TikTok", "Fotos" }) q.apps.add(new Cuarto.Fila(s, s)); q.apps.add(new Cuarto.Fila("Atrapa", null)); return q; }
    static void pinta(Cuarto q, String letra, File d, String n) throws Exception { LapizInicioPC l = new LapizInicioPC(Cuarto.W, q.H, 2, letra); q.dibuja(l); if (d != null) ImageIO.write(l.im, "png", new File(d, n + ".png")); }
    static boolean dentro(Cuarto q) { for (Inicio.Zona z : q.zonas) if (z.x < 0 || z.y < 0 || z.x + z.w > Cuarto.W + .5 || z.y + z.h > q.H + .5) return false; return true; }
    static boolean hay(Cuarto q, String id) { for (Inicio.Zona z : q.zonas) if (z.id.equals(id)) return true; return false; }
    /** Cuatro mil pellizcos con la mano de verdad (Mano) temblando: la persona ve encendida una app, tarda un cuarto de segundo en juntar los dedos, y mientras tanto la mano se le mece y se le corre. {pellizcos, los que abrieron otra} */
    static int[] tiembla(boolean regla) {
        java.util.Random z = new java.util.Random(11); int[] r = new int[2]; int ancho = 1080, alto = 2400;
        for (int k = 0; k < 4000; k++) {
            final Cuarto q = nuevo(); q.pantalla = "cuarto"; q.alto(alto * Cuarto.W / ancho); final Ventanas.V v = q.ventanas.lista.get(1); final int[] abrio = { -2 };
            Mano m = new Mano(new Mano.Oye() { @Override public void toca(double x, double y) { Ventanas.V w = q.ventanas.en(x, y); abrio[0] = w != v ? -1 : regla ? q.elegido(v, x, y) : q.fila(v, x, y); } });
            double bx = (v.x + v.w * .45), by = (v.y * q.H + 42 + 4 + z.nextDouble() * 124) / q.H, fase = z.nextDouble() * 6.28, tiembla = 1 + z.nextDouble() * 2, mece = 3 + z.nextDouble() * 5, corre = (z.nextDouble() - .3) * 16; int cierra = -1, quiso = -1; long t = 0;
            for (int i = 0; i < 90 && abrio[0] == -2; i++, t += 33) {
                double c = cierra < 0 ? 0 : Math.max(0, Math.min(1, (i - cierra) / 5.)), dy = tiembla * Math.sin(fase + t / 1000. * 6.28 * 7) + mece * Math.sin(2 * fase + t / 1000. * 6.28 * 1.2) + z.nextGaussian() * 1.6 + corre * c, dx = tiembla * .5 * Math.cos(fase + t / 1000. * 6.28 * 7); boolean junta = cierra >= 0 && i >= cierra + 2 && i < cierra + 7;
                m.llega(ManoPrueba.mano(bx + dx / Cuarto.W, by + dy / q.H, cierra >= 0 && i == cierra + 1 ? .4 : junta ? .1 : .9, .25), ancho, alto, t); if (m.hay() && !m.cerrada()) q.apunta(m.x(), m.y());
                int luz = regla ? q.renglon : q.fila(v, m.x(), m.y()); if (cierra < 0 && i > 15 && luz >= 0) { cierra = i + 8; quiso = luz; }
            }
            if (cierra < 0 || abrio[0] == -2) continue; r[0]++; if (abrio[0] != quiso) r[1]++;
        }
        return r;
    }
    public static void main(String[] a) throws Exception {
        File d = a.length > 1 ? new File(a[1]) : null; if (d != null) d.mkdirs();
        for (double h : new double[] { 700, 857, 940 }) {
            Cuarto q = nuevo(); q.alto(h); pinta(q, a[0], h == 857 ? d : null, "raentra"); es(h + ": la entrada tiene Empezar y Ahora no, dentro de la pantalla", hay(q, "empezar") && hay(q, "no") && dentro(q));
            q.pantalla = "cuarto"; q.hay = q.cerrada = true; q.x = 254 / Cuarto.W; q.y = 472 / q.H; pinta(q, a[0], h == 857 ? d : null, "ra"); es(h + ": tres ventanas y siempre Salir", hay(q, "v:hora") && hay(q, "v:apps") && hay(q, "v:nexa") && hay(q, "salir") && dentro(q));
            q.x = .9; q.y = .9; Ventanas.V v = q.ventanas.lista.get(1); es(h + ": cada renglón de Apps se elige", q.fila(v, v.x + .1, v.y + (42 + 10) / q.H) == 0 && q.fila(v, v.x + .1, v.y + (42 + 33 * 3 + 10) / q.H) == 3 && q.fila(v, v.x + .1, v.y + 5 / q.H) == -1); es(h + ": Salir se elige con la mano", q.enSalir(.5, (798 + q.H - 857) / q.H) && !q.enSalir(.5, .5));
            q.juego = new Puntos(4, q.H / Cuarto.W); q.pantalla = "juego"; pinta(q, a[0], h == 857 ? d : null, "rajuego"); es(h + ": el juego tiene Salir", hay(q, "salir") && dentro(q)); q.juego.pasa(1); while (!q.juego.acabo()) q.juego.pasa(100); pinta(q, a[0], null, ""); es(h + ": al acabar dice cuántos", q.zonas.stream().anyMatch(z -> z.nombre.startsWith("Atrapaste")));
        }
        Cuarto q = nuevo(); q.pantalla = "cuarto"; q.nexa = "Una taza blanca sobre una mesa de madera, frente a una ventana. No veo a nadie. Al fondo hay unas montañas verdes y el cielo está despejado."; pinta(q, a[0], d, "ra-nexa"); es("lo que dice Nexa se lee completo con TalkBack", q.zonas.stream().anyMatch(z -> z.nombre.contains("despejado")));
        for (double h : new double[] { 700, 857, 940 }) for (String cual : new String[] { "cuarto", "juego" }) {      // la mano no arrancó: todo sigue ahí, se dice por qué y se puede copiar
            Cuarto o = nuevo(); o.alto(h); o.pantalla = cual; if (cual.equals("juego")) o.juego = new Puntos(4, o.H / Cuarto.W); o.falla = "Falló una pieza de la app"; o.sigue = "Mueve todo con el dedo"; pinta(o, a[0], h == 857 ? d : null, "sin-mano-" + cual);
            Inicio.Zona c = null, s = null; for (Inicio.Zona z : o.zonas) { if (z.id.equals("copiar")) c = z; if (z.id.equals("salir")) s = z; } es(h + ": sin la mano, " + cual + " sigue y el detalle se copia", c != null && s != null && c.y + c.h <= s.y + 1 && dentro(o) && (cual.equals("juego") || hay(o, "v:apps")) && o.enCopiar((c.x + 60) / Cuarto.W, (c.y + 28) / o.H) && !o.enSalir((c.x + 60) / Cuarto.W, (c.y + 28) / o.H));
        }
        for (String cual : new String[] { "cuarto", "juego", "entrada" }) { Cuarto o = nuevo(); o.pantalla = cual; if (cual.equals("juego")) o.juego = new Puntos(4, o.H / Cuarto.W); o.oye = true; pinta(o, a[0], d, "oye-" + cual); boolean si = hay(o, "calla") && dentro(o); o.oye = false; pinta(o, a[0], null, ""); es("si Nexa oye, se ve y se puede callar: " + cual, si && !hay(o, "calla")); }
        Medidas m = new Medidas(); m.empieza(0); for (int i = 0; i < 300; i++) m.mirada(i * 100L, i % 2 == 0, 60 + i % 20); m.calor(31, 0); m.calor(38.5, 1); m.calor(37, 0); m.bateria0 = 82; m.bateria1 = 80; m.con = "gráfico"; q.medidas.addAll(m.filas("CPH2737, Android 16", "1280 × 720, 30 cuadros", "")); q.pantalla = "medidas"; q.hay = false; pinta(q, a[0], d, "medidas");
        String t = q.zonas.get(q.zonas.size() - 1).nombre; es("las medidas salen en palabras: " + t, t.contains("50 % del tiempo") && t.contains("De 31,0 a 37,0 °C; máximo 38,5") && t.contains("Bajó 2 %") && dentro(q)); es("sin mano no inventa la demora", new Medidas().demora()[0] == -1);
        int[] con = tiembla(true), sin = tiembla(false); System.out.println(String.format("  Con la mano temblando, abre otra app: %.1f %% antes, %.1f %% ahora", sin[1] * 100. / sin[0], con[1] * 100. / con[0]));
        es("con la mano temblando abre la que estaba encendida: " + con[1] + " fallas de " + con[0], con[0] > 3500 && con[1] <= con[0] / 200); es("sin la regla fallaría más, así que la prueba sirve: " + sin[1] + " de " + sin[0], sin[1] > 10 * Math.max(1, con[1]));
        System.out.println("CUARTO: " + bien + " bien · " + mal + " mal"); System.exit(mal == 0 ? 0 : 1);
    }
}
