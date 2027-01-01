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

import org.json.JSONArray;
import org.json.JSONObject;

// Lo que la interfaz puede pedirle al teléfono además de la voz: avisos de Lurveta y las «manos» (ManosNexa).
// Se expone como window.NexaTelefono. Los avisos vuelven por window.__nexaNativo(evento, datos).
public class TelefonoNexa implements ManosNexa.Oyente {
    static final int PERMISO_CONTACTOS = 4713, PERMISO_ESCUCHA = 4714, PERMISO_EMERGENCIA = 4715, PERMISO_UBICACION_SIEMPRE = 4716, PERMISO_CAMARA = 4717, PERMISO_CALENDARIO = 4718, PERMISO_UBICACION = 4719, ELEGIR_CONTACTO = 4720;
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
        String enlace = i == null || !Intent.ACTION_VIEW.equals(i.getAction()) ? "" : String.valueOf(i.getDataString()), compra = Compra.vuelta(enlace);
        if (!compra.isEmpty()) {      // volvió de la ventana de pago: solo dice cuál compra mirar, nunca que esté pagada
            CompraNexa.volvio();
            Registro.i("ManosNexa", "compra: volvió de la ventana de pago; se le pregunta al servidor");
            i.setData(null);
            try { avisar("compra-vuelta", new JSONObject().put("id", compra).put("no", Compra.dijoQueNo(enlace))); } catch (Exception ignorada) { /* claves fijas */ }
            return;
        }
        String abrir = i == null ? null : i.getStringExtra("abrir");
        if (abrir == null) return;
        Ajustes.pendiente(actividad, abrir);
        avisar("pendiente", null);
    }

    private void avisar(String evento, JSONObject datos) {
        final String js = "window.__nexaNativo&&window.__nexaNativo(" + JSONObject.quote(evento) + "," + (datos == null ? "{}" : datos.toString()) + ")";
        web.post(() -> web.evaluateJavascript(js, null));
    }

    // ── 0.6.10: Lectura clara y tamaño de letra ──
    @JavascriptInterface
    public String lectura() { return "{\"si\":" + LecturaNexa.clara(actividad) + ",\"tam\":" + LecturaNexa.tamano(actividad) + "}"; }
    @JavascriptInterface
    public void lecturaClara(boolean si) { LecturaNexa.clara(actividad, si); }
    @JavascriptInterface
    public void tamanoLetra(int i) { LecturaNexa.tamano(actividad, i); }
    /** «No veo bien», dicho en la app sin el servicio de accesibilidad: es de la propia app y se hace igual. */
    @JavascriptInterface
    public String pideLectura(String clara, String letra, String segun) { return LecturaNexa.pide(actividad, clara, letra, segun); }
    /** Cerró la ventana de pago y Nexa está delante otra vez: la página le pregunta al servidor cómo quedó. */
    void volvioSinEnlace() { Registro.i("ManosNexa", "compra: la ventana de pago ya no está; se le pregunta al servidor"); avisar("pendiente", null); }
    void lecturaCambio() { avisar("lectura", null); }

    // ── Sesión (para la parte nativa) ───────────────────────────────────────────
    /** 0.6, punto 27: con la contraseña o el código a la vista, Android no deja capturar ni grabar la pantalla de Nexa. */
    @JavascriptInterface
    public void seguro(final boolean si) {
        actividad.runOnUiThread(() -> {
            try {
                if (si) actividad.getWindow().addFlags(android.view.WindowManager.LayoutParams.FLAG_SECURE);
                else actividad.getWindow().clearFlags(android.view.WindowManager.LayoutParams.FLAG_SECURE);
            } catch (Exception ignorada) { /* sin ventana */ }
        });
    }

    @JavascriptInterface
    public void sesion(String token, String usuario) {
        Ajustes.sesion(actividad, token, usuario);
    }

    /** La sesión guardada (cifrada en el teléfono). La interfaz ya no guarda una copia suya. */
    @JavascriptInterface
    public String sesionGuardada() {
        try { return new JSONObject().put("token", Ajustes.token(actividad)).put("usuario", Ajustes.usuario(actividad)).toString(); } catch (Exception e) { return "{}"; }
    }

    @JavascriptInterface
    public void cerrarSesion() { salir(actividad); }

    // ── 0.7, lámina 9: los Términos ──────────────────────────────────────────────────────────────────────
    /** La versión aceptada en esta sesión ("" si falta). */
    @JavascriptInterface
    public String terminos() { return TerminosNexa.guardada(actividad); }
    /** Solo después de que el servidor respondió bien al POST, o de que el GET dijo que la cuenta ya aceptó. "" la olvida. */
    @JavascriptInterface
    public void terminosGuardar(String version) { TerminosNexa.guardar(actividad, version); }
    /** Arma o desarma la tecla de volumen de la pantalla de los Términos. */
    @JavascriptInterface
    public void terminosTecla(boolean si) { TerminosNexa.armar(actividad, si, this::avisar); }
    /** La pantalla de los Términos se abrió o se fue: mientras está, Nexa no acepta por la persona. */
    @JavascriptInterface
    public void terminosPantalla(boolean si) { TerminosNexa.pantalla(si); }
    /** { lector, volumenCero } */
    @JavascriptInterface
    public String terminosEstado() {
        try { return new JSONObject().put("lector", TerminosNexa.lector(actividad)).put("volumenCero", TerminosNexa.volumenCero(actividad)).toString(); } catch (Exception e) { return "{}"; }
    }
    @JavascriptInterface
    public void terminosVibra() { TerminosNexa.vibraDos(actividad); }
    /** «Si estás en peligro, el número de tu país es el 123.», para los avisos que dejan sin respuesta. */
    @JavascriptInterface
    public String avisoEmergencia() { String a = ApoyoNexa.aviso(actividad); VozPropia.dijo(a, android.os.SystemClock.uptimeMillis()); return a; }      // va a quedar escrito: TalkBack puede leerlo en voz alta
    /** Abre el marcador con el primer contacto de emergencia o la línea de emergencias. Devuelve lo que se dice. */
    @JavascriptInterface
    public String pedirAyuda() { final String[] r = { "" }; java.util.concurrent.CountDownLatch l = new java.util.concurrent.CountDownLatch(1); actividad.runOnUiThread(() -> { r[0] = TerminosNexa.pedirAyuda(actividad); l.countDown(); }); try { l.await(3, java.util.concurrent.TimeUnit.SECONDS); } catch (InterruptedException ignorada) { /* sigue */ } return r[0]; }
    /**
     * Respuesta de ayuda dentro de la app: la misma de la voz, aquí mismo y sin servidor. Sale en la tarjeta de apoyo. Devuelve
     * { texto, dicho } (dicho: Nexa ya lo dice en voz alta), o "" si no es de ayuda. No anota ni registra la frase.
     */
    @JavascriptInterface
    public String ayuda(String texto, boolean porVoz) {
        try {
            ManosNexa m = ManosNexa.viva; ApoyoActivity.alHablar = () -> avisar("apoyo-habla", null);
            if (m != null) return (porVoz ? m.apoyoDijo(texto) : m.apoyoContesta(texto)) ? new JSONObject().put("texto", "").put("dicho", true).toString() : "";
            String caso = Apoyo.caso(texto); if (caso.startsWith("recado")) { ApoyoActivity.mostrar(actividad, ApoyoNexa.primero(actividad, caso), true); return ""; }
            return enTarjeta(ApoyoNexa.oye(actividad, texto));
        } catch (Exception x) { return ""; }
    }
    /** Lo mismo cuando la frase la reconoció el servidor: `r` es su respuesta entera. */
    @JavascriptInterface
    public String ayudaServidor(String r, boolean porVoz) {
        try {
            JSONObject j = new JSONObject(r); ManosNexa m = ManosNexa.viva; ApoyoActivity.alHablar = () -> avisar("apoyo-habla", null);
            if (m != null) return m.apoyoServidor(j, porVoz) ? new JSONObject().put("texto", "").put("dicho", true).toString() : "";
            return enTarjeta(ApoyoNexa.delServidor(actividad, j.optJSONObject("ayuda"), j.optString("texto")));
        } catch (Exception x) { return ""; }
    }
    /** Por dónde va el caso y el país, para mandárselo al servidor. */
    @JavascriptInterface
    public String ayudaPide() { return ApoyoNexa.paraServidor(actividad, true).toString(); }
    private String enTarjeta(AyudaCaso.Paso p) throws org.json.JSONException {
        if (p == null) return ""; ApoyoActivity.mostrar(actividad, p, true); if (p.marcar != null) ApoyoNexa.marcador(actividad, p.marcar);
        return new JSONObject().put("texto", p.texto).put("dicho", false).toString();
    }
    /** «Escribir a Lurveta»: abre el correo con la dirección que dio el servidor. La persona escribe y envía. */
    @JavascriptInterface
    public boolean terminosCorreo(String correo) {
        if (correo == null || !correo.matches("^[A-Za-z0-9._%+-]{1,64}@[A-Za-z0-9.-]{1,120}\\.[A-Za-z]{2,12}$")) return false;
        try { actividad.startActivity(new android.content.Intent(android.content.Intent.ACTION_SENDTO, android.net.Uri.parse("mailto:" + correo)).putExtra(android.content.Intent.EXTRA_SUBJECT, "Mis datos en Lurveta")); return true; }
        catch (Exception e) { return false; }
    }
    /** El documento en párrafos; responde por el evento «terminos-documento». */
    @JavascriptInterface
    public void terminosDocumento(String id) { TerminosNexa.armar(actividad, false, this::avisar); TerminosNexa.documento(actividad, id); }

    /**
     * ¿La interfaz y la parte nativa hablan con el mismo servidor? En la versión final, siempre. En la de prueba, la parte
     * nativa puede apuntar al servidor de mentira mientras la interfaz sigue en api.lurveta.com: entonces un «tu sesión
     * terminó» que reciba la interfaz es de otro servidor y no debe borrar la sesión del teléfono.
     */
    @JavascriptInterface
    public boolean mismoServidor() { return Ajustes.API.equals(Ajustes.api(actividad)); }

    // ── La versión pública (0.7): canal, compra de un plan y borrar lo que sabe ─────────────────────────────────
    /** ¿Es la versión pública? La interfaz muestra ahí los planes, la elección del micrófono y «Tus datos». */
    @JavascriptInterface
    public boolean publica() { return BuildConfig.PUBLICA; }

    /** Abre la ventana de Mercado Pago o PayPal encima de Nexa. false si no se pudo. */
    @JavascriptInterface
    public boolean abrirPago(final String url, final String id) {
        final java.util.concurrent.FutureTask<Boolean> t = new java.util.concurrent.FutureTask<>(() -> CompraNexa.abrir(actividad, url, id));
        actividad.runOnUiThread(t);
        try { return t.get(5, java.util.concurrent.TimeUnit.SECONDS); } catch (Exception e) { return false; }
    }
    /** La compra que quedó en camino, para retomarla al abrir la app. */
    @JavascriptInterface
    public String compraPendiente() { return CompraNexa.pendiente(actividad); }
    @JavascriptInterface
    public void compraVista() { CompraNexa.olvidar(actividad); }

    /** Borra lo de esta cuenta en el teléfono y en Lurveta. Al terminar avisa «datos-borrados» con lo que pasó de verdad. */
    @JavascriptInterface
    public void borrarDatos() {
        new Thread(() -> {
            boolean cuenta = false;
            try { int st = Red.pedir(actividad, "DELETE", "/nexus/datos", null, 20000).status; cuenta = st >= 200 && st < 300; } catch (Exception ignorada) { /* sin conexión: se dice */ }
            ManosNexa m = ManosNexa.viva;
            if (m != null) m.olvidarTodo(); else DatosNexa.borrar(actividad);
            try { avisar("datos-borrados", new JSONObject().put("cuenta", cuenta)); } catch (Exception ignorada) { /* claves fijas */ }
        }, "nexa-borrar").start();
    }

    /** 0.6.7: la versión instalada (versionCode), para que el servidor sepa si esta app ya no se puede usar. */
    @JavascriptInterface
    public int version() { return ActualizarNexa.instalada(actividad); }

    /** 0.6.7: el servidor dijo «actualización requerida» (426): se guarda y se muestra la ventana de actualizar. */
    @JavascriptInterface
    public void actualizacionRequerida(String json) { ActualizarNexa.alRechazo(actividad, json); }

    /**
     * Cerrar la sesión de verdad: se borra del teléfono de inmediato y se le avisa al servidor para que ese pase deje de
     * valer (POST /auth/logout). Sin internet se borra igual la del teléfono.
     */
    static void salir(final android.content.Context c) {
        final android.content.Context app = c.getApplicationContext();
        final String token = Ajustes.token(app);
        Ajustes.sesion(app, "", "");
        AvisosNexa.apagar(app);
        ManosNexa m = ManosNexa.viva;
        if (m != null) m.parar();
        if (token.isEmpty()) return;
        new Thread(() -> {
            int estado = Red.salir(app, token);
            Registro.i("ManosNexa", "sesión: cerrada en el teléfono; el servidor respondió " + estado);
        }, "nexa-salir").start();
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
                .put("lector", lectorDePantalla())
                .put("ocupado", m != null && m.ocupado())
                .put("contactos", todosLosDeLlamadas())
                .put("flotante", Ajustes.flotante(actividad))
                // 0.6.3: el interruptor muestra lo que la persona eligió; si de verdad está oyendo va aparte
                .put("escucha", Ajustes.escucha(actividad))
                .put("oyendo", ManosNexa.viva != null ? ManosNexa.viva.oyendoNexa() : Ajustes.escucha(actividad) && OidoClave.activo != null)
                .put("oido", ManosNexa.viva == null ? "" : ManosNexa.viva.oidoNota())
                .put("oidoCorto", m != null ? m.oidoCorto() : Ajustes.escucha(actividad) && !manosEnAjustes() ? "Falta la accesibilidad: sin ella no te oigo, y el micrófono queda cerrado" : "")
                .put("oidoFalla", ManosNexa.viva == null ? "" : ManosNexa.viva.oidoUltimaFalla())
                .put("conversa", Ajustes.conversa(actividad))
                .put("sonidos", Ajustes.sonidos(actividad))
                .put("interrumpir", Ajustes.interrumpir(actividad))
                .put("mensajes", MensajesNexa.permitido(actividad))
                .put("camara", permitido(Manifest.permission.CAMERA))
                .put("calendario", RecordatoriosNexa.conCalendario(actividad))
                .put("ubicacion", permitido(Manifest.permission.ACCESS_FINE_LOCATION) || permitido(Manifest.permission.ACCESS_COARSE_LOCATION))
                .put("microfono", permitido(Manifest.permission.RECORD_AUDIO))
                .put("whatsapp", instalada("com.whatsapp")).put("negocio", instalada("com.whatsapp.w4b"))
                .toString();
        } catch (Exception e) {
            Registro.w("ManosNexa", "estado: no se pudo leer", e);      // vacío, la página creería que no tiene ningún permiso
            return "{}";
        }
    }

    private boolean instalada(String paquete) {
        try { actividad.getPackageManager().getPackageInfo(paquete, 0); return true; } catch (Exception e) { return false; }
    }

    private boolean manosEnAjustes() {
        String lista = Settings.Secure.getString(actividad.getContentResolver(), Settings.Secure.ENABLED_ACCESSIBILITY_SERVICES);
        return lista != null && lista.contains(new ComponentName(actividad, ManosNexa.class).flattenToString());
    }

    /** ¿Hay un lector de pantalla encendido (TalkBack)? Lee en voz alta los botones, y el micrófono podría oírlo. */
    private boolean lectorDePantalla() {
        android.view.accessibility.AccessibilityManager am = (android.view.accessibility.AccessibilityManager) actividad.getSystemService(android.content.Context.ACCESSIBILITY_SERVICE);
        return am != null && am.isTouchExplorationEnabled();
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
        OfertaNexa.alDia(actividad);
        return Capacidades.ayuda();
    }

    @JavascriptInterface
    public boolean pedir(String texto) {
        ManosNexa m = ManosNexa.viva;
        if (m == null) return false;
        m.paraPanel = false;
        return m.pedir(texto);
    }

    /**
     * Lo que Nexa entiende sola de una frase, sin hacer nada: { pasos: [...] } si es una orden directa, { pregunta: true } si
     * es algo para conversar, o {} si hay que pensarlo. La app lo usa para mostrar «antes de enviar» y los pasos de la orden.
     */
    @JavascriptInterface
    public String entender(String texto) {
        try {
            String local = Ordenes.entender(texto == null ? "" : texto);
            if (local != null) return new JSONObject().put("pasos", new JSONArray(local)).toString();
            if (Ordenes.esPregunta(texto)) return "{\"pregunta\":true}";
        } catch (Exception ignorada) { /* cae abajo */ }
        return "{}";
    }

    /** A quién le llegaría un mensaje para ese nombre: { nombre, fin }, { varios, contactos } o {}. No sale el número entero. */
    @JavascriptInterface
    public String persona(String nombre, String app) {
        ManosNexa m = ManosNexa.viva;
        return m == null || nombre == null ? "{}" : m.persona(nombre, app == null ? "" : app);
    }

    // Pantallas 2-5 y 3-4: lo que Nexa aprendió de cada persona (solo en el teléfono)
    @JavascriptInterface
    public String aprendido() {
        org.json.JSONArray l = Ajustes.aprendido(actividad);
        // punto 34: también sus costumbres (la app, la hora y cuántos días la vio; nada más)
        try {
            Costumbres c = ManosNexa.costumbres(actividad);
            java.util.Calendar k = java.util.Calendar.getInstance();
            int hoy = (int) ((k.getTimeInMillis() + k.get(java.util.Calendar.ZONE_OFFSET) + k.get(java.util.Calendar.DST_OFFSET)) / 86400000L);
            for (String x : c.conocidas(hoy)) l.put(new JSONObject().put("clave", x).put("nombre", c.nombre(x)).put("que", "costumbre").put("valor", c.estado(x))
                .put("hora", Costumbres.hora(x)).put("dias", c.dias(x, hoy + 1)).put("cuando", c.desde(x)));
        } catch (Exception ignorada) { /* sin costumbres */ }
        return l.toString();
    }
    @JavascriptInterface
    public void olvidar(String que, String clave) {
        if (que == null || clave == null) return;
        if ("costumbre".equals(que)) { Costumbres c = ManosNexa.costumbres(actividad); c.olvidar(clave); ManosNexa.guardar(actividad, c); return; }
        Ajustes.olvidar(actividad, que, clave);
    }
    @JavascriptInterface
    public String cambiarApp(String clave) { return clave == null ? "" : Ajustes.cambiarApp(actividad, clave); }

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

    /** Las rutinas, para la pantalla de la app: [{ nombre, hace, fabrica }]. */
    @JavascriptInterface
    public String rutinas() {
        JSONArray a = new JSONArray();
        try { for (Rutinas.R r : RutinasNexa.cargar(actividad)) a.put(new JSONObject().put("nombre", r.nombre).put("hace", Rutinas.queHace(r)).put("fabrica", r.fabrica)); } catch (Exception ignorada) { /* claves fijas */ }
        return a.toString();
    }

    @JavascriptInterface
    public boolean rutinaBorrar(String nombre) {
        java.util.List<Rutinas.R> todas = RutinasNexa.cargar(actividad);
        Rutinas.R r = Rutinas.buscarEn(todas, nombre);
        if (r == null) return false;
        todas.remove(r);
        RutinasNexa.guardar(actividad, todas);
        return true;
    }

    @JavascriptInterface
    public void rutinasRestaurar() { RutinasNexa.restaurar(actividad); }

    /** Pide el permiso de ubicación: para «¿dónde estoy?», guardar lugares y abrir la ruta a un sitio. */
    @JavascriptInterface
    public void pedirUbicacion() {
        if (UbicacionNexa.permitida(actividad)) { permiso(PERMISO_UBICACION, true); return; }
        actividad.runOnUiThread(() -> actividad.requestPermissions(new String[] { Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.ACCESS_COARSE_LOCATION }, PERMISO_UBICACION));
    }

    /** Los lugares guardados («casa», «trabajo»), para la pantalla de la app: [{ nombre, direccion, punto }]. Las coordenadas no salen del teléfono. */
    @JavascriptInterface
    public String lugares() {
        JSONArray a = new JSONArray();
        try { for (Lugares.L l : UbicacionNexa.leer(actividad)) a.put(new JSONObject().put("nombre", l.nombre).put("direccion", l.direccion.isEmpty() ? "" : Lugares.leida(l.direccion)).put("punto", l.punto)); } catch (Exception ignorada) { /* claves fijas */ }
        return a.toString();
    }

    @JavascriptInterface
    public boolean lugarBorrar(String nombre) { return UbicacionNexa.quitar(actividad, nombre) != null; }

    /** Cómo se mueve la persona («caminando», «carro», «bus», «bici» o "" para que Nexa pregunte la próxima vez). */
    @JavascriptInterface
    public String modoViaje() { return Ajustes.modoViaje(actividad); }

    @JavascriptInterface
    public void modoViaje(String modo) { Ajustes.modoViaje(actividad, modo == null || !modo.matches("caminando|carro|bus|bici") ? "" : modo); }

    /** Pide el permiso del calendario: para dejar ahí también las citas que se le dictan a Nexa. */
    @JavascriptInterface
    public void pedirCalendario() {
        if (RecordatoriosNexa.conCalendario(actividad)) { permiso(PERMISO_CALENDARIO, true); return; }
        actividad.runOnUiThread(() -> actividad.requestPermissions(new String[] { Manifest.permission.READ_CALENDAR, Manifest.permission.WRITE_CALENDAR }, PERMISO_CALENDARIO));
    }

    // ── Recordatorios (para las pantallas: la lista, borrar uno, marcarlo listo o dejarlo para después) ──
    @JavascriptInterface
    public String recordatorios() {
        try {
            JSONArray a = new JSONArray();
            java.util.List<Recordatorios.R> l = RecordatoriosNexa.leer(actividad);
            l.sort((x, y) -> Long.compare(x.cuando, y.cuando));
            for (Recordatorios.R r : l) { JSONObject o = ManosNexa.recVisto(r); if (o != null) a.put(o); }
            return a.toString();
        } catch (Exception e) {
            return "[]";
        }
    }

    @JavascriptInterface
    public void recordatorioBorrar(String id) {
        Recordatorios.R r = RecordatoriosNexa.quitar(actividad, id);
        if (r != null) { RecordatoriosNexa.ultimoBorrado = r; RecordatoriosNexa.ultimoGuardado = ""; RecordatoriosNexa.ultimoCambio = System.currentTimeMillis(); }
    }

    /** La pantalla «cambiar la hora»: mismo día, otra hora; en una cita, también cuántos minutos antes avisa (-1 lo deja igual). */
    @JavascriptInterface
    public boolean recordatorioCambiar(String id, int hora, int minuto, int antes) { return RecordatoriosNexa.cambiar(actividad, id, hora, minuto, antes); }

    @JavascriptInterface
    public boolean recordatorioDeshacer() {
        Recordatorios.R b = RecordatoriosNexa.ultimoBorrado;
        if (b == null) return false;
        RecordatoriosNexa.restaurar(actividad, b);
        RecordatoriosNexa.ultimoBorrado = null;
        return true;
    }

    /** Lámina 12: lo que Nexa hace sola, para su pantalla; prender, apagar o quitar una. */
    // Lámina 14: «Tus encargos». Lo guardado sale al momento; `encargosMirar` le pregunta al servidor y avisa con «encargos»
    @JavascriptInterface
    public String encargos() { JSONObject o = EncargosNexa.vista(actividad); return o == null ? "{\"encargos\":[]}" : o.toString(); }
    @JavascriptInterface
    public String encargo(String id) { JSONObject o = EncargosNexa.uno(actividad, id); return o == null ? "{}" : o.toString(); }
    @JavascriptInterface
    public void encargosMirar() { new Thread(() -> { boolean si = EncargosNexa.mirar(actividad); try { avisar("encargos", new JSONObject().put("red", si)); } catch (Exception ignorada) { /* claves fijas */ } }, "nexa-encargos").start(); }
    @JavascriptInterface
    public void encargoTocar(String id, String que) { new Thread(() -> avisar("encargo-tocado", EncargosNexa.tocar(actividad, id, que)), "nexa-encargos").start(); }

    // Láminas 18 a 20: «Mis creaciones» se abre en su pantalla
    @JavascriptInterface
    public void creaciones() { new Thread(() -> CreacionesNexa.mirar(actividad), "nexa-creaciones").start(); CreacionActivity.abrir(actividad, "mias", ""); }
    /** Pedida desde la app sin «las manos» encendidas: se hace igual y lo que Nexa diría llega con «creacion». */
    @JavascriptInterface
    public void crear(final String paso) { new Thread(() -> { try { JSONObject a = new JSONObject(paso); if (!Creaciones.TIPO.equals(a.optString("tipo"))) return; ManosNexa.Hecho h = CreacionesNexa.hacer(actividad, null, a); avisar("creacion", new JSONObject().put("ok", h.ok).put("texto", h.texto)); } catch (Exception e) { Registro.w("ManosNexa", "creaciones: desde la app", e); } }, "nexa-creaciones").start(); }
    @JavascriptInterface
    public int hayCreaciones() { return CreacionesNexa.lista(actividad).length(); }

    @JavascriptInterface
    public boolean haySolas() { return OfertaNexa.hay(actividad, "rutinas_solas") || !AutomaticasNexa.leer(actividad).isEmpty(); }
    @JavascriptInterface
    public String solas() { JSONObject o = AutomaticasNexa.vistas(actividad); return o == null ? "{\"solas\":[]}" : o.toString(); }
    @JavascriptInterface
    public boolean solaPoner(String id, boolean activa) { return AutomaticasNexa.poner(actividad, id, activa, false); }
    @JavascriptInterface
    public boolean solaBorrar(String id) { return AutomaticasNexa.poner(actividad, id, false, true); }

    /** Lurveta OS como inicio: «» si esta versión no lo trae (la pública), «apagado» o «puesto». */
    @JavascriptInterface
    public String inicioOs() { return InicioNexa.como(actividad); }
    /** Lo abre. Ponerlo de inicio lo decide la persona allá, con la ventana de Android. */
    @JavascriptInterface
    public boolean abrirInicioOs() { return InicioNexa.abrir(actividad); }
    /** ¿Trae la cámara con la mano (la realidad aumentada de prueba)? En la pública, no. */
    @JavascriptInterface
    public boolean manoOs() { InicioNexa.mirar(actividad); return OrdenInicio.hayMano; }
    @JavascriptInterface
    public boolean abrirManoOs() { return InicioNexa.hacer(actividad, "mano").ok; }

    /** Lámina 10: «Pagos de diciembre». */
    @JavascriptInterface
    public String pagos(String rango) { JSONObject o = ManosNexa.pagosVistos(actividad, rango == null || rango.isEmpty() ? "mes" : rango); return o == null ? "{}" : o.toString(); }

    /** «Ya lo pagué» tocado en la lista: cierra esa vez y vuelve en la próxima. Nexa no paga nada. Devuelve lo que se dice. */
    @JavascriptInterface
    public String recordatorioPagado(String id) {
        for (Recordatorios.R r : RecordatoriosNexa.leer(actividad)) if (r.id.equals(id)) { String como = RecordatoriosNexa.cerrar(actividad, r); return Pagos.cerrado(r, como, System.currentTimeMillis(), java.util.TimeZone.getDefault()); }
        return "";
    }

    @JavascriptInterface
    public void recordatorioListo(String id) { RecordatoriosNexa.listo(actividad, id); }

    @JavascriptInterface
    public void recordatorioLuego(String id, int minutos) { RecordatoriosNexa.posponer(actividad, id, minutos); }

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
        if (numero.isEmpty()) { avisarEmergencia("No pude leer ese contacto."); return; }
        // Queda aquí hasta que la persona diga «guardar» en la pantalla: a la interfaz solo va el nombre y cómo termina el número
        elegido = new String[] { nombre, numero };
        try { avisar("emergencia-elegido", new JSONObject().put("nombre", nombre).put("fin", EmergenciaNexa.cola4(numero)).put("puesto", EmergenciaNexa.contactos(actividad).size())); } catch (Exception ignorada) { /* claves fijas */ }
    }
    private volatile String[] elegido;                    // { nombre, número } del contacto recién elegido en la agenda, sin guardar todavía

    /** Guarda el contacto que la persona acaba de elegir en la agenda, en el puesto que confirmó en la pantalla (0 es el primero). */
    @JavascriptInterface
    public void emergenciaGuardar(int puesto) {
        String[] k = elegido;
        elegido = null;
        if (k == null) { avisarEmergencia("Elige otra vez el contacto."); return; }
        String dicho = EmergenciaNexa.agregar(actividad, k[0], k[1]);
        if (dicho.startsWith("Listo") && puesto >= 0 && puesto < EmergenciaNexa.contactos(actividad).size() - 1) EmergenciaNexa.mover(actividad, k[0], puesto);
        avisarEmergencia(dicho);
    }

    @JavascriptInterface
    public void emergenciaDescartar() { elegido = null; }

    @JavascriptInterface
    public void emergenciaMover(String nombre, int puesto) { avisarEmergencia(EmergenciaNexa.mover(actividad, nombre, puesto)); }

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

    /** La persona acaba de dar el micrófono: «di nexa» se enciende sola, salvo que ya la hubiera apagado alguna vez. Así la app sirve sin mirar desde el principio. */
    void alDarMicrofono() {
        if (BuildConfig.PUBLICA || Ajustes.escuchaElegida(actividad)) return;      // versión pública: el micrófono siempre encendido lo elige la persona
        permiso(PERMISO_ESCUCHA, true);
    }

    void permiso(int cual, boolean concedido) {
        if (cual == PERMISO_CALENDARIO) concedido = RecordatoriosNexa.conCalendario(actividad);
        if (cual == PERMISO_UBICACION) concedido = UbicacionNexa.permitida(actividad);     // «solo aproximada» también sirve
        if (cual == PERMISO_ESCUCHA && concedido) EscuchaNexa.encender(actividad);
        if (cual == PERMISO_CONTACTOS) {
            concedido = permitido(Manifest.permission.READ_CONTACTS);     // los de teléfono pueden faltar: entonces deja el número en el marcador y no anuncia llamadas
            if (ManosNexa.viva != null) ManosNexa.viva.revisarLlamadas();
        }
        try { avisar("telefono-permiso", new JSONObject().put("cual", cual == PERMISO_ESCUCHA ? "escucha" : cual == PERMISO_CAMARA ? "camara" : cual == PERMISO_CALENDARIO ? "calendario" : cual == PERMISO_UBICACION ? "ubicacion" : "contactos").put("ok", concedido)); } catch (Exception ignorada) { /* claves fijas */ }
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
