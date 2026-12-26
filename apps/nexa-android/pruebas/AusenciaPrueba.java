package com.lurveta.nexa;

import java.util.Calendar;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.TimeZone;

/**
 * Punto 41, «Contesto por ti» (plan-41-contesto-por-ti.md): las frases que lo encienden y lo apagan, a quién se le
 * contesta y a quién nunca, los topes, la familia, el «ya le avisé» solo después del aviso, y lo que se cuenta al volver.
 */
public class AusenciaPrueba {
    static int bien = 0, mal = 0;
    static void ok(String que, boolean c) { if (c) bien++; else { mal++; System.out.println("MAL: " + que); } }

    static String o(String frase) { return Ordenes.entender(frase); }

    public static void main(String[] args) throws Exception {
        TimeZone bogota = TimeZone.getTimeZone("America/Bogota");
        Calendar c = Calendar.getInstance(bogota);
        c.set(2026, Calendar.DECEMBER, 23, 14, 10, 0); c.set(Calendar.MILLISECOND, 0);
        long dos = c.getTimeInMillis();             // las 2:10 de la tarde en Bogotá
        Ordenes.relojDePrueba = dos; Ordenes.zonaDePrueba = bogota;

        // 1. Lo que lo enciende, con y sin hasta cuándo
        String g = o("Nexa, responde mis mensajes mientras estoy en el gym");
        ok("«mientras estoy en el gym» lo enciende sin hora: " + g, g != null && g.contains("\"accion\":\"encender\"") && !g.contains("\"hasta\"") && g.contains("\"motivo\":\"gym\""));
        String h5 = o("contesta mis mensajes hasta las 5");
        c.set(Calendar.HOUR_OF_DAY, 17); c.set(Calendar.MINUTE, 0);
        ok("«hasta las 5» a las 2 de la tarde es hoy a las 5 de la tarde: " + h5, h5 != null && h5.contains("\"hasta\":\"" + c.getTimeInMillis() + "\""));
        String h2 = o("contesta por mí por dos horas");
        ok("«por dos horas» son dos horas: " + h2, h2 != null && h2.contains("\"hasta\":\"" + (dos + 2 * 3600_000L) + "\""));
        String hv = o("responde a quien me escriba hasta que vuelva");
        ok("«hasta que vuelva» espera el «ya volví»: " + hv, hv != null && hv.contains("\"hasta\":\"volver\""));
        ok("su frase: «responde mis mensajes automáticamente mientras…»", o("nexa responde mis mensajes automáticamente mientras estoy ocupado") != null && o("nexa responde mis mensajes automáticamente mientras estoy ocupado").contains("encender"));
        ok("«activa el modo ocupado»", o("activa el modo ocupado").contains("encender"));
        String sb = o("contesta mis mensajes solo en business por una hora");
        ok("«solo en Business» deja Lurveta afuera: " + sb, sb.contains("\"canales\":\"business\"") && sb.contains("\"hasta\":\"" + (dos + 3600_000L) + "\""));
        ok("con «y avísame si es urgente» sigue siendo una sola orden", o("responde mis mensajes por una hora y avísame si es urgente").startsWith("[{\"tipo\":\"ausencia\""));
        // lo que NO es «Contesto por ti»
        ok("«responde mis mensajes» solo es responder lo pendiente", o("responde mis mensajes") == null || !o("responde mis mensajes").contains("ausencia"));
        ok("«responde el mensaje de mamita» no lo enciende", o("responde el mensaje de mamita") == null || !o("responde el mensaje de mamita").contains("ausencia"));
        ok("«respóndele a mamá que ya voy» sigue siendo una respuesta", !String.valueOf(o("respóndele a mamá que ya voy")).contains("ausencia"));
        ok("«eso es mi problema» no es familia", !String.valueOf(o("eso es mi problema")).contains("ausencia"));
        ok("«ya llegué» no lo apaga (puede ser un mensaje)", !String.valueOf(o("ya llegué")).contains("ausencia"));

        // 2. Apagar, canales, familia, cariño y cómo va
        ok("«ya volví» lo apaga", o("ya volví").contains("\"accion\":\"apagar\""));
        ok("«deja de contestar por mí» lo apaga", o("deja de contestar por mí").contains("apagar"));
        ok("«deja de contestar en Lurveta»", o("deja de contestar en lurveta").contains("\"canal\":\"lurveta\",\"si\":\"no\""));
        ok("«contesta solo en Business»", o("contesta solo en business").contains("\"canal\":\"business\",\"si\":\"solo\""));
        ok("«contesta también en Lurveta»", o("contesta también en lurveta").contains("\"canal\":\"lurveta\",\"si\":\"si\""));
        ok("«Nati es mi hermana»", o("Nati es mi hermana").contains("\"accion\":\"familia\",\"quien\":\"nati\",\"relacion\":\"hermana\""));
        ok("«Mamita es mi mamá»", o("mamita es mi mamá").contains("\"quien\":\"mamita\",\"relacion\":\"mama\""));
        ok("«en Lurveta, Nati es @nati»", o("en Lurveta, Nati es @nati").contains("\"usuario\":\"nati\""));
        ok("«en Lurveta, Nati es arroba nati»", o("en Lurveta, Nati es arroba nati").contains("\"usuario\":\"nati\""));
        ok("«Carlos no es de mi familia»", o("Carlos no es de mi familia").contains("no_familia"));
        ok("«dile a mi familia que les mando un abrazo» lo autoriza", o("dile a mi familia que les mando un abrazo").contains("\"texto\":\"Te manda un abrazo.\""));
        ok("«con quién has hablado»", o("con quién has hablado").contains("como_va"));

        // 3. A quién se le contesta
        Ausencia a = new Ausencia();
        a.encendida = true; a.desde = dos; a.hasta = dos + 7200_000L;
        ok("Business, una persona: sí", a.porQueNo(Ausencia.BUSINESS, false, "Carlos Ruiz", "Hola, cuánto vale el reloj?", false, dos + 1000) == null);
        ok("en WhatsApp normal nunca", "en WhatsApp normal no contesto".equals(a.porQueNo("com.whatsapp", false, "Carlos Ruiz", "Hola", false, dos + 1000)));
        ok("un grupo nunca", "es un grupo".equals(a.porQueNo(Ausencia.BUSINESS, true, "Familia", "Hola", false, dos + 1000)));
        ok("un número corto de servicio nunca", a.porQueNo(Ausencia.BUSINESS, false, "85432", "Tu pedido llegó", false, dos + 1000) != null);
        ok("un banco nunca", a.porQueNo(Ausencia.BUSINESS, false, "Bancolombia", "Hola", false, dos + 1000) != null);
        ok("un código nunca", "es un código".equals(a.porQueNo(Ausencia.BUSINESS, false, "Tienda", "Tu código de verificación es 482913", false, dos + 1000)));
        ok("otra respuesta automática nunca", a.porQueNo(Ausencia.BUSINESS, false, "Tienda Luna", "Gracias por escribirnos, en breve te atendemos", false, dos + 1000) != null);
        ok("otra Nexa nunca (no hay bucle)", a.porQueNo(Ausencia.BUSINESS, false, "Pedro", "Hola, soy Nexa, la asistente de Pedro", false, dos + 1000) != null);
        ok("apagado: nada", new Ausencia().porQueNo(Ausencia.BUSINESS, false, "Carlos", "Hola", false, dos) != null);
        ok("vencido: nada", a.porQueNo(Ausencia.BUSINESS, false, "Carlos", "Hola", false, dos + 7300_000L) != null);
        a.business = false;
        ok("con Business apagado: nada", a.porQueNo(Ausencia.BUSINESS, false, "Carlos", "Hola", false, dos + 1000) != null);
        a.business = true;
        // topes: 5 por persona y 30 por hora
        Ausencia.Persona p = new Ausencia.Persona(); p.clave = "Carlos"; p.deNexa = Ausencia.TOPE_PERSONA; a.personas.put("Carlos", p);
        ok("con 5 mensajes de Nexa a esa persona, ya no", "tope por persona".equals(a.porQueNo(Ausencia.BUSINESS, false, "Carlos", "Hola?", false, dos + 1000)));
        p.deNexa = 2; p.callada = true;
        ok("si pidió que no le escriban (o escribió él), ya no", a.porQueNo(Ausencia.BUSINESS, false, "Carlos", "Hola?", false, dos + 1000) != null);
        for (int i = 0; i < Ausencia.TOPE_HORA; i++) a.enviados.add(dos + i * 1000L);
        ok("con 30 en la última hora, ya no", "tope por hora".equals(a.porQueNo(Ausencia.BUSINESS, false, "Ana", "Hola", false, dos + 60_000L)));
        ok("pasada la hora, vuelve a poder", a.porQueNo(Ausencia.BUSINESS, false, "Ana", "Hola", false, dos + 3700_000L) == null);

        // 4. La familia: por su nombre, y el nombre del chat puede traer el apellido
        Map<String, String> fam = new LinkedHashMap<>();
        fam.put("mamita", "mama"); fam.put("nati", "hermana");
        ok("Mamita es familia", "mama".equals(Ausencia.parentesco("Mamita", fam)));
        ok("«Nati Castro» es Nati", "hermana".equals(Ausencia.parentesco("Nati Castro", fam)));
        ok("«Natalia» no es Nati", Ausencia.parentesco("Natalia", fam) == null);
        ok("un cliente no es familia", Ausencia.parentesco("Carlos Ruiz", fam) == null);

        // 5. «Ya le avisé» solo después del aviso; antes va tal cual
        String cu = "Entiendo que es urgente. Le estoy avisando a Daniel ahora mismo. Si es una emergencia, llama también al 123.";
        ok("clientes, urgente: " + Ausencia.avisado(cu), "Entiendo que es urgente. Ya le avisé a Daniel. Si es una emergencia, llama también al 123.".equals(Ausencia.avisado(cu)));
        String fu = "Le estoy avisando a Daniel ahora mismo, Mamita. Si es una emergencia, llama también al 123.";
        ok("familia, urgente: " + Ausencia.avisado(fu), "Ya le avisé, Mamita. Si es una emergencia, llama también al 123.".equals(Ausencia.avisado(fu)));
        String hb = "Le estoy avisando a Daniel que quieres hablar con él. ¿Prefieres que te llame o que te escriba?";
        ok("clientes, quiere hablar: " + Ausencia.avisado(hb), "Ya le avisé que quieres hablar con él. ¿Prefieres que te llame o que te escriba?".equals(Ausencia.avisado(hb)));
        ok("lo demás no cambia", "Listo, ya le pasé tu mensaje a Daniel.".equals(Ausencia.avisado("Listo, ya le pasé tu mensaje a Daniel.")));
        // el cariño solo a la familia y solo si él lo autorizó
        Ausencia b = new Ausencia();
        Ausencia.Persona m = new Ausencia.Persona(); m.voz = "familia";
        Ausencia.Persona k = new Ausencia.Persona(); k.voz = "clientes";
        ok("sin autorizar, sin cariño", "Listo, Mamita, ya le dejé tu mensaje.".equals(b.conCarino("Listo, Mamita, ya le dejé tu mensaje.", m)));
        b.carino = "Te manda un abrazo.";
        ok("autorizado, a la familia al cerrar", "Listo, Mamita, ya le dejé tu mensaje. Te manda un abrazo.".equals(b.conCarino("Listo, Mamita, ya le dejé tu mensaje.", m)));
        ok("a un cliente nunca", "Listo, ya le pasé tu mensaje.".equals(b.conCarino("Listo, ya le pasé tu mensaje.", k)));

        // 6. Lo que se cuenta al volver: lo urgente primero, por dónde y qué le dijo, sin prometer
        Ausencia.Persona c1 = new Ausencia.Persona(); c1.nombre = "Carlos Ruiz"; c1.quiso = "Quiere saber el precio del reloj azul"; c1.deNexa = 2;
        Ausencia.Persona c2 = new Ausencia.Persona(); c2.nombre = "Nati"; c2.voz = "familia"; c2.quiso = "Se le quedaron las llaves adentro"; c2.urgente = true; c2.avisado = true; c2.deNexa = 1;
        Ausencia.Persona c3 = new Ausencia.Persona(); c3.nombre = "@laura"; c3.canal = "lurveta"; c3.quiso = "Quiere publicar su juego"; c3.lediji = "No le prometí nada.";
        List<Ausencia.Persona> l = Ausencia.ordenadas(java.util.Arrays.asList(c1, c2, c3));
        ok("lo urgente va primero", l.get(0) == c2);
        String r = Ausencia.resumenDicho(l, 7200_000L);
        ok("el resumen: " + r, r.startsWith("Mientras no estabas, hablé con 3 personas. Nati, por Business, era urgente: se le quedaron las llaves adentro. Le dije que ya te había avisado.")
            && r.contains("Carlos Ruiz, por Business: quiere saber el precio del reloj azul. Le dije que te dejaba el mensaje.") && r.contains("@laura, por Lurveta: quiere publicar su juego. No le prometí nada."));
        Ausencia.Persona pc = new Ausencia.Persona(); pc.nombre = "Proveedor Carnes"; pc.turnos.add(new String[] { "persona", "Le llevo el pedido el martes" }); pc.turnos.add(new String[] { "nexa", "Recibí tu mensaje y se lo paso." });
        pc.quiso = Ausencia.quiso(pc, "Le llevo el pedido el martes.");
        ok("sus palabras van como suyas: " + pc.quiso, pc.quiso.equals("Escribió: «Le llevo el pedido el martes»") && Ausencia.resumenDicho(java.util.Arrays.asList(pc), 1000).contains("Proveedor Carnes, por Business, escribió: «Le llevo el pedido el martes». Le dije que"));
        ok("un resumen no se pone entre comillas", Ausencia.quiso(pc, "avisa que lleva el pedido el martes").equals("Avisa que lleva el pedido el martes"));
        ok("nunca promete por él", !r.matches(".*\\b(?:te responde hoy|te llama|a las \\d).*"));
        ok("sin nadie", "Mientras no estabas no me escribió nadie.".equals(Ausencia.resumenDicho(new java.util.ArrayList<>(), 1000)));
        ok("sin saber quién escribió", "Alguien dice que es urgente".equals(Ausencia.tituloUrgente("Alguien")) && "Nati te escribió algo urgente".equals(Ausencia.tituloUrgente("Nati")));
        String ap = "Qué duro. Hiciste bien en decirlo. Le estoy avisando a Daniel ahora mismo. Si está en peligro, llama también al número de emergencias.", carino = new Ausencia().conCarino(ap, new Ausencia.Persona());
        ok("si el aviso no salió, no dice que está avisando", "Qué duro. Hiciste bien en decirlo. Si está en peligro, llama también al número de emergencias.".equals(Ausencia.sinAviso(ap))
            && "Siento mucho que estés pasando por esto. Gracias por decírmelo. Si estás en peligro, llama también al número de emergencias.".equals(Ausencia.sinAviso("Siento mucho que estés pasando por esto. Gracias por decírmelo. Le estoy avisando a Daniel P. ahora mismo. Si estás en peligro, llama también al número de emergencias.")));
        ok("al texto de ayuda no se le agrega nada", ap.equals(carino));
        ok("en voz alta, quién y nada más", "Ana te escribió y parece urgente. ¿Te lo leo?".equals(Ausencia.avisoUrgente("Ana")));
        for (String x : new String[] { "si", "si leelo", "dale", "leemelo", "que dice", "por favor si" }) ok("«" + x + "» lo quiere oír", Ausencia.quiereOirlo(x));
        for (String x : new String[] { "", "no", "despues", "si llamala", "dile que ya voy", "llamar", "yo le escribo" }) ok("«" + x + "» no pide leerlo", !Ausencia.quiereOirlo(x));
        ok("la frase de lo urgente", "Nati dice que es urgente: se le quedaron las llaves adentro y necesita que la llames.".equals(Ausencia.frasUrgente("Nati", "Se le quedaron las llaves adentro y necesita que la llames")));
        ok("«1 h 12 min»", "1 h 12 min".equals(Ausencia.corto(72 * 60_000L)));
        ok("«2 horas»", "2 horas".equals(Ausencia.tiempo(7200_000L)));

        // 7. Lo guardado sobrevive a que Android cierre Nexa, pero las conversaciones no se guardan
        Ausencia g1 = new Ausencia(); g1.encendida = true; g1.desde = dos; g1.hasta = dos + 3600_000L; g1.lurveta = false; g1.carino = "Te manda un abrazo.";
        Ausencia.Persona q = new Ausencia.Persona(); q.clave = "Carlos Ruiz"; q.nombre = "Carlos Ruiz"; q.deNexa = 3; q.quiso = "Quiere el reloj"; q.turnos.add(new String[] { "ellos", "texto privado" });
        g1.personas.put(q.clave, q); g1.enviados.add(dos + 5);
        String gu = g1.guardar();
        Ausencia g2 = Ausencia.leer(gu);
        ok("vuelve encendida, con su hora y sin Lurveta", g2.encendida && g2.hasta == dos + 3600_000L && !g2.lurveta && g2.business);
        ok("vuelve la persona con su tope", g2.personas.get("Carlos Ruiz") != null && g2.personas.get("Carlos Ruiz").deNexa == 3 && "Quiere el reloj".equals(g2.personas.get("Carlos Ruiz").quiso));
        ok("la conversación no se guardó", !gu.contains("texto privado") && g2.personas.get("Carlos Ruiz").turnos.isEmpty());
        ok("vuelve el cariño y el tope por hora", "Te manda un abrazo.".equals(g2.carino) && g2.enviados.size() == 1);
        // 0.7: Android cerró la app y lo que mandó Nexa vuelve en la notificación como si fuera del dueño
        Ausencia n1 = new Ausencia(); n1.encendida = true; Ausencia.Persona np = new Ausencia.Persona(); np.clave = np.nombre = "Nati"; np.deNexa = 1; np.enviada = 1_000_000L; np.enviadaLargo = 20; np.visto = 900_000L; n1.personas.put("Nati", np);
        Ausencia.Persona nv = Ausencia.leer(n1.guardar()).personas.get("Nati");
        ok("se guarda cuándo salió lo último de Nexa", nv.enviada == 1_000_000L && nv.enviadaLargo == 20);
        ok("al volver reconoce lo que mandó ella", Ausencia.fueDeNexa(nv, 1_002_000L, 20) && Ausencia.fueDeNexa(nv, 999_500L, 20));
        ok("ante la duda es del dueño: otra hora, otro largo, o nunca mandó nada", !Ausencia.fueDeNexa(nv, 1_009_000L, 20) && !Ausencia.fueDeNexa(nv, 998_000L, 20) && !Ausencia.fueDeNexa(nv, 1_002_000L, 21) && !Ausencia.fueDeNexa(new Ausencia.Persona(), 5, 0) && !Ausencia.fueDeNexa(null, 5, 0));
        nv.turnos.add(new String[] { "nexa", "Listo" }); ok("con la conversación a la mano se compara el texto, no la hora", !Ausencia.fueDeNexa(nv, 1_002_000L, 20));
        Ausencia vieja = Ausencia.leer("e\t1\t5\t9\t1\t0\t0\t\np\tAna\tAna\tbusiness\tclientes\t2\t0\t1\t0\t1\t77\tquiere algo\tLe dije\n");
        ok("lo guardado por la versión anterior se lee igual", vieja.encendida && vieja.personas.get("Ana").deNexa == 2 && vieja.personas.get("Ana").visto == 77 && vieja.personas.get("Ana").enviada == 0 && vieja.personas.get("Ana").lediji.equals("Le dije"));
        // 0.7: pedir ayuda. La regla es de Apoyo y las frases, las de su archivo: aquí se toma una de cada clase, sin copiarlas ni mostrarlas
        Map<String, String> una = new LinkedHashMap<>();
        for (String linea : java.nio.file.Files.readAllLines(java.nio.file.Paths.get("apps/nexa-android/pruebas/apoyo/apoyo-frases.txt"), java.nio.charset.StandardCharsets.UTF_8)) { int corte = linea.indexOf("\t"); if (corte >= 0 && !linea.startsWith("#")) una.putIfAbsent(linea.substring(0, corte), linea.substring(corte + 1)); }
        for (String e : una.keySet()) { int n = Ausencia.ayudaEn(java.util.Arrays.asList("hola", una.get(e))); ok("«" + e + "»: " + n, n == (e.isEmpty() ? Ausencia.NADA : e.startsWith("dudosa") ? Ausencia.DUDA : Ausencia.CLARA)); }
        ok("están todas las clases", una.size() >= 8);
        ok("con una dudosa y una clara manda la clara", Ausencia.ayudaEn(java.util.Arrays.asList(una.get("propia"), una.get("dudosa"))) == Ausencia.CLARA);
        ok("lo de todos los días no avisa", Ausencia.ayudaEn(java.util.Arrays.asList("hola", "cuánto vale el reloj", null)) == Ausencia.NADA && Ausencia.ayudaEn(new java.util.ArrayList<>()) == Ausencia.NADA);
        Ausencia y = new Ausencia(); y.encendida = true; y.hasta = 9_000_000L; Ausencia.Persona yp = new Ausencia.Persona(); yp.clave = yp.nombre = "Nati"; y.personas.put("Nati", yp);
        ok("chat normal: contesta", y.porQueNo(Ausencia.BUSINESS, false, "Nati", "hola", false, 5000) == null);
        yp.callada = true; ok("chat terminado: ahí solo se avisa", Ausencia.soloAviso(y.porQueNo(Ausencia.BUSINESS, false, "Nati", "hola", false, 5000)));
        yp.callada = false; yp.deNexa = 5; ok("tope por persona: solo se avisa", Ausencia.soloAviso(y.porQueNo(Ausencia.BUSINESS, false, "Nati", "hola", false, 5000)));
        yp.deNexa = 0; for (int i = 0; i < 30; i++) y.enviados.add(4000L); ok("tope por hora: solo se avisa", Ausencia.soloAviso(y.porQueNo(Ausencia.BUSINESS, false, "Nati", "hola", false, 5000)));
        ok("apagado, vencido, grupo, otra app, un código o un banco: nada, ni con ayuda", !Ausencia.soloAviso(y.porQueNo("com.whatsapp", false, "Nati", "hola", false, 5000)) && !Ausencia.soloAviso(y.porQueNo(Ausencia.BUSINESS, true, "Nati", "hola", false, 5000)) && !Ausencia.soloAviso(y.porQueNo(Ausencia.BUSINESS, false, "Nati", "hola", false, 9_000_001L))
            && !Ausencia.soloAviso(y.porQueNo(Ausencia.BUSINESS, false, "Bancolombia", "hola", false, 5000)) && !Ausencia.soloAviso(new Ausencia().porQueNo(Ausencia.BUSINESS, false, "Nati", "hola", false, 5000)) && !Ausencia.soloAviso(null));
        ok("una vez cada diez minutos por persona", Ausencia.tocaAyuda(0, 5) && !Ausencia.tocaAyuda(1000, 1000) && !Ausencia.tocaAyuda(1000, 600_999) && Ausencia.tocaAyuda(1000, 601_000));
        ok("si el reloj se movió hacia atrás no se queda mudo", Ausencia.tocaAyuda(5_000_000, 1000));
        yp.ayudaAvisada = 4321; yp.enviada = 77; yp.enviadaLargo = 3; yp.visto = 900; Ausencia.Persona yl = Ausencia.leer(y.guardar()).personas.get("Nati");
        ok("el límite se guarda, para que no se repita al reiniciar", yl.ayudaAvisada == 4321 && yl.enviada == 77 && yl.visto == 900 && yl.vistoAntes == -1);
        yp.vistoAntes = 100; ok("lo que llegó y no se alcanzó a atender se toma otra vez al volver", Ausencia.leer(y.guardar()).personas.get("Nati").visto == 100);
        yp.nuevos.add(una.get("propia")); yp.turnos.add(new String[] { "ellos", una.get("propia") }); yp.quiso = Ausencia.MIRA_EL_CHAT; ok("ni la frase ni su clase se guardan en el celular", !y.guardar().contains(una.get("propia")) && !y.guardar().contains("propia"));
        for (String t : new String[] { Ausencia.CALLA, Ausencia.SIN_RED, Ausencia.SIN_CUPO, Ausencia.FALLO }) ok("no dice que contesta cuando no contesta: " + t, t.contains("no le contesté") || t.contains("No le contesté")); ok("y cuando contesta, lo dice", Ausencia.CONTESTA.contains("contestando por ti") && !Ausencia.CONTESTA.contains("No le"));
        yp.urgente = true; yp.deNexa = 0; yp.avisado = true; ok("en el resumen no dice que le escribió", Ausencia.lediji(yp).equals("A eso no le contesté, pero te avisé.")); yp.avisado = false; ok("ni que avisó si no pudo", Ausencia.lediji(yp).equals("A eso no le contesté."));
        // La ronda con el celular dormido
        Ausencia z = new Ausencia(); ok("apagado no despierta al celular", z.proximaRonda(1000) == 0);
        z.encendida = true; z.hasta = 7_200_000L; ok("con Lurveta, cada diez minutos", z.proximaRonda(0) == 600_000L && z.proximaRonda(600_000L) == 1_200_000L);
        ok("la última es para cerrar al final", z.proximaRonda(7_000_000L) == 7_201_000L); z.lurveta = false; ok("solo Business: una sola, al final", z.proximaRonda(0) == 7_201_000L);
        ok("si el final pasó con el celular apagado, cierra enseguida", z.proximaRonda(8_000_000L) == 8_001_000L);
        z.lurveta = true; int veces = 0; for (long t = 0; (t = z.proximaRonda(t)) <= 3_600_000L; ) veces++; ok("seis despertadas por hora, ni una más", veces == 6);
        ok("otra alarma de Nexa enseguida: suenan juntas y no se atrasa", Ausencia.juntoA(1000, java.util.Arrays.asList(900L, 400_000L, 300_000L)) == 300_000L);
        ok("si está lejos, ya pasó o no hay, la ronda va a su hora", Ausencia.juntoA(1000, java.util.Arrays.asList(900L, 1000L, 541_000L)) == 1000 && Ausencia.juntoA(1000, new java.util.ArrayList<>()) == 1000);
        ok("algo roto no tumba nada", Ausencia.leer("basura\n\tmás").personas.isEmpty());

        System.out.println("AUSENCIA: " + bien + " bien, " + mal + " mal");
        if (mal > 0) System.exit(1);
    }
}
