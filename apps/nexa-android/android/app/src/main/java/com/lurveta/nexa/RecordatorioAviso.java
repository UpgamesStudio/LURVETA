package com.lurveta.nexa;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

/**
 * Recibe la alarma de los recordatorios, los botones «Listo» y «En 10 min» de su notificación, y el encendido del
 * teléfono (o un cambio de hora), para volver a programar lo pendiente y decir lo que se pasó mientras estuvo apagado.
 * No se exporta: solo le llegan los avisos del sistema y los de la propia app.
 */
public class RecordatorioAviso extends BroadcastReceiver {
    @Override
    public void onReceive(Context c, Intent i) {
        String a = i == null || i.getAction() == null ? "" : i.getAction();
        String ids = i == null ? null : i.getStringExtra("ids");
        if (RecordatoriosNexa.LISTO.equals(a) && ids != null) RecordatoriosNexa.listo(c, ids);
        else if (RecordatoriosNexa.LUEGO.equals(a) && ids != null) RecordatoriosNexa.posponer(c, ids, Recordatorios.LUEGO_MIN);
        else if (RecordatoriosNexa.SUENA.equals(a)) RecordatoriosNexa.alSonar(c);
        else if (AutomaticasNexa.SUENA.equals(a)) AutomaticasNexa.alSonar(c, i.getLongExtra("cuando", 0));
        else if (LuegoNexa.SUENA.equals(a)) LuegoNexa.alSonar(c);
        else if (TratoNexa.SUENA.equals(a)) TratoNexa.alSonar(c);
        else if (ContestoNexa.RONDA.equals(a)) { final PendingResult p = goAsync(); ContestoNexa.ronda(c, () -> { if (p != null) p.finish(); }); }
        else if (a.startsWith(CreadorNexa.SUENA)) CreadorNexa.alSonar(c, a.substring(CreadorNexa.SUENA.length() + 1), i.getLongExtra("cuando", 0));
        // Al encender: unos segundos de margen, para que las manos de Nexa ya estén arriba y lo pueda decir en voz alta
        else if (Intent.ACTION_BOOT_COMPLETED.equals(a) || Intent.ACTION_MY_PACKAGE_REPLACED.equals(a)) { RecordatoriosNexa.programar(c, System.currentTimeMillis() + 25000); AutomaticasNexa.leer(c); AutomaticasNexa.programar(c); CreadorNexa.programar(c); LuegoNexa.programar(c); TratoNexa.programar(c); ContestoNexa.volver(c); }
        else if (Intent.ACTION_TIME_CHANGED.equals(a) || Intent.ACTION_TIMEZONE_CHANGED.equals(a)) { RecordatoriosNexa.programar(c); AutomaticasNexa.leer(c); AutomaticasNexa.programar(c); CreadorNexa.programar(c); LuegoNexa.programar(c); TratoNexa.programar(c); ContestoNexa.volver(c); }
    }
}
