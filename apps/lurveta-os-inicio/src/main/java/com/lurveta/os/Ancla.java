package com.lurveta.os;

import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.ServiceConnection;
import android.content.ComponentName;
import android.os.Binder;
import android.os.IBinder;

/**
 * Mantiene despierta a Nexa mientras el inicio (o la cámara) está al frente. No hace nada más. Android congela a los pocos segundos la app
 * que nadie está mirando, y el toque al micrófono le llegaba tarde. Corre en el proceso de Nexa, no en el del inicio.
 */
public class Ancla extends Service {
    @Override public IBinder onBind(Intent i) { return new Binder(); }

    static final class Cabo implements ServiceConnection {
        private boolean puesto;
        void pon(Context c) { if (puesto) return; puesto = true; try { c.bindService(new Intent(c, Ancla.class), this, Context.BIND_AUTO_CREATE); } catch (RuntimeException e) { android.util.Log.w(InicioActivity.TAG, "ancla: " + e); } }
        void quita(Context c) { if (!puesto) return; puesto = false; try { c.unbindService(this); } catch (IllegalArgumentException ignorada) { /* no estaba */ } }
        @Override public void onServiceConnected(ComponentName n, IBinder b) { }
        @Override public void onServiceDisconnected(ComponentName n) { }
    }
}
