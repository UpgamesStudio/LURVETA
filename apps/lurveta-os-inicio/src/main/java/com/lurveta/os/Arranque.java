package com.lurveta.os;

import android.content.Context;
import android.content.SharedPreferences;

/**
 * Para que nadie quede atrapado: si el inicio se cae dos veces en cinco minutos, la siguiente vez abre SeguroActivity, que no depende
 * de nada de lo que pudo fallar. Cuenta también las caídas que Android no alcanza a avisar (código nativo, la app congelada): si la
 * anterior nunca llegó a decir «estoy bien», también se cayó.
 *
 * Una caída no se le entrega a Android: cuando el inicio se cae, Android olvida cuál había elegido la persona y pregunta en cada toque. Se
 * anota, queda en el registro y el proceso se cierra; Android lo vuelve a abrir solo.
 */
final class Arranque {
    private Arranque() {}
    static final long RATO = 5 * 60_000, SANO = 8_000; private static boolean puesto;
    private static SharedPreferences p(Context c) { return c.getSharedPreferences("arranque", Context.MODE_PRIVATE); }

    static synchronized void cuida(Context c) {
        if (puesto) return; puesto = true; final Context a = c.getApplicationContext();
        Thread.setDefaultUncaughtExceptionHandler((h, e) -> { try { android.util.Log.e("LurvetaOS", "inicio: se cayó: " + e, e); anota(a, false); } catch (Throwable ignorada) { /* igual se cierra */ } finally { android.os.Process.killProcess(android.os.Process.myPid()); System.exit(10); } });
    }
    /** Al crear el inicio. true: ya falló dos veces, mejor el sencillo. */
    static synchronized boolean empieza(Context c) {
        final Context a = c.getApplicationContext(); cuida(a);
        if (p(a).getBoolean("empezando", false)) anota(a, true); p(a).edit().putBoolean("empezando", true).commit(); return fallando(a);
    }
    static boolean fallando(Context c) { return cuantas(p(c).getString("caidas", ""), System.currentTimeMillis()) >= 2; }
    static void bien(Context c) { if (p(c).getBoolean("empezando", false)) p(c).edit().putBoolean("empezando", false).commit(); }
    static void otraVez(Context c) { p(c).edit().clear().commit(); }
    private static void anota(Context c, boolean sigue) { p(c).edit().putString("caidas", mas(p(c).getString("caidas", ""), System.currentTimeMillis())).putBoolean("empezando", sigue).commit(); }

    static String mas(String s, long t) { StringBuilder r = new StringBuilder(); for (String x : s.split(",")) if (!x.isEmpty() && t - Long.parseLong(x) < RATO && t >= Long.parseLong(x)) r.append(x).append(','); return r.append(t).toString(); }
    static int cuantas(String s, long t) { int n = 0; for (String x : s.split(",")) if (!x.isEmpty() && t - Long.parseLong(x) < RATO && t >= Long.parseLong(x)) n++; return n; }
}
