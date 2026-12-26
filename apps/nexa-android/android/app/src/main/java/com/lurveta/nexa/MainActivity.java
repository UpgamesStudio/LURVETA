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
        letra();
        // Atrás: primero la página vuelve a su inicio; si ya está ahí, la app queda guardada, como hacen las demás
        getOnBackPressedDispatcher().addCallback(this, new androidx.activity.OnBackPressedCallback(true) {
            @Override public void handleOnBackPressed() {
                if (getBridge() == null) { moveTaskToBack(true); return; }
                getBridge().getWebView().evaluateJavascript("!!(window.nexaAtras&&window.nexaAtras())", r -> { boolean volvio = "true".equals(r); Registro.i("ManosNexa", "app: atrás, " + (volvio ? "la página volvió a su inicio" : "queda guardada")); if (!volvio) moveTaskToBack(true); });
            }
        });
    }

    /** 0.6.10: el tamaño de la página es el de la letra del teléfono por el elegido en Ajustes. */
    private void letra() {
        LecturaNexa.cargar(this);
        if (getBridge() == null) return;
        android.webkit.WebSettings w = getBridge().getWebView().getSettings();
        int z = LecturaNexa.porcentaje(this);
        if (w.getTextZoom() != z) { w.setTextZoom(z); Registro.i("ManosNexa", "lectura: la página al " + z + " %"); }
    }

    private void lecturaCambio() {
        letra();
        if (getBridge() == null) return;
        PluginHandle h = getBridge().getPlugin("NexaVoz");
        if (h != null && h.getInstance() instanceof NexaVozPlugin && ((NexaVozPlugin) h.getInstance()).telefono != null) ((NexaVozPlugin) h.getInstance()).telefono.lecturaCambio();
    }

    @Override
    public void onConfigurationChanged(android.content.res.Configuration c) { super.onConfigurationChanged(c); lecturaCambio(); }

    // ── 0.6.7: la ventana de actualizar ──────────────────────────────────────────
    private android.app.AlertDialog ventana;

    @Override
    public void onResume() {
        super.onResume();
        // Nexa está otra vez delante: ya no hay ventana de pago encima. La página se entera aquí: si la persona cierra la ventana apenas abre,
        // Android no alcanza a esconder la página, y ella sola no sabría que volvió. Si volvió por el enlace, ya se lo dijo TelefonoNexa
        if (CompraNexa.volvio()) alVolverDePagar();
        LecturaNexa.alCambiar = () -> runOnUiThread(this::lecturaCambio);
        lecturaCambio();
        ActualizarNexa.alAbrir = () -> runOnUiThread(this::ventanaDeActualizar);
        ventanaDeActualizar();                      // con lo que ya se sabe (también sin internet)
        ActualizarNexa.consultar(this, false);      // y pregunta de nuevo: si hay algo, vuelve a llamar a alAbrir
    }

    /** 0.7, lámina 9: con la pantalla de los Términos al frente, mantener la tecla de volumen 3 s acepta o dice que no. */
    @Override
    public boolean dispatchKeyEvent(android.view.KeyEvent e) {
        if (TerminosNexa.tecla(this, e)) return true;
        return super.dispatchKeyEvent(e);
    }

    private void alVolverDePagar() {
        PluginHandle h = getBridge() == null ? null : getBridge().getPlugin("NexaVoz");
        if (h != null && h.getInstance() instanceof NexaVozPlugin && ((NexaVozPlugin) h.getInstance()).telefono != null) ((NexaVozPlugin) h.getInstance()).telefono.volvioSinEnlace();
    }

    @Override
    public void onPause() {
        TerminosNexa.pausa();
        ActualizarNexa.alAbrir = () -> {};
        LecturaNexa.alCambiar = () -> {};
        super.onPause();
    }

    private void ventanaDeActualizar() {
        if (isFinishing() || (ventana != null && ventana.isShowing()) || !ActualizarNexa.activa()) return;
        Version.Info i = ActualizarNexa.guardada(this);
        if (!Version.hayNueva(ActualizarNexa.instalada(this), i)) return;
        final boolean obligatoria = ActualizarNexa.bloqueada(this);
        android.app.AlertDialog.Builder b = new android.app.AlertDialog.Builder(this)
            .setTitle(obligatoria ? "Hay que actualizar Nexa" : "Versión nueva de Nexa: " + i.nombre)
            .setMessage(ActualizarNexa.aviso(this, i, obligatoria).replaceFirst(" ¿La instalo\\?$", "") + "\n\nPesa " + Version.megas(i.bytes) + ". Android te va a pedir que toques Instalar.")
            .setCancelable(!obligatoria)
            .setPositiveButton("Actualizar", (d, w) -> ActualizarNexa.actualizar(this, t -> runOnUiThread(() -> {
                android.widget.Toast.makeText(this, t, android.widget.Toast.LENGTH_LONG).show();
                ManosNexa m = ManosNexa.viva;
                if (m != null) m.decirEnVozDesdeFuera(t);
            })));
        if (!obligatoria) b.setNegativeButton("Después", null);
        ventana = b.show();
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
