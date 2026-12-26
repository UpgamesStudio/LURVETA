package com.lurveta.nexa;

import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.content.pm.ResolveInfo;
import android.os.SystemClock;

import java.util.concurrent.ConcurrentHashMap;

/** El candado de Vetadas, con todo lo que Android dice de una app: su paquete y el nombre que se ve bajo el icono. Lo del nombre se recuerda un rato. */
final class NombreApp {
    private NombreApp() {}

    private static final long DURA = 10 * 60000L;       // un nombre puede cambiar al actualizar la app o el idioma
    private static final class Visto { boolean si; long en; }
    private static final ConcurrentHashMap<String, Visto> VISTOS = new ConcurrentHashMap<>();

    /** Solo para las pruebas (PruebaOrden): «paquete=Nombre», un nombre MÁS para una app instalada. Nunca quita ninguno. */
    static volatile String deMentira;
    static void olvidar() { VISTOS.clear(); }

    static boolean vetada(Context c, String paquete) {
        if (paquete == null || paquete.isEmpty()) return false;
        if (Vetadas.paquete(paquete)) return true;
        String m = deMentira;
        if (m != null && m.startsWith(paquete + "=") && Vetadas.nombre(m.substring(paquete.length() + 1))) return true;
        if (c == null || paquete.equals(c.getPackageName()) || paquete.equals("android") || paquete.equals("com.android.systemui")) return false;
        long ahora = SystemClock.elapsedRealtime();
        Visto v = VISTOS.get(paquete);
        if (v != null && ahora - v.en < DURA) return v.si;
        Boolean si = porNombre(c, paquete);
        if (si == null) return v != null && v.si;       // no se pudo leer: vale lo último que se supo, y se pregunta otra vez
        Visto n = new Visto(); n.si = si; n.en = ahora;
        if (VISTOS.size() > 500) VISTOS.clear();
        VISTOS.put(paquete, n);
        return si;
    }
    /** El nombre de la app y el de cada icono suyo: pueden ser distintos. */
    private static Boolean porNombre(Context c, String paquete) {
        PackageManager p = c.getPackageManager();
        try {
            if (Vetadas.nombre(String.valueOf(p.getApplicationLabel(p.getApplicationInfo(paquete, 0))))) return true;
            for (ResolveInfo r : p.queryIntentActivities(new Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER).setPackage(paquete), 0))
                if (Vetadas.nombre(String.valueOf(r.loadLabel(p)))) return true;
            return false;
        } catch (PackageManager.NameNotFoundException e) { return false; }
        catch (Exception e) { return null; }
    }
}
