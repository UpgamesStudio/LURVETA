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
    private float k = 1, dy = 0, dx = 0;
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
    /** ¿Tapa por completo lo que tenga debajo? */
    boolean tapaTodo() { return (fondo >>> 24) == 255 && origen == 0; }

    /** Lo que un lector de pantalla dice de toda la página. */
    String dicho() { return dicho.toString().trim(); }

    private float y(float y) { return (y - origen) * k + (y >= abajo ? dy : 0); }

    /** Desde qué y del dibujo las piezas van con el borde de abajo (por defecto 640). */
    PaginaNexa abajo(float desde) { abajo = desde; return this; }
    private boolean entera;
    /** Toda la página cabe siempre: en una pantalla baja se encoge en vez de juntar lo de abajo con lo del medio (lámina 12). */
    PaginaNexa entera() { entera = true; return this; }
    private float x(float x) { return dx + x * k; }

    @Override protected void onSizeChanged(int w, int h, int ow, int oh) {
        // En un celular bajito (16:9) la página entera se encoge un poco y queda centrada, para que lo de abajo no se monte
        k = origen > 0 || fondo == 0 ? w / 390f : Math.min(w / 390f, h / (entera ? 844f : 760f));
        dx = (w - 390 * k) / 2;
        dy = origen > 0 ? 0 : h - 844 * k;        // pantalla más alta o más corta que el dibujo: lo de abajo va con el borde
        setContentDescription(dicho());
    }

    @Override protected void onDraw(Canvas c) {
        if (fondo != 0) c.drawColor(fondo);
        for (Pincel q : pinceles) q.pintar(c);
    }

    @Override public boolean onTouchEvent(MotionEvent e) {
        if (e.getAction() != MotionEvent.ACTION_UP) return true;
        float ex = (e.getX() - dx) / k;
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
    PaginaNexa T(float x, float y, String t, boolean med, float z0, int color, char a, float cabe) {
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

    /** Lámina 14: un tramo del aro por cada paso. Los hechos van llenos, el que va llega hasta el punto y los que faltan quedan apagados. */
    PaginaNexa tramos(float cx, float cy, float r, float w, int total, int va, boolean anda) {
        final int n = Math.max(1, Math.min(total, 12)), hechos = Math.max(0, Math.min(va - 1, n - 1)); final float seg = 360f / n, abre = n == 1 ? 9 : 7;
        for (int i = 0; i < n; i++) if (i != hechos || va == 0) arco(cx, cy, r, w, -90 + i * seg + abre, seg - 2 * abre, i < hechos ? CR : CA2);
        if (va > 0) { float a = -90 + hechos * seg + abre, d = (seg - 2 * abre) * .585f; if (n > 1) arco(cx, cy, r, w, a, seg - 2 * abre, CA2); arco(cx, cy, r, w, a, d, CR); double q = Math.toRadians(a + d); if (anda) C(cx + r * (float) Math.cos(q), cy + r * (float) Math.sin(q), w * .8f, AM); }
        return this;
    }
    /** Lámina 18: cuánto va, de 0 a 1: el aro apagado, lo hecho encima y el punto en la punta. */
    PaginaNexa progreso(float cx, float cy, float r, float w, float va) {
        arco(cx, cy, r, w, 0, 360, CA2); if (va <= 0) return this; arco(cx, cy, r, w, -90, 360 * va, CR); double q = Math.toRadians(-90 + 360 * va); return C(cx + r * (float) Math.cos(q), cy + r * (float) Math.sin(q), w * .8f, AM);
    }
    /** Un paso con su marca: hecho, el que va o el que falta. */
    PaginaNexa marca(float y, String t, String e) {
        if ("ok".equals(e)) { C(46, y - 6, 13, CR); ok(46, y - 6, 13, BG, 2.4f); } else if ("va".equals(e)) aro(46, y - 6, 11, 4, -45, 16, CR, AM, 3.8f); else onda(46, y - 6, 11, OS);
        return T(76, y, t, !"falta".equals(e), 19, "falta".equals(e) ? GR : CR, 'l');
    }
    /** Láminas 18 y 19: un renglón en su caja, con lo suyo debajo y una nota a la derecha. */
    PaginaNexa fila(float y, String t, String sub, String mas, String d) {
        R(24, y, 342, 76, 24, CA); T(46, y + 33, corta(t, true, 19, mas.isEmpty() ? 298 : 200), true, 19, CR, 'l', 0); T(46, y + 57, corta(sub, false, 15.5f, 298), false, 15.5f, GR, 'l'); if (!mas.isEmpty()) T(344, y + 33, mas, true, 15, AM, 'e'); zona(24, y, 342, 76, d); return this;
    }
    /** Tres botones iguales en un renglón (lámina 20). */
    PaginaNexa tres(float y, String a, String b, String c, float h) { String[] t = { a, b, c }; for (int i = 0; i < 3; i++) { R(24 + i * 117, y, 108, h, h / 2, CA2); T(78 + i * 117, y + h / 2 + 6, t[i], true, 17, CR, 'm', 96); zona(24 + i * 117, y, 108, h, t[i]); } return this; }
    /** La hoja negra que sube desde abajo, sobre la app de delante, con su asa. */
    PaginaNexa hoja(float y) { R(0, y, 390, 900, 34, BG); return R(160, y + 12, 70, 5, 2.5f, ASA); }
    /** Cuántos renglones ocupa. */
    int cuantos(String t, boolean med, float z, float mw) { p.setTypeface(med ? media : normal); p.setTextSize(z); return envolver(t, mw).size(); }
    /** Dónde queda en la pantalla una altura del dibujo, y sus zonas tocables (para poner botones de verdad encima). */
    float enY(float y) { return y(y); }
    int zonas() { return zonas.size(); }
    String dichoDe(int i) { return dichos.get(i); }
    RectF zona(int i) { float[] z = zonas.get(i); return new RectF(x(z[0]), y(z[1]), x(z[0] + z[2]), y(z[1]) + z[3] * k); }
    private void arco(float cx, float cy, float r, float w, float de, float mide, int color) {
        pinceles.add(c -> { p.setStyle(Paint.Style.STROKE); p.setStrokeWidth(w * k); p.setStrokeCap(Paint.Cap.ROUND); p.setColor(color); c.drawArc(new RectF(x(cx - r), y(cy - r), x(cx + r), y(cy + r)), de, mide, false, p); });
    }
    /** Lámina 13: el aro lleno hasta donde va, con el punto en la punta. `va` de 0 a 1. */
    PaginaNexa parte(float cx, float cy, float r, float w, float va, int carril, int color, int punto) {
        arco(cx, cy, r, w, -90, 359.9f, carril); arco(cx, cy, r, w, -90, Math.max(1, 360 * va - (va < 1 ? 9 : 0)), color); double q = Math.toRadians(-90 + 360 * va); C(cx + r * (float) Math.cos(q), cy + r * (float) Math.sin(q), w * .8125f, punto); return this;
    }
    /** El texto que cabe en ese ancho; si no cabe entero, con puntos. */
    String corta(String t, boolean med, float z, float ancho) {
        p.setTypeface(med ? media : normal); p.setTextSize(z); if (p.measureText(t) <= ancho) return t;
        String s = t; while (s.length() > 1 && p.measureText(s.trim() + "…") > ancho) s = s.substring(0, s.length() - 1); return s.trim() + "…";
    }
    /** Lo que cabe en n renglones de ese ancho. */
    String renglones(String t, float z, float mw, int n) {
        p.setTypeface(normal); p.setTextSize(z); List<String> l = envolver(t.replaceAll("\\s+", " ").trim(), mw); if (l.size() <= n) return t.replaceAll("\\s+", " ").trim();
        String u = l.get(n - 1); int e = u.lastIndexOf(' '); return String.join(" ", l.subList(0, n - 1)) + " " + (e > 0 ? u.substring(0, e) : u) + "…";
    }
    /** Un botón a todo lo ancho con el micrófono, como «Encárgame otro». */
    PaginaNexa botonMic(float y, float h, String t, String d) {
        R(24, y, 342, h, h / 2, CR); final float z = crece(t, true, 19, 342 - 90); p.setTypeface(media); p.setTextSize(z); final float w = p.measureText(t), mx = 207 - w / 2 - 19, my = y + h / 2;
        T(207, my + 6.5f, t, true, 19, BG, 'm', 342 - 90);
        pinceles.add(c -> { p.setStyle(Paint.Style.STROKE); p.setStrokeWidth(2.2f * k); p.setStrokeCap(Paint.Cap.ROUND); p.setColor(BG);
            c.drawRoundRect(new RectF(x(mx - 3.1f), y(y) + (h / 2 - 9.1f) * k, x(mx + 3.1f), y(y) + (h / 2 + 1.9f) * k), 3.1f * k, 3.1f * k, p); c.drawArc(new RectF(x(mx - 6.5f), y(y) + (h / 2 - 6) * k, x(mx + 6.5f), y(y) + (h / 2 + 5.3f) * k), 0, 180, false, p); c.drawLine(x(mx), y(y) + (h / 2 + 5.3f) * k, x(mx), y(y) + (h / 2 + 9.1f) * k, p); });
        zona(24, y, 342, h, d); return this;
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

    /** La cabecera de la lámina 12, con la campana. Tocar la campana o el menú abre la app. */
    PaginaNexa cabCampana(String titulo) {
        cab(titulo);
        pinceles.add(c -> {
            p.setStyle(Paint.Style.STROKE); p.setStrokeWidth(1.6f * k); p.setStrokeCap(Paint.Cap.ROUND); p.setColor(CR);
            c.drawArc(new RectF(x(304), y(49), x(320), y(65)), 180, 180, false, p);
            c.drawLine(x(304), y(57), x(304), y(64), p); c.drawLine(x(320), y(57), x(320), y(64), p); c.drawLine(x(302), y(65), x(322), y(65), p);
            p.setStyle(Paint.Style.FILL); c.drawCircle(x(312), y(69), 2 * k, p);
        });
        zona(290, 38, 44, 44, "abre nexa"); zona(334, 38, 44, 44, "abre nexa");
        return this;
    }

    /** Lo que ocupa una pieza con esa letra y ese alto. */
    float anchoPieza(String t, float z, float h) { p.setTypeface(media); p.setTextSize(z); return p.measureText(t) + h * .72f; }
    /** Una pieza de Órbita: la cápsula con su punto. Si no cabe a lo ancho, la letra baja hasta que quepa. */
    PaginaNexa pieza(float x0, float cy, String t, float z0, float h, String d) {
        float zz = z0;
        while (zz > 14 && x0 + anchoPieza(t, zz, h) > 368) zz -= .5f;
        final float z = zz, w = anchoPieza(t, z, h), r = h / 2, px = x0 + w - r + (r + 1) * .7071f, py = cy - (r + 1) * .7071f;
        pinceles.add(c -> {
            p.setStyle(Paint.Style.STROKE); p.setStrokeWidth(2.6f * k); p.setColor(CR);
            c.drawRoundRect(new RectF(x(x0 + 1.3f), y(cy - r + 1.3f), x(x0 + w - 1.3f), y(cy + r - 1.3f)), r * k, r * k, p);
            p.setStyle(Paint.Style.FILL); p.setColor(fondo); c.drawCircle(x(px), y(py), 7 * k, p);
            p.setColor(AM); c.drawCircle(x(px), y(py), 4.5f * k, p);
        });
        T(x0 + h * .36f, cy + z * .34f, t, true, z, CR, 'l', 0);
        zona(x0, cy - r, w, h, d);
        return this;
    }

    /** Las doce marcas de un reloj alrededor del aro; las de las 12, 3, 6 y 9, más largas. */
    PaginaNexa marcas(float cx, float cy, float r, float w, int fuerte, int suave) {
        pinceles.add(c -> {
            p.setStyle(Paint.Style.STROKE); p.setStrokeCap(Paint.Cap.ROUND);
            for (int i = 0; i < 12; i++) {
                boolean f = i % 3 == 0; double g = Math.toRadians(i * 30 - 90); float a = r + w / 2 + (f ? 12 : 14), b = r + w / 2 + (f ? 26 : 20), co = (float) Math.cos(g), se = (float) Math.sin(g);
                p.setStrokeWidth((f ? 2.6f : 2) * k); p.setColor(f ? fuerte : suave);
                c.drawLine(x(cx + a * co), y(cy + a * se), x(cx + b * co), y(cy + b * se), p);
            }
        });
        return this;
    }

    PaginaNexa boton(float x, float y, float w, float h, String t, int c, int tinta, String d) {
        R(x, y, w, h, h / 2, c); T(x + w / 2, y + h / 2 + 6.5f, t, true, 19, tinta, 'm', w - 36);
        if (contorno(c) != 0) { final int linea = contorno(c); pinceles.add(k2 -> { p.setStyle(Paint.Style.STROKE); p.setStrokeWidth(1.5f * k); p.setColor(linea); k2.drawRoundRect(new RectF(x(x), y(y), x(x + w), y(y + h)), h / 2 * k, h / 2 * k, p); }); }
        zona(x, y, w, h, d);
        return this;
    }

    /** Un botón a todo lo ancho con su palomita, como «Ya lo pagué» en la lámina 10. */
    PaginaNexa botonOk(float y, float h, String t, String d) {
        R(24, y, 342, h, h / 2, CR);
        final float z = crece(t, true, 19, 342 - 90);
        p.setTypeface(media); p.setTextSize(z);
        float w = p.measureText(t);
        T(207, y + h / 2 + 6.5f, t, true, 19, BG, 'm', 342 - 90);
        ok(207 - w / 2 - 19, y + h / 2, 22, BG, 3);
        zona(24, y, 342, h, d);
        return this;
    }

    /** Un texto centrado en (cx, cy), en los renglones que haga falta; se achica hasta que cabe dentro de un círculo de radio r. */
    PaginaNexa centro(float cx, float cy, String t, boolean med, float z0, int color, float r) {
        p.setTypeface(med ? media : normal);
        List<String> ls = new ArrayList<>(); float z = Math.max(z0, Math.min(z0 * crece, z0 + 4));
        for (; z >= 15; z -= .5f) {
            p.setTextSize(z); float lh = z * 1.167f;
            ls = envolver(t, 2 * r * .86f);
            boolean cabe = true;
            for (int i = 0; i < ls.size(); i++) { float yy = Math.abs((i - (ls.size() - 1) / 2f) * lh) + z * .45f; if (yy >= r || p.measureText(ls.get(i)) > 2 * Math.sqrt(r * r - yy * yy)) { cabe = false; break; } }
            if (cabe) break;
        }
        final float zf = Math.max(z, 15), lh = zf * 1.167f;
        int n = Math.min(ls.size(), (int) (2 * r / lh));
        for (int i = 0; i < n; i++) {
            final String l = i == n - 1 && n < ls.size() ? ls.get(i) + "…" : ls.get(i); final float yy = cy + (i - (ls.size() > n ? n - 1 : ls.size() - 1) / 2f) * lh + zf * .417f;
            pinceles.add(c -> { p.setStyle(Paint.Style.FILL); p.setColor(color); p.setTypeface(med ? media : normal); p.setTextSize(zf * k); p.setTextAlign(Paint.Align.CENTER); c.drawText(l, x(cx), y(cy) + (yy - cy) * k, p); });
        }
        dicho.append(t).append(". ");
        return this;
    }

    /** Un círculo de línea, como las ondas de «ya es la hora». */
    PaginaNexa onda(float cx, float cy, float r, int color) {
        pinceles.add(c -> { p.setStyle(Paint.Style.STROKE); p.setStrokeWidth(1.6f * k); p.setColor(color); c.drawCircle(x(cx), y(cy), r * k, p); });
        return this;
    }

    PaginaNexa dos(float y, String a, String b, float h, String da, String db) {
        boton(24, y, 165, h, a, CR, BG, da); boton(201, y, 165, h, b, CA2, CR, db);
        return this;
    }

    /** Un marco sin relleno, como el celular de la lámina 15-4. */
    PaginaNexa marco(float x, float y, float w, float h, float r, int color, float ancho) { pinceles.add(c -> { p.setStyle(Paint.Style.STROKE); p.setStrokeWidth(ancho * k); p.setColor(color); c.drawRoundRect(new RectF(x(x), y(y), x(x + w), y(y + h)), r * k, r * k, p); }); return this; }
    /** Un recuadro que se toca entero, como los estilos de la lámina 17-1. */
    PaginaNexa toca(float x, float y, float w, float h, float r, int color, String d) { R(x, y, w, h, r, color); zona(x, y, w, h, d); return this; }
    /** Una fila con su nombre y un renglón gris, que se puede tocar. */
    PaginaNexa fila(float y, String nombre, String sub, String d) { R(24, y, 342, 72, 24, CA); T(46, y + 32, nombre, true, 19, CR, 'l', 304); T(46, y + 55, sub, false, 15.5f, GR, 'l', 304); zona(24, y, 342, 72, d); return this; }
    /** El interruptor de las láminas 12, 13-5 y 15-4 (50 × 30): encendido en crema, con la bolita oscura y su punto ámbar. */
    PaginaNexa inter(float x, float cy, boolean on, String d) { R(x, cy - 15, 50, 30, 15, on ? CR : CA2); C(x + (on ? 35 : 15), cy, 11, on ? BG : GR); if (on) C(x + 35, cy, 4.5f, AM); zona(x - 14, cy - 30, 78, 60, d); dicho.append(on ? "encendido. " : "apagado. "); return this; }

    /** Un interruptor del dibujo (48 × 28): encendido en ámbar con la bolita a la derecha. Tocarlo dice `d`. */
    PaginaNexa interruptor(float x, float y, boolean on, String d) {
        R(x, y, 48, 28, 14, on ? AM : CA2); C(on ? x + 34 : x + 14, y + 14, 11, BG);
        zona(x - 12, y - 14, 72, 56, d);
        dicho.append(on ? "encendido. " : "apagado. ");
        return this;
    }
}
