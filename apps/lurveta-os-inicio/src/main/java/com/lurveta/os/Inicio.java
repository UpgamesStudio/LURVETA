package com.lurveta.os;

import java.util.ArrayList;
import java.util.Collections;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;

/**
 * El inicio del celular, sin Android: qué pantalla hay, cómo se mueve y cómo se dibuja. Sale de las láminas aprobadas el 25 de
 * diciembre (gafas/lurveta-os/inicio-celular) con sus mismas medidas: un marco de 390 × 857. Lo de arriba queda pegado arriba, lo de
 * abajo pegado abajo, y el dial en su proporción.
 *
 * Cada pantalla se dibuja y, de una vez, deja anotado qué se puede tocar y cómo se llama. De esa misma lista salen los toques y lo que
 * lee TalkBack: lo que se ve y lo que se oye no se pueden separar. Solo se vuelve a pintar cuando algo cambia (`vivo`).
 */
final class Inicio {
    static final int FONDO = 0xFF09090B, CREMA = 0xFFF4F1EC, GRIS = 0xFF9A948C, AMBAR = 0xFFF2A65A, TARJETA = 0xFF151418, BOTON = 0xFF26252A, APAGADO = 0xFF55514C, NADA = 0;
    static final double W = 390, ALTO = 857;

    /** Con qué se dibuja: el Canvas en el celular, Java2D en las pruebas. Ángulos en radianes. alin: 'l' o 'c'. */
    interface Pluma {
        void guardar(); void restaurar(); void alfa(double a); void sombra(double blur, double dy, double a); void sinSombra();
        void empezar(); void mover(double x, double y); void linea(double x, double y); void curva(double cx, double cy, double x, double y); void arco(double cx, double cy, double r, double a0, double a1); void cerrar(); void rect(double x, double y, double w, double h);
        void llenar(int color, boolean parImpar); void trazo(int color, double ancho); void recortar(boolean parImpar); void recortarRect(double x, double y, double w, double h); void rellenoRect(double x, double y, double w, double h, int color);
        void texto(String s, double x, double y, double z, int color, char alin); double ancho(String s, double z); void peso(int p); void apretado(double px); void imagen(Object o, double x, double y, double z, int color);
    }
    interface Oyente {
        void abrir(App a); void opciones(App a); void llamar(); void emergencia(); void hablar(); void cancelar(); void elige(int i, String s);
        void leer(); void ajuste(String cual); void usar(boolean si); void encargo(String que, String dato); void buscando(boolean si); void toque();
    }
    static final class App {
        final String id, nombre; String nota = "", icono; boolean vetada; Object imagen; String llano;
        App(String id, String nombre, String icono) { this.id = id; this.nombre = nombre; this.icono = icono; llano = llano(nombre); }
        char letra() { char c = llano.isEmpty() ? '#' : Character.toUpperCase(llano.charAt(0)); return c >= 'A' && c <= 'Z' ? c : '#'; }
    }
    /** Algo de «Hoy»: qué, cuándo (hora del día, 0 a 24) y de dónde salió. */
    static final class Cosa { final String que, detalle; final double hora; Cosa(String q, double h, String d) { que = q; hora = h; detalle = d; } }
    static final class Mensaje { final String quien, que; Mensaje(String a, String b) { quien = a; que = b; } }
    static final class Zona { String id, nombre, valor = ""; double x, y, w, h; Runnable toca, manten; boolean titulo, dial, boton; }

    static String llano(String s) { return java.text.Normalizer.normalize(s == null ? "" : s, java.text.Normalizer.Form.NFD).replaceAll("\\p{M}+", "").toLowerCase(Locale.ROOT).trim(); }

    // ── Lo que hay ──
    double H = ALTO, bordeAlto = 40, bordeBajo = 24; boolean quieto; Oyente al; Pluma p;
    String pantalla = "inicio", modo = "dial";                       // dial, lista o grande
    String hora = "", fecha = "", siguiente = ""; boolean esInicio, campoPropio, hayMano = true, despierta = true;
    /** Solo ofrece «nexa» de viva voz si ella está oyendo; si no, se toca. */
    private String pide() { return despierta ? "Di «nexa» o busca" : "Busca, o toca y habla"; }
    List<App> dial = new ArrayList<>(), apps = new ArrayList<>(); String busca = "";
    List<Cosa> cosas = new ArrayList<>(); List<Mensaje> mensajes = new ArrayList<>();
    // Nexa, lo que llega por el puente
    String est = "reposo", dicho = "", titulo = ""; final List<String> pasos = new ArrayList<>(); String[] ops = new String[0]; double voz = .02, nivel;

    final List<Zona> zonas = new ArrayList<>(); private final Map<String, double[][]> trazos = new HashMap<>();
    double A = 1; private double t, entra = 1, pos = 2, posG = 1, va, desde, hasta, vaT = 1, sube, vel; private boolean sucio = true;

    void sucio() { sucio = true; }
    /** Hay que volver a pintar pronto. */
    boolean vivo() { return sucio || entra < 1 || vaT < 1 || Math.abs(vel) > .5 || (!quieto && "oye".equals(visible())); }

    /** La pantalla que se ve: la de Nexa manda mientras oye o hace algo. */
    String visible() { return est.equals("oyendo") || est.equals("pensando") || est.equals("haciendo") ? "oye" : pantalla; }
    void ir(String q) { if (!q.equals(pantalla)) { pantalla = q; entra = quieto ? 1 : 0; vel = 0; sube = 0; busca = ""; if (al != null) al.buscando(false); } sucio = true; }
    /** Atrás: cierra lo de Nexa o vuelve al dial. false si ya estaba en el inicio. */
    boolean atras() { if (!est.equals("reposo")) { al.cancelar(); return true; } if (pantalla.equals("inicio")) return false; ir("inicio"); return true; }

    void tick(double dt) {
        t += dt; sucio = false; if (entra < 1) entra = Math.min(1, entra + dt / .22);
        if (vaT < 1) { vaT = quieto ? 1 : Math.min(1, vaT + dt / .26); poner(desde + (hasta - desde) * frena(vaT)); if (vaT >= 1) poner(mod(Math.round(hasta), n())); }
        if (Math.abs(vel) > .5 && dedo == null) { mueve(vel * dt); vel *= Math.exp(-dt * 3.2); } else if (dedo == null) vel = 0;
        voz += (Math.max(.02, est.equals("oyendo") ? nivel : est.equals("reposo") ? 0 : .25) - voz) * Math.min(1, dt * 11);
    }
    static double frena(double x) { return 1 - Math.pow(1 - Math.max(0, Math.min(1, x)), 3); }
    static double mod(double i, double n) { return n <= 0 ? 0 : ((i % n) + n) % n; }
    static double entre(double x, double a, double b) { return Math.max(a, Math.min(b, x)); }

    // ── Dibujo ──
    private double arriba() { return Math.max(0, bordeAlto - 44); }                                   // la barra de Android más alta que la de la lámina
    private double abajo() { return H - ALTO - Math.max(0, bordeBajo - 28); }
    void dibuja(Pluma q) {
        p = q; zonas.clear(); p.guardar(); A = 1; p.alfa(1); p.rellenoRect(0, 0, W, H, FONDO); String v = visible();
        double e = quieto ? 1 : frena(entra); A = e;
        switch (v) {
            case "oye": oye(); break; case "todas": todas(false); break; case "hoy": hoy(); break; case "ajustes": ajustes(); break;
            default: if (modo.equals("grande")) grande(); else if (modo.equals("lista")) todas(true); else dial();
        }
        if (v.equals("inicio") && (est.equals("pregunta") || est.equals("dice"))) tarjeta();
        p.restaurar();
    }
    /** Texto con `y` arriba, como en la lámina (renglón de 1,2). al: 'l' o 'c'. */
    void tx(double x, double y, double z, String s, int c, int peso, char al) { p.peso(peso); p.alfa(A); p.texto(s, x, y + .97 * z, z, c, al); }
    void tx(double x, double y, double z, String s, int c, int peso) { tx(x, y, z, s, c, peso, 'l'); }
    /** Si no cabe, se recorta el nombre y no la hora: «Siguiente: llamar al…, 4:30 p. m.» */
    String cortoConHora(String s, double max) { int c = s.lastIndexOf(", "); if (c < 0) return corto(s, 15, 400, max); p.peso(400); String fin = s.substring(c); return p.ancho(s, 15) <= max ? s : corto(s.substring(0, c), 15, 400, max - p.ancho(fin, 15)) + fin; }
    String corto(String s, double z, int peso, double max) { p.peso(peso); if (p.ancho(s, z) <= max) return s; int n = s.length(); while (n > 1 && p.ancho(s.substring(0, n).trim() + "…", z) > max) n--; return s.substring(0, n).trim() + "…"; }
    List<String> renglones(String s, double z, int peso, double max, int tope) {
        p.peso(peso); List<String> l = new ArrayList<>(); String r = "";
        for (String w : s.trim().split("\\s+")) { String u = r.isEmpty() ? w : r + " " + w; if (r.isEmpty() || p.ancho(u, z) <= max) r = u; else { l.add(r); r = w; } }
        if (!r.isEmpty()) l.add(r); if (l.size() > tope) { String f = String.join(" ", l.subList(tope - 1, l.size())); l = new ArrayList<>(l.subList(0, tope - 1)); l.add(corto(f, z, peso, max)); } for (int i = 0; i < l.size(); i++) l.set(i, corto(l.get(i), z, peso, max)); return l;
    }
    void disco(double x, double y, double r, int c) { if (r <= 0) return; p.alfa(A); p.empezar(); p.arco(x, y, r, 0, 2 * Math.PI); p.llenar(c, false); }
    void arco(double x, double y, double r, double a, double b, int c, double w) { if (b - a < .05) return; p.alfa(A); p.empezar(); p.arco(x, y, r, Math.toRadians(a), Math.toRadians(b)); p.trazo(c, w); }
    void caja(double x, double y, double w, double h, double r, int c) { camino(x, y, w, h, r); p.llenar(c, false); }
    void camino(double x, double y, double w, double h, double r) {
        r = Math.min(r, Math.min(w, h) / 2); double q = Math.PI / 2; p.alfa(A); p.empezar(); p.mover(x + r, y); p.linea(x + w - r, y); p.arco(x + w - r, y + r, r, -q, 0); p.linea(x + w, y + h - r); p.arco(x + w - r, y + h - r, r, 0, q); p.linea(x + r, y + h); p.arco(x + r, y + h - r, r, q, 2 * q); p.linea(x, y + r); p.arco(x + r, y + r, r, 2 * q, 3 * q); p.cerrar();
    }
    /** El aro abierto con su punto en el hueco. */
    void aro(double x, double y, double r, double w, double a, double h, double pr, double pd) { arco(x, y, r, a + h, a + 360 - h, CREMA, w); double g = Math.toRadians(a); disco(x + (r + pd) * Math.cos(g), y + (r + pd) * Math.sin(g), pr, AMBAR); }
    void logo(double x, double y, double z) { double k = z / 77.5; arco(x + 36 * k, y + 41.5 * k, 29 * k, -12, 282, CREMA, 14 * k); disco(x + 67 * k, y + 10.5 * k, 10.5 * k, AMBAR); }
    void icono(String n, double cx, double cy, double z, double w, int c) {
        double[][] l = trazos.computeIfAbsent(n, k -> Trazo.leer(ICONOS.getOrDefault(k, ICONOS.get("abrir")))); double k = z / 24; p.alfa(A);
        p.empezar(); for (double[] s : l) for (int i = 0; i < s.length; i += 2) { double x = cx + (s[i] - 12) * k, y = cy + (s[i + 1] - 12) * k; if (i == 0) p.mover(x, y); else p.linea(x, y); } p.trazo(c, w * k);
    }
    private void bola(double x, double y, double d, String n, double z, double w, int f, int c) { if (f != NADA) disco(x + d / 2, y + d / 2, d / 2, f); icono(n, x + d / 2, y + d / 2, z, w, c); }
    private void linea(double x, double y0, double y1, double b) { p.alfa(A); p.empezar(); p.mover(x - 8, y0); p.curva(x + b, (y0 + y1) / 2, x - 8, y1); p.trazo(BOTON, 2); }
    private void cabeza(String s) { double y = arriba(); logo(24, 54 + y, 26); tx(60, 57 + y, 17, s, CREMA, 500); titulo("cabeza", s, 24, 48 + y, 280, 38); }
    private Zona zona(String id, String nombre, double x, double y, double w, double h, Runnable f) { Zona z = new Zona(); z.id = id; z.nombre = nombre; z.x = x; z.y = y; z.w = w; z.h = h; z.toca = f; z.boton = f != null; zonas.add(z); return z; }
    private void titulo(String id, String s, double x, double y, double w, double h) { zona(id, s, x, y, w, h, null).titulo = true; }
    private boolean hundida(String id) { return dedo != null && !movido && id.equals(dedo.id); }
    private void boton(String id, double x, double y, double w, double h, String s, int f, double z, Runnable r) { int c = f == TARJETA || f == BOTON ? CREMA : FONDO; double a = A; if (hundida(id)) A *= .72; caja(x, y, w, h, 40, f); p.peso(500); p.alfa(A); p.texto(corto(s, z, 500, w - 24), x + w / 2, y + h / 2 + .37 * z, z, c, 'c'); A = a; zona(id, s, x, y, w, h, r); }

    /** Lo de abajo: el teléfono, la caja para hablar o buscar y el micrófono. */
    private void campo(String s, Runnable alTocar) {
        double y = 757 + abajo(); bola(24, y, 60, "tel", 26, 1.9, TARJETA, CREMA); zona("tel", "Teléfono", 24, y, 60, 60, () -> al.llamar());
        caja(92, y, 274, 60, 30, TARJETA); tx(118, y + 19, 17, s, GRIS, 400); zona("campo", s, 92, y, 214, 60, alTocar); micro(y);
    }
    private void micro(double y) { bola(312, y + 6, 48, "mic", 24, 2, AMBAR, FONDO); zona("mic", "Hablar con Nexa", 306, y, 60, 60, () -> al.hablar()); }

    // ── 1. El inicio ──
    private double centro() { return modo.equals("grande") ? H * 398 / 844 : H * 434 / 844; }
    static final class Rueda { double cx, r, w, hueco, punto, letras, x, xs, paso, abajo, arriba, z1, z0, ve, o1, o2; Rueda(double... v) { cx = v[0]; r = v[1]; w = v[2]; hueco = v[3]; punto = v[4]; letras = v[5]; x = v[6]; xs = v[7]; paso = v[8]; abajo = v[9]; arriba = v[10]; z1 = v[11]; z0 = v[12]; ve = v[13]; o1 = v[14]; o2 = v[15]; } }
    /** Los números de Órbita (nucleo.js, DIAL). */
    static final Rueda NOMBRES = new Rueda(14, 272, 24, 6.9, 19, 226, 2, 0, 15.5, 5, 5, 33, 21, 2.4, .62, .42), GRANDE = new Rueda(40, 276, 28, 8, 23, 234, -10, 10, 23.5, .7, -.9, 50, 36, 1.4, .7, .7);
    static final App[] CUATRO = { new App("llamar", "Llamar", "tel"), new App("chats", "Chats", "msj"), new App("camara", "Cámara", "camara"), new App("todas", "Apps", "menu") };
    /** En un celular más corto que el de la lámina, la rueda se encoge para no taparse con lo de arriba y lo de abajo. */
    private double chico() { return entre((H - arriba() - Math.max(0, bordeBajo - 28) - 60) / (ALTO - 60), .7, 1); }
    /** Hasta dónde puede llegar un renglón de la izquierda sin tocar la rueda. */
    private double libre(double y) { double m = chico(), r = (NOMBRES.r + NOMBRES.w / 2) * m, d = y - centro(); return Math.abs(d) >= r ? W - 24 : W + NOMBRES.cx - Math.sqrt(r * r - d * d) - 8; }
    private boolean esGrande() { return modo.equals("grande"); }
    private int n() { return esGrande() ? CUATRO.length : dial.size(); }
    private double pos() { return esGrande() ? posG : pos; } private void poner(double x) { if (esGrande()) posG = x; else pos = x; }
    App opcion(int i) { return esGrande() ? CUATRO[i] : dial.get(i); }
    int elegida() { return n() == 0 ? -1 : (int) mod(Math.round(pos()), n()); }
    void elegir(int i) { if (n() > 0) { poner(mod(i, n())); vaT = 1; sucio = true; } }

    private void rueda(Rueda g) {
        int N = n(); double m = chico(), cy = centro(), cx = W + g.cx; aro(cx, cy, g.r * m, g.w * m, 180, g.hueco, g.punto * m, 0); if (N == 0) return;
        double q = pos(); int copias = Math.max(1, (int) Math.ceil(5. / N)), T = N * copias; double a = A;
        for (int i = 0; i < T; i++) {
            double d = mod(i - q, T); if (d > T / 2.) d -= T; if (Math.abs(d) > g.ve) continue;
            double th = Math.toRadians(180 - (d * g.paso + entre(d, 0, 1) * g.abajo - entre(-d, 0, 1) * g.arriba)), f = entre(1 - Math.abs(d), 0, 1), x = g.letras * m * Math.cos(th) + g.x + f * g.xs, y = g.letras * m * Math.sin(th), z = g.z0 + (g.z1 - g.z0) * f, o = Math.abs(d) > 1.5 ? g.o2 : g.o1;
            int peso = f > .5 ? 500 : 400; A = a * (o + (1 - o) * f); p.peso(peso); p.alfa(A); double px = cx + x; p.texto(corto(opcion(i % N).nombre, z, peso, W - px - 10), px, cy + y + .37 * z, z, CREMA, 'l');
        }
        App e = opcion(elegida()); if (!e.nota.isEmpty()) { A = a * entre(1 - 3 * Math.abs(q - Math.round(q)), 0, 1); p.peso(400); p.alfa(A); p.texto(e.nota, cx - 222 * m + 4, cy + 26 * m + 16, 16, GRIS, 'l'); } A = a;
        Zona z = zona("dial", "Apps", W - 278 * m, cy - 279 * m, 278 * m, 558 * m, () -> toca(elegida())); z.dial = true; z.valor = e.nombre + (e.nota.isEmpty() ? "" : " " + e.nota) + ", " + (elegida() + 1) + " de " + N; if (!esGrande()) z.manten = () -> al.opciones(opcion(elegida()));
    }
    private void toca(int i) { if (i < 0) return; App a = opcion(i); if (!esGrande()) { al.abrir(a); return; } if (a.id.equals("llamar")) al.llamar(); else if (a.id.equals("todas")) ir("todas"); else al.ajuste(a.id); }
    private void dial() {
        double y = arriba(), a = A; rueda(NOMBRES); boolean tapa = est.equals("pregunta") || est.equals("dice"); if (tapa) A *= .28;
        p.apretado(-3.5); p.peso(400); p.alfa(A); p.texto(hora, 24, 54 + y + .87 * 92, 92, CREMA, 'l'); p.apretado(0); A = a;
        if (!tapa) { tx(27, 150 + y, 17, corto(fecha, 17, 400, libre(171 + y) - 27), GRIS, 400); if (!siguiente.isEmpty()) tx(27, 176 + y, 15, cortoConHora(siguiente, libre(195 + y) - 27), AMBAR, 400); }
        zona("reloj", hora + ". " + fecha + (siguiente.isEmpty() ? "" : ". " + siguiente), 20, 54 + y, 230, 146, () -> ir("hoy")).manten = () -> ir("ajustes");
        campo(tapa ? "Te escucho" : pide(), () -> { ir("todas"); al.buscando(true); });
    }
    private void grande() {
        double y = arriba(); rueda(GRANDE); p.apretado(-1.5); p.peso(500); p.alfa(A); p.texto(hora, 24, 52 + y + .87 * 60, 60, CREMA, 'l'); p.apretado(0); zona("reloj", hora + ". " + fecha, 20, 50 + y, 170, 64, () -> ir("hoy")).manten = () -> ir("ajustes");
        double b = 697 + abajo(), a = A; if (hundida("hablar")) A *= .8; caja(24, b, 342, 112, 56, AMBAR); p.peso(500); double w = 38 + 16 + p.ancho("Hablar", 38), x = 195 - w / 2; icono("mic", x + 19, b + 56, 38, 2, FONDO); p.alfa(A); p.peso(500); p.texto("Hablar", x + 54, b + 56 + .37 * 38, 38, FONDO, 'l'); A = a; zona("hablar", "Hablar con Nexa", 24, b, 342, 112, () -> al.hablar());
    }

    // ── Todas tus apps ──
    private double fin() { return 742 + abajo(); }
    private List<App> filtradas() { if (busca.isEmpty()) return apps; String b = llano(busca); List<App> l = new ArrayList<>(), otras = new ArrayList<>(); for (App a : apps) if (a.llano.startsWith(b)) l.add(a); else if ((" " + a.llano).contains(" " + b)) otras.add(a); if (l.isEmpty() && otras.isEmpty()) for (App a : apps) if (a.llano.contains(b)) l.add(a); l.addAll(otras); return l; }
    App primera() { List<App> l = filtradas(); return busca.isEmpty() || l.isEmpty() ? null : l.get(0); }
    void buscar(String s) { if (s.trim().equals(busca)) return; busca = s.trim(); sube = vel = 0; sucio = true; }
    /** Dónde va la caja de escribir: x, y, ancho y alto. */
    double[] cajaBuscar() { return new double[] { 50, 757 + abajo(), 254, 60 }; }
    private double maximo() { return Math.max(0, filtradas().size() * 70 - 20 - (fin() - 112 - arriba())); }
    private void mueve(double d) { double n = entre(sube + d, 0, maximo()); if (n == sube) vel = 0; sube = n; sucio = true; }
    private void todas(boolean casa) {
        double y0 = arriba(), y1 = fin(); List<App> l = filtradas(); sube = entre(sube, 0, maximo());
        linea(58, 112 + y0, y1, 22); p.guardar(); p.recortarRect(0, 100 + y0, W, y1 - 100 - y0); double base = A, medio = (y1 - 112 - y0) / 2 - 25, tramo = medio * 4.6 / 4;
        char antes = 0; for (int i = 0; i < l.size(); i++) {
            App a = l.get(i); boolean nueva = a.letra() != antes; antes = a.letra(); double y = 112 + y0 + i * 70 - sube; if (y < 40 + y0 || y > y1) continue;
            double u = (y - 112 - y0 - medio) / tramo, x = 34 + 26 * (1 - u * u); A = base * entre((y - 88 - y0) / 24, 0, 1) * entre((y1 - y) / 34, 0, 1); double al0 = A; if (hundida("app:" + a.id)) A *= .6;
            if (a.imagen != null && !a.vetada && a.icono == null) { disco(x + 25, y + 25, 25, TARJETA); p.alfa(A); p.imagen(a.imagen, x + 11, y + 11, 28, CREMA); }
            else if (a.icono == null && !a.vetada) { disco(x + 25, y + 25, 25, TARJETA); p.peso(500); p.alfa(A); p.texto(a.nombre.substring(0, 1).toUpperCase(Locale.ROOT), x + 25, y + 25 + .37 * 21, 21, CREMA, 'c'); }
            else bola(x, y, 50, a.vetada ? "candado" : a.icono, 23, 1.9, TARJETA, a.vetada ? GRIS : CREMA);
            String n = a.vetada ? "Nexa no entra aquí" : a.nota; if (nueva && busca.isEmpty()) tx(16, y + 17, 14, String.valueOf(a.letra()), AMBAR, 500); tx(x + 68, y + (n.isEmpty() ? 12 : 4), 21, corto(a.nombre, 21, 500, 350 - x - 68), CREMA, 500); if (!n.isEmpty()) tx(x + 68, y + 30, 14, n, GRIS, 400); A = al0;
            double z0 = Math.max(y - 8, 100 + y0), z1 = Math.min(y + 60, y1); if (z1 - z0 > 20) { Zona z = zona("app:" + a.id, a.nombre + (n.isEmpty() ? "" : ". " + n), 0, z0, 350, z1 - z0, () -> al.abrir(a)); z.manten = () -> al.opciones(a); }
        } A = base; p.restaurar();
        if (l.isEmpty()) { tx(24, 130 + y0, 21, "No tienes esa app", CREMA, 500); tx(24, 160 + y0, 16, "Prueba con otra palabra.", GRIS, 400); titulo("vacio", "No tienes esa app", 24, 126 + y0, 330, 60); }
        cabeza("Todas tus apps"); if (!casa) { bola(318, 42 + y0, 48, "x", 24, 1.9, NADA, CREMA); zona("cerrar", "Cerrar", 318, 42 + y0, 48, 48, () -> ir("inicio")); } else zona("ajustes", "Ajustes de Lurveta OS", 0, 0, 0, 0, () -> ir("ajustes"));
        if (busca.isEmpty()) { char ya = primera(l); double paso = (y1 - 124 - y0 - 18) / 25.75; for (int i = 0; i < 26; i++) { char c = (char) ('A' + i); boolean s = c == ya; tx(366, 124 + y0 + i * paso, 12, String.valueOf(c), s ? AMBAR : GRIS, s ? 500 : 400); } }
        double y = 757 + abajo(); caja(24, y, 342, 60, 30, TARJETA); if (!campoPropio) tx(50, y + 19, 17, busca.isEmpty() ? "Busca una app" : busca, busca.isEmpty() ? GRIS : CREMA, 400); micro(y);
    }
    private char primera(List<App> l) { int i = (int) Math.floor((sube + 30) / 70); return l.isEmpty() ? 'A' : l.get(Math.max(0, Math.min(l.size() - 1, i))).letra(); }
    private void salta(double y) { double paso = (fin() - 124 - arriba() - 18) / 25.75; int k = (int) entre(Math.floor((y - 124 - arriba()) / paso), 0, 25); char c = (char) ('A' + k); List<App> l = filtradas(); int i = 0; while (i < l.size() - 1 && l.get(i).letra() < c) i++; double n = entre(i * 70, 0, maximo()); if (n != sube) { sube = n; al.toque(); } vel = 0; sucio = true; }

    // ── 2. Nexa ──
    /** ¿Nexa está oyendo o esperando una respuesta en esta pantalla? */
    boolean atiende() { return est.equals("oyendo") || est.equals("pregunta"); }
    void reposo() { est = "reposo"; dicho = titulo = ""; ops = new String[0]; pasos.clear(); nivel = 0; sucio = true; }
    /** Lo que Nexa cuenta (docs/puente-nexa.md). */
    void nexa(String op, String s, String q, String[] o, double n) {
        switch (op) {
            case "oir": reposo(); est = "oyendo"; break; case "abrio": break; case "palabras": if (est.equals("oyendo")) dicho = s; break; case "nivel": nivel = entre(n, 0, 1); break;
            case "pensar": est = "pensando"; break; case "hacer": if (!est.equals("haciendo") && !est.equals("oyendo") && !est.equals("pensando")) reposo(); est = "haciendo"; if (!s.isEmpty() && (pasos.isEmpty() || !pasos.get(pasos.size() - 1).equals(s))) pasos.add(s); break;
            case "decir": { String t = q; reposo(); if (!s.isEmpty()) { est = "dice"; dicho = s; titulo = t; } break; } case "preguntar": reposo(); est = "pregunta"; dicho = s; titulo = q; ops = o == null ? new String[0] : o; break; case "fallar": reposo(); est = "dice"; dicho = s.isEmpty() ? "No pude hacerlo" : s; break;
            case "acabar": break; case "aviso": if (est.equals("reposo")) { est = "dice"; titulo = q; dicho = s; } break; case "dijo": case "cerrar": case "elige": if (!est.equals("dice")) reposo(); break; default: return;
        }
        sucio = true;
    }
    private void oye() {
        double k = (H - ALTO) / 2, cy = 354 + k, a = -45 + (quieto ? 0 : (t * 26) % 360); String q = est.equals("oyendo") ? "Te oigo" : est.equals("pensando") ? "Ya va" : "Haciéndolo"; cabeza(q);
        if (!quieto) marcas(195, cy, 136, 19, a, 11, voz); aro(195, cy, 136, 19, a, 11, 15, 0);
        List<String> l = dicho.isEmpty() ? new ArrayList<>() : renglones("«" + dicho + "»", 25, 500, 220, 4); double y = cy - l.size() * 16.5 - 21 + (l.size() == 2 ? 0 : 0); for (int i = 0; i < l.size(); i++) tx(195, y + i * 33, 25, l.get(i), CREMA, 500, 'c'); if (!dicho.isEmpty()) zona("dicho", dicho, 59, cy - 136, 272, 272, null);
        int n = pasos.size(), d = Math.max(0, n - 4); for (int i = d; i < n; i++) { String s = (i + 1) + ". " + pasos.get(i); tx(195, 570 + k + (i - d) * 32, 19, corto(s, 19, 400, 340), i == n - 1 && n > 1 && est.equals("haciendo") ? CREMA : i == 0 && n <= 2 ? CREMA : GRIS, 400, 'c'); zona("paso" + i, s, 24, 566 + k + (i - d) * 32, 342, 30, null); }
        boton("cancelar", 24, 757 + abajo(), 342, 60, "Cancelar", TARJETA, 18, () -> al.cancelar());
    }
    /** Las marcas de la voz (nucleo.js, marcas). */
    private void marcas(double cx, double cy, double r, double w, double a, double h, double v0) {
        for (int pasada = 0; pasada < 2; pasada++) { p.alfa(A); p.empezar(); boolean hay = false; for (int i = 0; i < 72; i++) {
            double g = i * 5, q = mod(g - a, 360); if (q < h + 5 || q > 355 - h) continue; double u = (q - h) / (360 - 2 * h), e = Math.pow(Math.sin(Math.PI * u), .6), v = v0 * e * Math.pow(Math.abs(Math.sin(u * 17 + t * 6) * .6 + Math.sin(u * 41 - t * 9) * .4), 1.3);
            if (v > .05 != (pasada == 1)) continue; hay = true; double c = Math.cos(Math.toRadians(g)), s = Math.sin(Math.toRadians(g)), r1 = r + w / 2 + 9, r2 = r + w / 2 + 12 + v * r * .27; p.mover(cx + r1 * c, cy + r1 * s); p.linea(cx + r2 * c, cy + r2 * s); } if (hay) p.trazo(pasada == 1 ? CREMA : APAGADO, 3.2); }
    }
    /** Lo que Nexa contesta o pregunta, sobre el inicio. */
    private void tarjeta() {
        List<String> l = renglones(dicho, 20, 400, 298, 6); boolean b = ops.length > 0; double alto = 64 + l.size() * 27 + (b ? 27 + 54 + 24 : 26), y = 694 + abajo() - alto; double a = A;
        p.sombra(40, 12, .8); caja(24, y, 342, alto, 34, TARJETA); p.sinSombra(); camino(24, y, 342, alto, 34); p.trazo(CREMA, 1.5); logo(44, y + 20, 30); String q = titulo.isEmpty() ? "Nexa" : titulo; tx(86, y + 24, 18, corto(q, 18, 500, 260), CREMA, 500); for (int i = 0; i < l.size(); i++) tx(46, y + 64 + i * 27, 20, l.get(i), CREMA, 400);
        zona("tarjeta", q + ". " + dicho, 24, y, 342, b ? alto - 82 : alto, null); int n = Math.min(3, ops.length); double w = n == 2 ? 0 : (302 - (n - 1) * 8.) / Math.max(1, n), x = 44;
        for (int i = 0; i < n; i++) { final int k = i; double ww = n == 2 ? (i == 0 ? 148 : 146) : w; boton("op" + i, x, y + alto - 78, ww, 54, ops[i], i == 0 ? CREMA : BOTON, 17, () -> al.elige(k, ops[k])); x += ww + 8; } A = a;
    }
    static final String[] CUANTAS = { "Nada pendiente", "Te queda una cosa", "Te quedan dos cosas", "Te quedan tres cosas", "Te quedan cuatro cosas", "Te quedan cinco cosas", "Te quedan seis cosas" };
    private void hoy() {
        double y0 = arriba(), b = abajo(); int c = Math.min(3, cosas.size()), m = Math.min(2, mensajes.size()); double hay = 675 + b - y0; while (m > 0 && 530 - (3 - c) * 104 + m * 70 - 22 > hay) m--; while (c > 1 && 196 + (c - 1) * 104 + 28 > hay) c--; String q = cosas.size() < CUANTAS.length ? CUANTAS[cosas.size()] : "Te quedan " + cosas.size() + " cosas"; cabeza("Hoy"); tx(24, 104 + y0, 32, q, CREMA, 500); titulo("cuantas", q, 24, 100 + y0, 342, 48);
        if (c + m > 0) linea(58, 170 + y0, m > 0 ? 640 + y0 : 196 + c * 104 - 20 + y0, 26); double[] dx = { 4, 10, 8 };
        for (int i = 0; i < c; i++) { Cosa k = cosas.get(i); double y = 196 + y0 + i * 104; aro(52 + dx[i], y, 14, 6, mod(k.hora * 60 + 90, 360), 33, 5, 0); String d = decirHora(k.hora) + (k.detalle.isEmpty() ? "" : " · " + k.detalle); tx(96, y - 25, 21, corto(k.que, 21, 500, 270), CREMA, 500); tx(96, y + 2, 16, corto(d, 16, 400, 270), GRIS, 400); zona("cosa" + i, k.que + ". " + d, 24, y - 28, 342, 56, null); }
        if (m > 0) { double y = 486 + y0 - (3 - c) * 104; tx(96, y, 15, "Mensajes", AMBAR, 500); titulo("mensajes", "Mensajes", 96, y - 4, 200, 28); for (int i = 0; i < m; i++) { Mensaje k = mensajes.get(i); double v = y + 44 + i * 70; bola(38, v - 6, 40, "msj", 20, 1.9, TARJETA, CREMA); tx(96, v - 12, 19, corto(k.quien, 19, 500, 270), CREMA, 500); tx(96, v + 13, 16, corto(k.que, 16, 400, 270), GRIS, 400); zona("msj" + i, k.quien + ". " + k.que, 24, v - 14, 342, 56, null); } }
        if (c + m > 0) boton("leer", 24, 683 + b, 342, 60, m > 0 ? "Léemelos en voz alta" : "Léemelo en voz alta", CREMA, 19, () -> al.leer()); campo(pide(), () -> { ir("todas"); al.buscando(true); });
    }
    /** 16,5 → «4:30 p. m.» */
    static String decirHora(double h) { int m = (int) Math.round(h * 60), x = m / 60 % 24; return (x % 12 == 0 ? 12 : x % 12) + ":" + String.format(Locale.ROOT, "%02d", m % 60) + (x < 12 ? " a. m." : " p. m."); }

    // ── 3. Tu inicio, y la salida ──
    static final Map<String, String> MODOS = new HashMap<>(); static { MODOS.put("dial", "Dial. Toca para cambiar"); MODOS.put("lista", "Lista. Toca para cambiar"); MODOS.put("grande", "Letra grande. Toca para cambiar"); } boolean modoTocado;
    private void ajustes() {
        double y0 = arriba(), b = abajo(); cabeza("Tu inicio"); String s = esInicio ? "Lurveta OS es tu inicio" : "Prueba Lurveta OS"; tx(24, 104 + y0, 30, s, CREMA, 500); titulo("titulo", s, 24, 100 + y0, 342, 44); tx(24, 146 + y0, 16, esInicio ? "Puedes volver al tuyo cuando quieras." : "Tu inicio de siempre sigue siendo el tuyo.", GRIS, 400);
        double g = entre((655 + b - 12 - 190 - y0) / 4, 58, 92);
        fila(190 + y0, "casa", "Cómo se ve", modoTocado ? MODOS.get(modo) : "Dial, lista o letra grande", () -> { modoTocado = true; modo = modo.equals("dial") ? "lista" : modo.equals("lista") ? "grande" : "dial"; sucio = true; al.ajuste("modo"); }); fila(190 + y0 + g, "campana", "Avisos", "Con el celular bloqueado, sin detalles", () -> al.ajuste("avisos")); fila(190 + y0 + 2 * g, "voz", "Todo por voz", "Funciona sin mirar la pantalla", () -> al.ajuste("voz")); if (hayMano) fila(190 + y0 + 3 * g, "mano", "Cámara con la mano", "Una prueba de realidad aumentada", () -> al.ajuste("mano"));
        boton("volver", 24, 655 + b, 342, 66, esInicio ? "Volver a mi inicio de siempre" : "Usar como mi inicio", CREMA, 19, () -> al.usar(!esInicio)); String[] u = esInicio ? new String[] { "También: di «nexa, vuelve a mi inicio»", "Aquí llegas con el dedo quieto en el fondo" } : new String[] { "Vuelves al tuyo desde aquí mismo.", "Aquí llegas con el dedo quieto en el fondo" }; for (int i = 0; i < 2; i++) tx(195, 744 + b + i * 24, 15, u[i], GRIS, 400, 'c'); zona("tambien", u[0] + " " + u[1], 24, 740 + b, 342, 50, null);
    }
    private void fila(double y, String ic, String s, String d, Runnable f) { double a = A; if (hundida("fila:" + ic)) A *= .72; double g = entre((655 + abajo() - 12 - 190 - arriba()) / 4, 58, 92) - 10, m = y + g / 2 - 41; caja(24, y, 342, g, 28, TARJETA); bola(40, m + 17, 48, ic, 23, 1.9, g < 60 ? NADA : BOTON, CREMA); tx(104, m + 17, 19, s, CREMA, 500); tx(104, m + 43, 15, corto(d, 15, 400, 256), GRIS, 400); A = a; zona("fila:" + ic, s + ". " + d, 24, y, 342, g, f); }

    // ── El dedo ──
    private static final class Dedo { double x, y, x0, y0, pos, sube, t, t0; String id = "", zona = ""; Zona z; }
    private Dedo dedo; private boolean movido, largo;
    Zona en(double x, double y) { for (int i = zonas.size() - 1; i >= 0; i--) { Zona z = zonas.get(i); if ((z.toca != null || z.id.equals("tarjeta")) && x >= z.x && x < z.x + z.w && y >= z.y && y < z.y + z.h) return z; } return null; }
    /** El dial tapa casi toda la pantalla: lo pequeño que está encima gana. */
    private Zona bajo(double x, double y) { Zona r = null; for (Zona z : zonas) if (z.toca != null && x >= z.x && x < z.x + z.w && y >= z.y && y < z.y + z.h && (r == null || r.dial || !z.dial)) r = z; return r; }
    void baja(double x, double y, double s) { Dedo d = new Dedo(); d.x = d.x0 = x; d.y = d.y0 = y; d.t = d.t0 = s; d.pos = pos(); d.sube = sube; d.z = bajo(x, y); d.id = d.z == null ? "" : d.z.id; boolean lista = hayLista(); d.zona = lista ? (x > 350 && busca.isEmpty() && y > 110 + arriba() && y < fin() ? "letras" : y < fin() ? "lista" : "") : d.z != null && d.z.dial ? "dial" : ""; dedo = d; movido = largo = false; vel = 0; if (vaT < 1) { vaT = 1; } if (d.zona.equals("letras")) salta(y); sucio = true; }
    void corre(double x, double y, double s) {
        Dedo d = dedo; if (d == null || largo) return; if (Math.hypot(x - d.x0, y - d.y0) > 8) movido = true; double dt = Math.max(.001, s - d.t);
        if (d.zona.equals("letras")) salta(y); else if (movido && d.zona.equals("lista")) { double v = (d.y - y) / dt; vel = .7 * vel + .3 * v; sube = entre(d.sube + d.y0 - y, 0, maximo()); }
        else if (movido && d.zona.equals("dial") && n() > 0) { int a = elegida(); vel = .7 * vel + .3 * ((d.y - y) / 74 / dt); poner(d.pos - (y - d.y0) / 74); if (a != elegida()) al.toque(); }
        d.x = x; d.y = y; d.t = s; sucio = true;
    }
    void sube(double x, double y, double s) {
        Dedo d = dedo; if (d == null) return; dedo = null; sucio = true; if (largo) return; boolean parado = s - d.t > .06;
        if (d.zona.equals("letras")) return; if (d.zona.equals("lista") && movido) { if (parado) vel = 0; vel = entre(vel, -5200, 5200); return; }
        if (d.zona.equals("dial")) { double v = vel; vel = 0; if (n() == 0) return; if (movido) { gira(Math.round(pos() + (parado ? 0 : entre(v * .16, -2, 2)))); return; } int pasos = (int) Math.round((y - centro()) / 80); if (pasos != 0) { gira(Math.round(pos()) + entre(pasos, -2, 2)); al.toque(); return; } }
        // Subir el dedo desde abajo abre todas las apps; tocar es tocar
        if (movido) { if (visible().equals("inicio") && d.y0 - y > 60 && Math.abs(x - d.x0) < 120) ir("todas"); else if (visible().equals("ajustes") || visible().equals("hoy")) { if (y - d.y0 > 120) ir("inicio"); } return; }
        if (d.z != null) d.z.toca.run();
    }
    boolean hayLista() { return visible().equals("todas") || (visible().equals("inicio") && modo.equals("lista")); }
    /** Una página de la lista, para TalkBack. */
    boolean pagina(int d) { double antes = sube; mueve(d * 420); vel = 0; return sube != antes; }
    void suelta() { dedo = null; vel = 0; sucio = true; }
    /** Medio segundo sin moverse. true si eso hacía algo. */
    boolean mantiene() { Dedo d = dedo; if (d == null || movido || d.z == null || d.z.manten == null) { if (d != null && !movido && d.z == null && visible().equals("inicio")) { largo = true; ir("ajustes"); return true; } return false; } if (d.z.dial && Math.abs(d.y - centro()) > 40) return false; largo = true; d.z.manten.run(); return true; }
    void gira(double a) { desde = pos(); hasta = a; vaT = quieto ? 1 : 0; if (quieto) poner(mod(Math.round(a), n())); sucio = true; }

    // ── Iconos (los de Órbita y los de las láminas) ──
    static final Map<String, String> ICONOS = new HashMap<>(); static { String[] l = {
        "mic", "M12 3.5a3 3 0 013 3v5a3 3 0 01-6 0v-5a3 3 0 013-3zM5.5 11.5a6.5 6.5 0 0013 0M12 18v3",
        "tel", "M6 3.5h3l1.6 4.4-2 1.5a11 11 0 006 6l1.5-2 4.4 1.6v3a2 2 0 01-2.2 2A16.5 16.5 0 014 5.7a2 2 0 012-2.2z",
        "msj", "M4 5.5h16v11h-9l-4.5 3.5v-3.500H4z", "lupa", "M10.5 4a6.5 6.5 0 1 0 0 13a6.5 6.5 0 1 0 0 -13zM15.5 15.5L20.5 20.5", "abrir", "M5 5h6M5 5v14h14v-6M13 4.500h6.500V11M19 5l-8 8",
        "ajustes", "M4 7h10M18 7h2M4 17h2M10 17h10M16 4.800a2.200 2.200 0 100 4.400 2.200 2.200 0 000-4.400zM8 14.800a2.200 2.200 0 100 4.400 2.200 2.200 0 000-4.400z", "subir", "M12 16V4M7 8.500L12 3.500l5 5M4.500 15v5h15v-5",
        "campana", "M6.500 16V11a5.500 5.500 0 0111 0v5l1.500 2H5zM10 20.500h4", "menu", "M4 8h16M4 16h16", "x", "M6 6l12 12M18 6L6 18", "ok", "M5 12.500l4.500 4.500L19.500 7", "voz", "M4 9.500v5h3.500L12 18.500v-13L7.500 9.500zM15.500 9a4 4 0 010 6M18 6.500a7.800 7.800 0 010 11", "play", "M8 5.200v13.600l11-6.800z",
        "camara", "M4 8h3.500l1.500-2.500h6L16.500 8H20v11H4zM12 10.200a3.200 3.200 0 100 6.400 3.200 3.200 0 000-6.400z", "nota", "M9 18V5.500l10-2V16M9 18a2.500 2.500 0 11-5 0 2.500 2.500 0 015 0zM19 16a2.500 2.500 0 11-5 0 2.500 2.500 0 015 0z", "foto", "M4 5h16v14H4zM4 15l4.500-4 4 3.500 3-2.500L20 16M15.500 9.500h.01", "reloj", "M12 4a8 8 0 100 16 8 8 0 000-16zM12 8v4.200l3 1.800",
        "candado", "M6.500 11h11v8.500h-11zM8.800 11V8a3.200 3.200 0 016.400 0v3", "casa", "M4 11.500L12 4.500l8 7M6 10v9.500h12V10", "mano", "M8 12V6.200a1.400 1.400 0 012.800 0V11m0-1V4.700a1.400 1.400 0 012.800 0V11m0-4.500a1.400 1.400 0 012.800 0V12m0-2.800a1.400 1.400 0 012.800 0V15a6 6 0 01-6 6h-1.400a6 6 0 01-4.900-2.600L4.600 14a1.500 1.500 0 012.300-1.800L8 13.200",
        "mapa", "M12 21s-6.500-6-6.500-11a6.500 6.500 0 0113 0c0 5-6.500 11-6.500 11zM12 7.800a2.200 2.200 0 100 4.400 2.200 2.200 0 000-4.400z", "ojo", "M2.500 12S6 5.500 12 5.500 21.500 12 21.500 12 18 18.500 12 18.500 2.500 12 2.500 12zM12 9.300a2.700 2.700 0 100 5.400 2.700 2.700 0 000-5.400z" }; for (int i = 0; i < l.length; i += 2) ICONOS.put(l[i], l[i + 1]); }

    /** Lee un trazo de SVG y lo deja en líneas cortas: así lo pinta igual cualquier lápiz. */
    static final class Trazo {
        private static final java.util.regex.Pattern NUM = java.util.regex.Pattern.compile("[MmLlHhVvCcSsAaZz]|-?\\d*\\.?\\d+");
        static double[][] leer(String d) {
            List<String> k = new ArrayList<>(); java.util.regex.Matcher m = NUM.matcher(banderas(d)); while (m.find()) k.add(m.group()); List<double[]> fin = new ArrayList<>(); List<Double> l = new ArrayList<>(); double x = 0, y = 0, x0 = 0, y0 = 0, cx = 0, cy = 0; char c = 'M', previo = 'M'; int i = 0;
            while (i < k.size()) {
                if (Character.isLetter(k.get(i).charAt(0))) c = k.get(i++).charAt(0); else if (c == 'M') c = 'L'; else if (c == 'm') c = 'l'; boolean r = Character.isLowerCase(c); double bx = r ? x : 0, by = r ? y : 0; char C = Character.toUpperCase(c);
                switch (C) {
                    case 'M': corta(fin, l); x0 = x = bx + n(k, i++); y0 = y = by + n(k, i++); pon(l, x, y); break;
                    case 'L': x = bx + n(k, i++); y = by + n(k, i++); pon(l, x, y); break;
                    case 'H': x = bx + n(k, i++); pon(l, x, y); break; case 'V': y = by + n(k, i++); pon(l, x, y); break;
                    case 'Z': x = x0; y = y0; pon(l, x, y); corta(fin, l); pon(l, x, y); break;
                    case 'C': case 'S': { double ax, ay; if (C == 'C') { ax = bx + n(k, i++); ay = by + n(k, i++); } else { boolean s = previo == 'C' || previo == 'S'; ax = s ? 2 * x - cx : x; ay = s ? 2 * y - cy : y; } double b1 = bx + n(k, i++), b2 = by + n(k, i++), ex = bx + n(k, i++), ey = by + n(k, i++); for (int q = 1; q <= 14; q++) { double u = q / 14., v = 1 - u; pon(l, v * v * v * x + 3 * v * v * u * ax + 3 * v * u * u * b1 + u * u * u * ex, v * v * v * y + 3 * v * v * u * ay + 3 * v * u * u * b2 + u * u * u * ey); } cx = b1; cy = b2; x = ex; y = ey; break; }
                    case 'A': { double R = n(k, i++); i += 2; boolean grande = n(k, i++) == 1, hora = n(k, i++) == 1; double ex = bx + n(k, i++), ey = by + n(k, i++), dx = ex - x, dy = ey - y, q = Math.hypot(dx, dy); R = Math.max(R, q / 2); double h = Math.sqrt(Math.max(0, R * R - q * q / 4)) * (grande == hora ? -1 : 1), ox = (x + ex) / 2 - h * dy / q, oy = (y + ey) / 2 + h * dx / q, a0 = Math.atan2(y - oy, x - ox), a1 = Math.atan2(ey - oy, ex - ox), g = a1 - a0; if (hora && g <= 0) g += 2 * Math.PI; if (!hora && g >= 0) g -= 2 * Math.PI; int z = Math.max(4, (int) Math.ceil(Math.abs(g) / .16)); for (int s = 1; s <= z; s++) pon(l, ox + R * Math.cos(a0 + g * s / z), oy + R * Math.sin(a0 + g * s / z)); x = ex; y = ey; break; }
                } previo = C;
            } corta(fin, l); return fin.toArray(new double[0][]);
        }
        /** Las dos banderas de un arco pueden ir pegadas al número siguiente («0 013 3»): se separan. */
        private static String banderas(String d) { java.util.regex.Matcher m = java.util.regex.Pattern.compile("([Aa])([^A-Za-z]+)").matcher(d); StringBuilder t = new StringBuilder(); int pie = 0; while (m.find()) { StringBuilder s = new StringBuilder(); String r = m.group(2).trim(); while (!r.isEmpty()) { java.util.regex.Matcher q = java.util.regex.Pattern.compile("^\\s*(-?[\\d.]+)[ ,]*(-?[\\d.]+)[ ,]+(-?[\\d.]+)[ ,]+([01])[ ,]*([01])[ ,]*(-?\\d*\\.?\\d+)[ ,]*(-?\\d*\\.?\\d+)[ ,]*").matcher(r); if (!q.find()) break; s.append(' '); for (int i = 1; i <= 7; i++) s.append(q.group(i)).append(' '); r = r.substring(q.end()); } t.append(d, pie, m.start()).append(m.group(1)).append(s); pie = m.end(); } return t.append(d.substring(pie)).toString(); }
        private static double n(List<String> k, int i) { return Double.parseDouble(k.get(i)); }
        private static void pon(List<Double> l, double x, double y) { l.add(x); l.add(y); }
        private static void corta(List<double[]> f, List<Double> l) { if (l.size() > 2) { double[] a = new double[l.size()]; for (int i = 0; i < a.length; i++) a[i] = l.get(i); f.add(a); } l.clear(); }
    }
}
