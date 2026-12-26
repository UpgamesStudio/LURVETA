package com.lurveta.nexa;

import android.content.Context;
import android.os.BatteryManager;
import android.os.SystemClock;

import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * 0.7, rama de medición (no se une sin el sí de la persona): el segundo paso de «nexa». Cuando el detector apenas sospecha
 * el nombre, Whisper (whisper.cpp, MIT) escucha dentro del teléfono el trozo corto alrededor y solo despierta si el texto
 * trae uno de los nombres una sola vez (dos nombres, o el mismo repetido, es letra de canción o el eco del aviso).
 * Medido el 26 dic con 14,5 h de música, tele y charla: de 33,8 despertares falsos por hora a 1 en las 14,5 h.
 *
 * Lo que oye no sale del teléfono, no se guarda y no va al registro: solo se anota si despertó y cuánto tardó, para medir
 * la espera y la batería en el teléfono de verdad.
 */
final class OidoTexto {
    private static final String TAG = "ManosNexa", MODELO = "oido-texto/ggml-base-q5_1.bin";
    /** Desde dónde el detector «sospecha» (lo mismo que se midió: detector ≥ 0,3 y verificador ≥ 0,1). */
    static float SOSPECHA = 0.3f, SOSPECHA_V = 0.1f;
    /** El trozo que se escucha: tanto antes del final del nombre y tanto después (segundos). */
    static float ANTES = 1.4f, DESPUES = 0.4f;
    /** Hilos, tope de piezas de texto y contexto de audio de Whisper (0 = los 30 s de siempre). */
    // Medición de espera del 26 dic (máquina de 4 núcleos): base con este trozo y tope de 8 piezas tarda 0,86 s de media y 1,73 s
    // el 10 % más lento (antes, con 3 s y sin tope, 2,05 y 6,29), y oye más llamadas (91 de 108 contra 86). Con 2 hilos, casi igual.
    static int HILOS = 2, TOPE = 8, CONTEXTO = 0;
    /**
     * Si a los ESPERA ms el texto no llegó: despierta solo si el detector, con su regla exigente de siempre, ya confirmó el
     * nombre; si no, sigue esperando el texto hasta ESPERA_MAX y, si tampoco llega, se olvida en silencio.
     */
    static long ESPERA = 2000, ESPERA_MAX = 3000;
    private static final int HZ = 16000;

    private static volatile boolean cargada, malo;
    private static long ctx;

    static native long abrir(String ruta);
    static native void cerrar(long ctx);
    static native String texto(long ctx, float[] audio, int hilos, int tope, int contexto);

    /** ¿Esta APK trae el segundo paso? Solo en teléfonos de 64 bits (ARM): en los demás sigue el detector de siempre. */
    static boolean hay() {
        return BuildConfig.OIDO_TEXTO && !malo && android.os.Build.SUPPORTED_64_BIT_ABIS.length > 0
                && java.util.Arrays.asList(android.os.Build.SUPPORTED_64_BIT_ABIS).contains("arm64-v8a");
    }

    /** Batería baja: por debajo de esto (y sin cargar), o con el ahorro de batería puesto, Whisper descansa. */
    static int BATERIA_BAJA = 15;
    private long ahorroVisto; private boolean enAhorro;
    /** ¿Ahorro de batería o batería baja sin cargar? Entonces despierta el detector solo, con su regla exigente (se mira cada minuto). */
    boolean ahorro() {
        long t = SystemClock.elapsedRealtime();
        if (t - ahorroVisto < 60000) return enAhorro;
        ahorroVisto = t;
        boolean a = false;
        try {
            android.os.PowerManager pm = (android.os.PowerManager) c.getSystemService(Context.POWER_SERVICE);
            BatteryManager b = (BatteryManager) c.getSystemService(Context.BATTERY_SERVICE);
            a = pm != null && pm.isPowerSaveMode() || b != null && !b.isCharging() && b.getIntProperty(BatteryManager.BATTERY_PROPERTY_CAPACITY) <= BATERIA_BAJA;
        } catch (Exception ignorada) { /* sin datos: sigue como estaba */ }
        if (a != enAhorro) DiarioOido.anotar(c, a ? "oído por texto: descansa (ahorro o batería baja), despierta el detector solo" : "oído por texto: vuelve");
        return enAhorro = a;
    }

    private final Context c;
    private final short[] anillo = new short[HZ * 4];      // los últimos 4 s del micrófono, solo en memoria
    private int fin;                                       // por dónde va escribiendo
    private long escritas;
    private final ExecutorService hilo = Executors.newSingleThreadExecutor(r -> new Thread(r, "nexa-oido-texto"));
    private volatile boolean ocupado;
    private volatile boolean despierta;
    private long sospechaEn = -1, descansoHasta;
    private volatile long mirandoDesde;                    // cuándo empezó Whisper con el trozo actual (0: no mira)
    private boolean fuerte;                                // el detector solo ya confirmó con su regla exigente mientras tanto
    private volatile boolean yaDesperto;                   // despertó por la regla de los 2 s: el texto que llegue se ignora
    // Para medir: cuántas veces miró, cuántas despertó, cuánto tardó y cuánto procesador usó (nunca el texto)
    private int vistas, despertares; private long sumaMs, sumaCpu, desde = SystemClock.elapsedRealtime(); private final long[] ultimos = new long[200];
    private int bateriaAlEmpezar = -1;

    OidoTexto(Context c) { this.c = c.getApplicationContext(); hilo.execute(this::cargar); }   // Whisper se carga al empezar, no en la primera llamada

    /** Cada trozo de 80 ms que llega del micrófono, con los puntajes del detector y si su regla exigente confirmó. true: despertar ya. */
    boolean paso(short[] b, int n, float pd, float pv, boolean exigente) {
        for (int i = 0; i < n; i++) { anillo[fin] = b[i]; fin = (fin + 1) % anillo.length; }
        escritas += n;
        if (despierta) { despierta = false; return true; }
        if (exigente && (sospechaEn >= 0 || ocupado)) fuerte = true;
        if (ocupado && fuerte && !yaDesperto && mirandoDesde > 0 && SystemClock.elapsedRealtime() - mirandoDesde >= ESPERA) {
            yaDesperto = true; fuerte = false;
            Registro.i(TAG, "oído por texto: a los " + ESPERA + " ms sin texto, el detector ya lo había confirmado: despierto");
            return true;
        }
        long ahora = escritas;
        if (sospechaEn < 0) {
            if (ocupado || ahora < descansoHasta || pd < SOSPECHA || pv < SOSPECHA_V) return false;
            sospechaEn = ahora;      // el nombre termina más o menos aquí: se espera DESPUES y se escucha el trozo
            return false;
        }
        if (ahora - sospechaEn < (long) (DESPUES * HZ)) return false;
        final float[] w = trozo((int) ((ANTES + DESPUES) * HZ));
        sospechaEn = -1; descansoHasta = ahora + 2 * HZ; ocupado = true; yaDesperto = false;
        final long t0 = SystemClock.elapsedRealtime(); mirandoDesde = t0;
        hilo.execute(() -> mirar(w, t0));
        return false;
    }

    private float[] trozo(int m) {
        float[] w = new float[m];
        for (int i = 0; i < m; i++) { int j = Math.floorMod(fin - m + i, anillo.length); w[i] = anillo[j] / 32768f; }
        return w;
    }

    private void mirar(float[] w, long t0) {
        try {
            if (!cargar()) return;
            long cpu0 = android.os.Debug.threadCpuTimeNanos();
            String t = texto(ctx, w, HILOS, TOPE, CONTEXTO);
            long ms = SystemClock.elapsedRealtime() - t0, cpu = (android.os.Debug.threadCpuTimeNanos() - cpu0) / 1000000;
            boolean si = t != null && ms <= ESPERA_MAX && llama(t);
            java.util.Arrays.fill(w, 0f);          // el audio se borra al terminar
            anotar(si, ms, cpu);
            if (si && !yaDesperto) despierta = true;
        } catch (Throwable e) {
            Registro.w(TAG, "oído por texto: tropezó (" + e.getClass().getSimpleName() + ")");
        } finally { ocupado = false; mirandoDesde = 0; fuerte = false; }
    }

    private synchronized boolean cargar() {
        if (cargada) return ctx != 0;
        cargada = true;
        try {
            System.loadLibrary("oido_texto");
            File f = new File(c.getFilesDir(), "ggml-base-q5_1.bin");
            if (!f.exists() || f.length() < 1000000) {
                File tmp = new File(c.getFilesDir(), "ggml-base-q5_1.bin.tmp");
                try (InputStream in = c.getAssets().open(MODELO); OutputStream o = new FileOutputStream(tmp)) {
                    byte[] b = new byte[1 << 16]; int k;
                    while ((k = in.read(b)) > 0) o.write(b, 0, k);
                }
                if (!tmp.renameTo(f)) throw new java.io.IOException("no se pudo dejar el modelo");
            }
            long t0 = SystemClock.elapsedRealtime();
            ctx = abrir(f.getAbsolutePath());
            Registro.i(TAG, "oído por texto: Whisper listo en " + (SystemClock.elapsedRealtime() - t0) + " ms");
            DiarioOido.anotar(c, "oído por texto: Whisper listo");
        } catch (Throwable e) {
            malo = true; ctx = 0;
            Registro.w(TAG, "oído por texto: no abrió (" + e.getClass().getSimpleName() + ")");
            DiarioOido.anotar(c, "oído por texto: no abrió, sigo con el detector solo");
        }
        return ctx != 0;
    }

    private void anotar(boolean si, long ms, long cpu) {
        vistas++; if (si) despertares++; sumaMs += ms; sumaCpu += cpu; ultimos[(vistas - 1) % ultimos.length] = ms;
        Registro.i(TAG, "oído por texto: " + (si ? "era su nombre" : "no era") + " · " + ms + " ms (procesador " + cpu + " ms)");
        int bat = bateria();
        if (bateriaAlEmpezar < 0) bateriaAlEmpezar = bat;
        long horas = SystemClock.elapsedRealtime() - desde;
        if (horas >= 3600000L || vistas % 50 == 0) {
            int k = Math.min(vistas, ultimos.length); long[] v = java.util.Arrays.copyOf(ultimos, k); java.util.Arrays.sort(v);
            DiarioOido.anotar(c, String.format(java.util.Locale.ROOT,
                    "oído por texto: %d vistas en %.1f h, %d despertó · espera media %d ms, el 10%% más lento %d ms · procesador %d s · batería %d%% → %d%%",
                    vistas, horas / 3600000.0, despertares, sumaMs / vistas, v[(int) (0.9 * (k - 1))], sumaCpu / 1000, bateriaAlEmpezar, bat));
            if (horas >= 3600000L) { vistas = 0; despertares = 0; sumaMs = 0; sumaCpu = 0; desde = SystemClock.elapsedRealtime(); bateriaAlEmpezar = bat; }
        }
    }

    private int bateria() {
        try { BatteryManager b = (BatteryManager) c.getSystemService(Context.BATTERY_SERVICE); return b == null ? -1 : b.getIntProperty(BatteryManager.BATTERY_PROPERTY_CAPACITY); }
        catch (Exception e) { return -1; }
    }

    void reiniciar() { sospechaEn = -1; despierta = false; fuerte = false; descansoHasta = escritas + 2 * HZ; }

    // ── La regla del texto, la misma que se midió (opción 1: el nombre en cualquier parte, una sola vez) ──
    static boolean llama(String texto) {
        int n = 0;
        for (String w : Codigos.llano(texto).split(" ")) if (!w.isEmpty() && esNombre(w)) n++;
        return n == 1;
    }

    static boolean esNombre(String w) {
        if (w.contains("nexa") || w.contains("lexa") || w.contains("nexs") || w.contains("itza")) return true;
        for (String b : new String[] { "nexa", "alexa", "nitza" }) if (lev(w, b) <= 1) return true;
        return false;
    }

    static int lev(String a, String b) {
        int[] r = new int[b.length() + 1];
        for (int j = 0; j <= b.length(); j++) r[j] = j;
        for (int i = 1; i <= a.length(); i++) {
            int prev = r[0]; r[0] = i;
            for (int j = 1; j <= b.length(); j++) {
                int t = r[j];
                r[j] = Math.min(Math.min(r[j] + 1, r[j - 1] + 1), prev + (a.charAt(i - 1) == b.charAt(j - 1) ? 0 : 1));
                prev = t;
            }
        }
        return r[b.length()];
    }
}
