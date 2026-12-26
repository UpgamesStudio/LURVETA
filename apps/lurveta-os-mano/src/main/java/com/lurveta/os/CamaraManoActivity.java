package com.lurveta.os;

import android.app.Activity;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.ServiceConnection;
import android.content.pm.ApplicationInfo;
import android.content.pm.PackageManager;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.Matrix;
import android.graphics.SurfaceTexture;
import android.net.Uri;
import android.os.BatteryManager;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.HandlerThread;
import android.os.IBinder;
import android.os.Looper;
import android.os.Message;
import android.os.Messenger;
import android.os.PowerManager;
import android.os.RemoteException;
import android.os.SystemClock;
import android.provider.Settings;
import android.text.format.DateFormat;
import android.util.Log;
import android.view.Gravity;
import android.view.HapticFeedbackConstants;
import android.view.MotionEvent;
import android.view.TextureView;
import android.view.View;
import android.view.WindowInsets;
import android.view.WindowManager;
import android.widget.FrameLayout;

import java.util.Calendar;
import java.util.List;
import java.util.Locale;

/**
 * «Cámara con la mano»: el cuarto por la cámara de atrás, tres ventanas y un juego que se manejan juntando el pulgar y el índice.
 *
 * La cámara prende al tocar «Empezar» y se apaga al salir, con otra app encima, con la pantalla apagada o si el celular se calienta. La
 * imagen se mira aquí y se olvida; solo se toma una foto si la persona elige la ventana de Nexa. No usa ARCore: las ventanas quedan
 * fijas en la pantalla, no en el cuarto.
 */
public class CamaraManoActivity extends Activity implements TextureView.SurfaceTextureListener, Mano.Oye {
    private static final String TAG = OjoMano.TAG; private static final int PERMISO = 9, ANCHO = 288, ALTO = 512; static volatile CamaraManoActivity viva;
    private final Handler ui = new Handler(Looper.getMainLooper()); private HandlerThread hilo; private Handler h; private OjoMano ojo; private TextureView video; private Capa capa; private Camara camara; private Bitmap cuadro;
    private final Mano mano = new Mano(this); private final Calor calor = new Calor(); private Cuarto q; private Medidas m; private volatile boolean andando; private volatile long pausa = 33; private String paro = ""; private boolean prueba, enlazado; private Messenger puente;

    @Override protected void onCreate(Bundle b) {
        super.onCreate(b); viva = this; prueba = (getApplicationInfo().flags & ApplicationInfo.FLAG_DEBUGGABLE) != 0; InicioActivity.lleno(this); getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        FrameLayout f = new FrameLayout(this); f.setBackgroundColor(Inicio.FONDO); video = new TextureView(this); video.setSurfaceTextureListener(this); video.setImportantForAccessibility(View.IMPORTANT_FOR_ACCESSIBILITY_NO); f.addView(video, new FrameLayout.LayoutParams(1, 1, Gravity.CENTER));
        // La imagen es 9:16; se agranda hasta tapar la pantalla sin deformarse
        f.addOnLayoutChangeListener((v, l, t, r, bo, ol, ot, or, ob) -> { int w = r - l, a = bo - t; if (w == 0 || a == 0) return; double k = Math.max(w / 9., a / 16.); FrameLayout.LayoutParams p = (FrameLayout.LayoutParams) video.getLayoutParams(); int nw = (int) Math.ceil(9 * k), na = (int) Math.ceil(16 * k); if (p.width != nw || p.height != na) { p.width = nw; p.height = na; video.post(() -> video.setLayoutParams(p)); } });
        f.addView(capa = new Capa(), new FrameLayout.LayoutParams(-1, -1)); q = new Cuarto(capa); setContentView(f); final Context c = getApplicationContext();
        f.setOnApplyWindowInsetsListener((x, w) -> { int arr, aba; if (Build.VERSION.SDK_INT >= 30) { android.graphics.Insets s = w.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout()); arr = s.top; aba = s.bottom; } else { arr = w.getSystemWindowInsetTop(); aba = w.getSystemWindowInsetBottom(); } capa.bordes(arr, aba); return w; });
        // Las tres primeras de su dial, y el juego
        new Thread(() -> { List<Inicio.App> d = Apps.dial(c, Apps.leer(c, new java.util.ArrayList<>(), s -> false)); ui.post(() -> { q.apps.clear(); for (Inicio.App a : d) if (q.apps.size() < 3 && a.id.contains("/")) q.apps.add(new Cuarto.Fila(a.nombre, a.id)); q.apps.add(new Cuarto.Fila("Atrapa", null)); capa.invalidate(); }); }, "apps").start();
        enlazado = bindService(new Intent(this, PuenteInicio.class), enlace, BIND_AUTO_CREATE); if (prueba && getIntent().getBooleanExtra("empezar", false)) { empezar(); if (getIntent().getBooleanExtra("juego", false)) ui.postDelayed(this::jugar, 6000); }
    }

    // ── Nexa: por el mismo puente del inicio ──
    private final Messenger vuelta = new Messenger(new Handler(Looper.getMainLooper(), x -> { if (x.sendingUid == android.os.Process.myUid()) deNexa(x.getData()); return true; }));
    private final ServiceConnection enlace = new ServiceConnection() {
        @Override public void onServiceConnected(ComponentName n, IBinder s) { puente = new Messenger(s); envia(PuenteInicio.CAMARA, "", new Bundle()); }
        @Override public void onServiceDisconnected(ComponentName n) { puente = null; }
    };
    private boolean envia(int que, String op, Bundle b) { if (puente == null) return false; try { Message x = Message.obtain(null, que); x.replyTo = vuelta; b.putString("op", op); x.setData(b); puente.send(x); return true; } catch (RemoteException e) { return false; } }
    private void deNexa(Bundle b) {
        String op = b.getString("op", ""), t = b.getString("texto", ""); if (t.length() > 2000) t = t.substring(0, 2000);
        // Que está oyendo se ve también aquí: con la cámara delante, su burbuja está guardada
        if (op.equals("oir")) { if (!q.oye) capa.announceForAccessibility("Nexa te oye"); q.oye = true; q.oido = ""; Log.i(TAG, "ra: Nexa oye, a la vista"); capa.invalidate(); return; }
        if (op.equals("palabras")) { q.oido = t; capa.invalidate(); return; } if (op.equals("nivel") || op.equals("abrio")) return; if (q.oye && !op.equals("hoy")) { q.oye = false; capa.invalidate(); }
        switch (op) {
            case "hoy": q.que = b.getString("que", ""); q.cuando = q.que.isEmpty() ? "" : Inicio.decirHora(b.getDouble("hora")); break;
            case "pensar": q.mirando = true; break; case "decir": case "preguntar": case "fallar": q.mirando = false; q.nexa = t; capa.announceForAccessibility(t); break;
            case "sinnexa": q.mirando = false; q.nexa = "Nexa no está abierta. Ábrela y vuelve a intentar."; break; default: return;
        }
        capa.invalidate();
    }
    /** Solo aquí se toma una foto, y solo porque la persona lo pidió. */
    private void mira() {
        if (q.mirando || !video.isAvailable()) return; final Bitmap f = video.getBitmap(720, 1280); if (f == null) return; q.mirando = true; q.nexa = ""; capa.invalidate();
        new Thread(() -> { java.io.ByteArrayOutputStream o = new java.io.ByteArrayOutputStream(); f.compress(Bitmap.CompressFormat.JPEG, 82, o); f.recycle(); OjoProvider.pon(o.toByteArray()); ui.post(() -> { Bundle b = new Bundle(); b.putString("foto", "content://" + getPackageName() + ".ojo/foto"); Log.i(TAG, "ra: pide mirar " + o.size()); if (!envia(PuenteInicio.A_NEXA, "mira", b)) { b.putString("op", "sinnexa"); deNexa(b); } }); }, "foto").start();
        ui.postDelayed(() -> { if (q.mirando) { q.mirando = false; q.nexa = "Nexa no contestó."; capa.invalidate(); } }, 40_000);
    }

    // ── Prender y apagar ──
    private void empezar() {
        if (andando) return; if (checkSelfPermission(android.Manifest.permission.CAMERA) != PackageManager.PERMISSION_GRANTED) { requestPermissions(new String[] { android.Manifest.permission.CAMERA }, PERMISO); return; }
        m = new Medidas(); paro = ""; if (mirarCalor() == Calor.Que.APAGA) { apagar("El celular está muy caliente"); return; }
        q.pantalla = "cuarto"; q.nexa = ""; q.mirando = false; andando = true; m.empieza(SystemClock.elapsedRealtime()); hilo = new HandlerThread("mano"); hilo.start(); h = new Handler(hilo.getLooper());
        // La cámara y las ventanas no esperan a la mano: si ella no arranca, se sigue con el dedo
        sinMano = false; detalleMano = ""; q.falla = q.sigue = ""; q.copiado = false; final Handler mio = h;
        mio.post(() -> { OjoMano o = new OjoMano(getApplicationContext()); boolean si = o.arranca(); if (!andando || h != mio) { o.close(); return; } if (si) { ojo = o; Log.i(TAG, "mano: lista con el procesador " + o.con); mio.post(mirar); } else quedaSinMano(o); });
        if (video.isAvailable()) camara(video.getSurfaceTexture()); ui.post(vigilar); capa.invalidate();
    }
    @Override public void onRequestPermissionsResult(int c, String[] p, int[] r) { if (c != PERMISO) return; if (r.length > 0 && r[0] == PackageManager.PERMISSION_GRANTED) empezar(); else { q.titulo = "Falta el permiso de la cámara"; q.lineas = new String[] { "Sin la cámara no puedo ver tu mano.", "Dalo en los ajustes de la app y vuelve." }; capa.invalidate(); } }
    private void camara(SurfaceTexture t) { if (camara != null || !andando) return; camara = new Camara(); java.io.File v = new java.io.File(getFilesDir(), "mano.mp4"); camara.abrir(this, t, prueba && v.exists() ? v : null); }

    // ── Si la mano o la cámara fallan ──
    private volatile boolean sinMano; private String detalleMano = "";
    private void quedaSinMano(OjoMano o) {
        final Throwable e = o.fallo; final String d = o.detalle.toString(); o.close(); Log.e(TAG, "mano: no funciona, se sigue con el dedo: " + e);
        ui.post(() -> { if (!andando) return; sinMano = true; detalleMano = d; mano.perder(); q.falla = e instanceof OutOfMemoryError ? "No alcanzó la memoria" : e instanceof LinkageError || e instanceof IllegalStateException ? "Falló una pieza de la app" : "El detector no abrió"; q.sigue = "Mueve todo con el dedo"; capa.announceForAccessibility("La mano no funciona. " + q.falla + ". " + q.sigue); capa.invalidate(); });
    }
    /** Todo lo que hace falta para saber qué pasó, sin nada de la persona. */
    private String detalle() {
        String v = "?"; try { android.content.pm.PackageInfo i = getPackageManager().getPackageInfo(getPackageName(), 0); v = i.versionName + " (" + i.versionCode + ")"; } catch (PackageManager.NameNotFoundException ignorada) { /* es esta misma app */ }
        android.app.ActivityManager.MemoryInfo mem = new android.app.ActivityManager.MemoryInfo(); getSystemService(android.app.ActivityManager.class).getMemoryInfo(mem);
        return "Cámara con la mano, Nexa " + v + "\n" + Build.MANUFACTURER + " " + Build.MODEL + ", Android " + Build.VERSION.RELEASE + " (" + Build.VERSION.SDK_INT + "), " + Build.SUPPORTED_ABIS[0] + ", " + Build.HARDWARE + "\nMemoria libre: " + (mem.availMem >> 20) + " MB\n" + (m == null ? "" : "Batería: " + (Double.isNaN(m.grados1) ? "?" : m.grados1) + " °C\n") + "Cámara: " + (camara == null ? "apagada" : camara.estado + (camara.detalle.isEmpty() ? "" : "\n" + camara.detalle)) + "\n" + (detalleMano.isEmpty() ? "Mano: " + (ojo == null ? "sin arrancar" : "bien, procesador " + ojo.con) : "Mano:\n" + detalleMano);
    }
    private void copiar() {
        getSystemService(android.content.ClipboardManager.class).setPrimaryClip(android.content.ClipData.newPlainText("Detalle del error", detalle())); q.copiado = true; Log.i(TAG, "ra: detalle copiado"); capa.announceForAccessibility("Detalle copiado"); capa.invalidate();
        ui.postDelayed(() -> { q.copiado = false; capa.invalidate(); }, 4000);
    }

    /** Una mirada tras otra, sin amontonarse: la siguiente se pide cuando acaba esta. */
    private final Runnable mirar = new Runnable() { @Override public void run() {
        if (!andando || ojo == null) return; final long a = SystemClock.uptimeMillis(); if (ojo.roto()) { OjoMano o = ojo; if (o.alNormal()) Log.i(TAG, "mano: sigue con el procesador normal"); else { ojo = null; quedaSinMano(o); return; } }
        ui.post(() -> { if (!andando || !video.isAvailable()) { if (andando) h.postDelayed(this, 100); return; }
            if (cuadro == null) cuadro = Bitmap.createBitmap(ANCHO, ALTO, Bitmap.Config.ARGB_8888); video.getBitmap(cuadro); final long t = SystemClock.uptimeMillis(), nacio = nacio();
            h.post(() -> { if (!andando || ojo == null) return; final float[] p = ojo.mira(cuadro, t); ui.post(() -> { if (andando && !deMentira) { m.mirada(SystemClock.elapsedRealtime(), p != null, nacio < 0 ? -1 : (System.nanoTime() - nacio) / 1_000_000); llega(p, t); } }); h.postDelayed(this, Math.max(1, pausa - (SystemClock.uptimeMillis() - a))); }); });
    } };
    /** Cuándo tomó la cámara la imagen que se ve, en el reloj de nanoTime; -1 si el celular usa otro reloj. */
    private long nacio() { SurfaceTexture s = video.getSurfaceTexture(); if (s == null) return -1; long t = s.getTimestamp(), ya = System.nanoTime(), otro = SystemClock.elapsedRealtimeNanos(); return ya - t >= 0 && ya - t < 2_000_000_000L ? t : otro - t >= 0 && otro - t < 2_000_000_000L ? t - (otro - ya) : -1; }
    /** De la imagen a la pantalla: la imagen es más grande que la pantalla y está centrada. */
    private void llega(float[] p, long t) {
        if (p != null) { float w = capa.getWidth(), a = capa.getHeight(), vw = video.getWidth(), va = video.getHeight(); if (w == 0 || a == 0) return; for (int i = 0; i < p.length; i += 3) { p[i] = (p[i] * vw - (vw - w) / 2) / w; p[i + 1] = (p[i + 1] * va - (va - a) / 2) / a; p[i + 2] = p[i + 2] * vw / w; } }
        mano.llega(p, Math.max(1, capa.getWidth()), Math.max(1, capa.getHeight()), t); apunta(); capa.invalidate();
    }
    private void apunta() { if (!mano.hay()) q.renglon = -1; else if (!mano.cerrada()) q.apunta(mano.x(), mano.y()); }
    /** Solo para las pruebas: una mano dibujada que junta los dedos en x,y y los separa en x2,y2 (fracciones de la pantalla). */
    void dedos(float x, float y, float x2, float y2) {
        if (!prueba || !andando) return; deMentira = true; final long t0 = SystemClock.uptimeMillis();
        for (int i = 0; i < 40; i++) { final int k = i; ui.postDelayed(() -> { if (!andando) return; float u = Math.max(0, Math.min(1, (k - 12) / 14f)), a = x + (x2 - x) * u, b = y + (y2 - y) * u, f = capa.getWidth() / (float) capa.getHeight(); boolean junta = k >= 8 && k < (x == x2 && y == y2 ? 13 : 32); float s = junta ? .02f : .16f; float[] p = new float[63]; for (int j = 0; j < 21; j++) { p[j * 3] = a + .02f; p[j * 3 + 1] = b + .18f * f; }
            p[0] = a + .04f; p[1] = b + .3f * f; p[27] = a + .04f; p[28] = b + .1f * f; p[15] = a; p[16] = b + .1f * f; p[51] = a + .12f; p[52] = b + .12f * f; p[12] = a - s / 2; p[13] = b; p[24] = a + s / 2; p[25] = b; mano.llega(p, capa.getWidth(), capa.getHeight(), t0 + k * 33L); apunta(); capa.invalidate(); if (k == 39) { deMentira = false; Log.i(TAG, "ra: dedos de prueba listos"); } }, i * 33L); }
    }
    private boolean deMentira;
    /** Solo para las pruebas: con esos mismos dedos busca un punto del juego y lo lleva al aro, o lo suelta afuera. */
    void atrapa(boolean dentro) { if (q.juego == null || q.juego.puntos.isEmpty()) return; Puntos.P p = q.juego.puntos.get(0); dedos((float) (p.x + p.vx * .3), (float) (p.y + p.vy * .3), .5f, dentro ? .35f : .8f); }

    // ── Lo que hace la mano (y el dedo en la pantalla, por el mismo camino) ──
    @Override public void toca(double x, double y) {
        capa.performHapticFeedback(HapticFeedbackConstants.VIRTUAL_KEY); if (q.enSalir(x, y)) { salir(); return; } if (q.enCalla(x, y)) { boton("calla"); return; } if (q.juego != null) { if (q.juego.acabo()) { q.juego = null; q.pantalla = "cuarto"; capa.invalidate(); } return; }
        Ventanas.V v = q.ventanas.en(x, y); Log.i(TAG, "mano: toca " + (v == null ? "nada" : v.id)); if (v == null) return; if (v.id.equals("nexa")) mira(); else if (v.id.equals("apps")) abre(q.elegido(v, x, y));
    }
    private void jugar() { q.juego = new Puntos(System.nanoTime(), q.H / Cuarto.W); q.pantalla = "juego"; Log.i(TAG, "juego: empieza"); capa.invalidate(); }
    private void abre(int k) {
        if (k < 0) return; Object id = q.apps.get(k).dato; if (id == null) { jugar(); return; }
        Log.i(TAG, "mano: abre " + id); try { startActivity(Apps.abrir((String) id)); } catch (RuntimeException e) { Log.w(TAG, "mano: no abrió " + e); }
    }
    @Override public void agarra(double x, double y) { boolean si = q.juego != null ? q.juego.agarra(x, y) : q.ventanas.agarra(x, y); if (si) capa.performHapticFeedback(HapticFeedbackConstants.VIRTUAL_KEY); Log.i(TAG, "mano: agarra " + (q.juego != null ? "punto " + si : si ? q.ventanas.agarrada().id : "nada")); }
    @Override public void mueve(double x, double y) { if (q.juego != null) q.juego.mueve(x, y); else q.ventanas.mueve(x, y); }
    @Override public void suelta(double x, double y, boolean fue) { if (q.juego != null) { q.juego.mueve(x, y); if (q.juego.suelta(fue)) { capa.performHapticFeedback(HapticFeedbackConstants.VIRTUAL_KEY); Log.i(TAG, "juego: van " + q.juego.hechos()); } } else { q.ventanas.mueve(x, y); if (q.ventanas.agarrada() != null) Log.i(TAG, "mano: suelta " + q.ventanas.agarrada().id); q.ventanas.suelta(); } }
    /** Los botones, también para TalkBack. */
    private void boton(String id) {
        switch (id) { case "empezar": empezar(); break; case "no": case "listo": finish(); break; case "salir": salir(); break; case "juego": if (q.juego != null && q.juego.acabo()) { q.juego = null; q.pantalla = "cuarto"; capa.invalidate(); } break; case "v:nexa": mira(); break; case "copiar": copiar(); break; case "calla": q.oye = false; envia(PuenteInicio.A_NEXA, "cancelar", new Bundle()); capa.invalidate(); break; default: if (id.startsWith("a:")) abre(Integer.parseInt(id.substring(2))); }
    }
    /** Un toque y ya salió. Si duró lo suficiente para medir, antes muestra cómo anduvo. */
    private void salir() { Medidas x = m; boolean si = andando && x != null && x.dura() >= 20_000; parar(); if (!si) { finish(); return; } mostrar(x); }
    private void mostrar(Medidas x) { q.medidas.clear(); q.medidas.addAll(x.filas(Build.MODEL + ", Android " + Build.VERSION.RELEASE, imagen, paro)); q.pantalla = "medidas"; StringBuilder s = new StringBuilder(); for (String[] f : q.medidas) s.append(f[0]).append(": ").append(f[1]).append(" | "); Log.i(TAG, "ra: medidas " + s); capa.invalidate(); }
    @Override public void onBackPressed() { if (andando) salir(); else super.onBackPressed(); }

    // ── Calor, batería y velocidad ──
    private String imagen = "";
    private Calor.Que mirarCalor() {
        PowerManager p = getSystemService(PowerManager.class); int e = p == null || Build.VERSION.SDK_INT < 29 ? -1 : p.getCurrentThermalStatus(); Intent i = registerReceiver(null, new IntentFilter(Intent.ACTION_BATTERY_CHANGED)); double g = i == null || !i.hasExtra(BatteryManager.EXTRA_TEMPERATURE) ? Double.NaN : i.getIntExtra(BatteryManager.EXTRA_TEMPERATURE, 0) / 10.;
        if (m != null) { m.calor(g, e); if (i != null) { int b = i.getIntExtra(BatteryManager.EXTRA_LEVEL, -1); if (m.bateria0 < 0) m.bateria0 = b; m.bateria1 = b; m.cargando |= i.getIntExtra(BatteryManager.EXTRA_PLUGGED, 0) != 0; } if (ojo != null) { m.con = ojo.con; m.ms = ojo.ms; } } Calor.Que r = calor.mira(e, g); pausa = Calor.pausa(r); return r;
    }
    private int vueltas;
    private final Runnable vigilar = new Runnable() { @Override public void run() {
        if (!andando) return; Calor.Que c = mirarCalor(); if (camara != null) imagen = camara.estado; if (vueltas++ % 5 == 0) Log.i(TAG, String.format(Locale.US, "ra: %.1f miradas/s · %.0f ms · %s · calor %s · cámara %s", m.porSegundo(), m.ms, m.con, c, imagen));
        if (c == Calor.Que.APAGA) { apagar("Se calentó de más y apagué la cámara"); return; } q.aviso = c == Calor.Que.AVISA ? "El celular se está calentando" : camara != null && !imagen.isEmpty() && !imagen.startsWith("1280") && !imagen.startsWith("video") ? imagen : "";
        // Una cámara que no abre también se puede copiar; si vuelve, el letrero se quita solo
        if (!sinMano) { boolean mal = camara != null && !camara.detalle.isEmpty() && !imagen.isEmpty() && !imagen.startsWith("1280"); q.falla = mal ? imagen : ""; q.sigue = mal ? "Lo sigo intentando" : ""; if (mal) q.aviso = c == Calor.Que.AVISA ? q.aviso : ""; }
        capa.invalidate(); ui.postDelayed(this, 1000);
    } };
    private void apagar(String por) { Log.i(TAG, "ra: apagada, " + por); Medidas x = m; paro = "Se apagó sola"; boolean si = andando && x != null && x.dura() >= 20_000; parar(); if (si && prueba) mostrar(x); q.pantalla = "entrada"; q.titulo = por; q.lineas = new String[] { "Deja descansar el celular unos minutos.", "Todo lo demás sigue funcionando." }; q.puede = false; capa.announceForAccessibility(por); capa.invalidate(); }
    private void parar() {
        andando = false; q.falla = ""; mano.perder(); q.juego = null; q.hay = false; q.aviso = ""; q.mirando = false; if (camara != null) { camara.cerrar(); camara = null; } ui.removeCallbacks(vigilar); final HandlerThread t = hilo; hilo = null;
        if (h != null) h.post(() -> { if (ojo != null) ojo.close(); ojo = null; }); if (t != null) t.quitSafely(); capa.invalidate();
    }

    // Fuera de la vista no hay cámara: ni con otra app encima ni con la pantalla apagada
    /** Con la cámara a la vista, Android no congela a Nexa: sin esto, a veces no se enteraba de que le pidieron mirar. */
    private final Ancla.Cabo ancla = new Ancla.Cabo(); @Override protected void onStart() { super.onStart(); ancla.pon(this); }
    @Override protected void onStop() { ancla.quita(this); boolean a = andando; parar(); if (a) { Log.i(TAG, "ra: cerrada al salir de la pantalla"); q.pantalla = "entrada"; } super.onStop(); }
    @Override protected void onDestroy() { if (viva == this) viva = null; if (andando) parar(); if (enlazado) unbindService(enlace); super.onDestroy(); }
    @Override public void onSurfaceTextureAvailable(SurfaceTexture t, int w, int a) { camara(t); }
    @Override public void onSurfaceTextureSizeChanged(SurfaceTexture t, int w, int a) { }
    @Override public boolean onSurfaceTextureDestroyed(SurfaceTexture t) { if (camara != null) { camara.cerrar(); camara = null; } return true; }
    @Override public void onSurfaceTextureUpdated(SurfaceTexture t) { }

    /** Pinta el Cuarto encima de la cámara. Cada cosa que se toca tiene un botón invisible con su nombre, para TalkBack y para el dedo. */
    private final class Capa extends FrameLayout implements Cuarto.Giro {
        private final LapizInicio lz = new LapizInicio(CamaraManoActivity.this); private Canvas c; private double k = 1, ox; private long antes; private String firma = ""; private int arr, aba; private final Matrix mt = new Matrix();
        Capa() { super(CamaraManoActivity.this); setWillNotDraw(false); }
        void bordes(int a, int b) { arr = a; aba = b; if (k > 0) { q.d.bordeAlto = a / k; q.d.bordeBajo = b / k; } invalidate(); }
        // El dedo mueve las ventanas y atrapa los puntos igual que la mano. Los botones siguen siendo botones: solo se le quita el toque si se arrastra
        private float dx0, dy0; private boolean arrastra, bajo; private final int roce = android.view.ViewConfiguration.get(CamaraManoActivity.this).getScaledTouchSlop();
        private boolean enJuego() { return andando && q.juego != null && !q.juego.acabo(); }
        private boolean agarraDedo(MotionEvent e) { if (!andando || mano.agarrando() || q.juego == null && !q.pantalla.equals("cuarto")) return false; arrastra = true; agarra(dx0 / getWidth(), dy0 / getHeight()); mueve(e.getX() / getWidth(), e.getY() / getHeight()); invalidate(); return true; }
        private boolean baja(MotionEvent e) { dx0 = e.getX(); dy0 = e.getY(); arrastra = false; bajo = true; double x = dx0 / getWidth(), y = dy0 / getHeight(); return enJuego() && !q.enSalir(x, y) && !q.enCalla(x, y) && !q.enCopiar(x, y) && agarraDedo(e); }
        @Override public boolean onInterceptTouchEvent(MotionEvent e) {
            if (e.getActionMasked() == MotionEvent.ACTION_DOWN) return baja(e);
            return e.getActionMasked() == MotionEvent.ACTION_MOVE && bajo && !arrastra && Math.hypot(e.getX() - dx0, e.getY() - dy0) > roce && agarraDedo(e);
        }
        @android.annotation.SuppressLint("ClickableViewAccessibility") @Override public boolean onTouchEvent(MotionEvent e) {
            switch (e.getActionMasked()) {
                case MotionEvent.ACTION_DOWN: return andando;
                case MotionEvent.ACTION_MOVE: if (arrastra) { mueve(e.getX() / getWidth(), e.getY() / getHeight()); invalidate(); } else if (bajo && Math.hypot(e.getX() - dx0, e.getY() - dy0) > roce) agarraDedo(e); return true;
                case MotionEvent.ACTION_UP: case MotionEvent.ACTION_CANCEL: if (arrastra) suelta(e.getX() / getWidth(), e.getY() / getHeight(), e.getActionMasked() == MotionEvent.ACTION_UP); arrastra = bajo = false; invalidate(); return true;
                default: return true;
            }
        }
        @Override protected void onSizeChanged(int w, int a, int x, int y) { k = Math.min(w / Cuarto.W, a / 640.); ox = (w - Cuarto.W * k) / 2; q.alto(a / k); bordes(arr, aba); }
        /** Perspectiva a 900 puntos, como en la lámina. */
        @Override public void girar(double cx, double cy, double g) {
            if (g == 0) return; double r = Math.toRadians(g), P = 900; float[] a = { -100, -100, 100, -100, 100, 100, -100, 100 }, b = new float[8]; for (int i = 0; i < 8; i += 2) { double x = a[i], e = P / (P + x * Math.sin(r)); b[i] = (float) (x * Math.cos(r) * e + cx); b[i + 1] = (float) (a[i + 1] * e + cy); a[i] += cx; a[i + 1] += cy; } mt.setPolyToPoly(a, 0, b, 0, 4); c.concat(mt);
        }
        @Override protected void onDraw(Canvas x) {
            c = x; long ya = SystemClock.uptimeMillis(); if (q.juego != null) { q.juego.pasa(antes == 0 ? 0 : ya - antes); if (!q.juego.acabo()) postInvalidateOnAnimation(); } antes = q.juego == null ? 0 : ya;
            Calendar d = Calendar.getInstance(); Locale es = new Locale("es", "CO"); q.hora = DateFormat.format(DateFormat.is24HourFormat(getContext()) ? "H:mm" : "h:mm", d).toString(); String f = new java.text.SimpleDateFormat("EEEE d", es).format(d.getTime()); q.dia = f.substring(0, 1).toUpperCase(es) + f.substring(1);
            q.hay = mano.hay(); q.cerrada = mano.cerrada(); q.x = mano.x(); q.y = mano.y(); x.save(); x.translate((float) ox, 0); x.scale((float) k, (float) k); lz.en(x); q.dibuja(lz); x.restore(); if (m != null && andando) m.cuadro();
            StringBuilder s = new StringBuilder(); for (Inicio.Zona z : q.zonas) s.append(z.id).append(z.nombre).append((int) z.x / 6).append(',').append((int) z.y / 6).append(';'); if (!s.toString().equals(firma)) { firma = s.toString(); post(this::botones); }
        }
        private void botones() {
            while (getChildCount() > q.zonas.size()) removeViewAt(getChildCount() - 1); while (getChildCount() < q.zonas.size()) addView(new View(getContext()) { @Override public CharSequence getAccessibilityClassName() { return "android.widget.Button"; } });
            for (int i = 0; i < q.zonas.size(); i++) { Inicio.Zona z = q.zonas.get(i); View v = getChildAt(i); v.setContentDescription(z.nombre); v.setClickable(!z.id.equals("medidas") && !z.id.equals("v:hora") && !z.id.equals("v:apps") && !z.id.equals("falla")); v.setFocusable(true); final String id = z.id; if (v.isClickable()) v.setOnClickListener(o -> boton(id)); LayoutParams p = new LayoutParams((int) (z.w * k), (int) (z.h * k)); p.leftMargin = (int) (ox + z.x * k); p.topMargin = (int) (z.y * k); v.setLayoutParams(p); }
        }
    }
}
