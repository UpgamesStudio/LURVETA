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

import org.json.JSONArray;
import org.json.JSONObject;
import org.vosk.Model;
import org.vosk.Recognizer;

/**
 * 0.6.1: el oído propio de Nexa. Escucha «nexa» con el micrófono leído por Nexa misma, dentro del servicio de
 * accesibilidad, con Vosk y su modelo español pequeño (sin internet, sin Google, sin pitidos). El dictado de Google
 * graba en el proceso de Google, y con Nexa en segundo plano Android le entregaba silencio: así «nexa» nunca la despertaba
 * en el teléfono de verdad. Al oír su nombre suelta el micrófono y pasa al dictado de siempre.
 *
 * Nada de lo que oye sale del teléfono, se guarda ni va a los registros: solo se mira si dijo su nombre. Lo que se dijo
 * justo después de «nexa» («nexa, abre TikTok») se entiende aquí mismo, con el mismo modelo, y se le pasa a Nexa como orden.
 *
 * Un solo oído a la vez: con Nexa hablando o dictando (la pausa de siempre), en una llamada o con otra app grabando, suelta
 * el micrófono y lo retoma después.
 */
final class OidoPropio implements Runnable {
    private static final String TAG = "ManosNexa";
    /** La carpeta del modelo dentro de la APK y su versión (el modelo se baja en la compilación, con su suma de comprobación). */
    static final String MODELO = "vosk-es", VERSION = "vosk-model-small-es-0.42";
    /** Las palabras que la despiertan. Vosk ignora en la lista corta las que su modelo no conoce. */
    static final String[] CLAVES = { "nexa" };
    /** Cómo la llaman: cada palabra clave sola o con «oye», «hey» u «hola» delante. */
    private static final String[] ANTES = { "", "oye ", "hey ", "hola " };
    /** Confianza mínima de la palabra para despertar (medida con voz sintética y ruido antes de ponerla). */
    static float MINIMO = 0.75f;
    private static final int HZ = 16000, DECIMA = HZ / 10, ANILLO = HZ * 6;

    static volatile OidoPropio activo;
    private static volatile Model modelo;
    private static volatile boolean modeloMalo;
    /** Solo para las pruebas: el emulador no tiene micrófono; lo que «oye» llega por adb. */
    static volatile boolean prueba;

    private final ManosNexa m;
    private volatile boolean parado;
    private Thread hilo;
    private volatile long latido;
    private volatile boolean sordo;            // lleva un rato leyendo solo ceros: Android no le está dando sonido
    private volatile String porQue = "";
    private volatile int nivel;                // el último nivel medio leído (0 a 32767), para el registro y el aviso

    OidoPropio(ManosNexa m) { this.m = m; }

    /** ¿Hay oído propio en esta APK? (el modelo viene dentro y Vosk carga). */
    static boolean hay(Context c) {
        if (modeloMalo) return false;
        try { String[] l = c.getAssets().list(MODELO); return l != null && l.length > 0; } catch (Exception e) { return false; }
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

    // El modelo se copia de la APK a la memoria del teléfono la primera vez (Vosk lo lee desde una carpeta)
    private static synchronized Model cargar(Context c) throws Exception {
        if (modelo != null) return modelo;
        java.io.File dir = new java.io.File(c.getFilesDir(), VERSION);
        java.io.File listo = new java.io.File(dir, ".listo");
        if (!listo.exists()) {
            borrar(dir);
            copiar(c, MODELO, dir);
            if (!listo.createNewFile()) throw new java.io.IOException("no quedó la marca del modelo");
        }
        modelo = new Model(dir.getAbsolutePath());
        return modelo;
    }

    private static void copiar(Context c, String origen, java.io.File destino) throws java.io.IOException {
        String[] hijos = c.getAssets().list(origen);
        if (hijos == null || hijos.length == 0) {
            java.io.File padre = destino.getParentFile();
            if (padre != null && !padre.exists() && !padre.mkdirs()) throw new java.io.IOException("sin carpeta");
            try (java.io.InputStream in = c.getAssets().open(origen); java.io.OutputStream out = new java.io.FileOutputStream(destino)) {
                byte[] b = new byte[65536];
                int n;
                while ((n = in.read(b)) > 0) out.write(b, 0, n);
            }
            return;
        }
        if (!destino.exists() && !destino.mkdirs()) throw new java.io.IOException("sin carpeta");
        for (String h : hijos) copiar(c, origen + "/" + h, new java.io.File(destino, h));
    }

    private static void borrar(java.io.File f) {
        java.io.File[] h = f.listFiles();
        if (h != null) for (java.io.File x : h) borrar(x);
        //noinspection ResultOfMethodCallIgnored
        f.delete();
    }

    /** Por qué no se debe tener el micrófono ahora (null = se puede). */
    private String noAhora() {
        if (OidoClave.enPausa()) return "pausa";
        try {
            AudioManager am = (AudioManager) m.getSystemService(Context.AUDIO_SERVICE);
            if (am != null && (am.getMode() == AudioManager.MODE_IN_CALL || am.getMode() == AudioManager.MODE_IN_COMMUNICATION || am.getMode() == AudioManager.MODE_RINGTONE)) return "llamada";
            if (am != null && Build.VERSION.SDK_INT >= 29 && !am.getActiveRecordingConfigurations().isEmpty()) return "otra app graba";
        } catch (Exception ignorada) { /* sin datos: se intenta */ }
        if (m.checkSelfPermission(Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED) return "sin permiso de micrófono";
        return null;
    }

    @Override
    public void run() {
        Model mo;
        if (prueba) { Registro.i(TAG, "escucha: oído propio de prueba (lo que oye llega por adb)"); DiarioOido.anotar(m, "empieza el oído propio de prueba"); }
        try { mo = prueba ? null : cargar(m); }
        catch (Throwable e) {
            modeloMalo = true;
            Registro.w(TAG, "escucha: el oído propio no cargó (" + e.getClass().getSimpleName() + "); sigo con el de antes");
            DiarioOido.anotar(m, "el oído propio no cargó: " + e.getClass().getSimpleName());
            parado = true;
            return;
        }
        if (!prueba) { Registro.i(TAG, "escucha: oído propio listo (" + VERSION + ")"); DiarioOido.anotar(m, "empieza el oído propio (" + VERSION + ")"); }
        String antes = "";
        while (!parado) {
            latido = SystemClock.uptimeMillis();
            String no = noAhora();
            if (no != null) {
                if (!no.equals(antes)) { DiarioOido.anotar(m, "oído propio suelta el micrófono: " + no); antes = no; }
                dormir(400);
                continue;
            }
            antes = "";
            if (prueba) { dormir(300); continue; }
            try { escuchar(mo); } catch (Throwable e) {
                Registro.w(TAG, "escucha: el oído propio tropezó (" + e.getClass().getSimpleName() + ")");
                DiarioOido.anotar(m, "oído propio tropezó: " + e.getClass().getSimpleName());
                dormir(3000);
            }
        }
        Registro.i(TAG, "escucha: oído propio apagado");
    }

    // Una vuelta con el micrófono: lee de a décimas, busca «nexa» y lo suelta en cuanto haya que soltarlo
    private void escuchar(Model mo) throws Exception {
        int min = AudioRecord.getMinBufferSize(HZ, AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_16BIT);
        AudioRecord g = new AudioRecord(MediaRecorder.AudioSource.VOICE_RECOGNITION, HZ, AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_16BIT, Math.max(min, HZ * 2));
        Recognizer r = null;
        try {
            if (g.getState() != AudioRecord.STATE_INITIALIZED) { porQue = "el micrófono no se pudo abrir"; DiarioOido.anotar(m, "oído propio: " + porQue); dormir(5000); return; }
            r = new Recognizer(mo, HZ, gramatica());
            r.setWords(true);
            g.startRecording();
            if (g.getRecordingState() != AudioRecord.RECORDSTATE_RECORDING) { porQue = "Android no dejó grabar"; DiarioOido.anotar(m, "oído propio: " + porQue); dormir(5000); return; }
            short[] b = new short[DECIMA];
            short[] anillo = new short[ANILLO];
            long leidas = 0, ceroDesde = 0, inicio = 0;
            long cadaNivel = SystemClock.uptimeMillis();
            long suma = 0; int cuenta = 0;
            while (!parado && noAhora() == null) {
                latido = SystemClock.uptimeMillis();
                int n = g.read(b, 0, b.length);
                if (n <= 0) { porQue = "el micrófono dejó de entregar sonido"; break; }
                boolean ceros = true;
                long s = 0;
                for (int i = 0; i < n; i++) { anillo[(int) ((leidas + i) % ANILLO)] = b[i]; if (b[i] != 0) ceros = false; s += Math.abs(b[i]); }
                leidas += n;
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
                byte[] pcm = bytes(b, n);
                if (!r.acceptWaveForm(pcm, pcm.length)) continue;
                double fin = clave(r.getResult());
                if (fin < 0) continue;
                // Dijo su nombre: lo que vino después se lee del anillo y de un momento más, hasta que calle (máximo 4 s)
                long desdeMuestra = inicio + (long) (fin * HZ);
                java.io.ByteArrayOutputStream cola = new java.io.ByteArrayOutputStream();
                for (long k = Math.max(desdeMuestra, leidas - ANILLO); k < leidas; k++) { short v = anillo[(int) (k % ANILLO)]; cola.write(v & 0xff); cola.write((v >> 8) & 0xff); }
                int calla = 0;
                long tope = SystemClock.uptimeMillis() + 4000;
                while (calla < 8 && SystemClock.uptimeMillis() < tope) {
                    int k = g.read(b, 0, b.length);
                    if (k <= 0) break;
                    long sm = 0;
                    for (int i = 0; i < k; i++) sm += Math.abs(b[i]);
                    calla = sm / k < 350 ? calla + 1 : 0;
                    byte[] x = bytes(b, k);
                    cola.write(x, 0, x.length);
                }
                // Se suelta el micrófono antes de que pase al dictado: un solo oído a la vez
                try { g.stop(); } catch (Exception ignorada) { /* ya parado */ }
                String orden = orden(mo, cola.toByteArray());
                Registro.i(TAG, "escucha: oí «nexa» con el oído propio" + (orden.isEmpty() ? "" : " con una orden"));
                DiarioOido.anotar(m, "oído propio: oyó nexa" + (orden.isEmpty() ? "" : " con una orden"));
                m.despertar(orden);
                dormir(1500);                  // el panel toma la pausa al empezar a dictar; si no, se vuelve a escuchar
                return;
            }
        } finally {
            try { g.stop(); } catch (Exception ignorada) { /* no llegó a grabar */ }
            g.release();
            if (r != null) r.close();
        }
    }

    // Lo que siguió a «nexa», con el mismo modelo y sin lista corta. Queda solo en memoria.
    private static String orden(Model mo, byte[] pcm) {
        if (pcm.length < HZ / 2) return "";
        try (Recognizer r = new Recognizer(mo, HZ)) {
            r.acceptWaveForm(pcm, pcm.length);
            String t = new JSONObject(r.getFinalResult()).optString("text", "").trim();
            return t.replaceFirst("^(?:nexa|oye|hey|hola)\\s+", "").trim();
        } catch (Exception e) { return ""; }
    }

    /** El fin (en segundos) de la palabra clave en un resultado, si se dijo con buena confianza; -1 si no. */
    static double clave(String json) {
        try {
            JSONArray w = new JSONObject(json).optJSONArray("result");
            if (w == null) return -1;
            for (int i = 0; i < w.length(); i++) {
                JSONObject o = w.getJSONObject(i);
                String p = o.optString("word");
                for (String k : CLAVES) if (k.equals(p) && o.optDouble("conf", 0) >= MINIMO) return o.optDouble("end", 0);
            }
        } catch (Exception ignorada) { /* resultado raro: no despierta */ }
        return -1;
    }

    static String gramatica() {
        JSONArray a = new JSONArray();
        for (String k : CLAVES) for (String antes : ANTES) a.put(antes + k);
        a.put("[unk]");
        return a.toString();
    }

    private static byte[] bytes(short[] b, int n) {
        byte[] o = new byte[n * 2];
        for (int i = 0; i < n; i++) { o[2 * i] = (byte) (b[i] & 0xff); o[2 * i + 1] = (byte) ((b[i] >> 8) & 0xff); }
        return o;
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
