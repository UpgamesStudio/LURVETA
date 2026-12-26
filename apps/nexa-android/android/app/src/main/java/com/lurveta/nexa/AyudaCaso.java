package com.lurveta.nexa;

import static com.lurveta.nexa.AyudaPatrones.*;

import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Respuesta de ayuda, por voz y sin internet: las mismas preguntas, en el mismo orden y con los mismos textos del servidor
 * (modulos/nexus/ayuda.js). El dueño aprobó la lista completa el 26 dic 2026: se dicen tal cual. Si cambia uno, cambia el otro.
 * No se guarda, no va a la IA, no gasta cupo ni sale en los registros. Nexa no marca ni avisa a nadie: pone el número y decide
 * la persona. Aquí nunca se habla de planes. Reconocer la frase es de Apoyo (llega en `caso`), y entender lo que contesta, de AyudaLee.
 */
final class AyudaCaso {
    /** Los números del país: `n` el de emergencias y `a` el de apoyo, para marcar; nT y aT, como se leen. null: no hay uno confirmado. */
    static final class Linea {
        final String n, nT, a, aT; final boolean co;
        Linea(String n, String nT, String a, String aT, boolean co) { this.n = n; this.nT = nT; this.a = a; this.aT = aT; this.co = co; }
    }
    /** Dónde va el caso. Nada de lo que se dijo queda aquí. `callo`: ya preguntó otra vez porque nadie contestó. */
    static final class Estado {
        final String paso, n; final boolean otra, peligro, callo; final int dudas;
        Estado(String paso, String n, boolean otra, boolean peligro, int dudas, boolean callo) { this.paso = paso; this.n = n; this.otra = otra; this.peligro = peligro; this.dudas = dudas; this.callo = callo; }
        Estado(String paso, String n, boolean otra, boolean peligro, int dudas) { this(paso, n, otra, peligro, dudas, false); }
    }
    /** Lo que dice Nexa, el número que deja en el marcador, a quién llama y cómo sigue (null: el caso terminó). */
    static final class Paso {
        final String texto, marcar, llamarA; final Estado sigue;
        Paso(String texto, Estado sigue, String marcar, String llamarA) { this.texto = texto; this.sigue = sigue; this.marcar = marcar; this.llamarA = llamarA; }
        Paso(String texto, Estado sigue) { this(texto, sigue, null, null); }
    }

    static final String PROPIA = "Siento mucho que estés pasando por esto. Gracias por decírmelo. ¿Estás en peligro ahora mismo?",
        PELIGRO_DICE = "No te quedes a solas con esto. Si tienes cerca algo con lo que puedas hacerte daño, aléjate de eso. ¿Pongo el % en el marcador?",
        YA = "Ya está el %. Toca el botón verde de llamar. Aquí sigo.",
        TAMBIEN = "¿Llamo también a alguien de confianza? Dime a quién.",
        SIN_PELIGRO_CO = "Gracias por contarme. En la línea 106 hay personas para hablar de esto, gratis y a cualquier hora. ¿La pongo, o prefieres llamar a alguien de confianza?",
        SIN_PELIGRO_FUERA = "Gracias por contarme. ¿Pongo el % en el marcador, o prefieres llamar a alguien de confianza?",
        YA_LINEA = "Ya está el %a. Toca el botón verde de llamar. Si no entra, te pongo el %n.",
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
        // Trozos de los mismos textos: donde no hay número confirmado y cuando no se entendió
        SIGO = "Aquí sigo.", BUSCA = "Aquí sigo. Busca a alguien que te acompañe ahora.", GRACIAS = "Gracias por contarme.", SIN_MAS = "Está bien. Aquí sigo.",
        OFRECE = "¿Quieres que llame a alguien de confianza?", PONGO = "¿Pongo el % en el marcador?", OTRA_ESCUCHA = "Pregúntale cómo está y escucha sin juzgar.",
        PELIGRO_SIN = "No te quedes a solas con esto. Si tienes cerca algo con lo que puedas hacerte daño, aléjate de eso.", OTRA_PELIGRO_SIN = "Quédate a su lado si no corres riesgo, y aleja lo que pueda hacerle daño.",
        SIN_NUMERO = "No tengo confirmado el número de emergencias de tu país. Si lo sabes, llama ahora.",
        // Solo por voz: a «¿Estás en peligro ahora mismo?» no contestó nadie
        OTRA_VEZ = "Sigo aquí. ¿Estás en peligro ahora mismo?", OTRA_VEZ_OTRA = "Sigo aquí. ¿Está en peligro ahora mismo?";

    private static boolean es(Pattern p, String m) { return p.matcher(m).find(); }
    private static String con(String t, String n) { return t.replace("%", n == null ? "" : n); }
    private static String cifras(String t) { return t == null ? "" : t.replaceAll("\\D", ""); }
    private static String o(String a, String b) { return a != null ? a : b; }

    /** ¿Pide poner una línea, del país que sea? Solo para no preguntar el país con cada frase. */
    static boolean pideAlgunaLinea(String dicho) { return es(PIDE_LINEA, numeros(AyudaLee.norma(dicho))); }
    /** Con un caso abierto y otra pregunta sin contestar («¿Lo envío?», «¿A cuál Camila?», «¿Qué le digo?»): lo que dice es para esa pregunta. No lo es una frase de ayuda, pedir la línea o una emergencia, ni nada mientras no diga si está en peligro. */
    static boolean paraOtraPregunta(Estado e, String dicho, String caso) { return e != null && !e.paso.equals("peligro") && caso.isEmpty() && !pideAlgunaLinea(dicho) && Socorro.cual(dicho) == 0; }
    /** Por voz los números llegan de varias formas: «uno cero seis», «1 0 6». */
    private static String numeros(String m) { for (int i = 0; i < CIFRAS.length; i++) m = CIFRAS[i].matcher(m).replaceAll(CIFRA[i]); return m.replaceAll("\\b(\\d) (\\d) (\\d)\\b", "$1$2$3"); }

    /** Lo que sigue. `caso`: el de Apoyo («propia», «otra», «dudosa», con «+» si ya hay daño) o vacío. null: el caso terminó, o es un mensaje cualquiera. */
    static Paso sigue(Estado estado, String dicho, String caso, Linea l) { return new AyudaCaso(estado, dicho, caso, l).sigue(); }

    private final Estado e; private final String dicho, caso, m, urgente, apoyo; private final Linea l; private final boolean hecho, herida, deOtra, dudosa;
    private AyudaCaso(Estado estado, String dicho, String caso, Linea l) {
        this.dicho = dicho == null ? "" : dicho; this.caso = caso == null ? "" : caso; this.l = l; m = numeros(AyudaLee.norma(this.dicho));
        e = estado == null ? new Estado("", null, false, false, 0) : estado; urgente = o(l.n, l.a); apoyo = o(l.a, l.n);
        hecho = !this.caso.isEmpty(); herida = this.caso.endsWith("+"); deOtra = this.caso.startsWith("otra"); dudosa = this.caso.equals("dudosa");
    }
    private String tx(String n) { return n != null && n.equals(l.a) ? l.aT : l.nT; }
    private Estado va(String paso, String n, int dudas) { return new Estado(paso, n, e.otra, e.peligro, dudas); }
    private Paso enPeligro(boolean otra) {
        return urgente == null ? new Paso((otra ? OTRA_PELIGRO_SIN : PELIGRO_SIN) + " " + SIN_NUMERO + " " + OFRECE, new Estado("confianza", null, otra, true, 0))
            : new Paso(con(otra ? OTRA_PELIGRO : PELIGRO_DICE, tx(urgente)), new Estado("pone", urgente, otra, true, 0));
    }
    private Paso sinPeligro(boolean otra) {
        return apoyo == null ? new Paso((otra ? OTRA_ESCUCHA : GRACIAS) + " " + OFRECE, new Estado("confianza", null, otra, false, 0))
            : new Paso(l.co ? otra ? OTRA_SIN : SIN_PELIGRO_CO : con(otra ? OTRA_SIN_FUERA : SIN_PELIGRO_FUERA, tx(apoyo)), new Estado("pone", apoyo, otra, false, 0));
    }
    private static Paso abrir(boolean otra) { return new Paso(otra ? OTRA : PROPIA, new Estado("peligro", null, otra, false, 0)); }
    private Paso abierto(String texto) { return new Paso(texto, va("abierto", e.n, 0)); }
    private Paso cierre() { return abierto(l.co ? CIERRE : apoyo != null ? con(CIERRE_FUERA, tx(o(e.n, apoyo))) : SIN_MAS); }
    private Paso pon(String n) { return n == null ? abierto(SIN_NUMERO + " " + BUSCA) : new Paso(n.equals(l.a) && l.n != null && !l.a.equals(l.n) ? YA_LINEA.replace("%a", tx(n)).replace("%n", l.nT) : con(YA, tx(n)), va("puesto", n, 0), n, null); }
    private Paso persona(String quien) {
        if (quien != null && !quien.isEmpty()) { String a = quien.replaceAll("[\\u0000-\\u001f\\u007f<>`]+", " ").trim(); return new Paso(SIGO, va("abierto", null, 0), null, a.length() > 60 ? a.substring(0, 60) : a); }
        return e.paso.equals("quien") ? duda() : new Paso(A_QUIEN, va("quien", null, 0));
    }
    /** No se entendió: ni cierra ni repite la pregunta. Ofrece lo otro, la persona o la línea; a la tercera, queda ahí. */
    private Paso duda() {
        int dudas = e.dudas + 1; String linea = e.peligro ? urgente : apoyo;
        if (dudas > 2) return abierto(BUSCA);
        if (e.paso.equals("pone") || linea == null) return new Paso(SIGO + " " + OFRECE, va("confianza", null, dudas));
        return new Paso(SIGO + " " + con(PONGO, tx(linea)), va("pone", linea, dudas));
    }
    private String pedido() { String x = cifras(m); return !x.isEmpty() && x.equals(cifras(l.a)) ? l.a : !x.isEmpty() && x.equals(cifras(l.n)) ? l.n : m.matches(".*\\blinea\\b.*") ? apoyo : o(e.n, urgente); }

    private static final Pattern CORTE = Pattern.compile("\\s+(?:que|porque|y|pero|por favor|ya|ahora|r[aá]pido|me quiero|no quiero)(?=\\s|$)", Pattern.CASE_INSENSITIVE | Pattern.UNICODE_CASE),
        A_LINEA = Pattern.compile("^(?:la )?(?:linea|\\d{3}|emergencias?|(?:una |la )?(?:ambulancia|policia)|bomberos)\\b"), A_ALGUIEN = Pattern.compile("^(?:alguien|una persona|cualquiera|que|quien)\\b");
    /** Si la misma frase pide llamar a alguien o a una línea («…, llama a mi mamá»), eso va primero. No cuenta «mi mamá me llama a cada rato». */
    private Paso llamada() {
        Matcher x = LLAMA_A.matcher(dicho); if (!x.find()) return null;
        String a = CORTE.split(x.group(2), 2)[0].trim(), k = AyudaLee.norma(a);
        if (es(A_LINEA, k)) { String n = cifras(k); return pon(!n.isEmpty() && n.equals(cifras(l.a)) ? l.a : !n.isEmpty() && n.equals(cifras(l.n)) ? l.n : k.contains("linea") ? apoyo : urgente); }
        return persona(k.isEmpty() || es(A_ALGUIEN, k) ? "" : a);
    }

    private Paso sigue() {
        // Lo más grave manda, en cualquier punto del caso. Solo va antes lo que pide de una vez: que llame a alguien
        if (hecho) { Paso p = llamada(); if (p != null) return p; }
        if (herida) return enPeligro(deOtra);
        if (es(PIDE_LINEA, m) && (m.contains("linea") || !cifras(m).isEmpty() && (cifras(m).equals(cifras(l.a)) || cifras(m).equals(cifras(l.n))))) return pon(pedido());
        if (e.paso.isEmpty()) return !hecho ? null : dudosa ? new Paso(DUDOSA, new Estado("como", null, false, false, 0)) : abrir(deOtra);

        if (e.paso.equals("como")) return deOtra ? abrir(true) : !hecho && (es(BROMA, m) || es(BIEN, m) && !es(MAL, m)) ? new Paso(BIEN_DICHO, null) : abrir(false);
        // A «¿Estás en peligro?», una frase dudosa pesa como un sí, menos si contestó que no o si habla de sentirse sin compañía
        if (hecho && (!dudosa || e.paso.equals("peligro") && !es(SIN_COMPANIA, m) && !AyudaLee.leer(dicho, l, e.paso).tipo.equals("no"))) return enPeligro(deOtra || dudosa && e.otra);
        if (hecho && e.paso.equals("abierto")) return abrir(e.otra);
        if (es(BROMA, m) && !hecho && !e.peligro && !e.paso.equals("abierto")) return new Paso(BIEN_DICHO, null);
        AyudaLee.R r = AyudaLee.leer(dicho, l, e.paso);
        if (e.paso.equals("peligro")) return r.tipo.equals("no") ? sinPeligro(e.otra) : enPeligro(e.otra);      // en la duda, primero el número de emergencias
        if (r.tipo.equals("persona")) return persona(r.quien);
        if (r.tipo.equals("linea")) return pon(o(o(r.n, e.n), e.peligro ? urgente : apoyo));
        if (e.paso.equals("puesto")) {
            if (r.tipo.equals("falla")) return e.n != null && e.n.equals(l.a) && l.n != null && !l.n.equals(l.a) ? pon(l.n) : new Paso(TAMBIEN, va("quien", null, 0));
            if (e.peligro) return new Paso(TAMBIEN, va("quien", null, 0));
            return es(OTRA_COSA, m) ? null : abierto(SIGO);
        }
        if (e.paso.equals("abierto")) return r.tipo.equals("si") && apoyo != null ? pon(o(e.n, e.peligro ? urgente : apoyo)) : r.tipo.equals("no") ? new Paso(SIGO, null) : null;
        if (!e.peligro && es(OTRA_COSA, m)) return null;
        if (e.paso.equals("pone")) {
            if (r.tipo.equals("si")) return pon(e.n);
            if (!r.tipo.equals("no")) return duda();
            return e.peligro && !e.otra ? abierto(con(SIN_LINEA_PELIGRO, tx(e.n))) : new Paso(SIN_LINEA, va("confianza", null, 0));
        }
        // «¿Quieres que llame a alguien?» y «¿A quién llamo?»
        return r.tipo.equals("no") ? cierre() : r.tipo.equals("si") && e.paso.equals("confianza") ? new Paso(A_QUIEN, va("quien", null, 0)) : duda();
    }

    /** Nadie contestó: el silencio no cierra el caso. Cada pregunta se repite una vez; «¿estás en peligro?» sin respuesta se trata después como un «no sé»: ofrece el número. */
    static Paso silencio(Estado e, Linea l) {
        if (e == null || e.paso.equals("abierto") || e.paso.equals("puesto") || e.paso.equals("como")) return null;
        if (e.paso.equals("peligro")) return e.callo ? new AyudaCaso(e, "", "", l).enPeligro(e.otra) : new Paso(e.otra ? OTRA_VEZ_OTRA : OTRA_VEZ, new Estado("peligro", null, e.otra, false, 0, true));
        if (e.callo) return null;
        String linea = e.peligro ? o(l.n, l.a) : o(l.a, l.n); if (linea == null) return null;
        return new Paso(SIGO + " " + con(PONGO, linea.equals(l.a) ? l.aT : l.nT), new Estado("pone", linea, e.otra, e.peligro, e.dudas, true));
    }
}
