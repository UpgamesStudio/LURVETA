package com.lurveta.nexa;

import android.Manifest;
import android.app.Activity;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Color;
import android.graphics.SurfaceTexture;
import android.hardware.camera2.CameraAccessException;
import android.hardware.camera2.CameraCaptureSession;
import android.hardware.camera2.CameraCharacteristics;
import android.hardware.camera2.CameraDevice;
import android.hardware.camera2.CameraManager;
import android.hardware.camera2.CameraMetadata;
import android.hardware.camera2.CaptureRequest;
import android.hardware.camera2.params.StreamConfigurationMap;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.util.Size;
import android.view.Gravity;
import android.view.Surface;
import android.view.TextureView;
import android.view.ViewGroup;
import android.view.WindowManager;
import android.widget.FrameLayout;
import android.widget.TextView;

import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;

/**
 * La cámara de Nexa: una pantalla propia que muestra lo que ve la cámara de atrás, espera a que la imagen esté quieta
 * (o a un toque), toma una o dos fotos y se cierra. Sirve también sobre la pantalla de bloqueo. Si está oscuro, prende la luz.
 *
 * Las fotos no se guardan en el teléfono: viven en memoria hasta que Nexa lee su texto o las manda a describir, y se sueltan.
 * Quien la usa es ManosNexa, con `tomar(...)`, desde su hilo de trabajo (nunca desde el hilo de la interfaz).
 */
public class CamaraNexa extends Activity {
    private static final String TAG = "ManosNexa";
    private static final int PERMISO = 4731;

    static final class Resultado {
        final List<Bitmap> fotos = new ArrayList<>();
        boolean oscuro;          // estaba oscuro al tomarlas (aunque se haya prendido la luz)
        String error;            // en palabras para decirle a la persona; null si salió bien
    }

    private static final class Pedido {
        final String guia; final int tomas; final long espera;
        final Resultado r = new Resultado();
        final CountDownLatch listo = new CountDownLatch(1);
        Pedido(String guia, int tomas, long espera) { this.guia = guia; this.tomas = tomas; this.espera = espera; }
    }

    private static volatile Pedido pedido;
    private static volatile CamaraNexa abierta;
    /** Solo en pruebas (lo fija PruebaOrden): en vez de lo que ve la cámara, las «fotos» salen de estos archivos, en orden. */
    static volatile List<String> pruebaFotos;

    /**
     * Abre la cámara, toma `tomas` fotos y las devuelve. `espera`: lo más que aguarda a que la imagen esté quieta.
     * Bloquea hasta 40 segundos. Nunca devuelve null: si algo falla, `error` lo dice.
     */
    static Resultado tomar(Context c, String guia, int tomas, long espera) {
        // Con las gafas puestas se mira por ellas: ya apuntan a donde mira la persona y no hay que abrir nada en el teléfono
        // En la pública, solo si la persona ya le permitió la cámara a Nexa: si no, sigue abajo y la pide
        if (pruebaFotos == null && PuenteGafas.ojos(c) && (!BuildConfig.PUBLICA || c.checkSelfPermission(android.Manifest.permission.CAMERA) == android.content.pm.PackageManager.PERMISSION_GRANTED)) {
            Resultado g = new Resultado();
            for (int i = 0; i < Math.max(1, Math.min(2, tomas)); i++) { Bitmap b = PuenteGafas.foto(c); if (b != null) g.fotos.add(b); }
            if (!g.fotos.isEmpty()) return g;
        }
        Pedido p = new Pedido(guia, Math.max(1, Math.min(2, tomas)), espera);
        synchronized (CamaraNexa.class) {
            if (pedido != null) { p.r.error = "La cámara ya está ocupada"; return p.r; }
            pedido = p;
        }
        try {
            c.startActivity(new Intent(c, CamaraNexa.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_NO_ANIMATION));
            if (!p.listo.await(40, TimeUnit.SECONDS)) p.r.error = "La cámara no respondió";
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            p.r.error = "Se paró antes de tomar la foto";
        } catch (Exception e) {
            p.r.error = "No pude abrir la cámara";
        } finally {
            pedido = null;
            CamaraNexa a = abierta;
            if (a != null) a.runOnUiThread(a::finish);
        }
        if (p.r.error == null && p.r.fotos.isEmpty()) p.r.error = "No pude tomar la foto";
        return p.r;
    }

    /** «Ya»: toma la foto ahora, sin esperar más a que la imagen esté quieta. */
    static void disparar() {
        CamaraNexa a = abierta;
        if (a != null) a.ui.post(a::capturar);
    }

    // ── La pantalla ──────────────────────────────────────────────────────────────
    private final Handler ui = new Handler(Looper.getMainLooper());
    private TextureView vista;
    private TextView letrero;
    private CameraDevice camara;
    private CameraCaptureSession sesion;
    private CaptureRequest.Builder peticion;
    private boolean conFlash, luz, capturando, entregado, enEspera;
    private long desde;
    private int[] antes;
    private int quietas;

    private int px(float v) { return (int) (v * getResources().getDisplayMetrics().density); }
    @Override public android.content.res.Resources getResources() { return LecturaNexa.recursos(this, super.getResources()); }

    @Override
    protected void onCreate(Bundle b) {
        super.onCreate(b);
        abierta = this;
        if (Build.VERSION.SDK_INT >= 27) { setShowWhenLocked(true); setTurnScreenOn(true); }
        else getWindow().addFlags(WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED | WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        FrameLayout raiz = new FrameLayout(this);
        raiz.setBackgroundColor(Color.BLACK);
        vista = new TextureView(this);
        raiz.addView(vista, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT, Gravity.CENTER));
        letrero = new TextView(this);
        letrero.setTextColor(Color.WHITE);
        letrero.setTextSize(22);
        letrero.setGravity(Gravity.CENTER);
        letrero.setBackgroundColor(Tema.clara ? 0xFF000000 : 0xCC09090B);
        Letra.media(letrero);
        letrero.setPadding(px(20), px(18), px(20), px(28));
        Pedido p = pedido;
        letrero.setText(p == null ? "" : p.guia);
        raiz.addView(letrero, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT, Gravity.BOTTOM));
        raiz.setContentDescription("Cámara de Nexa. Toca la pantalla para tomar la foto ahora.");
        raiz.setOnClickListener(v -> capturar());
        setContentView(raiz);
        if (p == null) { finish(); return; }
        if (checkSelfPermission(Manifest.permission.CAMERA) != PackageManager.PERMISSION_GRANTED) { requestPermissions(new String[] { Manifest.permission.CAMERA }, PERMISO); return; }
        empezar();
    }

    @Override
    public void onRequestPermissionsResult(int codigo, String[] permisos, int[] dados) {
        super.onRequestPermissionsResult(codigo, permisos, dados);
        if (codigo != PERMISO) return;
        if (dados.length > 0 && dados[0] == PackageManager.PERMISSION_GRANTED) empezar();
        else entregar("Sin el permiso de la cámara no puedo ver. Abre Nexa y dámelo cuando quieras");
    }

    private void empezar() {
        desde = android.os.SystemClock.uptimeMillis();
        if (pruebaFotos != null) { Registro.i(TAG, "cámara: abierta (en pruebas, las fotos salen de archivos)"); ui.postDelayed(this::capturar, 900); return; }
        if (vista.isAvailable()) abrir();
        else vista.setSurfaceTextureListener(new TextureView.SurfaceTextureListener() {
            @Override public void onSurfaceTextureAvailable(SurfaceTexture s, int w, int h) { abrir(); }
            @Override public void onSurfaceTextureSizeChanged(SurfaceTexture s, int w, int h) { }
            @Override public boolean onSurfaceTextureDestroyed(SurfaceTexture s) { return true; }
            @Override public void onSurfaceTextureUpdated(SurfaceTexture s) { }
        });
        // Aunque la cámara nunca entregue una imagen, no se queda abierta para siempre
        ui.postDelayed(() -> { if (!entregado && camara == null) entregar("No pude abrir la cámara"); }, 8000);
    }

    private void abrir() {
        try {
            CameraManager cm = (CameraManager) getSystemService(Context.CAMERA_SERVICE);
            String cual = null;
            for (String id : cm.getCameraIdList()) {
                Integer lado = cm.getCameraCharacteristics(id).get(CameraCharacteristics.LENS_FACING);
                if (lado != null && lado == CameraCharacteristics.LENS_FACING_BACK) { cual = id; break; }
                if (cual == null) cual = id;
            }
            if (cual == null) { entregar("Este teléfono no tiene una cámara que pueda usar"); return; }
            CameraCharacteristics car = cm.getCameraCharacteristics(cual);
            Boolean flash = car.get(CameraCharacteristics.FLASH_INFO_AVAILABLE);
            conFlash = flash != null && flash;
            // La imagen más grande de 4:3 que no pase de 1600 de lado: sobra para leer letras y no pesa
            Size mejor = new Size(1280, 960);
            StreamConfigurationMap mapa = car.get(CameraCharacteristics.SCALER_STREAM_CONFIGURATION_MAP);
            if (mapa != null && mapa.getOutputSizes(SurfaceTexture.class) != null) {
                long area = 0;
                for (Size s : mapa.getOutputSizes(SurfaceTexture.class)) {
                    if (s.getWidth() > 1600 || s.getWidth() * 3 != s.getHeight() * 4) continue;
                    if ((long) s.getWidth() * s.getHeight() > area) { area = (long) s.getWidth() * s.getHeight(); mejor = s; }
                }
            }
            final Size tam = mejor;
            // La vista toma la forma de la imagen (3:4 con el teléfono parado) para no deformar las letras
            int ancho = vista.getWidth() > 0 ? vista.getWidth() : getResources().getDisplayMetrics().widthPixels;
            vista.setLayoutParams(new FrameLayout.LayoutParams(ancho, ancho * tam.getWidth() / tam.getHeight(), Gravity.CENTER));
            cm.openCamera(cual, new CameraDevice.StateCallback() {
                @Override public void onOpened(CameraDevice c) { camara = c; previa(tam); }
                @Override public void onDisconnected(CameraDevice c) { c.close(); camara = null; }
                @Override public void onError(CameraDevice c, int e) { c.close(); camara = null; entregar("No pude abrir la cámara"); }
            }, ui);
        } catch (SecurityException e) {
            entregar("Sin el permiso de la cámara no puedo ver. Abre Nexa y dámelo cuando quieras");
        } catch (Exception e) {
            Registro.w(TAG, "cámara: no abrió", e);
            entregar("No pude abrir la cámara");
        }
    }

    private void previa(Size tam) {
        try {
            SurfaceTexture st = vista.getSurfaceTexture();
            if (st == null) { entregar("No pude abrir la cámara"); return; }
            st.setDefaultBufferSize(tam.getWidth(), tam.getHeight());
            final Surface s = new Surface(st);
            peticion = camara.createCaptureRequest(CameraDevice.TEMPLATE_PREVIEW);
            peticion.addTarget(s);
            peticion.set(CaptureRequest.CONTROL_AF_MODE, CameraMetadata.CONTROL_AF_MODE_CONTINUOUS_PICTURE);
            camara.createCaptureSession(Collections.singletonList(s), new CameraCaptureSession.StateCallback() {
                @Override public void onConfigured(CameraCaptureSession cs) {
                    sesion = cs;
                    try { cs.setRepeatingRequest(peticion.build(), null, ui); } catch (CameraAccessException | IllegalStateException e) { entregar("No pude abrir la cámara"); return; }
                    Registro.i(TAG, "cámara: abierta");
                    desde = android.os.SystemClock.uptimeMillis();
                    ui.postDelayed(vigilar, 900);
                }
                @Override public void onConfigureFailed(CameraCaptureSession cs) { entregar("No pude abrir la cámara"); }
            }, ui);
        } catch (Exception e) {
            Registro.w(TAG, "cámara: sin imagen", e);
            entregar("No pude abrir la cámara");
        }
    }

    // La claridad de cada trozo de una miniatura: sirve para saber si está oscuro y si la imagen dejó de moverse
    private static int[] claridad(Bitmap b) {
        int w = b.getWidth(), h = b.getHeight();
        int[] px = new int[w * h];
        b.getPixels(px, 0, w, 0, 0, w, h);
        for (int i = 0; i < px.length; i++) { int c = px[i]; px[i] = (((c >> 16) & 255) * 3 + ((c >> 8) & 255) * 6 + (c & 255)) / 10; }
        return px;
    }

    private static int media(int[] a) { long s = 0; for (int v : a) s += v; return a.length == 0 ? 0 : (int) (s / a.length); }

    // Mira cada 300 ms: prende la luz si está oscuro y dispara cuando dos miradas seguidas casi no cambian (o se acaba la espera)
    private final Runnable vigilar = new Runnable() {
        @Override public void run() {
            Pedido p = pedido;
            if (entregado || capturando || p == null || isFinishing()) return;
            Bitmap m = null;
            try { m = vista.getBitmap(48, 64); } catch (Exception ignorada) { /* la vista aún no tiene imagen */ }
            long pasado = android.os.SystemClock.uptimeMillis() - desde;
            if (m != null) {
                int[] ahora = claridad(m);
                m.recycle();
                int brillo = media(ahora);
                if (brillo < 45 && pasado > 1200 && !luz) { p.r.oscuro = true; prenderLuz(); antes = null; quietas = 0; ui.postDelayed(this, 900); return; }
                if (antes != null && antes.length == ahora.length) {
                    long dif = 0;
                    for (int i = 0; i < ahora.length; i++) dif += Math.abs(ahora[i] - antes[i]);
                    quietas = dif / ahora.length < 5 ? quietas + 1 : 0;
                }
                antes = ahora;
                if (quietas >= 2 && pasado > 1400) { capturar(); return; }
            }
            if (pasado > p.espera) { capturar(); return; }
            ui.postDelayed(this, 300);
        }
    };

    private void prenderLuz() {
        if (!conFlash || sesion == null || peticion == null) return;
        try {
            peticion.set(CaptureRequest.FLASH_MODE, CameraMetadata.FLASH_MODE_TORCH);
            sesion.setRepeatingRequest(peticion.build(), null, ui);
            luz = true;
            Registro.i(TAG, "cámara: está oscuro, luz encendida");
        } catch (Exception ignorada) { /* sin luz: se toma como esté */ }
    }

    // Toma las fotos (de la imagen que se ve, que ya viene derecha) y las entrega
    private void capturar() {
        final Pedido p = pedido;
        if (p == null || capturando || entregado) return;
        capturando = true;
        ui.removeCallbacks(vigilar);
        final List<String> archivos = pruebaFotos;
        final Runnable[] una = new Runnable[1];
        una[0] = () -> {
            if (entregado) return;
            Bitmap b = null;
            try {
                if (archivos != null) { int k = p.r.fotos.size(); if (!archivos.isEmpty()) b = BitmapFactory.decodeFile(archivos.get(Math.min(k, archivos.size() - 1))); }
                else {
                    int w = vista.getWidth(), h = vista.getHeight();
                    float f = Math.min(1f, 1600f / Math.max(1, Math.max(w, h)));
                    if (w > 0 && h > 0) b = vista.getBitmap(Math.max(1, (int) (w * f)), Math.max(1, (int) (h * f)));
                }
            } catch (Throwable e) { Registro.w(TAG, "cámara: la foto no salió"); }
            if (b != null) p.r.fotos.add(b);
            if (b != null && p.r.fotos.size() < p.tomas) { ui.postDelayed(una[0], 450); return; }
            Registro.i(TAG, "cámara: " + p.r.fotos.size() + (p.r.fotos.size() == 1 ? " foto tomada" : " fotos tomadas") + (p.r.oscuro ? ", estaba oscuro" : ""));
            entregar(null);
        };
        una[0].run();
    }

    private void entregar(String error) {
        if (entregado) return;
        entregado = true;
        Pedido p = pedido;
        if (p != null) { if (error != null) p.r.error = error; p.listo.countDown(); }
        cerrarCamara();
        finish();
    }

    private void cerrarCamara() {
        ui.removeCallbacksAndMessages(null);
        try { if (sesion != null) sesion.close(); } catch (Exception ignorada) { /* ya cerrada */ }
        try { if (camara != null) camara.close(); } catch (Exception ignorada) { /* ya cerrada */ }
        sesion = null; camara = null;
    }

    // Si la persona sale de la pantalla (Inicio, Atrás, otra app), la cámara se suelta y quien esperaba deja de esperar
    @Override
    protected void onStop() {
        super.onStop();
        if (entregado) return;
        // Abierta con la pantalla apagada, Android la detiene un instante mientras enciende: ahí se espera, no se cancela
        android.os.PowerManager pm = (android.os.PowerManager) getSystemService(Context.POWER_SERVICE);
        if (pm != null && !pm.isInteractive()) { enEspera = true; capturando = false; cerrarCamara(); return; }
        entregar("Se cerró la cámara antes de tomar la foto");
    }

    @Override
    protected void onStart() {
        super.onStart();
        if (enEspera && !entregado) { enEspera = false; antes = null; quietas = 0; luz = false; empezar(); }
    }

    @Override
    protected void onDestroy() {
        cerrarCamara();
        if (abierta == this) abierta = null;
        super.onDestroy();
    }
}
