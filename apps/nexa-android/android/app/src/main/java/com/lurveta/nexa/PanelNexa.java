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
    private final Runnable autoCierre = this::cerrar;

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
                    @Override public void onDone(String id) { EscuchaNexa.pausa(false); }
                    @Override public void onError(String id) { EscuchaNexa.pausa(false); }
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
            decir(escuchar ? "Te escucho…" : "¿Qué hago?");
            if (escuchar) escuchar();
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
            x.setOnClickListener(v -> cerrar());
            arriba.addView(marca, new LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1));
            arriba.addView(x);
            estado = new TextView(s);
            estado.setTextColor(0xFFF4F1EC);
            estado.setTextSize(16);
            estado.setMaxLines(7);
            estado.setPadding(0, px(10), px(4), px(12));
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
            hablar.setOnClickListener(v -> escuchar());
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

    void cerrar() {
        ui.post(() -> {
            ui.removeCallbacks(autoCierre);
            if (oido != null) { try { oido.cancel(); } catch (Exception ignorada) { /* nada que cancelar */ } }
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
            if (!s.pedir(t)) { if (panel == null) armar(); decir("Sigo con lo anterior. Espera un momento o toca Parar."); return; }
            Log.i(TAG, "panel: pedido aceptado");
            quitar(panel);
            panel = null; estado = null; campo = null;
        });
    }

    /** Lo que resultó: se muestra y se dice en voz alta. */
    void resultado(final JSONObject r) {
        ui.post(() -> {
            String t = frase(r);
            if (panel == null && !armar()) return;
            decir(t);
            hablar(t);
            ui.removeCallbacks(autoCierre);
            ui.postDelayed(autoCierre, 14000);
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

    private void hablar(String t) {
        if (voz == null || !vozLista || t.isEmpty()) return;
        EscuchaNexa.pausa(true);
        voz.speak(t.length() > 700 ? t.substring(0, 700) : t, TextToSpeech.QUEUE_FLUSH, null, "nexa");
    }

    // ── Dictado dentro del panel ────────────────────────────────────────────────
    private void escuchar() {
        if (s.checkSelfPermission(Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED) { decir("Para hablarme desde aquí, abre Nexa una vez y permite el micrófono. Mientras tanto puedes escribir."); return; }
        if (!SpeechRecognizer.isRecognitionAvailable(s)) { decir("Este teléfono no tiene activo el reconocimiento de voz. Puedes escribir."); return; }
        EscuchaNexa.pausa(true);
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
                    @Override public void onResults(Bundle b) { String t = primero(b); if (t.isEmpty()) decir("No te escuché. Toca Hablar o escribe."); else { decir(t); enviar(t); } EscuchaNexa.pausa(false); }
                    @Override public void onError(int e) { decir(e == SpeechRecognizer.ERROR_INSUFFICIENT_PERMISSIONS ? "Android no me deja usar el micrófono desde aquí. Puedes escribir." : "No te escuché. Toca Hablar o escribe."); EscuchaNexa.pausa(false); }
                });
            }
            oido.cancel();
            oido.startListening(new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH)
                .putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
                .putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, true)
                .putExtra(RecognizerIntent.EXTRA_CALLING_PACKAGE, s.getPackageName()));
        } catch (Exception e) {
            decir("No pude usar el micrófono. Puedes escribir.");
            EscuchaNexa.pausa(false);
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
