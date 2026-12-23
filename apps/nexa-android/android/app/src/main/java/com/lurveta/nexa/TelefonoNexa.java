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
    static final int PERMISO_CONTACTOS = 4713, PERMISO_ESCUCHA = 4714, PERMISO_EMERGENCIA = 4715, PERMISO_UBICACION_SIEMPRE = 4716, PERMISO_CAMARA = 4717, ELEGIR_CONTACTO = 4720;
    static final String[] PERMISOS_LLAMADAS = { Manifest.permission.READ_CONTACTS, Manifest.permission.CALL_PHONE, Manifest.permission.READ_PHONE_STATE, Manifest.permission.READ_CALL_LOG, Manifest.permission.ANSWER_PHONE_CALLS };

    private boolean todosLosDeLlamadas() {
        for (String p : PERMISOS_LLAMADAS) if (!permitido(p)) return false;
        return true;
    }
    private final Activity actividad;
    private final WebView web;

    TelefonoNexa(Activity actividad, WebView web) {
        this.actividad = actividad;
        this.web = web;
        ManosNexa.oyente = this;
        if (Ajustes.avisos(actividad)) AvisosNexa.programar(actividad);
        if (Ajustes.escucha(actividad) && permitido(Manifest.permission.RECORD_AUDIO)) EscuchaNexa.encender(actividad);   // se reanuda al abrir la app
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
                .put("contactos", todosLosDeLlamadas())
                .put("flotante", Ajustes.flotante(actividad))
                .put("escucha", Ajustes.escucha(actividad) && EscuchaNexa.viva != null)
                .put("conversa", Ajustes.conversa(actividad))
                .put("sonidos", Ajustes.sonidos(actividad))
                .put("interrumpir", Ajustes.interrumpir(actividad))
                .put("mensajes", MensajesNexa.permitido(actividad))
                .put("camara", permitido(Manifest.permission.CAMERA))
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

    private boolean permitido(String permiso) {
        return actividad.checkSelfPermission(permiso) == android.content.pm.PackageManager.PERMISSION_GRANTED;
    }

    /** Lo que se escribe o se dicta en el modo teléfono: orden directa, pregunta o tarea para Nexa. */
    /** Las órdenes de ejemplo, de la lista única de capacidades (para la ayuda de la app). */
    @JavascriptInterface
    public String capacidades() {
        return Capacidades.ayuda();
    }

    @JavascriptInterface
    public boolean pedir(String texto) {
        ManosNexa m = ManosNexa.viva;
        if (m == null) return false;
        m.paraPanel = false;
        return m.pedir(texto);
    }

    // Contactos: para «envíale a mamá por WhatsApp…»
    @JavascriptInterface
    public void pedirContactos() {
        // Contactos (escribirle o llamar a alguien por su nombre) y teléfono (marcar, saber quién llama y contestar por voz)
        final java.util.List<String> faltan = new java.util.ArrayList<>();
        for (String p : PERMISOS_LLAMADAS) if (!permitido(p)) faltan.add(p);
        if (faltan.isEmpty()) { permiso(PERMISO_CONTACTOS, true); return; }
        actividad.runOnUiThread(() -> actividad.requestPermissions(faltan.toArray(new String[0]), PERMISO_CONTACTOS));
    }

    @JavascriptInterface
    public void flotante(boolean si) {
        Ajustes.flotante(actividad, si);
        ManosNexa m = ManosNexa.viva;
        if (m != null) m.flotante(si);
    }

    /** Abre la pantalla de Android donde la persona le da (o le quita) a Nexa el acceso a las notificaciones, para leerle los mensajes. */
    @JavascriptInterface
    public void ajustesMensajes() {
        actividad.runOnUiThread(() -> {
            try { actividad.startActivity(new Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS)); }
            catch (Exception e) { ajustesApp(); }
        });
    }

    /** Pide el permiso de la cámara: para decir de cuánto es un billete, leer un papel o contar qué hay al frente. */
    @JavascriptInterface
    public void pedirCamara() {
        if (permitido(Manifest.permission.CAMERA)) { permiso(PERMISO_CAMARA, true); return; }
        actividad.runOnUiThread(() -> actividad.requestPermissions(new String[] { Manifest.permission.CAMERA }, PERMISO_CAMARA));
    }

    // ── Emergencia ──────────────────────────────────────────────────────────────
    /** Los contactos de emergencia (sin el número entero: solo cómo termina), el disparador de volumen y qué permisos faltan. */
    @JavascriptInterface
    public String emergencia() {
        try {
            org.json.JSONArray l = new org.json.JSONArray();
            for (String[] k : EmergenciaNexa.contactos(actividad)) l.put(new JSONObject().put("nombre", k[0]).put("fin", EmergenciaNexa.cola4(k[1])));
            boolean ubica = permitido(Manifest.permission.ACCESS_FINE_LOCATION) || permitido(Manifest.permission.ACCESS_COARSE_LOCATION);
            return new JSONObject().put("contactos", l).put("maximo", EmergenciaNexa.MAXIMO).put("boton", Ajustes.emergenciaBoton(actividad))
                .put("llamar", permitido(Manifest.permission.CALL_PHONE)).put("sms", permitido(Manifest.permission.SEND_SMS)).put("ubicacion", ubica)
                .put("siempre", ubica && (Build.VERSION.SDK_INT < 29 || permitido(Manifest.permission.ACCESS_BACKGROUND_LOCATION))).toString();
        } catch (Exception e) {
            return "{}";
        }
    }

    private void avisarEmergencia(String dicho) {
        try { avisar("emergencia", new JSONObject().put("dicho", dicho == null ? "" : dicho)); } catch (Exception ignorada) { /* claves fijas */ }
    }

    /** Abre la agenda del teléfono para elegir un contacto. Android entrega solo el que la persona toque: no hace falta el permiso de Contactos. */
    @JavascriptInterface
    public void emergenciaAgregar() {
        actividad.runOnUiThread(() -> {
            try { actividad.startActivityForResult(new Intent(Intent.ACTION_PICK, android.provider.ContactsContract.CommonDataKinds.Phone.CONTENT_URI), ELEGIR_CONTACTO); }
            catch (Exception e) { avisarEmergencia("Este teléfono no tiene una agenda de contactos que pueda abrir."); }
        });
    }

    /** Lo llama MainActivity con el contacto que la persona tocó en la agenda. */
    void contactoElegido(Uri contacto) {
        if (contacto == null) return;
        String nombre = "", numero = "";
        try (android.database.Cursor c = actividad.getContentResolver().query(contacto, new String[] { android.provider.ContactsContract.CommonDataKinds.Phone.DISPLAY_NAME, android.provider.ContactsContract.CommonDataKinds.Phone.NUMBER }, null, null, null)) {
            if (c != null && c.moveToFirst()) { nombre = String.valueOf(c.getString(0)); numero = String.valueOf(c.getString(1)); }
        } catch (Exception ignorada) { /* sin acceso a ese contacto */ }
        avisarEmergencia(numero.isEmpty() ? "No pude leer ese contacto." : EmergenciaNexa.agregar(actividad, nombre, numero));
    }

    @JavascriptInterface
    public void emergenciaQuitar(String nombre) { avisarEmergencia(EmergenciaNexa.quitar(actividad, nombre)); }

    @JavascriptInterface
    public void emergenciaPrincipal(String nombre) { avisarEmergencia(EmergenciaNexa.principal(actividad, nombre)); }

    @JavascriptInterface
    public void emergenciaBoton(boolean si) { Ajustes.emergenciaBoton(actividad, si); }

    /** Pide llamar, enviar SMS y ubicación. La ubicación «todo el tiempo» Android la pide aparte, después (emergenciaSiempre). */
    @JavascriptInterface
    public void emergenciaPermisos() {
        java.util.List<String> faltan = new java.util.ArrayList<>();
        for (String p : new String[] { Manifest.permission.CALL_PHONE, Manifest.permission.SEND_SMS, Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.ACCESS_COARSE_LOCATION, Manifest.permission.READ_CALL_LOG, Manifest.permission.READ_PHONE_STATE })
            if (!permitido(p)) faltan.add(p);
        if (faltan.isEmpty()) { avisarEmergencia(""); return; }
        actividad.runOnUiThread(() -> actividad.requestPermissions(faltan.toArray(new String[0]), PERMISO_EMERGENCIA));
    }

    @JavascriptInterface
    public void emergenciaSiempre() {
        if (Build.VERSION.SDK_INT < 29 || permitido(Manifest.permission.ACCESS_BACKGROUND_LOCATION)) { avisarEmergencia(""); return; }
        actividad.runOnUiThread(() -> actividad.requestPermissions(new String[] { Manifest.permission.ACCESS_BACKGROUND_LOCATION }, PERMISO_UBICACION_SIEMPRE));
    }

    void permisoEmergencia() { avisarEmergencia(""); }

    /** Ajustes de la conversación por voz: "conversa" (seguir oyendo entre órdenes), "sonidos" (tonos) e "interrumpir" (callarla hablándole). */
    @JavascriptInterface
    public void voz(String cual, boolean si) {
        if ("conversa".equals(cual)) Ajustes.conversa(actividad, si);
        else if ("sonidos".equals(cual)) Ajustes.sonidos(actividad, si);
        else if ("interrumpir".equals(cual)) Ajustes.interrumpir(actividad, si);
    }

    // «Di nexa»: micrófono siempre encendido (EscuchaNexa)
    @JavascriptInterface
    public void escucha(boolean si) {
        if (!si) { EscuchaNexa.apagar(actividad); permiso(PERMISO_ESCUCHA, false); return; }
        if (permitido(Manifest.permission.RECORD_AUDIO)) { permiso(PERMISO_ESCUCHA, true); return; }
        actividad.runOnUiThread(() -> actividad.requestPermissions(new String[] { Manifest.permission.RECORD_AUDIO }, PERMISO_ESCUCHA));
    }

    void permiso(int cual, boolean concedido) {
        if (cual == PERMISO_ESCUCHA && concedido) EscuchaNexa.encender(actividad);
        if (cual == PERMISO_CONTACTOS) {
            concedido = permitido(Manifest.permission.READ_CONTACTS);     // los de teléfono pueden faltar: entonces deja el número en el marcador y no anuncia llamadas
            if (ManosNexa.viva != null) ManosNexa.viva.revisarLlamadas();
        }
        try { avisar("telefono-permiso", new JSONObject().put("cual", cual == PERMISO_ESCUCHA ? "escucha" : cual == PERMISO_CAMARA ? "camara" : "contactos").put("ok", concedido)); } catch (Exception ignorada) { /* claves fijas */ }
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
