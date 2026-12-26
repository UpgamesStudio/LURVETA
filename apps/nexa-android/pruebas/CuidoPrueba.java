package com.lurveta.nexa;

// Prueba de los códigos en voz alta (Codigos.java) y de las señales de estafa (Estafas.java), sin Android. Los mensajes son
// inventados, escritos como llegan aquí. Lo importante es tanto avisar de los malos como no asustar con los de todos los días.
public class CuidoPrueba {
    static int bien = 0, mal = 0;
    static void ok(String que, boolean v, Object... d) { if (v) bien++; else { mal++; System.out.println("  ✗ " + que + (d.length > 0 ? "  → " + d[0] : "")); } }
    static void cod(String titulo, String texto, String codigo) { Codigos.Codigo c = Codigos.hallar(titulo, texto); ok("código en «" + texto + "»", codigo == null ? c == null : c != null && c.codigo.equals(codigo), c == null ? "ninguno" : c.codigo); }
    static String dice(Estafas.Aviso a) { StringBuilder b = new StringBuilder("" + a.peso()); for (Estafas.Senal s : a.senales) b.append(" ").append(s.id); return b.toString(); }
    static void avisa(String texto, boolean guardado, String... senales) { Estafas.Aviso a = Estafas.mirar(texto, guardado); boolean v = a.avisa(); for (String s : senales) v &= a.tiene(s); ok("avisa: «" + texto + "»", v, dice(a)); }
    static void calla(String texto, boolean guardado) { Estafas.Aviso a = Estafas.mirar(texto, guardado); ok("calla: «" + texto + "»", !a.avisa(), dice(a)); }
    static void es(String frase, String dentro) { String r = Ordenes.entender(frase); ok(frase, r != null && r.contains(dentro), r); }
    static void no(String frase, String dentro) { String r = Ordenes.entender(frase); ok("no: " + frase, r == null || !r.contains(dentro), r); }

    public static void main(String[] z) {
        // ── Encontrar el código ──
        cod("Bancolombia", "Tu código de verificación es 482913. No lo compartas con nadie.", "482913");
        cod("85432", "Bancolombia: Usa la clave dinamica 482913 para autorizar tu compra por $1.200.000 en ALKOSTO. Vence en 5 minutos.", "482913");
        cod("Google", "G-482913 es tu código de verificación de Google.", "482913");
        cod("WhatsApp", "Tu código de WhatsApp: 482-913. No lo compartas.", "482913");
        cod("Nequi", "482913 es tu código para entrar a Nequi", "482913");
        cod("Microsoft", "Use 4829 as your security code", "4829");
        cod("Correo", "Tu codigo es: 4829 1307", null);                                                              // cortado raro: mejor no decir algo a medias
        cod("Instagram", "482 913 es tu código de Instagram.", "482913");
        cod("Lurveta", "Código de acceso 482913. Vence en 10 minutos. Llama al 6015550199 si no fuiste tú.", "482913");
        cod("DIAN", "Clave dinámica: 48291307", "48291307");
        cod("Steam", "Tu código es A7K2P", "A7K2P");
        cod("Banco", "Token 482913 para transferencia de $350.000 a cuenta terminada en 1207", "482913");
        cod("Banco", "Tu tarjeta terminada en 4821 tuvo una compra por $58.900 en EXITO. Si no la reconoces llama al 018000912345", null);
        cod("Mamá", "Traiga 2 libras de arroz y 1500 de cilantro", null);
        cod("Servientrega", "Tu guía 482913077 está en reparto. Código de seguimiento en la página.", null);
        cod("Rappi", "Tu pedido 482913 va en camino", null);
        cod("Pedro", "nos vemos en 2026 parce", null);
        cod("Claro", "Recarga $20.000 y recibe 4000 minutos. Codigo promocional en la app", null);
        Codigos.Codigo c = Codigos.hallar("85432", "Bancolombia: Usa la clave dinamica 482913 para autorizar tu compra por $1.200.000 en ALKOSTO.");
        ok("dice de quién y que es para pagar", Codigos.dicho(c, "por mensaje de texto").equals("Te llegó un código de Bancolombia, por mensaje de texto: 4, 8, 2, 9, 1, 3. Es para autorizar un pago de $1.200.000: si tú no lo hiciste, no lo uses. No se lo dictes a nadie, ni al banco."), Codigos.dicho(c, "por mensaje de texto"));
        ok("bloqueado y en llamada nunca lleva los números", !Codigos.BLOQUEADO.matches(".*\\d.*") && !Codigos.EN_LLAMADA.matches(".*\\d.*"));
        ok("reconoce cuando Android lo tapa", Codigos.tapado("Sensitive notification content hidden") && Codigos.tapado("Se ocultó contenido sensible de la notificación") && !Codigos.tapado("Tu código es 482913"));

        // ── Pedirlo ──
        for (String s : new String[] { "¿qué código me llegó?", "cuál es el código", "léeme el código", "dime el código que me mandaron", "repíteme el código", "repite el código más despacio", "díctame el código", "nexa, qué código me mandaron", "lee el código de verificación", "me llegó un código", "ya me llegó el código", "no alcancé a ver el código", "me puedes leer el código",
            "léeme el código del banco", "cuál es la clave que me llegó", "dime el pin que me enviaron", "a ver el código que me llegó".replace("a ver el", "a ver dime el"), "me lees el código", "léeme ese código otra vez", "cuál era el código" }) es(s, "\"tipo\":\"codigo\"}");
        es("léeme los códigos cuando lleguen", "\"modo\":\"prender\""); es("no me leas los códigos", "\"modo\":\"apagar\""); es("deja de leer los códigos", "\"modo\":\"apagar\"");
        for (String s : new String[] { "cuál es el código postal de Bogotá", "lee el código de barras", "dile a mamá que el código es 482913", "pon mi pin", "qué dice el código penal", "mándale el código a Juan" }) no(s, "\"tipo\":\"codigo\"");

        // ── Los que tienen señales ──
        avisa("Hola ma, cambié de número, guarda este. Me prestas 300 mil urgente que no puedo hablar", false, "familiar", "numero", "plata", "afan");
        avisa("Hola mamá se me dañó el celular, este es mi nuevo número. Necesito que me ayudes con una transferencia de 450000 a nequi", false, "familiar", "numero", "plata");
        avisa("Soy tu sobrino, estoy en la aduana, consígname 800 mil hoy mismo a esta cuenta", false, "familiar", "plata");
        avisa("Hola, te mandé un código por error, me lo pasas por favor? es urgente", true, "codigo", "afan");
        avisa("Hola amiga te va a llegar un código, dímelo porfa rápido", true, "codigo");
        avisa("Bancolombia informa: su cuenta fue bloqueada. Verifique sus datos en http://bancolombia-seguridad.top/ingreso", false, "cuenta", "enlace");
        avisa("NETFLIX: tu suscripción será cancelada. Actualiza tus datos hoy mismo en netflix.com.pagos-co.xyz", false, "cuenta", "enlace");
        avisa("Servientrega: su paquete está retenido por pago de aduana. Pague en https://bit.ly/3xYzAb", false, "paquete", "enlace");
        avisa("FELICIDADES! Has ganado un bono de $500.000 del gobierno. Reclama tu premio en bono-colombia.club", false, "premio", "enlace");
        avisa("Gana $150.000 diarios desde casa dando me gusta a videos, escríbenos al Telegram", false, "trabajo", "afuera");
        avisa("Le hablamos del banco, instale esta aplicación AnyDesk para reversar la compra no reconocida", false, "afuera", "cuenta");
        avisa("Tenemos tus fotos íntimas, si no pagas las vamos a publicar", false, "extorsion");
        avisa("Tienes una fotomulta pendiente con 50% de descuento, paga ya mismo en simit-pagos.info", false, "paquete", "enlace", "afan");
        avisa("Préstamo aprobado sin datacrédito, abone 120000 para el desembolso inmediato", false, "trabajo", "plata");
        avisa("Soy el jefe, necesito que me hagas una transferencia urgente de 2 millones, no me llames estoy en reunión", false, "plata", "afan");
        avisa("Ingresa a https://bancolombia.com@pagos-seguro.top para desbloquear tu cuenta", false, "enlace");
        avisa("envíame la foto de la tarjeta y el código cvv para confirmar tu premio ganaste un iphone", false, "codigo", "premio");
        avisa("Mami soy yo, este es mi otro número, me puedes hacer un nequi de 200000? no le digas a nadie", false, "numero", "plata");

        // ── Los de todos los días: no se dice nada ──
        calla("Hijo, me presta 20 mil para el almuerzo?", true); calla("Urgente llámame", true); calla("Mami ya llegué", true); calla("Te consigné lo del arriendo", true); calla("Hola, buenas tardes, el apartamento sigue disponible?", false);
        calla("Tu código de verificación es 482913. No lo compartas con nadie.", false); calla("Bancolombia: Compra por $58.900 en EXITO 10:32. Si no la reconoces llama al 018000912345", false); calla("Tu pedido va en camino. Sigue en https://www.mercadolibre.com.co/envios", false);
        calla("Tu paquete llegará hoy entre 2 y 5 de la tarde", false); calla("Cita médica mañana a las 8 en la clínica", false); calla("Mira este video https://youtu.be/abc123", true); calla("Felicitaciones por tu cumpleaños!", true); calla("Mamá cambié de número, este es el nuevo", true);
        calla("Hola, soy Laura del colegio, mañana hay reunión de padres a las 7", false); calla("parce me pasas la plata del fútbol, son 15 mil por nequi", true); calla("Lurveta: tienes un comentario nuevo en https://lurveta.com/p/12", false); calla("me regalas el código del ascensor?", false);
        calla("Tu factura de Claro por $68.900 vence hoy. Paga en claro.com.co", false); calla("Nequi te informa: recibiste $50.000 de Juan", false); calla("Recuerda pagar la administración antes del 10", false); calla("", false);

        // ── Enlaces ──
        String[][] en = { { "https://bancolombia.com.pagos.top/x", "imita a Bancolombia" }, { "https://banco1ombia.com", "imita a Bancolombia" }, { "https://www.bancolombia.com/personas", "" }, { "https://sucursal.bancolombia.com", "" }, { "http://181.49.22.10/login", "solo números" }, { "bit.ly/3x", "recortado" },
            { "https://xn--bancolmbia-x.com", "imitan a otras" }, { "https://wa.me/573005550101", "" }, { "https://youtube.com/x", "" }, { "https://lurveta-premios.com", "imita a Lurveta" }, { "https://www.unal.edu.co", "" }, { "https://claro-recarga.xyz", "imita a Claro" }, { "https://declaro.com", "" } };
        for (String[] x : en) { String r = Estafas.enlaceRaro(x[0]); ok("enlace " + x[0], x[1].isEmpty() ? r.isEmpty() : r.contains(x[1]), r); }
        ok("un correo no es un enlace", Estafas.enlaces("escríbeme a juan@gmail.com").isEmpty(), Estafas.enlaces("escríbeme a juan@gmail.com"));

        // ── Lo que dice: señales y qué hacer, sin asegurar nada ──
        Estafas.Aviso a = Estafas.mirar("Hola ma, cambié de número, guarda este. Me prestas 300 mil urgente", false);
        String d = Estafas.dicho(a, "+57 300 555 0199", "WhatsApp");
        ok("al llegar: quién, por qué y qué hacer", d.equals("Ojo con el mensaje de un número que no tienes guardado, por WhatsApp. Dice ser alguien de tu familia, pero ese número no lo tienes guardado. Dice que cambió de número. Pide plata y con afán. Puede ser verdad: llama al número de siempre antes de responder."), d);
        // La hoja de la lámina 11
        Estafas.Aviso h = Estafas.mirar("Hola ma, cambié de número. Me prestas 300 mil? es urgente, mira https://pagos-ya.top/x", false);
        java.util.function.Predicate<String> soloHijo = x -> x.equals("hijo"), ambos = x -> true, nadie = x -> false;
        ok("con el hijo guardado, dice «tu hijo»", Estafas.pariente(h, soloHijo).equals("hijo") && Estafas.pariente(h, x -> x.equals("hija")).equals("hija"));
        ok("si hay hijo e hija, o ninguno, no adivina cuál", Estafas.pariente(h, ambos).isEmpty() && Estafas.pariente(h, nadie).isEmpty());
        ok("si lo dijo con esas palabras, ese es", Estafas.pariente(Estafas.mirar("Soy tu papá, este es mi nuevo número", false), nadie).equals("papa"));
        ok("la frase de la hoja", Estafas.frase(h, "hijo", "+57 300").equals("Dice ser tu hijo, pero ese número no lo tienes guardado.") && Estafas.frase(h, "", "").startsWith("Dice ser alguien de tu familia") && Estafas.frase(h, "papa", "").contains("tu papá"));
        ok("las señales de la hoja, como en la lámina", Estafas.lista(h).equals(java.util.Arrays.asList("Dice que cambió de número", "Pide plata y con afán", "Trae un enlace que no conozco")), Estafas.lista(h));
        ok("la nota de la hoja", Estafas.nota(h).equals("No abrí nada. Puede ser verdad: llámalo al número de siempre antes de responder."), Estafas.nota(h));
        String voz = Estafas.dicho(h, "", "WhatsApp", "hijo");
        ok("la voz dice todo lo de la hoja: el enlace y el afán también", voz.contains("Pide plata y con afán. ") && voz.contains("Trae un enlace que no conozco. "), voz);
        for (String x : Estafas.lista(h)) ok("la voz no se come «" + x + "»", voz.contains(x), voz);
        ok("dicho en voz alta con quién dice ser", Estafas.dicho(h, "", "WhatsApp", "hijo").contains("Dice ser tu hijo, pero ese número no lo tienes guardado. Dice que cambió"), Estafas.dicho(h, "", "WhatsApp", "hijo"));
        Estafas.Aviso premio = Estafas.mirar("Felicitaciones, ganaste un iPhone, reclama tu premio en https://premios.top/a y paga el envío ya mismo", false);
        ok("sin pariente dice de quién viene", Estafas.frase(premio, "", "890011").equals("Es de un número que no tienes guardado.") && Estafas.frase(premio, "", "Tienda Luz").equals("El mensaje de Tienda Luz trae señales raras.") && Estafas.lista(premio).size() <= 3 && !Estafas.nota(premio).isEmpty(), Estafas.lista(premio) + " " + Estafas.nota(premio));
        String nada = Estafas.respuesta(Estafas.mirar("Hola, el apartamento sigue disponible?", false));
        ok("sin señales tampoco asegura que sea verdad", nada.contains("no te puedo asegurar") && !nada.matches(".*\\b(?:es seguro|tranquilo|puedes confiar)\\b.*"), nada);
        ok("nunca afirma que es una estafa", !Estafas.respuesta(a).matches(".*\\b[Ee]s una estafa\\b.*") && Estafas.respuesta(a).startsWith("Tiene varias señales de estafa."), Estafas.respuesta(a));

        // ── Preguntarlo ──
        for (String s : new String[] { "¿esto es una estafa?", "es estafa", "¿será estafa?", "ese mensaje es de verdad", "¿ese mensaje es verdad o mentira?", "será verdad eso", "me están estafando", "me quieren robar con este mensaje", "me quieren robar la cuenta", "¿puedo confiar en este mensaje?", "¿puedo abrir ese enlace?", "este correo es falso", "¿este link es seguro?", "¿es confiable esta página?", "revisa este mensaje que está raro",
            "mira si ese correo es de verdad", "¿crees que esto es una estafa?", "eso es un engaño", "¿es seguro abrir ese link?".replace("es seguro abrir", "puedo abrir"), "nexa, ¿esto es phishing?", "este número es sospechoso", "¿será que me quieren tumbar?", "le creo a ese mensaje", "¿ese premio es real?", "¿ese mensaje del banco es verdad?" }) es(s, "\"tipo\":\"estafa\"}");
        es("avísame si me llega una estafa", "\"modo\":\"prender\""); es("no me avises de estafas", "\"modo\":\"apagar\""); es("cuídame de las estafas", "\"modo\":\"prender\"");
        for (String s : new String[] { "qué es una estafa", "es verdad que mañana llueve", "busca estafas en Google", "dile a Juan que es mentira", "abre ese enlace", "pon la canción estafa", "léeme ese mensaje" }) no(s, "\"tipo\":\"estafa\"");

        System.out.println("Códigos y estafas: " + bien + " bien · " + mal + " mal");
        if (mal > 0) System.exit(1);
    }
}
