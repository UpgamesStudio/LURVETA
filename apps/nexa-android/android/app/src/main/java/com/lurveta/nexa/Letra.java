package com.lurveta.nexa;

import android.content.Context;
import android.graphics.Typeface;
import android.widget.TextView;

/**
 * La letra del diseño Órbita (Outfit, licencia OFL: www/orbita/OUTFIT-LICENCIA.txt) para lo que Nexa pinta fuera de
 * la app: la burbuja, el panel y los avisos sobre otras apps. Va dentro de la APK; si no carga, queda la del teléfono.
 */
final class Letra {
    private static Typeface normal, media;
    private static boolean buscada;

    private Letra() { }

    private static void cargar(Context c) {
        if (buscada) return;
        buscada = true;
        try {
            normal = Typeface.createFromAsset(c.getAssets(), "outfit-400.ttf");
            media = Typeface.createFromAsset(c.getAssets(), "outfit-500.ttf");
        } catch (Exception e) { normal = null; media = null; }
    }

    /** La letra de títulos, para lo que se pinta a mano (el dial). null: no cargó y queda la del teléfono. */
    static Typeface media(Context c) { cargar(c); return media; }

    /** La letra del texto corrido, para lo que se pinta a mano (las páginas de «Contesto por ti»). */
    static Typeface normal(Context c) { cargar(c); return normal; }

    /** Texto corrido. */
    static void normal(TextView t) { cargar(t.getContext()); if (normal != null) t.setTypeface(normal); }

    /** Títulos y botones. */
    static void media(TextView t) { cargar(t.getContext()); if (media != null) t.setTypeface(media); }
}
