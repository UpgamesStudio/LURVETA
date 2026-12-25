package com.lurveta.nexa;

import android.content.Context;
import android.graphics.Canvas;
import android.graphics.Paint;
import android.graphics.PixelFormat;
import android.graphics.RectF;
import android.graphics.drawable.GradientDrawable;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.View;
import android.view.WindowManager;
import android.widget.LinearLayout;
import android.widget.TextView;

/**
 * Mientras Nexa oye (pantalla 1-3 aprobada): una hoja abajo, de lado a lado, con el aro grande y el micrófono,
 * «Te escucho», «Sigo aquí mientras hablas» y «Cancelar». No se va mientras hablas; se quita cuando terminó de oír.
 */
final class Oyendo {
    static final String TITULO = "Te escucho", TEXTO = "Sigo aquí mientras hablas", BOTON = "Cancelar", ESCRIBIR = "Escribir";
    private static final int BG = 0xFF09090B, CR = 0xFFF4F1EC, GR = 0xFFB0AAA1, AM = 0xFFF2A65A, CA = 0xFF151418, ASA = 0xFF3A3940;

    private final WindowManager wm;
    private final float dp;
    private View hoja;

    Oyendo(Context c, WindowManager wm) { this.wm = wm; this.dp = c.getResources().getDisplayMetrics().density; }

    private int px(float v) { return Math.round(v * dp); }

    boolean puesta() { return hoja != null; }

    /** alEscribir: «Escribir», que él eligió el 23 dic junto a «Cancelar», del mismo tamaño: deja de oír y abre el teclado. */
    void mostrar(Context c, Runnable alEscribir, Runnable alCancelar) {
        if (hoja != null) return;
        try {
            LinearLayout caja = new LinearLayout(c);
            caja.setOrientation(LinearLayout.VERTICAL);
            caja.setGravity(Gravity.CENTER_HORIZONTAL);
            GradientDrawable g = new GradientDrawable();
            g.setColor(BG);
            float r = 34 * dp;
            g.setCornerRadii(new float[] { r, r, r, r, 0, 0, 0, 0 });
            caja.setBackground(g);
            caja.setPadding(px(24), px(12), px(24), px(32));

            View asa = new View(c);
            GradientDrawable ga = new GradientDrawable(); ga.setColor(ASA); ga.setCornerRadius(2.5f * dp);
            asa.setBackground(ga);
            caja.addView(asa, new LinearLayout.LayoutParams(px(70), px(5)));

            View aro = new Aro(c);
            LinearLayout.LayoutParams la = new LinearLayout.LayoutParams(px(146), px(146));
            la.topMargin = px(39);
            caja.addView(aro, la);

            TextView a = new TextView(c);
            a.setText(TITULO); a.setTextColor(CR); a.setTextSize(TypedValue.COMPLEX_UNIT_SP, 30); Letra.media(a);
            a.setGravity(Gravity.CENTER); a.setIncludeFontPadding(false);
            LinearLayout.LayoutParams lt = new LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT);
            lt.topMargin = px(4);
            caja.addView(a, lt);

            TextView b = new TextView(c);
            b.setText(TEXTO); b.setTextColor(GR); b.setTextSize(TypedValue.COMPLEX_UNIT_SP, 17); Letra.normal(b);
            b.setGravity(Gravity.CENTER); b.setIncludeFontPadding(false);
            LinearLayout.LayoutParams lb = new LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT);
            lb.topMargin = px(6);
            caja.addView(b, lb);

            LinearLayout botones = new LinearLayout(c);
            TextView w = boton(c, ESCRIBIR, "Dejar de escuchar y escribir", alEscribir);
            TextView x = boton(c, BOTON, "Dejar de escuchar", alCancelar);
            LinearLayout.LayoutParams lw = new LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.MATCH_PARENT, 1f), lx = new LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.MATCH_PARENT, 1f);
            lx.leftMargin = px(12);
            botones.addView(w, lw);
            botones.addView(x, lx);
            LinearLayout.LayoutParams lbs = new LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT);
            lbs.topMargin = px(46);
            caja.addView(botones, lbs);

            caja.setContentDescription(TITULO + ". " + TEXTO);
            caja.setAccessibilityLiveRegion(View.ACCESSIBILITY_LIVE_REGION_POLITE);
            WindowManager.LayoutParams p = new WindowManager.LayoutParams(WindowManager.LayoutParams.MATCH_PARENT, WindowManager.LayoutParams.WRAP_CONTENT,
                WindowManager.LayoutParams.TYPE_ACCESSIBILITY_OVERLAY, WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE | WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN, PixelFormat.TRANSLUCENT);
            p.gravity = Gravity.BOTTOM;
            wm.addView(caja, p);
            hoja = caja;
        } catch (Exception e) { hoja = null; }
    }

    private TextView boton(Context c, String texto, String dicho, Runnable accion) {
        TextView x = new TextView(c);
        x.setText(texto); x.setTextColor(CR); x.setTextSize(TypedValue.COMPLEX_UNIT_SP, 19); Letra.media(x);
        x.setGravity(Gravity.CENTER); x.setMinHeight(px(68)); x.setPadding(px(10), px(8), px(10), px(8));
        GradientDrawable gb = new GradientDrawable(); gb.setColor(CA); gb.setCornerRadius(34 * dp);
        x.setBackground(gb);
        x.setContentDescription(dicho);
        x.setOnClickListener(v -> { if (accion != null) accion.run(); });
        return x;
    }

    void quitar() {
        if (hoja == null) return;
        try { wm.removeView(hoja); } catch (Exception ignorada) { /* ya no estaba */ }
        hoja = null;
    }

    /** El aro de Órbita grande, abierto alrededor de su punto, con el micrófono en el centro. */
    private final class Aro extends View {
        private final Paint p = new Paint(Paint.ANTI_ALIAS_FLAG);
        Aro(Context c) { super(c); setImportantForAccessibility(IMPORTANT_FOR_ACCESSIBILITY_NO); }

        @Override protected void onDraw(Canvas k) {
            float cx = getWidth() / 2f, cy = getHeight() / 2f, r = 62 * dp;
            p.setStyle(Paint.Style.STROKE); p.setStrokeCap(Paint.Cap.ROUND); p.setStrokeWidth(12 * dp); p.setColor(CR);
            k.drawArc(new RectF(cx - r, cy - r, cx + r, cy + r), -45 + 16, 360 - 32, false, p);
            p.setStyle(Paint.Style.FILL); p.setColor(AM);
            k.drawCircle(cx + r * (float) Math.cos(Math.toRadians(-45)), cy + r * (float) Math.sin(Math.toRadians(-45)), 10 * dp, p);
            // el micrófono, como en el dibujo (z = 40, trazo 2,4)
            float z = 40 * dp, my = cy + 2 * dp;
            p.setStyle(Paint.Style.STROKE); p.setStrokeWidth(2.4f * dp); p.setColor(CR);
            k.drawRoundRect(new RectF(cx - z * .13f, my - z * .38f, cx + z * .13f, my + z * .08f), z * .13f, z * .13f, p);
            k.drawArc(new RectF(cx - z * .27f, my - z * .25f, cx + z * .27f, my + z * .22f), 0, 180, false, p);
            k.drawLine(cx, my + z * .22f, cx, my + z * .38f, p);
        }
    }
}
