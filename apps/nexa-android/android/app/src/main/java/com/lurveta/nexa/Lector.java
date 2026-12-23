package com.lurveta.nexa;

import android.graphics.Bitmap;
import android.util.Log;

import com.google.android.gms.tasks.Tasks;
import com.google.mlkit.vision.common.InputImage;
import com.google.mlkit.vision.text.Text;
import com.google.mlkit.vision.text.TextRecognition;
import com.google.mlkit.vision.text.TextRecognizer;
import com.google.mlkit.vision.text.latin.TextRecognizerOptions;

import java.util.concurrent.TimeUnit;

/**
 * Lee el texto de una foto dentro del teléfono, con el lector de texto de Google que viaja dentro de la app.
 * No usa internet, no gasta mensajes y la foto no sale del teléfono. Lee letras impresas; no «entiende» la imagen.
 */
final class Lector {
    private Lector() {}

    /** El texto de la foto, en sus líneas; "" si no hay letras; null si el lector falló. Nunca desde el hilo de la interfaz. */
    static String leer(Bitmap foto) {
        if (foto == null) return "";
        TextRecognizer lector = null;
        try {
            lector = TextRecognition.getClient(TextRecognizerOptions.DEFAULT_OPTIONS);
            Text t = Tasks.await(lector.process(InputImage.fromBitmap(foto, 0)), 20, TimeUnit.SECONDS);
            String s = t == null || t.getText() == null ? "" : t.getText().trim();
            Log.i("ManosNexa", "lector: " + s.length() + " letras leídas");      // cuántas, nunca cuáles
            return s;
        } catch (Throwable e) {
            Log.w("ManosNexa", "lector: no pudo leer la foto (" + e.getClass().getSimpleName() + ")");
            return null;
        } finally {
            try { if (lector != null) lector.close(); } catch (Throwable ignorada) { /* ya cerrado */ }
        }
    }
}
