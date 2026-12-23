package com.lurveta.nexa;

import android.content.pm.PackageManager;
import android.os.Bundle;
import android.view.View;

import com.getcapacitor.BridgeActivity;
import com.getcapacitor.PluginHandle;

public class MainActivity extends BridgeActivity {
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        registerPlugin(NexaVozPlugin.class);
        super.onCreate(savedInstanceState);
        if (getBridge() != null) getBridge().getWebView().setOverScrollMode(View.OVER_SCROLL_NEVER);
    }

    // Respuesta de Android a los permisos que pide la app: micrófono (VozNexa, «di nexa»), notificaciones y contactos
    @Override
    public void onRequestPermissionsResult(int requestCode, String[] permissions, int[] grantResults) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults);
        if (getBridge() == null) return;
        PluginHandle h = getBridge().getPlugin("NexaVoz");
        if (h == null || !(h.getInstance() instanceof NexaVozPlugin)) return;
        NexaVozPlugin p = (NexaVozPlugin) h.getInstance();
        boolean concedido = grantResults.length > 0 && grantResults[0] == PackageManager.PERMISSION_GRANTED;
        if (requestCode == VozNexa.PERMISO_MIC && p.voz != null) p.voz.permisoResuelto(concedido);
        if (requestCode == AvisosNexa.PERMISO && p.telefono != null) p.telefono.permisoAvisos(concedido);
        if ((requestCode == TelefonoNexa.PERMISO_CONTACTOS || requestCode == TelefonoNexa.PERMISO_ESCUCHA) && p.telefono != null) p.telefono.permiso(requestCode, concedido);
    }
}
