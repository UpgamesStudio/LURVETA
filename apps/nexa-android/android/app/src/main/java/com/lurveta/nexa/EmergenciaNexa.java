package com.lurveta.nexa;

import android.Manifest;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.database.Cursor;
import android.location.Location;
import android.location.LocationManager;
import android.media.AudioManager;
import android.net.Uri;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;
import android.provider.CallLog;
import android.telephony.SmsManager;
import android.telephony.TelephonyManager;
import android.view.KeyEvent;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

/**
 * Emergencia: «nexa, ayuda» llama de inmediato al contacto de emergencia principal, con altavoz y sin confirmar, y
 * les escribe por SMS a los contactos guardados con la ubicación. Si no contesta, sigue con el siguiente y lo dice.
 * Todo queda en el teléfono: no usa internet ni el servidor de Lurveta, y funciona con la pantalla bloqueada.
 *
 * Lo que NO es: un sistema de emergencias certificado. Depende de que el teléfono oiga «nexa» (con la pantalla
 * apagada eso lo decide el ahorro de batería de cada marca) y Android no deja que una app marque sola a la línea
 * de emergencias: Nexa deja el número en el marcador y falta un toque.
 *
 * Disparador sin voz: tres toques iguales y seguidos al botón de volumen. Como bajar el volumen rápido también son
 * tres toques, Nexa vibra y espera 3 segundos; otro toque o decir «cancela» la detiene.
 */
final class EmergenciaNexa {
    private static final String TAG = "ManosNexa";
    static final int MAXIMO = 5;
    /** Solo en pruebas (lo fija PruebaOrden): los SMS y el marcador de la línea de emergencias no salen, quedan en el registro. */
    static volatile boolean simulada;
    /** Solo en pruebas: la duración de la llamada que se da por buena (el Android de prueba no tiene a nadie que conteste); -2 = la del registro. */
    static volatile int pruebaDuracion = -2;

    private final ManosNexa s;
    private final Handler ui = new Handler(Looper.getMainLooper());
    private final List<String[]> cola = new ArrayList<>();        // { nombre, número } por llamar, en orden
    private final List<String[]> avisados = new ArrayList<>();    // a quiénes ya se les escribió
    private int turno;
    private boolean activa, descolgado;
    /** 0.6.10: hay una emergencia en curso (o su cuenta atrás): ni una despedida, ni el ruido, ni hablarle encima la cortan. */
    static volatile boolean enCurso;
    private static volatile long lineaHasta;       // ofreció la línea de emergencias y espera el «sí»
    private boolean repetida;                      // ya preguntó dos veces
    /** ¿Tiene que seguir oyendo aunque la pantalla se apague? Con la ayuda en marcha, y mientras espera el «sí» para la línea de emergencias. */
    static boolean oyeAOscuras() { long t = android.os.SystemClock.uptimeMillis(); return enCurso && t - enCursoDesde < pruebaVence || t < lineaHasta; }
    private static volatile long enCursoDesde;     // lo último que pasó en la emergencia: marcar, una llamada viva, pasar al siguiente
    /** Mientras la ayuda se mueve no vence; quieta diez minutos, deja de contar para oír a oscuras. Solo las pruebas lo acortan. */
    static int pruebaVence = 600000;
    private static void sigueViva() { enCursoDesde = android.os.SystemClock.uptimeMillis(); }
    private long llamadaDesde;
    // tres toques al volumen
    private int ultimaTecla, toques;
    private long ultimoToque;
    private boolean ventana;

    EmergenciaNexa(ManosNexa servicio) { s = servicio; }

    // ── Contactos de emergencia (guardados en el teléfono, en orden: el primero es el principal) ────────────────
    static List<String[]> contactos(Context c) {
        List<String[]> l = new ArrayList<>();
        try {
            JSONArray a = new JSONArray(Ajustes.emergencia(c));
            for (int i = 0; i < a.length(); i++) {
                JSONObject o = a.optJSONObject(i);
                if (o != null && !o.optString("numero").isEmpty()) l.add(new String[] { o.optString("nombre"), o.optString("numero") });
            }
        } catch (Exception ignorada) { /* lista vacía */ }
        return l;
    }

    private static void guardar(Context c, List<String[]> l) {
        JSONArray a = new JSONArray();
        try { for (String[] k : l) a.put(new JSONObject().put("nombre", k[0]).put("numero", k[1])); } catch (Exception ignorada) { /* claves fijas */ }
        Ajustes.emergencia(c, a.toString());
    }

    private static String digitos(String n) { return n == null ? "" : n.replaceAll("\\D", ""); }
    private static boolean mismo(String a, String b) {
        String x = digitos(a), y = digitos(b);
        if (x.isEmpty() || y.isEmpty()) return false;
        return x.equals(y) || (x.length() >= 7 && y.length() >= 7 && (x.endsWith(y) || y.endsWith(x)));
    }
    // Para decirlo en voz alta sin leer el número entero: «terminado en 45 67»
    static String cola4(String numero) {
        String d = digitos(numero);
        if (d.length() < 4) return d;
        return d.substring(d.length() - 4, d.length() - 2) + " " + d.substring(d.length() - 2);
    }

    /** Agrega un contacto (lo llaman la voz y la pantalla de la app). Devuelve lo que Nexa dice. */
    static String agregar(Context c, String nombre, String numero) {
        if (digitos(numero).length() < 3) return "Ese contacto no tiene un número guardado.";
        List<String[]> l = contactos(c);
        for (int i = 0; i < l.size(); i++) if (mismo(l.get(i)[1], numero)) return l.get(i)[0] + " ya está entre tus contactos de emergencia.";
        if (l.size() >= MAXIMO) return "Ya tienes " + MAXIMO + " contactos de emergencia. Quita uno antes de agregar otro.";
        l.add(new String[] { nombre == null || nombre.trim().isEmpty() ? "Contacto " + (l.size() + 1) : nombre.trim(), numero.trim() });
        guardar(c, l);
        return "Listo. " + l.get(l.size() - 1)[0] + ", número terminado en " + cola4(numero) + ", es " + (l.size() == 1 ? "tu contacto de emergencia principal" : "tu contacto de emergencia número " + l.size()) + ".";
    }

    static String quitar(Context c, String pedido) {
        List<String[]> l = contactos(c);
        int cual = entre(l, pedido);
        if (cual < 0) return "No encontré a «" + pedido + "» entre tus contactos de emergencia.";
        String nombre = l.remove(cual)[0];
        guardar(c, l);
        return "Listo. Quité a " + nombre + " de tus contactos de emergencia." + (l.isEmpty() ? " Ya no te queda ninguno." : "");
    }

    /** Pone a ese contacto de primero. */
    static String principal(Context c, String pedido) {
        List<String[]> l = contactos(c);
        int cual = entre(l, pedido);
        if (cual < 0) return "No encontré a «" + pedido + "» entre tus contactos de emergencia.";
        String[] k = l.remove(cual);
        l.add(0, k);
        guardar(c, l);
        return "Listo. " + k[0] + " es ahora tu contacto de emergencia principal.";
    }

    /** Lleva a ese contacto al puesto pedido (0 es el primero): el orden de la lista es el orden en que se llama. */
    static String mover(Context c, String pedido, int puesto) {
        List<String[]> l = contactos(c);
        int cual = entre(l, pedido);
        if (cual < 0) return "No encontré a «" + pedido + "» entre tus contactos de emergencia.";
        String[] k = l.remove(cual);
        int a = Math.max(0, Math.min(puesto, l.size()));
        l.add(a, k);
        guardar(c, l);
        return a == 0 ? "Listo. " + k[0] + " es ahora tu contacto de emergencia principal." : "Listo. " + k[0] + " quedó de número " + (a + 1) + ".";
    }

    static String lista(Context c) {
        List<String[]> l = contactos(c);
        if (l.isEmpty()) return "No tienes contactos de emergencia. Di: nexa, agrega a mamá como contacto de emergencia.";
        StringBuilder b = new StringBuilder(l.size() == 1 ? "Tienes un contacto de emergencia: " : "Tienes " + l.size() + " contactos de emergencia: ");
        for (int i = 0; i < l.size(); i++) b.append(i == 0 ? "" : i == l.size() - 1 ? " y " : ", ").append(l.get(i)[0]);
        return b.append(l.size() > 1 ? ". El primero es el principal." : ".").toString();
    }

    // El que mejor coincide con el nombre dicho, o -1
    private static int entre(List<String[]> l, String pedido) {
        String q = Parecido.llano(pedido).replaceAll("^(?:mi|a mi|el|la|al|a) ", "");
        int mejor = -1, nota = 0;
        for (int i = 0; i < l.size(); i++) {
            int p = Parecido.notaPersona(l.get(i)[0], q);
            if (p >= Parecido.MINIMO && p > nota) { nota = p; mejor = i; }
        }
        return mejor;
    }

    // ── Pedir ayuda ────────────────────────────────────────────────────────────────────────────────────────────
    private boolean tiene(String permiso) { return s.checkSelfPermission(permiso) == PackageManager.PERMISSION_GRANTED; }

    boolean activa() { return activa; }

    /**
     * Empieza la emergencia. `soloA`: a quién llamar primero («ayuda, llama a papá»); puede venir vacío.
     * `otro`: ese contacto ya buscado en la agenda ({ nombre, número }) si no es de emergencia. Devuelve lo que Nexa dice,
     * o null si no hay a quién llamar (quien la llamó ofrece entonces la línea de emergencias).
     */
    String pedir(String soloA, String[] otro) {
        final List<String[]> guardados = contactos(s);
        final List<String[]> orden = new ArrayList<>();
        if (soloA != null && !soloA.trim().isEmpty()) {
            int cual = entre(guardados, soloA);
            if (cual >= 0) orden.add(guardados.get(cual)); else if (otro != null) orden.add(otro);
        }
        for (String[] k : guardados) { boolean ya = false; for (String[] o : orden) if (mismo(o[1], k[1])) ya = true; if (!ya) orden.add(k); }
        if (orden.isEmpty()) {
            Registro.i(TAG, "emergencia: sin contactos de emergencia");
            return null;
        }
        Registro.i(TAG, "emergencia: empieza, " + orden.size() + " por llamar y " + guardados.size() + " por avisar");
        ui.post(() -> {
            ui.removeCallbacksAndMessages(null);
            ventana = false;
            activa = true; enCurso = true; enCursoDesde = SystemClock.uptimeMillis();
            cola.clear(); cola.addAll(orden);
            avisados.clear();
            turno = 0;
            avisar(guardados);
            llamar();
        });
        boolean suyo = false; for (String[] k : guardados) suyo |= mismo(k[1], orden.get(0)[1]);
        return "Emergencia. Llamo a " + orden.get(0)[0] + (suyo ? ", tu contacto de emergencia." : ".");
    }

    // ── «Ayuda, llame a la policía»: la línea va primero, y sus contactos se enteran al mismo tiempo ──────────────
    private volatile boolean faltaLlamar;      // les escribió a sus contactos y ofreció la línea: si nadie contesta, los llama
    private final Runnable rescate = this::llamaSiNadieContesta;
    /** Les escribe a sus contactos, sin llamarlos: la llamada taparía la línea de emergencias. Devuelve lo que se dice antes de ofrecerla. */
    String avisaYa() {
        final List<String[]> l = contactos(s); if (activa || faltaLlamar || l.isEmpty()) return "";
        boolean escribe = simulada || tiene(Manifest.permission.SEND_SMS); faltaLlamar = true;
        Registro.i(TAG, "emergencia: la línea va primero; " + l.size() + " por avisar");
        ui.post(() -> { avisados.clear(); avisar(l); ui.removeCallbacks(rescate); ui.postDelayed(rescate, 45000); });
        return !escribe ? "" : l.size() == 1 ? "Le escribo a " + l.get(0)[0] + ", tu contacto de emergencia." : "Les escribo a tus contactos de emergencia.";
    }
    private void llamaSiNadieContesta() { if (faltaLlamar) sigueConContactos("No me contestaste."); }
    /** Pidió ayuda y no dijo ni sí ni no a la línea: no se queda sin nadie, se llama a sus contactos. */
    private void sigueConContactos(String antes) {
        lineaLista(); final List<String[]> l = contactos(s); if (activa || l.isEmpty()) return;
        String t = antes + " Llamo a " + l.get(0)[0] + ", tu contacto de emergencia."; Registro.i(TAG, "emergencia: nadie contestó lo de la línea, llama a sus contactos");
        ui.post(() -> { activa = true; enCurso = true; sigueViva(); cola.clear(); cola.addAll(l); turno = 0; s.decirEnVoz(t); ui.postDelayed(this::llamar, 1500 + t.length() * 70L); });
    }
    /** Dijo que no ponga la línea. */
    String sinLinea(String dicho) {
        boolean escribi = faltaLlamar; lineaLista(); if (!escribi) return "Listo, no marco. Si necesitas ayuda, di: nexa, ayuda.";
        return Parecido.llano(dicho).matches(".*\\b(?:falsa alarma|estoy bien|ya paso)\\b.*") ? falsa() : "Listo, no marco. Ya les escribí a tus contactos. Si estás bien, di: falsa alarma.";
    }

    /** «Prueba de emergencia»: dice a quién llamaría y a quién le escribiría. No llama ni escribe. */
    String prueba() {
        List<String[]> l = contactos(s);
        Registro.i(TAG, "emergencia: prueba, sin llamar ni escribir");
        if (l.isEmpty()) return "Prueba de emergencia. No tienes contactos de emergencia: no llamaría a nadie. Di: nexa, agrega a mamá como contacto de emergencia.";
        StringBuilder b = new StringBuilder("Prueba de emergencia. Llamaría primero a " + l.get(0)[0]);
        for (int i = 1; i < l.size(); i++) b.append(i == l.size() - 1 ? " y después a " : ", después a ").append(l.get(i)[0]);
        b.append(l.size() == 1 ? ". Le escribiría" : ". Les escribiría a los " + l.size()).append(" un mensaje con tu ubicación.");
        List<String> falta = new ArrayList<>();
        if (!tiene(Manifest.permission.CALL_PHONE)) falta.add("llamar");
        if (!tiene(Manifest.permission.SEND_SMS)) falta.add("enviar mensajes");
        if (!tiene(Manifest.permission.ACCESS_FINE_LOCATION) && !tiene(Manifest.permission.ACCESS_COARSE_LOCATION)) falta.add("ver tu ubicación");
        else if (Build.VERSION.SDK_INT >= 29 && !tiene(Manifest.permission.ACCESS_BACKGROUND_LOCATION)) falta.add("ver tu ubicación con la app cerrada");
        if (!falta.isEmpty()) b.append(" Me falta permiso para ").append(String.join(", ", falta)).append(": abre Nexa y entra a Emergencia para dármelo.");
        return b.append(" No llamé ni escribí.").toString();
    }

    /** «Falsa alarma»: detiene lo que falte y les avisa a quienes ya se les escribió. */
    String falsa() {
        if (cuidada != null) { cuidada = null; cuidaVez++; if (!activa && avisados.isEmpty() && !ventana) return "Listo, qué bueno que estás bien."; }
        if (!activa && avisados.isEmpty() && !ventana) return "No hay ninguna emergencia en curso.";
        final List<String[]> a = new ArrayList<>(avisados);
        // la llamada que Nexa empezó y sigue sonando también se corta
        final boolean cuelga = activa && enLlamada();
        ui.post(() -> {
            ui.removeCallbacksAndMessages(null);
            if (cuelga) Registro.i(TAG, "emergencia: cuelga la llamada en curso=" + s.colgarLlamada());
            ventana = false; activa = false; enCurso = false;
            cola.clear(); avisados.clear();
            if (!a.isEmpty()) sms(a, "Falsa alarma: estoy bien. Disculpa el susto. Mensaje enviado por Nexa a las " + hora().replaceAll("\\.$", "") + ".");
        });
        Registro.i(TAG, "emergencia: falsa alarma, avisa a " + a.size());
        return a.isEmpty() ? "Listo, detuve la emergencia." : "Listo. Les avisé que fue una falsa alarma.";
    }

    private static String hora() {
        return new java.text.SimpleDateFormat("h:mm a", new Locale("es", "CO")).format(new java.util.Date()).replace("AM", "a. m.").replace("PM", "p. m.");
    }

    // ── Avisar por SMS, con la ubicación ───────────────────────────────────────────────────────────────────────
    private void avisar(final List<String[]> a) {
        if (a.isEmpty()) return;
        String base = "Necesito ayuda. Este mensaje lo envió Nexa, mi asistente, a las " + hora().replaceAll("\\.$", "") + ".";
        Location l = reciente();
        if (l != null) { sms(a, base + " Estoy aquí: " + mapa(l)); avisados.addAll(a); return; }
        boolean puede = tiene(Manifest.permission.ACCESS_FINE_LOCATION) || tiene(Manifest.permission.ACCESS_COARSE_LOCATION);
        sms(a, base + (puede ? " Te envío mi ubicación apenas la tenga." : " No pude obtener mi ubicación."));
        avisados.addAll(a);
        if (puede) ubicar(loc -> {
            if (avisados.isEmpty()) return;          // fue una falsa alarma: ya no se manda nada más
            if (loc != null) sms(a, "Mi ubicación: " + mapa(loc)); else Registro.i(TAG, "emergencia: la ubicación no llegó");
        });
    }

    private static String mapa(Location l) {
        return String.format(Locale.US, "https://maps.google.com/?q=%.5f,%.5f", l.getLatitude(), l.getLongitude());
    }

    // La última posición conocida, si tiene menos de dos minutos
    private Location reciente() {
        try {
            LocationManager lm = (LocationManager) s.getSystemService(Context.LOCATION_SERVICE);
            if (lm == null) return null;
            Location mejor = null;
            for (String p : lm.getProviders(true)) {
                Location l = lm.getLastKnownLocation(p);
                if (l == null || System.currentTimeMillis() - l.getTime() > 120000) continue;
                if (mejor == null || l.getAccuracy() < mejor.getAccuracy()) mejor = l;
            }
            return mejor;
        } catch (SecurityException | IllegalArgumentException e) { return null; }
    }

    interface AlUbicar { void lista(Location l); }

    // Pide una posición nueva y espera hasta 40 segundos
    private void ubicar(final AlUbicar r) {
        final boolean[] listo = { false };
        final AlUbicar una = l -> { if (listo[0]) return; listo[0] = true; r.lista(l); };
        try {
            LocationManager lm = (LocationManager) s.getSystemService(Context.LOCATION_SERVICE);
            String p = lm == null ? null : lm.isProviderEnabled(LocationManager.GPS_PROVIDER) ? LocationManager.GPS_PROVIDER : lm.isProviderEnabled(LocationManager.NETWORK_PROVIDER) ? LocationManager.NETWORK_PROVIDER : null;
            if (p == null) { una.lista(null); return; }
            if (Build.VERSION.SDK_INT >= 30) lm.getCurrentLocation(p, null, s.getMainExecutor(), una::lista);
            else lm.requestSingleUpdate(p, una::lista, Looper.getMainLooper());
            ui.postDelayed(() -> una.lista(reciente()), 40000);
        } catch (SecurityException | IllegalArgumentException e) { una.lista(null); }
    }

    private void sms(List<String[]> a, String texto) {
        if (simulada) { for (String[] k : a) Registro.i(TAG, "emergencia: SMS simulado a " + k[0] + ": " + texto); return; }
        if (!tiene(Manifest.permission.SEND_SMS)) { Registro.i(TAG, "emergencia: sin permiso de SMS, no se escribió a nadie"); return; }
        int enviados = 0;
        try {
            SmsManager m = Build.VERSION.SDK_INT >= 31 ? s.getSystemService(SmsManager.class) : SmsManager.getDefault();
            for (String[] k : a) {
                ArrayList<String> partes = m.divideMessage(texto);
                if (partes.size() > 1) m.sendMultipartTextMessage(k[1], null, partes, null, null); else m.sendTextMessage(k[1], null, texto, null, null);
                enviados++;
            }
        } catch (Exception e) { Registro.w(TAG, "emergencia: fallo al enviar SMS", e); }
        Registro.i(TAG, "emergencia: SMS enviados a " + enviados + " de " + a.size());
    }

    // ── Llamar, y seguir con el siguiente si no contesta ───────────────────────────────────────────────────────
    private void llamar() {
        if (!activa || turno >= cola.size()) return;
        final String[] k = cola.get(turno);
        descolgado = false; sigueViva();
        llamadaDesde = System.currentTimeMillis();
        boolean sola = tiene(Manifest.permission.CALL_PHONE);
        Registro.i(TAG, "emergencia: llamando a " + k[0] + (sola ? "" : " (sin permiso para marcar sola: queda en el marcador)"));
        try {
            s.startActivity(new Intent(sola ? Intent.ACTION_CALL : Intent.ACTION_DIAL, Uri.fromParts("tel", k[1], null)).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
        } catch (Exception e) {
            Registro.w(TAG, "emergencia: no se pudo abrir la llamada", e);
            siguiente(k[0] + " no se pudo llamar.");
            return;
        }
        if (!sola) { activa = false; enCurso = false; s.decirEnVoz("Dejé el número de " + k[0] + " en el marcador. Toca el botón de llamar."); return; }
        ui.postDelayed(() -> altavoz(1), 2500);
        ui.postDelayed(vigilar, 1500);
        // Si a los 20 segundos el teléfono ni siquiera empezó a marcar esta llamada, se pasa al siguiente
        final int esta = turno;
        ui.postDelayed(() -> { if (activa && turno == esta && !descolgado && !enLlamada()) siguiente(k[0] + " no se pudo llamar."); }, 20000);
    }

    // Con las manos ocupadas hace falta el altavoz: Android solo deja cambiarlo a la app de teléfono, así que se toca su botón
    private void altavoz(int intento) {
        if (!activa || !enLlamada()) return;
        int r = s.tocarEnPantalla(true, "altavoz", "speaker", "altoparlante", "manos libres");
        if (r == 0 && intento < 5) ui.postDelayed(() -> altavoz(intento + 1), 1300);
        else Registro.i(TAG, "emergencia: altavoz=" + (r > 0));
    }

    private boolean enLlamada() {
        try {
            TelephonyManager tm = (TelephonyManager) s.getSystemService(Context.TELEPHONY_SERVICE);
            if (tm != null && tiene(Manifest.permission.READ_PHONE_STATE)) return tm.getCallState() != TelephonyManager.CALL_STATE_IDLE;
        } catch (Exception ignorada) { /* sin permiso: se mira el audio */ }
        try { AudioManager am = (AudioManager) s.getSystemService(Context.AUDIO_SERVICE); return am != null && am.getMode() == AudioManager.MODE_IN_CALL; } catch (Exception e) { return false; }
    }

    // Mira cada segundo si la llamada sigue; cuando termina, decide qué sigue
    private final Runnable vigilar = new Runnable() {
        @Override public void run() {
            if (!activa) return;
            boolean en = enLlamada();
            if (en) { descolgado = true; sigueViva(); }
            if (descolgado && !en) { ui.postDelayed(EmergenciaNexa.this::colgo, 1800); return; }     // el registro de llamadas tarda un momento
            ui.postDelayed(this, 1000);
        }
    };

    // La llamada terminó: con duración 0 nadie contestó; con duración, se pregunta (el buzón de voz también «contesta»)
    private void colgo() {
        if (!activa || turno >= cola.size()) return;
        final String[] k = cola.get(turno); sigueViva();
        int duro = duracion(k[1]);
        if (pruebaDuracion > -2) { Registro.i(TAG, "emergencia: (prueba) duración fijada en " + pruebaDuracion + " s; el registro del teléfono decía " + duro); duro = pruebaDuracion; }
        Registro.i(TAG, "emergencia: la llamada a " + k[0] + " terminó, duración " + (duro < 0 ? "desconocida" : duro + " s"));
        if (duro == 0) { siguiente(k[0] + " no contestó."); return; }
        PanelNexa.Tarjeta tj = new PanelNexa.Tarjeta("Ayuda en curso", "Llamé a " + k[0], "¿Pudiste hablar con " + k[0] + "?", "", new String[] { "Sí, ya hablé", "Llama al siguiente" }, new String[] { "sí", "no contestó" }, true, false);
        s.preguntarEnVoz("¿Pudiste hablar con " + k[0] + "?", dicho -> {
            String l = Limites.deVerdad(Parecido.llano(dicho));      // «claro que no» es que no pudo hablar: se llama al siguiente
            if (!activa) return;
            if (Socorro.cual(dicho) > 0) { activa = false; enCurso = false; cola.clear(); ofrecerLinea(""); return; }      // «no, llame a la policía»
            if (l.matches("^(?:si|claro|ya|listo|ya hable|si pude|pude|correcto|afirmativo)\\b.*")) fin("Listo. Si necesitas más ayuda, di: nexa, ayuda.");
            else siguiente(l.isEmpty() ? "No te escuché." : "");
        }, tj);
    }

    // ── «Llama a mi mamá, me caí y no puedo levantarme» ── Es una llamada corriente a quien pidió, no la emergencia completa. Solo se mira cómo
    // termina: si no contestó, no llegó a sonar o no pudo hablar, se ofrece la línea. Por WhatsApp no se sabe si contestó: se pregunta
    private volatile String[] cuidada; private boolean cuidaWa, cuidaSono; private volatile int cuidaVez;
    void cuida(String nombre, String numero, boolean porWhatsApp) {
        if (activa) return;
        cuidada = new String[] { nombre, numero }; cuidaWa = porWhatsApp; cuidaSono = false; llamadaDesde = System.currentTimeMillis();
        final int v = ++cuidaVez; Registro.i(TAG, "emergencia: miro cómo termina la llamada a " + nombre);
        ui.postDelayed(() -> miraCuidada(v, 0), 1500);
    }
    /** Se abre o sigue un caso de ayuda: lo de una llamada de antes («¿Pudiste hablar con Camila?», «Camila no contestó. ¿Pongo el 123?») se borra ya, y lo que conteste es de este caso. */
    void yaNoCuida() { cuidaVez++; cuidada = null; lineaLista(); s.sueltaPregunta(); }
    private void miraCuidada(int v, int seg) {
        if (v != cuidaVez || cuidada == null) return;
        if (activa) { cuidada = null; return; }
        boolean en = enLlamada();
        if (!en && cuidaWa) try { AudioManager am = (AudioManager) s.getSystemService(Context.AUDIO_SERVICE); en = am != null && (am.getMode() == AudioManager.MODE_IN_COMMUNICATION || am.getMode() == AudioManager.MODE_IN_CALL); } catch (Exception ignorada) { /* sin audio que mirar */ }
        if (en) cuidaSono = true;
        if (cuidaSono && !en) { ui.postDelayed(() -> terminoCuidada(v), 1800); return; }      // el registro de llamadas tarda un momento
        if (!cuidaSono && seg >= 20) { String n = cuidada[0]; cuidada = null; Registro.i(TAG, "emergencia: esa llamada no llegó a sonar"); ofrecerLinea("No pude llamar a " + n + "."); return; }
        ui.postDelayed(() -> miraCuidada(v, seg + 1), 1000);
    }
    private void terminoCuidada(int v) {
        if (v != cuidaVez || cuidada == null) return;
        final String[] k = cuidada; cuidada = null; if (activa) return;
        int duro = cuidaWa ? -1 : duracion(k[1]);
        if (pruebaDuracion > -2 && !cuidaWa) duro = pruebaDuracion;
        Registro.i(TAG, "emergencia: la llamada a " + k[0] + " terminó, duración " + (duro < 0 ? "desconocida" : duro + " s"));
        if (duro == 0) { ofrecerLinea(k[0] + " no contestó."); return; }
        s.preguntarEnVoz("¿Pudiste hablar con " + k[0] + "?", dicho -> {
            String l = Limites.deVerdad(Parecido.llano(dicho));
            if (activa) return;
            if (Socorro.cual(dicho) == 0 && l.matches("^(?:si|claro|ya|listo|ya hable|si pude|pude|correcto|afirmativo|ya viene|viene para aca)\\b.*")) { s.decirEnVoz("Listo. Si necesitas más ayuda, di: nexa, ayuda."); return; }
            ofrecerLinea(l.isEmpty() ? "No te oí." : "");
        });
    }

    // Segundos que duró la última llamada saliente a ese número desde que empezó esta; -1 si no se puede saber
    private int duracion(String numero) {
        if (!tiene(Manifest.permission.READ_CALL_LOG)) return -1;
        try (Cursor c = s.getContentResolver().query(CallLog.Calls.CONTENT_URI, new String[] { CallLog.Calls.NUMBER, CallLog.Calls.DURATION, CallLog.Calls.DATE, CallLog.Calls.TYPE },
                CallLog.Calls.DATE + ">=?", new String[] { String.valueOf(llamadaDesde - 5000) }, CallLog.Calls.DATE + " DESC")) {
            while (c != null && c.moveToNext()) {
                if (c.getInt(3) != CallLog.Calls.OUTGOING_TYPE || !mismo(c.getString(0), numero)) continue;
                return c.getInt(1);
            }
        } catch (Exception e) { return -1; }
        return -1;
    }

    private void siguiente(String porque) {
        if (!activa) return;
        turno++; sigueViva();
        if (turno < cola.size()) {
            String t = (porque.isEmpty() ? "" : porque + " ") + "Llamo a " + cola.get(turno)[0] + ".";
            Registro.i(TAG, "emergencia: sigue con " + cola.get(turno)[0]);
            s.decirEnVoz(t);
            ui.postDelayed(this::llamar, 1500 + t.length() * 70L);
            return;
        }
        activa = false; enCurso = false;
        ofrecerLinea((porque.isEmpty() ? "" : porque + " ") + (cola.size() > 1 ? "Ya llamé a todos tus contactos de emergencia." : ""));
    }

    static final String SI_MARCA = "^(?:si|claro|dale|hazlo|hagale|ponlo|marca|marcalo|llama|ok|okay|listo|de una|por favor|adelante)\\b.{0,30}$";

    static final String NO_MARCA = "^(?:no|nada|ninguno|ninguna|cancela|cancelar|olvidalo|dejalo|ya no|tranquila|falsa alarma|estoy bien|ya paso)\\b.*";
    /** ¿Eso es un «sí» a poner la línea? Quien contesta «ayuda», «rápido» o «auxilio» también está diciendo que sí. */
    static boolean siMarca(String l) { return l.matches(SI_MARCA) || l.matches("^(?:(?:nexa|por favor|ya|rapido|pero) )*(?:ayuda|ayudame|auxilio|socorro|urgente|rapido|apurate|pon|ponme|ponmelo|ese)(?: (?:por favor|ya|rapido|nexa|es urgente|mismo|el numero|el 123|el 112|el 911))*$"); }

    // Android no deja que una app marque sola a la línea de emergencias: Nexa pregunta y la deja en el marcador, a un toque
    String preguntaDeLinea(String antes) {
        lineaHasta = android.os.SystemClock.uptimeMillis() + 45000; repetida = false;
        return (antes == null || antes.trim().isEmpty() ? "" : antes.trim() + " ") + "¿Pongo el " + numeroDeLinea() + " en el marcador?";
    }

    /** Deja la línea de emergencias en el marcador (nunca la marca sola). Devuelve lo que Nexa dice. */
    String marcador() {
        lineaLista(); if (activa) { activa = false; enCurso = false; cola.clear(); }      // pidió la línea mientras se llamaba a sus contactos: no se sigue con el siguiente encima
        final String linea = numeroDeLinea();
        if (!pon(linea)) return "No pude abrir el marcador. Marca el " + linea + " tú.";
        // Encima del marcador, como en el diseño: falta un toque, y es de la persona
        s.proxima = new PanelNexa.Tarjeta("Falta un toque", "Ya puse el " + linea, "Toca el botón de llamar, abajo en el centro.", "Android no me deja marcarlo sola.", null, null, true, true);
        return "Ya está el " + linea + " en el marcador. Toca el botón verde de llamar.";
    }

    /** Deja un número en el marcador; quien toca llamar es la persona. */
    boolean pon(String linea) {
        if (simulada) { Registro.i(TAG, "emergencia: marcador con el " + linea + " (simulado)"); return true; }
        try { s.startActivity(new Intent(Intent.ACTION_DIAL, Uri.fromParts("tel", linea, null)).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)); return true; }
        catch (Exception e) { return false; }
    }

    /** 0.7.1: «ayúdame» sola, dicho encima de otra cosa. */
    void preguntaSiEs() {
        s.preguntarEnVoz("¿Es una emergencia?", dicho -> {
            String l = Limites.deVerdad(Parecido.llano(dicho)).trim(); if (l.isEmpty() || Callar.cancela(dicho)) return;
            if (siMarca(l) && (l.startsWith("si") || Ordenes.entender(dicho) == null)) { s.pedirDeVoz("ayuda"); return; }
            if (l.matches(NO_MARCA) && !Socorro.duda(l) && Socorro.cual(dicho) == 0) { s.decirEnVoz("Listo."); return; }
            s.pedirDeVoz(dicho);
        });
    }

    // Cuando la pregunta sale sola (ya se llamó a todos y nadie contestó), sin que haya un pedido esperando respuesta
    void ofrecerLinea(String antes) { ofrecerLinea(antes, false); }

    // Que nadie conteste no es un «no»: se pregunta otra vez en voz alta, una sola
    private void ofrecerLinea(String antes, boolean otraVez) {
        String pregunta = preguntaDeLinea(antes);
        repetida = otraVez;
        s.preguntarEnVoz(pregunta, dicho -> {
            if (lineaHasta == 0) { Registro.i(TAG, "emergencia: la callaron, no pone la línea"); return; }      // «cállate» o «cancela» no es silencio: no insiste
            String l = Limites.deVerdad(Parecido.llano(dicho)).trim();
            if (siMarca(l) || Socorro.cual(dicho) > 0) { s.decirEnVoz(marcador()); return; }      // «no, llame a la ambulancia» también es que sí
            boolean no = l.matches(NO_MARCA) && !Socorro.duda(l), nada = l.isEmpty();
            if (!no && !nada && Ordenes.entender(dicho) != null) { lineaLista(); s.pedirDeVoz(dicho); return; }      // «llama a mi mamá»: eso es lo que quiere
            if (!no && !otraVez) { Registro.i(TAG, "emergencia: " + (nada ? "nadie contestó" : "no fue ni sí ni no") + ", pregunta otra vez"); ofrecerLinea(nada ? "No te oí." : "No te entendí.", true); return; }
            if (no) { s.decirEnVoz(sinLinea(dicho)); return; }
            if (faltaLlamar) { sigueConContactos(nada ? "No te oí." : "No te entendí."); return; }
            lineaLista();
            s.decirEnVoz((nada ? "No te oí, no marqué." : "No te entendí, no marqué.") + " Si necesitas ayuda, di: nexa, ayuda.");
        });
    }

    /** Pidió ayuda por voz y no contestó si pone la línea: se le pregunta otra vez. false si no era eso o ya se repitió. */
    boolean insiste(boolean oyo) {
        if (android.os.SystemClock.uptimeMillis() >= lineaHasta || repetida) return false;
        Registro.i(TAG, "emergencia: " + (oyo ? "no fue ni sí ni no" : "nadie contestó") + ", pregunta otra vez");
        ofrecerLinea(oyo ? "No te entendí." : "No te oí.", true);
        return true;
    }

    boolean preguntoLaLinea() { return SystemClock.uptimeMillis() < lineaHasta; }
    /** Ya contestó (sí o no): deja de contar como emergencia. */
    void lineaLista() { lineaHasta = 0; faltaLlamar = false; ui.removeCallbacks(rescate); }

    /** Solo en pruebas (lo fija PruebaOrden): { red, SIM, zona }, para ver qué número sale en cada país. */
    static volatile String[] pruebaPais;
    // La línea de emergencias de donde está el celular, no de donde es la SIM
    private String numeroDeLinea() { return numeroDeLinea(s); }
    /** { país de la red, país de la SIM, zona horaria }: dónde está el celular. */
    static String[] donde(Context s) {
        String[] p = pruebaPais; if (p != null) return p.clone();
        String red = "", sim = ""; TelephonyManager tm = (TelephonyManager) s.getSystemService(Context.TELEPHONY_SERVICE);
        try { if (tm != null) { red = tm.getNetworkCountryIso(); sim = tm.getSimCountryIso(); } } catch (Exception ignorada) { /* sin teléfono */ }
        return new String[] { red, sim, java.util.TimeZone.getDefault().getID() };
    }
    static String numeroDeLinea(Context s) {
        TelephonyManager tm = (TelephonyManager) s.getSystemService(Context.TELEPHONY_SERVICE); List<String[]> trae = new ArrayList<>();
        String[] d = donde(s); String red = d[0], sim = d[1], zona = d[2], pais;
        pais = Socorro.pais(red, sim, zona);
        if (Build.VERSION.SDK_INT >= 29 && tm != null && s.checkSelfPermission(Manifest.permission.READ_PHONE_STATE) == PackageManager.PERMISSION_GRANTED) try {
            for (List<android.telephony.emergency.EmergencyNumber> l : tm.getEmergencyNumberList().values()) for (android.telephony.emergency.EmergencyNumber n : l)
                if (pais.equalsIgnoreCase(n.getCountryIso())) trae.add(new String[] { n.getNumber(), (n.isInEmergencyServiceCategories(android.telephony.emergency.EmergencyNumber.EMERGENCY_SERVICE_CATEGORY_POLICE) ? "p" : "") + (n.isInEmergencyServiceCategories(android.telephony.emergency.EmergencyNumber.EMERGENCY_SERVICE_CATEGORY_AMBULANCE) ? "a" : "") });
        } catch (Exception ignorada) { /* la tabla basta */ }
        String n = Socorro.numero(pais, trae); Registro.i(TAG, "emergencia: la línea es el " + n + " (red «" + red + "», SIM «" + sim + "», zona «" + zona + "», " + trae.size() + " de Android)"); return n;
    }

    private void fin(String dicho) {
        activa = false; enCurso = false;
        ui.removeCallbacksAndMessages(null);
        cola.clear();
        Registro.i(TAG, "emergencia: terminó");
        s.decirEnVoz(dicho);
    }

    // ── Tres toques al botón de volumen ────────────────────────────────────────────────────────────────────────
    /** La accesibilidad ve las teclas con la pantalla encendida o en el bloqueo. Nunca se queda con la tecla: el volumen cambia igual. */
    void tecla(KeyEvent e) {
        int k = e.getKeyCode();
        if ((k != KeyEvent.KEYCODE_VOLUME_UP && k != KeyEvent.KEYCODE_VOLUME_DOWN) || e.getAction() != KeyEvent.ACTION_DOWN || e.getRepeatCount() > 0) return;
        if (ventana) { cancelar("otro toque"); return; }
        if (!Ajustes.emergenciaBoton(s) || activa || contactos(s).isEmpty()) return;
        long t = SystemClock.uptimeMillis();
        toques = k == ultimaTecla && t - ultimoToque < 700 ? toques + 1 : 1;
        ultimaTecla = k; ultimoToque = t;
        if (toques < 3) return;
        toques = 0;
        ventana = true; enCurso = true; enCursoDesde = SystemClock.uptimeMillis();
        Registro.i(TAG, "emergencia: tres toques al volumen, 3 segundos para cancelar");
        vibrar(new long[] { 0, 180, 120, 180, 120, 180 });
        s.oirCorto("Emergencia en 3 segundos. Para detenerla toca el volumen o di «cancela».", pruebaVentana, dicho -> {
            if (ventana && Parecido.llano(dicho).matches(".*\\b(?:cancela|cancelar|cancelala|no|falsa alarma|para|detente|alto|detenla)\\b.*")) cancelar("la voz");
        });
        ui.postDelayed(disparo, pruebaVentana);
    }

    /** Los 3 segundos para cancelar. Solo las pruebas lo alargan, para que una foto o un Android lento no se coman la ventana. */
    static int pruebaVentana = 3000;

    // (referencia a un método, no una lambda: una lambda aquí no puede usar `s` antes de que el constructor lo asigne)
    private final Runnable disparo = this::disparar;

    private void disparar() {
        if (!ventana) return;
        ventana = false;
        Registro.i(TAG, "emergencia: pasaron los 3 segundos, pide ayuda");
        String dicho = pedir(null, null);
        enCurso = activa;
        if (dicho == null) ofrecerLinea("No tienes contactos de emergencia guardados."); else s.decirEnVoz(dicho);
    }

    /** «Cancela» a secas, con la ayuda por salir o ya en marcha: frena la emergencia, no es callar a Nexa. */
    boolean frena(String dicho) {
        if (!ventana && !activa || dicho == null || !Parecido.llano(dicho).matches("^(?:nexa )?(?:ya )?(?:(?:cancel[ae](?:la|lo)?|cancelar)(?: (?:eso|todo|la llamada|ya))?|no llames(?: a nadie)?|detenla|deten eso)|^(?:nexa )?(?:para|alto|detente|falsa alarma)$")) return false;
        if (ventana) { cancelar("la voz"); return true; } return false;
    }
    static final java.util.regex.Pattern DETIENE = java.util.regex.Pattern.compile("^(?:nexa )?(?:ya )?(?:(?:cancel[ae](?:la|lo)?|cancelar)(?: (?:eso|todo|la llamada|ya))?|no llames(?: a nadie)?|detenla|deten eso)$");

    private void cancelar(String como) {
        ventana = false; enCurso = activa;
        toques = 0;
        ui.removeCallbacks(disparo);
        Registro.i(TAG, "emergencia: cancelada con " + como);
        vibrar(new long[] { 0, 500 });
        s.decirEnVoz("Emergencia cancelada.");
    }

    private void vibrar(long[] patron) {
        try {
            android.os.Vibrator v = (android.os.Vibrator) s.getSystemService(Context.VIBRATOR_SERVICE);
            if (v == null) return;
            if (Build.VERSION.SDK_INT >= 26) v.vibrate(android.os.VibrationEffect.createWaveform(patron, -1)); else v.vibrate(patron, -1);
        } catch (Exception ignorada) { /* sin vibrador */ }
    }

    void apagar() {
        ui.removeCallbacksAndMessages(null);
        activa = false; enCurso = false; ventana = false; lineaHasta = 0; faltaLlamar = false;
    }
}
