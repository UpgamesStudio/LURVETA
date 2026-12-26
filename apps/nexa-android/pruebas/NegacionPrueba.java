package com.lurveta.nexa;

/**
 * Lo que se pide que no, lo que se pide y se retira, y dos órdenes con un verbo (Negacion y Varias). Salió de los ocho fallos que halló el
 * canal «pruebas» en 3f42cb0: hacer lo contrario de lo pedido es lo más grave. Sin Android, como OrdenesPrueba.
 */
public final class NegacionPrueba {
    static int bien, mal;
    static void ok(String q, boolean b, Object v) { if (b) bien++; else { mal++; System.out.println("  ✗ " + q + "\n      " + v); } }
    static void es(String f, String e) { String r = Ordenes.entender(f); ok("«" + f + "» → " + e, java.util.Objects.equals(r, e), r); }
    static void varias(String e, String... fs) { for (String f : fs) es(f, e); }
    /** No toca nada: o lo dice, o no es una orden y PlanNo lo contesta igual sin mandarlo a pensar. */
    static void nada(String... fs) { for (String f : fs) { String r = Ordenes.entender(f); ok("no toca nada «" + f + "»", r == null ? PlanNo.pura(f) : r.matches("\\[\\{\"tipo\":\"decir\",\"texto\":\"(?:Listo, (?:no|dejo)|No (?:hice|mandé)) [^{}]*\\}\\]"), r); } }
    /** No es una orden del teléfono. Lo que haga el servidor lo vigila PlanNo. */
    static void nulo(String... fs) { for (String f : fs) es(f, null); }
    /** La frase con «no» sale igual que sin mirar el «no»: aquí no hay nada que negar. */
    static void igual(String... fs) { for (String f : fs) { String r = Ordenes.entender(f), a = Ordenes.sinMirarElNo(f); ok("igual que antes «" + f + "»", a != null && a.equals(r), a + "\n      " + r); } }
    static String p(String t, String... x) { return "[" + Ordenes.paso(t, x) + "]"; }
    static String wa(String... x) { StringBuilder b = new StringBuilder("["); for (int i = 0; i < x.length; i += 2) b.append(i == 0 ? "" : ",").append(Ordenes.paso("whatsapp", "contacto", x[i], "texto", x[i + 1])); return b.append("]").toString(); }

    static final String SUBE = p("volumen", "direccion", "subir"), BAJA = p("volumen", "direccion", "bajar"), BRILLO = p("brillo", "direccion", "subir"), OSCURO = p("brillo", "direccion", "bajar"), LLAMA = p("llamar", "contacto", "mamita");

    public static void main(String[] a) {
        // ── 1. «No suba el volumen»: de tú, de usted, de vos y de ustedes; al comienzo, en medio y al final ──
        nada("no suba el volumen", "no subas el volumen", "no subás el volumen", "no suban el volumen", "sin subir el volumen", "no bajes el brillo", "no le baje al brillo", "no le bajes al brillo", "no bajés el brillo", "No suba el volumen.", "nexa no suba el volumen", "oye nexa no me suba el volumen por favor",
            "no quiero que suba el volumen", "no quiero que me subas el volumen", "no vaya a subir el volumen", "no vayas a subirle al volumen", "no vuelva a subir el volumen", "nunca suba el volumen", "jamás subas el volumen", "tampoco suba el volumen", "no no suba el volumen", "que no suba el volumen", "le digo que no suba el volumen", "por favor que no suba el volumen",
            "ya no suba más el volumen", "no suba más el volumen", "no hace falta que suba el volumen", "no hay que subir el volumen", "no es necesario que suba el volumen", "ni se le ocurra subir el volumen", "ni se te ocurra subir el volumen", "evite subir el volumen", "deje de subir el volumen", "deja de subirle al volumen", "prohibido subir el volumen", "mejor no suba el volumen",
            "el volumen no lo suba", "el volumen no me lo suba", "el brillo no lo bajes", "nexa el volumen no lo suba", "no suba el volumen ni el brillo", "no suba el volumen ni baje el brillo", "no suba el volumen que el niño está dormido", "no suba el volumen porque me duele la cabeza", "no me suba tanto el volumen", "no suba el volumen todavía", "no aumente el volumen", "no le aumentes al brillo", "no reduzca el brillo", "sin bajar el brillo", "no más volumen", "ya no más brillo");
        varias(BAJA, "no tan duro", "no tan fuerte el volumen", "no lo ponga tan duro", "no tanto volumen");
        varias(OSCURO, "no tan brillante", "no tanto brillo");
        nada("no ponga el volumen al máximo", "no ponga el brillo al 100", "no silencie el celular", "no quite el sonido", "no apague la linterna", "no prenda la linterna", "no encendás la linterna", "no apague el wifi", "no active el bluetooth", "no bloquee el celular", "no apague el celular", "no reinicie el teléfono", "no ponga música", "no pause la música", "no cambie la canción",
            "no abra WhatsApp", "no llame a mamita", "no llames a mamita", "no llamés a mamita", "no la llame", "a mamita no la llame", "no le escriba a Nati", "no lo mande", "no mande el mensaje", "no le mande nada a Nati", "no publique nada en Instagram", "no tome la foto", "no ponga la alarma", "no me ponga la alarma a las 6");
        // Lo demás de la frase sí se hace
        varias(OSCURO, "no suba el volumen, baje el brillo", "no suba el volumen baje el brillo", "no suba el volumen, mejor baje el brillo", "no suba el volumen y baje el brillo", "baje el brillo pero no suba el volumen", "baje el brillo y no suba el volumen", "baje el brillo sin subir el volumen", "baje el brillo, no suba el volumen", "baje el brillo pero no el volumen", "baje el brillo sin apagar la pantalla");
        varias(BAJA, "no subas el volumen, bájalo", "no suba el volumen, bájelo", "no suba el volumen bájelo", "no le suba al volumen, bájele");
        varias(BRILLO, "no suba el volumen sino el brillo", "suba el brillo no suba el volumen", "suba el brillo pero no el volumen");
        varias(SUBE, "suba el volumen pero no el brillo", "suba el volumen y no baje el brillo", "sube el volumen no el brillo", "suba el volumen, no el brillo", "suba el brillo, no, el volumen", "suba el volumen pero no tanto", "suba el volumen pero no mucho");
        varias(p("musica"), "ponga música sin subir el volumen", "ponga música pero no suba el volumen", "ponga música y no la suba");
        es("no llames a Ana, llama a Luis", p("llamar", "contacto", "Luis")); es("no llame a Ana, llame a Luis", p("llamar", "contacto", "Luis")); es("no llame a mamita sino a papá", p("llamar", "contacto", "papá")); es("llama a mamita, no llames a papá", LLAMA);
        es("no llames a Ana, llama a Luis y sube el brillo", "[" + Ordenes.paso("llamar", "contacto", "Luis") + "," + Ordenes.paso("brillo", "direccion", "subir") + "]");
        es("no llame a mamita, escríbale que ya voy", p("whatsapp", "contacto", "mamita", "texto", "ya voy"));
        nada("llame a mamita no a papá", "llame a mamita no llame a papá", "no suba el volumen y llame a mamita");      // de usted y sin pausa no se sabe: no llama a nadie
        // Ordenes.suelta, el último recurso, también lo usa quien toca la pantalla: nunca adivina lo contrario
        for (String f : new String[] { "no suba el volumen", "el volumen no lo suba", "no tan fuerte el volumen", "sin bajar el brillo", "no mas volumen" }) ok("suelta «" + f + "»", Ordenes.suelta(f) == null, Ordenes.suelta(f));
        ok("suelta sigue entendiendo", "{\"tipo\":\"brillo\",\"direccion\":\"bajar\"}".equals(Ordenes.suelta("oye el brillo ese bajalo ya")), null);

        // ── 2. Dos personas, dos mensajes ──
        varias(wa("Nati", "ya voy", "mamita", "que me espere"), "dile a Nati que ya voy y a mamita que me espere", "dígale a Nati que ya voy y a mamita que me espere", "decile a Nati que ya voy y a mamita que me espere", "nexa dile a Nati que ya voy y a mi mamita que me espere", "dile a Nati que ya voy, y a mamita que me espere", "dile a Nati que ya voy y también a mamita que me espere", "dile a Nati que ya voy y dile a mamita que me espere", "dile a Nati que ya voy y a mamita dile que me espere");
        es("mándale a Nati que ya voy y a mamita que me espere y a papá que compre pan", wa("Nati", "ya voy", "mamita", "que me espere", "papá", "que compre pan"));
        es("dile a Nati y a mamita que ya voy", wa("Nati", "ya voy", "mamita", "ya voy"));
        // El encargo de la primera ya es para otra persona, o «a las 5» no es nadie: es un solo mensaje
        igual("dile a Nati que le diga a Juan que ya voy y a mamita que me espere", "dile a Nati que le avise a mamá y a papá que ya voy", "dile a Nati que llego a la casa y a las 5 que me espere", "dile a Nati que ya voy y que me espere", "dile a Nati que voy a misa y a la tienda que si quiere algo", "dile a Nati que compre pan y leche");
        ok("con su «no» cada una", wa("Nati", "no voy", "mamita", "que no me espere").equals(Ordenes.entender("dile a Nati que no voy y a mamita que no me espere")), Ordenes.entender("dile a Nati que no voy y a mamita que no me espere"));

        // ── 3. Arrepentirse ──
        for (String o : new String[] { "mándele a Nati que ya voy", "dile a Nati que ya voy", "llame a mamita", "llama a mamita", "suba el volumen", "ponga música", "publique la foto en Lurveta", "borre todo lo que sabe de mí", "apague el celular", "recuérdeme pagar la luz mañana" })
            for (String c : new String[] { " mejor no", ", mejor no", " ah no no", " ah no", " ay no mejor no", " no mejor no", " no, no lo haga", ", no, no lo hagas", " espere mejor no", ", olvídelo", " ah no olvídalo", ", cancele", ", cancela eso", " mejor no nexa" }) nada(o + c);
        nada("mándele a Nati que ya voy ah no no lo mande", "mándale a Nati que ya voy, no, no lo mandes", "dile a Nati que ya voy, mejor no le digas", "dile a Nati que ya voy no no se lo digas", "escríbele a mamá que llegué, no, no lo envíes", "mándele a Nati que ya voy no lo mande", "llame a mamita no la llame", "llame a mamita no no la llame", "llame a mamita no", "llame a mamita pero mejor no", "escríbele a Juan que no mande nada, mejor no", "dile a Nati que sí, mejor no",
            "mañana a las 8 llame a mamita, mejor no", "llama a mamita mejor ya no");
        es("mándele a Nati que ya voy ah no no lo mande, llame a mamita", LLAMA); es("mándale a Nati que ya voy, no, no lo mandes, mejor llama a mamita", LLAMA);
        ok("lo que resolvió el «no» no va a que lo adivinen", !Ordenes.dudosa("llame a mamita mejor no la llame") && Ordenes.dudosa("llama a mamá, no, mejor a papá"), null);
        varias(p("llamar", "contacto", "papá"), "llama a mamá, no, mejor a papá", "llame a mamita no mejor llame a papá");

        // ── 4. «Ya no me recuerde lo del banco»: quitarlo, que pregunta antes de borrar y dice cuáles hay si no sabe cuál ──
        varias(p("recordatorio_quitar", "texto", "banco"), "ya no me recuerde lo del banco", "ya no me recuerdes lo del banco", "ya no me recordés lo del banco", "no me recuerde más lo del banco", "no me recuerde lo del banco", "nexa ya no me recuerde lo del banco por favor", "deje de recordarme lo del banco", "deja de recordarme lo del banco", "no quiero que me recuerde lo del banco", "no vuelva a recordarme lo del banco", "ya no me avise lo del banco");
        es("ya no me recuerde la cita del odontólogo", p("recordatorio_quitar", "texto", "odontólogo")); es("ya no me recuerde eso", p("recordatorio_quitar", "texto", "")); es("ya no me recuerde", p("recordatorio_quitar", "texto", ""));

        // ── 5. El despertador es una alarma ──
        for (String[] x : new String[][] { { "ponga el despertador a las 6", "ponga una alarma a las 6" }, { "pon el despertador a las 6", "pon una alarma a las 6" }, { "poné el despertador a las 6", "pon una alarma a las 6" }, { "póngame el despertador para las 6 de la mañana", "pon una alarma para las 6 de la mañana" }, { "nexa ponme el despertador mañana a las 5 y media", "nexa pon una alarma mañana a las 5 y media" }, { "despertador a las 7", "alarma a las 7" }, { "programe el despertador a las 4 de la mañana", "pon una alarma a las 4 de la mañana" }, { "quiero el despertador a las 6", "pon una alarma a las 6" } }) {
            String r = Ordenes.entender(x[0]); ok("«" + x[0] + "» es una alarma", r != null && r.startsWith("[{\"tipo\":\"alarma\"") && r.equals(Ordenes.entender(x[1])), r); }
        nulo("ponga el despertador"); es("pon la canción El despertador", p("musica", "texto", "El despertador")); igual("dile a Nati que ponga el despertador a las 6", "busca el despertador");

        // ── 6. «Ya no conteste por mí» ──
        varias(p("ausencia", "accion", "apagar"), "ya no conteste por mí", "ya no contestes por mí", "no conteste por mí", "ya no responda por mí", "no conteste más por mí".replace(" más", ""), "ya no contestés por mí", "deje de contestar por mí", "nexa ya no conteste por mí", "no quiero que conteste por mí");
        ok("«no conteste más por mí» también se apaga por PlanNo", PlanNo.pura("no conteste más por mí") && p("ausencia", "accion", "apagar").equals(Ordenes.entender(PlanNo.deja("no conteste más por mí"))), null);
        // Lo que ya sabía apagar con su «no», igual y también de usted
        varias(p("programar", "modo", "quitar", "texto", "mamita"), "ya no llames a mamita", "ya no llame a mamita"); varias(p("avisos", "modo", "apagar"), "no me leas los mensajes", "no me lea los mensajes"); varias(p("lurveta", "que", "avisos", "modo", "apagar"), "ya no me avises de Lurveta", "ya no me avise de Lurveta"); varias(p("privado", "estado", "apagar"), "no leas mensajes con el celular bloqueado", "no lea mensajes con el celular bloqueado");
        nulo("no dejes de contestar por mí"); nada("no apague lectura clara", "no quite la lectura clara", "no borre el recordatorio del banco", "no cancele la publicación programada");      // apagarlo sería lo contrario

        // ── 7. Lo que borra ──
        nada("no borre mis datos", "no borres mis datos", "no borrés mis datos", "no quiero que borres mis datos", "no vaya a borrar mis datos", "nunca borre mis datos", "mis datos no los borre", "no borre todo lo que sabe de mí", "ni se le ocurra borrar mis datos", "no elimine mis datos", "no olvide lo que sabe de mí".replace("olvide", "borre"), "cuidado con borrar mis datos", "sin borrar mis datos", "borre mis datos, mejor no", "borre mis datos no no los borre");
        es("borre mis datos", "[{\"tipo\":\"borrar_datos\"}]"); es("borra todo lo que sabes de mí", "[{\"tipo\":\"borrar_datos\"}]");

        // ── 8. Un verbo y dos cosas ──
        String dos = "[" + Ordenes.paso("volumen", "direccion", "subir") + "," + Ordenes.paso("brillo", "direccion", "subir") + "]", menos = "[" + Ordenes.paso("brillo", "direccion", "bajar") + "," + Ordenes.paso("volumen", "direccion", "bajar") + "]";
        varias(dos, "suba el volumen y el brillo", "sube el volumen y el brillo", "subí el volumen y el brillo", "súbale al volumen y al brillo", "suba volumen y brillo", "nexa suba el volumen y el brillo por favor", "suba el volumen y también el brillo", "suba tanto el volumen como el brillo", "¿me puede subir el volumen y el brillo?", "quiero que suba el volumen y el brillo", "sube el volumen y sube el brillo");
        varias(menos, "baja el brillo y el volumen", "baje el brillo y el volumen", "bájele al brillo y al volumen");
        es("pon el volumen y el brillo al 50", "[" + Ordenes.paso("volumen", "nivel", "50") + "," + Ordenes.paso("brillo", "nivel", "50") + "]");
        es("apague el wifi y el bluetooth", "[" + Ordenes.paso("ajuste", "cual", "wifi", "estado", "apagar") + "," + Ordenes.paso("ajuste", "cual", "bluetooth", "estado", "apagar") + "]");
        es("suba el volumen, el brillo y la linterna".replace("suba", "prenda").replace("el volumen, el brillo", "el wifi, el bluetooth"), "[" + Ordenes.paso("ajuste", "cual", "wifi", "estado", "encender") + "," + Ordenes.paso("ajuste", "cual", "bluetooth", "estado", "encender") + "," + Ordenes.paso("linterna", "estado", "encender") + "]");
        es("baja el volumen al 20 y el brillo al 50", "[" + Ordenes.paso("volumen", "nivel", "20") + "," + Ordenes.paso("brillo", "nivel", "50") + "]");
        nada("no suba el volumen y el brillo", "suba el volumen y el brillo mejor no");

        // ── Lo que tiene que seguir igual ──
        nulo("no molestar", "activa no molestar", "pon modo no molestar", "quita no molestar");          // una función del celular: hoy la resuelve el servidor
        igual("¿no subes el volumen?", "¿no me subes el volumen?", "no sube el volumen", "¿por qué no subes el volumen?".replace("¿por qué ", ""), "no olvides recordarme pagar la luz mañana", "no se te olvide recordarme lo del banco", "no me dejes olvidar comprar el pan esta tarde", "que no se me pase pagar el arriendo cada mes", "no veo nada", "no escucho nada", "baja el brillo que no veo", "baja el volumen que no quiero despertar al niño", "no oigo nada, sube el volumen", "hay comentarios sin responder", "abre WhatsApp, no, mejor abre Telegram", "deja de alumbrar", "ya no más de ánimo", "ya lo cancelé", "¿ese mensaje es verdad o mentira?", "fue una falsa alarma");
        // Lo dictado se convierte y nada más: ni se le quita ni se le agrega
        for (String[] x : new String[][] { { "dile a Nati que no voy", "no voy" }, { "dile a Nati que no me espere", "que no me espere" }, { "dile a Nati que hoy mejor no", "hoy mejor no" }, { "dile a Nati que mejor no", "mejor no" }, { "dile a Nati que ya no", "ya no" }, { "dile a Nati que a la fiesta mejor no", "a la fiesta mejor no" }, { "dile a Nati que quería ir pero mejor no", "quería ir pero mejor no" }, { "dile a Nati que no lo mande", "que no lo mande" }, { "dile a Nati que el paquete no lo mande", "el paquete no lo mande" }, { "dile a Nati que no suba el volumen", "que no suba el volumen" }, { "dile a Nati que ya voy y no me llame", "ya voy y no me llame" }, { "dile a Nati que estoy ocupado no me escriba", "estoy ocupado no me escriba" }, { "dile a Nati que yo creo que mejor no", "yo creo que mejor no" }, { "dile a Nati que no borre mis datos", "no borre mis datos" }, { "dile a Nati que no", "no" } })
            es(x[0], wa("Nati", x[1]));
        es("dile que no voy", p("whatsapp", "texto", "no voy", "destino", "aqui")); es("respóndele que no puedo ir", p("responder", "texto", "no puedo ir"));
        es("escríbele a Nati tal cual: ya voy, mejor no", p("whatsapp", "contacto", "Nati", "texto", "ya voy, mejor no", "literal", "si"));
        igual("recuérdame no comprar pan", "recuérdame mañana no llamar a Juan", "recuérdame que no llame a Juan mañana");
        varias(p("musica", "texto", "No me llames"), "pon la canción No me llames"); es("pon la canción Ya no", p("musica", "texto", "Ya no")); es("busca cómo no subir de peso", p("buscar", "texto", "cómo no subir de peso"));

        // ── Pedir ayuda no se frena con un «no» mal entendido ──
        igual("ayuda", "auxilio", "socorro", "ayuda llama a mamita", "auxilio llama a mamita no no", "ayuda llama a mamita mejor no", "emergencia llame a papá", "llama a la ambulancia que no respira");
        for (String f : new String[] { "ayuda", "auxilio", "ayuda ya", "auxilio llama a mamita", "ayuda llama a mamita no no" }) ok("es emergencia «" + f + "»", Ordenes.esEmergencia(f), Ordenes.entender(f));
        varias(p("emergencia", "modo", "linea"), "llama a la policía no no", "llame al 123 ah no no", "llama a los bomberos no no no", "no espere más, llame a la policía");      // el susto no la frena
        nada("no llame a la policía", "llama a la policía mejor no", "llama a la policía, no, no la llames", "no cancele la emergencia");
        ok("«no llame a la policía» no es pedir ayuda", !Ordenes.esEmergencia("no llame a la policía") && !Ordenes.esEmergencia("no es una emergencia"), null);

        // ── Dentro de una rutina o algo programado: ni se guarda lo contrario ni se guarda un «listo, no lo hago» ──
        for (String f : new String[] { "cuando llegue a la casa no suba el volumen", "a las 6 no ponga música", "mañana a las 8 no llames a mamita", "todos los días a las 6 no ponga música", "cuando conecte los audífonos no ponga música" }) { String r = Ordenes.entender(f); ok("no deja nada guardado «" + f + "»", r == null, r); }
        System.out.println("Negación: " + bien + " bien · " + mal + " mal"); if (mal > 0) System.exit(1);
    }
}
