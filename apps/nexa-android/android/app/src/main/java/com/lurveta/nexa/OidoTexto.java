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
 * Las medidas están abajo, en CONTEXTO.
 *
 * Lo que oye no sale del teléfono, no se guarda y no va al registro: solo se anota si despertó y cuánto tardó, para medir
 * la espera y la batería en el teléfono de verdad.
 */
final class OidoTexto {
    private static final String TAG = "ManosNexa", MODELO = "oido-texto/ggml-base-q4_0.bin";
    /** Desde dónde el detector «sospecha» (lo mismo que se midió: detector ≥ 0,3 y verificador ≥ 0,1). */
    static float SOSPECHA = 0.3f, SOSPECHA_V = 0.1f;
    /** El trozo que se escucha: tanto antes del final del nombre y tanto después (segundos), en la primera mirada y en la segunda. */
    static float ANTES = 1.4f, PRIMERA = 0.4f, SEGUNDA = 0.8f;
    /** Hilos, tope de piezas de texto y cuánto audio mira Whisper (lo pone el procesador: NombreOido.contexto). */
    // Medido el 1 de enero de 2027 con 14,5 horas de música, tele, charla y ruidos de una casa; 1404 llamadas con 9 voces, en silencio y con
    // ruido; y 720 frases con palabras parecidas («el examen», «la conexión»). El detector solo (0.7.1): 18 despertares en la casa, 47 con
    // las parecidas, y oye 1045 llamadas. Así: 0 en la casa, 9 con las parecidas, y oye 1138. En un cuarto en calma
    // no hace falta que el texto diga su nombre: basta con que no diga otra palabra. Con 256 de contexto oye un poco menos.
    // En un ARM de servidor con dos hilos tarda 0,20 s, y 0,46 s sin las instrucciones nuevas; un celular sencillo, tres o cuatro veces más.
    // Tal como venía (modelo q5_1 y los 30 s completos) eran 3,4 s: en un celular sencillo no alcanzaba a contestar.
    static int HILOS = 2, TOPE = 8, CONTEXTO = 384;
    /**
     * Si a los ESPERA ms el texto no llegó: despierta solo si el detector, con su regla exigente de siempre, ya confirmó el
     * nombre; si no, sigue esperando el texto hasta ESPERA_MAX y, si tampoco llega, se olvida en silencio.
     */
    static long ESPERA = 2000, ESPERA_MAX = 3000, ESPERA_CLARA = 900;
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
    private boolean ocupado() { return faltan.get() > 0; }
    private volatile boolean despierta;
    private long sospechaEn = -1, descansoHasta;
    private final NombreOido.Firmeza firme = new NombreOido.Firmeza();   // qué tan firme estuvo el detector desde que sospechó
    private boolean primera, hubo;                         // ya pasó la hora de la primera mirada, y si de verdad se hizo
    private final java.util.concurrent.atomic.AtomicInteger faltan = new java.util.concurrent.atomic.AtomicInteger();   // miradas sin terminar
    private volatile boolean vetado;                       // Whisper oyó otra palabra («un examen»): lo clarísimo del detector ya no basta
    private volatile boolean clarisima; private volatile long clarisimaDesde;      // el detector la oyó clarísima: despierta, salvo que el texto diga otra palabra
    private volatile boolean visto;                        // Whisper ya dijo algo de esta sospecha: el detector solo ya no decide
    private volatile long tardo;                           // lo que tardó la última mirada
    private volatile long mirandoDesde;                    // cuándo se le pidió a Whisper la primera mirada de esta sospecha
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

    // ── SOLO DIAGNÓSTICO, esta rama no se une ni se reparte: y solo en el Android de mentira (ranchu), con voces sintéticas ──
    private static final boolean DIAG = "ranchu".equals(android.os.Build.HARDWARE);
    private final StringBuilder puntos = new StringBuilder(); private int cual;
    private synchronized void diag(String l, float[] w) {
        if (!DIAG) return;
        try (java.io.FileOutputStream o = new java.io.FileOutputStream(new java.io.File(c.getFilesDir(), "diag.txt"), true)) { o.write((System.currentTimeMillis() % 100000000 + " " + l + "\n").getBytes(StandardCharsets.UTF_8)); } catch (Exception e) { /* nada */ }
        if (w != null) try (java.io.FileOutputStream o = new java.io.FileOutputStream(new java.io.File(c.getFilesDir(), "w" + cual + "_" + w.length + ".s16"))) { java.nio.ByteBuffer b = java.nio.ByteBuffer.allocate(w.length * 2).order(java.nio.ByteOrder.LITTLE_ENDIAN); for (float x : w) b.putShort((short) (x * 32767)); o.write(b.array()); } catch (Exception e) { /* nada */ }
    }

    /** Cada trozo de 80 ms que llega del micrófono, con los puntajes del detector, si el cuarto estaba en calma antes y si la regla exigente del detector confirmó. true: despertar ya. */
    boolean paso(short[] b, int n, float pd, float pv, boolean calma, boolean calmaAntes, boolean callo, boolean exigente) {
        for (int i = 0; i < n; i++) { anillo[fin] = b[i]; fin = (fin + 1) % anillo.length; }
        escritas += n;
        if (despierta) { despierta = false; return true; }
        if (exigente && (sospechaEn >= 0 || ocupado())) fuerte = true;
        if (fuerte && !visto && !yaDesperto && ocupado() && SystemClock.elapsedRealtime() - mirandoDesde >= ESPERA) {
            yaDesperto = true; fuerte = false; sospechaEn = -1;
            Registro.i(TAG, "oído por texto: a los " + ESPERA + " ms sin texto, el detector ya lo había confirmado: despierto");
            return true;
        }
        // Clarísima: despierta si el texto no dice otra palabra, y si el texto se demora no se hace esperar más a la persona
        if (clarisima && !yaDesperto && (visto ? !vetado : SystemClock.elapsedRealtime() - clarisimaDesde >= ESPERA_CLARA)) {
            yaDesperto = true; fuerte = false; sospechaEn = -1;
            Registro.i(TAG, "oído por texto: clarísimo, " + (visto ? "y el texto no dice otra cosa" : "y a los " + ESPERA_CLARA + " ms sin texto") + ": despierto");
            return true;
        }
        long ahora = escritas;
        if (sospechaEn < 0) {
            if (ocupado() || ahora < descansoHasta || pd < SOSPECHA || pv < SOSPECHA_V) return false;
            sospechaEn = ahora;      // el nombre termina más o menos aquí: se espera un poco y se escucha el trozo
            descansoHasta = ahora + 2 * HZ; primera = false; hubo = false; yaDesperto = false; visto = false; fuerte = exigente; vetado = false; clarisima = false;
            firme.reiniciar(calma, calmaAntes); firme.paso(pd, pv);
            cual++; puntos.setLength(0); puntos.append(calma ? "calma " : calmaAntes ? "calmaantes " : "ruido ").append(String.format(java.util.Locale.ROOT, "%.2f/%.2f ", pd, pv));
            return false;
        }
        firme.paso(pd, pv); puntos.append(String.format(java.util.Locale.ROOT, "%.2f/%.2f ", pd, pv));
        if (firme.sola() && !clarisima && !yaDesperto) { clarisimaDesde = SystemClock.elapsedRealtime(); clarisima = true; puntos.append("SOLA "); }
        if (!primera && ahora - sospechaEn >= (long) (PRIMERA * HZ)) { primera = true; hubo = mirar(1, false); }
        if (ahora - sospechaEn < (long) (SEGUNDA * HZ)) return false;
        // Si la primera tardó mucho, este celular no alcanza a hacer dos sin demorar a la persona
        if (!hubo || tardo <= 1500) mirar(2, callo);
        sospechaEn = -1; diag("sospecha " + cual + " " + puntos + (fuerte ? "fuerte " : "") + (callo ? "callo" : "sigue"), null);
        if (!ocupado()) fuerte = false;
        return false;
    }

    /** Pone a Whisper a escuchar el trozo, si el detector estuvo firme. Van en fila: la segunda espera a que acabe la primera. */
    private boolean mirar(final int mirada, boolean callo) {
        // Callado el cuarto antes y callada la persona después, y el detector solo ya la habría despertado: un «nexa» dicho rápido
        final boolean corta = mirada == 2 && callo && firme.calma() && (fuerte || firme.dos());
        if (yaDesperto || !firme.vale(mirada) && !corta) return false;      // en ese caso el texto solo cuenta si es breve
        final float[] w = trozo((int) ((ANTES + (mirada == 1 ? PRIMERA : SEGUNDA)) * HZ));
        final boolean vale = firme.vale(mirada), clara = firme.clara(mirada), segura = mirada == 2 && firme.segura(); final long t0 = SystemClock.elapsedRealtime();
        if (faltan.getAndIncrement() == 0) mirandoDesde = t0;
        hilo.execute(() -> escuchar(w, t0, mirada, vale, clara, corta, segura));
        return true;
    }

    private float[] trozo(int m) {
        float[] w = new float[m];
        for (int i = 0; i < m; i++) { int j = Math.floorMod(fin - m + i, anillo.length); w[i] = anillo[j] / 32768f; }
        return w;
    }

    private void escuchar(float[] w, long t0, int mirada, boolean vale, boolean clara, boolean corta, boolean segura) {
        try {
            if (yaDesperto || !cargar()) return;
            long ini = SystemClock.elapsedRealtime(), cpu0 = android.os.Debug.threadCpuTimeNanos();
            byte[] dijo = texto(ctx, w, HILOS, TOPE, CONTEXTO);
            String t = dijo == null ? null : new String(dijo, StandardCharsets.UTF_8);
            long fin = SystemClock.elapsedRealtime(), ms = fin - ini, cpu = (android.os.Debug.threadCpuTimeNanos() - cpu0) / 1000000;
            tardo = ms; diag("texto " + cual + " mirada " + mirada + " " + ms + " ms vale=" + vale + " clara=" + clara + " corta=" + corta + " segura=" + segura + " «" + t + "»", null);
            boolean si = t != null && (vale && NombreOido.despierta(t, clara) || segura && NombreOido.breve(t, 3)
                || corta && NombreOido.breve(t, 2));
            if (t != null && NombreOido.otra(t)) vetado = true;
            else if (t != null && clarisima && !vetado) si = true;
            si &= fin - t0 <= ESPERA_MAX;
            anotar(si, ms, cpu);
            if (ms <= ESPERA) lentas = 0;
            else if (++lentas >= MUY_LENTO) { lentas = 0; lentoHasta = SystemClock.elapsedRealtime() + 30 * 60000L; DiarioOido.anotar(c, "oído por texto: el celular va lento; media hora con el detector solo"); }
            visto = true;
            synchronized (faltan) { if (si && !yaDesperto) { yaDesperto = true; despierta = true; } }      // el micrófono lo ve en el trozo siguiente
        } catch (Throwable e) {
            Registro.w(TAG, "oído por texto: tropezó (" + e.getClass().getSimpleName() + ")");
        } finally {
            java.util.Arrays.fill(w, 0f);          // el audio se borra al terminar
            faltan.decrementAndGet();
        }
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

    /** Ya despertó: lo que falte por mirar de ese mismo «nexa» no cuenta. */
    void reiniciar() { olvidar(); descansoHasta = escritas + 2 * HZ; }
    /** Se acaba de abrir el micrófono: lo que se oyó antes de soltarlo ya no la despierta. */
    void olvidar() { sospechaEn = -1; fuerte = false; clarisima = false; synchronized (faltan) { yaDesperto = true; despierta = false; } java.util.Arrays.fill(anillo, (short) 0); }
}
