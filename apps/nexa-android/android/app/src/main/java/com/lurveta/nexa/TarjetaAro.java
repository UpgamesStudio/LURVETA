package com.lurveta.nexa;

import static com.lurveta.nexa.Tema.*;

import android.content.Context;
import android.graphics.Canvas;
import android.graphics.Paint;
import android.graphics.RectF;
import android.graphics.drawable.GradientDrawable;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.View;
import android.widget.LinearLayout;
import android.widget.TextView;

/**
 * La tarjeta negra de las pantallas 0.6 (3-2 «Aquí no entro», 2-3, 3-3…): el aro de Órbita pequeño, un título al lado
 * y el texto debajo, con las medidas del dibujo (aro de 16 y trazo 5, título de 20, texto de 16 con renglón de 22).
 */
final class TarjetaAro {

    private TarjetaAro() { }

    /** gris: el aro apagado (gris con el punto gris), como cuando Nexa no entra. */
    static LinearLayout crear(Context c, String titulo, String texto, boolean gris, int fondo) { return crear(c, titulo, texto, null, gris, fondo); }

    /** nota: un renglón más pequeño y apagado al final (pantalla 3-3: «Emergencia, linterna, hora y alarmas no lo piden.»). */
    static LinearLayout crear(Context c, String titulo, String texto, String nota, boolean gris, int fondo) {
        float dp = c.getResources().getDisplayMetrics().density;
        LinearLayout caja = new LinearLayout(c);
        caja.setOrientation(LinearLayout.VERTICAL);
        GradientDrawable g = new GradientDrawable();
        g.setColor(fondo);
        g.setCornerRadius(28 * dp);
        if (contorno(fondo) != 0) g.setStroke(Math.round(1.5f * dp), contorno(fondo));
        caja.setBackground(g);
        caja.setPadding(Math.round(8 * dp), Math.round(22 * dp), Math.round(24 * dp), Math.round(35 * dp));
        LinearLayout fila = new LinearLayout(c);
        fila.setGravity(Gravity.CENTER_VERTICAL);
        View aro = new Icono(c, gris);
        LinearLayout.LayoutParams li = new LinearLayout.LayoutParams(Math.round(40 * dp), Math.round(40 * dp));
        fila.addView(aro, li);
        TextView a = new TextView(c);
        a.setText(titulo); a.setTextColor(CR); a.setTextSize(TypedValue.COMPLEX_UNIT_SP, 20); Letra.media(a); a.setIncludeFontPadding(false);
        LinearLayout.LayoutParams la = new LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1);
        la.leftMargin = Math.round(12 * dp);
        fila.addView(a, la);
        caja.addView(fila);
        if (texto != null && !texto.isEmpty()) {
            TextView b = new TextView(c);
            b.setText(texto); b.setTextColor(GR); b.setTextSize(TypedValue.COMPLEX_UNIT_SP, z(16)); Letra.normal(b); b.setIncludeFontPadding(false);
            b.setLineSpacing(2 * dp, 1f);
            LinearLayout.LayoutParams lb = new LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT);
            lb.topMargin = Math.round(11 * dp); lb.leftMargin = Math.round(16 * dp);   // el texto a 24 del borde; el aro, centrado a 28
            caja.addView(b, lb);
        }
        if (nota != null && !nota.isEmpty()) {
            TextView n = new TextView(c);
            n.setText(nota); n.setTextColor(NOTA); n.setTextSize(TypedValue.COMPLEX_UNIT_SP, z(14)); Letra.normal(n); n.setIncludeFontPadding(false);
            LinearLayout.LayoutParams ln = new LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT);
            ln.topMargin = Math.round(22 * dp); ln.leftMargin = Math.round(16 * dp);
            caja.addView(n, ln);
        }
        caja.setContentDescription(titulo + (texto == null || texto.isEmpty() ? "" : ". " + texto) + (nota == null || nota.isEmpty() ? "" : ". " + nota));
        caja.setAccessibilityLiveRegion(View.ACCESSIBILITY_LIVE_REGION_POLITE);
        return caja;
    }

    /** Láminas 11-3 y 11-4: el aro de 17, el título, un renglón gris al lado o debajo y el texto en crema. */
    static LinearLayout cuido(Context c, String titulo, String hace, String texto, boolean grande, String nota) {
        float dp = c.getResources().getDisplayMetrics().density;
        LinearLayout caja = new LinearLayout(c);
        caja.setOrientation(LinearLayout.VERTICAL);
        GradientDrawable g = new GradientDrawable();
        g.setColor(BG); g.setCornerRadius(34 * dp);
        if (contorno(BG) != 0) g.setStroke(Math.round(1.5f * dp), contorno(BG));
        caja.setBackground(g);
        caja.setPadding(Math.round(24 * dp), Math.round(32 * dp), Math.round(24 * dp), Math.round((hace == null ? 28 : 27) * dp));
        LinearLayout fila = new LinearLayout(c);
        fila.setGravity(Gravity.CENTER_VERTICAL);
        LinearLayout.LayoutParams li = new LinearLayout.LayoutParams(Math.round(40 * dp), Math.round(40 * dp));
        li.leftMargin = Math.round(-6 * dp);
        fila.setClipChildren(false); caja.setClipChildren(false); caja.setClipToPadding(false);      // el aro sobresale 6 a la izquierda, como en la lámina
        fila.addView(new Icono(c, false, 17), li);
        LinearLayout nombres = new LinearLayout(c); nombres.setOrientation(LinearLayout.VERTICAL);
        nombres.addView(letra(c, titulo, 20, true, CR, 0));
        if (hace != null) nombres.addView(letra(c, hace, 16, false, GR, 0));
        LinearLayout.LayoutParams ln = new LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1);
        ln.leftMargin = Math.round(14 * dp);
        fila.addView(nombres, ln);
        caja.addView(fila);
        caja.addView(debajo(letra(c, texto, grande ? 18 : 17, grande, CR, (grande ? 3.3f : 3.6f) * dp), (grande ? 16 : 25) * dp));
        if (nota != null) caja.addView(debajo(letra(c, nota, 17, false, GR, 0), 23 * dp));
        caja.setContentDescription(titulo + ". " + texto + (nota == null ? "" : " " + nota));
        caja.setAccessibilityLiveRegion(View.ACCESSIBILITY_LIVE_REGION_POLITE);
        return caja;
    }
    private static TextView letra(Context c, String t, float sp, boolean med, int color, float mas) {
        TextView v = new TextView(c);
        v.setText(t); v.setTextColor(color); v.setTextSize(TypedValue.COMPLEX_UNIT_SP, z(sp)); v.setIncludeFontPadding(false);
        if (med) Letra.media(v); else Letra.normal(v);
        if (mas > 0) v.setLineSpacing(mas, 1f);
        return v;
    }
    private static View debajo(View v, float arriba) {
        LinearLayout.LayoutParams l = new LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT);
        l.topMargin = Math.round(arriba); v.setLayoutParams(l); return v;
    }

    /** El aro pequeño del dibujo: radio 16, trazo 5, abierto alrededor del punto (radio 4,4) a -45°. */
    static final class Icono extends View {
        private final Paint p = new Paint(Paint.ANTI_ALIAS_FLAG);
        private final boolean gris;
        private final float radio;
        Icono(Context c, boolean gris) { this(c, gris, 16); }
        Icono(Context c, boolean gris, float radio) { super(c); this.gris = gris; this.radio = radio; setImportantForAccessibility(IMPORTANT_FOR_ACCESSIBILITY_NO); }
        @Override protected void onDraw(Canvas k) {
            float d = getResources().getDisplayMetrics().density, cx = getWidth() / 2f, cy = getHeight() / 2f, r = radio * d;
            p.setStyle(Paint.Style.STROKE); p.setStrokeCap(Paint.Cap.ROUND); p.setStrokeWidth(5 * d); p.setColor(gris ? OS : CR);
            k.drawArc(new RectF(cx - r, cy - r, cx + r, cy + r), -45 + 16, 360 - 32, false, p);
            p.setStyle(Paint.Style.FILL); p.setColor(gris ? GR : AM);
            k.drawCircle(cx + r * (float) Math.cos(Math.toRadians(-45)), cy + r * (float) Math.sin(Math.toRadians(-45)), 4.4f * d, p);
        }
    }
}
