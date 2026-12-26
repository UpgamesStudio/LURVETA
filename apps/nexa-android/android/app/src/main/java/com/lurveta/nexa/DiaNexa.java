package com.lurveta.nexa;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.database.ContentObserver;
import android.database.Cursor;
import android.net.Uri;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.provider.CalendarContract;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.ArrayList;
import java.util.Calendar;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.util.TimeZone;

/**
 * 0.7, láminas 15-1 y 15-2: el día armado, en el celular. Lee el calendario y los recordatorios, propone dónde caben los pendientes y
 * espera el «sí»; lo aceptado queda como recordatorio. Si algo del calendario se corre y choca, avisa una vez y pregunta. Nunca toca el
 * calendario ni le escribe a nadie. Nada de esto sale del celular. Las cuentas y lo que se entiende, en Dia.java.
 */
final class DiaNexa {
    private DiaNexa() {}
    private static final String TAG = "ManosNexa", CANAL = "dia", TIPO = "dia";
    private static final int AVISO = 7480;

    // ── Lo guardado ──────────────────────────────────────────────────────────────
    private static SharedPreferences p(Context c) { return c.getApplicationContext().getSharedPreferences("nexa_dia", Context.MODE_PRIVATE); }
    private static TimeZone tz() { return TimeZone.getDefault(); }
    private static JSONArray arreglo(List<Dia.C> l) { JSONArray a = new JSONArray(); try { for (Dia.C c : l) a.put(new JSONObject().put("id", c.id).put("que", c.que).put("de", c.de).put("ini", c.ini).put("fin", c.fin).put("dura", c.dura).put("fija", c.fija)); } catch (Exception e) { Registro.w(TAG, "dia: no se pudo guardar", e); } return a; }
    private static List<Dia.C> lista(JSONArray a) { List<Dia.C> l = new ArrayList<>(); for (int i = 0; a != null && i < a.length(); i++) { JSONObject x = a.optJSONObject(i); if (x == null) continue; Dia.C c = new Dia.C(); c.id = x.optString("id"); c.que = x.optString("que"); c.de = x.optString("de", "pend"); c.ini = x.optLong("ini", -1); c.fin = x.optLong("fin", -1); c.dura = x.optInt("dura", 60); c.fija = x.optBoolean("fija"); l.add(c); } return l; }
    static List<Dia.C> pendientes(Context c) { try { return lista(new JSONArray(p(c).getString("pendientes", "[]"))); } catch (Exception e) { return new ArrayList<>(); } }
    private static void pendientes(Context c, List<Dia.C> l) { while (l.size() > 30) l.remove(0); for (Dia.C x : l) { x.ini = x.fin = -1; x.de = "pend"; x.propuesta = false; } p(c).edit().putString("pendientes", arreglo(l).toString()).apply(); }
    private static void sumaPendientes(Context c, List<Dia.C> mas) { List<Dia.C> l = pendientes(c); for (Dia.C x : mas) { boolean ya = false; for (Dia.C y : l) ya |= Parecido.llano(y.que).equals(Parecido.llano(x.que)); if (!ya) l.add(x); } pendientes(c, l); }
    private static void sinPendientes(Context c, List<Dia.C> fuera) { List<Dia.C> l = pendientes(c); for (Dia.C x : fuera) l.removeIf(y -> Parecido.llano(y.que).equals(Parecido.llano(x.que))); pendientes(c, l); }
    /** Lo que aceptó para hoy: sus cosas (con el recordatorio de cada una), cómo estaba el calendario y los choques ya avisados. */
    private static JSONObject plan(Context c) { try { String t = p(c).getString("plan", ""); if (t.isEmpty()) return null; JSONObject x = new JSONObject(t); return x.optLong("dia0") >= Dia.dia0(System.currentTimeMillis(), tz()) ? x : null; } catch (Exception e) { return null; } }
    static void borrar(Context c) { p(c).edit().clear().apply(); propuesta = null; }

    // ── Lo que hay ese día ──────────────────────────────────────────────────────
    private static List<Dia.C> calendario(Context c, long dia0, long desde) {
        List<Dia.C> l = new ArrayList<>(); if (!conCalendario(c)) return l; Set<Long> suyos = new HashSet<>(); for (Recordatorios.R r : RecordatoriosNexa.leer(c)) if (r.evento != 0) suyos.add(r.evento);
        Uri u = Uri.withAppendedPath(CalendarContract.Instances.CONTENT_URI, dia0 + "/" + (dia0 + 86400000L - 1));
        try (Cursor k = c.getContentResolver().query(u, new String[] { CalendarContract.Instances.EVENT_ID, CalendarContract.Instances.TITLE, CalendarContract.Instances.BEGIN, CalendarContract.Instances.END, CalendarContract.Instances.ALL_DAY, CalendarContract.Instances.SELF_ATTENDEE_STATUS, CalendarContract.Instances.STATUS }, CalendarContract.Calendars.VISIBLE + "=1", null, CalendarContract.Instances.BEGIN + " ASC")) {
            while (k != null && k.moveToNext() && l.size() < 30) {
                String t = k.getString(1); long a = k.getLong(2), b = k.getLong(3); if (k.getInt(4) == 1 || suyos.contains(k.getLong(0)) || t == null || t.trim().isEmpty() || b <= desde || a < dia0 || k.getInt(5) == CalendarContract.Attendees.ATTENDEE_STATUS_DECLINED || !k.isNull(6) && k.getInt(6) == CalendarContract.Events.STATUS_CANCELED) continue;
                l.add(new Dia.C("e" + k.getLong(0), Dia.mayus(t.replaceAll("\\s+", " ")), "cal", a, Math.max(b, a + 15 * 60000L)));
            }
        } catch (Exception e) { Registro.w(TAG, "dia: sin calendario"); }
        return l;
    }
    private static boolean conCalendario(Context c) { return c.checkSelfPermission(android.Manifest.permission.READ_CALENDAR) == PackageManager.PERMISSION_GRANTED; }
    private static List<Dia.C> recordatorios(Context c, long dia0, long desde) {
        List<Dia.C> l = new ArrayList<>(); for (Recordatorios.R r : RecordatoriosNexa.leer(c)) {
            if (r.texto.trim().isEmpty() || !r.pasos.isEmpty() || r.repite.startsWith("min:")) continue; long t = r.sigue > 0 && r.repite.isEmpty() ? r.sigue : r.cuando; if (!r.repite.isEmpty() && t < dia0) t = Repite.proxima(r.repite, r.cuando, Math.max(dia0 - 1, r.cuando), tz());
            if (t < dia0 || t >= dia0 + 86400000L || t + 30 * 60000L <= desde) continue; Dia.C k = new Dia.C(r.id, Dia.mayus(r.texto), "rec", t, t + (r.cita ? 60 : 30) * 60000L); k.fija = !r.repite.isEmpty(); l.add(k);
        }
        return l;
    }
    private static List<Dia.C> fijas(Context c, long dia0, long desde) { List<Dia.C> l = calendario(c, dia0, desde); l.addAll(recordatorios(c, dia0, desde)); l.sort((a, b) -> Long.compare(a.ini, b.ini)); return l; }

    // ── Lo que se pide ──────────────────────────────────────────────────────────
    /** Lo que está propuesto y espera el «sí». */
    private static final class P { List<Dia.C> l, fuera = new ArrayList<>(); long dia0; boolean manana; }
    private static volatile P propuesta; private static volatile Dia.Choque choque;

    private static ManosNexa.Hecho si(String t) { return new ManosNexa.Hecho(TIPO, true, t).reservado(); }
    private static ManosNexa.Hecho no(String t) { return new ManosNexa.Hecho(TIPO, false, t); }

    static ManosNexa.Hecho hacer(ManosNexa m, JSONObject a) {
        String que = a.optString("que"); long ahora = System.currentTimeMillis();
        switch (que) {
            case "anotar": {
                List<Dia.C> n = Dia.partes(a.optString("pend"), ahora, tz()), sin = new ArrayList<>(), con = new ArrayList<>(); if (n.isEmpty()) return no("¿Qué te dejo de pendiente?"); for (Dia.C c : n) (c.ini > 0 ? con : sin).add(c);
                for (Dia.C c : con) RecordatoriosNexa.agregar(m, Dia.baja(c.que), c.ini, false, 0); if (!sin.isEmpty()) sumaPendientes(m, sin); Registro.i(TAG, "dia: pendientes, van " + pendientes(m).size());
                return si("Listo. " + (con.isEmpty() ? "" : "Te recuerdo " + nombres(con) + " a su hora. ") + (sin.isEmpty() ? "" : Dia.mayus(nombres(sin)) + (sin.size() == 1 ? " queda de pendiente." : " quedan de pendientes.") + " Di «organízame el día» y te busco hueco."));
            }
            case "tachar": { List<Dia.C> l = pendientes(m); Dia.C c = Dia.cual(l, a.optString("de")); if (c == null) return si(l.isEmpty() ? "No tienes pendientes sin hora." : "No encontré ese pendiente. Tienes " + nombres(l) + "."); sinPendientes(m, java.util.Collections.singletonList(c)); return si("Listo, quité " + Dia.baja(c.que) + " de tus pendientes."); }
            case "quitar": {
                JSONObject x = plan(m); if (x == null) return si("No tienes un día armado."); List<Dia.C> l = lista(x.optJSONArray("cosas")), vuelven = new ArrayList<>(); for (Dia.C c : l) if (c.de.equals("pend") && c.fin > ahora && RecordatoriosNexa.quitar(m, c.id) != null) vuelven.add(c);      // los recordatorios que ya eran suyos se quedan
                p(m).edit().remove("plan").apply(); if (!vuelven.isEmpty()) sumaPendientes(m, vuelven); Registro.i(TAG, "dia: quitado"); return si("Listo, quité lo que te había puesto" + (vuelven.isEmpty() ? "." : ". " + Dia.mayus(nombres(vuelven)) + (vuelven.size() == 1 ? " vuelve" : " vuelven") + " a tus pendientes."));
            }
            case "sacar": return sacar(m, a.optString("de"));
            case "ver": {
                JSONObject x = plan(m); if (x == null) return armar(m, a); P q = new P(); q.dia0 = x.optLong("dia0"); q.manana = q.dia0 > ahora; q.l = fijas(m, q.dia0, ahora); propuesta = null; m.proxima = pagina(m, q, false); return si(q.l.isEmpty() ? "Por hoy ya no te queda nada." : Dia.dicho(q.l, q.fuera, q.manana, tz()).replaceFirst(" y el resto está libre\\.", "."));
            }
            case "armar": return armar(m, a);
            case "cambiar": { P q = propuesta; if (q == null) return no("Ya no tengo ese plan. Di «organízame el día» y lo armo otra vez."); m.esperarDe(TIPO, "cambio", ""); return si("¿Qué cambio? Dime, por ejemplo, «" + ejemplo(q) + "»."); }
            case "mostrar": { P q = propuesta; if (q == null) return no("Ya no tengo ese plan."); m.esperarDe(TIPO, "si", ""); m.proxima = pagina(m, q, true); String antes = a.optString("antes"); return si((antes.isEmpty() ? "" : antes + " ") + "¿Lo dejo así?"); }
            case "aceptar": return aceptar(m);
            case "mover": return a.has("cuales") ? moverVarias(m, a.optString("cuales")) : mover(m, a.optLong("cuando"));
            default: return no("No pude hacer eso ahora.");
        }
    }
    /** Una frase que el teléfono no entendió y pide quitar algo que sí está en el día aceptado («quita lavar el carro»). null: no es de esto. */
    static ManosNexa.Hecho sacarSiEsta(ManosNexa m, String frase) {
        JSONObject x = plan(m); String q = x == null ? null : Dia.saca(frase, false);
        if (q == null) return null;
        Dia.C c = Dia.cual(lista(x.optJSONArray("cosas")), q); return c == null || !c.de.equals("pend") || !Dia.toda(c, q) ? null : sacar(m, q);
    }
    /** Saca una sola cosa del día: lo que ella puso se va con su recordatorio; lo que ya era de la persona, o de su calendario, no se toca. */
    private static ManosNexa.Hecho sacar(ManosNexa m, String que) {
        long ahora = System.currentTimeMillis(); JSONObject x = plan(m); List<Dia.C> l = x == null ? new ArrayList<>() : lista(x.optJSONArray("cosas")); Dia.C c = Dia.cual(l, que);
        if (c == null) c = Dia.cual(fijas(m, x == null ? Dia.dia0(ahora, tz()) : x.optLong("dia0"), ahora), que);
        if (c == null) { List<Dia.C> sin = pendientes(m); c = Dia.cual(sin, que); if (c == null) return si("No veo eso en tu día."); sinPendientes(m, java.util.Collections.singletonList(c)); return si("Listo, quité " + Dia.baja(c.que) + " de tus pendientes."); }
        if (c.de.equals("cal")) return si("Eso está en tu calendario y puede ser con otra persona, así que no lo quito yo.");
        if (!c.de.equals("pend")) return si("Ese ya es un recordatorio tuyo. Si quieres, di «borra el recordatorio de " + Dia.baja(c.que) + "».");
        boolean estaba = RecordatoriosNexa.quitar(m, c.id) != null; l.remove(c); sinPendientes(m, java.util.Collections.singletonList(c));
        try { p(m).edit().putString("plan", x.put("cosas", arreglo(l)).toString()).apply(); } catch (Exception e) { Registro.w(TAG, "dia: no se pudo guardar", e); }
        Registro.i(TAG, "dia: sacada una, quedan " + l.size()); return si("Listo, quité " + Dia.baja(c.que) + " de tu día" + (estaba ? " y su recordatorio." : "."));
    }
    /** Para «mis pendientes»: los que no tienen hora. */
    static String sinHora(Context c) { List<Dia.C> l = pendientes(c); return l.isEmpty() ? "" : " Sin hora " + (l.size() == 1 ? "tienes " : "tienes " + Dia.cuantas(l.size()) + ": ") + nombres(l) + "."; }
    private static String nombres(List<Dia.C> l) { StringBuilder b = new StringBuilder(); for (int i = 0; i < l.size(); i++) b.append(i == 0 ? "" : i == l.size() - 1 ? " y " : ", ").append(Dia.baja(l.get(i).que)); return b.toString(); }
    private static String ejemplo(P q) { for (Dia.C c : q.l) if (c.propuesta || c.de.equals("pend")) return Dia.cosa(c.que) + " más tarde"; return "agrega lavar la ropa"; }

    private static ManosNexa.Hecho armar(ManosNexa m, JSONObject a) {
        String falta = LuegoNexa.sinPlan(m, "dia_armado", "Armarte el día viene con Avanzado. Decirte qué tienes hoy es gratis: di «¿qué tengo hoy?».", "No pude mirar tu plan ahora. Inténtalo en un momento.");
        if (falta != null) { if (falta.contains("Avanzado")) m.proxima = PanelNexa.Tarjeta.hoja("Eso viene con Avanzado", "", "", "", "Armarte el día viene con Avanzado. Decirte qué tienes hoy es gratis.", "Lo digo una vez y no insisto.", new String[] { "Ver Avanzado", "Ahora no" }, new String[] { "ver avanzado", "no" }, 54); return si(falta); }
        long ahora = System.currentTimeMillis(), hoy = Dia.dia0(ahora, tz()); P q = new P(); q.manana = "manana".equals(a.optString("dia")); q.dia0 = q.manana ? Dia.dia0(hoy + 36 * 3600000L, tz()) : hoy;
        if (!q.manana && Dia.minutos(ahora, tz()) >= 19 * 60 + 20 && a.optString("dia").isEmpty()) { q.manana = true; q.dia0 = Dia.dia0(hoy + 36 * 3600000L, tz()); }
        List<Dia.C> fijas = fijas(m, q.dia0, ahora), pend = Dia.partes(a.optString("pend"), q.manana ? q.dia0 : ahora, tz()), nuevos = new ArrayList<>(pend); for (Dia.C x : pendientes(m)) { boolean ya = false; for (Dia.C y : pend) ya |= Parecido.llano(y.que).equals(Parecido.llano(x.que)) || Dia.cual(java.util.Collections.singletonList(x), y.que) != null; if (!ya) pend.add(x); }
        pend.removeIf(x -> { for (Dia.C f : fijas) if (Parecido.llano(f.que).equals(Parecido.llano(x.que))) return true; return false; });
        if (pend.size() > Dia.MAX) pend = pend.subList(0, Dia.MAX); q.l = Dia.armar(fijas, pend, ahora, q.dia0, tz(), q.fuera); propuesta = q; choque = null; if (!q.fuera.isEmpty() && !nuevos.isEmpty()) { List<Dia.C> g = new ArrayList<>(nuevos); g.retainAll(q.fuera); if (!g.isEmpty()) sumaPendientes(m, g); }
        Registro.i(TAG, "dia: armado, " + fijas.size() + " con hora, " + (q.l.size() - fijas.size()) + " en su hueco, " + q.fuera.size() + " por fuera" + (conCalendario(m) ? "" : ", sin ver el calendario")); String cal = conCalendario(m) ? "" : " No puedo ver tu calendario, así que cuento solo lo que me has dicho.";
        if (pend.isEmpty()) { m.esperarDe(TIPO, "que", q.manana ? "manana" : "hoy"); m.proxima = pagina(m, q, false); return si(Dia.dicho(q.l, q.fuera, q.manana, tz()) + cal + " ¿Qué más tienes que hacer?"); }
        m.esperarDe(TIPO, "si", ""); m.proxima = pagina(m, q, true); return si(Dia.dicho(q.l, q.fuera, q.manana, tz()) + cal + " ¿Lo dejo así?");
    }

    private static ManosNexa.Hecho aceptar(ManosNexa m) {
        P q = propuesta; propuesta = null; if (q == null) return no("Ya no tengo ese plan. Di «organízame el día» y lo armo otra vez."); long ahora = System.currentTimeMillis(); List<Dia.C> nuevas = new ArrayList<>(), suyas = new ArrayList<>(), tarde = new ArrayList<>(); int movidos = 0;
        for (Dia.C c : q.l) if (c.de.equals("pend")) { if (c.ini <= ahora) { tarde.add(c); continue; } c.id = RecordatoriosNexa.agregar(m, Dia.baja(c.que), c.ini, false, 0).id; nuevas.add(c); suyas.add(c); } else if (c.de.equals("rec") && c.cambiada) { int min = Dia.minutos(c.ini, tz()); if (RecordatoriosNexa.cambiar(m, c.id, min / 60, min % 60, -1)) { movidos++; suyas.add(c); } }
        sinPendientes(m, nuevas); if (!tarde.isEmpty()) sumaPendientes(m, tarde);
        try { JSONObject x = plan(m); List<Dia.C> cosas = suyas; if (x != null && x.optLong("dia0") == q.dia0) { cosas = new ArrayList<>(suyas); for (Dia.C c : lista(x.optJSONArray("cosas"))) { boolean ya = false; for (Dia.C y : suyas) ya |= y.id.equals(c.id); if (!ya) cosas.add(c); } }
            JSONArray cs = arreglo(cosas); p(m).edit().putString("plan", new JSONObject().put("dia0", q.dia0).put("cosas", cs).put("antes", arreglo(calendario(m, q.dia0, 0))).put("dichos", new JSONArray()).toString()).apply(); }
        catch (Exception e) { Registro.w(TAG, "dia: no se pudo guardar", e); }
        Registro.i(TAG, "dia: aceptado, " + nuevas.size() + " recordatorios nuevos y " + movidos + " movidos"); vigilar(m); if (nuevas.isEmpty() && movidos == 0) return si("Listo, tu día queda así.");
        if (nuevas.size() + movidos == 1) { Dia.C c = suyas.get(0); return si("Listo. " + (q.manana ? "Mañana te" : "Te") + " recuerdo " + Dia.baja(c.que) + " a " + Dia.hora(c.ini, tz()) + "."); } return si("Listo, te recuerdo cada cosa a su hora" + (q.manana ? " mañana." : "."));
    }

    // ── Si algo se corre ────────────────────────────────────────────────────────
    private static ContentObserver ojo; private static final Handler mano = new Handler(Looper.getMainLooper());
    private static final Runnable mirada = () -> { ManosNexa m = ManosNexa.viva; if (m != null) new Thread(() -> { try { mirar(m, true); } catch (Exception e) { Registro.w(TAG, "dia: no se pudo mirar", e); } }).start(); };
    /** Mientras haya un día armado, mira el calendario cuando cambia. Sin plan no mira nada. */
    static void vigilar(final Context c) {
        Context a = c.getApplicationContext(); boolean hace = plan(a) != null && conCalendario(a);
        try { if (hace && ojo == null) { ojo = new ContentObserver(mano) { @Override public void onChange(boolean propio) { mano.removeCallbacks(mirada); mano.postDelayed(mirada, 2500); } }; a.getContentResolver().registerContentObserver(CalendarContract.CONTENT_URI, true, ojo); Registro.i(TAG, "dia: miro si algo se corre"); mano.postDelayed(mirada, 2500); }
            else if (!hace && ojo != null) { a.getContentResolver().unregisterContentObserver(ojo); ojo = null; } } catch (Exception e) { ojo = null; Registro.w(TAG, "dia: no se pudo vigilar"); }
    }
    static void alVolver(ManosNexa m) { vigilar(m); if (ojo != null) { mano.removeCallbacks(mirada); mano.postDelayed(mirada, 4000); } }
    private static synchronized void mirar(ManosNexa m, boolean voz) throws Exception {
        JSONObject x = plan(m); long ahora = System.currentTimeMillis(); if (x == null) { mano.post(() -> vigilar(m)); return; } long dia0 = x.optLong("dia0"); if (dia0 > ahora && dia0 != Dia.dia0(ahora + 24 * 3600000L, tz())) return;
        List<Dia.C> recs = recordatorios(m, dia0, ahora), suyas = new ArrayList<>(), cal = calendario(m, dia0, ahora); for (Dia.C c : lista(x.optJSONArray("cosas"))) for (Dia.C r : recs) if (r.id.equals(c.id)) { c.ini = r.ini; c.fin = r.ini + c.dura * 60000L; suyas.add(c); }      // si la movió o la borró ella misma, vale lo suyo
        JSONArray d = x.optJSONArray("dichos"); List<String> dichos = new ArrayList<>(); for (int i = 0; d != null && i < d.length(); i++) dichos.add(d.optString(i));
        Dia.Choque k = Dia.choque(suyas, cal, lista(x.optJSONArray("antes")), dichos, recs, ahora, tz()); if (k == null) return; Registro.i(TAG, "dia: algo se corrió y choca con lo suyo");
        if (m.cerrado()) { notificar(m, k); return; }      // se pregunta al desbloquear
        x.put("dichos", (d == null ? new JSONArray() : d).put(Dia.clave(k.suya, k.evento))); for (Dia.Choque o : k.mas) x.getJSONArray("dichos").put(Dia.clave(o.suya, o.evento)); p(m).edit().putString("plan", x.toString()).apply(); notificar(m, k); if (m.callado()) return;
        final boolean pide = Dia.pregunta(k, tz()).endsWith("?"); m.preguntarCuandoPueda(Dia.cabeza(k) + ". " + Dia.pregunta(k, tz()), hojaChoque(k), () -> { quitarAviso(m); if (!pide) return; choque = k; propuesta = null; m.esperarDe(TIPO, "mover", ""); });
    }
    /** La lámina 15-2. Si chocaron varias, una fila por cada una. */
    private static PanelNexa.Tarjeta hojaChoque(Dia.Choque k) {
        List<Dia.Choque> l = k.todas(); boolean pide = Dia.pregunta(k, tz()).endsWith("?"), varias = l.size() > 1, pasa = false; for (Dia.Choque o : l) pasa |= o.cabe >= 0;
        PanelNexa.Tarjeta t = PanelNexa.Tarjeta.hoja(Dia.cabeza(k), "", Dia.pregunta(k, tz()), "", "", Dia.nota(k), !pide ? new String[] { "Listo" } : new String[] { !pasa ? "Sí, de pendiente" : varias ? "Sí, pásalas" : "Sí, pásala", varias ? "Déjalas igual" : "Déjala igual" }, !pide ? new String[] { "listo" } : new String[] { "sí", varias ? "déjalas igual" : "déjala igual" }, 50);
        for (Dia.Choque o : l) { String ya = Dia.relojEntero(o.suya.ini, tz()); if (o.cabe < 0) t.fila(o.suya.que, ya, ""); else t.fila(o.suya.que, Dia.relojEntero(o.cabe, tz()), Dia.reloj(o.suya.ini, tz())); } return t;
    }
    /** Varias a la vez: lo que eligió Dia.elige. Lo que no nombró sigue a su hora, y se le dice. */
    private static ManosNexa.Hecho moverVarias(ManosNexa m, String cuales) {
        Dia.Choque k = choque; choque = null; if (k == null) return no("Ya no sé cuáles mover. Dime, por ejemplo, «cambia el recordatorio de la portada a las 4»."); quitarAviso(m); List<Dia.Choque> l = k.todas();
        if (cuales.equals("?")) { choque = k; m.esperarDe(TIPO, "mover", ""); List<Dia.C> cs = new ArrayList<>(); for (Dia.Choque o : l) cs.add(o.suya); StringBuilder b = new StringBuilder(); for (int i = 0; i < cs.size(); i++) b.append(i == 0 ? "" : i == cs.size() - 1 ? " o " : ", ").append(Dia.cosa(cs.get(i).que)); return si("¿Cuál paso a esa hora, " + b + "?"); }
        if (cuales.startsWith("-")) { Dia.Choque q = l.remove(Integer.parseInt(cuales.substring(1))), n = l.get(0); n.mas.clear(); n.mas.addAll(l.subList(1, l.size())); choque = n; m.esperarDe(TIPO, "mover", ""); String p = Dia.pregunta(n, tz()); return si("Listo, " + Dia.baja(q.suya.que) + " sigue a " + Dia.hora(q.suya.ini, tz()) + ". " + p.substring(Math.max(0, p.indexOf('¿')))); }
        StringBuilder b = new StringBuilder(); boolean bien = true; List<Dia.C> quedan = new ArrayList<>(); for (Dia.Choque o : l) quedan.add(o.suya);
        for (String x : cuales.split(";")) { String[] y = x.split("@"); Dia.Choque o = l.get(Integer.parseInt(y[0])); quedan.remove(o.suya); choque = o; ManosNexa.Hecho h = mover(m, Long.parseLong(y[1])); bien &= h.ok; b.append(b.length() == 0 ? "" : " ").append(b.length() == 0 ? h.texto : Dia.mayus(h.texto.replaceFirst("^Listo, ", ""))); }
        for (Dia.C c : quedan) b.append(" ").append(Dia.mayus(c.que)).append(" sigue a ").append(Dia.hora(c.ini, tz())).append("."); return bien ? si(b.toString()) : no(b.toString());
    }
    private static ManosNexa.Hecho mover(ManosNexa m, long cuando) {
        Dia.Choque k = choque; choque = null; if (k == null) return no("Ya no sé cuál mover. Dime, por ejemplo, «cambia el recordatorio de la portada a las 4»."); quitarAviso(m);
        if (cuando <= 0 && k.cabe < 0) { if (!k.suya.de.equals("pend")) return si("Ese recordatorio ya era tuyo, así que lo dejo a su hora. Si quieres, dime a qué hora lo paso."); RecordatoriosNexa.quitar(m, k.suya.id); List<Dia.C> l = new ArrayList<>(); l.add(k.suya); sumaPendientes(m, l); return si("Listo, " + Dia.cosa(k.suya.que) + " queda de pendiente."); }
        if (cuando > 0 && Dia.dia0(cuando, tz()) != Dia.dia0(k.suya.ini, tz())) {      // «mañana a las 4»: cambia también el día
            Recordatorios.R r = RecordatoriosNexa.quitar(m, k.suya.id); if (r == null) return no("Ese recordatorio ya no está."); RecordatoriosNexa.agregar(m, r.texto, cuando, r.cita, 0);
            Registro.i(TAG, "dia: movido a otro día"); return si("Listo, " + Dia.cosa(k.suya.que) + " queda para " + Luego.dicho(cuando, System.currentTimeMillis(), tz()) + ".");
        }
        long h = cuando > 0 ? cuando : k.cabe; int min = Dia.minutos(h, tz()); if (h < System.currentTimeMillis() || !RecordatoriosNexa.cambiar(m, k.suya.id, min / 60, min % 60, -1)) return no("No pude pasarlo: esa hora ya pasó. Dime otra.");
        Registro.i(TAG, "dia: movido"); return si("Listo, " + Dia.cosa(k.suya.que) + " queda a " + Dia.hora(h, tz()) + ".");
    }
    private static void notificar(Context c, Dia.Choque k) {
        try { NotificationManager nm = (NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE); if (Build.VERSION.SDK_INT >= 26 && nm.getNotificationChannel(CANAL) == null) nm.createNotificationChannel(new NotificationChannel(CANAL, "Tu día", NotificationManager.IMPORTANCE_DEFAULT));
            PendingIntent abrir = PendingIntent.getActivity(c, 11, new Intent(c, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP), PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
            nm.notify(AVISO, nota(c, Dia.cabeza(k), Dia.pregunta(k, tz())).setContentIntent(abrir).setAutoCancel(true).setOnlyAlertOnce(true).setVisibility(Notification.VISIBILITY_PRIVATE).setPublicVersion(nota(c, "Nexa", "Desbloquea para verlo").build()).build()); }
        catch (Exception e) { Registro.w(TAG, "dia: no se pudo notificar", e); }
    }
    private static Notification.Builder nota(Context c, String titulo, String texto) { return (Build.VERSION.SDK_INT >= 26 ? new Notification.Builder(c, CANAL) : new Notification.Builder(c)).setSmallIcon(R.drawable.ic_aviso).setColor(0xFFF2A65A).setContentTitle(titulo).setContentText(texto).setStyle(new Notification.BigTextStyle().bigText(texto)); }
    private static void quitarAviso(Context c) { try { ((NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE)).cancel(AVISO); } catch (Exception e) { /* ya no estaba */ } }

    // ── Lo que contesta a lo que Nexa preguntó ──────────────────────────────────
    private static final String SI = "^(?:si|claro|dale|hazlo|hagale|listo|ok|okay|bueno|de una|perfecto|esta bien|asi|asi esta bien|dejalo asi|correcto|adelante|me gusta|guardalo)\\b.{0,24}$", NO = "^(?:no|nada|cancela|cancelar|olvidalo|dejalo|ya no|mejor no|asi no|nada mas|eso es todo|solo eso)(?: (?:gracias|asi|nada|quiero|mas|por ahora|pues))*$";
    /** null: era un pedido nuevo. */
    static String respuesta(ManosNexa m, JSONObject e, String t, String l) {
        String falta = e.optString("falta"); long ahora = System.currentTimeMillis();
        if (falta.equals("mover")) {
            Dia.Choque k = choque; if (k == null) return null;
            if (!k.mas.isEmpty()) { String x = Dia.elige(k, t, ahora, tz()); if (x == null) return null; if (x.isEmpty()) { choque = null; return decir("Listo, las dejo como están."); } return paso("que", "mover", "cuales", x); }
            if (l.matches("^(?:no\\b.{0,24}|deja(?:l[ao]|me)? (?:igual|asi|como esta|ahi|quiet[ao])\\b.{0,12}|igual)$")) { long h = Luego.hora(t.replaceFirst("(?i)^no,?\\s*(?:mejor\\s*)?", ""), "", ahora, tz()); if (h <= 0) { choque = null; return decir("Listo, la dejo como está."); } return paso("que", "mover", "cuando", String.valueOf(h)); }
            if (l.matches(SI + "|^(?:pasal[ao]|muevel[ao]|correl[ao])\\b.{0,20}$") && !l.matches(".*\\d.*")) return paso("que", "mover"); long h = Luego.hora(t, "", ahora, tz()); return h > 0 && Ordenes.entender(t) == null ? paso("que", "mover", "cuando", String.valueOf(h)) : null;
        }
        P q = propuesta; if (q == null) return null; boolean nada = l.matches(NO);
        if (falta.equals("que")) {
            if (nada || l.matches(SI)) { propuesta = null; return decir("Listo, tu día queda así."); } String x = Dia.entender(t); if (x != null) return x; String s = Dia.llano(t);
            if (s.matches("(?:(?:pues|tambien|y|ah|ay) )*(?:(?:tengo que|debo|me toca|me falta|hay que|necesito|falta) .{3,}|(?:ir|[a-z]{2,}(?:ar|er|ir))(?:me|te|se|le|les|lo|la|los|las)? .{2,}|lo de .{3,})") && (Ordenes.entender(t) == null || s.matches("(?:tengo que|debo|me toca|me falta|hay que|necesito|falta) .*"))) return paso("que", "armar", "dia", e.optString("texto"), "pend", t); return null;
        }
        if (falta.equals("si")) { if (l.matches(SI)) return paso("que", "aceptar"); if (nada) { propuesta = null; return decir("Listo, no moví nada."); } if (l.matches("^(?:cambiar algo|cambia algo|cambialo|cambiar|quiero cambiar(?:lo| algo)?|otra cosa)$")) return paso("que", "cambiar"); }
        else if (nada) return paso("que", "mostrar");
        P n = new P(); n.dia0 = q.dia0; n.manana = q.manana; n.fuera = new ArrayList<>(q.fuera); n.l = lista(arreglo(q.l)); for (int i = 0; i < n.l.size(); i++) { n.l.get(i).propuesta = q.l.get(i).propuesta; n.l.get(i).cambiada = q.l.get(i).cambiada; }
        List<String> antes = new ArrayList<>(); for (Dia.C c : n.l) antes.add(c.que + c.ini); List<Dia.C> todas = new ArrayList<>(n.l); String r = Dia.cambia(n.l, t, q.manana ? q.dia0 : ahora, q.dia0, tz()); if (r == null) return null;
        if (r.equals("*")) { todas.removeAll(n.l); sumaPendientes(m, todas); propuesta = n; return paso("que", "mostrar", "antes", "Listo, " + nombres(todas) + " queda de pendiente."); } if (!r.isEmpty()) return paso("que", "mostrar", "antes", r);
        propuesta = n; StringBuilder b = new StringBuilder(); for (Dia.C c : n.l) if (!antes.contains(c.que + c.ini)) b.append(b.length() == 0 ? "" : ", y ").append(Dia.baja(c.que)).append(", a ").append(Dia.hora(c.ini, tz())); return paso("que", "mostrar", "antes", b.length() == 0 ? "Listo, lo quité." : "Listo: " + b + ".");
    }
    private static String paso(String... x) { return "[" + Ordenes.paso(TIPO, x) + "]"; }
    private static String decir(String t) { return "[" + Ordenes.paso("decir", "texto", t) + "]"; }

    // ── La lámina 15-1 ──────────────────────────────────────────────────────────
    private static PanelNexa.Tarjeta pagina(final ManosNexa m, final P q, final boolean preguntar) {
        final List<Dia.C> l = new ArrayList<>(q.l); final boolean cal = conCalendario(m);
        return PanelNexa.Tarjeta.pagina("tu día", "", c -> {
            PaginaNexa g = new PaginaNexa(c, Tema.BG, 0).entera().abajo(700); g.cabCampana("Tu día"); String[] t = Dia.titulo(l, q.manana); g.T(24, 140, t[0], true, 28, Tema.CR, 'l').T(24, 170, t[1], true, 28, Tema.CR, 'l');
            // Cinco caben: primero lo propuesto, y lo demás en su orden
            List<Dia.C> v = new ArrayList<>(l); for (int i = v.size() - 1; i >= 0 && v.size() > 5; i--) if (!v.get(i).propuesta) v.remove(i); while (v.size() > 5) v.remove(v.size() - 1); int n = v.size(); float paso = n > 4 ? 70 : 78, fin = 206 + Math.max(0, n - 1) * paso + 64; boolean hay = false;
            if (n > 0) g.R(102.8f, 232, 2.4f, Math.max(0, fin + 2 - 232), 1.2f, Tema.CA2);
            for (int i = 0; i < n; i++) { Dia.C x = v.get(i); float y = 206 + i * paso; boolean p = x.propuesta; hay |= p; g.T(80, y + 31, Dia.reloj(x.ini, tz()), true, 18, p ? Tema.AM : Tema.CR, 'e'); if (p) g.C(104, y + 25, 7.6f, Tema.BG).aro(104, y + 25, 6.4f, 2.4f, 0, 0, Tema.AM, 0, 0); else g.C(104, y + 25, 7, Tema.CR);
                g.R(124, y, 242, 64, 22, Tema.CA); g.T(144, y + 28, g.corta(x.que, true, 18, 206), true, 18, Tema.CR, 'l', 206).T(144, y + 50, q.manana ? Dia.sub(x, tz()).replace("de hoy", "de mañana") : Dia.sub(x, tz()), false, 15, Tema.GR, 'l', 206); }
            float y = n == 0 ? 236 : fin + 48; if (n > 0) { g.C(32, y, 7, Tema.CR).T(48, y + 6, "Ya tiene hora", true, 16, Tema.GR, 'l', 128); if (hay) g.aro(188, y, 6.4f, 2.4f, 0, 0, Tema.AM, 0, 0).T(204, y + 6, "Lo propongo yo", true, 16, Tema.GR, 'l', 162); }
            String nota = l.size() > n ? "Y " + Dia.cuantas(l.size() - n) + " más. Di «léemelo» y te lo digo todo." : !cal ? "Sale de tus recordatorios y tus pendientes. Tu calendario no lo puedo ver." : preguntar ? "Sale de tu calendario, tus recordatorios y tus pendientes. No muevo nada hasta que digas «sí»." : "Dime qué más tienes que hacer y te busco hueco. No muevo nada hasta que digas «sí».";
            g.P(24, n == 0 ? 236 : fin + 102, nota, false, 16, Tema.GR, 342, 23, 'l'); if (preguntar) g.dos(744, "Sí, así", "Cambiar algo", 68, "sí", "cambiar algo"); else g.dos(744, "Listo", "Léemelo", 68, "listo", "léeme mi día"); return g;
        }).enApp();
    }

    /** Pruebas: cómo está lo guardado, sin decir qué es. */
    static String estado(Context c) { JSONObject x = plan(c); return "pendientes " + pendientes(c).size() + ", plan " + (x == null ? "no" : x.optJSONArray("cosas").length() + " cosas"); }
}
