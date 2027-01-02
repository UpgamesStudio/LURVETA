package com.lurveta.nexa;

import java.util.ArrayList;
import java.util.Calendar;
import java.util.List;
import java.util.TimeZone;

// Prueba de lo que se repite (Repite.java y Pagos.java): «cada 24», «todos los lunes», «ya lo pagué», «¿qué pagos tengo?».
// Dicho como habla la gente: al revés, a medias, coloquial y con errores del dictado. Sin Android, con el reloj fijo en el
// miércoles 23 de diciembre de 2026 a las 4:30 de la tarde, hora de Colombia.
public class RepitePrueba {
    static int bien = 0, mal = 0;
    static final TimeZone TZ = TimeZone.getTimeZone("America/Bogota");
    static long AHORA;

    static void ok(String que, boolean v, Object... dato) { if (v) bien++; else { mal++; System.out.println("  ✗ " + que + (dato.length > 0 ? "  → " + dato[0] : "")); } }
    static String campo(String j, String c) { java.util.regex.Matcher m = java.util.regex.Pattern.compile("\"" + c + "\":(?:\"([^\"]*)\"|([^,}]*))").matcher(j == null ? "" : j); return m.find() ? (m.group(1) != null ? m.group(1) : m.group(2)) : ""; }
    /** La frase guarda un recordatorio con esa repetición y ese texto. `hora`: "" si no la dijo. */
    static void rep(String frase, String repite, String texto, String hora) {
        String r = Ordenes.entender(frase);
        String h = campo(r, "hora"), v = campo(r, "repite") + " | " + campo(r, "texto") + " | " + (h.isEmpty() ? "" : h + ":" + campo(r, "minuto"));
        ok(frase, r != null && r.startsWith("[{\"tipo\":\"recordatorio\",") && v.equals(repite + " | " + texto + " | " + hora), r);
    }
    static void hecho(String frase, String texto) { String r = Ordenes.entender(frase); ok(frase, r != null && r.contains("\"recordatorio_hecho\"") && campo(r, "texto").equals(texto), r); }
    static void pagos(String frase, String rango) { String r = Ordenes.entender(frase); ok(frase, r != null && r.contains("\"agenda\"") && campo(r, "pagos").equals(rango), r); }
    static void no(String frase, String que) { String r = Ordenes.entender(frase); ok("no: " + frase, r == null || !r.contains(que), r); }
    static long t(int anio, int mes, int dia, int h, int m) { Calendar c = Calendar.getInstance(TZ); c.clear(); c.set(anio, mes - 1, dia, h, m, 0); return c.getTimeInMillis(); }
    static String f(long t) { if (t < 0) return "-1"; Calendar c = Calendar.getInstance(TZ); c.setTimeInMillis(t); return String.format("%04d-%02d-%02d %02d:%02d", c.get(Calendar.YEAR), c.get(Calendar.MONTH) + 1, c.get(Calendar.DAY_OF_MONTH), c.get(Calendar.HOUR_OF_DAY), c.get(Calendar.MINUTE)); }
    static void prox(String r, long base, long despues, String es) { String v = f(Repite.proxima(r, base, despues, TZ)); ok(r + " después de " + f(despues), v.equals(es), v); }
    static String fila(Pagos.Fila f) { return f.dia + "|" + f.texto + "|" + f.sub; }
    static Recordatorios.R r(String texto, String repite, long cuando, boolean pago) { Recordatorios.R x = new Recordatorios.R(); x.id = texto; x.texto = texto; x.repite = repite; x.cuando = cuando; x.pago = pago; return x; }

    // ── Un celular de mentira: el reloj corre, la alarma del próximo suena y se anota cuándo y qué (los mismos pasos de RecordatoriosNexa.alSonar) ──
    static final List<Recordatorios.R> L = new ArrayList<>();
    static List<String> suena(long desde, long hasta) {
        List<String> s = new ArrayList<>();
        for (long ahora = desde; ; ) {
            long p = Long.MAX_VALUE; for (Recordatorios.R r : L) p = Math.min(p, r.proximo());
            ahora = Math.max(p, ahora + 500); if (p == Long.MAX_VALUE || ahora >= hasta) return s;
            StringBuilder b = new StringBuilder();
            for (Recordatorios.R r : L) {
                if (r.proximo() > ahora + Repite.JUNTO) continue;
                if (!r.repite.isEmpty() && r.cuando <= ahora) Repite.alDia(r, ahora + Repite.JUNTO, TZ);
                b.append(b.length() > 0 ? " + " : "").append(r.texto).append(r.veces == 0 && r.sigue == 0 && ahora - r.cuando > 600000L ? " (el del " + f(r.cuando).substring(5, 10) + ")" : r.veces > 0 ? " otra vez" : "");
                Recordatorios.sono(r, ahora, TZ);
            }
            s.add(f(ahora).substring(5) + " " + b);
        }
    }
    static void van(String que, List<String> v, String... es) { ok(que, v.equals(java.util.Arrays.asList(es)), v); }
    static Recordatorios.R solo(String texto, String repite, long cuando, boolean pago) { L.clear(); Recordatorios.R x = r(texto, repite, cuando, pago); L.add(x); return x; }

    /** Cada uno suena a su hora: insistir en el que se pasó, o aplazarlo, no corre ni tapa el siguiente. */
    static void aSuHora() {
        TimeZone antes = TimeZone.getDefault(); TimeZone.setDefault(TZ);
        // El último día de cada mes, prendido y contestando, y sin contestar
        Recordatorios.R x = solo("la luz", "mes:31", t(2026, 12, 31, 9, 0), true); StringBuilder b = new StringBuilder();
        for (int i = 0; i < 6; i++) { b.append(suena(x.cuando - 1000, x.cuando + 1000)); Repite.cerrar(x, x.cuando + 60000, TZ); }
        ok("el último día de cada mes, uno por mes", b.toString().equals("[12-31 09:00 la luz][01-31 09:00 la luz][02-28 09:00 la luz][03-31 09:00 la luz][04-30 09:00 la luz][05-31 09:00 la luz]"), b);
        solo("la luz", "mes:31", t(2026, 12, 31, 9, 0), true);
        van("si nadie contesta insiste tres veces y el otro mes suena igual", suena(t(2026, 12, 31, 8, 0), t(2027, 2, 1, 0, 0)), "12-31 09:00 la luz", "12-31 09:05 la luz otra vez", "12-31 09:10 la luz otra vez", "01-31 09:00 la luz", "01-31 09:05 la luz otra vez", "01-31 09:10 la luz otra vez");
        // Apagado desde enero: enciende el 28 de febrero, segundos antes de la hora
        long enciende = t(2027, 2, 28, 8, 59) + 35000;
        x = solo("la luz", "mes:31", t(2027, 1, 31, 9, 0), true);
        van("apagado y enciende justo antes: dice el que se pasó y el de hoy suena a su hora", suena(enciende, t(2027, 2, 28, 12, 0)), "02-28 08:59 la luz (el del 01-31)", "02-28 09:00 la luz", "02-28 09:05 la luz otra vez", "02-28 09:10 la luz otra vez");
        ok("y marzo queda programado", f(x.proximo()).equals("2027-03-31 09:00"), f(x.proximo()));
        // Aplazar el que se pasó no corre el de hoy, y el de antes no vuelve a sonar aparte
        x = solo("la luz", "mes:31", t(2027, 1, 31, 9, 0), true); suena(enciende, enciende + 1000); Repite.posponer(x, 120, enciende + 10000);
        ok("aplazado dos horas, el de hoy sigue a las 9", f(x.proximo()).equals("2027-02-28 09:00"), f(x.proximo()));
        van("suena a las 9, no a las 11", suena(enciende + 10000, t(2027, 2, 28, 9, 1)), "02-28 09:00 la luz");
        ok("el de enero queda sin decir si se pagó", x.pendiente == t(2027, 1, 31, 9, 0), f(x.pendiente));
        Repite.cerrar(x, t(2027, 2, 28, 9, 2), TZ);
        van("contestado, no revive a las 11", suena(t(2027, 2, 28, 9, 2), t(2027, 3, 31, 8, 0)));
        // Contestar el que se pasó no se lleva el de hoy
        x = solo("la luz", "mes:31", t(2027, 1, 31, 9, 0), true); suena(enciende, enciende + 1000); Repite.cerrar(x, enciende + 8000, TZ);
        ok("pagado el de enero, el de hoy suena", x.hecho == t(2027, 1, 31, 9, 0) && f(x.proximo()).equals("2027-02-28 09:00"), f(x.proximo()));
        // Diario: aplazado casi un día, y la insistencia que se cruza con el siguiente
        x = solo("la pastilla", "dia", t(2026, 12, 23, 9, 0), false); suena(t(2026, 12, 23, 8, 0), t(2026, 12, 23, 9, 1)); Repite.posponer(x, 1440, t(2026, 12, 23, 9, 1));
        van("aplazado un día entero: mañana suena una vez a su hora", suena(t(2026, 12, 23, 9, 2), t(2026, 12, 24, 9, 4)), "12-24 09:00 la pastilla");
        x = solo("la pastilla", "dia", t(2026, 12, 23, 9, 0), false); suena(t(2026, 12, 23, 8, 0), t(2026, 12, 23, 9, 1)); Repite.posponer(x, 10, t(2026, 12, 23, 9, 1));
        van("aplazado diez minutos: suena a los diez", suena(t(2026, 12, 23, 9, 2), t(2026, 12, 23, 9, 12)), "12-23 09:11 la pastilla");
        for (String q : new String[] { "dia", "dias:7", "min:480", "semana:lunes,jueves", "mes:24", "meses:3:24", "anio:12-24", "mesdia:-1:jueves" }) { long c0 = t(2026, 12, 24, 9, 0); ok("la que sigue a una nunca es la misma: " + q, Repite.proxima(q, c0, c0, TZ) > c0, f(Repite.proxima(q, c0, c0, TZ))); }
        x = solo("la pastilla", "dia", t(2026, 12, 20, 9, 0), false);
        van("diario, apagado tres días: dice el último, no el primero, y mañana suena", suena(t(2026, 12, 23, 9, 30), t(2026, 12, 24, 9, 1)), "12-23 09:30 la pastilla (el del 12-23)", "12-23 09:35 la pastilla otra vez", "12-23 09:40 la pastilla otra vez", "12-24 09:00 la pastilla");
        x = solo("la pastilla", "dia", t(2026, 12, 24, 9, 0), false); Repite.cerrar(x, t(2026, 12, 24, 8, 30), TZ);
        ok("diario, hecho media hora antes: ya no suena hoy", f(x.proximo()).equals("2026-12-25 09:00"), f(x.proximo()));
        ok("diario, dicho por la noche: mañana sí suena", Repite.cerrar(x, t(2026, 12, 24, 22, 0), TZ).equals("ya") && f(x.proximo()).equals("2026-12-25 09:00"), f(x.proximo()));
        // Media hora: aplazar una hora no tapa las de en medio
        x = solo("agua", "min:30", t(2026, 12, 23, 9, 0), false); suena(t(2026, 12, 23, 8, 59), t(2026, 12, 23, 9, 1)); Repite.posponer(x, 60, t(2026, 12, 23, 9, 1));
        ok("cada media hora sigue a su media hora", f(x.proximo()).equals("2026-12-23 09:30"), f(x.proximo()));
        // Dejó de insistir y toca «en 10 min» en la notificación: se aplaza ese; si ya lo contestó, no revive
        x = solo("la luz", "mes:24", t(2026, 12, 24, 9, 0), true); suena(t(2026, 12, 24, 8, 0), t(2026, 12, 24, 9, 30)); Repite.posponer(x, 10, t(2026, 12, 24, 9, 40));
        van("tras dejar de insistir, «en 10 minutos» lo vuelve a decir", suena(t(2026, 12, 24, 9, 40), t(2026, 12, 24, 9, 52)), "12-24 09:50 la luz");
        Repite.cerrar(x, t(2026, 12, 24, 9, 53), TZ); ok("y al pagarlo pasa a enero", x.hecho == t(2026, 12, 24, 9, 0) && x.pendiente == 0 && f(x.proximo()).equals("2027-01-24 09:00"), f(x.proximo()));
        Repite.posponer(x, 10, t(2026, 12, 24, 9, 54)); ok("uno ya contestado no revive con «en 10 minutos»", f(x.proximo()).equals("2027-01-24 09:00"), f(x.proximo()));
        // Dos a la misma hora: suenan juntos, y contestar uno no calla el otro
        solo("la luz", "mes:31", t(2026, 12, 31, 9, 0), true); L.add(r("el arriendo", "mes:31", t(2026, 12, 31, 9, 0), true)); L.add(r("la reunión", "", t(2026, 12, 31, 9, 0), false));
        van("tres a la misma hora, de una sola vez", suena(t(2026, 12, 31, 8, 0), t(2026, 12, 31, 9, 4)), "12-31 09:00 la luz + el arriendo + la reunión");
        Repite.cerrar(L.get(0), t(2026, 12, 31, 9, 4), TZ); L.remove(2);
        van("pagada la luz y borrada la reunión, insiste solo en el arriendo", suena(t(2026, 12, 31, 9, 4), t(2027, 1, 1, 0, 0)), "12-31 09:05 el arriendo otra vez", "12-31 09:10 el arriendo otra vez");
        // Enciende con segundos de diferencia: el de hoy no suena dos veces
        x = solo("la luz", "mes:31", t(2027, 1, 31, 9, 0), true);
        van("a diez segundos de la hora, dice solo el de hoy", suena(t(2027, 2, 28, 8, 59) + 50000, t(2027, 2, 28, 9, 4)), "02-28 08:59 la luz");
        Repite.cerrar(x, t(2027, 2, 28, 8, 59) + 58000, TZ); ok("contestado antes de las 9 en punto, no vuelve a las 9", f(x.proximo()).equals("2027-03-31 09:00"), f(x.proximo()));
        // Uno que es una sola vez sigue igual: tres veces y no más
        solo("la reunión", "", t(2026, 12, 24, 9, 0), false);
        van("el de una sola vez, tres veces", suena(t(2026, 12, 24, 8, 0), t(2026, 12, 25, 0, 0)), "12-24 09:00 la reunión", "12-24 09:05 la reunión otra vez", "12-24 09:10 la reunión otra vez");
        L.clear(); TimeZone.setDefault(antes);
    }

    public static void main(String[] a) {
        AHORA = t(2026, 12, 23, 16, 30);
        Ordenes.relojDePrueba = AHORA; Ordenes.zonaDePrueba = TZ;

        // ── Cada mes ──
        rep("el 24 de todos los meses recuérdame pagar Railway", "mes:24", "pagar Railway", "");
        rep("recuerda me siempre este pago el 24 de todos los mese", "mes:24", "", "");
        rep("el 24 me toca lo de Railway, acuérdame siempre", "mes:24", "pagar Railway", "");
        rep("que no se me pase pagar eso cada mes", "mes:?", "", "");
        rep("el 5 me toca lo de la luz, acuérdame siempre", "mes:5", "pagar la luz", ""); rep("cada 10 el internet, me avisas", "mes:10", "pagar el internet", ""); rep("todos los 15 Netflix, no me dejes olvidar", "mes:15", "pagar Netflix", "");
        rep("el 24 me toca lo de la abuela, acuérdame siempre", "mes:24", "la abuela", "");
        rep("cada 24, Railway, avísame", "mes:24", "pagar Railway", "");
        rep("cada 24 Railway avísame", "mes:24", "pagar Railway", "");
        rep("Railway cada 24, me avisas", "mes:24", "pagar Railway", "");
        rep("avísame Railway todos los 24", "mes:24", "pagar Railway", "");
        rep("recuérdame el arriendo los 5 de cada mes", "mes:5", "pagar el arriendo", "");
        rep("los 5 de cada mes tengo que pagar el arriendo a las 8 de la mañana", "mes:5", "pagar el arriendo", "8:0");
        rep("todos los meses el 15 recuérdame la tarjeta", "mes:15", "pagar la tarjeta", "");
        rep("cada mes el 15 me recuerdas la tarjeta", "mes:15", "pagar la tarjeta", "");
        rep("recuérdame pagar el internet mensualmente el 10", "mes:10", "pagar el internet", "");
        rep("recuérdame pagar la luz cada mes", "mes:?", "pagar la luz", "");
        rep("acuérdame cada quincena de pagarle a la señora del aseo", "mes:15,30", "pagarle a la señora del aseo", "");
        rep("los 15 y los 30 recuérdame hacer la nómina", "mes:15,30", "hacer la nómina", "");
        rep("cada 15 y 30 avísame de la nómina", "mes:15,30", "la nómina", "");
        rep("el último día de cada mes recuérdame cerrar la caja", "mes:31", "cerrar la caja", "");
        rep("a fin de cada mes acuérdame de los servicios", "mes:31", "pagar los servicios", "");
        rep("todos los fines de mes me recuerdas pagar el gimnasio", "mes:31", "pagar el gimnasio", "");
        rep("el primero de cada mes avísame que pague la administración", "mes:1", "pagar la administración", "");
        rep("cada primero recuérdame la administración", "mes:1", "pagar la administración", "");
        rep("el veinticuatro de cada mes, lo de Railway, no me dejes olvidar", "mes:24", "pagar Railway", "");
        rep("ponme un recordatorio de pagar el agua para el 8 de cada mes a las 6 de la tarde", "mes:8", "pagar el agua", "18:0");
        rep("pago el celular los 20 de cada mes, me recuerdas", "mes:20", "pagar el celular", "");
        rep("no se me puede olvidar el crédito, cada 12", "mes:12", "pagar el crédito", "");
        rep("el día 3 siempre me toca pagar Netflix, me avisas", "mes:3", "pagar Netflix", "");
        rep("cada 3 meses recuérdame el 5 pagar el predial", "meses:3:5", "pagar el predial", "");
        rep("cada dos meses acuérdame del recibo del gas", "meses:2:?", "pagar el recibo del gas", "");
        rep("recuérdame el primer lunes de cada mes la reunión del conjunto", "mesdia:1:lunes", "la reunión del conjunto", "");
        rep("el último viernes de cada mes recuérdame hacer el informe a las 3 de la tarde", "mesdia:-1:viernes", "hacer el informe", "15:0");

        // ── Cada semana ──
        rep("todos los lunes recuérdame sacar la basura a las 7 de la noche", "semana:lunes", "sacar la basura", "19:0");
        rep("recuérdame los martes sacar la basura", "semana:martes", "sacar la basura", "");
        rep("la basura, cada martes y viernes, avísame a las 8 pm", "semana:martes,viernes", "la basura", "20:0");
        rep("cada sábado acuérdame de llamar a mi abuela", "semana:sabado", "llamar a mi abuela", "");
        rep("recuérdame llamar a mi abuela los sábados y domingos", "semana:sabado,domingo", "llamar a mi abuela", "");
        rep("de lunes a viernes recuérdame marcar la entrada a las 7 y media de la mañana", "semana:lunes,martes,miercoles,jueves,viernes", "marcar la entrada", "7:30");
        rep("entre semana avísame a las 5 de la mañana que me levante a entrenar", "semana:lunes,martes,miercoles,jueves,viernes", "levantarme a entrenar", "5:0");
        rep("los fines de semana recuérdame regar las matas", "semana:sabado,domingo", "regar las matas", "");
        rep("cada semana recuérdame limpiar la nevera", "semana:?", "limpiar la nevera", "");
        rep("el jueves tengo que ir al gym, acuérdame siempre", "semana:jueves", "ir al gym", "");
        rep("cada 15 días recuérdame cortarme el pelo", "dias:14", "cortarme el pelo", "");
        rep("cada ocho días recuérdame lavar el carro", "dias:7", "lavar el carro", "");
        rep("cada dos semanas recuérdame la terapia", "dias:14", "la terapia", "");

        // ── Cada año ──
        rep("cada 12 de marzo recuérdame el cumpleaños de mi mamá", "anio:03-12", "el cumpleaños de mi mamá", "");
        rep("el 12 de marzo de cada año recuérdame el cumpleaños de mi mamá", "anio:03-12", "el cumpleaños de mi mamá", "");
        rep("el 12 de marzo es el cumpleaños de mi mamá, recuérdamelo todos los años", "anio:03-12", "el cumpleaños de mi mamá", "");
        rep("todos los años recuérdame renovar el SOAT", "anio:?", "renovar el SOAT", "");
        rep("el 3 de abril vence el SOAT, acuérdame siempre", "anio:04-03", "vence el SOAT", "");

        // ── Cada día y cada tantas horas ──
        rep("todos los días a las 8 de la noche recuérdame tomarme la pastilla", "dia", "tomarme la pastilla", "20:0");
        rep("recuérdame tomar agua cada hora", "min:60", "tomar agua", "");
        rep("la pastilla cada 8 horas, avísame", "min:480", "la pastilla", "");
        rep("cada media hora avísame que tome agua", "min:30", "tomar agua", "");
        rep("todas las noches a las 9 recuérdame cerrar la puerta", "dia", "cerrar la puerta", "21:0");
        rep("cada mañana a las 6 recuérdame orar", "dia", "orar", "6:0");
        rep("a diario recuérdame leer a las 10 pm", "dia", "leer", "22:0");
        rep("acuérdame siempre de pagar el parqueadero", "?", "pagar el parqueadero", "");
        rep("día de por medio recuérdame regar la huerta a las 6 am", "dias:2", "regar la huerta", "6:0");

        // ── Lo que no se repite sigue igual ──
        for (String s : new String[] { "recuérdame llevar los 3 libros mañana a las 8 de la mañana", "recuérdame el 24 pagar Railway", "recuérdame mañana a las 9 am llevar todos los documentos", "recuérdame en 24 horas llamar", "recuérdame el lunes llamar a Juan",
            "recuérdame que siempre llegan tarde mañana a las 7 am", "tengo cita con el médico el 4 de enero a las 8 de la mañana", "recuérdame a las 3 de la tarde llevar los 2 cuadernos", "recuérdame pagar 24 mil pesos mañana", "recuérdame hoy a las 5 de la tarde pagar la quincena" }) no(s, "\"repite\"");
        no("pon una alarma todos los días a las 6", "\"recordatorio\"");
        no("mándale a mamá que cada 24 pague Railway", "\"recordatorio\"");
        no("quién gana cada mes", "\"recordatorio\"");

        // ── Lo que falta se pregunta, y se entiende la respuesta ──
        ok("«cada mes» pregunta el día del mes", Repite.pregunta("mes:?").equals("¿Qué día del mes?") && Repite.pregunta("semana:?").contains("semana") && Repite.pregunta("anio:?").contains("mes") && Repite.pregunta("?").contains("Cada cuánto"));
        String[][] resp = { { "mes:?", "el 24", "mes:24" }, { "mes:?", "24", "mes:24" }, { "mes:?", "el veinticuatro", "mes:24" }, { "mes:?", "el último", "mes:31" }, { "mes:?", "los 15 y 30", "mes:15,30" }, { "mes:?", "pues el 5 de cada mes", "mes:5" }, { "mes:?", "abre whatsapp", null }, { "mes:?", "el 45", null },
            { "semana:?", "los lunes", "semana:lunes" }, { "semana:?", "lunes y jueves", "semana:lunes,jueves" }, { "semana:?", "el sábado", "semana:sabado" }, { "anio:?", "el 12 de marzo", "anio:03-12" }, { "meses:3:?", "el 5", "meses:3:5" },
            { "?", "cada mes", "mes:?" }, { "?", "todos los días", "dia" }, { "?", "el 24 de cada mes", "mes:24" }, { "?", "mensual", "mes:?" }, { "?", "los lunes", "semana:lunes" }, { "?", "el 24", "mes:24" } };
        for (String[] x : resp) { String v = Repite.completar(x[0], x[1]); ok(x[0] + " ← «" + x[1] + "»", x[2] == null ? v == null : x[2].equals(v), v); }

        // ── La próxima vez ──
        long nueve = t(2026, 12, 23, 9, 0);
        prox("mes:24", nueve, AHORA, "2026-12-24 09:00");
        prox("mes:24", nueve, t(2026, 12, 24, 9, 0), "2027-01-24 09:00");
        prox("mes:31", t(2027, 1, 31, 9, 0), t(2027, 1, 31, 9, 0), "2027-02-28 09:00");
        prox("mes:31", t(2027, 2, 28, 9, 0), t(2027, 2, 28, 9, 0), "2027-03-31 09:00");
        prox("mes:30", t(2028, 1, 30, 9, 0), t(2028, 1, 30, 9, 0), "2028-02-29 09:00");
        prox("mes:15,30", nueve, AHORA, "2026-12-30 09:00");
        prox("mes:15,30", nueve, t(2026, 12, 30, 9, 0), "2027-01-15 09:00");
        prox("semana:martes,viernes", nueve, AHORA, "2026-12-25 09:00");
        prox("semana:miercoles", nueve, AHORA, "2026-12-30 09:00");
        prox("anio:03-12", nueve, AHORA, "2027-03-12 09:00");
        prox("anio:02-29", nueve, AHORA, "2027-02-28 09:00");
        prox("anio:12-23", nueve, AHORA, "2027-12-23 09:00");
        prox("dia", nueve, AHORA, "2026-12-24 09:00");
        prox("dias:14", nueve, AHORA, "2027-01-06 09:00");
        prox("min:480", t(2026, 12, 23, 14, 0), AHORA, "2026-12-23 22:00");
        prox("meses:3:5", t(2027, 1, 5, 9, 0), t(2027, 1, 5, 9, 0), "2027-04-05 09:00");
        prox("mesdia:1:lunes", nueve, AHORA, "2027-01-04 09:00");
        prox("mesdia:-1:viernes", nueve, t(2026, 12, 25, 9, 0), "2027-01-29 09:00");
        prox("mes:?", nueve, AHORA, "-1");
        ok("la primera de «cada 24»", f(Repite.primera("mes:24", "", 9, 0, AHORA, TZ)).equals("2026-12-24 09:00"));
        ok("la primera de «cada 3 meses, el 5»", f(Repite.primera("meses:3:5", "", 9, 0, AHORA, TZ)).equals("2027-03-05 09:00") || f(Repite.primera("meses:3:5", "", 9, 0, AHORA, TZ)).equals("2027-01-05 09:00"), f(Repite.primera("meses:3:5", "", 9, 0, AHORA, TZ)));
        ok("la primera de «cada 8 horas» es en 8 horas", f(Repite.primera("min:480", "", -1, 0, AHORA, TZ)).equals("2026-12-24 00:30"));

        // ── Lo que Nexa dice ──
        String[][] di = { { "mes:24", "cada mes, el 24" }, { "mes:1", "cada mes, el primero" }, { "mes:31", "cada mes, el último día" }, { "mes:15,30", "cada mes, el 15 y el 30" }, { "semana:lunes,jueves", "todos los lunes y jueves" }, { "semana:sabado", "todos los sábados" }, { "semana:sabado,domingo", "los fines de semana" },
            { "anio:03-12", "cada año, el 12 de marzo" }, { "dia", "todos los días" }, { "dias:14", "cada 15 días" }, { "min:480", "cada 8 horas" }, { "min:60", "cada hora" }, { "mesdia:-1:viernes", "cada mes, el último viernes" }, { "meses:3:5", "cada 3 meses, el 5" } };
        for (String[] x : di) ok("dicho " + x[0], Repite.dicho(x[0]).equals(x[1]), Repite.dicho(x[0]));
        Recordatorios.R rail = r("pagar Railway", "mes:24", t(2026, 12, 24, 9, 0), true);
        String g = Recordatorios.guardado(rail, AHORA, TZ, false, false);
        ok("guardado: cada cuánto, la hora que puso ella y la próxima", g.equals("Listo. Cada mes, el 24, a las 9:00 de la mañana te recuerdo: pagar Railway. No me dijiste la hora, si quieres otra dímela. El próximo es mañana."), g);
        ok("al sonar un pago pide «ya lo pagué»", Recordatorios.suena(rail, rail.cuando, TZ, false).equals("Recordatorio: pagar Railway. Di «ya lo pagué», o «en 10 minutos» para más tarde."), Recordatorios.suena(rail, rail.cuando, TZ, false));
        int[] min = new int[1];
        for (String s : new String[] { "ya lo pagué", "ya pagué", "ya la pagué ayer", "listo ya lo pagué", "pagado", "ya está pago", "ya quedó pagado", "ya lo cancelé", "lo pagué hace rato" }) ok("al sonar, «" + s + "» lo cierra", "listo".equals(Recordatorios.respuesta(s, min)), Recordatorios.respuesta(s, min));
        for (String s : new String[] { "no lo he pagado", "todavía no pagué", "cuánto pagué" }) ok("al sonar, «" + s + "» no lo cierra", !"listo".equals(Recordatorios.respuesta(s, min)), Recordatorios.respuesta(s, min));

        // ── «Ya lo pagué», sin que esté sonando ──
        hecho("ya pagué Railway", "Railway"); hecho("ya pagué lo de Railway", "Railway"); hecho("nexa, ya pagué el arriendo", "el arriendo"); hecho("el arriendo ya lo pagué", "el arriendo"); hecho("el arriendo ya quedó pago", "el arriendo");
        hecho("Railway ya está pagado", "Railway"); hecho("ya cancelé el recibo de la luz", "la luz"); hecho("acabo de pagar la tarjeta", "la tarjeta"); hecho("ya lo pagué", ""); hecho("ya pagué", ""); hecho("listo, ya pagué el internet", "el internet"); hecho("ya salí de lo de Railway", "Railway");
        for (String s : new String[] { "ya pagué en la caja", "dile a mamá que ya pagué el arriendo", "no pagué el arriendo", "cuando pagué el arriendo", "recuérdame pagar el arriendo mañana", "ya hice la tarea de inglés" }) no(s, "recordatorio_hecho");

        // ── «¿Qué pagos tengo este mes?» ──
        pagos("¿qué pagos tengo este mes?", "mes"); pagos("qué me toca pagar este mes", "mes"); pagos("qué me falta por pagar", "mes"); pagos("qué tengo que pagar", "mes"); pagos("cuáles son mis pagos", "mes"); pagos("mis pagos", "mes"); pagos("qué debo este mes", "mes");
        pagos("qué pagos me faltan", "mes"); pagos("qué cuentas tengo pendientes", "mes"); pagos("cuánto tengo que pagar este mes", "mes"); pagos("qué pagos hay esta semana", "semana"); pagos("qué me toca pagar el otro mes", "otro_mes"); pagos("qué se me vence este mes", "mes"); pagos("tengo algo que pagar hoy", "hoy"); pagos("dime los pagos de este mes", "mes"); pagos("me falta algo por pagar", "mes");
        no("qué tengo mañana", "\"pagos\""); no("qué hay en mi pantalla", "\"pagos\""); no("cuánto cuesta pagar Netflix", "\"pagos\"");

        List<Recordatorios.R> todos = new ArrayList<>();
        ok("sin pagos anotados lo dice", Pagos.dichos(todos, "mes", false, AHORA, TZ).startsWith("No tengo pagos anotados para este mes."));
        Recordatorios.R arr = r("pagar el arriendo", "mes:30", t(2026, 12, 30, 9, 0), true), net = r("pagar el internet", "mes:10", t(2027, 1, 10, 9, 0), true), luz = r("la luz", "mes:18", t(2027, 1, 18, 9, 0), false), suelto = r("Figma", "mes:28", t(2026, 12, 28, 9, 0), false);
        net.hecho = t(2026, 12, 10, 9, 0); luz.pendiente = t(2026, 12, 18, 9, 0);
        todos.add(rail); todos.add(arr); todos.add(net); todos.add(luz); todos.add(suelto); todos.add(r("llamar a Juan", "", t(2026, 12, 26, 9, 0), false));
        String d = Pagos.dichos(todos, "mes", false, AHORA, TZ);
        ok("este mes: los que faltan, el que no dijo y el ya pagado", d.equals("Este mes te quedan 2 pagos: mañana, Railway; y el 30 de diciembre, arriendo. No me has dicho si ya pagaste la luz, del 18 de diciembre. Ya pagaste: internet. También te recuerdo, cada mes: el lunes, Figma."), d);
        ok("cuánto: no inventa valores", Pagos.dichos(todos, "mes", true, AHORA, TZ).endsWith("Los valores no los sé: solo guardo qué es y cuándo."));
        String o = Pagos.dichos(todos, "otro_mes", false, AHORA, TZ);
        ok("el otro mes: los cuatro", o.startsWith("El otro mes te quedan 4 pagos: el 10 de enero, internet; el 18 de enero, la luz; el 24 de enero, Railway; y el 30 de enero, arriendo."), o);

        // ── Lo mismo, para dibujarlo (lámina 10) ──
        Pagos.Vista v = Pagos.vista(todos, "mes", AHORA, TZ);
        ok("la pantalla dice el mes", v.titulo.equals("Pagos de diciembre"), v.titulo);
        ok("te queda", v.queda.size() == 2 && fila(v.queda.get(1)).equals("30|Arriendo|Cada mes, a las 9 a. m."), fila(v.queda.get(1)));
        ok("no me has dicho si ya", v.sinDecir.size() == 1 && fila(v.sinDecir.get(0)).equals("18|La luz|Era el 18 de diciembre"), v.sinDecir.isEmpty() ? "" : fila(v.sinDecir.get(0)));
        ok("pagados", v.pagados.size() == 1 && fila(v.pagados.get(0)).equals("10|Internet|Vuelve el 10 de enero"), v.pagados.isEmpty() ? "" : fila(v.pagados.get(0)));
        ok("el otro mes tiene su título", Pagos.vista(todos, "otro_mes", AHORA, TZ).titulo.equals("Pagos de enero"));
        ok("la semana tiene su título", Pagos.vista(todos, "semana", AHORA, TZ).titulo.equals("Pagos de estos 7 días"));
        ok("sin nada, nada", Pagos.vista(new ArrayList<>(), "mes", AHORA, TZ).queda.isEmpty());
        for (String[] q : new String[][] { { "mes:24", "p Cada mes|t el|p 24" }, { "mes:15,30", "p Cada mes|t el|p 15 y el 30" }, { "mes:31", "p Cada mes|t el|p último día" }, { "mes:1", "p Cada mes|t el|p primero" }, { "meses:3:5", "p Cada 3 meses|t el|p 5" }, { "meses:12:31", "p Cada año|t el|p último día" },
            { "mesdia:-1:viernes", "p Cada mes|t el|p último viernes" }, { "anio:03-12", "p Cada año|t el|p 12 de marzo" }, { "semana:lunes", "p Cada semana|t el|p lunes" }, { "semana:lunes,jueves", "p Todos los lunes y jueves" }, { "semana:lunes,martes,miercoles,jueves,viernes", "p De lunes a viernes" },
            { "dia", "p Todos los días" }, { "dias:14", "p Cada 15 días" }, { "min:480", "p Cada 8 horas" }, { "mes:?", "p Cada mes|f ¿qué día?" }, { "meses:3:?", "p Cada 3 meses|f ¿qué día?" }, { "semana:?", "p Cada semana|f ¿qué día?" }, { "anio:?", "p Cada año|f ¿qué día?" }, { "?", "p Siempre|f ¿cada cuánto?" }, { "", "" } }) {
            StringBuilder b = new StringBuilder(); for (String[] x : Repite.piezas(q[0])) b.append(b.length() > 0 ? "|" : "").append(x[0]).append(' ').append(x[1]);
            ok("piezas de " + q[0], b.toString().equals(q[1]), b);
        }

        // ── Cerrar y pasar a la próxima ──
        Recordatorios.R c = r("pagar Railway", "mes:24", t(2026, 12, 24, 9, 0), true);
        long suena = t(2026, 12, 24, 9, 1);
        ok("al decir «ya lo pagué» pasa a enero", Repite.cerrar(c, suena, TZ).equals("hecho") && f(c.cuando).equals("2027-01-24 09:00") && c.hecho == t(2026, 12, 24, 9, 0) && c.pendiente == 0);
        ok("decirlo dos veces no se salta enero", Repite.cerrar(c, suena + 60000, TZ).equals("ya") && f(c.cuando).equals("2027-01-24 09:00"), f(c.cuando));
        ok("pagado cuatro días antes cierra enero", Repite.cerrar(c, t(2027, 1, 20, 12, 0), TZ).equals("hecho") && f(c.cuando).equals("2027-02-24 09:00"), f(c.cuando));
        c = r("pagar Railway", "mes:24", t(2026, 12, 24, 9, 0), true); c.veces = 3; c.sigue = 5;
        Repite.vencer(c, t(2026, 12, 24, 9, 11), TZ);
        ok("sin respuesta queda pendiente y enero también suena", c.pendiente == t(2026, 12, 24, 9, 0) && f(c.proximo()).equals("2027-01-24 09:00") && c.veces == 0);
        ok("al decirlo después cierra diciembre, no enero", Repite.cerrar(c, t(2026, 12, 26, 9, 0), TZ).equals("hecho") && c.pendiente == 0 && c.hecho == t(2026, 12, 24, 9, 0) && f(c.cuando).equals("2027-01-24 09:00"));
        c = r("pagar Railway", "mes:24", t(2026, 9, 24, 9, 0), true); Repite.alDia(c, AHORA, TZ);
        ok("tras meses apagado solo dice el último que se pasó", f(c.cuando).equals("2026-11-24 09:00"), f(c.cuando));
        c = r("tomar agua", "min:60", t(2026, 12, 23, 8, 0), false); Repite.alDia(c, AHORA, TZ);
        ok("cada hora: se pone al día", f(c.cuando).equals("2026-12-23 16:00"), f(c.cuando));

        aSuHora();

        // ── La agenda ──
        ok("la agenda de un día futuro trae lo que se repite", Recordatorios.agendaDicha(todos, "2027-02-24", AHORA, TZ).contains("pagar Railway"), Recordatorios.agendaDicha(todos, "2027-02-24", AHORA, TZ));
        ok("todo lo pendiente dice cada cuánto", Recordatorios.agendaDicha(todos, "", AHORA, TZ).contains("pagar Railway (cada mes, el 24)"), Recordatorios.agendaDicha(todos, "", AHORA, TZ));
        ok("borrar avisa que son todas las veces", Recordatorios.borrarNota(rail, AHORA, TZ).equals("Cada mes, el 24, a las 9 de la mañana. Si lo borro, no te aviso ninguna vez más."), Recordatorios.borrarNota(rail, AHORA, TZ));

        System.out.println("Lo que se repite: " + bien + " bien · " + mal + " mal");
        if (mal > 0) System.exit(1);
    }
}
