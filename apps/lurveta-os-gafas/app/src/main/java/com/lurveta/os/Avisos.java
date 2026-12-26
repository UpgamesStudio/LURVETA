package com.lurveta.os;

import android.app.Notification;
import android.content.pm.PackageManager;
import android.os.Bundle;
import android.service.notification.NotificationListenerService;
import android.service.notification.StatusBarNotification;

import java.util.HashMap;
import java.util.Map;

/**
 * Los avisos del celular, en las gafas: quién y qué, seis segundos. No se guardan ni se mandan a ningún lado. Nunca los de bancos.
 * Con el celular bloqueado solo se dice que llegó algo: ni quién, ni qué, ni de qué app. Lo demás espera a que se desbloquee,
 * igual que los mensajes en Nexa.
 */
public class Avisos extends NotificationListenerService {
    private final Map<String, String> vistos = new HashMap<>();
    private final java.util.LinkedHashSet<String> esperan = new java.util.LinkedHashSet<>(); private android.content.BroadcastReceiver cerradura;
    private boolean bloqueado() { android.app.KeyguardManager k = (android.app.KeyguardManager) getSystemService(KEYGUARD_SERVICE); return k == null || k.isKeyguardLocked(); }
    @Override public void onListenerConnected() {
        contar(); if (cerradura != null) return;
        cerradura = new android.content.BroadcastReceiver() { @Override public void onReceive(android.content.Context c, android.content.Intent i) { if (android.content.Intent.ACTION_USER_PRESENT.equals(i.getAction())) alAbrir(20); else { reloj.removeCallbacksAndMessages(null); Visor.con(Hud::sinAvisos); } } };
        android.content.IntentFilter f = new android.content.IntentFilter(android.content.Intent.ACTION_USER_PRESENT); f.addAction(android.content.Intent.ACTION_SCREEN_OFF); registerReceiver(cerradura, f);
    }
    @Override public void onListenerDisconnected() { reloj.removeCallbacksAndMessages(null); if (cerradura != null) try { unregisterReceiver(cerradura); } catch (IllegalArgumentException ignorada) { /* ya no estaba */ } cerradura = null; }
    private final android.os.Handler reloj = new android.os.Handler(android.os.Looper.getMainLooper());
    /** Android avisa que se desbloqueó un instante antes de quitar el bloqueo del todo: se espera a que de verdad no esté, y nunca se muestra antes. */
    private void alAbrir(int veces) { if (!bloqueado()) { android.util.Log.i(Visor.TAG, "avisos: desbloqueado, esperaban " + esperan.size()); losQueEsperaban(); } else if (veces > 0) reloj.postDelayed(() -> alAbrir(veces - 1), 300); }
    /** Con el celular muy ocupado, Android a veces no avisa que se desbloqueó. Mientras algo espere y las gafas estén abiertas, se mira cada tres segundos. */
    private final Runnable vigila = new Runnable() { @Override public void run() { if (esperan.isEmpty() || Visor.vista == null) return; if (bloqueado()) reloj.postDelayed(this, 3000); else alAbrir(20); } };
    /** Al desbloquear: los tres últimos que siguen sin verse. */
    private void losQueEsperaban() {
        java.util.List<String> k = new java.util.ArrayList<>(esperan); esperan.clear(); if (k.isEmpty()) return; k = k.subList(Math.max(0, k.size() - 3), k.size());
        try { StatusBarNotification[] l = getActiveNotifications(k.toArray(new String[0])); if (l != null) for (StatusBarNotification n : l) if (sirve(n)) { Bundle x = n.getNotification().extras; mostrar(n, txt(x, Notification.EXTRA_TITLE), txt(x, Notification.EXTRA_TEXT)); } } catch (RuntimeException e) { android.util.Log.w(Visor.TAG, "avisos: no pude leer los que esperaban"); }
    }
    private void mostrar(StatusBarNotification n, String t, String s) {
        if (bloqueado()) { esperan.add(n.getKey()); reloj.removeCallbacks(vigila); reloj.postDelayed(vigila, 3000); android.util.Log.i(Visor.TAG, "avisos: bloqueado, espera"); Visor.con(h -> h.aviso(CERRADO[0], CERRADO[1])); return; }
        final String a = t.isEmpty() ? app(n.getPackageName()) : t; android.util.Log.i(Visor.TAG, "avisos: se muestra" + (Pruebas.SI ? " «" + a + "»" : "")); Visor.con(h -> h.aviso(a, s));
    }
    static final String[] CERRADO = { "Aviso nuevo", "Desbloquea el celular para verlo" };
    @Override public void onNotificationRemoved(StatusBarNotification n) { vistos.remove(n.getKey()); esperan.remove(n.getKey()); contar(); }
    @Override public void onNotificationPosted(StatusBarNotification n) {
        contar(); if (!sirve(n)) return; Bundle x = n.getNotification().extras; String t = txt(x, Notification.EXTRA_TITLE), s = txt(x, Notification.EXTRA_TEXT); if (t.isEmpty() && s.isEmpty()) return;
        String que = t + "\n" + s; if (que.equals(vistos.put(n.getKey(), que))) return;       // la misma, otra vez
        mostrar(n, t, s);
    }
    private boolean sirve(StatusBarNotification n) {
        Notification q = n.getNotification(); if (n.isOngoing() || (q.flags & Notification.FLAG_GROUP_SUMMARY) != 0 || getPackageName().equals(n.getPackageName()) || Vetadas.paquete(n.getPackageName())) return false;
        Ranking r = new Ranking(); RankingMap m = getCurrentRanking(); return m == null || !m.getRanking(n.getKey(), r) || r.getImportance() >= android.app.NotificationManager.IMPORTANCE_DEFAULT;
    }
    private void contar() { int k = 0; try { StatusBarNotification[] l = getActiveNotifications(); if (l != null) for (StatusBarNotification n : l) if (sirve(n)) k++; } catch (RuntimeException e) { return; } Visor.pendientes = k; }
    private String app(String p) { try { PackageManager m = getPackageManager(); return m.getApplicationLabel(m.getApplicationInfo(p, 0)).toString(); } catch (PackageManager.NameNotFoundException e) { return "Aviso"; } }
    private static String txt(Bundle b, String k) { CharSequence s = b.getCharSequence(k); if (s == null) return ""; String t = s.toString().replaceAll("\\s+", " ").trim(); return t.length() > 120 ? t.substring(0, 119) + "…" : t; }
}
