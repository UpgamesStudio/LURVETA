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

/** Encuentra la mano en una imagen, dentro del celular: esta app no tiene permiso de internet, así que la imagen no puede salir por aquí. */
final class OjoMano implements AutoCloseable {
    static final String TAG = "LurvetaOS"; private HandLandmarker d; private long ultimo; private int malos;
    /** Con qué trabaja: el procesador gráfico si se deja, si no el normal. */
    String con = ""; double ms; int vistas;

    OjoMano(Context c, boolean grafico) {
        if (grafico) try { abrir(c, Delegate.GPU); con = "gráfico"; return; } catch (RuntimeException | UnsatisfiedLinkError e) { Log.w(TAG, "mano: sin procesador gráfico: " + e); }
        abrir(c, Delegate.CPU); con = "normal";
    }
    private void abrir(Context c, Delegate q) {
        d = HandLandmarker.createFromOptions(c, HandLandmarker.HandLandmarkerOptions.builder().setBaseOptions(BaseOptions.builder().setModelAssetPath("mano.task").setDelegate(q).build())
            .setRunningMode(RunningMode.VIDEO).setNumHands(1).setMinHandDetectionConfidence(.6f).setMinHandPresenceConfidence(.6f).setMinTrackingConfidence(.55f).build());
    }
    /** Los 21 puntos (x, y, z), o nulo si no hay mano. La imagen se usa y se olvida: no se guarda. */
    float[] mira(Bitmap b, long t) {
        t = Math.max(t, ultimo + 1); ultimo = t; long a = SystemClock.elapsedRealtimeNanos(); HandLandmarkerResult r;
        try { r = d.detectForVideo(new BitmapImageBuilder(b).build(), t); malos = 0; } catch (RuntimeException e) { if (++malos == 1 || malos % 100 == 0) Log.w(TAG, "mano: no pude mirar: " + e); return null; }
        double m = (SystemClock.elapsedRealtimeNanos() - a) / 1e6; ms = vistas++ < 3 ? m : ms * .9 + m * .1;
        if (r == null || r.landmarks().isEmpty()) return null; List<NormalizedLandmark> l = r.landmarks().get(0); if (l.size() < Mano.PUNTOS) return null;
        float[] p = new float[Mano.PUNTOS * 3]; for (int i = 0; i < Mano.PUNTOS; i++) { NormalizedLandmark n = l.get(i); p[i * 3] = n.x(); p[i * 3 + 1] = n.y(); p[i * 3 + 2] = n.z(); } return p;
    }
    boolean roto() { return malos > 30; }
    @Override public void close() { if (d != null) d.close(); d = null; }
}
