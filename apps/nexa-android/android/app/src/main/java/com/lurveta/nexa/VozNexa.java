package com.lurveta.nexa;

import android.Manifest;
import android.app.Activity;
import android.content.ComponentName;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Bundle;
import android.speech.RecognitionListener;
import android.speech.RecognizerIntent;
import android.speech.SpeechRecognizer;
import android.speech.tts.TextToSpeech;
import android.speech.tts.UtteranceProgressListener;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.WebView;

import org.json.JSONObject;

import java.util.ArrayList;
import java.util.Locale;

// Voz de Nexa en Android (window.NexaNativo en la página):
//  · hablar: lee las respuestas con el motor de voz del teléfono (el WebView no trae speechSynthesis).
//  · escuchar: dictado con el reconocimiento de voz del teléfono. Es el único punto que usa el micrófono,
//    y solo mientras la persona tiene abierto el dictado o el modo conversación.
// La app no graba ni guarda audio: el texto reconocido vuelve a la página y de ahí va a Nexa como un mensaje escrito.
// Los avisos vuelven por window.__nexaNativo(evento, datos).
public class VozNexa implements TextToSpeech.OnInitListener {
    static final int PERMISO_MIC = 4711;

    private final Activity actividad;
    private final WebView web;
    private final TextToSpeech tts;
    private volatile boolean vozLista = false;
    private SpeechRecognizer oido;
    private boolean escuchando = false;
    private boolean pendientePermiso = false;
    private long ultimoNivel = 0;

    VozNexa(Activity actividad, WebView web) {
        this.actividad = actividad;
        this.web = web;
        this.tts = new TextToSpeech(actividad.getApplicationContext(), this);
    }

    // ── Avisos a la página ─────────────────────────────────────────────────────
    private void avisar(String evento, JSONObject datos) {
        final String js = "window.__nexaNativo&&window.__nexaNativo(" + JSONObject.quote(evento) + "," + (datos == null ? "{}" : datos.toString()) + ")";
        web.post(() -> web.evaluateJavascript(js, null));
    }

    private static JSONObject dato(String clave, Object valor) {
        JSONObject o = new JSONObject();
        try { o.put(clave, valor); } catch (Exception ignorada) { /* clave fija, no falla */ }
        return o;
    }

    // ── Leer en voz alta ───────────────────────────────────────────────────────
    @Override
    public void onInit(int estado) {
        if (estado != TextToSpeech.SUCCESS) return;
        Sonido.comoAsistente(tts);
        Locale tel = Locale.getDefault();
        int r = "es".equals(tel.getLanguage()) ? tts.setLanguage(tel) : TextToSpeech.LANG_NOT_SUPPORTED;
        if (r < 0) r = tts.setLanguage(new Locale("es", "US"));
        if (r < 0) r = tts.setLanguage(new Locale("es", "ES"));
        if (r < 0) tts.setLanguage(tel);
        Sonido.elegirVoz(tts);                  // 0.6.9: la más natural que tenga el teléfono, sin internet
        tts.setOnUtteranceProgressListener(new UtteranceProgressListener() {
            @Override public void onStart(String id) { }
            @Override public void onDone(String id) { finDeFrase(id); }
            @Override public void onError(String id) { finDeFrase(id); }
            @Override public void onStop(String id, boolean interrumpida) { finDeFrase(id); }
        });
        vozLista = true;
        avisar("voz-lista", null);
    }

    // Solo la última frase de una lectura avisa a la página (id «<lectura>#fin»)
    private void finDeFrase(String id) {
        if (id == null || !id.endsWith("#fin")) return;
        VozPropia.callo(android.os.SystemClock.uptimeMillis());
        String lectura = id.substring(0, id.length() - 4);
        if (lectura.matches("[a-z0-9]{1,16}")) avisar("voz-fin", dato("id", lectura));
    }

    @JavascriptInterface
    public boolean vozDisponible() { return vozLista; }

    /** Lee un texto (ya sin formato). Se parte en frases para que el motor no lo corte. */
    @JavascriptInterface
    public void hablar(String texto, String id) {
        final String lectura = id != null && id.matches("[a-z0-9]{1,16}") ? id : "x";
        if (!vozLista || texto == null || texto.trim().isEmpty()) { avisar("voz-fin", dato("id", lectura)); return; }
        texto = VozPropia.segura(texto);
        ArrayList<String> frases = partir(texto.length() > 6000 ? texto.substring(0, 6000) : texto);
        tts.stop(); VozPropia.dijo(texto, android.os.SystemClock.uptimeMillis());
        for (int i = 0; i < frases.size(); i++) {
            boolean ultima = i == frases.size() - 1;
            tts.speak(frases.get(i), i == 0 ? TextToSpeech.QUEUE_FLUSH : TextToSpeech.QUEUE_ADD, new Bundle(), lectura + (ultima ? "#fin" : "#" + i));
        }
    }

    static ArrayList<String> partir(String texto) {
        ArrayList<String> out = new ArrayList<>();
        StringBuilder actual = new StringBuilder();
        for (String trozo : texto.split("(?<=[.!?…:;\\n])\\s+")) {
            String t = trozo.trim();
            if (t.isEmpty()) continue;
            while (t.length() > 380) {            // una frase enorme: se corta por espacios
                int corte = t.lastIndexOf(' ', 380);
                if (corte < 120) corte = 380;
                if (actual.length() > 0) { out.add(actual.toString()); actual.setLength(0); }
                out.add(t.substring(0, corte));
                t = t.substring(corte).trim();
            }
            if (actual.length() + t.length() + 1 > 380) { out.add(actual.toString()); actual.setLength(0); }
            if (actual.length() > 0) actual.append(' ');
            actual.append(t);
        }
        if (actual.length() > 0) out.add(actual.toString());
        if (out.isEmpty()) out.add(texto.trim());
        return out;
    }

    @JavascriptInterface
    public void callar() { if (vozLista) tts.stop(); VozPropia.callo(android.os.SystemClock.uptimeMillis()); }

    // ── Dictado ────────────────────────────────────────────────────────────────
    @JavascriptInterface
    public boolean dictadoDisponible() { return SpeechRecognizer.isRecognitionAvailable(actividad); }

    @JavascriptInterface
    public boolean permisoMicrofono() { return actividad.checkSelfPermission(Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED; }

    /** Empieza a escuchar. Si falta el permiso del micrófono, Android lo pregunta primero. */
    @JavascriptInterface
    public void escuchar() {
        actividad.runOnUiThread(() -> {
            if (!SpeechRecognizer.isRecognitionAvailable(actividad)) { avisar("oido-error", dato("codigo", "sin-servicio")); return; }
            if (!permisoMicrofono()) {
                pendientePermiso = true;
                actividad.requestPermissions(new String[] { Manifest.permission.RECORD_AUDIO }, PERMISO_MIC);
                return;
            }
            empezar();
        });
    }

    /** Lo llama MainActivity con la respuesta de Android a la petición del permiso. */
    void permisoResuelto(boolean concedido) {
        if (!pendientePermiso) return;
        pendientePermiso = false;
        if (concedido) empezar(); else avisar("oido-error", dato("codigo", "sin-permiso"));
    }

    private long empezoVoz;      // en esta escucha, cuándo empezó a oír una voz; 0 si todavía no
    private void empezar() {
        try {
            if (oido == null) {
                oido = SpeechRecognizer.createSpeechRecognizer(actividad);
                oido.setRecognitionListener(new Oyente());
            } else if (escuchando) {
                oido.cancel();
            }
            Intent i = new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH);
            i.putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM);
            i.putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, true);
            i.putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 1);
            // 1,5 s sin palabras = terminó de hablar (el reconocedor del teléfono puede usar su propio tiempo)
            i.putExtra(RecognizerIntent.EXTRA_SPEECH_INPUT_COMPLETE_SILENCE_LENGTH_MILLIS, 1500L);
            i.putExtra(RecognizerIntent.EXTRA_SPEECH_INPUT_POSSIBLY_COMPLETE_SILENCE_LENGTH_MILLIS, 1500L);
            Locale tel = Locale.getDefault();
            i.putExtra(RecognizerIntent.EXTRA_LANGUAGE, "es".equals(tel.getLanguage()) ? tel.toLanguageTag() : "es-US");
            i.putExtra(RecognizerIntent.EXTRA_CALLING_PACKAGE, actividad.getPackageName());
            escuchando = true;
            empezoVoz = 0; oido.startListening(i);
        } catch (Exception e) {
            escuchando = false;
            avisar("oido-error", dato("codigo", "fallo"));
        }
    }

    // Un tono corto al abrir el oído y otro al cerrarlo, para quien no mira la pantalla (se apagan en los ajustes de voz)
    private android.media.ToneGenerator tonos;
    private void tono(boolean abre) {
        if (!Ajustes.sonidos(actividad)) return;
        try {
            if (tonos == null) tonos = Sonido.tonos();
            if (tonos != null) tonos.startTone(abre ? android.media.ToneGenerator.TONE_PROP_BEEP : android.media.ToneGenerator.TONE_PROP_ACK, abre ? 80 : 120);
        } catch (Exception ignorada) { /* sin tonos en este teléfono */ }
    }

    @JavascriptInterface
    public void dejarDeEscuchar() {
        actividad.runOnUiThread(() -> {
            pendientePermiso = false;
            if (oido != null && escuchando) { escuchando = false; try { oido.cancel(); } catch (Exception ignorada) { /* ya estaba parado */ } }
        });
    }

    private class Oyente implements RecognitionListener {
        private int ecos;
        private String mejor(Bundle b) {
            ArrayList<String> l = b == null ? null : b.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION);
            return l == null || l.isEmpty() || l.get(0) == null ? "" : l.get(0);
        }
        @Override public void onReadyForSpeech(Bundle params) { tono(true); avisar("oido-listo", null); }
        @Override public void onBeginningOfSpeech() { if (empezoVoz == 0) empezoVoz = android.os.SystemClock.uptimeMillis(); }
        @Override public void onRmsChanged(float rms) {
            long ahora = System.currentTimeMillis();
            if (ahora - ultimoNivel < 120) return;
            ultimoNivel = ahora;
            avisar("oido-nivel", dato("nivel", Math.max(0, Math.min(1, (rms + 2f) / 12f))));
        }
        @Override public void onBufferReceived(byte[] buffer) { }
        @Override public void onEndOfSpeech() { avisar("oido-pausa", null); }
        @Override public void onError(int error) {
            if (!escuchando) return;            // lo canceló la propia app
            escuchando = false;
            tono(false);
            String c = error == SpeechRecognizer.ERROR_NO_MATCH || error == SpeechRecognizer.ERROR_SPEECH_TIMEOUT ? "silencio"
                : error == SpeechRecognizer.ERROR_INSUFFICIENT_PERMISSIONS ? "sin-permiso"
                : error == SpeechRecognizer.ERROR_NETWORK || error == SpeechRecognizer.ERROR_NETWORK_TIMEOUT || error == SpeechRecognizer.ERROR_SERVER ? "red"
                : error == SpeechRecognizer.ERROR_RECOGNIZER_BUSY ? "ocupado" : "fallo";
            avisar("oido-error", dato("codigo", c));
        }
        @Override public void onResults(Bundle results) {
            escuchando = false;
            String oyo = mejor(results); long ya = android.os.SystemClock.uptimeMillis();
            if (VozPropia.es(oyo, ya) || !VozPropia.contesto(oyo, empezoVoz) && VozPropia.colaPrimera(oyo)) { Registro.i("VozNexa", "oído: eco de su propia voz, no se toma como pedido"); if (++ecos < 3) { empezar(); return; } tono(false); avisar("oido-error", dato("codigo", "silencio")); return; }
            ecos = 0; tono(false);
            if (EcoAyuda.pideAyuda(oyo, ya)) { Registro.i("VozNexa", "oído: se parece a su propio aviso de emergencia, solo se pregunta"); EcoAyuda.marca(oyo, ya); }
            avisar("oido-final", dato("texto", oyo));
        }
        @Override public void onPartialResults(Bundle partial) {
            String t = mejor(partial);
            if (!t.isEmpty()) avisar("oido-parcial", dato("texto", t));
        }
        @Override public void onEvent(int tipo, Bundle params) { }
    }

    // ── Varios ─────────────────────────────────────────────────────────────────
    /** Pantalla encendida mientras dura el modo conversación. */
    @JavascriptInterface
    public void pantallaEncendida(boolean encendida) {
        actividad.runOnUiThread(() -> {
            if (encendida) actividad.getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
            else actividad.getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        });
    }

    /** Abre una página de Lurveta en el navegador del teléfono. Solo lurveta.com: la app no abre otros sitios. */
    @JavascriptInterface
    public boolean abrir(String url) {
        try {
            Uri u = Uri.parse(url);
            String host = u.getHost();
            if (!"https".equals(u.getScheme()) || host == null || !(host.equals("lurveta.com") || host.equals("www.lurveta.com"))) return false;
            Intent i = new Intent(Intent.ACTION_VIEW, u);
            i.addCategory(Intent.CATEGORY_BROWSABLE);
            ComponentName quien = i.resolveActivity(actividad.getPackageManager());
            if (quien == null) return false;
            actividad.runOnUiThread(() -> actividad.startActivity(i));
            return true;
        } catch (Exception e) { return false; }
    }

    /** La app pasa a segundo plano: ni micrófono abierto ni Nexa hablando. No toca una petición de permiso en curso
     *  (el diálogo del permiso también pausa la actividad). */
    void pausar() {
        if (vozLista) tts.stop();
        if (oido != null && escuchando) { escuchando = false; try { oido.cancel(); } catch (Exception ignorada) { /* ya estaba parado */ } }
    }

    void cerrar() {
        try { tts.shutdown(); } catch (Exception ignorada) { /* al salir */ }
        if (oido != null) { try { oido.destroy(); } catch (Exception ignorada) { /* al salir */ } oido = null; }
    }
}
