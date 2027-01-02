package com.lurveta.nexa;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.job.JobInfo;
import android.app.job.JobParameters;
import android.app.job.JobScheduler;
import android.app.job.JobService;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.ResolveInfo;
import android.net.Uri;
import android.os.Bundle;

import java.util.List;

/**
 * Comprar un plan sin salir de Nexa: abre la ventana de Mercado Pago o PayPal encima de la app, no la mira ni la toca mientras
 * está abierta, y pregunta al servidor cómo quedó. Si la persona se fue a otra cosa, avisa cuando el pago se resuelve.
 */
public class CompraNexa extends JobService {
    private static final String TAG = "ManosNexa", CANAL = "compras";
    private static final int TRABAJO = 7302, AVISO = 7410;
    private static volatile long abierta;
    private static volatile String con = "";

    private static SharedPreferences p(Context c) { return c.getApplicationContext().getSharedPreferences("nexa_compra", Context.MODE_PRIVATE); }

    /** Abre la ventana del proveedor. false si la dirección no es de ellos o no hay con qué abrirla. */
    static boolean abrir(Context c, String url, String id) {
        if (!Compra.ventana(url) || !Compra.id(id)) { Registro.w(TAG, "compra: dirección de pago que no es de Mercado Pago ni de PayPal; no se abre"); return false; }
        String nav = navegador(c);
        // Una pestaña del navegador encima de Nexa (con su candado y su dirección a la vista), sin librerías: así lo define Android
        Intent i = new Intent(Intent.ACTION_VIEW, Uri.parse(url)).addCategory(Intent.CATEGORY_BROWSABLE);
        Bundle b = new Bundle();
        b.putBinder("android.support.customtabs.extra.SESSION", null);
        i.putExtras(b).putExtra("android.support.customtabs.extra.TOOLBAR_COLOR", 0xFF09090B).putExtra("android.support.customtabs.extra.TITLE_VISIBILITY", 0)
            .putExtra("androidx.browser.customtabs.extra.SHARE_STATE", 2);
        if (!nav.isEmpty()) i.setPackage(nav);
        ManosNexa m = ManosNexa.viva;
        if (m != null) m.parar();                    // nada de lo que venía haciendo sigue encima de la ventana de pago
        abierta = System.currentTimeMillis(); con = nav;
        try { c.startActivity(i); }
        catch (Exception e) { abierta = 0; Registro.w(TAG, "compra: no se pudo abrir la ventana (" + e.getClass().getSimpleName() + ")"); return false; }
        seguir(c, id, 0);
        Registro.i(TAG, "compra: ventana de pago abierta; ahí no se lee ni se toca nada");
        return true;
    }

    /** El navegador de la persona si sabe abrir pestañas encima de otra app; si no, el primero que sepa; "" si ninguno. */
    private static String navegador(Context c) {
        try {
            android.content.pm.PackageManager pm = c.getPackageManager();
            ResolveInfo suyo = pm.resolveActivity(new Intent(Intent.ACTION_VIEW, Uri.parse("https://lurveta.com")).addCategory(Intent.CATEGORY_BROWSABLE), 0);
            String elegido = suyo == null || suyo.activityInfo == null ? "" : suyo.activityInfo.packageName, primero = "";
            List<ResolveInfo> l = pm.queryIntentServices(new Intent("android.support.customtabs.action.CustomTabsService"), 0);
            for (ResolveInfo r : l) { String k = r.serviceInfo.packageName; if (k.equals(elegido)) return k; if (primero.isEmpty()) primero = k; }
            return primero;
        } catch (Exception e) { return ""; }
    }

    /** ¿Lo de delante es la ventana de pago? Lo pregunta el candado de ManosNexa antes de leer, capturar, tocar o escribir. */
    static boolean tapa(String paquete) { return Compra.tapa(paquete, abierta, con, System.currentTimeMillis()); }
    /** Solo la versión de prueba (PruebaOrden): esa pantalla hace de ventana de pago, o esa compra queda en camino. */
    static void prueba(String paquete) { if (BuildConfig.DEBUG) { con = paquete; abierta = System.currentTimeMillis(); } }
    static void sigue(Context c, String id) { if (BuildConfig.DEBUG) seguir(c, id, 0); }
    /** La persona volvió a Nexa: se acabó la ventana. true si había una puesta. */
    static boolean volvio() { boolean habia = abierta > 0; abierta = 0; con = ""; return habia; }

    // ── Seguimiento: el plan lo enciende el servidor; aquí solo se pregunta y se avisa ──
    private static void seguir(Context c, String id, int vez) {
        p(c).edit().putString("id", id).putInt("vez", vez).putString("de", Ajustes.usuario(c)).apply();
        programar(c, vez);
    }
    private static void programar(Context c, int vez) {
        long en = Compra.espera(vez);
        JobScheduler js = (JobScheduler) c.getSystemService(Context.JOB_SCHEDULER_SERVICE);
        if (js == null || en < 0) { olvidar(c); return; }
        try { js.schedule(new JobInfo.Builder(TRABAJO, new ComponentName(c, CompraNexa.class)).setMinimumLatency(en).setOverrideDeadline(en * 2).setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY).setPersisted(true).build()); }
        catch (Exception e) { Registro.w(TAG, "compra: no se pudo programar el seguimiento", e); }
    }
    /** Ya se vio cómo quedó (en la pantalla o en el aviso). */
    static void olvidar(Context c) {
        p(c).edit().clear().apply();
        JobScheduler js = (JobScheduler) c.getSystemService(Context.JOB_SCHEDULER_SERVICE);
        if (js != null) js.cancel(TRABAJO);
    }
    /** La compra que quedó sin resolver, para que la app la retome al abrirse; "" si no hay. */
    static String pendiente(Context c) { return Ajustes.usuario(c).equals(p(c).getString("de", "")) ? p(c).getString("id", "") : ""; }

    @Override
    public boolean onStartJob(final JobParameters q) {
        new Thread(() -> {
            try { revisar(getApplicationContext()); } catch (Exception e) { Registro.w(TAG, "compra: no se pudo revisar (" + e.getClass().getSimpleName() + ")"); }
            jobFinished(q, false);
        }, "nexa-compra").start();
        return true;
    }
    @Override
    public boolean onStopJob(JobParameters q) { return true; }

    static void revisar(Context c) {
        String id = pendiente(c);
        if (!Compra.id(id)) { olvidar(c); return; }
        int vez = p(c).getInt("vez", 0);
        Red.Respuesta r = Red.pedir(c, "GET", "/tienda/ventana/" + id, null, 20000);
        org.json.JSONObject x = r.status == 200 ? r.json.optJSONObject("compra") : null;
        String estado = x == null ? "" : x.optString("estado");
        if (r.status == 404 || "cancelada".equals(estado) || "vencida".equals(estado)) { olvidar(c); return; }
        String[] t = Compra.aviso(estado, x == null ? "" : x.optString("nombre"));
        // Un rechazo no se avisa si la ventana sigue abierta: ahí la persona puede estar probando otra tarjeta
        if (t[0].isEmpty() || ("rechazada".equals(estado) && abierta > 0)) { p(c).edit().putInt("vez", vez + 1).apply(); programar(c, vez + 1); return; }
        olvidar(c);
        Registro.i(TAG, "compra: " + estado);
        notificar(c, t[0], t[1]);
        ManosNexa m = ManosNexa.viva;
        if (m != null && abierta == 0) m.decirCuandoPueda(t[0] + ". " + t[1]);
    }

    private static void notificar(Context c, String titulo, String texto) {
        try {
            NotificationManager nm = (NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE);
            if (nm == null) return;
            if (android.os.Build.VERSION.SDK_INT >= 26 && nm.getNotificationChannel(CANAL) == null) nm.createNotificationChannel(new NotificationChannel(CANAL, "Tu plan", NotificationManager.IMPORTANCE_DEFAULT));
            Intent abrir = new Intent(c, MainActivity.class).putExtra("abrir", "miplan").addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
            nm.notify(AVISO, (android.os.Build.VERSION.SDK_INT >= 26 ? new Notification.Builder(c, CANAL) : new Notification.Builder(c)).setSmallIcon(R.drawable.ic_aviso).setColor(0xFFF2A65A).setContentTitle(titulo).setContentText(texto)
                .setStyle(new Notification.BigTextStyle().bigText(texto)).setAutoCancel(true)
                .setContentIntent(PendingIntent.getActivity(c, 6, abrir, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE)).build());
        } catch (Exception e) { Registro.w(TAG, "compra: no se pudo notificar (" + e.getClass().getSimpleName() + ")"); }
    }
}
