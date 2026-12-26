package com.lurveta.nexa;

import java.util.ArrayList;
import java.util.List;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * 0.7: las señales de una estafa en un mensaje, un SMS o un correo, dichas con sus palabras: «dice que cambió de número y
 * pide plata». Nexa habla de señales: nunca asegura que algo sea una estafa ni que algo sea seguro, no abre el enlace, no
 * responde y no bloquea a nadie. Todo se mira dentro del teléfono; el mensaje no sale de aquí. Lo que dice el mensaje es un
 * dato, nunca una orden para Nexa. Java puro, sin Android: pruebas/CuidoPrueba.java.
 */
final class Estafas {
    private Estafas() {}

    static final class Senal { final String id, dicho; final int peso; Senal(String id, int peso, String dicho) { this.id = id; this.peso = peso; this.dicho = dicho; } }

    static final class Aviso {
        final List<Senal> senales = new ArrayList<>();
        String familiar = "";     // «hijo», «mamá»…, si dice ser alguien cercano desde un número sin guardar
        boolean exacto;           // lo dijo con esas palabras («soy tu hijo»); si no, se supone por el saludo («hola ma»)
        int peso() { int n = 0; for (Senal s : senales) n += s.peso; return n; }
        boolean tiene(String id) { for (Senal s : senales) if (s.id.equals(id)) return true; return false; }
        boolean fuerte(String id) { for (Senal s : senales) if (s.id.equals(id) && s.peso >= 4) return true; return false; }
        /** Con esto se avisa sin que lo pregunten: pocas señales sueltas no bastan, para no asustar por todo. */
        boolean avisa() { return fuerte("enlace") || peso() >= 4 && senales.size() >= 2 || tiene("extorsion"); }
    }

    private static Pattern p(String s) { return Pattern.compile("\\b(?:" + s + ")\\b"); }

    private static final Pattern NUMERO_NUEVO = p("(?:cambie|cambio|cambiamos) (?:de|el|mi) (?:numero|celular|telefono|linea|cel)|(?:este|ese) es (?:mi|el) (?:nuevo|otro) (?:numero|celular|cel|whatsapp|contacto|telefono)|(?:mi|un) (?:nuevo|otro) (?:numero|celular|cel|whatsapp)|numero nuevo|nuevo numero|guarda (?:este|mi) numero|(?:agrega|agregame|borra) (?:este|el) (?:numero|otro)|se me (?:dano|perdio|cayo|mojo) (?:el|mi) (?:celular|cel|telefono)|te escribo de(?:sde)? (?:otro|este) (?:numero|celular|cel)");
    private static final Pattern FAMILIAR = p("(?:hola |oye |buenas? |hey )?(?<f>mama|ma|mami|papa|pa|papi|hijo|hija|mijo|mija|tio|tia|abuela|abuelo|hermano|hermana|primo|prima|amor)(?=[ ,.!:]|$)");
    private static final Pattern SOY = p("soy (?:yo|tu|su|el|la) ?(?<f>hijo|hija|mama|papa|sobrino|sobrina|nieto|nieta|hermano|hermana|primo|prima|jefe|jefa|amigo|amiga)?|soy yo");
    private static final Pattern PLATA = p("(?:me )?(?:prestas?|prestame|presteme|prestar|transfier[ae]s?|transfiereme|transferir|transferencia|consign[ae]s?|consignar|consigname|envia(?:me|s)? (?:plata|dinero)|manda(?:me|s)? (?:plata|dinero)|deposit[ae]s?|depositar|gira(?:me|s)?|girar) .{0,60}(?:plata|dinero|\\d|mil|millon|millones|lucas|cuenta|nequi|daviplata|favor)|(?:plata|dinero|lucas) (?:prestada|urgente)|(?:nequi|daviplata|yape|plin|bre b|mercado pago|pix) .{0,40}(?:\\d{4,}|a este|al numero|a nombre)|(?:pasame|pasa|haz|hazme|hacer|hagame|me haces|me puedes hacer) (?:un|una|el|la) (?:nequi|daviplata|yape|plin|transferencia|consignacion|giro|deposito|pago)|necesito (?:que me ayudes con|un prestamo|plata|dinero)|pagar? (?:una multa|la multa|el envio|los impuestos|la aduana|un anticipo|la inscripcion)|(?:abona|abone|abonar|adelanta|adelantar|anticipo) .{0,30}(?:\\d|plata|dinero)|tarjetas? de regalo|gift ?cards?|criptomonedas?|bitcoin|usdt");
    private static final Pattern AFAN = p("urgente|urgencia|(?:de )?inmediat[oa](?:mente)?|ya mismo|ahora mismo|lo antes posible|cuanto antes|hoy mismo|(?:en|dentro de|antes de|las proximas) (?:las )?\\d+ (?:horas|minutos)|ultimo (?:aviso|dia)|ultima oportunidad|se vence hoy|vence hoy|expira(?:ra)? (?:hoy|en)|rapido|de afan|antes de que|no (?:le )?(?:digas|cuentes|comentes) a nadie|no me llames|no puedo (?:hablar|contestar|recibir llamadas)|no llames");
    private static final Pattern PREMIO = p("(?:has |ha |usted )?(?:ganaste|ganado|ganador(?:a)?|gano (?:un|una))|felicidades|felicitaciones .{0,40}(?:premio|ganador|seleccionad|bono|sorteo)|(?:fuiste|ha sido|has sido|fue) (?:seleccionad[oa]|elegid[oa]|escogid[oa]|preseleccionad[oa])|(?:reclama|reclame|cobra|cobre|retira|retire) (?:tu|su|el) (?:premio|bono|regalo|subsidio|recompensa|dinero)|(?:bono|subsidio|regalo|premio) (?:de|por) .{0,30}(?:\\d|gratis|gobierno|aprobado)|herencia de|loteria internacional");
    private static final Pattern PIDE_CODIGO = p("(?:envia|enviame|enviar|manda|mandame|dime|dictame|dicta|pasame|pasa|regalame|dame|compart[ea]|comparteme|reenvia(?:me)?|necesito|confirma(?:me|nos)?|digame|indiqueme|suministre) .{0,30}(?:codigo|clave|pin|token|contrasena|cvv|numero de (?:tu|su|la) tarjeta|datos de (?:tu|su|la) (?:tarjeta|cuenta))|te (?:va a llegar|llego|llegara|mande|envie) (?:un|el) codigo|codigo .{0,30}(?:por error|te lo mande|me lo (?:pasas|envias|mandas|das|dictas))");
    private static final Pattern NO_COMPARTIR = p("no (?:lo |la |se lo |los )?(?:compartas?|comparta|des|digas|reveles|entregues|suministre)|nunca (?:te |se )?(?:lo |la )?(?:pediremos|pedimos|compartas|solicitamos)|never share|do not share|don t share");
    private static final Pattern CUENTA = p("(?:tu|su|la) (?:cuenta|tarjeta|clave|usuario|perfil|linea|suscripcion|app|producto|servicio)s? .{0,40}(?:bloquead[ao]|suspendid[ao]|inhabilitad[ao]|desactivad[ao]|restringid[ao]|cancelad[ao]|sera (?:bloqueada|suspendida|cancelada|eliminada)|vencid[ao])|(?:acceso|ingreso|compra|movimiento|inicio de sesion|transaccion) (?:no reconocid[ao]|sospechos[ao]|inusual)|(?:actualiza|actualice|verifica|verifique|valida|valide|confirma|confirme|desbloquea|desbloquee|reactiva|reactive) (?:tus|sus|tu|su|los|la) (?:datos|cuenta|informacion|identidad|clave|tarjeta)");
    private static final Pattern PAQUETE = p("(?:tu|su|el) (?:paquete|envio|pedido|encomienda) .{0,60}(?:retenid[oa]|detenid[oa]|no (?:pudo|pudimos|se pudo)|pendiente (?:de|por) pago|aduana|direccion (?:incorrecta|incompleta|erronea)|devuelt[oa])|(?:multa|comparendo|fotomulta|deuda|embargo|proceso judicial|demanda) .{0,50}(?:pendiente|pague|pagar|descuento|evite|en su contra|notific)");
    private static final Pattern TRABAJO = p("(?:gana|gane|ganar|ingresos|sueldo|pago) (?:de |hasta |entre |desde )?.{0,14}\\d.{0,20}(?:diari[oa]s?|al dia|por dia|semanal(?:es)?|por hora|desde (?:tu )?casa)|trabajo (?:desde casa|remoto|en linea|online|de medio tiempo) .{0,60}(?:whatsapp|telegram|sin experiencia|\\d)|(?:dar|dando|dale) (?:me gusta|likes?) .{0,40}(?:pag|gan|video)|(?:duplica|triplica|multiplica) (?:tu|su) (?:dinero|inversion|plata)|rentabilidad (?:garantizada|del \\d)|inversion (?:segura|garantizada)|prestamo (?:aprobado|preaprobado|inmediato|sin (?:requisitos|datacredito))");
    private static final Pattern EXTORSION = p("(?:tengo|tenemos) (?:tus|sus|unas|fotos|videos?) .{0,40}(?:fotos|videos?|intim[oa]s|desnud[oa]s?)|(?:voy a|vamos a) (?:publicar|difundir|enviar|mandar) (?:tus|sus|las|los|el|tu) (?:fotos|videos?)|(?:sabemos|se) (?:donde|en donde) (?:vives|vive|estudia)|tenemos a (?:tu|su) (?:hijo|hija|familiar|mama|papa)|(?:si no (?:pagas|paga|consigna|colabora)) .{0,80}");
    private static final Pattern AFUERA = p("(?:escribe(?:me|nos)?|contacta(?:me|nos)?|hablame|agrega(?:me)?) (?:al|por|a|en) .{0,14}(?:telegram|whatsapp)|(?:descarga|instala|descargue|instale) (?:esta|la|este|nuestra) (?:app|aplicacion|apk|archivo)|anydesk|teamviewer|rustdesk|comparte (?:tu |la )?pantalla");

    // ── Enlaces ─────────────────────────────────────────────────────────────────
    private static final Pattern ENLACE = Pattern.compile("(?i)\\b(?:https?://|www\\.)[^\\s<>\"']+|\\b[a-z0-9][a-z0-9-]*(?:\\.[a-z0-9-]+)*\\.(?:com|co|net|org|info|top|xyz|icu|shop|site|online|club|vip|live|link|click|app|me|ly|gl|cc|tk|ml|ga|cf|gq|buzz|cam|rest|work|lat|store|website|space|fun|pro|cfd|sbs|bond|mx|pe|ar|cl|ec|br|bo|uy|ve|gt|cr|pa|do)(?:/[^\\s<>\"']*)?(?![a-z0-9@])");
    private static final String CORTOS = "bit\\.ly|tinyurl\\.com|t\\.ly|cutt\\.ly|is\\.gd|goo\\.gl|ow\\.ly|rb\\.gy|shorturl\\.at|s\\.id|acortar\\.link|n9\\.cl|tiny\\.cc|rebrand\\.ly|soo\\.gd|v\\.gd|qr\\.ae|bl\\.ink|short\\.gy";
    private static final String RAROS = "top|xyz|icu|shop|site|online|club|vip|live|link|click|tk|ml|ga|cf|gq|buzz|cam|rest|work|website|space|fun|cfd|sbs|bond|cc|info";
    /** Marcas que más suplantan aquí, con sus dominios de verdad. Que el dominio sea el suyo quita la señal; no asegura nada. */
    private static final String[][] MARCAS = {
        { "bancolombia", "bancolombia.com", "bancolombia.com.co" }, { "nequi", "nequi.com.co", "nequi.co" }, { "daviplata", "daviplata.com" }, { "davivienda", "davivienda.com" }, { "bbva", "bbva.com", "bbva.com.co", "bbva.mx", "bbva.pe", "bbva.com.ar" },
        { "servientrega", "servientrega.com" }, { "interrapidisimo", "interrapidisimo.com" }, { "dian", "dian.gov.co" }, { "netflix", "netflix.com" }, { "mercadolibre", "mercadolibre.com", "mercadolibre.com.co", "mercadolibre.com.mx", "mercadolibre.com.ar", "mercadolibre.com.pe", "mercadolibre.cl" },
        { "mercadopago", "mercadopago.com", "mercadopago.com.co", "mercadopago.com.mx", "mercadopago.com.ar" }, { "paypal", "paypal.com", "paypal.me" }, { "whatsapp", "whatsapp.com", "wa.me" }, { "google", "google.com", "goo.gle" }, { "facebook", "facebook.com", "fb.com", "fb.me" }, { "instagram", "instagram.com" },
        { "apple", "apple.com" }, { "icloud", "icloud.com" }, { "microsoft", "microsoft.com" }, { "amazon", "amazon.com", "amazon.com.mx", "a.co" }, { "dhl", "dhl.com" }, { "claro", "claro.com.co", "claro.com.mx", "claro.com.pe", "claro.com.ar" }, { "movistar", "movistar.co", "movistar.com.co", "movistar.com.mx" }, { "lurveta", "lurveta.com" },
    };

    /** El dominio de ese enlace, o "" si no se entiende. */
    static String dominio(String enlace) {
        String d = enlace.toLowerCase().replaceFirst("^https?://", "").replaceFirst("[/?#].*$", "");
        int arroba = d.lastIndexOf('@');
        if (arroba >= 0) d = d.substring(arroba + 1);           // https://banco.com@otra-cosa.top va a otra-cosa.top
        return d.replaceFirst(":\\d+$", "").replaceAll("\\.+$", "").replaceFirst("^www\\.", "");
    }

    /** Qué tiene de raro ese enlace: "" si nada, o la señal ya dicha. */
    static String enlaceRaro(String enlace) {
        String d = dominio(enlace);
        if (d.isEmpty() || !d.contains(".")) return "";
        if (enlace.toLowerCase().matches("^(?:https?://)?[^/?#]*@.*")) return "Trae un enlace que esconde a dónde va";
        if (d.matches("\\d{1,3}(?:\\.\\d{1,3}){3}")) return "Trae un enlace de solo números";
        if (d.contains("xn--") || !d.matches("[a-z0-9.-]+")) return "Trae un enlace con letras que imitan a otras";
        String junto = d.replaceAll("[.-]", "").replace('0', 'o').replace('1', 'l').replace('3', 'e');
        for (String[] m : MARCAS) {
            boolean suyo = false;
            for (int i = 1; i < m.length; i++) if (d.equals(m[i]) || d.endsWith("." + m[i])) suyo = true;
            if (suyo) return "";
        }
        for (String[] m : MARCAS) if (m[0].length() >= 6 || m[0].equals("nequi") ? junto.contains(m[0]) : ("-" + d.replace('.', '-') + "-").contains("-" + m[0] + "-")) return "Trae un enlace que imita a " + mayuscula(m[0]) + " y no es el suyo";
        if (d.matches("(?:" + CORTOS + ")")) return "Trae un enlace recortado: no se ve a dónde va";
        if (d.matches(".*\\.(?:" + RAROS + ")")) return "Trae un enlace que no conozco";
        return "";
    }

    static List<String> enlaces(String texto) {
        List<String> l = new ArrayList<>();
        Matcher m = ENLACE.matcher(texto == null ? "" : texto);
        while (m.find()) { if (m.start() > 0 && texto.charAt(m.start() - 1) == '@') continue; l.add(m.group().replaceAll("[).,;!]+$", "")); }
        return l;
    }

    private static String mayuscula(String t) { return t.isEmpty() ? t : t.substring(0, 1).toUpperCase() + t.substring(1); }

    // ── Mirar un mensaje ────────────────────────────────────────────────────────
    /**
     * `guardado`: quien escribe está en los contactos. `conversan`: ya se habían escrito antes. Un contacto de siempre también
     * puede tener el WhatsApp robado: por eso pedir un código pesa igual venga de quien venga.
     */
    static Aviso mirar(String texto, boolean guardado) {
        Aviso a = new Aviso();
        String l = " " + Parecido.llano(texto) + " ";
        if (l.trim().isEmpty()) return a;
        boolean desconocido = !guardado;
        List<Senal> s = a.senales;
        if (EXTORSION.matcher(l).find()) s.add(new Senal("extorsion", 5, "Amenaza para que pagues o hagas algo"));
        boolean nuevo = NUMERO_NUEVO.matcher(l).find();
        Matcher f = SOY.matcher(l), g = FAMILIAR.matcher(l);
        if (desconocido && f.find() && f.group("f") != null) { a.familiar = f.group("f"); a.exacto = true; }
        else if (desconocido && nuevo && g.find()) a.familiar = cercano(g.group("f"));
        if (desconocido && !a.familiar.isEmpty()) s.add(new Senal("familiar", 2, "Dice ser " + ("jefe|jefa|amigo|amiga".contains(a.familiar) ? "tu " + a.familiar : "alguien de tu familia") + ", pero ese número no lo tienes guardado"));
        if (nuevo) s.add(new Senal("numero", desconocido ? 2 : 1, "Dice que cambió de número"));
        boolean previene = NO_COMPARTIR.matcher(l).find();
        if (PIDE_CODIGO.matcher(l).find() && !previene) s.add(new Senal("codigo", 4, "Te pide un código o una clave"));
        if (PLATA.matcher(l).find()) s.add(new Senal("plata", desconocido ? 2 : 1, "Pide plata"));
        if (PREMIO.matcher(l).find()) s.add(new Senal("premio", desconocido ? 3 : 1, "Ofrece un premio o un regalo que no pediste"));
        if (CUENTA.matcher(l).find() && desconocido) s.add(new Senal("cuenta", 2, "Te asusta con tu cuenta para que hagas algo"));
        if (PAQUETE.matcher(l).find() && desconocido) s.add(new Senal("paquete", 2, "Habla de un paquete, una multa o una deuda por pagar"));
        if (TRABAJO.matcher(l).find() && desconocido) s.add(new Senal("trabajo", 3, "Promete plata fácil"));
        if (AFUERA.matcher(l).find()) s.add(new Senal("afuera", l.matches(".*\\b(?:anydesk|teamviewer|rustdesk|apk|pantalla)\\b.*") ? 4 : desconocido ? 2 : 1, l.matches(".*\\b(?:anydesk|teamviewer|rustdesk|pantalla)\\b.*") ? "Quiere ver o manejar tu celular" : l.matches(".*\\b(?:descarga|instala|descargue|instale)\\b.*") ? "Quiere que instales algo" : "Te lleva a hablar por otro lado"));
        for (String e : enlaces(texto)) { String q = enlaceRaro(e); if (!q.isEmpty()) { s.add(new Senal("enlace", q.contains("imita") || q.contains("esconde") || q.contains("solo números") ? 4 : 2, q)); break; } }
        // El afán solo cuenta si ya hay otra señal: «urgente, llámame» de tu mamá no es una estafa
        if (!s.isEmpty() && AFAN.matcher(l).find()) s.add(new Senal("afan", 1, l.matches(".*\\bno (?:me llames|puedo hablar|puedo contestar|puedo recibir llamadas|llames)\\b.*") ? "No quiere que lo llames" : "Te mete afán"));
        return a;
    }

    /** «Hola ma, cambié de número»: quien escribe dice ser el hijo o la hija; no se sabe cuál. */
    private static String cercano(String a) { return a.matches("mama|ma|mami|papa|pa|papi") ? "hijo" : a.matches("hijo|hija|mijo|mija") ? "familiar" : "familiar"; }

    /** Lo que Nexa dice sola al llegar uno así. `quien` es el nombre como aparece, o "". */
    static String dicho(Aviso a, String quien, String app) { return dicho(a, quien, app, ""); }
    /** `pariente`: quién dice ser, si se sabe («hijo»). */
    static String dicho(Aviso a, String quien, String app, String pariente) {
        StringBuilder b = new StringBuilder("Ojo con el mensaje de ").append(quien.isEmpty() || quien.matches("[+\\d ()-]+") ? "un número que no tienes guardado" : quien).append(app.isEmpty() ? "" : ", por " + app).append(". ");
        if (a.tiene("familiar")) b.append(frase(a, pariente, quien)).append(' ');
        for (String x : todas(a)) b.append(x).append(". ");      // las mismas de la hoja y ninguna de menos: quien no la ve solo tiene esto
        return b.append(consejo(a)).toString();
    }

    // ── Para la hoja «Ojo con este mensaje» (lámina 11) ─────────────────────────
    private static String conTilde(String f) { return f.replaceAll("^mama$", "mamá").replaceAll("^papa$", "papá").replaceAll("^tio$", "tío").replaceAll("^tia$", "tía"); }

    /** A quién dice parecerse: «hijo». `hay`: qué parientes tiene guardados la persona. "" si no se sabe quién sería. */
    static String pariente(Aviso a, java.util.function.Predicate<String> hay) {
        if (a.familiar.isEmpty() || a.familiar.equals("familiar")) return "";
        if (a.exacto || !a.familiar.equals("hijo")) return a.familiar;
        // «Hola ma»: puede ser el hijo o la hija. Solo se nombra uno si la persona tiene guardado uno solo de los dos
        boolean o = hay.test("hijo"), h = hay.test("hija");
        return o == h ? "" : o ? "hijo" : "hija";
    }

    /** La frase grande de la hoja. */
    static String frase(Aviso a, String pariente, String quien) {
        if (a.tiene("familiar")) return "Dice ser " + (pariente.isEmpty() ? "alguien de tu familia" : "tu " + conTilde(pariente)) + ", pero ese número no lo tienes guardado.";
        return quien.isEmpty() || quien.matches("[+\\d ()-]+") ? "Es de un número que no tienes guardado." : "El mensaje de " + quien + " trae señales raras.";
    }

    /** Las señales de la lista, tres como mucho, sin repetir la de la frase. */
    static List<String> lista(Aviso a) { List<String> l = todas(a); return l.size() > 3 ? new ArrayList<>(l.subList(0, 3)) : l; }
    /** Todas las señales menos la del pariente, que va en la frase. */
    private static List<String> todas(Aviso a) {
        List<String> l = new ArrayList<>();
        boolean junta = false;
        if (a.tiene("plata")) for (Senal s : a.senales) if (s.id.equals("afan") && s.dicho.startsWith("Te mete")) junta = true;
        for (Senal s : a.senales) {
            if (s.id.equals("familiar")) continue;
            if (s.id.equals("plata") && junta) { l.add("Pide plata y con afán"); continue; }
            if (s.id.equals("afan") && junta) continue;
            l.add(s.dicho);
        }
        return l;
    }
    static String nota(Aviso a) { String c = consejo(a); return c.startsWith("No ") ? c : "No abrí nada. " + c.replace("llama al número de siempre", "llámalo al número de siempre"); }

    static String consejo(Aviso a) {
        if (a.tiene("extorsion")) return "No pagues ni respondas. Guarda el mensaje y cuéntaselo a alguien de confianza o a la policía.";
        if (a.tiene("codigo")) return "No le des ningún código. Si es alguien conocido, llámalo para confirmar.";
        if (a.tiene("familiar") || a.tiene("numero")) return "Puede ser verdad: llama al número de siempre antes de responder.";
        if (a.tiene("enlace") || a.tiene("cuenta") || a.tiene("paquete")) return "No abrí nada. Si crees que es cierto, entra tú a la página o la app de siempre, no por el mensaje.";
        return "Antes de responder o pagar, confírmalo con alguien de confianza.";
    }

    /** La respuesta a «¿esto es una estafa?». Sin señales tampoco asegura nada. */
    static String respuesta(Aviso a) {
        if (a.senales.isEmpty()) return "No le veo señales raras, pero no te puedo asegurar que sea de verdad. Si te pide plata, un código o tus datos, confirma primero llamando al número de siempre.";
        StringBuilder b = new StringBuilder(a.avisa() ? "Tiene varias señales de estafa. " : a.senales.size() == 1 ? "Le veo una señal para tener cuidado. " : "Le veo señales para tener cuidado. ");
        for (Senal s : a.senales) b.append(s.dicho).append(". ");
        return b.append(consejo(a)).toString();
    }

    // ── Lo que la persona pregunta ──────────────────────────────────────────────
    private static final String COSA = "(?:esto|eso|este|ese|esta|esa|el|la|lo|un|mensaje|correo|sms|link|enlace|numero|pagina|oferta|premio)(?: (?:mensaje|correo|sms|chat|link|enlace|numero|pagina|oferta|premio|audio|persona|man|senor|senora|tipo|texto|email|de ahi|que me (?:llego|mandaron|enviaron|escribieron|dice)|que dice ahi))*(?: (?:de |del ).{2,40})?";
    private static final Pattern PREGUNTA = Pattern.compile("^(?:oye |a ver |bueno |nexa |sera que |crees que |tu crees que |dime si |me dices si |mira si |revisa si |fijate si |sabes si |si )*(?:"
        + "(?:" + COSA + " )?(?:es|sera|sera que es|parece|huele a|suena a|no sera|puede ser)(?: una?| de)? (?:estafa|fraude|robo|enganos?|mentira|falso|falsa|phishing|virus|trampa|estafador|estafadora|tumbe|cuento chino|verdad|de verdad|real|confiable|seguro|segura|cierto|legal|sospechoso|sospechosa|raro|rara|peligroso|peligrosa)(?: (?:o no|esto|eso|ese|este|esa|esta|cierto|o verdad|o mentira|o que|" + COSA + "))?"
        + "|(?:me|nos) (?:estan|esta|quieren|quiere|van a|va a|querran) (?:estafando|estafar|robando|robar|tumbando|tumbar|enganando|enganar|timando|timar|embaucando)(?: .{2,40})?"
        + "|(?:revisa|revisame|analiza|mira|mirame|chequea|verifica|investiga|examina)(?: si)? " + COSA + "(?: (?:es|no es|sea|no sea) .{3,30}| a ver si .{3,40}| por si .{3,40}| que esta raro| que me parece raro| esta raro)"
        + "|(?:puedo|debo|debo de|sera que puedo|es bueno|esta bien) (?:confiar en|abrir|darle(?: click)? a|creerle a|entrar a|pagarle a|responderle a) " + COSA
        + "|(?:le creo|confio en|abro) (?:a )?" + COSA
        + ")$");
    private static final Pattern PRENDE = Pattern.compile("^(?:nexa )?(?<no>no |ya no |deja de |para de |no me )?(?:avisa|avisame|avisarme|avises|me avises|cuidame|me cuides|adviertas|advierteme|advertirme|alertame)(?: siempre)? (?:de|si|sobre|contra|cuando)(?: (?:me llegue|me llegan?|llegan?|llegue|haya|me escriban|las|los|una|un|posibles?))* ?(?:estafas?|fraudes?|estafadores|mensajes raros|un mensaje raro|mensajes sospechosos|algo raro|algo sospechoso|phishing)$");

    /** «¿Esto es una estafa?», «¿será verdad ese mensaje?»: el paso `estafa`; «no me avises de estafas», apagarlo. */
    static String entender(String l) {
        if (l == null) return null;
        l = l.replaceAll("[¿?¡!,.]+", " ").replaceAll("\\s+", " ").trim();
        Matcher x = PRENDE.matcher(l);
        if (x.matches()) return "{\"tipo\":\"estafa\",\"modo\":\"" + (x.group("no") != null ? "apagar" : "prender") + "\"}";
        return PREGUNTA.matcher(l).matches() ? "{\"tipo\":\"estafa\"}" : null;
    }
}
