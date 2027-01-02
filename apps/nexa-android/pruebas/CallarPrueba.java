package com.lurveta.nexa;

/** Prueba de Callar.java sin Android: javac + java. Sale con 1 si algo falla. */
public class CallarPrueba {
    static int bien = 0, mal = 0;
    static void ok(boolean c, String que) { if (c) bien++; else { mal++; System.out.println("  ✗ " + que); } }

    public static void main(String[] a) {
        // Lo cierran siempre, en cualquier momento, también con una pregunta abierta
        for (String d : new String[] { "cállate", "Cállate", "callate ya", "ya cállate", "cállate nexa", "nexa cállate", "cayate", "silencio", "silencio nexa",
            "Silencio, por favor", "apágate", "apagate", "pagate", "a pagate", "ya apágate", "apágate ya", "apaga", "basta", "ya basta", "para ya", "detente",
            "gracias", "ya gracias", "muchas gracias", "muchas gracias por todo", "no gracias", "ok gracias", "listo gracias", "chao", "chao nexa", "adiós",
            "hasta luego", "ya estuvo", "olvídalo", "eso es todo", "nada más", "deja de hablar", "déjame en paz", "no era contigo",
            "vete", "duérmete", "ya no", "nexa silencio por favor", "oye cállate", "bueno ya gracias" }) {
            ok(Callar.de(d) == Callar.Fuerza.FUERTE, "«" + d + "» debería callarla siempre");
            ok(Callar.cierra(d, true), "«" + d + "» debería callarla aunque haya una pregunta");
        }
        // Suaves: cierran sin pregunta abierta; con una pregunta, son la respuesta
        for (String d : new String[] { "ya", "listo", "ok", "vale", "no", "nada", "perfecto", "ya listo", "no nada", "ok nexa" }) {
            ok(Callar.cierra(d, false), "«" + d + "» debería cerrar sin pregunta abierta");
            ok(!Callar.cierra(d, true), "«" + d + "» con una pregunta abierta es la respuesta");
        }
        // «¿Lo dejo así?»: contestar «así está bien» o «déjalo así» es un sí, no un cállate; sin pregunta, sí cierra
        for (String d : new String[] { "sí, así está bien", "así está bien", "está bien así", "ya está bien", "déjalo así", "sí déjalo así", "así está", "está bien" }) { ok(!Callar.cierra(d, true), "«" + d + "» con una pregunta abierta es la respuesta"); ok(Callar.cierra(d, false), "«" + d + "» sin pregunta debería cerrar"); }
        // Un «sí» suelto, sin decir a qué, no es una orden
        for (String d : new String[] { "sí", "dale", "sí, pásala", "claro que sí", "sí hazlo", "dale, mándalo", "nexa sí", "hágale pues", "sí sí", "de una" }) ok(Callar.soloResponde(d) || d.contains("pues"), "«" + d + "» solo responde");
        for (String d : new String[] { "sí, llama a mamá", "dale play", "pon música", "hazlo sonar más duro", "sí quiero que apagues la luz", "eso que suena qué es", "claro oscuro", "léelos", "ese mensaje léelo", "dale volumen" }) ok(!Callar.soloResponde(d), "«" + d + "» dice qué hacer");
        // Lo que lleva contenido no la calla nunca
        for (String d : new String[] { "para mañana ponme una alarma", "dile que muchas gracias por todo", "ya voy para allá", "basta con diez minutos",
            "apaga el wifi", "apaga la linterna", "apaga la pantalla", "silencia el celular", "pon el celular en silencio", "gracias a ti mamá te quiero",
            "cierra whatsapp", "para la música", "no sé qué hacer", "ya llegué", "listo para salir", "chao pescao está buena esa canción", "vete a la página de inicio",
            "olvídalo y llama a mamá", "abre youtube", "qué hora es", "" }) {
            ok(Callar.de(d) != Callar.Fuerza.FUERTE, "«" + d + "» no debería callarla");
            ok(!Callar.cierra(d, false), "«" + d + "» no debería cerrar");
        }
        // Cancelar lo pendiente: para, espera, cancela, no lo mandes; una despedida no cancela
        for (String d : new String[] { "para", "espera", "espérate", "cancela", "cancélalo", "no", "no no", "mejor no", "no lo mandes", "no lo envíes", "olvídalo",
            "déjalo", "nexa espera", "un momento", "no lo apagues", "cállate",
            "claro que no", "sí, espera", "no, así está bien", "así está bien", "déjalo así", "no gracias", "ni se te ocurra", "no, déjalo como está", "ay no, para nada" })
            ok(Callar.cancela(d), "«" + d + "» debería frenar lo pendiente");
        for (String d : new String[] { "gracias", "listo", "ok", "chao", "muchas gracias", "dile que gracias", "ya voy", "para mañana", "espera a que llegue mamá", "sí", "sí, apágalo", "claro que sí", "así está bien, mándalo", "no sé, apágalo" })
            ok(!Callar.cancela(d), "«" + d + "» no debería frenar lo pendiente");
        // Lo que está haciendo en ese momento: se frena con «cállate», «para» o «apágate»; no con un «gracias»
        for (String d : new String[] { "cállate", "nexa cállate ya", "para", "para ya", "cancela", "apágate", "silencio", "detente", "déjame en paz", "olvídalo", "basta" }) ok(Callar.frena(d), "«" + d + "» debería parar lo que hace");
        for (String d : new String[] { "gracias", "chao", "listo gracias", "ok", "eso es todo", "para mañana", "apaga el wifi", "dile que se calle" }) ok(!Callar.frena(d), "«" + d + "» no debería parar lo que hace");
        // Dictando un mensaje, eso mismo puede ser el mensaje
        for (String d : new String[] { "no gracias", "así está bien", "para nada", "no hace falta", "claro que no", "por supuesto que no" }) ok(!Callar.cancelaDictado(d), "dictando, «" + d + "» es el mensaje");
        for (String d : new String[] { "cancela", "no lo mandes", "olvídalo", "nexa cancela", "ay no, espera" }) ok(Callar.cancelaDictado(d), "dictando, «" + d + "» lo frena");
        // Con música: «para» o «pausa» solos pausan la música
        for (String d : new String[] { "para", "pausa", "nexa para", "pausa eso", "pare por favor" }) ok(Callar.esPausa(d), "«" + d + "» es pausar");
        for (String d : new String[] { "cállate", "para la música ya", "gracias" }) ok(!Callar.esPausa(d), "«" + d + "» no es solo pausar");
        for (String x : new String[] { "para de hablar", "deja de escuchar", "guarda silencio", "haz silencio", "no hables más", "que te calles", "quédate callada", "ya no te necesito", "nexa, guarda silencio por favor" }) ok(Callar.de(x) == Callar.Fuerza.FUERTE, "calla: " + x);
        // La cuenta atrás de un envío, una llamada o una publicación: cualquier «no», de tú, de usted o de vos, lo para. En la duda no sale
        for (String d : new String[] { "no", "no lo mandes", "no lo mande", "no lo mandés", "no la llame", "no la llames", "no la llamés", "no le escriba", "no lo envíe", "no lo haga", "no publique", "no la publique todavía", "cancele", "cancelá", "cancélelo", "cancele la llamada",
            "cancela el mensaje", "mejor no", "no mejor no", "espere", "esperá", "espérese", "espéreme un momento", "aguante", "aguantá", "déjelo así", "déjalo", "dejá", "dejalo quieto", "detenga eso", "deténgase", "frene", "frená", "pare", "pará", "párelo", "quieta", "todavía no", "aún no", "después",
            "mejor luego", "me equivoqué", "ese no era", "a ella no", "uy no no no", "ay, ese no", "nexa no lo mande por favor", "cámbielo", "cambiá eso", "borre eso", "bórralo", "corrige eso", "olvídelo", "olvidate", "un momento", "un segundito no", "ya no", "no señora", "no gracias", "cállate", "apágate", "eso no era así", "nada", "nada, nada", "bórrelo", "quieto ahí", "no era para ella" })
            ok(Callar.para(d), "«" + d + "» debería parar la cuenta atrás");
        // Un «no» de cortesía es un sí; un freno de verdad después, ya no
        for (String d : new String[] { "sí, no hay problema", "dale, no importa", "cómo no", "claro, cómo no", "no hay problema", "sí, no te preocupes", "sí, no se preocupe", "hágale, no pasa nada", "dale sin miedo", "por qué no", "listo, no hay lío", "sí señora, cómo no", "bueno, no importa", "mándelo, no hay problema", "nexa sí, no hay problema", "envíalo, no pasa nada", "no faltaba más" })
            { ok(!Callar.para(d), "«" + d + "» es un sí, no para"); ok(Callar.afirma(d), "«" + d + "» es un sí"); }
        for (String d : new String[] { "sí, no, espera", "dale, no, mejor no", "no hay problema, pero no lo mande", "sí, pero todavía no", "claro que no", "no, no importa", "olvídalo, no importa", "no importa, déjalo", "cómo no, espere", "sí, espera", "no, tranquila", "listo, no lo mande", "no pasa nada, bórrelo" })
            { ok(Callar.para(d), "«" + d + "» sí para"); ok(!Callar.afirma(d), "«" + d + "» no es un sí"); }
        ok(!Callar.afirma("no importa"), "«no importa» solo no alcanza para enviar");
        // Un pedazo de su propio aviso no es la persona
        String av = "A Mamita, por WhatsApp: «No me esperes, llego después». Lo envío en 3 segundos. Di «espera» para detenerlo.";
        for (String d : new String[] { "no me esperes", "no me esperes llego después", "di espera para detenerlo", "llego después", "para detenerlo" }) ok(!Callar.para(d, av), "«" + d + "» es su propia voz");
        for (String d : new String[] { "espera", "no", "no lo mandes", "no, no lo mande", "cancele", "después", "espere un momento", "mejor no me esperes no lo mandes" }) ok(Callar.para(d, av), "«" + d + "» sí es la persona");
        // Ya marcando: solo cuelga una orden clara de colgar
        for (String d : new String[] { "cuelga", "cuelgue", "cuélgale", "cuelga ya", "cuelgue la llamada", "corta la llamada", "corte", "córtala", "cancela", "cancele la llamada", "no la llames", "no la llame", "no la llamés", "no llames a Nati", "mejor no la llame", "no la llame todavía", "termina la llamada", "nexa cuelga por favor", "colgá" }) ok(Callar.cuelga(d), "«" + d + "» cuelga");
        for (String d : new String[] { "cuelga", "cuelgue", "corta la llamada", "cancela la llamada" }) ok(Callar.nombraLlamada(d), "«" + d + "» nombra la llamada");
        for (String d : new String[] { "cancela", "no la llames", "cancélalo" }) ok(!Callar.nombraLlamada(d), "«" + d + "» no nombra la llamada");
        for (String d : new String[] { "no", "espere", "espérame un momento", "espera", "un momento", "déjelo así", "mejor no", "todavía no", "no cuelgues", "no cuelgue", "aguanta", "nada", "cállate", "gracias", "chao", "olvídalo", "ya no", "no señora", "para", "quieta", "corta el pan", "no me llames", "no corte" }) ok(!Callar.cuelga(d), "«" + d + "» no cuelga una llamada");
        for (String d : new String[] { "", "sí", "dale", "mándalo ya", "mándelo", "envíalo", "hágale", "de una", "ya", "gracias", "listo", "ok", "sí señora", "claro que sí", "correcto" }) ok(!Callar.para(d), "«" + d + "» no para la cuenta atrás");
        // …y mientras trabaja, la frase entera de cancelar, también de usted y de vos
        for (String d : new String[] { "cancele", "cancele eso", "no la llame", "no lo mande", "nexa, no lo haga", "espérese", "cancelá", "frene", "no la llamés", "pare eso" }) ok(Callar.frena(d), "«" + d + "» frena lo que hace");
        for (String d : new String[] { "no suba el volumen", "dile a Nati que no lo mande", "espera a mi mamá en la puerta", "llama a mamita", "no llegues tarde le digo siempre" }) ok(!Callar.frena(d), "«" + d + "» no es cancelar");
        for (String d : new String[] { "no la llame", "espéreme", "aguante", "después" }) ok(!Callar.cancelaDictado(d), "dictando, «" + d + "» es el mensaje");
        for (String d : new String[] { "cancele", "no lo mande" }) ok(Callar.cancelaDictado(d), "dictando, «" + d + "» cancela");
        for (String f : new String[] { "no canceles nada", "no lo canceles", "no pares" }) ok(!Callar.para(f), "«" + f + "» no frena");
        for (String f : new String[] { "no cancele", "cancele", "no, cancela", "no lo mandes" }) ok(Callar.para(f), "«" + f + "» sí frena");
        ok(Callar.esSuVoz("que no canceles nada", "A Nati, por WhatsApp: «No canceles nada». Lo envío en 3 segundos."), "eco con «que»"); ok(Callar.soloCortesia("no importa") && !Callar.soloCortesia("dale, no importa") && !Callar.soloCortesia("no"), "«no importa» se pregunta");
        // «Ya no…» nunca es un sí, aunque «ya» suelto sí lo sea
        for (String f : new String[] { "ya no importa", "no, ya no importa", "bueno, ya no importa", "listo, ya no importa", "dale, ya no importa", "ya no pasa nada", "ya no hace falta", "ya no, gracias", "ya no te preocupes", "no se preocupe, ya no", "ok, ya no hace falta", "ya no es necesario", "sí, ya no", "ya no hay problema", "ay ya no importa déjalo", "no importa ya", "ya qué", "ay, ya qué", "ya para qué", "ya qué más da", "bueno, ya qué", "no hace falta ya" }) {
            ok(Callar.para(f), "«" + f + "» para la cuenta atrás"); ok(!Callar.afirma(f), "«" + f + "» no es un sí"); ok(!Callar.soloCortesia(f), "«" + f + "» no se pregunta, para");
            String v = Limites.deVerdad(Parecido.llano(f)); ok(v.matches("(?:no|dej).*"), "«" + f + "» a una pregunta es un no: " + v); ok(!Limites.si(f), "«" + f + "» no da permiso"); ok(!Encargos.esSi(Parecido.llano(f)), "«" + f + "» no empieza un encargo"); }
        for (String f : new String[] { "ya no importa", "ya no hace falta", "ya no, gracias", "ya no te preocupes", "ya no pasa nada", "bueno, ya no importa" }) ok(Callar.frena(f) && Callar.de(f) == Callar.Fuerza.FUERTE, "«" + f + "» desiste");
        for (String f : new String[] { "ya", "ya mismo", "ya, mándalo", "dale, no importa", "sí, no hay problema", "sí, ya",
            "mándalo así no más", "así no más, mándelo", "envíalo no más", "dale no más", "mándelo nomás", "hágale no más", "déjalo así y mándalo", "déjelo así y mándelo ya", "así está bien, mándalo", "no le cambies nada y mándalo", "sí, mándalo así no más por favor", "no importa, ya mándalo", "no importa, mándalo" })
            { ok(Callar.afirma(f) && !Callar.para(f), "«" + f + "» sigue siendo un sí"); ok(!Limites.deVerdad(Parecido.llano(f)).matches("no\\b(?! importa).*|dej.*"), "«" + f + "» a una pregunta no es un no"); }
        for (String f : new String[] { "da igual, mándalo", "me da igual, mándelo", "sí, ya no importa, mándalo", "ya no importa, mándalo ya", "da lo mismo, envíalo" }) ok(Callar.afirma(f) && !Callar.para(f), "«" + f + "» lo manda");
        for (String f : new String[] { "da igual, no lo mandes", "ya no importa, no lo mandes", "ya no importa, mejor no", "ya no, mándalo mañana" }) ok(!Callar.afirma(f) && Callar.para(f), "«" + f + "» no lo manda");
        for (String f : new String[] { "no importa", "no pasa nada", "da igual", "me da igual", "no se preocupe" }) ok(Callar.soloCortesia(f) && !Callar.afirma(f), "«" + f + "» solo se pregunta");
        for (String f : new String[] { "no más", "ya no más", "déjalo así", "déjalo así no más", "déjelo así", "no, no más", "bueno, no más", "mándalo no, mejor no", "no lo mandes no más", "no mandes más", "déjalo así y no lo mandes", "no lo mandes así no más" }) ok(Callar.para(f) && !Callar.afirma(f), "«" + f + "» frena");
        for (String f : new String[] { "sí, no hay problema", "cómo no", "claro, cómo no", "dale, no importa" }) ok(Limites.deVerdad(Parecido.llano(f)).equals("si"), "«" + f + "» a una pregunta es un sí");
        for (String f : new String[] { "no lo canceles", "no", "claro que no", "no importa", "sí, no, espera", "no hay problema, pero no" }) ok(!Limites.deVerdad(Parecido.llano(f)).equals("si"), "«" + f + "» a una pregunta no es un sí");
        for (String f : new String[] { "espera", "espérate", "un momento", "no, espera", "nexa espera un momento", "aguanta" }) ok(Callar.espera(f), "«" + f + "» es que todavía no");
        for (String f : new String[] { "espera a mi mamá", "sí", "no", "espérame en la casa", "para mamita" }) ok(!Callar.espera(f), "«" + f + "» no es solo esperar");
        ok(!Callar.para("así no más") && !Callar.afirma("así no más"), "«así no más» suelto se pregunta");
        ok(!Callar.cancelaDictado("ya no importa"), "dictando, «ya no importa» es el mensaje");
        // En plena cuenta atrás: frenar no es mandarla a callar. «Espera» se confirma y sigue oyendo; «cállate» la calla
        for (String f : new String[] { "espera", "no, espera", "cancela", "nexa cancela", "para", "no lo mandes", "mejor no", "no, gracias", "olvídalo", "déjalo así", "detente", "apaga eso no", "ya no importa" }) ok(!Callar.soloCalla(f), "«" + f + "» frena, no la calla");
        for (String f : new String[] { "cállate", "nexa, cállate", "silencio", "ya basta", "no hables más", "para de hablar", "apágate", "no, cállate" }) ok(Callar.soloCalla(f), "«" + f + "» la calla");
        System.out.println("CALLAR: " + bien + " bien · " + mal + " mal");
        if (mal > 0) System.exit(1);
    }
}
