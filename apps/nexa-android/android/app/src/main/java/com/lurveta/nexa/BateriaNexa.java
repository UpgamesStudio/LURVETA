package com.lurveta.nexa;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.SharedPreferences;
import android.os.BatteryManager;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.ArrayList;
import java.util.List;

/**
 * 0.6.7: «avísame cuando la batería llegue a 30 %». Los avisos se guardan en el teléfono (no van al servidor) y los
 * mira el aviso de batería del propio Android, que llega solo cuando cambia el nivel: no se gasta batería mirando. Las
 * manos de Nexa lo escuchan mientras están encendidas, y al volver (tras reiniciar o si el sistema cerró la app) lo
 * primero que reciben es el nivel de ese momento, así que un aviso que se pasó mientras tanto suena igual.
 */
final class BateriaNexa {
    private BateriaNexa() {}
    private static final String TAG = "ManosNexa";
    private static final Object candado = new Object();

    static final class Aviso { String id = "", sentido = "", pasos = "", texto = ""; int nivel; }

    private static SharedPreferences prefs(Context c) { return c.getSharedPreferences("nexa_bateria", Context.MODE_PRIVATE); }

    static List<Aviso> leer(Context c) {
        List<Aviso> l = new ArrayList<>();
        try {
            JSONArray a = new JSONArray(prefs(c).getString("avisos", "[]"));
            for (int i = 0; i < a.length(); i++) {
                JSONObject o = a.getJSONObject(i);
                Aviso x = new Aviso();
                x.id = o.optString("id"); x.sentido = o.optString("sentido"); x.pasos = o.optString("pasos"); x.texto = o.optString("texto"); x.nivel = o.optInt("nivel");
                if (!x.id.isEmpty()) l.add(x);
            }
        } catch (Exception e) { Registro.w(TAG, "bateria: la lista guardada no se pudo leer"); }
        return l;
    }

    private static void guardar(Context c, List<Aviso> l) {
        JSONArray a = new JSONArray();
        try {
            for (Aviso x : l) a.put(new JSONObject().put("id", x.id).put("sentido", x.sentido).put("pasos", x.pasos).put("texto", x.texto).put("nivel", x.nivel));
        } catch (Exception ignorada) { /* claves fijas */ }
        prefs(c).edit().putString("avisos", a.toString()).apply();
    }

    static Aviso agregar(Context c, int nivel, String sentido, String pasos, String texto) {
        synchronized (candado) {
            List<Aviso> l = leer(c);
            Aviso x = new Aviso();
            x.id = "b" + System.currentTimeMillis(); x.nivel = nivel; x.sentido = sentido; x.pasos = pasos == null ? "" : pasos; x.texto = texto;
            l.add(x);
            guardar(c, l);
            Registro.i(TAG, "bateria: aviso guardado (" + sentido + " a " + nivel + " %, " + l.size() + " en total)");
            return x;
        }
    }

    static void quitar(Context c, String id) {
        synchronized (candado) {
            List<Aviso> l = leer(c), q = new ArrayList<>();
            for (Aviso x : l) if (!x.id.equals(id)) q.add(x);
            guardar(c, q);
        }
    }

    /** Los que ya tocan con este nivel: se quitan de la lista y se devuelven, para que suene cada uno una sola vez. */
    static List<Aviso> tocan(Context c, int pct) {
        synchronized (candado) {
            List<Aviso> l = leer(c), quedan = new ArrayList<>(), suenan = new ArrayList<>();
            for (Aviso x : l) (Programadas.suenaBateria(x.sentido, x.nivel, pct) ? suenan : quedan).add(x);
            if (!suenan.isEmpty()) guardar(c, quedan);
            return suenan;
        }
    }

    /** {nivel en %, 1 si está cargando o conectado}; {-1, 0} si no se puede leer. */
    static int[] ahora(Context c) { return leerIntent(c.registerReceiver(null, new IntentFilter(Intent.ACTION_BATTERY_CHANGED))); }

    static int[] leerIntent(Intent i) {
        if (i == null) return new int[] { -1, 0 };
        int nivel = i.getIntExtra(BatteryManager.EXTRA_LEVEL, -1), escala = i.getIntExtra(BatteryManager.EXTRA_SCALE, 100);
        int estado = i.getIntExtra(BatteryManager.EXTRA_STATUS, -1), enchufe = i.getIntExtra(BatteryManager.EXTRA_PLUGGED, 0);
        int pct = nivel < 0 || escala <= 0 ? -1 : Math.round(nivel * 100f / escala);
        boolean carga = enchufe != 0 || estado == BatteryManager.BATTERY_STATUS_CHARGING || estado == BatteryManager.BATTERY_STATUS_FULL;
        return new int[] { pct, carga ? 1 : 0 };
    }

    /** El vigía: lo registran las manos de Nexa; Android lo llama solo cuando cambia algo de la batería. */
    static final class Vigia extends BroadcastReceiver {
        private int ultimo = -2;
        @Override public void onReceive(Context c, Intent i) {
            int[] b = leerIntent(i);
            if (b[0] < 0 || b[0] == ultimo) return;
            ultimo = b[0];
            ManosNexa m = ManosNexa.viva;
            if (m == null) return;
            List<Aviso> l = tocan(c, b[0]);
            for (Aviso x : l) m.bateriaSuena(x, b[0], b[1] == 1);
        }
    }
}
