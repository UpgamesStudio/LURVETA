package com.lurveta.os;

import android.content.Context;
import android.content.SharedPreferences;

/** Lo que se guarda en el celular: las medidas de cada quien y cómo quiere ver. Nada sale de aquí. */
final class Ajustes {
    private Ajustes() {}
    static SharedPreferences p(Context c) { return c.getSharedPreferences("gafas", Context.MODE_PRIVATE); }

    /** Cada medida que se puede mover en «Ajustar la vista»: clave, nombre, mínimo, máximo, normal y unidad. */
    static final Object[][] MEDIDAS = {
        { "ojos", "Distancia entre tus ojos", 54., 74., 63., "mm" },
        { "calce", "Distancia a la que todo calza", 400., 4000., 1500., "mm" },
        { "sube", "Subir o bajar la cámara", -15., 15., 5., "°" },
        { "giroIzq", "Enderezar la izquierda", -8., 8., 0., "°" },
        { "giroDer", "Enderezar la derecha", -8., 8., 0., "°" },
        { "altoDer", "Emparejar la altura de los dos ojos", -5., 5., 0., "°" },
        { "campo", "Ancho que abarca la cámara", 60., 120., 85., "°" },
        { "panel", "Tamaño de lo que muestra Nexa", 20., 40., 37.5, "°" },
        { "lentes", "Visor: distancia entre lentes", 56., 72., 63., "mm" },
        { "alLente", "Visor: del lente a la pantalla", 30., 60., 42., "mm" },
    };
    static double medida(Context c, String k) { for (Object[] m : MEDIDAS) if (m[0].equals(k)) return Math.max((double) m[2], Math.min((double) m[3], p(c).getFloat("m_" + k, (float) (double) m[4]))); return 0; }
    static void medida(Context c, String k, double v) { p(c).edit().putFloat("m_" + k, (float) v).apply(); }
    static void medidasNormales(Context c) { SharedPreferences.Editor e = p(c).edit(); for (Object[] m : MEDIDAS) e.remove("m_" + m[0]); e.apply(); }

    /** Con tapas se mira por la cámara; sin tapas se ve el mundo directo y solo se dibuja lo de Nexa. Sin tapas es lo seguro: es lo normal. */
    static boolean conTapas(Context c) { return p(c).getBoolean("conTapas", false); }
    static void conTapas(Context c, boolean si) { p(c).edit().putBoolean("conTapas", si).apply(); }
    static boolean limpio(Context c) { return p(c).getBoolean("limpio", false); }
    static void limpio(Context c, boolean si) { p(c).edit().putBoolean("limpio", si).apply(); }

    static Optica optica(Context c, boolean gafas) {
        Optica o = new Optica(); o.gafas = gafas; o.ojos = medida(c, "ojos"); o.calce = medida(c, "calce"); o.panelGrados = medida(c, "panel");
        double s = medida(c, "sube"), d = medida(c, "altoDer"); o.cabeceo[0] = s; o.cabeceo[1] = s + d; o.giro[0] = medida(c, "giroIzq"); o.giro[1] = medida(c, "giroDer");
        o.lentes = medida(c, "lentes"); o.alLente = medida(c, "alLente");
        return o;
    }
}
