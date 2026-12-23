package com.lurveta.nexa;

import android.content.Context;
import android.util.Log;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.ArrayList;
import java.util.List;

/** Las rutinas guardadas en el teléfono. Qué es una rutina y cómo se entiende está en Rutinas.java (Java puro). */
final class RutinasNexa {
    private RutinasNexa() { }
    private static final String TAG = "ManosNexa";
    private static final Object candado = new Object();

    /** Lee las rutinas del teléfono (la primera vez, las dos de fábrica) y las deja a la mano para entender las órdenes. */
    static List<Rutinas.R> cargar(Context c) {
        synchronized (candado) {
            List<Rutinas.R> l = new ArrayList<>();
            String guardado = Ajustes.rutinas(c);
            if (guardado.isEmpty()) l = Rutinas.deFabrica();
            else try {
                JSONArray a = new JSONArray(guardado);
                for (int i = 0; i < a.length(); i++) {
                    JSONObject o = a.getJSONObject(i);
                    Rutinas.R r = Rutinas.nueva(o.optString("nombre"), o.optString("pasos", "[]"), o.optBoolean("fabrica"));
                    r.vista = o.optBoolean("vista");
                    if (!r.nombre.isEmpty() && Rutinas.prohibido(r.pasos) == null) l.add(r);
                }
            } catch (Exception e) { Log.w(TAG, "rutinas: la lista guardada no se pudo leer, quedan las de fábrica"); l = Rutinas.deFabrica(); }
            Rutinas.cargadas = l;
            return l;
        }
    }

    static void guardar(Context c, List<Rutinas.R> l) {
        synchronized (candado) {
            JSONArray a = new JSONArray();
            try { for (Rutinas.R r : l) a.put(new JSONObject().put("nombre", r.nombre).put("pasos", r.pasos).put("fabrica", r.fabrica).put("vista", r.vista)); } catch (Exception ignorada) { /* claves fijas */ }
            Ajustes.rutinas(c, a.toString());
            Rutinas.cargadas = new ArrayList<>(l);
        }
    }

    /** Vuelve a dejar «buenas noches» y «buenos días» como venían. Las que la persona creó se quedan. */
    static void restaurar(Context c) {
        List<Rutinas.R> l = Rutinas.deFabrica();
        for (Rutinas.R r : cargar(c)) if (!r.fabrica && Rutinas.buscarEn(l, r.nombre) == null) l.add(r);
        guardar(c, l);
    }
}
