package com.lurveta.nexa;

import android.app.KeyguardManager;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.os.SystemClock;

import org.json.JSONObject;

/**
 * La respuesta de ayuda en el teléfono: en qué pregunta va el caso (solo en memoria, nunca lo que se dijo), los números del
 * país y dejar uno en el marcador. La comparten la voz (ManosNexa), la app (TelefonoNexa) y la tarjeta (ApoyoActivity).
 * Funciona sin internet, sin sesión, sin permisos y sin cupo. Nunca marca sola.
 */
final class ApoyoNexa {
    private ApoyoNexa() {}
    private static final String TAG = "ManosNexa";
    private static volatile AyudaCaso.Estado estado;
    private static volatile long hasta;

    /** El caso abierto, o null. A los 15 minutos sin decir nada, se olvida. */
    static AyudaCaso.Estado viva() { if (estado != null && SystemClock.uptimeMillis() >= hasta) estado = null; return estado; }
    static void queda(AyudaCaso.Estado e) {
        if (e != null && viva() == null) Registro.i(TAG, "ayuda: caso abierto");
        estado = e; hasta = SystemClock.uptimeMillis() + 15 * 60000L;
    }

    static AyudaCaso.Linea linea(Context c) { String[] d = EmergenciaNexa.donde(c); return LineasPais.de(Socorro.pais(d[0], d[1], d[2]), d[2]); }

    /** «Si estás en peligro, el número de tu país es el 123.», con el número de donde está el teléfono. */
    static String conAviso(Context c, String t) { return LineasPais.conAviso(t, aviso(c)); }
    static String aviso(Context c) { try { return LineasPais.aviso(linea(c)); } catch (Exception e) { return LineasPais.aviso(null); } }

    /** Lo que sigue con esa frase, y el caso queda donde va. null: es un pedido cualquiera. Un recado para otra persona no abre nada. */
    static AyudaCaso.Paso oye(Context c, String texto) {
        String caso = Apoyo.caso(texto); if (caso.startsWith("recado")) return null;
        AyudaCaso.Estado va = viva(); if (va == null && caso.isEmpty() && !AyudaCaso.pideAlgunaLinea(texto)) return null;
        AyudaCaso.Paso p = AyudaCaso.sigue(va, texto, caso, linea(c)); queda(p == null ? null : p.sigue); return p;
    }

    /** El que empieza, para la tarjeta que sale además de lo que la persona pidió (llamar a alguien o mandar un recado). */
    static AyudaCaso.Paso primero(Context c, String caso) { return AyudaCaso.sigue(null, "", caso.contains("otra") ? caso.endsWith("+") ? "otra+" : "otra" : caso.endsWith("+") ? "propia+" : "propia", linea(c)); }

    /** Lo que contestó el servidor cuando fue él quien reconoció la frase. null si no trae nada que sirva. */
    static AyudaCaso.Paso delServidor(Context c, JSONObject ayuda, String texto) {
        if (ayuda == null || texto == null || texto.isEmpty()) return null;
        AyudaCaso.Linea l = linea(c); JSONObject e = ayuda.optJSONObject("estado"); AyudaCaso.Estado s = null;
        if (e != null && e.optString("paso").matches("peligro|como|pone|puesto|confianza|quien|abierto")) s = new AyudaCaso.Estado(e.optString("paso"), suyo(l, e.optString("n")), e.optBoolean("otra"), e.optBoolean("peligro"), e.optInt("dudas"));
        String a = ayuda.isNull("llamarA") ? "" : ayuda.optString("llamarA").trim();
        AyudaCaso.Paso p = new AyudaCaso.Paso(texto, s, suyo(l, ayuda.isNull("marcar") ? "" : ayuda.optString("marcar")), a.isEmpty() ? null : a);
        queda(s); return p;
    }
    /** Solo se marca un número de la tabla del teléfono, venga lo que venga. */
    private static String suyo(AyudaCaso.Linea l, String n) { return n == null || n.isEmpty() ? null : n.equals(l.n) || n.equals(l.a) ? n : null; }

    /** Lo que el servidor necesita para contestar igual: por dónde va, y el país. */
    static JSONObject paraServidor(Context c, boolean conEstado) {
        try {
            String[] d = EmergenciaNexa.donde(c); String p = Socorro.pais(d[0], d[1], d[2]); if (p.isEmpty()) p = LineasPais.deZona(d[2]);
            JSONObject o = new JSONObject().put("zona", d[2]); if (!p.isEmpty()) o.put("pais", p.substring(0, 2).toUpperCase(java.util.Locale.ROOT)); if (!conEstado) return o;
            AyudaCaso.Estado e = viva(); o.put("tarjeta", true).put("marcador", true);
            if (e != null) { JSONObject s = new JSONObject().put("paso", e.paso); if (e.n != null) s.put("n", e.n); if (e.otra) s.put("otra", true); if (e.peligro) s.put("peligro", true); if (e.dudas > 0) s.put("dudas", e.dudas); o.put("estado", s); }
            return o;
        } catch (Exception x) { return new JSONObject(); }
    }

    /** Deja el número en el marcador; quien toca llamar es la persona. `n` vacío: el marcador sin número. false: no hay marcador. */
    static boolean marcador(Context c, String n) {
        if (EmergenciaNexa.simulada) { Registro.i(TAG, "emergencia: marcador con el " + (n.isEmpty() ? "vacío" : n) + " (simulado)"); return true; }
        try { Intent i = new Intent(Intent.ACTION_DIAL); if (!n.isEmpty()) i.setData(Uri.fromParts("tel", n, null)); if (!(c instanceof android.app.Activity)) i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK); c.startActivity(i); return true; }
        catch (Exception e) { return false; }
    }

    static boolean bloqueado(Context c) { KeyguardManager k = (KeyguardManager) c.getSystemService(Context.KEYGUARD_SERVICE); return k != null && k.isKeyguardLocked(); }

    /** «mi mamá me quiero morir» → «mi mamá»: lo que sigue al nombre es lo que le pasa, no parte del nombre. */
    static String aQuien(String contacto) {
        String[] p = contacto == null ? new String[0] : contacto.trim().split("\\s+");
        for (int i = 1; i < p.length; i++) {
            String nombre = String.join(" ", java.util.Arrays.copyOf(p, i)).replaceAll("(?i)[ ,.;:]+(?:que|porque|es|y|pero)$|[ ,.;:]+$", "");
            if (!nombre.isEmpty() && p[i].matches("(?i)(?:me|ya|no|que|porque|es|yo|quiero|estoy|mi|tengo|hoy|se|acabo|intent[eé])") && !Apoyo.caso(String.join(" ", java.util.Arrays.copyOfRange(p, i, p.length))).isEmpty()) return nombre;
        }
        return contacto == null ? "" : contacto;
    }
    /** Lo que dijo al elegir a alguien, sin lo de alrededor: «no, llama a mi mamá» → «mi mamá». */
    static String soloElNombre(String t) {
        return t.replaceFirst("(?iu)^(?:(?:no|si|sí|mejor|por favor|pues)[, ]+)*(?:(?:llama(?:r|la|lo)?|llame|llámala|llámalo|marca(?:le)?|m[aá]rcale|quiero llamar)[, ]+)?(?:(?:a|al)[, ]+)?", "").replaceFirst("(?iu)^el ", "");
    }
}
