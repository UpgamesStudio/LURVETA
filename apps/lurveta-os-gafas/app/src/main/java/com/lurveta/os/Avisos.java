package com.lurveta.os;

import android.app.Notification;
import android.content.pm.PackageManager;
import android.os.Bundle;
import android.service.notification.NotificationListenerService;
import android.service.notification.StatusBarNotification;

import java.util.HashMap;
import java.util.Map;

/** Los avisos del celular, en las gafas: quién y qué, seis segundos. No se guardan ni se mandan a ningún lado. Nunca los de bancos. */
public class Avisos extends NotificationListenerService {
    private final Map<String, String> vistos = new HashMap<>();
    @Override public void onListenerConnected() { contar(); }
    @Override public void onNotificationRemoved(StatusBarNotification n) { vistos.remove(n.getKey()); contar(); }
    @Override public void onNotificationPosted(StatusBarNotification n) {
        contar(); if (!sirve(n)) return; Bundle x = n.getNotification().extras; String t = txt(x, Notification.EXTRA_TITLE), s = txt(x, Notification.EXTRA_TEXT); if (t.isEmpty() && s.isEmpty()) return;
        String que = t + "\n" + s; if (que.equals(vistos.put(n.getKey(), que))) return;       // la misma, otra vez
        final String a = t.isEmpty() ? app(n.getPackageName()) : t; Visor.con(h -> h.aviso(a, s));
    }
    private boolean sirve(StatusBarNotification n) {
        Notification q = n.getNotification(); if (n.isOngoing() || (q.flags & Notification.FLAG_GROUP_SUMMARY) != 0 || getPackageName().equals(n.getPackageName()) || Vetadas.paquete(n.getPackageName())) return false;
        Ranking r = new Ranking(); RankingMap m = getCurrentRanking(); return m == null || !m.getRanking(n.getKey(), r) || r.getImportance() >= android.app.NotificationManager.IMPORTANCE_DEFAULT;
    }
    private void contar() { int k = 0; try { StatusBarNotification[] l = getActiveNotifications(); if (l != null) for (StatusBarNotification n : l) if (sirve(n)) k++; } catch (RuntimeException e) { return; } Visor.pendientes = k; }
    private String app(String p) { try { PackageManager m = getPackageManager(); return m.getApplicationLabel(m.getApplicationInfo(p, 0)).toString(); } catch (PackageManager.NameNotFoundException e) { return "Aviso"; } }
    private static String txt(Bundle b, String k) { CharSequence s = b.getCharSequence(k); if (s == null) return ""; String t = s.toString().replaceAll("\\s+", " ").trim(); return t.length() > 120 ? t.substring(0, 119) + "…" : t; }
}
