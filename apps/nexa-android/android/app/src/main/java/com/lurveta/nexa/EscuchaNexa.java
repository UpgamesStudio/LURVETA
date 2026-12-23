package com.lurveta.nexa;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.speech.RecognitionListener;
import android.speech.RecognizerIntent;
import android.speech.SpeechRecognizer;

import java.util.regex.Matcher;
import java.util.regex.Pattern;

// «Di nexa»: Nexa escuchando siempre (EXPERIMENTAL, solo para la versión de prueba del dueño).
// Un servicio en primer plano, con su aviso fijo, sostiene el oído que espera la palabra «nexa» (OidoClave): el
// reconocimiento de voz del propio teléfono, reiniciado en bucle. Cuando lo reconocido contiene «nexa», lo que
// venga después es la orden («nexa abre Spotify»); si solo se dijo «nexa», se abre el panel a escuchar.
// Costos que el dueño aceptó: micrófono siempre encendido (Android muestra su indicador y este aviso fijo),
// más batería y, según el teléfono, el audio puede ir al servicio de voz de Google.
// Si el teléfono cierra este servicio o no lo deja arrancar con la app cerrada, el servicio de accesibilidad lo
// revive o escucha él mismo (ManosNexa.vigilarOido): la persona no tiene que abrir la app para que vuelva a oír.
public class EscuchaNexa extends Service {
    private static final String TAG = "EscuchaNexa", CANAL = "escucha";
    private static final Pattern CLAVE = Pattern.compile("(?:^|\\s)(?:nexa|nexas|nexsa|neksa|necsa|nexia|neza|next a)(?=$|[\\s,.!?])");
    static volatile EscuchaNexa viva;
    /** Solo para las pruebas: el arranque falla como cuando Android no deja abrir el micrófono con la app cerrada. */
    static volatile boolean pruebaSinArranque;

    private OidoClave oido;

    /** Lo enciende la persona, con la app delante (su interruptor o al abrir la app). */
    static void encender(Context c) {
        Ajustes.escucha(c, true);
        negado = false;
        try {
            Intent i = new Intent(c, EscuchaNexa.class);
            if (Build.VERSION.SDK_INT >= 26) c.startForegroundService(i); else c.startService(i);
        } catch (Exception e) { Registro.w(TAG, "no se pudo encender: " + e.getClass().getSimpleName()); }
    }

    /** Android ya dijo que no a arrancar este servicio con la app cerrada: no se insiste hasta que la persona abra la app. */
    static volatile boolean negado;

    /**
     * Lo revive el servicio de accesibilidad, sin tocar el ajuste y con la app cerrada. Se pide como servicio corriente
     * (no «en primer plano»): si Android no lo deja, lo dice aquí con una excepción y no tumba la app más tarde.
     */
    static boolean revivir(Context c) {
        if (negado) return false;
        try { c.startService(new Intent(c, EscuchaNexa.class)); return true; }
        catch (Exception e) { negado = true; Registro.w(TAG, "Android no dejó revivir el servicio de escucha: " + e.getClass().getSimpleName()); return false; }
    }

    static void apagar(Context c) {
        Ajustes.escucha(c, false);
        c.stopService(new Intent(c, EscuchaNexa.class));
        OidoClave o = OidoClave.activo;
        if (o != null) o.parar();
    }

    /** El panel pide silencio mientras dicta una orden o Nexa habla, para no oírse a sí misma. */
    static void pausa(boolean si) { OidoClave.pausa(si); }

    @Override
    public IBinder onBind(Intent i) { return null; }

    @Override
    public int onStartCommand(Intent i, int flags, int id) {
        if (i != null && "parar".equals(i.getAction())) { apagar(this); stopSelf(); return START_NOT_STICKY; }   // la persona tocó «Apagar»
        try {
            NotificationManager nm = (NotificationManager) getSystemService(NOTIFICATION_SERVICE);
            if (Build.VERSION.SDK_INT >= 26 && nm != null && nm.getNotificationChannel(CANAL) == null) nm.createNotificationChannel(new NotificationChannel(CANAL, "Nexa te escucha", NotificationManager.IMPORTANCE_LOW));
            PendingIntent parar = PendingIntent.getService(this, 1, new Intent(this, EscuchaNexa.class).setAction("parar"), PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
            Notification.Builder b = Build.VERSION.SDK_INT >= 26 ? new Notification.Builder(this, CANAL) : new Notification.Builder(this);
            Notification n = b.setSmallIcon(R.drawable.ic_aviso).setColor(0xFFF2A65A).setContentTitle("Nexa te escucha").setContentText("Di «nexa» y lo que necesitas. Toca Apagar para cerrar el micrófono.")
                .setOngoing(true).addAction(new Notification.Action.Builder(null, "Apagar", parar).build()).build();
            if (Build.VERSION.SDK_INT >= 30) startForeground(7302, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_MICROPHONE); else startForeground(7302, n);
            if (pruebaSinArranque) throw new SecurityException("prueba: sin arranque");
        } catch (Exception e) {
            // Android no deja abrir el micrófono a un servicio que arranca con la app cerrada (tras reiniciar el teléfono,
            // o cuando el sistema lo revive). El ajuste queda como estaba: el servicio de accesibilidad toma el relevo.
            Registro.w(TAG, "Android no dejó arrancar la escucha con su aviso: " + e.getClass().getSimpleName());
            negado = true;
            try { stopForeground(true); } catch (Exception ignorada) { /* no llegó a estar en primer plano */ }
            stopSelf();
            return START_NOT_STICKY;
        }
        viva = this;
        OidoClave.pausa(false);
        if (oido == null) oido = new OidoClave(this, "el servicio de escucha");
        oido.empezar();
        Registro.i(TAG, "encendida");
        return START_STICKY;
    }

    @Override
    public void onTaskRemoved(Intent i) {
        Registro.i(TAG, "Nexa salió de recientes; la escucha sigue");
        super.onTaskRemoved(i);
    }

    @Override
    public void onDestroy() {
        if (viva == this) viva = null;
        if (oido != null) { oido.parar(); oido = null; }
        Registro.i(TAG, "apagada");
        super.onDestroy();
    }

    /** Si lo dicho trae «nexa», devuelve la orden que viene después ("" si solo se dijo «nexa»); si no, null. */
    static String orden(String dicho) {
        String l = Ordenes.llano(dicho).replaceAll("[¿¡]", "");
        Matcher m = CLAVE.matcher(l);
        if (!m.find()) return null;
        String resto = l.length() == dicho.length() ? dicho.substring(m.end()) : l.substring(m.end());
        return resto.replaceAll("^[\\s,.:;!?]+", "").trim();
    }
}
