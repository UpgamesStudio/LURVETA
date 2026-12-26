package com.lurveta.nexa;

import android.content.Context;
import android.content.SharedPreferences;

import java.util.Map;
import java.util.Set;

/**
 * Lo que Nexa sabe de la persona en este celular (0.7): cada cuenta ve solo lo suyo y puede borrarlo todo.
 *
 * Es «suyo»: recordatorios, rutinas, lugares, cómo le escribe a cada persona, costumbres, avisos de batería y «Contesto por ti».
 * No es de nadie: los ajustes de la app (voz, burbuja). Los contactos de emergencia se quedan siempre: borrarlos por
 * descuido, o al entrar con otra cuenta, dejaría a alguien sin ayuda.
 */
final class DatosNexa {
    private DatosNexa() {}

    private static final String NEXA = "nexa", DUENO = "datos_de";
    private static final String[] ARCHIVOS = { "nexa_costumbres", "nexa_ausencia", "nexa_bateria", "nexa_automaticas", "nexa_compra", "nexa_encargos", "nexa_creaciones", "nexa_dia", "nexa_pase", "nexa_estilo", CreadorNexa.ARCHIVO };
    private static boolean suya(String k) { return k.matches("(?:app_de|trato_de|nombre_de):.*|cuando_.*|recordatorios|rutinas|lugares|modo_viaje|avisos_(?:modo|quien|hasta)|ultimo_aviso|pendiente|envios"); }

    private static SharedPreferences p(Context c, String n) { return c.getApplicationContext().getSharedPreferences(n, Context.MODE_PRIVATE); }
    /** El cajón de una cuenta que no está abierta. El nombre del archivo es una huella, no el usuario. */
    private static SharedPreferences cajon(Context c, String usuario) { return p(c, "nexa_de_" + Integer.toHexString(("cajon|" + usuario.toLowerCase(java.util.Locale.ROOT)).hashCode())); }

    /**
     * Entró una cuenta. Si es otra, lo de la anterior se guarda aparte y sale lo de esta. Cerrar la sesión no mueve nada: los
     * recordatorios siguen sonando. La versión de prueba es de una sola persona y no separa cuentas.
     */
    static synchronized void entro(Context c, String usuario) {
        if (!BuildConfig.PUBLICA || usuario == null || usuario.trim().isEmpty()) return;
        String u = usuario.trim(), antes = p(c, NEXA).getString(DUENO, "");
        if (u.equalsIgnoreCase(antes)) return;
        if (!antes.isEmpty()) {
            SharedPreferences.Editor g = cajon(c, antes).edit().clear();
            for (Map.Entry<String, ?> e : p(c, NEXA).getAll().entrySet()) if (suya(e.getKey())) poner(g, NEXA + "/" + e.getKey(), e.getValue());
            for (String a : ARCHIVOS) for (Map.Entry<String, ?> e : p(c, a).getAll().entrySet()) poner(g, a + "/" + e.getKey(), e.getValue());
            if (!g.commit()) { Registro.w("ManosNexa", "datos: no se pudo guardar lo de la otra cuenta; no se mueve nada"); return; }
            vaciar(c);
        }
        SharedPreferences suyo = cajon(c, u);
        for (Map.Entry<String, ?> e : suyo.getAll().entrySet()) {
            int k = e.getKey().indexOf('/');
            if (k <= 0) continue;
            SharedPreferences.Editor x = p(c, e.getKey().substring(0, k)).edit();
            poner(x, e.getKey().substring(k + 1), e.getValue());
            x.commit();
        }
        suyo.edit().clear().commit();
        p(c, NEXA).edit().putString(DUENO, u).commit();
        ContestoNexa.releer();
        RecordatoriosNexa.programar(c);
        AutomaticasNexa.releer(c);
        EncargosNexa.programar(c); CreadorNexa.programar(c); LuegoNexa.programar(c); DiaNexa.vigilar(c);
        ManosNexa v = ManosNexa.viva;
        if (v != null) v.olvidarMemoria();
        Registro.i("ManosNexa", "datos: cambió la cuenta; cada una con lo suyo");
    }

    /** Borra de este celular todo lo de la cuenta abierta. Quedan los ajustes de la app y los contactos de emergencia. */
    static synchronized void borrar(Context c) {
        vaciar(c);
        String u = p(c, NEXA).getString(DUENO, "");
        if (!u.isEmpty()) cajon(c, u).edit().clear().commit();
        ContestoNexa.releer();
        RecordatoriosNexa.programar(c);
        AutomaticasNexa.releer(c);
        EncargosNexa.programar(c); CreadorNexa.programar(c); LuegoNexa.programar(c); DiaNexa.vigilar(c);
    }

    private static void vaciar(Context c) {
        SharedPreferences.Editor e = p(c, NEXA).edit();
        for (String k : p(c, NEXA).getAll().keySet()) if (suya(k) && !"envios".equals(k)) e.remove(k);      // el tope de mensajes no se salta borrando
        e.commit();
        for (String a : ARCHIVOS) p(c, a).edit().clear().commit();
        CreacionesNexa.vaciar(c);
    }

    @SuppressWarnings("unchecked")
    private static void poner(SharedPreferences.Editor e, String k, Object v) {
        if (v instanceof String) e.putString(k, (String) v);
        else if (v instanceof Boolean) e.putBoolean(k, (Boolean) v);
        else if (v instanceof Long) e.putLong(k, (Long) v);
        else if (v instanceof Integer) e.putInt(k, (Integer) v);
        else if (v instanceof Float) e.putFloat(k, (Float) v);
        else if (v instanceof Set) e.putStringSet(k, (Set<String>) v);
    }
}
