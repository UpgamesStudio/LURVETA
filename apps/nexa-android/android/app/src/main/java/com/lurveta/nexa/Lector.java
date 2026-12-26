package com.lurveta.nexa;

import android.graphics.Bitmap;
import android.os.Handler;
import android.os.Looper;

import com.google.android.gms.tasks.Tasks;
import com.google.mlkit.vision.common.InputImage;
import com.google.mlkit.vision.text.Text;
import com.google.mlkit.vision.text.TextRecognition;
import com.google.mlkit.vision.text.TextRecognizer;
import com.google.mlkit.vision.text.latin.TextRecognizerOptions;

import java.util.concurrent.TimeUnit;
import java.util.concurrent.TimeoutException;

/**
 * Lee el texto de una foto dentro del teléfono, con el lector de texto de Google que viaja dentro de la app.
 * No usa internet, no gasta mensajes y la foto no sale del teléfono. Lee letras impresas; no «entiende» la imagen.
 */
final class Lector {
    private Lector() {}

    // Cargarlo es lo que más tarda en un celular lento: se queda un rato listo para la foto siguiente, y después suelta la memoria
    private static TextRecognizer lector;
    private static int usos;
    private static final Handler UI = new Handler(Looper.getMainLooper());
    private static synchronized TextRecognizer toma() { usos++; if (lector == null) lector = TextRecognition.getClient(TextRecognizerOptions.DEFAULT_OPTIONS); return lector; }
    private static synchronized void suelta() { if (--usos > 0) return; final int[] v = { ++vez }; UI.postDelayed(() -> cierra(v[0]), 90000); }
    private static int vez;
    private static synchronized void cierra(int v) { if (v != vez || usos > 0 || lector == null) return; try { lector.close(); } catch (Throwable ignorada) { /* ya cerrado */ } lector = null; }

    /** El texto de la foto, en sus líneas; "" si no hay letras; null si el lector falló. Nunca desde el hilo de la interfaz. */
    static String leer(Bitmap foto) { return leer(foto, 1); }
    /** `veces`: cuántas esperas de 20 segundos se le dan. Tras un null la foto puede seguir en uso: no se recicla. */
    static String leer(Bitmap foto, int veces) {
        if (foto == null) return "";
        try {
            com.google.android.gms.tasks.Task<Text> tarea = toma().process(InputImage.fromBitmap(foto, 0));
            for (int k = 1; ; k++) {
                try {
                    Text t = Tasks.await(tarea, 20, TimeUnit.SECONDS);
                    String s = t == null || t.getText() == null ? "" : t.getText().trim();
                    Registro.i("ManosNexa", "lector: " + s.length() + " letras leídas");      // cuántas, nunca cuáles
                    return s;
                } catch (TimeoutException e) { if (k >= veces) throw e; Registro.i("ManosNexa", "lector: todavía cargando, espero otro poco"); }
            }
        } catch (Throwable e) {
            Registro.w("ManosNexa", "lector: no pudo leer la foto (" + e.getClass().getSimpleName() + ")");
            return null;
        } finally { suelta(); }
    }
}
