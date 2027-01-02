package com.lurveta.nexa;

import static com.lurveta.nexa.Tema.*;

import android.graphics.Canvas;

import android.graphics.Paint;

import android.util.TypedValue;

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
    private AroBurbuja aro;             // la burbuja: el aro de Órbita, que con su forma dice qué pasa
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
    private long empezoVoz;             // en esta escucha, cuándo empezó a oír una voz; 0 si todavía no
    private WindowManager.LayoutParams pBoton, pPanel;
    // Conversación abierta: después de una orden Nexa escucha un pedido más sin que haya que decir «nexa»
    private static final long ABIERTA_FIJA_MS = 8000;
    /** Solo para las pruebas: otra espera de la conversación abierta (0 = la de siempre). */
    static volatile long pruebaAbiertaMs;
    private static long abiertaMs() { return pruebaAbiertaMs > 0 ? pruebaAbiertaMs : ABIERTA_FIJA_MS; }
    private static final String CIERRE = "(?:(?:no|ya|listo|ok|okay|bueno|vale|perfecto) )*(?:gracias|muchas gracias|mil gracias|eso es todo|eso era todo|nada mas|ya no mas|es todo|seria todo|chao|adios|hasta luego|ya|listo|ok|okay|vale|perfecto|no|nada)(?: (?:gracias|muchas gracias|eso es todo|nada mas|por ahora|nexa|chao))*";
    private boolean abierta;            // está oyendo ese pedido de más
    private long abiertaHasta;          // hasta cuándo espera que la persona empiece a hablar
    private boolean sonaba;             // había música o un video sonando antes de que Nexa hablara: ahí no se queda oyendo
    private long ultimoTono;
    private android.media.ToneGenerator tonos;
    private volatile boolean vigilando; // el micrófono vigila si le hablan encima mientras ella habla (experimental)
    private String parcial = "";        // lo último que el reconocedor mostró a medias
    private boolean sostenido;          // la persona mantiene presionada la burbuja: se escucha hasta que la suelte (punto 43)
    private boolean fueSostenida;       // este toque fue sostenerla: al soltarla no cuenta como toque
    private Sosten sosten;              // la burbuja grande, «‹ Cancelar» y la tarjeta de la pantalla 1-4
    private Oyendo oyendo;              // la hoja «Te escucho» de la pantalla 1-3, mientras oye
    private boolean otraVez;            // el oído se reabre dentro de la misma espera: sin repetir el tono
    private boolean callado;            // esta escucha va sin tonos ni «Te escucho…» (la cuenta atrás de la emergencia)
    private boolean oyePregunta;        // 0.6.10: esta escucha es la respuesta a una pregunta de verdad: lo que llegue va tal cual
    private boolean faltaTexto;         // 0.6.11: esa pregunta pide el texto de un mensaje: «gracias» ahí es parte del mensaje
    private boolean porVoz;             // 0.6.11: esta escucha la abrió «nexa» (puede ser un despertar falso): sin nada que oír, se cierra callada
    private boolean sinTonoFin;
    /** Solo en pruebas (lo fija PruebaOrden): el micrófono no se abre y lo oído llega por adb. */
    static volatile boolean pruebaOido;

    interface Oido { void dicho(String texto); }

    /** Pregunta en voz alta y entrega lo que la persona conteste ("" si no se oyó nada). No lo trata como un pedido. */
    void preguntar(final String texto, final Oido r) { preguntar(texto, r, null); }

    /** Con `t`, la pregunta sale en una tarjeta con sus botones; tocar uno vale por decir su respuesta. */
    void preguntar(final String texto, final Oido r, final Tarjeta t) {
        ui.post(() -> {
            ui.removeCallbacks(autoCierre);
            soltarOido();
            vestir(t);
            if (panel == null && !armar()) { r.dicho(""); return; }
            fallos = 0; preguntaAOscuras();
            // la pantalla de la llamada se quita en cuanto hay respuesta: debajo está la de Android, que hay que poder tocar
            alOir = t != null && (t.llamada || t.pagina != null) ? d -> { if (tarjeta == t) { quitar(panel); panel = null; estado = null; campo = null; tarjeta = null; } r.dicho(d); } : r;
            avisar(texto, this::escuchar);
        });
    }

    /** Con el celular en silencio: la página se pone sin voz y sin abrir el micrófono; solo valen sus botones. "" si nadie la tocó en `ms`. */
    void mostrar(final Tarjeta t, final long ms, final Oido r) {
        ui.post(() -> {
            ui.removeCallbacks(autoCierre);
            soltarOido(); alOir = null;
            vestir(t);
            if (panel == null && !armar()) { r.dicho(""); return; }
            fallos = 0;
            final boolean[] ya = { false };
            final Oido una = d -> { if (ya[0]) return; ya[0] = true; if (deHoja == r) tocarHoja = null; if (tarjeta == t) { quitar(panel); panel = null; estado = null; campo = null; tarjeta = null; } r.dicho(d == null ? "" : d); };
            deHoja = r; tocarHoja = una;
            Registro.i(TAG, "panel: muestra sin decir");
            ui.postDelayed(() -> una.dicho(""), ms);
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
            vestir(null);      // lo que sigue va en el panel de siempre, no en la tarjeta que hubiera
            quitarDial();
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

    /**
     * Muestra un aviso sin decirlo y escucha `ms` milisegundos por si la persona dice algo (la cuenta atrás de la emergencia:
     * «cancela»). Sin tonos. Sobre el bloqueo solo deja la nota: ahí no se abre el micrófono encima del teclado del PIN.
     */
    void oirCorto(final String texto, final long ms, final Oido r) {
        ui.post(() -> {
            vestir(null);      // lo que sigue va en el panel de siempre, no en la tarjeta que hubiera
            quitarDial();
            soltarOido();
            ui.removeCallbacks(autoCierre);
            ui.removeCallbacks(finDeVoz);
            alCallar = null;
            if (voz != null) { try { voz.stop(); } catch (Exception ignorada) { /* nada sonando */ } }
            final boolean[] ya = { false };
            final Oido una = t -> { if (ya[0]) return; ya[0] = true; r.dicho(t == null ? "" : t); };
            if (bloqueada() || (panel == null && !armar())) { soltarPanel(); notar(texto, ms + 1500); ui.postDelayed(() -> una.dicho(""), ms); return; }
            fallos = 0;
            alOir = una;
            callado = true; sinTonoFin = true;
            escuchar();
            decir(texto);
            ui.postDelayed(() -> {
                if (alOir == una) { alOir = null; sinTonoFin = false; if (oido != null) { try { oido.cancel(); } catch (Exception ignorada) { /* nada que cancelar */ } } EscuchaNexa.pausa(false); ui.postDelayed(autoCierre, 2500); }
                una.dicho("");
            }, ms);
        });
    }

    /**
     * Dice algo y, al terminar de decirlo, escucha `ms` milisegundos sin tonos por si la persona lo detiene («espera»).
     * Entrega lo que oyó, o "" si nadie dijo nada. Con `ms` en 0 solo avisa cuando terminó de hablar.
     * Sobre el bloqueo no escucha (ahí no se abre el micrófono encima del teclado del PIN): entrega null sin decir nada.
     */
    void decirYOir(final String texto, final long ms, final Oido r) { decirYOir(texto, ms, r, null); }
    /** tj: la hoja con que se muestra (2-1, «Antes de enviar»); null: el panel de siempre. */
    void decirYOir(final String texto, final long ms, final Oido r, final Tarjeta tj) {
        ui.post(() -> {
            vestir(tj);        // lo que sigue va en su hoja, o en el panel de siempre si no trae una
            soltarOido();
            ui.removeCallbacks(autoCierre);
            final boolean[] ya = { false };
            final Oido una = t -> { if (ya[0]) return; ya[0] = true; if (deHoja == r) tocarHoja = null; r.dicho(t); };
            // con su hoja, «Enviar ya» o «Espera» valen también mientras Nexa todavía lo está diciendo
            deHoja = r;
            tocarHoja = tj != null || ms != 0 ? una : null;      // con ms negativo no espera después de hablar, pero mientras lo dice sí se puede frenar
            if (bloqueada() || (panel == null && !armar())) { una.dicho(null); return; }
            fallos = 0;
            alOir = null;
            avisar(texto, (Entero) () -> {
                if (ms <= 0) { una.dicho(""); return; }
                alOir = una; parcial = "";
                callado = true; sinTonoFin = true;
                if (cuentaHoja != null) cuentaHoja.empezar();
                escuchar();
                ui.postDelayed(() -> {
                    String amedias = alOir == una && parcial != null ? parcial.trim() : ""; if (!amedias.isEmpty() && esEco(amedias, false)) amedias = ""; final String dicho = amedias;      // se acabó la cuenta y estaba diciendo algo: lo que alcanzó a oír cuenta, no es silencio
                    if (alOir == una) { alOir = null; sinTonoFin = false; if (oido != null) { try { oido.cancel(); } catch (Exception ignorada) { /* nada que cancelar */ } } EscuchaNexa.pausa(false); }
                    una.dicho(dicho);
                }, ms);
            });
        });
    }

    /** ¿Todavía lo está diciendo, o ya cuenta y oye por si dicen «espera»? Quien puso un plazo espera a que esto termine: la cuenta es de quien ya oyó todo. */
    boolean sigueAviso(final Oido r) { return deHoja == r && tocarHoja != null && (alCallar != null || cortado != null || alOir == tocarHoja); }

    /** La pregunta suelta que esperaba respuesta ya no vale: lo próximo que se oiga no es para ella. */
    void sueltaPregunta() { ui.post(() -> { if (alOir == null) return; Registro.i(TAG, "panel: suelta la pregunta de antes"); alOir = null; sinTonoFin = false; });  }

    /** Dice algo en voz alta (y lo muestra) sin esperar respuesta. */
    void anunciar(final String texto) { anunciar(texto, null); }

    /** 0.6.8: solo la voz, sin tarjeta y sin escuchar después (el mensaje del día va en su propio banner). */
    void decirSolo(final String texto) { ui.post(() -> { if (!enUso()) hablar(texto, null); }); }
    /** 0.6.8: se calla lo que decía con decirSolo (cerraron el banner). */
    void callarSolo() { ui.post(() -> { if (enUso()) return; try { if (voz != null) voz.stop(); } catch (Exception ignorada) { /* nada sonando */ } if (pruebaOido) Registro.i(TAG, "panel: se calla"); ui.removeCallbacks(finDeVoz); finDeVoz.run(); }); }

    void anunciar(final String texto, final Tarjeta t) { anunciar(texto, t, null); }
    /** `alTerminar`: lo dice entero, sin «sigue», y eso corre cuando terminó de decirlo (si otra cosa la corta, no corre). */
    void anunciar(final String texto, final Tarjeta t, final Runnable alTerminar) {
        ui.post(() -> {
            ui.removeCallbacks(autoCierre);
            soltarOido();
            alOir = null; escucha++;            // dice algo nuevo: lo que contesten ya no es de la conversación que se cerró
            vestir(t);
            if (bloqueada()) { soltarPanel(); notar(texto); hablar(texto, alTerminar == null ? () -> ui.postDelayed(quitaNota, 2500) : (Entero) () -> { ui.postDelayed(quitaNota, 2500); alTerminar.run(); }); return; }
            if (panel == null) armar();
            final Runnable cierra = () -> ui.postDelayed(autoCierre, t != null && t.cuido ? 60000 : t != null ? 20000 : 2500);
            avisar(texto, alTerminar == null ? cierra : (Entero) () -> { cierra.run(); alTerminar.run(); });    // un código se copia despacio: su hoja espera un minuto
        });
    }

    /** 0.7: una pregunta que ella empieza («la reunión se corrió, ¿la paso?»): la hace, y oye la respuesta sin que haya que decir «nexa». Si nadie contesta, no insiste ni suena: la hoja se queda un rato y el «nexa, sí» todavía vale. */
    void anunciarPregunta(final String texto, final Tarjeta t) {
        ui.post(() -> {
            if (t == null || bloqueada()) { anunciar(texto, t); return; }
            ui.removeCallbacks(autoCierre); soltarOido(); alOir = null; sinHoja(); vestir(t); if (panel == null) armar();
            callada = false; escucha++; fallos = 0; quedaHoja = t.cuido ? 60000 : 20000;      // la habían callado antes: esta es otra conversación, y lo que contesten cuenta
            avisar(texto, () -> { if (panel == null) return; oyePregunta = true; escuchar(); });
        });
    }
    private int quedaHoja;

    /** 0.7, lámina 10: oye encima de una pantalla propia de Nexa, sin taparla y sin decir nada antes. */
    void oyeSobre(final Tarjeta t) { ui.post(() -> { ui.removeCallbacks(autoCierre); soltarOido(); alOir = null; sinHoja(); vestir(t); if (panel == null && !armar()) return; fallos = 0; callada = false; otraVez = false; pidieron = true; empiezaYa(); oyePregunta = true; escuchar(); }); }
    /** La persona tocó algo en esa pantalla: se calla y deja de oír, sin sonido. */
    void callaSobre(final String nombre) { ui.post(() -> { if (tarjeta != null && nombre.equals(tarjeta.nombrePagina)) cerrarCallada(false); }); }

    /** 0.7: la página sola, sin voz: la app ya dijo la respuesta. */
    void ver(final Tarjeta t) { ui.post(() -> { if (bloqueada()) return; ui.removeCallbacks(autoCierre); vestir(t); if (panel == null) armar(); ui.postDelayed(autoCierre, 60000); }); }

    // Se cierra en el acto (ya está en el hilo de la interfaz). Si pasara por la cola, una orden nueva que llegara en ese
    // instante empezaría a hablar y el cierre atrasado le cortaría la frase y la dejaría sin escuchar la respuesta.
    private final Runnable autoCierre = () -> { if (esperaGuia()) return; if (!escribiendo) cerrarYa(false); };
    /** Con un paso de la guía a la vista la hoja no se va por tiempo: la persona está haciéndolo. */
    private boolean esperaGuia() { if (tarjeta == null || !tarjeta.guia || !GuiaNexa.activa()) return false; ui.postDelayed(this.autoCierre, 5000); return true; }
    // Al terminar de hablar espera un momento antes de seguir: si escucha enseguida, oye el final de su propia voz
    private final Runnable finDeVoz = () -> { if (diceAhora()) return; if (this.hz != null) this.hz.dijo(); vigilando = false; Runnable r = alCallar; alCallar = null; calloEn = SystemClock.uptimeMillis(); VozPropia.callo(calloEn); EscuchaNexa.pausa(false); if (r != null) { trasCallar = r; ui.postDelayed(r, 350); } };
    // Lo que seguía a la frase anterior (volver a escuchar, cerrarse): si Nexa empieza a decir otra cosa antes, ya no va
    private Runnable trasCallar;
    /** La callaron o la cerraron: lo que iba a decir enseguida («¿Necesitas algo más?», volver a oír) ya no va. */
    private void sinLoQueSeguia() { alCallar = null; ui.removeCallbacks(finDeVoz); if (trasCallar != null) { ui.removeCallbacks(trasCallar); trasCallar = null; } ui.removeCallbacks(abreConSonido); }
    private final Runnable abreConSonido = () -> { if (panel == null || escribiendo) return; abrirOido(suenaAlgo()); };

    // ── Conversación abierta ────────────────────────────────────────────────────
    private android.media.AudioManager audio() { return (android.media.AudioManager) s.getSystemService(Context.AUDIO_SERVICE); }
    // ¿Suena música o un video de OTRA app? La voz y los tonos de Nexa no cuentan (ver Sonido)
    private boolean suenaAlgo() { return Sonido.suenaOtraApp(s); }
    private boolean enLlamada() {
        try { android.media.AudioManager am = audio(); int m = am == null ? 0 : am.getMode(); return m == android.media.AudioManager.MODE_IN_CALL || m == android.media.AudioManager.MODE_IN_COMMUNICATION || m == android.media.AudioManager.MODE_RINGTONE; }
        catch (Exception e) { return false; }
    }

    // Un tono corto al abrir el oído y otro al cerrarlo: quien no mira la pantalla sabe cuándo puede hablar
    private boolean oyeBloqueada;      // empezó a oír con el celular bloqueado o apagado: nadie la ve, así que avisa con tonos
    private boolean pidieron;          // desde que la llamaron aceptó algún pedido: si luego nadie contesta, el fin sí suena

    // ── Oír a oscuras: un solo candado ──────────────────────────────────────────
    // Con la pantalla apagada nadie ve que oye, así que solo puede con un motivo de esta lista, y cada motivo vence solo. Todo lo que
    // abre el micrófono pasa por escuchar(), que pregunta aquí; y mientras oye, el vigía mira la pantalla y vuelve a preguntar cada
    // medio segundo, sin esperar el aviso de Android (a veces llega dos segundos tarde): si no hay motivo, o se acabó (colgaron,
    // venció, quedó mal puesto), lo cierra. Lo que se alcanzó a oír ya a oscuras se descarta: ni se hace ni se envía.
    private long oscuraHasta;          // la llamaron (o preguntó ella) con la pantalla ya apagada o el celular bloqueado: vence
    private String oscuraPor = "";
    private boolean claro;             // la conversación empezó con la pantalla a la vista: si se apaga, deja de oír
    private long claroUltimo;          // lo último que pasó en esa conversación
    private boolean vioLuz;            // desde que la llamaron, la pantalla estuvo encendida
    private long sostDesde, apagoEn;
    private long luzEn, parcialEn;     // la última vez que se vio la pantalla encendida, y la última palabra que se oyó
    private static final long VIGIA_MS = 500;
    private static final long OSCURA_LLAMADA = 180000, OSCURA_BLOQUEO = 45000, OSCURA_PREGUNTA = 60000;

    /** La llamaron (por su nombre o tocándola): desde aquí se cuenta si empezó a la vista o a oscuras. */
    void empieza() { ui.post(this::empiezaYa); }
    private void empiezaYa() {
        boolean ap = apagada(), bl = bloqueada(); long ahora = SystemClock.uptimeMillis();
        claro = !ap && !bl; claroUltimo = ahora; vioLuz = !ap; apagoEn = 0;
        oscuraHasta = claro ? 0 : ahora + OSCURA_LLAMADA; oscuraPor = ap ? "la llamaron con la pantalla apagada" : claro ? "" : "la llamaron con el celular bloqueado";
        oyeBloqueada = !claro;
    }
    private boolean claroVivo() { return claro && (s.ocupado() || SystemClock.uptimeMillis() - claroUltimo < 60000); }
    /** Preguntó ella sola y en voz alta con la pantalla ya apagada (un recordatorio, «¿estás bien?»): oye esa respuesta y nada más. */
    private void preguntaAOscuras() {
        if (!apagada() || claroVivo() || EmergenciaNexa.oyeAOscuras()) return;      // en la ayuda manda su propio plazo, no este
        long h = SystemClock.uptimeMillis() + OSCURA_PREGUNTA;
        if (h > oscuraHasta) { oscuraHasta = h; oscuraPor = "preguntó ella con la pantalla apagada"; }
        vioLuz = false;
    }
    /** El motivo vigente para oír con la pantalla apagada, o null si no hay ninguno. */
    private String motivoAOscuras() {
        long ahora = SystemClock.uptimeMillis();
        if (EmergenciaNexa.oyeAOscuras()) return "emergencia";
        if (sostenido && ahora - sostDesde < 60000) return "la persona sostiene la burbuja";
        if (soltoEn > 0 && ahora - soltoEn < SUELTA_MS + 500) return "lo que dijo sosteniendo la burbuja";      // el micrófono ya se cerró: solo llega el texto
        // Al acercar el teléfono a la cara la pantalla se apaga. Si solo lo dice el sonido y no hay llamada de verdad, vale un minuto
        if (enLlamada() && (s.enUnaLlamada() || apagoEn > 0 && ahora - apagoEn < 60000)) return "una llamada";
        return ahora < oscuraHasta ? oscuraPor : null;
    }
    /** Solo para las pruebas: el motivo que hay ahora. */
    String motivoDePrueba() { return "apagada=" + apagada() + " motivo=" + motivoAOscuras(); }
    private boolean oyendoYa() { String e = hz == null ? "" : hz.estado(); return "oyendo".equals(e) || "preguntando".equals(e); }
    private final Runnable vigia = this::vigilaOscuro;
    private void vigilaOscuro() {
        ui.removeCallbacks(vigia);
        boolean ap = apagada(), oye = oyendoYa();
        if (!ap) { vioLuz = true; apagoEn = 0; luzEn = SystemClock.uptimeMillis(); } else pasoAOscuras();
        if (claro && s.ocupado()) claroUltimo = SystemClock.uptimeMillis();
        if (ap && oye && motivoAOscuras() == null) { cierraAOscuras("panel: a oscuras y sin un motivo vigente, cierro el micrófono"); return; }
        if (oye || alCallar != null || s.ocupado()) ui.postDelayed(vigia, oye ? VIGIA_MS : 1500);
    }
    /** La pantalla pasó de encendida a apagada (lo dice Android o lo ve el vigía, lo que llegue primero). */
    private void pasoAOscuras() {
        if (!vioLuz) return;
        long ahora = SystemClock.uptimeMillis(); vioLuz = false; apagoEn = ahora; if (claro) claroUltimo = ahora;
        // La veía y la apagó: lo que valía por haberla llamado a oscuras se acaba. Bloqueado pero a la vista, vale un momento más
        if (oscuraHasta > 0) oscuraHasta = oscuraPor.endsWith("bloqueado") ? Math.min(oscuraHasta, ahora + OSCURA_BLOQUEO) : 0;
    }
    /** ¿Lo oído se dijo ya a oscuras, sin motivo para oír? Si la última palabra llegó con la pantalla todavía encendida, sí vale. */
    private boolean oidoAOscuras() { return apagada() && motivoAOscuras() == null && !(parcialEn > 0 && parcialEn <= luzEn); }
    private void cierraAOscuras(String porque) {
        Registro.i(TAG, porque);
        finCallado = false; tono(false, true); s.soltarEspera(); if (s.emergencia != null) s.emergencia.lineaLista();
        final Oido o = alOir; alOir = null; sinTonoFin = false; primeraMuda = false; trasNombre = false;
        oscuraHasta = 0; cerrarLaPersona();
        if (o != null) ui.post(() -> o.dicho(""));         // después de cerrar: si era de una emergencia, sigue con el próximo contacto
    }
    private boolean finCallado;        // la despertaron y nadie pidió nada (música, gente hablando): se cierra sin sonar
    private void tono(boolean abre) { tono(abre, false); }
    /** siempre: suena aunque los tonos estén apagados en los ajustes (el cierre en silencio tras no oír nada). */
    private void tono(boolean abre, boolean siempre) {
        if (!siempre && !Ajustes.sonidos(s)) return;
        Registro.i(TAG, abre ? "panel: tono de escucha" : "panel: tono de fin");
        ultimoTono = SystemClock.uptimeMillis();
        if (hz != null) { if (abre) hz.abrio(); else if (siempre && !finCallado) hz.fin(conTalkBack() || oyeBloqueada); return; }      // 0.6.9: las dos notas de Horizonte (sol y re) cuando el micrófono de verdad se abrió
        try {
            if (tonos == null) tonos = Sonido.tonos();
            if (tonos != null) tonos.startTone(abre ? android.media.ToneGenerator.TONE_PROP_BEEP : android.media.ToneGenerator.TONE_PROP_ACK, abre ? 80 : 120);
        } catch (Exception ignorada) { /* sin tonos en este teléfono */ }
    }

    /** Tras una orden, se queda oyendo un pedido más. Devuelve false si no conviene y el panel se cierra como siempre. */
    private boolean seguir() {
        String no = panel == null ? "sin panel" : escribiendo ? "está escribiendo" : !Ajustes.conversa(s) ? "apagada en los ajustes" : bloqueada() ? "pantalla bloqueada" : apagada() && motivoAOscuras() == null ? "pantalla apagada"
            : enLlamada() || s.marcando() ? "hay una llamada" : s.checkSelfPermission(Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED ? "sin micrófono" : null;
        if (no != null) { Registro.i(TAG, "conversación: no queda abierta, " + no); return false; }
        // Si sonaba algo de otra app antes de que ella hablara, o suena ahora, se mira otra vez un instante después antes
        // de darlo por música: así un sonido que justo se acaba no cierra la conversación
        if (sonaba || suenaAlgo()) {
            ui.removeCallbacks(abreConSonido); ui.postDelayed(abreConSonido, 700);
            return true;
        }
        abrirOido(false);
        return true;
    }

    // Con música o un video sonando también se queda oyendo: baja un momento lo que suena y solo atiende órdenes
    // cortas («páusalo», «el siguiente», «súbele»). Lo demás que se oiga puede ser el propio video y se deja pasar.
    private boolean conSonido;
    private android.media.AudioFocusRequest foco;
    private final Runnable soltarFoco = () -> {
        try { if (foco != null && Build.VERSION.SDK_INT >= 26) { audio().abandonAudioFocusRequest(foco); Registro.i(TAG, "sonido: lo que sonaba vuelve a su volumen"); } } catch (Exception ignorada) { /* ya estaba suelto */ }
        foco = null;
        conSonido = false;
    };

    /** pausa: para oír un «sí» o un «no» se pide que lo que suena se detenga un momento; si no, solo que baje. */
    private void bajarLoQueSuena(boolean pausa) {
        if (Build.VERSION.SDK_INT < 26 || foco != null) return;
        try {
            foco = new android.media.AudioFocusRequest.Builder(pausa ? android.media.AudioManager.AUDIOFOCUS_GAIN_TRANSIENT : android.media.AudioManager.AUDIOFOCUS_GAIN_TRANSIENT_MAY_DUCK)
                .setAudioAttributes(new android.media.AudioAttributes.Builder().setUsage(android.media.AudioAttributes.USAGE_ASSISTANT).setContentType(android.media.AudioAttributes.CONTENT_TYPE_SPEECH).build())
                .setOnAudioFocusChangeListener(cambio -> { }).build();
            audio().requestAudioFocus(foco);
            Registro.i(TAG, pausa ? "sonido: pausa un momento lo que suena, para oír la respuesta" : "sonido: baja un momento lo que suena, para oír");
        } catch (Exception e) { foco = null; }
    }

    private void abrirOido(boolean sonido) {
        abierta = true;
        abiertaHasta = SystemClock.uptimeMillis() + abiertaMs();
        fallos = 0;
        otraVez = false;
        ui.removeCallbacks(soltarFoco);
        conSonido = sonido;
        if (sonido) { bajarLoQueSuena(false); ui.postDelayed(soltarFoco, abiertaMs() + 1500); }
        Registro.i(TAG, sonido ? "conversación: abierta con sonido de fondo, solo órdenes cortas" : "conversación: abierta, escucho sin «nexa»");
        ui.removeCallbacks(finAbierta);
        ui.postDelayed(finAbierta, abiertaMs());
        escuchar();
    }

    /** 0.6.10: ¿lo oído ya es algo que Nexa entiende (una orden, «nexa» con algo detrás, una despedida)? Entonces nunca es ruido. */
    private static boolean esOrden(String t) {
        String clave = EscuchaNexa.orden(t);
        if (clave != null && !clave.isEmpty()) return true;
        if (Callar.de(t) != Callar.Fuerza.NADA) return true;
        try { return Ordenes.entender(t) != null; } catch (Exception e) { return false; }
    }

    // Llegó otra cosa (una orden con «nexa», un toque, una pregunta): la espera abierta termina sin ruido
    private void soltarOido() { ui.removeCallbacks(finAbierta); ui.removeCallbacks(pronto); abierta = false; ui.removeCallbacks(soltarFoco); soltarFoco.run(); }

    // Pasó el tiempo sin que nadie hablara: deja de oír, lo marca con el tono y se cierra sin decir nada
    // 0.7.0: cada vez que abre el micrófono es una escucha nueva, con su número. Si una conversación se cerró sola (por
    // silencio), lo que el micrófono entregue después con el número de esa escucha es tarde y no es un pedido. Una escucha
    // nueva (otro «nexa», tocar la burbuja, mantenerla presionada) lleva otro número y se atiende normal.
    private int escucha, escuchaCerrada = -1;
    // 0.7.0: lo que se pide justo tras despertarla por voz: si no resulta una orden clara, se cierra sin decir nada (pudo ser un falso)
    private boolean trasNombre;

    /** Un despertar que resultó no ser una orden clara: se cierra sin sonido, sin voz y sin hacer nada. */
    void cerrarSinNada() { ui.post(() -> { if (panel == null) armar(); cerrarCallada(false); }); }
    private final Runnable finAbierta = () -> {
        if (!abierta) return;
        abierta = false;
        ui.removeCallbacks(soltarFoco); soltarFoco.run();
        Registro.i(TAG, "conversación: cerrada por silencio");
        escuchaCerrada = escucha;
        if (oido != null) { try { oido.cancel(); } catch (Exception ignorada) { /* nada que cancelar */ } }
        tono(false, true);
        EscuchaNexa.pausa(false);
        ui.removeCallbacks(autoCierre);
        ui.postDelayed(autoCierre, 400);
    };

    // 0.6.11: le hablaron encima: lo que faltaba por decir y lo que seguía, por si no era para ella
    private String cortado;
    private Runnable trasCortado;
    private volatile int vaEn;          // por dónde va diciendo (el motor de voz lo avisa palabra a palabra)
    private boolean cortadoPorToque;    // la cortaron tocándola: lo que diga después es lo que quiere, no se retoma
    private boolean callada;            // se cerró callada: hasta que vuelva a escuchar, lo que llegue tarde no cuenta
    private boolean primeraMuda;        // 0.6.11: la primera escucha tras «nexa», callada: aún no se sabe si era para ella

    /** 0.6.11: callada por la persona. Nada de respuesta ni pregunta: el tono de fin (aunque los tonos estén apagados) y se cierra. */
    /** ¿Lo último que dijo terminaba en pregunta? */
    boolean acabaDePreguntar() { return ultimoDicho != null && ultimoDicho.trim().replaceAll("[»\"]+$", "").endsWith("?"); }
    void callar(final String dicho) { callar(dicho, false); }
    /** conNexa: lo dijo llamándola por su nombre. */
    void callar(final String dicho, final boolean conNexa) { ui.post(() -> callarYa(dicho, conNexa)); }
    /**
     * «Espera», «cancela» o «no lo mandes» en plena cuenta atrás le contestan a lo que iba a hacer: no se hace, lo confirma en voz alta y sigue oyendo, igual que
     * su botón. Antes también la callaban, y según cuál llegara primero la confirmación salía cortada y lo siguiente no se oía. «Cállate» sí la calla.
     */
    private boolean frenaLaHoja(String t) {
        if (tocarHoja == null || alOir != null && alOir != tocarHoja || EmergenciaNexa.enCurso || s.marcando() || !(Callar.cancela(t) || Callar.frena(t)) || Callar.soloCalla(t)) return false;
        Registro.i(TAG, "panel: frena lo que iba a hacer, lo confirma y sigue oyendo");
        cortado = null; trasCortado = null; tocado("cancela"); s.noSigas();
        return true;
    }
    /**
     * 0.7.2: mientras timbra, «no gracias», «cancela», «contéstale» o «espera» le contestan a «¿Contestas?», también dichos encima de la pregunta. Antes «no gracias»
     * solo la callaba a ella y la llamada seguía timbrando.
     */
    private boolean contestaLaLlamada(String t) {
        if (!s.timbraUna() || alOir == null && tocarHoja == null || t.split("\\s+").length > 8 || Callar.soloCalla(t)) return false;
        Contesta.Que q = Contesta.de(t);
        if (q == Contesta.Que.NO_SE) return false;
        String d = q == Contesta.Que.NO ? "no" : q == Contesta.Que.SI ? "sí" : t;
        cortado = null; trasCortado = null;
        if (alOir == null) { tocado(d); return true; }
        Oido r = alOir; alOir = null; if (!sinTonoFin) tono(false); sinTonoFin = false; decir(t); r.dicho(d);
        return true;
    }
    /** Ya en el hilo de la interfaz: avisarle a lo que esperaba respuesta y cerrarse van en el mismo turno, para que nada de lo que conteste quede en medio. */
    private void callarYa(final String dicho, final boolean conNexa) {
            if (contestaLaLlamada(dicho)) return;
            if (frenaLaHoja(dicho)) return;
            // «Cancela» cuando el mensaje ya salió: callarse a secas dejaba creer que no se había mandado
            if (alOir == null && tocarHoja == null && !s.ocupado() && !EmergenciaNexa.enCurso) { String tarde = s.yaSalio(dicho); if (tarde != null) { cortado = null; trasCortado = null; s.decirEnVoz(tarde); return; } }
            Registro.i(TAG, "panel: callada por la persona");
            if (abierta) Registro.i(TAG, "conversación: cerrada por la persona");
            cerradoEn = SystemClock.uptimeMillis();
            // Lo que avisaba que iba a hacer (enviar, apagar) también se entera: antes, con «nexa, cancela» dicho encima, la cuenta seguía
            if (s.emergencia != null) s.emergencia.lineaLista();
            s.frenar(dicho, conNexa);      // primero: lo que se corta termina callado
            boolean frena = Callar.frena(dicho) || Callar.cancela(dicho); if (alOir != null) { Oido r = alOir; alOir = null; sinTonoFin = false; r.dicho(frena || Callar.para(dicho) && !Callar.agradece(dicho) ? "cancela" : ""); } else if (tocarHoja != null && (frena || Callar.para(dicho) && !Callar.agradece(dicho))) tocarHoja.dicho("cancela");
            s.soltarEspera(); GuiaNexa.fin(s);
            cerrarCallada();
    }

    /** Se cierra sin decir nada: solo el tono de fin, que suena aunque los tonos estén apagados (quien no ve la pantalla lo oye). */
    private void cerrarCallada() { cerrarCallada(true); }

    /** conTono false: ni el tono de fin (un despertar que no era para ella no debe oírse). */
    private void cerrarCallada(boolean conTono) {
        trasNombre = false;
        vigilando = false; abierta = false; alOir = null; oyePregunta = false; faltaTexto = false; cortado = null; trasCortado = null; callada = true;
        ui.removeCallbacks(finAbierta); ui.removeCallbacks(pronto); sinLoQueSeguia(); resto = "";
        ui.removeCallbacks(soltarFoco); soltarFoco.run();
        if (voz != null) { try { voz.stop(); } catch (Exception ignorada) { /* nada sonando */ } }
        if (oido != null) { try { oido.cancel(); } catch (Exception ignorada) { /* nada que cancelar */ } }
        primeraMuda = false;
        if (conTono) tono(false, true);
        EscuchaNexa.pausa(false);
        ui.removeCallbacks(autoCierre);
        ui.postDelayed(autoCierre, 300);
    }

    /** Lo que entregó el micrófono, con el número de la escucha que lo oyó: si esa conversación ya se cerró sola, se descarta. */
    private void oyoDelOido(final String texto, final int deEscucha) {
        if (deEscucha == escuchaCerrada && !abierta && alOir == null) { Registro.i(TAG, "panel: llegó de una conversación ya cerrada, no lo tomo"); return; }
        oyo(texto);
    }

    /** Lo que se oyó (o "" si nada). En las pruebas llega por adb; en el teléfono, del reconocedor de voz. */
    void oyo(final String texto) {
        ui.post(() -> {
            String t = texto == null ? "" : texto.trim();
            final boolean conElDedo = sostenido;              // abrió el micrófono con el dedo puesto: lo que dice es suyo
            boolean suToque = sostenido || hojaPorToque || panel != null && !pidieron;      // con el panel ya cerrado, lo que llega tarde no es de un toque suyo
            if (sostenido) quitarSosten();                    // ya oyó: la burbuja vuelve a su tamaño aunque aún la sostengan
            if (!t.isEmpty()) hojaPorToque = false;           // lo que siga (otra pregunta, la conversación abierta) va sin la hoja
            aroLibre();
            if (escribiendo) return;
            ui.removeCallbacks(pronto);
            parcial = "";
            boolean suelta = soltoEn > 0; ui.removeCallbacks(trasSoltar);
            if (!t.isEmpty() && oidoAOscuras()) { cierraAOscuras("panel: lo oído llegó con la pantalla apagada y sin motivo, se descarta"); return; }
            soltoEn = 0; if (suelta && t.isEmpty() && alOir == null) { Registro.i(TAG, "burbuja: la soltó sin decir nada, me cierro"); EscuchaNexa.pausa(false); cerrarCallada(); return; }
            // 0.7.1: acaba de decir «Si es una emergencia, llama al 123» y oye algo parecido: nunca llama, ni escribe, ni pone el número. Si no esperaba
            // otra respuesta, lo pregunta (sin un «sí» no pasa nada): pudo ser su voz, pero también alguien que de verdad lo necesita
            final long yaMs = SystemClock.uptimeMillis();
            boolean suAviso = !t.isEmpty() && !conElDedo && EcoAyuda.pideAyuda(t, yaMs), espera123 = s.emergencia != null && s.emergencia.preguntoLaLinea();
            if (suAviso && !espera123 && alOir == null && tocarHoja == null && !EmergenciaNexa.enCurso) { Registro.i(TAG, "panel: se parece a su propio aviso de emergencia, no la activa: pregunta"); fallos = 0; EcoAyuda.marca(t, yaMs); enviar(t, false); return; }
            // «Ayuda» o «emergencia» a secas, cuando lo último que dijo terminaba así («…contactos de emergencia»): pudo ser ella o la persona. Pregunta
            if (!t.isEmpty() && !conElDedo && !espera123 && alOir == null && tocarHoja == null && !EmergenciaNexa.enCurso && !s.preguntoSiEs() && VozPropia.colaDeAyuda(t, yaMs)) { Registro.i(TAG, "panel: termina igual que lo que dijo, pregunta si es una emergencia"); fallos = 0; enviar("ayúdame", false); return; }
            // Con la pregunta «¿Pongo el 123 en el marcador?» puesta, solo se descarta la pregunta misma: «llama al 123» ahí ya es un «sí»
            if (suAviso && espera123 && s.preguntoPorEco() && !EcoAyuda.esLaPregunta(t) && alOir == null) { fallos = 0; EcoAyuda.marca(t, yaMs); enviar(t, false); return; }
            suAviso = suAviso && (!espera123 || EcoAyuda.esLaPregunta(t)) || !t.isEmpty() && !(conElDedo && !VozPropia.nunca(t)) && VozPropia.es(t, yaMs);
            // Se oyó a sí misma: no es un pedido. Sigue escuchando sin decir nada más.
            if (suAviso || esEco(t, true)) {
                Registro.i(TAG, "panel: eco de su propia voz, no se toma como pedido");
                // Mientras dice lo que va a hacer («Llamo a Nati»), ponerse a oír otra vez dejaba la llamada esperando: sigue donde iba
                if (tocarHoja != null && alOir == null) { String sigue = cortado; Runnable despues = trasCortado; cortado = null; trasCortado = null; if (sigue != null) hablar(sigue, despues); else if (despues != null) despues.run(); return; }
                if (abierta) { if (SystemClock.uptimeMillis() < abiertaHasta - 1500) { otraVez = true; escuchar(); } else finAbierta.run(); }
                else if (++fallos < 3) escuchar(); else ui.postDelayed(autoCierre, 4000);
                return;
            }
            // Mientras avisa lo que va a hacer, un pedazo de su propio aviso («no me esperes», del mensaje) no es la persona: sigue la cuenta
            if (!t.isEmpty() && tocarHoja != null && Callar.esSuVoz(t, ultimoDicho) && (!Callar.cancela(t) && !Callar.frena(t) || SystemClock.uptimeMillis() - calloEn < 1000 && t.split("\\s+").length > 2)) {      // tres palabras suyas en el segundo en que calló: a la persona no le da tiempo
                Registro.i(TAG, "panel: es su propio aviso, la cuenta sigue");
                if (alOir != null) { escuchar(); return; }
                if (cortado == null) return;
                t = "";
            }
            if (!t.isEmpty() && alOir == null && tocarHoja == null && !EmergenciaNexa.enCurso && s.recienMarco() && (Callar.para(t) || Callar.cuelga(t))) { s.arrepentida(); return; }
            // Con una llamada andando, un «cuelgue» sin «nexa» puede ser para quien está al otro lado: solo cuelga si se lo dijeron a ella
            if (!t.isEmpty() && !suToque && alOir == null && tocarHoja == null && (enLlamada() || s.marcando()) && EscuchaNexa.orden(t) == null && Callar.cuelga(t)) { Registro.i(TAG, "panel: en una llamada y sin «nexa», «cuelga» puede ser para la otra persona"); return; }
            // …y lo demás que se oiga ahí tampoco es una orden: es la conversación con esa persona. Solo pasa un pedido de ayuda, o la respuesta a algo que Nexa preguntó
            if (!t.isEmpty() && !suToque && alOir == null && tocarHoja == null && !oyePregunta && !s.esperaRespuesta() && !EmergenciaNexa.enCurso && (enLlamada() || s.marcando()) && EscuchaNexa.orden(t) == null && !Socorro.urgente(t)) { Registro.i(TAG, "panel: en una llamada y sin «nexa», no lo tomo como orden"); return; }
            // 0.7.0: «no, llame a la policía» dicho en la cuenta atrás de otra cosa: esa cosa no se hace, y la ayuda se atiende. Antes solo se oía el «no»
            if (!t.isEmpty() && (alOir != null || tocarHoja != null) && !EmergenciaNexa.enCurso && !s.confirmaAyuda && !(s.emergencia != null && s.emergencia.preguntoLaLinea()) && Socorro.urgente(t)) {
                Registro.i(TAG, "panel: pidió ayuda encima de otra cosa, eso no se hace"); final Oido r = alOir != null ? alOir : tocarHoja; alOir = null; tocarHoja = null; sinTonoFin = false; cortado = null; trasCortado = null; r.dicho("cancela"); enviar(t, false); return;
            }
            // 0.6.11: «cállate», «silencio», «apágate», «gracias», «chao»… la callan en cualquier momento, sin responder ni preguntar
            // nada, y nunca van al servidor ni a la pantalla. Una emergencia en curso no se corta así. En el texto de un mensaje
            // dictado («dile que muchas gracias»), solo frena un «cancela» o un «no lo mandes» explícito.
            if (!t.isEmpty() && !EmergenciaNexa.enCurso && contestaLaLlamada(t)) return;
            final boolean dictando = oyePregunta && faltaTexto;
            if (!t.isEmpty() && !EmergenciaNexa.enCurso) {
                boolean musicaYPausa = Callar.esPausa(t) && suenaAlgo() && alOir == null && !s.ocupado();
                if (dictando ? Callar.cancelaDictado(t) : ((Callar.cierra(t, alOir != null || oyePregunta || s.esperaRespuesta()) || s.ocupado() && alOir == null && Callar.frena(t)) && !musicaYPausa)) {
                    callarYa(t, false);
                    return;
                }
            }
            // 0.7: «espera» (o «mándalo ya») dicho encima, mientras todavía avisa que lo va a enviar, vale como el botón de su hoja
            if (alOir == null && tocarHoja != null && (Callar.para(t) && t.split("\\s+").length <= 8 || ManosNexa.norma(t).matches("(?:nexa )?(?:no|(?:no )*(?:espera|esperate|espere|esperame|cancela|cancelalo|cancelar|para|parale|detente|detenlo|alto|quieto|todavia no|aun no|no lo (?:envies|mandes|hagas)|cambialo|cambia)|(?:mandalo|envialo|hazlo)(?: ya)?|enviar ya|ya)(?: .{0,20})?"))) {
                Registro.i(TAG, "panel: lo dijo encima del aviso, cuenta desde ya"); cortado = null; trasCortado = null; tocado(t); return;
            }
            // 0.6.11: ya la callaron: lo que llegue tarde del micrófono no se toma como pedido
            if (callada && alOir == null) { Registro.i(TAG, "panel: ya estaba callada, no tomo lo que llegó tarde"); return; }
            // Lo que iba a preguntar quedó partido («Di «sigue» para oír el resto»): dice lo que falta y vuelve a oír la respuesta, que sigue siendo para quien preguntó
            if (alOir != null && !resto.isEmpty() && Parecido.llano(t).matches("(?:nexa )?(?:si )?(?:sigue|siga|continua|continue|el resto|lo demas|sigue leyendo|lee mas|mas|que mas|dale|si)(?: por favor| porfa)?")) { Registro.i(TAG, "panel: sigue con lo que faltaba de la pregunta"); hablar(resto, this::escuchar); return; }
            if (alOir != null) { Oido r = alOir; alOir = null; if (!sinTonoFin) tono(false); sinTonoFin = false; if (!t.isEmpty()) decir(t); r.dicho(t); return; }
            if (!abierta && foco != null) { ui.removeCallbacks(soltarFoco); soltarFoco.run(); }       // llegó la respuesta a una pregunta: lo que sonaba puede seguir
            // 0.6.11: le hablaron encima mientras decía algo y no era para ella (ruido, la tele, nada): sigue donde iba, sin tono
            if (cortadoPorToque) { cortadoPorToque = false; cortado = null; trasCortado = null; }
            if (cortado != null && (t.isEmpty() || Ruido.parece(t, esOrden(t)))) {
                String sigue = cortado; Runnable despues = trasCortado; cortado = null; trasCortado = null;
                Registro.i(TAG, "panel: lo de encima no era para mí, sigo donde iba");
                hablar(sigue, despues);
                return;
            }
            cortado = null; trasCortado = null;
            boolean era = abierta;
            if (era && t.isEmpty()) { if (SystemClock.uptimeMillis() < abiertaHasta - 1500) { otraVez = true; escuchar(); } else finAbierta.run(); return; }
            // Con sonido de fondo, lo que no sea una orden corta (ni traiga «nexa») puede ser el video: se deja pasar y sigue oyendo
            final boolean sonido = era && conSonido;
            if (sonido && EscuchaNexa.orden(t) == null && !Ordenes.corta(t)) {
                Registro.i(TAG, "conversación: con sonido de fondo, lo oído no es una orden corta y se deja pasar");
                if (SystemClock.uptimeMillis() < abiertaHasta - 1500) { otraVez = true; escuchar(); } else finAbierta.run();
                return;
            }
            // 0.6.10: con la conversación abierta, lo que parece ruido (un sonido suelto, una muletilla, su nombre solo) no es un
            // pedido: sigue oyendo en silencio hasta que se acabe la misma espera, sin alargarla ni decir nada
            final boolean pregunta = oyePregunta;
            oyePregunta = false; faltaTexto = false;
            if (era && Ruido.parece(t, esOrden(t))) {
                Registro.i(TAG, "conversación: lo oído parece ruido, sigo oyendo en silencio");
                if (SystemClock.uptimeMillis() < abiertaHasta - 1500) { otraVez = true; escuchar(); } else finAbierta.run();
                return;
            }
            // 0.6.11: sin «nexa», lo que no sea una orden clara (charla de otros, la tele) se descarta en silencio y sigue
            // oyendo callada hasta que se acabe la misma espera, por si lo siguiente sí es para ella
            if (era && EscuchaNexa.orden(t) == null && !s.claraSinNexa(t)) {
                Registro.i(TAG, "conversación: lo oído sin «nexa» no es una orden clara, no hago nada");
                if (SystemClock.uptimeMillis() < abiertaHasta - 1500) { otraVez = true; escuchar(); } else finAbierta.run();
                return;
            }
            abierta = false;
            ui.removeCallbacks(finAbierta);
            ui.removeCallbacks(soltarFoco); soltarFoco.run();
            // 0.6.11: la primera escucha callada tras «nexa»
            if (primeraMuda && !era) {
                primeraMuda = false;
                if (t.isEmpty()) { Registro.i(TAG, "panel: tras «nexa», silencio: digo «Dime»"); avisar("Dime", this::escuchar); return; }
                if (Ruido.parece(t, esOrden(t)) || !(s.claraSinNexa(t) || Ordenes.pareceTarea(t) || Ordenes.esPregunta(t) || EscuchaNexa.orden(t) != null)) {
                    Registro.i(TAG, "panel: tras «nexa» no vino nada claro, me cierro sin sonido");
                    cerrarCallada(false);
                    return;
                }
                trasNombre = true;    // si al pensarlo resulta que no pedía nada claro, también se cierra callada
            }
            // 0.6.10: lo mismo tras despertarla o tocarla: un ruido cuenta como no haber oído nada (sin volver a empezar la cuenta)
            if (!t.isEmpty() && !era && !pregunta && Ruido.parece(t, esOrden(t))) { Registro.i(TAG, "panel: lo oído parece ruido, no es un pedido"); t = ""; }
            if (t.isEmpty()) { noEscuche(false); return; }
            if (!trasNombre) tono(false);     // 0.7.0: tras «nexa» sola no suena nada hasta saber que era una orden clara
            if (era) {
                String clave = EscuchaNexa.orden(t);
                if (clave != null && !clave.isEmpty()) { t = clave; era = sonido; }            // dijo «nexa» de todos modos: vale como siempre, salvo con sonido de fondo (pudo decirlo el video)

            }
            fallos = 0;
            decir(t);
            EscuchaNexa.pausa(false);
            enviar(t, era);
        });
    }

    // Lo que ya es una orden completa y cerrada («sube el volumen», «prende la linterna») no espera el silencio largo del reconocedor
    private static final String CERRADAS = "lectura|volumen|brillo|linterna|bloquear|info|media|ajuste|captura|inicio|atras|recientes|notificaciones|colgar|capacidades";
    private final Runnable pronto = () -> {
        String t = parcial;
        if (t.isEmpty() || oido == null || alOir != null || escribiendo) return;
        try {
            if (Parecido.llano(t).matches(".*\\b(?:a|al|de|del|en|el|la|los|las|un|una|que|y|o|por|para|con|mi|le|lo|se)$")) return;      // la frase quedó a medias
            String pasos = Ordenes.entender(t);
            if (pasos == null || Ordenes.dudosa(t)) return;
            JSONArray a = new JSONArray(pasos);
            for (int i = 0; i < a.length(); i++) if (!a.getJSONObject(i).optString("tipo").matches(CERRADAS)) return;
            Registro.i(TAG, "panel: orden completa, no espera el silencio");
            oido.stopListening();
        } catch (Exception ignorada) { /* sigue esperando el silencio */ }
    };

    // Callarla hablándole encima (experimental): mientras habla, el micrófono con cancelación de eco vigila si entra otra voz
    private void vigilarVoz() {
        if (!Ajustes.interrumpir(s) || pruebaOido || s.checkSelfPermission(Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED) return;
        if (!android.media.audiofx.AcousticEchoCanceler.isAvailable()) { Registro.i(TAG, "panel: este teléfono no quita el eco, no se puede interrumpir hablando"); return; }
        vigilando = true;
        final boolean conMusica = sonaba;                // con música de fondo pide más voz encima antes de parar
        new Thread(() -> {
            android.media.AudioRecord r = null;
            android.media.audiofx.AcousticEchoCanceler eco = null;
            try {
                int tam = Math.max(android.media.AudioRecord.getMinBufferSize(16000, android.media.AudioFormat.CHANNEL_IN_MONO, android.media.AudioFormat.ENCODING_PCM_16BIT), 3200);
                r = new android.media.AudioRecord(android.media.MediaRecorder.AudioSource.VOICE_COMMUNICATION, 16000, android.media.AudioFormat.CHANNEL_IN_MONO, android.media.AudioFormat.ENCODING_PCM_16BIT, tam);
                eco = android.media.audiofx.AcousticEchoCanceler.create(r.getAudioSessionId());
                if (eco != null) eco.setEnabled(true);
                r.startRecording();
                short[] b = new short[320];                     // 20 ms
                long desde = SystemClock.uptimeMillis();
                double base = 0;
                int altos = 0;
                while (vigilando) {
                    int n = r.read(b, 0, b.length);
                    if (n <= 0) break;
                    double suma = 0;
                    for (int i = 0; i < n; i++) suma += (double) b[i] * b[i];
                    double rms = Math.sqrt(suma / n);
                    if (SystemClock.uptimeMillis() - desde < 500) { base = Math.max(base, rms); continue; }       // cuánto de su propia voz se cuela
                    if (rms > Math.max(base * (conMusica ? 3.5 : 2.5), conMusica ? 1800 : 1200)) altos++; else altos = Math.max(0, altos - 1);
                    if (altos >= (conMusica ? 20 : 12)) { vigilando = false; ui.post(this::interrumpir); break; }                    // un cuarto de segundo de voz encima
                }
            } catch (Exception e) {
                Registro.i(TAG, "panel: no se pudo vigilar el micrófono");
            } finally {
                vigilando = false;
                try { if (eco != null) eco.release(); } catch (Exception ignorada) { /* ya suelto */ }
                try { if (r != null) { r.stop(); r.release(); } } catch (Exception ignorada) { /* ya suelto */ }
            }
        }, "nexa-interrumpir").start();
    }

    /** La persona habló encima (o tocó para interrumpir): Nexa se calla y escucha. */
    void interrumpir() {
        ui.post(() -> {
            if (alCallar == null && (voz == null || !voz.isSpeaking())) return;      // ya había terminado
            vigilando = false;
            ui.removeCallbacks(finDeVoz);
            // 0.6.11: lo que faltaba por decir (desde el comienzo de la frase en que iba), por si lo de encima no era para ella
            String d = ultimoDicho == null ? "" : ultimoDicho;
            int en = Math.max(0, Math.min(vaEn, d.length()));
            int frase = Math.max(Math.max(d.lastIndexOf(". ", en), d.lastIndexOf("? ", en)), d.lastIndexOf("! ", en));
            String falta = d.substring(frase < 0 ? 0 : frase + 2).trim();
            cortado = falta.length() > 3 ? falta + (resto.isEmpty() ? "" : "\n\n" + resto) : null;
            trasCortado = alCallar;
            alCallar = null;
            resto = "";
            if (voz != null) { try { voz.stop(); } catch (Exception ignorada) { /* nada sonando */ } }
            calloEn = SystemClock.uptimeMillis();
            Registro.i(TAG, "panel: interrumpida, escucha");
            ui.removeCallbacks(autoCierre);
            fallos = 0;
            ui.postDelayed(this::escuchar, 250);
        });
    }

    PanelNexa(ManosNexa servicio) {
        s = servicio;
        wm = (WindowManager) s.getSystemService(Context.WINDOW_SERVICE);
        dp = s.getResources().getDisplayMetrics().density;
        if (BuildConfig.DEBUG && s.getFileStreamPath("prueba_oido").exists()) pruebaOido = true;      // solo pruebas: Android puede cerrar la app recién encendido el celular
        iniciaVoz();
    }

    // ── La voz del teléfono ──
    // Recién encendido, el motor de voz puede no arrancar a la primera, y Android también lo puede cerrar después. Sin insistir, Nexa quedaba muda hasta reiniciar
    private int vozVan; private boolean vozEnCamino, vozFin; private String porDecir; private int esperasVoz;
    private void iniciaVoz() {
        if (vozEnCamino || vozFin) return;
        vozEnCamino = true; final TextToSpeech vieja = voz; voz = null; vozLista = false;
        try { if (vieja != null) vieja.shutdown(); } catch (Exception ignorada) { /* ya no estaba */ }
        try {
            voz = new TextToSpeech(s, st -> ui.post(() -> {
                vozEnCamino = false; vozLista = st == TextToSpeech.SUCCESS && voz != null; if (vozFin) return;
                if (!vozLista) { vozFalla(); return; }
                if (vozVan > 0) Registro.i(TAG, "panel: la voz del teléfono volvió"); vozVan = 0;
                Sonido.comoAsistente(voz);
                voz.setLanguage(new Locale("es", Locale.getDefault().getCountry()));
                Sonido.elegirVoz(voz);          // 0.6.9: la más natural que tenga el teléfono, sin internet
                voz.setOnUtteranceProgressListener(new UtteranceProgressListener() {
                    @Override public void onStart(String id) { vaEn = 0; }
                    @Override public void onRangeStart(String id, int inicio, int fin, int cuadro) { vaEn = inicio; }
                    @Override public void onDone(String id) { ui.removeCallbacks(finDeVoz); ui.post(finDeVoz); }
                    @Override public void onError(String id) { ui.removeCallbacks(finDeVoz); ui.post(finDeVoz); }
                });
            }));
        } catch (Exception e) { voz = null; vozEnCamino = false; vozFalla(); }
    }
    private void vozFalla() { long en = Math.min(60_000L, 2000L << Math.min(vozVan++, 5)); Registro.w(TAG, "panel: la voz del teléfono no arrancó, lo intento otra vez en " + en / 1000 + " s"); ui.postDelayed(this::iniciaVoz, en); }
    /** Lo que quedó esperando a que la voz arranque: lo dice apenas se pueda. true: todavía no ha terminado de hablar. */
    private boolean diceAhora() {
        String d = porDecir; if (d == null) return false;
        if (!vozLista && esperasVoz++ < 25) { ui.postDelayed(finDeVoz, 400); return true; }
        porDecir = null; return vozLista && suena(d);
    }
    private boolean suena(String dicho) {
        float ritmo = Ajustes.ritmo(s);
        try { voz.setSpeechRate(ritmo); } catch (Exception ignorada) { /* el motor no deja cambiarlo */ }
        if (voz.speak(dicho, TextToSpeech.QUEUE_FLUSH, null, "nexa") != TextToSpeech.SUCCESS) return false;
        ui.postDelayed(finDeVoz, (long) ((1500 + dicho.length() * 85L) / Math.min(1f, ritmo)) + 4000);
        vigilarVoz();                                   // 0.6.11: también en la última frase, para que «cállate» la pare
        return true;
    }

    private int px(float v) { return (int) (v * dp); }

    private GradientDrawable fondo(int color, float radio, int borde) {
        GradientDrawable g = new GradientDrawable();
        g.setColor(color);
        g.setCornerRadius(radio * dp);
        if (borde != 0) g.setStroke(px(1), borde);
        else if (contorno(color) != 0) g.setStroke(px(1.5f), contorno(color));      // Lectura clara: tarjetas y botones con contorno
        return g;
    }

    private TextView pastilla(String texto, boolean fuerte) {
        TextView t = new TextView(s);
        t.setText(texto);
        t.setTextSize(z(13));
        t.setTextColor(fuerte ? BG : CR);
        Letra.media(t);
        t.setPadding(px(14), px(9), px(14), px(9));
        t.setBackground(fondo(fuerte ? CR : CA2, 20, 0));
        t.setFocusable(true);
        t.setMinHeight(px(40));
        t.setGravity(Gravity.CENTER);
        return t;
    }

    // ── Tarjetas: lo que Nexa pone sobre otras apps, con la forma del diseño ────
    /** Título, texto, nota y botones para lo próximo que Nexa pregunte o diga. Cada botón vale por decir su respuesta. */
    static final class Tarjeta {
        final String titulo, sub, cuerpo, nota;
        final String[] botones, dichos;
        final boolean ambar; boolean arriba;
        boolean simple;                 // lo que resultó, como bajo el dial del diseño: el texto, un renglón gris y la equis
        // 0.6: la hoja de abajo de las pantallas 2-1, 2-2 y 3-1 (asa, título grande, una caja, una nota y dos botones grandes)
        boolean hoja, llamada;
        /** 0.6, punto 41: una página entera dibujada como en la hoja 4-contesto (4-1, 4-3 y 4-5). */
        PaginaNexa.Hacer pagina; String nombrePagina = "";
        static Tarjeta pagina(String nombre, String pregunta, PaginaNexa.Hacer h) {
            Tarjeta t = new Tarjeta(nombre, "", pregunta, "", null, null, false, false);
            t.pagina = h; t.nombrePagina = nombre;
            return t;
        }
        /** 0.7, láminas 18 a 20: lo que se dice va sobre la pantalla de la creación, sin taparla (una ventana de un punto que deja tocar). */
        boolean encimaDeTodo;
        static Tarjeta sobre(String nombre) { Tarjeta t = pagina(nombre, "", c -> new PaginaNexa(c, 0, 0)); t.encimaDeTodo = true; return t; }
        /** 18-5: la hoja «Eso es una página», cuando el plan no la trae. */
        static Tarjeta sinPlan(String que, String dice, String nota, String[] b, String[] d) { return pagina("sin plan", dice, c -> { PaginaNexa g = new PaginaNexa(c, 0, 0); int mas = 30 * Math.max(0, g.cuantos(dice, true, 22, 342) - 2); g.abajo(0).hoja(404 - mas).aro(52, 466 - mas, 16, 5, -45, 16, CR, AM, 4.4f); g.T(84, 473 - mas, que, true, 22, CR, 'l'); g.P(24, 524 - mas, dice, true, 22, CR, 342, 30, 'l'); g.P(24, 602, nota, false, 17, GR, 342, 24, 'l'); return g.boton(24, 664, 342, 68, b[0], CR, BG, d[0]).boton(24, 744, 342, 68, b[1], CA2, CR, d[1]); }); }
        /** 20-5: a quién se le manda y qué le falta. */
        static Tarjeta enviar(String cab, String titulo, String sub, String pregunta, String[] b, String[] d) { return pagina("enviar", pregunta, c -> { PaginaNexa g = new PaginaNexa(c, 0, 0).abajo(0).hoja(424).aro(52, 484, 16, 5, -45, 16, CR, AM, 4.4f); g.T(84, 491, cab, true, 22, CR, 'l'); g.fila(520, titulo, sub, "", null); g.P(24, 630, pregunta, true, 21, CR, 342, 29, 'l'); return g.dos(744, b[0], b[1], 68, d[0], d[1]); }); }
        /** También se ve si lo pidió dentro de la app, encima de ella (la app dice la respuesta). */
        boolean enApp; Tarjeta enApp() { enApp = true; return this; }
        /** Pantalla 2-4 aprobada: la llamada que entra, a pantalla completa, con el aro grande, quién y por dónde. */
        static Tarjeta llamada(String quien, String por, String frase, String[] botones, String[] dichos) {
            Tarjeta t = new Tarjeta(quien, por, frase, "Di «sí» o «no»", botones, dichos, false, false);
            t.llamada = true;
            return t;
        }
        String aroCabeza = "", encima = "", etiqueta = "";
        int margenBotones = 40, altoBotones = 68, cuenta;       // cuenta: segundos de la cuenta atrás de «Lo envío en 3 segundos» (2-1)
        static Tarjeta hoja(String aroCabeza, String encima, String titulo, String etiqueta, String cuerpo, String nota, String[] botones, String[] dichos, int margenBotones) {
            Tarjeta t = new Tarjeta(titulo, "", cuerpo, nota, botones, dichos, false, false);
            t.hoja = true; t.aroCabeza = aroCabeza == null ? "" : aroCabeza; t.encima = encima == null ? "" : encima; t.etiqueta = etiqueta == null ? "" : etiqueta;
            t.margenBotones = margenBotones;
            return t;
        }
        /** Lámina 11: «Ojo con este mensaje» (con sus señales) y «Te llegó un código» (con sus números, uno por casilla). */
        /** Lámina 13-4: la hoja con lo que está por hacerse en una fila (nombre, cómo está) y la pregunta más pequeña. */
        final java.util.List<String[]> filas = new java.util.ArrayList<>();      // las que van debajo de la primera
        Tarjeta fila(String nombre, String estado, String antes) { if (filaNombre.isEmpty()) { filaAntes = antes; return fila(nombre, estado); } filas.add(new String[] { nombre, estado, antes }); return this; }
        String filaNombre = "", filaEstado = "", filaAntes = "";      // lámina 15-2: la hora de antes, tachada, y la nueva en ámbar
        Tarjeta fila(String nombre, String estado) { filaNombre = nombre; filaEstado = estado; return this; }
        /** Lámina 16: «¿qué hago aquí?» y cada paso de la guía. */
        boolean guia, bien; String paso = ""; String[] piezas = {};
        static Tarjeta guia(String paso, boolean bien, String cabeza, String frase, String nota, String[] piezas, String[] botones, String[] dichos) {
            Tarjeta t = hoja(cabeza, "", "", "", frase, nota, botones, dichos, 45); t.guia = true; t.paso = paso; t.bien = bien; t.piezas = piezas; return t;
        }
        String[] senales = {}; String codigo = "", subCabeza = ""; boolean cuido;
        static Tarjeta mensajeRaro(String frase, java.util.List<String> senales, String nota, String[] botones, String[] dichos) {
            Tarjeta t = hoja("Ojo con este mensaje", "", "", "", frase, nota, botones, dichos, 49);
            t.cuido = true; t.senales = senales.toArray(new String[0]);
            return t;
        }
        static Tarjeta codigo(String de, String codigo, String nota) {
            Tarjeta t = hoja("Te llegó un código", "", "", "", "", nota, new String[] { "Repítelo", "Listo" }, new String[] { "repítelo", "listo" }, 55);
            t.cuido = true; t.subCabeza = de; t.codigo = codigo;
            return t;
        }
        /** La misma hoja de los números, con otra cabeza y otros botones (lámina 15-4: el número de los dos celulares). */
        Tarjeta de(String cabeza, String[] botones, String[] dichos) { Tarjeta t = hoja(cabeza, "", "", "", "", nota, botones, dichos, margenBotones); t.cuido = cuido; t.subCabeza = subCabeza; t.codigo = codigo; return t; }
        /** Lámina 12: «Cuando arranca» (el aro que cuenta 3, qué pasó y qué hace) y «Si le toca escribir» (la pregunta de cada vez). */
        boolean sola;
        static Tarjeta arranca(String paso, String hace, int segundos) {
            Tarjeta t = hoja("", "", "", "", hace, "Di «espera» y no lo hago esta vez.", new String[] { "Espera", "Hazlo ya" }, new String[] { "espera", "hazlo ya" }, 62);
            t.cuido = t.sola = true; t.subCabeza = paso; t.cuenta = segundos;
            return t;
        }
        static Tarjeta preguntaSola(String paso, String pregunta, String si) {
            Tarjeta t = hoja(paso, "", "", "", pregunta, "Escribir, llamar, pagar o borrar nunca lo hago sola. Si no contestas, no pasa nada.", new String[] { si, "Hoy no" }, new String[] { "sí", "hoy no" }, 62);
            t.cuido = t.sola = true;
            return t;
        }
        static Tarjeta resultado(String texto, String sub) { Tarjeta t = new Tarjeta(texto, sub, "", "", null, null, false, false); t.simple = true; return t; }
        Tarjeta(String titulo, String sub, String cuerpo, String nota, String[] botones, String[] dichos, boolean ambar, boolean arriba) {
            this.titulo = titulo == null ? "" : titulo; this.sub = sub == null ? "" : sub; this.cuerpo = cuerpo == null ? "" : cuerpo; this.nota = nota == null ? "" : nota;
            this.botones = botones == null ? new String[0] : botones; this.dichos = dichos == null ? new String[0] : dichos;
            this.ambar = ambar; this.arriba = arriba;
        }
    }
    private Tarjeta tarjeta;            // la que el panel tiene puesta; null: el panel de siempre, con su campo para escribir

    /** Cambia la forma del panel si hace falta: lo quita y el siguiente armar() lo pone con la nueva. */
    private void vestir(Tarjeta t) {
        quedaHoja = 0;
        if (t != null && !t.simple) quitarDial();      // una pregunta con su tarjeta ocupa la pantalla: el dial se aparta
        if (t == tarjeta) return;
        if (panel != null) { quitar(panel); panel = null; estado = null; campo = null; escribiendo = false; teclado = false; }
        tarjeta = t;
    }

    private TextView texto(String t, float sp, boolean media, int color) {
        TextView v = new TextView(s);
        v.setText(t); v.setTextSize(z(sp)); v.setTextColor(color);
        if (media) Letra.media(v); else Letra.normal(v);
        return v;
    }

    private boolean armarTarjeta(final Tarjeta t) {
        if (t.hoja) return armarHoja(t);
        if (t.llamada) return armarLlamada(t);
        if (t.pagina != null) return armarPagina(t);
        try {
            final int fondoC = t.ambar ? AM : BG, tinta = t.ambar ? BG : CR, tenue = t.ambar ? (clara ? TN : 0xC809090B) : GR;
            LinearLayout caja = new LinearLayout(s);
            caja.setOrientation(LinearLayout.VERTICAL);
            int alto = 0;
            if (t.arriba) { int id = s.getResources().getIdentifier("status_bar_height", "dimen", "android"); alto = id > 0 ? s.getResources().getDimensionPixelSize(id) : px(24); }
            if (t.simple) caja.setPadding(px(24), px(20), px(14), px(20)); else caja.setPadding(px(20), px(18) + alto, px(20), px(16));
            GradientDrawable g = new GradientDrawable();
            g.setColor(fondoC);
            float r = (t.simple ? 28 : 32) * dp;
            if (t.arriba) g.setCornerRadii(new float[] { 0, 0, 0, 0, r, r, r, r }); else { g.setCornerRadius(r); if (!t.ambar) g.setStroke(px(clara ? 1.5f : 1), CARRIL); }
            caja.setBackground(g);
            // Cabeza: el aro, el título con su renglón gris y la equis
            LinearLayout cabeza = new LinearLayout(s);
            cabeza.setGravity(t.simple ? Gravity.TOP : Gravity.CENTER_VERTICAL);
            AroBurbuja icono = new AroBurbuja(s);
            icono.suelto(tinta, t.ambar ? CR : AM);
            if (t.ambar) icono.estado(AroBurbuja.FALLO);
            icono.setImportantForAccessibility(View.IMPORTANT_FOR_ACCESSIBILITY_NO);
            LinearLayout nombres = new LinearLayout(s);
            nombres.setOrientation(LinearLayout.VERTICAL);
            TextView titulo = texto(t.titulo, 19, true, tinta);
            titulo.setMaxLines(t.simple ? 6 : 2);
            titulo.setEllipsize(TextUtils.TruncateAt.END);
            nombres.addView(titulo);
            if (!t.sub.isEmpty()) { TextView sub = texto(t.sub, t.simple ? 16 : 14, false, tenue); if (t.simple) sub.setPadding(0, px(6), 0, 0); nombres.addView(sub); }
            TextView x = texto("✕", t.simple ? 18 : 15, true, t.simple ? tenue : tinta);
            x.setGravity(Gravity.CENTER);
            if (!t.simple) x.setBackground(fondo(t.ambar ? 0x2209090B : CA2, 20, 0));
            x.setContentDescription("Cerrar");
            x.setOnClickListener(v -> cerrarLaPersona());
            LinearLayout.LayoutParams lpN = new LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1);
            lpN.setMarginStart(px(t.simple ? 0 : 12)); lpN.setMarginEnd(px(8));
            if (!t.simple) cabeza.addView(icono, new LinearLayout.LayoutParams(px(46), px(46)));
            cabeza.addView(nombres, lpN);
            cabeza.addView(x, new LinearLayout.LayoutParams(px(40), px(40)));
            caja.addView(cabeza);
            if (!t.cuerpo.isEmpty()) {
                TextView c = texto(t.cuerpo, 22, true, tinta);
                c.setMaxLines(6); c.setEllipsize(TextUtils.TruncateAt.END);
                c.setPadding(0, px(16), 0, 0);
                caja.addView(c);
            }
            if (!t.nota.isEmpty()) { TextView n = texto(t.nota, 14, false, tenue); n.setPadding(0, px(10), 0, 0); caja.addView(n); }
            // Botones: el primero es el principal; con tres, el primero va solo en su renglón
            LinearLayout fila = null;
            for (int i = 0; i < t.botones.length && i < t.dichos.length; i++) {
                final String dicho = t.dichos[i];
                boolean principal = i == 0;
                TextView b = texto(t.botones[i], 16, true, t.ambar ? (principal ? CR : BG) : (principal ? BG : CR));
                b.setGravity(Gravity.CENTER);
                b.setMinHeight(px(52));
                b.setPadding(px(10), px(8), px(10), px(8));
                b.setBackground(fondo(t.ambar ? (principal ? BG : AM2) : (principal ? CR : CA2), 26, 0));
                b.setFocusable(true);
                b.setOnClickListener(v -> tocado(dicho));
                boolean solo = t.botones.length != 2 && i == 0;
                if (solo || fila == null) {
                    fila = new LinearLayout(s);
                    LinearLayout.LayoutParams lpF = new LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT);
                    lpF.topMargin = px(i == 0 ? 16 : 10);
                    caja.addView(fila, lpF);
                }
                LinearLayout.LayoutParams lpB = new LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1);
                if (fila.getChildCount() > 0) lpB.setMarginStart(px(10));
                fila.addView(b, lpB);
                if (solo) fila = null;
            }
            estado = texto("", 13, false, tenue);
            estado.setGravity(Gravity.CENTER);
            estado.setMaxLines(2);
            estado.setPadding(0, px(12), 0, 0);
            estado.setAccessibilityLiveRegion(View.ACCESSIBILITY_LIVE_REGION_POLITE);
            if (t.simple) estado.setVisibility(View.GONE);
            campo = null;
            caja.addView(estado);
            // No toma el foco: lo de abajo (el marcador con el 123, el chat) se sigue usando
            WindowManager.LayoutParams p = new WindowManager.LayoutParams(t.arriba ? WindowManager.LayoutParams.MATCH_PARENT : s.getResources().getDisplayMetrics().widthPixels - px(t.simple ? 32 : 24), WindowManager.LayoutParams.WRAP_CONTENT,
                WindowManager.LayoutParams.TYPE_ACCESSIBILITY_OVERLAY, WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE | WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN, PixelFormat.TRANSLUCENT);
            p.gravity = t.arriba ? Gravity.TOP : Gravity.BOTTOM | Gravity.CENTER_HORIZONTAL;
            p.y = t.arriba ? 0 : px(28);
            // Con el dial puesto, lo que resultó va justo debajo de la media luna, como en el diseño
            if (t.simple && dial != null) {
                int total = s.getResources().getDisplayMetrics().heightPixels, tope = (int) (dial.abajo() - marcoDial + dial.radio() * 20 / 178);
                p.gravity = Gravity.TOP | Gravity.CENTER_HORIZONTAL;
                p.y = Math.min(tope, total - px(150));
                titulo.setMaxLines(Math.max(2, Math.min(6, (total - p.y - px(90)) / px(26))));
            }
            pPanel = p;
            escribiendo = false; teclado = false;
            wm.addView(caja, p);
            panel = caja;
            Registro.i(TAG, t.simple ? "panel: tarjeta «resultado»" + (dial != null ? ", bajo el dial" : "") : "panel: tarjeta «" + (t.ambar ? "ámbar" : "negra") + (t.arriba ? ", arriba" : "") + "» con " + t.botones.length + " botones");
            return true;
        } catch (Exception e) {
            Registro.w(TAG, "sin tarjeta", e);
            panel = null;
            return false;
        }
    }

    /** La hoja de abajo de las pantallas 0.6 (2-1, 2-2, 3-1), con las medidas de sus dibujos. */
    private boolean armarHoja(final Tarjeta t) {
        try {
            LinearLayout caja = new LinearLayout(s);
            caja.setOrientation(LinearLayout.VERTICAL);
            GradientDrawable g = new GradientDrawable();
            g.setColor(BG);
            float r = 34 * dp;
            g.setCornerRadii(new float[] { r, r, r, r, 0, 0, 0, 0 });
            if (clara) g.setStroke(px(1.5f), BD);
            caja.setBackground(g);
            caja.setPadding(px(24), px(12), px(24), px(32));
            View asa = new View(s);
            asa.setBackground(fondo(ASA, 2.5f, 0));
            LinearLayout.LayoutParams la = new LinearLayout.LayoutParams(px(70), px(5));
            la.gravity = Gravity.CENTER_HORIZONTAL;
            caja.addView(asa, la);
            View ultimo = asa;
            if (!t.aroCabeza.isEmpty()) {
                // 2-2: el aro pequeño y «Nati te escribió por WhatsApp»
                LinearLayout fila = new LinearLayout(s);
                fila.setGravity(Gravity.CENTER_VERTICAL);
                LinearLayout.LayoutParams li = new LinearLayout.LayoutParams(px(40), px(40));
                li.leftMargin = px(8);
                fila.addView(new TarjetaAro.Icono(s, false), li);
                TextView c = texto(t.aroCabeza, 20, true, CR);
                LinearLayout.LayoutParams lc = new LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1);
                lc.leftMargin = px(12);
                fila.addView(c, lc);
                LinearLayout.LayoutParams lf = new LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT);
                lf.topMargin = px(t.cuido || t.guia ? 23 : 25);
                if (t.cuido || t.guia || !t.filaNombre.isEmpty()) c.setTextSize(z(22));
                caja.addView(fila, lf);
                ultimo = fila;
            }
            if (t.cuido) ponerCuido(caja, t);
            if (t.guia) ponerGuia(caja, t);
            if (!t.encima.isEmpty()) {
                TextView e = texto(t.encima, 18, true, GR); e.setIncludeFontPadding(false);
                LinearLayout.LayoutParams le = new LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT);
                le.topMargin = px(26);
                caja.addView(e, le);
                ultimo = e;
            }
            TextView titulo = null;
            if (!t.titulo.isEmpty()) {
                titulo = texto(t.titulo, t.filaNombre.isEmpty() ? 30 : 24, true, CR); titulo.setIncludeFontPadding(false);
                LinearLayout.LayoutParams lt = new LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT);
                lt.topMargin = px(!t.filaNombre.isEmpty() ? 16 : ultimo == asa ? 19 : 12);
                caja.addView(titulo, lt);
            }
            if (!t.cuerpo.isEmpty() && !t.cuido && !t.guia) {
                LinearLayout cx = new LinearLayout(s);
                cx.setOrientation(LinearLayout.VERTICAL);
                cx.setBackground(fondo(CA, 24, 0));
                if (!t.etiqueta.isEmpty()) {
                    cx.setPadding(px(24), px(25), px(24), px(27));
                    TextView et = texto(t.etiqueta, 16, false, GR); et.setIncludeFontPadding(false);
                    cx.addView(et);
                    TextView q = texto(t.cuerpo, 20, true, CR); q.setIncludeFontPadding(false); q.setMaxLines(3); q.setEllipsize(TextUtils.TruncateAt.END);
                    LinearLayout.LayoutParams lq = new LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT);
                    lq.topMargin = px(9);
                    cx.addView(q, lq);
                } else {
                    // 2-1: el mensaje tal cual va a salir, grande
                    cx.setPadding(px(24), px(21), px(24), px(24));
                    TextView q = texto(t.cuerpo, 22, true, CR); q.setIncludeFontPadding(false); q.setLineSpacing(px(3), 1f); q.setMaxLines(6); q.setEllipsize(TextUtils.TruncateAt.END);
                    cx.addView(q);
                }
                LinearLayout.LayoutParams lx = new LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT);
                lx.topMargin = px(titulo != null ? 18 : 17);
                caja.addView(cx, lx);
            }
            if (!t.filaNombre.isEmpty()) { java.util.List<String[]> fs = new java.util.ArrayList<>(t.filas); fs.add(0, new String[] { t.filaNombre, t.filaEstado, t.filaAntes }); for (String[] fi : fs) {
                LinearLayout f = new LinearLayout(s); f.setGravity(Gravity.CENTER_VERTICAL); f.setBackground(fondo(CA, 24, 0)); f.setPadding(px(14), px(14), px(22), px(14)); f.setMinimumHeight(px(72));
                LinearLayout cu = new LinearLayout(s); cu.setGravity(Gravity.CENTER); cu.setBackground(fondo(CA2, 12, 0)); View o = new View(s); GradientDrawable go = new GradientDrawable(); go.setShape(GradientDrawable.OVAL); go.setStroke(px(2.6f), AM); o.setBackground(go); cu.addView(o, new LinearLayout.LayoutParams(px(24), px(24))); if (fi[2].isEmpty()) f.addView(cu, new LinearLayout.LayoutParams(px(44), px(44)));
                LinearLayout tx = new LinearLayout(s); tx.setOrientation(LinearLayout.VERTICAL); TextView n1 = texto(fi[0], 19, true, CR), n2 = texto(fi[1], 15.5f, false, GR); if (!fi[2].isEmpty()) { android.text.SpannableString ss = new android.text.SpannableString(fi[2] + "   " + fi[1]); ss.setSpan(new android.text.style.StrikethroughSpan(), 0, fi[2].length(), 0); ss.setSpan(new android.text.style.ForegroundColorSpan(AM), fi[2].length(), ss.length(), 0); n2.setText(ss); } n1.setIncludeFontPadding(false); n2.setIncludeFontPadding(false); n1.setMaxLines(1); n1.setEllipsize(TextUtils.TruncateAt.END);
                tx.addView(n1); LinearLayout.LayoutParams l2 = new LinearLayout.LayoutParams(LinearLayout.LayoutParams.WRAP_CONTENT, LinearLayout.LayoutParams.WRAP_CONTENT); l2.topMargin = px(4); tx.addView(n2, l2); LinearLayout.LayoutParams l3 = new LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1); l3.leftMargin = px(fi[2].isEmpty() ? 16 : 8); f.addView(tx, l3);
                LinearLayout.LayoutParams lf2 = new LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT); lf2.topMargin = px(fi == fs.get(0) ? 16 : 8); caja.addView(f, lf2);
            } }
            if (!t.nota.isEmpty() && !t.cuido && !t.guia) {
                TextView n = texto(t.nota, t.filaNombre.isEmpty() ? 18 : 17, false, GR); n.setIncludeFontPadding(false); n.setLineSpacing(px(3), 1f);
                LinearLayout.LayoutParams ln = new LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT);
                ln.topMargin = px(19);
                caja.addView(n, ln);
            }
            if (!t.sola) cuentaHoja = null;
            if (t.cuenta > 0 && !t.sola) {
                // 2-1: el aro de la cuenta atrás con el número, y «Lo envío en 3 segundos»
                final Cuenta cu = new Cuenta(s, t.cuenta);
                LinearLayout.LayoutParams lcu = new LinearLayout.LayoutParams(px(96), px(96));
                lcu.gravity = Gravity.CENTER_HORIZONTAL; lcu.topMargin = px(28);
                caja.addView(cu, lcu);
                cu.leyenda = texto(cu.frase(), 17, false, GR); cu.leyenda.setIncludeFontPadding(false); cu.leyenda.setGravity(Gravity.CENTER);
                LinearLayout.LayoutParams lle = new LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT);
                lle.topMargin = px(8);
                caja.addView(cu.leyenda, lle);
                cuentaHoja = cu;
            }
            // Dos botones grandes, como en los dibujos: el primero crema con letra negra, el segundo gris oscuro
            LinearLayout fila = new LinearLayout(s);
            for (int i = 0; i < t.botones.length && i < t.dichos.length && i < 2; i++) {
                final String dicho = t.dichos[i];
                boolean principal = i == 0;
                TextView b = texto(t.botones[i], 19, true, principal ? BG : CR);
                b.setGravity(Gravity.CENTER);
                b.setBackground(fondo(principal ? CR : CA2, t.altoBotones / 2f, 0));
                b.setFocusable(true);
                b.setOnClickListener(v -> tocado(dicho));
                b.setMinHeight(px(t.altoBotones)); b.setPadding(px(10), px(8), px(10), px(8));   // con la letra en grande el botón crece, no corta
                LinearLayout.LayoutParams lb = new LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.MATCH_PARENT, 1);
                if (i > 0) lb.leftMargin = px(12);
                fila.addView(b, lb);
            }
            LinearLayout.LayoutParams lfb = new LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT);
            lfb.topMargin = px(t.margenBotones);
            caja.addView(fila, lfb);
            estado = texto("", 13, false, GR);
            estado.setVisibility(View.GONE);            // lo que se dice ya está en la hoja; el estado no se ve en este diseño
            caja.addView(estado);
            campo = null;
            caja.setContentDescription((t.aroCabeza.isEmpty() ? "" : t.aroCabeza + ". ") + (t.encima.isEmpty() ? "" : t.encima + ". ") + t.titulo + (t.filaNombre.isEmpty() ? "" : " " + t.filaNombre + ". " + t.filaEstado + ".")
                + (t.etiqueta.isEmpty() ? "" : " " + t.etiqueta + ": ") + (t.subCabeza.isEmpty() ? "" : t.subCabeza + ". ") + (t.codigo.isEmpty() ? "" : Codigos.deletreado(t.codigo)) + (t.cuerpo.isEmpty() ? "" : " " + t.cuerpo) + (t.senales.length == 0 ? "" : " " + String.join(". ", t.senales)) + (t.nota.isEmpty() ? "" : ". " + t.nota));
            WindowManager.LayoutParams p = new WindowManager.LayoutParams(WindowManager.LayoutParams.MATCH_PARENT, WindowManager.LayoutParams.WRAP_CONTENT,
                WindowManager.LayoutParams.TYPE_ACCESSIBILITY_OVERLAY, WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE | WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN, PixelFormat.TRANSLUCENT);
            // Quien esté viendo la pantalla compartida (una estafa de «soporte técnico») no alcanza a ver el código
            if (!t.codigo.isEmpty() && !capturaDePrueba) p.flags |= WindowManager.LayoutParams.FLAG_SECURE;
            p.gravity = Gravity.BOTTOM;
            // Lo que hay que tocar está abajo: la hoja de la guía sale arriba y no lo tapa
            if (t.guia && t.arriba) { p.gravity = Gravity.TOP; g.setCornerRadii(new float[] { 0, 0, 0, 0, r, r, r, r }); asa.setVisibility(View.INVISIBLE); caja.setPadding(px(24), px(28), px(24), px(28)); }
            pPanel = p;
            escribiendo = false; teclado = false;
            wm.addView(caja, p);
            panel = caja;
            if (t.guia) Registro.i(TAG, "panel: guía «" + (t.paso.isEmpty() ? t.aroCabeza : t.paso) + "»" + (t.arriba ? ", arriba" : "")); else
            Registro.i(TAG, "panel: hoja «" + (t.sola && t.cuenta > 0 ? "cuenta tres" : t.titulo.isEmpty() && t.cuenta > 0 ? "antes de enviar" : t.titulo) + "»" + (t.aroCabeza.isEmpty() ? "" : " bajo «" + t.aroCabeza + "»"));
            return true;
        } catch (Exception e) {
            Registro.w(TAG, "sin hoja", e);
            panel = null;
            return false;
        }
    }

    private void bajo(LinearLayout caja, View v, float arriba) {
        LinearLayout.LayoutParams l = new LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT);
        l.topMargin = px(arriba);
        caja.addView(v, l);
    }

    /** Lo de en medio de la lámina 16: el paso en ámbar (con su «bien»), la frase, las piezas y la nota. */
    private void ponerGuia(LinearLayout caja, Tarjeta t) {
        boolean pregunta = t.paso.isEmpty(), suyo = t.paso.startsWith("Este");
        if (!pregunta) {
            LinearLayout f = new LinearLayout(s); f.setGravity(Gravity.CENTER_VERTICAL);
            if (t.bien) { View v = new View(s) {
                    final Paint p = new Paint(Paint.ANTI_ALIAS_FLAG);
                    @Override protected void onDraw(Canvas k) { float c = getWidth() / 2f, u = getWidth() / 26f; p.setStyle(Paint.Style.FILL); p.setColor(CR); k.drawCircle(c, c, c, p); p.setStyle(Paint.Style.STROKE); p.setStrokeCap(Paint.Cap.ROUND); p.setStrokeWidth(2.4f * u); p.setColor(BG); k.drawLine(c - 4.2f * u, c, c - u, c + 3.1f * u, p); k.drawLine(c - u, c + 3.1f * u, c + 4.7f * u, c - 3.1f * u, p); }
                }; LinearLayout.LayoutParams lv = new LinearLayout.LayoutParams(px(26), px(26)); lv.rightMargin = px(10); f.addView(v, lv); }
            TextView p = texto(t.paso, 17, true, AM); p.setIncludeFontPadding(false); f.addView(p); bajo(caja, f, t.bien ? 22 : 27);
        }
        TextView q = texto(t.cuerpo, pregunta ? 22 : suyo ? 24 : 25, true, CR); q.setIncludeFontPadding(false); q.setLineSpacing(px(pregunta ? 3 : 4), 1f); q.setMaxLines(7); q.setEllipsize(TextUtils.TruncateAt.END); bajo(caja, q, pregunta ? 26 : t.bien ? 13 : 15);
        if (t.piezas.length > 0) {
            LinearLayout f = new LinearLayout(s); float ancho = 0; int w = s.getResources().getDisplayMetrics().widthPixels - px(48);
            for (final String z : t.piezas) {
                TextView b = new TextView(s) {
                    final Paint p = new Paint(Paint.ANTI_ALIAS_FLAG);
                    @Override protected void onDraw(Canvas k) { float a = 5 * dp, x = getWidth() - 6 * dp, y = getHeight() - a, h = y - a, rr = h / 2; p.setStyle(Paint.Style.STROKE); p.setStrokeWidth(2.6f * dp); p.setColor(CR); k.drawRoundRect(2 * dp, a, x, y, rr, rr, p); float c = (float) Math.sqrt(.5) * (rr + dp), px = x - rr + c, py = a + rr - c; p.setStyle(Paint.Style.FILL); p.setColor(BG); k.drawCircle(px, py, 7 * dp, p); p.setColor(AM); k.drawCircle(px, py, 4.5f * dp, p); super.onDraw(k); }
                };
                b.setText(z); b.setTextSize(z(21)); b.setTextColor(CR); Letra.media(b); b.setIncludeFontPadding(false); b.setSingleLine(true); b.setEllipsize(TextUtils.TruncateAt.END); b.setGravity(Gravity.CENTER); b.setPadding(px(19), px(5), px(23), px(5)); b.setMinHeight(px(56)); b.setFocusable(true); b.setOnClickListener(v -> tocado(z));
                float an = b.getPaint().measureText(z) + px(42) + px(10); if (ancho > 0 && ancho + an > w) break; ancho += an; LinearLayout.LayoutParams l = new LinearLayout.LayoutParams(LinearLayout.LayoutParams.WRAP_CONTENT, LinearLayout.LayoutParams.WRAP_CONTENT); l.rightMargin = px(8); f.addView(b, l);
            }
            bajo(caja, f, 32);
        }
        TextView n = texto(t.nota, 17, false, GR); n.setIncludeFontPadding(false); n.setLineSpacing(px(3), 1f); bajo(caja, n, t.piezas.length > 0 ? 28 : 30);
    }

    /** Lo de en medio de las dos hojas de «Te cuido» (láminas 11-1 y 11-2), con las medidas del dibujo. */
    private void ponerCuido(LinearLayout caja, Tarjeta t) {
        if (t.sola) { ponerSola(caja, t); return; }
        if (!t.subCabeza.isEmpty()) { TextView d = texto(t.subCabeza, 17, false, GR); d.setIncludeFontPadding(false); bajo(caja, d, 11); }
        if (!t.codigo.isEmpty()) {
            LinearLayout fila = new LinearLayout(s);
            int n = t.codigo.length(), total = s.getResources().getDisplayMetrics().widthPixels - px(48), hueco = px(6), lleno = (total - hueco * (n - 1)) / n, ancho = n < 6 ? Math.min(px(56), lleno) : lleno;
            float tam = Math.min(34 * s.getResources().getDisplayMetrics().scaledDensity, Math.min(ancho * .72f, px(48)));
            for (int i = 0; i < n; i++) {
                TextView c = texto(t.codigo.substring(i, i + 1), 34, true, CR);
                c.setTextSize(TypedValue.COMPLEX_UNIT_PX, tam); c.setIncludeFontPadding(false); c.setGravity(Gravity.CENTER);
                c.setBackground(fondo(CA, 16, 0));
                c.setImportantForAccessibility(View.IMPORTANT_FOR_ACCESSIBILITY_NO);
                LinearLayout.LayoutParams l = new LinearLayout.LayoutParams(ancho, px(66));
                if (i > 0) l.leftMargin = hueco;
                fila.addView(c, l);
            }
            bajo(caja, fila, 20);
            TextView no = texto(t.nota, 17, true, CR); no.setIncludeFontPadding(false); no.setLineSpacing(px(3.6f), 1f);
            bajo(caja, no, 17);
            return;
        }
        TextView f = texto(t.cuerpo, 22, true, CR); f.setIncludeFontPadding(false); f.setLineSpacing(px(2.3f), 1f);
        bajo(caja, f, 16);
        for (int i = 0; i < t.senales.length; i++) {
            LinearLayout fila = new LinearLayout(s);
            fila.setGravity(Gravity.CENTER_VERTICAL);
            fila.setMinimumHeight(px(36));
            TextView e = texto("!", 15, true, AM);
            e.setTextSize(TypedValue.COMPLEX_UNIT_DIP, 15); e.setIncludeFontPadding(false); e.setGravity(Gravity.CENTER); e.setBackground(fondo(CA2, 11, 0));
            e.setImportantForAccessibility(View.IMPORTANT_FOR_ACCESSIBILITY_NO);
            LinearLayout.LayoutParams le = new LinearLayout.LayoutParams(px(22), px(22)); le.leftMargin = px(1);
            fila.addView(e, le);
            TextView q = texto(t.senales[i], 18, false, CR); q.setIncludeFontPadding(false);
            LinearLayout.LayoutParams lq = new LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1); lq.leftMargin = px(13);
            fila.addView(q, lq);
            bajo(caja, fila, i == 0 ? 18 : 0);
        }
        TextView n = texto(t.nota, 17, false, GR); n.setIncludeFontPadding(false); n.setLineSpacing(px(2.6f), 1f);
        bajo(caja, n, 21);
    }

    /** Lo de en medio de las hojas 12-3 y 12-4. */
    private void ponerSola(LinearLayout caja, Tarjeta t) {
        cuentaHoja = null;
        if (t.cuenta > 0) {
            LinearLayout fila = new LinearLayout(s);
            fila.setGravity(Gravity.CENTER_VERTICAL);
            Cuenta cu = new Cuenta(s, t.cuenta); cu.sola = true;
            LinearLayout.LayoutParams lc = new LinearLayout.LayoutParams(px(84), px(84)); lc.leftMargin = px(10);
            fila.addView(cu, lc);
            LinearLayout dos = new LinearLayout(s);
            dos.setOrientation(LinearLayout.VERTICAL);
            TextView a = texto(t.subCabeza, 20, true, CR); a.setIncludeFontPadding(false);
            dos.addView(a);
            TextView b = texto(t.cuerpo, 18, false, GR); b.setIncludeFontPadding(false); b.setLineSpacing(px(2), 1f); b.setMaxLines(4); b.setEllipsize(TextUtils.TruncateAt.END);
            bajo(dos, b, 6);
            LinearLayout.LayoutParams ld = new LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1); ld.leftMargin = px(14);
            fila.addView(dos, ld);
            bajo(caja, fila, 35);
            cuentaHoja = cu;
        } else {
            TextView q = texto(t.cuerpo, 24, true, CR); q.setIncludeFontPadding(false); q.setLineSpacing(px(2.5f), 1f); q.setMaxLines(6); q.setEllipsize(TextUtils.TruncateAt.END);
            bajo(caja, q, 16);
        }
        TextView n = texto(t.nota, 17, false, GR); n.setIncludeFontPadding(false); n.setLineSpacing(px(2.6f), 1f);
        bajo(caja, n, t.cuenta > 0 ? 19 : 18);
    }

    private boolean armarLlamada(final Tarjeta t) {
        try {
            android.widget.FrameLayout caja = new android.widget.FrameLayout(s);
            caja.setBackgroundColor(FONDO_LLAMADA);
            if (hz != null) hz.tapar(caja);
            // el aro grande con quién llama y por dónde, centrado a 300 del borde de arriba
            AroLlamada aro = new AroLlamada(s, t.titulo, t.sub);
            android.widget.FrameLayout.LayoutParams la = new android.widget.FrameLayout.LayoutParams(px(240), px(240), Gravity.TOP | Gravity.CENTER_HORIZONTAL);
            la.topMargin = px(300 - 120);
            caja.addView(aro, la);
            TextView frase = texto(t.cuerpo, 26, true, CR); frase.setIncludeFontPadding(false); frase.setLineSpacing(px(3), 1f);
            android.widget.FrameLayout.LayoutParams lf = new android.widget.FrameLayout.LayoutParams(android.widget.FrameLayout.LayoutParams.MATCH_PARENT, android.widget.FrameLayout.LayoutParams.WRAP_CONTENT, Gravity.TOP);
            lf.topMargin = px(459); lf.leftMargin = px(24); lf.rightMargin = px(24);
            // La frase y su pista van en una columna: con la letra en grande la pista baja en vez de montarse
            LinearLayout col = new LinearLayout(s);
            col.setOrientation(LinearLayout.VERTICAL);
            frase.setMinHeight(px(576 - 459));
            col.addView(frase);
            caja.addView(col, lf);
            TextView di = texto(t.nota, 18, false, GR); di.setIncludeFontPadding(false);
            col.addView(di);
            LinearLayout fila = new LinearLayout(s);
            for (int i = 0; i < t.botones.length && i < t.dichos.length && i < 2; i++) {
                final String dicho = t.dichos[i];
                boolean principal = i == 0;
                TextView b = texto(t.botones[i], 19, true, principal ? BG : CR);
                b.setGravity(Gravity.CENTER);
                b.setBackground(fondo(principal ? CR : CA2, 34, 0));
                b.setFocusable(true);
                b.setOnClickListener(v -> tocado(dicho));
                b.setMinHeight(px(68)); b.setPadding(px(10), px(8), px(10), px(8));
                LinearLayout.LayoutParams lb = new LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.MATCH_PARENT, 1);
                if (i > 0) lb.leftMargin = px(12);
                fila.addView(b, lb);
            }
            android.widget.FrameLayout.LayoutParams lbs = new android.widget.FrameLayout.LayoutParams(android.widget.FrameLayout.LayoutParams.MATCH_PARENT, android.widget.FrameLayout.LayoutParams.WRAP_CONTENT, Gravity.BOTTOM);
            lbs.leftMargin = px(24); lbs.rightMargin = px(24); lbs.bottomMargin = px(32);
            caja.addView(fila, lbs);
            estado = texto("", 13, false, GR);
            estado.setVisibility(View.GONE);
            caja.addView(estado);
            campo = null;
            caja.setContentDescription(t.cuerpo + " " + t.nota);
            WindowManager.LayoutParams p = new WindowManager.LayoutParams(WindowManager.LayoutParams.MATCH_PARENT, WindowManager.LayoutParams.MATCH_PARENT,
                WindowManager.LayoutParams.TYPE_ACCESSIBILITY_OVERLAY, WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE | WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN, PixelFormat.TRANSLUCENT);
            pantallaEntera(p);
            pPanel = p;
            escribiendo = false; teclado = false;
            wm.addView(caja, p);
            panel = caja;
            Registro.i(TAG, "panel: pantalla de llamada de «" + t.titulo + "»" + (t.sub.isEmpty() ? "" : " por «" + t.sub + "»"));
            return true;
        } catch (Exception e) {
            Registro.w(TAG, "sin pantalla de llamada", e);
            panel = null;
            return false;
        }
    }

    /** 0.6, punto 41: una página de «Contesto por ti» a pantalla completa. Tocar un botón vale por decir su respuesta. */
    private boolean armarPagina(final Tarjeta t) {
        try {
            android.widget.FrameLayout caja = new android.widget.FrameLayout(s);
            PaginaNexa pg = t.pagina.hacer(s);
            pg.alTocar(this::tocado);
            if (hz != null && !t.encimaDeTodo && pg.tapaTodo()) hz.tapar(caja);
            caja.addView(pg, new android.widget.FrameLayout.LayoutParams(android.widget.FrameLayout.LayoutParams.MATCH_PARENT, android.widget.FrameLayout.LayoutParams.MATCH_PARENT));
            estado = texto("", 13, false, GR);
            estado.setVisibility(View.GONE);
            caja.addView(estado);
            campo = null;
            caja.setContentDescription(pg.dicho());
            WindowManager.LayoutParams p = new WindowManager.LayoutParams(WindowManager.LayoutParams.MATCH_PARENT, WindowManager.LayoutParams.MATCH_PARENT,
                WindowManager.LayoutParams.TYPE_ACCESSIBILITY_OVERLAY, WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE | WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN, PixelFormat.TRANSLUCENT);
            pantallaEntera(p);
            if (t.encimaDeTodo) { p.width = p.height = 1; p.flags |= WindowManager.LayoutParams.FLAG_NOT_TOUCHABLE; }
            pPanel = p;
            escribiendo = false; teclado = false;
            wm.addView(caja, p);
            panel = caja;
            Registro.i(TAG, "panel: página «" + t.nombrePagina + "»");
            return true;
        } catch (Exception e) {
            Registro.w(TAG, "sin página " + t.nombrePagina, e);
            panel = null;
            return false;
        }
    }

    /** 0.7.1: la página que está puesta cambia sola (un encargo que pasa de «en fila» a andando, o que terminó), sin hablar ni abrir nada. */
    void cambiaPagina(final String nombre, final PaginaNexa.Hacer h) {
        ui.post(() -> {
            if (tarjeta == null || !nombre.equals(tarjeta.nombrePagina) || tarjeta.encimaDeTodo || !(panel instanceof android.widget.FrameLayout)) return;
            try {
                android.widget.FrameLayout caja = (android.widget.FrameLayout) panel; if (!(caja.getChildAt(0) instanceof PaginaNexa)) return;
                PaginaNexa pg = h.hacer(s); pg.alTocar(this::tocado); caja.removeViewAt(0);
                caja.addView(pg, 0, new android.widget.FrameLayout.LayoutParams(android.widget.FrameLayout.LayoutParams.MATCH_PARENT, android.widget.FrameLayout.LayoutParams.MATCH_PARENT));
                caja.setContentDescription(pg.dicho()); Registro.i(TAG, "panel: la página «" + nombre + "» se puso al día");
            } catch (Exception e) { Registro.w(TAG, "no se pudo poner al día la página", e); }
        });
    }

    // Una página aparte del panel (lo urgente con el celular bloqueado, la tarjeta «Contesto por ti» sobre otra app): no
    // escucha ni se cierra sola con el panel. `tocable`: se puede tocar; si no, los toques pasan a la app de abajo.
    private View aparte;
    private final Runnable quitaAparte = () -> { if (aparte != null) { quitar(aparte); aparte = null; } };

    /** Pone la página y avisa si quedó puesta. `ms` > 0: se quita sola a ese tiempo. */
    boolean aparte(final String cual, final PaginaNexa.Hacer h, final boolean tocable, final long ms) {
        final boolean[] puesta = { false };
        final java.util.concurrent.CountDownLatch listo = new java.util.concurrent.CountDownLatch(1);
        ui.post(() -> {
            try {
                ui.removeCallbacks(quitaAparte); quitaAparte.run();
                PaginaNexa pg = h.hacer(s);
                pg.alTocar(d -> { if ("quitar".equals(d)) quitaAparte.run(); else { quitaAparte.run(); enviar(d, false); } });
                int f = WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE | WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN;
                if (!tocable) f |= WindowManager.LayoutParams.FLAG_NOT_TOUCHABLE;
                WindowManager.LayoutParams p = new WindowManager.LayoutParams(WindowManager.LayoutParams.MATCH_PARENT, WindowManager.LayoutParams.MATCH_PARENT,
                    WindowManager.LayoutParams.TYPE_ACCESSIBILITY_OVERLAY, f, PixelFormat.TRANSLUCENT);
                pantallaEntera(p);
                pg.setContentDescription(pg.dicho());
                wm.addView(pg, p);
                aparte = pg;
                puesta[0] = true;
                if (ms > 0) ui.postDelayed(quitaAparte, ms);
                Registro.i(TAG, "panel: página aparte «" + cual + "»");
            } catch (Exception e) { Registro.w(TAG, "sin página aparte " + cual, e); }
            listo.countDown();
        });
        try { listo.await(3, java.util.concurrent.TimeUnit.SECONDS); } catch (InterruptedException e) { Thread.currentThread().interrupt(); }
        return puesta[0];
    }

    /** Como en los dibujos: la pantalla llega hasta el borde de arriba, sin la barra de estado clara encima. */
    private static void pantallaEntera(WindowManager.LayoutParams p) {
        p.gravity = Gravity.TOP | Gravity.START;
        p.flags |= WindowManager.LayoutParams.FLAG_LAYOUT_NO_LIMITS;
        if (Build.VERSION.SDK_INT >= 28) p.layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES;
        if (Build.VERSION.SDK_INT >= 30) { p.setFitInsetsTypes(0); p.layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_ALWAYS; }
    }

    /**
     * 0.6.1: antes de que Nexa toque otra app, nada suyo tapa toda la pantalla. Una página entera (la llamada, «Contesto
     * por ti», lo urgente) se quita; el panel de siempre, que deja ver la app, se queda. Espera a que esté hecho.
     */
    void antesDeTocarOtraApp() {
        final java.util.concurrent.CountDownLatch listo = new java.util.concurrent.CountDownLatch(1);
        ui.post(() -> {
            try {
                ui.removeCallbacks(quitaAparte);
                if (aparte != null) { quitar(aparte); aparte = null; Registro.i(TAG, "panel: quito la página aparte antes de tocar otra app"); }
                if (panel != null && pPanel != null && pPanel.height == WindowManager.LayoutParams.MATCH_PARENT) { Registro.i(TAG, "panel: quito la pantalla entera antes de tocar otra app"); cerrarYa(false); }
            } catch (Exception ignorada) { /* ya no estaba */ }
            listo.countDown();
        });
        if (Looper.myLooper() == Looper.getMainLooper()) return;
        try { listo.await(2, java.util.concurrent.TimeUnit.SECONDS); } catch (InterruptedException e) { Thread.currentThread().interrupt(); }
    }

    void sinAparte() { ui.post(() -> { ui.removeCallbacks(quitaAparte); quitaAparte.run(); }); }

    /** Lo que se pinta a mano dentro de un aro dice si su texto entró completo (lo mira la prueba de letra grande). */
    interface Pintado { boolean entero(); }

    /** El tamaño más grande, entre `min` e `ideal`, con el que `texto` entra en `ancho`; deja `p` con ese tamaño. */
    private static void ajusta(Paint p, String texto, float ideal, float min, float ancho) {
        p.setTextSize(ideal);
        float w = p.measureText(texto);
        if (w > ancho) p.setTextSize(Math.max(min, ideal * ancho / w * .995f));
    }

    /** El aro de Órbita grande de la pantalla 2-4 (radio 96, trazo 16, el punto a -45°) con el nombre y la app dentro. */
    private final class AroLlamada extends View implements Pintado {
        private boolean entero = true;
        private final String quien, por;
        private final Paint p = new Paint(Paint.ANTI_ALIAS_FLAG);
        AroLlamada(Context c, String quien, String por) { super(c); this.quien = quien; this.por = por; setImportantForAccessibility(IMPORTANT_FOR_ACCESSIBILITY_NO); }
        @Override protected void onDraw(Canvas k) {
            float cx = getWidth() / 2f, cy = getHeight() / 2f, r = 96 * dp, sp = getResources().getDisplayMetrics().scaledDensity;
            p.setStyle(Paint.Style.STROKE); p.setStrokeCap(Paint.Cap.ROUND); p.setStrokeWidth(16 * dp); p.setColor(CR);
            k.drawArc(new android.graphics.RectF(cx - r, cy - r, cx + r, cy + r), -45 + 14, 360 - 28, false, p);
            p.setStyle(Paint.Style.FILL); p.setColor(AM);
            k.drawCircle(cx + r * (float) Math.cos(Math.toRadians(-45)), cy + r * (float) Math.sin(Math.toRadians(-45)), 13 * dp, p);
            p.setTextAlign(Paint.Align.CENTER);
            if (Letra.media(getContext()) != null) p.setTypeface(Letra.media(getContext()));
            p.setColor(CR);
            // Con la letra del teléfono en grande crecen hasta donde deja el aro, nunca encima de él (la frase de abajo los repite en grande)
            float ancho = 2 * (r - 22 * dp);
            ajusta(p, quien, Math.min(40 * sp, 56 * dp), 18 * dp, ancho);
            String q = android.text.TextUtils.ellipsize(quien, new android.text.TextPaint(p), ancho, android.text.TextUtils.TruncateAt.END).toString();
            entero = p.measureText(q) <= ancho + 1;
            k.drawText(q, cx, cy - 8 * dp, p);
            if (!por.isEmpty()) {
                p.setColor(GR);
                float nombre = p.getTextSize(), ideal = Math.min(18 * sp, 26 * dp);
                ajusta(p, por, ideal, 11 * dp, ancho);
                float una = p.getTextSize();
                // «WhatsApp Business» no crece en un renglón: si queda muy por debajo de lo que pide la letra, va en dos (nunca más grande que el nombre)
                String[] dos = una < ideal * .8f ? partir(por) : null;
                float z = dos == null ? 0 : enDos(dos, Math.min(ideal, Math.max(una, nombre)));
                if (z > una * 1.1f) {
                    p.setTextSize(z);
                    for (int i = 0; i < 2; i++) k.drawText(dos[i], cx, cy + 16 * dp + z * (.45f + 1.12f * i), p);
                } else {
                    p.setTextSize(una);
                    entero &= p.measureText(por) <= ancho + 1;
                    k.drawText(por, cx, cy + 16 * dp + una * .45f, p);
                }
            }
        }
        /** Los dos renglones más parejos; null si es una sola palabra. */
        private String[] partir(String t) {
            String[] m = null; float menor = Float.MAX_VALUE;
            for (int i = t.indexOf(' '); i > 0; i = t.indexOf(' ', i + 1)) {
                String a = t.substring(0, i), b = t.substring(i + 1); float w = Math.max(p.measureText(a), p.measureText(b));
                if (w < menor) { menor = w; m = new String[] { a, b }; }
            }
            return m;
        }
        /** El tamaño más grande con el que los dos renglones quedan dentro del aro, que abajo se cierra; 0 si no caben. */
        private float enDos(String[] l, float ideal) {
            float libre = 80 * dp;
            for (float z = ideal; z >= 11 * dp; z -= .5f * dp) {
                p.setTextSize(z); boolean cabe = true;
                for (int i = 0; i < 2 && cabe; i++) { float abajo = 16 * dp + z * (.45f + 1.12f * i) + z * .22f; cabe = abajo < libre && p.measureText(l[i]) / 2 <= Math.sqrt(libre * libre - abajo * abajo); }
                if (cabe) return z;
            }
            return 0;
        }
        @Override public boolean entero() { return entero; }
    }

    private Cuenta cuentaHoja;
    private Oido tocarHoja;             // la hoja de 2-1 espera su botón aunque Nexa siga hablando
    private Oido deHoja;                // de quién es esa hoja
    /** Quien avisaba ya decidió por su cuenta (se le acabó el plazo): su hoja no se queda con lo próximo que diga la persona. Si ya hay otra puesta, no la toca. */
    void sueltaHoja(final Oido r) { ui.post(() -> { if (tocarHoja != null && deHoja == r) sinHoja(); }); }
    private void sinHoja() {
        if (tocarHoja == null) return;
        Registro.i(TAG, "panel: suelta la hoja de antes");
        // 0.7.2: si esa hoja ya estaba oyendo su «espera», deja de oír para ella: el «sí» a la pregunta nueva se lo quedaba la cuenta atrás de antes
        if (alOir == tocarHoja) { alOir = null; sinTonoFin = false; }
        tocarHoja = null;
    }

    /** El aro de la cuenta atrás de la pantalla 2-1: carril gris, arco ámbar que se acorta y el número en el centro. */
    private final class Cuenta extends View {
        final int total; long desde; TextView leyenda; int ultimo = -1;
        boolean sola;                       // lámina 12: aro crema de 34 con el punto en la punta de lo que queda
        private final Paint p = new Paint(Paint.ANTI_ALIAS_FLAG);
        Cuenta(Context c, int total) { super(c); this.total = total; setImportantForAccessibility(IMPORTANT_FOR_ACCESSIBILITY_NO); }
        void empezar() { desde = SystemClock.uptimeMillis(); invalidate(); }
        int falta() { if (desde == 0) return total; return (int) Math.max(0, Math.ceil(total - (SystemClock.uptimeMillis() - desde) / 1000.0)); }
        String frase() { int n = falta(); return "Lo envío en " + n + (n == 1 ? " segundo" : " segundos"); }
        @Override protected void onDraw(Canvas k) {
            float cx = getWidth() / 2f, cy = getHeight() / 2f, r = 40 * dp;
            float queda = desde == 0 ? 1f : Math.max(0f, 1f - (SystemClock.uptimeMillis() - desde) / (total * 1000f));
            if (sola) {
                r = 34 * dp; float g = 350 * queda;
                p.setStyle(Paint.Style.STROKE); p.setStrokeCap(Paint.Cap.ROUND); p.setStrokeWidth(8 * dp);
                p.setColor(CA2); k.drawCircle(cx, cy, r, p);
                p.setColor(CR); k.drawArc(new android.graphics.RectF(cx - r, cy - r, cx + r, cy + r), -90, g, false, p);
                p.setStyle(Paint.Style.FILL); p.setColor(AM); double q = Math.toRadians(g - 90);
                k.drawCircle(cx + r * (float) Math.cos(q), cy + r * (float) Math.sin(q), 7 * dp, p);
                p.setColor(CR); p.setTextAlign(Paint.Align.CENTER); p.setTextSize(27 * dp);
                if (Letra.media(getContext()) != null) p.setTypeface(Letra.media(getContext()));
                k.drawText(String.valueOf(Math.max(1, falta())), cx, cy + 9 * dp, p);
                if (desde != 0 && queda > 0) postInvalidateOnAnimation();
                return;
            }
            p.setStyle(Paint.Style.STROKE); p.setStrokeCap(Paint.Cap.ROUND); p.setStrokeWidth(8 * dp);
            p.setColor(CA2); k.drawCircle(cx, cy, r, p);
            p.setColor(AM); k.drawArc(new android.graphics.RectF(cx - r, cy - r, cx + r, cy + r), -90, 360 * queda, false, p);
            p.setStyle(Paint.Style.FILL); p.setColor(CR); p.setTextAlign(Paint.Align.CENTER); p.setTextSize(Math.min(38 * getResources().getDisplayMetrics().scaledDensity, 46 * dp));
            if (Letra.media(getContext()) != null) p.setTypeface(Letra.media(getContext()));
            int n = falta();
            k.drawText(String.valueOf(Math.max(1, n)), cx, cy + p.getTextSize() * .368f, p);
            if (leyenda != null && n != ultimo) { ultimo = n; leyenda.setText(frase()); }
            if (desde != 0 && queda > 0) postInvalidateOnAnimation();
        }
    }

    /** Solo en pruebas: como tocar el botón de la tarjeta que vale por `dicho`. */
    void botonDePrueba(final String dicho) {
        ui.post(() -> {
            Tarjeta t = tarjeta;
            if (panel == null || t == null || !java.util.Arrays.asList(t.dichos).contains(dicho)) { Registro.i(TAG, "panel: no hay un botón que valga «" + dicho + "»"); return; }
            tocado(dicho);
        });
    }

    /** Un botón de la tarjeta: vale por haber dicho su respuesta. */
    private void tocado(final String dicho) {
        ui.removeCallbacks(pronto); ui.removeCallbacks(finDeVoz); ui.removeCallbacks(autoCierre); ui.removeCallbacks(finAbierta);
        if (trasCallar != null) { ui.removeCallbacks(trasCallar); trasCallar = null; }
        alCallar = null; vigilando = false; abierta = false; resto = "";
        if (voz != null) { try { voz.stop(); } catch (Exception ignorada) { /* nada sonando */ } }
        if (oido != null) { try { oido.cancel(); } catch (Exception ignorada) { /* nada que cancelar */ } }
        calloEn = SystemClock.uptimeMillis();
        aroLibre();
        Registro.i(TAG, "panel: botón tocado");
        if (alOir != null) { Oido r = alOir; alOir = null; sinTonoFin = false; EscuchaNexa.pausa(false); r.dicho(dicho); return; }
        if (tocarHoja != null) { Oido r = tocarHoja; tocarHoja = null; ui.removeCallbacks(finDeVoz); EscuchaNexa.pausa(false); r.dicho(dicho); return; }
        EscuchaNexa.pausa(false);
        enviar(dicho, false);
    }

    // ── La burbuja dice qué pasa ────────────────────────────────────────────────
    private boolean trabajando;         // hay una tarea en marcha: al dejar de oír vuelve a «trabaja», no a «lista»
    private final Runnable aLista = () -> ponAro(trabajando ? AroBurbuja.TRABAJA : AroBurbuja.LISTA);

    private void ponAro(int e) {
        ApoyoActivity.oyendo(e == AroBurbuja.OYE);      // la tarjeta de apoyo también enseña cuándo oye
        if (hz != null) {
            ui.removeCallbacks(cierreHz);
            if (estHz == e) return;
            estHz = e;
            Registro.i("BurbujaNexa", "burbuja: " + AroBurbuja.NOMBRES[e]);
            alHorizonte(e);
            return;
        }
        if (aro == null || aro.estado() == e) return;
        aro.estado(e);
        Registro.i("BurbujaNexa", "burbuja: " + AroBurbuja.NOMBRES[e]);   // etiqueta aparte: el registro de ManosNexa lo leen las pruebas de la 0.4 por sus últimas líneas
    }

    private void aro(int e) {
        ui.removeCallbacks(aLista);
        ponAro(e);
        // «Hecho» y «falló» se quedan un momento a la vista y vuelven solos
        if (e == AroBurbuja.HECHO || e == AroBurbuja.FALLO) ui.postDelayed(aLista, 2400);
    }

    /** Dejó de oír o de hablar: vuelve a lo que estaba. */
    private void aroLibre() { quitarOyendo(); if (hz != null ? estHz == AroBurbuja.OYE : aro != null && aro.estado() == AroBurbuja.OYE) aro(trabajando ? AroBurbuja.TRABAJA : AroBurbuja.LISTA); }

    /** Pantalla 1-3: al empezar a oír por un pedido (no en la conversación abierta ni al sostener la burbuja), la hoja «Te escucho». */
    private void ponerOyendo() {
        // nunca sobre la pantalla de bloqueo: taparía las teclas del PIN
        // ni cuando oye la respuesta a una pregunta con su tarjeta («¿Te lo leo?»): la tarjeta lleva sus propios botones
        // 0.6.1: la hoja grande solo sale cuando la persona tocó la burbuja para hablar. Al terminar una tarea, tras una pregunta
        // o al despertarla con «nexa», sigue oyendo igual, y eso se ve en el aro de la burbuja: la hoja tapaba media pantalla
        if (!hojaPorToque || hz != null) return;          // 0.6.9: con Horizonte no hay hoja; lo dice la burbuja de la orilla
        if (abierta || sostenido || callado || escribiendo || vetado || alOir != null || tarjeta != null || bloqueada()) return;
        if (oyendo == null) oyendo = new Oyendo(s, wm);
        if (oyendo.puesta()) return;
        oyendo.mostrar(s, this::escribirDesdeHoja, this::cancelarEscucha);
        if (oyendo.puesta() && boton != null) boton.setAlpha(0f);       // como en el dibujo: mientras está la hoja, la burbuja no se ve
        if (oyendo.puesta()) Registro.i(TAG, "panel: muestra «" + Oyendo.TITULO + "» con «" + Oyendo.ESCRIBIR + "» y «" + Oyendo.BOTON + "»");
    }
    private boolean hojaPorToque;       // la escucha la pidió un toque a la burbuja: solo entonces va la hoja «Te escucho»
    private long cerradoEn;             // cuándo la cerró la persona: después de eso no vuelve a salir sola

    /** Milisegundos desde que la persona cerró el panel o la escucha (Long.MAX_VALUE si nunca). */
    long msDesdeQueLaCerraron() { return cerradoEn == 0 ? Long.MAX_VALUE : SystemClock.uptimeMillis() - cerradoEn; }

    private void quitarOyendo() {
        if (oyendo == null || !oyendo.puesta()) return;
        oyendo.quitar();
        if (boton != null && !sostenido) boton.setAlpha(1f);
    }

    /** «Escribir» en la hoja: deja de oír, como tocar el campo, y abre el teclado en el campo del panel. */
    private void escribirDesdeHoja() {
        Registro.i(TAG, "panel: «Escribir» en la hoja de escucha");
        quitarOyendo();
        aroLibre();
        if (panel == null && !armar()) return;
        escribir();
        if (campo != null) {
            campo.requestFocus();
            ui.postDelayed(() -> {
                try { ((android.view.inputmethod.InputMethodManager) s.getSystemService(Context.INPUT_METHOD_SERVICE)).showSoftInput(campo, android.view.inputmethod.InputMethodManager.SHOW_IMPLICIT); }
                catch (Exception ignorada) { /* sin teclado */ }
            }, 150);
        }
    }

    /** «Cancelar» en la hoja: deja de oír sin hacer nada. */
    private void cancelarEscucha() {
        Registro.i(TAG, "panel: escucha cancelada por la persona");
        hojaPorToque = false; cerradoEn = SystemClock.uptimeMillis();
        ui.removeCallbacks(pronto);
        try { if (oido != null) oido.cancel(); } catch (Exception ignorada) { /* ya había terminado */ }
        alOir = null;
        aroLibre();
        tono(false);
        EscuchaNexa.pausa(false);
        ui.postDelayed(autoCierre, 3000);
    }

    /** Lo avisa ManosNexa al empezar una tarea. */
    void trabaja() { ui.post(() -> { trabajando = true; aro(AroBurbuja.TRABAJA); dialOcupado(true); }); }

    /** Lo avisa ManosNexa al terminar: bien, mal o con una pregunta pendiente (ahí vuelve a «lista» y enseguida a «te oye»). */
    void termino(final boolean bien, final boolean pregunta) {
        ui.post(() -> {
            trabajando = false;
            dialOcupado(false);
            if (pregunta) { aro(AroBurbuja.LISTA); return; }
            aro(bien ? AroBurbuja.HECHO : AroBurbuja.FALLO);
            vibrar(bien);
        });
    }

    /** Cada final se siente distinto: un toque corto si salió, dos si falló. Va con «Tonos al escuchar». */
    private void vibrar(boolean bien) {
        if (!Ajustes.sonidos(s)) return;
        try {
            android.os.Vibrator v = (android.os.Vibrator) s.getSystemService(Context.VIBRATOR_SERVICE);
            if (v == null || !v.hasVibrator()) return;
            long[] ritmo = bien ? new long[] { 0, 35 } : new long[] { 0, 45, 90, 45 };
            if (Build.VERSION.SDK_INT >= 26) v.vibrate(android.os.VibrationEffect.createWaveform(ritmo, -1)); else v.vibrate(ritmo, -1);
        } catch (Exception ignorada) { /* teléfono sin vibrador */ }
    }

    // ── El dial de media luna ───────────────────────────────────────────────────
    // Tocar la burbuja abre la media luna del diseño pegada a su lado, y debajo el panel de siempre, que ya escucha.
    private DialNexa dial;
    private WindowManager.LayoutParams pDial;
    private int marcoDial;                  // dónde empieza en la pantalla el marco de las demás ventanas de Nexa
    private boolean delDial;            // lo que se va a pedir lo eligió la persona en el dial
    private String subDial = "";        // el renglón gris de la tarjeta del resultado

    private void abrirDial() {
        if (dial != null || boton == null || pBoton == null || bloqueada()) return;
        try {
            DisplayMetrics dm = s.getResources().getDisplayMetrics();
            final int ancho = dm.widthPixels, alto = dm.heightPixels;
            final boolean derecha = pBoton.x + px(28) >= ancho / 2;
            // Las medidas del diseño son para 390 de ancho; acostado, la media luna no pasa de la mitad del alto
            final float k = Math.min(ancho, alto * 0.5f) / 390f, r = 178 * k;
            final float tope = r + px(36), fondo = Math.max(tope, alto * 0.51f);
            // La burbuja vive en el marco de las ventanas de Nexa, debajo de la barra de estado; la media luna cubre la
            // pantalla entera, como en el diseño, así que su centro se da en la pantalla
            final int[] lb = new int[2];
            boton.getLocationOnScreen(lb);
            final int marco = Math.max(0, Math.min(lb[1] - pBoton.y, px(96)));
            final float cy = Math.max(tope, Math.min(pBoton.y + px(28), fondo)) + marco;
            // El panel va encima del dial: si ya estaba, se quita y abrir() lo pone de nuevo
            if (panel != null) { quitar(panel); panel = null; estado = null; campo = null; tarjeta = null; escribiendo = false; teclado = false; }
            final DialNexa d = new DialNexa(s, derecha, cy, k, new DialNexa.Escucha() {
                @Override public void elegida(int cual) { elegirDial(cual); }
                @Override public void giro(int cual) { Registro.i(TAG, "dial: gira a «" + DialNexa.OPCIONES[cual] + "»"); if (dial != null) dial.announceForAccessibility(DialNexa.OPCIONES[cual]); }
                @Override public void fuera() { Registro.i(TAG, "dial: toque fuera"); cerrarLaPersona(); }
            });
            WindowManager.LayoutParams p = new WindowManager.LayoutParams(WindowManager.LayoutParams.MATCH_PARENT, WindowManager.LayoutParams.MATCH_PARENT, WindowManager.LayoutParams.TYPE_ACCESSIBILITY_OVERLAY,
                WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE | WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN, PixelFormat.TRANSLUCENT);
            p.gravity = Gravity.TOP | Gravity.START;
            if (Build.VERSION.SDK_INT >= 30) { p.setFitInsetsTypes(0); p.layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_ALWAYS; }
            else if (Build.VERSION.SDK_INT >= 28) p.layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES;
            wm.addView(d, p);
            dial = d; pDial = p; marcoDial = marco;
            subDial = "";
            boton.setVisibility(View.INVISIBLE);     // la media luna sale de donde estaba la burbuja y la reemplaza mientras está abierta
            Registro.i(TAG, "dial: abierto a la " + (derecha ? "derecha" : "izquierda") + ", centro " + (derecha ? ancho : 0) + "," + Math.round(cy) + ", radio " + Math.round(r) + ", elegida «" + DialNexa.OPCIONES[d.elegida()] + "»");
        } catch (Exception e) { Registro.w(TAG, "sin dial", e); dial = null; pDial = null; }
    }

    private void quitarDial() {
        if (dial == null) return;
        quitar(dial);
        dial = null; pDial = null; delDial = false;
        if (boton != null) boton.setVisibility(vetado ? View.INVISIBLE : View.VISIBLE);
        Registro.i(TAG, "dial: cerrado");
    }

    // Mientras Nexa trabaja, la media luna deja pasar los toques: así Nexa (y la persona) pueden tocar la app de abajo
    private void dialOcupado(boolean si) {
        if (dial == null || pDial == null) return;
        dial.ocupado(si);
        if (si) pDial.flags |= WindowManager.LayoutParams.FLAG_NOT_TOUCHABLE; else pDial.flags &= ~WindowManager.LayoutParams.FLAG_NOT_TOUCHABLE;
        try { wm.updateViewLayout(dial, pDial); } catch (Exception ignorada) { /* ya no está */ }
    }

    private void elegirDial(int cual) {
        if (dial == null) return;
        Registro.i(TAG, "dial: elegida «" + DialNexa.OPCIONES[cual] + "»");
        switch (cual) {
            case DialNexa.ESCRIBIR:
                // Un mensaje, por voz: a quién y qué. Lo que falte lo pregunta Nexa, y nada sale sin leerlo antes.
                preguntar("¿A quién le escribo, y qué le digo?", dicho -> {
                    String d = dicho == null ? "" : dicho.trim();
                    if (d.isEmpty()) { ui.postDelayed(autoCierre, 2500); return; }
                    String l = Parecido.llano(d);
                    enviar(Ordenes.entender(d) != null ? d : "escríbele " + (l.startsWith("a ") || l.startsWith("al ") ? "" : "a ") + d);
                });
                return;
            case DialNexa.LEER: subDial = "Leído en voz alta"; delDial = true; enviar("lee lo que dice mi pantalla"); return;
            case DialNexa.TRADUCIR: subDial = "Traducido, en voz alta"; delDial = true; enviar("traduce lo que dice mi pantalla"); return;
            default: subDial = "Descrito en voz alta"; delDial = true; enviar("describe lo que hay en mi pantalla");
        }
    }

    static final long SOSTENER_MS = 450;

    /** La burbuja quedó presionada: calla a Nexa si hablaba y escucha hasta que la suelten. */
    private void sostener(boolean conTono) {
        if (sostenido || escribiendo || vetado) return;
        ui.removeCallbacks(trasSoltar); soltoEn = 0; sostenido = true; fueSostenida = true; sostDesde = SystemClock.uptimeMillis(); empiezaYa();
        Registro.i(TAG, "burbuja: sostenida, escucho mientras la sostienes");
        try { if (voz != null) voz.stop(); } catch (Exception ignorada) { /* motor sin arrancar */ }
        if (boton != null) boton.performHapticFeedback(android.view.HapticFeedbackConstants.LONG_PRESS);
        // Como en la pantalla 1-4: la burbuja crece donde está, al lado «‹ Cancelar» y abajo la tarjeta
        int cx = 0, cy = 0;
        if (boton != null) { int[] xy = new int[2]; boton.getLocationOnScreen(xy); cx = xy[0] + boton.getWidth() / 2; cy = xy[1] + boton.getHeight() / 2; }
        if (sosten == null && hz == null) sosten = new Sosten(s, wm);
        if (hz == null) sosten.mostrar(s, cx, cy);
        if (hz == null && sosten.puesto()) {
            if (boton != null) boton.setAlpha(0f);
            if (panel != null) panel.setVisibility(View.INVISIBLE);       // como en el dibujo: solo la burbuja grande y la tarjeta
            if (nota != null) nota.setVisibility(View.INVISIBLE);
            if (dial != null) dial.setVisibility(View.INVISIBLE);
            Registro.i(TAG, "panel: muestra «" + Sosten.TITULO + "» y «‹ Cancelar»");
        }
        callado = true; otraVez = false;                          // sin «Te escucho…»: el aviso de arriba ya lo dice
        escuchar();
        if (conTono) tono(true);
    }

    private void quitarSosten() {
        if (sosten != null) sosten.quitar();
        if (boton != null) boton.setAlpha(1f);
        if (panel != null) panel.setVisibility(View.VISIBLE);
        if (nota != null) nota.setVisibility(View.VISIBLE);
        if (dial != null) dial.setVisibility(View.VISIBLE);
    }

    // Al soltar, el micrófono se cierra ya. Si el reconocedor no entrega nada (ni texto ni error), no queda esperando: se cierra del todo
    private static final long SUELTA_MS = 3000; private long soltoEn;
    private final Runnable trasSoltar = () -> {
        if (soltoEn == 0 || sostenido) return; soltoEn = 0; Registro.i(TAG, "burbuja: la soltó y no llegó nada, cierro el micrófono");
        try { if (oido != null) oido.cancel(); } catch (Exception ignorada) { /* ya había terminado */ } ui.removeCallbacks(pronto); aroLibre(); EscuchaNexa.pausa(false);
        String p = parcial; if (alOir != null || p != null && !p.trim().isEmpty()) { oyo(p); return; } cerrarCallada();
    };

    /** La soltaron: lo que oyó se envía como cualquier orden dicha. */
    private void soltar() {
        if (!sostenido) return;
        sostenido = false;
        quitarSosten();
        Registro.i(TAG, "burbuja: soltada, envío lo que oí");
        soltoEn = SystemClock.uptimeMillis(); ui.removeCallbacks(trasSoltar); ui.postDelayed(trasSoltar, SUELTA_MS);
        if (pruebaOido) return;                                   // en pruebas lo oído llega por adb
        try { if (oido != null) oido.stopListening(); } catch (Exception ignorada) { /* ya había terminado */ }
    }

    /** Deslizó a la izquierda mientras la sostenía: no se envía nada. */
    private void cancelarSostenido() {
        if (!sostenido) return;
        sostenido = false;
        quitarSosten();
        Registro.i(TAG, "burbuja: cancelado al deslizar, no envío nada");
        ui.removeCallbacks(pronto);
        try { if (oido != null) oido.cancel(); } catch (Exception ignorada) { /* ya había terminado */ }
        aroLibre();
        EscuchaNexa.pausa(false);
        avisar("Cancelado.", () -> ui.postDelayed(autoCierre, 1500));
    }

    /** Solo en pruebas. «abre»: como tocar la burbuja. «izquierda» / «derecha»: lleva la burbuja a ese lado. «opcion:N»: como activarla con TalkBack. */
    void dialDePrueba(final String que) {
        ui.post(() -> {
            try {
                if (hz != null && ("abre".equals(que) || "donde".equals(que) || "izquierda".equals(que) || "derecha".equals(que) || que.startsWith("atajo:"))) hz.dePrueba(que);
                // con Horizonte no hay hoja: «Escribir» es su atajo y «Cancelar» es tocarla otra vez mientras oye
                else if (hz != null && "hoja_escribir".equals(que)) hz.dePrueba("atajo:escribir");
                else if (hz != null && "hoja_cancelar".equals(que)) hz.dePrueba("abre");
                else if ("abre".equals(que)) { if (boton != null) boton.performClick(); }
                else if ("sostener".equals(que)) sostener(true);
                else if ("donde".equals(que) && boton != null) { int[] xy = new int[2]; boton.getLocationOnScreen(xy); Registro.i(TAG, "burbuja: centro " + (xy[0] + boton.getWidth() / 2) + "," + (xy[1] + boton.getHeight() / 2) + " visible=" + boton.isShown()); }
                else if ("soltar".equals(que)) soltar();
                else if ("hoja_escribir".equals(que)) { if (oyendo != null && oyendo.puesta()) escribirDesdeHoja(); else Registro.i(TAG, "prueba: no había hoja de escucha"); }
                else if ("hoja_cancelar".equals(que)) { if (oyendo != null && oyendo.puesta()) cancelarEscucha(); else Registro.i(TAG, "prueba: no había hoja de escucha"); }
                else if ("deslizar_cancela".equals(que)) cancelarSostenido();
                else if ("izquierda".equals(que) || "derecha".equals(que)) { Ajustes.flotanteEn(s, "izquierda".equals(que) ? 0f : 1f, 0.5f); if (boton != null && pBoton != null) { colocarBoton(); wm.updateViewLayout(boton, pBoton); } Registro.i(TAG, "boton: llevado a la " + que); }
                else if (que != null && que.startsWith("opcion:") && dial != null) dial.getChildAt(Integer.parseInt(que.substring(7))).performClick();
            } catch (Exception e) { Registro.w(TAG, "prueba del dial", e); }
        });
    }

    // ── 0.6.9 · Horizonte ──────────────────────────────────────────────────────
    private HorizonteNexa hz;
    private int estHz = -1;
    private boolean falloHz;            // terminó mal: lo próximo que diga sale en ámbar, como un fallo
    boolean conHorizonte() { return hz != null; }
    HorizonteNexa horizonteDePrueba() { return hz; }
    void escena(String e) { if (hz != null) hz.escena(e); }
    void paso(String t) { if (hz != null && trabajando && t != null && !t.isEmpty()) hz.hacer(t); }
    private boolean diaHz;
    void mensajeDelDia(boolean si) { diaHz = si; if (hz != null) hz.mensajeDelDia(si); }
    private final Runnable cierreHz = () -> { if (hz != null) { String e = hz.estado(); if ("oyendo".equals(e) || "pensando".equals(e) || "haciendo".equals(e)) hz.cerrar(); } };
    private final Runnable falloMudo = () -> { if (hz != null && falloHz) { falloHz = false; hz.fallar(""); } };

    /** Lo que antes dibujaba el aro, ahora lo hace Horizonte. «Lista» espera un instante: casi siempre sigue «trabaja» y no se ve el cierre. */
    private void alHorizonte(int e) {
        switch (e) {
            case AroBurbuja.TRABAJA: { String h = hz.estado(); if (!"pensando".equals(h) && !"haciendo".equals(h)) hz.pensar(); break; }
            case AroBurbuja.HECHO: falloHz = false; hz.acabar(); break;
            case AroBurbuja.FALLO: falloHz = true; ui.removeCallbacks(falloMudo); ui.postDelayed(falloMudo, 900); break;
            case AroBurbuja.LISTA: ui.postDelayed(cierreHz, 320); break;
            default: break;                                   // «oye»: ya lo dijo escuchar()
        }
    }

    /** El panel de texto: con Horizonte no se ve ni se toca, salvo para escribir. Lo que Nexa dice sale en la lengüeta. */
    private void panelHz() {
        if (panel == null || pPanel == null || panel != campoPadre()) return;
        boolean oculto = hz != null && !escribiendo;
        panel.setAlpha(oculto ? 0f : 1f);
        int quitarle = WindowManager.LayoutParams.FLAG_NOT_TOUCHABLE | WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE;
        int f = oculto ? pPanel.flags | quitarle : pPanel.flags & ~quitarle;
        if (!escribiendo && bloqueada()) f |= WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE;      // en la pantalla de bloqueo las teclas son del PIN
        if (f == pPanel.flags) return;
        pPanel.flags = f;
        try { wm.updateViewLayout(panel, pPanel); } catch (Exception ignorada) { /* ya no está */ }
    }
    // el panel de texto es el que tiene el campo; las tarjetas, hojas y llamadas se ven siempre
    private View campoPadre() { View v = campo; while (v != null && v.getParent() instanceof View) { v = (View) v.getParent(); if (v == panel) return panel; } return null; }

    /** Lo que pasa con un toque a Horizonte. */
    private final class AlHorizonte implements HorizonteNexa.Panel {
        @Override public void hablarAhora() {
            boolean habla = false;
            try { habla = voz != null && voz.isSpeaking(); } catch (Exception ignorada) { /* motor sin arrancar */ }
            if (habla && panel != null) { interrumpir(); return; }
            // tocarla es hablar: sin «Dime», sin hoja y sin dial. Oye desde ya y se ve
            hojaPorToque = true; empiezaYa();
            ui.removeCallbacks(autoCierre);
            soltarOido();
            vestir(null);
            if (panel == null && !armar()) return;
            fallos = 0;
            escuchar();
        }
        @Override public void cerrarAhora() { Registro.i(TAG, "panel: escucha cancelada por la persona"); cerrarLaPersona(); }
        @Override public void pararAhora() {
            s.pararTarea();
            try { if (voz != null) voz.stop(); } catch (Exception ignorada) { /* nada sonando */ }
            Registro.i(TAG, "panel: la persona paró lo que hacía");
        }
        @Override public void sostener() { PanelNexa.this.sostener(false); }
        @Override public void soltar(boolean enviar) { if (enviar) PanelNexa.this.soltar(); else cancelarSostenido(); }
        @Override public void atajo(String cual) {
            if ("escribir".equals(cual)) { escribirDesdeHoja(); return; }
            ui.removeCallbacks(pronto);
            try { if (oido != null) oido.cancel(); } catch (Exception ignorada) { /* ya había terminado */ }
            alOir = null;
            switch (cual) {
                case "repetir": avisar(ultimoDicho == null || ultimoDicho.isEmpty() ? "Todavía no te he dicho nada." : ultimoDicho, () -> ui.postDelayed(autoCierre, 2500)); return;
                case "leer": enviar("lee lo que dice mi pantalla"); return;
                case "traducir": enviar("traduce lo que dice mi pantalla"); return;
                case "describir": enviar("describe lo que hay en mi pantalla"); return;
                case "esconder": Ajustes.flotante(s, false); avisar("Escondí la burbuja. Di «nexa» cuando me necesites; la vuelves a encender en Nexa.", () -> { boton(false); ui.postDelayed(autoCierre, 1500); }); return;
                default: cerrarLaPersona();
            }
        }
        @Override public void respuesta(int i, String texto) { oyo(texto); }
        @Override public void movida(int lado, float fy) { Ajustes.flotanteEn(s, lado > 0 ? 1f : 0f, fy); }
        @Override public boolean sonidos() { return Ajustes.sonidos(s); }
    }

    /** Dos toques en el mando de las gafas: lo mismo que tocar la burbuja. */
    private void toqueDeGafas() {
        if (vetado) return;
        String e = hz == null ? "reposo" : hz.estado(); AlHorizonte p = new AlHorizonte();
        if ("oyendo".equals(e) || "preguntando".equals(e) || "fallo".equals(e)) { hz.cerrar(); p.cerrarAhora(); }
        else if ("haciendo".equals(e) || "pensando".equals(e)) p.pararAhora();
        else p.hablarAhora();
    }

    /** Lo que se toca en el inicio de Lurveta OS (solo en la versión de prueba): lo mismo que en la burbuja. */
    private final class AlInicio implements InicioNexa.Quien {
        // El micrófono del inicio nunca la apaga (para eso está «Cancelar»). Si ya estaba oyendo por otro camino, sigue oyendo y se dibuja:
        // no puede oír sin que se vea. Con la conversación abierta sin tocarla, empieza a oírle a la persona desde ya
        @Override public void toque() {
            if (vetado) return; String e = hz == null ? "reposo" : hz.estado();
            if ("oyendo".equals(e) && !(abierta && alOir == null)) { Registro.i(TAG, "inicio: ya estaba oyendo, sigue y se ve"); InicioNexa.di("oir"); return; }
            if ("haciendo".equals(e) || "pensando".equals(e)) { toqueDeGafas(); return; }
            if (abierta) { ui.removeCallbacks(finAbierta); abierta = false; } new AlHorizonte().hablarAhora();
        }
        @Override public void cancelar() {
            String e = hz == null ? "reposo" : hz.estado(); AlHorizonte p = new AlHorizonte();
            if ("haciendo".equals(e) || "pensando".equals(e)) p.pararAhora(); else { if (hz != null) hz.cerrar(); p.cerrarAhora(); }
        }
        @Override public void elige(int n, String texto) { if (texto != null && !texto.isEmpty()) oyo(texto); }
        @Override public void leer(String texto) { if (panel == null && !armar()) return; avisar(texto, () -> ui.postDelayed(autoCierre, 1500)); }
        // «Cámara con la mano»: la foto que la persona pidió mirar. Se lo dice también en voz alta, porque hay quien no puede leerlo
        @Override public String[] mira(android.graphics.Bitmap f) { ManosNexa.Hecho h = s.mirarFoto(f, "", false, false); decirSolo(h.texto); return new String[] { h.ok ? "decir" : "fallar", h.texto }; }
        @Override public void frente(boolean si) { ui.post(() -> { if (hz != null) hz.enInicio(si); }); }
        @Override public boolean oye() { return Ajustes.escucha(s) && !dormido; }
    }

    // ── Botón flotante ──────────────────────────────────────────────────────────
    void boton(boolean ver) {
        ui.post(() -> {
            // 0.6.9: la burbuja es Horizonte, la del diseño aprobado. Reemplaza al aro, la hoja «Te escucho», el dial y la pastilla «Parar»
            if (!ver) { if (hz != null) hz.quitar(); hz = null; estHz = -1; quitar(boton); boton = null; aro = null; return; }
            if (hz != null || boton != null) return;
            hz = new HorizonteNexa(s, new AlHorizonte());
            hz.poner();
            PuenteGafas.conectar(s, this::toqueDeGafas);
            InicioNexa.conectar(s, new AlInicio());
            if (InicioNexa.dibujaAlla()) hz.enInicio(true);
            if (dormido) hz.sorda(true);
            if (vetado) hz.banco(true);
            return;
        });
    }

    private void botonViejo(boolean ver) {
        ui.post(() -> {
            if (!ver) { quitar(boton); boton = null; aro = null; return; }
            if (boton != null) return;
            try {
                final AroBurbuja v = new AroBurbuja(s);
                aro = v;
                v.sorda(dormido);
                // Si Nexa está hablando, tocar la burbuja la calla y la pone a escuchar
                v.setOnClickListener(x -> { boolean habla = false; try { habla = voz != null && voz.isSpeaking(); } catch (Exception ignorada) { /* motor sin arrancar */ } if (habla && panel != null) { interrumpir(); cortadoPorToque = true; } else { hojaPorToque = true; abrirDial(); abrir(true); } });
                final WindowManager.LayoutParams p = new WindowManager.LayoutParams(px(56), px(56), WindowManager.LayoutParams.TYPE_ACCESSIBILITY_OVERLAY,
                    WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE | WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN, PixelFormat.TRANSLUCENT);
                p.gravity = Gravity.TOP | Gravity.START;
                pBoton = p;
                colocarBoton();
                // Se puede arrastrar con el dedo a donde estorbe menos. Arrastrar no cuenta como toque.
                final int holgura = ViewConfiguration.get(s).getScaledTouchSlop();
                // Mantenerla presionada, sin moverla, es hablar como en un audio de WhatsApp: escucha mientras la sostienes y al
                // soltarla envía lo que oyó; deslizar a la izquierda mientras la sostienes cancela (punto 43)
                final Runnable aSostener = () -> sostener(true);
                v.setOnTouchListener(new View.OnTouchListener() {
                    float x0, y0; int px0, py0; boolean arrastra;
                    @Override public boolean onTouch(View w, MotionEvent e) {
                        switch (e.getActionMasked()) {
                            case MotionEvent.ACTION_DOWN: x0 = e.getRawX(); y0 = e.getRawY(); px0 = p.x; py0 = p.y; arrastra = false; fueSostenida = false; ui.postDelayed(aSostener, SOSTENER_MS); return true;
                            case MotionEvent.ACTION_MOVE: {
                                float dx = e.getRawX() - x0, dy = e.getRawY() - y0;
                                if (sostenido) { if (dx < -px(90)) cancelarSostenido(); return true; }
                                if (!arrastra && Math.hypot(dx, dy) > holgura) { ui.removeCallbacks(aSostener); arrastra = true; w.setAlpha(0.6f); }   // se aclara mientras se mueve, como en el diseño
                                if (arrastra) {
                                    int[] libre = libre();
                                    p.x = Math.max(0, Math.min(libre[0], px0 + (int) dx));
                                    p.y = Math.max(0, Math.min(libre[1], py0 + (int) dy));
                                    try { wm.updateViewLayout(w, p); } catch (Exception ignorada) { /* ya no está */ }
                                }
                                return true;
                            }
                            case MotionEvent.ACTION_UP:
                                ui.removeCallbacks(aSostener);
                                if (sostenido) { soltar(); return true; }
                                if (fueSostenida) return true;
                                if (!arrastra) { w.performClick(); return true; }
                                // sin break: soltar tras arrastrar guarda el sitio, igual que si Android corta el gesto
                            case MotionEvent.ACTION_CANCEL:
                                ui.removeCallbacks(aSostener);
                                if (sostenido && e.getActionMasked() == MotionEvent.ACTION_CANCEL) cancelarSostenido();
                                if (arrastra) { int[] libre = libre(); Ajustes.flotanteEn(s, libre[0] > 0 ? p.x / (float) libre[0] : 1f, libre[1] > 0 ? p.y / (float) libre[1] : 0.5f); Registro.i(TAG, "boton: movido a " + p.x + "," + p.y); }
                                arrastra = false;
                                w.setAlpha(1f);
                                return true;
                            default: return false;
                        }
                    }
                });
                wm.addView(v, p);
                boton = v;
            } catch (Exception e) { Registro.w(TAG, "sin botón flotante", e); }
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
        if (hz != null) hz.recolocar();
        ui.post(() -> {
            quitarDial();      // la pantalla cambió de forma: el dial se abre de nuevo con sus medidas
            try {
                if (boton != null && pBoton != null) { colocarBoton(); wm.updateViewLayout(boton, pBoton); int[] l = libre(); Registro.i(TAG, "boton: recolocado en " + pBoton.x + "," + pBoton.y + " de " + l[0] + "x" + l[1]); }
                if (panel != null && pPanel != null) { pPanel.width = s.getResources().getDisplayMetrics().widthPixels - px(24); wm.updateViewLayout(panel, pPanel); }
            } catch (Exception ignorada) { /* ya no están */ }
        });
    }

    // ── Sobre la pantalla de bloqueo ────────────────────────────────────────────
    // Ahí el panel taparía el teclado del PIN y se quedaría con lo que se teclea. Nexa habla y deja una nota arriba,
    // que no se puede tocar ni recibe teclas.
    private TextView nota;
    private final Runnable quitaNota = () -> { quitar(nota); nota = null; };

    String aLaVista() { return hz == null ? "" : hz.aLaVista(); }
    private boolean apagada() { android.os.PowerManager pm = (android.os.PowerManager) s.getSystemService(Context.POWER_SERVICE); return pm != null && !pm.isInteractive(); }
    private boolean bloqueada() {
        android.app.KeyguardManager km = (android.app.KeyguardManager) s.getSystemService(Context.KEYGUARD_SERVICE);
        return km != null && km.isKeyguardLocked();
    }

    private void soltarPanel() {
        ui.removeCallbacks(finAbierta); ui.removeCallbacks(pronto);
        abierta = false;
        quitarDial();
        if (panel == null) { tarjeta = null; return; }
        if (oido != null) { try { oido.cancel(); } catch (Exception ignorada) { /* nada que cancelar */ } }
        quitar(panel);
        panel = null; estado = null; campo = null; tarjeta = null;
        escribiendo = false; teclado = false;
    }

    /** Láminas de «Te cuido»: con su hoja o su tarjeta a la vista, el texto no se repite en la burbuja ni arriba. */
    private boolean cuidoBloq;
    static boolean capturaDePrueba;        // solo la pone el Android de prueba, para poder comparar la hoja con la lámina
    private boolean yaEscrito() { return cuidoBloq || (tarjeta != null && panel != null && (tarjeta.cuido || tarjeta.hoja || tarjeta.pagina != null)); }     // la hoja o la página ya lo dice: la burbuja no lo repite encima

    /** Lo que dura a la vista una nota cuando nadie más la quita: lo que tarda en decirse o leerse, con holgura. */
    static long duraNota(String t, float ritmo) { return Math.max(9000, 5000 + (long) ((t == null ? 0 : t.length()) * 110 / Math.max(0.5f, Math.min(1f, ritmo)))); }
    private void notar(String t) { notar(t, duraNota(t, Ajustes.ritmo(s))); }
    /**
     * 0.7.2: toda nota nace con su hora de irse. Antes solo la quitaba «terminé de hablar», y si algo cortaba la voz (la llamada
     * rechazada termina y cierra el panel), ese aviso nunca llegaba: «Listo, no contesté.» se quedaba sobre la pantalla para siempre.
     */
    private void notar(String t, long dura) {
        if (cuidoBloq) return;
        ui.removeCallbacks(quitaNota);
        ui.postDelayed(quitaNota, dura);
        try {
            if (nota == null) {
                TextView v = new TextView(s);
                v.setTextColor(CR);
                v.setTextSize(z(14));
                Letra.media(v);
                v.setPadding(px(16), px(10), px(16), px(10));
                v.setBackground(fondo(BG, 22, CARRIL));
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

    private boolean vetado;             // hay delante una app de banco, de dinero o de claves: la burbuja no se muestra

    /** El candado: mientras esa app esté a la vista, la burbuja se esconde (y la media luna, si estaba abierta). */
    /** El vigilante avisa que Nexa no oye su nombre (o que ya volvió a oírlo). La burbuja lo deja ver; el aspecto final está por aprobar. */
    private boolean dormido;
    void oidoDormido(final boolean si) {
        ui.post(() -> {
            if (dormido == si) return;
            dormido = si;
            Registro.i("ManosNexa", si ? "burbuja: sin oído" : "burbuja: con oído");
            // Pantalla 1-2 aprobada: la burbuja en gris, tachada en ámbar, con un «!»; y una vez, la tarjeta de abajo
            if (aro != null) aro.sorda(si);
            if (hz != null) hz.sorda(si);
            InicioNexa.estado();
            ui.removeCallbacks(seguirInsignia);
            // la tarjeta, cuando el panel que lo dice en voz alta se haya abierto y cerrado (si no, lo taparía)
            if (si) { seguirInsignia.run(); esperasSorda = 0; ui.postDelayed(this::avisoSorda, 1500); } else { quitar(insignia); insignia = null; quitar(tarjetaSorda); tarjetaSorda = null; }
        });
    }

    static final String SORDA_TITULO = "No te estoy oyendo", SORDA_TEXTO = "Abre Nexa para que vuelva a escuchar.";
    private View insignia, tarjetaSorda;
    private int esperasSorda;
    private final Runnable quitaSorda = () -> { quitar(tarjetaSorda); tarjetaSorda = null; };

    /** El «!» ámbar va arriba a la derecha de la burbuja y la sigue a donde la muevan. */
    private final Runnable seguirInsignia = new Runnable() {
        @Override public void run() {
            if (!dormido) { quitar(insignia); insignia = null; return; }
            try {
                boolean ver = boton != null && boton.isShown() && boton.getAlpha() > 0.5f && !sostenido;
                if (!ver) { quitar(insignia); insignia = null; }
                else {
                    int[] xy = new int[2];
                    boton.getLocationOnScreen(xy);
                    int cx = xy[0] + boton.getWidth() / 2, cy = xy[1] + boton.getHeight() / 2, lado = px(17);
                    WindowManager.LayoutParams q;
                    if (insignia == null) {
                        TextView t = new TextView(s);
                        t.setText("!");
                        t.setTextColor(BG);
                        t.setTextSize(TypedValue.COMPLEX_UNIT_SP, 14);
                        Letra.media(t);
                        t.setGravity(Gravity.CENTER);
                        t.setIncludeFontPadding(false);
                        GradientDrawable g = new GradientDrawable(); g.setShape(GradientDrawable.OVAL); g.setColor(AM); 
                        t.setBackground(g);
                        t.setImportantForAccessibility(View.IMPORTANT_FOR_ACCESSIBILITY_NO);
                        q = new WindowManager.LayoutParams(lado, lado, WindowManager.LayoutParams.TYPE_ACCESSIBILITY_OVERLAY,
                            WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE | WindowManager.LayoutParams.FLAG_NOT_TOUCHABLE | WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN, PixelFormat.TRANSLUCENT);
                        q.gravity = Gravity.TOP | Gravity.START;
                        q.x = cx + px(22) - lado / 2; q.y = cy - px(21) - lado / 2;
                        wm.addView(t, q);
                        insignia = t;
                    } else {
                        q = (WindowManager.LayoutParams) insignia.getLayoutParams();
                        int x = cx + px(22) - lado / 2, y = cy - px(21) - lado / 2;
                        if (q.x != x || q.y != y) { q.x = x; q.y = y; wm.updateViewLayout(insignia, q); }
                    }
                }
            } catch (Exception e) { insignia = null; }
            ui.postDelayed(this, 60);
        }
    };

    private View tarjetaBloq;
    private final Runnable quitaBloq = () -> { quitar(tarjetaBloq); tarjetaBloq = null; cuidoBloq = false; };

    /** Pantalla 2-3 aprobada: sobre la pantalla de bloqueo, la tarjeta translúcida con el aro; diez segundos y sin recibir toques. */
    static final String FOTO_TITULO = "Tres, dos, uno.", FOTO_TEXTO = "Me quito de en medio y la tomo";
    private View tarjetaFoto;
    private final Runnable quitaFoto = () -> { quitar(tarjetaFoto); tarjetaFoto = null; if (this.hz != null) this.hz.esconder(false); };

    /**
     * Pantalla 3-5 aprobada: antes de la foto, arriba y sobre la cámara, solo la tarjetita con el aro, «Tres, dos, uno.» y
     * «Me quito de en medio y la tomo»; el panel y la burbuja se apartan. listo corre cuando terminó de decirlo.
     */
    void cuentaFoto(final Runnable listo) {
        ui.post(() -> {
            ui.removeCallbacks(quitaFoto);
            quitaFoto.run();
            try {
                if (boton != null) boton.setVisibility(View.INVISIBLE);
                if (hz != null) hz.esconder(true);
                if (panel != null) panel.setVisibility(View.INVISIBLE);
                if (nota != null) nota.setVisibility(View.INVISIBLE);
                LinearLayout caja = new LinearLayout(s);
                caja.setGravity(Gravity.CENTER_VERTICAL);
                caja.setBackground(fondo(clara ? VELO : 0xE609090B, 24, 0));
                caja.setPadding(px(12), px(8), px(20), px(8));
                caja.setMinimumHeight(px(90));
                caja.addView(new TarjetaAro.Icono(s, false), new LinearLayout.LayoutParams(px(32 + 24), px(32 + 24)));
                LinearLayout col = new LinearLayout(s);
                col.setOrientation(LinearLayout.VERTICAL);
                TextView a = texto(FOTO_TITULO, 24, true, CR); a.setIncludeFontPadding(false);
                TextView b = texto(FOTO_TEXTO, 15, false, GR); b.setIncludeFontPadding(false);
                col.addView(a);
                LinearLayout.LayoutParams lb = new LinearLayout.LayoutParams(LinearLayout.LayoutParams.WRAP_CONTENT, LinearLayout.LayoutParams.WRAP_CONTENT);
                lb.topMargin = px(7);
                col.addView(b, lb);
                LinearLayout.LayoutParams lc = new LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1);
                lc.leftMargin = px(4);
                caja.addView(col, lc);
                caja.setContentDescription(FOTO_TITULO + " " + FOTO_TEXTO);
                caja.setAccessibilityLiveRegion(View.ACCESSIBILITY_LIVE_REGION_POLITE);
                WindowManager.LayoutParams k = new WindowManager.LayoutParams(s.getResources().getDisplayMetrics().widthPixels - px(48), WindowManager.LayoutParams.WRAP_CONTENT,
                    WindowManager.LayoutParams.TYPE_ACCESSIBILITY_OVERLAY, WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE | WindowManager.LayoutParams.FLAG_NOT_TOUCHABLE
                        | WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN, PixelFormat.TRANSLUCENT);
                k.gravity = Gravity.TOP | Gravity.CENTER_HORIZONTAL;
                k.y = px(110);
                wm.addView(caja, k);
                tarjetaFoto = caja;
                Registro.i(TAG, "panel: muestra «" + FOTO_TITULO + "» sobre la cámara");
                ui.postDelayed(quitaFoto, 9000);
            } catch (Exception e) { tarjetaFoto = null; }
            hablar(FOTO_TITULO, () -> { if (listo != null) listo.run(); });
        });
    }

    /** Antes de tocar el disparador: la tarjetita de la foto también se quita. */
    void sinCuentaFoto() { ui.post(() -> { ui.removeCallbacks(quitaFoto); quitaFoto.run(); }); }

    /** Cuando ya está a la vista el teclado del PIN, la tarjeta sobre el bloqueo se quita: no debe tapar las teclas. */
    void sinTarjetaBloqueo() { ui.post(() -> { ui.removeCallbacks(quitaBloq); quitaBloq.run(); }); }

    void tarjetaBloqueo(final String titulo, final String texto) { tarjetaBloqueo(titulo, texto, null); }
    void tarjetaBloqueo(final String titulo, final String texto, final String nota) {
        ui.post(() -> {
            ui.removeCallbacks(quitaBloq);
            quitaBloq.run();
            try {
                LinearLayout caja = TarjetaAro.crear(s, titulo, texto, nota, false, VELO);
                WindowManager.LayoutParams k = new WindowManager.LayoutParams(s.getResources().getDisplayMetrics().widthPixels - px(48), WindowManager.LayoutParams.WRAP_CONTENT,
                    WindowManager.LayoutParams.TYPE_ACCESSIBILITY_OVERLAY, WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE | WindowManager.LayoutParams.FLAG_NOT_TOUCHABLE | WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN, PixelFormat.TRANSLUCENT);
                k.gravity = Gravity.BOTTOM | Gravity.CENTER_HORIZONTAL;
                k.y = px(134);
                wm.addView(caja, k);
                tarjetaBloq = caja;
                Registro.i(TAG, "panel: muestra «" + titulo + "» sobre el bloqueo");
                ui.postDelayed(quitaBloq, 10000);
            } catch (Exception e) { tarjetaBloq = null; }
        });
    }

    /** Al apagar la pantalla, la hoja con un código o con un mensaje se quita: si no, quedaría a la vista sobre el bloqueo. La voz sigue. */
    void alApagarPantalla() {
        ui.post(() -> {
            long ahora = SystemClock.uptimeMillis(); boolean sigue = apagada();      // el aviso puede llegar cuando ya la volvió a encender
            if (sigue) { pasoAOscuras(); ui.removeCallbacks(vigia); ui.postDelayed(vigia, VIGIA_MS); }
            // Nunca oye sin que se vea: con la pantalla apagada deja de oír, y suena el fin (una vez: Android lo avisa por dos lados)
            if (sigue && ahora - cerradoEn >= 1500 && oyendoYa() && motivoAOscuras() == null) cierraAOscuras("panel: se apagó la pantalla, deja de oír");
            if (panel == null || tarjeta == null || !tarjeta.cuido) return;
            quitar(panel); panel = null; estado = null; campo = null; tarjeta = null;
            Registro.i(TAG, "panel: quito la hoja al apagar la pantalla");
        });
    }

    /** Láminas 11-3 y 11-4: el aviso de un código con el celular bloqueado o en plena llamada. Nunca trae el código. */
    void tarjetaCodigo(final boolean enLlamada) {
        ui.post(() -> {
            // Con la pantalla apagada nadie vería el aviso: se enciende unos segundos, sin desbloquear nada
            try {
                android.os.PowerManager pm = (android.os.PowerManager) s.getSystemService(Context.POWER_SERVICE);
                if (!enLlamada && pm != null && !pm.isInteractive()) {
                    @SuppressWarnings("deprecation")
                    android.os.PowerManager.WakeLock w = pm.newWakeLock(android.os.PowerManager.SCREEN_BRIGHT_WAKE_LOCK | android.os.PowerManager.ACQUIRE_CAUSES_WAKEUP, "nexa:codigo");
                    w.acquire(10000);
                }
            } catch (Exception ignorada) { /* sin permiso para encender: igual lo dice */ }
            ui.removeCallbacks(quitaBloq);
            quitaBloq.run();
            try {
                LinearLayout caja = enLlamada ? TarjetaAro.cuido(s, "Te llegó un código", null, "No se lo dictes a quien te llama. Los bancos no lo piden por teléfono.", true, "Te lo leo cuando cuelgues.")
                    : TarjetaAro.cuido(s, "Te llegó un código", "Hace un momento", "Desbloquea y te lo digo. Así no lo oye quien esté cerca.", false, null);
                WindowManager.LayoutParams k = new WindowManager.LayoutParams(s.getResources().getDisplayMetrics().widthPixels - px(40), WindowManager.LayoutParams.WRAP_CONTENT,
                    WindowManager.LayoutParams.TYPE_ACCESSIBILITY_OVERLAY, WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE | WindowManager.LayoutParams.FLAG_NOT_TOUCHABLE | WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN, PixelFormat.TRANSLUCENT);
                k.gravity = Gravity.BOTTOM | Gravity.CENTER_HORIZONTAL;
                k.y = px(enLlamada ? 210 : 132);
                wm.addView(caja, k);
                tarjetaBloq = caja; cuidoBloq = true;
                Registro.i(TAG, "panel: muestra «Te llegó un código» " + (enLlamada ? "en la llamada" : "sobre el bloqueo"));
                ui.postDelayed(quitaBloq, 10000);
            } catch (Exception e) { tarjetaBloq = null; }
        });
    }

    static final String BANCO_TITULO = "Aquí no entro", BANCO_TEXTO = "Es una app de banco. No la leo, no la toco y me escondo hasta que salgas.";
    private View tarjetaBanco;
    private long bancoDichoEn;
    private final Runnable quitaBanco = () -> { quitar(tarjetaBanco); tarjetaBanco = null; };

    /** Pantalla 3-2 aprobada: al entrar a una app de banco, abajo y por cinco segundos, «Aquí no entro». No recibe toques. */
    private void avisoBanco(boolean si) {
        ui.removeCallbacks(quitaBanco);
        quitaBanco.run();
        if (!si) return;
        // una vez por visita: si Android avisa varias veces seguidas de la misma app, no se repite en un minuto
        if (SystemClock.uptimeMillis() - bancoDichoEn < 60000) return;
        bancoDichoEn = SystemClock.uptimeMillis();
        try {
            LinearLayout caja = TarjetaAro.crear(s, BANCO_TITULO, BANCO_TEXTO, true, BG);
            WindowManager.LayoutParams k = new WindowManager.LayoutParams(s.getResources().getDisplayMetrics().widthPixels - px(48), WindowManager.LayoutParams.WRAP_CONTENT,
                WindowManager.LayoutParams.TYPE_ACCESSIBILITY_OVERLAY, WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE | WindowManager.LayoutParams.FLAG_NOT_TOUCHABLE | WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN, PixelFormat.TRANSLUCENT);
            k.gravity = Gravity.BOTTOM | Gravity.CENTER_HORIZONTAL;
            k.y = px(54);
            wm.addView(caja, k);
            tarjetaBanco = caja;
            Registro.i(TAG, "panel: muestra «" + BANCO_TITULO + "»");
            ui.postDelayed(quitaBanco, 5000);
        } catch (Exception e) { tarjetaBanco = null; }
    }

    /** Abajo, una vez cada vez que deja de oír: «No te estoy oyendo / Abre Nexa para que vuelva a escuchar.» No recibe toques. */
    private void avisoSorda() {
        try {
            quitar(tarjetaSorda);
            LinearLayout caja = new LinearLayout(s);
            caja.setOrientation(LinearLayout.VERTICAL);
            caja.setBackground(fondo(BG, 26, 0));
            caja.setPadding(px(24), px(22), px(24), px(22));
            TextView a = new TextView(s);
            a.setText(SORDA_TITULO); a.setTextColor(CR); a.setTextSize(TypedValue.COMPLEX_UNIT_SP, 21); Letra.media(a);
            TextView b = new TextView(s);
            b.setText(SORDA_TEXTO); b.setTextColor(GR); b.setTextSize(TypedValue.COMPLEX_UNIT_SP, z(17)); b.setLineSpacing(px(4), 1f); b.setPadding(0, px(8), 0, 0); Letra.normal(b);
            caja.addView(a); caja.addView(b);
            caja.setContentDescription(SORDA_TITULO + ". " + SORDA_TEXTO);
            WindowManager.LayoutParams k = new WindowManager.LayoutParams(s.getResources().getDisplayMetrics().widthPixels - px(48), WindowManager.LayoutParams.WRAP_CONTENT,
                WindowManager.LayoutParams.TYPE_ACCESSIBILITY_OVERLAY, WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE | WindowManager.LayoutParams.FLAG_NOT_TOUCHABLE | WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN, PixelFormat.TRANSLUCENT);
            k.gravity = Gravity.BOTTOM | Gravity.CENTER_HORIZONTAL;
            k.y = px(44);
            // con el panel abierto (Nexa lo está diciendo en voz alta) espera a que se cierre; delante de un banco, nada
            if (panel != null || vetado) { if (++esperasSorda <= 40) ui.postDelayed(this::avisoSorda, 1000); return; }
            esperasSorda = 0;
            if (!dormido) return;
            wm.addView(caja, k);
            tarjetaSorda = caja;
            Registro.i(TAG, "panel: muestra «" + SORDA_TITULO + "»");
            ui.removeCallbacks(quitaSorda);
            ui.postDelayed(quitaSorda, 10000);
        } catch (Exception e) { tarjetaSorda = null; }
    }
    boolean oidoDormido() { return dormido; }
    /** El panel está a la vista, hablando o esperando una respuesta: la pausa del oído de «nexa» es suya. */
    boolean enUso() { return panel != null || vigilando || alOir != null || escribiendo; }

    void vetar(final boolean si) {
        ui.post(() -> {
            if (vetado == si) return;
            vetado = si;
            Registro.i(TAG, si ? "candado: burbuja escondida" : "candado: burbuja de vuelta");
            avisoBanco(si);
            if (hz != null) hz.banco(si);
            try {
                if (si && dial != null) quitarDial();
                if (boton != null) boton.setVisibility(si || dial != null ? View.INVISIBLE : View.VISIBLE);
            } catch (Exception ignorada) { /* ya no estaba */ }
        });
    }

    /** Cambió Lectura clara o el tamaño de letra: la burbuja se vuelve a pintar ya; lo demás sale así la próxima vez. */
    void lecturaCambio() {
        ui.post(() -> {
            if (hz != null) hz.vestir();
            if (aro != null) aro.invalidate();
            if (dial != null) quitarDial();
            quitar(nota); nota = null;
            if (oyendo != null && !oyendo.puesta()) oyendo = null;
        });
    }

    /** Mientras se toma una captura de la pantalla, Nexa no sale en ella. */
    void esconder(final boolean si) {
        if (hz != null) hz.esconder(si);
        ui.post(() -> {
            try {
                if (boton != null) boton.setVisibility(si || dial != null || vetado ? View.INVISIBLE : View.VISIBLE);
                if (dial != null) dial.setVisibility(si ? View.INVISIBLE : View.VISIBLE);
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
            soltarOido();
            vestir(null);
            if (panel == null && !armar()) return;
            fallos = 0;
            callada = false;
            oyePregunta = false; faltaTexto = false; pidieron = false; empiezaYa();
            porVoz = escuchar && !hojaPorToque;
            // 0.6.11: tras «nexa», primero oye callada (sin «Dime» ni tono). Si viene una orden, la hace; si viene charla o
            // ruido (un despertar falso con la tele o la música), se cierra sin sonido; si hay silencio, dice «Dime»
            if (escuchar && porVoz) { primeraMuda = true; callado = true; otraVez = true; Registro.i(TAG, "panel: oí «nexa», oigo callada antes de responder"); escuchar(); }
            else if (escuchar) avisar("Dime", this::escuchar); else decir("¿Qué hago?");
        });
    }

    private boolean armar() {
        if (tarjeta != null) return armarTarjeta(tarjeta);
        try {
            LinearLayout caja = new LinearLayout(s) {
                @Override public boolean dispatchKeyEvent(KeyEvent e) {
                    if (e.getKeyCode() == KeyEvent.KEYCODE_BACK) { if (e.getAction() == KeyEvent.ACTION_UP) cerrarLaPersona(); return true; }
                    return super.dispatchKeyEvent(e);
                }
            };
            caja.setOrientation(LinearLayout.VERTICAL);
            caja.setPadding(px(18), px(14), px(14), px(14));
            // Negro sólido, como en el diseño: lo que haya debajo nunca se transparenta
            caja.setBackground(fondo(BG, 28, CARRIL));
            LinearLayout arriba = new LinearLayout(s);
            arriba.setGravity(Gravity.CENTER_VERTICAL);
            TextView marca = new TextView(s);
            marca.setText("NEXA");
            marca.setTextSize(z(11));
            marca.setLetterSpacing(0.16f);
            marca.setTextColor(GR);
            Letra.media(marca);
            TextView x = pastilla("Cerrar", false);
            x.setContentDescription("Cerrar el panel de Nexa");
            x.setOnClickListener(v -> cerrarLaPersona());
            arriba.addView(marca, new LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1));
            arriba.addView(x);
            estado = new TextView(s);
            estado.setTextColor(CR);
            estado.setTextSize(z(16));
            Letra.media(estado);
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
            campo.setHintTextColor(GR);
            Letra.normal(campo);
            campo.setTextColor(CR);
            campo.setTextSize(z(15));
            campo.setSingleLine(true);
            campo.setInputType(InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_FLAG_CAP_SENTENCES);
            campo.setImeOptions(EditorInfo.IME_ACTION_SEND);
            campo.setBackground(fondo(CA, 20, 0));
            campo.setPadding(px(14), px(9), px(14), px(9));
            campo.setOnEditorActionListener((v, id, e) -> { enviar(campo.getText().toString()); return true; });
            TextView hablar = pastilla("Hablar", false), mandar = pastilla("Enviar", true);
            hablar.setContentDescription("Hablarle a Nexa");
            mandar.setContentDescription("Enviar lo escrito a Nexa");
            hablar.setOnClickListener(v -> { escribiendo = false; ocultarTeclado(); fallos = 0; escuchar(); });
            mandar.setOnClickListener(v -> enviar(campo.getText().toString()));
            LinearLayout.LayoutParams sep = new LinearLayout.LayoutParams(LinearLayout.LayoutParams.WRAP_CONTENT, LinearLayout.LayoutParams.WRAP_CONTENT);
            sep.setMarginStart(px(8));
            if (s.getResources().getConfiguration().fontScale > 1.2f || clara) {
                // Con la letra en grande el campo va solo en su renglón y los dos botones debajo: así se lee lo que se escribe
                abajo.setOrientation(LinearLayout.VERTICAL);
                abajo.addView(campo, new LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT));
                LinearLayout dos = new LinearLayout(s);
                dos.addView(hablar, new LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.MATCH_PARENT, 1));
                LinearLayout.LayoutParams lm = new LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.MATCH_PARENT, 1); lm.setMarginStart(px(8));
                dos.addView(mandar, lm);
                LinearLayout.LayoutParams ld = new LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT); ld.topMargin = px(8);
                abajo.addView(dos, ld);
            } else {
            abajo.addView(campo, new LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1));
            abajo.addView(hablar, sep);
            abajo.addView(mandar, sep);
            }
            caja.addView(arriba);
            caja.addView(estado);
            caja.addView(abajo);
            WindowManager.LayoutParams p = new WindowManager.LayoutParams(s.getResources().getDisplayMetrics().widthPixels - px(24), WindowManager.LayoutParams.WRAP_CONTENT,
                WindowManager.LayoutParams.TYPE_ACCESSIBILITY_OVERLAY, WindowManager.LayoutParams.FLAG_NOT_TOUCH_MODAL | WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN, PixelFormat.TRANSLUCENT);
            p.gravity = Gravity.BOTTOM | Gravity.CENTER_HORIZONTAL;
            p.y = px(28);
            p.softInputMode = WindowManager.LayoutParams.SOFT_INPUT_ADJUST_RESIZE;
            if (bloqueada()) p.flags |= WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE;
            pPanel = p;
            escribiendo = false; teclado = false;
            if (Build.VERSION.SDK_INT >= 30) {
                // El teclado no debe tapar el panel: cuando aparece, el panel sube lo que el teclado le pisa
                caja.setOnApplyWindowInsetsListener((v, in) -> {
                    boolean visible = in.isVisible(WindowInsets.Type.ime());
                    int pisa = in.getInsets(WindowInsets.Type.ime()).bottom;
                    if (visible && pisa > 0) { p.y += pisa + px(10); actualizarPanel(); }
                    else if (!visible && teclado) { p.y = px(28); actualizarPanel(); tecladoCerrado(); }
                    if (hz != null) hz.teclado(visible ? pisa / s.getResources().getDisplayMetrics().density : 0);
                    if (visible != teclado) Registro.i(TAG, "panel: teclado " + (visible ? "abierto" : "cerrado") + ", panel a " + p.y + " px del borde");
                    teclado = visible;
                    return in;
                });
            }
            wm.addView(caja, p);
            panel = caja;
            panelHz();
            return true;
        } catch (Exception e) {
            Registro.w(TAG, "sin panel", e);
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
        quitarDial();
        panelHz();
        if (hz != null) hz.cerrar();
        Registro.i(TAG, "panel: escribiendo, la escucha se pausa");
        ui.removeCallbacks(autoCierre);
        ui.removeCallbacks(finDeVoz);
        ui.removeCallbacks(finAbierta); ui.removeCallbacks(pronto);
        abierta = false; vigilando = false;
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
        panelHz();
        Registro.i(TAG, "panel: teclado cerrado, vuelve la escucha");
        fallos = 0;
        escuchar();
    }

    private void ocultarTeclado() {
        try {
            InputMethodManager imm = (InputMethodManager) s.getSystemService(Context.INPUT_METHOD_SERVICE);
            if (imm != null && campo != null) imm.hideSoftInputFromWindow(campo.getWindowToken(), 0);
        } catch (Exception ignorada) { /* sin teclado */ }
    }

    // ¿Lo que se oyó es la propia voz de Nexa? Pasa si el micrófono, al abrirse, alcanza a oír el final de lo que ella dijo.
    // Solo puede pasar en los primeros segundos y solo con el final de la frase (Parecido.eco). Como la persona también
    // puede contestar justo con esas palabras («¿…de la mañana o de la noche?» «de la noche»), se descarta una sola vez:
    // si lo repite, es ella. Un «no» o un «espera» nunca se descartan.
    private boolean esEco(String oido, boolean final_) {
        if (final_ && VozPropia.contesto(oido, empezoVoz, calloEn)) return false;
        if (SystemClock.uptimeMillis() - calloEn > VENTANA_ECO && !(final_ && ultimoDicho != null && Parecido.eco(oido, ultimoDicho) && (ultimoDicho.contains("?") || VozPropia.pesa(oido)))) return false;      // 0.7.1: lo que haría algo se compara siempre, llegue cuando llegue
        if (!Parecido.eco(oido, ultimoDicho)) return false;
        if (!final_) return true;
        String a = Parecido.llano(oido);
        if (a.equals(ecoVisto)) { ecoVisto = ""; return false; }
        ecoVisto = a;
        return true;
    }
    private static final long VENTANA_ECO = 3200;
    private String ecoVisto = "";

    /** Solo en pruebas: lo oído llega por adb. `eco`: como si el micrófono lo hubiera oído apenas Nexa terminó de hablar. */
    void oyoDePrueba(final String texto, final boolean eco) {
        final int de = escucha;          // en las pruebas lo oído llega por adb: es de la escucha que esté puesta
        ui.post(() -> { empezoVoz = SystemClock.uptimeMillis(); calloEn = eco ? empezoVoz : 0; oyoDelOido(texto, de); });
    }

    private void decir(String t) {
        if (estado == null) return;
        estado.setText(t);
        if (tarjeta != null && tarjeta.simple) estado.setVisibility(t == null || t.isEmpty() ? View.GONE : View.VISIBLE);
    }

    /** Lo que Nexa dice, a la vista. En una tarjeta el texto ya está puesto con su forma: abajo solo va lo que se oye. */
    private void mostrar(String t) {
        if (tarjeta == null) { decir(t); return; }
        decir(tarjeta.botones.length > 0 ? "También puedes decirlo" : "");
        // Con TalkBack Nexa no habla por su cuenta: lo que hay en la tarjeta se anuncia para que lo lea él
        final View v = panel;
        final String dicho = t;
        if (v != null && dicho != null && !dicho.isEmpty() && conTalkBack()) v.postDelayed(() -> { try { v.announceForAccessibility(VozPropia.segura(dicho)); } catch (Exception ignorada) { /* ya no está */ } }, 350);
    }

    /** Muestra y dice en voz alta; `despues` corre cuando termina de hablar. */
    private void avisar(String t, Runnable despues) {
        t = tierno(t);
        mostrar(t);
        hablar(t, despues);
    }

    private boolean conTalkBack() {
        AccessibilityManager am = (AccessibilityManager) s.getSystemService(Context.ACCESSIBILITY_SERVICE);
        return am != null && am.isTouchExplorationEnabled();
    }

    void cerrar() { ui.post(() -> cerrarYa(true)); }
    /** La persona la cerró (la X, atrás, tocar fuera, «listo»): por un rato no vuelve a salir sola. Las llamadas no cuentan. */
    void cerrarLaPersona() { cerradoEn = SystemClock.uptimeMillis(); if (s.emergencia != null) s.emergencia.lineaLista(); ui.post(this::sinLoQueSeguia); cerrar(); }
    /** Solo para las pruebas: como si nadie la hubiera cerrado. */
    void olvidarCierre() { cerradoEn = 0; }

    private void cerrarYa(boolean pedido) {
        {
            hojaPorToque = false;
            if (tarjeta != null && tarjeta.guia) GuiaNexa.fin(s);
            if (alCallar != null || alOir != null) Registro.i(TAG, "panel: se cierra con algo pendiente (" + (pedido ? "lo pidieron" : "por tiempo") + (alOir != null ? ", esperaba una respuesta" : ", iba a seguir tras hablar") + ")");
            ui.removeCallbacks(autoCierre);
            ui.removeCallbacks(finAbierta); ui.removeCallbacks(pronto);
            abierta = false; vigilando = false; pidieron = false; claro = false; oscuraHasta = 0;
            aroLibre();
            if (oido != null) { try { oido.cancel(); } catch (Exception ignorada) { /* nada que cancelar */ } }
            ui.removeCallbacks(finDeVoz);
            alCallar = null;
            alOir = null;
            if (voz != null) { try { voz.stop(); } catch (Exception ignorada) { /* nada sonando */ } }
            if (nota != null) { ui.removeCallbacks(quitaNota); ui.postDelayed(quitaNota, 2500); }      // se alcanza a leer y se va
            // Callada a mitad de frase: la burbuja también se recoge (antes se quedaba con las letras puestas)
            if (hz != null) { String e = hz.estado(); if ("hablando".equals(e)) hz.dijo(); else if ("preguntando".equals(e)) hz.cerrar(); }
            quitar(panel);
            panel = null; estado = null; campo = null; tarjeta = null;
            escribiendo = false; teclado = false;
            quitarDial();
            EscuchaNexa.pausa(false);
        }
    }

    /** Lo que se pidió (escrito, dictado o tras decir «nexa»). El panel se aparta mientras Nexa trabaja. */
    void enviar(final String texto) { enviar(texto, false); }

    /** sinClave: se oyó con la conversación abierta, sin que dijeran «nexa». Ahí un envío pide un «sí» antes de salir. */
    void enviar(final String texto, final boolean sinClave) {
        ui.post(() -> {
            String t = texto == null ? "" : texto.trim();
            if (t.isEmpty()) return;
            // 0.7.0: «nexa, bórrelo» dicho encima de «Lo envío en 3 segundos»: es para lo que está por hacer. Antes contestaba «Sigo con lo anterior», y con
            // eso cortaba su propio aviso y se quedaba esperando sin atender la siguiente orden
            if ((alOir != null || tocarHoja != null) && s.ocupado() && !EmergenciaNexa.enCurso && !Socorro.urgente(t)) {
                Registro.i(TAG, "panel: con «nexa», encima de lo que iba a hacer"); cortado = null; trasCortado = null; tocado(t); return;
            }
            // (si la pantalla se apagó justo al terminar de hablarle, sigue siendo la misma conversación a la vista: no cuenta como llamarla a oscuras)
            pidieron = true; claroUltimo = SystemClock.uptimeMillis(); if (claroUltimo < oscuraHasta) oscuraHasta = claroUltimo + OSCURA_LLAMADA;
            soltarOido();
            if (!resto.isEmpty() && Parecido.llano(t).matches("(?:si )?(?:sigue|siga|continua|continue|el resto|lo demas|sigue leyendo|lee mas|mas|que mas|dale|si)(?: por favor| porfa)?")) {
                final String parte = resto;
                ui.removeCallbacks(autoCierre);
                hablar(parte, () -> { if (!resto.isEmpty() && panel != null) escuchar(); else if (s.esperaRespuesta() && panel != null) { oyePregunta = true; escuchar(); } else ui.postDelayed(autoCierre, 6000); });
                return;
            }
            resto = "";
            if (dial != null) {
                // Con el dial puesto, decir el nombre de una opción vale por tocarla; cualquier otra orden lo aparta, para que Nexa pueda tocar la pantalla
                int cual = delDial ? -1 : DialNexa.dicho(Parecido.llano(t));
                if (cual >= 0) { dial.llevar(cual); elegirDial(cual); return; }
                if (!delDial) quitarDial();
            }
            delDial = false;
            // 0.6.11: sin «nexa», lo que no es claramente para ella se descarta en silencio (ni servidor ni pantalla)
            if (sinClave && !s.claraSinNexa(t)) { Registro.i(TAG, "panel: sin «nexa» y no es una orden clara, me callo"); if (panel == null) armar(); cerrarCallada(); return; }
            s.paraPanel = true;
            s.callaSiNoEntiende = trasNombre; trasNombre = false;
            if (!s.pedir(t, sinClave)) { if (panel == null) armar(); avisar("Sigo con lo anterior. Espera un momento.", null); return; }
            Registro.i(TAG, "panel: pedido aceptado");
            quitar(panel);
            panel = null; estado = null; campo = null; tarjeta = null;
            escribiendo = false; teclado = false;
        });
    }

    /** Lo que resultó: se muestra y se dice en voz alta. */
    void resultado(final JSONObject r) { resultado(r, null); }

    void resultado(final JSONObject r, final Tarjeta tj) {
        ui.post(() -> {
            soltarOido();
            callada = false;      // 0.7.0: le pidieron algo nuevo después de callarla: lo que respondan ahora sí cuenta
            String t = frase(r);
            // 0.6.10: «¿Quieres que haga algo más con él?» al final de una respuesta no se dice (una pregunta de verdad, sí)
            if (!r.optBoolean("espera")) t = Ruido.sinPreguntaDeRelleno(t); else sinHoja();      // pregunta algo nuevo: el «no» que venga es para esto
            // Lo que se eligió en el dial sale en la tarjeta negra de abajo, con la media luna todavía puesta
            // (0.6.5: también una pregunta, como «¿Te leo lo de arriba…?» al tocar «Leer»; entonces sin el renglón gris)
            vestir(tj == null && dial != null && !bloqueada() ? Tarjeta.resultado(t, r.optBoolean("ok") && !r.optBoolean("espera") ? subDial : "") : tj);
            // Sobre la pantalla de bloqueo el panel taparía el teclado del PIN: Nexa habla y deja solo una nota arriba
            if (bloqueada() && !r.optBoolean("espera")) { soltarPanel(); notar(t); fallos = 0; hablar(t, () -> ui.postDelayed(quitaNota, 3500)); return; }
            boolean visto = panel != null || armar();
            if (visto) mostrar(t);
            ui.removeCallbacks(autoCierre);
            fallos = 0;
            // Lo que no se dice (ya está sonando el audio que la persona pidió oír): se muestra y nada más
            if (r.optBoolean("mudo")) { if (pruebaOido) Registro.i(TAG, "panel: muestra sin decir"); ui.postDelayed(autoCierre, 5000); if (frase(r).startsWith("Suena")) oirTrasAudio(++trasAudio, 0); return; }
            // Si Nexa preguntó algo («¿a cuál?», «dime qué le escribo»), vuelve a escuchar sola al terminar de hablar
            final boolean pregunta = r.optBoolean("espera"); if (pregunta) preguntaAOscuras(); claroUltimo = SystemClock.uptimeMillis();
            // Una pregunta con algo sonando en el teléfono: se pide que pare un momento, para que el «sí» sea de la persona y no del video
            if (pregunta && suenaAlgo()) { ui.removeCallbacks(soltarFoco); soltarFoco.run(); bajarLoQueSuena(true); ui.postDelayed(soltarFoco, 30000); }
            // Al terminar una tarea, una vez: «¿Necesitas algo más?», y sigue oyendo (punto 5). No tras una respuesta de charla, ni
            // tras poner música, un video o un audio (taparía lo que suena), ni en una llamada o una emergencia
            final boolean algoMas = algoMas(r) && !pregunta;
            hablar(t, () -> {
                if ((pregunta || !resto.isEmpty()) && panel != null) { oyePregunta = true; JSONObject pq = r.optJSONObject("pregunta"); faltaTexto = pq != null && "texto".equals(pq.optString("falta")); escuchar(); }
                else if (algoMas && panel != null && !escribiendo && !enLlamada() && !suenaAlgo()) { Registro.i(TAG, "panel: pregunta si necesita algo más"); hablar(conAlma("algo_mas", ALGO_MAS), () -> { if (!seguir()) ui.postDelayed(autoCierre, 6000); }); }
                else if (!seguir()) ui.postDelayed(autoCierre, dial != null ? 12000 : 6000);
            });
        });
    }

    // 0.7: al acabarse el audio que pidió oír, vuelve a oír una vez, callada: «y ahora el otro» va sin repetir «nexa»
    private int trasAudio;
    private void oirTrasAudio(final int turno, final int vez) {
        ui.postDelayed(() -> {
            if (turno != trasAudio || vez > 300 || s.ocupado() || abierta || alOir != null || s.callado() || bloqueada() || enLlamada() || escribiendo) return;
            if (vez < 4 || suenaAlgo()) { oirTrasAudio(turno, vez + 1); return; }
            if (panel == null && !armar()) return; ui.removeCallbacks(autoCierre); seguir();
        }, 1000);
    }

    static final String ALGO_MAS = "¿Necesitas algo más?";

    /** Punto 32: en el tono tierno, una de las frases aprobadas para esa situación (sin repetir); si no, la de siempre. */
    private String conAlma(String situacion, String normal) {
        try {
            if (!Alma.tierna(s)) return normal;
            java.util.Map<String, String> d = new java.util.HashMap<>();
            d.put("_", situacion);
            String a = Alma.decir(s, d);
            return a == null ? normal : a;
        } catch (Exception e) { return normal; }
    }
    private static final java.util.Set<String> SIN_ALGO_MAS = new java.util.HashSet<>(java.util.Arrays.asList(
        "musica", "media", "video", "audio", "llamar", "emergencia", "contestar", "colgar", "apagar", "bloquear", "dormir", "decir", "leer", "pantalla"));
    /** ¿Fue una tarea que salió bien y después de la cual conviene ofrecer algo más? */
    static boolean algoMas(JSONObject r) {
        if (r == null || !r.optBoolean("ok") || r.optBoolean("espera") || r.optBoolean("mudo")) return false;
        String codigo = r.optString("codigo");
        if (!codigo.isEmpty()) return false;                                  // charla, sesión, bloqueo, emergencia…
        JSONArray pasos = r.optJSONArray("pasos");
        if (pasos == null || pasos.length() == 0) return false;
        for (int i = 0; i < pasos.length(); i++) {
            JSONObject o = pasos.optJSONObject(i);
            if (o == null || !o.optBoolean("ok", true) || SIN_ALGO_MAS.contains(o.optString("accion"))) return false;
        }
        return true;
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
        t = SIGNOS.matcher(t).replaceAll("$1").replaceAll("[ \\t]+", " ").replaceAll(" ?\\n ?", "\n").replaceAll("\\n{2,}", "\n\n").trim();
        return t.matches("(?s).*[.!?…»]$") ? t : t + ".";
    }

    // Los signos de formato sobran; el guion bajo de un usuario («@ana_99») o de un nombre de archivo, no
    static final java.util.regex.Pattern SIGNOS = java.util.regex.Pattern.compile("(@[\\w.-]+)|[*#`]+|(?<![\\p{L}\\d])_+|_+(?![\\p{L}\\d])");

    // 0.6.9: lo de todos los días con el tono «más tierna» (Tono.java). Con «más seria», o en las pruebas, sale como siempre.
    private int vezTierna;
    private String tierno(String t) {
        try { if (t == null || !Alma.tierna(s)) return t; String n = Tono.tierno(t, vezTierna++); return n == null ? t : n; }
        catch (Exception e) { return t; }
    }

    /** Lo que sigue a algo que se tiene que oír completo: un aviso con su cuenta atrás o una pregunta. No se parte con «sigue»: la cuenta empezaba tras el primer pedazo. */
    private interface Entero extends Runnable {}

    private void hablar(String t, Runnable despues) {
        t = VozPropia.segura(LineasPais.enVoz(tierno(t)));
        // 0.7.0: si empieza a decir algo, ya es otra conversación, aunque la orden haya llegado entera con el «nexa» y sin abrir otra escucha: un
        // «cállate» o un «espera» encima de su voz es para ahora, no un resto tardío de la que se cerró por silencio
        if (escucha == escuchaCerrada) escucha++;
        // Una frase nueva con algo que hacer después manda sobre un cierre que hubiera quedado programado de la frase anterior
        if (despues != null) ui.removeCallbacks(autoCierre);
        ui.removeCallbacks(finDeVoz);
        if (trasCallar != null) { ui.removeCallbacks(trasCallar); trasCallar = null; }
        alCallar = despues;
        // Un texto largo se dice por partes: lo primero ahora y, si dices «sigue», lo demás
        String dicho = t; porDecir = null;
        resto = "";
        int parrafo = t.indexOf("\n\n");
        if (despues instanceof Entero) { if (t.length() > 3800) dicho = t.substring(0, 3800); }      // el motor de voz no acepta más de 4000 letras
        else if (parrafo > 20 && t.length() > 170) {                  // lo importante primero; el detalle, solo si lo pide
            dicho = t.substring(0, parrafo).trim() + " Di «sigue» para el detalle.";
            resto = t.substring(parrafo).trim();
        } else if (t.length() > 430) {
            int corte = Math.max(Math.max(t.lastIndexOf(". ", 400), t.lastIndexOf("? ", 400)), t.lastIndexOf("! ", 400));
            if (corte < 120) corte = t.lastIndexOf(' ', 400);
            if (corte < 120) corte = 400;
            dicho = t.substring(0, corte + 1).trim() + " Di «sigue» para oír el resto.";
            resto = t.substring(corte + 1).trim();
        }
        ultimoDicho = dicho; VozPropia.dijo(dicho, SystemClock.uptimeMillis());
        ecoVisto = "";
        if (hz != null && !dicho.isEmpty() && !diaHz) { if (falloHz) hz.fallar(dicho); else if (yaEscrito()) hz.decirSinLetras(dicho); else hz.decir(dicho); falloHz = false; }
        // tiempo de sobra para decirlo, por si el motor de voz nunca avisa que terminó (o lo lee TalkBack)
        long tope = 1500 + dicho.length() * 85L;
        // ¿Sonaba música o un video antes de que ella hablara? (su propia voz y sus tonos no cuentan)
        long ahora = SystemClock.uptimeMillis();
        boolean hablando = false;
        try { hablando = voz != null && voz.isSpeaking(); } catch (Exception ignorada) { /* motor sin arrancar */ }
        // Desde Android 8 se distingue lo de otras apps de lo de Nexa; antes, se evita mirar justo tras su voz o sus tonos
        if (Build.VERSION.SDK_INT >= 26 ? !hablando : (!hablando && ahora - calloEn > 1500 && ahora - ultimoTono > 1500)) sonaba = suenaAlgo();
        EscuchaNexa.pausa(true);
        vigilando = false;
        // En las pruebas no hay altavoz: «hablar» dura lo que duraría la frase, para que los tiempos sean los de verdad
        if (pruebaOido) { Registro.i(TAG, "panel: dice «" + (dicho.length() > 1000 ? dicho.substring(0, 1000) + "…" : dicho) + "»"); ui.postDelayed(finDeVoz, Math.min(tope, 6000)); return; }
        if (dicho.isEmpty() || conTalkBack()) { ui.postDelayed(finDeVoz, conTalkBack() ? tope : 400); return; }
        if (vozLista && voz != null && suena(dicho)) return;
        if (vozLista) { Registro.w(TAG, "panel: Android cerró la voz del teléfono, la arranco otra vez"); iniciaVoz(); }
        porDecir = dicho; esperasVoz = 0; ui.postDelayed(finDeVoz, 400);
    }

    // No escuchó nada: lo dice, vuelve a intentar una vez y después se cierra sola
    private void noEscuche(boolean sinPermiso) {
        if (escribiendo) return;
        if (primeraMuda && !sinPermiso) { primeraMuda = false; Registro.i(TAG, "panel: tras «nexa», silencio: digo «Dime»"); avisar("Dime", this::escuchar); return; }
        if (cortado != null && !cortadoPorToque && !sinPermiso) {
            String sigue = cortado; Runnable despues = trasCortado; cortado = null; trasCortado = null;
            Registro.i(TAG, "panel: nadie me habló encima, sigo donde iba");
            hablar(sigue, despues);
            return;
        }
        cortado = null; trasCortado = null; cortadoPorToque = false;
        if (sinPermiso) { avisar("Android no me deja usar el micrófono desde aquí. Abre Nexa y permite el micrófono.", () -> ui.postDelayed(autoCierre, 8000)); return; }
        if (s.emergencia != null && s.emergencia.insiste(false)) { s.soltarEspera(); return; }      // la línea de emergencias sí se pregunta otra vez
        if (s.saludSinRespuesta() || s.ayudaSinRespuesta()) return;
        // 0.6.11: no insiste. Si no oyó nada (tras «nexa», un toque o una pregunta suya), se cierra callada, con el tono de fin,
        // y olvida lo que había preguntado: lo próximo que le digan es un pedido nuevo, no la respuesta a esa pregunta
        if (quedaHoja > 0 && panel != null) { int q = quedaHoja; quedaHoja = 0; oyePregunta = false; Registro.i(TAG, "panel: no contestó, la hoja se queda un rato y no oigo más"); EscuchaNexa.pausa(false); ui.removeCallbacks(autoCierre); ui.postDelayed(autoCierre, q); return; }
        fallos = Math.max(fallos + 1, 2);
        finCallado = !pidieron && !oyePregunta && !hojaPorToque && !conTalkBack();
        oyePregunta = false; faltaTexto = false;
        s.soltarEspera();
        // El reconocedor puede avisar muchas veces seguidas del mismo error (en las pruebas llegaron 48 de golpe): el cierre va una sola vez
        if (fallos > 2 && SystemClock.uptimeMillis() - ultimoTono < 2000) return;
        // 0.6.10: insiste una sola vez. Si tampoco oye nada, se calla y sigue esperando «nexa»: solo el tono de fin, que suena
        // aunque los tonos estén apagados, porque es lo único que dice que se cerró a quien no ve la pantalla
        Registro.i(TAG, "panel: tampoco oí nada, me callo y espero a que me llamen");
        tono(false, true);
        ui.removeCallbacks(autoCierre);
        ui.postDelayed(autoCierre, 400);
    }

    // ── Dictado dentro del panel ────────────────────────────────────────────────
    private void escuchar() {
        callada = false;
        escucha++;            // una escucha nueva: lo que traiga sí se atiende
        if (escribiendo) { Registro.i(TAG, "panel: no escucha, la persona está escribiendo"); return; }
        if (panel == null && !sostenido && !armar()) { Registro.i(TAG, "panel: no escucha, no se pudo poner el panel"); return; }
        ui.removeCallbacks(autoCierre);
        String motivo = apagada() ? motivoAOscuras() : "";
        if (motivo == null) { cierraAOscuras("panel: se apagó la pantalla mientras hablaba, no abre el micrófono"); return; }
        if (!motivo.isEmpty()) Registro.i(TAG, "panel: oye con la pantalla apagada: " + motivo);
        claroUltimo = SystemClock.uptimeMillis(); if (motivo.isEmpty()) luzEn = claroUltimo; parcialEn = 0; ui.removeCallbacks(vigia); ui.postDelayed(vigia, VIGIA_MS);
        oyeBloqueada = bloqueada() || apagada(); finCallado = false;
        if (pruebaOido) {
            EscuchaNexa.pausa(true); ui.removeCallbacks(finDeVoz); vigilando = false; alCallar = null; parcial = "";
            Registro.i(TAG, "panel: escuchando" + (abierta ? " (conversación abierta)" : alOir != null ? " (una respuesta)" : ""));
            ponerOyendo();
            if (hz != null) hz.oir(!hojaPorToque);
            if (!callado) { decir("Te escucho…"); if (!otraVez) tono(true); }
            if (hz != null) hz.abrio();                         // en las pruebas el micrófono es adb: ya está abierto
            otraVez = false; callado = false;
            aro(AroBurbuja.OYE);
            return;
        }
        if (s.checkSelfPermission(Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED) { avisar("Para hablarme desde aquí, abre Nexa una vez y permite el micrófono. Mientras tanto puedes escribir.", () -> ui.postDelayed(autoCierre, 10000)); return; }
        if (!SpeechRecognizer.isRecognitionAvailable(s)) { avisar("Este teléfono no tiene activo el reconocimiento de voz. Puedes escribir.", () -> ui.postDelayed(autoCierre, 10000)); return; }
        EscuchaNexa.pausa(true);
        ui.removeCallbacks(finDeVoz);
        vigilando = false;
        alCallar = null;
        if (voz != null) voz.stop();
        parcial = "";
        try {
            if (oido == null) {
                oido = SpeechRecognizer.createSpeechRecognizer(s);
                oido.setRecognitionListener(new RecognitionListener() {
                    @Override public void onReadyForSpeech(Bundle b) { if (hz != null) hz.abrio(); if (!callado) { decir("Te escucho…"); if (!otraVez) tono(true); } otraVez = false; callado = false; }
                    // Empezó a hablar: ya no se cierra por silencio, se espera a que termine la frase
                    @Override public void onBeginningOfSpeech() { if (empezoVoz == 0) empezoVoz = SystemClock.uptimeMillis(); ui.removeCallbacks(finAbierta); }
                    @Override public void onRmsChanged(float v) { if (sosten != null) sosten.nivel(v); if (hz != null) hz.nivel(v); }
                    @Override public void onBufferReceived(byte[] b) { }
                    @Override public void onEndOfSpeech() { }
                    @Override public void onEvent(int t, Bundle b) { }
                    @Override public void onPartialResults(Bundle b) {
                        String t = primero(b);
                        if (t.isEmpty() || esEco(t, false)) return;
                        ui.removeCallbacks(finAbierta);
                        decir(t);
                        if (hz != null) hz.palabras(t);
                        if (!t.equals(parcial)) { parcial = t; parcialEn = SystemClock.uptimeMillis(); ui.removeCallbacks(pronto); if (!sostenido) ui.postDelayed(pronto, 900); }
                    }
                    @Override public void onResults(Bundle b) { oyoDelOido(primero(b), escucha); }
                    @Override public void onError(int e) {
                        aroLibre();
                        if (escribiendo) return;
                        ui.removeCallbacks(pronto);
                        if (soltoEn > 0) { String p = parcial; oyoDelOido(p == null ? "" : p, escucha); return; }      // la soltó: lo último que alcanzó a oír, o nada
                        if (alOir != null) { Oido r = alOir; alOir = null; if (!sinTonoFin) tono(false); sinTonoFin = false; r.dicho(""); return; }
                        if (abierta) { oyoDelOido("", escucha); return; }
                        if (panel != null) noEscuche(e == SpeechRecognizer.ERROR_INSUFFICIENT_PERMISSIONS); else EscuchaNexa.pausa(false);
                    }
                });
            }
            oido.cancel(); empezoVoz = 0;
            oido.startListening(new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH)
                .putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
                .putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, true)
                // se da por terminado tras 1,5 s sin palabras, y entonces se envía solo (el reconocedor puede usar su propio tiempo)
                .putExtra(RecognizerIntent.EXTRA_SPEECH_INPUT_COMPLETE_SILENCE_LENGTH_MILLIS, sostenido ? 15000L : 1500L)
                .putExtra(RecognizerIntent.EXTRA_SPEECH_INPUT_POSSIBLY_COMPLETE_SILENCE_LENGTH_MILLIS, sostenido ? 15000L : 1500L)
                .putExtra(RecognizerIntent.EXTRA_CALLING_PACKAGE, s.getPackageName()));
            if (hz != null) hz.oir(!hojaPorToque);              // se ve que oye desde ya; la ola sale solo cuando el micrófono se abra
            ponerOyendo();
            aro(AroBurbuja.OYE);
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
        quitar(panel); quitar(boton); quitar(dial); quitar(insignia); quitar(tarjetaSorda); quitar(tarjetaBanco); quitar(tarjetaBloq); quitar(nota); nota = null; quitarOyendo(); if (sosten != null) sosten.quitar();
        panel = null; boton = null; dial = null; insignia = null; tarjetaSorda = null;
        if (oido != null) { try { oido.destroy(); } catch (Exception ignorada) { /* ya destruido */ } oido = null; }
        vozFin = true;
        if (voz != null) { try { voz.shutdown(); } catch (Exception ignorada) { /* ya cerrado */ } voz = null; }
        vigilando = false;
        if (tonos != null) { try { tonos.release(); } catch (Exception ignorada) { /* ya suelto */ } tonos = null; }
    }
}
