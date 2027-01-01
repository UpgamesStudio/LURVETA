package com.lurveta.nexa;

import android.Manifest;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;
import android.speech.RecognitionListener;
import android.speech.RecognizerIntent;
import android.speech.SpeechRecognizer;

// El oído que espera la palabra «nexa». Es el bucle que antes vivía dentro de EscuchaNexa, separado para que
// lo pueda sostener cualquiera de los dos: el servicio con aviso fijo (EscuchaNexa) o, si Android no deja
// arrancar ese servicio con la app cerrada, el servicio de accesibilidad (ManosNexa), que el sistema mantiene vivo.
// Aquí no se decide nada sobre el ajuste «Despertar con Nexa»: este oído nunca lo apaga por su cuenta.
final class OidoClave implements RecognitionListener {
    private static final String TAG = "ManosNexa";   // el mismo registro que el resto de Nexa: ahí miran las pruebas
    /** Tras este tiempo sin una sola señal del reconocedor, se da por trabado y se rehace. */
    static final long TRABADO_MS = 40000;
    /** El oído que está escuchando ahora, si hay alguno. */
    static volatile OidoClave activo;
    private static volatile boolean pausada;
    /** Solo para las pruebas: el reconocedor contesta siempre «sin permiso», como hace Android con una app en segundo plano. */
    static volatile boolean pruebaSinMicro;
    /** Solo para las pruebas: el reconocedor empieza a oír y no vuelve a dar señal. */
    static volatile boolean pruebaTrabado;
    /** Solo para las pruebas: cada escucha termina sin voz y con el nivel del micrófono plano, como cuando Android entrega silencio. */
    static volatile boolean pruebaPlano;
    /** Solo para las pruebas: lo que contesta la sonda del micrófono («ceros» o «ruido»); null = se sondea de verdad. */
    static volatile String pruebaSonda;
    /** Solo para las pruebas: el reconocimiento «dentro del teléfono» existe pero contesta siempre este error (12 o 13 = falta el idioma). 0 = no se simula. */
    static volatile int pruebaErrorLocal;
    /** Solo para las pruebas: el reconocedor de voz del sistema contesta siempre este error (2 = sin red). 0 = no se simula. */
    static volatile int pruebaErrorSistema;
    /** Solo para las pruebas: el reconocedor oye bien y cada escucha termina sin voz a los pocos segundos, sea cual sea el del Android de prueba. */
    static volatile boolean pruebaSano;
    /** Escuchas seguidas con el nivel plano antes de sondear el micrófono. */
    private static final int PLANAS_PARA_SONDA = 3;

    private final Context c;
    final String desde;
    private final Handler ui = new Handler(Looper.getMainLooper());
    private SpeechRecognizer oido;
    private boolean escuchando, parado;
    private volatile long latido, sesionDesde;
    private volatile int sinMicro;
    // El micrófono tomado y sin oír (su reporte del 23 de diciembre: Android mostraba a Nexa usando el micrófono y ella no
    // respondía). Android no siempre niega el micrófono a una app en segundo plano: a veces se lo «deja» y le entrega puro
    // silencio. Se nota porque el nivel que informa el reconocedor no se mueve nunca; se confirma con una sonda corta.
    // El reconocimiento dentro del teléfono puede «estar» y no servir: sin el español descargado contesta un error de
    // idioma una y otra vez, con el micrófono a la vista como activo (sospecha principal de su reporte del 23 de diciembre:
    // la burbuja, que usa el reconocedor de voz del sistema, sí lo oía). Entonces se pasa al del sistema, como la burbuja.
    private boolean sinLocal, enTelefono;
    private int fallos;                       // errores seguidos que no son «nadie habló»
    private long canceladoEn;                 // cuándo se canceló la escucha a propósito (una pausa): el error que eso provoca no cuenta
    private volatile int ultimoError;
    private volatile long buenaEn;            // la última escucha que terminó bien, con voz o sin ella
    /** Lleva un rato en que ninguna escucha termina bien: aunque el micrófono aparezca activo, desde aquí no está oyendo. */
    boolean fallando() { return sordoAlSonido || (fallos >= 6 && SystemClock.uptimeMillis() - buenaEn > 45000); }
    /** El último error del reconocedor (0 si la última escucha terminó bien), para decir por qué no oye. */
    int ultimoError() { return ultimoError; }
    String reconocedor() { return enTelefono ? "dentro del teléfono" : "el del sistema"; }
    /** Qué quiere decir cada error del reconocedor, en pocas palabras. -1 = el micrófono solo entregó silencio. */
    static String falla(int codigo) {
        switch (codigo) {
            case -1: return "el micrófono solo entregó silencio";
            case -2: return "había sonido y el reconocedor no notó ninguna voz";
            case 1: case 2: return "sin internet";
            case 3: return "falló el audio";
            case 4: case 11: return "falló el servicio de voz";
            case 5: return "falló el reconocedor";
            case 8: return "el reconocedor estaba ocupado";
            case 9: return "Android no dejó usar el micrófono";
            case 10: return "demasiados intentos seguidos";
            case 12: return "no tiene el español";
            case 13: return "le falta descargar el español";
            case 14: return "no pudo saber si tiene el español";
            default: return "error " + codigo;
        }
    }
    // El español se pide de varias formas, una tras otra, antes de dar por perdido un reconocedor: el del teléfono, el de
    // Estados Unidos (el que trae la voz de Google en muchos teléfonos), y otros. Al reconocedor del sistema, al final,
    // se le deja sin idioma: así es exactamente como lo usa la burbuja, que en el teléfono del dueño sí oye.
    private static final String[] ESPANOL = { "es-US", "es-MX", "es-419", "es-ES", "es-CO", "es" };
    private java.util.List<String> idiomas() {
        java.util.List<String> l = new java.util.ArrayList<>();
        java.util.Locale tel = java.util.Locale.getDefault();
        if ("es".equals(tel.getLanguage())) l.add(tel.toLanguageTag());
        for (String e : ESPANOL) if (!l.contains(e)) l.add(e);
        if (!enTelefono) l.add(null);
        return l;
    }
    private int idiomaN;
    private String idioma() { java.util.List<String> l = idiomas(); return l.get(Math.min(idiomaN, l.size() - 1)); }
    /** El reconocimiento dentro del teléfono ya demostró que aquí no sirve: no se vuelve a empezar por él hasta que la persona encienda otra vez el ajuste. */
    static volatile boolean localMalo;
    // Cuentas para saber en un teléfono concreto qué pasa de verdad (se leen en los ajustes de la app y al preguntarle
    // «¿me oyes?»): cuántas escuchas, en cuántas hubo voz y en cuántas se entendió «nexa». De lo oído no se guarda nada:
    // solo, en memoria y mientras viva este oído, la palabra suelta que más se pareció a «nexa».
    private volatile int escuchas, conVoz, conClave;
    private volatile long cuentaDesde;
    private volatile String casi = "";
    int escuchas() { return escuchas; }
    int conVoz() { return conVoz; }
    int conClave() { return conClave; }
    long cuentaDesde() { return cuentaDesde; }
    String casi() { return casi; }
    private boolean vozEnSesion;
    private int sinVoz;                       // escuchas seguidas sin ninguna voz
    private int sonidoSinVoz;                 // veces seguidas que la sonda encontró sonido fuerte y el reconocedor no notó ninguna voz
    private volatile boolean sordoAlSonido;   // había sonido y este reconocedor no oyó voz, ya cambiado al otro: desde aquí no sirve
    private boolean sondaInicial, sondaPronto;
    private int ceros;                        // sondas seguidas que solo trajeron ceros
    private long sondaCada = 60000;
    /** Escuchas seguidas sin voz antes de sondear el micrófono. */
    private static final int SIN_VOZ_PARA_SONDA = 3;
    private void bien() { fallos = 0; ultimoError = sordoAlSonido ? ultimoError : 0; buenaEn = SystemClock.uptimeMillis(); }
    /** Terminó una escucha: con voz (el oído sirve, pase lo que pase con la palabra) o sin ella. */
    private void cuenta(boolean voz) {
        escuchas++;
        if (voz) {
            conVoz++; sinVoz = 0; sonidoSinVoz = 0; sondaCada = 60000; ceros = 0; sondaPronto = false;
            if (sordoAlSonido) { sordoAlSonido = false; ultimoError = 0; Registro.i(TAG, "escucha: el reconocedor volvió a notar una voz"); }
            oyeDeVerdad();
        } else sinVoz++;
        vozEnSesion = false;
    }
    private float nivelMin, nivelMax;
    private int niveles, planas;
    private long sondaEn;
    private volatile boolean mudo;
    /** Desde aquí el micrófono solo entrega silencio (comprobado con la sonda): este oído no oye aunque Android lo muestre activo. */
    boolean mudo() { return mudo; }
    private final Runnable otraVez = this::escuchar;
    private final Runnable microSuyo = () -> { if (sinMicro > 0) Registro.i("ManosNexa", "escucha: el micrófono volvió a dejarse usar"); sinMicro = 0; };

    OidoClave(Context c, String desde) { this.c = c; this.desde = desde; }

    void empezar() {
        OidoClave otro = activo;
        if (otro != null && otro != this) otro.parar();
        activo = this;
        parado = false;
        sinMicro = 0;
        planas = 0; mudo = false;
        fallos = 0; ultimoError = 0; sinLocal = localMalo || Ajustes.oidoBueno(c).startsWith("sistema");
        idiomaN = 0; sinVoz = 0; sonidoSinVoz = 0; sordoAlSonido = false; sondaCada = 60000; sondaEn = 0;
        escuchas = conVoz = conClave = 0; casi = ""; cuentaDesde = System.currentTimeMillis();
        ceros = 0; sondaPronto = false;
        sondaInicial = true;      // antes de la primera escucha se comprueba que desde aquí el micrófono entrega sonido de verdad
        latido = buenaEn = SystemClock.uptimeMillis();
        ui.removeCallbacks(otraVez);
        ui.postDelayed(otraVez, 400);
        Registro.i(TAG, "escucha: oído de «nexa» desde " + desde);
        DiarioOido.anotar(c, "empieza el oído desde " + desde + " con " + reconocedor() + (idioma() == null ? "" : " " + idioma()));
    }

    void parar() {
        parado = true;
        if (activo == this) activo = null;
        ui.post(() -> {
            ui.removeCallbacksAndMessages(null);
            soltar();
        });
    }

    private void soltar() {
        escuchando = false;
        if (oido != null) { try { oido.destroy(); } catch (Exception ignorada) { /* ya destruido */ } oido = null; }
    }

    /** El panel pide silencio mientras dicta una orden o Nexa habla, para no oírse a sí misma. */
    static void pausa(boolean si) {
        if (si && !pausada) pausaEn = SystemClock.uptimeMillis();
        pausada = si;
        OidoClave e = activo;
        if (e == null) return;
        e.ui.post(() -> {
            e.ui.removeCallbacks(e.otraVez);
            e.latido = SystemClock.uptimeMillis();
            if (si) { e.canceladoEn = SystemClock.uptimeMillis(); if (e.oido != null) { try { e.oido.cancel(); } catch (Exception ignorada) { /* nada que cancelar */ } } e.escuchando = false; }
            else e.ui.postDelayed(e.otraVez, 600);
        });
    }

    static boolean enPausa() { return pausada; }
    private static volatile long pausaEn;
    /** Cuánto lleva en pausa (0 si no lo está). */
    static long msEnPausa() { return pausada ? SystemClock.uptimeMillis() - pausaEn : 0; }

    /** Android contestó varias veces seguidas que este oído no puede usar el micrófono: desde aquí no se oye. */
    boolean sordo() { return sinMicro >= 3; }

    /** El vigilante: si el reconocedor lleva demasiado sin dar señal, se rehace. Devuelve true si tuvo que rehacerlo. */
    boolean revisar() {
        if (parado || pausada || activo != this) return false;
        // Oyendo: cuenta desde que empezó esta escucha (el nivel del micrófono llega aunque el reconocedor esté trabado, así
        // que no sirve de señal). Sin oír: desde la última vez que dio señal.
        long quieto = SystemClock.uptimeMillis() - (escuchando ? sesionDesde : latido);
        if (quieto < TRABADO_MS) return false;
        Registro.w(TAG, "escucha: el oído llevaba " + quieto / 1000 + " s sin dar señal; lo rehago");
        latido = SystemClock.uptimeMillis();
        ui.post(() -> { ui.removeCallbacks(otraVez); soltar(); ui.postDelayed(otraVez, 300); });
        return true;
    }

    private void escuchar() {
        if (pausada || escuchando || parado || activo != this) return;
        try {
            if (c.checkSelfPermission(Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED) { sinMicro = 3; return; }
            if (sondaInicial) { sondaInicial = false; sondear(); return; }
            if (oido == null) {
                boolean local = !sinLocal && (pruebaErrorLocal > 0 || (Build.VERSION.SDK_INT >= 31 && SpeechRecognizer.isOnDeviceRecognitionAvailable(c)));
                oido = local && Build.VERSION.SDK_INT >= 31 && pruebaErrorLocal == 0 ? SpeechRecognizer.createOnDeviceSpeechRecognizer(c) : SpeechRecognizer.createSpeechRecognizer(c);
                oido.setRecognitionListener(this);
                enTelefono = local;
                idiomaN = Math.min(idiomaN, idiomas().size() - 1);
                Registro.i(TAG, "escucha: reconocimiento " + (local ? "en el teléfono" : "del servicio de voz") + ", idioma " + (idioma() == null ? "el suyo" : idioma()));
            }
            escuchando = true;
            latido = sesionDesde = SystemClock.uptimeMillis();
            nivelMin = Float.MAX_VALUE; nivelMax = -Float.MAX_VALUE; niveles = 0;
            vozEnSesion = false;
            if (pruebaTrabado) { Registro.i(TAG, "prueba: el oído se queda trabado"); return; }
            if (pruebaErrorLocal > 0 && enTelefono) { final int e = pruebaErrorLocal; ui.postDelayed(() -> { if (escuchando) onError(e); }, 300); return; }
            if (pruebaErrorSistema > 0 && !enTelefono) { final int e = pruebaErrorSistema; ui.postDelayed(() -> { if (escuchando) onError(e); }, 300); return; }
            if (pruebaSano && !pruebaSinMicro && !pruebaPlano) { ui.postDelayed(() -> { if (escuchando) { niveles = 60; nivelMin = -2f; nivelMax = 4f; onError(SpeechRecognizer.ERROR_SPEECH_TIMEOUT); } }, 3000); return; }
            if (pruebaPlano) { ui.postDelayed(() -> { if (!escuchando) return; niveles = 60; nivelMin = nivelMax = -2f; onError(SpeechRecognizer.ERROR_SPEECH_TIMEOUT); }, 700); return; }
            if (pruebaSinMicro) { ui.postDelayed(() -> onError(SpeechRecognizer.ERROR_INSUFFICIENT_PERMISSIONS), 300); return; }
            Intent pedido = new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH)
                .putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
                .putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, true)       // solo para saber que hubo voz; se actúa con el resultado final
                .putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 5)              // «nexa» no es una palabra que el reconocedor conozca: se miran todas sus versiones
                .putExtra(RecognizerIntent.EXTRA_CALLING_PACKAGE, c.getPackageName());
            String idioma = idioma();
            if (idioma != null) pedido.putExtra(RecognizerIntent.EXTRA_LANGUAGE, idioma);   // en español: sin esto, un teléfono en otro idioma no oiría «nexa»
            if (enTelefono) pedido.putExtra(RecognizerIntent.EXTRA_PREFER_OFFLINE, true);
            // Se le dice al reconocedor qué palabra se espera, donde Android lo permite (desde la versión 13)
            if (Build.VERSION.SDK_INT >= 33) pedido.putStringArrayListExtra(RecognizerIntent.EXTRA_BIASING_STRINGS, new java.util.ArrayList<>(java.util.Arrays.asList("nexa", "oye nexa", "hey nexa")));
            oido.startListening(pedido);
            // El «no puedes usar el micrófono» llega enseguida. Si en unos segundos no llegó, el micrófono sí es de este oído
            ui.removeCallbacks(microSuyo);
            ui.postDelayed(microSuyo, 4000);
        } catch (Exception e) {
            escuchando = false;
            reintentar(5000);
        }
    }

    private void reintentar(long ms) {
        ui.removeCallbacks(otraVez);
        if (!pausada && !parado) ui.postDelayed(otraVez, ms);
    }

    @Override
    public void onResults(Bundle b) {
        escuchando = false;
        latido = SystemClock.uptimeMillis();
        sinMicro = 0;
        bien();
        java.util.ArrayList<String> versiones = b == null ? null : b.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION);
        boolean algo = false;
        if (versiones != null) for (String v : versiones) algo |= v != null && !v.trim().isEmpty();
        cuenta(algo || vozEnSesion);
        Clave.Oida o = algo ? Clave.entender(versiones) : null;
        DiarioOido.anotar(c, desde + " · " + reconocedor() + ": " + (o != null ? (o.parecida ? "oyó algo parecido a nexa" : "oyó nexa") : algo ? "oyó voz, sin nexa" : "terminó sin voz") + " · nivel " + DiarioOido.nivel(niveles, nivelMin, nivelMax));
        ManosNexa m = ManosNexa.viva;
        if (o != null) {
            conClave++;
            // El reconocedor y el idioma con que se entendió «nexa» tal cual quedan como los buenos de este teléfono
            if (!o.parecida) Ajustes.oidoBueno(c, (enTelefono ? "telefono" : "sistema") + "|" + (idioma() == null ? "" : idioma()));
            Registro.i(TAG, o.parecida ? "escucha: oí algo parecido a «nexa» al empezar la frase; lo que envíe o llame pide un sí" : "escucha: oí «nexa»" + (o.orden.isEmpty() ? "" : " con una orden"));
            if (m != null) m.despertar(o.orden, o.parecida);
        } else if (algo) casi = Clave.casi(versiones);
        reintentar(o != null ? 1500 : 250);
    }

    /** Solo para las pruebas: el reconocedor entrega estas versiones de lo que oyó. */
    void pruebaResultados(String[] versiones) {
        ui.post(() -> {
            Bundle b = new Bundle();
            b.putStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION, new java.util.ArrayList<>(java.util.Arrays.asList(versiones)));
            ui.removeCallbacks(otraVez);
            onResults(b);
        });
    }

    @Override
    public void onError(int e) {
        escuchando = false;
        latido = SystemClock.uptimeMillis();
        if (!pausada) DiarioOido.anotar(c, desde + " · " + reconocedor() + ": error " + e + " (" + falla(e) + ")" + (vozEnSesion ? " con voz" : "") + " · nivel " + DiarioOido.nivel(niveles, nivelMin, nivelMax));
        if (e == SpeechRecognizer.ERROR_INSUFFICIENT_PERMISSIONS) {
            ui.removeCallbacks(microSuyo);
            // Pasa con el permiso quitado, y también con el permiso dado cuando Android no deja grabar a una app en
            // segundo plano. El ajuste no se toca: quien vigila decide si se oye desde otro lado y se lo dice a la persona.
            sinMicro++;
            if (sinMicro <= 3) Registro.w(TAG, "escucha: el micrófono no se dejó usar desde " + desde + " (" + sinMicro + ")");
            if (sinMicro == 3) Ajustes.oidoFalla(c, e, reconocedor(), desde);
            soltar();
            reintentar(sinMicro < 3 ? 2500 : pruebaSinMicro ? 3000 : 20000);
            return;
        }
        if (e == SpeechRecognizer.ERROR_NO_MATCH || e == SpeechRecognizer.ERROR_SPEECH_TIMEOUT) {
            if (fallos >= 6) Registro.i(TAG, "escucha: el reconocedor volvió a escuchar bien");
            bien();
            sinMicro = 0;   // Android no lo negó… pero puede estar entregando silencio
            cuenta(vozEnSesion);
            if (niveles >= 20 && nivelMax - nivelMin < 0.01f) planas++;
            // Varias escuchas seguidas sin una sola voz (o con el nivel plano): puede ser un cuarto callado, que Android
            // esté entregando silencio, o que este reconocedor no esté oyendo. La sonda lo dice.
            long cada = pruebaSonda != null ? 4000 : sondaCada;
            if (sondaPronto || ((planas >= PLANAS_PARA_SONDA || sinVoz >= SIN_VOZ_PARA_SONDA) && SystemClock.uptimeMillis() - sondaEn > cada)) { sondaPronto = false; sondear(); return; }
        }
        else if (pausada || (e == SpeechRecognizer.ERROR_CLIENT && SystemClock.uptimeMillis() - canceladoEn < 2000)) { /* la cancelación de una pausa: no es una falla */ }
        else {
            // Un error de verdad (idioma, red, servidor, ocupado…). Se anota cuando cambia, sin llenar el registro.
            if (e != ultimoError || fallos == 0) { Registro.w(TAG, "escucha: el reconocedor (" + reconocedor() + ") contestó el error " + e + " desde " + desde); Ajustes.oidoFalla(c, e, reconocedor(), desde); }
            ultimoError = e;
            fallos++;
            boolean faltaIdioma = e == 12 || e == 13 || e == 14;      // idioma no soportado, no descargado, o no se pudo saber
            if (faltaIdioma && idiomaN < idiomas().size() - 1) {
                // Antes de cambiar de reconocedor, las otras formas de pedir el español
                idiomaN++;
                Registro.i(TAG, "escucha: el reconocedor (" + reconocedor() + ") no tiene ese español; pruebo con " + (idioma() == null ? "el idioma que traiga puesto, como la burbuja" : idioma()));
                fallos = 0;
                reintentar(400);
                return;
            }
            if (enTelefono && (faltaIdioma || fallos >= 3)) {
                Registro.w(TAG, "escucha: el reconocimiento dentro del teléfono no sirve aquí" + (faltaIdioma ? " (le falta el español)" : "") + "; paso al reconocedor de voz del sistema, el mismo de la burbuja");
                alSistema();
                return;
            }
        }
        if (e == SpeechRecognizer.ERROR_CLIENT) soltar();
        boolean lento = e == SpeechRecognizer.ERROR_NETWORK || e == SpeechRecognizer.ERROR_NETWORK_TIMEOUT || e == SpeechRecognizer.ERROR_SERVER || e == SpeechRecognizer.ERROR_RECOGNIZER_BUSY || e == SpeechRecognizer.ERROR_CLIENT || e >= 10;
        // 0.7.2: con muchos errores seguidos no insiste cuatro veces por segundo: cada intento prende y apaga el punto del micrófono
        reintentar(Math.max(lento ? 4000 : 250, fallos > 20 ? 30000 : fallos > 8 ? 12000 : 0));
    }

    @Override public void onReadyForSpeech(Bundle b) { latido = SystemClock.uptimeMillis(); }
    @Override public void onBeginningOfSpeech() { latido = SystemClock.uptimeMillis(); vozEnSesion = true; }

    private void alSistema() {
        sinLocal = true; localMalo = true;
        fallos = 0; idiomaN = 0; sinVoz = 0; sonidoSinVoz = 0;
        soltar();
        reintentar(400);
    }
    @Override public void onRmsChanged(float v) { niveles++; if (v < nivelMin) nivelMin = v; if (v > nivelMax) nivelMax = v; }

    private void oyeDeVerdad() {
        planas = 0;
        if (mudo) { mudo = false; Registro.i(TAG, "escucha: desde " + desde + " vuelve a llegar sonido"); }
    }

    // El nivel plano puede ser un cuarto en silencio de verdad. Para saberlo, entre una escucha y la siguiente se graba
    // menos de medio segundo sin guardarlo ni mandarlo a ningún lado: un micrófono real nunca entrega ceros exactos;
    // el silencio que Android le pone a una app sin permiso de fondo, sí.
    private void sondear() {
        sondaEn = SystemClock.uptimeMillis();
        new Thread(() -> {
            final boolean plana = planas >= PLANAS_PARA_SONDA;
            final int r = sonda(plana ? 20 : 10);
            DiarioOido.anotar(c, desde + " · sonda propia: " + (r == 2 ? "sonido fuerte" : r == 1 ? "sonido bajo" : r == 0 ? "solo ceros" : "no se pudo") + (plana ? " (el reconocedor llega plano)" : ""));
            ui.post(() -> {
                if (parado || activo != this) return;
                if (r == 0) {
                    // Una sola sonda en ceros no basta (un micrófono puede tardar en arrancar): se repite tras la siguiente escucha sin voz
                    ceros++;
                    if (ceros >= 2) {
                        if (!mudo) { Registro.w(TAG, "escucha: el micrófono aparece en uso, pero desde " + desde + " solo llega silencio"); Ajustes.oidoFalla(c, -1, reconocedor(), desde); }
                        mudo = true;
                    } else sondaPronto = true;
                } else if (r > 0) {
                    ceros = 0;
                    if (mudo || escuchas == 0) Registro.i(TAG, "escucha: desde " + desde + " el micrófono sí entrega sonido");
                    boolean plano = planas >= PLANAS_PARA_SONDA;
                    oyeDeVerdad();
                    // Si lo que suena es el propio teléfono (música, un video), ese sonido no dice nada del reconocedor
                    boolean propio = r == 2 && pruebaSonda == null && suenaElTelefono();
                    if (r == 1 || propio) {
                        // hay silencio alrededor: no hace falta sondear tan seguido
                        if (r == 1 && (plano || (sondaCada <= 60000 && escuchas > 0))) Registro.i(TAG, "escucha: no se oye ninguna voz, pero el micrófono sí entrega sonido: hay silencio alrededor");
                        // 0.6.1: con el reconocedor plano no se espacia (antes llegaba a 10 minutos y nunca alcanzaba a oír a la
                        // persona hablando): se sigue mirando cada 15 s, hasta que llegue una voz o el nivel se mueva
                        sonidoSinVoz = 0; sondaCada = propio ? 60000 : plano ? 15000 : Math.min(sondaCada * 2, 600000);
                    }
                    else if (sinVoz >= SIN_VOZ_PARA_SONDA) {
                        // Hay sonido fuerte cerca del teléfono y el reconocedor lleva varias escuchas sin notar ninguna voz.
                        // Cambiar de reconocedor no cuesta nada (dos sondas); darlo por sordo y decirlo en voz alta pide una más.
                        sonidoSinVoz++;
                        sondaCada = 15000;
                        if (sonidoSinVoz >= (enTelefono || plano ? 2 : 3)) {
                            sonidoSinVoz = 0;
                            Ajustes.oidoFalla(c, -2, reconocedor(), desde);
                            if (enTelefono) { Registro.w(TAG, "escucha: hay sonido y el reconocimiento dentro del teléfono no nota ninguna voz; paso al reconocedor de voz del sistema, el mismo de la burbuja"); alSistema(); return; }
                            if (!sordoAlSonido) Registro.w(TAG, "escucha: hay sonido y el reconocedor de voz del sistema no nota ninguna voz desde " + desde);
                            sordoAlSonido = true; ultimoError = -2;
                        }
                    }
                }
                latido = SystemClock.uptimeMillis();
                reintentar(250);
            });
        }, "nexa-sonda").start();
    }

    private boolean suenaElTelefono() {
        try { android.media.AudioManager am = (android.media.AudioManager) c.getSystemService(Context.AUDIO_SERVICE); return am != null && am.isMusicActive(); }
        catch (Exception e) { return false; }
    }

    /** Un emulador no tiene micrófono de verdad: ahí la sonda no dice nada (las pruebas la simulan). */
    private static boolean sinMicroReal() {
        String h = String.valueOf(Build.HARDWARE), f = String.valueOf(Build.FINGERPRINT);
        return h.contains("ranchu") || h.contains("goldfish") || f.startsWith("generic") || f.contains("emulator") || f.contains("sdk_gphone");
    }

    /** 2 = llega sonido fuerte (alguien habla o algo suena cerca); 1 = llega sonido bajo (silencio alrededor); 0 = ceros exactos; -1 = no se pudo sondear. */
    private int sonda(int decimas) {
        String p = pruebaSonda;
        if (p != null) return "ceros".equals(p) ? 0 : "voz".equals(p) ? 2 : 1;
        if (sinMicroReal()) return -1;
        android.media.AudioRecord g = null;
        try {
            if (c.checkSelfPermission(Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED) return -1;
            int hz = 16000, min = android.media.AudioRecord.getMinBufferSize(hz, android.media.AudioFormat.CHANNEL_IN_MONO, android.media.AudioFormat.ENCODING_PCM_16BIT);
            if (min <= 0) return -1;
            g = new android.media.AudioRecord(android.media.MediaRecorder.AudioSource.VOICE_RECOGNITION, hz, android.media.AudioFormat.CHANNEL_IN_MONO, android.media.AudioFormat.ENCODING_PCM_16BIT, Math.max(min, 12800));
            if (g.getState() != android.media.AudioRecord.STATE_INITIALIZED) return -1;
            g.startRecording();
            if (g.getRecordingState() != android.media.AudioRecord.RECORDSTATE_RECORDING) return -1;
            short[] b = new short[1600];
            int leidas = 0, contadas = 0;
            long suma = 0;
            boolean algo = false;
            // medio segundo (hasta uno entero si solo llegan ceros), sin guardarlo: la primera décima no cuenta para el nivel,
            // porque el micrófono puede arrancar en cero o con un chasquido
            int fuertes = 0;
            for (int k = 0; k < decimas && (k < decimas / 2 || !algo || decimas > 10); k++) {
                int n = g.read(b, 0, b.length);
                if (n <= 0) break;
                leidas += n;
                long s1 = 0;
                for (int i = 0; i < n; i++) { if (b[i] != 0) algo = true; if (k > 0) { suma += Math.abs(b[i]); contadas++; s1 += Math.abs(b[i]); } }
                if (k > 0 && s1 / n >= 600) fuertes++;               // una décima con voz o algo fuerte cerca
            }
            if (leidas < 3200) return -1;
            if (!algo) return 0;
            return (contadas > 0 && suma / contadas >= 600) || fuertes >= 2 ? 2 : 1;
        } catch (Exception e) {
            return -1;
        } finally {
            if (g != null) { try { g.stop(); } catch (Exception ignorada) { /* no llegó a grabar */ } try { g.release(); } catch (Exception ignorada) { /* ya suelto */ } }
        }
    }
    @Override public void onBufferReceived(byte[] b) { }
    @Override public void onEndOfSpeech() { latido = SystemClock.uptimeMillis(); }
    @Override public void onPartialResults(Bundle b) { if (!PanelNexa.primero(b).isEmpty()) { vozEnSesion = true; latido = SystemClock.uptimeMillis(); } }
    @Override public void onEvent(int t, Bundle b) { }
}
