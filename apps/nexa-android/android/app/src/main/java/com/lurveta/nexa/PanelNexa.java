package com.lurveta.nexa;

import android.Manifest;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.graphics.PixelFormat;
import android.graphics.drawable.GradientDrawable;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.speech.RecognitionListener;
import android.speech.RecognizerIntent;
import android.speech.SpeechRecognizer;
import android.speech.tts.TextToSpeech;
import android.speech.tts.UtteranceProgressListener;
import android.text.InputType;
import android.util.Log;
import android.view.Gravity;
import android.view.KeyEvent;
import android.view.View;
import android.view.WindowManager;
import android.view.accessibility.AccessibilityManager;
import android.view.inputmethod.EditorInfo;
import android.widget.EditText;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.TextView;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.ArrayList;
import java.util.Locale;

// Nexa sobre las demás apps: un botón flotante y un panel pequeño para pedirle algo por voz o escrito sin abrir
// la app. Vive dentro del servicio de accesibilidad (ManosNexa), así que no necesita el permiso de «mostrar
// sobre otras apps». Todo esto corre en el hilo principal.
//
// Está pensado para usarse sin mirar la pantalla: todo lo que el panel muestra también se dice en voz alta (el
// resultado, y también cuando no escuchó, no entendió o algo falló), y cuando Nexa pregunta algo vuelve a
// escuchar sola. Con TalkBack encendido no usa su propia voz: el texto es una región viva y lo lee TalkBack,
// para que las dos voces no se pisen.
final class PanelNexa {
    private static final String TAG = "ManosNexa";
    private final ManosNexa s;
    private final WindowManager wm;
    private final Handler ui = new Handler(Looper.getMainLooper());
    private final float dp;
    private View boton, panel;
    private TextView estado;
    private EditText campo;
    private SpeechRecognizer oido;
    private TextToSpeech voz;
    private boolean vozLista;
    private Runnable alCallar;          // qué hacer cuando Nexa termine de hablar (volver a escuchar, cerrar)
    private int fallos;                 // veces seguidas que no escuchó nada
    private Oido alOir;                 // quién espera lo próximo que se oiga (una pregunta suelta), en vez de tomarlo como pedido

    interface Oido { void dicho(String texto); }

    /** Pregunta en voz alta y entrega lo que la persona conteste ("" si no se oyó nada). No lo trata como un pedido. */
    void preguntar(final String texto, final Oido r) {
        ui.post(() -> {
            ui.removeCallbacks(autoCierre);
            if (panel == null && !armar()) { r.dicho(""); return; }
            fallos = 0;
            alOir = r;
            avisar(texto, this::escuchar);
        });
    }

    /** Dice algo en voz alta (y lo muestra) sin esperar respuesta. */
    void anunciar(final String texto) {
        ui.post(() -> {
            ui.removeCallbacks(autoCierre);
            if (panel == null) armar();
            alOir = null;
            avisar(texto, () -> ui.postDelayed(autoCierre, 2500));
        });
    }

    private final Runnable autoCierre = this::cerrar;
    private final Runnable finDeVoz = () -> { Runnable r = alCallar; alCallar = null; EscuchaNexa.pausa(false); if (r != null) r.run(); };

    PanelNexa(ManosNexa servicio) {
        s = servicio;
        wm = (WindowManager) s.getSystemService(Context.WINDOW_SERVICE);
        dp = s.getResources().getDisplayMetrics().density;
        try {
            voz = new TextToSpeech(s, st -> {
                vozLista = st == TextToSpeech.SUCCESS;
                if (!vozLista) return;
                voz.setLanguage(new Locale("es", Locale.getDefault().getCountry()));
                voz.setOnUtteranceProgressListener(new UtteranceProgressListener() {
                    @Override public void onStart(String id) { }
                    @Override public void onDone(String id) { ui.removeCallbacks(finDeVoz); ui.post(finDeVoz); }
                    @Override public void onError(String id) { ui.removeCallbacks(finDeVoz); ui.post(finDeVoz); }
                });
            });
        } catch (Exception e) { voz = null; }
    }

    private int px(float v) { return (int) (v * dp); }

    private GradientDrawable fondo(int color, float radio, int borde) {
        GradientDrawable g = new GradientDrawable();
        g.setColor(color);
        g.setCornerRadius(radio * dp);
        if (borde != 0) g.setStroke(px(1), borde);
        return g;
    }

    private TextView pastilla(String texto, boolean fuerte) {
        TextView t = new TextView(s);
        t.setText(texto);
        t.setTextSize(13);
        t.setTextColor(fuerte ? 0xFF050506 : 0xFFEDEAF5);
        t.setPadding(px(14), px(9), px(14), px(9));
        t.setBackground(fondo(fuerte ? 0xFFF2A65A : 0x22FFFFFF, 18, 0));
        t.setFocusable(true);
        t.setMinHeight(px(40));
        t.setGravity(Gravity.CENTER);
        return t;
    }

    // ── Botón flotante ──────────────────────────────────────────────────────────
    void boton(boolean ver) {
        ui.post(() -> {
            if (!ver) { quitar(boton); boton = null; return; }
            if (boton != null) return;
            try {
                ImageView v = new ImageView(s);
                v.setImageResource(R.drawable.ic_lurveta_foreground);
                v.setBackground(fondo(0xF207070A, 28, 0x55F2A65A));
                v.setContentDescription("Hablar con Nexa");
                v.setOnClickListener(x -> abrir(true));
                WindowManager.LayoutParams p = new WindowManager.LayoutParams(px(56), px(56), WindowManager.LayoutParams.TYPE_ACCESSIBILITY_OVERLAY,
                    WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE | WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN, PixelFormat.TRANSLUCENT);
                p.gravity = Gravity.END | Gravity.CENTER_VERTICAL;
                p.x = px(8);
                wm.addView(v, p);
                boton = v;
            } catch (Exception e) { Log.w(TAG, "sin botón flotante", e); }
        });
    }

    private void quitar(View v) {
        if (v == null) return;
        try { wm.removeView(v); } catch (Exception ignorada) { /* ya no estaba */ }
    }

    // ── Panel ───────────────────────────────────────────────────────────────────
    void abrir(final boolean escuchar) {
        ui.post(() -> {
            ui.removeCallbacks(autoCierre);
            if (panel == null && !armar()) return;
            fallos = 0;
            if (escuchar) avisar("Dime", this::escuchar); else decir("¿Qué hago?");
        });
    }

    private boolean armar() {
        try {
            LinearLayout caja = new LinearLayout(s) {
                @Override public boolean dispatchKeyEvent(KeyEvent e) {
                    if (e.getKeyCode() == KeyEvent.KEYCODE_BACK) { if (e.getAction() == KeyEvent.ACTION_UP) cerrar(); return true; }
                    return super.dispatchKeyEvent(e);
                }
            };
            caja.setOrientation(LinearLayout.VERTICAL);
            caja.setPadding(px(18), px(14), px(14), px(14));
            caja.setBackground(fondo(0xF50F0E13, 24, 0x55B3A8FF));
            LinearLayout arriba = new LinearLayout(s);
            arriba.setGravity(Gravity.CENTER_VERTICAL);
            TextView marca = new TextView(s);
            marca.setText("NEXA");
            marca.setTextSize(11);
            marca.setLetterSpacing(0.16f);
            marca.setTextColor(0xFFB3A8FF);
            TextView x = pastilla("Cerrar", false);
            x.setContentDescription("Cerrar el panel de Nexa");
            x.setOnClickListener(v -> cerrar());
            arriba.addView(marca, new LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1));
            arriba.addView(x);
            estado = new TextView(s);
            estado.setTextColor(0xFFF4F1EC);
            estado.setTextSize(16);
            estado.setMaxLines(7);
            estado.setPadding(0, px(10), px(4), px(12));
            estado.setAccessibilityLiveRegion(View.ACCESSIBILITY_LIVE_REGION_POLITE);
            LinearLayout abajo = new LinearLayout(s);
            abajo.setGravity(Gravity.CENTER_VERTICAL);
            campo = new EditText(s);
            campo.setHint("Escribe lo que necesitas");
            campo.setHintTextColor(0xFF8E8880);
            campo.setTextColor(0xFFF4F1EC);
            campo.setTextSize(15);
            campo.setSingleLine(true);
            campo.setInputType(InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_FLAG_CAP_SENTENCES);
            campo.setImeOptions(EditorInfo.IME_ACTION_SEND);
            campo.setBackground(fondo(0x14FFFFFF, 18, 0));
            campo.setPadding(px(14), px(9), px(14), px(9));
            campo.setOnEditorActionListener((v, id, e) -> { enviar(campo.getText().toString()); return true; });
            TextView hablar = pastilla("Hablar", false), mandar = pastilla("Enviar", true);
            hablar.setContentDescription("Hablarle a Nexa");
            mandar.setContentDescription("Enviar lo escrito a Nexa");
            hablar.setOnClickListener(v -> { fallos = 0; escuchar(); });
            mandar.setOnClickListener(v -> enviar(campo.getText().toString()));
            LinearLayout.LayoutParams sep = new LinearLayout.LayoutParams(LinearLayout.LayoutParams.WRAP_CONTENT, LinearLayout.LayoutParams.WRAP_CONTENT);
            sep.setMarginStart(px(8));
            abajo.addView(campo, new LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1));
            abajo.addView(hablar, sep);
            abajo.addView(mandar, sep);
            caja.addView(arriba);
            caja.addView(estado);
            caja.addView(abajo);
            WindowManager.LayoutParams p = new WindowManager.LayoutParams(s.getResources().getDisplayMetrics().widthPixels - px(24), WindowManager.LayoutParams.WRAP_CONTENT,
                WindowManager.LayoutParams.TYPE_ACCESSIBILITY_OVERLAY, WindowManager.LayoutParams.FLAG_NOT_TOUCH_MODAL | WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN, PixelFormat.TRANSLUCENT);
            p.gravity = Gravity.BOTTOM | Gravity.CENTER_HORIZONTAL;
            p.y = px(28);
            p.softInputMode = WindowManager.LayoutParams.SOFT_INPUT_ADJUST_RESIZE;
            wm.addView(caja, p);
            panel = caja;
            return true;
        } catch (Exception e) {
            Log.w(TAG, "sin panel", e);
            panel = null;
            return false;
        }
    }

    private void decir(String t) {
        if (estado != null) estado.setText(t);
    }

    /** Muestra y dice en voz alta; `despues` corre cuando termina de hablar. */
    private void avisar(String t, Runnable despues) {
        decir(t);
        hablar(t, despues);
    }

    private boolean conTalkBack() {
        AccessibilityManager am = (AccessibilityManager) s.getSystemService(Context.ACCESSIBILITY_SERVICE);
        return am != null && am.isTouchExplorationEnabled();
    }

    void cerrar() {
        ui.post(() -> {
            ui.removeCallbacks(autoCierre);
            if (oido != null) { try { oido.cancel(); } catch (Exception ignorada) { /* nada que cancelar */ } }
            ui.removeCallbacks(finDeVoz);
            alCallar = null;
            alOir = null;
            if (voz != null) { try { voz.stop(); } catch (Exception ignorada) { /* nada sonando */ } }
            quitar(panel);
            panel = null; estado = null; campo = null;
            EscuchaNexa.pausa(false);
        });
    }

    /** Lo que se pidió (escrito, dictado o tras decir «nexa»). El panel se aparta mientras Nexa trabaja. */
    void enviar(final String texto) {
        ui.post(() -> {
            String t = texto == null ? "" : texto.trim();
            if (t.isEmpty()) return;
            s.paraPanel = true;
            if (!s.pedir(t)) { if (panel == null) armar(); avisar("Sigo con lo anterior. Espera un momento.", null); return; }
            Log.i(TAG, "panel: pedido aceptado");
            quitar(panel);
            panel = null; estado = null; campo = null;
        });
    }

    /** Lo que resultó: se muestra y se dice en voz alta. */
    void resultado(final JSONObject r) {
        ui.post(() -> {
            String t = frase(r);
            boolean visto = panel != null || armar();
            if (visto) decir(t);
            ui.removeCallbacks(autoCierre);
            fallos = 0;
            // Si Nexa preguntó algo («¿a cuál?», «dime qué le escribo»), vuelve a escuchar sola al terminar de hablar
            final boolean pregunta = r.optBoolean("espera");
            hablar(t, () -> { if (pregunta && panel != null) escuchar(); else ui.postDelayed(autoCierre, 6000); });
        });
    }

    static String frase(JSONObject r) {
        String codigo = r.optString("codigo"), mensaje = r.optString("mensaje").trim();
        if ("SIN_CEREBRO".equals(codigo)) return "Todavía no puedo pensar los pasos por mi cuenta. Esa parte va en el servidor de Lurveta.";
        StringBuilder b = new StringBuilder(mensaje.isEmpty() ? (r.optBoolean("ok") ? "Hecho." : "No pude terminar.") : mensaje);
        JSONArray pasos = r.optJSONArray("pasos");
        for (int i = 0; pasos != null && i < pasos.length(); i++) {
            String p = pasos.optJSONObject(i) == null ? "" : pasos.optJSONObject(i).optString("texto");
            if (!p.isEmpty()) b.append(i == 0 ? " " : ". ").append(p);
        }
        return b.toString().replaceAll("[*#`_]+", "").replaceAll("\\s+", " ").trim();
    }

    private void hablar(String t, Runnable despues) {
        ui.removeCallbacks(finDeVoz);
        alCallar = despues;
        String dicho = t.length() > 700 ? t.substring(0, 700) : t;
        // tiempo de sobra para decirlo, por si el motor de voz nunca avisa que terminó (o lo lee TalkBack)
        long tope = 1500 + dicho.length() * 85L;
        EscuchaNexa.pausa(true);
        if (voz == null || !vozLista || dicho.isEmpty() || conTalkBack()) { ui.postDelayed(finDeVoz, conTalkBack() ? tope : 400); return; }
        if (voz.speak(dicho, TextToSpeech.QUEUE_FLUSH, null, "nexa") != TextToSpeech.SUCCESS) { ui.postDelayed(finDeVoz, 400); return; }
        ui.postDelayed(finDeVoz, tope + 4000);
    }

    // No escuchó nada: lo dice, vuelve a intentar una vez y después se cierra sola
    private void noEscuche(boolean sinPermiso) {
        if (sinPermiso) { avisar("Android no me deja usar el micrófono desde aquí. Abre Nexa y permite el micrófono.", () -> ui.postDelayed(autoCierre, 8000)); return; }
        if (++fallos < 2) avisar("No te escuché. Dime otra vez.", this::escuchar);
        else avisar("No te escuché. Cuando quieras, di nexa o toca el botón.", () -> ui.postDelayed(autoCierre, 4000));
    }

    // ── Dictado dentro del panel ────────────────────────────────────────────────
    private void escuchar() {
        if (panel == null && !armar()) return;
        ui.removeCallbacks(autoCierre);
        if (s.checkSelfPermission(Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED) { avisar("Para hablarme desde aquí, abre Nexa una vez y permite el micrófono. Mientras tanto puedes escribir.", () -> ui.postDelayed(autoCierre, 10000)); return; }
        if (!SpeechRecognizer.isRecognitionAvailable(s)) { avisar("Este teléfono no tiene activo el reconocimiento de voz. Puedes escribir.", () -> ui.postDelayed(autoCierre, 10000)); return; }
        EscuchaNexa.pausa(true);
        ui.removeCallbacks(finDeVoz);
        alCallar = null;
        if (voz != null) voz.stop();
        try {
            if (oido == null) {
                oido = SpeechRecognizer.createSpeechRecognizer(s);
                oido.setRecognitionListener(new RecognitionListener() {
                    @Override public void onReadyForSpeech(Bundle b) { decir("Te escucho…"); }
                    @Override public void onBeginningOfSpeech() { }
                    @Override public void onRmsChanged(float v) { }
                    @Override public void onBufferReceived(byte[] b) { }
                    @Override public void onEndOfSpeech() { }
                    @Override public void onEvent(int t, Bundle b) { }
                    @Override public void onPartialResults(Bundle b) { String t = primero(b); if (!t.isEmpty()) decir(t); }
                    @Override public void onResults(Bundle b) {
                        String t = primero(b);
                        if (alOir != null) { Oido r = alOir; alOir = null; if (!t.isEmpty()) decir(t); r.dicho(t); return; }
                        if (t.isEmpty()) noEscuche(false); else { fallos = 0; decir(t); EscuchaNexa.pausa(false); enviar(t); }
                    }
                    @Override public void onError(int e) {
                        if (alOir != null) { Oido r = alOir; alOir = null; r.dicho(""); return; }
                        if (panel != null) noEscuche(e == SpeechRecognizer.ERROR_INSUFFICIENT_PERMISSIONS); else EscuchaNexa.pausa(false);
                    }
                });
            }
            oido.cancel();
            oido.startListening(new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH)
                .putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
                .putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, true)
                // se da por terminado tras 1,5 s sin palabras, y entonces se envía solo (el reconocedor puede usar su propio tiempo)
                .putExtra(RecognizerIntent.EXTRA_SPEECH_INPUT_COMPLETE_SILENCE_LENGTH_MILLIS, 1500L)
                .putExtra(RecognizerIntent.EXTRA_SPEECH_INPUT_POSSIBLY_COMPLETE_SILENCE_LENGTH_MILLIS, 1500L)
                .putExtra(RecognizerIntent.EXTRA_CALLING_PACKAGE, s.getPackageName()));
        } catch (Exception e) {
            avisar("No pude usar el micrófono. Puedes escribir.", () -> ui.postDelayed(autoCierre, 8000));
        }
    }

    static String primero(Bundle b) {
        ArrayList<String> l = b == null ? null : b.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION);
        return l == null || l.isEmpty() || l.get(0) == null ? "" : l.get(0).trim();
    }

    void destruir() {
        ui.removeCallbacksAndMessages(null);
        quitar(panel); quitar(boton);
        panel = null; boton = null;
        if (oido != null) { try { oido.destroy(); } catch (Exception ignorada) { /* ya destruido */ } oido = null; }
        if (voz != null) { try { voz.shutdown(); } catch (Exception ignorada) { /* ya cerrado */ } voz = null; }
    }
}
