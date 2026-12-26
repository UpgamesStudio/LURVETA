package com.lurveta.os;

import android.content.Context;
import android.content.SharedPreferences;

/**
 * Para que nadie quede atrapado: si el inicio se cae dos veces en cinco minutos, la siguiente vez abre SeguroActivity, que no depende
 * de nada de lo que pudo fallar. Cuenta también las caídas que Android no alcanza a avisar (código nativo, la app congelada): si la
 * anterior nunca llegó a decir «estoy bien», también se cayó.
 */
final class Arranque {
    private Arranque() {}
    static final long RATO = 5 * 60_000, SANO = 8_000; private static boolean puesto;
    private static SharedPreferences p(Context c) { return c.getSharedPreferences("arranque", Context.MODE_PRIVATE); }

    /** Al crear el inicio. true: ya falló dos veces, mejor el sencillo. */
    static synchronized boolean empieza(Context c) {
        final Context a = c.getApplicationContext(); if (!puesto) { puesto = true; final Thread.UncaughtExceptionHandler antes = Thread.getDefaultUncaughtExceptionHandler(); Thread.setDefaultUncaughtExceptionHandler((h, e) -> { try { anota(a, false); } catch (Throwable ignorada) { /* igual se cae */ } if (antes != null) antes.uncaughtException(h, e); }); }
        if (p(a).getBoolean("empezando", false)) anota(a, true); p(a).edit().putBoolean("empezando", true).commit(); return cuantas(p(a).getString("caidas", ""), System.currentTimeMillis()) >= 2;
    }
    static void bien(Context c) { if (p(c).getBoolean("empezando", false)) p(c).edit().putBoolean("empezando", false).commit(); }
    static void otraVez(Context c) { p(c).edit().clear().commit(); }
    private static void anota(Context c, boolean sigue) { p(c).edit().putString("caidas", mas(p(c).getString("caidas", ""), System.currentTimeMillis())).putBoolean("empezando", sigue).commit(); }

    static String mas(String s, long t) { StringBuilder r = new StringBuilder(); for (String x : s.split(",")) if (!x.isEmpty() && t - Long.parseLong(x) < RATO && t >= Long.parseLong(x)) r.append(x).append(','); return r.append(t).toString(); }
    static int cuantas(String s, long t) { int n = 0; for (String x : s.split(",")) if (!x.isEmpty() && t - Long.parseLong(x) < RATO && t >= Long.parseLong(x)) n++; return n; }
}
