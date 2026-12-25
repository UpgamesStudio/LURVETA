package com.lurveta.nexa;

import android.Manifest;
import android.app.AlarmManager;
import android.app.PendingIntent;
import android.app.UiModeManager;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.location.Location;
import android.location.LocationListener;
import android.location.LocationManager;
import android.media.AudioDeviceCallback;
import android.media.AudioDeviceInfo;
import android.media.AudioManager;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.os.PowerManager;
import android.os.SystemClock;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.ArrayList;
import java.util.List;

/**
 * 0.7: las rutinas que arrancan solas, en el teléfono. Qué se entiende y qué se dice está en Automaticas.java (Java puro).
 *
 * Nada mira todo el tiempo: Android avisa cuando se conectan los audífonos, el carro o el cargador; las de hora usan una
 * alarma; las de lugar piden la ubicación aproximada cada tanto y solo si hay alguna guardada. Todo queda en el teléfono.
 * Antes de hacer algo se dice, con unos segundos para frenarlo con «espera». Escribir o llamar pregunta siempre.
 */
final class AutomaticasNexa {
    private static final String TAG = "ManosNexa";
    static final String SUENA = "com.lurveta.nexa.AUTOMATICA_SUENA";
    static final int TOPE_PREMIUM = 10;
    private static final Object candado = new Object();
    /** Solo en pruebas: la hora que se finge para «al dormir» (−1: la de verdad), el dispositivo de audio y el plan. */
    static volatile int pruebaHora = -1;
    static volatile String pruebaPlan;

    private final ManosNexa m;
    private final Handler ui = new Handler(Looper.getMainLooper());
    private BroadcastReceiver vigia;
    private AudioDeviceCallback audio;
    private LocationListener lugar;
    private long desde;
    private volatile List<Automaticas.A> alDesbloquear = new ArrayList<>();
    private volatile long alDesbloquearHasta, pideHasta;
    private volatile Automaticas.A pideAlDesbloquear;
    private volatile String porConocer = "";             // el nombre del bluetooth que se preguntó si es el carro

    AutomaticasNexa(ManosNexa m) { this.m = m; }

    private static SharedPreferences prefs(Context c) { return c.getSharedPreferences("nexa_automaticas", Context.MODE_PRIVATE); }

    // ── Guardar ─────────────────────────────────────────────────────────────────
    static List<Automaticas.A> leer(Context c) {
        List<Automaticas.A> l = new ArrayList<>();
        try {
            JSONArray a = new JSONArray(prefs(c).getString("lista", "[]"));
            for (int i = 0; i < a.length(); i++) {
                JSONObject o = a.getJSONObject(i);
                Automaticas.A x = new Automaticas.A();
                x.id = o.optString("id"); x.cuando = o.optString("cuando"); x.pasos = o.optString("pasos", "[]"); x.dicho = o.optString("dicho");
                x.activa = o.optBoolean("activa", true); x.una = o.optBoolean("una"); x.pide = o.optBoolean("pide"); x.ultima = o.optLong("ultima");
                if (!x.id.isEmpty() && !x.cuando.isEmpty()) l.add(x);
            }
        } catch (Exception e) { Registro.w(TAG, "automáticas: la lista guardada no se pudo leer"); }
        Automaticas.cargadas = l;
        return l;
    }
    static void guardar(Context c, List<Automaticas.A> l) {
        JSONArray a = new JSONArray();
        try {
            for (Automaticas.A x : l) a.put(new JSONObject().put("id", x.id).put("cuando", x.cuando).put("pasos", x.pasos).put("dicho", x.dicho).put("activa", x.activa).put("una", x.una).put("pide", x.pide).put("ultima", x.ultima));
        } catch (Exception ignorada) { /* claves fijas */ }
        prefs(c).edit().putString("lista", a.toString()).apply();
        Automaticas.cargadas = new ArrayList<>(l);
        programar(c);
    }
    static void olvidar(Context c) { prefs(c).edit().clear().commit(); releer(c); }
    /** Cambió lo guardado (otra cuenta, o se borró todo): la alarma y los lugares siguen a lo que hay ahora. */
    static void releer(Context c) { leer(c); programar(c); ManosNexa v = ManosNexa.viva; if (v != null && v.solas != null) v.solas.ui.post(v.solas::mirarLugares); }

    // ── Crear, contar y cambiar, por voz ────────────────────────────────────────
    private static final String TIPO = "auto_crear";
    private static ManosNexa.Hecho di(String t) { return new ManosNexa.Hecho(TIPO, true, t); }
    private static ManosNexa.Hecho no(String t) { return new ManosNexa.Hecho(TIPO, false, t); }

    ManosNexa.Hecho crear(JSONObject a) {
        Automaticas.A x = new Automaticas.A();
        x.cuando = a.optString("cuando"); x.pasos = a.optString("pasos", "[]"); x.dicho = a.optString("accion"); x.una = a.has("una"); x.pide = a.has("pide");
        if (x.cuando.isEmpty() || Rutinas.leer(x.pasos).isEmpty()) return no("No entendí cuándo o qué. Dímelo así: «al conectar los audífonos, pon mi música».");
        List<Automaticas.A> l = leer(m);
        Automaticas.A ya = null;
        // Una sola por momento: lo nuevo se suma a lo que ya hacía. Lo de «la próxima vez» y lo que pregunta van aparte
        if (!x.una && !x.pide) for (Automaticas.A y : l) if (y.cuando.equals(x.cuando) && !y.una && !y.pide) ya = y;
        if (ya == null) {
            String tope = tope(l);
            if (tope != null) return no(tope);
        }
        if (!a.optBoolean("confirmada")) {
            String antes = "";
            if (ya != null) { x.pasos = Rutinas.unir(ya.pasos, x.pasos); if (Rutinas.leer(x.pasos).size() > Rutinas.MAX_PASOS) return no("Eso es mucho para una sola rutina: caben hasta " + Rutinas.MAX_PASOS + " cosas."); antes = "Ya tenías una para ese momento; se lo sumo. "; }
            try { m.esperarDe("rutina", "guardar", new JSONObject(a.toString()).put("confirmada", true).toString()); } catch (Exception e) { return no("No pude guardar la rutina."); }
            return di(antes + Automaticas.cuenta(x) + " ¿La guardo?");
        }
        if (ya != null) { ya.pasos = Rutinas.unir(ya.pasos, x.pasos); ya.activa = true; }
        else { x.id = Long.toString(System.currentTimeMillis(), 36) + Integer.toString((int) (Math.random() * 1296), 36); l.add(x); }
        guardar(m, l);
        ui.post(this::mirarLugares);
        Registro.i(TAG, "automáticas: guardada (" + x.cuando.replaceAll(":.*", "") + "), van " + l.size());
        return di("Listo, la guardé. " + falta(x.cuando));
    }

    /** Lo que hace falta para que esa señal llegue, dicho una vez, al guardar. */
    private String falta(String cuando) {
        if (cuando.equals("dormir")) return "Arranca cuando me digas «buenas noches» o «me voy a dormir», o cuando de noche lo pongas a cargar.";
        if (cuando.equals("despertar")) return "Arranca la primera vez que lo desbloquees en la mañana.";
        if (cuando.endsWith("carro") && prefs(m).getString("carro", "").isEmpty()) return "La próxima vez que se conecte al bluetooth del carro te pregunto si es ese.";
        if (cuando.startsWith("llega:") || cuando.startsWith("sale:")) {
            String s = cuando.substring(cuando.indexOf(':') + 1);
            Lugares.L l = Lugares.buscar(UbicacionNexa.leer(m), s);
            String mi = Automaticas.dicho("llega:" + s, false).substring(10).replaceFirst("^(?:a la|al|a) ", "mi ");
            if (l == null || !l.punto) return "Todavía no sé dónde queda. Cuando estés allá, dime «" + mi + " es aquí».";
            if (!UbicacionNexa.permitida(m)) return "Me falta el permiso de ubicación. Abre Nexa y enciende «Saber dónde estoy».";
            if (Build.VERSION.SDK_INT >= 29 && m.checkSelfPermission(Manifest.permission.ACCESS_BACKGROUND_LOCATION) != PackageManager.PERMISSION_GRANTED) return "Para saberlo con la app cerrada, la ubicación tiene que estar en «Permitir todo el tiempo».";
        }
        return "";
    }

    /** null si cabe otra; si no, por qué, dicho para la persona. En la de prueba no hay tope. */
    private String tope(List<Automaticas.A> l) {
        if (!BuildConfig.PUBLICA) return null;
        String plan = plan(true);
        if (plan.equals("avanzado")) return null;
        if (plan.equals("premium")) return l.size() < TOPE_PREMIUM ? null : "Ya tienes " + TOPE_PREMIUM + ", el tope de Premium. Borra una, o con Avanzado no hay tope.";
        if (plan.isEmpty()) return "No pude revisar tu plan. Mira el internet y pídemelo otra vez.";
        return "Las rutinas que arrancan solas vienen con Premium, el mismo plan de Lurveta. Si me lo pides en el momento, lo hago siempre.";
    }
    /** El plan de la cuenta: lo dice el servidor. Sin internet vale el último que dijo, hasta tres días. "" si no se sabe. */
    private String plan(boolean preguntar) {
        if (pruebaPlan != null) return pruebaPlan;
        SharedPreferences p = prefs(m);
        String guardado = Ajustes.usuario(m).equals(p.getString("plan_de", "")) && System.currentTimeMillis() - p.getLong("plan_visto", 0) < 3 * 86400000L ? p.getString("plan", "") : "";
        if (!preguntar) return guardado;
        Red.Respuesta r = Red.pedir(m, "GET", "/nexus/app/plan", null, 12000);
        if (r.status != 200) return guardado;
        String plan = r.txt("plan");
        JSONArray f = r.json.optJSONArray("funciones");
        boolean incluida = false;
        for (int i = 0; f != null && i < f.length(); i++) { JSONObject x = f.optJSONObject(i); if (x != null && "rutinas_solas".equals(x.optString("id")) && x.optBoolean("incluida")) incluida = true; }
        if (!incluida) plan = "gratis";
        p.edit().putString("plan", plan).putString("plan_de", Ajustes.usuario(m)).putLong("plan_visto", System.currentTimeMillis()).apply();
        return plan;
    }

    ManosNexa.Hecho lista() { return new ManosNexa.Hecho("auto_lista", true, Automaticas.todas(leer(m))); }

    ManosNexa.Hecho cambia(String modo, String cuando) {
        List<Automaticas.A> l = leer(m), quedan = new ArrayList<>();
        int n = 0;
        String dicho = "";
        for (Automaticas.A x : l) {
            boolean esta = x.cuando.equals(cuando) || cuando.startsWith("hora:") && x.cuando.startsWith(cuando);
            if (esta) { n++; dicho = Automaticas.dicho(x.cuando, x.una); if (!modo.equals("borrar")) x.activa = modo.equals("prender"); }
            if (!esta || !modo.equals("borrar")) quedan.add(x);
        }
        if (n == 0) return new ManosNexa.Hecho("auto_cambia", false, "No tengo ninguna para ese momento. " + Automaticas.todas(l));
        guardar(m, quedan);
        ui.post(this::mirarLugares);
        Registro.i(TAG, "automáticas: " + modo + ", quedan " + quedan.size());
        String d = dicho.substring(0, 1).toLowerCase(java.util.Locale.ROOT) + dicho.substring(1);
        return new ManosNexa.Hecho("auto_cambia", true, modo.equals("borrar") ? "Listo, borré la que hacía " + d + "." : modo.equals("prender") ? "Listo, " + d + " vuelvo a hacerla." : "Listo, " + d + " ya no la hago hasta que la prendas.");
    }

    // ── Las señales ─────────────────────────────────────────────────────────────
    void arrancar() {
        leer(m);
        desde = SystemClock.uptimeMillis();
        programar(m);
        vigia = new BroadcastReceiver() {
            @Override public void onReceive(Context c, Intent i) {
                String a = i.getAction() == null ? "" : i.getAction();
                if (Intent.ACTION_POWER_CONNECTED.equals(a)) {
                    senal("con:cargador");
                    int h = pruebaHora >= 0 ? pruebaHora : java.util.Calendar.getInstance().get(java.util.Calendar.HOUR_OF_DAY);
                    if (Automaticas.deNoche(h)) senal("dormir");
                } else if (Intent.ACTION_POWER_DISCONNECTED.equals(a)) senal("sin:cargador");
                else if (UiModeManager.ACTION_ENTER_CAR_MODE.equals(a)) senal("con:carro");
                else if (UiModeManager.ACTION_EXIT_CAR_MODE.equals(a)) senal("sin:carro");
            }
        };
        IntentFilter f = new IntentFilter(Intent.ACTION_POWER_CONNECTED);
        f.addAction(Intent.ACTION_POWER_DISCONNECTED); f.addAction(UiModeManager.ACTION_ENTER_CAR_MODE); f.addAction(UiModeManager.ACTION_EXIT_CAR_MODE);
        try { m.registerReceiver(vigia, f); } catch (Exception e) { Registro.w(TAG, "automáticas: sin aviso del cargador", e); }
        audio = new AudioDeviceCallback() {
            @Override public void onAudioDevicesAdded(AudioDeviceInfo[] l) {
                // Al empezar, Android cuenta los que ya estaban: eso no es conectarlos
                if (SystemClock.uptimeMillis() - desde < 3000) return;
                for (AudioDeviceInfo d : l) if (d.isSink()) { String s = tipo(d.getType()); if (!s.isEmpty()) { conectado(s, String.valueOf(d.getProductName()), true); return; } }
            }
            @Override public void onAudioDevicesRemoved(AudioDeviceInfo[] l) {
                if (SystemClock.uptimeMillis() - desde < 3000) return;
                for (AudioDeviceInfo d : l) if (d.isSink()) { String s = tipo(d.getType()); if (!s.isEmpty()) { conectado(s, String.valueOf(d.getProductName()), false); return; } }
            }
        };
        try { ((AudioManager) m.getSystemService(Context.AUDIO_SERVICE)).registerAudioDeviceCallback(audio, ui); } catch (Exception e) { Registro.w(TAG, "automáticas: sin aviso de los audífonos", e); }
        mirarLugares();
    }
    void parar() {
        try { m.unregisterReceiver(vigia); } catch (Exception ignorada) { /* no estaba */ }
        try { ((AudioManager) m.getSystemService(Context.AUDIO_SERVICE)).unregisterAudioDeviceCallback(audio); } catch (Exception ignorada) { /* no estaba */ }
        quitarLugar();
    }

    private static String tipo(int t) {
        switch (t) {
            case AudioDeviceInfo.TYPE_BLUETOOTH_A2DP: case 26 /* BLE_HEADSET */: case 27 /* BLE_SPEAKER */: return "bluetooth";
            case AudioDeviceInfo.TYPE_WIRED_HEADSET: case AudioDeviceInfo.TYPE_WIRED_HEADPHONES: case 22 /* USB_HEADSET */: case 23 /* HEARING_AID */: return "cable";
            default: return "";
        }
    }

    /** Se conectó (o se quitó) algo que suena. Un bluetooth puede ser el carro: se sabe por el nombre que la persona confirmó. */
    void conectado(String tipo, String nombre, boolean entra) {
        String n = Parecido.llano(nombre);
        SharedPreferences p = prefs(m);
        if (tipo.equals("bluetooth") && n.equals(p.getString("carro", "")) && !n.isEmpty()) { senal((entra ? "con:" : "sin:") + "carro"); return; }
        boolean quiereCarro = false;
        for (Automaticas.A x : Automaticas.cargadas) quiereCarro |= x.activa && x.cuando.endsWith(":carro");
        if (entra && quiereCarro && tipo.equals("bluetooth") && p.getString("carro", "").isEmpty() && !n.isEmpty() && !p.getString("no_carro", "").contains("|" + n + "|") && !n.matches(".*\\b(?:buds|airpods|audifonos?|headphones?|earbuds|pods|headset|tws|watch|band|jbl|bose|sony wh|sony wf)\\b.*")) {
            porConocer = n;
            m.esperarDe("auto_carro", "carro", nombre);
            m.preguntarSola("Se conectó «" + nombre + "». ¿Es tu carro?");
            Registro.i(TAG, "automáticas: pregunto si ese bluetooth es el carro");
            return;
        }
        senal((entra ? "con:" : "sin:") + "audifonos");
    }
    /** Contestó si ese bluetooth es su carro. */
    ManosNexa.Hecho carro(boolean si) {
        String n = porConocer;
        if (n.isEmpty()) return no("Ya no está conectado. Cuando se conecte otra vez te pregunto.");
        porConocer = "";
        SharedPreferences p = prefs(m);
        if (!si) { p.edit().putString("no_carro", p.getString("no_carro", "") + "|" + n + "|").apply(); senal("con:audifonos"); return di("Listo, no es el carro."); }
        p.edit().putString("carro", n).apply();
        ui.postDelayed(() -> senal("con:carro"), 4000);
        return di("Listo, ya lo conozco.");
    }

    /** Pasó algo: se hacen las que tocan. La misma señal dos veces en un minuto cuenta una; «despertar» y «dormir», una por día. */
    void senal(String s) {
        List<Automaticas.A> l = leer(m);
        long ahora = System.currentTimeMillis();
        List<Automaticas.A> tocan = new ArrayList<>();
        for (Automaticas.A x : l) if (Automaticas.toca(x, s) && ahora - x.ultima > (s.matches("despertar|dormir") ? 10 * 3600000L : 60000L)) tocan.add(x);
        if (tocan.isEmpty()) return;
        hacer(tocan);
    }
    void suena(String id) { for (Automaticas.A x : leer(m)) if (x.id.equals(id) && x.activa) { List<Automaticas.A> u = new ArrayList<>(); u.add(x); hacer(u); } }

    private void hacer(List<Automaticas.A> tocan) {
        if (BuildConfig.PUBLICA && Limites.sinRutinas(plan(false))) {
            // El plan se venció (o hace días que no se confirma): se pregunta al servidor antes de decidir
            new Thread(() -> { if (!Limites.sinRutinas(plan(true))) ui.post(() -> hacerYa(tocan)); else Registro.i(TAG, "automáticas: el plan ya no las trae, no la hago"); }).start();
            return;
        }
        ui.post(() -> hacerYa(tocan));
    }

    private void hacerYa(List<Automaticas.A> tocan) {
        String no = m.mensajeDiaEnContra();
        if (no != null) {
            Registro.i(TAG, "automáticas: ahora no (" + no + ")");
            // Una hablando con Nexa espera un poco; en llamada, emergencia o un banco, esta vez no se hace
            if (no.startsWith("Nexa")) ui.postDelayed(() -> { if (m.mensajeDiaEnContra() == null) hacerYa(tocan); }, 15000);
            return;
        }
        synchronized (candado) {
            List<Automaticas.A> l = leer(m), quedan = new ArrayList<>();
            for (Automaticas.A y : l) { boolean esta = false; for (Automaticas.A x : tocan) esta |= x.id.equals(y.id); if (esta) y.ultima = System.currentTimeMillis(); if (!(esta && y.una)) quedan.add(y); }
            guardar(m, quedan);
        }
        StringBuilder decir = new StringBuilder();
        String pasos = "[]"; Automaticas.A pide = null;
        for (Automaticas.A x : tocan) {
            if (x.pide) { pide = x; continue; }
            StringBuilder otros = new StringBuilder();
            for (java.util.Map<String, String> p : Rutinas.leer(x.pasos)) if ("decir".equals(p.get("tipo"))) decir.append(decir.length() > 0 ? " " : "").append(p.getOrDefault("texto", "").replaceAll("[.]*$", "."));
            java.util.regex.Matcher o = java.util.regex.Pattern.compile("\\{[^{}]*\\}").matcher(x.pasos);
            while (o.find()) if (!o.group().contains("\"tipo\":\"decir\"")) otros.append(otros.length() > 0 ? "," : "").append(o.group());
            if (otros.length() > 0) pasos = Rutinas.unir(pasos, "[" + otros + "]");
        }
        String paso = Automaticas.paso(tocan.get(0).cuando);
        Registro.i(TAG, "automáticas: toca (" + tocan.get(0).cuando.replaceAll("^(llega|sale):.*", "$1").replaceAll("^hora:.*", "hora") + ", " + Rutinas.leer(pasos).size() + " cosas" + (decir.length() > 0 ? ", un recordatorio" : "") + (pide != null ? ", pregunto antes de enviar" : "") + ")");
        if (pide != null) {
            // Bloqueado, ni a quién ni qué: se pregunta al desbloquear
            if (m.bloqueado()) { pideAlDesbloquear = pide; pideHasta = SystemClock.uptimeMillis() + 30 * 60000L; m.avisarSola("Tengo algo que preguntarte. Desbloquea el celular."); }
            else { String q = paso + ". " + Automaticas.pregunta(pide.pasos);
            m.esperarDe("auto_pide", "si", pide.pasos);     // con el «sí» se hace; con «no» o sin respuesta, nada
            m.preguntarSola(q); }
        }
        if (decir.length() > 0) m.avisarSola(paso + ". " + decir);
        if (Rutinas.leer(pasos).isEmpty()) return;
        // Con la pantalla bloqueada la música sigue donde iba, sin abrir la app
        final String p = m.puedeAhora("[{\"tipo\":\"musica\"}]") ? pasos : pasos.replaceAll("\\{\"tipo\":\"musica\",\"mias\":\"si\"\\}", "{\"tipo\":\"media\",\"tecla\":\"play\"}");
        // Con el teléfono bloqueado, lo que abre una pantalla espera a que lo desbloquee (hasta media hora)
        if (!m.puedeAhora(p)) {
            Automaticas.A x = new Automaticas.A(); x.pasos = p; x.cuando = tocan.get(0).cuando;
            List<Automaticas.A> l = new ArrayList<>(); l.add(x); alDesbloquear = l; alDesbloquearHasta = SystemClock.uptimeMillis() + 30 * 60000L;
            Registro.i(TAG, "automáticas: espero a que lo desbloquee");
            return;
        }
        ui.postDelayed(() -> m.programadaSuena(Automaticas.queHace(p), p, System.currentTimeMillis(), false, paso), decir.length() > 0 ? 5000 : 0);
    }

    /** Al desbloquear: lo que quedó esperando y, de mañana, lo de «al despertar». */
    void desbloqueo() {
        Automaticas.A pide = pideAlDesbloquear; pideAlDesbloquear = null;
        if (pide != null && SystemClock.uptimeMillis() < pideHasta) ui.postDelayed(() -> { m.esperarDe("auto_pide", "si", pide.pasos); m.preguntarSola(Automaticas.paso(pide.cuando) + ". " + Automaticas.pregunta(pide.pasos)); }, 1500);
        List<Automaticas.A> l = alDesbloquear;
        if (!l.isEmpty()) {
            alDesbloquear = new ArrayList<>();
            if (SystemClock.uptimeMillis() < alDesbloquearHasta) ui.postDelayed(() -> m.programadaSuena(Automaticas.queHace(l.get(0).pasos), l.get(0).pasos, System.currentTimeMillis(), false, Automaticas.paso(l.get(0).cuando)), 1200);
        }
        int h = pruebaHora >= 0 ? pruebaHora : java.util.Calendar.getInstance().get(java.util.Calendar.HOUR_OF_DAY);
        // Después del mensaje del día, si ese día sale
        if (h >= MensajeDia.DESDE && h < MensajeDia.HASTA) ui.postDelayed(() -> senal("despertar"), 9000);
    }

    // ── La hora ─────────────────────────────────────────────────────────────────
    static void programar(Context c) {
        try {
            AlarmManager am = (AlarmManager) c.getSystemService(Context.ALARM_SERVICE);
            long ahora = System.currentTimeMillis(), t = Long.MAX_VALUE; String id = "";
            for (Automaticas.A x : Automaticas.cargadas) if (x.activa) { long p = Automaticas.proxima(x.cuando, ahora + 1000, java.util.TimeZone.getDefault()); if (p > 0 && p < t) { t = p; id = x.id; } }
            PendingIntent pi = PendingIntent.getBroadcast(c, 7450, new Intent(c, RecordatorioAviso.class).setAction(SUENA).putExtra("ids", id).putExtra("cuando", t), PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
            if (id.isEmpty()) { am.cancel(pi); return; }
            if (Build.VERSION.SDK_INT >= 31 && !am.canScheduleExactAlarms()) am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, t, pi);
            else am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, t, pi);
        } catch (Exception e) { Registro.w(TAG, "automáticas: no se pudo programar la hora", e); }
    }
    /** Sonó la alarma: se hacen todas las de esa hora. Muy tarde (el teléfono estaba apagado) no se hace nada. */
    static void alSonar(Context c, long cuando) {
        ManosNexa v = ManosNexa.viva;
        long ahora = System.currentTimeMillis();
        List<Automaticas.A> l = leer(c);
        if (v != null && v.solas != null && ahora - cuando < 10 * 60000L) for (Automaticas.A x : l) if (x.activa && Math.abs(Automaticas.proxima(x.cuando, cuando - 1000, java.util.TimeZone.getDefault()) - cuando) < 1000) v.solas.suena(x.id);
        programar(c);
    }

    // ── Los lugares ─────────────────────────────────────────────────────────────
    private boolean hayDeLugar() { for (Automaticas.A x : Automaticas.cargadas) if (x.activa && x.cuando.matches("(?:llega|sale):.*")) return true; return false; }
    private void quitarLugar() { if (lugar == null) return; try { ((LocationManager) m.getSystemService(Context.LOCATION_SERVICE)).removeUpdates(lugar); } catch (Exception ignorada) { /* no estaba */ } lugar = null; }

    /** Pide la ubicación aproximada cada tanto, solo mientras haya una rutina de lugar. Nunca prende el GPS por su cuenta. */
    void mirarLugares() {
        quitarLugar();
        if (!hayDeLugar() || !UbicacionNexa.permitida(m)) return;
        lugar = new LocationListener() {
            @Override public void onLocationChanged(Location l) { estoy(l); }
            @Override public void onStatusChanged(String p, int e, android.os.Bundle b) { }
            @Override public void onProviderEnabled(String p) { }
            @Override public void onProviderDisabled(String p) { }
        };
        LocationManager lm = (LocationManager) m.getSystemService(Context.LOCATION_SERVICE);
        for (String p : new String[] { LocationManager.PASSIVE_PROVIDER, LocationManager.NETWORK_PROVIDER })
            try { if (lm.getAllProviders().contains(p)) lm.requestLocationUpdates(p, p.equals(LocationManager.PASSIVE_PROVIDER) ? 30000 : 180000, p.equals(LocationManager.PASSIVE_PROVIDER) ? 40 : 80, lugar, Looper.getMainLooper()); }
            catch (SecurityException | IllegalArgumentException e) { Registro.w(TAG, "automáticas: sin ubicación (" + p + ")"); }
        Registro.i(TAG, "automáticas: miro los lugares");
    }

    /** Dónde está ahora frente a cada lugar con rutina. La posición no se guarda ni queda en el registro. */
    void estoy(Location l) {
        SharedPreferences p = prefs(m);
        List<Lugares.L> todos = UbicacionNexa.leer(m);
        java.util.Set<String> nombres = new java.util.LinkedHashSet<>();
        for (Automaticas.A x : Automaticas.cargadas) if (x.activa && x.cuando.matches("(?:llega|sale):.*")) nombres.add(x.cuando.substring(x.cuando.indexOf(':') + 1));
        for (String n : nombres) {
            Lugares.L s = Lugares.buscar(todos, n);
            if (s == null || !s.punto) continue;
            int d = Automaticas.dentro(Automaticas.metros(l.getLatitude(), l.getLongitude(), s.lat, s.lng), l.hasAccuracy() ? l.getAccuracy() : 200);
            if (d < 0) continue;
            int antes = p.getInt("en_" + n, -1);
            if (antes == d) continue;
            p.edit().putInt("en_" + n, d).apply();
            // La primera vez solo se anota dónde está: no llegó ni salió
            if (antes >= 0) senal((d == 1 ? "llega:" : "sale:") + n);
        }
    }

    /** «Revisa que haya alarma y que esté cargando»: se mira y se dice. */
    static ManosNexa.Hecho revisar(Context c, String que) {
        if ("alarma".equals(que)) {
            AlarmManager.AlarmClockInfo i = ((AlarmManager) c.getSystemService(Context.ALARM_SERVICE)).getNextAlarmClock();
            if (i == null) return new ManosNexa.Hecho("revisar", true, "No tienes ninguna alarma puesta. Si quieres una, dime a qué hora.");
            java.util.Calendar k = java.util.Calendar.getInstance(), hoy = java.util.Calendar.getInstance();
            k.setTimeInMillis(i.getTriggerTime());
            boolean mismo = k.get(java.util.Calendar.DAY_OF_YEAR) == hoy.get(java.util.Calendar.DAY_OF_YEAR), pronto = i.getTriggerTime() - System.currentTimeMillis() < 30 * 3600000L;
            return new ManosNexa.Hecho("revisar", true, "Tu próxima alarma es " + (mismo ? "hoy " : pronto ? "mañana " : "el " + Recordatorios.diaDicho(i.getTriggerTime(), System.currentTimeMillis(), java.util.TimeZone.getDefault()).replaceFirst("^el ", "") + " ") + "a " + Ordenes.horaDicha(k.get(java.util.Calendar.HOUR_OF_DAY), k.get(java.util.Calendar.MINUTE)) + ".");
        }
        int[] b = BateriaNexa.ahora(c);
        if (b[0] < 0) return new ManosNexa.Hecho("revisar", false, "No pude ver la batería.");
        return new ManosNexa.Hecho("revisar", true, b[1] == 1 ? "Está cargando, va en " + b[0] + " por ciento." : "No está cargando y le queda " + b[0] + " por ciento.");
    }
}
