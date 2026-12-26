package com.lurveta.nexa;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * 0.6.6: el hilo de la conversación, probado por conversación completa (8 a 10 vueltas), no por frase suelta. Cada vuelta
 * pasa como en el teléfono: primero lo que se entiende con lo anterior, después las reglas, y si nada, la charla.
 * Mide también cuánto tarda en decidir cada vuelta. Nombres y textos inventados.
 */
public class HiloPrueba {
    static int bien = 0, mal = 0;
    static long peor = 0;

    static void es(String que, Object obtenido, Object esperado) {
        if (String.valueOf(esperado).equals(String.valueOf(obtenido))) { bien++; return; }
        mal++;
        System.out.println("  ✗ " + que + "\n      esperado: " + esperado + "\n      obtenido: " + obtenido);
    }

    // Los pasos de Ordenes son planos: «"clave":"valor"» o «"clave":número»
    static List<Map<String, String>> mapas(String json) {
        List<Map<String, String>> l = new ArrayList<>();
        if (json == null) return l;
        Matcher o = Pattern.compile("\\{([^{}]*)\\}").matcher(json);
        while (o.find()) {
            Map<String, String> m = new LinkedHashMap<>();
            Matcher kv = Pattern.compile("\"([^\"]+)\":(?:\"((?:[^\"\\\\]|\\\\.)*)\"|([0-9.]+|true|false))").matcher(o.group(1));
            while (kv.find()) m.put(kv.group(1), kv.group(2) != null ? kv.group(2).replace("\\\"", "\"") : kv.group(3));
            l.add(m);
        }
        return l;
    }

    /** Una vuelta: lo que se decidió hacer. respuesta: lo que Nexa dice; privada: si trae mensajes o la pantalla. */
    static String vuelta(Hilo h, long t, String frase, String respuesta, boolean privada) {
        long t0 = System.nanoTime();
        h.dijo(t, frase, "reglas", null);
        String p = h.resolver(t, frase, x -> Ordenes.entender(x) != null);
        String via = "hilo";
        if (p == null) { p = Ordenes.entender(frase); via = "reglas"; }
        if (p == null) via = "chat";
        h.pasos(p == null ? null : mapas(p), via);
        peor = Math.max(peor, System.nanoTime() - t0);
        h.respondio(t, true, respuesta, privada);
        return p == null ? "CHARLA" : p;
    }

    public static void main(String[] a) {
        long m = 60_000L;

        // 1. Audios y mensajes, «el otro», «el de antes», «¿y ella qué dijo?», «¿y de Nati?», «no, a mamita», «olvida eso»
        Hilo h = new Hilo();
        long t = 1_000_000;
        es("1.1 el audio de mamita", vuelta(h, t, "pon el audio de mamita", "Suena el audio de Mamita.", false), "[{\"tipo\":\"mensajes\",\"modo\":\"audio\",\"de\":\"mamita\"}]");
        es("1.2 y ahora el otro: el audio anterior de ella", vuelta(h, t += 20000, "y ahora el otro", "Suena el audio de Mamita.", false), "[{\"tipo\":\"mensajes\",\"modo\":\"audio\",\"de\":\"mamita\",\"cual\":\"2\"}]");
        es("1.3 el otro, otra vez", vuelta(h, t += 15000, "nexa el otro", "Suena el audio de Mamita.", false), "[{\"tipo\":\"mensajes\",\"modo\":\"audio\",\"de\":\"mamita\",\"cual\":\"3\"}]");
        es("1.4 el de antes", vuelta(h, t += 15000, "el de antes", "Suena el audio de Mamita.", false), "[{\"tipo\":\"mensajes\",\"modo\":\"audio\",\"de\":\"mamita\",\"cual\":\"2\"}]");
        es("1.5 repítelo: lo último que dijo", vuelta(h, t += 9000, "repítelo", "Suena el audio de Mamita.", false), "[{\"tipo\":\"hilo\",\"modo\":\"repite\"}]");
        es("1.6 ¿y ella qué dijo?", vuelta(h, t += 30000, "¿y ella qué dijo?", "Mamita escribió: ...", true), "[{\"tipo\":\"mensajes\",\"modo\":\"leer\",\"de\":\"mamita\"}]");
        es("1.7 ¿y de Nati?", vuelta(h, t += 20000, "y de nati", "Nati escribió: ...", true), "[{\"tipo\":\"mensajes\",\"modo\":\"leer\",\"de\":\"nati\"}]");
        es("1.8 no, a mamita (corrige la persona)", vuelta(h, t += 8000, "no, a mamita", "Mamita escribió: ...", true), "[{\"tipo\":\"mensajes\",\"modo\":\"leer\",\"de\":\"mamita\"}]");
        es("1.9 repítelo después de leer: es privado", h.respuesta()[1], "1");
        es("1.10 olvida eso", vuelta(h, t += 5000, "olvida eso", "Listo, empecemos de nuevo.", false), "[{\"tipo\":\"hilo\",\"modo\":\"olvidar\"}]");
        h.olvidar();
        es("1.11 tras olvidar, «el otro» ya no sabe de qué", h.resolver(t += 2000, "el otro", x -> Ordenes.entender(x) != null), null);

        // 2. Volumen, brillo, la charla y «mándale eso a…» (reglas, charla e hilo mezclados)
        h = new Hilo(); t = 5_000_000;
        es("2.1 sube el volumen", vuelta(h, t, "sube el volumen", "Subí el volumen.", false), "[{\"tipo\":\"volumen\",\"direccion\":\"subir\"}]");
        es("2.2 más", vuelta(h, t += 4000, "más", "Subí el volumen.", false), "[{\"tipo\":\"volumen\",\"direccion\":\"subir\"}]");
        es("2.3 bájale", vuelta(h, t += 4000, "bájale", "Bajé el volumen.", false), "[{\"tipo\":\"volumen\",\"direccion\":\"bajar\"}]");
        es("2.4 baja el brillo", vuelta(h, t += 6000, "baja el brillo", "Bajé el brillo.", false), "[{\"tipo\":\"brillo\",\"direccion\":\"bajar\"}]");
        es("2.5 un poco más: el brillo, que fue lo último", vuelta(h, t += 4000, "un poco más", "Bajé el brillo.", false), "[{\"tipo\":\"brillo\",\"direccion\":\"bajar\"}]");
        es("2.6 una pregunta de charla", vuelta(h, t += 9000, "qué es un agujero negro", "Es un lugar del espacio donde la gravedad no deja salir ni la luz.", false), "CHARLA");
        es("2.7 repite", vuelta(h, t += 9000, "repite", "Es un lugar del espacio donde la gravedad no deja salir ni la luz.", false), "[{\"tipo\":\"hilo\",\"modo\":\"repite\"}]");
        es("2.8 mándale eso a Nati", vuelta(h, t += 9000, "mándale eso a Nati", "Le envié a Nati por WhatsApp.", false), "[{\"tipo\":\"whatsapp\",\"contacto\":\"Nati\",\"texto\":\"Es un lugar del espacio donde la gravedad no deja salir ni la luz.\"}]");
        es("2.9 no, mejor a papá", vuelta(h, t += 7000, "no, mejor a papá", "Le envié a Papá por WhatsApp.", false), "[{\"tipo\":\"whatsapp\",\"contacto\":\"papá\",\"texto\":\"Es un lugar del espacio donde la gravedad no deja salir ni la luz.\"}]");
        es("2.10 habla más despacio", vuelta(h, t += 7000, "habla más despacio", "Listo, hablo más despacio.", false), "[{\"tipo\":\"voz\",\"ritmo\":\"menos\"}]");
        es("2.11 más: más despacio todavía", vuelta(h, t += 4000, "más", "Listo, hablo más despacio.", false), "[{\"tipo\":\"voz\",\"ritmo\":\"menos\"}]");
        es("2.12 lo hecho desde la charla, sin el texto enviado", h.hechoDesdeLaCharla(t + 1000), "le escribí a Nati por WhatsApp; le escribí a papá por WhatsApp; cambié la velocidad de mi voz");

        // 3. Música, la agenda por días, un mensaje y una llamada corregida
        h = new Hilo(); t = 9_000_000;
        es("3.1 pon despacito en youtube", vuelta(h, t, "pon despacito en youtube", "Puse Despacito en YouTube.", false), "[{\"tipo\":\"musica\",\"texto\":\"despacito\",\"app\":\"youtube\"}]");
        es("3.2 ese no", vuelta(h, t += 10000, "ese no", "Pasé a la siguiente.", false), "[{\"tipo\":\"media\",\"tecla\":\"siguiente\"}]");
        es("3.3 el de antes", vuelta(h, t += 10000, "el de antes", "Volví a la anterior.", false), "[{\"tipo\":\"media\",\"tecla\":\"anterior\"}]");
        es("3.4 qué tengo hoy", vuelta(h, t += 30000, "qué tengo hoy", "Hoy no tienes nada.", false), "[{\"tipo\":\"agenda\",\"dia\":\"hoy\"}]");
        es("3.5 ¿y mañana?", vuelta(h, t += 5000, "¿y mañana?", "Mañana tienes una cita a las 9.", false), "[{\"tipo\":\"agenda\",\"dia\":\"manana\"}]");
        es("3.6 ¿y el sábado?", vuelta(h, t += 5000, "y el sábado", "El sábado no tienes nada.", false), "[{\"tipo\":\"agenda\",\"dia\":\"sabado\"}]");
        es("3.7 envíale a mamita que ya voy", vuelta(h, t += 9000, "envíale a mamita que ya voy", "Le envié a Mamita por WhatsApp: «Ya voy»", false), "[{\"tipo\":\"whatsapp\",\"contacto\":\"mamita\",\"texto\":\"ya voy\"}]");
        es("3.8 ¿y a Nati? (lo mismo a otra persona)", vuelta(h, t += 6000, "y a Nati", "Le envié a Nati por WhatsApp: «Ya voy»", false), "[{\"tipo\":\"whatsapp\",\"contacto\":\"Nati\",\"texto\":\"ya voy\"}]");
        es("3.9 llama a Nati", vuelta(h, t += 9000, "llama a Nati", "Llamando a Nati.", false), "[{\"tipo\":\"llamar\",\"contacto\":\"Nati\"}]");
        es("3.10 no, mejor a papi", vuelta(h, t += 3000, "no, mejor a papi", "Llamando a Papi.", false), "[{\"tipo\":\"llamar\",\"contacto\":\"papi\"}]");
        es("3.11 «¿y a mamá?» tras una llamada no vuelve a llamar", h.resolver(t += 3000, "y a mamá", x -> Ordenes.entender(x) != null), null);

        // 4. Lo privado, lo que no es un nombre, y la conversación que se vence
        h = new Hilo(); t = 20_000_000;
        vuelta(h, t, "mi pin es 4321", "No guardo claves.", false);
        es("4.1 un PIN no queda en el hilo ni va al servidor", h.paraServidor(t + 1000, 6).size(), 0);
        vuelta(h, t += 5000, "lee los mensajes de Nati", "Nati escribió: «nos vemos a las 8».", true);
        List<String[]> s = h.paraServidor(t + 1000, 6);
        es("4.2 al servidor va qué se hizo, sin la frase ni el texto leído", s.size() == 1 ? "[" + s.get(0)[0] + "|" + s.get(0)[1] + "]" : s.size(), "[|leí mensajes de Nati]");
        vuelta(h, t += 5000, "envíale a Nati que ya voy", "Le envié a Nati por WhatsApp: «Ya voy»", false);
        s = h.paraServidor(t + 1000, 6);
        es("4.3 lo dictado tampoco va al servidor", s.get(s.size() - 1)[0] + "|" + s.get(s.size() - 1)[1], "|le escribí a Nati por WhatsApp");
        es("4.4 «no, abre YouTube» es una orden, no un nombre", h.resolver(t += 2000, "no, abre YouTube", x -> Ordenes.entender(x) != null), null);
        es("4.5 «y luego» no es una persona", h.resolver(t += 1000, "y luego", x -> Ordenes.entender(x) != null), null);
        es("4.6 «dile a Nati que ya voy» es un mensaje nuevo, no «mándale eso»", h.resolver(t += 1000, "dile a Nati que ya voy", x -> Ordenes.entender(x) != null), null);
        es("4.7 «no, gracias» no corrige a nadie", h.resolver(t += 1000, "no, gracias", x -> Ordenes.entender(x) != null), null);
        vuelta(h, t += 1000, "qué hora es", "Son las 8 de la noche.", false);
        es("4.8 tras 21 minutos sin hablar, empieza de nuevo", h.resolver(t + 21 * m, "repítelo", x -> Ordenes.entender(x) != null), null);
        es("4.9 y el hilo quedó vacío", h.vueltas(), 0);
        h = new Hilo();
        vuelta(h, t, "sube el volumen", "Subí el volumen.", false);
        es("4.10 «súbele más» 5 minutos después ya no es el volumen de antes (lo deciden las reglas)", h.resolver(t + 5 * m, "súbele más", x -> Ordenes.entender(x) != null), null);
        es("4.11 un número largo no sale del teléfono", Hilo.enmascarar("llama al 3001234567"), "llama al …");

        // 0.7: «nexa, la tele» nombra algo y no dice qué hacer: se pregunta, no se improvisa por la pantalla
        if (Charla.cuento("abre la caja") && !Charla.cuento("abre Caja Social") && !Charla.cuento("abre la Caja Social")) bien++; else { mal++; System.out.println("  ✗ «abre la caja» es de la casa y «abre Caja Social» es una app"); }
        for (String[] x : new String[][] { { "nexa la tele", "la tele" }, { "con la vecina", "la vecina" }, { "la puerta de la casa", "la puerta de la casa" }, { "mi celular", "tu celular" }, { "nexa, mis fotos", "tus fotos" }, { "apaga la tele", "" }, { "la tele apágala", "" }, { "abre mi galería", "" }, { "el volumen más duro", "" }, { "llama a mamá", "" } }) es(x[0] + " solo nombra", Charla.soloNombra(x[0]), x[1]);
        System.out.println("Hilo: " + bien + " bien · " + mal + " mal · la vuelta más lenta tardó " + (peor / 1000) + " µs");
        if (mal > 0) System.exit(1);
    }
}
