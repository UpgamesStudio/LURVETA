package com.lurveta.nexa;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.util.Log;

// Solo en la versión de prueba y no exportado (otras apps no pueden llamarlo): deja probar las manos y los
// avisos de Nexa desde adb en el emulador de GitHub, sin iniciar sesión y contra un servidor simulado.
//   adb root
//   adb shell am broadcast -n com.lurveta.nexa/.PruebaOrden --es pasos '[{"tipo":"inicio"}]'
//   adb shell am broadcast -n com.lurveta.nexa/.PruebaOrden --es api http://10.0.2.2:8787 --es token x --es usuario prueba --es avisos 1
//   adb shell am broadcast -n com.lurveta.nexa/.PruebaOrden --es tarea 'abre los ajustes'
public class PruebaOrden extends BroadcastReceiver {
    @Override
    public void onReceive(Context c, Intent i) {
        try {
            final Context app = c.getApplicationContext();
            if (i.hasExtra("api")) Ajustes.apiPrueba(app, i.getStringExtra("api"));
            if (i.hasExtra("token")) Ajustes.sesion(app, i.getStringExtra("token"), i.getStringExtra("usuario"));
            Log.i("ManosNexa", "prueba: api=" + Ajustes.api(app));
            if ("1".equals(i.getStringExtra("avisos"))) {
                AvisosNexa.encender(app);
                Log.i("ManosNexa", "prueba: avisos encendidos, permiso=" + AvisosNexa.permiso(app));
                final PendingResult pendiente = goAsync();
                new Thread(() -> {
                    try { Log.i("ManosNexa", "prueba: avisos=" + AvisosNexa.revisar(app)); } catch (Throwable t) { Log.e("ManosNexa", "prueba: fallo al revisar", t); }
                    pendiente.finish();
                }).start();
            }
            String pasos = i.getStringExtra("pasos"), tarea = i.getStringExtra("tarea");
            if (pasos == null && tarea == null) return;
            ManosNexa m = ManosNexa.viva;
            if (m == null) { Log.i("ManosNexa", "prueba: manos apagadas"); return; }
            Log.i("ManosNexa", "prueba: aceptada=" + (pasos != null ? m.ordenar(pasos) : m.encargar(tarea)));
        } catch (Throwable t) {
            Log.e("ManosNexa", "prueba: fallo", t);
        }
    }
}
