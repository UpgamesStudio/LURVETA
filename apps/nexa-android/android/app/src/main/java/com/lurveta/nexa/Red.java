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
    }

    private Red() {}

    static Respuesta pedir(Context c, String metodo, String ruta, JSONObject cuerpo, int ms) {
        Respuesta r = new Respuesta();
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
            r.status = 0;
        } finally {
            if (con != null) con.disconnect();
        }
        return r;
    }
}
