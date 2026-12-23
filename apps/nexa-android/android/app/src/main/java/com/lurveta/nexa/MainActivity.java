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
        if (requestCode == VozNexa.PERMISO_MIC && concedido && p.telefono != null) p.telefono.alDarMicrofono();
        if (requestCode == AvisosNexa.PERMISO && p.telefono != null) p.telefono.permisoAvisos(concedido);
        if ((requestCode == TelefonoNexa.PERMISO_CONTACTOS || requestCode == TelefonoNexa.PERMISO_ESCUCHA || requestCode == TelefonoNexa.PERMISO_CAMARA || requestCode == TelefonoNexa.PERMISO_CALENDARIO || requestCode == TelefonoNexa.PERMISO_UBICACION) && p.telefono != null) p.telefono.permiso(requestCode, concedido);
        if ((requestCode == TelefonoNexa.PERMISO_EMERGENCIA || requestCode == TelefonoNexa.PERMISO_UBICACION_SIEMPRE) && p.telefono != null) p.telefono.permisoEmergencia();
    }

    // El contacto que la persona eligió en la agenda del teléfono para su lista de emergencia
    @Override
    protected void onActivityResult(int requestCode, int resultCode, android.content.Intent data) {
        super.onActivityResult(requestCode, resultCode, data);
        if (requestCode != TelefonoNexa.ELEGIR_CONTACTO || resultCode != RESULT_OK || data == null || getBridge() == null) return;
        PluginHandle h = getBridge().getPlugin("NexaVoz");
        if (h != null && h.getInstance() instanceof NexaVozPlugin && ((NexaVozPlugin) h.getInstance()).telefono != null) ((NexaVozPlugin) h.getInstance()).telefono.contactoElegido(data.getData());
    }
}
