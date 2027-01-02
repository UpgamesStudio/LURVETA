package com.lurveta.nexa;

import android.content.Context;
import android.graphics.Typeface;
import android.widget.TextView;

/**
 * La letra del diseño Órbita (Outfit, licencia OFL: www/orbita/OUTFIT-LICENCIA.txt) para lo que Nexa pinta fuera de
 * la app: la burbuja, el panel y los avisos sobre otras apps. Con Lectura clara cada una sube un punto de grosor. Va dentro de la APK; si no carga, queda la del teléfono.
 */
final class Letra {
    private static Typeface normal, media, firme;
    private static boolean buscada;

    private Letra() { }

    private static void cargar(Context c) {
        if (buscada) return;
        buscada = true;
        try {
            normal = Typeface.createFromAsset(c.getAssets(), "outfit-400.ttf");
            media = Typeface.createFromAsset(c.getAssets(), "outfit-500.ttf");
            firme = Typeface.createFromAsset(c.getAssets(), "outfit-600.ttf");      // los títulos con Lectura clara
        } catch (Exception e) { if (normal == null || media == null) { normal = null; media = null; } firme = media; }
    }

    /** La letra de títulos, para lo que se pinta a mano (el dial). null: no cargó y queda la del teléfono. */
    static Typeface media(Context c) { cargar(c); return Tema.clara ? firme : media; }

    /** La letra del texto corrido, para lo que se pinta a mano (las páginas de «Contesto por ti»). */
    static Typeface normal(Context c) { cargar(c); return Tema.clara ? media : normal; }

    /** Texto corrido. */
    static void normal(TextView t) { Typeface l = normal(t.getContext()); if (l != null) t.setTypeface(l); }

    /** Títulos y botones. */
    static void media(TextView t) { Typeface l = media(t.getContext()); if (l != null) t.setTypeface(l); }
}
