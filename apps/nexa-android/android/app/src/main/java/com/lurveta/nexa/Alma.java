package com.lurveta.nexa;

import android.content.Context;
import android.content.SharedPreferences;

import java.io.InputStream;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Random;

/**
 * El alma de Nexa (punto 32 de la 0.6): las 272 frases cotidianas que el dueño aprobó, en el tono «más tierna».
 *
 * Solo cambia lo que dice, después de hacer la orden: no decide, no cambia ni retrasa ninguna acción. Se aplica solo
 * cuando el resultado salió bien y su texto es exactamente uno de los conocidos (así nunca se pierde una advertencia ni
 * se afirma algo que no se comprobó); en cualquier otro caso sale la frase normal. Las frases salen del teléfono, sin
 * internet ni servidor, y no se repiten: recuerda cuáles dijo en cada situación y no vuelve a una hasta agotar las demás.
 * «Más seria» la apaga y «más tierna» la vuelve a encender.
 */
final class Alma {
    private Alma() { }

    /** Solo las pruebas: -1 = no hay pruebas (lo normal), 0 = las pruebas la apagan, 1 = las pruebas la quieren encendida. */
    static volatile int enPrueba = -1;
    private static final String PREF = "nexa_alma", TONO = "tono";
    private static Map<String, List<String>> frases;
    private static final Random azar = new Random();

    // ── Las frases, desde el archivo aprobado (assets/alma-frases.txt) ─────────────────────────────────
    static synchronized Map<String, List<String>> frases(Context c) {
        if (frases != null) return frases;
        try (InputStream in = c.getAssets().open("alma-frases.txt")) { frases = AlmaFrases.leer(in); }
        catch (Exception e) { frases = new HashMap<>(); }
        return frases;
    }

    // ── El tono ─────────────────────────────────────────────────────────────────────
    static boolean tierna(Context c) {
        if (enPrueba == 0) return false;
        return !"seria".equals(c.getSharedPreferences(PREF, Context.MODE_PRIVATE).getString(TONO, "tierna"));
    }

    static void tono(Context c, boolean tierna) {
        c.getSharedPreferences(PREF, Context.MODE_PRIVATE).edit().putString(TONO, tierna ? "tierna" : "seria").apply();
    }

    /** La frase con alma para ese resultado, o null para decir el texto normal. */
    static String para(Context c, String tipo, String texto) {
        try {
            if (!tierna(c)) return null;
            Map<String, String> d = AlmaFrases.situacion(tipo, texto);
            return d == null ? null : decir(c, d);
        } catch (Exception e) { return null; }
    }

    /** Una frase de la situación (la de `d.get("_")`), sin repetir, o null si no hay ninguna que sirva. */
    static String decir(Context c, Map<String, String> d) {
        String tag = d.get("_");
        List<String> l = frases(c).get(tag);
        if (l == null || l.isEmpty()) return null;
        int h = java.util.Calendar.getInstance().get(java.util.Calendar.HOUR_OF_DAY);
        boolean deNoche = h >= 19 || h < 6;
        SharedPreferences p = c.getSharedPreferences(PREF, Context.MODE_PRIVATE);
        List<Integer> dichas = new ArrayList<>();
        for (String x : p.getString("dichas_" + tag, "").split(",")) { try { if (!x.isEmpty()) dichas.add(Integer.parseInt(x)); } catch (NumberFormatException ignorada) { /* nada */ } }
        String sale = null;
        int i = -1;
        for (int intento = 0; intento < l.size() + 1 && sale == null; intento++) {
            i = AlmaFrases.escoger(l.size(), dichas, azar);
            sale = AlmaFrases.llenar(l.get(i), d, deNoche);
            if (sale == null) dichas.add(i);       // no sirve ahora: cuenta como dicha para no volver a probarla en esta vuelta
        }
        if (sale == null) return null;
        dichas.add(i);
        StringBuilder sb = new StringBuilder();
        for (int x : dichas) { if (sb.length() > 0) sb.append(','); sb.append(x); }
        p.edit().putString("dichas_" + tag, sb.toString()).apply();
        Registro.i("ManosNexa", "alma: " + tag + " #" + (i + 1));
        return sale;
    }
}
