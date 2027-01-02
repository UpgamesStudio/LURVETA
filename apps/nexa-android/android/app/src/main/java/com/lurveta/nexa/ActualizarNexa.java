package com.lurveta.nexa;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageInfo;
import android.content.pm.PackageInstaller;
import android.content.pm.PackageManager;
import android.content.pm.Signature;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;

import org.json.JSONObject;

import java.io.File;
import java.io.FileInputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.io.RandomAccessFile;
import java.net.HttpURLConnection;
import java.net.URL;
import java.security.MessageDigest;
import java.util.HashSet;
import java.util.Set;

/**
 * 0.6.7: «hay una versión nueva, ¿la instalo?». Pregunta al servidor de Lurveta (GET /nexus/app/version, con la sesión;
 * en la fase de prueba solo la cuenta del dueño), avisa en voz alta, en notificación y en la app, y con «Actualizar» o
 * «actualízate» descarga la APK, la comprueba (tamaño, SHA-256, paquete, versión mayor y la MISMA firma que la app
 * instalada) y abre el instalador de Android, donde la persona toca Instalar. Si algo no cuadra, borra el archivo y lo
 * dice. Con una versión menor a la mínima solo deja actualizar (y la emergencia); sin internet o con el servidor caído
 * no bloquea. Solo en la versión que se instala desde Lurveta: en la de Play Store actualiza Google (ACTUALIZA_SOLA).
 */
final class ActualizarNexa {
    private ActualizarNexa() {}
    private static final String TAG = "ManosNexa";
    static final String ACTUALIZAR = "com.lurveta.nexa.ACTUALIZAR", INSTALADA = "com.lurveta.nexa.ACTUALIZACION_INSTALADA";
    private static final String CANAL = "actualizaciones";
    private static final int AVISO = 7400, BARRA = 7401;
    private static volatile boolean bajando;
    /** Pruebas: Android de prueba sin instalador de verdad; se registra lo que se haría. */
    static volatile boolean pruebaSinInstalar;

    static boolean activa() { return BuildConfig.ACTUALIZA_SOLA; }

    private static SharedPreferences p(Context c) { return c.getSharedPreferences("nexa_actualizar", Context.MODE_PRIVATE); }

    static int instalada(Context c) {
        try {
            PackageInfo i = c.getPackageManager().getPackageInfo(c.getPackageName(), 0);
            return Build.VERSION.SDK_INT >= 28 ? (int) i.getLongVersionCode() : i.versionCode;
        } catch (Exception e) { return Integer.MAX_VALUE; }
    }

    /** {"version": {...}} de GET /nexus/app/version (o del 426), validado por Version.crear; null si no hay o no cuadra. */
    static Version.Info leer(JSONObject r) {
        JSONObject v = r == null ? null : r.optJSONObject("version");
        if (v == null) return null;
        return Version.crear(v.optInt("codigo", -1), v.optString("nombre", ""), v.optString("sha256", ""), v.optLong("bytes", -1), v.isNull("cambios") ? "" : v.optString("cambios", ""), v.optInt("minimo", 0));
    }

    static Version.Info guardada(Context c) {
        try { return leer(new JSONObject(p(c).getString("respuesta", "{}"))); } catch (Exception e) { return null; }
    }

    /** ¿Esta versión ya no se puede usar? (y nunca en la de Play Store) */
    static boolean bloqueada(Context c) {
        if (!activa()) return false;
        SharedPreferences s = p(c);
        return Version.bloquea(instalada(c), guardada(c), s.getLong("bien_en", 0), s.getBoolean("ultima_bien", false), System.currentTimeMillis());
    }

    /** Pregunta al servidor (en un hilo aparte). Con «avisar», si hay una nueva la dice una vez cada 12 horas. */
    static void consultar(final Context c0, final boolean avisar) {
        if (!activa()) return;
        final Context c = c0.getApplicationContext();
        new Thread(() -> {
            Red.Respuesta r = Red.pedir(c, "GET", "/nexus/app/version", null, 10000);
            SharedPreferences.Editor e = p(c).edit();
            if (r.status == 200 && r.json.optBoolean("ok")) {
                e.putString("respuesta", r.json.toString()).putLong("bien_en", System.currentTimeMillis()).putBoolean("ultima_bien", true).apply();
                Version.Info i = leer(r.json);
                Registro.i(TAG, "actualizar: consultado, " + (i == null ? "sin versión publicada" : "la publicada es la " + i.codigo + (Version.hayNueva(instalada(c), i) ? " (nueva)" : "")) + (bloqueada(c) ? "; esta ya no se puede usar" : ""));
                if (avisar && Version.hayNueva(instalada(c), i)) avisar(c, i, false);
                if (Version.hayNueva(instalada(c), i)) alAbrir.run();
            } else {
                e.putBoolean("ultima_bien", false).apply();
                Registro.i(TAG, "actualizar: no se pudo consultar (" + (r.status == 0 ? "sin conexión" : "estado " + r.status) + "); no se bloquea nada");
            }
        }, "nexa-version").start();
    }

    /** El servidor rechazó una petición con 426 «actualización requerida»: desde ya esta versión queda bloqueada y se avisa. */
    static void alRechazo(Context c0, String json) {
        Context c = c0.getApplicationContext();
        try {
            JSONObject r = new JSONObject(json);
            Version.Info i = leer(r);
            if (i == null || !Version.hayNueva(instalada(c), i)) return;
            p(c).edit().putString("respuesta", r.toString()).putLong("bien_en", System.currentTimeMillis()).putBoolean("ultima_bien", true).apply();
            Registro.i(TAG, "actualizar: el servidor pide la versión " + i.codigo + " (esta ya no se puede usar)");
            avisar(c, i, false);
            alAbrir.run();
        } catch (Exception ignorada) { /* respuesta rara: no cambia nada */ }
    }
    /** Lo pone MainActivity: muestra la ventana de actualizar si la app está abierta. */
    static volatile Runnable alAbrir = () -> {};

    static String aviso(Context c, Version.Info i, boolean obligatoria) { String t = Version.avisoNueva(i, obligatoria); return obligatoria ? Version.conNumero(t, ApoyoNexa.aviso(c)) : t; }

    /** El aviso: notificación con «Actualizar» y, si las manos de Nexa están encendidas, en voz alta con su pregunta. */
    static void avisar(Context c, Version.Info i, boolean siempre) {
        SharedPreferences s = p(c);
        if (!siempre && s.getInt("avisada", 0) == i.codigo && System.currentTimeMillis() - s.getLong("avisada_en", 0) < 12 * 3600_000L) return;
        s.edit().putInt("avisada", i.codigo).putLong("avisada_en", System.currentTimeMillis()).apply();
        boolean obligatoria = instalada(c) < Version.minimoReal(i);
        String dicho = aviso(c, i, obligatoria);
        Registro.i(TAG, "actualizar: aviso de la versión " + i.codigo + (obligatoria ? " (obligatoria)" : ""));
        notificar(c, obligatoria ? "Hay que actualizar Nexa" : "Versión nueva de Nexa: " + i.nombre, dicho.replaceFirst(" ¿La instalo\\?$", "") + " Toca Actualizar.", true);
        ManosNexa m = ManosNexa.viva;
        if (m != null) m.ofrecerActualizacion(dicho);
    }

    static void notificar(Context c, String titulo, String texto, boolean conBoton) {
        try {
            NotificationManager nm = (NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE);
            if (nm == null) return;
            if (nm.getNotificationChannel(CANAL) == null) nm.createNotificationChannel(new NotificationChannel(CANAL, "Actualizaciones de Nexa", NotificationManager.IMPORTANCE_HIGH));
            Intent abrir = c.getPackageManager().getLaunchIntentForPackage(c.getPackageName());
            Notification.Builder b = new Notification.Builder(c, CANAL).setSmallIcon(R.drawable.ic_aviso).setContentTitle(titulo).setContentText(texto)
                .setStyle(new Notification.BigTextStyle().bigText(texto)).setAutoCancel(true)
                .setContentIntent(PendingIntent.getActivity(c, 4, abrir == null ? new Intent() : abrir, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE));
            if (conBoton) b.addAction(new Notification.Action.Builder(null, "Actualizar",
                PendingIntent.getBroadcast(c, 5, new Intent(c, Aviso.class).setAction(ACTUALIZAR), PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE)).build());
            nm.notify(AVISO, b.build());
        } catch (Exception e) { Registro.w(TAG, "actualizar: no se pudo notificar (" + e.getClass().getSimpleName() + ")"); }
    }

    private static void barra(Context c, int pct) {
        try {
            NotificationManager nm = (NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE);
            if (nm == null) return;
            if (pct < 0) { nm.cancel(BARRA); return; }
            nm.notify(BARRA, new Notification.Builder(c, CANAL).setSmallIcon(R.drawable.ic_aviso).setContentTitle("Descargando Nexa").setContentText(pct + " %")
                .setProgress(100, pct, false).setOngoing(true).setOnlyAlertOnce(true).build());
        } catch (Exception ignorada) { /* sin barra */ }
    }

    interface Voz { void dice(String texto); }

    /** «Actualizar» o «actualízate»: descarga, comprueba y abre el instalador. Lo que pasa lo va diciendo por «voz». */
    static void actualizar(final Context c0, final Voz voz) {
        final Context c = c0.getApplicationContext();
        if (!activa()) { voz.dice("Esta versión de Nexa se actualiza desde la tienda de aplicaciones."); return; }
        if (bajando) { voz.dice("Ya la estoy descargando."); return; }
        bajando = true;
        new Thread(() -> {
            try { voz.dice(bajarEInstalar(c, voz)); }
            catch (Exception e) { Registro.w(TAG, "actualizar: falló (" + e.getClass().getSimpleName() + ")"); voz.dice("No pude actualizar Nexa. Inténtalo de nuevo en un rato."); }
            finally { bajando = false; barra(c, -1); }
        }, "nexa-actualizar").start();
    }

    private static String bajarEInstalar(Context c, Voz voz) throws Exception {
        Red.Respuesta r = Red.pedir(c, "GET", "/nexus/app/version", null, 10000);
        if (r.status == 0) return "No hay internet ahora. Cuando vuelva, dime «actualízate».";
        if (r.status == 404) return "Todavía no hay actualizaciones publicadas en Lurveta.";
        if (r.status != 200 || !r.json.optBoolean("ok")) return "El servidor de Lurveta no respondió. Inténtalo en un rato.";
        p(c).edit().putString("respuesta", r.json.toString()).putLong("bien_en", System.currentTimeMillis()).putBoolean("ultima_bien", true).apply();
        Version.Info i = leer(r.json);
        int ya = instalada(c);
        if (i == null || !Version.hayNueva(ya, i)) return "Ya tienes la última versión de Nexa.";
        File dir = new File(c.getCacheDir(), "actualizacion");
        if (!dir.isDirectory() && !dir.mkdirs()) return "No pude preparar dónde guardarla.";
        File[] viejos = dir.listFiles();
        if (viejos != null) for (File f : viejos) if (!f.getName().equals("Nexa-" + i.codigo + ".parte")) borrar(f);
        if (dir.getUsableSpace() < i.bytes * 2 + 30L * 1048576) return "No hay espacio para la actualización: necesito unos " + Version.megas(i.bytes * 2 + 30L * 1048576) + " libres.";
        // La dirección de descarga solo puede ser el servidor de Lurveta o su almacenamiento, por https
        Red.Respuesta d = Red.pedir(c, "GET", "/nexus/app/apk/" + i.codigo, null, 10000);
        String url = d.txt("url");
        if (d.status != 200 || url.isEmpty()) return "El servidor no me dio la descarga. Inténtalo en un rato.";
        if (!Red.subidaPermitida(c, url)) { Registro.w(TAG, "actualizar: la descarga no es del almacenamiento de Lurveta; no se baja nada"); return "La descarga no venía de Lurveta, así que no la bajé."; }
        voz.dice("Descargando la versión " + i.nombre + ", " + Version.megas(i.bytes) + ".");
        File parte = new File(dir, "Nexa-" + i.codigo + ".parte");
        String mal = null;
        for (int intento = 0; intento < 4; intento++) {
            mal = bajar(c, url, parte, i.bytes);
            if (mal == null) break;
            Registro.i(TAG, "actualizar: la descarga se cortó (" + mal + "); intento " + (intento + 2));
            Thread.sleep(2000L * (intento + 1));
        }
        if (mal != null) return "La descarga se cortó varias veces. Cuando tengas mejor señal, dime «actualízate» y sigo donde quedó.";
        // Comprobaciones antes de abrir el instalador: si una no cuadra, se borra
        String no = comprobar(c, parte, i, ya);
        if (no != null) { borrar(parte); Registro.w(TAG, "actualizar: archivo rechazado (" + no + ")"); return "La descarga no pasó la comprobación (" + no + "), así que la borré y no instalé nada."; }
        Registro.i(TAG, "actualizar: archivo comprobado (tamaño, SHA-256, paquete, versión y firma)");
        if (Build.VERSION.SDK_INT >= 26 && !c.getPackageManager().canRequestPackageInstalls()) {
            Intent ajuste = new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:" + c.getPackageName())).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            try { c.startActivity(ajuste); } catch (Exception ignorada) { /* sin esa pantalla */ }
            Registro.i(TAG, "actualizar: falta el permiso de instalar desde Nexa");
            return "Ya la descargué y está bien. Android pide, una sola vez, que permitas instalar apps desde Nexa: te abrí esa pantalla; activa «Permitir de esta fuente», vuelve y dime «actualízate».";
        }
        if (pruebaSinInstalar) { Registro.i(TAG, "actualizar: (prueba) se abriría el instalador"); return "Lista. Android te va a preguntar si quieres actualizar: toca Actualizar."; }
        instalar(c, parte);
        return "Lista. Android te va a preguntar si quieres actualizar Nexa: toca Actualizar, abajo a la derecha. Tus ajustes y avisos se quedan.";
    }

    /** null si bajó entero; si no, por qué no. Sigue donde quedó si ya había una parte. */
    private static String bajar(Context c, String url, File parte, long total) {
        HttpURLConnection con = null;
        try {
            long ya = parte.isFile() ? parte.length() : 0;
            if (ya > total) { borrar(parte); ya = 0; }
            if (ya == total) return null;
            con = (HttpURLConnection) new URL(url).openConnection();
            con.setConnectTimeout(15000); con.setReadTimeout(30000); con.setInstanceFollowRedirects(false); con.setUseCaches(false);
            con.setRequestProperty("User-Agent", "NexaAndroid");
            if (url.startsWith(Ajustes.api(c) + "/")) { String t = Ajustes.token(c); if (!t.isEmpty()) con.setRequestProperty("Authorization", "Bearer " + t); }
            if (ya > 0) con.setRequestProperty("Range", "bytes=" + ya + "-");
            int st = con.getResponseCode();
            if (st == 200) ya = 0; else if (st != 206) return "estado " + st;
            try (InputStream in = con.getInputStream(); RandomAccessFile out = new RandomAccessFile(parte, "rw")) {
                out.setLength(ya); out.seek(ya);
                byte[] buf = new byte[65536];
                int n, ultimo = -1;
                while ((n = in.read(buf)) > 0) {
                    ya += n;
                    if (ya > total) return "más grande de lo dicho";
                    out.write(buf, 0, n);
                    int pct = (int) (ya * 100 / total);
                    if (pct != ultimo && pct % 5 == 0) { ultimo = pct; barra(c, pct); }
                }
            }
            return ya == total ? null : "incompleta";
        } catch (Exception e) {
            return e.getClass().getSimpleName();
        } finally { if (con != null) con.disconnect(); }
    }

    /** null si el archivo es la versión anunciada, de esta misma app y con su misma firma; si no, qué falló. */
    static String comprobar(Context c, File f, Version.Info i, int ya) {
        try {
            if (f.length() != i.bytes) return "el tamaño no coincide";
            MessageDigest md = MessageDigest.getInstance("SHA-256");
            try (InputStream in = new FileInputStream(f)) { byte[] b = new byte[65536]; int n; while ((n = in.read(b)) > 0) md.update(b, 0, n); }
            if (!Version.hex(md.digest()).equals(i.sha256)) return "el archivo está dañado o no es el anunciado";
            PackageManager pm = c.getPackageManager();
            int banderas = Build.VERSION.SDK_INT >= 28 ? PackageManager.GET_SIGNING_CERTIFICATES : PackageManager.GET_SIGNATURES;
            PackageInfo nueva = pm.getPackageArchiveInfo(f.getAbsolutePath(), banderas);
            if (nueva == null) return "no es una app de Android";
            if (!c.getPackageName().equals(nueva.packageName)) return "es otra app";
            long codigo = Build.VERSION.SDK_INT >= 28 ? nueva.getLongVersionCode() : nueva.versionCode;
            if (codigo != i.codigo || codigo <= ya) return "no es la versión anunciada";
            Set<String> antes = firmas(pm.getPackageInfo(c.getPackageName(), banderas)), despues = firmas(nueva);
            if (antes.isEmpty() || !antes.equals(despues)) return "la firma es distinta";
            return null;
        } catch (Exception e) { return "no se pudo leer"; }
    }

    @SuppressWarnings("deprecation")
    private static Set<String> firmas(PackageInfo pi) throws Exception {
        Set<String> s = new HashSet<>();
        Signature[] f = null;
        if (Build.VERSION.SDK_INT >= 28) { if (pi.signingInfo != null) f = pi.signingInfo.hasMultipleSigners() ? pi.signingInfo.getApkContentsSigners() : pi.signingInfo.getSigningCertificateHistory(); }
        else f = pi.signatures;
        if (f != null) for (Signature x : f) s.add(Version.hex(MessageDigest.getInstance("SHA-256").digest(x.toByteArray())));
        return s;
    }

    private static void instalar(Context c, File f) throws Exception {
        PackageInstaller pi = c.getPackageManager().getPackageInstaller();
        PackageInstaller.SessionParams sp = new PackageInstaller.SessionParams(PackageInstaller.SessionParams.MODE_FULL_INSTALL);
        sp.setAppPackageName(c.getPackageName());
        int id = pi.createSession(sp);
        try (PackageInstaller.Session s = pi.openSession(id)) {
            try (OutputStream out = s.openWrite("nexa.apk", 0, f.length()); InputStream in = new FileInputStream(f)) {
                byte[] b = new byte[65536]; int n; while ((n = in.read(b)) > 0) out.write(b, 0, n);
                s.fsync(out);
            }
            int fl = PendingIntent.FLAG_UPDATE_CURRENT | (Build.VERSION.SDK_INT >= 31 ? PendingIntent.FLAG_MUTABLE : 0);
            s.commit(PendingIntent.getBroadcast(c, id, new Intent(c, Aviso.class).setAction(INSTALADA), fl).getIntentSender());
        }
        Registro.i(TAG, "actualizar: instalador abierto");
    }

    private static void borrar(File f) { if (f != null && f.exists() && !f.delete()) Registro.w(TAG, "actualizar: no se pudo borrar un archivo viejo"); }

    /** El botón «Actualizar» de la notificación y la respuesta del instalador de Android. No exportado. */
    public static final class Aviso extends BroadcastReceiver {
        @Override public void onReceive(Context c, Intent i) {
            if (ACTUALIZAR.equals(i.getAction())) {
                ManosNexa m = ManosNexa.viva;
                actualizar(c, t -> { if (m != null) m.decirEnVozDesdeFuera(t); else notificar(c, "Nexa", t, false); });
                return;
            }
            if (!INSTALADA.equals(i.getAction())) return;
            int st = i.getIntExtra(PackageInstaller.EXTRA_STATUS, PackageInstaller.STATUS_FAILURE);
            if (st == PackageInstaller.STATUS_PENDING_USER_ACTION) {
                @SuppressWarnings("deprecation") Intent confirmar = i.getParcelableExtra(Intent.EXTRA_INTENT);
                if (confirmar != null) { confirmar.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK); try { c.startActivity(confirmar); } catch (Exception e) { notificar(c, "Nexa", "Abre Nexa y dime «actualízate» para terminar.", true); } }
                return;
            }
            if (st != PackageInstaller.STATUS_SUCCESS) {
                Registro.i(TAG, "actualizar: el instalador terminó sin instalar (" + st + ")");
                ManosNexa m = ManosNexa.viva;
                String t = st == PackageInstaller.STATUS_FAILURE_ABORTED ? "No se instaló: se canceló en la pantalla de Android. Cuando quieras, dime «actualízate»." : "Android no pudo instalar la actualización. Inténtalo de nuevo con «actualízate».";
                if (m != null) m.decirEnVozDesdeFuera(t); else notificar(c, "Nexa", t, true);
            }
        }
    }
}
