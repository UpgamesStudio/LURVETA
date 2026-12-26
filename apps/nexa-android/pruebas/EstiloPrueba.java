package com.lurveta.nexa;

/** 0.7, lámina 17: cómo se ve la burbuja y de qué habla el mensaje del día, como lo dice la gente. */
public class EstiloPrueba {
    static int bien = 0, mal = 0;
    static void ok(String que, boolean v, Object d) { if (v) bien++; else { mal++; System.out.println("  ✗ " + que + "  → " + d); } }
    static void es(String trae, String... fs) { for (String f : fs) { String r = Ordenes.entender(f); ok(f, r != null && r.contains("\"tipo\":\"estilo\"") && r.contains(trae), r); } }
    static void msj(String que, String tema, String... fs) { for (String f : fs) { String r = Ordenes.entender(f); ok(f, r != null && r.contains("\"tipo\":\"mensajedia\"") && r.contains("\"que\":\"" + que + "\"") && (tema.isEmpty() || r.contains("\"tema\":\"" + tema + "\"")), r); } }
    static void no(String... fs) { for (String f : fs) { String r = Ordenes.entender(f); ok("no: " + f, r == null || !r.matches("(?s).*\"tipo\":\"(?:estilo|mensajedia)\".*"), r); } }

    public static void main(String[] a) {
        String P = "\"que\":\"poner\",\"cual\":\"";
        es(P + "brasa", "ponte en ámbar", "nexa ponte en ámbar", "ponte ámbar", "ponte naranja", "ponte de color naranja", "vuélvete dorada", "cambia la burbuja a naranja", "pon la burbuja anaranjada", "quiero la burbuja naranja", "te quiero ver en ámbar", "ponte el estilo brasa", "pon el estilo brasa", "ponte amarilla porfa", "cámbiate a naranja", "píntate de naranja");
        es(P + "papel", "ponte clara", "ponte blanca", "ponte en blanco", "cambia la burbuja a blanca", "pon la burbuja blanca", "quiero que te pongas blanca", "ponte en papel", "ponte de color crema", "la burbuja la quiero blanca", "usa el estilo papel");
        es(P + "hilo", "ponte finita", "ponte delgadita", "hazte chiquita", "ponte como un hilo", "ponte en hilo", "ponte casi invisible", "hazte más discreta", "pon la burbuja más pequeña", "ponte que casi no se te vea");
        es(P + "orbita", "ponte como siempre", "ponte negra", "vuelve la burbuja a la de siempre", "ponte normal", "ponte como antes", "ponte en órbita", "vuélvete negra otra vez", "deja la burbuja como antes", "pon la burbuja normal");
        es("\"que\":\"ver\",\"cual\":\"\"", "cambia de color", "cámbiate de color", "cambia el color de la burbuja", "cambia de estilo", "qué estilos tienes", "qué colores tienes", "cómo te puedes ver", "cambia cómo te ves", "no me gusta cómo te ves", "estilos de la burbuja", "puedo cambiar el color de la burbuja", "cambia tu look", "muéstrame los estilos");
        es("\"que\":\"ver\",\"cual\":\"papel\"", "muéstrame el estilo papel"); es("\"que\":\"ver\",\"cual\":\"hilo\"", "muéstrame el estilo hilo");
        es("\"dicho\":\"azul\"", "ponte azul", "pon la burbuja azul", "ponte de color azul"); es("\"dicho\":\"rosada\"", "ponte rosada");
        es("\"que\":\"probar\",\"cual\":\"brasa\"", "prueba el estilo brasa", "a ver cómo te ves en ámbar", "pruébate la naranja", "cómo te verías naranja", "quiero probar el ámbar"); es("\"que\":\"probar\",\"cual\":\"papel\"", "prueba el estilo papel", "cómo te ves en blanco");
        es("\"que\":\"quedarse\"", "quédate así", "esta me gusta", "así me gustas", "me gusta así", "quédate con esa");
        no("ponte en silencio", "ponte a trabajar", "ponte las pilas", "hazte a un lado", "pon la pantalla negra", "pon el celular en modo oscuro", "ponte de acuerdo con Nati", "pon la linterna", "quiero una camisa blanca", "pon papel en la lista del mercado", "cambia la foto de perfil", "pon la letra más grande", "pon música", "ver la foto blanca",
            "a ver la foto de Nati", "cómo te sientes", "quédate callada", "quédate ahí", "ponme una canción", "abre la burbuja de mensajes", "qué color es este", "de qué color es la camisa", "cambia el tema de WhatsApp a oscuro", "prueba la cámara", "ponte seria", "hazte la dormida", "cambia la canción", "cambia de canción", "pon lectura clara", "pon la burbuja más arriba", "quiero verte en el espejo");

        msj("una", "ciencia", "hoy háblame de ciencia", "háblame hoy de ciencia", "nexa hoy háblame de ciencia", "dime una frase de ciencia", "dame una frase sobre ciencia", "dime algo de ciencia hoy", "otra frase de ciencia", "hoy quiero una frase de científicos");
        msj("una", "naturaleza", "hoy háblame de la naturaleza", "dime una frase del mar", "hoy dame una de naturaleza"); msj("una", "", "dime una frase", "otra frase", "dame una frase bonita", "dime una reflexión");
        msj("mas", "ciencia", "háblame de ciencia", "háblame también de ciencia", "agrega ciencia a mi mensaje del día", "ponme frases de ciencia", "quiero frases de ciencia en el mensaje del día", "háblame de ciencia todos los días"); msj("mas", "naturaleza", "agrega naturaleza al mensaje del día", "ponle frases de naturaleza"); msj("mas", "ciencia,naturaleza", "háblame de ciencia y naturaleza");
        msj("menos", "animo", "ya no más de ánimo", "ya no me hables de ánimo", "no más frases de ánimo", "quita las frases de ánimo", "no quiero más frases motivacionales", "no me des más frases de motivación", "deja de hablarme de motivación"); msj("menos", "filosofia", "ya no me hables de filosofía", "quita filosofía del mensaje del día", "me aburrieron las frases de filosofía");
        msj("solo", "ciencia", "solo háblame de ciencia", "que mi mensaje del día sea de ciencia", "que las frases sean solo de ciencia"); msj("ver", "", "temas del mensaje del día", "de qué me hablas en el mensaje del día", "cambia los temas del mensaje del día", "que mi mensaje del día sea de fútbol");
        msj("apagar", "", "apaga el mensaje del día", "ya no quiero el mensaje del día", "no quiero más frases de la mañana", "quita el mensaje diario", "no me des más el mensaje del día"); msj("prender", "", "prende el mensaje del día", "vuelve a darme el mensaje del día", "quiero el mensaje del día todos los días");
        String r = Ordenes.entender("cuál es el mensaje de hoy"); ok("preguntar por el de hoy sigue igual", "[{\"tipo\":\"mensajedia\"}]".equals(r), r);
        no("háblame de tu día", "háblame de Nati", "qué es la ciencia", "háblame de la ciencia de datos", "quiero estudiar ciencia", "quita la canción", "ya no más", "ya no quiero", "no me hables", "agrega leche a la lista", "dale ánimo a Nati", "mándale un mensaje de ánimo a Nati", "dile a mamá que tenga ánimo", "busca frases de ciencia en Google", "abre la app de ciencia", "quita el despertador", "apaga la alarma del día", "mis mensajes de hoy", "quita los mensajes");

        // Las listas por tema
        for (String t : MensajeDia.TEMA) {
            int n = 0; for (int i = 0; i < MensajeDia.total(); i++) if (MensajeDia.es(i, t)) n++;
            ok(t + ": al menos veinte frases", n >= 20, n);
            String u = "0,1,2"; java.util.Set<Integer> s = new java.util.HashSet<>(); boolean fuera = false; int ult = -1, libres = 0; for (int i = 3; i < MensajeDia.total(); i++) if (MensajeDia.es(i, t)) libres++;
            for (int d = 0; d < libres; d++) { String[] v = new String[1]; ult = MensajeDia.siguiente(u, 31 * d + 5, t, v); u = v[0]; fuera |= !MensajeDia.es(ult, t); s.add(ult); }
            ok(t + ": todas las suyas sin repetir y ninguna de otro", !fuera && s.size() == libres, s.size() + " de " + libres);
            String[] v = new String[1]; int k = MensajeDia.siguiente(u, 9, t, v); ok(t + ": otra vuelta, sin repetir la última", MensajeDia.es(k, t) && k != ult, k + " " + ult);
            if (!t.equals("filosofia")) ok(t + ": lo que ya salió de otros temas no se olvida", ("," + v[0] + ",").contains(",0,"), v[0]);
        }
        for (int i = 0; i < 119; i++) ok("lo de siempre sigue saliendo gratis: " + i, MensajeDia.es(i, MensajeDia.SIEMPRE), MensajeDia.frase(i));
        ok("sin escoger, no salen las de los temas nuevos", !MensajeDia.es(119, MensajeDia.SIEMPRE) && !MensajeDia.es(MensajeDia.total() - 1, MensajeDia.SIEMPRE), "");
        ok("el sol, con Naturaleza escogida, es de Naturaleza", MensajeDia.temaDe(2, "filosofia,naturaleza").equals("naturaleza") && MensajeDia.temaDe(2, "filosofia,animo").equals("filosofia"), MensajeDia.temaDe(2, "filosofia"));

        // Los colores: lo que se escribe encima se lee en los cuatro estilos (AAA con Lectura clara, AA sin ella), y el aro se distingue
        for (boolean clara : new boolean[] { false, true }) { Tema.poner(clara, 1f);
            for (int e = 0; e < 4; e++) { Tema.estilo(e); String n = Estilo.NOMBRE[e] + (clara ? ", lectura clara" : "");
                ok(n + ": letra " + c(Tema.ET, Tema.EF), c(Tema.ET, Tema.EF) >= (clara ? 7 : 4.5), ""); ok(n + ": lo que falta por decir " + c(Tema.EN, Tema.EF), c(Tema.EN, Tema.EF) >= (clara ? 7 : 4.5), "");
                ok(n + ": aro " + c(Tema.EA, Tema.EF), c(Tema.EA, Tema.EF) >= (clara ? 7 : 4.5), ""); ok(n + ": apagada " + c(Tema.EG, Tema.EF), c(Tema.EG, Tema.EF) >= (clara ? 4.5 : 3), ""); if (clara) ok(n + ": punto " + c(Tema.EP, Tema.EF), c(Tema.EP, Tema.EF) >= 4.5, ""); }
            Tema.estilo(0); ok("Órbita es la de siempre", Tema.EF == Tema.BG && Tema.EA == Tema.CR && Tema.EP == Tema.AM && Tema.ET == Tema.CR && Tema.EG == Tema.OS && Tema.EN == Tema.APAGADA && Tema.EB == Tema.BD, ""); }
        System.out.println("A tu gusto: " + bien + " bien · " + mal + " mal"); if (mal > 0) System.exit(1);
    }
    static double l(int c) { double s = 0; double[] w = { .2126, .7152, .0722 }; for (int i = 0; i < 3; i++) { double v = ((c >> (16 - 8 * i)) & 255) / 255.0; s += w[i] * (v <= .03928 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4)); } return s; }
    static double c(int a, int b) { double x = l(a), y = l(b); return Math.round(100 * (Math.max(x, y) + .05) / (Math.min(x, y) + .05)) / 100.0; }
}
