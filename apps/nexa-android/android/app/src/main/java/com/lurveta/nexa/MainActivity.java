package com.lurveta.nexa;

import android.content.pm.PackageManager;
import android.os.Bundle;
import android.view.View;

import com.getcapacitor.BridgeActivity;
import com.getcapacitor.PluginHandle;

// Nexa para Android: la interfaz (www/) corre en el WebView de Capacitor y habla con api.lurveta.com.
// Lo único nativo es la voz (NexaVozPlugin → window.NexaNativo): leer en voz alta y dictado.
public class MainActivity extends BridgeActivity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        registerPlugin(NexaVozPlugin.class);
        super.onCreate(savedInstanceState);
        if (getBridge() != null) getBridge().getWebView().setOverScrollMode(View.OVER_SCROLL_NEVER);
    }

    // Respuesta de Android a la petición del micrófono (la hace VozNexa.escuchar)
    @Override
    public void onRequestPermissionsResult(int requestCode, String[] permissions, int[] grantResults) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults);
        if (requestCode != VozNexa.PERMISO_MIC || getBridge() == null) return;
        PluginHandle h = getBridge().getPlugin("NexaVoz");
        if (h != null && h.getInstance() instanceof NexaVozPlugin) {
            VozNexa voz = ((NexaVozPlugin) h.getInstance()).voz;
            if (voz != null) voz.permisoResuelto(grantResults.length > 0 && grantResults[0] == PackageManager.PERMISSION_GRANTED);
        }
    }
}
