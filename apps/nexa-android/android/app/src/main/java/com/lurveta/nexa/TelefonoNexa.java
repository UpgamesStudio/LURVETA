package com.lurveta.nexa;

import android.Manifest;
import android.app.Activity;
import android.content.ComponentName;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;
import android.webkit.JavascriptInterface;
import android.webkit.WebView;

import org.json.JSONObject;

// Lo que la interfaz puede pedirle al teléfono además de la voz: avisos de Lurveta y las «manos» (ManosNexa).
// Se expone como window.NexaTelefono. Los avisos vuelven por window.__nexaNativo(evento, datos).
public class TelefonoNexa implements ManosNexa.Oyente {
    private final Activity actividad;
    private final WebView web;

    TelefonoNexa(Activity actividad, WebView web) {
        this.actividad = actividad;
        this.web = web;
        ManosNexa.oyente = this;
        if (Ajustes.avisos(actividad)) AvisosNexa.programar(actividad);
        anotar(actividad.getIntent());
    }

    void cerrar() {
        if (ManosNexa.oyente == this) ManosNexa.oyente = null;
    }

    /** Si la app se abrió desde una notificación, la interfaz lo lee con pendiente(). */
    void anotar(Intent i) {
        String abrir = i == null ? null : i.getStringExtra("abrir");
        if (abrir == null) return;
        Ajustes.pendiente(actividad, abrir);
        avisar("pendiente", null);
    }

    private void avisar(String evento, JSONObject datos) {
        final String js = "window.__nexaNativo&&window.__nexaNativo(" + JSONObject.quote(evento) + "," + (datos == null ? "{}" : datos.toString()) + ")";
        web.post(() -> web.evaluateJavascript(js, null));
    }

    // ── Sesión (para la parte nativa) ───────────────────────────────────────────
    @JavascriptInterface
    public void sesion(String token, String usuario) {
        Ajustes.sesion(actividad, token, usuario);
    }

    @JavascriptInterface
    public void cerrarSesion() {
        Ajustes.sesion(actividad, "", "");
        AvisosNexa.apagar(actividad);
        ManosNexa m = ManosNexa.viva;
        if (m != null) m.parar();
    }

    @JavascriptInterface
    public String pendiente() {
        return Ajustes.pendiente(actividad);
    }

    // ── Estado ──────────────────────────────────────────────────────────────────
    @JavascriptInterface
    public String estado() {
        try {
            ManosNexa m = ManosNexa.viva;
            return new JSONObject()
                .put("android", Build.VERSION.SDK_INT)
                .put("avisos", Ajustes.avisos(actividad) && AvisosNexa.permiso(actividad))
                .put("manos", m != null || manosEnAjustes())
                .put("ocupado", m != null && m.ocupado())
                .toString();
        } catch (Exception e) {
            return "{}";
        }
    }

    private boolean manosEnAjustes() {
        String lista = Settings.Secure.getString(actividad.getContentResolver(), Settings.Secure.ENABLED_ACCESSIBILITY_SERVICES);
        return lista != null && lista.contains(new ComponentName(actividad, ManosNexa.class).flattenToString());
    }

    // ── Avisos ──────────────────────────────────────────────────────────────────
    @JavascriptInterface
    public void activarAvisos(boolean si) {
        if (!si) { AvisosNexa.apagar(actividad); permisoAvisos(false); return; }
        if (Build.VERSION.SDK_INT >= 33 && actividad.checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != android.content.pm.PackageManager.PERMISSION_GRANTED) {
            actividad.runOnUiThread(() -> actividad.requestPermissions(new String[] { Manifest.permission.POST_NOTIFICATIONS }, AvisosNexa.PERMISO));
            return;
        }
        permisoAvisos(true);
    }

    void permisoAvisos(boolean concedido) {
        if (concedido) AvisosNexa.encender(actividad);
        try { avisar("avisos-permiso", new JSONObject().put("ok", concedido && AvisosNexa.permiso(actividad))); } catch (Exception ignorada) { /* claves fijas */ }
    }

    // ── Manos ───────────────────────────────────────────────────────────────────
    @JavascriptInterface
    public void ajustesManos() {
        try { actividad.startActivity(new Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)); } catch (Exception ignorada) { /* sin pantalla de accesibilidad */ }
    }

    // La ficha de la app en Ajustes: en Android 13+ ahí se permite la accesibilidad a apps instaladas a mano
    @JavascriptInterface
    public void ajustesApp() {
        try { actividad.startActivity(new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:" + actividad.getPackageName())).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)); } catch (Exception ignorada) { /* sin ficha */ }
    }

    @JavascriptInterface
    public boolean ordenar(String pasosJson) {
        ManosNexa m = ManosNexa.viva;
        return m != null && m.ordenar(pasosJson);
    }

    @JavascriptInterface
    public boolean encargar(String tarea) {
        ManosNexa m = ManosNexa.viva;
        return m != null && m.encargar(tarea);
    }

    @JavascriptInterface
    public void parar() {
        ManosNexa m = ManosNexa.viva;
        if (m != null) m.parar();
    }

    @JavascriptInterface
    public String resultado() {
        String r = ManosNexa.ultimo;
        ManosNexa.ultimo = "";
        return r == null ? "" : r;
    }

    @Override
    public void paso(String texto) {
        try { avisar("manos-paso", new JSONObject().put("texto", texto)); } catch (Exception ignorada) { /* claves fijas */ }
    }

    @Override
    public void fin(JSONObject resultado) {
        avisar("manos-fin", resultado);
    }
}
