package com.lurveta.nexa;

import android.content.Context;
import android.content.SharedPreferences;

// Lo que la parte nativa necesita recordar: la sesión (para revisar avisos y para las tareas en el teléfono
// con la app en segundo plano) y si los avisos están encendidos. Vive en el almacenamiento privado de la app y no
// entra en copias de seguridad (allowBackup=false). Desde la 0.6 la sesión se guarda cifrada (Caja) y la interfaz
// ya no guarda la suya aparte: se la pide a esta parte.
final class Ajustes {
    static final String API = "https://api.lurveta.com";

    // Siempre api.lurveta.com. Solo la versión de prueba (depurable) acepta otro servidor, y solo lo puede
    // fijar PruebaOrden desde adb: sirve para probar en el emulador con un servidor simulado.
    static String api(Context c) {
        if ((c.getApplicationInfo().flags & android.content.pm.ApplicationInfo.FLAG_DEBUGGABLE) == 0) return API;
        String v = p(c).getString("api_prueba", "");
        return v.isEmpty() ? API : v;
    }
    static void apiPrueba(Context c, String v) { p(c).edit().putString("api_prueba", v == null ? "" : v).apply(); }

    private Ajustes() {}

    private static SharedPreferences p(Context c) {
        return c.getApplicationContext().getSharedPreferences("nexa", Context.MODE_PRIVATE);
    }

    private static volatile String tokenVivo;      // la sesión ya abierta, para no ir al almacén de claves en cada petición

    static String token(Context c) {
        String t = tokenVivo;
        if (t != null) return t;
        synchronized (Ajustes.class) {
            if (tokenVivo != null) return tokenVivo;
            SharedPreferences p = p(c);
            String claro = p.getString("token", "");
            if (!claro.isEmpty()) {
                // Venía de la 0.5, en claro: se cifra y el claro se borra. Si no se pudo cifrar, vale solo mientras la app siga viva.
                String cifrado = Caja.cerrar(claro);
                SharedPreferences.Editor e = p.edit().remove("token");
                if (!cifrado.isEmpty()) e.putString("token_c", cifrado);
                e.commit();
                return tokenVivo = claro;
            }
            return tokenVivo = Caja.abrir(p.getString("token_c", ""));
        }
    }
    static String usuario(Context c) { return p(c).getString("usuario", ""); }

    static void sesion(Context c, String token, String usuario) {
        LurvetaNexa.antesDeEntrar(c);
        synchronized (Ajustes.class) {
            String t = token == null ? "" : token;
            // La aceptación de los Términos va con la sesión: otra sesión (o ninguna) la vuelve a consultar. La página vuelve a
            // pasar la misma sesión al abrir; esa no borra nada
            String antes = token(c);   // si la llave del teléfono aún no abre (recién encendido), no cuenta como otra sesión
            boolean otra = t.isEmpty() || !(usuario == null ? "" : usuario).equals(usuario(c)) || !antes.isEmpty() && !t.equals(antes);
            SharedPreferences.Editor e = p(c).edit().remove("token");
            if (otra) e.remove("terminos");
            e.putString("token_c", Caja.cerrar(t)).putString("usuario", usuario == null ? "" : usuario).commit();
            tokenVivo = t;
        }
        if (token != null && !token.isEmpty()) DatosNexa.entro(c, usuario);
    }

    static boolean avisos(Context c) { return p(c).getBoolean("avisos", false); }
    static void avisos(Context c, boolean si) { p(c).edit().putBoolean("avisos", si).apply(); }

    // Segundo (Unix) del aviso más nuevo ya mostrado: lo anterior no se vuelve a avisar
    static long ultimoAviso(Context c) { return p(c).getLong("ultimo_aviso", 0); }
    static void ultimoAviso(Context c, long s) { p(c).edit().putLong("ultimo_aviso", s).apply(); }

    // Botón flotante de Nexa sobre otras apps (encendido por defecto) y «di nexa» (apagado por defecto)
    static boolean flotante(Context c) { return p(c).getBoolean("flotante", true); }
    static void flotante(Context c, boolean si) { p(c).edit().putBoolean("flotante", si).apply(); }
    // Cómo le escribe a cada persona: por cuál WhatsApp y si de tú o de usted. Lo dice o lo elige la persona y se
    // guarda solo en el teléfono, con el nombre del contacto en llano como clave. "" = todavía no se sabe.
    static String appDe(Context c, String contacto) { return p(c).getString("app_de:" + Parecido.compacto(contacto), ""); }
    static void appDe(Context c, String contacto, String app) { recordar(c, "app_de:", contacto, app); }
    static String tratoDe(Context c, String contacto) { return p(c).getString("trato_de:" + Parecido.compacto(contacto), ""); }
    static void tratoDe(Context c, String contacto, String trato) { recordar(c, "trato_de:", contacto, trato); }

    // Con cada dato se guarda también el nombre tal como está en los contactos y cuándo se aprendió, para las pantallas
    // 2-5 («Tu app con cada persona») y 3-4 («Lo que aprendí de ti»). Todo queda en el teléfono.
    private static void recordar(Context c, String que, String contacto, String valor) {
        String k = Parecido.compacto(contacto);
        SharedPreferences.Editor e = p(c).edit().putString(que + k, valor == null ? "" : valor);
        if (valor != null && !valor.isEmpty()) e.putString("nombre_de:" + k, contacto).putLong("cuando_" + que + k, System.currentTimeMillis());
        e.apply();
    }

    /** Lo aprendido de cada persona: [{ clave, nombre, que: "app"|"trato", valor, cuando }]. */
    static org.json.JSONArray aprendido(Context c) {
        org.json.JSONArray l = new org.json.JSONArray();
        try {
            java.util.List<String> claves = new java.util.ArrayList<>(p(c).getAll().keySet());
            java.util.Collections.sort(claves);
            for (String k : claves) {
                String que = k.startsWith("app_de:") ? "app" : k.startsWith("trato_de:") ? "trato" : null;
                if (que == null) continue;
                String v = p(c).getString(k, "");
                if (v.isEmpty()) continue;
                String clave = k.substring(k.indexOf(':') + 1);
                l.put(new org.json.JSONObject().put("clave", clave).put("nombre", p(c).getString("nombre_de:" + clave, clave)).put("que", que).put("valor", v)
                    .put("cuando", p(c).getLong("cuando_" + k, 0)));
            }
        } catch (Exception ignorada) { /* lo que se pudo leer */ }
        return l;
    }

    /** «Olvida esta»: borra ese dato de esa persona (que: "app" o "trato"). */
    static void olvidar(Context c, String que, String clave) {
        String k = ("app".equals(que) ? "app_de:" : "trato_de:") + clave;
        p(c).edit().remove(k).remove("cuando_" + k).apply();
    }

    /** «Cambiar» en 2-5: la otra app de mensajes para esa persona. */
    static String cambiarApp(Context c, String clave) {
        String ahora = p(c).getString("app_de:" + clave, "");
        String otra = ahora.contains("business") ? "whatsapp" : "whatsapp business";
        p(c).edit().putString("app_de:" + clave, otra).putLong("cuando_app_de:" + clave, System.currentTimeMillis()).apply();
        return otra;
    }

    /** Versión pública: lo enviado en el último día, en huellas (sin nombres ni textos), para el tope contra el correo basura. */
    static String envios(Context c) { return p(c).getString("envios", ""); }
    static void envios(Context c, String v) { p(c).edit().putString("envios", v == null ? "" : v).apply(); }
    /** Versión pública: marcar el PIN dictado viene apagado. En la de prueba sigue como siempre. */
    static boolean pinDictado(Context c) { return !BuildConfig.PUBLICA || p(c).getBoolean("pin_dictado", false); }
    static void pinDictado(Context c, boolean si) { p(c).edit().putBoolean("pin_dictado", si).apply(); }

    /** Lo privado (mensajes, agenda, cámara, ubicación) con el celular bloqueado: por defecto pide desbloquear. En la versión pública, siempre. */
    static boolean privadoBloqueado(Context c) { return !BuildConfig.PUBLICA && p(c).getBoolean("privado_bloqueado", false); }
    static void privadoBloqueado(Context c, boolean si) { p(c).edit().putBoolean("privado_bloqueado", si).apply(); }

    // La última falla del oído de «nexa»: código, cuál reconocedor, desde dónde y cuándo. Solo eso (nada de lo que se oyó).
    // Queda guardada para poder leerla en los ajustes de la app y saber la causa real en ese teléfono.
    static void oidoFalla(Context c, int codigo, String reconocedor, String desde) {
        p(c).edit().putString("oido_falla", codigo + "|" + reconocedor + "|" + desde + "|" + System.currentTimeMillis()).apply();
    }
    static String oidoFalla(Context c) { return p(c).getString("oido_falla", ""); }
    // Con qué reconocedor e idioma se entendió «nexa» la última vez en este teléfono («telefono|es-US», «sistema|»): por ahí se empieza
    static void oidoBueno(Context c, String cual) { if (!cual.equals(oidoBueno(c))) p(c).edit().putString("oido_bueno", cual).apply(); }
    static String oidoBueno(Context c) { return p(c).getString("oido_bueno", ""); }

    // «Avísame si llega…»: qué se avisa en voz alta al llegar (todo, mensajes, persona, de, urgente; "" = apagado), de quién y hasta cuándo
    static void avisos(Context c, String modo, String quien, long hasta) { p(c).edit().putString("avisos_modo", modo == null ? "" : modo).putString("avisos_quien", quien == null ? "" : quien).putLong("avisos_hasta", hasta).apply(); }
    static String avisosModo(Context c) {
        long hasta = p(c).getLong("avisos_hasta", 0);
        if (hasta > 0 && System.currentTimeMillis() > hasta) { avisos(c, "", "", 0); return ""; }
        return p(c).getString("avisos_modo", "");
    }
    static String avisosQuien(Context c) { return p(c).getString("avisos_quien", ""); }

    /** 0.7: decir solo los códigos que llegan. En la pública viene apagado y se enciende en los ajustes o por voz. */
    static boolean codigosSolos(Context c) { return p(c).getBoolean("codigos_solos", !BuildConfig.PUBLICA); }
    static void codigosSolos(Context c, boolean si) { p(c).edit().putBoolean("codigos_solos", si).apply(); }
    /** 0.7: decir en voz alta los avisos de Lurveta, y hasta cuál se dijeron. */
    static boolean lurvetaVoz(Context c) { return p(c).getBoolean("lurveta_voz", false); }
    static void lurvetaVoz(Context c, boolean si) { p(c).edit().putBoolean("lurveta_voz", si).apply(); }
    static long lurvetaCursor(Context c) { return p(c).getLong("lurveta_cursor", 0); }
    static void lurvetaCursor(Context c, long v) { p(c).edit().putLong("lurveta_cursor", v).apply(); }
    /** 0.7: avisar sola de los mensajes con señales de estafa. */
    static boolean avisaEstafas(Context c) { return p(c).getBoolean("avisa_estafas", true); }
    static void avisaEstafas(Context c, boolean si) { p(c).edit().putBoolean("avisa_estafas", si).apply(); }
    // 0.6.10: «Lectura clara» ("si", "no" o "" = la persona no ha elegido y sigue al teléfono) y el tamaño de letra (0 a 3; -1 = sin elegir)
    static String lecturaClara(Context c) { return p(c).getString("lectura_clara", ""); }
    static void lecturaClara(Context c, String v) { p(c).edit().putString("lectura_clara", v == null ? "" : v).apply(); }
    static int tamanoLetra(Context c) { return Math.max(-1, Math.min(3, p(c).getInt("letra_tamano", -1))); }
    static void tamanoLetra(Context c, int i) { p(c).edit().putInt("letra_tamano", i).apply(); }

    static boolean escucha(Context c) { return p(c).getBoolean("escucha", false); }
    /** 0.6.5: qué tan rápido habla Nexa (1 = normal), cambiado por voz: «más despacio», «más rápido», «normal». */
    static float ritmo(Context c) { return Math.max(0.6f, Math.min(1.6f, p(c).getFloat("ritmo", 1f))); }
    static void ritmo(Context c, float r) { p(c).edit().putFloat("ritmo", Math.max(0.6f, Math.min(1.6f, r))).apply(); }
    static void escucha(Context c, boolean si) { p(c).edit().putBoolean("escucha", si).apply(); InicioNexa.estado(); }
    /** ¿La persona ya encendió o apagó «di nexa» alguna vez? Mientras no, se enciende sola al dar el micrófono. */
    static boolean escuchaElegida(Context c) { return p(c).contains("escucha"); }
    // Dónde dejó la persona el botón flotante, como fracción del espacio libre de la pantalla (así sirve al girarla). -1: sin mover.
    static float flotanteX(Context c) { return p(c).getFloat("flotante_x", -1f); }
    static float flotanteY(Context c) { return p(c).getFloat("flotante_y", -1f); }
    static void flotanteEn(Context c, float x, float y) { p(c).edit().putFloat("flotante_x", x).putFloat("flotante_y", y).apply(); }
    // Decir quién llama y contestar por voz (encendido en cuanto estén los permisos de teléfono)
    static boolean llamadas(Context c) { return p(c).getBoolean("llamadas", true); }
    static void llamadas(Context c, boolean si) { p(c).edit().putBoolean("llamadas", si).apply(); }

    // Conversación abierta: tras una orden, Nexa sigue oyendo un momento sin que haya que repetir «nexa» (encendida por defecto)
    static boolean conversa(Context c) { return p(c).getBoolean("conversa", true); }
    static void conversa(Context c, boolean si) { p(c).edit().putBoolean("conversa", si).apply(); }
    // Un tono corto al empezar a oír y otro al dejar de oír, para quien no mira la pantalla (encendidos por defecto)
    static boolean sonidos(Context c) { return p(c).getBoolean("sonidos", true); }
    static void sonidos(Context c, boolean si) { p(c).edit().putBoolean("sonidos", si).apply(); }
    // Callar a Nexa hablándole encima. Experimental: depende de que el teléfono quite bien el eco (apagado por defecto)
    static boolean interrumpir(Context c) { return p(c).getBoolean("interrumpir", true); }      // 0.6.11: encendido de fábrica (callarla hablándole encima)
    static void interrumpir(Context c, boolean si) { p(c).edit().putBoolean("interrumpir", si).apply(); }

    // Emergencia: los contactos (lista ordenada en JSON, el primero es el principal) y el disparador de tres toques al volumen
    static String emergencia(Context c) { return p(c).getString("emergencia", "[]"); }
    static void emergencia(Context c, String json) { p(c).edit().putString("emergencia", json == null ? "[]" : json).apply(); }
    /** Los recordatorios y las citas pendientes, en JSON (los lee y escribe RecordatoriosNexa). */
    static String recordatorios(Context c) { return p(c).getString("recordatorios", "[]"); }
    static void recordatorios(Context c, String json) { p(c).edit().putString("recordatorios", json == null ? "[]" : json).apply(); }
    /** Las rutinas («buenas noches», «modo clase»), en el teléfono. "" = todavía las de fábrica. */
    static String rutinas(Context c) { return p(c).getString("rutinas", ""); }
    static void rutinas(Context c, String json) { p(c).edit().putString("rutinas", json == null ? "" : json).apply(); }
    /** Los lugares guardados («casa», «trabajo»), en el teléfono. */
    static String lugares(Context c) { return p(c).getString("lugares", "[]"); }
    static void lugares(Context c, String json) { p(c).edit().putString("lugares", json == null ? "[]" : json).apply(); }
    /** Cómo se mueve la persona («caminando», «carro», «bus», «bici»): se pregunta la primera vez que pide una ruta. */
    static String modoViaje(Context c) { return p(c).getString("modo_viaje", ""); }
    static void modoViaje(Context c, String modo) { p(c).edit().putString("modo_viaje", modo == null ? "" : modo).apply(); }
    /** Ya se dijo una vez que Nexa lee el valor del billete y no revisa si es auténtico. */
    static boolean billeteAvisado(Context c) { return p(c).getBoolean("billete_avisado", false); }
    static void billeteAvisado(Context c, boolean si) { p(c).edit().putBoolean("billete_avisado", si).apply(); }
    static boolean emergenciaBoton(Context c) { return p(c).getBoolean("emergencia_boton", true); }
    static void emergenciaBoton(Context c, boolean si) { p(c).edit().putBoolean("emergencia_boton", si).apply(); }

    static String pendiente(Context c) {
        String v = p(c).getString("pendiente", "");
        if (!v.isEmpty()) p(c).edit().remove("pendiente").apply();
        return v;
    }
    static void pendiente(Context c, String v) { p(c).edit().putString("pendiente", v).apply(); }
}
