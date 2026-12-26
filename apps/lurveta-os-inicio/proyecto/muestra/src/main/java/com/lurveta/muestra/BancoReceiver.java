package com.lurveta.muestra;

import android.content.BroadcastReceiver;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.ServiceConnection;
import android.os.Bundle;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.os.Message;
import android.os.Messenger;
import android.os.RemoteException;
import android.util.Log;

/** El banco de pruebas: le habla al inicio igual que Nexa. También sirve de ejemplo del puente. */
public class BancoReceiver extends BroadcastReceiver {
    private static Messenger puente;
    private static final Messenger VUELTA = new Messenger(new Handler(Looper.getMainLooper(), m -> { Bundle d = m.getData(); Log.i("BANCO", "a Nexa: " + d.getString("op") + (d.containsKey("si") ? " " + d.getBoolean("si") : "") + (d.containsKey("texto") ? " «" + d.getString("texto") + "»" : "")); return true; }));
    private static final ServiceConnection ENLACE = new ServiceConnection() {
        @Override public void onServiceConnected(ComponentName n, IBinder s) { puente = new Messenger(s); envia(2, new Bundle()); Log.i("BANCO", "nexa: conectada"); }
        @Override public void onServiceDisconnected(ComponentName n) { puente = null; Log.i("BANCO", "nexa: el inicio se cayó"); }
    };
    private static void envia(int que, Bundle b) { Message m = Message.obtain(null, que); m.replyTo = VUELTA; m.setData(b); try { if (puente != null) puente.send(m); } catch (RemoteException e) { Log.i("BANCO", "no llegó: " + e); } }
    @Override public void onReceive(Context c0, Intent i) {
        Context c = c0.getApplicationContext(); Bundle b = i.getExtras() == null ? new Bundle() : new Bundle(i.getExtras()); String q = String.valueOf(b.getString("hace")); b.remove("hace");
        if (q.equals("nexa")) c.bindService(new Intent().setClassName(c, "com.lurveta.os.PuenteInicio"), ENLACE, Context.BIND_AUTO_CREATE);
        else if (q.equals("alarma")) { java.util.Calendar k = java.util.Calendar.getInstance(); double h = b.getFloat("num"); k.set(java.util.Calendar.HOUR_OF_DAY, (int) h); k.set(java.util.Calendar.MINUTE, (int) Math.round(h % 1 * 60)); k.set(java.util.Calendar.SECOND, 0); android.app.PendingIntent p = android.app.PendingIntent.getActivity(c, 7, new Intent(c, NexaActivity.class), android.app.PendingIntent.FLAG_IMMUTABLE); c.getSystemService(android.app.AlarmManager.class).setAlarmClock(new android.app.AlarmManager.AlarmClockInfo(k.getTimeInMillis(), p), p); Log.i("BANCO", "nexa: recordatorio puesto como alarma"); }
        else if (q.equals("mata")) { Log.i("BANCO", "Nexa se cae"); android.os.Process.killProcess(android.os.Process.myPid()); }
        else if (q.equals("orden")) { if (b.containsKey("num")) b.putDouble("n", b.getFloat("num")); float[] f = b.getFloatArray("horas"); if (f != null) { double[] o = new double[f.length]; for (int k = 0; k < f.length; k++) o[k] = f[k]; b.putDoubleArray("hora", o); } if (b.containsKey("chats")) { int[] n = b.getIntArray("n"); boolean[] s = new boolean[n == null ? 0 : n.length]; java.util.Arrays.fill(s, true); b.putBooleanArray("chat", s); } envia(1, b); }
    }
}
