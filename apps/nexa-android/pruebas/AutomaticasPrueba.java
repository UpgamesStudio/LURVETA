package com.lurveta.nexa;

// Prueba de las rutinas que arrancan solas (Automaticas.java), dichas como habla la gente: al revés, enredadas y con errores.
public class AutomaticasPrueba {
    static int bien = 0, mal = 0;
    static void ok(String que, boolean v, Object d) { if (v) bien++; else { mal++; System.out.println("  ✗ " + que + "  → " + d); } }
    static void es(String cuando, String paso, String... frases) { for (String f : frases) { String r = Ordenes.entender(f); ok(f, r != null && r.contains("\"tipo\":\"auto_crear\",\"cuando\":\"" + cuando + "\"") && r.contains(paso), r); } }
    static void trae(String frase, String... cosas) { String r = Ordenes.entender(frase); for (String c : cosas) ok(frase + " trae " + c, r != null && r.contains(c), r); }
    static void no(String... frases) { for (String f : frases) { String r = Ordenes.entender(f); ok("no: " + f, r == null || !r.contains("auto_"), r); } }
    static final String MUS = "musica", LEE = "mensajes", AG = "agenda", BR = "brillo", VOL = "volumen", DI = "\\\"tipo\\\":\\\"decir\\\"";

    public static void main(String[] a) {
        // A una hora, todos los días o algunos
        es("hora:06:00:dia", AG, "todos los días a las 6, léeme la agenda", "léeme la agenda todos los días a las 6", "a las 6 todos los días léeme la agenda", "cada día a las 6 de la mañana dime qué tengo hoy", "quiero que todos los días a las 6 me leas la agenda", "todas las mañanas a las 6 léeme la agenda", "todas las mañanas a las seis dime qué tengo pendiente", "nexa todos los días a las 6 léeme la agenda por favor", "léeme la agenda a diario a las 6 de la mañana", "diario a las 6 am léeme la agenda");
        es("hora:06:30:dia", LEE, "todos los días a las 6:30 léeme los mensajes", "todos los días a las seis y media léeme los mensajes", "léeme los mensajes cada mañana a las 6 y media", "cada día tipo 6 y 30 léeme los mensajes");
        es("hora:23:00:dia", BR, "cada noche a las 11 baja el brillo", "baja el brillo todas las noches a las 11", "todos los días a las 11 de la noche bájale al brillo", "todas las noches a las once baja el brillo", "a las 11 pm todos los días baja el brillo", "a las 11 de la noche siempre baja el brillo");
        es("hora:22:00:dia", VOL, "todos los días a las 10 de la noche silencia el celular", "silencia el celular todas las noches a las 10", "por las noches a las 10 pon el celular en silencio", "cada noche a eso de las 10 ponte en silencio");
        es("hora:07:00:semana:lunes,martes,miercoles,jueves,viernes", MUS, "de lunes a viernes a las 7 pon mi música", "entre semana a las 7 pon mi música", "pon mi música a las 7 de lunes a viernes", "entre semana a las 7 de la mañana ponme mi música");
        es("hora:09:00:semana:sabado,domingo", MUS, "los fines de semana a las 9 pon mi música", "pon mi música los fines de semana a las 9");
        es("hora:08:00:semana:lunes", AG, "los lunes a las 8 dime qué tengo hoy", "todos los lunes a las 8 léeme la agenda", "cada lunes a las 8 de la mañana léeme la agenda");
        es("hora:20:00:semana:martes,jueves", MUS, "los martes y jueves a las 8 de la noche pon mi música", "pon mi música los martes y los jueves a las 8 de la noche", "martes y jueves a las 8 de la noche pon mi música");
        es("hora:12:00:dia", LEE, "todos los días al mediodía léeme los mensajes", "léeme los mensajes todos los días al medio día");

        // Al despertar
        es("despertar", AG, "cuando me despierte léeme la agenda", "léeme la agenda cuando me despierte", "al despertar dime qué tengo hoy", "apenas me levante dime qué tengo hoy", "cuando me levante léeme la agenda", "todas las mañanas léeme la agenda", "por las mañanas dime qué tengo pendiente", "en las mañanas léeme la agenda", "al levantarme léeme la agenda", "dime qué tengo hoy apenas me levante", "cuando me despierto dime qué tengo hoy", "cada mañana dime qué tengo hoy", "al despertarme cuéntame el día", "cuando me despierte cuéntame del día", "apenas abra los ojos léeme la agenda", "cuando me pare de la cama dime qué tengo hoy", "después de levantarme léeme la agenda", "una vez que me despierte léeme la agenda");
        es("despertar", LEE, "cuando me despierte léeme lo que llegó de noche", "al despertar léeme los mensajes", "léeme los mensajes cuando me levante", "cuando me levante léeme los mensajes que llegaron anoche", "cada vez que me despierte léeme los mensajes", "en cuanto me levante léeme los mensajes", "siempre que me levante léeme los mensajes", "quiero que al despertar me leas los mensajes", "crea una rutina que cuando me despierte lea los mensajes", "apenas me despierte pon mi música y léeme los mensajes", "al despertar cuéntame del día");
        trae("al despertar léeme la agenda y los mensajes", "agenda"); trae("cuando me despierte cuéntame del día", "agenda", "mensajes");

        // Al dormir
        es("dormir", BR, "cuando me vaya a dormir baja el brillo", "baja el brillo cuando me vaya a dormir", "al dormir baja el brillo", "cuando me acueste baja el brillo y silencia el celular", "antes de dormir baja el brillo", "cuando me voy a acostar baja el brillo", "todas las noches baja el brillo", "por las noches bájale al brillo", "al acostarme silencia el celular y baja el brillo", "apenas me acueste baja el brillo", "cada vez que me vaya a dormir baja el brillo", "cuando me duerma baja el brillo", "cuando vaya a la cama baja el brillo", "baja el brillo antes de acostarme", "cada noche bájale el brillo");
        es("dormir", VOL, "cuando me vaya a dormir silencia el celular", "silencia el celular cuando me acueste", "al dormir pon el celular en silencio", "cuando me vaya a dormir ponte en silencio", "ponlo en silencio cuando me acueste", "antes de dormir silencia todo", "todas las noches silencia el celular", "cuando me vaya a acostar silencia el celular, baja el brillo y revisa que haya alarma", "apenas me duerma silencia el celular", "en las noches silencia el celular");
        es("dormir", "revisar", "cuando me vaya a dormir revisa que haya alarma", "al dormir revisa que la alarma esté puesta", "al acostarme mira que esté cargando", "antes de dormir revisa que haya alarma y que esté cargando", "cuando me acueste fíjate si puse la alarma", "revisa que tenga alarma cuando me vaya a dormir");
        trae("al dormir silencia el celular, baja el brillo, revisa que haya alarma y que esté cargando", VOL, BR, "\\\"que\\\":\\\"alarma\\\"", "\\\"que\\\":\\\"carga\\\"");

        for (String f : new String[] { "al dormir silencia el celular", "cuando me vaya a dormir ponte en silencio", "al llegar al trabajo pon el celular en silencio", "antes de dormir silencia todo" }) trae(f, "\\\"todo\\\":\\\"si\\\"");
        ok("lo que se le dijo a mano sigue igual", !Ordenes.entender("silencia el celular").contains("todo"), Ordenes.entender("silencia el celular"));

        // Audífonos
        es("con:audifonos", MUS, "cuando conecte los audífonos pon mi música", "pon mi música cuando conecte los audífonos", "al conectar los audífonos pon mi música", "cuando me ponga los audífonos pon mi música", "cada vez que conecte los audífonos ponme mi música", "apenas conecte los audis pon mi música", "cuando conecte los auriculares pon música", "con los audífonos puestos pon mi música", "ponme música cuando me ponga los audífonos", "siempre que conecte los audífonos pon Spotify y pon mi música", "cuando conecte mis audífonos bluetooth pon mi música", "cuando conecto los audífonos pon mi música", "al ponerme los audífonos pon mi música", "cuando conecte el manos libres pon mi música", "cuando conecte el parlante pon música", "en cuanto me ponga los audífonos pon mi música en Spotify", "si conecto los audífonos pon mi música", "cuando use los audífonos pon mi música", "cuando conecte unos audífonos pon música", "cuando enchufe los audífonos pon mi música");
        es("con:audifonos", LEE, "cuando conecte los audífonos léeme los mensajes", "léeme los mensajes cuando conecte los audífonos", "al conectar los audífonos pon mi música y léeme los mensajes", "cada vez que me ponga los audífonos léeme los mensajes", "cuando me ponga los audífonos lee mis mensajes", "quiero que cuando conecte los audífonos me leas los mensajes", "cada que conecte los audífonos léeme los mensajes");
        es("sin:audifonos", "media", "cuando desconecte los audífonos pausa la música", "al quitarme los audífonos pausa la música", "pausa la música cuando me quite los audífonos", "cuando me quite los audífonos para la música");

        // Carro
        es("con:carro", MUS, "cuando me suba al carro pon mi música", "pon mi música cuando me suba al carro", "al subirme al carro pon mi música", "cuando conecte el carro pon mi música", "en el carro pon mi música", "cuando esté en el carro pon mi música", "cuando esté manejando pon mi música", "cada vez que me monte al carro pon mi música", "cuando conecte el bluetooth del carro pon mi música", "apenas prenda el carro pon mi música", "cuando vaya manejando pon música", "pon música cuando esté en la moto", "cuando me monte en la moto pon mi música", "cuando entre al carro pon mi música", "si estoy manejando pon mi música");
        es("con:carro", LEE, "cuando esté manejando léeme los mensajes", "en el carro léeme los mensajes", "léeme los mensajes cuando vaya manejando", "cuando me suba al carro léeme los mensajes y pon mi música", "al manejar léeme los mensajes", "cada vez que conduzca léeme los mensajes", "cuando vaya en el carro léeme los mensajes");
        es("con:carro", "Waze", "cuando me suba al carro abre Waze", "abre Waze cuando me suba al carro", "al subirme al carro abre Waze");
        es("sin:carro", "media", "cuando me baje del carro pausa la música", "al bajarme del carro pausa la música");

        // Cargador
        es("con:cargador", BR, "cuando lo ponga a cargar baja el brillo", "al ponerlo a cargar baja el brillo", "cuando conecte el cargador baja el brillo", "baja el brillo cuando ponga el celular a cargar");
        es("sin:cargador", BR, "cuando quite el cargador sube el brillo", "al desconectar el cargador sube el brillo", "cuando lo desconecte del cargador sube el brillo");

        // Llegar y salir
        es("llega:casa", DI, "cuando llegue a casa recuérdame sacar la basura", "recuérdame sacar la basura cuando llegue a casa", "recuérdame sacar la basura al llegar a casa", "al llegar a casa acuérdame de llamar al banco", "apenas llegue a la casa recuérdame regar las matas", "cuando llegue a mi casa avísame que tengo que lavar", "que no se me olvide sacar la carne cuando llegue a casa", "cuando esté en la casa recuérdame la ropa", "en cuanto llegue a casa recuérdame tomar la pastilla", "cuando entre a la casa recuérdame cerrar la ventana");
        es("llega:casa", "", "cuando llegue a casa prende el wifi", "prende el wifi cuando llegue a casa", "al llegar a la casa prende el wifi", "cada vez que llegue a casa sube el volumen", "cuando llego a casa pon mi música", "pon mi música apenas llegue a casa", "siempre que llegue a casa prende el wifi", "al entrar a la casa pon mi música");
        es("llega:trabajo", VOL, "cuando llegue al trabajo silencia el celular", "al llegar al trabajo ponte en silencio", "silencia el celular cuando llegue al trabajo", "apenas llegue al trabajo silencia el celular", "cuando entre al trabajo pon el celular en silencio");
        es("llega:gym", MUS, "cuando llegue al gym pon mi música", "al llegar al gimnasio pon mi música", "pon mi música cuando llegue al gimnasio");
        es("sale:casa", "", "cuando salga de la casa apaga el wifi", "apaga el wifi cuando salga de casa", "al salir de casa recuérdame las llaves", "cuando me vaya de la casa apaga el wifi", "apenas salga de mi casa recuérdame llevar la sombrilla");
        es("sale:trabajo", LEE, "cuando salga del trabajo léeme los mensajes", "al salir del trabajo léeme los mensajes", "léeme los mensajes cuando salga del trabajo");
        trae("cuando llegue a casa recuérdame sacar la basura", "\"una\":\"1\"", "Sacar la basura"); trae("siempre que llegue a casa recuérdame cerrar la puerta", "Cerrar la puerta");
        ok("siempre no es una sola vez", !Ordenes.entender("siempre que llegue a casa recuérdame cerrar la puerta").contains("\"una\""), "");

        // Escribir o llamar se guarda, pero siempre pide el sí
        for (String f : new String[] { "cuando salga del trabajo escríbele a mamá que ya voy", "al salir del trabajo dile a mamá que ya voy", "cuando llegue a casa escríbele a Nati que ya llegué", "avísale a mamá cuando llegue a casa", "cada vez que llegue a casa avísale a mamá", "todos los días a las 7 de la noche llama a mamá", "al llegar a casa llama a mamá" }) trae(f, "auto_crear", "\"pide\":\"1\"");
        trae("avísale a mamá cuando llegue a casa", "Ya llegué\\\"", "\"una\":\"1\""); trae("avísale a mamá cuando salga del trabajo", "Ya salí del trabajo");
        // Lo que nunca se guarda: se dice que no
        for (String f : new String[] { "todos los días a las 6 apaga el celular", "cuando llegue a casa publica musica.apk", "todas las noches a las 11 borra todas mis rutinas" }) { String r = Ordenes.entender(f); ok("nunca: " + f, r == null || !r.contains("auto_crear"), r); }

        // Ver, pausar y borrar
        ok("sin nada guardado, «borra la de los audífonos» no es de aquí", Ordenes.entender("borra la de los audífonos") == null || !Ordenes.entender("borra la de los audífonos").contains("auto_"), Ordenes.entender("borra la de los audífonos"));
        no("me voy a dormir", "hasta mañana");
        { java.util.List<Automaticas.A> l = new java.util.ArrayList<>(); for (String c : new String[] { "con:audifonos", "con:carro", "hora:06:00:dia", "llega:casa", "despertar", "dormir" }) { Automaticas.A x = new Automaticas.A(); x.cuando = c; x.pasos = c.startsWith("con:a") ? "[{\"tipo\":\"musica\",\"mias\":\"si\"},{\"tipo\":\"mensajes\",\"modo\":\"leer\"}]" : "[{\"tipo\":\"agenda\"}]"; l.add(x); } Automaticas.cargadas = l; }
        for (String f : new String[] { "me voy a dormir", "ya me voy a acostar", "bueno me voy a dormir", "listo, me voy a dormir" }) trae(f, "auto_ya", "dormir");
        ok("lista", Automaticas.todas(Automaticas.cargadas.subList(0, 1)).equals("Hago una cosa sola: al conectar los audífonos, poner tu música y leerte los mensajes. Para quitar una, dime cuál: «borra la de los audífonos»."), Automaticas.todas(Automaticas.cargadas.subList(0, 1)));
        for (Automaticas.A x : Automaticas.cargadas) { String t = Automaticas.todas(java.util.Collections.singletonList(x)), f = t.substring(t.lastIndexOf('«') + 1, t.lastIndexOf('»')), r = Ordenes.entender(f); ok("lo que propone se entiende: " + f, r != null && r.contains("auto_cambia") && x.cuando.startsWith(r.replaceAll(".*\"cuando\":\"([^\"]*)\".*", "$1")), r); }
        for (String f : new String[] { "qué haces sola", "qué haces tú sola", "mis rutinas automáticas", "cuáles son mis rutinas automáticas", "qué cosas haces sin que te lo pida", "dime las automáticas", "qué rutinas automáticas tengo" }) trae(f, "auto_lista");
        trae("borra la de los audífonos", "auto_cambia", "borrar", "con:audifonos"); trae("quita la rutina de los audífonos", "borrar", "con:audifonos"); trae("apaga la automática del carro", "apagar", "con:carro"); trae("pausa lo de los audífonos", "apagar", "con:audifonos"); trae("prende la rutina del carro", "prender", "con:carro"); trae("borra la de las 6", "hora:06:00"); trae("borra lo de llegar a casa", "llega:casa"); trae("quita la de despertarme", "despertar");

        // Lo que no es de esto
        no("el sábado a las 7 y media pon música", "el lunes a las 8 llama a mamá", "este viernes a las 9 pon mi música", "pausa la música", "quita la música", "apaga la linterna", "apaga lo que está sonando", "borra el recordatorio de las 6", "quita la alarma de las 6", "cuando llegue el domicilio avísame", "cómo era lo de los audífonos", "pon mi música", "léeme los mensajes", "avísame cuando la batería llegue a 30", "avísame cuando la batería llegue al 80 por ciento", "dile a mamá que le aviso cuando llegue a casa", "dile a Nati que me llame cuando salga del trabajo", "escríbele a mamá que cuando llegue a casa la llamo", "cuando diga modo clase silencia y baja el brillo", "recuérdame pagar Railway el 24 de cada mes", "recuérdame tomar la pastilla todos los días a las 8", "todos los días a las 6 recuérdame ir al gym", "pon una alarma todos los días a las 6",
            "a las 6 llama a mamá", "mañana a las 6 pon mi música", "buenas noches", "buenos días", "cuándo llega el pedido", "cuándo salió la película", "qué hago cuando me despierto con dolor de cabeza", "cómo conecto los audífonos", "desconecta los audífonos", "cuando puedas léeme los mensajes", "cuando termine la canción qué sigue", "cuánto falta para llegar a casa", "llévame a casa", "estoy en el carro", "ya llegué a casa", "no me puedo dormir", "avísame si me escribe mamá", "avísame cuando mamá me escriba", "borra la rutina buenas noches", "abre el mapa cuando puedas", "cuando sea rico voy a viajar", "si llueve qué hago", "avísame cuando mamá llegue a casa");

        // Decirlo
        String[][] dice = { { "despertar", "Al despertar" }, { "con:audifonos", "Al conectar los audífonos" }, { "con:carro", "En el carro" }, { "llega:casa", "Al llegar a la casa" }, { "llega:trabajo", "Al llegar al trabajo" }, { "llega:oficina", "Al llegar a la oficina" }, { "llega:gym", "Al llegar al gym" }, { "llega:universidad", "Al llegar a la universidad" }, { "sale:casa", "Al salir de la casa" }, { "sale:trabajo", "Al salir del trabajo" }, { "sale:oficina", "Al salir de la oficina" },
            { "hora:06:00:dia", "Todos los días, a las 6:00 de la mañana" }, { "hora:07:00:semana:lunes,martes,miercoles,jueves,viernes", "De lunes a viernes, a las 7:00 de la mañana" }, { "hora:09:00:semana:sabado,domingo", "Los fines de semana, a las 9:00 de la mañana" }, { "hora:20:00:semana:martes,jueves", "Los martes y jueves, a las 8:00 de la noche" }, { "hora:08:00:semana:lunes,miercoles,sabado", "Los lunes, miércoles y sábados, a las 8:00 de la mañana" } };
        for (String[] d : dice) ok("dice " + d[0], Automaticas.dicho(d[0], false).equals(d[1]), Automaticas.dicho(d[0], false));
        ok("una vez", Automaticas.dicho("llega:casa", true).equals("La próxima vez que llegues a la casa"), Automaticas.dicho("llega:casa", true));
        trae("cuando conecte los audífonos haz un truco", "Lo que no entendí");

        { Automaticas.A x = new Automaticas.A(); x.cuando = "llega:casa"; x.pide = true; x.una = true; x.pasos = "[{\"tipo\":\"whatsapp\",\"contacto\":\"mamá\",\"texto\":\"Ya llegué a casa\"}]";
          ok("cuenta", Automaticas.cuenta(x).equals("La próxima vez que llegues a la casa voy a escribirle a mamá «Ya llegué a casa». Te pregunto cada vez antes de escribir."), Automaticas.cuenta(x));
          ok("pregunta", Automaticas.pregunta(x.pasos).equals("¿Le escribo a mamá «Ya llegué a casa»?"), Automaticas.pregunta(x.pasos)); }
        String[][] pasa = { { "con:audifonos", "Conectaste los audífonos" }, { "llega:casa", "Llegaste a la casa" }, { "llega:trabajo", "Llegaste al trabajo" }, { "sale:trabajo", "Saliste del trabajo" }, { "sale:casa", "Saliste de la casa" }, { "hora:06:00:dia", "Son las 6:00 de la mañana" }, { "hora:13:00:dia", "Es la 1:00 de la tarde" } };
        for (String[] d : pasa) ok("pasó " + d[0], Automaticas.paso(d[0]).equals(d[1]), Automaticas.paso(d[0]));

        // Cambiar algo antes de guardar
        String dos = "[{\"tipo\":\"musica\",\"mias\":\"si\"},{\"tipo\":\"mensajes\",\"modo\":\"leer\"}]";
        for (String f : new String[] { "mejor sin los mensajes", "sin los mensajes", "quita los mensajes", "no, sin lo de los mensajes", "sí pero sin los mensajes", "quítale los mensajes", "mejor no me leas los mensajes" }) ok(f, "[{\"tipo\":\"musica\",\"mias\":\"si\"}]".equals(Automaticas.corrige(dos, f)), Automaticas.corrige(dos, f));
        for (String f : new String[] { "y también baja el brillo", "también bájale al brillo", "agrégale que baje el brillo", "sí y además baja el brillo", "súmale bajar el brillo" }) { String r = Automaticas.corrige(dos, f); ok(f, r != null && r.contains("brillo") && r.contains("mensajes"), r); }
        ok("si no queda nada, vacío", "".equals(Automaticas.corrige("[{\"tipo\":\"mensajes\",\"modo\":\"leer\"}]", "sin los mensajes")), "");
        for (String f : new String[] { "sí", "no", "guárdala", "sin el brillo", "qué hora es", "y también escríbele a mamá que hola", "no gracias" }) ok("no corrige: " + f, Automaticas.corrige(dos, f) == null, Automaticas.corrige(dos, f));

        // Lo que se ve en la lámina 12
        String[][] ve = { { "con:audifonos", "Conectes los audífonos" }, { "despertar", "Te despiertes" }, { "dormir", "Te vayas a dormir" }, { "con:carro", "Te subas al carro" }, { "llega:casa", "Llegues a la casa" }, { "llega:trabajo", "Llegues al trabajo" }, { "sale:trabajo", "Salgas del trabajo" }, { "hora:06:00:dia", "Sean las 6 a. m., cada día" }, { "hora:13:05:semana:lunes", "Sea la 1:05 p. m., los lunes" }, { "hora:07:30:semana:lunes,martes,miercoles,jueves,viernes", "Sean las 7:30 a. m., de lunes a viernes" } };
        for (String[] d : ve) ok("pieza " + d[0], Automaticas.pieza(d[0]).equals(d[1]), Automaticas.pieza(d[0]));
        ok("hago", Automaticas.hago(dos, "con:audifonos").equals(java.util.Arrays.asList("Pongo tu música", "Leo los mensajes")), Automaticas.hago(dos, "con:audifonos"));
        String[][] fr = { { "despertar", "[{\"tipo\":\"agenda\",\"dia\":\"hoy\"},{\"tipo\":\"mensajes\"}]", "Leo tu agenda y los mensajes de la noche" }, { "con:audifonos", "[{\"tipo\":\"musica\",\"mias\":\"si\"}]", "Pongo tu música" }, { "llega:casa", "[{\"tipo\":\"decir\",\"texto\":\"Sacar la basura\"}]", "Te recuerdo sacar la basura" },
            { "dormir", "[{\"tipo\":\"volumen\",\"nivel\":\"0\"},{\"tipo\":\"brillo\",\"direccion\":\"bajar\"},{\"tipo\":\"revisar\",\"que\":\"alarma\"}]", "Silencio, brillo bajo y reviso la alarma" }, { "con:carro", "[{\"tipo\":\"abrir_app\",\"app\":\"Waze\"},{\"tipo\":\"ajuste\",\"cual\":\"wifi\",\"estado\":\"apagar\"}]", "Abro Waze y apago el wifi" } };
        for (String[] d : fr) ok("frase " + d[2], Automaticas.frase(d[1], d[0]).equals(d[2]), Automaticas.frase(d[1], d[0]));
        ok("nota con algo que tiene", Automaticas.nota(dos, false).equals("Di «mejor sin los mensajes» o toca una pieza para cambiarla."), Automaticas.nota(dos, false));
        for (String[] d : fr) { String n = Automaticas.nota(d[1], false), q = n.substring(n.indexOf('«') + 1, n.indexOf('»')); String r = Automaticas.corrige(d[1], q); ok("lo que propone cambiar se entiende: " + q, r != null && !r.isEmpty(), r); }
        for (String f : new String[] { "cambiar algo", "cámbiale algo", "cambiar", "no, cámbiala", "quiero cambiarle una cosa", "espera, cambia algo", "pero cámbiale algo", "déjame cambiarla" }) ok("quiere cambiar: " + f, Automaticas.quiereCambiar(f), "");
        for (String f : new String[] { "cambia la canción", "sí", "cambiar el brillo", "cambia a oscuro" }) ok("no es cambiarla: " + f, !Automaticas.quiereCambiar(f), "");
        String[][] oc = { { "con:audifonos", "mejor cuando me suba al carro", "con:carro" }, { "con:audifonos", "no, mejor al llegar a la casa", "llega:casa" }, { "despertar", "que sea al dormir", "dormir" }, { "hora:06:00:dia", "mejor a las 7", "hora:07:00:dia" }, { "hora:06:00:dia", "que sea a las 5 y media", "hora:05:30:dia" }, { "hora:20:00:semana:lunes", "mejor a las 9", "hora:21:00:semana:lunes" }, { "hora:20:00:dia", "a las 7 de la mañana", "hora:07:00:dia" }, { "con:audifonos", "cuando me quite los audífonos", "sin:audifonos" }, { "llega:casa", "no, cuando salga del trabajo", "sale:trabajo" }, { "dormir", "pero cuando me despierte", "despertar" } };
        for (String[] d : oc) ok("otro momento: " + d[1], d[2].equals(Automaticas.otroCuando(d[0], d[1])), Automaticas.otroCuando(d[0], d[1]));
        for (String f : new String[] { "sí", "no", "guárdala", "mejor sin los mensajes", "y también baja el brillo", "qué hora es", "pon mi música cuando me suba al carro", "no gracias", "a las 6 llama a mamá" }) for (String c : new String[] { "con:audifonos", "hora:06:00:dia" }) ok("no cambia el momento: " + f, Automaticas.otroCuando(c, f) == null, Automaticas.otroCuando(c, f));

        // Lugares: entra cerca, sale lejos, y lo impreciso no cuenta
        ok("cerca", Automaticas.dentro(80, 20) == 1, ""); ok("a 200 m sigue como estaba", Automaticas.dentro(200, 20) == -1, ""); ok("lejos", Automaticas.dentro(400, 20) == 0, ""); ok("impreciso no cuenta", Automaticas.dentro(50, 900) == -1, ""); ok("lejos pero impreciso no saca", Automaticas.dentro(500, 300) == -1, "");
        double mt = Automaticas.metros(4.7110, -74.0721, 4.7120, -74.0721); ok("metros", mt > 105 && mt < 117, mt);

        // La próxima vez de una hora
        java.util.TimeZone tz = java.util.TimeZone.getTimeZone("America/Bogota"); java.util.Calendar c = java.util.Calendar.getInstance(tz); c.clear(); c.set(2026, 11, 25, 16, 0);       // viernes, 4 de la tarde
        long ah = c.getTimeInMillis();
        ok("mañana a las 6", Automaticas.proxima("hora:06:00:dia", ah, tz) - ah == 14 * 3600000L, ""); ok("hoy a las 11 pm", Automaticas.proxima("hora:23:00:dia", ah, tz) - ah == 7 * 3600000L, "");
        ok("lunes a viernes: el lunes", Automaticas.proxima("hora:07:00:semana:lunes,martes,miercoles,jueves,viernes", ah, tz) - ah == (15 + 48) * 3600000L, ""); ok("fines de semana: mañana", Automaticas.proxima("hora:09:00:semana:sabado,domingo", ah, tz) - ah == 17 * 3600000L, "");
        ok("los viernes a esta hora: en una semana", Automaticas.proxima("hora:16:00:semana:viernes", ah, tz) - ah == 7 * 86400000L, "");
        ok("de noche", Automaticas.deNoche(22) && Automaticas.deNoche(2) && !Automaticas.deNoche(15) && !Automaticas.deNoche(6), "");

        // Al hablar no hay comas: dos órdenes pegadas son dos, y ninguna se pierde
        String[][] pegadas = { { "silencia el celular baja el brillo", "volumen|brillo" }, { "prende la linterna baja el brillo", "linterna|brillo" }, { "sube el volumen a 50 baja el brillo prende la linterna", "volumen|brillo|linterna" }, { "baja el brillo y prende la linterna", "brillo|linterna" }, { "pon música sube el volumen", "music|volumen" },
            { "al dormir silencia el celular baja el brillo y revisa que haya alarma y que este cargando", "volumen|todo|brillo|alarma|carga" }, { "cuando conecte los audífonos pon mi música sube el volumen léeme los mensajes", "volumen|mensajes" } };
        for (String[] pg : pegadas) { String pp = Ordenes.entender(pg[0]); boolean si = pp != null; for (String q : pg[1].split("\\|")) si &= pp != null && pp.contains(q); ok("pegadas: «" + pg[0] + "»", si, pp); }
        for (String s : new String[] { "dile a Nati baja el volumen prende la linterna", "pon la canción sube el volumen", "cuando conecte los audífonos baja el brillo", "baja el brillo" }) ok("no se parte: " + s, Ordenes.pegadas(s).equals(s), Ordenes.pegadas(s));
        // El plan terminó: se pausan sin borrarlas, se dice una vez y vuelven solas al renovar; las de asistencia siguen
        java.util.List<Automaticas.A> hay = new java.util.ArrayList<>();
        for (String s : new String[] { "volumen:0|brillo:20", "musica:mi lista", "lectura:grande", "mensajes:leer", "linterna:si|agenda:hoy" }) { String[] q = s.split("\\|"); StringBuilder b = new StringBuilder("["); for (String z : q) b.append(b.length() > 1 ? "," : "").append("{\"tipo\":\"").append(z.split(":")[0]).append("\",\"accion\":\"").append(z.split(":")[1]).append("\"}"); Automaticas.A x = new Automaticas.A(); x.pasos = b.append("]").toString(); hay.add(x); }
        for (String p : new String[] { "premium", "avanzado" }) ok("con " + p + " van todas", Automaticas.van(hay, p).size() == 5 && !Automaticas.avisaPausa(p, false, false), "");
        java.util.List<Automaticas.A> van = Automaticas.van(hay, "gratis");
        ok("vencido: siguen las de asistencia y no las otras", van.size() == 3 && !van.contains(hay.get(0)) && !van.contains(hay.get(1)), van.size()); ok("vencido: no se borra ninguna", hay.size() == 5, "");
        java.util.List<Automaticas.A> ya = Automaticas.aparta(hay, true), esperan = Automaticas.aparta(hay, false);
        ok("servidor lento o caído: las de asistencia salen antes de preguntarle", ya.equals(java.util.Arrays.asList(hay.get(2), hay.get(3), hay.get(4))), ya.size());
        ok("cada una sale por un solo lado", ya.size() + esperan.size() == hay.size() && java.util.Collections.disjoint(ya, esperan), "");
        ok("las que esperan dependen del plan", Automaticas.van(esperan, "premium").equals(esperan) && Automaticas.van(esperan, "gratis").isEmpty() && Automaticas.van(esperan, "").isEmpty(), "");
        java.util.List<Automaticas.A> luego = new java.util.ArrayList<>(); for (int i = 0; i < 5; i++) { hay.get(i).id = "r" + i; hay.get(i).ultima = 1000; Automaticas.A y = new Automaticas.A(); y.id = "r" + i; y.ultima = i == 1 ? 9000 : 1000; if (i != 0) luego.add(y); }
        ok("ni la que ya se hizo mientras esperaba ni la que borró salen otra vez", Automaticas.porHacer(hay, luego).equals(hay.subList(2, 5)), "");
        ok("al renovar vuelven", Automaticas.van(hay, "premium").equals(hay), "");
        ok("vencido: se dice", Automaticas.avisaPausa("gratis", false, false), ""); ok("se dice una sola vez", !Automaticas.avisaPausa("gratis", true, false), "");
        ok("no se dice en una emergencia ni en una llamada", !Automaticas.avisaPausa("gratis", false, true), ""); ok("sin saber el plan no se dice que terminó", !Automaticas.avisaPausa("", false, false) && Automaticas.van(hay, "").size() == 3, "");

        // La fila: lo que tocó mientras Nexa hablaba, había una llamada, una emergencia o un banco
        Automaticas.A rec = new Automaticas.A(), bri = new Automaticas.A(); rec.cuando = "hora:20:00:dia"; rec.pasos = "[{\"tipo\":\"decir\",\"texto\":\"Toma agua\"}]"; bri.cuando = "con:audifonos"; bri.pasos = "[{\"tipo\":\"brillo\",\"nivel\":\"10\"}]";
        Automaticas.P fp = new Automaticas.P(); fp.t = 1000; long min = 60000;
        ok("fila: ocupada espera; libre lo dice, también una hora después", Automaticas.turno(fp, rec, 2000, false, true).equals("espera") && Automaticas.turno(fp, rec, 2000, true, true).equals("decir") && Automaticas.turno(fp, rec, 60 * min, true, true).equals("decir"), "");
        ok("fila: pasadas dos horas queda el aviso", Automaticas.turno(fp, rec, 121 * min, false, true).equals("aviso") && Automaticas.turno(fp, rec, 121 * min, true, true).equals("aviso"), "");
        ok("fila: borrada o apagada no sale", Automaticas.turno(fp, null, 2000, true, true).equals("fuera"), "");
        ok("fila: lo que hace, hasta diez minutos", Automaticas.turno(fp, bri, 9 * min, false, true).equals("espera") && Automaticas.turno(fp, bri, 9 * min, true, true).equals("hacer") && Automaticas.turno(fp, bri, 11 * min, true, true).equals("tarde"), "");
        fp.yaNo = true; ok("fila: si se quitó los audífonos ya no", Automaticas.turno(fp, bri, 2 * min, true, true).equals("tarde") && Automaticas.opuesta("sin:audifonos").equals("con:audifonos"), ""); fp.yaNo = false;
        ok("fila: bloqueado espera hasta media hora", Automaticas.turno(fp, bri, 2 * min, true, false).equals("bloqueada"), ""); fp.bloqueada = true; ok("fila: y después queda el aviso", Automaticas.turno(fp, bri, 29 * min, true, true).equals("hacer") && Automaticas.turno(fp, bri, 32 * min, true, false).equals("tarde"), ""); fp.bloqueada = false;
        fp.cerrada = true; ok("fila: si Android cerró la app, lo de los audífonos ya no se hace", Automaticas.turno(fp, bri, 2 * min, true, true).equals("tarde") && Automaticas.turno(fp, rec, 2 * min, true, true).equals("decir"), "");
        fp.dicho = true; ok("fila: lo ya dicho no se repite", Automaticas.turno(fp, rec, 2 * min, true, true).equals("fin"), "");
        ok("fila: con su hora", Automaticas.paso(rec.cuando, 5 * min).startsWith("Era para las 8:00") && Automaticas.paso(rec.cuando, 5000).startsWith("Son las 8:00") && Automaticas.paso(bri.cuando, 5 * min).equals("Hace un rato conectaste los audífonos"), Automaticas.paso(rec.cuando, 5 * min));

        System.out.println("Rutinas que arrancan solas: " + bien + " bien, " + mal + " mal");
        if (mal > 0) System.exit(1);
    }
}
