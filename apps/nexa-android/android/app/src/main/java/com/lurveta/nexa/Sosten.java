package com.lurveta.nexa;

import static com.lurveta.nexa.Tema.*;

import android.content.Context;
import android.graphics.Canvas;
import android.graphics.Paint;
import android.graphics.PixelFormat;
import android.graphics.RectF;
import android.graphics.drawable.GradientDrawable;
import android.os.SystemClock;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.View;
import android.view.WindowManager;
import android.widget.LinearLayout;
import android.widget.TextView;

/**
 * La burbuja mantenida presionada (punto 43, pantalla 1-4 aprobada): la burbuja crece y su aro se mueve con la voz,
 * al lado sale «‹ Cancelar» y abajo la tarjeta «Te escucho mientras la sostienes». Nada de esto recibe toques: el dedo
 * sigue sobre la burbuja de siempre, que queda debajo.
 */
final class Sosten {
    static final String TITULO = "Te escucho mientras la sostienes";
    static final String TEXTO = "Suelta para enviar. Desliza a la izquierda para cancelar.";
    private static final float RADIO = 86, ARO = 30;

    private final WindowManager wm;
    private final float dp;
    private Dial dial;
    private View cancelar, tarjeta;

    Sosten(Context c, WindowManager wm) {
        this.wm = wm;
        this.dp = c.getResources().getDisplayMetrics().density;
    }

    private int px(float v) { return Math.round(v * dp); }

    private static WindowManager.LayoutParams capa(int w, int h) {
        return new WindowManager.LayoutParams(w, h, WindowManager.LayoutParams.TYPE_ACCESSIBILITY_OVERLAY,
            WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE | WindowManager.LayoutParams.FLAG_NOT_TOUCHABLE | WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN,
            PixelFormat.TRANSLUCENT);
    }

    private static GradientDrawable fondo(int color, float radio) {
        GradientDrawable g = new GradientDrawable();
        g.setColor(color);
        g.setCornerRadius(radio);
        if (contorno(color) != 0) g.setStroke(3, contorno(color));
        return g;
    }

    /** Pone la burbuja grande con su centro en (cx, cy) de la pantalla, sin salirse de ella, y la tarjeta abajo. */
    void mostrar(Context c, int cx, int cy) {
        quitar();
        int ancho = c.getResources().getDisplayMetrics().widthPixels, alto = c.getResources().getDisplayMetrics().heightPixels;
        int r = px(RADIO), lado = 2 * r;
        int x = Math.max(px(4) + r, Math.min(ancho - px(4) - r, cx)), y = Math.max(px(4) + r, Math.min(alto - px(4) - r, cy));
        try {
            dial = new Dial(c);
            WindowManager.LayoutParams p = capa(lado, lado);
            p.gravity = Gravity.TOP | Gravity.START;
            p.x = x - r; p.y = y - r;
            wm.addView(dial, p);

            TextView t = new TextView(c);
            t.setText("‹ Cancelar");
            t.setTextColor(GR);
            t.setTextSize(TypedValue.COMPLEX_UNIT_SP, z(15));
            Letra.normal(t);
            t.setGravity(Gravity.CENTER);
            t.setBackground(fondo(BG, px(15)));
            // con la letra en grande el letrero crece: su alto y su ancho salen de lo escrito
            t.setPadding(px(10), px(4), px(10), px(4)); t.setMinWidth(px(110)); t.setMinHeight(px(30)); t.setMaxLines(1);
            t.measure(0, 0);
            int anchoT = Math.max(px(110), t.getMeasuredWidth()), altoT = Math.max(px(30), t.getMeasuredHeight());
            WindowManager.LayoutParams q = capa(anchoT, altoT);
            q.gravity = Gravity.TOP | Gravity.START;
            q.x = Math.max(px(8), x - r - px(8) - anchoT); q.y = y - px(10) - px(5);
            wm.addView(t, q);
            cancelar = t;

            LinearLayout caja = new LinearLayout(c);
            caja.setOrientation(LinearLayout.VERTICAL);
            caja.setBackground(fondo(BG, px(26)));
            caja.setPadding(px(24), px(22), px(24), px(22));
            TextView a = new TextView(c);
            a.setText(TITULO);
            a.setTextColor(CR);
            a.setTextSize(TypedValue.COMPLEX_UNIT_SP, 19);
            Letra.media(a);
            TextView b = new TextView(c);
            b.setText(TEXTO);
            b.setTextColor(GR);
            b.setTextSize(TypedValue.COMPLEX_UNIT_SP, z(16));
            b.setLineSpacing(px(4), 1f);
            b.setPadding(0, px(8), 0, 0);
            Letra.normal(b);
            caja.addView(a);
            caja.addView(b);
            caja.setContentDescription(TITULO + ". " + TEXTO);
            caja.setAccessibilityLiveRegion(View.ACCESSIBILITY_LIVE_REGION_POLITE);
            WindowManager.LayoutParams k = capa(ancho - px(48), WindowManager.LayoutParams.WRAP_CONTENT);
            k.gravity = Gravity.BOTTOM | Gravity.CENTER_HORIZONTAL;
            k.y = px(44);
            wm.addView(caja, k);
            tarjeta = caja;
        } catch (Exception e) {
            quitar();
        }
    }

    /** El nivel de la voz que da el reconocedor (de -2 a 10, más o menos). */
    void nivel(float rms) { if (dial != null) dial.nivel = Math.max(0f, Math.min(1f, (rms + 2f) / 12f)); }

    void quitar() {
        for (View v : new View[] { dial, cancelar, tarjeta }) {
            if (v == null) continue;
            try { wm.removeView(v); } catch (Exception ignorada) { /* ya no estaba */ }
        }
        dial = null; cancelar = null; tarjeta = null;
    }

    boolean puesto() { return tarjeta != null; }

    /** La burbuja grande: 48 rayas que se mueven con la voz alrededor del aro de Nexa, como en el diseño. */
    private final class Dial extends View {
        volatile float nivel = 0.35f;
        private final Paint raya = new Paint(Paint.ANTI_ALIAS_FLAG), aro = new Paint(Paint.ANTI_ALIAS_FLAG), punto = new Paint(Paint.ANTI_ALIAS_FLAG), base = new Paint(Paint.ANTI_ALIAS_FLAG);
        private final long desde = SystemClock.uptimeMillis();

        Dial(Context c) {
            super(c);
            base.setColor(BG);
            raya.setStrokeWidth(2 * dp); raya.setStrokeCap(Paint.Cap.ROUND);
            aro.setStyle(Paint.Style.STROKE); aro.setStrokeWidth(8 * dp); aro.setColor(CR);
            punto.setColor(AM);
            setImportantForAccessibility(IMPORTANT_FOR_ACCESSIBILITY_NO);
        }

        @Override protected void onDraw(Canvas k) {
            float cx = getWidth() / 2f, cy = getHeight() / 2f;
            k.drawCircle(cx, cy, RADIO * dp, base);
            float t = (SystemClock.uptimeMillis() - desde) / 1000f, n = 0.25f + 0.75f * nivel;
            for (int i = 0; i < 48; i++) {
                double g = Math.toRadians(i * 7.5);
                float v = 3 + 12 * n * (float) Math.abs(Math.sin(i * 0.9 + t * 3) * Math.sin(i * 0.37 + t * 1.3));
                raya.setColor(v > 7 ? CR : OS);
                float r1 = 66 * dp, r2 = (66 + v) * dp;
                k.drawLine(cx + r1 * (float) Math.cos(g), cy + r1 * (float) Math.sin(g), cx + r2 * (float) Math.cos(g), cy + r2 * (float) Math.sin(g), raya);
            }
            float r = ARO * dp;
            k.drawArc(new RectF(cx - r, cy - r, cx + r, cy + r), 0, 360, false, aro);
            k.drawCircle(cx + r * (float) Math.cos(Math.toRadians(-45)), cy + r * (float) Math.sin(Math.toRadians(-45)), 6.5f * dp, punto);
            postInvalidateOnAnimation();
        }
    }
}
