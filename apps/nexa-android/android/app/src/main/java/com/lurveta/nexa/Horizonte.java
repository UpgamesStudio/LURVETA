package com.lurveta.nexa;

import static com.lurveta.nexa.Tema.*;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;

/**
 * 0.6.9 · Horizonte, la burbuja de Nexa que vive en la orilla (diseño elegido por el dueño el 25 de diciembre). La burbuja
 * descansa asomada en el borde; al hablarle, su negro corre por todo el borde de la pantalla como el aro de Órbita y las
 * palabras salen del borde en una lengüeta que busca el hueco donde menos letra tapa.
 *
 * Esta clase es el motor sin Android, traído línea a línea del prototipo aprobado (nexa-rediseno/burbuja-nueva/horizonte/
 * fuente/horizonte.js): los resortes, los estados, qué toques son de Nexa y cuáles de la app de abajo, dónde sale la
 * lengüeta y el dibujo. Dibuja con un `Lapiz` (arcos, líneas, curvas, círculos y texto), que en el teléfono es el Canvas y en
 * las pruebas puede ser cualquier otro. Todo en dp. El cerebro (oír, pensar, hacer) sigue en PanelNexa: aquí solo se ve.
 */
final class Horizonte {
    static final double PI = Math.PI, G = PI / 180;

    /** Con qué se dibuja: el Canvas en el teléfono. Medidas en dp; ángulos en radianes. */
    interface Lapiz {
        void guardar(); void restaurar();
        void alfa(double a);
        void sombra(double blur, double dy, double a); void sinSombra();
        void empezar(); void mover(double x, double y); void linea(double x, double y); void curva(double cx, double cy, double x, double y);
        void arco(double cx, double cy, double r, double a0, double a1); void cerrar(); void rect(double x, double y, double w, double h);
        void llenar(int color, boolean parImpar); void trazo(int color, double ancho);
        void recortar(boolean parImpar); void recortarRect(double x, double y, double w, double h);
        void rellenoRect(double x, double y, double w, double h, int color);
        /** alin: 'l' izquierda, 'c' centro. Letra Outfit 500. */
        void texto(String s, double x, double y, double z, int color, char alin);
        double ancho(String s, double z);
    }

    /** Lo que pasa por un toque o un estado, para que el teléfono haga su parte (sonar, vibrar, oír, enviar…). */
    interface Oyente {
        void aviso(String que, String texto);      // «abre», «cierra», «paso», «hecho»… (sonidos.js) y lo que se dice
        void toque();                              // tocó la burbuja en reposo: a oír
        void cierra();                             // tocó la burbuja mientras oía, preguntaba o falló
        void para();                               // tocó la burbuja mientras pensaba o hacía algo
        void sostiene();                           // la mantuvo 450 ms: habla como audio
        void suelta(boolean enviar);               // la soltó (enviar) o deslizó para cancelar
        void atajo(String cual);                   // «repetir», «leer», «escribir», «traducir», «describir»
        void elige(int i);                         // eligió una respuesta
        void movida(int lado, double y);           // la dejó en otro sitio
    }

    // ── Un resorte (masa 1): fuerza y freno ──
    static final class R {
        double x, a, v, k, c;
        R(double x, double k, double c) { this.x = this.a = x; this.k = k; this.c = c; }
        void tick(double dt, boolean quieto) {
            if (quieto) { x = a; v = 0; return; }
            int n = (int) Math.ceil(dt / .008); if (n < 1) n = 1; dt /= n;
            for (int i = 0; i < n; i++) { v += (k * (a - x) - c * v) * dt; x += v * dt; }
        }
        void ya(double y) { x = a = y; v = 0; }
        boolean llego(double tol) { return Math.abs(x - a) < tol && Math.abs(v) < tol * 4; }
    }

    static double cl(double x, double a, double b) { return Math.max(a, Math.min(b, x)); }
    static double cl(double x) { return cl(x, 0, 1); }
    static double mix(double a, double b, double p) { return a + (b - a) * p; }
    static double ss(double a, double b, double x) { x = cl((x - a) / (b - a)); return x * x * (3 - 2 * x); }
    static double eo(double x) { return 1 - Math.pow(1 - cl(x), 3); }
    static double rebote(double x) { x = cl(x); double n = 7.5625, d = 2.75; if (x < 1 / d) return n * x * x; if (x < 2 / d) { x -= 1.5 / d; return n * x * x + .75; } if (x < 2.5 / d) { x -= 2.25 / d; return n * x * x + .9375; } x -= 2.625 / d; return n * x * x + .984375; }
    static int mc(int a, int b, double p) {
        p = cl(p); int r = (int) Math.round(mix((a >> 16) & 255, (b >> 16) & 255, p)), g = (int) Math.round(mix((a >> 8) & 255, (b >> 8) & 255, p)), bl = (int) Math.round(mix(a & 255, b & 255, p));
        return 0xFF000000 | (r << 16) | (g << 8) | bl;
    }

    static final String[] ACC_NOMBRE = { "repetir", "Repetir", "leer", "Leer", "escribir", "Escribir", "traducir", "Traducir", "describir", "Describir" };
    static String nombreAcc(String k) { for (int i = 0; i < ACC_NOMBRE.length; i += 2) if (ACC_NOMBRE[i].equals(k)) return ACC_NOMBRE[i + 1]; return k; }

    // ── Estado ──
    double W, H, radio = 36; boolean quieto, ligera;
    /** 0.6.10: cuánto crece la letra (la del teléfono por la de Ajustes, de 1 a 2). Con 1 todo mide lo del diseño aprobado. */
    double letra = 1, zAtajo = 16.5, zOp = 18, renglon = 24, sep = 82;
    double t = 0, te = 0; String est = "reposo"; final List<double[]> cola = new ArrayList<>(); final List<Runnable> colaF = new ArrayList<>();
    Oyente al; boolean fija;
    int lado = 1; double casaY;
    final R by, sx, kb, oculta, presa, pr, lleno, rev, lin, bb, bs, rx, mini, gc, gh, rr, gris, tacha, lw, lh, ly, la, ow, dia, apaga;
    String escena = "normal";          // «normal», «video», «juego»: lo que tiene delante el teléfono
    List<String> pals = new ArrayList<>(); int np = 0; double tn = 0; boolean hablo = false; String primeroAcc = "repetir";
    double voz = 0, vozA = 0, nivel = 0; String txt = ""; double kTxt = 0, durTxt = 1; String[] ops = new String[0]; int eleg = -1; boolean riesgo; String pide = "";
    String paso = ""; double asoma = 0, sp = 0;
    Dedo dedo; boolean hold, arr, porVoz, act, junto, abajo = true, oyeDeVerdad;
    String aviso = ""; int iLleno = -1;
    /** Dónde hay letra en la app de abajo: {x, y, w, h, peso} en dp. Lo llena el teléfono con lo que da accesibilidad. */
    final List<double[]> tx = new ArrayList<>();
    double[][] zAcc, zOps; String[] visAcc; double[] wAcc; List<String> visLs; double visZ = 17; int visN; boolean visMio;
    String estL; double lwAntes;
    double zonaW = 44, zonaH = 72;

    static final class Dedo { double x, y, x0, y0, by, t; boolean en, dia, app, sirve; double[] z; int zi = -1; boolean zMant; String zAccion; }

    Horizonte(double W, double H) {
        this.W = W; this.H = H; casaY = H * .5;
        by = new R(casaY, 260, 26); sx = new R(0, 260, 26); kb = new R(0, 180, 26); oculta = new R(0, 170, 24); presa = new R(1, 420, 24);
        pr = new R(0, 90, 20); lleno = new R(0, 300, 34);
        rev = new R(0, 46, 13.5); lin = new R(0, 90, 19); bb = new R(27, 220, 19); bs = new R(34, 220, 22); rx = new R(5, 220, 20); mini = new R(0, 170, 24);
        gc = new R(-135, 200, 19); gh = new R(33, 260, 24); rr = new R(12.5, 300, 19); gris = new R(0, 200, 28); tacha = new R(0, 170, 20);
        lw = new R(0, 210, 21); lh = new R(44, 260, 28); ly = new R(H * .5, 200, 27); la = new R(0, 260, 30); ow = new R(0, 190, 18); dia = new R(0, 120, 17); apaga = new R(1, 160, 26);
    }

    /** La pantalla cambió de tamaño (giro): se conserva la orilla y la altura en proporción. */
    void medidas(double w, double h) {
        if (Math.abs(w - W) < .5 && Math.abs(h - H) < .5) return;
        double f = h / H; W = w; H = h; casaY = cl(casaY * f, 70, H - 70); by.ya(casaY); ly.ya(cl(ly.x * f, 0, H)); P = null;
    }

    void lugar(int lado, double y) { this.lado = lado >= 0 ? 1 : -1; casaY = cl(y, 70, H - 70); by.ya(casaY); gc.ya(this.lado > 0 ? -135 : -45); }

    private void avisa(String q, String s) { if (al != null) al.aviso(q, s); }
    private void a(String e) { if (!est.equals(e)) { est = e; te = 0; aviso = ""; } }
    private void luego(double dt, Runnable f) { cola.add(new double[] { t + dt }); colaF.add(f); }
    private void para0() { cola.clear(); colaF.clear(); }

    // ── Lo que pasa (lo llama PanelNexa) ──
    /** A oír. `deVoz`: la despertó «nexa» (sin atajos). El borde se enciende ya; las dos notas van cuando el micrófono abre de verdad. */
    void oir(boolean deVoz) { para0(); porVoz = deVoz; fija = false; pals = new ArrayList<>(); np = 0; txt = ""; oyeDeVerdad = false; a("oyendo"); te = 0; }
    /** El micrófono abrió de verdad: suenan las dos notas y la ola empieza a respirar. */
    void abrio() { if (!"oyendo".equals(est)) return; if (!oyeDeVerdad) { oyeDeVerdad = true; avisa("abre", null); } }
    /** Lo que va entendiendo, palabra por palabra. */
    void palabras(String parcial) {
        if (!"oyendo".equals(est) || parcial == null) return;
        List<String> p = new ArrayList<>(); for (String w : parcial.trim().split("\\s+")) if (!w.isEmpty()) p.add(w);
        if (p.size() > np) tn = t;
        pals = p; np = p.size();
    }
    /** El volumen real del micrófono, de 0 a 1. */
    void nivel(double n) { nivel = cl(n); }
    void pensar() { para0(); vozA = 0; np = pals.size(); a("pensando"); avisa("piensa", null); }
    void hacer(String paso, double avance) {
        boolean nuevo = !"haciendo".equals(est); if (nuevo) { para0(); pr.ya(0); a("haciendo"); }
        if (paso != null && !paso.isEmpty() && !paso.equals(this.paso)) { if (!nuevo) avisa("paso", null); this.paso = paso; }
        if (avance >= 0) pr.a = cl(avance);
    }
    void acabar() { para0(); pr.a = 1; a("hecho"); avisa("hecho", null); luego(1.3, () -> cerrar(true)); }
    /** Habla: la ola suave y las palabras que se encienden al decirlas. `seg`: lo que dura más o menos. */
    void decir(String s, double seg) {
        para0(); a("hablando"); txt = s == null ? "" : s; hablo = true; durTxt = seg > 0 ? seg : Math.max(1.2, txt.length() * .066); vozA = 1;
    }
    /** Terminó de hablar: se recoge sola un momento después, salvo que siga algo. */
    void dijo() { vozA = 0; if ("hablando".equals(est) && !fija) luego(.7, () -> cerrar(true)); }
    /** Una pregunta con dos respuestas, una en cada orilla. `riesgo`: llaman, envían, borran o pagan (se mantienen 550 ms). */
    void preguntar(String q, String[] ops, boolean riesgo, String pide) {
        para0(); a("preguntando"); txt = q; this.ops = ops == null ? new String[0] : ops; this.riesgo = riesgo; this.pide = pide == null ? "" : pide; eleg = -1; lleno.ya(0); durTxt = 1; vozA = 1; avisa("pregunta", q); luego(1, () -> vozA = 0);
    }
    void elige(int i) {
        if (!"preguntando".equals(est) || eleg >= 0 || i < 0 || i >= ops.length) return;
        eleg = i; avisa("elige", ops[i]); para0(); final int k = i; luego(.42, () -> { if (al != null) al.elige(k); });
    }
    void fallar(String f) { para0(); txt = f == null ? "" : f; vozA = 0; a("fallo"); avisa("fallo", f); if (!fija) luego(3.3, () -> cerrar(true)); }
    void cerrar(boolean mudo) { para0(); fija = false; vozA = 0; hold = false; oyeDeVerdad = false; if (!"sorda".equals(est) && !"banco".equals(est)) a("reposo"); if (!mudo) avisa("cierra", null); }
    void sorda(boolean si) { if (si) { para0(); a("sorda"); avisa("sorda", null); } else if ("sorda".equals(est)) a("reposo"); }
    void banco(boolean si) { if (si) { para0(); vozA = 0; a("banco"); avisa("banco", null); } else if ("banco".equals(est)) a("reposo"); }
    /** El mensaje del día: el borde se enciende con ola suave mientras Nexa lo dice. */
    void mensajeDelDia(boolean si) { if (si) { para0(); a("dia"); dia.ya(0); vozA = 1; } else if ("dia".equals(est)) { vozA = 0; a("reposo"); } }
    void teclado(double alto) { kb.a = Math.max(0, alto); }
    void escena(String e) { if (e == null) e = "normal"; if (!e.equals(escena)) { escena = e; asoma = 0; } }

    boolean lleva() { return "video".equals(escena) || "juego".equals(escena); }
    boolean tocable() { return !("banco".equals(est) || "juego".equals(escena) && "reposo".equals(est)); }
    boolean activa() { return act; }

    /** La zona de la burbuja que se toca, en dp: {x, y, w, h}. */
    double[] zona() {
        boolean ac = !"reposo".equals(est) && !"banco".equals(est) && !"sorda".equals(est);
        double an = ac ? 52 : lleva() && t > asoma ? 26 : 44, al = ac ? 80 : 72;
        double x = lado > 0 ? W - an : 0;
        return new double[] { x, by.x - al / 2, an, al };
    }
    private boolean enBurbuja(double x, double y) { double[] z = zona(); return x >= z[0] && x <= z[0] + z[2] && y >= z[1] && y <= z[1] + z[3]; }

    // ── Dedo: solo son de Nexa la burbuja, los atajos y las respuestas. Todo lo demás es de la app ──
    /** true si el toque es de Nexa. */
    boolean baja(double x, double y) {
        Dedo d = dedo = new Dedo(); d.x = d.x0 = x; d.y = d.y0 = y; d.by = by.x; d.t = t;
        if (tocable() && enBurbuja(x, y)) { d.en = true; presa.a = .88; avisa("toca", null); return true; }
        if (conAcc() && zAcc != null) for (int i = 0; i < zAcc.length; i++) { double[] q = zAcc[i]; if (x > q[0] && x < q[0] + q[2] && y > q[1] && y < q[1] + q[3]) { d.z = q; d.zAccion = visAcc[i]; d.sirve = true; return true; } }
        if ("preguntando".equals(est) && zOps != null && eleg < 0) for (int i = 0; i < zOps.length; i++) { double[] q = zOps[i]; if (x > q[0] && x < q[0] + q[2] && y > q[1] && y < q[1] + q[3]) { d.z = q; d.zi = i; d.zMant = riesgo; d.sirve = te > .6; return true; } }
        d.app = true; dedo = null; return false;
    }
    void mueve(double x, double y) {
        Dedo d = dedo; if (d == null) return; d.x = x; d.y = y; double dx = x - d.x0, dy = y - d.y0;
        if (d.z != null && Math.hypot(dx, dy) > 22) d.sirve = false;
        if (!d.en) return;
        if (hold) { if (dx * -lado > 90) { hold = false; d.en = false; presa.a = 1; para0(); vozA = 0; avisa("cancela", null); a("reposo"); if (al != null) al.suelta(false); } return; }
        if (!arr && Math.hypot(dx, dy) > 9) { arr = true; sx.k = by.k = 900; sx.c = by.c = 52; }
        if (arr) { sx.a = cl(-dx * lado, 0, W - 60); by.a = cl(d.by + dy, 70, H - 70); }
    }
    /** cortado: Android se llevó el gesto (ACTION_CANCEL): nunca cuenta como toque. */
    void sube(boolean cortado) {
        Dedo d = dedo; dedo = null; presa.a = 1; if (d == null) return;
        if (arr) {
            arr = false; sx.k = by.k = 260; sx.c = by.c = 26;
            if (sx.a > W / 2) { lado *= -1; sx.ya(W - sx.x); gc.x = lado > 0 ? -135 : -45; }
            sx.a = 0; casaY = by.a; avisa("paso", null); if (al != null) al.movida(lado, casaY); return;
        }
        if (cortado) { if (hold) { hold = false; cerrar(false); if (al != null) al.suelta(false); } return; }
        if (hold) { hold = false; boolean algo = np > 0 || te > .7 || System.nanoTime() - relojHold > 700_000_000L; if (al != null) al.suelta(algo); if (!algo) cerrar(false); return; }
        if (d.z != null) {
            if (!d.sirve) return;
            if (d.zAccion != null) { if (al != null) al.atajo(d.zAccion); return; }
            if (eleg >= 0) return;
            if (d.zMant) { aviso = "Mantén para " + pide; avisa("nombra", ops[d.zi] + ". Mantén para " + pide + "."); return; }
            elige(d.zi); return;
        }
        if (d.en) toque();
    }
    void toque() {
        String e = est;
        if ("oyendo".equals(e) || "preguntando".equals(e) || "fallo".equals(e)) { cerrar(false); if (al != null) al.cierra(); return; }
        if ("haciendo".equals(e) || "pensando".equals(e)) { para0(); fija = false; avisa("cierra", null); if (al != null) al.para(); return; }
        if (lleva() && t > asoma && "reposo".equals(e)) { asoma = t + 3; avisa("paso", null); return; }
        if ("sorda".equals(e) || "reposo".equals(e) || "hablando".equals(e) || "hecho".equals(e)) { if (al != null) al.toque(); }
    }
    private long relojHold;
    private void sostiene() { hold = true; relojHold = System.nanoTime(); if (al != null) al.sostiene(); }
    // 0.6.11: al tocarla, los atajos («Escribir» entre ellos) salen enseguida y se quedan mientras oye, aunque oiga palabras
    // o ruido, hasta que elija uno o la cierre. Si la despertaron con la voz, sale lo que oye
    boolean conAcc() { return "oyendo".equals(est) && !hold && !porVoz; }
    String[] acciones() { return new String[] { primeroAcc, "leer", "escribir" }; }

    // ── Cada cuadro ──
    void tick(double dt) {
        boolean q = quieto; t += dt; te += dt;
        for (int g = 0; g < 60; g++) {
            int m = -1; for (int i = 0; i < cola.size(); i++) if (cola.get(i)[0] <= t && (m < 0 || cola.get(i)[0] < cola.get(m)[0])) m = i;
            if (m < 0) break; cola.remove(m); colaF.remove(m).run();
        }
        Dedo d = dedo;
        if (d != null && d.en && !hold && !arr && t - d.t > .45 && !"oyendo".equals(est) && !"banco".equals(est)) sostiene();
        lleno.a = 0;
        if (d != null && d.z != null && d.zMant && d.sirve && eleg < 0) { double p = (t - d.t) / .55; lleno.ya(cl(p)); iLleno = d.zi; if (p >= 1) elige(d.zi); }
        else if (eleg >= 0) { lleno.a = 1; iLleno = eleg; }
        // La voz: con el micrófono, su volumen real; mientras oye y aún no hay voz, una respiración suave, para que nunca se vea quieta
        double s = .35 + .65 * Math.abs(Math.sin(t * 8.3) * Math.sin(t * 3.1 + 1)), ob;
        if ("oyendo".equals(est)) ob = Math.max(nivel, oyeDeVerdad ? .3 + .14 * Math.sin(t * 2.4) : .1);
        else ob = vozA * (q ? .6 : s);
        voz += (ob - voz) * (1 - Math.exp(-dt * (ob > voz ? 26 : 11)));
        kTxt = "hablando".equals(est) ? cl(te / durTxt) : 1;
        double top = H - kb.a - 72 - ("preguntando".equals(est) ? 36 + sep : 50);
        if (!arr) by.a = cl(kb.a > 0 ? Math.min(casaY, top) : casaY, 70, H - 70);
        String e = est; boolean activa = !("reposo".equals(e) || "banco".equals(e) || "sorda".equals(e) || "dia".equals(e)); act = activa; int L = lado;
        oculta.a = "banco".equals(e) ? 1 : 0; boolean chica = (lleva() || estilo == Estilo.HILO) && !activa && "reposo".equals(e) && t > asoma; mini.a = chica ? 1 : 0;
        rev.a = lin.a = activa || "dia".equals(e) ? 1 : 0;
        bb.a = activa ? 48 : "sorda".equals(e) ? 40 : 27; bs.a = activa ? 42 : "sorda".equals(e) ? 40 : 34; rx.a = activa ? 24 : "sorda".equals(e) ? 18 : 5;
        if ("reposo".equals(e) && d != null && d.en) { bb.a = 38; rx.a = 14; }
        gris.a = "sorda".equals(e) ? 1 : 0; tacha.a = "sorda".equals(e) ? 1 : 0; dia.a = "dia".equals(e) ? 1 : 0;
        apaga.a = "pensando".equals(e) || "haciendo".equals(e) || "fallo".equals(e) || ("oyendo".equals(e) && !oyeDeVerdad) ? 0 : 1;
        ow.a = "preguntando".equals(e) && te > .15 ? 1 : 0;
        double g = L > 0 ? -135 : -45, h = 33, r = 12.5;
        if ("pensando".equals(e) || ("oyendo".equals(e) && !oyeDeVerdad)) { g = gc.x; h = .2; r = 11; }
        if ("hecho".equals(e)) { h = .2; r = 11.5; }
        if ("oyendo".equals(e) && oyeDeVerdad) { r = 12.5 + 2 * voz; h = 28; }
        if ("hablando".equals(e)) { h = .2; r = 12 + 1.5 * voz; }
        if ("fallo".equals(e)) { g = 90; h = 38; r = 11.5; }
        if ("sorda".equals(e)) h = 16;
        if ("preguntando".equals(e)) g = -90 + (q ? 0 : 20 * Math.sin(t * 2.6));
        if ("haciendo".equals(e)) { h = .2; r = 10; }
        gc.a = g; gh.a = h; rr.a = r;
        lengua();
        for (R x : new R[] { by, sx, kb, oculta, presa, pr, rev, lin, bb, bs, rx, mini, gris, tacha, dia, apaga, ow, gc, gh, rr, lw, lh, ly, la, lleno }) x.tick(dt, q);
        boolean gira = "pensando".equals(e) || ("oyendo".equals(e) && !oyeDeVerdad);
        // en la versión ligera la orilla se ve solo cerca de la burbuja: la luz va y viene por ese tramo, nunca se pierde de vista
        if (gira) { if (ligera && !q) sp = 200 * Math.sin(te * 2.4); else sp += dt * (q ? 0 : 900 + 700 * Math.sin(te * 3.2)); } else sp = 0;
    }

    /** ¿Ya no se mueve nada? Entonces no se dibuja ni un cuadro más (reposo). */
    boolean quieta() {
        return ("reposo".equals(est) || "banco".equals(est) || "sorda".equals(est)) && te > 1.8 && dedo == null && cola.isEmpty() && t > asoma && lw.x < .5
            && kb.llego(.25) && by.llego(.25) && sx.llego(.25) && mini.llego(.004) && oculta.llego(.004) && rev.x < .002 && la.x < .01 && !"video".equals(escena);
    }

    // ── La lengüeta: dónde sale y cuánto mide. Busca el hueco donde no tape letras ──
    private Lapiz medidor;
    void medidor(Lapiz l) { medidor = l; }
    private boolean grande() { return clara || letra > 1.02; }
    /** El tamaño de un texto: 17 y 15 del diseño, 17,7 y 16 con Lectura clara, por la letra elegida. */
    private double talla(boolean chico) { return (clara ? chico ? 16 : 17.7 : chico ? 15 : 17) * letra; }
    /** Las dos respuestas caben siempre enteras en su orilla: primero ocupan más ancho y, si no alcanza, baja un poco la letra. */
    private double anchoOp() { return grande() ? W * .485 : W * .44; }
    private double altoOp() { return Math.max(56, 26 + zOp * 1.25); }
    private void medirOps() {
        zOp = 18 * letra; if (!grande()) return;
        for (int g = 0; g < 40 && zOp > 15; g++) { boolean cabe = true; for (String o : ops) if (ancho(o, zOp) + 40 > anchoOp()) cabe = false; if (cabe) break; zOp *= .97; }
    }
    private double ancho(String s, double z) { return medidor == null ? s.length() * z * .52 : medidor.ancho(s, z); }

    private List<String> letras(boolean[] mio, boolean[] chico, int[] n) {
        String e = est; mio[0] = false; chico[0] = false;
        if ("oyendo".equals(e)) { if (np > 0) { mio[0] = true; n[0] = np; return pals; } if (hold) { chico[0] = true; n[0] = 99; return Arrays.asList("‹", "Desliza", "para", "cancelar"); } return null; }
        if ("hablando".equals(e)) { if (txt.isEmpty()) return null; List<String> p = Arrays.asList(txt.split(" ")); n[0] = (int) Math.ceil(kTxt * p.size() + .001); return p; }
        if ("preguntando".equals(e)) { n[0] = 99; return Arrays.asList((aviso.isEmpty() ? txt : aviso).split(" ")); }
        if ("fallo".equals(e)) { n[0] = 99; return Arrays.asList(txt.split(" ")); }
        if ("haciendo".equals(e) && !paso.isEmpty()) { chico[0] = true; n[0] = 99; return Arrays.asList(paso.split(" ")); }
        return null;
    }

    private void lengua() {
        String e = est; boolean[] mio = { false }, chico = { false }; int[] nn = { 0 };
        List<String> l = letras(mio, chico, nn); boolean acc = conAcc(); double max = Math.min(264 * Math.max(1, letra / 1.2), W * (letra > 1.2 ? .82 : .68)), w = 0, h = 44; renglon = 24;
        visAcc = null; visLs = null;
        if (acc) {
            visAcc = acciones(); wAcc = new double[visAcc.length]; zAtajo = 16.5 * letra * (clara ? 1.05 : 1);
            if (grande()) for (int g = 0; g < 40; g++) { double q = visAcc.length * 28 + 14; for (String k : visAcc) q += ancho(nombreAcc(k), zAtajo); if (q <= W - 76) break; zAtajo *= .97; }
            for (int i = 0; i < visAcc.length; i++) { wAcc[i] = ancho(nombreAcc(visAcc[i]), zAtajo); w += wAcc[i]; } w += visAcc.length * 28 + 14; h = Math.max(48, 24 + zAtajo * 1.3);
        }
        else if (l != null && !l.isEmpty()) {
            double z = talla(chico[0]); int tope = 2;
            List<String> todo = mio[0] ? l.subList(0, Math.min(nn[0], l.size())) : l;
            String frase = String.join(" ", todo);
            List<String> ls = parte(frase, z, max - 40); int pag = 0;
            if (grande()) {
                // Con la letra en grande, lo que se queda escrito (una pregunta, un aviso) sale entero, hasta en cuatro renglones, y ninguna palabra se corta
                boolean fijo = nn[0] == 99 && !mio[0]; if (fijo) tope = 4;
                for (int g = 0; g < 40 && z > 15; g++) { boolean cabe = !(fijo && ls.size() > 4); for (String p : todo) if (ancho(p, z) > max - 40) cabe = false; if (cabe) break; z *= .97; ls = parte(frase, z, max - 40); }
            }
            renglon = Math.max(24, z * 1.2);
            if (ls.size() > tope) {
                int k = 0; for (int i = 0; i < ls.size(); i++) { k += ls.get(i).split(" ").length; pag = i; if (k >= nn[0] && !mio[0]) break; }
                if (mio[0]) pag = ls.size() - 1;
                pag = "hablando".equals(e) ? 2 * (pag / 2) : Math.max(0, pag - (tope - 1));
            }
            int salto = 0; for (int i = 0; i < pag; i++) salto += ls.get(i).split(" ").length;
            List<String> v = new ArrayList<>(ls.subList(pag, Math.min(ls.size(), pag + tope)));
            for (String s : v) w = Math.max(w, ancho(s, z));
            if ("hablando".equals(e) && ls.size() > 1) for (String s : ls) w = Math.max(w, ancho(s, z));
            w += 40; int nr = Math.max(v.size(), "hablando".equals(e) && ls.size() > 1 ? 2 : 1); h = nr > 1 ? 20 + nr * renglon : (chico[0] ? 16 : 20) + renglon;
            visLs = v; visN = nn[0] - salto; visMio = mio[0]; visZ = z;
        }
        boolean preg = "preguntando".equals(e); double dosR = 20 + 2 * renglon;
        if (preg) { medirOps(); sep = 82 + Math.max(0, (h - 68) / 2) + (altoOp() - 56) / 2; }
        double HP = 44 + sep;
        if (w > 0 && lwAntes == 0) { ly.ya(hueco(preg ? HP : "oyendo".equals(e) || "hablando".equals(e) ? Math.max(dosR, h) : h, max, preg)); lh.ya(h); estL = e; }
        else if (w > 0 && !e.equals(estL)) { estL = e; double HH = preg ? HP : h; if (preg || choca(ly.a, HH, w, preg) > 260) ly.a = hueco(HH, max, preg); }
        if (w > 0 && junto) w += 40;
        lwAntes = w; boolean oy = "oyendo".equals(e); lw.k = oy ? 1000 : 210; lw.c = oy ? 60 : 23; lw.a = w; la.a = w > 0 ? 1 : 0; if (w > 0) lh.a = h; if (w == 0) la.x *= .7;
    }

    private List<String> parte(String s, double z, double mw) {
        List<String> o = new ArrayList<>(); String ln = "";
        for (String p : s.split(" ")) { if (p.isEmpty()) continue; String tt = ln.isEmpty() ? p : ln + " " + p; if (!ln.isEmpty() && ancho(tt, z) > mw) { o.add(ln); ln = p; } else ln = tt; }
        if (!ln.isEmpty()) o.add(ln);
        return o;
    }

    /** Cuánta letra ajena taparía una lengüeta de ese alto, centrada en y. */
    double choca(double y, double h, double w, boolean dos) {
        double x0 = lado > 0 ? W - w : 0, x1 = x0 + w; double[] s = { 0 };
        if (dos) { double e = sep - 82, an = Math.max(130, grande() ? anchoOp() : 0); cubre(s, x0, y - 30 - e, x1, y + 30 + e); cubre(s, 0, y + 34 + e, an, y + h - 26); cubre(s, W - an, y + 34 + e, W, y + h - 26); }
        else cubre(s, x0, y - h / 2 - 4, x1, y + h / 2 + 4);
        return s[0];
    }
    private void cubre(double[] s, double a0, double b0, double a1, double b1) {
        for (double[] r : tx) { double ix = Math.min(a1, r[0] + r[2]) - Math.max(a0, r[0]), iy = Math.min(b1, r[1] + r[3]) - Math.max(b0, r[1]); if (ix > 0 && iy > 0) s[0] += ix * iy * (r.length > 4 ? r[4] : 1); }
    }
    /** Primero, un sitio libre; si no hay, junto a la burbuja, con las letras al lado del aro. */
    double hueco(double h, double w, boolean dos) {
        double b = by.a, fin = H - kb.a, mejor = b, c0 = choca(b, dos ? 44 : h, w + 40, false) + 700; junto = true;
        for (double y = 78; y <= fin - (dos ? h + 8 : h / 2 + 24); y += 6) {
            double dy = Math.abs(y - b), y2 = y + sep;
            if (dy < (dos ? 22 + (sep - 82) : h / 2) + 68 || dos && (Math.abs(y2 - b) < 68 + altoOp() / 2 || b > y && b < y2)) continue;
            // Un sitio cuenta solo si de verdad está libre: tapar un poco de letra lejos de la burbuja es peor que ir junto a ella
            double tapa = choca(y, h, w, dos); if (tapa > 60) continue;
            double c = tapa + dy * 4; if (c < c0) { c0 = c; mejor = y; junto = false; }
        }
        abajo = !dos || !junto || b + sep + 8 + altoOp() / 2 < fin; return mejor;
    }

    // ── Dibujo ──
    private Lapiz c;
    // La orilla en puntos cada 6 dp, en el sentido del reloj, desde arriba a la derecha (se guarda mientras no cambie)
    private double[] Px, Py, Pnx, Pny, Ps; private int Pn; private double PH = -1, Prb = -1, PW = -1, TT;
    private double[] P;      // marcador de «hay que recalcular»
    private void camino(double HH, double rb) {
        List<double[]> o = new ArrayList<>(); double r = radio;
        lin(o, W, r, W, HH - rb, -1, 0); arc(o, W - rb, HH - rb, rb, 0); lin(o, W - rb, HH, rb, HH, 0, -1); arc(o, rb, HH - rb, rb, 90);
        lin(o, 0, HH - rb, 0, r, 1, 0); arc(o, r, r, r, 180); lin(o, r, 0, W - r, 0, 0, 1); arc(o, W - r, r, r, 270);
        Pn = o.size(); Px = new double[Pn]; Py = new double[Pn]; Pnx = new double[Pn]; Pny = new double[Pn]; Ps = new double[Pn];
        double tt = 0; for (int i = 0; i < Pn; i++) { double[] p = o.get(i); Px[i] = p[0]; Py[i] = p[1]; Pnx[i] = p[2]; Pny[i] = p[3]; if (i > 0) tt += Math.hypot(Px[i] - Px[i - 1], Py[i] - Py[i - 1]); Ps[i] = tt; }
        TT = tt; PH = HH; Prb = rb; PW = W; P = new double[0];
    }
    private static void lin(List<double[]> o, double x0, double y0, double x1, double y1, double nx, double ny) { int n = (int) Math.max(1, Math.round(Math.hypot(x1 - x0, y1 - y0) / 6)); for (int i = 0; i < n; i++) o.add(new double[] { mix(x0, x1, (double) i / n), mix(y0, y1, (double) i / n), nx, ny }); }
    private static void arc(List<double[]> o, double cx, double cy, double r, double a0) { int n = (int) Math.max(4, Math.round(r / 4)); for (int i = 0; i < n; i++) { double a = (a0 + 90.0 * i / n) * G; o.add(new double[] { cx + r * Math.cos(a), cy + r * Math.sin(a), -Math.cos(a), -Math.sin(a) }); } }

    /** Contorno de una lengüeta que nace del borde con dos curvas suaves. */
    private static final class Sal { double y0, y1; double[][] q; int lado; boolean hecho; }
    private Sal saliente(int lado, double y, double w, double h, double b0, double b1) {
        double hh = h / 2, rc = Math.min(hh, 23), f = 15, k = Math.min(1, Math.max(0, w - Math.max(b0, b1)) / (rc + f + 2)); rc *= k; f *= k;
        List<double[]> o = new ArrayList<>(); int N = 7;
        double top = mix(y, y - hh, Math.max(.2, k)), bot = 2 * y - top;
        for (int i = 0; i <= N; i++) { double a = (double) i / N * PI / 2; o.add(new double[] { b0 + f - f * Math.cos(a), top - f + f * Math.sin(a) }); }
        rec(o, b0 + f, top, w - rc, top);
        for (int i = 0; i <= N; i++) { double a = (double) i / N * PI / 2; o.add(new double[] { w - rc + rc * Math.sin(a), top + rc - rc * Math.cos(a) }); }
        rec(o, w, top + rc, w, bot - rc);
        for (int i = 0; i <= N; i++) { double a = (double) i / N * PI / 2; o.add(new double[] { w - rc + rc * Math.cos(a), bot - rc + rc * Math.sin(a) }); }
        rec(o, w - rc, bot, b1 + f, bot);
        for (int i = 0; i <= N; i++) { double a = (double) i / N * PI / 2; o.add(new double[] { b1 + f - f * Math.sin(a), bot + f - f * Math.cos(a) }); }
        Sal z = new Sal(); z.y0 = top - f; z.y1 = bot + f; z.lado = lado;
        double[][] q = new double[o.size()][];
        for (int i = 0; i < o.size(); i++) { double[] p = o.get(i); q[i] = new double[] { lado > 0 ? W - p[0] : p[0], p[1] }; }
        if (lado < 0) { for (int i = 0; i < q.length / 2; i++) { double[] tmp = q[i]; q[i] = q[q.length - 1 - i]; q[q.length - 1 - i] = tmp; } }
        z.q = q; return z;
    }
    private static void rec(List<double[]> o, double u0, double y0, double u1, double y1) { int n = (int) Math.floor(Math.hypot(u1 - u0, y1 - y0) / 7); for (int i = 1; i < n; i++) o.add(new double[] { mix(u0, u1, (double) i / n), mix(y0, y1, (double) i / n) }); }

    private void disco(double x, double y, double r, int col) { c.empezar(); c.arco(x, y, Math.max(0, r), 0, 2 * PI); c.llenar(col, false); }
    private void sombra(double b, double y, double a) { if (ligera) return; c.sombra(b, y, a); }
    private void aro(double x, double y, double r, double w, double gcv, double ghv, int col) {
        c.empezar(); c.arco(x, y, r, (gcv + ghv) * G, (gcv + 360 - ghv) * G); if (ghv < .4) c.cerrar(); c.trazo(col, w);
    }

    // Puntos del contorno ya desplazados (se reusan los arreglos: nada de crear objetos por cuadro en lo que se repite)
    private double[] Zx, Zy, Zv, Zds, Zm, Zl, Zpx, Zpy, Zox, Zoy, D, O, S, S2; private int Zn;

    void dibuja(Lapiz lap) {
        c = lap; if (medidor == null) medidor = lap;
        if (dia.x > .01 || "dia".equals(est) || oculta.x < .995) { c.guardar(); borde(); c.restaurar(); }
    }

    private void borde() {
        int L = lado; String e = est; double tt = quieto ? .4 : t, kbx = kb.x, HH = H - kbx, o = oculta.x, by0 = by.x, minix = mini.x, sxx = sx.x, suelta = cl(sxx / 30), hor = L > 0 ? W : 0;
        double rb = mix(radio, 12, cl(kbx / 60));
        if (P == null || Math.abs(PH - HH) > .01 || Math.abs(Prb - rb) > .01 || PW != W) camino(HH, rb);
        int n = Pn;
        if (D == null || D.length < n) { D = new double[n]; O = new double[n]; S = new double[n]; S2 = new double[n]; }
        double s0;
        if (L > 0) s0 = cl(by0 - radio, 0, HH - radio - rb);
        else { s0 = Ps[0]; for (int i = 0; i < n; i++) if (Px[i] == 0 && Py[i] <= by0) { s0 = Ps[i]; break; } }
        double revx = cl(rev.x), bbv = bb.x * (1 - o * 1.3) * (1 - suelta) * (1 - minix) * (junto ? 1 - ss(30, 110, lw.x) * .85 : 1), bsv = bs.x; boolean soloLado = ligera;
        boolean hablan = "hablando".equals(e) || "dia".equals(e); double olas = ("oyendo".equals(e) || hablan) ? voz : 0, yl = junto ? by0 : ly.x, hl = lw.x > 20 ? lh.x / 2 + 15 : -99;
        double[] pv = new double[n], pds = new double[n];
        for (int i = 0; i < n; i++) {
            double ds = Ps[i] - s0; if (ds > TT / 2) ds -= TT; if (ds < -TT / 2) ds += TT; double as = Math.abs(ds); pds[i] = ds;
            double v = revx <= .001 ? 0 : ss(0, 60, revx * (TT / 2 + 70) - as);
            boolean suOrilla = Pny[i] == 0 && (L > 0) == (Px[i] > W / 2);
            if (soloLado) v *= suOrilla ? (ss(260, 160, as) != 0 ? ss(260, 160, as) : 1 - ss(150, 260, as)) : 0;
            pv[i] = v; double d = 5.4 * v;
            if (suOrilla) { double k = 1 - ss(bsv * .22, bsv * 1.55, Math.abs(Py[i] - by0)); d += Math.max(0, bbv - d) * k; }
            double ow0 = 0;
            if (olas > .01) {
                double cerca = suOrilla ? ss(0, 44, Math.abs(Py[i] - yl) - hl) * ss(20, 74, Math.abs(Py[i] - by0)) : 1;
                ow0 = olas * v * cerca * (hablan ? 9.5 * (.5 + .5 * Math.sin(as * .042 - tt * 9)) : 12.5 * Math.exp(-(as * as) / 95000) * (.5 + .5 * Math.sin(as * .055 - tt * 12)));
            }
            O[i] = ow0; D[i] = d + ow0;
        }
        double[] A = D, B = S;
        for (int r = 0; r < 3; r++) { for (int i = 0; i < n; i++) B[i] = (A[(i + n - 1) % n] + 2 * A[i] + A[(i + 1) % n]) / 4; double[] tmp = A == D ? S2 : A; A = B; B = tmp; }
        final double[] Sm = A;
        // Salientes: las palabras y, si pregunta, una respuesta en cada orilla
        List<Sal> sal = new ArrayList<>();
        double lwx = lw.x, lhx = lh.x, lyv = junto ? by0 : cl(ly.x, radio + lhx / 2 + 16, HH - rb - lhx / 2 - 16);
        if (lwx > 4 && la.a + la.x > .02) pone(sal, Sm, L, lyv, lwx, lhx);
        double yo = lyv + (!abajo ? -sep : sep), hop = altoOp(), oa = ow.x; double[] wo = new double[0];
        if (oa > .03 && ops.length >= 2) { wo = new double[] { Math.min(anchoOp(), ancho(ops[0], zOp) + (grande() ? 40 : 50)), Math.min(anchoOp(), ancho(ops[1], zOp) + (grande() ? 40 : 50)) }; pone(sal, Sm, -1, yo, wo[0] * oa, hop); pone(sal, Sm, 1, yo, wo[1] * oa, hop); }
        // El contorno final
        int cap = n + 200; if (Zx == null || Zx.length < cap) { Zx = new double[cap]; Zy = new double[cap]; Zv = new double[cap]; Zds = new double[cap]; Zm = new double[cap]; Zl = new double[cap]; Zpx = new double[cap]; Zpy = new double[cap]; Zox = new double[cap]; Zoy = new double[cap]; }
        int N = 0;
        for (int i = 0; i < n; i++) {
            int lad = Pny[i] == 0 ? (Px[i] > W / 2 ? 1 : -1) : 0; Sal z = null;
            if (lad != 0) for (Sal q : sal) if (q.lado == lad && Py[i] >= q.y0 && Py[i] <= q.y1) { z = q; break; }
            if (z != null) {
                if (!z.hecho) { z.hecho = true; for (double[] q : z.q) { if (N >= Zx.length) break; Zx[N] = q[0]; Zy[N] = q[1]; Zv[N] = 1; Zds[N] = pds[i]; Zm[N] = 0; N++; } }
                continue;
            }
            double m = 1; if (lad != 0) for (Sal q : sal) if (q.lado == lad) m = Math.min(m, ss(0, 46, Math.max(q.y0 - Py[i], Py[i] - q.y1)));
            double d = Sm[i] < 1 ? mix(Pnx[i] != 0 && Pny[i] != 0 ? -17 : -3, 1, Sm[i]) : Sm[i];
            if (N >= Zx.length) break;
            Zx[N] = Px[i] + Pnx[i] * d; Zy[N] = Py[i] + Pny[i] * d; Zv[N] = pv[i]; Zds[N] = pds[i]; Zm[N] = m; N++;
        }
        Zn = N;
        double tot = 0;
        for (int i = 0; i < N; i++) {
            int a0 = (i + N - 1) % N, b0 = (i + 1) % N; double txx = Zx[b0] - Zx[a0], tyy = Zy[b0] - Zy[a0], k = Math.hypot(txx, tyy); if (k == 0) k = 1;
            Zox[i] = tyy / k; Zoy[i] = -txx / k; if (i > 0) tot += Math.hypot(Zx[i] - Zx[a0], Zy[i] - Zy[a0]); Zl[i] = tot; Zpx[i] = Zx[i] + Zox[i] * 2.8; Zpy[i] = Zy[i] + Zoy[i] * 2.8;
        }
        int i0 = 0; double m0 = 1e9; for (int i = 0; i < N; i++) { double q = Math.abs(Zds[i]); if (q < m0) { m0 = q; i0 = i; } }
        final double TL = tot + Math.hypot(Zx[0] - Zx[N - 1], Zy[0] - Zy[N - 1]); final int I0 = i0;
        // La lámina negra
        c.guardar();
        if (revx > .02) sombra(10, 0, .26 * revx);
        c.empezar(); c.rect(-40, -40, W + 80, HH + 40 + (kbx > 1 ? 0 : 40)); vuelta(N);
        if (kbx > 1) { c.guardar(); c.recortar(true); c.empezar(); c.rect(-40, -40, W + 80, HH + 40); c.llenar(EF, false); c.restaurar(); }
        else c.llenar(EF, true);
        c.sinSombra();
        c.guardar(); c.recortarRect(0, 0, W, HH); c.empezar(); vuelta(N); c.trazo(EB, 1); c.restaurar();
        c.restaurar();
        // La brasa: un hilo ámbar que asoma dentro de la ola cuando la voz la levanta
        if (olas > .03) {
            c.alfa(.92); int i = 0;
            while (i < n) {
                if (O[i] < .5) { i++; continue; }
                int a0 = i; while (i < n && O[i] >= .5) i++; int fin = Math.min(i, n - 1);
                c.empezar();
                for (int k = a0; k <= fin; k++) { double xx = Px[k] + Pnx[k] * (1.6 + O[k] * .2), yy = Py[k] + Pny[k] * (1.6 + O[k] * .2); if (k == a0) c.mover(xx, yy); else c.linea(xx, yy); }
                if (i == n && O[0] >= .5) { double g0 = cl((O[0] - .5) / 4); c.linea(Px[0] + Pnx[0] * (1.6 + O[0] * .2), Py[0] + Pny[0] * (1.6 + O[0] * .2)); c.linea(Px[0] + Pnx[0] * (1.6 + O[0] * (.2 + .26 * g0)), Py[0] + Pny[0] * (1.6 + O[0] * (.2 + .26 * g0))); }
                for (int k = fin; k >= a0; k--) { double gk = cl((O[k] - .5) / 4), f2 = .2 + .26 * gk; c.linea(Px[k] + Pnx[k] * (1.6 + O[k] * f2), Py[k] + Pny[k] * (1.6 + O[k] * f2)); }
                c.cerrar(); c.llenar(AM, false);
            }
            c.alfa(1);
        }
        // La línea viva
        double linx = lin.x;
        if (linx > .02) {
            int col = mc(EG, EA, apaga.x); c.alfa(linx); tramo(N, -1, 0, col, 2.3);
            if ("haciendo".equals(e)) { double hasta = cl(pr.x) * TL; tramo(N, 0, hasta, EA, 2.3); double[] q = en(hasta, I0, TL, N); if (q[2] > .3) disco(q[0], q[1], 5.6, EP); }
            if ("hecho".equals(e)) {
                double u = quieto ? 1 : eo(te / .62), h2 = u * TL / 2, bri = 1 - .85 * ss(.75, 1.35, te);
                tramo(N, 1, h2, mc(EA, EP, bri), 2.3);
                if (u < .995) for (double l2 : new double[] { h2, -h2 }) { double[] q = en(l2, I0, TL, N); if (q[2] > .3) disco(q[0], q[1], 5.4, EP); }
            }
            boolean gira = "pensando".equals(e) || ("oyendo".equals(e) && !oyeDeVerdad);
            if (gira) {
                for (int k = 44; k >= 0; k--) {
                    double u = 1 - k / 44.0, l2 = sp - k * 7; if (l2 < 0 && !quieto && !ligera) continue;
                    double[] a2 = en(l2, I0, TL, N), b2 = en(l2 - 7, I0, TL, N); if (a2[2] < .3) continue;
                    c.alfa(u * linx); c.empezar(); c.mover(b2[0], b2[1]); c.linea(a2[0], a2[1]); c.trazo(mc(EG, AM, u * u), 1.2 + 3.4 * u);
                }
                c.alfa(linx); double[] q = en(sp, I0, TL, N); if (q[2] > .3) disco(q[0], q[1], 5.4, EP);
            }
            if ("oyendo".equals(e) && oyeDeVerdad) { double[] q = en(-(78 + 26 * Math.sin(tt * 1.4)) * (L > 0 ? 1 : -1), I0, TL, N); disco(q[0], q[1], 4.2 + 2.4 * voz, EP); }
            if ("fallo".equals(e)) { double k = quieto ? 1 : rebote(te / 1.05), ru = quieto ? 1 : eo((te - .35) / 1.1); disco(hor - L * mix(9, 70, ru), mix(by0 + 52, HH - 9, k), 5.4, EP); }
            c.alfa(1);
        }
        // La burbuja, asomada
        double prx = presa.x, x = suelta > .5 ? hor - L * (30 + sxx) : hor - L * (rx.x - 34 * o);
        if (suelta > .02) { sombra(16, 6, .3); disco(hor - L * (30 + sxx), by0, 27 * suelta, EF); c.sinSombra(); }
        int col = mc(EA, EG, gris.x); double ga = gc.x * G, vb = 1 - minix;
        if (vb > .02) {
            c.alfa(vb); double ye = by0 + ("fallo".equals(e) ? -2 : 0);
            aro(x, ye, rr.x * prx, 5.2, gc.x, Math.max(0, gh.x), col);
            if ("hecho".equals(e) || hablan && !"dia".equals(e)) disco(x, by0, "hecho".equals(e) ? 5.2 : 3.4 + 3 * voz, EP);
            else if ("reposo".equals(e) || "banco".equals(e) || "preguntando".equals(e) || "dia".equals(e)) disco(x + rr.x * 1.42 * Math.cos(ga), by0 + rr.x * 1.42 * Math.sin(ga), 4.1, EP);
            c.alfa(1);
        }
        if (minix > .02) {
            // 0.7, lámina 17: «Hilo» es una rayita de 6 por 40, sin punto. Lo que se toca mide lo mismo que en las demás
            boolean hilo = estilo == Estilo.HILO && !lleva(); c.alfa(minix * (hilo ? 1 : .85)); double mx = hor - L * (hilo ? 7 : 4);
            if (hilo) { c.empezar(); c.mover(mx, by0 - 17); c.linea(mx, by0 + 17); c.trazo(EF, 8.4); c.empezar(); c.mover(mx, by0 - 17); c.linea(mx, by0 + 17); c.trazo(col, 6); c.alfa(1); } else {
            c.empezar(); c.mover(mx, by0 - 13); c.linea(mx, by0 + 9); c.trazo(EF, 5.5);
            c.empezar(); c.mover(mx, by0 - 13); c.linea(mx, by0 + 2); c.trazo(EA, 2.6); disco(mx, by0 + 9, 2.2, EP); c.alfa(1); }
        }
        if (tacha.x > .02) {
            double k = 11.5 * tacha.x; c.empezar(); c.mover(x - k, by0 - k); c.linea(x + k, by0 + k); c.trazo(AM, 3.4);
            double a2 = cl(tacha.x), ix = x - L * 22, iy = by0 - 25; disco(ix, iy, 9 * a2, AM);
            if (a2 > .6) { c.empezar(); c.mover(ix, iy - 4); c.linea(ix, iy + .6); c.trazo(BG, 2.2); disco(ix, iy + 4, 1.35, BG); }
        }
        // Lo que va escrito en las salientes
        zAcc = null;
        if ((visAcc != null || visLs != null) && lwx > 30 && la.x > .1) {
            c.guardar(); c.recortarRect(L > 0 ? W - lwx + 6 : junto ? 44 : 0, lyv - lhx / 2, lwx - 6 - (junto ? 38 : 0), lhx);
            double xi = L > 0 ? W - lwx : junto ? 34 : 0, al0 = cl(la.x * 1.5 - .5);
            if (visAcc != null) {
                double X = xi + (L > 0 ? 20 : 22); zAcc = new double[visAcc.length][];
                for (int i = 0; i < visAcc.length; i++) {
                    c.alfa(al0); c.texto(nombreAcc(visAcc[i]), X, lyv + zAtajo * 5.6 / 16.5, zAtajo, ET, 'l');
                    zAcc[i] = new double[] { X - 14, lyv - 27, wAcc[i] + 28, 54 }; X += wAcc[i] + 28;
                    if (i < visAcc.length - 1) disco(X - 14, lyv, 1.7, EG);
                }
            } else {
                int k = 0;
                for (int fi = 0; fi < visLs.size(); fi++) {
                    double X = xi + 20, Y = lyv + visZ * .34 + (fi - (visLs.size() - 1) / 2.0) * renglon;
                    for (String p : visLs.get(fi).split(" ")) {
                        k++; int cc = visMio || k <= visN ? ET : EN;
                        c.alfa(al0 * (visMio && k == visN ? nueva() : 1)); c.texto(p, X, Y, visZ, cc, 'l'); X += ancho(p + " ", visZ);
                    }
                }
            }
            c.restaurar(); c.alfa(1);
        }
        zOps = null;
        if (oa > .1 && wo.length == 2) {
            zOps = new double[2][];
            for (int i = 0; i < 2; i++) {
                double w = wo[i] * oa; boolean izq = i == 0; double x0 = izq ? 0 : W - w; zOps[i] = new double[] { x0, yo - hop / 2, w, hop };
                c.guardar(); c.alfa(cl(oa * 1.6 - .6)); double p = iLleno == i ? lleno.x : 0;
                if (p > .01) {
                    Sal z = null; for (Sal q : sal) if (q.lado == (izq ? -1 : 1) && Math.abs((q.y0 + q.y1) / 2 - yo) < 2) { z = q; break; }
                    if (z != null) {
                        c.guardar(); c.empezar();
                        for (int j = 0; j < z.q.length; j++) { double[] q = z.q[j]; double xx = q[0] + (izq ? -5.6 : 5.6) * (Math.abs(q[1] - yo) > hop / 2 - 4 ? .6 : 1), yy = yo + (q[1] - yo) * .82; if (j == 0) c.mover(xx, yy); else c.linea(xx, yy); }
                        c.cerrar(); c.recortar(false); c.rellenoRect(izq ? 0 : W - w * p, yo - hop / 2 - 2, w * p, hop + 4, AM); c.restaurar();
                    }
                }
                c.texto(ops[i], izq ? w / 2 - 3 : W - w / 2 + 3, yo + zOp * 6.2 / 18, zOp, p > .55 ? 0xFF09090B : ET, 'c');
                c.restaurar();
            }
        }
    }
    private double nueva() { return quieto ? 1 : ss(.04, .16, t - tn); }
    private void pone(List<Sal> sal, double[] Sm, int lad, double y, double w, double h) {
        double b0 = enS(Sm, lad, y - h / 2 - 15), b1 = enS(Sm, lad, y + h / 2 + 15);
        if (w > Math.max(b0, b1) + 3) sal.add(saliente(lad, y, w, h, b0, b1));
    }
    private double enS(double[] Sm, int lad, double y) { double m = 0, b = 1e9; for (int i = 0; i < Pn; i++) if (Pny[i] == 0 && (Px[i] > W / 2) == (lad > 0)) { double q = Math.abs(Py[i] - y); if (q < b) { b = q; m = Sm[i]; } } return m; }
    private void vuelta(int N) {
        c.mover((Zx[N - 1] + Zx[0]) / 2, (Zy[N - 1] + Zy[0]) / 2);
        for (int i = 0; i < N; i++) { int q = (i + 1) % N; c.curva(Zx[i], Zy[i], (Zx[i] + Zx[q]) / 2, (Zy[i] + Zy[q]) / 2); }
        c.cerrar();
    }
    /** Un tramo de la línea viva. modo -1: toda; 0: desde la burbuja hasta `hasta`; 1: a ambos lados de la burbuja hasta `hasta`. */
    private void tramo(int N, int modo, double hasta, int col, double ancho) {
        c.empezar(); boolean ab = false; int ant = -1; double TL = Zl[N - 1] + Math.hypot(Zx[0] - Zx[N - 1], Zy[0] - Zy[N - 1]); int i0 = 0; double m0 = 1e9; for (int i = 0; i < N; i++) { double q = Math.abs(Zds[i]); if (q < m0) { m0 = q; i0 = i; } }
        for (int j = 0; j <= N; j++) {
            int i = j % N; boolean vis;
            if (modo < 0) vis = true;
            else if (modo == 0) vis = ((Zl[i] - Zl[i0]) % TL + TL) % TL <= hasta;
            else { double a2 = Math.abs(Zl[i] - Zl[i0]); a2 = Math.min(a2, TL - a2); vis = a2 <= hasta; }
            if (Zv[i] > .25 && vis) { if (ab) c.curva(Zpx[ant], Zpy[ant], (Zpx[ant] + Zpx[i]) / 2, (Zpy[ant] + Zpy[i]) / 2); else c.mover(Zpx[i], Zpy[i]); ant = i; ab = true; }
            else { if (ab) c.linea(Zpx[ant], Zpy[ant]); ab = false; }
        }
        if (ab) c.linea(Zpx[ant], Zpy[ant]);
        c.trazo(col, ancho);
    }
    private double[] en(double l, int i0, double TL, int N) {
        l = ((l + Zl[i0]) % TL + TL) % TL; int a = 0, b = N - 1;
        while (a < b) { int m = (a + b) >> 1; if (Zl[m] < l) a = m + 1; else b = m; }
        int p = (a + N - 1) % N; double u = a > 0 ? cl((l - Zl[p]) / ((Zl[a] - Zl[p]) == 0 ? 1 : (Zl[a] - Zl[p]))) : 1;
        return new double[] { mix(Zpx[p], Zpx[a], u) - Zox[a] * 2.6, mix(Zpy[p], Zpy[a], u) - Zoy[a] * 2.6, Zv[a] };
    }

    // ── El primer atajo: se decide en el teléfono con las letras que ya da accesibilidad (no se manda la pantalla a nadie) ──
    private static final java.util.Set<String> ES = new java.util.HashSet<>(Arrays.asList("de", "la", "que", "el", "en", "y", "los", "las", "un", "una", "por", "con", "para", "es", "no", "se", "lo", "del", "al", "mi", "te", "tu", "más", "pero", "como", "está", "hola", "sí", "ya", "muy"));
    private static final java.util.Set<String> OTRO = new java.util.HashSet<>(Arrays.asList("the", "and", "you", "are", "is", "to", "of", "it", "in", "that", "for", "with", "this", "be", "on", "have", "we", "your", "what", "can", "will", "just", "do", "my", "i'm", "it's", "le", "les", "est", "et", "und", "der", "die", "das", "nicht", "ich", "você", "não", "com", "uma", "isso", "obrigado"));
    /** «otro» si lo escrito está en otro idioma, «imagen» si casi no hay letra y hay una imagen grande, «normal» en lo demás. */
    static String queHay(String texto, boolean imagenGrande) {
        String t = texto == null ? "" : texto.toLowerCase(java.util.Locale.ROOT);
        int es = 0, otro = 0, letras = 0;
        for (String w : t.split("[^\\p{L}']+")) { if (w.isEmpty()) continue; letras += w.length(); if (ES.contains(w)) es++; if (OTRO.contains(w)) otro++; }
        if (otro >= 3 && otro > es * 2) return "otro";
        if (imagenGrande && letras < 60) return "imagen";
        return "normal";
    }

    /** Lo que tapa ahora (dp): el rectángulo que encierra lo dibujado, para el tamaño de la ventana en reposo. */
    double[] rectReposo() { double an = 70, al = 160; return new double[] { lado > 0 ? W - an : 0, by.x - al / 2, an, al }; }
}
