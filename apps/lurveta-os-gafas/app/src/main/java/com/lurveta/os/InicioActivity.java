package com.lurveta.os;

import android.Manifest;
import android.app.Activity;
import android.app.ActivityOptions;
import android.app.Presentation;
import android.content.ActivityNotFoundException;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.content.pm.ResolveInfo;
import android.hardware.display.DisplayManager;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;
import android.provider.Settings;
import android.util.Log;
import android.view.Display;
import android.view.HapticFeedbackConstants;
import android.view.Gravity;
import android.view.View;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.view.WindowManager;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.TextView;

import java.text.Collator;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

/** El inicio de Lurveta OS en el celular: abrir las gafas, probar sin ellas, ajustar y entrar a las demás apps. */
public class InicioActivity extends Activity implements DisplayManager.DisplayListener {
    private static final int PERMISO = 7;
    private DisplayManager dm; private final Handler h = new Handler(Looper.getMainLooper()); private LinearLayout gafas, tapas, nexa, avisos, inicio, apps; private String luego; private Presentation pres; private VisorVista enPres; private View mando;

    @Override protected void onCreate(Bundle b) {
        super.onCreate(b); dm = (DisplayManager) getSystemService(DISPLAY_SERVICE); Visor.prepararVoz(this); LinearLayout l = Piel.columna(this);
        l.addView(Piel.titulo(this, "Lurveta OS")); TextView s = Piel.texto(this, "Tus gafas, con Nexa", 16, Piel.TENUE); s.setPadding(0, Piel.dp(this, 2), 0, Piel.dp(this, 20)); l.addView(s);
        l.addView(gafas = Piel.boton(this, "Abrir en las gafas", "", true, v -> { if (externa() == null) decir("Conecta las gafas al celular con su cable y vuelve a tocar."); else pedir("GAFAS"); }));
        l.addView(tapas = Piel.boton(this, "", "", false, v -> { Visor.tapas(this, !Ajustes.conTapas(this)); pintar(); }));
        l.addView(Piel.seccion(this, "Probar sin las gafas"));
        l.addView(Piel.boton(this, "En la mano", "Mira por la cámara de este celular", false, v -> pedir("PLANA")));
        l.addView(Piel.boton(this, "Dentro de un visor", "Dos imágenes, para un visor de cartón o plástico", false, v -> pedir("VISOR")));
        l.addView(Piel.seccion(this, "Preparar"));
        l.addView(Piel.boton(this, "Ajustar la vista", "Tus ojos, las cámaras y el tamaño del panel", false, v -> startActivity(new Intent(this, AjustarActivity.class))));
        l.addView(nexa = Piel.boton(this, "Nexa", "", false, v -> abrirApp(PuenteService.NEXA, "Instala primero la app de Nexa en este celular.")));
        l.addView(avisos = Piel.boton(this, "Avisos en las gafas", "", false, v -> ir(new Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS))));
        l.addView(inicio = Piel.boton(this, "Usar como inicio del celular", "", false, v -> { alias(true); ir(new Intent(Settings.ACTION_HOME_SETTINGS)); }));
        l.addView(Piel.seccion(this, "Apps")); apps = new LinearLayout(this); apps.setOrientation(LinearLayout.VERTICAL); l.addView(apps);
        dm.registerDisplayListener(this, h);
    }
    @Override protected void onResume() { super.onResume(); pintar(); listar(); }
    @Override protected void onDestroy() { dm.unregisterDisplayListener(this); cerrarPresentacion(); super.onDestroy(); }

    // ── Las gafas ──
    /** La pantalla de las gafas: la primera que no sea la del celular ni una privada de otra app. */
    private Display externa() { for (Display d : dm.getDisplays()) if (d.getDisplayId() != Display.DEFAULT_DISPLAY && d.isValid() && (d.getFlags() & Display.FLAG_PRIVATE) == 0) return d; return null; }
    @Override public void onDisplayAdded(int i) { pintar(); }
    @Override public void onDisplayChanged(int i) { pintar(); }
    @Override public void onDisplayRemoved(int i) { if (externa() == null) { cerrarPresentacion(); soltarMando(); } pintar(); }

    private void pintar() {
        Display d = externa(); String que = "Conéctalas con su cable";
        if (d != null) { Display.Mode m = d.getMode(); boolean dos = m.getPhysicalWidth() > m.getPhysicalHeight() * 3; que = dos ? "Conectadas, en 3D" : "Conectadas, sin 3D. Ponlas en 3D para ver con profundidad"; }
        Piel.rotular(gafas, "Abrir en las gafas", que);
        boolean t = Ajustes.conTapas(this); Piel.rotular(tapas, t ? "Con tapas" : "Sin tapas", t ? "Ves todo por las cámaras. Toca para cambiar" : "Ves directo y Nexa aparece encima. Toca para cambiar");
        boolean hay = getPackageManager().getLaunchIntentForPackage(PuenteService.NEXA) != null; Piel.rotular(nexa, "Nexa", Visor.nexa ? "Conectada" : hay ? "Toca para abrirla y conectarla" : "Falta instalarla en este celular");
        String oyen = Settings.Secure.getString(getContentResolver(), "enabled_notification_listeners"); boolean si = oyen != null && oyen.contains(getPackageName() + "/"); Piel.rotular(avisos, "Avisos en las gafas", si ? "Encendidos. Los de bancos nunca se muestran" : "Apagados. Toca para dar el permiso");
        ResolveInfo r = getPackageManager().resolveActivity(new Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_HOME), PackageManager.MATCH_DEFAULT_ONLY); boolean soy = r != null && getPackageName().equals(r.activityInfo.packageName); Piel.rotular(inicio, "Usar como inicio del celular", soy ? "Ya es tu inicio. Toca para cambiarlo" : "Toca y elige Lurveta OS. Puedes volver al tuyo ahí mismo");
    }
    private void pedir(String modo) { luego = modo; if (checkSelfPermission(Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED) abrir(modo); else requestPermissions(new String[] { Manifest.permission.CAMERA }, PERMISO); }
    @Override public void onRequestPermissionsResult(int q, String[] p, int[] r) {
        super.onRequestPermissionsResult(q, p, r); if (q != PERMISO || luego == null) return; boolean si = r.length > 0 && r[0] == PackageManager.PERMISSION_GRANTED;
        if (si || ("GAFAS".equals(luego) && !Ajustes.conTapas(this))) abrir(luego); else decir("Sin el permiso de la cámara no puedo mostrarte lo que hay al frente.");
    }
    private void abrir(String modo) {
        Intent i = new Intent(this, VisorActivity.class).putExtra(VisorActivity.MODO, modo).putExtra(VisorActivity.PRUEBA, getIntent().getBooleanExtra(VisorActivity.PRUEBA, false));
        if (!"GAFAS".equals(modo)) { startActivity(i); return; }
        final Display d = externa(); if (d == null) return; i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_MULTIPLE_TASK);
        try { startActivity(i, ActivityOptions.makeBasic().setLaunchDisplayId(d.getDisplayId()).toBundle()); } catch (RuntimeException e) { Log.w(Visor.TAG, "inicio: esta pantalla no recibe apps: " + e); presentar(d); return; }
        // Hay celulares que solo repiten su pantalla y no dejan abrir apps en la otra: ahí se dibuja como presentación
        h.postDelayed(() -> { VisorActivity a = VisorActivity.abierta; if (a == null || a.getWindowManager().getDefaultDisplay().getDisplayId() == Display.DEFAULT_DISPLAY) { if (a != null) a.finish(); presentar(d); } else ponerMando(); }, 1800);
    }
    private void presentar(Display d) {
        cerrarPresentacion(); if (!d.isValid()) return;
        try {
            pres = new Presentation(this, d); android.view.Window w = pres.getWindow(); WindowManager.LayoutParams p = w.getAttributes(); int modo = VisorActivity.mejorModo(d); p.preferredDisplayModeId = modo; w.setAttributes(p); w.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
            enPres = new VisorVista(this, VisorVista.Modo.GAFAS, getIntent().getBooleanExtra(VisorActivity.PRUEBA, false), 0); pres.setContentView(enPres); pres.show(); enPres.onResume(); Log.i(Visor.TAG, "inicio: gafas como presentación"); ponerMando();
        } catch (WindowManager.InvalidDisplayException e) { cerrarPresentacion(); decir("Las gafas se desconectaron."); }
    }
    private void cerrarPresentacion() { if (enPres != null) enPres.onPause(); enPres = null; if (pres != null) pres.dismiss(); pres = null; }

    // ── El mando: con las gafas puestas, el celular queda negro y sirve de panel táctil ──
    private void ponerMando() {
        if (mando != null) return; getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON); FrameLayout f = new FrameLayout(this); f.setBackgroundColor(0xFF000000); f.setContentDescription("Mando de las gafas. Dos toques para hablarle a Nexa. Mantén el dedo para salir.");
        TextView t = Piel.texto(this, "Gafas abiertas\n\nDos toques: hablarle a Nexa\nMantén el dedo: salir", 17, 0xFF6E6E7C); t.setGravity(Gravity.CENTER); f.addView(t, new FrameLayout.LayoutParams(-1, -1));
        final long[] ult = { 0 }; f.setOnClickListener(v -> { long a = SystemClock.elapsedRealtime(); android.view.accessibility.AccessibilityManager am = (android.view.accessibility.AccessibilityManager) getSystemService(ACCESSIBILITY_SERVICE); if (a - ult[0] < 450 || (am != null && am.isTouchExplorationEnabled())) { ult[0] = 0; v.performHapticFeedback(HapticFeedbackConstants.CONFIRM); if (!PuenteService.aNexa("toque")) decir("Abre Nexa para poder hablarle."); } else ult[0] = a; });
        f.setOnLongClickListener(v -> { salir(); return true; }); mando = f; addContentView(f, new FrameLayout.LayoutParams(-1, -1)); WindowInsetsController c = getWindow().getInsetsController(); if (c != null) { c.hide(WindowInsets.Type.systemBars()); c.setSystemBarsBehavior(WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE); }
    }
    private void soltarMando() { if (mando == null) return; ((android.view.ViewGroup) mando.getParent()).removeView(mando); mando = null; getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON); WindowInsetsController c = getWindow().getInsetsController(); if (c != null) c.show(WindowInsets.Type.systemBars()); }
    private void salir() { VisorActivity a = VisorActivity.abierta; if (a != null) a.finishAndRemoveTask(); cerrarPresentacion(); soltarMando(); pintar(); }
    @Override public void onBackPressed() { if (mando != null) salir(); else { ResolveInfo r = getPackageManager().resolveActivity(new Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_HOME), PackageManager.MATCH_DEFAULT_ONLY); if (r == null || !getPackageName().equals(r.activityInfo.packageName)) super.onBackPressed(); } }

    // ── Lo demás ──
    private void alias(boolean si) { getPackageManager().setComponentEnabledSetting(new ComponentName(this, "com.lurveta.os.Casa"), si ? PackageManager.COMPONENT_ENABLED_STATE_ENABLED : PackageManager.COMPONENT_ENABLED_STATE_DISABLED, PackageManager.DONT_KILL_APP); }
    private void ir(Intent i) { try { startActivity(i); } catch (ActivityNotFoundException e) { decir("Este celular no tiene esa pantalla de ajustes."); } }
    private void abrirApp(String p, String si) { Intent i = getPackageManager().getLaunchIntentForPackage(p); if (i == null) decir(si); else ir(i); }
    private void decir(String s) { android.widget.Toast.makeText(this, s, android.widget.Toast.LENGTH_LONG).show(); }
    private void listar() {
        final PackageManager m = getPackageManager(); final Context c = getApplicationContext();
        new Thread(() -> {
            final List<String[]> l = new ArrayList<>(); for (ResolveInfo r : m.queryIntentActivities(new Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER), 0)) if (!c.getPackageName().equals(r.activityInfo.packageName)) l.add(new String[] { r.loadLabel(m).toString(), r.activityInfo.packageName, r.activityInfo.name });
            Collator k = Collator.getInstance(new Locale("es")); l.sort((a, b) -> k.compare(a[0], b[0]));
            h.post(() -> { if (isDestroyed()) return; apps.removeAllViews(); for (String[] a : l) { TextView t = Piel.texto(this, a[0], 18, Piel.LETRA); t.setGravity(Gravity.CENTER_VERTICAL); t.setMinHeight(Piel.dp(this, 56)); t.setPadding(Piel.dp(this, 4), 0, 0, 0); t.setOnClickListener(v -> ir(new Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER).setClassName(a[1], a[2]).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))); apps.addView(t, new LinearLayout.LayoutParams(-1, -2)); } });
        }, "apps").start();
    }
}
