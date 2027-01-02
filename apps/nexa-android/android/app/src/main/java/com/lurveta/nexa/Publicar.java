package com.lurveta.nexa;

import android.content.Context;
import android.os.Environment;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.File;
import java.io.RandomAccessFile;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.Locale;

/**
 * «Publica en Lurveta musica.apk, ponle Musicor y saca la descripción del último PR de ana/musicor».
 * Encuentra el archivo en el teléfono, le pide a Nexa el borrador (POST /nexus/publicar/preparar: el servidor
 * nunca publica solo) y, cuando la persona dice que sí, sube el archivo por partes a su espacio y lo publica con
 * las rutas de siempre (/business/ws/:ws/archivos y /items/add), así pasa por el antivirus y la moderación.
 */
final class Publicar {
    private Publicar() {}

    static final class Fallo extends Exception {
        Fallo(String m) { super(m); }
    }

    interface Progreso { void decir(String texto); boolean parar(); }

    // ── El archivo ──────────────────────────────────────────────────────────────
    /** Los archivos del teléfono que mejor coinciden con el nombre pedido; el más reciente primero. Uno solo = claro. */
    static List<File> buscar(String pedido) {
        List<File> todos = new ArrayList<>();
        File raiz = Environment.getExternalStorageDirectory();
        // Primero donde suelen estar; después el resto del almacenamiento
        for (String d : new String[] { "Download", "Documents", "Descargas", "Documentos" }) listar(new File(raiz, d), 4, todos);
        listar(raiz, 3, todos);
        String q = pedido == null ? "" : pedido.trim(), ext = extension(q), qSin = ext.isEmpty() ? q : q.substring(0, q.length() - ext.length() - 1);
        List<File> mejores = new ArrayList<>();
        List<String> vistos = new ArrayList<>();
        int tope = 0;
        int[] notas = new int[todos.size()];
        for (int i = 0; i < todos.size(); i++) {
            String n = todos.get(i).getName(), e = extension(n), nSin = e.isEmpty() ? n : n.substring(0, n.length() - e.length() - 1);
            int p = Math.max(Parecido.nota(nSin, qSin), Parecido.nota(n, q));
            if (!ext.isEmpty() && !ext.equalsIgnoreCase(e)) p -= 30;
            notas[i] = p;
            if (p > tope) tope = p;
        }
        if (tope < Parecido.MINIMO) return mejores;
        for (int i = 0; i < todos.size(); i++) {
            if (notas[i] < tope - (tope >= 100 ? 0 : 6)) continue;
            String ruta = todos.get(i).getAbsolutePath();
            if (vistos.contains(ruta)) continue;
            vistos.add(ruta);
            mejores.add(todos.get(i));
        }
        Collections.sort(mejores, (a, b) -> Long.compare(b.lastModified(), a.lastModified()));
        return mejores;
    }

    private static void listar(File dir, int fondo, List<File> out) {
        if (dir == null || fondo < 0 || out.size() > 20000) return;
        File[] hijos = dir.listFiles();
        if (hijos == null) return;
        for (File f : hijos) {
            String n = f.getName();
            if (n.startsWith(".")) continue;
            if (f.isDirectory()) { if (!n.equals("Android")) listar(f, fondo - 1, out); }
            else if (f.length() > 0) out.add(f);
        }
    }

    static String extension(String nombre) {
        int p = nombre == null ? -1 : nombre.lastIndexOf('.');
        return p <= 0 || p >= nombre.length() - 1 || nombre.length() - p > 6 ? "" : nombre.substring(p + 1).toLowerCase(Locale.ROOT);
    }

    static String tipo(String nombre) {
        switch (extension(nombre)) {
            case "apk": return "application/vnd.android.package-archive";
            case "zip": case "xapk": case "apks": case "obb": return "application/zip";
            case "rar": return "application/vnd.rar";
            case "7z": return "application/x-7z-compressed";
            case "pdf": return "application/pdf";
            case "exe": return "application/vnd.microsoft.portable-executable";
            case "mp4": return "video/mp4";
            case "mp3": return "audio/mpeg";
            case "png": return "image/png";
            case "jpg": case "jpeg": return "image/jpeg";
            case "txt": return "text/plain";
            case "json": return "application/json";
            default: return "application/octet-stream";
        }
    }

    static String peso(long bytes) {
        if (bytes >= 1_000_000_000L) return String.format(new Locale("es"), "%.1f gigas", bytes / 1e9);
        if (bytes >= 1_000_000L) return Math.round(bytes / 1e6) + " megas";
        return Math.max(1, Math.round(bytes / 1e3)) + " kilobytes";
    }

    private static String error(Red.Respuesta r, String porDefecto) {
        if (r.status == 0) return "Sin conexión con Lurveta";
        if (r.status == 401) return "Tu sesión terminó. Abre Nexa y entra otra vez";
        String e = r.txt("error");
        return e.isEmpty() ? porDefecto : e;
    }

    // ── El borrador ─────────────────────────────────────────────────────────────
    /** Lo que Nexa propone publicar: { borrador, fuente, avisos, requiereDeclaracion }. No publica nada. */
    static JSONObject preparar(Context c, String orden, File f) throws Fallo {
        Red.Respuesta r;
        try {
            r = Red.pedir(c, "POST", "/nexus/publicar/preparar", new JSONObject().put("orden", orden)
                .put("archivo", new JSONObject().put("nombre", f.getName()).put("bytes", f.length()).put("tipo", tipo(f.getName()))), 75000);
        } catch (Exception e) { throw new Fallo("No pude preparar la publicación"); }
        if (r.status == 404 || r.status == 405 || r.status == 501) throw new Fallo("El servidor de Lurveta todavía no tiene publicada la función de publicar desde el teléfono");
        if (r.status == 403) throw new Fallo("Por ahora publicar desde el teléfono solo está abierto para la cuenta del dueño de Lurveta");
        if (r.status != 200 || !r.json.optBoolean("ok") || r.json.optJSONObject("borrador") == null) throw new Fallo(error(r, "Nexa no pudo preparar la publicación ahora"));
        return r.json;
    }

    // ── La portada (0.7) ────────────────────────────────────────────────────────
    /** La última foto de la cámara, o la última captura. null si no hay. */
    static File ultimaImagen(boolean captura) {
        File raiz = Environment.getExternalStorageDirectory(), mejor = null;
        List<File> l = new ArrayList<>();
        for (String d : captura ? new String[] { "Pictures/Screenshots", "DCIM/Screenshots", "Pictures/Capturas" } : new String[] { "DCIM/Camera", "DCIM" }) listar(new File(raiz, d), 1, l);
        for (File f : l) {
            boolean esCaptura = f.getAbsolutePath().toLowerCase().matches(".*(?:screenshot|captura).*");
            if (esCaptura == captura && extension(f.getName()).toLowerCase().matches("jpe?g|png|webp") && (mejor == null || f.lastModified() > mejor.lastModified())) mejor = f;
        }
        return mejor;
    }

    /** Pruebas: a dónde se sube la portada en vez de Cloudinary. En la app de verdad queda vacía. */
    static volatile String pruebaPortada = "";

    /** Sube la portada como lo hace la web de Lurveta y devuelve su dirección. La foto va reducida y sin la ubicación ni los datos de la cámara. */
    private static String subirPortada(File f) throws Fallo {
        java.net.HttpURLConnection con = null;
        try {
            android.graphics.BitmapFactory.Options o = new android.graphics.BitmapFactory.Options();
            o.inJustDecodeBounds = true;
            android.graphics.BitmapFactory.decodeFile(f.getAbsolutePath(), o);
            int s = 1;
            while (Math.max(o.outWidth, o.outHeight) / (s * 2) >= 1600) s *= 2;
            o.inJustDecodeBounds = false; o.inSampleSize = s;
            android.graphics.Bitmap b = android.graphics.BitmapFactory.decodeFile(f.getAbsolutePath(), o);
            if (b == null) throw new Fallo("Esa imagen no se puede abrir. No publiqué nada");
            int giro = 0;
            try { int e = new android.media.ExifInterface(f.getAbsolutePath()).getAttributeInt(android.media.ExifInterface.TAG_ORIENTATION, 1); giro = e == 6 ? 90 : e == 3 ? 180 : e == 8 ? 270 : 0; } catch (Exception ignorada) { /* sin ese dato, como viene */ }
            float k = Math.min(1f, 1600f / Math.max(b.getWidth(), b.getHeight()));
            android.graphics.Matrix m = new android.graphics.Matrix(); m.postScale(k, k); m.postRotate(giro);
            b = android.graphics.Bitmap.createBitmap(b, 0, 0, b.getWidth(), b.getHeight(), m, true);
            java.io.ByteArrayOutputStream j = new java.io.ByteArrayOutputStream();
            b.compress(android.graphics.Bitmap.CompressFormat.JPEG, 85, j);
            String limite = "----nexa" + Long.toHexString(System.nanoTime());
            byte[] antes = ("--" + limite + "\r\nContent-Disposition: form-data; name=\"upload_preset\"\r\n\r\nupgames_videos\r\n--" + limite + "\r\nContent-Disposition: form-data; name=\"folder\"\r\n\r\ncovers\r\n--"
                + limite + "\r\nContent-Disposition: form-data; name=\"file\"; filename=\"portada.jpg\"\r\nContent-Type: image/jpeg\r\n\r\n").getBytes("UTF-8"), despues = ("\r\n--" + limite + "--\r\n").getBytes("UTF-8");
            con = (java.net.HttpURLConnection) new java.net.URL(pruebaPortada.isEmpty() ? "https://api.cloudinary.com/v1_1/dd4w2plxn/image/upload" : pruebaPortada).openConnection();
            con.setRequestMethod("POST"); con.setConnectTimeout(15000); con.setReadTimeout(60000); con.setDoOutput(true);
            con.setRequestProperty("Content-Type", "multipart/form-data; boundary=" + limite);
            con.setFixedLengthStreamingMode(antes.length + j.size() + despues.length);
            try (java.io.OutputStream sale = con.getOutputStream()) { sale.write(antes); j.writeTo(sale); sale.write(despues); }
            if (con.getResponseCode() != 200) throw new Fallo("No pude subir la portada. No publiqué nada");
            java.io.ByteArrayOutputStream r = new java.io.ByteArrayOutputStream();
            try (java.io.InputStream e = con.getInputStream()) { byte[] x = new byte[8192]; for (int n; (n = e.read(x)) > 0 && r.size() < 200000; ) r.write(x, 0, n); }
            String url = new JSONObject(r.toString("UTF-8")).optString("secure_url");
            if (!url.startsWith("https://res.cloudinary.com/")) throw new Fallo("No pude subir la portada. No publiqué nada");
            return url;
        } catch (Fallo e) { throw e; }
        catch (Exception e) { throw new Fallo("No pude subir la portada. No publiqué nada"); }
        finally { if (con != null) con.disconnect(); }
    }

    // ── Subir y publicar ────────────────────────────────────────────────────────
    static JSONObject subirYPublicar(Context c, File f, JSONObject borrador, boolean declara, Progreso p) throws Fallo {
        try {
            String portada = "", rutaPortada = borrador.optString("portadaRuta");
            if (!rutaPortada.isEmpty()) { p.decir("Subiendo la portada"); portada = subirPortada(new File(rutaPortada)); }
            // 1) El espacio de archivos de la persona (se crea solo si no lo tenía)
            Red.Respuesta me = Red.pedir(c, "GET", "/business/me", null, 20000);
            JSONObject ws = me.json.optJSONObject("workspace");
            if (me.status == 200 && (ws == null || "desactivado".equals(ws.optString("estado")))) {
                me = Red.pedir(c, "POST", "/business/me/almacenamiento", new JSONObject(), 20000);
                ws = me.json.optJSONObject("workspace");
            }
            if (ws == null || ws.optString("id").isEmpty()) throw new Fallo(error(me, "No pude abrir tu espacio de archivos en Lurveta"));
            String base = "/business/ws/" + ws.optString("id") + "/archivos";
            Red.Respuesta lista = Red.pedir(c, "GET", base, null, 20000);
            JSONObject alm = lista.json.optJSONObject("almacenamiento");
            if (alm != null) {
                if (!alm.optBoolean("subidas", true)) throw new Fallo("Tu espacio de Lurveta no acepta subidas ahora" + (alm.optString("motivo").isEmpty() ? "" : ": " + alm.optString("motivo")));
                long max = alm.optLong("maxArchivoBytes", 0), limite = alm.optLong("limiteBytes", 0), usado = alm.optLong("usadoBytes", 0);
                if (max > 0 && f.length() > max) throw new Fallo("El archivo pesa " + peso(f.length()) + " y Lurveta acepta hasta " + peso(max) + " por archivo");
                if (limite > 0 && usado + f.length() > limite) throw new Fallo("No cabe en tu espacio de Lurveta: te quedan " + peso(Math.max(0, limite - usado)) + " y el archivo pesa " + peso(f.length()));
            }
            // 2) Empezar la subida
            String idem = "nexa" + Long.toString(System.currentTimeMillis(), 36) + Long.toString(Math.abs(new java.util.Random().nextLong()), 36);
            Red.Respuesta ini = Red.pedir(c, "POST", base, new JSONObject().put("nombre", f.getName()).put("bytes", f.length()).put("tipo", tipo(f.getName())).put("idem", idem.length() > 40 ? idem.substring(0, 40) : idem), 30000);
            JSONObject arc = ini.json.optJSONObject("archivo");
            if (ini.status >= 300 || arc == null || arc.optString("id").isEmpty()) throw new Fallo(error(ini, "Lurveta no aceptó empezar la subida"));
            String id = arc.optString("id");
            int partes = Math.max(1, arc.optInt("partes", 1));
            long parteBytes = arc.optLong("parteBytes", f.length());
            // 3) Las partes, de diez en diez (las direcciones caducan a los pocos minutos)
            try (RandomAccessFile raf = new RandomAccessFile(f, "r")) {
                List<Integer> faltan = new ArrayList<>();
                for (int n = 1; n <= partes; n++) faltan.add(n);
                for (int vuelta = 0; vuelta < 3 && !faltan.isEmpty(); vuelta++) {
                    List<Integer> pendientes = new ArrayList<>(faltan);
                    for (int i = 0; i < pendientes.size(); i += 10) {
                        if (p.parar()) { Red.pedir(c, "POST", base + "/" + id + "/cancelar", null, 15000); throw new Fallo("Paraste la subida; no se publicó nada"); }
                        JSONArray pide = new JSONArray();
                        for (int k = i; k < Math.min(i + 10, pendientes.size()); k++) pide.put(pendientes.get(k));
                        Red.Respuesta u = Red.pedir(c, "POST", base + "/" + id + "/partes", new JSONObject().put("partes", pide), 30000);
                        JSONArray urls = u.json.optJSONArray("urls");
                        if (u.status != 200 || urls == null) throw new Fallo(error(u, "Lurveta no dio dónde subir el archivo"));
                        for (int k = 0; k < urls.length(); k++) {
                            JSONObject x = urls.optJSONObject(k);
                            int n = x.optInt("n");
                            long bytes = x.optLong("bytes", n == partes ? f.length() - parteBytes * (partes - 1) : parteBytes);
                            p.decir(partes == 1 ? "Subiendo " + f.getName() : "Subiendo la parte " + n + " de " + partes);
                            if (p.parar()) break;
                            int st = Red.subir(c, x.optString("url"), raf, parteBytes * (n - 1), bytes);
                            if (st >= 200 && st < 300) faltan.remove(Integer.valueOf(n));
                        }
                    }
                }
                if (!faltan.isEmpty()) throw new Fallo("La subida se cortó: quedaron " + faltan.size() + " de " + partes + " partes sin subir. No se publicó nada; pídemelo otra vez");
            }
            // 4) Cerrar la subida
            p.decir("Cerrando la subida");
            Red.Respuesta fin = Red.pedir(c, "POST", base + "/" + id + "/completar", new JSONObject(), 60000);
            if (fin.status >= 300 || fin.json.optJSONObject("archivo") == null) throw new Fallo(error(fin, "Lurveta no pudo cerrar la subida"));
            // 5) Publicar con el borrador que la persona aprobó
            p.decir("Publicando en Lurveta");
            String descripcion = borrador.optString("description");
            JSONObject item = new JSONObject().put("title", borrador.optString("title")).put("category", borrador.optString("category", "General"))
                .put("description", descripcion.length() > 1000 ? descripcion.substring(0, 1000) : descripcion)
                .put("tags", borrador.optJSONArray("tags") == null ? new JSONArray() : borrador.optJSONArray("tags"))
                .put("guiaInstalacion", borrador.optString("guiaInstalacion")).put("archivoId", id);
            if (!portada.isEmpty()) item.put("image", portada);
            if (declara) item.put("declaraDerechos", true);
            Red.Respuesta pub = Red.pedir(c, "POST", "/items/add", item, 45000);
            if (pub.status != 201 && pub.status != 200) throw new Fallo("El archivo quedó subido a tu espacio, pero Lurveta no aceptó la publicación: " + error(pub, "no dijo por qué"));
            return pub.json;
        } catch (Fallo e) {
            throw e;
        } catch (Exception e) {
            throw new Fallo("Algo falló al subir el archivo. No se publicó nada");
        }
    }
}
