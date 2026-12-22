package com.lurveta.nexa;

import android.content.Intent;

import com.getcapacitor.Plugin;
import com.getcapacitor.annotation.CapacitorPlugin;

// Engancha la parte nativa (VozNexa → window.NexaNativo, TelefonoNexa → window.NexaTelefono) antes de que
// cargue la página: Capacitor carga los plugins al crear el puente y solo después abre la interfaz, así que
// la página siempre los encuentra.
@CapacitorPlugin(name = "NexaVoz")
public class NexaVozPlugin extends Plugin {
    VozNexa voz;
    TelefonoNexa telefono;

    @Override
    public void load() {
        voz = new VozNexa(getActivity(), getBridge().getWebView());
        telefono = new TelefonoNexa(getActivity(), getBridge().getWebView());
        getBridge().getWebView().addJavascriptInterface(voz, "NexaNativo");
        getBridge().getWebView().addJavascriptInterface(telefono, "NexaTelefono");
    }

    // La app ya estaba abierta y se tocó una notificación
    @Override
    protected void handleOnNewIntent(Intent intent) {
        if (telefono != null) telefono.anotar(intent);
    }

    // Al salir de la app no queda el micrófono abierto ni Nexa hablando
    @Override
    protected void handleOnPause() {
        if (voz != null) voz.pausar();
    }

    @Override
    protected void handleOnDestroy() {
        if (voz != null) voz.cerrar();
        if (telefono != null) telefono.cerrar();
    }
}
