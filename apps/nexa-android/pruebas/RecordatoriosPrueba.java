package com.lurveta.nexa;

import java.util.ArrayList;
import java.util.Calendar;
import java.util.List;
import java.util.TimeZone;

// Prueba de los recordatorios y las citas (Recordatorios.java): entender la frase, calcular la fecha y lo que Nexa dice.
// Sin Android, con el reloj fijo en el miércoles 23 de diciembre de 2026 a las 4:30 de la tarde, hora de Colombia:
//   javac -d /tmp/ordenes …/Ordenes.java …/Parecido.java …/Recordatorios.java … pruebas/*.java
//   java -cp /tmp/ordenes com.lurveta.nexa.RecordatoriosPrueba
public class RecordatoriosPrueba {
    static int bien = 0, mal = 0;
    static final TimeZone TZ = TimeZone.getTimeZone("America/Bogota");
    static long AHORA;

    static void ok(String que, boolean v) { if (v) bien++; else { mal++; System.out.println("  ✗ " + que); } }
    static void dice(String que, String v, String esperado) { ok(que + ": «" + v + "»", v.equals(esperado)); }
    static List<Recordatorios.R> varios(String... t) { List<Recordatorios.R> l = new ArrayList<>(); for (String x : t) { Recordatorios.R r = new Recordatorios.R(); r.id = "v" + l.size(); r.texto = x; l.add(r); } return l; }
    static void contesta(List<Recordatorios.R> l, String dicho, String esperado) {
        Recordatorios.Contesta c = Recordatorios.contesta(l, dicho); StringBuilder b = new StringBuilder(c.que); for (Recordatorios.R r : l) if (c.cuales.contains(r)) b.append(b.indexOf(":") < 0 ? ":" : ",").append(r.texto);
        ok("suenan " + l.size() + ", «" + dicho + "» → " + b + ", y era " + esperado, b.toString().equals(esperado));
    }
    static void es(String frase, String esperado) {
        String r = Ordenes.entender(frase);
        boolean igual = esperado == null ? r == null : esperado.equals(r);
        if (igual) bien++; else { mal++; System.out.println("  ✗ " + frase + "\n      esperado: " + esperado + "\n      obtenido: " + r); }
    }
    static void rec(String frase, String dentro) { es(frase, "[{\"tipo\":\"recordatorio\"," + dentro + "}]"); }
    static void noEs(String frase) {
        String r = Ordenes.entender(frase);
        if (r == null || !r.contains("\"recordatorio")) bien++; else { mal++; System.out.println("  ✗ no debía ser un recordatorio: " + frase + " → " + r); }
    }
    static long t(int anio, int mes, int dia, int h, int m) { Calendar c = Calendar.getInstance(TZ); c.clear(); c.set(anio, mes - 1, dia, h, m, 0); return c.getTimeInMillis(); }
    static Recordatorios.R r(String texto, long cuando, boolean cita) { Recordatorios.R x = new Recordatorios.R(); x.id = texto; x.texto = texto; x.cuando = cuando; x.cita = cita; x.antes = cita ? 60 : 0; return x; }

    public static void main(String[] a) {
        AHORA = t(2026, 12, 23, 16, 30);
        Ordenes.relojDePrueba = AHORA; Ordenes.zonaDePrueba = TZ;

        // Lo que él pidió, dicho de varias formas
        rec("mañana a las 3 pm tengo que entregar una tarea, recuérdamelo", "\"texto\":\"entregar una tarea\",\"dia\":\"manana\",\"hora\":15,\"minuto\":0");
        rec("nexa, mañana a las 3pm tengo que entregar una tarea y que me lo recuerdes", "\"texto\":\"entregar una tarea\",\"dia\":\"manana\",\"hora\":15,\"minuto\":0");
        rec("recuérdame mañana a las 3 de la tarde entregar la tarea", "\"texto\":\"entregar la tarea\",\"dia\":\"manana\",\"hora\":15,\"minuto\":0");
        rec("mañana a las 3 tengo que entregar una tarea", "\"texto\":\"entregar una tarea\",\"dia\":\"manana\",\"hora\":3,\"minuto\":0,\"duda\":true");
        rec("recuérdame que mañana tengo que llevar el carro al taller a las 7 am", "\"texto\":\"llevar el carro al taller\",\"dia\":\"manana\",\"hora\":7,\"minuto\":0");
        rec("no me dejes olvidar comprar el pan esta tarde", "\"texto\":\"comprar el pan\",\"dia\":\"hoy\",\"parte\":\"tarde\"");
        rec("ponme un recordatorio para las 6 de tomarme la pastilla", "\"texto\":\"tomarme la pastilla\",\"hora\":6,\"minuto\":0,\"duda\":true");
        rec("recuérdame a las 8 y media que llame a mi mamá", "\"texto\":\"llamar a mi mamá\",\"hora\":8,\"minuto\":30,\"duda\":true");
        rec("recuérdame a las 12 del mediodía almorzar", "\"texto\":\"almorzar\",\"hora\":12,\"minuto\":0");
        rec("recuérdame al mediodía tomar agua", "\"texto\":\"tomar agua\",\"hora\":12,\"minuto\":0");
        rec("recuérdame mañana por la mañana sacar la basura", "\"texto\":\"sacar la basura\",\"dia\":\"manana\",\"parte\":\"manana\"");
        rec("recuérdame mañana a las 8 de la mañana sacar la basura", "\"texto\":\"sacar la basura\",\"dia\":\"manana\",\"hora\":8,\"minuto\":0");
        rec("hoy a las 5 tengo que recoger a la niña", "\"texto\":\"recoger a la niña\",\"dia\":\"hoy\",\"hora\":5,\"minuto\":0,\"duda\":true");
        rec("pasado mañana tengo que pagar el arriendo", "\"texto\":\"pagar el arriendo\",\"dia\":\"pasado\"");
        rec("en dos días tengo que pagar la luz, avísame", "\"texto\":\"pagar la luz\",\"dia\":\"2026-12-25\"");
        rec("recuérdame llamar a Juan", "\"texto\":\"llamar a Juan\"");
        rec("avísame a las 3 que empieza el partido", "\"texto\":\"empieza el partido\",\"hora\":3,\"minuto\":0,\"duda\":true");
        rec("recuérdame a las 7 menos cuarto de la noche salir", "\"texto\":\"salir\",\"hora\":18,\"minuto\":45");
        // Con un tiempo que corre: «en una hora», «en 20 minutos»
        rec("avísame en una hora que saque la ropa", "\"texto\":\"sacar la ropa\",\"en_segundos\":3600");
        rec("recuérdame en 20 minutos que apague el horno", "\"texto\":\"apagar el horno\",\"en_segundos\":1200");
        rec("recuérdame en una hora que tengo que sacar la ropa", "\"texto\":\"sacar la ropa\",\"en_segundos\":3600");
        rec("recuérdame en media hora revisar el arroz", "\"texto\":\"revisar el arroz\",\"en_segundos\":1800");
        // Citas: avisan una hora antes y a la hora
        rec("recuérdame el viernes la cita con el odontólogo a las 10", "\"texto\":\"la cita con el odontólogo\",\"dia\":\"viernes\",\"hora\":10,\"minuto\":0,\"duda\":true,\"cita\":true");
        rec("tengo cita con el médico el 4 de enero a las 8 de la mañana", "\"texto\":\"cita con el médico\",\"dia\":\"2027-01-04\",\"hora\":8,\"minuto\":0,\"cita\":true");
        rec("el lunes tengo reunión a las 9", "\"texto\":\"reunión\",\"dia\":\"lunes\",\"hora\":9,\"minuto\":0,\"duda\":true,\"cita\":true");
        rec("anota que el sábado a las 7 de la noche es la cena con mamá", "\"texto\":\"la cena con mamá\",\"dia\":\"sabado\",\"hora\":19,\"minuto\":0");
        rec("agéndame una cita con el contador el 15 a las 2 de la tarde", "\"texto\":\"cita con el contador\",\"dia\":\"2027-01-15\",\"hora\":14,\"minuto\":0,\"cita\":true");

        // Lo que NO es un recordatorio y sigue siendo lo que era
        es("recuérdame en una hora", "[{\"tipo\":\"temporizador\",\"segundos\":\"3600\"}]");
        es("avísame cuando pase una hora", "[{\"tipo\":\"temporizador\",\"segundos\":\"3600\"}]");
        es("pon una alarma a las 6", "[{\"tipo\":\"alarma\",\"hora\":\"6\",\"minuto\":\"0\",\"duda\":\"1\"}]");
        noEs("tengo que estudiar");
        noEs("avísame cuando llegue mamá");
        noEs("dile a mamá que me recuerde la cita");
        noEs("mañana a las 3");
        noEs("qué hora es");
        noEs("llama a mamá");
        noEs("mándale a Juan que mañana a las 3 tengo que entregar la tarea");

        // La agenda, borrar y deshacer
        es("¿qué tengo mañana?", "[{\"tipo\":\"agenda\",\"dia\":\"manana\"}]");
        es("qué tengo pendiente", "[{\"tipo\":\"agenda\"}]");
        es("mis recordatorios", "[{\"tipo\":\"agenda\"}]");
        es("léeme mis pendientes", "[{\"tipo\":\"agenda\"}]");
        es("qué tengo el viernes", "[{\"tipo\":\"agenda\",\"dia\":\"viernes\"}]");
        es("tengo algo para hoy", "[{\"tipo\":\"agenda\",\"dia\":\"hoy\"}]");
        es("qué tengo aquí", "[{\"tipo\":\"pantalla\",\"modo\":\"describir\"}]");                 // sigue siendo de la pantalla
        es("qué tengo al frente", "[{\"tipo\":\"camara\",\"modo\":\"frente\"}]");                 // y esto, de la cámara
        es("borra el recordatorio de la tarea", "[{\"tipo\":\"recordatorio_quitar\",\"texto\":\"la tarea\"}]");
        es("cancela lo de la tarea", "[{\"tipo\":\"recordatorio_quitar\",\"texto\":\"la tarea\"}]");
        es("cancela la cita con el odontólogo", "[{\"tipo\":\"recordatorio_quitar\",\"texto\":\"el odontólogo\"}]");
        es("deshacer", "[{\"tipo\":\"recordatorio_deshacer\"}]");
        ok("«quita lo de la música» no borra recordatorios", Ordenes.entender("quita lo de la música") == null || !Ordenes.entender("quita lo de la música").contains("recordatorio"));
        ok("«cancela la emergencia» sigue siendo de la emergencia", String.valueOf(Ordenes.entender("cancela la emergencia")).contains("emergencia"));

        // La fecha
        ok("sin día y con la hora por delante: hoy", Recordatorios.cuando("", 18, 0, AHORA, TZ) == t(2026, 12, 23, 18, 0));
        ok("sin día y con la hora ya pasada: mañana", Recordatorios.cuando("", 9, 0, AHORA, TZ) == t(2026, 12, 24, 9, 0));
        ok("mañana y pasado mañana", Recordatorios.cuando("manana", 15, 0, AHORA, TZ) == t(2026, 12, 24, 15, 0) && Recordatorios.cuando("pasado", 15, 0, AHORA, TZ) == t(2026, 12, 25, 15, 0));
        ok("el viernes es este viernes", Recordatorios.cuando("viernes", 10, 0, AHORA, TZ) == t(2026, 12, 25, 10, 0));
        ok("el miércoles, dicho un miércoles con la hora pasada, es el otro", Recordatorios.cuando("miercoles", 9, 0, AHORA, TZ) == t(2026, 12, 30, 9, 0));
        ok("el miércoles, dicho un miércoles con la hora por delante, es hoy", Recordatorios.cuando("miercoles", 20, 0, AHORA, TZ) == t(2026, 12, 23, 20, 0));
        ok("una fecha completa, pasando de año", Recordatorios.cuando("2027-01-04", 8, 0, AHORA, TZ) == t(2027, 1, 4, 8, 0));
        ok("una fecha que no existe no vale", Recordatorios.cuando("2027-02-30", 8, 0, AHORA, TZ) == -1 && Recordatorios.cuando("juernes", 8, 0, AHORA, TZ) == -1 && Recordatorios.cuando("hoy", 25, 0, AHORA, TZ) == -1);
        // «A las 3» sin mañana ni tarde: de 1 a 6 es la tarde; de 7 a 12 se pregunta; hoy, si solo queda una, es esa
        ok("mañana a las 3: la tarde", Recordatorios.sinDuda("manana", 3, 0, AHORA, TZ) == 15);
        ok("mañana a las 8: se pregunta", Recordatorios.sinDuda("manana", 8, 0, AHORA, TZ) == -1);
        ok("hoy a las 8, siendo las 4:30 de la tarde: la noche", Recordatorios.sinDuda("hoy", 8, 0, AHORA, TZ) == 20 && Recordatorios.sinDuda("", 8, 0, AHORA, TZ) == 20);
        ok("hoy a las 5, siendo las 4:30 de la tarde: las 5 de la tarde", Recordatorios.sinDuda("hoy", 5, 0, AHORA, TZ) == 17);
        ok("a las 3 sin día, siendo las 4:30 de la tarde: mañana a las 3 de la tarde", Recordatorios.sinDuda("", 3, 0, AHORA, TZ) == 15 && Recordatorios.cuando("", 15, 0, AHORA, TZ) == t(2026, 12, 24, 15, 0));
        ok("«de la mañana» y «de la noche» como respuesta", Recordatorios.mananaOTarde("de la mañana", 8) == 8 && Recordatorios.mananaOTarde("en la noche", 8) == 20 && Recordatorios.mananaOTarde("de la tarde", 12) == 12 && Recordatorios.mananaOTarde("no sé", 8) == -1);

        // Completar lo que faltaba
        Recordatorios.Pedido p = new Recordatorios.Pedido(); p.texto = "llamar a Juan";
        ok("«¿cuándo?» → «mañana a las 3 de la tarde»", Recordatorios.completar(p, "mañana a las 3 de la tarde", AHORA, TZ) && p.dia.equals("manana") && p.hora == 15 && !p.duda);
        p = new Recordatorios.Pedido(); p.texto = "llamar a Juan";
        ok("«¿cuándo?» → «en una hora»", Recordatorios.completar(p, "en una hora", AHORA, TZ) && p.enSegundos == 3600);
        p = new Recordatorios.Pedido(); p.texto = "sacar la basura"; p.dia = "manana"; p.parte = "manana";
        ok("«¿a qué hora?» → «a las 7» con «por la mañana» ya dicho: sin duda", Recordatorios.completar(p, "a las 7", AHORA, TZ) && p.hora == 7 && !p.duda && p.dia.equals("manana"));
        p = new Recordatorios.Pedido(); p.texto = "pagar"; p.dia = "pasado";
        ok("«¿a qué hora?» → «tres y media»", Recordatorios.completar(p, "tres y media", AHORA, TZ) && p.hora == 3 && p.minuto == 30 && p.duda);
        p = new Recordatorios.Pedido(); p.texto = "pagar";
        ok("una respuesta sin tiempo no completa nada", !Recordatorios.completar(p, "abre whatsapp", AHORA, TZ) && !Recordatorios.completar(p, "", AHORA, TZ));

        // Lo que Nexa dice
        Recordatorios.R tarea = r("entregar una tarea", t(2026, 12, 24, 15, 0), false);
        ok("guardado: día, hora y qué", Recordatorios.guardado(tarea, AHORA, TZ, true, false).equals("Listo. Mañana a las 3:00 de la tarde te recuerdo: entregar una tarea."));
        Recordatorios.R ropa = r("sacar la ropa", AHORA + 3600000L, false);
        ok("guardado con «en una hora»: dice cuánto falta y la hora", Recordatorios.guardado(ropa, AHORA, TZ, false, false).equals("Listo. En 1 hora, a las 5:30 de la tarde, te recuerdo: sacar la ropa."));
        Recordatorios.R cita = r("cita con el odontólogo", t(2026, 12, 25, 10, 0), true);
        ok("guardado, una cita: avisa antes y a la hora", Recordatorios.guardado(cita, AHORA, TZ, true, false).equals("Listo. Cita con el odontólogo, pasado mañana a las 10:00 de la mañana. Te aviso una hora antes y a la hora."));
        ok("guardado, una cita en el calendario", Recordatorios.guardado(cita, AHORA, TZ, true, true).endsWith("Te aviso una hora antes y a la hora. También quedó en tu calendario."));
        ok("la cita suena primero una hora antes", cita.proximo() == t(2026, 12, 25, 9, 0));
        ok("el aviso previo dice cuánto falta y no pide respuesta", Recordatorios.suena(cita, t(2026, 12, 25, 9, 0), TZ, true).equals("En 1 hora: cita con el odontólogo, a las 10:00 de la mañana."));
        cita.previoDado = true;
        ok("tras el aviso previo, suena a la hora", cita.proximo() == t(2026, 12, 25, 10, 0));
        ok("a la hora pide «listo» o «en 10 minutos»", Recordatorios.suena(tarea, tarea.cuando, TZ, false).equals("Recordatorio: entregar una tarea. Di «listo», o «en 10 minutos» para más tarde."));
        tarea.sigue = tarea.cuando + 5 * 60000L;
        ok("sin respuesta, el próximo es a los 5 minutos", tarea.proximo() == tarea.cuando + 300000L);
        tarea.sigue = 0;
        ok("si se pasó con el teléfono apagado, lo dice", Recordatorios.paso(tarea, t(2026, 12, 24, 18, 0), TZ).equals("Con el teléfono apagado se pasó un recordatorio de hoy a las 3:00 de la tarde: entregar una tarea."));
        ok("borrado: dice cuál y ofrece deshacer", Recordatorios.borrado(tarea, AHORA, TZ).equals("Borré el de mañana a las 3:00 de la tarde: entregar una tarea. Di «deshacer» si no era ese."));
        ok("los días se dicen como se habla", Recordatorios.diaDicho(t(2026, 12, 23, 20, 0), AHORA, TZ).equals("hoy") && Recordatorios.diaDicho(t(2026, 12, 26, 9, 0), AHORA, TZ).equals("el sábado") && Recordatorios.diaDicho(t(2027, 1, 4, 8, 0), AHORA, TZ).equals("el 4 de enero"));

        // La agenda
        List<Recordatorios.R> todos = new ArrayList<>();
        ok("sin nada: lo dice", Recordatorios.agendaDicha(todos, "", AHORA, TZ).equals("No tienes recordatorios pendientes.") && Recordatorios.agendaDicha(todos, "manana", AHORA, TZ).equals("No tienes nada anotado para mañana."));
        todos.add(cita); todos.add(tarea); todos.add(r("pagar la luz", t(2026, 12, 24, 9, 0), false));
        ok("mañana: en orden, con la hora", Recordatorios.agendaDicha(todos, "manana", AHORA, TZ).equals("Mañana tienes 2 cosas: a las 9:00 de la mañana, pagar la luz; y a las 3:00 de la tarde, entregar una tarea."));
        ok("todo lo pendiente, por días", Recordatorios.agendaDicha(todos, "", AHORA, TZ).equals("Tienes 3 recordatorios: mañana a las 9:00 de la mañana, pagar la luz; a las 3:00 de la tarde, entregar una tarea; y pasado mañana a las 10:00 de la mañana, cita con el odontólogo."));
        ok("un día sin nada", Recordatorios.agendaDicha(todos, "hoy", AHORA, TZ).equals("No tienes nada anotado para hoy."));

        // Encontrar el que hay que borrar
        ok("«lo de la tarea» encuentra la tarea", Recordatorios.buscar(todos, "lo de la tarea") == tarea && Recordatorios.buscar(todos, "la tarea") == tarea);
        { java.util.List<Recordatorios.R> h = new java.util.ArrayList<>(); for (int[] x : new int[][] { { 17, 0 }, { 9, 30 }, { 21, 30 } }) { java.util.Calendar c = java.util.Calendar.getInstance(); c.set(java.util.Calendar.HOUR_OF_DAY, x[0]); c.set(java.util.Calendar.MINUTE, x[1]); Recordatorios.R r = new Recordatorios.R(); r.cuando = c.getTimeInMillis(); r.texto = "algo " + x[0]; h.add(r); }
            ok("«el de las 5» por la hora", Recordatorios.buscar(h, "las 5") == h.get(0)); ok("«las 9» son dos: pregunta", Recordatorios.buscar(h, "las 9") == null); ok("«las 9 de la noche»", Recordatorios.buscar(h, "las 9 de la noche") == h.get(2)); }
        ok("borra el de llamar a Rosa", String.valueOf(Ordenes.entender("borra el recordatorio de llamar a Rosa")).contains("recordatorio_quitar") && String.valueOf(Ordenes.entender("borra el recordatorio de las 5")).contains("\"recordatorio_quitar\",\"texto\":\"las 5"));
        ok("«el odontólogo» encuentra la cita", Recordatorios.buscar(todos, "el odontólogo") == cita);
        ok("«la luz» encuentra el pago", Recordatorios.buscar(todos, "la luz").texto.equals("pagar la luz"));
        ok("lo que no se parece a ninguno no borra nada", Recordatorios.buscar(todos, "el gimnasio") == null);
        todos.add(r("entregar otra tarea", t(2026, 12, 26, 9, 0), false));
        ok("si dos se parecen igual, no adivina", Recordatorios.buscar(todos, "la tarea") == null);
        List<Recordatorios.R> uno = new ArrayList<>(); uno.add(tarea);
        ok("con uno solo y sin decir cuál, es ese", Recordatorios.buscar(uno, "") == tarea);

        // Varios a la misma hora: se nombran todos y nunca se cierra uno que no nombró
        List<Recordatorios.R> pagos = varios("pagar la luz", "pagar el arriendo"), cosas = varios("tomar la pastilla", "sacar la basura"), mixtos = varios("pagar la luz", "tomar la pastilla"), solo = varios("pagar la luz"), tres = varios("pagar la luz", "pagar el arriendo", "pagar internet"), pastillas = varios("tomar la pastilla azul", "tomar la pastilla blanca");
        dice("los nombra", Recordatorios.suenan(pagos) + Recordatorios.contestar(pagos), "Recordatorio: pagar la luz y pagar el arriendo. Di «ya lo pagué» con el nombre, «los dos», o «en 10 minutos» para más tarde.");
        dice("los nombra, sin pagos", Recordatorios.suenan(cosas) + Recordatorios.contestar(cosas), "Recordatorio: tomar la pastilla y sacar la basura. Di «listo», o «en 10 minutos» para más tarde.");
        dice("mixtos", Recordatorios.contestar(mixtos), " Di «listo» con el nombre, «los dos», o «en 10 minutos» para más tarde.");
        dice("pregunta cuál", Recordatorios.cual(pagos), "¿Cuál pagaste: la luz, el arriendo, o los dos?"); dice("pregunta cuál, tres", Recordatorios.cual(tres), "¿Cuál pagaste: la luz, el arriendo, internet, o todos?"); dice("pregunta cuál, mixtos", Recordatorios.cual(mixtos), "¿Cuál ya hiciste: pagar la luz, tomar la pastilla, o los dos?");
        for (String s : new String[] { "ya lo pagué", "listo", "sí", "ya", "ya pagué", "ya está pago", "gracias" }) contesta(pagos, s, "cual");
        for (String s : new String[] { "ya pagué la luz", "la luz", "Listo, la luz", "nexa, ya pagué la luz", "solo la luz", "ya pagué la luz, el arriendo no", "ya pagué la luz pero el arriendo no" }) contesta(pagos, s, "listo:pagar la luz");
        for (String s : new String[] { "los dos", "las dos", "ya pagué los dos", "ya los pagué todos", "ya pagué todo", "ambos", "la luz y el arriendo", "ya pagué el arriendo y la luz" }) contesta(pagos, s, "listo:pagar la luz,pagar el arriendo");
        for (String s : new String[] { "", "prende la luz", "apaga la luz", "abre WhatsApp", "todos menos la luz", "qué rico el almuerzo", "pon la luz en 50" }) contesta(pagos, s, "");
        for (String s : new String[] { "no", "ninguno", "todavía no", "no los dos", "todavía no pagué todo", "no he pagado la luz" }) contesta(pagos, s, "ninguno");
        for (String s : new String[] { "la luz y el arriendo no" }) contesta(pagos, s, "cual");
        contesta(pagos, "ya pagué el agua", "otro"); contesta(solo, "ya pagué el agua", "otro"); contesta(solo, "ya pagué la luz", "listo:pagar la luz"); contesta(solo, "ya lo pagué", "listo:pagar la luz"); contesta(solo, "listo", "listo:pagar la luz"); contesta(solo, "no", "");
        contesta(pagos, "en 10 minutos", "luego:pagar la luz,pagar el arriendo"); contesta(pagos, "la luz en una hora", "luego:pagar la luz"); contesta(pagos, "los dos en media hora", "luego:pagar la luz,pagar el arriendo"); contesta(pagos, "ya pagué en el banco", "cual");
        contesta(cosas, "listo", "listo:tomar la pastilla,sacar la basura"); contesta(cosas, "ya tomé la pastilla", "listo:tomar la pastilla"); contesta(cosas, "la basura", "listo:sacar la basura");
        contesta(mixtos, "ya lo pagué", "listo:pagar la luz"); contesta(mixtos, "listo", "cual"); contesta(mixtos, "ya tomé la pastilla", "listo:tomar la pastilla"); contesta(pastillas, "ya tomé la pastilla", "cual"); contesta(pastillas, "la azul", "listo:tomar la pastilla azul"); List<Recordatorios.R> luces = varios("pagar la luz", "pagar la luz del local"); contesta(luces, "la luz", "listo:pagar la luz"); contesta(luces, "ya pagué la luz", "cual"); contesta(luces, "la del local", "listo:pagar la luz del local"); contesta(tres, "la luz y el internet", "listo:pagar la luz,pagar internet");

        // Cuando suena: «listo» o «en 10 minutos»
        int[] min = new int[1];
        ok("«listo», «ya», «gracias»", Recordatorios.respuesta("listo", min).equals("listo") && Recordatorios.respuesta("ya lo hice", min).equals("listo") && Recordatorios.respuesta("nexa, listo", min).equals("listo") && Recordatorios.respuesta("gracias", min).equals("listo"));
        ok("«en 10 minutos»", Recordatorios.respuesta("en 10 minutos", min).equals("luego") && min[0] == 10);
        ok("«en media hora», «en una hora»", Recordatorios.respuesta("en media hora", min).equals("luego") && min[0] == 30 && Recordatorios.respuesta("recuérdamelo en una hora", min).equals("luego") && min[0] == 60);
        ok("«más tarde» sin decir cuánto: 10 minutos", Recordatorios.respuesta("más tarde", min).equals("luego") && min[0] == 10 && Recordatorios.respuesta("ahorita no", min).equals("luego") && min[0] == 10);
        ok("otra cosa no es una respuesta", Recordatorios.respuesta("abre whatsapp", min).isEmpty() && Recordatorios.respuesta("", min).isEmpty() && Recordatorios.respuesta("que rico el almuerzo", min).isEmpty());

        ok("nunca «de el»", Recordatorios.de("el 4 de diciembre").equals("del 4 de diciembre") && Recordatorios.de("hoy").equals("de hoy") && Recordatorios.de("el lunes").equals("del lunes") && Recordatorios.de("cada mes, el 24").equals("de cada mes, el 24"));
        System.out.println("Recordatorios: " + bien + " bien · " + mal + " mal");
        if (mal > 0) System.exit(1);
    }
}
