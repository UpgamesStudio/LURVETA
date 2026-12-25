package com.lurveta.nexa;

import java.util.List;

/**
 * 0.6.9 · Cuál de las voces en español del teléfono usa Nexa. Antes tomaba la que el motor diera para el idioma, que suele
 * ser la más básica. Ahora escoge sola, sin mandar a nadie a ajustes: español de América (primero el del país del teléfono),
 * instalada en el teléfono (para que hable igual sin internet) y de la mejor calidad que haya. Regla pura, sin Android.
 */
final class VozElegida {
    private VozElegida() { }

    /** Lo que importa de una voz del motor (android.speech.tts.Voice). */
    static final class Una {
        final String nombre, idioma, pais; final int calidad; final boolean red, falta;
        Una(String nombre, String idioma, String pais, int calidad, boolean red, boolean falta) { this.nombre = nombre; this.idioma = idioma; this.pais = pais == null ? "" : pais; this.calidad = calidad; this.red = red; this.falta = falta; }
    }

    // Más cerca del habla de Colombia primero. España, al final: se entiende, pero suena lejana.
    private static final String PAISES = "CO,MX,US,419,PE,VE,EC,CL,AR,CR,PA,GT,DO,PR,UY,BO,PY,HN,SV,NI,CU,ES";

    /** El nombre de la voz a usar, o null para dejar la que trae el motor. `pais`: el del teléfono. */
    static String mejor(List<Una> voces, String pais) {
        Una mejor = null; int pm = Integer.MIN_VALUE;
        for (Una v : voces) {
            if (v == null || !"es".equals(v.idioma) && !"spa".equals(v.idioma) || v.falta || v.red) continue;
            int p = puntos(v, pais);
            if (p > pm) { pm = p; mejor = v; }
        }
        return mejor == null ? null : mejor.nombre;
    }

    static int puntos(Una v, String pais) {
        String[] orden = PAISES.split(",");
        int lugar = orden.length;
        for (int i = 0; i < orden.length; i++) if (orden[i].equalsIgnoreCase(v.pais)) { lugar = i; break; }
        int cerca = pais != null && !pais.isEmpty() && pais.equalsIgnoreCase(v.pais) ? 40 : Math.max(0, 30 - lugar);
        return v.calidad / 100 * 15 + cerca;   // la calidad pesa más: una voz mucho mejor de otro país gana a una básica de aquí
    }
}
