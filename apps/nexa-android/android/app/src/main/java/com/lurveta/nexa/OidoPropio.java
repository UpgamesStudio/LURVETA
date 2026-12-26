package com.lurveta.nexa;

import android.Manifest;
import android.content.Context;
import android.content.pm.PackageManager;
import android.media.AudioFormat;
import android.media.AudioManager;
import android.media.AudioRecord;
import android.media.MediaRecorder;
import android.os.Build;
import android.os.SystemClock;

/**
 * 0.6.1: el oído propio de Nexa. Lee el micrófono desde el servicio de accesibilidad, que Android deja oír aunque Nexa
 * esté detrás (el dictado de Google graba en el proceso de Google, y con Nexa en segundo plano Android le entregaba
 * silencio: así «nexa» nunca la despertaba en el teléfono de verdad). Un detector propio, que solo conoce «nexa», mira cada
 * 80 ms si la llamaron; al oírla suelta el micrófono y pasa al dictado de siempre.
 *
 * Nada de lo que oye sale del teléfono, se guarda ni va a los registros: solo se mira si dijo su nombre.
 *
 * Un solo oído a la vez: con Nexa hablando o dictando (la pausa de siempre), en una llamada o con otra app grabando, suelta
 * el micrófono y lo retoma después. Mientras no haya detector en la APK, solo corre en modo de prueba.
 */
final class OidoPropio implements Runnable {
    private static final String TAG = "ManosNexa";
    /** El detector de «nexa»: da, por cada trozo de 80 ms, qué tan seguro está de que la llamaron (0 a 1). */
    interface Detector extends AutoCloseable {
        float oir(short[] trozo, int n);
        /**
         * 0.6.10: olvida lo que oyó antes. Sin esto, tras despertarla, al volver a abrir el micrófono el detector seguía con
         * el mismo «nexa» en su memoria del último segundo y se despertaba sola, una y otra vez, sin que nadie hablara.
         */
        default void reiniciar() { }
        @Override void close();
    }
    /** El detector que viene en la APK (DetectorNexa); null si la APK no lo trae. */
    static Detector detector(Context c) {
        try { return DetectorNexa.abrir(c); } catch (Exception e) { throw new IllegalStateException(e); }
    }
    /** Desde qué seguridad despierta (tercera vuelta de la medición). */
    static float UMBRAL = 0.85f;
    private static final int HZ = 16000, TROZO = 1280;

    static volatile OidoPropio activo;
    private static volatile boolean detectorMalo;
    private static volatile boolean detectorBueno;
    /** Solo para las pruebas: el emulador no tiene micrófono; lo que «oye» llega por adb. */
    static volatile boolean prueba;

    private final ManosNexa m;
    private volatile boolean parado;
    private Thread hilo;
    private volatile long latido;
    private volatile boolean sordo;            // lleva un rato leyendo solo ceros: Android no le está dando sonido
    private volatile String porQue = "";
    private volatile int nivel;                // el último nivel medio leído (0 a 32767), para el registro y el aviso

    /** Rama de medición: el segundo paso por texto (null si la APK no lo trae o la persona lo apagó). */
    private final OidoTexto texto;

    OidoPropio(ManosNexa m) {
        this.m = m;
        texto = OidoTexto.hay() && !m.getSharedPreferences("nexa", Context.MODE_PRIVATE).getBoolean("oido_texto_apagado", false) ? new OidoTexto(m) : null;
    }

    /** ¿Hay oído propio en esta APK? (un detector que pasó la medición) En las pruebas corre sin detector. */
    static boolean hay(Context c) {
        if (prueba) return true;
        if (detectorMalo) return false;
        if (detectorBueno) return true;           // ya se abrió una vez: no se vuelven a cargar los modelos en cada vistazo
        Detector d = null;
        try { d = detector(c); detectorBueno = d != null; return detectorBueno; }
        catch (Throwable e) { detectorMalo = true; DiarioOido.anotar(c, "el detector propio no abrió: " + e.getClass().getSimpleName()); return false; }
        finally { if (d != null) d.close(); }
    }

    /** Un emulador no tiene micrófono de verdad: ahí el oído propio solo corre en modo de prueba. */
    static boolean emulador() {
        String h = String.valueOf(Build.HARDWARE), f = String.valueOf(Build.FINGERPRINT);
        return h.contains("ranchu") || h.contains("goldfish") || f.startsWith("generic") || f.contains("emulator") || f.contains("sdk_gphone");
    }

    boolean vivo() { return !parado && hilo != null && hilo.isAlive() && SystemClock.uptimeMillis() - latido < 20000; }
    boolean sordo() { return prueba ? pruebaSordo : sordo; }
    String porQue() { return prueba && pruebaSordo ? "prueba: solo llegan ceros" : porQue; }
    /** Solo para las pruebas: hace como si Android le diera puro silencio, para oír el aviso real. */
    static volatile boolean pruebaSordo;
    /** Solo para las pruebas: en el emulador, usar su micrófono de verdad (normalmente ahí solo corre en modo de prueba). */
    static volatile boolean pruebaMicReal;
    /** Cuántas veces abrió el micrófono (para las pruebas: debe abrirlo y quedarse, no abrir y soltar sin parar). */
    static volatile int aperturas;
    private volatile boolean conMicrofono;     // ahora mismo tiene el micrófono abierto
    boolean conMicrofono() { return conMicrofono; }

    void empezar() {
        if (hilo != null && hilo.isAlive()) return;
        parado = false;
        latido = SystemClock.uptimeMillis();
        activo = this;
        hilo = new Thread(this, "nexa-oido-propio");
        hilo.start();
    }

    void parar() {
        parado = true;
        if (activo == this) activo = null;
        if (hilo != null) hilo.interrupt();
    }

    /** Por qué no se debe tener el micrófono ahora (null = se puede). miSesion: la grabación propia, que no cuenta como otra app. */
    private String noAhora(int miSesion) {
        if (OidoClave.enPausa()) return "pausa";
        try {
            AudioManager am = (AudioManager) m.getSystemService(Context.AUDIO_SERVICE);
            if (am != null && (am.getMode() == AudioManager.MODE_IN_CALL || am.getMode() == AudioManager.MODE_IN_COMMUNICATION || am.getMode() == AudioManager.MODE_RINGTONE)) return "llamada";
            // 0.6.3: Android incluye en esta lista la grabación del propio Nexa. Sin quitarla, el oído soltaba el micrófono
            // apenas lo abría, sin parar, y el detector nunca llegaba a oír 1,3 s seguidos.
            if (am != null && Build.VERSION.SDK_INT >= 29)
                for (android.media.AudioRecordingConfiguration r : am.getActiveRecordingConfigurations())
                    if (r.getClientAudioSessionId() != miSesion) return "otra app graba";
        } catch (Exception ignorada) { /* sin datos: se intenta */ }
        if (m.checkSelfPermission(Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED) return "sin permiso de micrófono";
        return null;
    }

    @Override
    public void run() {
        if (prueba) { Registro.i(TAG, "escucha: oído propio de prueba (lo que oye llega por adb)"); DiarioOido.anotar(m, "empieza el oído propio de prueba"); }
        else { Registro.i(TAG, "escucha: oído propio listo"); DiarioOido.anotar(m, "empieza el oído propio"); }
        String antes = "";
        Detector d = null;                     // se abre una sola vez y se reusa (cargar los modelos cuesta)
        while (!parado) {
            latido = SystemClock.uptimeMillis();
            String no = noAhora(-1);
            if (no != null) {
                if (!no.equals(antes)) { DiarioOido.anotar(m, "oído propio suelta el micrófono: " + no); antes = no; }
                dormir(400);
                continue;
            }
            antes = "";
            if (prueba) { dormir(300); continue; }
            try { if (d == null) d = detector(m); if (d == null) { parado = true; break; } escuchar(d); }
            catch (Throwable e) {
                Registro.w(TAG, "escucha: el oído propio tropezó (" + e.getClass().getSimpleName() + ")");
                DiarioOido.anotar(m, "oído propio tropezó: " + e.getClass().getSimpleName());
                if (d != null) { d.close(); d = null; }
                dormir(3000);
            }
        }
        if (d != null) d.close();
        Registro.i(TAG, "escucha: oído propio apagado");
    }

    // Una vuelta con el micrófono: lee de a 80 ms, le pregunta al detector y lo suelta en cuanto haya que soltarlo
    private void escuchar(Detector d) throws Exception {
        int min = AudioRecord.getMinBufferSize(HZ, AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_16BIT);
        AudioRecord g = new AudioRecord(MediaRecorder.AudioSource.VOICE_RECOGNITION, HZ, AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_16BIT, Math.max(min, HZ * 2));
        try {
            if (g.getState() != AudioRecord.STATE_INITIALIZED) { porQue = "el micrófono no se pudo abrir"; DiarioOido.anotar(m, "oído propio: " + porQue); dormir(5000); return; }
            g.startRecording();
            if (g.getRecordingState() != AudioRecord.RECORDSTATE_RECORDING) { porQue = "Android no dejó grabar"; DiarioOido.anotar(m, "oído propio: " + porQue); dormir(5000); return; }
            aperturas++;
            conMicrofono = true;
            int sesion = g.getAudioSessionId();
            DiarioOido.anotar(m, "oído propio abre el micrófono");
            Registro.i(TAG, "escucha: el oído propio abre el micrófono");
            short[] b = new short[TROZO];
            long ceroDesde = 0;
            long cadaNivel = SystemClock.uptimeMillis();
            long suma = 0; int cuenta = 0;
            String suelta = null;
            long cadaMusica = 0;
            while (!parado && (suelta = noAhora(sesion)) == null) {
                latido = SystemClock.uptimeMillis();
                int n = g.read(b, 0, b.length);
                if (n <= 0) { porQue = "el micrófono dejó de entregar sonido"; suelta = porQue; break; }
                boolean ceros = true;
                long s = 0;
                for (int i = 0; i < n; i++) { if (b[i] != 0) ceros = false; s += Math.abs(b[i]); }
                suma += s / n; cuenta++;
                // Solo ceros durante 5 s: Android le está dando silencio (no es un cuarto callado: un micrófono real nunca da ceros exactos)
                if (ceros) { if (ceroDesde == 0) ceroDesde = SystemClock.uptimeMillis(); } else ceroDesde = 0;
                boolean ahoraSordo = ceroDesde > 0 && SystemClock.uptimeMillis() - ceroDesde > 5000;
                if (ahoraSordo != sordo) {
                    sordo = ahoraSordo;
                    porQue = sordo ? "Android le entrega silencio al micrófono" : "";
                    DiarioOido.anotar(m, sordo ? "oído propio: solo llegan ceros (Android le da silencio)" : "oído propio: vuelve a llegar sonido");
                }
                if (SystemClock.uptimeMillis() - cadaNivel > 60000) {
                    nivel = cuenta == 0 ? 0 : (int) (suma / cuenta);
                    DiarioOido.anotar(m, "oído propio oyendo · nivel medio " + nivel);
                    suma = 0; cuenta = 0; cadaNivel = SystemClock.uptimeMillis();
                }
                // 0.6.11: con música sonando, la comprobación del nombre es más exigente
                if (SystemClock.uptimeMillis() - cadaMusica > 1000) { cadaMusica = SystemClock.uptimeMillis(); try { DetectorNexa.musica = Sonido.suenaOtraApp(m); } catch (Exception ignorada) { /* sin servicio de audio */ } }
                float oido = d.oir(b, n);
                // Rama de medición: con el segundo paso por texto, despierta Whisper (si abrió); si no, el detector como siempre
                // Con el ahorro de batería o la batería baja, Whisper descansa y despierta el detector solo, con su regla exigente
                if (texto != null && OidoTexto.hay() && !texto.ahorro() && d instanceof DetectorNexa) {
                    DetectorNexa dn = (DetectorNexa) d;
                    if (!texto.paso(b, n, dn.ultimo, dn.ultimoV, oido >= UMBRAL)) continue;
                } else if (oido < UMBRAL) continue;
                // Dijo su nombre: se suelta el micrófono antes de que pase al dictado (un solo oído a la vez)
                try { g.stop(); } catch (Exception ignorada) { /* ya parado */ }
                Registro.i(TAG, "escucha: oí «nexa» con el oído propio");
                DiarioOido.anotar(m, "oído propio: oyó nexa");
                suelta = null;
                conMicrofono = false;
                if (texto != null) texto.reiniciar();
                d.reiniciar();                 // 0.6.10: ese «nexa» ya se usó: al volver a abrir el micrófono no la despierta otra vez
                m.despertar("");
                dormir(1500);                  // el panel toma la pausa al empezar a dictar; si no, se vuelve a escuchar
                return;
            }
            if (suelta != null && !parado) { DiarioOido.anotar(m, "oído propio suelta el micrófono: " + suelta); Registro.i(TAG, "escucha: el oído propio suelta el micrófono: " + suelta); }
        } finally {
            conMicrofono = false;
            try { g.stop(); } catch (Exception ignorada) { /* no llegó a grabar */ }
            g.release();
        }
    }

    private static void dormir(long ms) { try { Thread.sleep(ms); } catch (InterruptedException e) { Thread.currentThread().interrupt(); } }

    /** Solo para las pruebas: como si hubiera oído esto (texto ya entendido por el modelo). */
    void pruebaOye(String dicho) {
        String t = dicho == null ? "" : dicho.trim().toLowerCase(java.util.Locale.ROOT);
        String o = Clave.exacta(t);
        DiarioOido.anotar(m, "oído propio de prueba: " + (o == null ? "terminó sin nexa" : "oyó nexa"));
        if (o == null) return;
        Registro.i(TAG, "escucha: oí «nexa» con el oído propio" + (o.isEmpty() ? "" : " con una orden"));
        m.despertar(o);
    }
}
