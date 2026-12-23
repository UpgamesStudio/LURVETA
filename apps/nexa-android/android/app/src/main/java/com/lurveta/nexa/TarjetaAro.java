package com.lurveta.nexa;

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
    static final int BG = 0xFF09090B, CR = 0xFFF4F1EC, GR = 0xFF9A948C, AM = 0xFFF2A65A, OS = 0xFF55514C;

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
        caja.setBackground(g);
        caja.setPadding(Math.round(8 * dp), Math.round(22 * dp), Math.round(24 * dp), Math.round(35 * dp));
        LinearLayout fila = new LinearLayout(c);
        fila.setGravity(Gravity.CENTER_VERTICAL);
        View aro = new Icono(c, gris);
        LinearLayout.LayoutParams li = new LinearLayout.LayoutParams(Math.round(40 * dp), Math.round(40 * dp));
        fila.addView(aro, li);
        TextView a = new TextView(c);
        a.setText(titulo); a.setTextColor(CR); a.setTextSize(TypedValue.COMPLEX_UNIT_SP, 20); Letra.media(a); a.setIncludeFontPadding(false);
        LinearLayout.LayoutParams la = new LinearLayout.LayoutParams(LinearLayout.LayoutParams.WRAP_CONTENT, LinearLayout.LayoutParams.WRAP_CONTENT);
        la.leftMargin = Math.round(12 * dp);
        fila.addView(a, la);
        caja.addView(fila);
        if (texto != null && !texto.isEmpty()) {
            TextView b = new TextView(c);
            b.setText(texto); b.setTextColor(GR); b.setTextSize(TypedValue.COMPLEX_UNIT_SP, 16); Letra.normal(b); b.setIncludeFontPadding(false);
            b.setLineSpacing(2 * dp, 1f);
            LinearLayout.LayoutParams lb = new LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT);
            lb.topMargin = Math.round(11 * dp); lb.leftMargin = Math.round(16 * dp);   // el texto a 24 del borde; el aro, centrado a 28
            caja.addView(b, lb);
        }
        if (nota != null && !nota.isEmpty()) {
            TextView n = new TextView(c);
            n.setText(nota); n.setTextColor(0xFF77726B); n.setTextSize(TypedValue.COMPLEX_UNIT_SP, 14); Letra.normal(n); n.setIncludeFontPadding(false);
            LinearLayout.LayoutParams ln = new LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT);
            ln.topMargin = Math.round(22 * dp); ln.leftMargin = Math.round(16 * dp);
            caja.addView(n, ln);
        }
        caja.setContentDescription(titulo + (texto == null || texto.isEmpty() ? "" : ". " + texto) + (nota == null || nota.isEmpty() ? "" : ". " + nota));
        caja.setAccessibilityLiveRegion(View.ACCESSIBILITY_LIVE_REGION_POLITE);
        return caja;
    }

    /** El aro pequeño del dibujo: radio 16, trazo 5, abierto alrededor del punto (radio 4,4) a -45°. */
    static final class Icono extends View {
        private final Paint p = new Paint(Paint.ANTI_ALIAS_FLAG);
        private final boolean gris;
        Icono(Context c, boolean gris) { super(c); this.gris = gris; setImportantForAccessibility(IMPORTANT_FOR_ACCESSIBILITY_NO); }
        @Override protected void onDraw(Canvas k) {
            float d = getResources().getDisplayMetrics().density, cx = getWidth() / 2f, cy = getHeight() / 2f, r = 16 * d;
            p.setStyle(Paint.Style.STROKE); p.setStrokeCap(Paint.Cap.ROUND); p.setStrokeWidth(5 * d); p.setColor(gris ? OS : CR);
            k.drawArc(new RectF(cx - r, cy - r, cx + r, cy + r), -45 + 16, 360 - 32, false, p);
            p.setStyle(Paint.Style.FILL); p.setColor(gris ? GR : AM);
            k.drawCircle(cx + r * (float) Math.cos(Math.toRadians(-45)), cy + r * (float) Math.sin(Math.toRadians(-45)), 4.4f * d, p);
        }
    }
}
