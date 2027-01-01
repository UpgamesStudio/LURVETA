package com.lurveta.nexa;

import android.content.Context;

import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;

// Peticiones a api.lurveta.com desde la parte nativa (avisos y tareas en el teléfono), con la sesión guardada.
// Solo https y solo ese servidor (la versión de prueba admite uno simulado: ver Ajustes.api).
final class Red {
    static final class Respuesta {
        int status;
        JSONObject json = new JSONObject();
        /** Un texto de la respuesta; "" si no viene o viene como null (optString de Android devolvería la palabra «null»). */
        String txt(String clave) { return json.isNull(clave) ? "" : json.optString(clave, "").trim(); }
        /** La IA de Lurveta se quedó sin cupo: `error` ya trae lo que hay que decir, una vez, sin probar otro camino con IA. */
        boolean sinCupo() { return Cupo.es(status, txt("code")); }
        String txt(String clave, String siFalta) { String t = txt(clave); return t.isEmpty() ? siFalta : t; }
    }

    private Red() {}

    /**
     * 0.6, punto 27: los archivos solo se suben por https al almacenamiento de Lurveta (Cloudflare R2) o al propio servidor,
     * nunca a otra dirección aunque la respuesta la traiga. La versión de prueba admite además el servidor simulado.
     */
    static boolean subidaPermitida(Context c, String url) {
        try {
            URL u = new URL(url);
            if (u.getUserInfo() != null) return false;
            String api = Ajustes.api(c);
            if (!api.equals(Ajustes.API) && url.startsWith(api + "/")) return true;          // solo en la versión de prueba (Ajustes.api)
            if (!"https".equals(u.getProtocol()) || (u.getPort() != -1 && u.getPort() != 443)) return false;
            String h = u.getHost().toLowerCase(java.util.Locale.ROOT);
            return h.endsWith(".r2.cloudflarestorage.com") || h.equals(new URL(Ajustes.API).getHost());
        } catch (Exception e) { return false; }
    }

    /** Avisa al servidor que esta sesión se cerró. Lleva el pase que se acaba de borrar del teléfono. Devuelve el estado, o 0 sin conexión. */
    static int salir(Context c, String token) {
        HttpURLConnection con = null;
        try {
            con = (HttpURLConnection) new URL(Ajustes.api(c) + "/auth/logout").openConnection();
            con.setRequestMethod("POST");
            con.setConnectTimeout(8000);
            con.setReadTimeout(8000);
            con.setUseCaches(false);
            con.setInstanceFollowRedirects(false);
            con.setRequestProperty("Accept", "application/json");
            con.setRequestProperty("User-Agent", "NexaAndroid");
            con.setRequestProperty("Authorization", "Bearer " + token);
            con.setDoOutput(true);
            con.setFixedLengthStreamingMode(0);
            con.getOutputStream().close();
            return con.getResponseCode();
        } catch (Exception e) {
            return 0;
        } finally {
            if (con != null) con.disconnect();
        }
    }

    static Respuesta pedir(Context c, String metodo, String ruta, JSONObject cuerpo, int ms) {
        Respuesta r = new Respuesta();
        if (!TerminosNexa.permitida(c, metodo, ruta)) {      // 0.7 pública: sin los Términos aceptados no sale nada
            r.status = 428;
            try { r.json = new JSONObject().put("success", false).put("code", "TERMINOS_PENDIENTES").put("error", "Para eso falta que aceptes los Términos. Ábreme y te los leo."); } catch (Exception ignorada) { /* nada */ }
            return r;
        }
        HttpURLConnection con = null;
        try {
            con = (HttpURLConnection) new URL(Ajustes.api(c) + ruta).openConnection();
            con.setRequestMethod(metodo);
            con.setConnectTimeout(12000);
            con.setReadTimeout(ms);
            con.setUseCaches(false);
            con.setInstanceFollowRedirects(false);
            con.setRequestProperty("Accept", "application/json");
            con.setRequestProperty("User-Agent", "NexaAndroid");
            con.setRequestProperty("X-Nexa-Version", String.valueOf(ActualizarNexa.instalada(c)));   // 0.6.7: el servidor rechaza las viejas
            if (BuildConfig.PUBLICA) con.setRequestProperty("X-Nexa-Canal", "publica");   // 0.7: el servidor aplica plan, país y topes a la versión pública
            String token = Ajustes.token(c);
            if (!token.isEmpty()) con.setRequestProperty("Authorization", "Bearer " + token);
            if (cuerpo != null) {
                byte[] b = cuerpo.toString().getBytes(StandardCharsets.UTF_8);
                con.setDoOutput(true);
                con.setRequestProperty("Content-Type", "application/json");
                con.setFixedLengthStreamingMode(b.length);
                try (OutputStream o = con.getOutputStream()) { o.write(b); }
            }
            r.status = con.getResponseCode();
            InputStream in = r.status >= 400 ? con.getErrorStream() : con.getInputStream();
            if (in != null) {
                ByteArrayOutputStream out = new ByteArrayOutputStream();
                byte[] buf = new byte[8192];
                int n, total = 0;
                while ((n = in.read(buf)) > 0 && (total += n) < 2_000_000) out.write(buf, 0, n);
                in.close();
                try { r.json = new JSONObject(new String(out.toByteArray(), StandardCharsets.UTF_8)); } catch (Exception ignorada) { /* no era JSON */ }
            }
        } catch (Exception e) {
            r.status = 0; android.util.Log.i("ManosNexa", "red: fallo " + metodo + " " + Ajustes.api(c) + ruta + " " + e);
        } finally {
            if (con != null) con.disconnect();
        }
        Cupo.vio(ruta, r.status, r.txt("code"), r.txt("limite"), android.os.SystemClock.elapsedRealtime());
        if (Cupo.es(r.status, r.txt("code"))) { try { r.json.put("error", Cupo.conNumero(ruta, Cupo.aviso(r.txt("error"), r.txt("limite")), ApoyoNexa.aviso(c))); } catch (org.json.JSONException ignorada) { /* no pasa con textos */ } Registro.i("ManosNexa", "ia: sin cupo en " + ruta + " (" + r.txt("limite") + ")"); }
        if (r.status == 426 && "ACTUALIZACION_REQUERIDA".equals(r.txt("code"))) ActualizarNexa.alRechazo(c, r.json.toString());
        return r;
    }

    /** Un archivo de texto de la cuenta (la tabla de un encargo), o null si no llegó. Con la sesión y solo del servidor de Lurveta. */
    static String texto(Context c, String ruta) {
        if (!TerminosNexa.permitida(c, "GET", ruta)) return null;
        HttpURLConnection con = null;
        try {
            con = (HttpURLConnection) new URL(Ajustes.api(c) + ruta).openConnection(); con.setConnectTimeout(12000); con.setReadTimeout(20000); con.setUseCaches(false); con.setInstanceFollowRedirects(false);
            con.setRequestProperty("User-Agent", "NexaAndroid"); con.setRequestProperty("X-Nexa-Version", String.valueOf(ActualizarNexa.instalada(c))); if (BuildConfig.PUBLICA) con.setRequestProperty("X-Nexa-Canal", "publica"); con.setRequestProperty("Authorization", "Bearer " + Ajustes.token(c));
            if (con.getResponseCode() != 200) return null;
            ByteArrayOutputStream out = new ByteArrayOutputStream(); byte[] buf = new byte[8192]; int n, total = 0;
            try (InputStream in = con.getInputStream()) { while ((n = in.read(buf)) > 0 && (total += n) < 800_000) out.write(buf, 0, n); }
            return new String(out.toByteArray(), StandardCharsets.UTF_8);
        } catch (Exception e) { return null; } finally { if (con != null) con.disconnect(); }
    }

    /** Baja algo de la cuenta a un archivo (la página, el documento). Se escribe aparte y se cambia al final: nunca queda a medias. */
    static boolean bajar(Context c, String ruta, java.io.File a, int maximo) {
        if (!TerminosNexa.permitida(c, "GET", ruta)) return false;
        HttpURLConnection con = null; java.io.File t = new java.io.File(a.getPath() + ".parte");
        try {
            con = (HttpURLConnection) new URL(Ajustes.api(c) + ruta).openConnection(); con.setConnectTimeout(12000); con.setReadTimeout(30000); con.setUseCaches(false); con.setInstanceFollowRedirects(false);
            con.setRequestProperty("User-Agent", "NexaAndroid"); con.setRequestProperty("X-Nexa-Version", String.valueOf(ActualizarNexa.instalada(c))); if (BuildConfig.PUBLICA) con.setRequestProperty("X-Nexa-Canal", "publica"); con.setRequestProperty("Authorization", "Bearer " + Ajustes.token(c));
            if (con.getResponseCode() != 200) return false; byte[] buf = new byte[16384]; int n, total = 0;
            try (InputStream in = con.getInputStream(); OutputStream o = new java.io.FileOutputStream(t)) { while ((n = in.read(buf)) > 0) { if ((total += n) > maximo) return false; o.write(buf, 0, n); } }
            return total > 0 && (t.renameTo(a) || a.delete() && t.renameTo(a));
        } catch (Exception e) { return false; } finally { if (con != null) con.disconnect(); t.delete(); }
    }

    /**
     * Sube un trozo del archivo a la dirección firmada que dio Lurveta (su almacenamiento, no la API): PUT con los
     * bytes tal cual y SIN la sesión. Devuelve el estado HTTP, o 0 si no hubo conexión.
     */
    static int subir(Context c, String url, java.io.RandomAccessFile raf, long desde, long bytes) {
        if (!subidaPermitida(c, url)) { Registro.w("ManosNexa", "publicar: la dirección para subir no es la del almacenamiento de Lurveta; no se sube nada"); return 400; }
        for (int intento = 0; intento < 3; intento++) {
            HttpURLConnection con = null;
            try {
                con = (HttpURLConnection) new URL(url).openConnection();
                con.setRequestMethod("PUT");
                con.setConnectTimeout(15000);
                con.setReadTimeout(180000);
                con.setUseCaches(false);
                con.setDoOutput(true);
                con.setRequestProperty("User-Agent", "NexaAndroid");
                con.setFixedLengthStreamingMode(bytes);
                byte[] buf = new byte[65536];
                long quedan = bytes;
                raf.seek(desde);
                try (OutputStream o = con.getOutputStream()) {
                    while (quedan > 0) {
                        int n = raf.read(buf, 0, (int) Math.min(buf.length, quedan));
                        if (n <= 0) break;
                        o.write(buf, 0, n);
                        quedan -= n;
                    }
                }
                int st = con.getResponseCode();
                if (st >= 200 && st < 300) return st;
                if (st == 403 || st == 400) return st;          // dirección caducada: hay que pedir otra
            } catch (Exception e) {
                /* se reintenta */
            } finally {
                if (con != null) con.disconnect();
            }
            try { Thread.sleep(1200L * (intento + 1)); } catch (InterruptedException ignorada) { return 0; }
        }
        return 0;
    }
}
