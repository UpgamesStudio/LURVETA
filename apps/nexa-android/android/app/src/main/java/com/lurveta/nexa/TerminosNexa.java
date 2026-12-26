package com.lurveta.nexa;

import android.app.Activity;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.media.AudioManager;
import android.net.Uri;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;
import android.view.KeyEvent;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.Locale;

/**
 * 0.7, lámina 9: aceptar los Términos y la Privacidad.
 *
 * - Guarda la versión que la cuenta aceptó junto a la sesión. Se borra al cerrar sesión o entrar con otra (Ajustes.sesion).
 * - En la versión pública, sin aceptación no se llama al servidor, salvo para entrar, aceptar, actualizar y borrar lo suyo.
 * - La tecla de volumen: mantener 3 segundos subir es «Acepto» y bajar es «Ahora no». Solo vale con la pantalla de los
 *   Términos al frente y después de que Nexa terminó de leer la pregunta (la página la arma). Un toque corto cambia el
 *   volumen como siempre. Los tres toques de la emergencia los cuenta EmergenciaNexa aparte, y una pulsación larga allá
 *   es un solo toque: no se mezclan.
 * - «Pedir ayuda» sin aceptar: abre el marcador del teléfono (sin permiso; la persona toca llamar).
 * - Nexa nunca acepta por la persona: aquí no hay nada que la acepte sin la tecla, un botón o la frase dicha en esa pantalla.
 */
final class TerminosNexa {
    private TerminosNexa() {}

    private static SharedPreferences p(Context c) { return c.getApplicationContext().getSharedPreferences("nexa", Context.MODE_PRIVATE); }

    /** La versión aceptada por esta sesión, o "" si falta. */
    static String guardada(Context c) { return p(c).getString("terminos", ""); }
    static void guardar(Context c, String version) {
        String v = version == null ? "" : version.trim();
        if (!v.isEmpty() && !v.matches("^T[\\d.]{1,8}-P[\\d.]{1,8}$")) return;     // solo una versión del servidor
        p(c).edit().putString("terminos", v).apply();
        Registro.i("ManosNexa", "términos: " + (v.isEmpty() ? "sin aceptar en esta sesión" : "aceptados, " + v));
    }
    static void olvidar(Context c) { p(c).edit().remove("terminos").commit(); }

    /** ¿Se puede llamar a esta ruta del servidor? En la versión de prueba, siempre. */
    static boolean permitida(Context c, String metodo, String ruta) {
        if (!BuildConfig.PUBLICA || !guardada(c).isEmpty()) return true;
        String r = ruta == null ? "" : ruta.split("[?#]", 2)[0];
        boolean si = r.startsWith("/auth/") || r.equals("/legal/aceptacion") || r.equals("/nexus/app/version") || r.startsWith("/nexus/app/apk/")
            || "DELETE".equalsIgnoreCase(metodo) && (r.equals("/nexus/datos") || r.equals("/nexus/historial") || r.matches("^/(?:nexus/)?(?:casa|creaciones)(?:/.*)?$"));
        if (!si) Registro.i("ManosNexa", "términos: sin aceptar no llamo a " + r);
        return si;
    }

    // ── La pantalla al frente: ManosNexa no acepta por la persona ────────────────────────────────────────
    private static volatile boolean enPantalla;
    static void pantalla(boolean si) { if (enPantalla != si) Registro.i("ManosNexa", "términos: la pantalla " + (si ? "está al frente" : "se fue")); enPantalla = si; }
    /** ¿La pantalla de los Términos está abierta? (la página lo dice al mostrarla y al irse) */
    static boolean enPantalla() { return enPantalla; }
    /** ¿La orden pide aceptar, o tocar algo de los Términos? Eso lo decide la persona en la pantalla, nunca Nexa. */
    static boolean pideAceptar(String t) {
        String l = Codigos.llano(t == null ? "" : t);
        return l.matches(".*\\b(?:acept\\w*|terminos|privacidad|ahora no|mayor de edad|18 a[nñ]os|dieciocho a[nñ]os)\\b.*");
    }

    // ── La tecla de volumen ──────────────────────────────────────────────────────────────────────────────
    interface Aviso { void a(String evento, JSONObject d); }
    private static volatile Aviso aviso;
    private static volatile boolean armada;
    private static final Handler H = new Handler(Looper.getMainLooper());
    private static int tecla;                 // la que se está oprimiendo, o 0
    private static long desde;
    private static int segundos = -1;
    private static boolean dos;               // las dos teclas a la vez: Android la usa para la accesibilidad
    static final long CORTO = 400, TOTAL = 3000;

    private static Context app;
    private static void vibra() {
        try {
            android.os.Vibrator v = app == null ? null : (android.os.Vibrator) app.getSystemService(Context.VIBRATOR_SERVICE);
            if (v != null && android.os.Build.VERSION.SDK_INT >= 26) v.vibrate(android.os.VibrationEffect.createOneShot(60, android.os.VibrationEffect.DEFAULT_AMPLITUDE));
        } catch (Exception ignorada) { /* sin vibrador */ }
    }
    /** Dos vibraciones cortas: al abrir con el volumen en cero. */
    static void vibraDos(Context c) {
        try {
            android.os.Vibrator v = (android.os.Vibrator) c.getSystemService(Context.VIBRATOR_SERVICE);
            if (v != null && android.os.Build.VERSION.SDK_INT >= 26) v.vibrate(android.os.VibrationEffect.createWaveform(new long[] { 0, 80, 120, 80 }, -1));
        } catch (Exception ignorada) { /* sin vibrador */ }
    }

    static void armar(Context c, boolean si, Aviso a) {
        if (c != null) app = c.getApplicationContext();
        if (a != null) aviso = a;
        if (armada == si) return;
        armada = si; soltar(false, "desarmada");
        Registro.i("ManosNexa", "términos: la tecla de volumen " + (si ? "acepta o dice que no al mantenerla 3 s" : "solo cambia el volumen"));
    }

    private static final Runnable PASO = new Runnable() {
        @Override public void run() {
            if (tecla == 0 || !armada) return;
            long t = SystemClock.uptimeMillis() - desde;
            if (t >= TOTAL) {
                String cual = tecla == KeyEvent.KEYCODE_VOLUME_UP ? "subir" : "bajar";
                tecla = 0; armada = false;
                Registro.i("ManosNexa", "términos: mantuvo «" + cual + " volumen» 3 s");
                manda("terminos-tecla", "listo", cual, 3);
                return;
            }
            if (t >= CORTO) {
                String cual = tecla == KeyEvent.KEYCODE_VOLUME_UP ? "subir" : "bajar";
                if (segundos < 0) { segundos = 0; vibra(); manda("terminos-tecla", "empieza", cual, 0); }
                int s = (int) (t / 1000);
                if (s > segundos) { segundos = s; vibra(); manda("terminos-tecla", "segundo", cual, s); }
            }
            H.postDelayed(this, 50);
        }
    };

    private static void manda(String ev, String que, String cual, int s) {
        Aviso a = aviso;
        if (a == null) return;
        try { a.a(ev, new JSONObject().put("que", que).put("tecla", cual).put("segundos", s).put("ms", SystemClock.uptimeMillis() - desde)); } catch (Exception ignorada) { /* nada que avisar */ }
    }

    private static void soltar(boolean avisa, String por) {
        H.removeCallbacks(PASO);
        if (tecla != 0 && avisa) { Registro.i("ManosNexa", "términos: soltó antes de 3 s (" + por + "), no pasa nada"); manda("terminos-tecla", "suelta", tecla == KeyEvent.KEYCODE_VOLUME_UP ? "subir" : "bajar", segundos); }
        tecla = 0; segundos = -1;
    }

    /** Desde MainActivity.dispatchKeyEvent. true: la tecla es de esta pantalla. */
    static boolean tecla(Context a, KeyEvent e) {
        int k = e.getKeyCode();
        if (!armada || (k != KeyEvent.KEYCODE_VOLUME_UP && k != KeyEvent.KEYCODE_VOLUME_DOWN)) return false;
        if (e.getAction() == KeyEvent.ACTION_DOWN) {
            if (e.getRepeatCount() > 0) return true;                  // mantenerla no sube ni baja el volumen
            if (tecla != 0 && tecla != k) { dos = true; soltar(true, "las dos teclas a la vez"); return true; }
            tecla = k; desde = SystemClock.uptimeMillis(); segundos = -1; dos = false;
            H.removeCallbacks(PASO); H.postDelayed(PASO, 50);
            return true;
        }
        if (e.getAction() == KeyEvent.ACTION_UP) {
            if (tecla != k) { if (dos && tecla == 0) dos = false; return true; }
            long t = SystemClock.uptimeMillis() - desde;
            if (t < CORTO) {
                H.removeCallbacks(PASO); tecla = 0; segundos = -1;
                AudioManager m = (AudioManager) a.getSystemService(Context.AUDIO_SERVICE);    // un toque corto: el volumen, como siempre
                if (m != null) m.adjustStreamVolume(AudioManager.STREAM_MUSIC, k == KeyEvent.KEYCODE_VOLUME_UP ? AudioManager.ADJUST_RAISE : AudioManager.ADJUST_LOWER, AudioManager.FLAG_SHOW_UI);
                Registro.i("ManosNexa", "términos: toque corto, solo cambia el volumen");
                manda("terminos-tecla", "volumen", k == KeyEvent.KEYCODE_VOLUME_UP ? "subir" : "bajar", 0);
            } else soltar(true, "soltó");
            return true;
        }
        return true;
    }

    /** Salir de la app, una llamada o cualquier pausa: no se acepta nada. */
    static void pausa() { if (tecla != 0) soltar(true, "la app quedó detrás"); }

    static boolean volumenCero(Context c) {
        AudioManager m = (AudioManager) c.getSystemService(Context.AUDIO_SERVICE);
        return m != null && m.getStreamVolume(AudioManager.STREAM_MUSIC) == 0;
    }

    /** ¿TalkBack u otro lector que explora con el toque? Entonces Nexa no habla encima y la tecla no se usa. */
    static boolean lector(Context c) {
        android.view.accessibility.AccessibilityManager m = (android.view.accessibility.AccessibilityManager) c.getSystemService(Context.ACCESSIBILITY_SERVICE);
        return m != null && m.isEnabled() && m.isTouchExplorationEnabled();
    }

    // ── Pedir ayuda sin aceptar ──────────────────────────────────────────────────────────────────────────
    /** Abre el marcador con el primer contacto de emergencia o, sin contactos, con la línea de emergencias del país. No llama: la persona toca llamar. */
    static String pedirAyuda(Activity a) {
        String numero = "", quien = "";
        try { java.util.List<String[]> l = EmergenciaNexa.contactos(a); if (!l.isEmpty()) { quien = l.get(0)[0]; numero = l.get(0)[1]; } } catch (Exception ignorada) { /* sin contactos */ }
        if (numero == null || numero.isEmpty()) { numero = linea(a); quien = ""; }
        Registro.i("ManosNexa", "términos: pedir ayuda abre el marcador " + (quien.isEmpty() ? "con la línea de emergencias" : "con el primer contacto de emergencia"));
        try { a.startActivity(new Intent(Intent.ACTION_DIAL, Uri.fromParts("tel", numero, null))); }
        catch (Exception e) { Registro.w("ManosNexa", "términos: no hay marcador"); return ""; }
        return quien.isEmpty() ? "Te abrí el teléfono con el " + numero + ". Toca llamar." : "Te abrí el teléfono con " + quien + ". Toca llamar.";
    }

    // La misma tabla que usa la emergencia para su línea (EmergenciaNexa no se toca)
    static String linea(Context c) {
        String pais = "";
        try {
            android.telephony.TelephonyManager tm = (android.telephony.TelephonyManager) c.getSystemService(Context.TELEPHONY_SERVICE);
            if (tm != null) pais = tm.getSimCountryIso() == null || tm.getSimCountryIso().isEmpty() ? String.valueOf(tm.getNetworkCountryIso()) : tm.getSimCountryIso();
        } catch (Exception ignorada) { /* sin SIM */ }
        if (pais == null || pais.isEmpty() || "null".equals(pais)) pais = Locale.getDefault().getCountry();
        switch (pais.toLowerCase(Locale.ROOT)) {
            case "co": return "123";
            case "es": return "112";
            case "pe": return "105";
            case "cl": return "133";
            case "br": return "190";
            case "mx": case "us": case "ca": case "ar": case "ec": case "ve": case "bo": case "py": case "uy": case "pa": case "cr": case "do": case "sv": case "hn": case "gt": case "ni": case "pr": return "911";
            default: return "112";
        }
    }

    // ── Los documentos, dentro de la app ─────────────────────────────────────────────────────────────────
    private static final String[][] DOCS = { { "terminos", "/public/terminos_condiciones.html" }, { "privacidad", "/public/politica-privacidad.html" } };

    /** Baja el documento de lurveta.com (solo esas dos páginas) y lo deja en párrafos de texto llano. Responde por «terminos-documento». */
    static void documento(Context c, String id) {
        String ruta = null;
        for (String[] d : DOCS) if (d[0].equals(id)) ruta = d[1];
        if (ruta == null) return;
        final String r = ruta;
        new Thread(() -> {
            JSONArray parrafos = new JSONArray();
            HttpURLConnection con = null;
            try {
                con = (HttpURLConnection) new URL(sitio(c) + r).openConnection();
                con.setConnectTimeout(12000); con.setReadTimeout(20000); con.setUseCaches(false); con.setInstanceFollowRedirects(false);
                con.setRequestProperty("User-Agent", "NexaAndroid");
                if (con.getResponseCode() == 200) {
                    ByteArrayOutputStream out = new ByteArrayOutputStream(); byte[] b = new byte[8192]; int n, total = 0;
                    try (InputStream in = con.getInputStream()) { while ((n = in.read(b)) > 0 && (total += n) < 1_500_000) out.write(b, 0, n); }
                    for (String t : parrafos(new String(out.toByteArray(), StandardCharsets.UTF_8))) parrafos.put(t);
                }
            } catch (Exception ignorada) { /* sin internet */ } finally { if (con != null) con.disconnect(); }
            Registro.i("ManosNexa", "términos: documento «" + id + "», " + parrafos.length() + " párrafos");
            Aviso a = aviso;
            if (a != null) try { a.a("terminos-documento", new JSONObject().put("id", id).put("parrafos", parrafos)); } catch (Exception ignorada) { /* nada */ }
        }, "nexa-terminos").start();
    }

    /** lurveta.com; en la versión de prueba, con el servidor de mentira, el mismo que la API. */
    private static String sitio(Context c) {
        String api = Ajustes.api(c);
        return Ajustes.API.equals(api) ? "https://lurveta.com" : api;
    }

    /** El HTML de un documento legal en párrafos: títulos, párrafos y renglones de listas, sin estilos ni código. */
    static java.util.List<String> parrafos(String html) {
        java.util.List<String> l = new java.util.ArrayList<>();
        String s = html.replaceAll("(?is)<(script|style|head|nav|header|footer|noscript)[^>]*>.*?</\\1>", " ");
        java.util.regex.Matcher m = java.util.regex.Pattern.compile("(?is)<(h[1-4]|p|li)[^>]*>(.*?)</\\1>").matcher(s);
        while (m.find() && l.size() < 600) {
            String t = android.text.Html.fromHtml(m.group(2), android.text.Html.FROM_HTML_MODE_LEGACY).toString().replaceAll("\\s+", " ").trim();
            if (t.length() > 1) l.add((m.group(1).toLowerCase(Locale.ROOT).startsWith("h") ? "# " : m.group(1).equalsIgnoreCase("li") ? "• " : "") + t);
        }
        return l;
    }
}
