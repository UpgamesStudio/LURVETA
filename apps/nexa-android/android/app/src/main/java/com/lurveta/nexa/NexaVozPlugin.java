package com.lurveta.nexa;

import com.getcapacitor.Plugin;
import com.getcapacitor.annotation.CapacitorPlugin;

// Engancha la voz (VozNexa → window.NexaNativo) antes de que cargue la página: Capacitor carga los plugins
// al crear el puente y solo después abre la interfaz, así que la página siempre encuentra NexaNativo.
@CapacitorPlugin(name = "NexaVoz")
public class NexaVozPlugin extends Plugin {
    VozNexa voz;

    @Override
    public void load() {
        voz = new VozNexa(getActivity(), getBridge().getWebView());
        getBridge().getWebView().addJavascriptInterface(voz, "NexaNativo");
    }

    // Al salir de la app no queda el micrófono abierto ni Nexa hablando
    @Override
    protected void handleOnPause() {
        if (voz != null) voz.pausar();
    }

    @Override
    protected void handleOnDestroy() {
        if (voz != null) voz.cerrar();
    }
}
