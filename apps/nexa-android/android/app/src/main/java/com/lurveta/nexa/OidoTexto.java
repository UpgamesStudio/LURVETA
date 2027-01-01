package com.lurveta.nexa;

import android.content.Context;
import android.os.BatteryManager;
import android.os.SystemClock;

import java.nio.charset.StandardCharsets;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * 0.7.2 (el dueño dijo que sí el 28 dic): la segunda revisión de «nexa». Cuando el detector apenas sospecha
 * el nombre, Whisper (whisper.cpp, MIT) escucha dentro del teléfono el trozo corto alrededor y solo despierta si el texto
 * trae uno de los nombres una sola vez (dos nombres, o el mismo repetido, es letra de canción o el eco del aviso).
 * Medido el 26 dic con 14,5 h de música, tele y charla: de 33,8 despertares falsos por hora a 1 en las 14,5 h.
 *
 * Lo que oye no sale del teléfono, no se guarda y no va al registro: solo se anota si despertó y cuánto tardó, para medir
 * la espera y la batería en el teléfono de verdad.
 */
final class OidoTexto {
    private static final String TAG = "ManosNexa", MODELO = "oido-texto/ggml-base-q4_0.bin";
    /** Desde dónde el detector «sospecha» (lo mismo que se midió: detector ≥ 0,3 y verificador ≥ 0,1). */
    static float SOSPECHA = 0.3f, SOSPECHA_V = 0.1f;
    /** El trozo que se escucha: tanto antes del final del nombre y tanto después (segundos). */
    static float ANTES = 1.4f, DESPUES = 0.6f;
    /** Hilos, tope de piezas de texto y cuánto audio mira Whisper (lo pone el procesador: NombreOido.contexto). */
    // Medido el 1 de enero de 2027 con 14,5 horas de música, tele, charla y ruidos de una casa, y 1170 llamadas con 9 voces, en silencio y
    // con ruido: el detector solo (0.7.1) se despierta 18 veces sin que la llamen y oye 818 llamadas; con esta revisión, 4 veces y 887
    // (con 256 de contexto, 7 veces y 853). En un ARM de servidor con dos hilos tarda 0,20 s, y 0,46 s sin las instrucciones nuevas; un celular sencillo,
    // tres o cuatro veces más. Tal como venía (modelo q5_1 y los 30 s completos) eran 3,4 s: en un celular sencillo no alcanzaba a contestar.
    static int HILOS = 2, TOPE = 8, CONTEXTO = 384;
    /**
     * Si a los ESPERA ms el texto no llegó: despierta solo si el detector, con su regla exigente de siempre, ya confirmó el
     * nombre; si no, sigue esperando el texto hasta ESPERA_MAX y, si tampoco llega, se olvida en silencio.
     */
    static long ESPERA = 2000, ESPERA_MAX = 3000;
    private static final int HZ = 16000;

    private static volatile boolean cargada, malo;
    private static long ctx;

    static native long abrir(int fd, long en, long largo);
    static native void cerrar(long ctx);
    static native byte[] texto(long ctx, float[] audio, int hilos, int tope, int contexto);

    /** ¿Este teléfono puede con la segunda revisión? Con un procesador de 64 bits y memoria suficiente; en los demás sigue el detector solo. */
    static boolean hay(Context c) {
        if (!BuildConfig.OIDO_TEXTO || malo) return false;
        if (puede == null) {
            String b = biblioteca(); boolean si = b != null;
            try { android.app.ActivityManager.MemoryInfo m = new android.app.ActivityManager.MemoryInfo(); ((android.app.ActivityManager) c.getSystemService(Context.ACTIVITY_SERVICE)).getMemoryInfo(m); si &= m.totalMem > 2_700_000_000L; } catch (Exception ignorada) { /* sin el dato: se intenta */ }
            puede = si; DiarioOido.anotar(c, si ? "oído por texto: este celular puede (" + b + ")" : "oído por texto: este celular no puede; sigo con el detector solo");
        }
        return puede;
    }
    private static volatile Boolean puede;

    /** La biblioteca que le sirve a este procesador: la rápida usa instrucciones que los ARM traen desde 2018; sin ellas, la de siempre. null: ninguna. */
    static String biblioteca() {
        if (!android.os.Process.is64Bit()) return null;
        String abi = android.os.Build.SUPPORTED_ABIS.length == 0 ? "" : android.os.Build.SUPPORTED_ABIS[0];
        try (java.io.BufferedReader b = new java.io.BufferedReader(new java.io.FileReader("/proc/cpuinfo"))) {
            // El celular mezcla núcleos grandes y pequeños: solo cuenta lo que tienen todos
            java.util.Set<String> todos = null; String l;
            while ((l = b.readLine()) != null) {
                if (!l.startsWith("Features") && !l.startsWith("flags")) continue;
                java.util.Set<String> e = new java.util.HashSet<>(java.util.Arrays.asList(l.substring(l.indexOf(':') + 1).trim().split("\\s+")));
                if (todos == null) todos = e; else todos.retainAll(e);
            }
            return NombreOido.elige(abi, todos == null ? new java.util.HashSet<>() : todos);
        } catch (Exception e) { return NombreOido.elige(abi, new java.util.HashSet<>()); }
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
    // Uno solo para toda la app: el oído se crea otra vez cada vez que Android reabre el servicio, y Whisper no puede correr dos veces a la vez
    private static final ExecutorService hilo = Executors.newSingleThreadExecutor(r -> { Thread t = new Thread(r, "nexa-oido-texto"); t.setDaemon(true); return t; });
    private volatile boolean ocupado;
    private volatile boolean despierta;
    private long sospechaEn = -1, descansoHasta;
    private int firmes; private float tope;                // qué tan firme estuvo el detector desde que sospechó (NombreOido.suena)
    private volatile long mirandoDesde;                    // cuándo empezó Whisper con el trozo actual (0: no mira)
    private boolean fuerte;                                // el detector solo ya confirmó con su regla exigente mientras tanto
    private volatile boolean yaDesperto;                   // despertó por la regla de los 2 s: el texto que llegue se ignora
    // Para medir: cuántas veces miró, cuántas despertó, cuánto tardó y cuánto procesador usó (nunca el texto)
    private int vistas, despertares; private long sumaMs, sumaCpu, desde = SystemClock.elapsedRealtime(); private final long[] ultimos = new long[200];
    private int bateriaAlEmpezar = -1;

    OidoTexto(Context c) { this.c = c.getApplicationContext(); hilo.execute(this::cargar); }   // Whisper se carga al empezar, no en la primera llamada

    /** Seguidas que tardaron más que ESPERA: este celular va lento para esto, y esperarlo solo demoraría a la persona. */
    private static volatile int lentas; private static volatile long lentoHasta;
    static final int MUY_LENTO = 4;
    /** ¿Ahora mismo revisa? No, si el celular va lento (se vuelve a intentar en media hora) o si Whisper no abrió. */
    boolean sirve() { return ctx != 0 && SystemClock.elapsedRealtime() >= lentoHasta; }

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
            firmes = 0; tope = 0; firme(pd, pv);
            return false;
        }
        firme(pd, pv);
        if (ahora - sospechaEn < (long) (DESPUES * HZ)) return false;
        // Si el detector apenas dudó, no es su nombre: ni se pone a Whisper a trabajar, y así gasta menos batería
        if (!NombreOido.suena(firmes, tope)) { descansoHasta = sospechaEn + 2 * HZ; sospechaEn = -1; fuerte = false; return false; }
        final float[] w = trozo((int) ((ANTES + DESPUES) * HZ));
        sospechaEn = -1; descansoHasta = ahora + 2 * HZ; ocupado = true; yaDesperto = false;
        final long t0 = SystemClock.elapsedRealtime(); mirandoDesde = t0;
        hilo.execute(() -> mirar(w, t0));
        return false;
    }

    private void firme(float pd, float pv) { if (pd >= NombreOido.FIRME && pv >= NombreOido.FIRME_V) firmes++; tope = Math.max(tope, pd); }

    private float[] trozo(int m) {
        float[] w = new float[m];
        for (int i = 0; i < m; i++) { int j = Math.floorMod(fin - m + i, anillo.length); w[i] = anillo[j] / 32768f; }
        return w;
    }

    private void mirar(float[] w, long t0) {
        try {
            if (!cargar()) return;
            long cpu0 = android.os.Debug.threadCpuTimeNanos();
            byte[] dijo = texto(ctx, w, HILOS, TOPE, CONTEXTO);
            String t = dijo == null ? null : new String(dijo, StandardCharsets.UTF_8);
            long ms = SystemClock.elapsedRealtime() - t0, cpu = (android.os.Debug.threadCpuTimeNanos() - cpu0) / 1000000;
            boolean si = t != null && ms <= ESPERA_MAX && NombreOido.llama(t);
            java.util.Arrays.fill(w, 0f);          // el audio se borra al terminar
            anotar(si, ms, cpu);
            if (ms <= ESPERA) lentas = 0;
            else if (++lentas >= MUY_LENTO) { lentas = 0; lentoHasta = SystemClock.elapsedRealtime() + 30 * 60000L; DiarioOido.anotar(c, "oído por texto: el celular va lento; media hora con el detector solo"); }
            if (si && !yaDesperto) despierta = true;
        } catch (Throwable e) {
            Registro.w(TAG, "oído por texto: tropezó (" + e.getClass().getSimpleName() + ")");
        } finally { ocupado = false; mirandoDesde = 0; fuerte = false; }
    }

    private synchronized boolean cargar() {
        if (cargada) return ctx != 0;
        cargada = true;
        try {
            String b = biblioteca(); if (b == null) throw new IllegalStateException("sin biblioteca");
            System.loadLibrary(b); CONTEXTO = NombreOido.contexto(b);
            long t0 = SystemClock.elapsedRealtime();
            // Directo de dentro de la APK, sin copiarlo: el archivo va sin comprimir
            try (android.content.res.AssetFileDescriptor d = c.getAssets().openFd(MODELO)) { ctx = abrir(d.getParcelFileDescriptor().getFd(), d.getStartOffset(), d.getLength()); }
            if (ctx == 0) throw new IllegalStateException("el modelo no abrió");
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
}
