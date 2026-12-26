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
    public static void main(String[] a) throws Exception {
        File d = a.length > 1 ? new File(a[1]) : null; if (d != null) d.mkdirs();
        for (double h : new double[] { 700, 857, 940 }) {
            Cuarto q = nuevo(); q.alto(h); pinta(q, a[0], h == 857 ? d : null, "raentra"); es(h + ": la entrada tiene Empezar y Ahora no, dentro de la pantalla", hay(q, "empezar") && hay(q, "no") && dentro(q));
            q.pantalla = "cuarto"; q.hay = q.cerrada = true; q.x = 254 / Cuarto.W; q.y = 472 / q.H; pinta(q, a[0], h == 857 ? d : null, "ra"); es(h + ": tres ventanas y siempre Salir", hay(q, "v:hora") && hay(q, "v:apps") && hay(q, "v:nexa") && hay(q, "salir") && dentro(q));
            q.x = .9; q.y = .9; Ventanas.V v = q.ventanas.lista.get(1); es(h + ": cada renglón de Apps se elige", q.fila(v, v.x + .1, v.y + (42 + 10) / q.H) == 0 && q.fila(v, v.x + .1, v.y + (42 + 33 * 3 + 10) / q.H) == 3 && q.fila(v, v.x + .1, v.y + 5 / q.H) == -1); es(h + ": Salir se elige con la mano", q.enSalir(.5, (798 + q.H - 857) / q.H) && !q.enSalir(.5, .5));
            q.juego = new Puntos(4, q.H / Cuarto.W); q.pantalla = "juego"; pinta(q, a[0], h == 857 ? d : null, "rajuego"); es(h + ": el juego tiene Salir", hay(q, "salir") && dentro(q)); q.juego.pasa(1); while (!q.juego.acabo()) q.juego.pasa(100); pinta(q, a[0], null, ""); es(h + ": al acabar dice cuántos", q.zonas.stream().anyMatch(z -> z.nombre.startsWith("Atrapaste")));
        }
        Cuarto q = nuevo(); q.pantalla = "cuarto"; q.nexa = "Una taza blanca sobre una mesa de madera, frente a una ventana. No veo a nadie. Al fondo hay unas montañas verdes y el cielo está despejado."; pinta(q, a[0], d, "ra-nexa"); es("lo que dice Nexa se lee completo con TalkBack", q.zonas.stream().anyMatch(z -> z.nombre.contains("despejado")));
        Medidas m = new Medidas(); m.empieza(0); for (int i = 0; i < 300; i++) m.mirada(i * 100L, i % 2 == 0, 60 + i % 20); m.calor(31, 0); m.calor(38.5, 1); m.calor(37, 0); m.bateria0 = 82; m.bateria1 = 80; m.con = "gráfico"; q.medidas.addAll(m.filas("CPH2737, Android 16", "1280 × 720, 30 cuadros", "")); q.pantalla = "medidas"; q.hay = false; pinta(q, a[0], d, "medidas");
        String t = q.zonas.get(q.zonas.size() - 1).nombre; es("las medidas salen en palabras: " + t, t.contains("50 % del tiempo") && t.contains("De 31,0 a 37,0 °C; máximo 38,5") && t.contains("Bajó 2 %") && dentro(q)); es("sin mano no inventa la demora", new Medidas().demora()[0] == -1);
        System.out.println("CUARTO: " + bien + " bien · " + mal + " mal"); System.exit(mal == 0 ? 0 : 1);
    }
}
