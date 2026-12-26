package com.lurveta.os;

import android.annotation.SuppressLint;
import android.content.Context;
import android.content.pm.PackageManager;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Canvas;
import android.graphics.SurfaceTexture;
import android.hardware.camera2.CameraCaptureSession;
import android.hardware.camera2.CameraCharacteristics;
import android.hardware.camera2.CameraDevice;
import android.hardware.camera2.CameraManager;
import android.hardware.camera2.CaptureRequest;
import android.hardware.usb.UsbConstants;
import android.hardware.usb.UsbDevice;
import android.hardware.usb.UsbManager;
import android.os.Handler;
import android.os.HandlerThread;
import android.os.Looper;
import android.util.Log;
import android.util.Range;
import android.util.Size;
import android.view.Surface;

import com.herohan.uvcapp.CameraHelper;
import com.herohan.uvcapp.CameraException;
import com.herohan.uvcapp.ICameraHelper;

import java.io.InputStream;
import java.util.Collections;
import java.util.List;

/** De dónde sale la imagen: la cámara doble por USB, la del celular o un cuarto dibujado para probar sin nada conectado. */
abstract class Fuente {
    static final String TAG = "LurvetaOS";
    /** Dos imágenes, una al lado de la otra (izquierda y derecha). */
    volatile boolean doble;
    /** La imagen viene derecha para el celular parado (así la entrega la cámara del propio teléfono). */
    volatile boolean delCelular;
    /** Foco en fracciones del ancho y del alto de la imagen de un ojo; 0 = se usa el campo escrito en los ajustes. */
    volatile double fx, fy;
    volatile String estado = "";
    abstract String nombre();
    abstract void abrir(Context c, SurfaceTexture t);
    abstract void cerrar();

    /** La cámara USB conectada, si hay una de video. */
    static UsbDevice usb(Context c) {
        UsbManager m = (UsbManager) c.getSystemService(Context.USB_SERVICE); if (m == null) return null;
        for (UsbDevice d : m.getDeviceList().values()) if (esCamara(d)) return d;
        return null;
    }
    private static boolean esCamara(UsbDevice d) { for (int i = 0; i < d.getInterfaceCount(); i++) if (d.getInterface(i).getInterfaceClass() == UsbConstants.USB_CLASS_VIDEO) return true; return false; }

    // ── La cámara doble por USB (UVC) ──────────────────────────────────────────
    static final class Usb extends Fuente implements ICameraHelper.StateCallback {
        private CameraHelper h; private Surface s; private SurfaceTexture t; private volatile boolean fin; private final Handler ui = new Handler(Looper.getMainLooper());
        @Override String nombre() { return "cámara USB"; }
        @Override void abrir(Context c, SurfaceTexture tex) { t = tex; doble = true; estado = "Buscando la cámara USB"; ui.post(() -> { if (fin) return; h = new CameraHelper(); h.setStateCallback(this); }); }
        @Override void cerrar() { fin = true; ui.post(() -> { try { if (h != null) { if (s != null) h.removeSurface(s); h.closeCamera(); h.release(); } } catch (Exception e) { Log.w(TAG, "usb: al cerrar: " + e); } h = null; if (s != null) s.release(); s = null; }); }
        @Override public void onAttach(UsbDevice d) { if (!fin && h != null && esCamara(d)) h.selectDevice(d); }
        @Override public void onDeviceOpen(UsbDevice d, boolean primera) { if (!fin && h != null) h.openCamera(); }
        @Override public void onCameraOpen(UsbDevice d) {
            if (fin || h == null) return;
            com.serenegiant.usb.Size m = elegir(h.getSupportedSizeList());
            if (m != null) h.setPreviewSize(m);
            h.startPreview(); com.serenegiant.usb.Size q = h.getPreviewSize(); if (q == null) { estado = "La cámara no dice su tamaño"; return; }
            doble = q.width >= q.height * 2.2; t.setDefaultBufferSize(q.width, q.height); s = new Surface(t); h.addSurface(s, false); estado = q.width + "×" + q.height + " a " + q.fps; Log.i(TAG, "usb: " + estado + (doble ? " doble" : " sencilla"));
        }
        /** Doble si la hay; MJPEG (tipo 7) antes que sin comprimir; hasta 720 de alto, que alcanza para 46° y se descomprime a tiempo; la más rápida. */
        static com.serenegiant.usb.Size elegir(List<com.serenegiant.usb.Size> l) {
            com.serenegiant.usb.Size mejor = null; double pm = -1; if (l == null) return null;
            for (com.serenegiant.usb.Size x : l) { double p = (x.width >= x.height * 2.2 ? 1e6 : 0) + (x.type == 7 ? 1e5 : 0) + (x.height <= 720 ? x.height * 50. : 20000 - x.height * 5.) + Math.min(60, x.fps) * 200.; if (p > pm) { pm = p; mejor = x; } }
            return mejor;
        }
        @Override public void onCameraClose(UsbDevice d) { if (h != null && s != null) h.removeSurface(s); }
        @Override public void onDeviceClose(UsbDevice d) { }
        @Override public void onDetach(UsbDevice d) { estado = "Se desconectó la cámara"; }
        @Override public void onCancel(UsbDevice d) { estado = "Falta el permiso de la cámara USB"; }
        @Override public void onError(UsbDevice d, CameraException e) { estado = "La cámara USB falló"; Log.w(TAG, "usb: " + e); }
    }

    // ── La cámara de atrás del celular: para probar hoy, sin comprar nada ──────
    static final class Celular extends Fuente {
        private HandlerThread hilo; private Handler h; private CameraDevice cam; private CameraCaptureSession ses; private Surface s; private volatile boolean fin; private int intentos;
        @Override String nombre() { return "cámara del celular"; }
        @SuppressLint("MissingPermission")
        @Override void abrir(Context c, SurfaceTexture t) {
            delCelular = true; if (c.checkSelfPermission(android.Manifest.permission.CAMERA) != PackageManager.PERMISSION_GRANTED) { estado = "Falta el permiso de la cámara"; return; }
            if (hilo == null) { hilo = new HandlerThread("camara"); hilo.start(); h = new Handler(hilo.getLooper()); }
            h.post(() -> { try {
                CameraManager m = (CameraManager) c.getSystemService(Context.CAMERA_SERVICE); String id = null; CameraCharacteristics k = null;
                for (String x : m.getCameraIdList()) { CameraCharacteristics q = m.getCameraCharacteristics(x); Integer f = q.get(CameraCharacteristics.LENS_FACING); if (id == null || (f != null && f == CameraCharacteristics.LENS_FACING_BACK)) { id = x; k = q; if (f != null && f == CameraCharacteristics.LENS_FACING_BACK) break; } }
                if (id == null) { estado = "Este equipo no tiene cámara"; return; }
                Size z = new Size(1280, 720); t.setDefaultBufferSize(z.getWidth(), z.getHeight()); s = new Surface(t); foco(k); final CameraCharacteristics car = k;
                m.openCamera(id, new CameraDevice.StateCallback() {
                    @Override public void onOpened(CameraDevice d) { cam = d; if (fin) { d.close(); return; } empezar(car); }
                    @Override public void onDisconnected(CameraDevice d) { d.close(); cam = null; otra(c, t, "Otra app tomó la cámara"); }
                    @Override public void onError(CameraDevice d, int e) { d.close(); cam = null; otra(c, t, "La cámara falló (" + e + ")"); }
                }, h);
            } catch (Exception e) { otra(c, t, "No pude abrir la cámara"); Log.w(TAG, "celular: " + e); } });
        }
        private void otra(Context c, SurfaceTexture t, String por) { estado = por; if (s != null) { s.release(); s = null; } if (!fin && intentos++ < 60) h.postDelayed(() -> { if (!fin) abrir(c, t); }, Math.min(10000, 1000L * intentos)); }
        private void foco(CameraCharacteristics k) {
            android.util.SizeF f = k.get(CameraCharacteristics.SENSOR_INFO_PHYSICAL_SIZE); float[] l = k.get(CameraCharacteristics.LENS_INFO_AVAILABLE_FOCAL_LENGTHS);
            if (f == null || l == null || l.length == 0) return; double w = Math.max(f.getWidth(), f.getHeight()); if (w <= 0 || l[0] <= 0) return; fx = l[0] / w; fy = fx * 16 / 9;
        }
        @SuppressWarnings("deprecation")
        private void empezar(CameraCharacteristics k) {
            try { cam.createCaptureSession(Collections.singletonList(s), new CameraCaptureSession.StateCallback() {
                @Override public void onConfigured(CameraCaptureSession x) { ses = x; try {
                    CaptureRequest.Builder b = cam.createCaptureRequest(CameraDevice.TEMPLATE_PREVIEW); b.addTarget(s); b.set(CaptureRequest.CONTROL_AF_MODE, CaptureRequest.CONTROL_AF_MODE_CONTINUOUS_VIDEO); b.set(CaptureRequest.CONTROL_VIDEO_STABILIZATION_MODE, CaptureRequest.CONTROL_VIDEO_STABILIZATION_MODE_OFF);
                    Range<Integer> r = null; Range<Integer>[] rs = k.get(CameraCharacteristics.CONTROL_AE_AVAILABLE_TARGET_FPS_RANGES); if (rs != null) for (Range<Integer> q : rs) if (q.getUpper() <= 60 && (r == null || q.getUpper() > r.getUpper() || (q.getUpper().equals(r.getUpper()) && q.getLower() > r.getLower()))) r = q;
                    if (r != null) b.set(CaptureRequest.CONTROL_AE_TARGET_FPS_RANGE, r);
                    x.setRepeatingRequest(b.build(), null, h); estado = "1280×720" + (r == null ? "" : " a " + r.getUpper()); intentos = 0;
                } catch (Exception e) { estado = "La cámara no arrancó"; Log.w(TAG, "celular: " + e); } }
                @Override public void onConfigureFailed(CameraCaptureSession x) { estado = "La cámara no arrancó"; }
            }, h); } catch (Exception e) { estado = "La cámara no arrancó"; Log.w(TAG, "celular: " + e); }
        }
        @Override void cerrar() { fin = true; if (h == null) return; h.post(() -> { try { if (ses != null) ses.close(); if (cam != null) cam.close(); } catch (Exception e) { Log.w(TAG, "celular: al cerrar: " + e); } if (s != null) s.release(); hilo.quitSafely(); }); }
    }

    // ── Un cuarto dibujado (dos imágenes, como la cámara de verdad) ────────────
    static final class Prueba extends Fuente implements Runnable {
        private volatile boolean fin; private Thread hilo; private Context c; private SurfaceTexture t;
        /** Solo para las pruebas: la cámara se queda muda. */
        static volatile boolean muda;
        @Override String nombre() { return "cámara de prueba"; }
        @Override void abrir(Context ctx, SurfaceTexture tex) { c = ctx; t = tex; doble = true; fx = .5457; fy = .9701; hilo = new Thread(this, "camara-prueba"); hilo.start(); }
        @Override public void run() {
            Bitmap b; try (InputStream in = c.getAssets().open("cuarto.jpg")) { b = BitmapFactory.decodeStream(in); } catch (Exception e) { estado = "Falta la imagen de prueba"; return; }
            t.setDefaultBufferSize(b.getWidth(), b.getHeight()); Surface s = new Surface(t); estado = b.getWidth() + "×" + b.getHeight();
            while (!fin) { try { if (!muda) { Canvas k = s.lockCanvas(null); k.drawBitmap(b, 0, 0, null); s.unlockCanvasAndPost(k); } Thread.sleep(33); } catch (Exception e) { break; } }
            s.release(); b.recycle();
        }
        @Override void cerrar() { fin = true; }
    }
}
