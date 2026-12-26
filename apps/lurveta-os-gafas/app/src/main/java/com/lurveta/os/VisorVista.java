package com.lurveta.os;

import android.annotation.SuppressLint;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.PorterDuff;
import android.graphics.SurfaceTexture;
import android.opengl.GLES11Ext;
import android.opengl.GLES30;
import android.opengl.GLSurfaceView;
import android.os.BatteryManager;
import android.os.SystemClock;
import android.util.Log;
import android.view.Surface;

import java.io.ByteArrayOutputStream;
import java.nio.ByteBuffer;
import java.nio.ByteOrder;
import java.nio.FloatBuffer;
import java.nio.ShortBuffer;
import java.util.Calendar;
import java.util.concurrent.ConcurrentLinkedQueue;
import java.util.function.Consumer;

import javax.microedition.khronos.egl.EGLConfig;
import javax.microedition.khronos.opengles.GL10;

/**
 * La vista: la imagen de las cámaras corregida para cada ojo y, encima, el panel de Nexa. Todo en una sola pasada de la
 * tarjeta gráfica. Si la pantalla es más de tres veces más ancha que alta, son dos ojos lado a lado (gafas en 3D).
 */
@SuppressLint("ViewConstructor")
final class VisorVista extends GLSurfaceView implements GLSurfaceView.Renderer {
    /** GAFAS: pantalla externa. VISOR: este celular dentro de un visor de lupas. PLANA: este celular en la mano, para probar. */
    enum Modo { GAFAS, VISOR, PLANA }
    private static final String TAG = Visor.TAG; private static final int N = 40, HUD_W = 1680, HUD_H = 945, FW = 1280, FH = 720;
    /** Sin un cuadro nuevo durante este tiempo, la cámara se da por muerta: una imagen congelada engaña más que una negra. */
    static final long MUERTA_MS = 450;

    final Modo modo; private final Context c; private final boolean prueba; private volatile int giroPantalla;
    private final Hud hud = new Hud(); private LapizAndroid lapiz; private volatile Fuente fuente;
    private int prog, progFoto, texCam, texHud, vbo, ibo, fbo, texFoto; private int ancho = 1, alto = 1; private boolean dos;
    private SurfaceTexture stCam, stHud; private Surface supHud; private volatile boolean hayCam, hayHud; private volatile long ultimo; private boolean hudPintado;
    private final float[] mCam = new float[16], mHud = new float[16]; private long antes, pedidaEn; private boolean mallaVieja = true, cieg0, avisado3D; private volatile double zoom = 1; private double zoomX = 1; private volatile boolean recarga, viva;
    private final ConcurrentLinkedQueue<Consumer<byte[]>> fotos = new ConcurrentLinkedQueue<>(); private int minuto = -1; private double masLento, suma; private int cuadros, cuadrosCam; private long medidaDesde;
    /** Lo medido en el último tramo de 5 s, para el informe: cuadros por segundo de la vista y de la cámara, y el cuadro más lento. */
    static volatile String medida = "";

    VisorVista(Context c, Modo modo, boolean prueba, int giroPantalla) {
        super(c); this.c = c; this.modo = modo; this.prueba = prueba; this.giroPantalla = giroPantalla;
        setEGLContextClientVersion(3); setEGLConfigChooser(8, 8, 8, 0, 0, 0); setPreserveEGLContextOnPause(false); setRenderer(this); setRenderMode(RENDERMODE_CONTINUOUSLY);
        hud.prueba = prueba; hud.limpio = Ajustes.limpio(c); hud.quieto = android.provider.Settings.Global.getFloat(c.getContentResolver(), android.provider.Settings.Global.ANIMATOR_DURATION_SCALE, 1f) == 0f;
    }
    void zoom(double z) { zoom = z; } double zoom() { return zoom; }
    void recargar() { recarga = true; }
    boolean camaraViva() { return viva; }
    void foto(Consumer<byte[]> f) { fotos.add(f); }

    // ── Cámara ──
    private void abrirCamara() {
        if (fuente != null) return;
        boolean usb = Fuente.usb(c) != null; Fuente f;
        if (prueba) f = new Fuente.Prueba(); else if (modo == Modo.GAFAS || usb) f = new Fuente.Usb(); else f = new Fuente.Celular();
        pedidaEn = SystemClock.elapsedRealtime(); ultimo = 0; fuente = f; f.abrir(c, stCam); Log.i(TAG, "vista: abro la " + f.nombre());
    }
    private void cerrarCamara() { Fuente f = fuente; fuente = null; viva = false; if (f != null) f.cerrar(); }

    // ── OpenGL ──
    private static final String VER = "#version 300 es\nlayout(location=0) in vec2 pos; layout(location=1) in vec2 cam; layout(location=2) in vec2 pan; layout(location=3) in float luz; out vec2 vc; out vec2 vp; out float vl; void main(){ gl_Position=vec4(pos,0.,1.); vc=cam; vp=pan; vl=luz; }";
    // giro: la cámara del celular entrega la imagen derecha para el teléfono parado; aquí se vuelve a acostar
    private static final String LEER = "uniform samplerExternalOES camara; uniform mat4 mCam; uniform vec2 mitad; uniform int giro;\nvec3 leer(vec2 u){ vec2 q=vec2(mitad.x+clamp(u.x,.001,.999)*mitad.y,u.y); if(giro==1) q=vec2(1.-q.y,q.x); else if(giro==2) q=1.-q; else if(giro==3) q=vec2(q.y,1.-q.x); return texture(camara,(mCam*vec4(q.x,1.-q.y,0.,1.)).xy).rgb; }\n";
    private static final String CAB = "#version 300 es\n#extension GL_OES_EGL_image_external_essl3 : require\nprecision highp float;\n";
    private static final String FRA = CAB + LEER + "in vec2 vc; in vec2 vp; in float vl; out vec4 sale; uniform samplerExternalOES panel; uniform mat4 mPan; uniform float vista; uniform vec2 dp;\n"
        + "void main(){ vec3 r=vec3(0.); if(vista>.001 && all(greaterThan(vc,vec2(0.))) && all(lessThan(vc,vec2(1.)))) r=leer(vc)*vista;\n"
        + " vec2 q=abs(vp-.5)*dp-dp*.5+36.; float d=length(max(q,0.))+min(max(q.x,q.y),0.)-36., m=clamp(.5-d,0.,1.);\n"
        + " if(m>0.){ vec4 h=texture(panel,(mPan*vec4(vp.x,1.-vp.y,0.,1.)).xy)*m; r=r*(1.-h.a)+h.rgb; } sale=vec4(r*vl,1.); }";
    private static final String VFOTO = "#version 300 es\nout vec2 u; void main(){ vec2 p=vec2(float((gl_VertexID<<1)&2),float(gl_VertexID&2)); u=p; gl_Position=vec4(p*2.-1.,0.,1.); }";
    private static final String FFOTO = CAB + LEER + "in vec2 u; out vec4 sale; void main(){ sale=vec4(leer(u),1.); }";

    private static int programa(String v, String f) {
        int p = GLES30.glCreateProgram(); int[] ok = new int[1];
        for (int i = 0; i < 2; i++) { int s = GLES30.glCreateShader(i == 0 ? GLES30.GL_VERTEX_SHADER : GLES30.GL_FRAGMENT_SHADER); GLES30.glShaderSource(s, i == 0 ? v : f); GLES30.glCompileShader(s); GLES30.glGetShaderiv(s, GLES30.GL_COMPILE_STATUS, ok, 0); if (ok[0] == 0) throw new IllegalStateException("programa: " + GLES30.glGetShaderInfoLog(s)); GLES30.glAttachShader(p, s); GLES30.glDeleteShader(s); }
        GLES30.glLinkProgram(p); GLES30.glGetProgramiv(p, GLES30.GL_LINK_STATUS, ok, 0); if (ok[0] == 0) throw new IllegalStateException("programa: " + GLES30.glGetProgramInfoLog(p)); return p;
    }
    private static int externa() { int[] t = new int[1]; GLES30.glGenTextures(1, t, 0); GLES30.glBindTexture(GLES11Ext.GL_TEXTURE_EXTERNAL_OES, t[0]); for (int k : new int[] { GLES30.GL_TEXTURE_MIN_FILTER, GLES30.GL_TEXTURE_MAG_FILTER }) GLES30.glTexParameteri(GLES11Ext.GL_TEXTURE_EXTERNAL_OES, k, GLES30.GL_LINEAR); for (int k : new int[] { GLES30.GL_TEXTURE_WRAP_S, GLES30.GL_TEXTURE_WRAP_T }) GLES30.glTexParameteri(GLES11Ext.GL_TEXTURE_EXTERNAL_OES, k, GLES30.GL_CLAMP_TO_EDGE); return t[0]; }

    @Override public void onSurfaceCreated(GL10 g, EGLConfig e) {
        cerrarCamara(); soltarSuperficies();
        prog = programa(VER, FRA); progFoto = programa(VFOTO, FFOTO); texCam = externa(); texHud = externa(); int[] b = new int[3]; GLES30.glGenBuffers(2, b, 0); vbo = b[0]; ibo = b[1]; fbo = 0;
        stCam = new SurfaceTexture(texCam); stCam.setOnFrameAvailableListener(x -> { hayCam = true; });
        stHud = new SurfaceTexture(texHud); stHud.setDefaultBufferSize(HUD_W, HUD_H); stHud.setOnFrameAvailableListener(x -> { hayHud = true; }); supHud = new Surface(stHud); hudPintado = false;
        lapiz = new LapizAndroid(c); hud.hz.medidor(lapiz); mallaVieja = true; antes = 0; medidaDesde = 0;
    }
    private void soltarSuperficies() { if (supHud != null) supHud.release(); if (stHud != null) stHud.release(); if (stCam != null) stCam.release(); supHud = null; stHud = stCam = null; }
    @Override public void onSurfaceChanged(GL10 g, int w, int h) { ancho = w; alto = h; android.view.Display d = getDisplay(); if (d != null) giroPantalla = d.getRotation(); dos = modo == Modo.VISOR || w > h * 3; mallaVieja = true; Log.i(TAG, "vista: " + modo + " " + w + "x" + h + (dos ? ", una imagen por ojo" : ", una imagen")); }

    private void malla() {
        Optica o = Ajustes.optica(c, modo != Modo.VISOR); o.zoom = zoomX; Fuente f = fuente; double t = Math.tan(Ajustes.medida(c, "campo") / 2 * Optica.G);
        if (f != null && f.fx > 0) { o.fx = f.fx; o.fy = f.fy; } else { o.fx = .5 / t; o.fy = o.fx * 16 / 9; }
        boolean propia = f != null && f.delCelular; if (propia) for (int i = 0; i < 2; i++) { o.cx[i] = o.cy[i] = o.cz[i] = o.cabeceo[i] = 0; }
        if (modo == Modo.VISOR) { android.util.DisplayMetrics m = getResources().getDisplayMetrics(); if (m.xdpi > 100 && m.ydpi > 100) { o.pantallaW = ancho / m.xdpi * 25.4; o.pantallaH = alto / m.ydpi * 25.4; } o.panelLejos = 1200; }
        if (modo == Modo.PLANA) {   // en la mano: la cámara llena la pantalla y el panel cabe entero, sea cual sea su forma
            double as = (double) ancho / alto, h = Math.min(.5 / o.fy, .5 / o.fx / as); o.diagonal = 2 * Math.toDegrees(Math.atan(h * Math.hypot(16, 9) / 9)); float[] m = o.malla(0, N, false);
            double pw = Math.min(.97, .97 * Hud.W / Hud.H / as), ph = pw * as * Hud.H / Hud.W;
            for (int i = 0; i < m.length; i += Optica.POR_PUNTO) { double x = m[i], y = -m[i + 1], cu = (x * h * as / zoomX * o.fx) + .5, cv = (y * h / zoomX * o.fy) + .5; m[i + 2] = (float) cu; m[i + 3] = (float) cv; m[i + 4] = (float) (x / 2 / pw + .5); m[i + 5] = (float) (y / 2 / ph + .5); }
            subir(new float[][] { m });
        } else subir(dos ? new float[][] { o.malla(0, N, true), o.malla(1, N, true) } : new float[][] { o.malla(0, N, false) });
        mallaVieja = false;
    }
    private void subir(float[][] m) {
        int n = 0; for (float[] x : m) n += x.length; FloatBuffer fb = ByteBuffer.allocateDirect(n * 4).order(ByteOrder.nativeOrder()).asFloatBuffer(); for (float[] x : m) fb.put(x); fb.position(0);
        GLES30.glBindBuffer(GLES30.GL_ARRAY_BUFFER, vbo); GLES30.glBufferData(GLES30.GL_ARRAY_BUFFER, n * 4, fb, GLES30.GL_STATIC_DRAW);
        short[] t = Optica.triangulos(N); ShortBuffer sb = ByteBuffer.allocateDirect(t.length * 2).order(ByteOrder.nativeOrder()).asShortBuffer(); sb.put(t).position(0); GLES30.glBindBuffer(GLES30.GL_ELEMENT_ARRAY_BUFFER, ibo); GLES30.glBufferData(GLES30.GL_ELEMENT_ARRAY_BUFFER, t.length * 2, sb, GLES30.GL_STATIC_DRAW);
    }

    @Override public void onDrawFrame(GL10 g) {
        long ns = System.nanoTime(); double dt = antes == 0 ? 1 / 60. : Math.min(.1, (ns - antes) * 1e-9); medir(ns); antes = ns; final long ahora = SystemClock.elapsedRealtime();
        final boolean tapas = modo != Modo.GAFAS || Ajustes.conTapas(c), quiere = tapas || prueba || hayUsb(ahora);
        // De un lado al otro (media vuelta) el tamaño no cambia y Android no avisa: se mira aquí para que la cámara nunca quede de cabeza
        if (modo != Modo.GAFAS && cuadros % 10 == 0) { android.view.Display d = getDisplay(); if (d != null) giroPantalla = d.getRotation(); }
        if (recarga) { recarga = false; mallaVieja = true; hud.limpio = Ajustes.limpio(c); }
        if (quiere && fuente == null) { abrirCamara(); mallaVieja = true; }
        if (hayCam) { hayCam = false; stCam.updateTexImage(); stCam.getTransformMatrix(mCam); if (ultimo == 0) mallaVieja = true; ultimo = ahora; cuadrosCam++; }
        viva = ultimo > 0 && ahora - ultimo < MUERTA_MS;
        // Muerta hace rato: se vuelve a abrir (un cable flojo, otra app que la tomó)
        if (fuente != null && !viva && ahora - Math.max(pedidaEn, ultimo) > 8000) { Log.w(TAG, "vista: la cámara no responde; la abro de nuevo (" + fuente.estado + ")"); cerrarCamara(); }
        if (Math.abs(zoomX - zoom) > .004) { zoomX += (zoom - zoomX) * (1 - Math.exp(-dt * 9)); mallaVieja = true; } else zoomX = zoom;

        Visor.atender(hud); hud.nexa = Visor.nexa; hud.pendientes = Visor.pendientes; hud.zoom = zoom; hud.conCamara = tapas; hud.transparente = modo == Modo.GAFAS && !tapas; hud.camaraViva = viva; reloj();
        if (hud.encendiendo() && (viva || !tapas || ahora - pedidaEn > 12000)) hud.listo();
        hud.tick(dt); boolean ci = hud.ciego(); if (ci != cieg0) { cieg0 = ci; Log.w(TAG, ci ? "vista: sin imagen de la cámara" : "vista: volvió la imagen"); if (ci) Visor.decir(modo == Modo.GAFAS ? "Quítate las tapas. La cámara no da imagen." : "La cámara no da imagen."); }
        if (modo == Modo.GAFAS && !dos && !avisado3D && !hud.encendiendo()) { avisado3D = true; hud.letrero("Para ver con profundidad, pon las gafas en 3D", 9); }
        pintarHud();
        if (mallaVieja) malla();

        GLES30.glViewport(0, 0, ancho, alto); GLES30.glClearColor(0, 0, 0, 1); GLES30.glClear(GLES30.GL_COLOR_BUFFER_BIT); GLES30.glUseProgram(prog);
        GLES30.glActiveTexture(GLES30.GL_TEXTURE0); GLES30.glBindTexture(GLES11Ext.GL_TEXTURE_EXTERNAL_OES, texCam); GLES30.glActiveTexture(GLES30.GL_TEXTURE1); GLES30.glBindTexture(GLES11Ext.GL_TEXTURE_EXTERNAL_OES, texHud);
        GLES30.glUniform1i(u(prog, "camara"), 0); GLES30.glUniform1i(u(prog, "panel"), 1); GLES30.glUniformMatrix4fv(u(prog, "mCam"), 1, false, mCam, 0); GLES30.glUniformMatrix4fv(u(prog, "mPan"), 1, false, mHud, 0);
        GLES30.glUniform1f(u(prog, "vista"), viva && tapas ? (float) hud.vista() : 0); GLES30.glUniform2f(u(prog, "dp"), (float) Hud.W, (float) Hud.H); GLES30.glUniform1i(u(prog, "giro"), giro());
        GLES30.glBindBuffer(GLES30.GL_ARRAY_BUFFER, vbo); GLES30.glBindBuffer(GLES30.GL_ELEMENT_ARRAY_BUFFER, ibo); final int paso = Optica.POR_PUNTO * 4, porOjo = (N + 1) * (N + 1) * paso;
        for (int o = 0; o < (dos ? 2 : 1); o++) {
            int[] lar = { 2, 2, 2, 1 }; int de = o * porOjo; for (int i = 0; i < 4; i++) { GLES30.glEnableVertexAttribArray(i); GLES30.glVertexAttribPointer(i, lar[i], GLES30.GL_FLOAT, false, paso, de); de += lar[i] * 4; }
            GLES30.glUniform2f(u(prog, "mitad"), doble() ? o * .5f : 0, doble() ? .5f : 1); GLES30.glViewport(0, 0, ancho, alto);
            if (dos) { GLES30.glEnable(GLES30.GL_SCISSOR_TEST); GLES30.glScissor(o * ancho / 2, 0, ancho / 2, alto); }
            GLES30.glDrawElements(GLES30.GL_TRIANGLES, N * N * 6, GLES30.GL_UNSIGNED_SHORT, 0);
        }
        GLES30.glDisable(GLES30.GL_SCISSOR_TEST); for (int i = 0; i < 4; i++) GLES30.glDisableVertexAttribArray(i);
        if (!fotos.isEmpty()) tomarFoto();
    }
    private boolean usbAhi; private long usbVisto;
    /** Mirar qué hay en el USB cuesta: una vez por segundo basta. */
    private boolean hayUsb(long ahora) { if (usbVisto == 0 || ahora - usbVisto > 1000) { usbVisto = ahora; usbAhi = Fuente.usb(c) != null; } return usbAhi; }
    private boolean doble() { Fuente f = fuente; return f != null && f.doble; }
    private int giro() { Fuente f = fuente; return f != null && f.delCelular ? giroPantalla : 0; }
    private static int u(int p, String n) { return GLES30.glGetUniformLocation(p, n); }

    private String firmaHud = ""; private int faltan;
    private void pintarHud() {
        // Se vuelve a dibujar mientras algo se mueve, dos cuadros más al parar y cuando cambia un dato de la barra
        String f = hud.hora + hud.bateria + hud.pendientes + hud.zoom + hud.nexa + hud.camaraViva + hud.transparente + hud.limpio; if (!f.equals(firmaHud)) { firmaHud = f; hudPintado = false; } if (!hudPintado || !hud.quieta()) faltan = 3;
        if (faltan > 0) {
            faltan--; hudPintado = true; Canvas k = null;
            try { k = supHud.lockHardwareCanvas(); k.drawColor(0, PorterDuff.Mode.CLEAR); k.scale(HUD_W / (float) Hud.W, HUD_H / (float) Hud.H); lapiz.en(k); hud.dibuja(lapiz); } catch (RuntimeException e) { Log.w(TAG, "panel: " + e); } finally { if (k != null) supHud.unlockCanvasAndPost(k); }
        }
        if (hayHud) { hayHud = false; stHud.updateTexImage(); stHud.getTransformMatrix(mHud); }
    }
    private void reloj() {
        Calendar q = Calendar.getInstance(); int m = q.get(Calendar.MINUTE); if (m == minuto) return; minuto = m; hudPintado = false;
        int h = q.get(Calendar.HOUR); hud.hora = (h == 0 ? 12 : h) + ":" + (m < 10 ? "0" : "") + m;
        Intent b = c.registerReceiver(null, new IntentFilter(Intent.ACTION_BATTERY_CHANGED)); if (b != null) { int n = b.getIntExtra(BatteryManager.EXTRA_LEVEL, -1), de = b.getIntExtra(BatteryManager.EXTRA_SCALE, 100); hud.bateria = n < 0 ? "" : n * 100 / de + " %"; }
    }
    private void medir(long ns) {
        if (antes > 0) { double d = (ns - antes) * 1e-6; masLento = Math.max(masLento, d); suma += d; cuadros++; }
        if (medidaDesde == 0) medidaDesde = ns; double s = (ns - medidaDesde) * 1e-9;
        if (s >= 5) { medida = String.format(java.util.Locale.ROOT, "vista %.0f/s · cámara %.0f/s · cuadro más lento %.0f ms", cuadros / s, cuadrosCam / s, masLento); Log.i(TAG, "medida: " + medida); medidaDesde = ns; cuadros = cuadrosCam = 0; masLento = suma = 0; }
    }

    /** Lo que ve la cámara izquierda (o la única), sin nada encima. Vive en memoria y se entrega una vez: no se guarda. */
    private void tomarFoto() {
        if (!viva) { Consumer<byte[]> f; while ((f = fotos.poll()) != null) f.accept(null); return; }
        if (fbo == 0) { int[] x = new int[1]; GLES30.glGenTextures(1, x, 0); texFoto = x[0]; GLES30.glBindTexture(GLES30.GL_TEXTURE_2D, texFoto); GLES30.glTexStorage2D(GLES30.GL_TEXTURE_2D, 1, GLES30.GL_RGBA8, FW, FH); GLES30.glGenFramebuffers(1, x, 0); fbo = x[0]; GLES30.glBindFramebuffer(GLES30.GL_FRAMEBUFFER, fbo); GLES30.glFramebufferTexture2D(GLES30.GL_FRAMEBUFFER, GLES30.GL_COLOR_ATTACHMENT0, GLES30.GL_TEXTURE_2D, texFoto, 0); }
        GLES30.glBindFramebuffer(GLES30.GL_FRAMEBUFFER, fbo); GLES30.glViewport(0, 0, FW, FH); GLES30.glUseProgram(progFoto); GLES30.glActiveTexture(GLES30.GL_TEXTURE0); GLES30.glBindTexture(GLES11Ext.GL_TEXTURE_EXTERNAL_OES, texCam);
        GLES30.glUniform1i(u(progFoto, "camara"), 0); GLES30.glUniformMatrix4fv(u(progFoto, "mCam"), 1, false, mCam, 0); GLES30.glUniform2f(u(progFoto, "mitad"), 0, doble() ? .5f : 1); GLES30.glUniform1i(u(progFoto, "giro"), giro()); GLES30.glDrawArrays(GLES30.GL_TRIANGLES, 0, 3);
        ByteBuffer px = ByteBuffer.allocateDirect(FW * FH * 4).order(ByteOrder.nativeOrder()); GLES30.glReadPixels(0, 0, FW, FH, GLES30.GL_RGBA, GLES30.GL_UNSIGNED_BYTE, px); GLES30.glBindFramebuffer(GLES30.GL_FRAMEBUFFER, 0);
        final java.util.ArrayList<Consumer<byte[]>> quien = new java.util.ArrayList<>(); Consumer<byte[]> f; while ((f = fotos.poll()) != null) quien.add(f);
        // El JPEG se hace aparte, para no frenar la vista. leer() pone v = 0 arriba y glReadPixels empieza por esa fila: sale derecha
        new Thread(() -> { byte[] r = null; try { px.position(0); Bitmap b = Bitmap.createBitmap(FW, FH, Bitmap.Config.ARGB_8888); b.copyPixelsFromBuffer(px); ByteArrayOutputStream o = new ByteArrayOutputStream(300000); b.compress(Bitmap.CompressFormat.JPEG, 80, o); b.recycle(); r = o.toByteArray(); } catch (RuntimeException | OutOfMemoryError e) { Log.w(TAG, "foto: " + e); } for (Consumer<byte[]> q : quien) q.accept(r); }, "foto").start();
    }

    @Override public void onResume() { Visor.vista = this; super.onResume(); PuenteService.aNexa("vista", true); }
    @Override public void onPause() { super.onPause(); cerrarCamara(); if (Visor.vista == this) { Visor.vista = null; Visor.vaciar(); PuenteService.aNexa("vista", false); } }
}
