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
    private static final String CANAL = "nexa_rutinas";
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
    private volatile long carroHasta;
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
    static void olvidar(Context c) { synchronized (candado) { for (Automaticas.P p : fila(c)) quitarAviso(c, p); } prefs(c).edit().clear().commit(); releer(c); }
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
            if (tope != null) { ManosNexa.Hecho ahoraNo = OfertaNexa.ahoraNo(m, TIPO); return ahoraNo != null ? ahoraNo : !tope.isEmpty() ? no(tope) : !OfertaNexa.hay(m, "rutinas_solas") ? OfertaNexa.todavia(TIPO, "rutinas_solas", false) : OfertaNexa.dar(m, TIPO, "rutinas_solas"); }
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
        if (plan.equals("premium")) return l.size() < TOPE_PREMIUM ? null : "Ya tienes " + TOPE_PREMIUM + ", el tope de Premium. Borra una" + (OfertaNexa.hay(m, "rutinas_libres") ? ", o con Avanzado no hay tope." : " para guardar otra.");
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
        OfertaNexa.anota(m, r.json); String plan = r.txt("plan");
        JSONArray f = r.json.optJSONArray("funciones");
        boolean incluida = false;
        for (int i = 0; f != null && i < f.length(); i++) { JSONObject x = f.optJSONObject(i); if (x != null && "rutinas_solas".equals(x.optString("id")) && x.optBoolean("incluida")) incluida = true; }
        if (!incluida) plan = "gratis";
        p.edit().putString("plan", plan).putString("plan_de", Ajustes.usuario(m)).putLong("plan_visto", System.currentTimeMillis()).apply();
        return plan;
    }

    ManosNexa.Hecho lista() { List<Automaticas.A> l = leer(m); if (l.isEmpty() && !OfertaNexa.hay(m, "rutinas_solas")) return OfertaNexa.todavia("auto_lista", "rutinas_solas", false); return new ManosNexa.Hecho("auto_lista", true, Automaticas.todas(l) + (!l.isEmpty() && prefs(m).getBoolean("vencido", false) ? Automaticas.SIGUEN : "")).dato(vistas(m)); }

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
        ui.postDelayed(this::retomar, 6000);
    }
    void parar() {
        ui.removeCallbacks(mira);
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
        deshacer(s);
        List<Automaticas.A> l = leer(m);
        if (pausa) return;
        long ahora = System.currentTimeMillis();
        List<Automaticas.A> tocan = new ArrayList<>();
        for (Automaticas.A x : l) if (Automaticas.toca(x, s) && ahora - x.ultima > (s.matches("despertar|dormir") ? 10 * 3600000L : 60000L)) tocan.add(x);
        if (tocan.isEmpty()) return;
        hacer(tocan);
    }

    private void hacer(List<Automaticas.A> tocan) { hacer(tocan, System.currentTimeMillis()); }
    /** `t`: cuándo pasó. Primero quedan en la fila, guardadas; de ahí sale cada una cuando se puede. */
    private void hacer(List<Automaticas.A> tocan, long t) {
        // Las de asistencia no dependen del plan: se hacen ya, conteste o no el servidor
        List<Automaticas.A> esperan = BuildConfig.PUBLICA ? Automaticas.aparta(tocan, false) : new ArrayList<>(), ya = new ArrayList<>(tocan); ya.removeAll(esperan);
        aLaFila(m, ya, t, false); aLaFila(m, esperan, t, true);
        ui.post(mira);
        if (!esperan.isEmpty()) consultar(esperan);
    }
    /** En las demás manda lo que diga ahora el servidor. Solo si no se le pudo preguntar vale lo último que dijo, hasta tres días. */
    private void consultar(List<Automaticas.A> esperan) {
        new Thread(() -> {
            String plan = plan(true); boolean trae = !Limites.sinRutinas(plan);
            if (trae && prefs(m).getBoolean("vencido", false)) { prefs(m).edit().remove("vencido").apply(); Registro.i(TAG, "automáticas: el plan volvió, siguen como estaban"); }
            List<Automaticas.A> van = Automaticas.van(esperan, plan);
            synchronized (candado) {
                List<Automaticas.P> f = fila(m);
                for (Automaticas.A x : esperan) { Automaticas.P p = en(f, x.id); if (p == null) continue; if (van.contains(x)) p.plan = false; else { f.remove(p); quitarAviso(m, p); } }
                guardarFila(m, f);
            }
            if (!van.isEmpty()) { ui.post(mira); return; }
            Registro.i(TAG, "automáticas: " + (plan.isEmpty() ? "hace días que no puedo confirmar el plan" : "el plan ya no las trae") + ", en pausa");
            if (OfertaNexa.hay(m, "rutinas_solas") && Automaticas.avisaPausa(plan, prefs(m).getBoolean("vencido", false), OfertaNexa.callada(m))) vencido();
        }, "nexa-automaticas").start();
    }
    /** El plan terminó: se dice una sola vez que quedaron en pausa. No se borra ni se apaga ninguna: al renovar siguen solas. */
    private void vencido() {
        prefs(m).edit().putBoolean("vencido", true).apply();
        CreadorNexa.notificar(m, 7455, "Tu plan terminó", Automaticas.EN_PAUSA); m.decirCuandoPueda(Automaticas.EN_PAUSA);
    }

    // ── La fila ─────────────────────────────────────────────────────────────────
    // Queda guardada: si Android cierra la app mientras una espera, no se pierde. Una por rutina: la misma señal otra vez no la dobla.
    private static List<Automaticas.P> fila(Context c) {
        List<Automaticas.P> l = new ArrayList<>();
        try {
            JSONArray a = new JSONArray(prefs(c).getString("fila", "[]"));
            for (int i = 0; i < a.length(); i++) {
                JSONObject o = a.getJSONObject(i); Automaticas.P p = new Automaticas.P(); String s = o.optString("s");
                p.id = o.optString("id"); p.cuando = o.optString("cuando"); p.t = o.optLong("t");
                p.dicho = s.contains("d"); p.yaNo = s.contains("n"); p.plan = s.contains("p"); p.bloqueada = s.contains("b"); p.avisada = s.contains("a"); p.cerrada = s.contains("c");
                l.add(p);
            }
        } catch (Exception e) { Registro.w(TAG, "automáticas: la fila no se pudo leer"); }
        return l;
    }
    private static void guardarFila(Context c, List<Automaticas.P> l) {
        JSONArray a = new JSONArray();
        try { for (Automaticas.P p : l) a.put(new JSONObject().put("id", p.id).put("cuando", p.cuando).put("t", p.t).put("s", (p.dicho ? "d" : "") + (p.yaNo ? "n" : "") + (p.plan ? "p" : "") + (p.bloqueada ? "b" : "") + (p.avisada ? "a" : "") + (p.cerrada ? "c" : ""))); }
        catch (Exception ignorada) { /* claves fijas */ }
        prefs(c).edit().putString("fila", a.toString()).commit();      // antes de decirla o hacerla: así no sale dos veces
    }
    private static Automaticas.P en(List<Automaticas.P> f, String id) { for (Automaticas.P p : f) if (p.id.equals(id)) return p; return null; }
    private static void aLaFila(Context c, List<Automaticas.A> piden, long t, boolean plan) {
        if (piden.isEmpty()) return;
        synchronized (candado) {
            List<Automaticas.A> l = leer(c); List<Automaticas.P> f = fila(c);
            for (Automaticas.A x : Automaticas.porHacer(piden, l)) {
                Automaticas.P p = en(f, x.id);
                if (p == null) { p = new Automaticas.P(); p.id = x.id; p.cuando = x.cuando; p.plan = plan; f.add(p); }
                p.t = t; p.yaNo = false;
            }
            guardarFila(c, f);
            for (Automaticas.A y : l) for (Automaticas.A x : piden) if (x.id.equals(y.id)) y.ultima = System.currentTimeMillis();
            guardar(c, l);
        }
    }
    /** Lo que la arrancó se deshizo (se quitó los audífonos), o volvió a pasar. */
    private void deshacer(String s) {
        synchronized (candado) {
            List<Automaticas.P> f = fila(m); boolean cambio = false;
            for (Automaticas.P p : f) { boolean no = Automaticas.opuesta(s).equals(p.cuando); if ((no || s.equals(p.cuando)) && p.yaNo != no) { p.yaNo = no; cambio = true; } }
            if (cambio) guardarFila(m, f);
        }
    }
    /** Al encender: lo que se quedó esperando cuando Android cerró la app. */
    private void retomar() {
        List<Automaticas.A> faltan = new ArrayList<>();
        synchronized (candado) {
            List<Automaticas.P> f = fila(m); if (f.isEmpty()) return;
            for (Automaticas.P p : f) { p.cerrada = true; if (p.plan) for (Automaticas.A x : leer(m)) if (x.id.equals(p.id)) faltan.add(x); }
            guardarFila(m, f); Registro.i(TAG, "automáticas: retomo la fila, van " + f.size());
        }
        mirar();
        if (!faltan.isEmpty()) consultar(faltan);
    }
    /** ¿Por qué ahora no? Una emergencia, una llamada o un banco delante van antes; y a quien está hablando con Nexa no se le corta. null: se puede. */
    private String ahoraNo() { String no = m.mensajeDiaEnContra(); return no != null ? no : m.enUnaLlamada() ? "en una llamada" : m.ocupadaConVoz() ? "Nexa está ocupada" : null; }

    private final Runnable mira = this::mirar;
    private String esperaPor = "";
    /** Mira la fila: dice o hace la que sigue, una a la vez, y vuelve a mirar mientras quede alguna. */
    private void mirar() {
        ui.removeCallbacks(mira);
        String no = ahoraNo(), que = ""; long ahora = System.currentTimeMillis(); Automaticas.A va = null; Automaticas.P de = null; boolean quedan = false; List<Runnable> luego = new ArrayList<>();
        synchronized (candado) {
            List<Automaticas.A> l = leer(m); List<Automaticas.P> f = fila(m); if (f.isEmpty()) { esperaPor = ""; return; }
            java.util.Map<String, Automaticas.A> por = new java.util.HashMap<>(); for (Automaticas.A x : l) if (viva(x)) por.put(x.id, x);
            List<Automaticas.P> orden = new ArrayList<>(f);
            // Primero lo que se recuerda, después lo que se hace y al final lo que pregunta: si no, eso le cortaría la escucha
            orden.sort(java.util.Comparator.comparingInt(p -> { Automaticas.A a = por.get(p.id); return a == null ? 0 : a.pide ? 3 : Automaticas.conDecir(a) && !p.dicho ? 1 : 2; }));
            for (Automaticas.P p : orden) {
                if (p.plan) continue;
                Automaticas.A a = por.get(p.id); String q = Automaticas.turno(p, a, ahora, no == null && va == null, a != null && puede(a));
                if (q.equals("aviso")) { p.dicho = true; avisa(m, p, "Me pediste que te lo recordara", Automaticas.paso(a.cuando, Automaticas.TARDE) + ". " + Automaticas.recuerda(a.pasos)); Registro.i(TAG, "automáticas: no hubo un momento para decirlo, queda en la notificación"); quedan = true; continue; }
                if (q.equals("bloqueada") && !p.bloqueada) { p.bloqueada = true; Registro.i(TAG, "automáticas: espero a que lo desbloquee"); if (a.pide) { luego.add(() -> m.avisarSola("Tengo algo que preguntarte. Desbloquea el celular.")); no = "Nexa habla"; } }
                if (q.equals("espera") && no != null && !p.avisada && Automaticas.conDecir(a) && !p.dicho) { p.avisada = true; avisa(m, p, "Me pediste que te lo recordara", Automaticas.paso(a.cuando, Automaticas.TARDE) + ". " + Automaticas.recuerda(a.pasos)); }
                if (q.equals("decir")) { va = a; de = p; que = q; p.dicho = true; }
                if (q.equals("hacer")) { va = a; de = p; que = q; }
                if (q.equals("fuera")) quitarAviso(m, p);
                if (q.equals("tarde")) { avisa(m, p, "No alcancé a hacer tu rutina", Automaticas.noAlcance(a, p)); Registro.i(TAG, "automáticas: no alcancé (" + clase(a.cuando) + (p.yaNo ? ", ya no era así" : p.bloqueada ? ", siguió bloqueado" : ", muy tarde") + "), queda en la notificación"); }
                if (q.matches("fuera|fin|tarde|hacer")) { f.remove(p); if (a != null && a.una) { l.remove(a); guardar(m, l); } } else quedan |= !q.equals("bloqueada") || no != null;
            }
            guardarFila(m, f);
        }
        for (Runnable r : luego) r.run();
        String motivo = quedan && no != null ? no : ""; if (!motivo.isEmpty() && !motivo.equals(esperaPor)) Registro.i(TAG, "automáticas: ahora no (" + motivo + "), espero"); esperaPor = motivo;
        // En una llamada o con un banco se mira más despacio; con solo cosas que esperan el desbloqueo, una vez por minuto, por si se pasa su rato
        ui.postDelayed(mira, va != null && que.equals("hacer") ? 8000 : !quedan ? 60000 : no != null && !no.startsWith("Nexa") ? 10000 : 3000);
        if (va == null) return;
        long tarde = ahora - de.t; String paso = Automaticas.paso(va.cuando, tarde);
        Registro.i(TAG, "automáticas: toca (" + clase(va.cuando) + ", " + (que.equals("decir") ? 0 : Rutinas.leer(Automaticas.sinDecir(va.pasos)).size()) + " cosas" + (que.equals("decir") ? ", un recordatorio" : "") + (va.pide ? ", pregunto antes de enviar" : "") + (tarde >= Automaticas.TARDE ? ", tarde" : "") + ")");
        if (que.equals("decir")) {
            String t = paso + ". " + Automaticas.recuerda(va.pasos);
            // En silencio no la dice: su aviso queda, y otro recordatorio no se lo tapa
            if (m.callado()) avisa(m, de, "Me pediste que te lo recordara", t); else { quitarAviso(m, de); m.avisarSola(t); }
        } else if (va.pide) pidePermiso(va);
        else { String p = listos(va); m.programadaSuena(Automaticas.queHace(p), p, ahora, false, paso, Automaticas.frase(p, va.cuando)); }
    }
    private static String clase(String cuando) { return cuando.replaceAll("^(llega|sale):.*", "$1").replaceAll("^hora:.*", "hora"); }
    /** Lo que hace, listo para hacerse ya: con la pantalla bloqueada la música sigue donde iba, sin abrir la app. */
    private String listos(Automaticas.A a) {
        String p = Automaticas.sinDecir(a.pasos); if (a.cuando.equals("dormir")) p = conNoche(p);
        return m.puedeAhora("[{\"tipo\":\"musica\"}]") ? p : p.replaceAll("\\{\"tipo\":\"musica\",\"mias\":\"si\"\\}", "{\"tipo\":\"media\",\"tecla\":\"play\"}");
    }
    /** Con el teléfono bloqueado, lo que abre una pantalla o pregunta a quién escribirle espera a que lo desbloquee. */
    private boolean puede(Automaticas.A a) { return a.pide ? seVe() : m.puedeAhora(listos(a)); }

    /** Su aviso, uno por rutina y sin sonar: puede haber una llamada o una emergencia. */
    private static void avisa(Context c, Automaticas.P p, String titulo, String texto) {
        try {
            android.app.NotificationManager nm = (android.app.NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE);
            if (Build.VERSION.SDK_INT >= 26 && nm.getNotificationChannel(CANAL) == null) nm.createNotificationChannel(new android.app.NotificationChannel(CANAL, "Rutinas que esperaron", android.app.NotificationManager.IMPORTANCE_LOW));
            android.app.Notification.Builder b = Build.VERSION.SDK_INT >= 26 ? new android.app.Notification.Builder(c, CANAL) : new android.app.Notification.Builder(c);
            nm.notify("rutina:" + p.id, 7457, b.setSmallIcon(R.drawable.ic_aviso).setColor(0xFFF2A65A).setContentTitle(titulo).setContentText(texto).setStyle(new android.app.Notification.BigTextStyle().bigText(texto)).setAutoCancel(true)
                .setContentIntent(PendingIntent.getActivity(c, 7457, new Intent(c, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP), PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE)).build());
        } catch (Exception e) { Registro.w(TAG, "automáticas: no se pudo dejar el aviso", e); }
    }
    private static void quitarAviso(Context c, Automaticas.P p) { try { ((android.app.NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE)).cancel("rutina:" + p.id, 7457); } catch (Exception ignorada) { /* no estaba */ } }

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
        String carro = carroAlDesbloquear; carroAlDesbloquear = null;
        if (carro != null && !porConocer.isEmpty() && SystemClock.uptimeMillis() < carroHasta) ui.postDelayed(() -> esElCarro(carro), 1500);
        ui.postDelayed(mira, 1500);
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
    /** Sonó la alarma: tocan todas las de esa hora. Si Nexa no estaba encendida quedan en la fila, y lo que recuerda, además, en un aviso. */
    static void alSonar(Context c, long cuando) {
        ManosNexa v = ManosNexa.viva;
        List<Automaticas.A> tocan = new ArrayList<>();
        for (Automaticas.A x : leer(c)) if (viva(x) && Math.abs(Automaticas.proxima(x.cuando, cuando - 1000, java.util.TimeZone.getDefault()) - cuando) < 1000) tocan.add(x);
        if (v != null && v.solas != null) v.solas.hacer(tocan, cuando);
        else {
            aLaFila(c, Automaticas.aparta(tocan, true), cuando, false); aLaFila(c, Automaticas.aparta(tocan, false), cuando, BuildConfig.PUBLICA);
            synchronized (candado) { List<Automaticas.P> f = fila(c); for (Automaticas.A x : tocan) { Automaticas.P p = en(f, x.id); if (p != null && Automaticas.conDecir(x) && !(p.plan && prefs(c).getBoolean("vencido", false))) { p.avisada = true; avisa(c, p, "Me pediste que te lo recordara", Automaticas.paso(x.cuando, Automaticas.TARDE) + ". " + Automaticas.recuerda(x.pasos)); } } guardarFila(c, f); }
            if (!tocan.isEmpty()) Registro.i(TAG, "automáticas: llegó la hora sin las manos de Nexa, queda en la fila");
        }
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
