package com.lurveta.nexa;

import android.content.Context;
import android.content.res.AssetFileDescriptor;

import org.tensorflow.lite.Interpreter;

import java.io.FileInputStream;
import java.io.InputStream;
import java.nio.ByteBuffer;
import java.nio.ByteOrder;
import java.nio.MappedByteBuffer;
import java.nio.channels.FileChannel;

/**
 * 0.6.2: el detector propio de «nexa», dentro del teléfono. Tres pasos por cada 80 ms de audio, como openWakeWord:
 * el melespectrograma y los rasgos de voz (dos modelos de openWakeWord, Apache 2.0, en TensorFlow Lite) y un clasificador
 * pequeño entrenado solo para «nexa», que se calcula aquí mismo. Nada de esto usa internet ni guarda el audio.
 */
final class DetectorNexa implements OidoPropio.Detector {
    static final String CARPETA = "oido-nexa";
    private static final int TROZO = 1280, PREVIO = 480, MEL = 32, VENTANA = 76, RASGO = 96, RASGOS = 16;

    private final Interpreter mel, rasgos;
    private final Clasificador c, verificador;     // el verificador puede faltar
    /** Cuántos trozos de 80 ms seguidos tienen que pasar el umbral, y el umbral del verificador (se fijan con la medición). */
    // Tercera vuelta: con umbral 0,85 y verificador 0,5, 0,75 despertares falsos por hora en 8 h de habla real de otras
    // personas. Un solo trozo basta, para que «nexa» dicha sola y rápida también la despierte.
    static int SEGUIDOS = 1;
    static float UMBRAL_VERIFICADOR = 0.5f;
    /** El último puntaje del detector (0 a 1), para el registro y las pruebas. Nunca el audio. */
    volatile float ultimo;
    /** El último del verificador, para el segundo paso por texto (rama de medición). Los dos valen 0 si este trozo no se calculó. */
    volatile float ultimoV;
    /** 0.7.2: ¿decide la segunda revisión por texto? Lo pone el oído propio en cada trozo. */
    boolean conTexto;
    /** 0.7.2: ¿el cuarto estaba en calma antes de lo que sonó ahora? Solo se mira si el detector sospecha. */
    boolean calma, calmaAntes, callo;
    private int seguidos;
    /** 0.6.11: la segunda comprobación callada (y con música, más exigente). */
    private final Confirmar confirma = new Confirmar();
    /** 0.6.11: ¿suena otra app (música, un video)? Lo pone el oído propio una vez por segundo. */
    static volatile boolean musica;
    int descartados() { return confirma.descartados; }
    private final short[] crudo = new short[TROZO + PREVIO];
    private final float[][] mels = new float[VENTANA + 16][MEL];
    private int nMels;
    private final float[][] feats = new float[RASGOS][RASGO];
    private int nFeats;
    private int llenos;

    private DetectorNexa(Interpreter mel, Interpreter rasgos, Clasificador c, Clasificador verificador) {
        this.mel = mel; this.rasgos = rasgos; this.c = c; this.verificador = verificador;
        // El modelo ya viene con esta entrada (1760 muestras): Android lo prepara al abrirlo y con 1 muestra fallaba
        mel.resizeInput(0, new int[] { 1, TROZO + PREVIO });
        mel.allocateTensors();
        reiniciar();
    }

    /** 0.6.10: vacía la memoria del último segundo y medio (audio, melespectrograma y rasgos). */
    @Override
    public void reiniciar() {
        java.util.Arrays.fill(crudo, (short) 0);
        for (float[] f : mels) java.util.Arrays.fill(f, 1f);
        nMels = VENTANA;
        for (float[] f : feats) java.util.Arrays.fill(f, 0f);
        nFeats = 0;
        llenos = 0;
        seguidos = 0;
        confirma.reiniciar();
    }

    /** null si la APK no trae el detector. */
    static DetectorNexa abrir(Context c) throws Exception {
        String[] l = c.getAssets().list(CARPETA);
        if (l == null || l.length < 3) return null;
        Interpreter.Options o = new Interpreter.Options().setNumThreads(1);
        return new DetectorNexa(new Interpreter(mapa(c, CARPETA + "/melspectrogram.tflite"), o),
                new Interpreter(mapa(c, CARPETA + "/embedding_model.tflite"), o),
                Clasificador.leer(c.getAssets().open(CARPETA + "/nexa.bin")),
                java.util.Arrays.asList(l).contains("verificador.bin") ? Clasificador.leer(c.getAssets().open(CARPETA + "/verificador.bin")) : null);
    }

    private static MappedByteBuffer mapa(Context c, String ruta) throws Exception {
        try (AssetFileDescriptor d = c.getAssets().openFd(ruta); FileInputStream in = new FileInputStream(d.getFileDescriptor())) {
            return in.getChannel().map(FileChannel.MapMode.READ_ONLY, d.getStartOffset(), d.getDeclaredLength());
        }
    }

    @Override
    public float oir(short[] trozo, int n) {
        ultimo = 0; ultimoV = 0;
        if (n != TROZO) return 0;
        double e2 = 0;
        for (int i = 0; i < n; i++) { double x = trozo[i] / 32768.0; e2 += x * x; }
        final float nivel = (float) Math.sqrt(e2 / n + 1e-12);
        System.arraycopy(crudo, TROZO, crudo, 0, PREVIO);
        System.arraycopy(trozo, 0, crudo, PREVIO, TROZO);
        if (++llenos < 2) return 0;
        // 1. Melespectrograma de los últimos 110 ms (el modelo quiere el audio tal cual, en números de 16 bits)
        float[][] entrada = new float[1][TROZO + PREVIO];
        for (int i = 0; i < entrada[0].length; i++) entrada[0][i] = crudo[i];
        int[] forma = mel.getOutputTensor(0).shape();       // [1, 1, cuadros, 32]
        int cuadros = forma[forma.length - 2];
        float[][][][] salida = new float[1][1][cuadros][MEL];
        mel.run(entrada, salida);
        for (int k = 0; k < cuadros; k++) {
            if (nMels == mels.length) { System.arraycopy(mels, 1, mels, 0, mels.length - 1); mels[mels.length - 1] = new float[MEL]; nMels--; }
            for (int j = 0; j < MEL; j++) mels[nMels][j] = salida[0][0][k][j] / 10f + 2f;
            nMels++;
        }
        // 2. Rasgos de voz de los últimos 76 cuadros
        float[][][][] ventana = new float[1][VENTANA][MEL][1];
        for (int k = 0; k < VENTANA; k++) for (int j = 0; j < MEL; j++) ventana[0][k][j][0] = mels[nMels - VENTANA + k][j];
        float[][][][] rasgo = new float[1][1][1][RASGO];
        rasgos.run(ventana, rasgo);
        if (nFeats == RASGOS) { System.arraycopy(feats, 1, feats, 0, RASGOS - 1); feats[RASGOS - 1] = new float[RASGO]; nFeats--; }
        System.arraycopy(rasgo[0][0][0], 0, feats[nFeats], 0, RASGO);
        nFeats++;
        if (nFeats < RASGOS) return 0;
        // 3. ¿Dijeron «nexa»? El detector, el verificador (si viene) y varios trozos seguidos, según la medición
        float pd = c.puntaje(feats);
        ultimo = pd;
        float pv = verificador == null ? 1f : verificador.puntaje(feats);
        ultimoV = pv;
        // 0.6.11: un trozo que pasa es solo un candidato; despierta si la comprobación callada lo confirma (sin tono ni voz antes)
        boolean si = confirma.paso(pd, pv, nivel, musica);
        calma = pd >= 0.3f && confirma.calma(musica); calmaAntes = pd >= 0.3f && confirma.calmaAntes(musica); callo = confirma.callo();
        if (!si) return 0;
        // 0.6.10: el mismo «nexa» sigue pasando el umbral unos 8 trozos más: se olvida aquí, para que no vuelva a despertarla
        // 0.7.2: con la segunda revisión no se olvida todavía: ella mira qué tan firme sigue, y quien la despierte lo borra
        if (!conTexto) reiniciar();
        return 1f;
    }

    @Override
    public void close() {
        try { mel.close(); } catch (Exception ignorada) { /* ya cerrado */ }
        try { rasgos.close(); } catch (Exception ignorada) { /* ya cerrado */ }
    }

    /** El clasificador entrenado: dos capas de 64 con normalización y una salida (pesos en nexa.bin, little-endian). */
    static final class Clasificador {
        final int ancho;
        final float[][] w1, w2; final float[] b1, g1, e1, b2, g2, e2, w3; final float b3;

        private Clasificador(int ancho, float[][] w1, float[] b1, float[] g1, float[] e1, float[][] w2, float[] b2, float[] g2, float[] e2, float[] w3, float b3) {
            this.ancho = ancho; this.w1 = w1; this.b1 = b1; this.g1 = g1; this.e1 = e1; this.w2 = w2; this.b2 = b2; this.g2 = g2; this.e2 = e2; this.w3 = w3; this.b3 = b3;
        }

        static Clasificador leer(InputStream in) throws Exception {
            byte[] todo;
            try (InputStream x = in) {
                java.io.ByteArrayOutputStream o = new java.io.ByteArrayOutputStream();
                byte[] b = new byte[65536]; int n;
                while ((n = x.read(b)) > 0) o.write(b, 0, n);
                todo = o.toByteArray();
            }
            ByteBuffer bb = ByteBuffer.wrap(todo).order(ByteOrder.LITTLE_ENDIAN);
            if (bb.getInt() != 0x4e455841) throw new java.io.IOException("no es el detector de nexa");
            int entrada = bb.getInt(), ancho = bb.getInt();
            if (entrada != RASGOS * RASGO) throw new java.io.IOException("forma inesperada");
            float[][] w1 = mat(bb, ancho, entrada); float[] b1 = vec(bb, ancho), g1 = vec(bb, ancho), e1 = vec(bb, ancho);
            float[][] w2 = mat(bb, ancho, ancho); float[] b2 = vec(bb, ancho), g2 = vec(bb, ancho), e2 = vec(bb, ancho);
            float[] w3 = vec(bb, ancho); float b3 = bb.getFloat();
            return new Clasificador(ancho, w1, b1, g1, e1, w2, b2, g2, e2, w3, b3);
        }

        private static float[][] mat(ByteBuffer b, int f, int c) { float[][] m = new float[f][c]; for (float[] r : m) for (int j = 0; j < c; j++) r[j] = b.getFloat(); return m; }
        private static float[] vec(ByteBuffer b, int n) { float[] v = new float[n]; for (int i = 0; i < n; i++) v[i] = b.getFloat(); return v; }

        float puntaje(float[][] feats) {
            float[] x = new float[RASGOS * RASGO];
            for (int k = 0; k < RASGOS; k++) System.arraycopy(feats[k], 0, x, k * RASGO, RASGO);
            float[] h = capa(x, w1, b1, g1, e1), h2 = capa(h, w2, b2, g2, e2);
            float z = b3;
            for (int i = 0; i < ancho; i++) z += w3[i] * h2[i];
            return (float) (1.0 / (1.0 + Math.exp(-z)));
        }

        // Lineal, normalización de capa (eps 1e-5) y ReLU
        private float[] capa(float[] x, float[][] w, float[] b, float[] g, float[] e) {
            int n = w.length;
            float[] y = new float[n];
            float media = 0;
            for (int i = 0; i < n; i++) { float s = b[i]; float[] r = w[i]; for (int j = 0; j < x.length; j++) s += r[j] * x[j]; y[i] = s; media += s; }
            media /= n;
            float var = 0;
            for (int i = 0; i < n; i++) { float d = y[i] - media; var += d * d; }
            var /= n;
            float inv = (float) (1.0 / Math.sqrt(var + 1e-5));
            for (int i = 0; i < n; i++) y[i] = Math.max(0f, (y[i] - media) * inv * g[i] + e[i]);
            return y;
        }
    }
}
