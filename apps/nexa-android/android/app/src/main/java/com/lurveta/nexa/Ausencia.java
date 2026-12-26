package com.lurveta.nexa;

import java.util.ArrayList;
import java.util.Calendar;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.TimeZone;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * 0.6, punto 41, «Contesto por ti» (plan-41-contesto-por-ti.md y contrato-0.6.md, sección 6). Lo que se decide sin Android:
 * qué frases lo encienden y lo apagan, a quién se le contesta, los topes, la voz de cada persona y lo que se le cuenta al
 * dueño al volver. El cerebro que redacta cada respuesta es el del servidor (/nexus/atender); este archivo nunca inventa
 * lo que se le dice a otra persona.
 *
 * Reglas que no se negocian (las mismas del servidor): solo WhatsApp Business (en WhatsApp normal no contesta nada), solo
 * chats de una persona, nunca grupos, números de servicio, códigos ni bancos; solo a quien escribió primero; 5 mensajes de
 * Nexa por persona en cada ausencia y 30 en total por hora; nada pensado para que WhatsApp no note que es automático.
 * Lo que la gente escribe vive solo en la memoria mientras está encendido y no se escribe en los registros.
 */
final class Ausencia {
    static final int TOPE_PERSONA = 5, TOPE_HORA = 30;
    static final long HORA = 3600_000L, DEFECTO = 2 * HORA, MAXIMO = 24 * HORA;
    static final String BUSINESS = "com.whatsapp.w4b";

    // ── El estado de una ausencia ──
    boolean encendida, business = true, lurveta = true, hastaVolver;
    long desde, hasta;
    /** Personas a las que Nexa les escribió (o que escribieron) en esta ausencia, por chat. */
    final Map<String, Persona> personas = new LinkedHashMap<>();
    /** Cuándo salió cada mensaje de Nexa (para el tope de 30 por hora). */
    final List<Long> enviados = new ArrayList<>();
    /** Lo que el dueño autorizó decirle a su familia en su nombre («te manda un abrazo»). Vacío: nada. */
    String carino = "";

    static final class Persona {
        String clave = "", nombre = "", canal = "business", voz = "clientes", quiso = "", lediji = "";
        int deNexa;
        boolean callada, urgente, hablar, avisado, sinCupo;
        /** Los turnos de la conversación: {quien ("ellos"|"nexa"), texto}. Solo en memoria: nunca se guardan ni se registran. */
        final List<String[]> turnos = new ArrayList<>();
        /** Cuándo llegó lo último de ellos que ya se tomó (para no tomar dos veces el mismo mensaje). */
        long visto;
        /** 0.7: cuándo salió lo último que le mandó Nexa. Se guarda antes de mandarlo, para reconocerlo aunque Android cierre la app ahí mismo. */
        long enviada;
        /** Y cuántas letras tenía (el texto no se guarda). */
        int enviadaLargo;
        /** 0.7: cuándo se le avisó al dueño, la última vez, que esta persona pedía ayuda. Se guarda, para no repetirlo si Android cierra la app. */
        long ayudaAvisada;
        /** Hasta dónde se había atendido cuando llegó lo que está en espera; -1 si no hay nada en espera. Es lo que se guarda: si Android cierra la app antes de atenderlo, al volver se toma otra vez. */
        long vistoAntes = -1;
        /** Lo que ha escrito desde la última vez que se le atendió. Solo en memoria. */
        final List<String> nuevos = new ArrayList<>();
    }

    // ── 0.7: pedir ayuda ──
    static final int NADA = 0, DUDA = 1, CLARA = 2;
    /**
     * ¿Alguno de estos mensajes es de los que el dueño tiene que ver ya? La regla y las frases son de Apoyo. DUDA (puede ser un decir) avisa igual,
     * pero no debería sonar como alarma el día que lo urgente suene así. Ni la frase ni lo que diga Apoyo se guardan o se escriben en el registro.
     */
    static int ayudaEn(List<String> textos) {
        int n = NADA;
        for (String t : textos) { String c = Apoyo.caso(t); if (!c.isEmpty()) n = Math.max(n, c.startsWith("dudosa") ? DUDA : CLARA); }
        return n;
    }

    static final String TERMINO = "ese chat ya terminó", TOPE_P = "tope por persona", TOPE_H = "tope por hora";
    /** Ahí Nexa ya no le escribe a esa persona, pero si pide ayuda el dueño sí se entera. En los demás casos (apagado, grupo, otra app) no se mira nada. */
    static boolean soloAviso(String no) { return TERMINO.equals(no) || TOPE_P.equals(no) || TOPE_H.equals(no); }

    /** Lo que queda para el resumen: ni la frase ni de qué se trata. */
    static final String MIRA_EL_CHAT = "Te escribió algo urgente, mira su chat";
    static final long AYUDA_CADA = 600_000L;
    /** ¿Toca avisar otra vez? Una vez cada diez minutos por persona, venga del servidor o del teléfono. Si el reloj se movió hacia atrás, también. */
    static boolean tocaAyuda(long ultima, long ahora) { return ultima <= 0 || ahora < ultima || ahora - ultima >= AYUDA_CADA; }

    /** Lo que dice el aviso de lo urgente según lo que pasó de verdad: solo dice que Nexa contesta cuando va a contestar. */
    static final String CONTESTA = "Por WhatsApp Business. Nexa le está contestando por ti.", CALLA = "Por WhatsApp Business. No le contesté: escríbele tú.",
        SIN_RED = "Por WhatsApp Business. Estoy sin conexión y no le contesté.", SIN_CUPO = "Por WhatsApp Business. Me quedé sin inteligencia artificial y no le contesté.",
        FALLO = "Por WhatsApp Business. Lurveta no me respondió y no le contesté.";

    static final long RONDA = 600_000L;
    /** Cuándo despertar el celular: cada diez minutos si hay que mirar Lurveta; si no, solo para cerrar al final. 0: apagado, no se despierta. */
    long proximaRonda(long ahora) {
        if (!encendida) return 0;
        long fin = Math.max(hasta + 1000, ahora + 1000);
        return lurveta ? Math.min(ahora + RONDA, fin) : fin;
    }

    /**
     * Lo que mandó Nexa vuelve en la notificación como si fuera del dueño. Si Android cerró la app, la conversación ya no está y se conoce por la
     * hora y el largo: justo cuando salió lo último de Nexa en ese chat. Ante la duda es del dueño, y Nexa se calla.
     */
    static boolean fueDeNexa(Persona p, long cuando, int largo) {
        if (p == null || p.enviada <= 0) return false;
        for (String[] t : p.turnos) if ("nexa".equals(t[0])) return false;      // con la conversación a la mano se compara el texto
        return largo == p.enviadaLargo && cuando >= p.enviada - 1000 && cuando <= p.enviada + 8000;
    }

    static final long HUECO = 540_000L;
    /** La hora de la ronda, corrida hasta la próxima alarma de Nexa si esa viene antes de nueve minutos después. */
    static long juntoA(long t, List<Long> otras) { long r = Long.MAX_VALUE; for (long u : otras) if (u > t && u - t < HUECO) r = Math.min(r, u); return r == Long.MAX_VALUE ? t : r; }

    // ── ¿Se le contesta a esta notificación? ──
    /**
     * null si se le puede contestar; si no, por qué no (para el registro, sin nombres ni textos).
     * `titulo` es el nombre del chat como lo muestra la notificación; `texto` el último mensaje (solo para ver si es un código).
     */
    String porQueNo(String paquete, boolean grupo, String titulo, String texto, boolean vetada, long ahora) {
        if (!encendida) return "apagado";
        if (ahora > hasta) return "se acabó el tiempo";
        if (!BUSINESS.equals(paquete)) return "com.whatsapp".equals(paquete) ? "en WhatsApp normal no contesto" : "no es WhatsApp Business";
        if (!business) return "Business está apagado";
        if (grupo) return "es un grupo";
        if (vetada) return "app vetada";
        if (servicio(titulo)) return "es un número de servicio";
        if (codigo(texto)) return "es un código";
        if (automatico(texto)) return "parece otra respuesta automática";
        Persona p = personas.get(titulo == null ? "" : titulo);
        if (p != null && p.callada) return TERMINO;
        if (p != null && p.deNexa >= TOPE_PERSONA) return TOPE_P;
        if (enLaHora(ahora) >= TOPE_HORA) return TOPE_H;
        return null;
    }

    int enLaHora(long ahora) {
        int n = 0;
        for (Long t : enviados) if (ahora - t < HORA) n++;
        return n;
    }

    /** Un número corto, un remitente con nombre de empresa de servicio o el propio WhatsApp: no es una persona que escribió. */
    static boolean servicio(String titulo) {
        String t = Ordenes.llano(titulo == null ? "" : titulo).trim();
        if (t.isEmpty()) return true;
        String digitos = t.replaceAll("[^0-9]", "");
        if (t.replaceAll("[0-9 +()-]", "").isEmpty() && digitos.length() <= 6) return true;     // 85432, 899 (códigos cortos)
        return t.matches(".*\\b(?:whatsapp|meta|facebook|instagram|banco|bancolombia|davivienda|nequi|daviplata|bbva|scotiabank|av villas|colpatria|"
            + "verificacion|verifica|notificaciones?|no responder|noreply|no-reply|soporte automatico|claro|movistar|tigo|wom|etb)\\b.*");
    }

    /** Un código de verificación o de pago: nunca se contesta, ni siquiera para saludar. */
    static boolean codigo(String texto) {
        String t = Ordenes.llano(texto == null ? "" : texto);
        return t.matches(".*\\b\\d{4,8}\\b.*") && t.matches(".*\\b(?:codigo|code|clave|otp|pin|verificacion|verificar|token|contrasena)\\b.*");
    }

    /** Otra respuesta automática (de otro negocio o de otra Nexa): no se contesta, para no quedar en bucle. */
    static boolean automatico(String texto) {
        String t = Ordenes.llano(texto == null ? "" : texto);
        return t.matches(".*\\b(?:respuesta automatica|mensaje automatico|auto ?reply|autoresponder|fuera de la oficina|out of office|soy nexa|asistente de lurveta|"
            + "gracias por (?:comunicarte|escribir|escribirnos|contactarnos)|nuestro horario de atencion|en breve te (?:atendemos|responderemos))\\b.*");
    }

    // ── Familia ──
    /** «Mamita» → «mama». La familia se guarda en el teléfono, con el nombre como está en los contactos. */
    static String clave(String nombre) { return Ordenes.llano(nombre == null ? "" : nombre).replaceAll("[^a-z0-9 ]", " ").replaceAll("\\s+", " ").trim(); }

    /** ¿Es de la familia? `familia`: nombre llano → parentesco. Basta con que el nombre del chat empiece por el que él dijo («Nati» con «Nati Castro»). */
    static String parentesco(String titulo, Map<String, String> familia) {
        String t = clave(titulo);
        if (t.isEmpty() || familia == null) return null;
        String mejor = null; int largo = 0;
        for (Map.Entry<String, String> e : familia.entrySet()) {
            String k = e.getKey();
            if (k.isEmpty()) continue;
            boolean va = t.equals(k) || t.startsWith(k + " ") || (k.length() >= 4 && t.split(" ")[0].equals(k.split(" ")[0]) && t.split(" ").length > 1 && k.split(" ").length == 1);
            if (va && k.length() > largo) { mejor = e.getValue(); largo = k.length(); }
        }
        return mejor;
    }

    // ── Lo que se le manda a la otra persona ──
    /**
     * El servidor devuelve «Le estoy avisando…» cuando hay que avisarle al dueño. Solo después de que el aviso le salió de
     * verdad (la pantalla ámbar quedó puesta), la app lo cambia por «Ya le avisé…». Si el aviso no salió, va tal cual.
     */
    static String avisado(String respuesta) {
        if (respuesta == null) return null;
        String r = respuesta;
        // clientes, urgente: «Entiendo que es urgente. Le estoy avisando al dueño ahora mismo. Si es…» → «… Ya le avisé al dueño. Si es…»
        // familia, urgente: «Le estoy avisando al dueño ahora mismo, Mamita. Si es…» → «Ya le avisé, Mamita. Si es…»
        Matcher m = Pattern.compile("Le estoy avisando a ([^.,]+?) ahora mismo(?:, ([^.]+))?\\.").matcher(r);
        if (m.find()) return r.substring(0, m.start()) + (m.group(2) != null ? "Ya le avisé, " + m.group(2) + "." : "Ya le avisé a " + m.group(1) + ".") + r.substring(m.end());
        // clientes, quiere hablar: «Le estoy avisando al dueño que quieres hablar con él. ¿Prefieres…?» → «Ya le avisé que quieres hablar con él. ¿Prefieres…?»
        m = Pattern.compile("Le estoy avisando a [^.,]+? que quiere(s?)").matcher(r);
        if (m.find()) return r.substring(0, m.start()) + "Ya le avisé que quiere" + m.group(1) + r.substring(m.end());
        return r;
    }

    /** La respuesta de ayuda cuando el aviso no le salió al dueño: sin la oración que dice que se le está avisando. Lo demás queda igual. */
    static String sinAviso(String respuesta) { return respuesta == null ? null : respuesta.replaceAll("\\s*Le estoy avisando a .{1,80}? ahora mismo\\.", "").trim(); }

    /** Un cariño que él autorizó, al cerrar con alguien de la familia («Listo, Mamita, ya le dejé tu mensaje. Te manda un abrazo.»). */
    String conCarino(String respuesta, Persona p) {
        if (respuesta == null || carino.isEmpty() || !"familia".equals(p.voz) || !respuesta.startsWith("Listo")) return respuesta;
        return respuesta + " " + carino;
    }

    /** Lo urgente que llegó donde Nexa no contestó. */
    static String sinContestar(boolean avisado) { return avisado ? "A eso no le contesté, pero te avisé." : "A eso no le contesté."; }

    /** Lo que Nexa le dijo, para el resumen: nunca promete por él. */
    static String lediji(Persona p) {
        boolean fam = "familia".equals(p.voz);
        if (p.urgente && p.deNexa == 0 && "business".equals(p.canal)) return sinContestar(p.avisado);
        if (p.urgente) return p.avisado ? "Le dije que ya te había avisado." : "Le dije que te estaba avisando.";
        if (p.hablar) return "Le dije que te avisaba que quiere hablar contigo.";
        if (p.callada && p.deNexa <= 1 && p.turnos.size() > 0 && p.quiso.startsWith("Pidió que")) return "No le volví a escribir.";
        for (String[] t : p.turnos) if (t.length > 1 && "nexa".equals(t[0]) && t[1] != null && t[1].contains("me dejó dicho: ")) return "Le di el dato que dejaste dicho.";      // «el corte vale 20 mil»: sí le contestó
        return fam ? "Le dije que te dejaba dicho." : "Le dije que te dejaba el mensaje.";
    }

    // ── Lo que se le cuenta al dueño ──
    /** «Hablé con 3 personas en 2 horas. Esto es lo que querían:» y una línea por persona, lo urgente primero. */
    static List<Persona> ordenadas(List<Persona> l) {
        List<Persona> u = new ArrayList<>(), r = new ArrayList<>();
        for (Persona p : l) (p.urgente ? u : r).add(p);
        u.addAll(r);
        return u;
    }

    static String cuantas(int n) { return n == 1 ? "1 persona" : n + " personas"; }

    static String tiempo(long ms) {
        long min = Math.max(1, Math.round(ms / 60000.0));
        if (min < 60) return min == 1 ? "1 minuto" : min + " minutos";
        long h = min / 60, m = min % 60;
        String hs = h == 1 ? "1 hora" : h + " horas";
        return m == 0 ? hs : hs + " y " + (m == 1 ? "1 minuto" : m + " minutos");
    }

    /** «1 h 12 min» (la tarjeta 4-2). */
    static String corto(long ms) {
        long min = Math.max(0, ms / 60000);
        return min < 60 ? min + " min" : (min / 60) + " h" + (min % 60 == 0 ? "" : " " + (min % 60) + " min");
    }

    static String porDonde(Persona p) { return "lurveta".equals(p.canal) ? "Lurveta" : "Business"; }

    /** Si el motivo son sus mismas palabras («Le llevo el pedido el martes»), van como suyas: «Escribió: «…»». Si es un resumen («pregunta el precio»), tal cual. */
    static String quiso(Persona p, String motivo) {
        String m = motivo == null ? "" : motivo.trim().replaceFirst("\\.$", ""); if (m.isEmpty()) return ""; String l = Parecido.llano(m).replaceAll("[^a-z0-9ñ ]", "").trim();
        for (String[] t : p.turnos) if (t.length > 1 && !"nexa".equals(t[0]) && t[1] != null && !l.isEmpty() && Parecido.llano(t[1]).replaceAll("[^a-z0-9ñ ]", "").contains(l)) return "Escribió: «" + m + "»";
        return m.substring(0, 1).toUpperCase() + m.substring(1);
    }
    /** Lo que se dice en voz alta al volver. */
    static String resumenDicho(List<Persona> l, long duro) {
        if (l.isEmpty()) return "Mientras no estabas no me escribió nadie.";
        StringBuilder b = new StringBuilder("Mientras no estabas, hablé con " + cuantas(l.size()) + ".");
        for (Persona p : ordenadas(l)) {
            b.append(' ').append(p.nombre).append(", por ").append(porDonde(p)).append(p.urgente ? ", era urgente" : "");
            if (p.quiso.startsWith("Escribió: ")) { b.append(", escribió: ").append(p.quiso.substring(10)).append(punto(p.quiso)).append(' ').append(p.lediji.isEmpty() ? lediji(p) : p.lediji); continue; }      // sus palabras, entre comillas: no son de Nexa
            b.append(": ").append(p.quiso.isEmpty() ? "no alcanzó a decir qué quería" : minuscula(p.quiso)).append(punto(p.quiso.isEmpty() ? "x" : p.quiso)).append(' ');
            b.append(p.lediji.isEmpty() ? lediji(p) : p.lediji);
        }
        return b.toString();
    }

    /** Lo que dice la pantalla de lo urgente: «Nati dice que es urgente: se le quedaron las llaves adentro.» */
    static String frasUrgente(String nombre, String motivo) {
        String m = motivo == null ? "" : motivo.trim();
        if (m.isEmpty()) return nombre + " dice que es urgente.";
        return nombre + " dice que es urgente: " + minuscula(m) + punto(m);
    }

    /** Lurveta no sabe quién escribió: el aviso quedó pendiente y salió más tarde. */
    static final String ALGUIEN = "Alguien";
    /** El título del aviso. Si no se sabe quién escribió, no se inventa: «Alguien dice que es urgente». */
    static String tituloUrgente(String nombre) { return ALGUIEN.equals(nombre) ? "Alguien dice que es urgente" : nombre + " te escribió algo urgente"; }

    /** Lo que se dice en voz alta de lo urgente: quién escribió, nunca qué. */
    static String avisoUrgente(String nombre) { return nombre + " te escribió y parece urgente. ¿Te lo leo?"; }
    static boolean quiereOirlo(String l) {
        return l != null && l.matches("^(?:(?:nexa|por favor|a ver|bueno) )*(?:si|sip|claro|dale|ok|okay|listo|de una|hagale|lee|leelo|lea|lealo|leeme|leemelo|dime|digame|que (?:dice|dijo|escribio|paso|quiere)|a ver|cuentame)\\b(?!.*\\b(?:llam|marc|dile|contest|respond|escribel)).*");
    }

    static String minuscula(String s) {
        if (s == null || s.isEmpty()) return "";
        if (s.length() > 1 && Character.isUpperCase(s.charAt(1))) return s;          // una sigla («SOS»)
        return Character.toLowerCase(s.charAt(0)) + s.substring(1);
    }

    static String punto(String s) { return s == null || s.isEmpty() || s.matches(".*[.!?…]$") ? "" : "."; }

    // ── Las frases que lo encienden, lo apagan y lo ajustan ──
    private static final String VERBO = "(?:responde|respondeme|responder|respondas|responda|respondeles|contesta|contestame|contestar|contestes|conteste|contestales|atiende|atiendeme|atender|atiendas)";
    private static final String QUE = "(?: (?:todos )?(?:mis|los|a mis|a los) (?:mensajes|chats|whatsapps?|wasaps?|clientes)| por mi| a (?:quien|quienes|los que|todos los que|la gente que|todo el que) me (?:escriba|escriban)| a todos| (?:el|mi) whatsapp business| mis chats| los mensajes que (?:me )?lleguen)";
    private static final Pattern ENCENDER = Pattern.compile("^(?:(?:por favor|oye|bueno|ahora) )?(?:(?:puedes|podrias|quiero que|necesito que|te pido que) )?" + VERBO + QUE
        + "(?<resto>(?: .*)?)$");
    private static final Pattern MODO = Pattern.compile("^(?:(?:activa|activame|enciende|prende|pon|ponme|inicia|empieza|arranca)(?: el| la)? (?:modo (?:ocupado|ausente|ausencia|no disponible)|contesto por ti|contesta por mi|respuesta automatica|respuestas automaticas))(?<resto>(?: .*)?)$");
    private static final Pattern APAGAR = Pattern.compile("^(?:ya )?(?:volvi|regrese|estoy de vuelta|estoy aqui de nuevo|estoy de regreso)(?: nexa)?"
        + "|(?:ya )?(?:deja de|para de|no (?:sigas|vuelvas a)) (?:responder|contestar)(?: (?:por mi|mis mensajes|los mensajes|a la gente|mis chats))?"
        + "|(?:ya )?no (?:contestes|respondas) (?:por mi|mis mensajes|mas)|(?:apaga|desactiva|quita|termina)(?: el| la)? (?:modo (?:ocupado|ausente|ausencia|no disponible)|contesto por ti|respuesta automatica|respuestas automaticas)$");
    private static final Pattern CANAL = Pattern.compile("^(?:(?:deja de|para de|no) (?:responder|contestar|contestes|respondas|responda|conteste)|(?:responde|contesta|responder|contestar)(?: (?:solo|solamente|nada mas|unicamente|tambien))?|(?:apaga|enciende|activa|desactiva)) "
        + "(?:(?:solo|solamente|nada mas|unicamente|tambien) )?(?:en|por|el|la|lo de)? ?(?:el chat de |los chats de |el |la )?(?<canal>lurveta|business|whatsapp business|wasap business)$");
    private static final Pattern FAMILIA = Pattern.compile("^(?<quien>.+?) es (?:mi|mis) (?<rel>mama|mami|madre|papa|papi|padre|hermana|hermano|hermanita|hermanito|hija|hijo|abuela|abuelo|abuelita|abuelito|tia|tio|prima|primo|esposa|esposo|novia|novio|pareja|familia|familiar|sobrina|sobrino|suegra|suegro|cunada|cunado|nieta|nieto|madrina|padrino)(?: (?:en|por) (?:whatsapp|lurveta).*)?$"
        + "|^(?<quien2>.+?) es (?:de )?(?:la |mi )?familia$");
    private static final Pattern FAMILIA_LURVETA = Pattern.compile("^(?:en|por) lurveta,? (?<quien>.+?) es (?:@|arroba |el usuario |la usuaria )?(?<usuario>[a-z0-9_.]{2,30})$");
    private static final Pattern NO_FAMILIA = Pattern.compile("^(?<quien>.+?) (?:ya )?no es (?:de )?(?:mi |la )?familia$|^(?:olvida|olvidate de|borra) que (?<quien2>.+?) es (?:de )?(?:mi|la|mis) (?:familia|[a-z]+)$");
    private static final Pattern CARINO = Pattern.compile("^(?:dile|diles|cuentale|cuentales) a (?:mi familia|mis familiares|la familia) que (?:les |le )?(?:mando|envio|manda|mandas|dejo) (?:un |unos |muchos )?(?<que>abrazo|abrazos|beso|besos|saludo|saludos|carino|carinos|bendicion|bendiciones)(?: .*)?$");
    private static final Pattern COMO_VA = Pattern.compile("^(?:con quien|con quienes|a quien|a quienes) (?:has hablado|hablaste|le has contestado|les has contestado|contestaste|respondiste)(?: .*)?$"
        + "|^(?:que|que me) (?:paso|ha pasado|has hecho) mientras (?:no estaba|estaba ocupado|estuve ocupado|no estuve)$|^(?:como|como vas|como va) (?:vas |va )?(?:contestando|respondiendo|lo de contestar)(?: .*)?$"
        + "|^cuantos mensajes (?:has|llevas) (?:contestado|respondido)(?: .*)?$");

    /** La orden entera, si es de «Contesto por ti»; null si no. `ahora` y `zona` para «hasta las 5». */
    static String entender(String todo, long ahora, TimeZone zona) {
        String l = todo == null ? "" : todo.trim().replaceAll("[¿?¡!.]+$", "").trim();
        Matcher x;
        if ((x = CARINO.matcher(l)).matches()) {
            String q = x.group("que");
            String t = q.startsWith("abrazo") ? "Te manda un abrazo." : q.startsWith("beso") ? "Te manda un beso." : q.startsWith("bendicion") ? "Te manda su bendición." : q.startsWith("carino") ? "Te manda mucho cariño." : "Te manda saludos.";
            return Ordenes.paso("ausencia", "accion", "carino", "texto", t);
        }
        if ((x = FAMILIA_LURVETA.matcher(l)).matches()) return Ordenes.paso("ausencia", "accion", "familia", "quien", x.group("quien"), "usuario", x.group("usuario"));
        if ((x = NO_FAMILIA.matcher(l)).matches()) return Ordenes.paso("ausencia", "accion", "no_familia", "quien", x.group("quien") != null ? x.group("quien") : x.group("quien2"));
        if ((x = FAMILIA.matcher(l)).matches()) {
            String quien = x.group("quien") != null ? x.group("quien") : x.group("quien2"), rel = x.group("rel") == null ? "familia" : x.group("rel");
            if (quien.matches("(?:el|ella|eso|esto|esa|ese|quien|que|no|tu|usted|nexa|este|esta)") || quien.split(" ").length > 4) return null;
            return Ordenes.paso("ausencia", "accion", "familia", "quien", quien, "relacion", rel);
        }
        if (APAGAR.matcher(l).matches()) return Ordenes.paso("ausencia", "accion", "apagar");
        if ((x = CANAL.matcher(l)).matches()) {
            String c = x.group("canal").contains("business") ? "business" : "lurveta";
            boolean no = l.matches("^(?:deja de|para de|no|apaga|desactiva) .*");
            boolean solo = l.matches(".* (?:solo|solamente|nada mas|unicamente) .*");
            if (no) return Ordenes.paso("ausencia", "accion", "canal", "canal", c, "si", "no");
            if (solo) return Ordenes.paso("ausencia", "accion", "canal", "canal", c, "si", "solo");
            return Ordenes.paso("ausencia", "accion", "canal", "canal", c, "si", "si");
        }
        if (COMO_VA.matcher(l).matches()) return Ordenes.paso("ausencia", "accion", "como_va");
        x = ENCENDER.matcher(l);
        String resto;
        if (x.matches()) {
            resto = x.group("resto").trim();
            // «responde mis mensajes» sin más es responder lo pendiente (eso ya lo hace Nexa); esto pide quedarse contestando
            boolean seQueda = resto.matches(".*\\b(?:automaticamente|automatico|sola|solita|mientras|hasta|durante|por (?:un rato|unas? horas?|el resto|lo que|todo|\\d+|una|dos|tres|cuatro|cinco|media)|el resto del dia|que me escriban?|ocupad[oa])\\b.*")
                || l.matches(".* (?:por mi|a (?:quien|quienes|los que|todos los que|la gente que|todo el que) me escriban?|a todos)\\b.*");
            if (!seQueda) return null;
        } else if ((x = MODO.matcher(l)).matches()) resto = x.group("resto").trim();
        else return null;
        List<String> d = new ArrayList<>();
        d.add("accion"); d.add("encender");
        long h = hastaDe(resto, ahora, zona);
        if (h > 0) { d.add("hasta"); d.add(String.valueOf(h)); }
        else if (h == VOLVER) { d.add("hasta"); d.add("volver"); }
        if (resto.matches(".*\\b(?:solo|solamente|nada mas|unicamente) (?:en |por )?(?:el )?(?:business|whatsapp business)\\b.*")) { d.add("canales"); d.add("business"); }
        else if (resto.matches(".*\\b(?:solo|solamente|nada mas|unicamente) (?:en |por )?(?:el chat de )?lurveta\\b.*")) { d.add("canales"); d.add("lurveta"); }
        Matcher mo = Pattern.compile("mientras (?:estoy|este|ando|voy|me|tengo|sigo|termino|hago)(?: en| a)? ?(?:el |la |los |las |mi )?([a-z ]{2,30}?)(?: hasta .*| por .*| durante .*| y .*)?$").matcher(resto);
        if (mo.find() && !mo.group(1).trim().isEmpty()) { d.add("motivo"); d.add(mo.group(1).trim()); }
        return Ordenes.paso("ausencia", d.toArray(new String[0]));
    }

    static final long VOLVER = -2;

    /**
     * «hasta las 5», «hasta las 5 y media de la tarde», «por 2 horas», «durante una hora», «media hora», «hasta que vuelva».
     * Devuelve la hora de fin en milisegundos, VOLVER si es hasta que diga «ya volví», o -1 si no lo dijo.
     */
    static long hastaDe(String resto, long ahora, TimeZone zona) {
        String r = resto == null ? "" : resto;
        if (r.matches(".*\\bhasta que (?:vuelva|regrese|llegue|te diga|diga|termine|salga|acabe)\\b.*")) return VOLVER;
        Matcher d = Pattern.compile("\\b(?:por|durante|unas?|en las proximas?|las proximas?)? ?((?:(?:" + Ordenes.N + ") )?(?:horas?|minutos?|hora y media|media hora)(?: (?:y|con) (?:media|cuarto|(?:" + Ordenes.N + ") minutos?))?)\\b").matcher(r);
        Matcher h = Pattern.compile("\\bhasta (?:las?|la una|el mediodia|la medianoche|mediodia|medianoche)? ?(?<hora>" + Ordenes.N + "|mediodia|medianoche|una)?(?:(?::| y | con | )(?<min>" + Ordenes.N + "|media|cuarto))?(?: (?:de la |del |en la |por la )?(?<parte>manana|tarde|noche|madrugada|mediodia|am|pm|a m|p m))?\\b").matcher(r);
        if (h.find() && (h.group("hora") != null || r.matches(".*hasta (?:el )?(?:mediodia|medianoche).*"))) {
            String hora = h.group("hora") == null ? (r.contains("medianoche") ? "medianoche" : "mediodia") : h.group("hora");
            int hh = hora.equals("mediodia") ? 12 : hora.equals("medianoche") ? 0 : hora.equals("una") ? 1 : Ordenes.numero(hora), mm = 0;
            if (h.group("min") != null) mm = h.group("min").equals("media") ? 30 : h.group("min").equals("cuarto") ? 15 : Ordenes.numero(h.group("min"));
            if (hh < 0 || hh > 23 || mm < 0 || mm > 59) return -1;
            String parte = h.group("parte") == null ? "" : h.group("parte");
            Calendar c = Calendar.getInstance(zona == null ? TimeZone.getDefault() : zona);
            c.setTimeInMillis(ahora);
            int ahoraMin = c.get(Calendar.HOUR_OF_DAY) * 60 + c.get(Calendar.MINUTE);
            if (parte.matches("tarde|noche|pm|p m") && hh < 12) hh += 12;
            else if (parte.matches("manana|madrugada|am|a m") && hh == 12) hh = 0;
            else if (parte.isEmpty() && !hora.startsWith("medi")) hh = Ordenes.horaProxima(hh, mm, ahoraMin);
            c.set(Calendar.HOUR_OF_DAY, hh); c.set(Calendar.MINUTE, mm); c.set(Calendar.SECOND, 0); c.set(Calendar.MILLISECOND, 0);
            if (c.getTimeInMillis() <= ahora) c.add(Calendar.DAY_OF_MONTH, 1);
            long fin = c.getTimeInMillis();
            return fin - ahora > MAXIMO ? ahora + MAXIMO : fin;
        }
        if (d.find()) {
            int s = Ordenes.duracion(d.group(1).trim());
            if (s > 0) return ahora + Math.min(MAXIMO, s * 1000L);
        }
        return -1;
    }

    // ── Guardar (lo que tiene que sobrevivir a que Android cierre Nexa): sin conversaciones ──
    String guardar() {
        StringBuilder b = new StringBuilder();
        b.append("e\t").append(encendida ? 1 : 0).append('\t').append(desde).append('\t').append(hasta).append('\t').append(business ? 1 : 0).append('\t').append(lurveta ? 1 : 0).append('\t').append(hastaVolver ? 1 : 0).append('\t').append(limpio(carino)).append('\n');
        for (Long t : enviados) b.append("m\t").append(t).append('\n');
        for (Persona p : personas.values())
            b.append("p\t").append(limpio(p.clave)).append('\t').append(limpio(p.nombre)).append('\t').append(p.canal).append('\t').append(p.voz).append('\t').append(p.deNexa).append('\t')
             .append(p.callada ? 1 : 0).append('\t').append(p.urgente ? 1 : 0).append('\t').append(p.hablar ? 1 : 0).append('\t').append(p.avisado ? 1 : 0).append('\t').append(p.vistoAntes >= 0 ? p.vistoAntes : p.visto).append('\t')
             .append(limpio(p.quiso)).append('\t').append(limpio(p.lediji)).append('\t').append(p.enviada).append('\t').append(p.enviadaLargo).append('\t').append(p.ayudaAvisada).append('\n');
        return b.toString();
    }

    static Ausencia leer(String s) {
        Ausencia a = new Ausencia();
        if (s == null) return a;
        for (String linea : s.split("\n")) {
            String[] f = linea.split("\t", -1);
            try {
                if (f[0].equals("e") && f.length >= 7) {
                    a.encendida = f[1].equals("1"); a.desde = Long.parseLong(f[2]); a.hasta = Long.parseLong(f[3]);
                    a.business = f[4].equals("1"); a.lurveta = f[5].equals("1"); a.hastaVolver = f[6].equals("1"); a.carino = f.length > 7 ? f[7] : "";
                } else if (f[0].equals("m") && f.length >= 2) a.enviados.add(Long.parseLong(f[1]));
                else if (f[0].equals("p") && f.length >= 13) {
                    Persona p = new Persona();
                    p.clave = f[1]; p.nombre = f[2]; p.canal = f[3]; p.voz = f[4]; p.deNexa = Integer.parseInt(f[5]);
                    p.callada = f[6].equals("1"); p.urgente = f[7].equals("1"); p.hablar = f[8].equals("1"); p.avisado = f[9].equals("1"); p.visto = Long.parseLong(f[10]);
                    p.quiso = f[11]; p.lediji = f[12];
                    if (f.length > 14 && f[13].matches("\\d{1,18}") && f[14].matches("\\d{1,6}")) { p.enviada = Long.parseLong(f[13]); p.enviadaLargo = Integer.parseInt(f[14]); }      // 0.7: lo guardado por una versión anterior no los trae
                    if (f.length > 15 && f[15].matches("\\d{1,18}")) p.ayudaAvisada = Long.parseLong(f[15]);
                    a.personas.put(p.clave, p);
                }
            } catch (Exception ignorada) { /* una línea rota no tumba el resto */ }
        }
        return a;
    }

    private static String limpio(String s) { return s == null ? "" : s.replaceAll("[\\t\\n\\r]+", " "); }
}
