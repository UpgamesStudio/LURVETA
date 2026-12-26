package com.lurveta.nexa;

import android.content.Context;
import android.content.ContextWrapper;
import android.content.res.Configuration;
import android.content.res.Resources;
import android.os.Build;
import android.provider.Settings;

/**
 * 0.6.10 · Lectura clara en el teléfono: qué eligió la persona (o si el teléfono ya pide alto contraste) y cómo le llega a
 * todo lo que Nexa muestra. La app recibe el tamaño en su página; la burbuja, las hojas y las tarjetas, en los recursos
 * del servicio (recursos()), así que cada texto crece igual que con la letra del teléfono, sin tocarlos uno por uno.
 */
final class LecturaNexa {
    private LecturaNexa() { }

    /** Lo pone la app abierta: aplicar el cambio en la página que se está viendo. */
    static volatile Runnable alCambiar = () -> { };
    static final String ALTO_CONTRASTE = "high_text_contrast_enabled";

    /** El teléfono pide texto de alto contraste (Accesibilidad) o el contraste alto del color (Android 14). */
    static boolean altoContraste(Context c) {
        try { if (Settings.Secure.getInt(c.getContentResolver(), ALTO_CONTRASTE, 0) == 1) return true; } catch (Exception ignorada) { /* este Android no lo deja leer */ }
        try {
            if (Build.VERSION.SDK_INT >= 34) { android.app.UiModeManager u = (android.app.UiModeManager) c.getSystemService(Context.UI_MODE_SERVICE); return u != null && u.getContrast() >= .5f; }
        } catch (Exception ignorada) { /* sin ese ajuste */ }
        return false;
    }

    /** Lo que la persona eligió manda; si no ha elegido, sigue al teléfono. */
    static boolean clara(Context c) { String v = Ajustes.lecturaClara(c); return v.isEmpty() ? altoContraste(c) : "si".equals(v); }
    static int tamano(Context c) { return Lectura.tamano(clara(c), Ajustes.tamanoLetra(c)); }

    static void cargar(Context c) { boolean si = clara(c); Tema.poner(si, Lectura.FACTOR[Lectura.tamano(si, Ajustes.tamanoLetra(c))]); EstiloNexa.cargar(c); }

    static void clara(Context c, boolean si) { guardar(c, si ? "si" : "no", Lectura.alEncender(si, Ajustes.tamanoLetra(c))); }
    static void tamano(Context c, int i) { guardar(c, null, Math.max(0, Math.min(Lectura.TAMANOS.length - 1, i))); }

    private static void guardar(Context c, String clara, int tam) {
        if (clara != null) Ajustes.lecturaClara(c, clara);
        Ajustes.tamanoLetra(c, tam);
        aplicar(c);
    }

    /** Todo lo que está a la vista toma el cambio en el acto. */
    static void aplicar(Context c) {
        cargar(c);
        Registro.i("ManosNexa", "lectura: clara=" + Tema.clara + " letra=" + Lectura.TAMANOS[tamano(c)] + " (la del teléfono " + telefono(c) + ")");
        ManosNexa m = ManosNexa.viva;
        if (m != null) m.lecturaCambio();
        alCambiar.run();
    }

    /** La letra del teléfono, sin contar la de Nexa. */
    static float telefono(Context c) { return c.getApplicationContext().getResources().getConfiguration().fontScale; }
    /** El tamaño de la página, en porcentaje: el del teléfono por el elegido. */
    static int porcentaje(Context c) { return Math.round(100 * Lectura.total(telefono(c), tamano(c))); }

    /** Hablando: «no veo bien», «letra más grande»… Hace el cambio y devuelve lo que se dice. */
    static String pide(Context c, String clara, String letra, String segun) {
        boolean antes = clara(c); int g = Ajustes.tamanoLetra(c);
        Lectura.Cambio x = Lectura.pide(antes, g, telefono(c), clara, letra, segun);
        if (x.clara != antes || x.guardado != g) guardar(c, x.clara != antes ? (x.clara ? "si" : "no") : null, x.guardado);
        return x.dicho;
    }

    // ── La letra elegida, dentro de los recursos de un contexto (el servicio, la cámara) ──
    private static Resources hechos; private static String clave = "";
    static synchronized Resources recursos(ContextWrapper c, Resources base) {
        float f = Tema.factor;
        if (f == 1f || base == null || c.getBaseContext() == null) return base;
        try {
            Configuration b = base.getConfiguration();
            String k = c.getClass().getSimpleName() + "|" + f + "|" + b.fontScale + "|" + b.densityDpi + "|" + b.uiMode + "|" + b.orientation + "|" + b.screenWidthDp + "x" + b.screenHeightDp;
            if (hechos != null && k.equals(clave)) return hechos;
            Configuration n = new Configuration(b);
            n.fontScale = Math.max(b.fontScale, Math.min(Lectura.TOPE, b.fontScale * f));
            hechos = c.getBaseContext().createConfigurationContext(n).getResources();
            clave = k;
            return hechos;
        } catch (Exception e) { return base; }
    }
}
