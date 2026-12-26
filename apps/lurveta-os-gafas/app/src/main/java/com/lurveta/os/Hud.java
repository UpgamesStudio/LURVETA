package com.lurveta.os;

import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.List;

/**
 * Lo que se dibuja encima de la vista: Horizonte (Nexa), la hora, los avisos y las pantallas de encendido y de falla.
 * Java puro: dibuja con el mismo `Lapiz` de Horizonte, así las pruebas pintan exactamente lo que verán las gafas.
 * Mide 560 × 315 dp. Todo lo que dice algo importante también se dice en voz alta (lo hace quien llama): se puede usar de oído.
 */
final class Hud {
    static final double W = 560, H = 315;
    static final int BG = Horizonte.BG, CR = Horizonte.CR, AM = Horizonte.AM, TENUE = 0xFFC9C4BC, GR = Horizonte.GR;

    final Horizonte hz = new Horizonte(W, H);
    /** Las gafas sin tapas: el negro es transparente y se ve el mundo directo. */
    boolean transparente;
    boolean camaraViva = true, conCamara = true, dosImagenes = true, nexa, prueba, quieto;
    double zoom = 1; String hora = "", bateria = ""; int pendientes; boolean limpio;

    private static final class Aviso { String titulo, texto; double queda; }
    private final ArrayDeque<Aviso> avisos = new ArrayDeque<>();
    private double t, tListo = -1, horaHasta, letreroHasta, ayudaHasta; private String letrero = "", ayudaTitulo = ""; private String[] ayuda = new String[0]; private String graveTitulo = "", graveTexto = "";
    private final Horizonte.R rAviso = new Horizonte.R(0, 210, 24), rHora = new Horizonte.R(1, 120, 22), rAyuda = new Horizonte.R(0, 170, 22), rGrave = new Horizonte.R(0, 160, 26), rLetrero = new Horizonte.R(0, 190, 24);
    private Horizonte.Lapiz c;

    // ── Lo que pasa ──
    void listo() { if (tListo < 0) tListo = t; }
    boolean encendiendo() { return tListo < 0; }
    void aviso(String titulo, String texto) { if (avisos.size() >= 12) return; Aviso a = new Aviso(); a.titulo = nulo(titulo); a.texto = nulo(texto); a.queda = 6; avisos.add(a); }
    /** El celular se bloqueó: lo que estaba escrito o en espera deja de verse. */
    void sinAvisos() { while (avisos.size() > 1) avisos.pollLast(); Aviso a = avisos.peek(); if (a != null) { a.titulo = a.texto = ""; a.queda = 0; rAviso.a = 0; } }
    void letrero(String s, double seg) { letrero = nulo(s); letreroHasta = t + seg; }
    void ayuda(String titulo, String[] lineas, double seg) { ayudaTitulo = nulo(titulo); ayuda = lineas == null ? new String[0] : lineas; ayudaHasta = t + seg; }
    void hora(double seg) { horaHasta = t + seg; }
    /** Un aviso que tapa lo demás hasta que se quita. */
    void grave(String titulo, String texto) { graveTitulo = nulo(titulo); graveTexto = nulo(texto); }
    /** ¿Se quedó sin ver? Solo pasa mirando por la cámara: sin tapas, el mundo se ve directo. */
    boolean ciego() { return conCamara && !transparente && !camaraViva && tListo >= 0; }
    double tapado() { return Horizonte.cl(rGrave.x); }
    /** Cuánta cámara se deja ver debajo: nada mientras enciende, poca detrás de un aviso grave. */
    double vista() { return (1 - .85 * tapado()) * (tListo < 0 ? 0 : Horizonte.ss(.15, .7, t - tListo)); }
    private static String nulo(String s) { return s == null ? "" : s; }

    void tick(double dt) {
        t += dt; hz.quieto = quieto; hz.tick(dt);
        Aviso a = avisos.peek();
        if (a != null) { if (rAviso.a == 1) { a.queda -= dt; if (a.queda <= 0) rAviso.a = 0; } else if (rAviso.x < .02) { if (a.queda <= 0) avisos.poll(); if (!avisos.isEmpty()) rAviso.a = 1; } }
        rHora.a = limpio && t > horaHasta ? 0 : 1; rAyuda.a = ayuda.length > 0 && t < ayudaHasta ? 1 : 0; rLetrero.a = !letrero.isEmpty() && t < letreroHasta ? 1 : 0;
        rGrave.a = ciego() || !graveTitulo.isEmpty() ? 1 : 0;
        for (Horizonte.R r : new Horizonte.R[] { rAviso, rHora, rAyuda, rGrave, rLetrero }) r.tick(dt, quieto);
        // Lo que ya está escrito, para que las palabras de Nexa no salgan encima
        hz.tx.clear(); if (rAviso.a > 0) hz.tx.add(new double[] { 20, H - 84, 300, 66 }); if (rAyuda.a > 0) hz.tx.add(new double[] { 20, 60, 300, 210 });
    }
    /** ¿Hay algo moviéndose? Si no, no hace falta volver a dibujar el panel. */
    boolean quieta() { return tListo >= 0 && t - tListo > 1.5 && hz.quieta() && avisos.isEmpty() && rAyuda.x < .01 && rLetrero.x < .01 && Math.abs(rGrave.x - rGrave.a) < .005 && Math.abs(rHora.x - rHora.a) < .005; }

    // ── Dibujo ──
    void dibuja(Horizonte.Lapiz lap) {
        c = lap; hz.medidor(lap); double sale = tListo < 0 ? 1 : 1 - Horizonte.ss(.15, .7, t - tListo), al = 1 - tapado();
        if (sale < 1) {
            if (rHora.x > .02) barra(Horizonte.cl(rHora.x) * al);
            if (rAviso.x > .02 && !avisos.isEmpty()) tarjeta(avisos.peek(), Horizonte.cl(rAviso.x), al);
            if (rAyuda.x > .02) ayuda(Horizonte.cl(rAyuda.x) * al);
            hz.dibuja(lap); c.alfa(1);
            if (rLetrero.x > .02) centro(letrero, 74, Horizonte.cl(rLetrero.x) * al, CR);
            if (prueba) { c.alfa(1); c.texto("cámara de prueba", W / 2, H - 14, 12, AM, 'c'); }
        }
        if (rGrave.x > .02) {
            boolean ci = ciego(); String a = ci ? "Quítate las tapas" : graveTitulo, b = ci ? "La cámara no da imagen" : graveTexto; double w = Math.max(c.ancho(a, 34), c.ancho(b, 18)) + 80;
            c.alfa(tapado()); placa(W / 2 - w / 2, 88, w, 136, 34, 1); c.alfa(tapado()); c.texto(a, W / 2, 152, 34, AM, 'c'); c.texto(b, W / 2, 188, 18, CR, 'c'); c.alfa(1);
        }
        if (sale > 0) encendido(sale);
    }

    private void barra(double a) {
        String s = hora + (bateria.isEmpty() ? "" : "   " + bateria); double x = 20, w = c.ancho(s, 18) + 28; placa(x, 20, w, 32, 16, a * .8); c.alfa(a); c.texto(s, x + 14, 42, 18, CR, 'l'); x += w + 8;
        if (pendientes > 0) { String n = pendientes > 9 ? "9+" : String.valueOf(pendientes); double q = Math.max(32, c.ancho(n, 16) + 20); redondo(x, 20, q, 32, 16); c.alfa(a); c.llenar(AM, false); c.texto(n, x + q / 2, 41.5, 16, BG, 'c'); x += q + 8; }
        if (zoom > 1.01) { String z = String.format(java.util.Locale.ROOT, "%.1fx", zoom).replace('.', ','); double q = c.ancho(z, 16) + 26; placa(x, 20, q, 32, 16, a * .8); c.alfa(a); c.texto(z, x + q / 2, 41.5, 16, AM, 'c'); }
        c.alfa(1);
    }
    private void tarjeta(Aviso v, double q, double al) {
        double w = Math.min(300, Math.max(c.ancho(v.titulo, 17), c.ancho(v.texto, 16)) + 48), y = H - 78 + 26 * (1 - q); c.guardar();
        placa(20, y, w, 58, 22, q * al * .9); c.alfa(q * al); c.empezar(); c.arco(36, y + 21, 3.8, 0, 2 * Math.PI); c.llenar(AM, false);
        c.recortarRect(20, y, w - 14, 58); c.texto(v.titulo, 48, y + 27, 17, CR, 'l'); c.texto(v.texto, 36, y + 47, 16, TENUE, 'l'); c.restaurar(); c.alfa(1);
    }
    private void ayuda(double a) {
        double w = c.ancho(ayudaTitulo, 19); for (String s : ayuda) w = Math.max(w, c.ancho(s, 17)); w = Math.min(300, w + 48); double h = 52 + 26 * ayuda.length;
        placa(20, 62, w, h, 24, a * .92); c.alfa(a); c.texto(ayudaTitulo, 42, 92, 19, CR, 'l'); for (int i = 0; i < ayuda.length; i++) c.texto(ayuda[i], 42, 120 + 26 * i, 17, TENUE, 'l'); c.alfa(1);
    }
    private void centro(String s, double y, double a, int col) { double w = c.ancho(s, 17) + 40; placa(W / 2 - w / 2, y, w, 36, 18, a * .9); c.alfa(a); c.texto(s, W / 2, y + 24, 17, col, 'c'); c.alfa(1); }

    /** El encendido: el aro de Órbita se dibuja y suelta su punto. */
    private void encendido(double a) {
        c.alfa(a); if (!transparente) { c.empezar(); c.rect(-2, -2, W + 4, H + 4); c.llenar(BG, false); }
        double u = quieto ? 1 : Horizonte.ss(.1, 1.1, t), x = W / 2, y = 122, r = 36, g = Math.PI / 180, g0 = -45 + 33, p = quieto ? 1 : Horizonte.ss(.9, 1.4, t);
        if (u > .01) { c.empezar(); c.arco(x, y, r, g0 * g, (g0 + 294 * u) * g); c.trazo(CR, 15); }
        if (p > .01) { double q = r * Horizonte.mix(.6, 1.42, p); c.empezar(); c.arco(x + q * Math.cos(-45 * g), y + q * Math.sin(-45 * g), 11.8 * p, 0, 2 * Math.PI); c.llenar(AM, false); }
        c.alfa(a * (quieto ? 1 : Horizonte.ss(.7, 1.3, t))); c.texto("lurveta os", W / 2, 212, 32, CR, 'c');
        if (t > 5 && conCamara) c.texto("Buscando la cámara", W / 2, 244, 17, GR, 'c');
        c.alfa(1);
    }
    private void redondo(double x, double y, double w, double h, double r) { double q = Math.PI / 2; c.empezar(); c.mover(x + r, y); c.linea(x + w - r, y); c.arco(x + w - r, y + r, r, -q, 0); c.arco(x + w - r, y + h - r, r, 0, q); c.arco(x + r, y + h - r, r, q, 2 * q); c.arco(x + r, y + r, r, 2 * q, 3 * q); c.cerrar(); }
    private void placa(double x, double y, double w, double h, double r, double a) { redondo(x, y, w, h, r); c.alfa(a); c.llenar(BG, false); c.alfa(1); }
}
