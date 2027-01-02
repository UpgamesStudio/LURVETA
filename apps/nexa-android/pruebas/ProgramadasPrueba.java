package com.lurveta.nexa;

import java.util.Calendar;
import java.util.Map;
import java.util.TimeZone;

/**
 * 0.6.7: acciones programadas por voz. Sus dos frases tal cual («alas 11:50 llamar a mamita», «mañana al medio dia
 * escribírle a nati si ya llego») y variantes: en 20 minutos, el sábado, esta noche, a las 7 y media, con errores del
 * dictado; lo que no se programa; y «¿qué tienes programado?», «cancela…», «mejor a la 1». Reloj fijo en Bogotá.
 */
public class ProgramadasPrueba {
    static int bien = 0, mal = 0;
    static void es(String que, Object obtenido, Object esperado) {
        if (String.valueOf(esperado).equals(String.valueOf(obtenido))) { bien++; return; }
        mal++;
        System.out.println("  ✗ " + que + "\n      esperado: " + esperado + "\n      obtenido: " + obtenido);
    }
    static boolean tiene(String s, String... trozos) { if (s == null) return false; for (String t : trozos) if (!s.contains(t)) return false; return true; }

    public static void main(String[] a) {
        TimeZone tz = TimeZone.getTimeZone("America/Bogota");
        Calendar c = Calendar.getInstance(tz);
        c.set(2026, Calendar.DECEMBER, 24, 9, 0, 0); c.set(Calendar.MILLISECOND, 0);     // jueves 24 dic, 9:00 a. m.
        long ahora = c.getTimeInMillis();
        Ordenes.relojDePrueba = ahora; Ordenes.zonaDePrueba = tz;

        String p = Ordenes.entender("alas 11:50 llamar a mamita");
        es("«alas 11:50 llamar a mamita» se programa (no llama ya)", tiene(p, "\"tipo\":\"programar\"", "\"modo\":\"guardar\"", "\\\"tipo\\\":\\\"llamar\\\"", "\\\"contacto\\\":\\\"mamita\\\"", "\"hora\":\"11\"", "\"minuto\":\"50\""), true);
        Map<String, String> m = Programadas.mapas(p).get(0);
        long cu = Programadas.cuando(m.get("dia"), 11, 50, true, -1, ahora, tz);
        Calendar k = Calendar.getInstance(tz); k.setTimeInMillis(cu);
        es("a las 9 a. m., «a las 11:50» es hoy a las 11:50 de la mañana", k.get(Calendar.DAY_OF_MONTH) + " " + k.get(Calendar.HOUR_OF_DAY) + ":" + k.get(Calendar.MINUTE), "24 11:50");
        long tardeHoy = Programadas.cuando("", 11, 50, true, -1, ahora + 4 * 3600000L, tz);
        k.setTimeInMillis(tardeHoy);
        es("a la 1 p. m., «a las 11:50» es la de la noche (la próxima que llega)", k.get(Calendar.DAY_OF_MONTH) + " " + k.get(Calendar.HOUR_OF_DAY) + ":" + k.get(Calendar.MINUTE), "24 23:50");

        p = Ordenes.entender("mañana al medio dia escribírle a nati si ya llego");
        es("«mañana al medio dia escribírle a nati si ya llego» se programa como un WhatsApp a Nati, mañana a las 12", tiene(p, "\"modo\":\"guardar\"", "\\\"tipo\\\":\\\"whatsapp\\\"", "\\\"contacto\\\":\\\"nati\\\"", "\\\"modo\\\":\\\"pregunta\\\"", "\"dia\":\"manana\"", "\"hora\":\"12\""), true);
        es("…y el texto queda como pregunta para que salga «¿Ya llegaste?»", tiene(p, "si ya llego"), true);

        es("«llama a mamita a las 11:50» (la hora al final) no toma la hora como el nombre", tiene(Ordenes.entender("llama a mamita a las 11:50"), "\\\"contacto\\\":\\\"mamita\\\"", "\"minuto\":\"50\""), true);
        es("«escríbele a nati mañana al mediodía si ya llegó» tampoco lo envía ya", tiene(Ordenes.entender("escríbele a nati mañana al mediodía si ya llegó"), "\"tipo\":\"programar\"", "\\\"contacto\\\":\\\"nati\\\""), true);
        es("en 20 minutos", tiene(Ordenes.entender("en 20 minutos llama a mamita"), "\"en_segundos\":\"1200\""), true);
        es("el sábado a las 7 y media", tiene(Ordenes.entender("el sábado a las 7 y media pon música"), "\"dia\":\"sabado\"", "\"hora\":\"7\"", "\"minuto\":\"30\""), true);
        es("esta noche, sin hora: a las 8 de la noche", tiene(Ordenes.entender("esta noche apaga la linterna"), "\"hora\":\"20\"", "linterna"), true);
        es("a las 7 y media de la noche", tiene(Ordenes.entender("nexa a las 7 y media de la noche ponme musica de spotify"), "\"hora\":\"19\"", "\"minuto\":\"30\""), true);
        es("con «que me llames» dictado", tiene(Ordenes.entender("que me llames a mamita a las 3"), "\\\"tipo\\\":\\\"llamar\\\"", "\"hora\":\"3\""), true);
        es("con «programa para el viernes»", tiene(Ordenes.entender("programa para el viernes a las 9 de la mañana escribirle a mamita que la quiero"), "\"dia\":\"viernes\"", "\\\"texto\\\":\\\"la quiero\\\""), true);
        es("en media hora", tiene(Ordenes.entender("en media hora prende la linterna"), "\"en_segundos\":\"1800\""), true);
        es("mañana a las 8 por WhatsApp", tiene(Ordenes.entender("mañana a las 8 llama a papi por whatsapp"), "\\\"app\\\":\\\"whatsapp\\\"", "\"dia\":\"manana\""), true);

        es("una hora dentro del mensaje es del mensaje: «contéstale a mamá que llego en diez minutos» se contesta ya", tiene(Ordenes.entender("contéstale a mamá que llego en diez minutos"), "\"tipo\":\"responder\""), true);
        es("«dile a Nati que la llamo a las 3» tampoco se programa", tiene(Ordenes.entender("dile a Nati que la llamo a las 3"), "\"tipo\":\"programar\""), false);
        es("apagar el celular a una hora: no se programa (y no se apaga ya)", Ordenes.entender("mañana a las 7 apaga el celular"), "[{\"tipo\":\"programar\",\"modo\":\"no\",\"accion\":\"apaga el celular\"}]");
        es("un recordatorio sigue siendo recordatorio", tiene(Ordenes.entender("recuérdame a las 3 llamar a mamita"), "\"tipo\":\"recordatorio\""), true);
        es("una cita sigue siendo cita", tiene(Ordenes.entender("a las 3 tengo cita con el medico"), "\"cita\":true"), true);
        es("una alarma sigue siendo alarma", tiene(Ordenes.entender("pon una alarma a las 6"), "\"tipo\":\"alarma\""), true);
        es("sin hora, la orden es para ya", Ordenes.entender("llama a mamita"), "[{\"tipo\":\"llamar\",\"contacto\":\"mamita\"}]");

        es("¿qué tienes programado?", Ordenes.entender("qué tienes programado"), "[{\"tipo\":\"programar\",\"modo\":\"lista\"}]");
        es("cancela la llamada a mamita", Ordenes.entender("cancela la llamada a mamita"), "[{\"tipo\":\"programar\",\"modo\":\"quitar\",\"texto\":\"mamita\"}]");
        es("ya no llames a mamita", Ordenes.entender("ya no llames a mamita"), "[{\"tipo\":\"programar\",\"modo\":\"quitar\",\"texto\":\"mamita\"}]");
        es("mejor a la 1", Ordenes.entender("mejor a la 1"), "[{\"tipo\":\"programar\",\"modo\":\"mover\",\"hora\":\"1\",\"minuto\":\"0\",\"duda\":\"1\"}]");
        es("cámbialo para las 3 y media", tiene(Ordenes.entender("cámbialo para las 3 y media"), "\"modo\":\"mover\"", "\"minuto\":\"30\""), true);

        es("«la llamada a mamita» coincide con «llamar a Mamita»", Programadas.coincide("llamar a Mamita", "la llamada a mamita"), true);
        es("«mamita» no coincide con «escribirle a Nati»", Programadas.coincide("escribirle a Nati por WhatsApp", "mamita"), false);

        Map<String, String> w = Programadas.mapas("[{\"tipo\":\"whatsapp\",\"contacto\":\"Nati\"}]").get(0);
        c.add(Calendar.DAY_OF_MONTH, 1); c.set(Calendar.HOUR_OF_DAY, 12); c.set(Calendar.MINUTE, 0);
        es("lo que repite al programar: qué, a quién, cuándo y el texto exacto", Programadas.queHara(w, "¿Ya llegaste?", c.getTimeInMillis(), ahora, tz), "Mañana a las 12:00 del mediodía, le escribo a Nati por WhatsApp: «¿Ya llegaste?».");
        es("en menos de una hora dice «en N minutos»", Programadas.queHara(Programadas.mapas("[{\"tipo\":\"llamar\",\"contacto\":\"mamita\"}]").get(0), "", ahora + 20 * 60000L, ahora, tz), "En 20 minutos, llamo a mamita.");

        // El dictado pierde la tilde del pasado: «si ya llego» es «¿Ya llegaste?», no «¿Ya llego?»
        es("«si ya llego» → «¿Ya llegaste?»", Redaccion.pregunta("si ya llego", "tu").texto, "¿Ya llegaste?");
        es("«si ya comio» → «¿Ya comiste?»", Redaccion.pregunta("si ya comio", "tu").texto, "¿Ya comiste?");
        es("«que si ya almorzo» → «¿Ya almorzaste?»", Redaccion.pregunta("que si ya almorzo", "tu").texto, "¿Ya almorzaste?");
        es("«si tiene hambre» sigue igual", Redaccion.pregunta("si tiene hambre", "tu").texto, "¿Tienes hambre?");

        // ── Avisos por la batería ──
        es("«avisame cuando la batería llege a 30%» (tal cual)", Ordenes.entender("avisame cuando la batería llege a 30%"), "[{\"tipo\":\"programar\",\"modo\":\"bateria\",\"nivel\":\"30\",\"sentido\":\"\"}]");
        es("«dime cuando mi celular este en 20%» (tal cual)", Ordenes.entender("dime cuando mi celular este en 20%"), "[{\"tipo\":\"programar\",\"modo\":\"bateria\",\"nivel\":\"20\",\"sentido\":\"\"}]");
        es("con «treinta por ciento»", tiene(Ordenes.entender("nexa avísame cuando la pila llegue a treinta por ciento"), "\"nivel\":\"30\""), true);
        es("con «veinticinco por ciento»", tiene(Ordenes.entender("avisame cuando la bateria este en veinticinco por ciento"), "\"nivel\":\"25\""), true);
        es("«cuando se esté descargando y llegue a 40» baja", tiene(Ordenes.entender("avísame cuando se esté descargando y la batería llegue a 40 por ciento"), "\"nivel\":\"40\"", "\"sentido\":\"baja\""), true);
        es("«cuando me quede poca pila» es 15 % bajando", Ordenes.entender("avísame cuando me quede poca pila"), "[{\"tipo\":\"programar\",\"modo\":\"bateria\",\"nivel\":\"15\",\"sentido\":\"baja\"}]");
        es("«cuando esté cargado» es 100 % subiendo", tiene(Ordenes.entender("dime cuando el celular esté cargado"), "\"nivel\":\"100\"", "\"sentido\":\"sube\""), true);
        es("«al 80 mientras carga» sube", tiene(Ordenes.entender("avísame cuando la batería llegue al 80 mientras carga"), "\"nivel\":\"80\"", "\"sentido\":\"sube\""), true);
        es("con una acción: «…a 20 %, baja el brillo»", tiene(Ordenes.entender("avísame cuando la batería llegue a 20%, baja el brillo"), "\"nivel\":\"20\"", "\\\"tipo\\\":\\\"brillo\\\""), true);
        es("«¿cuánta batería tengo?» sigue siendo saber el nivel", tiene(Ordenes.entender("cuanta bateria tengo"), "\"que\":\"bateria\""), true);
        es("«avísame si llega un mensaje» no es de batería", tiene(Ordenes.entender("avísame si llega un mensaje"), "bateria"), false);
        es("«cancela el aviso de la batería»", Ordenes.entender("cancela el aviso de la batería"), "[{\"tipo\":\"programar\",\"modo\":\"quitar\",\"texto\":\"bateria\"}]");
        es("«ya no me avises de la batería»", Ordenes.entender("ya no me avises de la batería"), "[{\"tipo\":\"programar\",\"modo\":\"quitar\",\"texto\":\"bateria\"}]");
        es("con 64 % y sin cargar, 30 % es bajando", Programadas.sentidoBateria("", 30, 64, false), "baja");
        es("con 25 % y cargando, 80 % es subiendo", Programadas.sentidoBateria("", 80, 25, true), "sube");
        es("ya en 30 %: se dice en el momento", Programadas.sentidoBateria("", 30, 30, false), "");
        es("«baje a 40» con 20 %: ya está por debajo", Programadas.sentidoBateria("baja", 40, 20, false), "");
        es("si salta de 31 a 29, suena", Programadas.suenaBateria("baja", 30, 29), true);
        es("en 31 todavía no", Programadas.suenaBateria("baja", 30, 31), false);
        es("lo que repite: «Te aviso cuando baje a 30 %; vas en 64.»", Programadas.queHaraBateria("baja", 30, 64, false, null), "Te aviso cuando baje a 30 %; vas en 64.");
        es("con una acción", Programadas.queHaraBateria("baja", 20, 64, false, Programadas.mapas("[{\"tipo\":\"brillo\",\"direccion\":\"bajar\"}]").get(0)), "Cuando baje a 20 %, bajo el brillo; vas en 64.");
        es("«llamar a mamita» al cancelar por la batería no coincide", Programadas.coincide("llamar a Mamita", "bateria"), false);
        es("el aviso de la batería coincide", Programadas.coincide("avisarte cuando la batería baje a 30 %", "bateria"), true);

        // 0.7.2: la hora de enviarlo va antes del mensaje; las horas y los días que siguen al «que» son del mensaje y llegan tal cual
        es("«en un minuto escríbele a Nati que mañana no voy»", tiene(Ordenes.entender("en un minuto escríbele a Nati que mañana no voy"), "\\\"texto\\\":\\\"mañana no voy\\\"", "\"en_segundos\":\"60\""), true);
        es("«escríbele a Nati en un minuto que mañana no voy»", tiene(Ordenes.entender("escríbele a Nati en un minuto que mañana no voy"), "\\\"texto\\\":\\\"mañana no voy\\\"", "\"en_segundos\":\"60\""), true);
        es("«en un minuto dile a Nati que nos vemos a las siete en el parque»", tiene(Ordenes.entender("en un minuto dile a Nati que nos vemos a las siete en el parque"), "\\\"texto\\\":\\\"nos vemos a las siete en el parque\\\"", "\"en_segundos\":\"60\""), true);
        es("«en cinco minutos mándale un mensaje a Nati que nos vemos mañana a las siete»", tiene(Ordenes.entender("en cinco minutos mándale un mensaje a Nati que nos vemos mañana a las siete"), "\\\"texto\\\":\\\"nos vemos mañana a las siete\\\"", "\"en_segundos\":\"300\""), true);
        es("«mañana a las 7 dile a mi mamá que hoy es la cita a las 3 de la tarde»", tiene(Ordenes.entender("mañana a las 7 dile a mi mamá que hoy es la cita a las 3 de la tarde"), "\\\"texto\\\":\\\"hoy es la cita a las 3 de la tarde\\\"", "\"dia\":\"manana\"", "\"hora\":\"7\""), true);
        es("«en una hora pregúntale a Nati si mañana puede»", tiene(Ordenes.entender("en una hora pregúntale a Nati si mañana puede"), "\\\"texto\\\":\\\"si mañana puede\\\"", "\"en_segundos\":\"3600\""), true);
        es("«dile a Nati que mañana no voy»", tiene(Ordenes.entender("dile a Nati que mañana no voy"), "\"tipo\":\"whatsapp\"", "\"texto\":\"mañana no voy\""), true);
        es("«dile a Nati que llego en diez minutos»", tiene(Ordenes.entender("dile a Nati que llego en diez minutos"), "\"tipo\":\"whatsapp\"", "\"texto\":\"llego en diez minutos\""), true);
        es("«en 20 minutos llama a mamita»", tiene(Ordenes.entender("en 20 minutos llama a mamita"), "\"en_segundos\":\"1200\"", "\\\"tipo\\\":\\\"llamar\\\""), true);
        es("«en diez minutos escríbele a Camila en Lurveta que mañana subo la app»", tiene(Ordenes.entender("en diez minutos escríbele a Camila en Lurveta que mañana subo la app"), "\"modo\":\"no\"", "\"por\":\"lurveta\""), true);
        es("«escríbele a Camila en Lurveta mañana a las 8 que ya subí la app»", tiene(Ordenes.entender("escríbele a Camila en Lurveta mañana a las 8 que ya subí la app"), "\"modo\":\"no\"", "\"por\":\"lurveta\""), true);
        Ordenes.relojDePrueba = 0; Ordenes.zonaDePrueba = null;
        System.out.println("Programadas: " + bien + " bien · " + mal + " mal");
        if (mal > 0) System.exit(1);
    }
}
