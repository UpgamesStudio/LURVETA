package com.lurveta.nexa;

import android.Manifest;
import android.accessibilityservice.AccessibilityService;
import android.content.pm.PackageManager;
import android.database.Cursor;
import android.net.Uri;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;
import android.provider.ContactsContract;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * 0.7: los códigos en voz alta y los avisos de estafa, en el teléfono. Las reglas están en Codigos.java y Estafas.java.
 *
 *  · El código vive un momento en la memoria, para poder decir «repítelo»: no se guarda, no va al registro y no sale de aquí.
 *  · Con el celular bloqueado o en una llamada se dice que llegó, nunca cuál es; se lee al desbloquear o al colgar.
 *  · De un mensaje raro se dicen las señales. No se abre el enlace, no se responde y no se bloquea a nadie.
 */
final class CuidoNexa {
    private static final String TAG = "ManosNexa";
    private static final long MEDIA_HORA = 30 * 60000L, VIVE = 10 * 60000L;

    private final ManosNexa m;
    private final Handler ui = new Handler(Looper.getMainLooper());
    private volatile Codigos.Codigo enMano;             // el último que se dijo o que espera para decirse
    private volatile String enManoPor = "";
    private volatile long enManoDesde, dichoEn;
    private final Map<String, Runnable> esperan = new LinkedHashMap<>();   // lo que falta por decir: un código y un aviso no se pisan
    private final Map<String, Long> avisados = new LinkedHashMap<>();   // de quién ya se avisó, para no repetirlo en cada mensaje

    CuidoNexa(ManosNexa m) { this.m = m; }

    // ── Al llegar ───────────────────────────────────────────────────────────────
    /** Mira lo que acaba de llegar. true si Nexa ya se encarga de decirlo (entonces no se anuncia como un mensaje más). */
    boolean llego(final MensajesNexa.Vista v) {
        if (v.grupo || Vetadas.paquete(v.paquete) || Vetadas.nombre(v.app)) return false;      // lo de una app de banco sigue cerrado
        String texto = v.entero();
        if (Ajustes.codigosSolos(m)) {
            boolean tapado = Codigos.tapado(texto);
            Codigos.Codigo c = tapado ? null : Codigos.hallar(v.titulo, texto);
            // «Mi código es 4829» de un amigo no es un código que le mandaron a la persona
            if (c != null && v.mensaje && deWhatsApp(v) && guardado(v.titulo)) c = null;
            if (tapado) { ui.post(this::ofrecerTapado); return true; }
            if (c != null) { final Codigos.Codigo k = c; final String por = por(v); ui.post(() -> decirCodigo(k, por)); return true; }
        }
        if (!Ajustes.avisaEstafas(m) || !(v.mensaje || correo(v))) return false;
        boolean conocido = guardado(v.titulo);
        final Estafas.Aviso a = Estafas.mirar(texto, conocido);
        if (!a.avisa()) return false;
        // Los correos de ofertas tienen de todo: solo se avisa solo cuando el enlace imita a otro o hay una amenaza
        if (correo(v) && !a.tiene("extorsion") && !a.fuerte("enlace")) return false;
        String k = v.app + "|" + v.titulo;
        Long antes = avisados.get(k);
        if (antes != null && SystemClock.elapsedRealtime() - antes < 6 * 3600_000L) return false;
        if (avisados.size() > 100) avisados.clear();
        avisados.put(k, SystemClock.elapsedRealtime());
        final String quien = v.titulo.replaceFirst("^~ ?", ""), app = v.app;
        Registro.i(TAG, "cuido: un mensaje con " + a.senales.size() + " señales de estafa");
        ui.post(() -> cuandoPueda(() -> {
            if (m.bloqueado()) { m.decirEnVoz("Te llegó un mensaje raro por " + app + ". No respondas todavía. Desbloquea y te digo por qué."); return false; }
            m.proxima = hojaRara(a, quien);
            m.decirEnVoz(Estafas.dicho(a, quien, app, Estafas.pariente(a, this::hayContacto)));
            return true;
        }, "estafa"));
        return true;
    }

    private void decirCodigo(final Codigos.Codigo c, final String por) {
        enMano = c; enManoPor = por; enManoDesde = SystemClock.elapsedRealtime();
        Registro.i(TAG, "cuido: llegó un código" + (c.pago ? " para un pago" : "") + "; no queda escrito");
        cuandoPueda(() -> {
            if (enMano != c) return true;                                              // llegó otro más nuevo
            if (m.enUnaLlamada()) { m.tarjetaCodigo(true); m.mensajeDiaDecir(Codigos.EN_LLAMADA); return false; }
            if (m.bloqueado()) { m.tarjetaCodigo(false); m.decirEnVoz(Codigos.BLOQUEADO); return false; }
            dichoEn = SystemClock.elapsedRealtime();
            m.proxima = hojaCodigo(c, por);
            m.decirEnVoz(Codigos.dicho(c, por));
            return true;
        }, "código");
    }

    private void ofrecerTapado() {
        Registro.i(TAG, "cuido: llegó un código y Android lo tapa");
        cuandoPueda(() -> {
            if (m.enUnaLlamada()) { m.tarjetaCodigo(true); m.mensajeDiaDecir(Codigos.EN_LLAMADA); return false; }
            if (m.bloqueado()) { m.tarjetaCodigo(false); m.decirEnVoz(Codigos.BLOQUEADO); return false; }
            m.preguntarEnVoz(Codigos.TAPADO, dicho -> {
                if (Limites.si(dicho)) m.ordenDeCuido("{\"tipo\":\"codigo\"}"); else m.cerrarPanelDeVoz();
            });
            return true;
        }, "código");
    }

    interface Paso { boolean hacer(); }

    /**
     * Dice algo en cuanto se pueda. `p` devuelve false si solo pudo avisar (bloqueado, en llamada): entonces se vuelve a
     * intentar al desbloquear o al colgar, sin repetir el aviso, y se deja a los diez minutos: un código ya venció.
     */
    void cuandoPueda(final Paso p, final String que) {
        soltar(que);
        final long tope = SystemClock.elapsedRealtime() + VIVE;
        final String[] avisado = { "" };
        final Runnable espera = new Runnable() {
            @Override public void run() {
                if (SystemClock.elapsedRealtime() > tope) { Registro.i(TAG, "cuido: " + que + ": pasó mucho rato, ya no lo digo"); return; }
                String traba = m.enUnaLlamada() ? "llamada" : m.bloqueado() ? "bloqueado" : "";
                boolean ocupada = traba.isEmpty() ? m.ocupadaConVoz() : !traba.equals("llamada") && m.ocupadaConVoz();
                // En silencio o en «no molestar» no se dice solo; si lo pide, sí
                if (m.callado()) { Registro.i(TAG, "cuido: " + que + ": el celular está en silencio, no lo digo solo"); return; }
                if (ocupada || (!traba.isEmpty() && traba.equals(avisado[0]))) { ui.postDelayed(this, 1500); return; }
                avisado[0] = traba;
                if (!p.hacer()) ui.postDelayed(this, 1500);
            }
        };
        synchronized (esperan) { esperan.put(que, espera); }
        ui.postDelayed(espera, 700);
    }
    private void soltar(String que) { Runnable r; synchronized (esperan) { r = esperan.remove(que); } if (r != null) ui.removeCallbacks(r); }

    // ── Cuando lo pide ──────────────────────────────────────────────────────────
    /** «¿Qué código me llegó?»: de las notificaciones, de la pantalla o, si Android lo tapa, bajando las notificaciones. */
    ManosNexa.Hecho codigo(String modo) {
        final String tipo = "codigo";
        if ("prender".equals(modo) || "apagar".equals(modo)) {
            boolean si = "prender".equals(modo);
            Ajustes.codigosSolos(m, si);
            return new ManosNexa.Hecho(tipo, true, si ? "Listo, te leo los códigos apenas lleguen, solo con el celular desbloqueado y nunca en una llamada." : "Listo, ya no te leo los códigos solos. Si necesitas uno, dime «léeme el código».");
        }
        if (m.enUnaLlamada()) return new ManosNexa.Hecho(tipo, false, "Ahora estás en una llamada, y así es como roban los códigos. Te lo leo cuando cuelgues.");
        if (m.bloqueado()) return new ManosNexa.Hecho(tipo, false, "Desbloquea el celular y te lo digo. Así no lo oye quien esté cerca.");
        soltar("código");
        Codigos.Codigo c = null; String por = ""; boolean tapado = false;
        if (!"repite".equals(modo)) {
            long ahora = System.currentTimeMillis();
            for (MensajesNexa.Vista v : MensajesNexa.activas()) {
                if (ahora - v.cuando > MEDIA_HORA || Vetadas.paquete(v.paquete) || Vetadas.nombre(v.app)) continue;
                if (Codigos.tapado(v.entero())) { tapado = true; break; }
                c = Codigos.hallar(v.titulo, v.entero());
                if (c != null) { por = por(v); break; }
            }
            if (c == null && !tapado) { c = Codigos.hallar("", m.textoDelante()); por = ""; }
            if (c == null && tapado) { c = deLaCortina(); por = ""; }
        }
        boolean fresco = enMano != null && SystemClock.elapsedRealtime() - enManoDesde < VIVE;
        boolean otraVez = false;
        if (c == null && fresco) { c = enMano; por = enManoPor; otraVez = dichoEn > 0; }
        else if (c != null && fresco && c.codigo.equals(enMano.codigo)) otraVez = dichoEn > 0;
        if (c == null) {
            if (tapado) return new ManosNexa.Hecho(tipo, false, "Te llegó uno, pero tu Android lo tapa y no pude leerlo. Ábrelo y dime «léeme el código».");
            return MensajesNexa.viva == null ? m.faltaVerAvisos(tipo) : new ManosNexa.Hecho(tipo, true, "No veo ningún código en la última media hora. Si lo tienes en la pantalla, ábrelo y dime «léeme el código».");
        }
        enMano = c; enManoPor = por; enManoDesde = SystemClock.elapsedRealtime(); dichoEn = enManoDesde;
        m.proxima = hojaCodigo(c, por);
        return new ManosNexa.Hecho(tipo, true, otraVez ? Codigos.repetido(c) : Codigos.dicho(c, por)).reservado("dije un código, que no queda escrito");
    }

    /** ¿Se acaba de decir un código? Entonces «repítelo» habla de él. */
    boolean recien() { return enMano != null && dichoEn > 0 && SystemClock.elapsedRealtime() - dichoEn < 3 * 60000L; }
    /** «Olvida todo», cerrar la sesión: también el código que estaba en la memoria. */
    void olvidar() { enMano = null; enManoPor = ""; dichoEn = 0; soltar("código"); soltar("estafa"); ui.post(avisados::clear); }

    // Android 15 le tapa los códigos a las apps que ven notificaciones, pero la persona sí los ve al bajarlas
    private Codigos.Codigo deLaCortina() {
        if (!m.performGlobalAction(AccessibilityService.GLOBAL_ACTION_NOTIFICATIONS)) return null;
        Codigos.Codigo c = null;
        for (int k = 0; k < 8 && c == null; k++) { SystemClock.sleep(350); c = Codigos.hallar("", m.textoDeTodo()); }
        m.performGlobalAction(AccessibilityService.GLOBAL_ACTION_BACK);
        Registro.i(TAG, "cuido: bajé las notificaciones para leer el código: " + (c != null ? "sí" : "no se ve"));
        return c;
    }

    /** «¿Esto es una estafa?»: el chat que se acaba de leer, lo que hay en la pantalla, o el último mensaje que llegó. */
    ManosNexa.Hecho estafa(String modo) {
        final String tipo = "estafa";
        if ("prender".equals(modo) || "apagar".equals(modo)) {
            boolean si = "prender".equals(modo);
            Ajustes.avisaEstafas(m, si);
            return new ManosNexa.Hecho(tipo, true, si ? "Listo, si llega un mensaje con señales de estafa te aviso y te digo por qué." : "Listo, ya no te aviso sola de mensajes raros. Si dudas de uno, pregúntame «¿esto es una estafa?».");
        }
        String de = "", texto = "";
        boolean conocido = false;
        Mensajes.Chat ch = m.chatEnLectura();
        if (ch != null && !ch.mensajes.isEmpty()) {
            StringBuilder b = new StringBuilder();
            for (int i = Math.max(0, ch.mensajes.size() - 4); i < ch.mensajes.size(); i++) b.append(ch.mensajes.get(i).texto).append(". ");
            texto = b.toString(); conocido = guardado(ch.titulo); de = "chat";
        }
        if (texto.isEmpty()) {
            texto = m.textoDelante();
            if (!texto.trim().isEmpty()) { de = "pantalla"; for (String t : m.titulosDelante()) if (guardado(t)) conocido = true; }
        }
        if (texto.trim().isEmpty()) for (MensajesNexa.Vista v : MensajesNexa.activas()) {
            if (!(v.mensaje || correo(v)) || Vetadas.paquete(v.paquete) || Vetadas.nombre(v.app)) continue;
            texto = v.entero(); conocido = !correo(v) && guardado(v.titulo); de = "aviso"; break;
        }
        if (texto.trim().isEmpty()) return new ManosNexa.Hecho(tipo, true, "No tengo a la vista ningún mensaje. Ábrelo y pregúntame otra vez: «¿esto es una estafa?».");
        Estafas.Aviso a = Estafas.mirar(texto, conocido);
        if (a.avisa()) m.proxima = hojaRara(a, "");
        return new ManosNexa.Hecho(tipo, true, ("aviso".equals(de) ? "Miré el último mensaje que te llegó. " : "") + Estafas.respuesta(a)).reservado("miré si hay señales de estafa (" + de + "): " + a.senales.size());
    }

    // ── Las hojas de la lámina 11 ──────────────────────────────────────────────
    /** «Ojo con este mensaje»: qué dice ser, por qué da desconfianza y, si es de la familia, llamar al número de siempre. */
    private PanelNexa.Tarjeta hojaRara(Estafas.Aviso a, String quien) {
        String p = Estafas.pariente(a, this::hayContacto);
        boolean llamar = !p.isEmpty() && !p.matches("jefe|jefa|amigo|amiga") && hayContacto(p);
        String mi = llamar ? "a mi " + p.replaceAll("^mama$", "mamá").replaceAll("^papa$", "papá").replaceAll("^ti([oa])$", "tí$1") : "";
        return PanelNexa.Tarjeta.mensajeRaro(Estafas.frase(a, p, quien), Estafas.lista(a), Estafas.nota(a),
            llamar ? new String[] { "Llamar " + mi, "Entendido" } : new String[] { "Entendido" }, llamar ? new String[] { "llama " + mi, "listo" } : new String[] { "listo" });
    }
    /** «Te llegó un código»: un número por casilla. Solo se pinta aquí: no queda guardado ni sale del celular. */
    private static PanelNexa.Tarjeta hojaCodigo(Codigos.Codigo c, String por) {
        String de = c.de.isEmpty() ? "" : "De " + c.de;
        de = de.isEmpty() ? por.isEmpty() ? "" : por.substring(0, 1).toUpperCase() + por.substring(1) : por.isEmpty() ? de : de + ", " + por;
        return PanelNexa.Tarjeta.codigo(de, c.codigo, (c.pago ? "Es para autorizar un pago" + (c.valor.isEmpty() ? "" : " de " + c.valor) + ": si tú no lo hiciste, no lo uses. " : "") + Codigos.CUIDADO + " No lo guardo ni sale de tu celular.");
    }

    // ── De dónde viene ──────────────────────────────────────────────────────────
    private static boolean correo(MensajesNexa.Vista v) { return v.correo || v.paquete.matches("com\\.google\\.android\\.gm(?:\\..*)?|.*\\b(?:mail|outlook|email)\\b.*"); }
    private static boolean deWhatsApp(MensajesNexa.Vista v) { return v.app != null && v.app.startsWith("WhatsApp"); }
    private static String por(MensajesNexa.Vista v) {
        if (correo(v)) return "por correo";
        if (v.paquete.matches(".*(?:messaging|mms|sms).*") || Parecido.llano(v.app).matches("mensajes|messages|mensajes de texto|sms")) return "por mensaje de texto";
        return "por " + v.app;
    }

    /** ¿Ese nombre o número está en los contactos? Sin permiso para verlos, un nombre cuenta como conocido: mejor callar que asustar. */
    /** ¿El título de ese chat es de alguien que no está en los contactos? */
    boolean sinGuardar(String titulo) { return !guardado(titulo); }
    /** ¿Hay un contacto guardado que se llame así («mamá» encuentra «Mamita»)? */
    boolean hayContacto(String nombre) {
        if (m.checkSelfPermission(Manifest.permission.READ_CONTACTS) != PackageManager.PERMISSION_GRANTED) return false;
        String q = Parecido.llano(nombre).replaceAll("^(?:mi|a mi|el|la|al|a) ", "");
        try (Cursor c = m.getContentResolver().query(ContactsContract.Contacts.CONTENT_URI, new String[] { ContactsContract.Contacts.DISPLAY_NAME_PRIMARY }, ContactsContract.Contacts.HAS_PHONE_NUMBER + "=1", null, null)) {
            while (c != null && c.moveToNext()) if (c.getString(0) != null && Parecido.notaPersona(c.getString(0), q) >= Parecido.MINIMO) return true;
        } catch (Exception e) { /* sin agenda */ }
        return false;
    }
    private boolean guardado(String titulo) {
        String t = titulo == null ? "" : titulo.trim();
        if (t.isEmpty() || t.startsWith("~")) return false;
        boolean numero = t.matches("[+\\d ().\\u00a0\\u202a\\u202c-]+");
        if (m.checkSelfPermission(Manifest.permission.READ_CONTACTS) != PackageManager.PERMISSION_GRANTED) return !numero;
        if (numero) {
            String n = t.replaceAll("[^\\d+]", "");
            if (n.isEmpty()) return false;
            try (Cursor c = m.getContentResolver().query(Uri.withAppendedPath(ContactsContract.PhoneLookup.CONTENT_FILTER_URI, Uri.encode(n)), new String[] { ContactsContract.PhoneLookup._ID }, null, null, null)) { return c != null && c.moveToFirst(); }
            catch (Exception e) { return false; }
        }
        try (Cursor c = m.getContentResolver().query(ContactsContract.Contacts.CONTENT_URI, new String[] { ContactsContract.Contacts._ID }, ContactsContract.Contacts.DISPLAY_NAME_PRIMARY + "=? COLLATE NOCASE", new String[] { t }, null)) { return c != null && c.moveToFirst(); }
        catch (Exception e) { return true; }
    }
}
