package com.lurveta.os;

import java.util.ArrayList;
import java.util.List;

/**
 * Lo que se ve en «Cámara con la mano», sin Android: la entrada, las tres ventanas, el juego y las medidas. Sale de la lámina 4, con sus
 * mismas medidas (marco de 390 × 857). La imagen de la cámara va debajo y no pasa por aquí.
 */
final class Cuarto {
    static final double W = Inicio.W, ALTO = Inicio.ALTO; static final int VELO = 0xD109090B, BORDE = 0x24F4F1EC, SALIR = 0xCC09090B;
    /** Pone la hoja de lado, como en la lámina: gira alrededor de su centro. */
    interface Giro { void girar(double cx, double cy, double grados); }
    static final class Fila { final String nombre; final Object dato; Fila(String n, Object d) { nombre = n; dato = d; } }

    final Inicio d = new Inicio(); private final Giro giro; private Inicio.Pluma p; double H = ALTO;
    /** entrada, cuarto, juego o medidas. */
    String pantalla = "entrada", titulo = "Junta el pulgar y el índice para elegir", aviso = ""; String[] lineas; boolean puede = true;
    /** Qué parte no funcionó y cómo seguir, en una línea cada una; vacías si todo va bien. */ String falla = "", sigue = ""; boolean copiado;
    String hora = "", dia = "", que = "", cuando = ""; final List<Fila> apps = new ArrayList<>(); String nexa = ""; boolean mirando; /** Nexa está oyendo: se ve en cualquier pantalla, y se puede cerrar. */ boolean oye; String oido = "";
    final Ventanas ventanas = new Ventanas(); Puntos juego; final List<String[]> medidas = new ArrayList<>(); boolean hay, cerrada; double x, y;
    final List<Inicio.Zona> zonas = new ArrayList<>();

    Cuarto(Giro g) { giro = g; ventanas.lista.add(new Ventanas.V("hora", 20 / W, 98 / ALTO, 196 / W, 176 / ALTO)); ventanas.lista.add(new Ventanas.V("apps", 226 / W, 150 / ALTO, 150 / W, 196 / ALTO)); ventanas.lista.add(new Ventanas.V("nexa", 40 / W, 300 / ALTO, 190 / W, 150 / ALTO)); }
    /** Las ventanas miden lo mismo en cualquier celular, aunque la pantalla sea más alta. */
    void alto(double h) { double k = H / h; for (Ventanas.V v : ventanas.lista) { v.h *= k; v.y = Math.min(v.y * k, 1 - v.h); } H = h; d.H = h; }
    private void zona(String id, String n, double x, double y, double w, double h) { Inicio.Zona z = new Inicio.Zona(); z.id = id; z.nombre = n; z.x = x; z.y = y; z.w = w; z.h = h; z.boton = true; zonas.add(z); }

    void dibuja(Inicio.Pluma q) {
        p = d.p = q; d.A = 1; zonas.clear(); p.guardar(); p.alfa(1); double sube = Math.max(0, d.bordeAlto - 44), baja = H - ALTO - Math.max(0, d.bordeBajo - 28);
        switch (pantalla) { case "cuarto": cuarto(); salir(baja); break; case "juego": juego(sube); salir(baja); break; case "medidas": medidas(sube, baja); break; default: entrada(sube, baja); }
        if ((pantalla.equals("cuarto") || pantalla.equals("juego")) && !aviso.isEmpty()) { p.peso(500); double a = p.ancho(aviso, 16) + 36; d.caja((W - a) / 2, 46 + sube, a, 44, 22, SALIR); d.tx(W / 2, 58 + sube, 16, aviso, Inicio.AMBAR, 500, 'c'); }
        if (!falla.isEmpty() && !oye && (pantalla.equals("cuarto") || pantalla.equals("juego"))) falla(baja);
        if (oye) oyendo(sube, baja);
        if (hay && !pantalla.equals("entrada") && !pantalla.equals("medidas")) cursor(x * W, y * H); p.restaurar();
    }
    /** Lo que no arrancó se dice con su causa, sin tapar nada, y el error exacto se puede copiar. */
    private void falla(double b) {
        double y = 696 + b; d.caja(24, y, 342, 64, 26, SALIR); d.tx(42, y + 12, 15, d.corto(falla, 15, 500, 186), Inicio.CREMA, 500); d.tx(42, y + 35, 14, d.corto(sigue, 14, 400, 186), Inicio.GRIS, 400); zona("falla", falla + ". " + sigue, 24, y, 204, 64);
        d.caja(234, y + 10, 122, 44, 22, Inicio.TARJETA); d.tx(295, y + 23, 15, copiado ? "Copiado" : "Copiar detalle", Inicio.CREMA, 500, 'c'); zona("copiar", copiado ? "Detalle copiado" : "Copiar detalle del error", 232, y + 4, 130, 56);
    }
    /** Con la cámara delante, la burbuja de Nexa está guardada: que está oyendo lo dice esta pastilla. Tocarla la calla. */
    private void oyendo(double sube, double baja) {
        String s = d.corto(oido.isEmpty() ? "Te oigo" : oido, 17, 500, 210); p.peso(500); double a = Math.max(210, p.ancho(s, 17) + 88), x = (W - a) / 2, y = pantalla.equals("cuarto") || pantalla.equals("juego") ? 709 + baja : pantalla.equals("entrada") ? 623 + baja : 98 + sube;
        d.caja(x, y, a, 54, 27, 0xF2151418); d.camino(x, y, a, 54, 27); p.trazo(Inicio.CREMA, 1.5); d.logo(x + 16, y + 14, 24); d.tx(x + 50, y + 16, 17, s, Inicio.CREMA, 500); d.icono("x", x + a - 24, y + 27, 18, 1.8, Inicio.CREMA); zona("calla", "Nexa te oye. Toca para que deje de oír", x, y, a, 54);
    }
    private void boton(String id, String s, double y, double h, boolean claro, double z) { d.caja(24, y, 342, h, 40, claro ? Inicio.CREMA : Inicio.TARJETA); d.tx(W / 2, y + h / 2 - .6 * z, z, s, claro ? Inicio.FONDO : Inicio.CREMA, 500, 'c'); zona(id, s, 24, y, 342, h); }
    private void entrada(double s, double b) {
        p.rellenoRect(0, 0, W, H, Inicio.FONDO); d.logo(24, 54 + s, 26); d.tx(60, 57 + s, 17, "Cámara con la mano", Inicio.CREMA, 500); double m = (s + b) / 2; d.aro(195, 250 + m, 92, 15, -45, 17, 12, 0); d.icono("mano", 195, 250 + m, 74, 1.3, Inicio.CREMA);
        double y = 392 + m; for (String r : d.renglones(titulo, 28, 500, 342, 2)) { d.tx(24, y, 28, r, Inicio.CREMA, 500); y += 36; } y += 14;
        String[] l = lineas != null ? lineas : new String[] { "*Gasta batería y calienta el celular.", "Si se calienta de más, se apaga sola.", "", "La imagen no se guarda. Solo se envía si le", "preguntas a Nexa qué tienes al frente.", ".", "No la uses caminando ni manejando." };
        for (String r : l) { if (r.isEmpty()) { y += 14; continue; } if (r.equals(".")) { y += 10; continue; } boolean a = r.startsWith("*"); d.tx(24, y, 17, a ? r.substring(1) : r, a ? Inicio.AMBAR : Inicio.GRIS, 400); y += a ? 26 : lineas == null && r.startsWith("Si se") ? 26 : 24; }
        if (puede) { boton("empezar", "Empezar", 683 + b, 66, true, 20); boton("no", "Ahora no", 760 + b, 56, false, 18); } else boton("no", "Volver", 760 + b, 56, true, 18);
    }

    // ── Las ventanas ──
    private static final double[] LADO = { 14, -16, 8 };
    private double lado(String id) { return id.equals("hora") ? LADO[0] : id.equals("apps") ? LADO[1] : LADO[2]; }
    private void cuarto() { for (Ventanas.V v : ventanas.lista) ventana(v); }
    private void ventana(Ventanas.V v) {
        double x = v.x * W, y = v.y * H, w = v.w * W, h = v.h * H; p.guardar(); if (giro != null) giro.girar(x + w / 2, y + h / 2, ventanas.agarrada() == v ? 0 : lado(v.id));
        p.sombra(20, 18, .35); d.caja(x, y, w, h, 26, VELO); p.sinSombra(); d.camino(x, y, w, h, 26); p.trazo(ventanas.agarrada() == v ? Inicio.CREMA : BORDE, ventanas.agarrada() == v ? 2 : 1);
        if (v.id.equals("hora")) {
            p.apretado(-1.5); d.tx(x + 20, y + 16, 46, hora, Inicio.CREMA, 500); p.apretado(0); d.tx(x + 22, y + 72, 14, dia, Inicio.GRIS, 400);
            if (que.isEmpty()) d.tx(x + 22, y + 106, 16, "Nada más por hoy", Inicio.CREMA, 500); else { d.tx(x + 22, y + 106, 16, d.corto(que, 16, 500, w - 40), Inicio.CREMA, 500); d.tx(x + 22, y + 128, 14, cuando, Inicio.GRIS, 400); }
        } else if (v.id.equals("apps")) {
            d.tx(x + 18, y + 16, 17, "Apps", Inicio.CREMA, 500); int e = hay ? renglon : -1; for (int i = 0; i < apps.size(); i++) d.tx(x + 18, y + 50 + i * 33, 18, d.corto(apps.get(i).nombre, 18, 500, w - 34), e == i ? Inicio.CREMA : Inicio.GRIS, e == i ? 500 : 400);
        } else {
            d.logo(x + 18, y + 16, 24); d.tx(x + 50, y + 18, 16, "Nexa", Inicio.CREMA, 500); if (nexa.isEmpty() && !mirando) { d.tx(x + 18, y + 56, 17, "Pregúntame qué", Inicio.CREMA, 400); d.tx(x + 18, y + 79, 17, "tienes al frente", Inicio.CREMA, 400); d.tx(x + 18, y + 106, 14, "Ahí sí envío la foto", Inicio.GRIS, 400); }
            else { double z = y + 54; for (String r : d.renglones(mirando ? "Mirando…" : nexa, 15, 400, w - 34, 4)) { d.tx(x + 18, z, 15, r, Inicio.CREMA, 400); z += 21; } }
        }
        p.restaurar(); zona("v:" + v.id, v.id.equals("hora") ? hora + ", " + dia + (que.isEmpty() ? ". Nada más por hoy" : ". " + que + ", " + cuando) : v.id.equals("nexa") ? nexa.isEmpty() ? "Pregúntale a Nexa qué tienes al frente. Ahí sí se envía la foto" : "Nexa: " + nexa : "Apps", x, y, w, h);
        if (v.id.equals("apps")) for (int i = 0; i < apps.size(); i++) zona("a:" + i, apps.get(i).nombre, x, y + 42 + i * 33, w, 33);
    }
    /** Qué renglón de «Apps» hay en ese punto; -1 si ninguno. */
    int fila(Ventanas.V v, double a, double b) { if (!v.tiene(a, b) || ventanas.en(a, b) != v) return -1; int i = (int) Math.floor((b * H - v.y * H - 42) / 33); return i < 0 ? -1 : Math.min(i, apps.size() - 1); }

    /** El renglón encendido. Una mano tiembla: para pasar al de al lado hay que entrar en él, no basta con rozar la línea. */
    static final double MARGEN = 9; int renglon = -1; private final double[][] visto = new double[16][3]; private int n;
    /** Cada vez que se ve la mano, antes de saber si junta los dedos. Con los dedos juntos ya no cambia. */
    void apunta(double a, double b) {
        Ventanas.V v = ventanas.en(a, b); boolean es = v != null && v.id.equals("apps"); int f = es ? fila(v, a, b) : -1;
        if (es && renglon >= 0 && renglon != f) { double c = b * H - v.y * H - 42 - renglon * 33; if (c > -MARGEN && c < 33 + MARGEN) f = renglon; }
        renglon = f; double[] q = visto[n++ % visto.length]; q[0] = a; q[1] = b; q[2] = f;
    }
    /** El que estaba encendido cuando la mano pasó por ese punto: se abre lo que se vio encendido, aunque al juntar los dedos se corra. */
    int elegido(Ventanas.V v, double a, double b) { for (int i = n - 1; i >= Math.max(0, n - visto.length); i--) { double[] q = visto[i % visto.length]; if (q[0] == a && q[1] == b) return (int) q[2]; } return fila(v, a, b); }

    private void salir(double b) { d.caja(90, 775 + b, 210, 46, 23, SALIR); d.tx(W / 2, 787 + b, 16, "Salir", Inicio.CREMA, 500, 'c'); zona("salir", "Salir", 90, 768 + b, 210, 60); }
    boolean enCalla(double a, double b) { for (Inicio.Zona z : zonas) if (z.id.equals("calla")) return a * W >= z.x - 8 && a * W <= z.x + z.w + 8 && b * H >= z.y - 8 && b * H <= z.y + z.h + 4; return false; }
    boolean enCopiar(double a, double b) { for (Inicio.Zona z : zonas) if (z.id.equals("copiar")) return a * W >= z.x && a * W <= z.x + z.w && b * H >= z.y && b * H <= z.y + z.h; return false; }
    boolean enSalir(double a, double b) { for (Inicio.Zona z : zonas) if (z.id.equals("salir")) return a * W >= z.x - 10 && a * W <= z.x + z.w + 10 && b * H >= z.y - 8 && b * H <= z.y + z.h + 20; return false; }
    private void juego(double s) {
        Puntos j = juego; if (j == null) return; double cx = j.cx * W, cy = j.cy * H; d.aro(cx, cy, 104, 17, -45, 21, 1, 0); for (Puntos.P o : j.puntos) d.disco(o.x * W, o.y * H, o.r * W * (o.cogido ? 1.35 : 1), Inicio.AMBAR);
        d.tx(cx, cy - 24, 44, "" + j.hechos(), Inicio.CREMA, 500, 'c'); String t = j.acabo() ? "Junta los dedos para volver" : "Quedan " + (j.queda() + 999) / 1000 + " s"; p.peso(500); double a = Math.max(132, p.ancho(t, 16) + 36);
        if (aviso.isEmpty()) { d.caja(24, 46 + s, a, 44, 22, SALIR); d.tx(24 + a / 2, 58 + s, 16, t, Inicio.CREMA, 500, 'c'); } zona("juego", j.acabo() ? "Atrapaste " + j.hechos() + ". Toca para volver" : "Juego. Vas " + j.hechos(), 24, 100 + s, 342, 560);
    }
    private void cursor(double a, double b) {
        double r = 26, i = cerrada ? 0 : -15, f = cerrada ? 360 : 285; d.arco(a, b, r, i, f, 0x5909090B, 9); d.arco(a, b, r, i, f, Inicio.CREMA, 5.5); double g = Math.toRadians(-45); d.disco(cerrada ? a : a + r * Math.cos(g), cerrada ? b : b + r * Math.sin(g), cerrada ? 6.5 : 5.5, Inicio.AMBAR);
    }
    private void medidas(double s, double b) {
        p.rellenoRect(0, 0, W, H, Inicio.FONDO); d.logo(24, 54 + s, 26); d.tx(60, 57 + s, 17, "Cámara con la mano", Inicio.CREMA, 500); d.tx(24, 104 + s, 30, "Así anduvo", Inicio.CREMA, 500); d.tx(24, 146 + s, 16, "Toma una captura y mándamela.", Inicio.GRIS, 400);
        double y = 196 + s; for (String[] m : medidas) { d.tx(24, y, 15, m[0], Inicio.GRIS, 400); d.tx(24, y + 20, 20, d.corto(m[1], 20, 500, 342), Inicio.CREMA, 500); y += 60; } boton("listo", "Listo", 760 + b, 56, true, 18);
        StringBuilder t = new StringBuilder("Así anduvo. "); for (String[] m : medidas) t.append(m[0]).append(": ").append(m[1]).append(". "); zona("medidas", t.toString(), 24, 100 + s, 342, 600);
    }
}
