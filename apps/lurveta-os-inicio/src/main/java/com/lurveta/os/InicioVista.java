package com.lurveta.os;

import android.content.Context;
import android.graphics.Canvas;
import android.graphics.Rect;
import android.os.Bundle;
import android.os.SystemClock;
import android.view.HapticFeedbackConstants;
import android.view.MotionEvent;
import android.view.View;
import android.view.accessibility.AccessibilityEvent;
import android.view.accessibility.AccessibilityManager;
import android.view.accessibility.AccessibilityNodeInfo;
import android.view.accessibility.AccessibilityNodeInfo.AccessibilityAction;
import android.view.accessibility.AccessibilityNodeProvider;

import java.util.ArrayList;
import java.util.List;

/** Pone el Inicio en la pantalla: lo pinta, le pasa el dedo y se lo cuenta a TalkBack. Quieto no gasta: solo pinta cuando algo cambia. */
final class InicioVista extends View {
    final Inicio i; private final LapizInicio lz; private double k = 1, ox; private long antes; private final Runnable sostiene = this::sostiene; private final List<String> ids = new ArrayList<>(); private int foco = -1, encima = -1; private String firma = "";
    InicioVista(Context c, Inicio i) { super(c); this.i = i; lz = new LapizInicio(c); setFocusable(true); setImportantForAccessibility(IMPORTANT_FOR_ACCESSIBILITY_YES); }

    void pinta() { i.sucio(); invalidate(); }
    double escala() { return k; } double corrida() { return ox; }
    /** Bordes de Android (barra de arriba y de abajo), en píxeles. */
    void bordes(int arriba, int abajo) { arr = arriba; aba = abajo; if (getWidth() == 0) return; i.bordeAlto = arr / k; i.bordeBajo = aba / k; pinta(); }
    private int arr = -1, aba;
    @Override protected void onSizeChanged(int w, int h, int a, int b) { k = Math.min(w / Inicio.W, Math.max(h, getRootView().getHeight()) / 640.);       // el teclado achica el alto, no la letra
         ox = (w - Inicio.W * k) / 2; i.H = h / k; if (arr >= 0) bordes(arr, aba); pinta(); }
    @Override protected void onDraw(Canvas c) {
        long a = SystemClock.uptimeMillis(); i.tick(Math.min(.05, antes == 0 ? .016 : (a - antes) / 1000.)); c.drawColor(Inicio.FONDO); c.save(); c.translate((float) ox, 0); c.scale((float) k, (float) k); lz.en(c); i.dibuja(lz); c.restore();
        if (i.vivo()) { antes = a; postInvalidateOnAnimation(); } else antes = 0; cuenta();
    }

    @Override public boolean onTouchEvent(MotionEvent e) {
        double x = (e.getX() - ox) / k, y = e.getY() / k, s = e.getEventTime() / 1000.;
        switch (e.getActionMasked()) {
            case MotionEvent.ACTION_DOWN: i.baja(x, y, s); postDelayed(sostiene, 480); break;
            case MotionEvent.ACTION_MOVE: i.corre(x, y, s); break;
            case MotionEvent.ACTION_UP: removeCallbacks(sostiene); i.sube(x, y, s); break;
            case MotionEvent.ACTION_CANCEL: removeCallbacks(sostiene); i.suelta(); break;
            default: return true;
        }
        invalidate(); return true;
    }
    private void sostiene() { if (i.mantiene()) { performHapticFeedback(HapticFeedbackConstants.LONG_PRESS); invalidate(); } }

    // ── TalkBack: cada cosa que se puede tocar u oír es un nodo, sacado de la misma lista que el dibujo ──
    private final AccessibilityManager am = (AccessibilityManager) getContext().getSystemService(Context.ACCESSIBILITY_SERVICE);
    private int num(String id) { int n = ids.indexOf(id); if (n < 0) { ids.add(id); n = ids.size() - 1; } return n; }
    private Inicio.Zona zona(int n) { if (n < 0 || n >= ids.size()) return null; String id = ids.get(n); for (Inicio.Zona z : i.zonas) if (z.id.equals(id)) return z; return null; }
    private void cuenta() { if (am == null || !am.isEnabled()) return; StringBuilder s = new StringBuilder(); for (Inicio.Zona z : i.zonas) s.append(z.id).append('|').append(z.nombre).append('|').append(z.valor).append((int) z.y / 8).append('\n'); if (s.toString().equals(firma)) return; firma = s.toString(); AccessibilityEvent e = AccessibilityEvent.obtain(AccessibilityEvent.TYPE_WINDOW_CONTENT_CHANGED); e.setContentChangeTypes(AccessibilityEvent.CONTENT_CHANGE_TYPE_SUBTREE); manda(e, this, -1); if (foco >= 0 && zona(foco) == null) foco = -1; }
    private void manda(AccessibilityEvent e, View v, int n) { if (!am.isEnabled() || getParent() == null) return; e.setPackageName(getContext().getPackageName()); if (n >= 0) { e.setSource(v, n); Inicio.Zona z = zona(n); if (z != null) e.getText().add(z.nombre); } else e.setSource(v); getParent().requestSendAccessibilityEvent(this, e); }
    private void manda(int tipo, int n) { manda(AccessibilityEvent.obtain(tipo), this, n); }
    @Override protected boolean dispatchHoverEvent(MotionEvent e) {
        if (am == null || !am.isTouchExplorationEnabled()) return super.dispatchHoverEvent(e); int n = -1; if (e.getActionMasked() != MotionEvent.ACTION_HOVER_EXIT) { double x = (e.getX() - ox) / k, y = e.getY() / k; Inicio.Zona m = null; for (Inicio.Zona z : i.zonas) if (x >= z.x && x < z.x + z.w && y >= z.y && y < z.y + z.h && (m == null || m.dial || !z.dial)) m = z; if (m != null) n = num(m.id); }
        if (n != encima) { int v = encima; encima = n; if (n >= 0) manda(AccessibilityEvent.TYPE_VIEW_HOVER_ENTER, n); if (v >= 0) manda(AccessibilityEvent.TYPE_VIEW_HOVER_EXIT, v); } return n >= 0 || super.dispatchHoverEvent(e);
    }
    @Override public AccessibilityNodeProvider getAccessibilityNodeProvider() { return nodos; }
    private final AccessibilityNodeProvider nodos = new AccessibilityNodeProvider() {
        @Override public AccessibilityNodeInfo createAccessibilityNodeInfo(int n) {
            if (n == HOST_VIEW_ID) { AccessibilityNodeInfo a = AccessibilityNodeInfo.obtain(InicioVista.this); onInitializeAccessibilityNodeInfo(a); a.setClassName("android.view.ViewGroup"); for (Inicio.Zona z : i.zonas) if (z.w > 0) a.addChild(InicioVista.this, num(z.id)); if (lista()) { a.setScrollable(true); a.addAction(AccessibilityAction.ACTION_SCROLL_FORWARD); a.addAction(AccessibilityAction.ACTION_SCROLL_BACKWARD); } return a; }
            Inicio.Zona z = zona(n); if (z == null) return null; AccessibilityNodeInfo a = AccessibilityNodeInfo.obtain(InicioVista.this, n); a.setParent(InicioVista.this); a.setPackageName(getContext().getPackageName()); a.setClassName(z.dial ? "android.widget.SeekBar" : z.boton ? "android.widget.Button" : "android.widget.TextView"); a.setContentDescription(z.nombre); if (android.os.Build.VERSION.SDK_INT >= 28) a.setHeading(z.titulo); a.setEnabled(true); a.setVisibleToUser(true); if (z.dial) { if (android.os.Build.VERSION.SDK_INT >= 30) a.setStateDescription(z.valor); else a.setContentDescription(z.nombre + ": " + z.valor); }
            int[] l = new int[2]; getLocationOnScreen(l); Rect r = new Rect((int) (ox + z.x * k), (int) (z.y * k), (int) (ox + (z.x + z.w) * k), (int) ((z.y + z.h) * k)); a.setBoundsInParent(r); r.offset(l[0], l[1]); a.setBoundsInScreen(r);
            if (z.toca != null) { a.setClickable(true); a.addAction(AccessibilityAction.ACTION_CLICK); } if (z.manten != null) { a.setLongClickable(true); a.addAction(new AccessibilityAction(AccessibilityNodeInfo.ACTION_LONG_CLICK, "Más opciones")); } if (z.dial) { a.setScrollable(true); a.addAction(AccessibilityAction.ACTION_SCROLL_FORWARD); a.addAction(AccessibilityAction.ACTION_SCROLL_BACKWARD); }
            a.setAccessibilityFocused(foco == n); a.addAction(foco == n ? AccessibilityAction.ACTION_CLEAR_ACCESSIBILITY_FOCUS : AccessibilityAction.ACTION_ACCESSIBILITY_FOCUS); return a;
        }
        @Override public boolean performAction(int n, int q, Bundle b) {
            boolean mas = q == AccessibilityNodeInfo.ACTION_SCROLL_FORWARD, menos = q == AccessibilityNodeInfo.ACTION_SCROLL_BACKWARD; if (n == HOST_VIEW_ID) { if (lista() && (mas || menos)) { boolean s = i.pagina(mas ? 1 : -1); invalidate(); return s; } return performAccessibilityAction(q, b); }
            Inicio.Zona z = zona(n); if (z == null) return false;
            if (q == AccessibilityNodeInfo.ACTION_ACCESSIBILITY_FOCUS) { if (foco == n) return false; int v = foco; foco = n; if (v >= 0) manda(AccessibilityEvent.TYPE_VIEW_ACCESSIBILITY_FOCUS_CLEARED, v); manda(AccessibilityEvent.TYPE_VIEW_ACCESSIBILITY_FOCUSED, n); invalidate(); return true; }
            if (q == AccessibilityNodeInfo.ACTION_CLEAR_ACCESSIBILITY_FOCUS) { if (foco != n) return false; foco = -1; manda(AccessibilityEvent.TYPE_VIEW_ACCESSIBILITY_FOCUS_CLEARED, n); return true; }
            if (q == AccessibilityNodeInfo.ACTION_CLICK && z.toca != null) { z.toca.run(); manda(AccessibilityEvent.TYPE_VIEW_CLICKED, n); pinta(); return true; } if (q == AccessibilityNodeInfo.ACTION_LONG_CLICK && z.manten != null) { z.manten.run(); pinta(); return true; }
            if (z.dial && (mas || menos)) { i.elegir(i.elegida() + (mas ? 1 : -1)); pinta(); AccessibilityEvent e = AccessibilityEvent.obtain(AccessibilityEvent.TYPE_WINDOW_CONTENT_CHANGED); e.setContentChangeTypes(android.os.Build.VERSION.SDK_INT >= 30 ? AccessibilityEvent.CONTENT_CHANGE_TYPE_STATE_DESCRIPTION : AccessibilityEvent.CONTENT_CHANGE_TYPE_CONTENT_DESCRIPTION); post(() -> manda(e, InicioVista.this, n)); return true; }
            return false;
        }
    };
    private boolean lista() { return i.hayLista(); }
}
