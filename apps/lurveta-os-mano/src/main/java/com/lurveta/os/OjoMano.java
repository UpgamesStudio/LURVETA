package com.lurveta.os;

import android.content.Context;
import android.graphics.Bitmap;
import android.os.SystemClock;
import android.util.Log;

import com.google.mediapipe.framework.image.BitmapImageBuilder;
import com.google.mediapipe.tasks.components.containers.NormalizedLandmark;
import com.google.mediapipe.tasks.core.BaseOptions;
import com.google.mediapipe.tasks.core.Delegate;
import com.google.mediapipe.tasks.vision.core.RunningMode;
import com.google.mediapipe.tasks.vision.handlandmarker.HandLandmarker;
import com.google.mediapipe.tasks.vision.handlandmarker.HandLandmarkerResult;

import java.util.List;

/** Encuentra la mano en una imagen, dentro del celular: ni esta clase ni la librería la envían a ninguna parte. */
final class OjoMano implements AutoCloseable {
    static final String TAG = "LurvetaOS"; private HandLandmarker d; private long ultimo; private int malos;
    /** Con qué trabaja: el procesador gráfico si se deja, si no el normal. */
    String con = ""; double ms; int vistas; private final Context c;
    /** Por qué no arrancó o qué falló, con el error exacto: es lo que copia «Copiar detalle». */
    final StringBuilder detalle = new StringBuilder(); Throwable fallo;

    OjoMano(Context c) { this.c = c; }
    /** Primero el procesador gráfico, después el normal; si ninguno puede, lo intenta todo una vez más. Falso si la mano no va a funcionar. */
    boolean arranca() {
        boolean grafico = !cayo();
        for (int i = 0; i < 2; i++) { if (i > 0) SystemClock.sleep(1200); if (grafico && prueba(Delegate.GPU, i)) return true; if (prueba(Delegate.CPU, i)) return true; }
        return false;
    }
    /** El gráfico abrió pero no mira bien: se sigue con el normal. */
    boolean alNormal() { close(); malos = 0; if (con.equals("normal")) return false; marca(true); return prueba(Delegate.CPU, 0); }
    private boolean prueba(Delegate q, int vuelta) {
        boolean g = q == Delegate.GPU; if (g) marca(true);
        try { abrir(c, q); con = g ? "gráfico" : "normal"; return true; }
        catch (Throwable e) { if (g) marca(false); d = null; fallo = e; Log.w(TAG, "mano: no arrancó con el procesador " + (g ? "gráfico" : "normal") + ": " + e); detalle.append(g ? "Gráfico" : "Normal").append(", intento ").append(vuelta + 1).append(": ").append(cuenta(e)).append('\n'); return false; }
    }
    /** El error y sus causas, cada uno con los primeros pasos de dónde salió. */
    static String cuenta(Throwable e) {
        StringBuilder s = new StringBuilder(); for (int i = 0; e != null && i < 4; i++, e = e.getCause() == e ? null : e.getCause()) { if (i > 0) s.append("\n  por "); s.append(e); StackTraceElement[] t = e.getStackTrace(); for (int k = 0; k < Math.min(4, t.length); k++) s.append("\n    ").append(t[k]); } return s.toString();
    }
    // Si el procesador gráfico tumba esta pantalla (se cae el proceso, sin error que atrapar) o deja de mirar, la próxima vez se va directo al normal
    private android.content.SharedPreferences notas() { return c.getSharedPreferences("mano", Context.MODE_PRIVATE); }
    private void marca(boolean si) { notas().edit().putBoolean("grafico_en_prueba", si).commit(); }
    private boolean cayo() { if (!notas().getBoolean("grafico_en_prueba", false)) return false; detalle.append("Gráfico: la vez pasada falló, no se usa\n"); return true; }
    private void abrir(Context c, Delegate q) {
        d = HandLandmarker.createFromOptions(c, HandLandmarker.HandLandmarkerOptions.builder().setBaseOptions(BaseOptions.builder().setModelAssetPath("mano.task").setDelegate(q).build())
            .setRunningMode(RunningMode.VIDEO).setNumHands(1).setMinHandDetectionConfidence(.6f).setMinHandPresenceConfidence(.6f).setMinTrackingConfidence(.55f).build());
    }
    /** Los 21 puntos (x, y, z), o nulo si no hay mano. La imagen se usa y se olvida: no se guarda. */
    float[] mira(Bitmap b, long t) {
        t = Math.max(t, ultimo + 1); ultimo = t; long a = SystemClock.elapsedRealtimeNanos(); HandLandmarkerResult r;
        try { r = d.detectForVideo(new BitmapImageBuilder(b).build(), t); malos = 0; } catch (RuntimeException | LinkageError e) { if (malos == 0) { fallo = e; if (detalle.length() < 4000) detalle.append("Al mirar, ").append(con).append(": ").append(cuenta(e)).append('\n'); } if (++malos == 1 || malos % 100 == 0) Log.w(TAG, "mano: no pude mirar: " + e); return null; }
        if (vistas == 5 && con.equals("gráfico")) marca(false);
        double m = (SystemClock.elapsedRealtimeNanos() - a) / 1e6; ms = vistas++ < 3 ? m : ms * .9 + m * .1;
        if (r == null || r.landmarks().isEmpty()) return null; List<NormalizedLandmark> l = r.landmarks().get(0); if (l.size() < Mano.PUNTOS) return null;
        float[] p = new float[Mano.PUNTOS * 3]; for (int i = 0; i < Mano.PUNTOS; i++) { NormalizedLandmark n = l.get(i); p[i * 3] = n.x(); p[i * 3 + 1] = n.y(); p[i * 3 + 2] = n.z(); } return p;
    }
    boolean roto() { return malos > 30; }
    /** Al cerrar bien con el gráfico sano se borra la marca: salir antes de las primeras miradas no es una caída. */
    @Override public void close() { boolean sano = d != null && malos == 0 && con.equals("gráfico"); if (d != null) d.close(); d = null; if (sano) marca(false); }
}
