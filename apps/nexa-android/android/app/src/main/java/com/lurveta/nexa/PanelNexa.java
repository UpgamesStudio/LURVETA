package com.lurveta.nexa;

import android.Manifest;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.graphics.PixelFormat;
import android.graphics.drawable.GradientDrawable;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;
import android.speech.RecognitionListener;
import android.speech.RecognizerIntent;
import android.speech.SpeechRecognizer;
import android.speech.tts.TextToSpeech;
import android.speech.tts.UtteranceProgressListener;
import android.text.Editable;
import android.text.InputType;
import android.text.TextUtils;
import android.text.TextWatcher;
import android.util.DisplayMetrics;
import android.util.Log;
import android.view.Gravity;
import android.view.KeyEvent;
import android.view.MotionEvent;
import android.view.View;
import android.view.ViewConfiguration;
import android.view.WindowInsets;
import android.view.WindowManager;
import android.view.accessibility.AccessibilityManager;
import android.view.inputmethod.EditorInfo;
import android.view.inputmethod.InputMethodManager;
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
    private boolean escribiendo;        // la persona está escribiendo: ni escucha, ni habla, ni se cierra sola
    private boolean teclado;            // el teclado está a la vista
    private String resto = "";          // lo que quedó sin decir de un texto largo: se dice con «sigue»
    private String ultimoDicho = "";    // lo último que Nexa dijo en voz alta, para no tomar su propio eco como un pedido
    private long calloEn;               // cuándo terminó de decirlo
    private WindowManager.LayoutParams pBoton, pPanel;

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

    /** ¿Puede oír algo sin que salga del teléfono? Solo con reconocimiento de voz dentro del propio teléfono (Android 12 o más nuevo). */
    boolean oyeEnSecreto() {
        return Build.VERSION.SDK_INT >= 31 && SpeechRecognizer.isOnDeviceRecognitionAvailable(s) && s.checkSelfPermission(Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED;
    }

    /**
     * Pregunta algo cuya respuesta no se muestra, no se registra ni sale del teléfono (el PIN del bloqueo). Usa solo el
     * reconocimiento de voz del propio teléfono; si no lo hay, entrega null sin preguntar. Entrega "" si no oyó nada.
     */
    void preguntarEnSecreto(final String texto, final Oido r) {
        ui.post(() -> {
            if (!oyeEnSecreto()) { r.dicho(null); return; }
            ui.removeCallbacks(autoCierre);
            alOir = null;
            soltarPanel();                       // nada de panel sobre el teclado del PIN: una nota arriba y la voz
            notar(texto);
            hablar(texto, () -> {
                EscuchaNexa.pausa(true);
                try {
                    final SpeechRecognizer sr = SpeechRecognizer.createOnDeviceSpeechRecognizer(s);
                    final boolean[] listo = { false };
                    final Oido fin = t -> { if (listo[0]) return; listo[0] = true; try { sr.destroy(); } catch (Exception ignorada) { /* ya destruido */ } notar(t == null || t.isEmpty() ? "No te escuché." : "••••"); EscuchaNexa.pausa(false); ui.postDelayed(quitaNota, 2500); r.dicho(t); };
                    sr.setRecognitionListener(new RecognitionListener() {
                        @Override public void onReadyForSpeech(Bundle b) { notar("Te escucho…"); }
                        @Override public void onBeginningOfSpeech() { }
                        @Override public void onRmsChanged(float v) { }
                        @Override public void onBufferReceived(byte[] b) { }
                        @Override public void onEndOfSpeech() { }
                        @Override public void onEvent(int t, Bundle b) { }
                        @Override public void onPartialResults(Bundle b) { }                 // nada a medias: no se muestra ni un dígito
                        @Override public void onResults(Bundle b) { fin.dicho(primero(b)); }
                        @Override public void onError(int e) { fin.dicho(""); }
                    });
                    sr.startListening(new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH)
                        .putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
                        .putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, false)
                        .putExtra(RecognizerIntent.EXTRA_PREFER_OFFLINE, true)
                        .putExtra(RecognizerIntent.EXTRA_CALLING_PACKAGE, s.getPackageName()));
                    ui.postDelayed(() -> fin.dicho(""), 14000);
                } catch (Exception e) {
                    EscuchaNexa.pausa(false);
                    r.dicho(null);
                }
            });
        });
    }

    /** Dice algo en voz alta (y lo muestra) sin esperar respuesta. */
    void anunciar(final String texto) {
        ui.post(() -> {
            ui.removeCallbacks(autoCierre);
            alOir = null;
            if (bloqueada()) { soltarPanel(); notar(texto); hablar(texto, () -> ui.postDelayed(quitaNota, 2500)); return; }
            if (panel == null) armar();
            avisar(texto, () -> ui.postDelayed(autoCierre, 2500));
        });
    }

    private final Runnable autoCierre = () -> { if (!escribiendo) cerrar(); };
    // Al terminar de hablar espera un momento antes de seguir: si escucha enseguida, oye el final de su propia voz
    private final Runnable finDeVoz = () -> { Runnable r = alCallar; alCallar = null; calloEn = SystemClock.uptimeMillis(); EscuchaNexa.pausa(false); if (r != null) ui.postDelayed(r, 350); };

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
                final WindowManager.LayoutParams p = new WindowManager.LayoutParams(px(56), px(56), WindowManager.LayoutParams.TYPE_ACCESSIBILITY_OVERLAY,
                    WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE | WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN, PixelFormat.TRANSLUCENT);
                p.gravity = Gravity.TOP | Gravity.START;
                pBoton = p;
                colocarBoton();
                // Se puede arrastrar con el dedo a donde estorbe menos. Arrastrar no cuenta como toque.
                final int holgura = ViewConfiguration.get(s).getScaledTouchSlop();
                v.setOnTouchListener(new View.OnTouchListener() {
                    float x0, y0; int px0, py0; boolean arrastra;
                    @Override public boolean onTouch(View w, MotionEvent e) {
                        switch (e.getActionMasked()) {
                            case MotionEvent.ACTION_DOWN: x0 = e.getRawX(); y0 = e.getRawY(); px0 = p.x; py0 = p.y; arrastra = false; return true;
                            case MotionEvent.ACTION_MOVE: {
                                float dx = e.getRawX() - x0, dy = e.getRawY() - y0;
                                if (!arrastra && Math.hypot(dx, dy) > holgura) arrastra = true;
                                if (arrastra) {
                                    int[] libre = libre();
                                    p.x = Math.max(0, Math.min(libre[0], px0 + (int) dx));
                                    p.y = Math.max(0, Math.min(libre[1], py0 + (int) dy));
                                    try { wm.updateViewLayout(w, p); } catch (Exception ignorada) { /* ya no está */ }
                                }
                                return true;
                            }
                            case MotionEvent.ACTION_UP:
                                if (!arrastra) { w.performClick(); return true; }
                                // sin break: soltar tras arrastrar guarda el sitio, igual que si Android corta el gesto
                            case MotionEvent.ACTION_CANCEL:
                                if (arrastra) { int[] libre = libre(); Ajustes.flotanteEn(s, libre[0] > 0 ? p.x / (float) libre[0] : 1f, libre[1] > 0 ? p.y / (float) libre[1] : 0.5f); Log.i(TAG, "boton: movido a " + p.x + "," + p.y); }
                                arrastra = false;
                                return true;
                            default: return false;
                        }
                    }
                });
                wm.addView(v, p);
                boton = v;
            } catch (Exception e) { Log.w(TAG, "sin botón flotante", e); }
        });
    }

    // Espacio por el que puede moverse el botón: la pantalla menos su tamaño
    private int[] libre() {
        DisplayMetrics dm = s.getResources().getDisplayMetrics();
        return new int[] { Math.max(0, dm.widthPixels - px(56)), Math.max(0, dm.heightPixels - px(56)) };
    }

    // El sitio guardado es una fracción de ese espacio: al girar la pantalla el botón sigue dentro
    private void colocarBoton() {
        if (pBoton == null) return;
        int[] libre = libre();
        float fx = Ajustes.flotanteX(s), fy = Ajustes.flotanteY(s);
        pBoton.x = fx < 0 ? Math.max(0, libre[0] - px(8)) : Math.round(Math.max(0f, Math.min(1f, fx)) * libre[0]);
        pBoton.y = fy < 0 ? libre[1] / 2 : Math.round(Math.max(0f, Math.min(1f, fy)) * libre[1]);
    }

    /** La pantalla giró o cambió de tamaño: el botón vuelve a su sitio dentro de ella y el panel toma el ancho nuevo. */
    void recolocar() {
        ui.post(() -> {
            try {
                if (boton != null && pBoton != null) { colocarBoton(); wm.updateViewLayout(boton, pBoton); int[] l = libre(); Log.i(TAG, "boton: recolocado en " + pBoton.x + "," + pBoton.y + " de " + l[0] + "x" + l[1]); }
                if (panel != null && pPanel != null) { pPanel.width = s.getResources().getDisplayMetrics().widthPixels - px(24); wm.updateViewLayout(panel, pPanel); }
            } catch (Exception ignorada) { /* ya no están */ }
        });
    }

    // ── Sobre la pantalla de bloqueo ────────────────────────────────────────────
    // Ahí el panel taparía el teclado del PIN y se quedaría con lo que se teclea. Nexa habla y deja una nota arriba,
    // que no se puede tocar ni recibe teclas.
    private TextView nota;
    private final Runnable quitaNota = () -> { quitar(nota); nota = null; };

    private boolean bloqueada() {
        android.app.KeyguardManager km = (android.app.KeyguardManager) s.getSystemService(Context.KEYGUARD_SERVICE);
        return km != null && km.isKeyguardLocked();
    }

    private void soltarPanel() {
        if (panel == null) return;
        if (oido != null) { try { oido.cancel(); } catch (Exception ignorada) { /* nada que cancelar */ } }
        quitar(panel);
        panel = null; estado = null; campo = null;
        escribiendo = false; teclado = false;
    }

    private void notar(String t) {
        ui.removeCallbacks(quitaNota);
        try {
            if (nota == null) {
                TextView v = new TextView(s);
                v.setTextColor(0xFFEDEAF5);
                v.setTextSize(14);
                v.setPadding(px(16), px(10), px(16), px(10));
                v.setBackground(fondo(0xF2121018, 18, 0x55B3A8FF));
                WindowManager.LayoutParams p = new WindowManager.LayoutParams(s.getResources().getDisplayMetrics().widthPixels - px(48), WindowManager.LayoutParams.WRAP_CONTENT,
                    WindowManager.LayoutParams.TYPE_ACCESSIBILITY_OVERLAY, WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE | WindowManager.LayoutParams.FLAG_NOT_TOUCHABLE | WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN, PixelFormat.TRANSLUCENT);
                p.gravity = Gravity.TOP | Gravity.CENTER_HORIZONTAL;
                p.y = px(36);
                wm.addView(v, p);
                nota = v;
            }
            nota.setText("Nexa · " + t);
        } catch (Exception e) {
            nota = null;
        }
    }

    /** Mientras se toma una captura de la pantalla, Nexa no sale en ella. */
    void esconder(final boolean si) {
        ui.post(() -> {
            try {
                if (boton != null) boton.setVisibility(si ? View.INVISIBLE : View.VISIBLE);
                if (panel != null) panel.setVisibility(si ? View.INVISIBLE : View.VISIBLE);
                if (nota != null) nota.setVisibility(si ? View.INVISIBLE : View.VISIBLE);
            } catch (Exception ignorada) { /* ya no estaban */ }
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
            campo.setHint("Escribe aquí");
            campo.setEllipsize(TextUtils.TruncateAt.END);
            // Al tocar el campo o teclear, Nexa deja de escuchar y de hablar hasta que se envíe o se cierre el teclado
            campo.setOnTouchListener((v, e) -> { if (e.getActionMasked() == MotionEvent.ACTION_UP) escribir(); return false; });
            campo.addTextChangedListener(new TextWatcher() {
                @Override public void beforeTextChanged(CharSequence c, int a, int b, int d) { }
                @Override public void onTextChanged(CharSequence c, int a, int b, int d) { if (c.length() > 0 && campo != null && campo.hasFocus()) escribir(); }
                @Override public void afterTextChanged(Editable e) { }
            });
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
            hablar.setOnClickListener(v -> { escribiendo = false; ocultarTeclado(); fallos = 0; escuchar(); });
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
            pPanel = p;
            escribiendo = false; teclado = false;
            if (Build.VERSION.SDK_INT >= 30) {
                // El teclado no debe tapar el panel: cuando aparece, el panel sube lo que el teclado le pisa
                caja.setOnApplyWindowInsetsListener((v, in) -> {
                    boolean visible = in.isVisible(WindowInsets.Type.ime());
                    int pisa = in.getInsets(WindowInsets.Type.ime()).bottom;
                    if (visible && pisa > 0) { p.y += pisa + px(10); actualizarPanel(); }
                    else if (!visible && teclado) { p.y = px(28); actualizarPanel(); tecladoCerrado(); }
                    if (visible != teclado) Log.i(TAG, "panel: teclado " + (visible ? "abierto" : "cerrado") + ", panel a " + p.y + " px del borde");
                    teclado = visible;
                    return in;
                });
            }
            wm.addView(caja, p);
            panel = caja;
            return true;
        } catch (Exception e) {
            Log.w(TAG, "sin panel", e);
            panel = null;
            return false;
        }
    }

    private void actualizarPanel() {
        try { if (panel != null && pPanel != null) wm.updateViewLayout(panel, pPanel); } catch (Exception ignorada) { /* ya no está */ }
    }

    // La persona empezó a escribir: Nexa calla, deja de escuchar y no cierra el panel
    private void escribir() {
        if (escribiendo || panel == null) return;
        escribiendo = true;
        Log.i(TAG, "panel: escribiendo, la escucha se pausa");
        ui.removeCallbacks(autoCierre);
        ui.removeCallbacks(finDeVoz);
        alCallar = null;
        alOir = null;
        if (oido != null) { try { oido.cancel(); } catch (Exception ignorada) { /* nada que cancelar */ } }
        if (voz != null) { try { voz.stop(); } catch (Exception ignorada) { /* nada sonando */ } }
        EscuchaNexa.pausa(true);
        decir("Escribe y toca Enviar.");
    }

    // Cerró el teclado sin escribir nada: la escucha vuelve sola. Con algo escrito, espera a que lo envíe.
    private void tecladoCerrado() {
        if (!escribiendo || campo == null) return;
        if (!campo.getText().toString().trim().isEmpty()) return;
        escribiendo = false;
        Log.i(TAG, "panel: teclado cerrado, vuelve la escucha");
        fallos = 0;
        escuchar();
    }

    private void ocultarTeclado() {
        try {
            InputMethodManager imm = (InputMethodManager) s.getSystemService(Context.INPUT_METHOD_SERVICE);
            if (imm != null && campo != null) imm.hideSoftInputFromWindow(campo.getWindowToken(), 0);
        } catch (Exception ignorada) { /* sin teclado */ }
    }

    // ¿Lo que se oyó es la propia voz de Nexa? Pasa si el micrófono alcanza a oír el final de lo que ella dijo.
    private boolean esEco(String oido) {
        String a = Parecido.llano(oido), b = Parecido.llano(ultimoDicho);
        if (a.isEmpty() || b.isEmpty() || SystemClock.uptimeMillis() - calloEn > 9000) return false;
        if (!(" " + b + " ").contains(" " + a + " ")) return false;
        return a.split(" ").length >= 3 || b.endsWith(a) || b.equals(a);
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
            escribiendo = false; teclado = false;
            EscuchaNexa.pausa(false);
        });
    }

    /** Lo que se pidió (escrito, dictado o tras decir «nexa»). El panel se aparta mientras Nexa trabaja. */
    void enviar(final String texto) {
        ui.post(() -> {
            String t = texto == null ? "" : texto.trim();
            if (t.isEmpty()) return;
            if (!resto.isEmpty() && Parecido.llano(t).matches("(?:si )?(?:sigue|siga|continua|continue|el resto|lo demas|sigue leyendo|lee mas|mas|que mas|dale|si)(?: por favor| porfa)?")) {
                final String parte = resto;
                ui.removeCallbacks(autoCierre);
                hablar(parte, () -> { if (!resto.isEmpty() && panel != null) escuchar(); else ui.postDelayed(autoCierre, 6000); });
                return;
            }
            resto = "";
            s.paraPanel = true;
            if (!s.pedir(t)) { if (panel == null) armar(); avisar("Sigo con lo anterior. Espera un momento.", null); return; }
            Log.i(TAG, "panel: pedido aceptado");
            quitar(panel);
            panel = null; estado = null; campo = null;
            escribiendo = false; teclado = false;
        });
    }

    /** Lo que resultó: se muestra y se dice en voz alta. */
    void resultado(final JSONObject r) {
        ui.post(() -> {
            String t = frase(r);
            // Sobre la pantalla de bloqueo el panel taparía el teclado del PIN: Nexa habla y deja solo una nota arriba
            if (bloqueada() && !r.optBoolean("espera")) { soltarPanel(); notar(t); fallos = 0; hablar(t, () -> ui.postDelayed(quitaNota, 3500)); return; }
            boolean visto = panel != null || armar();
            if (visto) decir(t);
            ui.removeCallbacks(autoCierre);
            fallos = 0;
            // Si Nexa preguntó algo («¿a cuál?», «dime qué le escribo»), vuelve a escuchar sola al terminar de hablar
            final boolean pregunta = r.optBoolean("espera");
            hablar(t, () -> { if ((pregunta || !resto.isEmpty()) && panel != null) escuchar(); else ui.postDelayed(autoCierre, 6000); });
        });
    }

    /**
     * Lo que se dice: solo el resultado, no la bitácora. Si Nexa dejó un mensaje, ese; si algo falló, lo que falló
     * (nunca «Hecho» delante de un fallo); si todo salió, lo último que hizo.
     */
    static String frase(JSONObject r) {
        String codigo = r.optString("codigo"), mensaje = r.optString("mensaje").trim();
        if ("SIN_CEREBRO".equals(codigo)) return "Todavía no puedo pensar los pasos por mi cuenta. Esa parte va en el servidor de Lurveta.";
        String ultimo = "", fallo = "";
        JSONArray pasos = r.optJSONArray("pasos");
        for (int i = 0; pasos != null && i < pasos.length(); i++) {
            JSONObject o = pasos.optJSONObject(i);
            String p = o == null ? "" : o.optString("texto").trim();
            if (p.isEmpty()) continue;
            if (!o.optBoolean("ok", true)) fallo = p;
            ultimo = p;
        }
        String t;
        if (!mensaje.isEmpty()) t = mensaje;
        else if (!r.optBoolean("ok")) t = !fallo.isEmpty() ? fallo : !ultimo.isEmpty() ? ultimo : "No pude terminar.";
        else t = ultimo.isEmpty() ? "Hecho." : ultimo;
        t = t.replaceAll("[*#`_]+", "").replaceAll("[ \\t]+", " ").replaceAll(" ?\\n ?", "\n").replaceAll("\\n{2,}", "\n\n").trim();
        return t.matches("(?s).*[.!?…»]$") ? t : t + ".";
    }

    private void hablar(String t, Runnable despues) {
        ui.removeCallbacks(finDeVoz);
        alCallar = despues;
        // Un texto largo se dice por partes: lo primero ahora y, si dices «sigue», lo demás
        String dicho = t;
        resto = "";
        int parrafo = t.indexOf("\n\n");
        if (parrafo > 20 && t.length() > 170) {                  // lo importante primero; el detalle, solo si lo pide
            dicho = t.substring(0, parrafo).trim() + " Di «sigue» para el detalle.";
            resto = t.substring(parrafo).trim();
        } else if (t.length() > 430) {
            int corte = Math.max(Math.max(t.lastIndexOf(". ", 400), t.lastIndexOf("? ", 400)), t.lastIndexOf("! ", 400));
            if (corte < 120) corte = t.lastIndexOf(' ', 400);
            if (corte < 120) corte = 400;
            dicho = t.substring(0, corte + 1).trim() + " Di «sigue» para oír el resto.";
            resto = t.substring(corte + 1).trim();
        }
        ultimoDicho = dicho;
        // tiempo de sobra para decirlo, por si el motor de voz nunca avisa que terminó (o lo lee TalkBack)
        long tope = 1500 + dicho.length() * 85L;
        EscuchaNexa.pausa(true);
        if (voz == null || !vozLista || dicho.isEmpty() || conTalkBack()) { ui.postDelayed(finDeVoz, conTalkBack() ? tope : 400); return; }
        if (voz.speak(dicho, TextToSpeech.QUEUE_FLUSH, null, "nexa") != TextToSpeech.SUCCESS) { ui.postDelayed(finDeVoz, 400); return; }
        ui.postDelayed(finDeVoz, tope + 4000);
    }

    // No escuchó nada: lo dice, vuelve a intentar una vez y después se cierra sola
    private void noEscuche(boolean sinPermiso) {
        if (escribiendo) return;
        if (sinPermiso) { avisar("Android no me deja usar el micrófono desde aquí. Abre Nexa y permite el micrófono.", () -> ui.postDelayed(autoCierre, 8000)); return; }
        if (++fallos < 2) avisar("No te escuché. Dime otra vez.", this::escuchar);
        else avisar("No te escuché. Cuando quieras, di nexa o toca el botón.", () -> ui.postDelayed(autoCierre, 4000));
    }

    // ── Dictado dentro del panel ────────────────────────────────────────────────
    private void escuchar() {
        if (escribiendo) return;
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
                    @Override public void onPartialResults(Bundle b) { String t = primero(b); if (!t.isEmpty() && !esEco(t)) decir(t); }
                    @Override public void onResults(Bundle b) {
                        String t = primero(b);
                        if (escribiendo) return;
                        // Se oyó a sí misma: no es un pedido. Sigue escuchando sin decir nada más.
                        if (esEco(t)) { Log.i(TAG, "panel: eco de su propia voz, no se toma como pedido"); if (++fallos < 3) escuchar(); else ui.postDelayed(autoCierre, 4000); return; }
                        if (alOir != null) { Oido r = alOir; alOir = null; if (!t.isEmpty()) decir(t); r.dicho(t); return; }
                        if (t.isEmpty()) noEscuche(false); else { fallos = 0; decir(t); EscuchaNexa.pausa(false); enviar(t); }
                    }
                    @Override public void onError(int e) {
                        if (escribiendo) return;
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
