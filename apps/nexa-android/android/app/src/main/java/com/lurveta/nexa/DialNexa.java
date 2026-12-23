package com.lurveta.nexa;

import android.content.Context;
import android.graphics.Canvas;
import android.graphics.Paint;
import android.graphics.RectF;
import android.graphics.Typeface;
import android.os.SystemClock;
import android.provider.Settings;
import android.view.HapticFeedbackConstants;
import android.view.MotionEvent;
import android.view.View;
import android.view.ViewConfiguration;
import android.view.ViewGroup;

/**
 * El dial de media luna que Nexa abre sobre otras apps al tocar la burbuja (diseño Órbita, «Sobre otra app»): un disco
 * negro pegado al borde donde está la burbuja, con el aro crema abierto en el punto ámbar que marca la opción elegida.
 * Las opciones giran con el dedo y tocar una la hace. Lo de fuera se oscurece, y un toque ahí lo cierra.
 * Para quien no ve: cada opción es además un botón con nombre que TalkBack recorre y activa, y todas se pueden decir.
 * Las medidas son las del diseño, en una pantalla de 390 de ancho.
 */
final class DialNexa extends ViewGroup {
    interface Escucha {
        /** Se tocó una opción (o se activó con TalkBack): hay que hacerla. */
        void elegida(int cual);
        /** Girando quedó otra opción bajo el punto. */
        void giro(int cual);
        /** Un toque fuera del disco. */
        void fuera();
    }

    static final String[] OPCIONES = { "Escribir", "Leer", "Traducir", "Describir" };
    private static final String[] DICE = { "Escribir un mensaje", "Leer la pantalla en voz alta", "Traducir la pantalla", "Describir la pantalla" };
    static final int ESCRIBIR = 0, LEER = 1, TRADUCIR = 2, DESCRIBIR = 3;
    private static final int FONDO = 0xFF09090B, CREMA = 0xF4F1EC, AMBAR = 0xFFF2A65A;
    private static final float PASO = 34f;            // grados entre una opción y la siguiente
    private static final long ABRE_MS = 240, GIRA_MS = 160;

    private final Paint p = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final RectF o = new RectF();
    private final boolean derecha, quieto;
    private final float k, cyPantalla, r;
    private float cy;                       // el centro en lo de la vista: sale de dónde quedó la ventana en la pantalla
    private final int[] donde = new int[2];
    private final Escucha escucha;
    private final int holgura;
    private final Typeface letra;
    private final long abreDesde = SystemClock.uptimeMillis();
    private float pos = LEER, posDe = LEER, posA = LEER;
    private long giraDesde;
    private int elegida = LEER;
    private boolean ocupado;

    /** @param derecha pegado al borde derecho (si no, al izquierdo); `cy`: altura del centro en la pantalla; `k`: píxeles por unidad del diseño */
    DialNexa(Context c, boolean derecha, float cy, float k, Escucha escucha) {
        super(c);
        this.derecha = derecha; this.cyPantalla = cy; this.cy = cy; this.k = k; this.r = 178 * k; this.escucha = escucha;
        holgura = ViewConfiguration.get(c).getScaledTouchSlop();
        letra = Letra.media(c);
        float escala = 1f;
        try { escala = Settings.Global.getFloat(c.getContentResolver(), Settings.Global.ANIMATOR_DURATION_SCALE, 1f); } catch (Exception ignorada) { /* sin ese ajuste */ }
        quieto = escala == 0f;
        setWillNotDraw(false);
        // Lo que TalkBack recorre: un botón por opción, siempre en el mismo orden
        for (int i = 0; i < OPCIONES.length; i++) {
            final int cual = i;
            View v = new View(c);
            v.setContentDescription(DICE[i]);
            v.setFocusable(true);
            v.setOnClickListener(x -> { llevar(cual); this.escucha.elegida(cual); });
            addView(v);
        }
    }

    int elegida() { return elegida; }
    /** Hasta dónde llega la media luna, medido en la pantalla. */
    float abajo() { return cyPantalla + r; }
    float radio() { return r; }
    float centroX() { return derecha ? getWidth() : 0; }
    float centroY() { return cyPantalla; }

    /** Mientras Nexa trabaja en lo elegido, el punto late. */
    void ocupado(boolean si) { ocupado = si; invalidate(); }

    /** Gira hasta dejar esa opción bajo el punto, sin hacerla. */
    void llevar(int cual) {
        cual = Math.max(0, Math.min(OPCIONES.length - 1, cual));
        elegida = cual;
        posDe = pos; posA = cual;
        if (quieto) { pos = cual; giraDesde = 0; } else giraDesde = SystemClock.uptimeMillis();
        invalidate();
    }

    /** ¿Lo dicho es el nombre de una opción? Devuelve cuál, o -1. `llano`: sin tildes ni mayúsculas. */
    static int dicho(String llano) {
        if (llano == null) return -1;
        if (llano.matches("(?:nexa )?(?:escribir|escribe|escribi)(?: un mensaje)?")) return ESCRIBIR;
        if (llano.matches("(?:nexa )?(?:leer|lee|leelo|leeme|leela)")) return LEER;
        if (llano.matches("(?:nexa )?(?:traducir|traduce|traducelo|traduceme|traducela)")) return TRADUCIR;
        if (llano.matches("(?:nexa )?(?:describir|describe|describelo|describeme|describela)")) return DESCRIBIR;
        return -1;
    }

    @Override protected void onLayout(boolean cambio, int l, int t, int rr, int b) {
        getLocationOnScreen(donde);
        cy = cyPantalla - donde[1];
        final float alto = 52 * k, n = getChildCount();
        for (int i = 0; i < n; i++) {
            float arriba = cy + (i - (n - 1) / 2f) * alto - alto / 2f;
            int izq = derecha ? (int) (getWidth() - r) : 0, der = derecha ? getWidth() : (int) r;
            getChildAt(i).layout(izq, (int) arriba, der, (int) (arriba + alto));
        }
    }

    // Los toques son del dial entero (girar, elegir, cerrar). Los botones de dentro solo los usa TalkBack.
    @Override public boolean onInterceptTouchEvent(MotionEvent e) { return true; }

    private boolean dentro(float x, float y) { return Math.hypot(x - centroX(), y - cy) <= r; }

    // Qué opción hay en ese punto: la elegida, una vecina o (en el punto ámbar) la elegida. -1: ninguna.
    private int opcionEn(float x, float y) {
        float px = centroX() + (derecha ? -1 : 1) * (r - 13 * k);
        if (Math.hypot(x - px, y - cy) < 30 * k) return elegida;
        for (int i = Math.max(0, elegida - 1); i <= Math.min(OPCIONES.length - 1, elegida + 1); i++) {
            double yi = cy + 134 * k * Math.sin(Math.toRadians((i - elegida) * PASO));
            if (Math.abs(y - yi) < 34 * k) return i;
        }
        return -1;
    }

    private float x0, y0, pos0;
    private boolean dentro0, arrastra;

    @Override public boolean onTouchEvent(MotionEvent e) {
        switch (e.getActionMasked()) {
            case MotionEvent.ACTION_DOWN:
                x0 = e.getX(); y0 = e.getY(); pos = ahora(SystemClock.uptimeMillis()); giraDesde = 0; pos0 = pos;
                dentro0 = dentro(x0, y0); arrastra = false;
                return true;
            case MotionEvent.ACTION_MOVE: {
                if (!dentro0) return true;
                float dy = e.getY() - y0;
                if (!arrastra && Math.abs(dy) > holgura) arrastra = true;
                // Subir el dedo trae la opción de abajo; un paso son 75 unidades, lo que separa dos nombres
                if (arrastra) { pos = Math.max(-0.35f, Math.min(OPCIONES.length - 0.65f, pos0 - dy / (75 * k))); invalidate(); }
                return true;
            }
            case MotionEvent.ACTION_UP:
                if (arrastra) {
                    int antes = elegida;
                    llevar(Math.round(pos));
                    if (elegida != antes) { performHapticFeedback(HapticFeedbackConstants.CLOCK_TICK); escucha.giro(elegida); }
                } else if (!dentro0) escucha.fuera();
                else {
                    int cual = opcionEn(x0, y0);
                    if (cual >= 0) { llevar(cual); performHapticFeedback(HapticFeedbackConstants.VIRTUAL_KEY); escucha.elegida(cual); }
                }
                arrastra = false;
                return true;
            case MotionEvent.ACTION_CANCEL:
                if (arrastra) llevar(elegida);
                arrastra = false;
                return true;
            default: return true;
        }
    }

    private static float suave(float u) { float v = 1 - u; return 1 - v * v * v; }

    // Dónde va el giro en este instante
    private float ahora(long t) {
        if (giraDesde == 0) return pos;
        float u = Math.min(1f, (t - giraDesde) / (float) GIRA_MS);
        pos = posDe + (posA - posDe) * suave(u);
        if (u >= 1f) giraDesde = 0;
        return pos;
    }

    @Override protected void onDraw(Canvas c) {
        final long t = SystemClock.uptimeMillis();
        // Si la ventana no quedó donde se pidió (un teléfono que no la deja pasar bajo la barra de estado), el centro se corrige solo
        getLocationOnScreen(donde);
        if (cy != cyPantalla - donde[1]) { cy = cyPantalla - donde[1]; requestLayout(); }
        final float e = quieto ? 1f : suave(Math.min(1f, (t - abreDesde) / (float) ABRE_MS));
        final float cx = centroX(), rr = r * e;
        // Lo de atrás se oscurece un poco: sigue viéndose la app
        c.drawColor(((int) (0x57 * e) << 24) | 0x09090B);
        p.setStyle(Paint.Style.FILL); p.setColor(FONDO);
        c.drawCircle(cx, cy, rr, p);
        // El aro, abierto donde va el punto
        final float ra = Math.max(30 * k, rr - 13 * k);
        p.setStyle(Paint.Style.STROKE); p.setStrokeCap(Paint.Cap.ROUND); p.setStrokeWidth(12 * k); p.setColor(0xFF000000 | CREMA);
        o.set(cx - ra, cy - ra, cx + ra, cy + ra);
        c.drawArc(o, (derecha ? 180 : 0) + 7, 346, false, p);
        float late = ocupado && !quieto ? 1f + 0.2f * (float) Math.sin(t / 240.0) : 1f;
        p.setStyle(Paint.Style.FILL); p.setColor(AMBAR);
        c.drawCircle(cx + (derecha ? -ra : ra), cy, 11 * k * late, p);
        // Las opciones: la elegida, más grande, frente al punto; las vecinas, arriba y abajo
        final float ver = Math.max(0f, Math.min(1f, e * 2 - 1)), pp = ahora(t);
        if (letra != null) p.setTypeface(letra);
        p.setTextAlign(derecha ? Paint.Align.LEFT : Paint.Align.RIGHT);
        for (int i = 0; i < OPCIONES.length; i++) {
            float d = i - pp, ad = Math.abs(d);
            if (ad > 1.7f) continue;
            double th = Math.toRadians(d * PASO);
            float cerca = 1f - Math.min(1f, ad), tam = (20 + 4 * cerca) * k;
            float dx = 134 * k * (float) Math.cos(th) - 8 * k * (1 - cerca);
            float alfa = ver * (ad <= 1f ? 1f : Math.max(0f, 1f - (ad - 1f) / 0.7f));
            p.setTextSize(tam);
            p.setColor(((int) (255 * alfa) << 24) | CREMA);
            c.drawText(OPCIONES[i], derecha ? cx - dx : cx + dx, cy + 134 * k * (float) Math.sin(th) + tam * 0.29f, p);
        }
        if (!quieto && (e < 1f || giraDesde != 0 || ocupado) && isShown()) postInvalidateOnAnimation();
    }
}
