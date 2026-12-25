package com.lurveta.nexa;

import android.util.Log;

// El registro del teléfono (logcat) lo puede leer cualquiera con un cable y la depuración encendida, y algunas
// marcas lo guardan en sus informes de fallos. Por eso todo lo que Nexa escribe ahí pasa por aquí:
//   · en la compilación de prueba (depurable) sale completo: es lo que leen las pruebas del Android de prueba;
//   · en la versión que se reparte no sale ningún detalle (ni contactos, ni textos, ni lo que dice o hace Nexa):
//     solo los avisos de algo que falló, con su frase fija y el tipo de error, sin el mensaje del error.
// Nadie más en la app llama a android.util.Log (lo vigila pruebas/registros.sh).
final class Registro {
    /** Lo fija NexaApp al arrancar el proceso: true solo en la compilación de prueba. */
    static volatile boolean detalle;

    private Registro() { }

    static void i(String etiqueta, String texto) { if (detalle) Log.i(etiqueta, texto); }

    static void w(String etiqueta, String texto) { Log.w(etiqueta, detalle ? texto : fijo(texto)); }

    static void w(String etiqueta, String texto, Throwable e) {
        if (detalle) Log.w(etiqueta, texto, e); else Log.w(etiqueta, fijo(texto) + " (" + (e == null ? "sin error" : e.getClass().getSimpleName()) + ")");
    }

    static void e(String etiqueta, String texto, Throwable e) {
        if (detalle) Log.e(etiqueta, texto, e); else Log.e(etiqueta, fijo(texto) + " (" + (e == null ? "sin error" : e.getClass().getSimpleName()) + ")");
    }

    /** En la versión que se reparte, de un aviso solo queda su parte fija: lo que va tras los dos puntos finales puede traer datos. */
    static String fijo(String texto) {
        if (texto == null) return "";
        int corte = texto.indexOf('«');
        String t = corte >= 0 ? texto.substring(0, corte) : texto;
        return t.replaceAll("[0-9]{4,}", "…").trim();
    }
}
