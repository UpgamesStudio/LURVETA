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
//   … --es foto 1 (toma la captura)   … --es olvida 1 (vuelve a probar /nexus/plan y /nexus/pantalla)   … --es estado x
//   … --es falso 1   (abre la app de mensajería de mentira)   … --es datos 1 (qué hay guardado, sin valores)
//   … --es pedir 'busca arepas en google'   (como si se escribiera)   … --es voz 'nexa bloquea el celular'   (como si se oyera)   … --es panel 1
public class PruebaOrden extends BroadcastReceiver {
    @Override
    public void onReceive(Context c, Intent i) {
        try {
            final Context app = c.getApplicationContext();
            if (i.hasExtra("api")) Ajustes.apiPrueba(app, i.getStringExtra("api"));
            if (i.hasExtra("token")) Ajustes.sesion(app, i.getStringExtra("token"), i.getStringExtra("usuario"));
            Log.i("ManosNexa", "prueba: api=" + Ajustes.api(app));
            if (ManosNexa.viva != null) ManosNexa.viva.revisarLlamadas();      // por si los permisos de teléfono llegaron después de encender el servicio
            if ("1".equals(i.getStringExtra("avisos"))) {
                AvisosNexa.encender(app);
                Log.i("ManosNexa", "prueba: avisos encendidos, permiso=" + AvisosNexa.permiso(app));
                final PendingResult pendiente = goAsync();
                new Thread(() -> {
                    try { Log.i("ManosNexa", "prueba: avisos=" + AvisosNexa.revisar(app)); } catch (Throwable t) { Log.e("ManosNexa", "prueba: fallo al revisar", t); }
                    pendiente.finish();
                }).start();
            }
            if (i.hasExtra("escucha")) { if ("1".equals(i.getStringExtra("escucha"))) EscuchaNexa.encender(app); else EscuchaNexa.apagar(app); }
            // La app de mensajería de mentira (WhatsFalso), para reproducir fallos en el emulador
            if (i.hasExtra("falso")) { (ManosNexa.viva != null ? ManosNexa.viva : app).startActivity(new Intent(app, WhatsFalso.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TASK)); return; }
            // Lo guardado en el teléfono, sin mostrar valores: sirve para comprobar que una actualización no borra nada
            if (i.hasExtra("datos")) {
                Log.i("ManosNexa", "prueba: datos sesion=" + (Ajustes.token(app).isEmpty() ? "no" : "sí") + " usuario=" + Ajustes.usuario(app) + " manos=" + (ManosNexa.viva != null ? "encendidas" : "apagadas"));
                return;
            }
            // Cómo está la pantalla, visto desde la app: encendida o no, bloqueada o no
            if (i.hasExtra("estado")) {
                android.os.PowerManager pm = (android.os.PowerManager) app.getSystemService(Context.POWER_SERVICE);
                android.app.KeyguardManager km = (android.app.KeyguardManager) app.getSystemService(Context.KEYGUARD_SERVICE);
                Log.i("ManosNexa", "prueba: estado " + i.getStringExtra("estado") + ": encendida=" + (pm != null && pm.isInteractive()) + " bloqueado=" + (km != null && km.isKeyguardLocked()));
                return;
            }
            String pasos = i.getStringExtra("pasos"), tarea = i.getStringExtra("tarea"), pedir = i.getStringExtra("pedir"), panel = i.getStringExtra("panel"), voz = i.getStringExtra("voz");
            if (pasos == null && tarea == null && pedir == null && panel == null && voz == null && !i.hasExtra("responde") && !i.hasExtra("foto") && !i.hasExtra("pin_prueba") && !i.hasExtra("secreto") && !i.hasExtra("olvida") && !i.hasExtra("oido") && !i.hasExtra("oido_prueba") && !i.hasExtra("interrumpe") && !i.hasExtra("ajuste_voz") && !i.hasExtra("sos_prueba") && !i.hasExtra("sos_contactos") && !i.hasExtra("teclas")) return;
            ManosNexa m = ManosNexa.viva;
            if (m == null) { Log.i("ManosNexa", "prueba: manos apagadas"); return; }
            // La conversación por voz, sin micrófono: lo que el panel «oye» llega por adb
            if (i.hasExtra("oido_prueba")) { PanelNexa.pruebaOido = "1".equals(i.getStringExtra("oido_prueba")); Log.i("ManosNexa", "prueba: lo oído llega por adb=" + PanelNexa.pruebaOido); return; }
            if (i.hasExtra("oido")) { m.oidoDePrueba(i.getStringExtra("oido")); return; }
            if (i.hasExtra("interrumpe")) { m.interrumpirVoz(); return; }
            if (i.hasExtra("ajuste_voz")) {     // conversa=0|1, sonidos=0|1, interrumpir=0|1
                for (String par : i.getStringExtra("ajuste_voz").split(",")) {
                    String[] kv = par.split("=");
                    boolean si = kv.length > 1 && "1".equals(kv[1]);
                    if ("conversa".equals(kv[0])) Ajustes.conversa(app, si); else if ("sonidos".equals(kv[0])) Ajustes.sonidos(app, si); else if ("interrumpir".equals(kv[0])) Ajustes.interrumpir(app, si);
                }
                Log.i("ManosNexa", "prueba: voz conversa=" + Ajustes.conversa(app) + " sonidos=" + Ajustes.sonidos(app) + " interrumpir=" + Ajustes.interrumpir(app));
                return;
            }
            // Emergencia: en las pruebas los SMS y la línea de emergencias no salen (quedan en el registro), los contactos se
            // ponen por adb con números inventados («Nombre=numero;Nombre=numero») y los toques al volumen también llegan por adb
            if (i.hasExtra("sos_prueba")) { EmergenciaNexa.simulada = "1".equals(i.getStringExtra("sos_prueba")); Log.i("ManosNexa", "prueba: emergencia simulada=" + EmergenciaNexa.simulada); return; }
            if (i.hasExtra("sos_contactos")) {
                Ajustes.emergencia(app, "[]");
                for (String par : i.getStringExtra("sos_contactos").split(";")) { String[] kv = par.split("="); if (kv.length == 2) Log.i("ManosNexa", "prueba: " + EmergenciaNexa.agregar(app, kv[0].trim(), kv[1].trim())); }
                Log.i("ManosNexa", "prueba: " + EmergenciaNexa.lista(app));
                return;
            }
            if (i.hasExtra("teclas")) { int n = Integer.parseInt(i.getStringExtra("teclas")); for (int k = 0; k < n; k++) m.teclaDePrueba(android.view.KeyEvent.KEYCODE_VOLUME_DOWN); return; }
            if (i.hasExtra("pin_prueba")) { ManosNexa.pruebaSecreto = "1".equals(i.getStringExtra("pin_prueba")); Log.i("ManosNexa", "prueba: el PIN llega por adb=" + ManosNexa.pruebaSecreto); return; }
            if (i.hasExtra("olvida")) { m.olvidarServidor(); Log.i("ManosNexa", "prueba: vuelve a preguntar al servidor por el plan y las imágenes"); return; }
            if (i.hasExtra("secreto")) { m.respuestaSecreta(i.getStringExtra("secreto")); return; }
            if (panel != null) { m.abrirPanel(false); return; }
            if (i.hasExtra("foto")) { new Thread(() -> { String f = m.fotoDePantalla(); Log.i("ManosNexa", "prueba: foto " + (f == null ? "no hay" : "lista, " + f.length() / 1024 + " KB en base64")); }).start(); return; }
            if (i.hasExtra("responde")) { m.revisarLlamadas(); m.respuestaLlamada(i.getStringExtra("responde")); return; }
            if (voz != null) { String o = EscuchaNexa.orden(voz); Log.i("ManosNexa", "prueba: voz → " + (o == null ? "sin «nexa»" : "orden «" + o + "»")); if (o != null) m.despertar(o); return; }
            Log.i("ManosNexa", "prueba: aceptada=" + (pedir != null ? m.pedir(pedir) : pasos != null ? m.ordenar(pasos) : m.encargar(tarea)));
        } catch (Throwable t) {
            Log.e("ManosNexa", "prueba: fallo", t);
        }
    }
}
