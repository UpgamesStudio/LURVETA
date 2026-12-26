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
    private volatile long alDesbloquearHasta, pideHasta, carroHasta;
    private volatile Automaticas.A pideAlDesbloquear;
    private volatile String carroAlDesbloquear;         // bloqueado o con la pantalla apagada no se pregunta: queda para cuando lo desbloquee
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
                x.activa = o.optBoolean("activa", true); x.una = o.optBoolean("una"); x.pide = o.optBoolean("pide"); x.ultima = o.optLong("ultima"); x.t = o.optLong("t");
                if (!x.id.isEmpty() && !x.cuando.isEmpty()) l.add(x);
            }
        } catch (Exception e) { Registro.w(TAG, "automáticas: la lista guardada no se pudo leer"); }
        Automaticas.cargadas = l; pausa = !PaseNexa.aqui(c);
        return l;
    }
    /** Pasadas a otro celular y sonando allá: aquí están guardadas, en pausa. */
    static volatile boolean pausa;
    private static boolean viva(Automaticas.A x) { return x.activa && !pausa; }
    static void guardar(Context c, List<Automaticas.A> l) {
        long ahora = System.currentTimeMillis(); java.util.Map<String, Automaticas.A> antes = new java.util.HashMap<>(); for (Automaticas.A x : leer(c)) antes.put(x.id, x);
        for (Automaticas.A x : l) { Automaticas.A y = antes.remove(x.id); if (y == null ? x.t == 0 : !(y.cuando.equals(x.cuando) && y.pasos.equals(x.pasos) && y.dicho.equals(x.dicho) && y.activa == x.activa && y.pide == x.pide)) x.t = ahora; }
        for (String id : antes.keySet()) PaseNexa.borrada(c, id, ahora);
        escribir(c, l); PaseNexa.cambio(c);
    }
    /** Llegaron de otro celular: se guardan como vienen. */
    static void guardarDeOtro(Context c, List<Automaticas.A> l) { escribir(c, l); releer(c); }
    private static void escribir(Context c, List<Automaticas.A> l) {
        JSONArray a = new JSONArray();
        try {
            for (Automaticas.A x : l) a.put(new JSONObject().put("id", x.id).put("cuando", x.cuando).put("pasos", x.pasos).put("dicho", x.dicho).put("activa", x.activa).put("una", x.una).put("pide", x.pide).put("ultima", x.ultima).put("t", x.t));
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
            if (tope != null) { ManosNexa.Hecho ahoraNo = OfertaNexa.ahoraNo(m, TIPO); return ahoraNo != null ? ahoraNo : tope.isEmpty() ? OfertaNexa.dar(m, TIPO, "rutinas_solas") : no(tope); }
        }
        if (!a.optBoolean("confirmada")) {
            String antes = "";
            if (ya != null) { x.pasos = Rutinas.unir(ya.pasos, x.pasos); if (Rutinas.leer(x.pasos).size() > Rutinas.MAX_PASOS) return no("Eso es mucho para una sola rutina: caben hasta " + Rutinas.MAX_PASOS + " cosas."); antes = "Ya tenías una para ese momento; se lo sumo. "; }
            boolean otra = a.optBoolean("otra");
            try { JSONObject g = new JSONObject(a.toString()).put("confirmada", true); g.remove("otra"); m.esperarDe("rutina", "guardar", g.toString()); } catch (Exception e) { return no("No pude guardar la rutina."); }
            m.proxima = paginaNueva(x);
            JSONObject v = null;
            try { v = new JSONObject().put("nueva", vista(x).put("valor", Automaticas.dicho(x.cuando, x.una) + ", " + x.dicho)); } catch (Exception ignorada) { /* sin su pantalla: igual se pregunta */ }
            return di(otra ? "¿Qué le cambio? Di «mejor sin…», «y también…» u otro momento." : antes + Automaticas.cuenta(x) + " ¿La guardo?").dato(v);
        }
        if (ya != null) { ya.pasos = Rutinas.unir(ya.pasos, x.pasos); ya.activa = true; }
        else { x.id = Long.toString(System.currentTimeMillis(), 36) + Integer.toString((int) (Math.random() * 1296), 36); l.add(x); }
        guardar(m, l);
        ui.post(this::mirarLugares);
        Registro.i(TAG, "automáticas: guardada (" + x.cuando.replaceAll(":.*", "") + "), van " + l.size());
        return di("Listo, la guardé. " + falta(x.cuando)).dato(vistas(m));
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

    /** null si cabe otra; si no, por qué, dicho para la persona, o "" si su plan no las trae. En la de prueba no hay tope. */
    private String tope(List<Automaticas.A> l) {
        if (!BuildConfig.PUBLICA) return null;
        String plan = plan(true);
        if (plan.equals("avanzado")) return null;
        if (plan.equals("premium")) return l.size() < TOPE_PREMIUM ? null : "Ya tienes " + TOPE_PREMIUM + ", el tope de Premium. Borra una, o con Avanzado no hay tope.";
        if (plan.isEmpty()) return "No pude revisar tu plan. Mira el internet y pídemelo otra vez.";
        return "";
    }
    /** El plan de la cuenta: lo dice el servidor. Solo si no contesta vale lo último que dijo, hasta tres días. "" si no se sabe. */
    private String plan(boolean preguntar) {
        if (pruebaPlan != null) return pruebaPlan;
        SharedPreferences p = prefs(m);
        String guardado = Ajustes.usuario(m).equals(p.getString("plan_de", "")) && System.currentTimeMillis() - p.getLong("plan_visto", 0) < 3 * 86400000L ? p.getString("plan", "") : "";
        if (!preguntar) return guardado;
        Red.Respuesta r = Red.pedir(m, "GET", "/nexus/app/plan", null, 8000);
        if (r.status != 200) return guardado;
        String plan = r.txt("plan");
        JSONArray f = r.json.optJSONArray("funciones");
        boolean incluida = false;
        for (int i = 0; f != null && i < f.length(); i++) { JSONObject x = f.optJSONObject(i); if (x != null && "rutinas_solas".equals(x.optString("id")) && x.optBoolean("incluida")) incluida = true; }
        if (!incluida) plan = "gratis";
        p.edit().putString("plan", plan).putString("plan_de", Ajustes.usuario(m)).putLong("plan_visto", System.currentTimeMillis()).apply();
        return plan;
    }

    ManosNexa.Hecho lista() { List<Automaticas.A> l = leer(m); return new ManosNexa.Hecho("auto_lista", true, Automaticas.todas(l) + (!l.isEmpty() && prefs(m).getBoolean("vencido", false) ? Automaticas.SIGUEN : "")).dato(vistas(m)); }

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
        return new ManosNexa.Hecho("auto_cambia", true, modo.equals("borrar") ? "Listo, borré la que hacía " + d + "." : modo.equals("prender") ? "Listo, " + d + " vuelvo a hacerla." : "Listo, " + d + " ya no la hago hasta que la prendas.").dato(vistas(m));
    }

    // ── Lo que se ve: láminas 12-1, 12-2 y 12-5 ─────────────────────────────────
    static JSONObject vista(Automaticas.A x) throws org.json.JSONException {
        return new JSONObject().put("id", x.id).put("titulo", Automaticas.dicho(x.cuando, x.una)).put("hace", Automaticas.frase(x.pasos, x.cuando)).put("activa", x.activa)
            .put("cab", Automaticas.cabeza(x.una)).put("cuando", Automaticas.pieza(x.cuando)).put("hago", new JSONArray(Automaticas.hago(x.pasos, x.cuando)))
            .put("nota", Automaticas.nota(x.pasos, x.pide)).put("dicho", Automaticas.cuenta(x)).put("borra", "borra la de " + Automaticas.corto(x.cuando)).put("valor", Automaticas.dicho(x.cuando, x.una) + ", " + x.dicho);
    }
    /** La lista para la pantalla «Lo que hago sola». Nunca va al registro. */
    static JSONObject vistas(Context c) {
        try { JSONArray a = new JSONArray(); for (Automaticas.A x : leer(c)) a.put(vista(x)); return new JSONObject().put("solas", a); } catch (Exception e) { return null; }
    }
    /** Desde la pantalla: prender, apagar o quitar una. */
    static boolean poner(Context c, String id, boolean activa, boolean quitar) {
        List<Automaticas.A> l = leer(c), quedan = new ArrayList<>(); boolean hubo = false;
        for (Automaticas.A x : l) { if (x.id.equals(id)) { hubo = true; if (quitar) continue; x.activa = activa; } quedan.add(x); }
        if (!hubo) return false;
        guardar(c, quedan);
        ManosNexa v = ManosNexa.viva; if (v != null) v.solas.ui.post(v.solas::mirarLugares);
        Registro.i(TAG, "automáticas: " + (quitar ? "borrar" : activa ? "prender" : "apagar") + " desde la pantalla, quedan " + quedan.size());
        return true;
    }

    /** 12-2: «¿La guardo?», con el cuándo y lo que hace en piezas. */
    static PanelNexa.Tarjeta paginaNueva(final Automaticas.A x) {
        final List<String> hago = Automaticas.hago(x.pasos, x.cuando);
        return PanelNexa.Tarjeta.pagina("una nueva", "", c -> {
            PaginaNexa g = new PaginaNexa(c, Tema.BG, 0).entera().abajo(684);
            g.cabCampana("Una nueva");
            g.aro(195, 250, 104, 16, -90, 8, Tema.CR, Tema.AM, 13);
            g.T(195, 247, "¿La", true, 32, Tema.CR, 'm').T(195, 285, "guardo?", true, 32, Tema.CR, 'm');
            g.T(24, 430, Automaticas.cabeza(x.una), true, 22, Tema.GR, 'l').pieza(24, 470, Automaticas.pieza(x.cuando), 25, 52, "cambiar algo");
            g.T(24, 538, "Hago", true, 22, Tema.GR, 'l');
            // Dos renglones caben como en la lámina; con más cosas las piezas se juntan y bajan un poco de tamaño
            final boolean pocas = hago.size() <= 2;
            float z = pocas ? 25 : 19, h = pocas ? 52 : 40, arriba = pocas ? 578 : 572, paso = pocas ? 62 : 47, fx = 24;
            int fila = 0; final int ultima = pocas ? 1 : 2;
            for (int i = 0; i < hago.size(); i++) {
                float w = g.anchoPieza(hago.get(i), z, h), mas = g.anchoPieza("y 9 más", z, h);
                boolean noCabe = i > 0 && (pocas || fx + w > 366);
                if (noCabe && fila < ultima) { fila++; fx = 24; noCabe = false; }
                // En el último renglón siempre queda sitio para decir cuántas faltan
                if (noCabe || fila == ultima && !pocas && fx > 24 && i < hago.size() - 1 && fx + w + 8 + mas > 366) { g.pieza(fx, arriba + fila * paso, "y " + (hago.size() - i) + " más", z, h, "cambiar algo"); break; }
                g.pieza(fx, arriba + fila * paso, hago.get(i), z, h, "cambiar algo");
                fx += w + 8;
            }
            g.P(24, 698, Automaticas.nota(x.pasos, x.pide), false, 16, Tema.GR, 342, 22, 'l');
            g.dos(744, "Guárdala", "Cambiar algo", 68, "guárdala", "cambiar algo");
            return g;
        });
    }

    /** El celular en silencio: ni llamadas ni avisos; la voz de Nexa y las alarmas siguen. Sin permiso para el silencio total, vibra. */
    ManosNexa.Hecho callarCelular(AudioManager am) {
        boolean sonaba = am.getRingerMode() == AudioManager.RINGER_MODE_NORMAL;
        try { am.setRingerMode(AudioManager.RINGER_MODE_SILENT); }
        catch (SecurityException e) { try { am.setRingerMode(AudioManager.RINGER_MODE_VIBRATE); } catch (SecurityException e2) { return new ManosNexa.Hecho("volumen", false, "Android no me dejó ponerlo en silencio"); } }
        if (sonaba) prefs(m).edit().putLong("silencio_puesto", System.currentTimeMillis()).apply();
        return new ManosNexa.Hecho("volumen", true, am.getRingerMode() == AudioManager.RINGER_MODE_VIBRATE ? "Lo dejé vibrando, sin sonido. Las alarmas sí suenan" : "Lo dejé en silencio. Las alarmas sí suenan");
    }
    /** El silencio de la noche lo quita ella misma al despertar, si nadie lo cambió: que no se pierdan las llamadas del día. */
    private void quitarSilencioDeNoche() {
        SharedPreferences p = prefs(m);
        long de = p.getLong("silencio_noche", 0);
        if (de == 0) return;
        p.edit().remove("silencio_noche").apply();
        AudioManager am = (AudioManager) m.getSystemService(Context.AUDIO_SERVICE);
        if (am == null || System.currentTimeMillis() - de > 18 * 3600000L || am.getRingerMode() == AudioManager.RINGER_MODE_NORMAL) return;
        try { am.setRingerMode(AudioManager.RINGER_MODE_NORMAL); Registro.i(TAG, "automáticas: quité el silencio de la noche"); } catch (SecurityException e) { Registro.w(TAG, "automáticas: no pude quitar el silencio"); }
    }

    /** 12-5: después de lo de la noche, qué quedó listo y qué falta. Se muestra y se dice. */
    ManosNexa.Hecho noche(String hizo, boolean silencio) {
        long puesto = prefs(m).getLong("silencio_puesto", 0);
        if (silencio && System.currentTimeMillis() - puesto < 3 * 60000L) prefs(m).edit().putLong("silencio_noche", puesto).apply();
        AlarmManager.AlarmClockInfo i = ((AlarmManager) m.getSystemService(Context.ALARM_SERVICE)).getNextAlarmClock();
        final java.util.Calendar k = java.util.Calendar.getInstance(), hoy = java.util.Calendar.getInstance();
        // Una alarma de dentro de tres días no es la de mañana: se dice como que falta
        final boolean hay = i != null && i.getTriggerTime() - System.currentTimeMillis() < 24 * 3600000L;
        if (hay) k.setTimeInMillis(i.getTriggerTime());
        int[] b = BateriaNexa.ahora(m);
        final int h = k.get(java.util.Calendar.HOUR_OF_DAY), min = k.get(java.util.Calendar.MINUTE), h12 = h % 12 == 0 ? 12 : h % 12;
        final String dia = k.get(java.util.Calendar.DAY_OF_YEAR) == hoy.get(java.util.Calendar.DAY_OF_YEAR) ? "Hoy" : "Mañana", hora = h12 + ":" + (min < 10 ? "0" : "") + min;
        final List<String[]> filas = new ArrayList<>();        // título, renglón gris, "" si está bien o "!" si falta
        StringBuilder di = new StringBuilder();
        if (!hizo.isEmpty()) { filas.add(new String[] { hizo, silencio ? "Las alarmas sí suenan" : "Ya quedó", "" }); di.append(hizo).append(". "); }
        filas.add(hay ? new String[] { "Tu alarma está puesta", dia + " a " + (h12 == 1 ? "la " : "las ") + hora + (h < 12 ? " a. m." : " p. m."), "" } : new String[] { "No tienes alarma", "Dime a qué hora te despierto", "!" });
        di.append(hay ? "Tu alarma está puesta para " + dia.toLowerCase(java.util.Locale.ROOT) + " a " + Ordenes.horaDicha(h, min) + ". " : "No tienes ninguna alarma puesta. ");
        if (b[0] >= 0) {
            boolean carga = b[1] == 1;
            filas.add(carga ? new String[] { "Está cargando", "Va en " + b[0] + " %", "" } : new String[] { "No está cargando", "Te queda " + b[0] + " %", "!" });
            di.append(carga ? "Está cargando, va en " + b[0] + " por ciento. " : "No está cargando y le queda " + b[0] + " por ciento. ");
        }
        m.proxima = PanelNexa.Tarjeta.pagina("buenas noches", "", c -> {
            PaginaNexa g = new PaginaNexa(c, Tema.BG, 0).entera().abajo(730);
            g.T(195, 92, "Buenas noches", false, 20, Tema.GR, 'm');
            g.marcas(195, 290, 116, 16, Tema.CR, Tema.clara ? Tema.BD : 0xFF55514C);
            g.aro(195, 290, 116, 16, (h % 12 + min / 60f) * 30 - 90, 8, Tema.CR, Tema.AM, 12.8f);
            g.T(195, 296, hora, true, 54, Tema.CR, 'm').T(195, 328, hay ? "tu alarma" : "sin alarma", false, 18, Tema.GR, 'm');
            float y = 478;
            for (String[] f : filas) {
                boolean bien = f[2].isEmpty();
                g.R(24, y, 342, 72, 24, Tema.CA).T(80, y + 32, f[0], true, 19, bien ? Tema.CR : Tema.AM, 'l').T(80, y + 55, f[1], false, 15.5f, Tema.GR, 'l').C(52, y + 36, 14, Tema.CA2);
                if (bien) g.ok(52, y + 36, 14, Tema.AM, 2.4f); else g.T(52, y + 42, "!", true, 17, Tema.AM, 'm');
                y += 80;
            }
            g.boton(24, 744, 342, 68, "Hasta mañana", Tema.CR, Tema.BG, "listo");
            return g;
        });
        return new ManosNexa.Hecho("noche", true, di + "Hasta mañana.");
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
        for (Automaticas.A x : Automaticas.cargadas) quiereCarro |= viva(x) && x.cuando.endsWith(":carro");
        if (entra && quiereCarro && tipo.equals("bluetooth") && p.getString("carro", "").isEmpty() && !n.isEmpty() && !p.getString("no_carro", "").contains("|" + n + "|") && !n.matches(".*\\b(?:buds|airpods|audifonos?|headphones?|earbuds|pods|headset|tws|watch|band|jbl|bose|sony wh|sony wf)\\b.*")) {
            // En una emergencia o encima de un banco no se atraviesa: la próxima vez que se conecte lo pregunta
            String no = m.mensajeDiaEnContra();
            if (no != null && no.matches("emergencia|encima de un banco")) { Registro.i(TAG, "automáticas: ahora no pregunto por el carro (" + no + ")"); return; }
            porConocer = n;
            if (seVe()) { esElCarro(nombre); return; }
            carroAlDesbloquear = nombre; carroHasta = SystemClock.uptimeMillis() + 30 * 60000L; m.avisarSola("Tengo algo que preguntarte. Desbloquea el celular.");
            Registro.i(TAG, "automáticas: al desbloquear pregunto si ese bluetooth es el carro");
            return;
        }
        if (!entra && !n.isEmpty() && n.equals(porConocer)) { porConocer = ""; carroAlDesbloquear = null; }
        senal((entra ? "con:" : "sin:") + "audifonos");
    }
    /** ¿Se puede preguntar ya? Solo con la pantalla prendida y sin bloqueo: a oscuras no se abre el micrófono. */
    private boolean seVe() { return m.puedeAhora("[{\"tipo\":\"tocar\"}]"); }
    /**
     * Una pregunta que Nexa hace sola: la hoja con sus botones, la dice cuando nadie esté hablando y oye la respuesta. Lo que se contesta se deja a la
     * espera justo antes de decirla, para que un «sí» a otra cosa no cuente para esta. Sin respuesta no hace nada.
     */
    private void pregunta(String q, PanelNexa.Tarjeta hoja, Runnable espera) {
        RecordatoriosNexa.notificar(m, "Nexa pregunta", q, "", true);
        if (m.callado() && !m.ocupadaConVoz()) espera.run();      // en silencio no la dice ni abre el micrófono: queda en la notificación, y «nexa, sí» vale
        m.preguntarCuandoPueda(q, hoja, espera);
    }
    private void esElCarro(String nombre) {
        PanelNexa.Tarjeta t = PanelNexa.Tarjeta.hoja("Al subirte al carro", "", "", "", "Se conectó «" + nombre + "». ¿Es tu carro?", "Te lo pregunto una vez, para saber cuándo te subes. Si no contestas, no pasa nada.", new String[] { "Sí, es mi carro", "No es" }, new String[] { "sí", "no" }, 62);
        t.cuido = t.sola = true;
        Registro.i(TAG, "automáticas: pregunto si ese bluetooth es el carro");
        pregunta("Se conectó «" + nombre + "». ¿Es tu carro?", t, () -> m.esperarDe("auto_carro", "carro", nombre));
    }
    /** «Saliste de la casa. ¿Le escribo a mamá?»: con el «sí» se hace; con «no» o sin respuesta, nada. */
    private void pidePermiso(Automaticas.A x) {
        String paso = Automaticas.paso(x.cuando), q = Automaticas.pregunta(x.pasos);
        pregunta(paso + ". " + q, PanelNexa.Tarjeta.preguntaSola(paso, q, Automaticas.botonSi(x.pasos)), () -> m.esperarDe("auto_pide", "si", x.pasos));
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
        if (pausa) return;
        long ahora = System.currentTimeMillis();
        List<Automaticas.A> tocan = new ArrayList<>();
        for (Automaticas.A x : l) if (Automaticas.toca(x, s) && ahora - x.ultima > (s.matches("despertar|dormir") ? 10 * 3600000L : 60000L)) tocan.add(x);
        if (tocan.isEmpty()) return;
        hacer(tocan);
    }
    void suena(String id) { for (Automaticas.A x : leer(m)) if (x.id.equals(id) && viva(x)) { List<Automaticas.A> u = new ArrayList<>(); u.add(x); hacer(u); } }

    private void hacer(List<Automaticas.A> tocan) {
        if (!BuildConfig.PUBLICA) { ui.post(() -> hacerYa(tocan)); return; }
        // Las de asistencia no dependen del plan: se hacen ya, conteste o no el servidor
        List<Automaticas.A> ya = Automaticas.aparta(tocan, true), esperan = Automaticas.aparta(tocan, false);
        if (!ya.isEmpty()) ui.post(() -> hacerYa(ya));
        if (esperan.isEmpty()) return;
        // En las demás manda lo que diga ahora el servidor. Solo si no se le pudo preguntar vale lo último que dijo, hasta tres días
        new Thread(() -> {
            String plan = plan(true); boolean trae = !Limites.sinRutinas(plan);
            if (trae && prefs(m).getBoolean("vencido", false)) { prefs(m).edit().remove("vencido").apply(); Registro.i(TAG, "automáticas: el plan volvió, siguen como estaban"); }
            List<Automaticas.A> van = Automaticas.van(esperan, plan);
            if (!van.isEmpty()) { ui.post(() -> hacerYa(van, ya.isEmpty() ? 1 : 8)); return; }
            Registro.i(TAG, "automáticas: " + (plan.isEmpty() ? "hace días que no puedo confirmar el plan" : "el plan ya no las trae") + ", en pausa");
            if (Automaticas.avisaPausa(plan, prefs(m).getBoolean("vencido", false), OfertaNexa.callada(m))) vencido();
        }, "nexa-automaticas").start();
    }
    /** El plan terminó: se dice una sola vez que quedaron en pausa. No se borra ni se apaga ninguna: al renovar siguen solas. */
    private void vencido() {
        prefs(m).edit().putBoolean("vencido", true).apply();
        CreadorNexa.notificar(m, 7455, "Tu plan terminó", Automaticas.EN_PAUSA); m.decirCuandoPueda(Automaticas.EN_PAUSA);
    }

    private void hacerYa(List<Automaticas.A> tocan) { hacerYa(tocan, 1); }
    /** `esperas`: cuántas veces de 15 segundos aguarda si Nexa está hablando; más si lo que habla es la de asistencia que salió primero. */
    private void hacerYa(List<Automaticas.A> piden, int esperas) {
        final List<Automaticas.A> tocan = Automaticas.porHacer(piden, leer(m)); if (tocan.isEmpty()) return;
        String no = m.mensajeDiaEnContra();
        if (no != null) {
            Registro.i(TAG, "automáticas: ahora no (" + no + ")");
            // Una hablando con Nexa espera un poco; en llamada, emergencia o un banco, esta vez no se hace
            if (no.startsWith("Nexa") && esperas > 0) ui.postDelayed(() -> hacerYa(tocan, esperas - 1), 15000);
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
            if (!seVe()) { pideAlDesbloquear = pide; pideHasta = SystemClock.uptimeMillis() + 30 * 60000L; m.avisarSola("Tengo algo que preguntarte. Desbloquea el celular."); }
            // Si además hay algo que decir o hacer, la pregunta va al final: si no, eso le cortaría la escucha
            else { final Automaticas.A x = pide; ui.postDelayed(() -> pidePermiso(x), (decir.length() > 0 ? 5000 : 0) + (Rutinas.leer(pasos).isEmpty() ? 0 : 1500)); }
        }
        if (decir.length() > 0) m.avisarSola(paso + ". " + decir);
        if (Rutinas.leer(pasos).isEmpty()) return;
        // Con la pantalla bloqueada la música sigue donde iba, sin abrir la app
        final String cuando = tocan.get(0).cuando;
        if (cuando.equals("dormir")) pasos = conNoche(pasos);
        final String p = m.puedeAhora("[{\"tipo\":\"musica\"}]") ? pasos : pasos.replaceAll("\\{\"tipo\":\"musica\",\"mias\":\"si\"\\}", "{\"tipo\":\"media\",\"tecla\":\"play\"}");
        // Con el teléfono bloqueado, lo que abre una pantalla espera a que lo desbloquee (hasta media hora)
        if (!m.puedeAhora(p)) {
            Automaticas.A x = new Automaticas.A(); x.pasos = p; x.cuando = cuando;
            List<Automaticas.A> l = new ArrayList<>(); l.add(x); alDesbloquear = l; alDesbloquearHasta = SystemClock.uptimeMillis() + 30 * 60000L;
            Registro.i(TAG, "automáticas: espero a que lo desbloquee");
            return;
        }
        ui.postDelayed(() -> m.programadaSuena(Automaticas.queHace(p), p, System.currentTimeMillis(), false, paso, Automaticas.frase(p, cuando)), decir.length() > 0 ? 5000 : 0);
    }

    /** Al dormir, revisar la alarma y la carga va al final, en una sola pantalla. */
    private static String conNoche(String pasos) {
        StringBuilder b = new StringBuilder();
        java.util.regex.Matcher o = java.util.regex.Pattern.compile("\\{[^{}]*\\}").matcher(pasos);
        while (o.find()) if (!o.group().contains("\"tipo\":\"revisar\"")) b.append(b.length() > 0 ? "," : "").append(o.group());
        String quedan = "[" + b + "]", hizo = Automaticas.frase(quedan, "dormir");
        return "[" + b + (b.length() > 0 ? "," : "") + "{\"tipo\":\"noche\",\"hizo\":\"" + hizo.replaceAll("[\"\\\\{}]", "") + "\"" + (quedan.matches(".*\"tipo\":\"volumen\"[^{}]*\"nivel\":\"0\".*") ? ",\"silencio\":\"si\"" : "") + "}]";
    }

    /** Al desbloquear: lo que quedó esperando y, de mañana, lo de «al despertar». */
    void desbloqueo() {
        Automaticas.A pide = pideAlDesbloquear; pideAlDesbloquear = null;
        if (pide != null && SystemClock.uptimeMillis() < pideHasta) ui.postDelayed(() -> pidePermiso(pide), 1500);
        String carro = carroAlDesbloquear; carroAlDesbloquear = null;
        if (carro != null && !porConocer.isEmpty() && SystemClock.uptimeMillis() < carroHasta) ui.postDelayed(() -> esElCarro(carro), 1500);
        List<Automaticas.A> l = alDesbloquear;
        if (!l.isEmpty()) {
            alDesbloquear = new ArrayList<>();
            if (SystemClock.uptimeMillis() < alDesbloquearHasta) ui.postDelayed(() -> m.programadaSuena(Automaticas.queHace(l.get(0).pasos), l.get(0).pasos, System.currentTimeMillis(), false, Automaticas.paso(l.get(0).cuando), Automaticas.frase(l.get(0).pasos, l.get(0).cuando)), 1200);
        }
        int h = pruebaHora >= 0 ? pruebaHora : java.util.Calendar.getInstance().get(java.util.Calendar.HOUR_OF_DAY);
        if (h >= MensajeDia.DESDE && h < MensajeDia.HASTA) quitarSilencioDeNoche();
        // Después del mensaje del día, si ese día sale
        if (h >= MensajeDia.DESDE && h < MensajeDia.HASTA) ui.postDelayed(() -> senal("despertar"), 9000);
    }

    // ── La hora ─────────────────────────────────────────────────────────────────
    static void programar(Context c) {
        try {
            AlarmManager am = (AlarmManager) c.getSystemService(Context.ALARM_SERVICE);
            long ahora = System.currentTimeMillis(), t = Long.MAX_VALUE; String id = "";
            for (Automaticas.A x : Automaticas.cargadas) if (viva(x)) { long p = Automaticas.proxima(x.cuando, ahora + 1000, java.util.TimeZone.getDefault()); if (p > 0 && p < t) { t = p; id = x.id; } }
            PendingIntent pi = PendingIntent.getBroadcast(c, 7450, new Intent(c, RecordatorioAviso.class).setAction(SUENA).putExtra("ids", id).putExtra("cuando", t), PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
            AlarmasNexa.anota(c, "rutinas", id.isEmpty() ? 0 : t);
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
        if (v != null && v.solas != null && ahora - cuando < 10 * 60000L) for (Automaticas.A x : l) if (viva(x) && Math.abs(Automaticas.proxima(x.cuando, cuando - 1000, java.util.TimeZone.getDefault()) - cuando) < 1000) v.solas.suena(x.id);
        programar(c);
    }

    // ── Los lugares ─────────────────────────────────────────────────────────────
    private boolean hayDeLugar() { for (Automaticas.A x : Automaticas.cargadas) if (viva(x) && x.cuando.matches("(?:llega|sale):.*")) return true; return false; }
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
        for (Automaticas.A x : Automaticas.cargadas) if (viva(x) && x.cuando.matches("(?:llega|sale):.*")) nombres.add(x.cuando.substring(x.cuando.indexOf(':') + 1));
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
