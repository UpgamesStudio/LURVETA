package com.lurveta.nexa;

import android.content.Context;
import android.content.SharedPreferences;

import java.util.ArrayList;
import java.util.List;

/** 0.7: a qué hora suena la próxima alarma de cada parte de Nexa, para que la ronda de «Contesto por ti» no atrase a las demás. Android no lo dice. */
final class AlarmasNexa {
    private AlarmasNexa() { }
    private static SharedPreferences p(Context c) { return c.getApplicationContext().getSharedPreferences("nexa_alarmas", Context.MODE_PRIVATE); }
    /** `t`: la hora puesta; 0 o menos si se quitó. */
    static void anota(Context c, String cual, long t) { if (t > 0) p(c).edit().putLong(cual, t).apply(); else p(c).edit().remove(cual).apply(); }
    static List<Long> otras(Context c) { List<Long> l = new ArrayList<>(); for (Object v : p(c).getAll().values()) if (v instanceof Long) l.add((Long) v); return l; }
}
