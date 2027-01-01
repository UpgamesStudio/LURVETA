package com.lurveta.nexa;

import static com.lurveta.nexa.Tema.*;

import android.annotation.SuppressLint;
import android.content.Context;
import android.graphics.Canvas;
import android.graphics.Paint;
import android.graphics.Path;
import android.graphics.PixelFormat;
import android.graphics.Rect;
import android.graphics.RectF;
import android.graphics.Typeface;
import android.media.AudioAttributes;
import android.media.AudioFormat;
import android.media.AudioTrack;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;
import android.util.DisplayMetrics;
import android.view.Choreographer;
import android.view.Gravity;
import android.view.MotionEvent;
import android.view.View;
import android.view.WindowManager;
import android.view.accessibility.AccessibilityNodeInfo;

import java.util.ArrayList;
import java.util.Collections;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

/**
 * 0.6.9 · Horizonte en el teléfono: las ventanas, el reloj de cuadros, los toques, TalkBack, los sonidos y las vibraciones.
 * El motor y el dibujo son de Horizonte.java (puro); aquí solo se pone en pantalla.
 *
 * Tres ventanas, todas de accesibilidad y sin robar el foco (guía, sección 6):
 *  1. la burbuja: del tamaño de su zona, la única que recibe toques en reposo;
 *  2. el lienzo: donde se dibuja todo, nunca recibe toques. En reposo es un rectángulo chico junto a la burbuja y no se
 *     redibuja; activa, ocupa la pantalla entera y se quita al recogerse;
 *  3. las zonas: ventanas transparentes del tamaño exacto de los atajos o las respuestas, solo mientras existen.
 */
final class HorizonteNexa implements Horizonte.Oyente {
    private static final String TAG = "ManosNexa";

    /** Lo que el panel hace por cada cosa que pasa con la burbuja. */
    interface Panel {
        void hablarAhora();                         // tocó la burbuja: oír ya (o callarla si hablaba)
        void cerrarAhora();                         // tocó la burbuja mientras oía, preguntaba o falló
        void pararAhora();                          // tocó la burbuja mientras pensaba o hacía algo
        void sostener();                            // la mantuvo: habla como audio
        void soltar(boolean enviar);
        void atajo(String cual);
        void respuesta(int i, String texto);
        void movida(int lado, float fy);
        boolean sonidos();
    }

    private final ManosNexa s;
    private final Panel panel;
    private final WindowManager wm;
    private final Handler ui = new Handler(Looper.getMainLooper());
    final Horizonte m;
    private float d;
    private Lienzo lienzo; private WindowManager.LayoutParams pLienzo;
    private Toque toque; private WindowManager.LayoutParams pToque;
    private final List<View> zonas = new ArrayList<>(); private String firmaZonas = "", nombresZonas = "";
    private boolean corriendo, escondida, quitada, grande;
    private long antes;
    private Typeface letra;
    private String visto = "";
    static volatile boolean pruebaDibujo;           // en las pruebas: registra cada cambio de estado del dibujo

    HorizonteNexa(ManosNexa s, Panel panel) {
        this.s = s; this.panel = panel;
        wm = (WindowManager) s.getSystemService(Context.WINDOW_SERVICE);
        d = s.getResources().getDisplayMetrics().density;
        double[] wh = pantalla();
        m = new Horizonte(wh[0], wh[1]);
        m.al = this;
        m.radio = esquina();
        m.quieto = sinAnimaciones();
        ropa();
        float fx = Ajustes.flotanteX(s), fy = Ajustes.flotanteY(s);
        m.lugar(fx < 0 || fx >= .5f ? 1 : -1, fy < 0 ? wh[1] * .5 : 70 + fy * (wh[1] - 140));
    }

    /** 0.6.10: la letra y su tamaño, los de Lectura clara y Ajustes sumados a los del teléfono. Los colores los toma de Tema en cada cuadro. */
    private void ropa() { letra = Letra.media(s); m.letra = Math.max(1, Math.min(2, s.getResources().getConfiguration().fontScale)); if (lienzo != null) lienzo.vestir(); }
    /** Cambió Lectura clara, el tamaño de letra o la letra del teléfono: la burbuja se vuelve a pintar ya. */
    void vestir() { ui.post(() -> { ropa(); arrancar(); if (lienzo != null) lienzo.invalidate(); }); }

    // ── Medidas ──
    private double[] pantalla() {
        DisplayMetrics dm = new DisplayMetrics();
        try { wm.getDefaultDisplay().getRealMetrics(dm); } catch (Exception e) { dm = s.getResources().getDisplayMetrics(); }
        d = dm.density;
        return new double[] { dm.widthPixels / d, dm.heightPixels / d };
    }
    private double esquina() {
        try {
            if (Build.VERSION.SDK_INT >= 31) {
                android.view.RoundedCorner r = wm.getDefaultDisplay().getRoundedCorner(android.view.RoundedCorner.POSITION_TOP_RIGHT);
                if (r != null && r.getRadius() > 0) {
                    double e = Math.max(12, r.getRadius() / d);
                    Registro.i(TAG, "horizonte: esquinas de la pantalla " + Math.round(e) + " dp (las da el teléfono)");
                    return e;
                }
            }
        } catch (Exception ignorada) { /* sin esquinas conocidas */ }
        Registro.i(TAG, "horizonte: esquinas de 36 dp (el teléfono no dice las suyas)");
        return 36;
    }
    private boolean sinAnimaciones() {
        try { return android.provider.Settings.Global.getFloat(s.getContentResolver(), android.provider.Settings.Global.ANIMATOR_DURATION_SCALE, 1f) == 0f; } catch (Exception e) { return false; }
    }
    /** Versión ligera, sola: con ahorro de batería o el teléfono caliente (guía, sección 8). */
    private boolean ligera() {
        try {
            android.os.PowerManager pm = (android.os.PowerManager) s.getSystemService(Context.POWER_SERVICE);
            if (pm == null) return false;
            if (pm.isPowerSaveMode()) return true;
            return Build.VERSION.SDK_INT >= 29 && pm.getCurrentThermalStatus() >= android.os.PowerManager.THERMAL_STATUS_MODERATE;
        } catch (Exception e) { return false; }
    }
    private int px(double dp) { return (int) Math.round(dp * d); }

    // ── Poner y quitar ──
    void poner() {
        ui.post(() -> {
            if (toque != null) return;
            quitada = false;
            try {
                lienzo = new Lienzo(s);
                lienzo.setImportantForAccessibility(View.IMPORTANT_FOR_ACCESSIBILITY_NO_HIDE_DESCENDANTS);
                pLienzo = new WindowManager.LayoutParams(1, 1, WindowManager.LayoutParams.TYPE_ACCESSIBILITY_OVERLAY,
                    WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE | WindowManager.LayoutParams.FLAG_NOT_TOUCHABLE | WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN
                        | WindowManager.LayoutParams.FLAG_LAYOUT_NO_LIMITS | WindowManager.LayoutParams.FLAG_HARDWARE_ACCELERATED, PixelFormat.TRANSLUCENT);
                pLienzo.gravity = Gravity.TOP | Gravity.START;
                if (Build.VERSION.SDK_INT >= 28) pLienzo.layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES;
                medirLienzo(false);
                wm.addView(lienzo, pLienzo);
                toque = new Toque(s);
                pToque = new WindowManager.LayoutParams(1, 1, WindowManager.LayoutParams.TYPE_ACCESSIBILITY_OVERLAY,
                    WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE | WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN | WindowManager.LayoutParams.FLAG_LAYOUT_NO_LIMITS, PixelFormat.TRANSLUCENT);
                pToque.gravity = Gravity.TOP | Gravity.START;
                if (Build.VERSION.SDK_INT >= 28) pToque.layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES;
                medirToque();
                wm.addView(toque, pToque);
                Registro.i(TAG, "horizonte: burbuja puesta a la " + (m.lado > 0 ? "derecha" : "izquierda") + ", altura " + Math.round(m.by.x) + " dp de " + Math.round(m.H));
                arrancar();
            } catch (Exception e) { Registro.w(TAG, "sin burbuja Horizonte", e); quitarTodo(); }
        });
    }

    void quitar() { ui.post(this::quitarTodo); }
    private void quitarTodo() {
        quitada = true;
        quitarZonas();
        if (toque != null) { try { wm.removeView(toque); } catch (Exception ignorada) { /* ya no estaba */ } toque = null; }
        if (lienzo != null) { try { wm.removeView(lienzo); } catch (Exception ignorada) { /* ya no estaba */ } lienzo = null; }
        corriendo = false;
    }
    boolean puesta() { return toque != null; }

    /** Mientras Nexa toma una captura para mirar la pantalla: no se ve a sí misma. */
    void esconder(boolean si) {
        ui.post(() -> {
            escondida = si;
            visible();
        });
    }

    /**
     * 0.7.2: una pantalla entera de Nexa («¿Contestas?») la tapa por completo. Debajo seguía pintando un lienzo del tamaño de la pantalla en cada
     * cuadro: en un teléfono lento eso ocupaba el hilo que también atiende los dedos, y «Contestar» tardaba o Android daba la app por colgada.
     * Mientras esté tapada no pinta; lleva la cuenta de en qué va y, al destaparse, sigue desde ahí.
     */
    private View tapa;
    void tapar(final View v) {
        v.addOnAttachStateChangeListener(new View.OnAttachStateChangeListener() {
            @Override public void onViewAttachedToWindow(View x) { tapa = x; visible(); }
            @Override public void onViewDetachedFromWindow(View x) { if (tapa != x) return; tapa = null; visible(); if (!quitada && lienzo != null) { medirLienzo(!m.quieta()); arrancar(); } }
        });
    }

    /** Con el inicio de Lurveta OS al frente, todo se dibuja allá: la burbuja se guarda y vuelve al abrir otra app. */
    private boolean enInicio;
    void enInicio(boolean si) { ui.post(() -> { enInicio = si; visible(); if (si) cuenta(); Registro.i(TAG, "horizonte: " + (si ? "guardada, el inicio dibuja" : "de vuelta en la burbuja")); }); }
    /** El inicio (o la cámara con la mano) se acaba de poner delante y no sabe en qué va Nexa. Si oye o pregunta, se dibuja allá. */
    private void cuenta() { if ("oyendo".equals(m.est)) InicioNexa.di("oir"); else if ("preguntando".equals(m.est) && m.eleg < 0) InicioNexa.preguntar(m.txt, m.ops); }
    /** Dejó de oír sin decir nada: las dos notas de cierre. `siempre`: aunque los tonos estén apagados. */
    void fin(boolean siempre) { Sonidos.tocar(s, "cierra", siempre || panel.sonidos()); Registro.i(TAG, siempre ? "horizonte: suena el fin, siempre" : panel.sonidos() ? "horizonte: suena el fin" : "horizonte: fin sin sonido, tonos apagados"); }
    /** Solo para las pruebas: en qué va y dónde se dibuja. */
    String aLaVista() { return m.est + (enInicio ? " · allá" : escondida ? " · escondida" : " · burbuja"); }
    private void visible() {
        int v = escondida || enInicio ? View.INVISIBLE : View.VISIBLE;
        if (lienzo != null) lienzo.setVisibility(tapa != null ? View.INVISIBLE : v);
        if (toque != null) toque.setVisibility(v);
        for (View z : zonas) z.setVisibility(v);
    }

    /** La pantalla giró: se conserva la orilla y la altura en proporción. */
    void recolocar() {
        ui.post(() -> {
            double[] wh = pantalla();
            m.medidas(wh[0], wh[1]); m.radio = esquina(); ropa();
            medirLienzo(grande); medirToque();
            Registro.i(TAG, "boton: recolocado en " + (m.lado > 0 ? "la derecha" : "la izquierda") + ", " + Math.round(m.by.x) + " dp de " + Math.round(m.H));
            arrancar();
        });
    }

    // ── Lo que llega del panel ──
    void oir(boolean deVoz) { PuenteGafas.conectar(s, null); InicioNexa.conectar(s, null); PuenteGafas.di("oir"); ui.post(() -> { m.ligera = ligera() || lenta; m.oir(deVoz); arrancar(); leerAparte(true); }); }
    void abrio() { PuenteGafas.di("abrio"); ui.post(() -> { m.abrio(); arrancar(); }); }
    void palabras(String p) { PuenteGafas.di("palabras", p, 0); ui.post(() -> { m.palabras(p); arrancar(); }); }
    void nivel(float rmsDb) { double n = Math.max(0, Math.min(1, (rmsDb + 2) / 12.0)); m.nivel(n); PuenteGafas.nivel(n); }
    void pensar() { PuenteGafas.di("pensar"); ui.post(() -> { m.pensar(); arrancar(); }); }
    void hacer(String paso) { PuenteGafas.di("hacer", paso, 0); ui.post(() -> { double av = "haciendo".equals(m.est) ? Math.min(.9, m.pr.a + .2) : .15; m.hacer(paso, av); arrancar(); }); }
    void decir(String t) { PuenteGafas.di("decir", t, Math.max(1.2, t.length() * .066)); ui.post(() -> { leerAparte(false); m.decir(t, Math.max(1.2, t.length() * .066)); arrancar(); }); }
    /** Habla sin letras en la lengüeta: lo que dice ya está escrito en una hoja o una tarjeta. */
    void decirSinLetras(String t) { PuenteGafas.di("decir", t, Math.max(1.2, t.length() * .066)); ui.post(() -> { leerAparte(false); m.decir("", Math.max(1.2, t.length() * .066)); arrancar(); }); }
    void dijo() { PuenteGafas.di("dijo"); ui.post(() -> { m.dijo(); arrancar(); }); }
    void acabar() { PuenteGafas.di("acabar"); ui.post(() -> { m.acabar(); arrancar(); }); }
    void fallar(String t) { PuenteGafas.di("fallar", t, 0); ui.post(() -> { leerAparte(false); m.fallar(t); arrancar(); }); }
    void cerrar() { PuenteGafas.di("cerrar"); ui.post(() -> { if (!"reposo".equals(m.est) && !"sorda".equals(m.est) && !"banco".equals(m.est)) { m.cerrar(true); arrancar(); } }); }
    void preguntar(String q, String[] ops, boolean riesgo, String pide) { PuenteGafas.preguntar(q, ops); ui.post(() -> { leerAparte(false); m.preguntar(q, ops, riesgo, pide); arrancar(); }); }
    void sorda(boolean si) { PuenteGafas.si("sorda", si); ui.post(() -> { m.sorda(si); arrancar(); if (toque != null) toque.describir(); }); }
    void mensajeDelDia(boolean si) { ui.post(() -> { m.mensajeDelDia(si); arrancar(); }); }
    void escena(String e) {
        ui.post(() -> {
            m.escena(e);
            if (pToque != null && toque != null) {
                boolean juego = "juego".equals(e);
                int f = juego ? pToque.flags | WindowManager.LayoutParams.FLAG_NOT_TOUCHABLE : pToque.flags & ~WindowManager.LayoutParams.FLAG_NOT_TOUCHABLE;
                if (f != pToque.flags) { pToque.flags = f; try { wm.updateViewLayout(toque, pToque); } catch (Exception ignorada) { /* ya no está */ } }
            }
            arrancar();
        });
    }
    /** Una app de banco delante: se esconde con su sonido y se quitan todas las ventanas. Al salir, vuelve. */
    void banco(boolean si) {
        ui.post(() -> {
            if (si) {
                PuenteGafas.di("cerrar");
                m.banco(true); arrancar(); quitarZonas();
                if (toque != null) { try { wm.removeView(toque); } catch (Exception ignorada) { /* ya no estaba */ } toque = null; }
                ui.postDelayed(() -> { if ("banco".equals(m.est)) quitarTodo(); }, 900);
            } else { m.banco(false); poner(); }
        });
    }
    void teclado(double altoDp) { ui.post(() -> { m.teclado(altoDp); arrancar(); }); }
    String estado() { return m.est; }
    int lado() { return m.lado; }
    double altura() { return m.by.x; }

    /** El primer atajo cambia: Traducir si lo escrito en la pantalla es de otro idioma, Describir si casi no hay letra y hay una imagen grande. */
    private String primerAtajo() {
        try {
            String[] r = s.vistaParaHorizonte();
            if (r != null && "otro".equals(r[0])) return "traducir";
            if (r != null && "imagen".equals(r[0])) return "describir";
        } catch (Exception ignorada) { /* sin pantalla */ }
        return "repetir";
    }
    /**
     * Dónde hay letra en la app de abajo (para que la lengüeta busque el hueco) y cuál es el primer atajo. Leer la pantalla
     * por accesibilidad tarda: se hace en otro hilo, así la burbuja se mueve desde el primer cuadro y nunca se traba.
     */
    private volatile int lecturas;
    private void leerAparte(final boolean atajo) {
        final int yo = ++lecturas;
        new Thread(() -> {
            List<double[]> l = null; String pa = null;
            try { l = s.letrasParaHorizonte(d); } catch (Throwable ignorada) { /* sin pantalla */ }
            try { if (atajo) pa = primerAtajo(); } catch (Throwable ignorada) { /* sin pantalla */ }
            final List<double[]> L = l; final String PA = pa;
            ui.post(() -> {
                if (yo != lecturas) return;
                m.tx.clear(); if (L != null) m.tx.addAll(L);
                if (PA != null && !m.conAcc()) m.primeroAcc = PA;          // si los atajos ya se ven, no cambian bajo el dedo
            });
        }, "nexa-horizonte-lee").start();
    }

    // ── El reloj de cuadros: un solo Choreographer, que se detiene cuando ya no se mueve nada ──
    private final Choreographer.FrameCallback cuadro = new Choreographer.FrameCallback() {
        @Override public void doFrame(long ns) {
            try { cuadro(ns); }
            catch (Throwable e) { corriendo = false; antes = 0; Registro.w(TAG, "horizonte: un cuadro falló; la burbuja sigue quieta hasta el próximo cambio", e); }
        }
        private void cuadro(long ns) {
            if (quitada || lienzo == null) { corriendo = false; return; }
            double real = antes == 0 ? 1 / 60.0 : (ns - antes) / 1e9;
            double dt = Math.min(.2, real);              // los tiempos son de reloj: si un cuadro tarda, la animación no va en cámara lenta
            antes = ns;
            medirRitmo(real);
            m.tick(dt);
            boolean quieta = m.quieta();
            medirToque();
            if (tapa == null) { if (quieta != !grande) medirLienzo(!quieta); lienzo.invalidate(); }
            zonasAlDia();
            if (!m.est.equals(visto)) { visto = m.est; if (pruebaDibujo) Registro.i(TAG, "horizonte: " + visto); if (toque != null) toque.describir(); }
            if (quieta) { corriendo = false; antes = 0; return; }
            Choreographer.getInstance().postFrameCallback(this);
        }
    };
    // Si el teléfono no alcanza a dibujarla con fluidez (cuadros de más de 34 ms seguidos), pasa a la versión ligera:
    // sin sombras, solo la orilla de su lado. Sigue viéndose que oye, que piensa y que hace
    private boolean lenta; private int nRitmo; private double sumaRitmo;
    private void medirRitmo(double real) {
        if (lenta || pruebaDibujo || !m.activa()) { nRitmo = 0; sumaRitmo = 0; return; }
        if (real > .5) return;                         // una pausa (pantalla apagada, cambio de app) no cuenta
        nRitmo++; sumaRitmo += real;
        if (nRitmo < 45) return;
        if (sumaRitmo / nRitmo > .034) { lenta = true; m.ligera = true; Registro.i(TAG, "horizonte: versión ligera, el teléfono va lento (" + Math.round(sumaRitmo / nRitmo * 1000) + " ms por cuadro)"); }
        nRitmo = 0; sumaRitmo = 0;
    }

    private void arrancar() {
        if (corriendo || quitada) return;
        corriendo = true; antes = 0;
        Choreographer.getInstance().postFrameCallback(cuadro);
    }

    private void medirLienzo(boolean entera) {
        if (pLienzo == null) return;
        grande = entera;
        if (entera) { pLienzo.x = 0; pLienzo.y = 0; pLienzo.width = px(m.W); pLienzo.height = px(m.H); }
        else { double[] r = m.rectReposo(); pLienzo.x = px(r[0]); pLienzo.y = px(r[1]); pLienzo.width = px(r[2]); pLienzo.height = px(r[3]); }
        if (lienzo != null && lienzo.isAttachedToWindow()) { try { wm.updateViewLayout(lienzo, pLienzo); } catch (Exception ignorada) { /* ya no está */ } }
    }
    private void medirToque() {
        if (pToque == null) return;
        double[] z = m.zona();
        int x = px(z[0]), y = px(z[1]), w = px(z[2]), h = px(z[3]);
        if (x == pToque.x && y == pToque.y && w == pToque.width && h == pToque.height) return;
        pToque.x = x; pToque.y = y; pToque.width = w; pToque.height = h;
        if (toque != null && toque.isAttachedToWindow()) {
            try { wm.updateViewLayout(toque, pToque); } catch (Exception ignorada) { /* ya no está */ }
            // El gesto de atrás: la burbuja pide solo su franja (Android deja hasta 200 dp por orilla); lo demás sigue siendo de Android
            if (Build.VERSION.SDK_INT >= 29) toque.setSystemGestureExclusionRects(Collections.singletonList(new Rect(0, 0, w, h)));
        }
    }

    // ── Las zonas: atajos y respuestas, ventanas del tamaño exacto, solo mientras existen ──
    private void zonasAlDia() {
        StringBuilder f = new StringBuilder();
        List<double[]> r = new ArrayList<>(); List<String> nom = new ArrayList<>(); List<Integer> cual = new ArrayList<>();
        if (m.conAcc() && m.zAcc != null && m.visAcc != null) for (int i = 0; i < m.zAcc.length && i < m.visAcc.length; i++) { r.add(m.zAcc[i]); nom.add(m.visAcc[i]); cual.add(-1 - i); }
        if ("preguntando".equals(m.est) && m.zOps != null && m.eleg < 0) for (int i = 0; i < m.zOps.length; i++) { r.add(m.zOps[i]); nom.add(m.ops[i]); cual.add(i); }
        for (double[] q : r) f.append(Math.round(q[0] / 8)).append(',').append(Math.round(q[1] / 8)).append(',').append(Math.round(q[2] / 8)).append(';');
        String firma = f.toString(), nombres = String.join(",", nom) + "|" + cual;
        if (firma.equals(firmaZonas)) return;
        firmaZonas = firma;
        // Los mismos atajos o respuestas que ya están: solo se mueven sus ventanas, no se rehacen
        if (nombres.equals(nombresZonas) && zonas.size() == r.size()) {
            for (int i = 0; i < r.size(); i++) {
                double[] q = r.get(i); View z = zonas.get(i);
                try { WindowManager.LayoutParams p = (WindowManager.LayoutParams) z.getLayoutParams(); p.x = px(q[0]); p.y = px(q[1]); p.width = px(q[2]); p.height = px(q[3]); wm.updateViewLayout(z, p); } catch (Exception ignorada) { /* ya no está */ }
            }
            return;
        }
        quitarZonas();
        firmaZonas = firma; nombresZonas = nombres;
        for (int i = 0; i < r.size(); i++) {
            double[] q = r.get(i); final int k = cual.get(i); final String n = nom.get(i);
            try {
                Zona z = new Zona(s, k, n);
                WindowManager.LayoutParams p = new WindowManager.LayoutParams(px(q[2]), px(q[3]), WindowManager.LayoutParams.TYPE_ACCESSIBILITY_OVERLAY,
                    WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE | WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN | WindowManager.LayoutParams.FLAG_LAYOUT_NO_LIMITS, PixelFormat.TRANSLUCENT);
                p.gravity = Gravity.TOP | Gravity.START; p.x = px(q[0]); p.y = px(q[1]);
                wm.addView(z, p); zonas.add(z);
            } catch (Exception ignorada) { /* sin esa zona */ }
        }
        if (!r.isEmpty()) Registro.i(TAG, "horizonte: " + ("preguntando".equals(m.est) ? "respuestas " : "atajos ") + String.join(", ", nom));
    }
    private void quitarZonas() { for (View z : zonas) { try { wm.removeView(z); } catch (Exception ignorada) { /* ya no estaba */ } } zonas.clear(); firmaZonas = ""; nombresZonas = ""; }

    // ── Horizonte.Oyente: lo que pasa por un toque o un estado ──
    @Override public void aviso(String que, String texto) { Sonidos.tocar(s, que, panel.sonidos()); if (pruebaDibujo && !"toca".equals(que)) Registro.i(TAG, "horizonte: suena «" + que + "»"); }
    @Override public void toque() { Registro.i(TAG, "horizonte: toque, a oír"); panel.hablarAhora(); }
    @Override public void cierra() { Registro.i(TAG, "horizonte: toque, cierra"); panel.cerrarAhora(); }
    @Override public void para() { Registro.i(TAG, "horizonte: toque, para lo que hacía"); panel.pararAhora(); }
    @Override public void sostiene() { panel.sostener(); }
    @Override public void suelta(boolean enviar) { panel.soltar(enviar); }
    @Override public void atajo(String cual) { Registro.i(TAG, "horizonte: atajo «" + Horizonte.nombreAcc(cual) + "»"); quitarZonas(); panel.atajo(cual); }
    @Override public void elige(int i) { String t = i >= 0 && i < m.ops.length ? m.ops[i] : ""; Registro.i(TAG, "horizonte: elegida «" + t + "»"); quitarZonas(); panel.respuesta(i, t); }
    @Override public void movida(int lado, double y) {
        float fy = (float) Math.max(0, Math.min(1, (y - 70) / Math.max(1, m.H - 140)));
        panel.movida(lado, fy);
        Registro.i(TAG, "boton: movido a la " + (lado > 0 ? "derecha" : "izquierda") + ", " + Math.round(y) + " dp de " + Math.round(m.H));
        if (toque != null) toque.describir();
    }

    /** Solo las pruebas: «abre» es tocarla; «donde» registra su centro en píxeles; «izquierda» / «derecha» la lleva a esa orilla. */
    void dePrueba(String que) {
        ui.post(() -> {
            if ("abre".equals(que)) { m.toque(); arrancar(); }
            else if ("donde".equals(que)) {
                double[] z = m.zona(); Registro.i(TAG, "burbuja: centro " + px(z[0] + z[2] / 2) + "," + px(z[1] + z[3] / 2) + " visible=" + (toque != null && toque.isShown()));
                if (m.conAcc() && m.zAcc != null && m.visAcc != null) for (int i = 0; i < m.zAcc.length && i < m.visAcc.length; i++) { double[] q = m.zAcc[i]; Registro.i(TAG, "horizonte: atajo «" + Horizonte.nombreAcc(m.visAcc[i]) + "» en " + px(q[0] + q[2] / 2) + "," + px(q[1] + q[3] / 2)); }
            }
            else if (que.startsWith("atajo:")) atajo(que.substring(6));      // como la acción de TalkBack
            else { m.lugar("izquierda".equals(que) ? -1 : 1, m.casaY); movida(m.lado, m.casaY); medirLienzo(grande); medirToque(); arrancar(); Registro.i(TAG, "boton: llevado a la " + que); }
        });
    }

    /** Solo las pruebas: como tocar, mantener, soltar o arrastrar con el dedo en la burbuja (coordenadas en dp de la pantalla). */
    void dedoDePrueba(String que, double x, double y) {
        ui.post(() -> {
            double[] z = m.zona(); double bx = x < 0 ? z[0] + z[2] / 2 : x, byy = y < 0 ? z[1] + z[3] / 2 : y;
            switch (que) {
                case "baja": m.baja(bx, byy); break;
                case "mueve": m.mueve(bx, byy); break;
                case "sube": m.sube(false); break;
                case "cancela": m.sube(true); break;
                default: break;
            }
            arrancar();
        });
    }

    // ── El lienzo: aquí se dibuja todo, con el Canvas como Lapiz ──
    private final class Lienzo extends View implements Horizonte.Lapiz {
        private Canvas k; private final Path p = new Path(); private final Paint pt = new Paint(Paint.ANTI_ALIAS_FLAG), tp = new Paint(Paint.ANTI_ALIAS_FLAG);
        private float alfa = 1, sb, sdy; private int sa; private final RectF ov = new RectF();
        private final ArrayList<Float> alfas = new ArrayList<>();
        Lienzo(Context c) {
            super(c);
            pt.setStrokeCap(Paint.Cap.ROUND); pt.setStrokeJoin(Paint.Join.ROUND);
            vestir();
            m.medidor(this);
        }
        void vestir() { if (letra != null) tp.setTypeface(letra); }
        @Override protected void onDraw(Canvas c) {
            k = c;
            c.save();
            c.scale(d, d);
            c.translate((float) -(pLienzo.x / d), (float) -(pLienzo.y / d));
            try { m.dibuja(this); } catch (Exception e) { Registro.w(TAG, "horizonte: no se pudo dibujar", e); }
            c.restore();
            k = null;
        }
        private int conAlfa(int col) { int a = Math.round(((col >>> 24) & 255) * Math.max(0, Math.min(1, alfa))); return (col & 0x00FFFFFF) | (a << 24); }
        @Override public void guardar() { k.save(); alfas.add(alfa); }
        @Override public void restaurar() { k.restore(); if (!alfas.isEmpty()) alfa = alfas.remove(alfas.size() - 1); }
        @Override public void alfa(double a) { alfa = (float) a; }
        @Override public void sombra(double b, double dy, double a) { sb = (float) b; sdy = (float) dy; sa = (int) Math.round(255 * a); }
        @Override public void sinSombra() { sb = 0; sa = 0; }
        @Override public void empezar() { p.reset(); }
        @Override public void mover(double x, double y) { p.moveTo((float) x, (float) y); }
        @Override public void linea(double x, double y) { if (p.isEmpty()) p.moveTo((float) x, (float) y); else p.lineTo((float) x, (float) y); }
        @Override public void curva(double cx, double cy, double x, double y) { if (p.isEmpty()) p.moveTo((float) cx, (float) cy); p.quadTo((float) cx, (float) cy, (float) x, (float) y); }
        @Override public void arco(double cx, double cy, double r, double a0, double a1) {
            ov.set((float) (cx - r), (float) (cy - r), (float) (cx + r), (float) (cy + r));
            float ext = (float) Math.toDegrees(a1 - a0);
            if (Math.abs(ext) >= 359.99f) p.addOval(ov, Path.Direction.CW); else p.arcTo(ov, (float) Math.toDegrees(a0), ext, p.isEmpty());
        }
        @Override public void cerrar() { p.close(); }
        @Override public void rect(double x, double y, double w, double h) { p.addRect((float) x, (float) y, (float) (x + w), (float) (y + h), Path.Direction.CW); }
        @Override public void llenar(int col, boolean parImpar) {
            p.setFillType(parImpar ? Path.FillType.EVEN_ODD : Path.FillType.WINDING);
            pt.setStyle(Paint.Style.FILL); pt.setColor(conAlfa(col));
            if (sa > 0) pt.setShadowLayer(sb, 0, sdy, sa << 24); else pt.clearShadowLayer();
            k.drawPath(p, pt); pt.clearShadowLayer();
        }
        @Override public void trazo(int col, double w) { pt.setStyle(Paint.Style.STROKE); pt.setStrokeWidth((float) w); pt.setColor(conAlfa(col)); pt.clearShadowLayer(); k.drawPath(p, pt); }
        @Override public void recortar(boolean parImpar) { p.setFillType(parImpar ? Path.FillType.EVEN_ODD : Path.FillType.WINDING); k.clipPath(p); }
        @Override public void recortarRect(double x, double y, double w, double h) { k.clipRect((float) x, (float) y, (float) (x + w), (float) (y + h)); }
        @Override public void rellenoRect(double x, double y, double w, double h, int col) { pt.setStyle(Paint.Style.FILL); pt.setColor(conAlfa(col)); pt.clearShadowLayer(); k.drawRect((float) x, (float) y, (float) (x + w), (float) (y + h), pt); }
        @Override public void texto(String t, double x, double y, double z, int col, char al) {
            tp.setTextSize((float) z); tp.setColor(conAlfa(col)); tp.setTextAlign(al == 'c' ? Paint.Align.CENTER : Paint.Align.LEFT);
            k.drawText(t, (float) x, (float) y, tp);
        }
        @Override public double ancho(String t, double z) { tp.setTextSize((float) z); return tp.measureText(t); }
    }

    // ── La burbuja que se toca: un solo elemento para TalkBack, con sus acciones propias ──
    // Android 8.0 exige que el número de una acción propia use el primer byte; si no, lanza un error y el servicio se cae al encenderse
    private static final int A_REPETIR = 0x4e000001, A_LEER = 0x4e000002, A_ESCRIBIR = 0x4e000003, A_ARRIBA = 0x4e000004, A_ABAJO = 0x4e000005, A_LADO = 0x4e000006, A_ESCONDER = 0x4e000007;
    private final class Toque extends View {
        Toque(Context c) { super(c); setFocusable(true); setClickable(true); describir(); }
        void describir() {
            String e = m.est;
            setContentDescription("sorda".equals(e) ? "Nexa no te está oyendo. Toca dos veces para hablarle" : "oyendo".equals(e) ? "Nexa te oye. Toca dos veces para cerrar"
                : "pensando".equals(e) || "haciendo".equals(e) ? "Nexa está en ello. Toca dos veces para parar" : "Nexa. Toca dos veces para hablarle");
        }
        @Override public boolean performClick() { super.performClick(); m.toque(); arrancar(); return true; }
        @SuppressLint("ClickableViewAccessibility")
        @Override public boolean onTouchEvent(MotionEvent e) {
            double x = e.getRawX() / d, y = e.getRawY() / d;
            switch (e.getActionMasked()) {
                case MotionEvent.ACTION_DOWN: m.baja(x, y); arrancar(); return true;
                case MotionEvent.ACTION_MOVE: m.mueve(x, y); arrancar(); return true;
                case MotionEvent.ACTION_UP: m.sube(false); arrancar(); return true;
                case MotionEvent.ACTION_CANCEL: m.sube(true); arrancar(); return true;     // Android se llevó el gesto: nunca cuenta como toque
                default: return true;
            }
        }
        @Override public void onInitializeAccessibilityNodeInfo(AccessibilityNodeInfo i) {
            super.onInitializeAccessibilityNodeInfo(i);
            i.setClassName("android.widget.Button");
            i.addAction(new AccessibilityNodeInfo.AccessibilityAction(AccessibilityNodeInfo.ACTION_CLICK, "Hablar"));
            i.addAction(new AccessibilityNodeInfo.AccessibilityAction(A_REPETIR, "Repetir lo último"));
            i.addAction(new AccessibilityNodeInfo.AccessibilityAction(A_LEER, "Leer la pantalla"));
            i.addAction(new AccessibilityNodeInfo.AccessibilityAction(A_ESCRIBIR, "Escribir"));
            i.addAction(new AccessibilityNodeInfo.AccessibilityAction(A_ARRIBA, "Mover arriba"));
            i.addAction(new AccessibilityNodeInfo.AccessibilityAction(A_ABAJO, "Mover abajo"));
            i.addAction(new AccessibilityNodeInfo.AccessibilityAction(A_LADO, "Cambiar de lado"));
            i.addAction(new AccessibilityNodeInfo.AccessibilityAction(A_ESCONDER, "Esconder"));
        }
        @Override public boolean performAccessibilityAction(int a, Bundle b) {
            switch (a) {
                case A_REPETIR: panel.atajo("repetir"); return true;
                case A_LEER: panel.atajo("leer"); return true;
                case A_ESCRIBIR: panel.atajo("escribir"); return true;
                case A_ARRIBA: m.lugar(m.lado, m.casaY - 90); movida(m.lado, m.casaY); arrancar(); return true;
                case A_ABAJO: m.lugar(m.lado, m.casaY + 90); movida(m.lado, m.casaY); arrancar(); return true;
                case A_LADO: m.lugar(-m.lado, m.casaY); movida(m.lado, m.casaY); P(); arrancar(); return true;
                case A_ESCONDER: panel.atajo("esconder"); return true;
                default: return super.performAccessibilityAction(a, b);
            }
        }
        private void P() { /* el lado cambió: el lienzo se vuelve a medir en el próximo cuadro */ medirLienzo(grande); }
    }

    // ── Una zona de atajo o respuesta. Para TalkBack es un botón normal: el doble toque elige, sin mantener ──
    private final class Zona extends View {
        private final int cual; private final String nombre;
        Zona(Context c, int cual, String nombre) {
            super(c); this.cual = cual; this.nombre = nombre; setClickable(true); setFocusable(true);
            setContentDescription(cual < 0 ? Horizonte.nombreAcc(nombre) : nombre);
        }
        @Override public boolean performClick() {
            super.performClick();
            if (cual < 0) atajo(nombre); else m.elige(cual);
            arrancar(); return true;
        }
        @SuppressLint("ClickableViewAccessibility")
        @Override public boolean onTouchEvent(MotionEvent e) {
            double x = e.getRawX() / d, y = e.getRawY() / d;
            switch (e.getActionMasked()) {
                case MotionEvent.ACTION_DOWN: m.baja(x, y); arrancar(); return true;
                case MotionEvent.ACTION_MOVE: m.mueve(x, y); return true;
                case MotionEvent.ACTION_UP: m.sube(false); arrancar(); return true;
                case MotionEvent.ACTION_CANCEL: m.sube(true); arrancar(); return true;
                default: return true;
            }
        }
        @Override public void onInitializeAccessibilityNodeInfo(AccessibilityNodeInfo i) { super.onInitializeAccessibilityNodeInfo(i); i.setClassName("android.widget.Button"); }
    }

    // ── La voz sin palabras: cada estado se reconoce con los ojos cerrados (fuente/sonidos.js). La vibración sale también sin sonido ──
    static final class Sonidos {
        private Sonidos() { }
        // notas: {desde s, Hz, Hz final, dura s, volumen}
        private static final Map<String, double[][]> NOTAS = new HashMap<>();
        private static final Map<String, long[]> VIBRA = new HashMap<>();
        private static final Map<String, short[]> HECHAS = new HashMap<>();
        static {
            NOTAS.put("abre", new double[][] { { 0, 392, 392, .16, .5 }, { .085, 587, 587, .3, .6 } });
            NOTAS.put("cierra", new double[][] { { 0, 587, 587, .13, .42 }, { .085, 392, 392, .26, .42 } });
            NOTAS.put("piensa", new double[][] { { 0, 294, 294, .32, .4 } });
            NOTAS.put("paso", new double[][] { { 0, 1046, 980, .055, .34 } });
            NOTAS.put("elige", new double[][] { { 0, 784, 784, .1, .5 }, { .05, 1175, 1175, .14, .4 } });
            NOTAS.put("pregunta", new double[][] { { 0, 587, 587, .16, .5 }, { .13, 740, 830, .36, .55 } });
            NOTAS.put("hecho", new double[][] { { 0, 587, 587, .2, .45 }, { .09, 784, 784, .55, .5 }, { .09, 988, 988, .55, .3 } });
            NOTAS.put("fallo", new double[][] { { 0, 440, 440, .26, .5 }, { .2, 330, 311, .46, .55 } });
            NOTAS.put("sorda", new double[][] { { 0, 147, 131, .2, .8 }, { .24, 147, 123, .34, .8 } });
            NOTAS.put("cancela", new double[][] { { 0, 620, 240, .2, .45 } });
            NOTAS.put("banco", new double[][] { { 0, 392, 392, .2, .4 }, { .13, 294, 294, .24, .36 }, { .26, 196, 196, .4, .34 } });
            VIBRA.put("abre", new long[] { 30 }); VIBRA.put("paso", new long[] { 12 }); VIBRA.put("elige", new long[] { 18 }); VIBRA.put("pregunta", new long[] { 25, 60, 25 });
            VIBRA.put("hecho", new long[] { 35 }); VIBRA.put("fallo", new long[] { 45, 90, 45 }); VIBRA.put("sorda", new long[] { 220 }); VIBRA.put("cancela", new long[] { 15 });
            VIBRA.put("cierra", new long[] { 20 }); VIBRA.put("banco", new long[] { 60 });
        }
        private static final int HZ = 44100;
        static synchronized short[] muestras(String q) {
            short[] ya = HECHAS.get(q); if (ya != null) return ya;
            double[][] N = NOTAS.get(q); if (N == null) return null;
            double fin = 0; for (double[] n : N) fin = Math.max(fin, n[0] + n[3]);
            float[] o = new float[(int) Math.ceil(HZ * (fin + .05))];
            for (double[] n : N) {
                double fa = 0; int i0 = (int) Math.floor(n[0] * HZ), cu = (int) Math.floor(n[3] * HZ);
                for (int i = 0; i < cu && i0 + i < o.length; i++) {
                    double u = (double) i / cu, tt = (double) i / HZ; fa += 2 * Math.PI * (n[1] + (n[2] - n[1]) * u) / HZ;
                    double env = Math.min(1, tt / .006) * Math.exp(-4.6 * u) * (1 - u * u * u);
                    o[i0 + i] += (float) (.42 * n[4] * env * (Math.sin(fa) + .22 * Math.sin(2 * fa) * Math.exp(-8 * u) + .1 * Math.sin(3.01 * fa) * Math.exp(-14 * u)));
                }
            }
            short[] s = new short[o.length]; for (int i = 0; i < o.length; i++) s[i] = (short) Math.round(Math.max(-1, Math.min(1, o[i])) * 30000);
            HECHAS.put(q, s); return s;
        }
        static void tocar(Context c, String q, boolean conSonido) {
            long[] v = VIBRA.get(q);
            if (v != null) vibrar(c, v);
            if (!conSonido) return;
            final short[] s = muestras(q); if (s == null) return;
            new Thread(() -> {
                AudioTrack t = null;
                try {
                    t = new AudioTrack.Builder()
                        .setAudioAttributes(new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ASSISTANCE_SONIFICATION).setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build())
                        .setAudioFormat(new AudioFormat.Builder().setEncoding(AudioFormat.ENCODING_PCM_16BIT).setSampleRate(HZ).setChannelMask(AudioFormat.CHANNEL_OUT_MONO).build())
                        .setBufferSizeInBytes(s.length * 2).setTransferMode(AudioTrack.MODE_STATIC).build();
                    t.write(s, 0, s.length); t.play();
                    SystemClock.sleep(s.length * 1000L / HZ + 80);
                } catch (Exception ignorada) { /* sin audio */ }
                finally { if (t != null) { try { t.release(); } catch (Exception ignorada) { /* ya liberado */ } } }
            }, "nexa-sonido").start();
        }
        private static void vibrar(Context c, long[] v) {
            try {
                android.os.Vibrator vb = (android.os.Vibrator) c.getSystemService(Context.VIBRATOR_SERVICE);
                if (vb == null || !vb.hasVibrator()) return;
                long[] r = new long[v.length + 1]; r[0] = 0; System.arraycopy(v, 0, r, 1, v.length);
                if (Build.VERSION.SDK_INT >= 26) vb.vibrate(android.os.VibrationEffect.createWaveform(r, -1)); else vb.vibrate(r, -1);
            } catch (Exception ignorada) { /* sin vibrador */ }
        }
    }
}
