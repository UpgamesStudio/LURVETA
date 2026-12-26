package com.lurveta.nexa;

// Prueba de los mensajes dichos como habla la gente (Recados.java) y de cómo se escriben (Redaccion.java). Sin Android:
//   java -cp /tmp/ordenes com.lurveta.nexa.RecadosPrueba
// Las frases marcadas «suya» son las que el dueño dijo en su celular con la 0.4 y la 0.5 y que no sirvieron.
public class RecadosPrueba {
    static int bien = 0, mal = 0;
    static void es(String frase, String esperado) {
        String r = Ordenes.entender(frase);
        boolean v = esperado == null ? r == null || !r.contains("\"tipo\":\"whatsapp\"") : esperado.equals(r);
        if (v) bien++; else { mal++; System.out.println("  ✗ " + frase + "\n      esperado: " + esperado + "\n      obtenido: " + r); }
    }
    static void varias(String esperado, String... frases) { for (String f : frases) es(f, esperado); }
    static void p(String dicho, String trato, String esperado) { t("pregunta «" + dicho + "» (" + trato + ")", Redaccion.pregunta(dicho, trato), esperado, 1); }
    static void r(String dicho, String trato, String esperado) { t("recado «" + dicho + "» (" + trato + ")", Redaccion.recado(dicho, trato), esperado, 1); }
    static void t(String que, Redaccion.Texto x, String esperado, int veces) {
        if (esperado.equals(x.texto) && veces == x.veces) bien++; else { mal++; System.out.println("  ✗ " + que + "\n      esperado: " + esperado + (veces > 1 ? " ×" + veces : "") + "\n      obtenido: " + x.texto + (x.veces > 1 ? " ×" + x.veces : "")); }
    }
    static String w(String... pares) { return "[" + Ordenes.paso("whatsapp", pares) + "]"; }
    // 0.6.9: la frase entera, como se dicta, hasta el texto que sale (Ordenes → Redaccion)
    static void dicta(String frase, String esperado) {
        String r = Ordenes.entender(frase);
        java.util.regex.Matcher m = java.util.regex.Pattern.compile("\"texto\":\"((?:[^\"\\\\]|\\\\.)*)\"").matcher(r == null ? "" : r);
        String sale = !m.find() ? "(sin mensaje: " + r + ")" : (r.contains("\"modo\":\"pregunta\"") ? Redaccion.pregunta(m.group(1), "tu") : Redaccion.recado(m.group(1), "tu")).texto;
        if (esperado.equals(sale)) bien++; else { mal++; System.out.println("  ✗ " + frase + "\n      esperado: " + esperado + "\n      obtenido: " + sale); }
    }

    public static void main(String[] a) {
        // ── A quién, por dónde y qué ──
        // suyas: «pregúntale a mamita cómo está» (0.4: «¿qué le escribo a mamita?»; 0.5: le escribió a otra persona en TikTok)
        varias(w("contacto", "mamita", "texto", "cómo está", "modo", "pregunta"), "pregúntale a mamita cómo está", "nexa, pregúntale a mamita cómo está", "pregúntale a mamita cómo está, por favor", "pregúntele a mamita cómo está", "pregunta a mamita cómo está");
        // suya: «pregúntale a Nati cómo amaneció» (0.5: escribió «Cómo amaneció» y no lo envió)
        es("pregúntale a Nati cómo amaneció", w("contacto", "Nati", "texto", "cómo amaneció", "modo", "pregunta"));
        es("pregúntale a mamita si ya comió", w("contacto", "mamita", "texto", "si ya comió", "modo", "pregunta"));
        es("pregúntale a mi mamá que si viene mañana", w("contacto", "mamá", "texto", "que si viene mañana", "modo", "pregunta"));
        es("pregúntale a mamita por WhatsApp Business cómo está", w("contacto", "mamita", "app", "whatsapp business", "texto", "cómo está", "modo", "pregunta"));
        es("pregúntale a mamita cómo está por WhatsApp Business", w("contacto", "mamita", "app", "whatsapp business", "texto", "cómo está", "modo", "pregunta"));
        es("pregúntale a Juan Carlos a qué hora llega", w("contacto", "Juan Carlos", "texto", "a qué hora llega", "modo", "pregunta"));
        // suyas: con Claude (una app, no un contacto)
        es("pregúntale a claude cómo está", w("contacto", "claude", "texto", "cómo está", "modo", "pregunta"));
        es("pregúntale a Claude sobre el trabajo de la semana pasada", w("contacto", "Claude", "texto", "sobre el trabajo de la semana pasada", "modo", "pregunta"));
        es("abre claude y pregúntale cómo estás", w("contacto", "claude", "texto", "cómo estás", "modo", "pregunta", "destino", "app"));
        es("abre claude duet y dile que este mensaje lo envío nexa", w("contacto", "claude duet", "texto", "este mensaje lo envío nexa", "destino", "app"));
        es("envíale a Claude Duet este mensaje: lo envió Nexa", w("contacto", "Claude Duet", "texto", "lo envió Nexa", "literal", "si"));
        // «dile» con una pregunta, con o sin «que»
        es("dile a Nati cómo amaneciste", w("contacto", "Nati", "texto", "cómo amaneciste", "modo", "pregunta"));
        es("dile a mamita que cómo está", w("contacto", "mamita", "texto", "que cómo está", "modo", "pregunta"));
        es("dile a mamita por WhatsApp Business que cómo está", w("contacto", "mamita", "app", "whatsapp business", "texto", "que cómo está", "modo", "pregunta"));
        es("dile a mamita que cómo está por WhatsApp Business", w("contacto", "mamita", "app", "whatsapp business", "texto", "que cómo está", "modo", "pregunta"));
        // …y un recado que empieza por «cuando» o «si» sigue siendo un recado, de los de siempre
        es("dile a mamá que cuando llegue me avise", "[{\"tipo\":\"whatsapp\",\"contacto\":\"mamá\",\"texto\":\"cuando llegue me avise\"}]");
        es("dile a mamá que si llueve no voy", "[{\"tipo\":\"whatsapp\",\"contacto\":\"mamá\",\"texto\":\"si llueve no voy\"}]");
        es("dile a mamá que ya voy", "[{\"tipo\":\"whatsapp\",\"contacto\":\"mamá\",\"texto\":\"ya voy\"}]");
        es("dile a mamita que ya voy por WhatsApp Business", w("contacto", "mamita", "app", "whatsapp business", "texto", "ya voy"));
        // suya: «envíale a mamita dos teamo» (0.4: envió el texto «dos teamo»)
        es("envíale a mamita dos teamo", w("contacto", "mamita", "texto", "dos teamo"));
        es("mándale a mamita tres corazones", w("contacto", "mamita", "texto", "tres corazones"));
        es("envíale un mensaje a Juan que diga ya voy", "[{\"tipo\":\"whatsapp\",\"contacto\":\"Juan\",\"texto\":\"ya voy\"}]");
        // Saludos
        varias(w("contacto", "Nati", "modo", "saludo"), "salúdame a Nati", "saluda a Nati de mi parte", "mándale saludos a Nati");
        es("salúdame a mi papá por WhatsApp", w("contacto", "papá", "app", "whatsapp", "modo", "saludo"));
        // Sin texto: pregunta qué escribir
        es("pregúntale a mamita", w("contacto", "mamita", "modo", "pregunta"));
        // Sin decir a quién: al chat que está a la vista, o a quien se nombró al final
        es("pregúntale cómo está", w("texto", "cómo está", "modo", "pregunta", "destino", "aqui"));
        es("pregúntale si va a venir", w("texto", "si va a venir", "modo", "pregunta", "destino", "aqui", "cola", "venir"));
        es("pregúntale cómo está a mamita", w("texto", "cómo está a mamita", "modo", "pregunta", "destino", "aqui", "cola", "mamita"));
        es("dile que llevo dos panes", w("texto", "llevo dos panes", "destino", "aqui"));
        es("dile hola a mamita", w("texto", "hola a mamita", "destino", "aqui", "cola", "mamita"));
        es("avísale que ya llegué", w("texto", "ya llegué", "destino", "aqui"));
        // Cómo le escribe a cada quien
        varias("[{\"tipo\":\"prefiere\",\"contacto\":\"mamita\",\"app\":\"whatsapp business\"}]", "a mamita siempre por WhatsApp Business", "a mamita escríbele siempre por WhatsApp Business", "a mamita por WhatsApp Business siempre");
        varias("[{\"tipo\":\"trato\",\"contacto\":\"mamita\",\"trato\":\"usted\"}]", "a mamita háblale de usted", "a mamita trátala de usted", "a mamita de usted");
        es("a Nati háblale de tú", "[{\"tipo\":\"trato\",\"contacto\":\"Nati\",\"trato\":\"tu\"}]");
        // No son mensajes
        varias(null, "pregunta cuánto cuesta el dólar", "cuánto cuesta el dólar", "abre whatsapp", "qué hora es", "llama a mamá", "a qué hora llega el vuelo");
        // suyas, 23 dic 11:29, con el grupo «LOS AMO» abierto: «escribe los amo y envía el mensaje»; luego «envía el mensaje»
        varias("[{\"tipo\":\"escribir\",\"texto\":\"los amo\"},{\"tipo\":\"enviar\"}]", "escribe los amo y envía el mensaje", "escribe los amo y envíalo", "escribe en el chat los amo y envía el mensaje", "escribe los amo en el chat y envíalo", "escriba los amo y envíe el mensaje");
        varias("[{\"tipo\":\"enviar\"}]", "envía el mensaje", "envíalo", "mándalo", "envía ese mensaje", "envíalo ya", "manda el mensaje", "envía eso");
        es("escribe hola", "[{\"tipo\":\"escribir\",\"texto\":\"hola\"}]");

        // ── Cómo se escribe ──
        p("cómo está", "tu", "¿Cómo estás?"); p("cómo está", "usted", "¿Cómo está?"); p("como esta", "tu", "¿Cómo estás?");
        p("cómo amaneció", "tu", "¿Cómo amaneciste?"); p("cómo amaneció", "usted", "¿Cómo amaneció?"); p("cómo amaneciste", "tu", "¿Cómo amaneciste?"); p("cómo estás", "tu", "¿Cómo estás?");
        p("si ya comió", "tu", "¿Ya comiste?"); p("que si viene mañana", "tu", "¿Vienes mañana?"); p("que cómo está", "tu", "¿Cómo estás?");
        p("cuándo llega", "tu", "¿Cuándo llegas?"); p("a qué hora llega", "tu", "¿A qué hora llegas?"); p("qué quiere de almuerzo", "tu", "¿Qué quieres de almuerzo?");
        p("cómo le fue", "tu", "¿Cómo te fue?"); p("cómo se siente", "tu", "¿Cómo te sientes?"); p("cómo durmió", "tu", "¿Cómo dormiste?"); p("cómo pasó la noche", "tu", "¿Cómo pasaste la noche?");
        p("cómo está su mamá", "tu", "¿Cómo está tu mamá?"); p("cómo sigue el niño", "tu", "¿Cómo sigue el niño?"); p("cómo va todo", "tu", "¿Cómo va todo?");
        p("dónde está", "tu", "¿Dónde estás?"); p("de dónde es", "tu", "¿De dónde eres?"); p("qué hora es", "tu", "¿Qué hora es?"); p("cuál es su número", "tu", "¿Cuál es tu número?");
        p("si puede venir", "tu", "¿Puedes venir?"); p("si va a venir", "tu", "¿Vas a venir?"); p("si me puede llamar", "tu", "¿Me puedes llamar?"); p("si hizo la tarea", "tu", "¿Hiciste la tarea?");
        p("si es verdad", "tu", "¿Es verdad?"); p("cuántos años tiene", "tu", "¿Cuántos años tienes?"); p("por qué no contesta", "tu", "¿Por qué no contestas?"); p("qué tal", "tu", "¿Qué tal?");
        p("sobre el trabajo de la semana pasada", "tu", "Cuéntame sobre el trabajo de la semana pasada");
        r("la quiero", "tu", "Te quiero"); r("la quiero", "usted", "La quiero"); r("que la quiero mucho", "tu", "Te quiero mucho"); r("le mando un abrazo", "tu", "Te mando un abrazo");
        r("ya voy", "tu", "Ya voy"); r("que llego tarde", "tu", "Llego tarde"); r("llevo dos panes", "tu", "Llevo dos panes"); r("si llueve no voy", "tu", "Si llueve no voy"); r("dos minutos y llego", "tu", "Dos minutos y llego");
        r("que cómo está", "tu", "¿Cómo estás?"); r("que si viene", "tu", "¿Vienes?"); r("lo espero en la casa", "tu", "Te espero en la casa");
        // suya: «…dile que este mensaje lo envío nexa» (0.5: escribió «que mensaje lo envío nexa»)
        r("este mensaje lo envío nexa", "tu", "Este mensaje lo envió Nexa"); r("que este mensaje lo envío nexa", "tu", "Este mensaje lo envió Nexa");
        t("literal «los amo»", Redaccion.literal("los amo"), "Los amo", 1);
        // Cantidades
        t("«dos te amo»", Redaccion.recado("dos te amo", "tu"), "Te amo", 2); t("«dos teamo»", Redaccion.recado("dos teamo", "tu"), "Te amo", 2); t("«tres corazones»", Redaccion.recado("tres corazones", "tu"), "❤️", 3);
        t("«hola dos veces»", Redaccion.recado("hola dos veces", "tu"), "Hola", 2); t("«un te amo»", Redaccion.recado("un te amo", "tu"), "Te amo", 1); t("tope", Redaccion.recado("veinte te amo", "tu"), "Te amo", Redaccion.TOPE_VECES);
        t("saludo", Redaccion.saludo("tu"), "¡Hola! ¿Cómo estás?", 1); t("saludo de usted", Redaccion.saludo("usted"), "¡Hola! ¿Cómo está?", 1);
        // Lo que la regla no sabe convertir queda marcado como dudoso, para pedir la redacción al servidor
        if (Redaccion.pregunta("cómo está", "tu").seguro && !Redaccion.pregunta("si quedó conforme el señor", "tu").texto.isEmpty()) bien++; else { mal++; System.out.println("  ✗ seguro/dudoso"); }

        // 0.6.1, su caso: «escríbele a Nati que se apure» salió «Se apure». Una orden con «que» se dice de frente, de tú por defecto
        String[][] ordenes = {
            { "que se apure", "Apúrate" }, { "que me llame", "Llámame" }, { "que ya voy", "Ya voy" }, { "que la amo", "Te amo" },
            { "que no se demore", "No te demores" }, { "que me traiga pan", "Tráeme pan" }, { "que le mando el archivo", "Te mando el archivo" },
            { "que venga rápido", "Ven rápido" }, { "que me espere en la puerta", "Espérame en la puerta" }, { "que se cuide mucho", "Cuídate mucho" },
            { "que no se preocupe", "No te preocupes" }, { "que me avise cuando llegue", "Avísame cuando llegues" }, { "que me escriba", "Escríbeme" },
            { "que me conteste", "Contéstame" }, { "que haga la tarea", "Haz la tarea" }, { "que vaya a la tienda", "Ve a la tienda" },
            { "que me diga la hora", "Dime la hora" }, { "que ponga la olla", "Pon la olla" }, { "que salga ya", "Sal ya" },
            { "que tenga cuidado", "Ten cuidado" }, { "que lea mi mensaje", "Lee mi mensaje" }, { "que cierre la puerta", "Cierra la puerta" },
            { "que me envíe la foto", "Envíame la foto" }, { "que se acueste temprano", "Acuéstate temprano" }, { "que vuelva pronto", "Vuelve pronto" },
            { "que no se olvide de la reunión", "No te olvides de la reunión" }, { "que me recoja a las 5", "Recógeme a las 5" },
            { "que me llame cuando pueda", "Llámame cuando puedas" }, { "que lo extraño", "Te extraño" }, { "que llego tarde", "Llego tarde" },
            { "que se apure por favor", "Apúrate por favor" }, { "que no me espere", "No me esperes" }, { "que me busque en el parque", "Búscame en el parque" },
        };
        for (String[] o : ordenes) r(o[0], "tu", o[1]);
        r("que se apure", "usted", "Apúrese"); r("que me llame", "usted", "Llámeme"); r("que no se demore", "usted", "No se demore"); r("que me traiga pan", "usted", "Tráigame pan");
        p("si ya comió", "tu", "¿Ya comiste?");
        // Lo que parece orden y no se sabe convertir no sale tal cual: va dudoso, para que lo pula el servidor
        if (!Redaccion.recado("que se esmere", "tu").seguro && Redaccion.recado("que se apure", "tu").seguro) bien++; else { mal++; System.out.println("  ✗ orden dudosa al servidor"); }
        // El trato: de tú por defecto, de usted solo si se dicta «usted»
        if ("tu".equals(Redaccion.tratoDicho("que se apure")) && "usted".equals(Redaccion.tratoDicho("que usted me disculpe"))) bien++; else { mal++; System.out.println("  ✗ trato dicho"); }

        // 0.6.9: recados de varias partes, como los dicta la gente (reporte del 25 dic: «…que la amo mucho que Buenos días y que
        // Feliz Navidad» salía «amo mucho que Buenos días y que Feliz Navidad»). Cada parte se convierte sola: «la amo» → «Te amo»,
        // los «que» que unen se van, y las mayúsculas que pone el dictado en medio («Feliz») quedan en minúscula.
        dicta("dile a Nati que la amo mucho que Buenos días y que Feliz Navidad", "Te amo mucho. Buenos días y feliz Navidad");
        dicta("dile a Nati que la amo mucho, que buenos días y que feliz navidad", "Te amo mucho. Buenos días y feliz navidad");
        dicta("dile a Nati por WhatsApp Business que la amo mucho que buenos días y que feliz Navidad", "Te amo mucho. Buenos días y feliz Navidad");
        dicta("escríbele a Nati que la amo mucho y que feliz Navidad", "Te amo mucho y feliz Navidad");
        dicta("escríbele a mamita que la quiero mucho, que buenos días", "Te quiero mucho. Buenos días");
        dicta("dile a mi papá que lo quiero y que feliz navidad", "Te quiero y feliz navidad");
        dicta("mándale a Nati que la extraño que buenas noches", "Te extraño. Buenas noches");
        dicta("dile a Nati que buenos días que la amo", "Buenos días. Te amo");
        dicta("dile a Juan que gracias por todo y que lo espero mañana", "Gracias por todo y te espero mañana");
        dicta("dile a Nati que ya voy y que me espere", "Ya voy y espérame");
        // Lo dictado se queda entero: el final no es una muletilla de la orden
        dicta("dígale a Nati que espere un momento", "Espera un momento"); dicta("dile a Nati que me espere un momento", "Espérame un momento"); dicta("dile a Nati que llego en un momento", "Llego en un momento");
        dicta("dile a Nati que muchas gracias", "Muchas gracias"); { String r = Ordenes.entender("dile que muchas gracias"); if (r == null || !r.contains("\"texto\":\"muchas gracias\"")) System.out.println("✗ dile que muchas gracias → " + r); } dicta("dile a Nati que venga ya", "Ven ya"); dicta("dile a Nati que venga ahora mismo", "Ven ahora mismo"); dicta("dile a Nati que no salga ahora", "No salgas ahora");
        dicta("dile a Nati que sí", "Sí"); dicta("escríbele a Nati que ya voy, un segundo", "Ya voy, un segundo"); dicta("mándale a Nati que me espere un ratico", "Espérame un ratico");
        es("dile a Nati que ya voy y prende la linterna ya", "[{\"tipo\":\"whatsapp\",\"contacto\":\"Nati\",\"texto\":\"ya voy\"},{\"tipo\":\"linterna\",\"estado\":\"encender\"}]");
        dicta("dile a mamita que ya llegué y que si necesita algo", "Ya llegué. ¿Necesitas algo?");
        dicta("dile a Nati que la amo", "Te amo");
        dicta("dile a Nati que la amo mucho", "Te amo mucho");
        dicta("dile a Nati que la amo mucho, buenos días", "Te amo mucho. Buenos días");
        dicta("dile a Nati que Feliz Navidad que la quiero mucho", "Feliz Navidad. Te quiero mucho");
        dicta("dile a Nati que Feliz Navidad y que la quiero mucho", "Feliz Navidad y te quiero mucho");
        dicta("dile a Juan que llego tarde porque hay trancón", "Llego tarde porque hay trancón");
        dicta("dile a Juan que el carro que me prestó está bien", "El carro que me prestó está bien");
        dicta("dile a Nati que no sé que hacer", "No sé que hacer");
        dicta("dile a mamita que la llamo más tarde que estoy en clase", "Te llamo más tarde que estoy en clase");
        dicta("dile a Nati que la amo mucho que Buenos días y que Feliz Año Nuevo", "Te amo mucho. Buenos días y feliz Año Nuevo");
        dicta("dile a Lina que los quiero mucho a todos y que feliz navidad", "Los quiero mucho a todos y feliz navidad");
        dicta("dile a los muchachos que los quiero y que feliz navidad", "Los quiero y feliz navidad");
        dicta("dile a Nati que la amo mucho que te cuides y que buenos días", "Te amo mucho. Cuídate y buenos días");
        dicta("dile a Nati que ya salí que la veo ahorita", "Ya salí. Te veo ahorita");
        dicta("dile a Nati que la quiero, que la extraño y que buenas noches", "Te quiero. Te extraño y buenas noches");
        dicta("dile a mamita que Dios la bendiga", "Dios te bendiga");
        dicta("dile a Nati que la amo mucho que buenos dias y que feliz navidad", "Te amo mucho. Buenos dias y feliz navidad");
        dicta("Nexa dile a Nati que la amo mucho que buenos días y que feliz navidad", "Te amo mucho. Buenos días y feliz navidad");
        dicta("oye dile a mi mamá que la quiero mucho y que buenos días", "Te quiero mucho y buenos días");
        dicta("dile a Nati que la amo mucho que buenos días que feliz navidad", "Te amo mucho. Buenos días. Feliz navidad");
        dicta("dile a Nati que la amo mucho y feliz navidad", "Te amo mucho y feliz navidad");
        dicta("dile a Nati que feliz navidad, que la quiero, que la extraño", "Feliz navidad. Te quiero. Te extraño");
        dicta("dile a Nati que ya salí y que la amo", "Ya salí y te amo");
        dicta("dile a Nati que ya llegué", "Ya llegué");
        dicta("dile a Nati que se apure", "Apúrate");
        dicta("dile a Nati que se apure y que la espero abajo", "Apúrate y te espero abajo");
        dicta("dile a Nati que la espero abajo que se apure", "Te espero abajo. Apúrate");
        dicta("dile a mamita que Dios la bendiga", "Dios te bendiga");
        dicta("dile a mamita que buenos días que Dios la bendiga", "Buenos días. Dios te bendiga");
        dicta("dile a Nati que la amo mucho que te cuides y que buenos días", "Te amo mucho. Cuídate y buenos días");
        dicta("dile a Nati que la amo mucho, que se cuide y que buenas noches", "Te amo mucho. Cuídate y buenas noches");
        dicta("dile a Nati que la amo mucho que descanse", "Te amo mucho. Descansa");
        dicta("dile a Juan que gracias que le vaya bien", "Gracias. Que te vaya bien");
        dicta("dile a mamita que ya llegué y que si necesita algo", "Ya llegué. ¿Necesitas algo?");
        dicta("dile a Nati que la amo mucho mucho", "Te amo mucho mucho");
        dicta("dile a Nati que Feliz Navidad", "Feliz Navidad");
        dicta("dile a Nati que la quiero y que Feliz Navidad para toda su familia", "Te quiero y feliz Navidad para toda su familia");
        dicta("dile a Nati que se cuide mucho", "Cuídate mucho");
        dicta("dile a Nati que buenos días mi amor", "Buenos días mi amor");
        dicta("dile a Nati que amo mucho", "Te amo mucho");
        dicta("dile a Nati que la amo con todo mi corazón y que feliz Navidad", "Te amo con todo mi corazón y feliz Navidad");
        dicta("escríbele a Nati que la amo mucho que Buenos días y que Feliz Navidad", "Te amo mucho. Buenos días y feliz Navidad");
        dicta("mándale a Nati que la amo mucho que buenos días y que feliz navidad", "Te amo mucho. Buenos días y feliz navidad");
        dicta("envíale a Nati que la amo mucho que buenos días y que feliz navidad", "Te amo mucho. Buenos días y feliz navidad");
        dicta("dile a Nati que la llamo mañana y que buenas noches", "Te llamo mañana y buenas noches");
        dicta("dile a Nati que lo siento y que la quiero", "Lo siento y te quiero");
        dicta("dile a Nati que la quiero pero que estoy ocupado", "Te quiero pero que estoy ocupado");
        // El nombre es solo el nombre: ni «un mensaje» ni lo que sigue
        varias(w("contacto", "Nati", "texto", "ya voy"), "mándale a Nati un mensaje que diga ya voy", "mándale a Nati un mensaje que diga que ya voy", "envíale a mi Nati un mensajito diciendo que ya voy", "escríbele a Nati un texto: ya voy", "manda a Nati un recado que ya voy");
        es("mándale a Nati un whatsapp que diga ya voy", w("contacto", "Nati", "app", "whatsapp", "texto", "ya voy"));
        es("mándale a Nati un mensaje por whatsapp business que diga ya voy", w("contacto", "Nati", "app", "whatsapp business", "texto", "ya voy"));
        es("escríbele a Nati así: ya voy", w("contacto", "Nati", "texto", "ya voy", "literal", "si"));
        es("dile a Nati así te quiero mucho", w("contacto", "Nati", "texto", "te quiero mucho", "literal", "si"));
        es("mándale a Nati que diga así: ya voy", w("contacto", "Nati", "texto", "ya voy", "literal", "si"));
        dicta("dile a mamita que ya voy así no más", "Ya voy así no más");
        dicta("dile a Nati que me quedó así de grande", "Me quedó así de grande");
        dicta("dile a Nati que lo hice tal cual me dijo mi papá", "Lo hice tal cual me dijo mi papá");
        // Sin decir a quién: las gracias que son el mensaje van enteras; las que son para Nexa, no
        for (String[] f : new String[][] { { "dile que muchas gracias", "muchas gracias" }, { "dile que gracias", "gracias" }, { "dile que mil gracias", "mil gracias" }, { "dile que muchísimas gracias", "muchísimas gracias" }, { "dile que no gracias", "no gracias" }, { "dile que muchas gracias por favor", "muchas gracias" }, { "dile que ya voy gracias", "ya voy" }, { "dile que ya voy, por favor", "ya voy" } }) {
            String x = Ordenes.entender(f[0]); boolean si = x != null && x.contains("\"texto\":\"" + f[1] + "\""); if (si) bien++; else { mal++; System.out.println("  ✗ «" + f[0] + "» → " + x); }
        }
        System.out.println("Recados: " + bien + " bien · " + mal + " mal");
        if (mal > 0) System.exit(1);
    }
}
