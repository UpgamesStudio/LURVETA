package com.lurveta.os;

import android.app.Activity;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.content.pm.ResolveInfo;
import android.graphics.Canvas;
import android.graphics.Paint;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.net.Uri;
import android.os.Bundle;
import android.telephony.TelephonyManager;
import android.view.Gravity;
import android.view.View;
import android.widget.ArrayAdapter;
import android.widget.FrameLayout;
import android.widget.ListView;
import android.widget.TextView;

import java.util.List;

/**
 * El inicio sencillo, para cuando el otro falla. Vive en su propio proceso y no usa nada de Lurveta OS a propósito: ni su dibujo, ni
 * Nexa, ni la cámara. Llamar, abrir cualquier app y volver al inicio de siempre.
 */
public class SeguroActivity extends Activity {
    private double k; private FrameLayout f; private Typeface t5, t4; private boolean enApps;
    @Override protected void onCreate(Bundle b) {
        super.onCreate(b); InicioActivity.lleno(this); android.util.DisplayMetrics d = getResources().getDisplayMetrics(); k = d.widthPixels / 390.; t5 = letra("outfit-500.ttf"); t4 = letra("outfit-400.ttf"); principal();
    }
    private Typeface letra(String n) { try { return Typeface.createFromAsset(getAssets(), n); } catch (RuntimeException e) { return Typeface.DEFAULT; } }
    private void principal() {
        enApps = false; android.graphics.Point r = new android.graphics.Point(); getWindowManager().getDefaultDisplay().getRealSize(r); double baja = Math.max(-70, Math.min(60, r.y / k - 857)); f = new FrameLayout(this); f.setBackgroundColor(0xFF09090B); setContentView(f);
        f.addView(new Aro(this), caja(0, 0, 390, 857 + 60)); texto("Algo falló dos veces", 312, 30, 0xFFF4F1EC, true).setContentDescription("Algo falló dos veces"); texto("Este es un inicio sencillo.", 354, 17, 0xFF9A948C, false); texto("Tu celular funciona igual.", 379, 17, 0xFF9A948C, false);
        boton("Llamar", 448, 22, 0xFFF2A65A, 0xFF09090B, v -> ir(new Intent(Intent.ACTION_DIAL))); boton("Todas tus apps", 532, 20, 0xFF151418, 0xFFF4F1EC, v -> apps()); boton("Volver a mi inicio de siempre", 616, 20, 0xFFF4F1EC, 0xFF09090B, v -> devolver(this));
        String n = emergencia(this); TextView e = texto(n.isEmpty() ? "Emergencia" : "Emergencia: " + n, 722 + baja * .5, 16, 0xFFF2A65A, true); toque(e, v -> ir(paraEmergencia(n))); TextView o = texto("Intentar otra vez con Lurveta OS", 756 + baja * .5, 15, 0xFFF4F1EC, false); toque(o, v -> { startActivity(new Intent(this, InicioActivity.class).putExtra(InicioActivity.LIMPIO, true).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TASK)); finish(); });
    }
    /** El número de emergencia de donde está el celular, si Android confirma que ahí lo es; si no, uno que Android sí reconozca. "" si ninguno. */
    static String emergencia(Context c) {
        String p = ""; TelephonyManager m = null; try { m = (TelephonyManager) c.getSystemService(TELEPHONY_SERVICE); if (m != null) { p = m.getNetworkCountryIso(); if (p == null || p.isEmpty()) p = m.getSimCountryIso(); } } catch (RuntimeException ignorada) { /* sin línea */ }
        if (p == null || p.isEmpty()) p = java.util.Locale.getDefault().getCountry(); String de = "112"; for (String[] x : NUMEROS) if ((" " + x[1] + " ").contains(" " + p.toUpperCase(java.util.Locale.ROOT) + " ")) de = x[0];
        for (String n : new String[] { de, "112", "911" }) try { if (m != null && android.os.Build.VERSION.SDK_INT < 29) return de; else if (m != null && m.isEmergencyNumber(n)) return n; } catch (RuntimeException | LinkageError e) { return de; } return "";
    }
    private static final String[][] NUMEROS = { { "123", "CO" }, { "911", "MX AR EC PE VE PY UY CR PA HN SV DO PR US CA GT" }, { "133", "CL" }, { "190", "BR" }, { "110", "BO" }, { "118", "NI" }, { "106", "CU" } };
    /** Con número, queda marcado; sin él, el teclado de emergencia de Android. */
    static Intent paraEmergencia(String n) { return n.isEmpty() ? new Intent("com.android.phone.EmergencyDialer.DIAL") : new Intent(Intent.ACTION_DIAL, Uri.parse("tel:" + n)); }
    static final String CASA = "com.lurveta.os.Casa";
    /** Deja de ser el inicio y abre el de siempre. Lo usan también el inicio normal y Nexa. */
    static void devolver(Activity a) {
        quitar(a);
        a.startActivity(new Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_HOME).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)); a.finishAndRemoveTask();
    }
    static void quitar(Context c) { c.getPackageManager().setComponentEnabledSetting(new ComponentName(c, CASA), PackageManager.COMPONENT_ENABLED_STATE_DISABLED, PackageManager.DONT_KILL_APP); android.util.Log.i("LurvetaOS", "inicio: vuelve el de siempre"); }
    private FrameLayout.LayoutParams caja(double x, double y, double w, double h) { FrameLayout.LayoutParams p = new FrameLayout.LayoutParams((int) (w * k), (int) (h * k)); p.leftMargin = (int) (x * k); p.topMargin = (int) (y * k); return p; }
    private TextView texto(String s, double y, double z, int c, boolean fuerte) { TextView t = new TextView(this); t.setText(s); t.setTextColor(c); t.setTextSize(0, (float) (z * k)); t.setTypeface(fuerte ? t5 : t4); t.setGravity(Gravity.CENTER); t.setIncludeFontPadding(false); f.addView(t, caja(0, y - 6, 390, z * 1.2 + 12)); return t; }
    private void toque(TextView t, View.OnClickListener o) { t.setOnClickListener(o); t.setFocusable(true); }
    private void boton(String s, double y, double z, int fondo, int c, View.OnClickListener o) { android.widget.Button b = new android.widget.Button(this); b.setText(s); b.setAllCaps(false); b.setTextColor(c); b.setTextSize(0, (float) (z * k)); b.setTypeface(t5); b.setStateListAnimator(null); GradientDrawable g = new GradientDrawable(); g.setColor(fondo); g.setCornerRadius((float) (36 * k)); b.setBackground(g); b.setOnClickListener(o); f.addView(b, caja(24, y, 342, 72)); }
    private void ir(Intent i) { try { startActivity(i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)); } catch (RuntimeException e) { android.widget.Toast.makeText(this, "No pude abrirla", android.widget.Toast.LENGTH_LONG).show(); } }
    private void apps() {
        enApps = true; PackageManager m = getPackageManager(); List<ResolveInfo> l = m.queryIntentActivities(new Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER), 0); l.sort(new ResolveInfo.DisplayNameComparator(m)); String[] n = new String[l.size()]; for (int i = 0; i < n.length; i++) n[i] = l.get(i).loadLabel(m).toString();
        ListView v = new ListView(this); v.setBackgroundColor(0xFF09090B); v.setPadding(0, (int) (50 * k), 0, (int) (40 * k)); v.setClipToPadding(false); v.setDivider(null); v.setAdapter(new ArrayAdapter<String>(this, android.R.layout.simple_list_item_1, n) { @Override public View getView(int i, View c, android.view.ViewGroup p) { TextView t = (TextView) super.getView(i, c, p); t.setTextColor(0xFFF4F1EC); t.setTypeface(t5); t.setTextSize(0, (float) (21 * k)); t.setPadding((int) (24 * k), 0, (int) (24 * k), 0); t.setMinHeight((int) (62 * k)); return t; } });
        v.setOnItemClickListener((a, w, i, id) -> ir(new Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER).setClassName(l.get(i).activityInfo.packageName, l.get(i).activityInfo.name))); setContentView(v);
    }
    @Override public void onBackPressed() { if (enApps) principal(); }
    @Override protected void onNewIntent(Intent n) { super.onNewIntent(n); principal(); }
    /** El aro con el punto caído. */
    private final class Aro extends View {
        private final Paint p = new Paint(Paint.ANTI_ALIAS_FLAG); Aro(Context c) { super(c); setImportantForAccessibility(IMPORTANT_FOR_ACCESSIBILITY_NO); }
        @Override protected void onDraw(Canvas c) { c.scale((float) k, (float) k); p.setStyle(Paint.Style.STROKE); p.setStrokeWidth(12); p.setStrokeCap(Paint.Cap.ROUND); p.setColor(0xFFF4F1EC); c.drawArc(133, 143, 257, 267, 106, 328, false, p); p.setStyle(Paint.Style.FILL); p.setColor(0xFFF2A65A); c.drawCircle(195, 285, 10, p); }
    }
}
