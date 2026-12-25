package com.lurveta.os;

import android.app.Activity;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.pm.PackageManager;
import android.content.pm.ResolveInfo;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.Paint;
import android.graphics.RectF;
import android.graphics.SurfaceTexture;
import android.os.BatteryManager;
import android.os.Bundle;
import android.os.Handler;
import android.os.HandlerThread;
import android.os.Looper;
import android.os.PowerManager;
import android.os.SystemClock;
import android.util.Log;
import android.view.Gravity;
import android.view.HapticFeedbackConstants;
import android.view.TextureView;
import android.view.View;
import android.view.WindowManager;
import android.widget.FrameLayout;
import android.widget.LinearLayout;

import java.text.DateFormat;
import java.util.ArrayList;
import java.util.Date;
import java.util.List;

/**
 * PRUEBA TÉCNICA de la realidad aumentada con la cámara de atrás y la mano: tres ventanas y un juego. Mide velocidad y calor.
 * Todavía no se entra desde ninguna parte de la app y su dibujo es provisional: el definitivo es el de las láminas, cuando se aprueben.
 * No usa ARCore: las ventanas quedan fijas en la pantalla, no en el cuarto.
 */
public class CamaraManoActivity extends Activity implements TextureView.SurfaceTextureListener, Mano.Oye {
    private static final int PERMISO = 9, ANCHO = 288, ALTO = 512;
    private final Handler ui = new Handler(Looper.getMainLooper()); private HandlerThread hilo; private Handler h; private OjoMano ojo; private TextureView video; private Capa capa; private LinearLayout aviso; private Fuente fuente; private Bitmap cuadro;
    private final Mano mano = new Mano(this); private final Ventanas ventanas = new Ventanas(); private final Calor calor = new Calor(); private Puntos juego; private final List<ResolveInfo> apps = new ArrayList<>();
    private volatile boolean andando; private float[] ultimos; private volatile long pausa = 33, desde, contados, miradas; private String medida = "", dicho = ""; private volatile Calor.Que que = Calor.Que.SIGUE;
    static volatile CamaraManoActivity viva;

    @Override protected void onCreate(Bundle b) {
        super.onCreate(b); viva = this; getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        ventanas.lista.add(new Ventanas.V("hora", .06, .11, .5, .2)); ventanas.lista.add(new Ventanas.V("apps", .6, .17, .36, .24)); ventanas.lista.add(new Ventanas.V("juego", .1, .36, .46, .15));
        Intent i = new Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER); for (ResolveInfo r : getPackageManager().queryIntentActivities(i, 0)) if (!r.activityInfo.packageName.equals(getPackageName()) && apps.size() < 4) apps.add(r);
        FrameLayout f = new FrameLayout(this); f.setBackgroundColor(Piel.FONDO); video = new TextureView(this); video.setSurfaceTextureListener(this);
        // La imagen es 9:16; se agranda hasta tapar la pantalla sin deformarse
        f.addView(video, new FrameLayout.LayoutParams(1, 1, Gravity.CENTER)); f.addOnLayoutChangeListener((v, l, t, r, bo, ol, ot, or, ob) -> { int w = r - l, a = bo - t; if (w == 0 || a == 0) return; double k = Math.max(w / 9., a / 16.); FrameLayout.LayoutParams p = (FrameLayout.LayoutParams) video.getLayoutParams(); int nw = (int) Math.ceil(9 * k), na = (int) Math.ceil(16 * k); if (p.width != nw || p.height != na) { p.width = nw; p.height = na; video.post(() -> video.setLayoutParams(p)); } });
        f.addView(capa = new Capa(), new FrameLayout.LayoutParams(-1, -1));
        aviso = new LinearLayout(this); aviso.setOrientation(LinearLayout.VERTICAL); aviso.setGravity(Gravity.BOTTOM); int m = Piel.dp(this, 24); aviso.setPadding(m, m, m, m * 2); aviso.setBackgroundColor(Piel.FONDO); f.addView(aviso, new FrameLayout.LayoutParams(-1, -1)); setContentView(f);
        entrada("Junta el pulgar y el índice para elegir", "Gasta batería y calienta el celular. Si se calienta de más, se apaga sola. La imagen no se guarda ni se envía. No la uses caminando ni manejando.", true);
        if (Pruebas.SI && getIntent().getBooleanExtra("empezar", false)) empezar();
    }
    private void entrada(String titulo, String texto, boolean puede) {
        aviso.removeAllViews(); aviso.addView(Piel.texto(this, titulo, 28, Piel.LETRA)); android.widget.TextView t = Piel.texto(this, texto, 17, Piel.TENUE); t.setPadding(0, Piel.dp(this, 12), 0, Piel.dp(this, 28)); aviso.addView(t);
        if (puede) aviso.addView(Piel.boton(this, "Empezar", "", true, v -> empezar())); aviso.addView(Piel.boton(this, puede ? "Ahora no" : "Salir", "", !puede, v -> finish())); aviso.setVisibility(View.VISIBLE); aviso.announceForAccessibility(titulo + ". " + texto);
    }
    private void empezar() {
        if (andando) return; if (checkSelfPermission(android.Manifest.permission.CAMERA) != PackageManager.PERMISSION_GRANTED) { requestPermissions(new String[]{android.Manifest.permission.CAMERA}, PERMISO); return; }
        if (mirarCalor() == Calor.Que.APAGA) { apagar("El celular está muy caliente"); return; }
        aviso.setVisibility(View.GONE); andando = true; desde = SystemClock.elapsedRealtime(); contados = miradas = 0; hilo = new HandlerThread("mano"); hilo.start(); h = new Handler(hilo.getLooper());
        h.post(() -> { try { ojo = new OjoMano(this, true); Log.i(OjoMano.TAG, "mano: lista con el procesador " + ojo.con); h.post(mirar); } catch (Throwable e) { Log.e(OjoMano.TAG, "mano: no arrancó: " + e); ui.post(() -> apagar("Este celular no pudo encontrar la mano")); } });
        if (video.isAvailable()) camara(video.getSurfaceTexture()); ui.post(vigilar);
    }
    @Override public void onRequestPermissionsResult(int c, String[] p, int[] r) { if (c == PERMISO && r.length > 0 && r[0] == PackageManager.PERMISSION_GRANTED) empezar(); else if (c == PERMISO) entrada("Falta el permiso de la cámara", "Sin la cámara no puedo ver tu mano. Dalo en los ajustes de Lurveta OS y vuelve.", true); }
    private void camara(SurfaceTexture t) { if (fuente != null || !andando) return; fuente = new Fuente.Celular(); fuente.abrir(this, t); }

    /** Una mirada tras otra, sin amontonarse: la siguiente se pide cuando acaba esta. */
    private final Runnable mirar = new Runnable() { @Override public void run() {
        if (!andando || ojo == null) return; long a = SystemClock.uptimeMillis(); if (ojo.roto()) { ui.post(() -> apagar("Dejé de ver la mano")); return; }
        ui.post(() -> { if (!andando || !video.isAvailable()) { if (andando) h.postDelayed(this, 100); return; }
            if (cuadro == null) cuadro = Bitmap.createBitmap(ANCHO, ALTO, Bitmap.Config.ARGB_8888); video.getBitmap(cuadro); final long t = SystemClock.uptimeMillis();
            h.post(() -> { if (!andando || ojo == null) return; final float[] p = ojo.mira(cuadro, t); miradas++; ui.post(() -> { if (andando && !deMentira) llega(p, t); }); h.postDelayed(this, Math.max(1, pausa - (SystemClock.uptimeMillis() - a))); }); });
    } };
    /** De la imagen a la pantalla: la imagen es más grande que la pantalla y está centrada. */
    void llega(float[] p, long t) {
        if (p != null) { float w = capa.getWidth(), a = capa.getHeight(), vw = video.getWidth(), va = video.getHeight(); if (w == 0 || a == 0) return; for (int i = 0; i < p.length; i += 3) { p[i] = (p[i] * vw - (vw - w) / 2) / w; p[i + 1] = (p[i + 1] * va - (va - a) / 2) / a; p[i + 2] = p[i + 2] * vw / w; } }
        ultimos = p; mano.llega(p, Math.max(1, capa.getWidth()), Math.max(1, capa.getHeight()), t); capa.invalidate();
    }

    /** Solo para las pruebas: una mano dibujada que junta los dedos en x,y y los separa en x2,y2 (fracciones de la pantalla). */
    void dedos(float x, float y, float x2, float y2) {
        if (!Pruebas.SI || !andando) return; deMentira = true; final long t0 = SystemClock.uptimeMillis();
        for (int i = 0; i < 40; i++) { final int k = i; ui.postDelayed(() -> { if (!andando) return; float u = Math.max(0, Math.min(1, (k - 12) / 14f)), a = x + (x2 - x) * u, b = y + (y2 - y) * u, f = capa.getWidth() / (float) capa.getHeight(); boolean junta = k >= 8 && k < (x == x2 && y == y2 ? 13 : 32); float s = junta ? .02f : .16f; float[] p = new float[63]; for (int j = 0; j < 21; j++) { p[j * 3] = a + .02f; p[j * 3 + 1] = b + .18f * f; }
            p[0] = a + .04f; p[1] = b + .3f * f; p[27] = a + .04f; p[28] = b + .1f * f; p[15] = a; p[16] = b + .1f * f; p[51] = a + .12f; p[52] = b + .12f * f; p[12] = a - s / 2; p[13] = b; p[24] = a + s / 2; p[25] = b; ultimos = p; mano.llega(p, capa.getWidth(), capa.getHeight(), t0 + k * 33L); capa.invalidate(); if (k == 39) { deMentira = false; Log.i(OjoMano.TAG, "ra: dedos de prueba listos"); } }, i * 33L); }
    }
    private boolean deMentira;

    // ── Lo que hace la mano ──
    @Override public void toca(double x, double y) {
        capa.performHapticFeedback(HapticFeedbackConstants.CONFIRM); if (salir(x, y)) { finish(); return; } if (juego != null) { if (juego.acabo()) juego = null; return; }
        Ventanas.V v = ventanas.en(x, y); Log.i(OjoMano.TAG, "mano: toca " + (v == null ? "nada" : v.id)); if (v == null) return;
        if (v.id.equals("juego")) { juego = new Puntos(System.nanoTime(), capa.getHeight() / (double) Math.max(1, capa.getWidth())); Log.i(OjoMano.TAG, "juego: empieza"); }
        else if (v.id.equals("apps")) { int n = (int) ((y - v.y) / v.h * 5) - 1; if (n >= 0 && n < apps.size()) { ResolveInfo r = apps.get(n); Log.i(OjoMano.TAG, "mano: abre " + r.activityInfo.packageName); startActivity(new Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER).setClassName(r.activityInfo.packageName, r.activityInfo.name).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)); } }
    }
    @Override public void agarra(double x, double y) { boolean si = juego != null ? juego.agarra(x, y) : ventanas.agarra(x, y); if (si) capa.performHapticFeedback(HapticFeedbackConstants.VIRTUAL_KEY); Log.i(OjoMano.TAG, "mano: agarra " + (juego != null ? "punto " + si : si ? ventanas.agarrada().id : "nada")); }
    @Override public void mueve(double x, double y) { if (juego != null) juego.mueve(x, y); else ventanas.mueve(x, y); }
    @Override public void suelta(double x, double y, boolean fue) { if (juego != null) { juego.mueve(x, y); if (juego.suelta(fue)) { capa.performHapticFeedback(HapticFeedbackConstants.CONFIRM); Log.i(OjoMano.TAG, "juego: van " + juego.hechos()); } } else { ventanas.mueve(x, y); if (ventanas.agarrada() != null) Log.i(OjoMano.TAG, "mano: suelta " + ventanas.agarrada().id); ventanas.suelta(); } }
    private boolean salir(double x, double y) { return y > .88 && x > .22 && x < .78; }

    // ── Calor y velocidad ──
    private Calor.Que mirarCalor() {
        PowerManager p = getSystemService(PowerManager.class); int e = p == null ? -1 : p.getCurrentThermalStatus(); Intent i = registerReceiver(null, new IntentFilter(Intent.ACTION_BATTERY_CHANGED)); double g = i == null || !i.hasExtra(BatteryManager.EXTRA_TEMPERATURE) ? Double.NaN : i.getIntExtra(BatteryManager.EXTRA_TEMPERATURE, 0) / 10.;
        que = calor.mira(e, g); pausa = Calor.pausa(que); medida = String.format(java.util.Locale.US, "%.1f miradas/s · %.0f ms · %s · %.1f °C · calor %d", miradas * 1000. / Math.max(1, SystemClock.elapsedRealtime() - desde), ojo == null ? 0 : ojo.ms, ojo == null ? "" : ojo.con, g, e); return que;
    }
    private final Runnable vigilar = new Runnable() { @Override public void run() { if (!andando) return; Calor.Que q = mirarCalor(); if (contados++ % 5 == 0) Log.i(OjoMano.TAG, "ra: " + medida + (fuente == null ? "" : " · cámara " + fuente.estado)); if (q == Calor.Que.APAGA) { apagar("Se calentó de más y apagué la cámara"); return; } dicho = q == Calor.Que.AVISA ? "El celular se está calentando" : ""; ui.postDelayed(this, 1000); } };
    private void apagar(String por) { Log.i(OjoMano.TAG, "ra: apagada, " + por); parar(); entrada(por, "Deja descansar el celular unos minutos. Todo lo demás sigue funcionando.", false); }
    private void parar() {
        andando = false; mano.perder(); juego = null; ultimos = null; if (fuente != null) { fuente.cerrar(); fuente = null; } ui.removeCallbacks(vigilar); final HandlerThread t = hilo; hilo = null;
        if (h != null) h.post(() -> { if (ojo != null) ojo.close(); ojo = null; }); if (t != null) t.quitSafely(); capa.invalidate();
    }

    // Fuera de la vista no hay cámara: ni con otra app encima ni con la pantalla apagada
    @Override protected void onStop() { boolean a = andando; parar(); if (a) Log.i(OjoMano.TAG, "ra: cerrada al salir de la pantalla"); if (!isFinishing()) entrada("Cámara con la mano", "La apagué al salir. Toca Empezar para seguir.", true); super.onStop(); }
    @Override protected void onDestroy() { if (viva == this) viva = null; if (andando) parar(); super.onDestroy(); }
    @Override public void onSurfaceTextureAvailable(SurfaceTexture t, int w, int a) { camara(t); }
    @Override public void onSurfaceTextureSizeChanged(SurfaceTexture t, int w, int a) { }
    @Override public boolean onSurfaceTextureDestroyed(SurfaceTexture t) { if (fuente != null) { fuente.cerrar(); fuente = null; } return true; }
    @Override public void onSurfaceTextureUpdated(SurfaceTexture t) { }

    private final class Capa extends View {
        private final Paint p = new Paint(Paint.ANTI_ALIAS_FLAG); private final RectF r = new RectF(); private long antes; private final android.graphics.Typeface letra = android.graphics.Typeface.createFromAsset(getAssets(), "outfit-500.ttf");
        Capa() { super(CamaraManoActivity.this); p.setTypeface(letra); setContentDescription("Vista de la cámara con tres ventanas"); }
        private float d(double v) { return (float) (v * getResources().getDisplayMetrics().density); }
        private void t(Canvas c, String s, double z, float x, float y, int col) { p.setStyle(Paint.Style.FILL); p.setTextSize(d(z)); p.setColor(col); c.drawText(s, x, y, p); }
        // También con el dedo: el mismo camino que la mano
        @Override public boolean onTouchEvent(android.view.MotionEvent e) { if (e.getAction() == android.view.MotionEvent.ACTION_UP) { performClick(); toca(e.getX() / getWidth(), e.getY() / getHeight()); } return true; }
        @Override public boolean performClick() { return super.performClick(); }
        @Override protected void onDraw(Canvas c) {
            if (!andando) return; float w = getWidth(), a = getHeight(); long ya = SystemClock.uptimeMillis(); if (juego != null) { juego.pasa(antes == 0 ? 0 : ya - antes); postInvalidateOnAnimation(); } antes = ya;
            if (juego == null) for (Ventanas.V v : ventanas.lista) {
                r.set((float) (v.x * w), (float) (v.y * a), (float) ((v.x + v.w) * w), (float) ((v.y + v.h) * a)); p.setStyle(Paint.Style.FILL); p.setColor(0xD109090B); c.drawRoundRect(r, d(26), d(26), p); if (ventanas.agarrada() == v) { p.setStyle(Paint.Style.STROKE); p.setStrokeWidth(d(2)); p.setColor(Piel.LETRA); c.drawRoundRect(r, d(26), d(26), p); }
                float x = r.left + d(20); if (v.id.equals("hora")) t(c, DateFormat.getTimeInstance(DateFormat.SHORT).format(new Date()), 34, x, r.top + d(56), Piel.LETRA);
                else if (v.id.equals("juego")) { t(c, "Atrapa los puntos", 17, x, r.top + d(44), Piel.LETRA); t(c, "Junta los dedos aquí", 14, x, r.top + d(70), Piel.TENUE); }
                else { float f = r.height() / 5; t(c, "Apps", 16, x, r.top + f * .75f, Piel.TENUE); for (int i = 0; i < apps.size(); i++) { String s = String.valueOf(apps.get(i).loadLabel(getPackageManager())); t(c, s.length() > 11 ? s.substring(0, 10) + "…" : s, 17, x, r.top + f * (i + 1.75f), Piel.LETRA); } }
            } else {
                p.setStyle(Paint.Style.STROKE); p.setStrokeWidth(d(17)); p.setStrokeCap(Paint.Cap.ROUND); p.setColor(Piel.LETRA); float q = (float) (Puntos.ARO * w), x = (float) (juego.cx * w), y = (float) (juego.cy * a); r.set(x - q, y - q, x + q, y + q); c.drawArc(r, -25, 320, false, p); p.setTextAlign(Paint.Align.CENTER); t(c, juego.acabo() ? juego.hechos() + " puntos" : "" + juego.hechos(), 40, x, y + d(14), Piel.LETRA); p.setTextAlign(Paint.Align.LEFT);
                p.setColor(Piel.ACENTO); for (Puntos.P o : juego.puntos) c.drawCircle((float) (o.x * w), (float) (o.y * a), (float) (o.r * w * (o.cogido ? 1.5 : 1)), p); t(c, "Quedan " + (juego.queda() + 999) / 1000 + " s", 16, d(24), d(76), Piel.LETRA);
            }
            r.set(w * .23f, a * .9f, w * .77f, a * .9f + d(46)); p.setStyle(Paint.Style.FILL); p.setColor(0xD109090B); c.drawRoundRect(r, d(23), d(23), p); p.setTextAlign(Paint.Align.CENTER); t(c, "Salir", 16, w / 2, r.centerY() + d(6), Piel.LETRA); p.setTextAlign(Paint.Align.LEFT);
            if (!dicho.isEmpty()) t(c, dicho, 16, d(24), d(52), Piel.ACENTO); if (Pruebas.SI) t(c, medida, 11, d(16), a - d(14), Piel.LETRA);
            if (mano.hay()) { float x = (float) (mano.x() * w), y = (float) (mano.y() * a); p.setStyle(Paint.Style.STROKE); p.setStrokeWidth(d(5.5)); p.setColor(Piel.LETRA); r.set(x - d(26), y - d(26), x + d(26), y + d(26)); c.drawArc(r, -15, mano.cerrada() ? 360 : 300, false, p); p.setStyle(Paint.Style.FILL); p.setColor(Piel.ACENTO); c.drawCircle(x, y, d(mano.cerrada() ? 6.5 : 4), p); }
            if (Pruebas.SI && ultimos != null) { p.setColor(0xFF7DE0C3); for (int i = 0; i < ultimos.length; i += 3) c.drawCircle(ultimos[i] * w, ultimos[i + 1] * a, d(2.5), p); }
        }
    }
}
