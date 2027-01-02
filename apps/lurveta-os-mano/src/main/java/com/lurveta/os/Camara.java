package com.lurveta.os;

import android.annotation.SuppressLint;
import android.content.Context;
import android.content.pm.PackageManager;
import android.graphics.SurfaceTexture;
import android.hardware.camera2.CameraCaptureSession;
import android.hardware.camera2.CameraCharacteristics;
import android.hardware.camera2.CameraDevice;
import android.hardware.camera2.CameraManager;
import android.hardware.camera2.CaptureRequest;
import android.media.MediaPlayer;
import android.os.Handler;
import android.os.HandlerThread;
import android.util.Log;
import android.util.Range;
import android.view.Surface;

import java.util.Collections;

/** La cámara de atrás, a 1280 × 720. En la prueba, un video grabado en su lugar. */
final class Camara {
    private static final String TAG = "LurvetaOS"; private HandlerThread hilo; private Handler h; private CameraDevice cam; private CameraCaptureSession ses; private Surface s; private MediaPlayer video; private volatile boolean fin; private int intentos;
    volatile String estado = ""; /** El error exacto, para copiarlo; vacío si no hubo. */ volatile String detalle = "";

    void abrir(Context c, SurfaceTexture t, java.io.File prueba) {
        if (prueba != null) { try { s = new Surface(t); video = new MediaPlayer(); video.setDataSource(prueba.getPath()); video.setSurface(s); video.setLooping(true); video.setVolume(0, 0); video.prepare(); video.start(); estado = "video de prueba"; } catch (Exception e) { estado = "video de prueba: " + e; } return; }
        abrir(c, t);
    }
    @SuppressLint("MissingPermission")
    private void abrir(Context c, SurfaceTexture t) {
        if (c.checkSelfPermission(android.Manifest.permission.CAMERA) != PackageManager.PERMISSION_GRANTED) { estado = "Falta el permiso de la cámara"; return; }
        if (hilo == null) { hilo = new HandlerThread("camara"); hilo.start(); h = new Handler(hilo.getLooper()); }
        h.post(() -> { if (fin) return; try {
            CameraManager m = (CameraManager) c.getSystemService(Context.CAMERA_SERVICE); String id = null;
            for (String x : m.getCameraIdList()) { Integer f = m.getCameraCharacteristics(x).get(CameraCharacteristics.LENS_FACING); if (id == null) id = x; if (f != null && f == CameraCharacteristics.LENS_FACING_BACK) { id = x; break; } }
            if (id == null) { estado = "Este celular no tiene cámara"; return; } final CameraCharacteristics k = m.getCameraCharacteristics(id); t.setDefaultBufferSize(1280, 720); s = new Surface(t);
            m.openCamera(id, new CameraDevice.StateCallback() {
                @Override public void onOpened(CameraDevice d) { cam = d; if (fin) { d.close(); return; } empezar(k); }
                @Override public void onDisconnected(CameraDevice d) { d.close(); cam = null; otra(c, t, "Otra app tomó la cámara"); }
                @Override public void onError(CameraDevice d, int e) { d.close(); cam = null; detalle = "Error " + e + " de la cámara"; otra(c, t, "La cámara falló (" + e + ")"); }
            }, h);
        } catch (Exception e) { detalle = OjoMano.cuenta(e); otra(c, t, "No pude abrir la cámara"); Log.w(TAG, "cámara: " + e); } });
    }
    private void otra(Context c, SurfaceTexture t, String por) { estado = por; if (s != null) { s.release(); s = null; } if (!fin && intentos++ < 20) h.postDelayed(() -> abrir(c, t), Math.min(10000, 1000L * intentos)); }
    @SuppressWarnings("deprecation")
    private void empezar(CameraCharacteristics k) {
        try { cam.createCaptureSession(Collections.singletonList(s), new CameraCaptureSession.StateCallback() {
            @Override public void onConfigured(CameraCaptureSession x) { ses = x; try {
                CaptureRequest.Builder b = cam.createCaptureRequest(CameraDevice.TEMPLATE_PREVIEW); b.addTarget(s); b.set(CaptureRequest.CONTROL_AF_MODE, CaptureRequest.CONTROL_AF_MODE_CONTINUOUS_VIDEO); b.set(CaptureRequest.CONTROL_VIDEO_STABILIZATION_MODE, CaptureRequest.CONTROL_VIDEO_STABILIZATION_MODE_OFF);
                // 30 cuadros: más no se nota en la mano y sí en el calor
                Range<Integer> r = null; Range<Integer>[] rs = k.get(CameraCharacteristics.CONTROL_AE_AVAILABLE_TARGET_FPS_RANGES); if (rs != null) for (Range<Integer> q : rs) if (q.getUpper() <= 30 && (r == null || q.getUpper() > r.getUpper() || (q.getUpper().equals(r.getUpper()) && q.getLower() > r.getLower()))) r = q;
                if (r != null) b.set(CaptureRequest.CONTROL_AE_TARGET_FPS_RANGE, r); x.setRepeatingRequest(b.build(), null, h); estado = "1280 × 720" + (r == null ? "" : ", " + r.getUpper() + " cuadros"); intentos = 0;
            } catch (Exception e) { estado = "La cámara no arrancó"; detalle = OjoMano.cuenta(e); Log.w(TAG, "cámara: " + e); } }
            @Override public void onConfigureFailed(CameraCaptureSession x) { estado = "La cámara no arrancó"; detalle = "Android no aceptó la imagen de 1280 × 720"; }
        }, h); } catch (Exception e) { estado = "La cámara no arrancó"; detalle = OjoMano.cuenta(e); Log.w(TAG, "cámara: " + e); }
    }
    void cerrar() {
        fin = true; if (video != null) { try { video.stop(); } catch (IllegalStateException ignorada) { /* no arrancó */ } video.release(); video = null; if (s != null) s.release(); return; } if (h == null) return;
        h.post(() -> { try { if (ses != null) ses.close(); if (cam != null) cam.close(); } catch (Exception e) { Log.w(TAG, "cámara: al cerrar: " + e); } if (s != null) s.release(); hilo.quitSafely(); });
    }
}
