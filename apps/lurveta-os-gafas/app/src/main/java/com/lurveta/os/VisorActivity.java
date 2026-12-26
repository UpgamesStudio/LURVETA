package com.lurveta.os;

import android.app.Activity;
import android.os.Bundle;
import android.view.Display;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.view.WindowManager;

/** La pantalla que se ve por las gafas (en la pantalla externa) o en este celular, para probar. Un toque: hablarle a Nexa. Atrás: salir, pero solo en el celular. */
public class VisorActivity extends Activity {
    static final String MODO = "modo", PRUEBA = "prueba";
    static volatile VisorActivity abierta;
    private VisorVista v; private boolean externa;

    @SuppressWarnings("deprecation")
    @Override protected void onCreate(Bundle b) {
        super.onCreate(b); abierta = this; Visor.prepararVoz(this);
        VisorVista.Modo m; try { m = VisorVista.Modo.valueOf(String.valueOf(getIntent().getStringExtra(MODO))); } catch (IllegalArgumentException e) { m = VisorVista.Modo.PLANA; }
        Display d = getWindowManager().getDefaultDisplay(); externa = d.getDisplayId() != Display.DEFAULT_DISPLAY; if (m == VisorVista.Modo.GAFAS && !externa) m = VisorVista.Modo.PLANA;
        WindowManager.LayoutParams p = getWindow().getAttributes(); p.layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_ALWAYS;
        // La mejor forma de la pantalla: dos imágenes lado a lado (3840 × 1080) si las gafas están en 3D, y la más rápida
        if (externa) p.preferredDisplayModeId = mejorModo(d);
        getWindow().setAttributes(p); getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        v = new VisorVista(this, m, getIntent().getBooleanExtra(PRUEBA, false), d.getRotation()); v.setContentDescription("Vista de las gafas. Toca para hablarle a Nexa."); setContentView(v);
        v.setOnClickListener(x -> { if (!PuenteService.aNexa("toque")) Visor.con(h -> h.letrero("Abre Nexa para hablarle", 4)); });
        // El «atrás» del celular o de Nexa le llega a la pantalla que tenga el foco: si son las gafas, no puede dejar a la persona sin vista. Se cierran desde el celular
        if (externa && android.os.Build.VERSION.SDK_INT >= 33) getOnBackInvokedDispatcher().registerOnBackInvokedCallback(android.window.OnBackInvokedDispatcher.PRIORITY_DEFAULT, this::atras);
        completa();
    }
    private void atras() { android.util.Log.i("LurvetaOS", "gafas: atrás no las cierra"); }
    @SuppressWarnings("deprecation") @Override public void onBackPressed() { if (externa) atras(); else super.onBackPressed(); }
    static int mejorModo(Display d) {
        Display.Mode mejor = d.getMode(); for (Display.Mode x : d.getSupportedModes()) { boolean a = x.getPhysicalWidth() > x.getPhysicalHeight() * 3, q = mejor.getPhysicalWidth() > mejor.getPhysicalHeight() * 3; if ((a && !q) || (a == q && x.getPhysicalWidth() == mejor.getPhysicalWidth() && x.getPhysicalHeight() == mejor.getPhysicalHeight() && x.getRefreshRate() > mejor.getRefreshRate())) mejor = x; }
        return mejor.getModeId();
    }
    private void completa() { getWindow().setDecorFitsSystemWindows(false); WindowInsetsController c = getWindow().getInsetsController(); if (c != null) { c.hide(WindowInsets.Type.systemBars()); c.setSystemBarsBehavior(WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE); } }
    @Override public void onWindowFocusChanged(boolean si) { super.onWindowFocusChanged(si); if (si) completa(); }
    @Override protected void onResume() { super.onResume(); v.onResume(); }
    @Override protected void onPause() { v.onPause(); super.onPause(); }
    @Override protected void onDestroy() { if (abierta == this) abierta = null; super.onDestroy(); }
}
