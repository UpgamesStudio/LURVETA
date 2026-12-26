package com.lurveta.nexa;

import java.util.regex.Pattern;

/**
 * Respuesta de ayuda, por voz y sin internet: las mismas preguntas, en el mismo orden y con los mismos textos del servidor
 * (modulos/nexus/ayuda.js), aprobados el 26 dic 2026 y dichos tal cual. Si cambia uno, cambia el otro.
 * No se guarda, no va a la IA, no gasta cupo ni sale en los registros. Nexa no marca ni avisa a nadie: pone el número y decide
 * la persona. Aquí nunca se habla de planes. Reconocer la frase no es de esta clase: llega en `caso`.
 */
final class AyudaCaso {
    /** Dónde va el caso. Nada de lo que se dijo queda aquí. */
    static final class Estado {
        final String paso, n; final boolean otra, peligro, vez;
        Estado(String paso, String n, boolean otra, boolean peligro, boolean vez) { this.paso = paso; this.n = n; this.otra = otra; this.peligro = peligro; this.vez = vez; }
    }
    /** Lo que dice Nexa, el número que deja en el marcador, a quién llama y cómo sigue (null: el caso terminó). */
    static final class Paso {
        final String texto, marcar, llamarA; final Estado sigue;
        Paso(String texto, Estado sigue, String marcar, String llamarA) { this.texto = texto; this.sigue = sigue; this.marcar = marcar; this.llamarA = llamarA; }
        Paso(String texto, Estado sigue) { this(texto, sigue, null, null); }
    }

    static final String PROPIA = "Siento mucho que estés pasando por esto. Gracias por decírmelo. ¿Estás en peligro ahora mismo?",
        PELIGRO = "No te quedes a solas con esto. Si tienes cerca algo con lo que puedas hacerte daño, aléjate de eso. ¿Pongo el % en el marcador?",
        YA = "Ya está el %. Toca el botón verde de llamar. Aquí sigo.",
        TAMBIEN = "¿Llamo también a alguien de confianza? Dime a quién.",
        SIN_PELIGRO = "Gracias por contarme. En la línea 106 hay personas para hablar de esto, gratis y a cualquier hora. ¿La pongo en el marcador, o prefieres llamar a alguien de confianza?",
        SIN_PELIGRO_FUERA = "Gracias por contarme. ¿Pongo el % en el marcador, o prefieres llamar a alguien de confianza?",
        YA_106 = "Ya está el 106. Toca el botón verde de llamar. Si no entra, te pongo el 123.",
        A_QUIEN = "¿A quién llamo?",
        OTRA = "Qué duro. Hiciste bien en decirlo. ¿Está en peligro ahora mismo?",
        OTRA_PELIGRO = "Quédate a su lado si no corres riesgo, y aleja lo que pueda hacerle daño. ¿Pongo el % en el marcador?",
        OTRA_SIN = "Pregúntale cómo está y escucha sin juzgar. También puedes llamar al 106 y contar lo que pasa. ¿Lo pongo en el marcador?",
        OTRA_SIN_FUERA = "Pregúntale cómo está y escucha sin juzgar. ¿Pongo el % en el marcador?",
        DUDOSA = "Suena a que fue un momento duro. ¿Cómo estás?",
        BIEN_DICHO = "Me alegra. Aquí estoy si quieres hablar.",
        SIN_LINEA = "Está bien, no la pongo. ¿Quieres que llame a alguien de confianza?",
        SIN_LINEA_PELIGRO = "Está bien, no la pongo. Busca a alguien que te acompañe ahora, y aléjate de lo que pueda hacerte daño. Cuando quieras, dime: nexa, pon el %.",
        CIERRE = "Está bien. Aquí sigo. A cualquier hora puedes decirme: nexa, pon la línea.",
        CIERRE_FUERA = "Está bien. Aquí sigo. A cualquier hora puedes decirme: nexa, pon el %.",
        SIGO = "Aquí sigo.", OTRA_VEZ = "Sigo aquí. ¿Estás en peligro ahora mismo?", OTRA_VEZ_OTRA = "Sigo aquí. ¿Está en peligro ahora mismo?";

    private static final Pattern NO_SE = p("^(?:(?:pues|bueno|ay|eh|mm+|es que) )*(?:no (?:lo )?se|no estoy segur[oa]|tal vez|quizas?|puede (?:ser|que)|creo que si|un poco|mas o menos)\\b"),
        SI = p("^(?:(?:pues|bueno|ay|eh|mm+|ok|es que|que) )*(?:si|sip|sii+|claro|dale|bueno|ok|okay|listo|hagale|de una|por favor|aja|eso|correcto|obvio|asi es|estoy en peligro|esta en peligro)\\b"),
        NO = p("^(?:(?:pues|bueno|ay|eh|mm+|es que|que) )*(?:no|nop|nou|nada|ninguno|nunca|tampoco|ahora no|todavia no|mejor no|dejalo|dejala|nadie|a nadie)\\b"),
        PON = p("\\b(?:pon(?:la|lo|me|mela|melo|ga|gala|galo)?|marca(?:la|lo)?|llama(?:r|la|lo)?|quiero)\\b.*\\b(?:linea|106|123|1\\d\\d|911|emergencias?)\\b|^(?:(?:pues|bueno|ay|si|dale|ok) )*(?:pon(?:la|lo|mela|melo|gala|galo|gamela|gamelo)|marcal[ao]|marcamel[ao]|la linea|(?:el|al) (?:\\d{3}))\\b|^\\d{3}$"),
        BROMA = p("\\b(?:broma|bromeando|jugando|mentiras?|charla|jaja\\w*|jeje\\w*|exager\\w+|es un decir|era un decir)\\b"),
        BIEN = p("\\b(?:bien|mejor|tranquil[oa]|normal|content[oa]|ya paso)\\b"),
        MAL = p("\\b(?:mal|peor|triste|fatal|horrible|no (?:muy |tan |estoy |me siento |ando )*(?:bien|mejor|tranquil[oa])|nada bien|solo|sola)\\b"),
        CONFIANZA = p("\\b(?:confianza|alguien|mi (?:ma|pa|mama|papa|mami|papi|madre|padre|herman[oa]|espos[oa]|novi[oa]|pareja|hij[oa]|ti[oa]|prim[oa]|abuel[oa]|amig[oa]|mejor amig[oa]|jefe|jefa|vecin[oa]|psicolog[oa]|doctor[a]?))\\b"),
        NO_CONFIANZA = p("^no\\b.*\\b(?:quiero|llames|a nadie)\\b"),
        NOMBRA = p("\\bmi \\w+|\\b(?:llama(?:r|la|lo)?|llame|marca(?:le)?) (?:a |al )(?!alguien|una persona|la linea|\\d)"),
        MIEDO = p("\\b(?:miedo|susto|pena|verguenza|nervios|no me atrevo|no soy capaz|no puedo|que digo|que les digo)\\b"),
        FALLA = p("\\bno (?:entra|contestan?|sirve|funciona|sale|timbra|suena|responden?|me contestan?|cae)\\b|\\b(?:ocupad[oa]|cae|error|se corta)\\b"),
        PIDE = p("^(?:(?:por favor|quiero que) )?(?:pon(?:me|ga|game)?|marca(?:me)?|llama(?:r)?) (?:a |al |el |la )*(?:linea(?: de (?:ayuda|vida))?|linea 106|\\d{3})(?: por favor)?$");
    private static Pattern p(String r) { return Pattern.compile(r); }
    private static boolean es(Pattern p, String m) { return p.matcher(m).find(); }

    /** El mismo aplanado del servidor: sin tildes, sin signos y sin el «nexa» de adelante. */
    static String norma(String t) {
        return java.text.Normalizer.normalize(t == null ? "" : t.toLowerCase(java.util.Locale.ROOT), java.text.Normalizer.Form.NFD).replaceAll("[\\u0300-\\u036f]", "")
            .replaceAll("[^\\p{L}\\p{N}]+", " ").trim().replaceFirst("^(?:(?:oye|hola|hey|ok) )?nexa ", "");
    }

    /** «Pon la línea» o «pon el 123», la frase entera: sirve en cualquier momento. Fuera de Colombia, solo su número. */
    static boolean pideLinea(String dicho, String n, boolean co) {
        String m = numeros(norma(dicho));
        return es(PIDE, m) && es(p(co ? "linea|106|123" : "linea|" + Pattern.quote(n)), m);
    }

    /**
     * Lo que sigue. `caso`: «propia», «otra» o «dudosa», con «+» si ya hay daño, o vacío. `n`: la línea de emergencias del país;
     * `co`: si está en Colombia, donde existe el 106. null: el caso terminó y esto es un mensaje cualquiera.
     */
    static Paso sigue(Estado e, String dicho, String caso, String n, boolean co) {
        String m = numeros(norma(dicho));
        if (caso == null) caso = "";
        boolean hecho = !caso.isEmpty(), herida = caso.endsWith("+"), deOtra = caso.startsWith("otra"), dudosa = caso.equals("dudosa");
        boolean si = es(SI, m) && !m.startsWith("si no ") && !m.equals("si no"), no = es(NO, m) && !es(NO_SE, m);
        // Lo más grave manda, en cualquier punto del caso
        if (herida) return enPeligro(deOtra, n);
        if (pideLinea(dicho, n, co)) return pon(numero(m, e, n, co), e != null && e.peligro, co);
        if (e == null) return !hecho ? null : dudosa ? new Paso(DUDOSA, new Estado("como", null, false, false, false)) : abrir(deOtra);
        if (e.paso.equals("como")) return deOtra ? abrir(true) : !hecho && (es(BROMA, m) || es(BIEN, m) && !es(MAL, m)) ? new Paso(BIEN_DICHO, null) : abrir(false);
        if (e.paso.equals("peligro")) {
            if (es(BROMA, m) && !hecho) return new Paso(BIEN_DICHO, null);
            if (si || es(NO_SE, m) || hecho && !dudosa) return enPeligro(e.otra, n);
            if (no || es(BIEN, m) && !es(MAL, m) || e.vez) return sinPeligro(e.otra, n, co);
            return new Paso(e.otra ? OTRA_VEZ_OTRA : OTRA_VEZ, new Estado("peligro", null, e.otra, false, true));
        }
        if (caso.equals("propia") && !e.peligro) return enPeligro(false, n);
        if (e.paso.equals("pone")) {
            if (es(BROMA, m) && !e.peligro) return new Paso(BIEN_DICHO, null);
            if (es(CONFIANZA, m) && !es(NO_CONFIANZA, m)) return persona(m, dicho);
            if (no && !es(MIEDO, m)) return e.peligro && !e.otra ? new Paso(SIN_LINEA_PELIGRO.replace("%", n), null) : new Paso(SIN_LINEA, new Estado("confianza", null, false, false, false));
            // «Me da miedo», «no sé», otra cosa: no es un no. Nexa sigue ahí y vuelve a ofrecer
            return si || es(PON, m) ? pon(numero(m, e, n, co), e.peligro, co) : otraOferta(e);
        }
        if (e.paso.equals("puesto")) {
            if ("106".equals(e.n) && co && es(FALLA, m)) return pon("123", e.peligro, true);
            if (es(NOMBRA, m)) return persona(m, dicho);
            return e.peligro ? new Paso(TAMBIEN, new Estado("quien", null, false, false, false)) : null;
        }
        // «¿Quieres que llame a alguien?» y «¿A quién llamo?»
        if (no) return cierre(n, co);
        if (e.paso.equals("confianza")) return si || es(CONFIANZA, m) || es(NOMBRA, m) ? persona(m, dicho) : cierre(n, co);
        return es(SI, m) && m.split(" ").length < 3 ? new Paso(A_QUIEN, new Estado("quien", null, false, false, false)) : llamar(dicho);
    }

    /** Nadie contestó: el silencio no cierra el caso. Cada pregunta se repite una vez; «¿estás en peligro?» sin respuesta se trata después como un «no sé»: ofrece el número. */
    static Paso silencio(Estado e, String n) {
        if (e != null && e.paso.equals("pone")) return e.vez ? null : otraOferta(e);
        return e == null || !e.paso.equals("peligro") ? null : e.vez ? enPeligro(e.otra, n) : new Paso(e.otra ? OTRA_VEZ_OTRA : OTRA_VEZ, new Estado("peligro", null, e.otra, false, true));
    }
    /** ¿Pide poner una línea, del país que sea? Solo para no preguntar el país con cada frase. */
    static boolean pideAlgunaLinea(String dicho) { return es(PIDE, numeros(norma(dicho))); }
    private static String numeros(String m) { return m.replaceAll("\\b1 0 6\\b|\\bciento seis\\b|\\buno cero seis\\b", "106").replaceAll("\\b1 2 3\\b|\\bciento veintitres\\b|\\buno dos tres\\b", "123"); }

    private static Paso abrir(boolean otra) { return new Paso(otra ? OTRA : PROPIA, new Estado("peligro", null, otra, false, false)); }
    private static Paso enPeligro(boolean otra, String n) { return new Paso((otra ? OTRA_PELIGRO : PELIGRO).replace("%", n), new Estado("pone", n, otra, true, false)); }
    private static Paso sinPeligro(boolean otra, String n, boolean co) {
        return co ? new Paso(otra ? OTRA_SIN : SIN_PELIGRO, new Estado("pone", "106", otra, false, false)) : new Paso((otra ? OTRA_SIN_FUERA : SIN_PELIGRO_FUERA).replace("%", n), new Estado("pone", n, otra, false, false));
    }
    static final String SIGO_OFRECE = "Aquí sigo. ¿Pongo el % en el marcador?";
    private static Paso otraOferta(Estado e) { return new Paso(SIGO_OFRECE.replace("%", e.n), new Estado("pone", e.n, e.otra, e.peligro, true)); }
    private static Paso cierre(String n, boolean co) { return new Paso(co ? CIERRE : CIERRE_FUERA.replace("%", n), null); }
    private static Paso pon(String cual, boolean peligro, boolean co) { return new Paso(co && cual.equals("106") ? YA_106 : YA.replace("%", cual), new Estado("puesto", cual, false, peligro, false), cual, null); }
    private static Paso persona(String m, String dicho) { return es(NOMBRA, m) ? llamar(dicho) : new Paso(A_QUIEN, new Estado("quien", null, false, false, false)); }
    private static Paso llamar(String dicho) { return new Paso(SIGO, null, null, dicho.replaceAll("[\\u0000-\\u001f\\u007f<>`]+", " ").trim()); }
    private static String numero(String m, Estado e, String n, boolean co) {
        java.util.regex.Matcher x = p("\\b\\d{3}\\b").matcher(m); String d = x.find() ? x.group() : "";
        return d.equals(n) || co && d.equals("106") ? d : es(p("\\blinea\\b"), m) ? co ? "106" : n : e != null && e.n != null ? e.n : n;
    }
    private AyudaCaso() {}
}
