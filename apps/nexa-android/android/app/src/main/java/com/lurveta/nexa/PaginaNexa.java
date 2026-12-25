package com.lurveta.nexa;

import static com.lurveta.nexa.Tema.*;

import android.content.Context;
import android.graphics.Canvas;
import android.graphics.Paint;
import android.graphics.RectF;
import android.graphics.Typeface;
import android.view.MotionEvent;
import android.view.View;

import java.util.ArrayList;
import java.util.List;

/**
 * 0.6, punto 41: las pantallas de «Contesto por ti» (hoja 4-contesto) dibujadas con las mismas medidas del dibujo aprobado
 * (390 de ancho, 844 de alto). Todo lo que está de 640 para abajo se cuenta desde el borde de abajo, para que los botones
 * queden donde el dibujo los pone en cualquier alto de pantalla. Tocar un botón vale lo mismo que decir su respuesta.
 */
final class PaginaNexa extends View {

    interface Toque { void tocado(String dicho); }
    /** Cómo se arma una página (en el hilo de la pantalla, con su Context). */
    interface Hacer { PaginaNexa hacer(Context c); }
    private interface Pincel { void pintar(Canvas k); }

    private final List<Pincel> pinceles = new ArrayList<>();
    private final List<float[]> zonas = new ArrayList<>();     // x, y, w, h (en medidas del dibujo)
    private final List<String> dichos = new ArrayList<>();
    private final Paint p = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Typeface media, normal;
    private final int fondo;
    private final float origen;          // la tarjeta 4-2 es un trozo del dibujo: empieza en esta y
    private float abajo = 640;           // desde esta y del dibujo, lo de abajo va pegado al borde de abajo
    private Toque toque;
    private float k = 1, dy = 0;
    private final float crece;
    private final StringBuilder dicho = new StringBuilder();

    PaginaNexa(Context c, int fondo, float origen) {
        super(c);
        this.fondo = fondo; this.origen = origen; crece = Math.max(1, Math.min(1.2f, c.getResources().getConfiguration().fontScale));
        Typeface m = Letra.media(c), n = Letra.normal(c);
        media = m != null ? m : Typeface.DEFAULT_BOLD;
        normal = n != null ? n : Typeface.DEFAULT;
        setFocusable(true);
    }

    void alTocar(Toque t) { toque = t; }

    /** Lo que un lector de pantalla dice de toda la página. */
    String dicho() { return dicho.toString().trim(); }

    private float y(float y) { return (y - origen) * k + (y >= abajo ? dy : 0); }

    /** Desde qué y del dibujo las piezas van con el borde de abajo (por defecto 640). */
    PaginaNexa abajo(float desde) { abajo = desde; return this; }
    private float x(float x) { return x * k; }

    @Override protected void onSizeChanged(int w, int h, int ow, int oh) {
        k = w / 390f;
        dy = origen > 0 ? 0 : h - 844 * k;        // pantalla más alta o más corta que el dibujo: lo de abajo va con el borde
        setContentDescription(dicho());
    }

    @Override protected void onDraw(Canvas c) {
        if (fondo != 0) c.drawColor(fondo);
        for (Pincel q : pinceles) q.pintar(c);
    }

    @Override public boolean onTouchEvent(MotionEvent e) {
        if (e.getAction() != MotionEvent.ACTION_UP) return true;
        float ex = e.getX() / k;
        for (int i = zonas.size() - 1; i >= 0; i--) {
            float[] z = zonas.get(i);
            float top = y(z[1]), bottom = y(z[1] + z[3]);
            if (ex >= z[0] && ex <= z[0] + z[2] && e.getY() >= top && e.getY() <= bottom) {
                if (toque != null) toque.tocado(dichos.get(i));
                return true;
            }
        }
        return true;
    }

    private void zona(float x, float y, float w, float h, String d) { if (d != null) { zonas.add(new float[] { x, y, w, h }); dichos.add(d); } }

    // ── Las piezas del dibujo (las mismas de lib.py) ──
    PaginaNexa R(float x, float y, float w, float h, float r, int color) {
        pinceles.add(c -> { p.setStyle(Paint.Style.FILL); p.setColor(color); c.drawRoundRect(new RectF(x(x), y(y), x(x + w), y(y + h)), r * k, r * k, p); });
        return this;
    }

    PaginaNexa C(float cx, float cy, float r, int color) {
        pinceles.add(c -> { p.setStyle(Paint.Style.FILL); p.setColor(color); c.drawCircle(x(cx), y(cy), r * k, p); });
        return this;
    }

    /**
     * 0.6.10: la letra crece con la del teléfono y con Lectura clara (18 como mínimo) hasta donde el dibujo la deja sin
     * montarse en nada: un texto suelto, hasta `cabe` de ancho; un párrafo, mientras tenga los mismos renglones.
     */
    private float crece(String t, boolean med, float z, float cabe) {
        float quiere = Math.max(z * crece, clara ? 18 : 0); if (quiere <= z) return z;
        p.setTypeface(med ? media : normal); p.setTextSize(z);
        float w0 = p.measureText(t), max = Math.max(w0, cabe);
        return Math.max(z, Math.min(quiere, w0 > 0 ? z * max / w0 : quiere));
    }

    /** a: 'l' a la izquierda, 'm' al centro, 'e' a la derecha; y es la línea de base, como en el dibujo. */
    PaginaNexa T(float x, float y, String t, boolean med, float z0, int color, char a) { return T(x, y, t, med, z0, color, a, a == 'l' ? 240 : a == 'e' ? 188 : z0 >= 24 ? 180 : 300); }
    private PaginaNexa T(float x, float y, String t, boolean med, float z0, int color, char a, float cabe) {
        final float z = crece(t, med, z0, cabe);
        dicho.append(t).append(". ");
        pinceles.add(c -> {
            p.setStyle(Paint.Style.FILL); p.setColor(color); p.setTypeface(med ? media : normal); p.setTextSize(z * k);
            p.setTextAlign(a == 'm' ? Paint.Align.CENTER : a == 'e' ? Paint.Align.RIGHT : Paint.Align.LEFT);
            c.drawText(t, x(x), y(y), p);
        });
        return this;
    }

    /** Un párrafo que se parte en renglones de `mw` de ancho, con `lh` entre renglones. Devuelve dónde quedaría el siguiente. */
    float P(float x, float y, String t, boolean med, float z0, int color, float mw, float lh, char a) {
        p.setTypeface(med ? media : normal); p.setTextSize(z0);
        List<String> ls = envolver(t, mw);
        float m = z0, tope = Math.min(Math.max(z0 * crece, clara ? 18 : 0), lh / 1.12f);
        for (float q = tope; q > z0; q -= .5f) { p.setTextSize(q); List<String> l2 = envolver(t, mw); if (l2.size() <= ls.size()) { ls = l2; m = q; break; } }
        final float z = m;
        for (int i = 0; i < ls.size(); i++) {
            final String l = ls.get(i); final float yy = y + i * lh;
            pinceles.add(c -> {
                p.setStyle(Paint.Style.FILL); p.setColor(color); p.setTypeface(med ? media : normal); p.setTextSize(z * k);
                p.setTextAlign(a == 'm' ? Paint.Align.CENTER : a == 'e' ? Paint.Align.RIGHT : Paint.Align.LEFT);
                c.drawText(l, x(x), y(yy), p);
            });
        }
        dicho.append(t).append(' ');
        return y + ls.size() * lh;
    }

    private List<String> envolver(String t, float mw) {
        List<String> out = new ArrayList<>();
        String l = "";
        for (String pal : t.split(" ")) {
            String q = l.isEmpty() ? pal : l + " " + pal;
            if (!l.isEmpty() && p.measureText(q) > mw) { out.add(l); l = pal; } else l = q;
        }
        if (!l.isEmpty()) out.add(l);
        return out;
    }

    /** El aro de Órbita: radio r, trazo w, el punto en el ángulo a, con una abertura de h grados a cada lado del punto. */
    PaginaNexa aro(float cx, float cy, float r, float w, float a, float h, int color, int punto, float pr) {
        pinceles.add(c -> {
            p.setStyle(Paint.Style.STROKE); p.setStrokeWidth(w * k); p.setStrokeCap(Paint.Cap.ROUND); p.setColor(color);
            c.drawArc(new RectF(x(cx - r), y(cy - r), x(cx + r), y(cy + r)), a + h, 360 - 2 * h, false, p);
            if (punto != 0) {
                p.setStyle(Paint.Style.FILL); p.setColor(punto);
                c.drawCircle(x(cx + r * (float) Math.cos(Math.toRadians(a))), y(cy + r * (float) Math.sin(Math.toRadians(a))), (pr > 0 ? pr : w * .75f) * k, p);
            }
        });
        return this;
    }

    /** La palomita del dibujo. */
    PaginaNexa ok(float x0, float y0, float z, int color, float w) {
        pinceles.add(c -> {
            p.setStyle(Paint.Style.STROKE); p.setStrokeWidth(w * k); p.setStrokeCap(Paint.Cap.ROUND); p.setColor(color);
            c.drawLine(x(x0 - z * .32f), y(y0), x(x0 - z * .08f), y(y0 + z * .24f), p);
            c.drawLine(x(x0 - z * .08f), y(y0 + z * .24f), x(x0 + z * .36f), y(y0 - z * .24f), p);
        });
        return this;
    }

    /** La cabecera de Órbita sin campana: el logo, el título y las dos rayas del menú. */
    PaginaNexa cab(String titulo) {
        aro(24 + 14, 46 + 14, 28 * .36f, 28 * .17f, -45, 40, CR, AM, 28 * .13f);
        T(60, 67, titulo, true, 17, CR, 'l');
        pinceles.add(c -> { p.setStyle(Paint.Style.STROKE); p.setStrokeWidth(1.6f * k); p.setColor(CR); for (int d : new int[] { -4, 4 }) c.drawLine(x(356 - 9), y(60 + d), x(356 + 9), y(60 + d), p); });
        return this;
    }

    PaginaNexa boton(float x, float y, float w, float h, String t, int c, int tinta, String d) {
        R(x, y, w, h, h / 2, c); T(x + w / 2, y + h / 2 + 6.5f, t, true, 19, tinta, 'm', w - 36);
        if (contorno(c) != 0) { final int linea = contorno(c); pinceles.add(k2 -> { p.setStyle(Paint.Style.STROKE); p.setStrokeWidth(1.5f * k); p.setColor(linea); k2.drawRoundRect(new RectF(x(x), y(y), x(x + w), y(y + h)), h / 2 * k, h / 2 * k, p); }); }
        zona(x, y, w, h, d);
        return this;
    }

    PaginaNexa dos(float y, String a, String b, float h, String da, String db) {
        boton(24, y, 165, h, a, CR, BG, da); boton(201, y, 165, h, b, CA2, CR, db);
        return this;
    }

    /** Un interruptor del dibujo (48 × 28): encendido en ámbar con la bolita a la derecha. Tocarlo dice `d`. */
    PaginaNexa interruptor(float x, float y, boolean on, String d) {
        R(x, y, 48, 28, 14, on ? AM : CA2); C(on ? x + 34 : x + 14, y + 14, 11, BG);
        zona(x - 12, y - 14, 72, 56, d);
        dicho.append(on ? "encendido. " : "apagado. ");
        return this;
    }
}
