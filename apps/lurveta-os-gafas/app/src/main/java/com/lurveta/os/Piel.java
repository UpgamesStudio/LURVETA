package com.lurveta.os;

import android.app.Activity;
import android.content.Context;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.graphics.drawable.RippleDrawable;
import android.content.res.ColorStateList;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.view.WindowInsets;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;

/** Los colores de Órbita y las piezas de las pantallas del celular. Letra grande, botones altos y todo con nombre para TalkBack. */
final class Piel {
    private Piel() {}
    static final int FONDO = 0xFF09090B, CAJA = 0xFF151418, LETRA = 0xFFF4F1EC, TENUE = 0xFF9A948C, ACENTO = 0xFFF2A65A;
    private static Typeface letra;
    static Typeface letra(Context c) { if (letra == null) letra = Typeface.createFromAsset(c.getAssets(), "outfit-500.ttf"); return letra; }
    static int dp(Context c, double d) { return (int) Math.round(d * c.getResources().getDisplayMetrics().density); }

    /** Una columna que se desliza y no se mete debajo de las barras. */
    static LinearLayout columna(Activity a) {
        ScrollView s = new ScrollView(a); s.setBackgroundColor(FONDO); s.setFillViewport(true); s.setClipToPadding(false); LinearLayout l = new LinearLayout(a); l.setOrientation(LinearLayout.VERTICAL); int m = dp(a, 20); l.setPadding(m, m, m, m); s.addView(l);
        s.setOnApplyWindowInsetsListener((v, w) -> { android.graphics.Insets i = w.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout()); v.setPadding(i.left, i.top, i.right, i.bottom); return w; });
        a.setContentView(s); return l;
    }
    static TextView texto(Context c, String s, double sp, int color) { TextView t = new TextView(c); t.setText(s); t.setTextSize((float) sp); t.setTextColor(color); t.setTypeface(letra(c)); t.setLineSpacing(0, 1.12f); return t; }
    static TextView titulo(Context c, String s) { TextView t = texto(c, s, 28, LETRA); t.setAccessibilityHeading(true); return t; }
    static TextView seccion(Context c, String s) { TextView t = texto(c, s, 15, TENUE); t.setAccessibilityHeading(true); t.setPadding(0, dp(c, 26), 0, dp(c, 8)); return t; }

    /** Un botón alto: nombre grande y, debajo, para qué sirve. */
    static LinearLayout boton(Context c, String nombre, String detalle, boolean fuerte, View.OnClickListener f) {
        LinearLayout l = new LinearLayout(c); l.setOrientation(LinearLayout.VERTICAL); l.setGravity(Gravity.CENTER_VERTICAL); l.setMinimumHeight(dp(c, 68)); l.setPadding(dp(c, 18), dp(c, 14), dp(c, 18), dp(c, 14));
        GradientDrawable g = new GradientDrawable(); g.setCornerRadius(dp(c, 28)); g.setColor(fuerte ? LETRA : CAJA); l.setBackground(new RippleDrawable(ColorStateList.valueOf(0x33FFFFFF), g, null));
        l.addView(texto(c, nombre, 18, fuerte ? FONDO : LETRA)); TextView d = texto(c, detalle, 14, fuerte ? 0xFF55514C : TENUE); d.setPadding(0, dp(c, 3), 0, 0); if (detalle.isEmpty()) d.setVisibility(View.GONE); l.addView(d);
        l.setClickable(true); l.setFocusable(true); l.setOnClickListener(f); l.setAccessibilityDelegate(new View.AccessibilityDelegate() { @Override public void onInitializeAccessibilityNodeInfo(View v, android.view.accessibility.AccessibilityNodeInfo i) { super.onInitializeAccessibilityNodeInfo(v, i); i.setClassName("android.widget.Button"); } });
        LinearLayout.LayoutParams p = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT); p.bottomMargin = dp(c, 10); l.setLayoutParams(p); return l;
    }
    static void rotular(LinearLayout b, String nombre, String detalle) { ((TextView) b.getChildAt(0)).setText(nombre); TextView d = (TextView) b.getChildAt(1); d.setText(detalle); d.setVisibility(detalle.isEmpty() ? View.GONE : View.VISIBLE); }
}
