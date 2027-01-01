package com.lurveta.nexa;

import java.util.regex.Pattern;

/**
 * 0.6.11: callar a Nexa o despedirla con lo que la gente dice de verdad («ya, gracias», «cállate», «silencio», «apágate»,
 * «chao nexa», «ya estuvo», «déjalo así», «muchas gracias por todo»), también mal oído, no con una frase exacta.
 * Sin Android, para probarlo aparte.
 *
 * La frase ENTERA tiene que ser de callar: «para mañana ponme una alarma», «dile que muchas gracias por todo», «ya voy para
 * allá» o «basta con diez minutos» no lo son. Nada de esto llega nunca al servidor ni a un botón de la pantalla, y
 * «apágate» es callar a Nexa, nunca apagar el celular ni otra cosa.
 *
 * Tres cosas distintas:
 *  - callar (fuerte): «cállate», «silencio», «apágate», «basta», «gracias», «chao», «olvídalo»… Cierra siempre.
 *  - suave: «ya», «listo», «ok», «no», «nada». Cierra solo si Nexa no espera una respuesta (con una pregunta abierta,
 *    «no» o «listo» son la respuesta y la decide quien preguntó).
 *  - cancelar: «para», «espera», «cancela», «olvídalo», «no lo mandes»… Detiene lo que está por hacerse (un envío con su
 *    cuenta atrás, un apagado con sus 3 segundos). Una despedida no cancela: «gracias» o «listo» no frenan un envío.
 */
final class Callar {
    private Callar() {}

    enum Fuerza { NADA, SUAVE, FUERTE }

    // Lo que se dice alrededor sin cambiar nada: su nombre (también mal oído), muletillas, «por favor»
    private static final String RELLENO = "(?:nexa|nexo|nexus|neza|next|alexa|oye|oiga|hey|ey|bueno|pues|ah|eh|mm+|ay|uy|hola|mira|ve|vea|amiga|mija|mi amor|"
        + "por favor|porfa|porfis|ahora|ahorita|un momento|un momentico|de verdad|en serio|ya mismo|mismo|y|que|si|todo bien|tranquila|"
        + "de una vez|una vez|un rato|por ahora|ya pues|ome|parce|hombre|mujer)";

    // «Ya no importa», «ya no hace falta»: desiste. «Ya no…» nunca es un sí, aunque «ya» suelto sí lo sea
    private static final String YA_NO = "ya no (?:importa|pasa nada|(?:me |nos )?hace falta|es necesario|(?:te|se) preocup\\w+|hay (?:problema|afan|necesidad)|vale la pena|tiene caso|tiene sentido|me interesa|se va a poder|sirve)(?: nada| mas)?|ya (?:para )?que(?: importa| mas da)?|(?:que|no) importa ya|no (?:pasa nada|hace falta|(?:te|se) preocup\\w+) ya|que mas da|ya ni modo";
    private static final Pattern P_YA_NO = Pattern.compile("\\b(?:ya|ahora) no\\b");
    /** ¿Trae un «ya no» en alguna parte? Ahí no hay un sí. */
    static boolean yaNo(String dicho) { String l = Parecido.llano(dicho); return P_YA_NO.matcher(l).find() || P_YA_QUE.matcher(l).matches(); }
    private static final Pattern P_YA_QUE = Pattern.compile("(?:.* )?(?:ya (?:para )?que(?: importa| mas da)?|(?:que|no) importa ya|no (?:pasa nada|hace falta|(?:te|se) preocup\\w+) ya|que mas da|ya ni modo)");

    // «Mándalo así no más»: ese «no más» es «y ya», no un no. Solo pegado a la orden de hacerlo; «no más» suelto sí frena
    private static final String MANDA = "(?:mand[ae]l[oae]s?|mand[ae]|envi[ae]l[oae]s?|envi[ae]|dale|hagale|hazle|hazl[oa]|hagal[oa]|llam[ae]l[oae]s?|llam[ae]|marc[ae]|marqu[ae]|marqu?[ae]l[oae]|public[ae]l[oa]|publiquel[oa]|public[ae]|de una)";
    private static final Pattern P_NO_MAS = Pattern.compile("\\b(" + MANDA + "(?: asi)?) (?:no mas|nomas)\\b"), P_ASI_NO_MAS = Pattern.compile("\\basi (?:no mas|nomas)(?= (?:y |pues |ya |por favor )*" + MANDA + "\\b)"),
        P_DEJALO_Y = Pattern.compile("\\b(?:(?:asi )?dej[ae]l[oa]s?(?: asi)?|deja asi|asi esta(?: bien)?|esta bien asi|(?:ya )?no importa(?: ya| nada)?|(?:ya )?no pasa nada|(?:me )?da (?:igual|lo mismo)|no l[eoa]s? (?:cambi|quit|pong|toqu|agregu|mov)\\w+ nada)(?: no mas| nomas)?(?: y| pues)? (?=(?:ya )?" + MANDA + "\\b)");
    /** Quita lo que suena a freno y no lo es: el «no más» de «mándalo no más» y el «déjalo así» de «déjalo así y mándalo». */
    static String sinNoMas(String l) {
        String x = P_ASI_NO_MAS.matcher(l).replaceAll("asi"); x = P_NO_MAS.matcher(x).replaceAll("$1");
        return P_DEJALO_Y.matcher(x).replaceAll("").trim();
    }

    // Callar o despedirse sin duda (con lo que el reconocedor suele escribir mal: «cayate», «pagate», «a pagate»)
    private static final String FUERTE = "(?:"
        + "callate|callese|callense|calla|cayate|callete|callate la boca|callada|silencio|silencio total|shh+|sh+|chito|"
        + "basta|ya basta|para ya|ya para|parale|parele|detente|detenete|frena|alto|"
        + "apagate|apaguese|apaga|pagate|a pagate|apagarte|desconectate|duermete|vete a dormir|a dormir|descansa|cierrate|cierra|vete|fuera|largate|"
        + "olvidalo|olvidate|olvida|dejalo|dejalo quieto|deja eso|dejame|dejame en paz|dejame tranquilo|cancela|cancelalo|cancela todo|"
        + "no quiero nada|no quiero nada mas|ya no quiero nada|no necesito nada|no necesito nada mas|ya no necesito nada|"
        + "ya no|ya no mas|ya no gracias|" + YA_NO + "|no mas|nada mas|eso es todo|eso era todo|es todo|seria todo|eso seria todo|eso nomas|"
        + "ya estuvo|ya estuvo bien|"
        + "gracias|muchas gracias|mil gracias|gracias por todo|muchas gracias por todo|te lo agradezco|bien gracias|todo bien gracias|"
        + "chao|chau|adios|hasta luego|hasta manana|nos vemos|hablamos|despues hablamos|luego hablamos|bye|bai|"
        + "ya terminamos|terminamos|termina|fin|ya acabamos|ya acabe|ya termine|"
        + "para de hablar|pare de hablar|deja de escuchar|deja de oir|deja de molestar|no escuches|no escuches mas|no me escuches|guarda silencio|haz silencio|has silencio|silenciate|no hables mas|no hables tanto|que te calles|quedate callada|quedate quieta|quedate en silencio|estate callada|ya no te necesito|no te necesito|puedes irte|ya puedes irte|"
        + "no me hables|deja de hablar|no hables|ya no hables|callate ya|ya callate|ya deja|no te pregunte|nadie te hablo|no te hable|no era contigo|no es contigo"
        + ")";

    // Solo cierra cuando no hay una pregunta abierta. «Así está bien» y «déjalo así» también: a «¿Lo dejo así?» son un sí, no un cállate
    private static final String SUAVE = "(?:ya|listo|ok|okay|okey|vale|perfecto|de acuerdo|entendido|no|nada|nop|nel|ninguno|ninguna|asi|ya esta|ya esta bien|esta bien asi|asi esta bien|asi esta|asi estamos|ya quedo|ya quedamos|dejalo asi|dejala asi|deja asi|dejalo ahi|esta bien)";

    // Detener lo que está por hacerse. Una despedida no está aquí a propósito
    private static final String CANCELA_YA = "para|pare|parale|detente|frena|alto|espera|esperate|espere|un momento|un segundo|"
        + "cancela|cancelalo|cancelala|cancelar|cancela eso|cancela todo|olvidalo|olvidate|dejalo|deja eso|no|no no|mejor no|ya no|"
        + "no lo mandes|no lo envies|no lo envies todavia|no la mandes|no mandes nada|no envies nada|no le digas nada|no lo hagas|no lo apagues|no apagues nada|"
        + "cancele|cancelelo|cancelela|no lo mande|no lo envie|no la mande|no mande nada|no envie nada|callate|cayate|silencio|basta|ya basta";
    // De usted y de vos, y «no» con su verbo: «no lo mande», «no la llame», «cancele», «no le escribás»
    private static final String NO_USTED = "cancele|cancel[ae]l[oae]s?|cancelen|cancel[ae] (?:la|el|ese|esa|eso|ese envio|la llamada|el mensaje)(?: \\w+)?|anula|anule|anul[ae]l[oa]|para eso|pare eso|parel[oae]|paral[oa]|detenga|detengase|detengal[oa]|detenl[oa]|detenel[oa]|frene|fren[ae]l[oa]|"
        + "esperese|esperame|espereme|espera un momento|espere un momento|espera tantico|aguanta|aguante|aguantate|aguantese|momento|momentico|tantico|olvidel[oa]|olvidese|dejel[oa]|dejel[oa] asi|dejel[oa] quiet[oa]|quiet[oa]|todavia no|aun no|mejor despues|mejor luego|mejor manana|despues|luego|me equivoque|ese no|esa no|asi no|"
        + "no,? (?:l[oae]s? |me l[oa] |te |se l[oa] )?(?:mand|envi|llam|marqu|hag|public|borr|elimin|escrib|respond|contest|compart|apag|quit|sub|abr|dig|muev|pas)\\w{0,5}(?: (?:nada|eso|esa|ese|todavia|aun|ya|a nadie|(?:el|ese|ningun) mensaje|(?:la|esa) llamada|nada a nadie))?";
    private static final String CANCELA = "(?:" + CANCELA_YA + "|"
        + YA_NO + "|"
        // 0.7.0: un «no» dicho de otras formas («claro que no», «no, así está bien», «déjalo así»)
        + "claro que no|por supuesto que no|obvio no|obvio que no|no gracias|para nada|de ninguna manera|ni se te ocurra|nada de eso|no hace falta|"
        + NO_USTED + "|asi esta bien|asi esta|asi dejalo|dejalo asi|dejalo como esta|dejalo como estaba|no toques nada|no lo toques|no apagues|no lo hagas todavia)";

    private static final Pattern P_FUERTE = Pattern.compile("(?:(?:" + RELLENO + "|" + SUAVE + "|" + FUERTE + ") )*" + FUERTE + "(?: (?:" + RELLENO + "|" + SUAVE + "|" + FUERTE + "))*");
    private static final Pattern P_SUAVE = Pattern.compile("(?:(?:" + RELLENO + "|" + SUAVE + ") )*" + SUAVE + "(?: (?:" + RELLENO + "|" + SUAVE + "))*");
    // Mientras dicta un mensaje, «no gracias» o «así está bien» son el mensaje: ahí solo frena un «cancela» o un «no lo mandes»
    private static final Pattern P_DICTADO = Pattern.compile("(?:(?:" + RELLENO + "|" + CANCELA_YA + ") )*(?:" + CANCELA_YA + ")(?: (?:" + RELLENO + "|" + CANCELA_YA + "))*");
    private static final Pattern P_CANCELA = Pattern.compile("(?:(?:" + RELLENO + "|" + CANCELA + ") )*" + CANCELA + "(?: (?:" + RELLENO + "|" + CANCELA + "))*");

    /** Qué tanto es una frase de callar o despedirse. Una frase vacía, o que pide algo más, es NADA. */
    static Fuerza de(String dicho) {
        String l = Parecido.llano(dicho).replaceAll("\\b(?:dejal[oa]|deja) asi\\b", "asi");
        if (l.isEmpty()) return Fuerza.NADA;
        if (P_FUERTE.matcher(l).matches()) return Fuerza.FUERTE;
        if (P_SUAVE.matcher(l).matches()) return Fuerza.SUAVE;
        return Fuerza.NADA;
    }

    /** ¿Cierra? `hayPregunta`: Nexa está esperando la respuesta a una pregunta suya; ahí solo cuenta lo fuerte. */
    static boolean cierra(String dicho, boolean hayPregunta) {
        Fuerza f = de(dicho);
        return f == Fuerza.FUERTE || (f == Fuerza.SUAVE && !hayPregunta);
    }

    private static final Pattern P_RESPUESTA = Pattern.compile("(?:nexa |bueno |ah |pues )*(?:(?:si|sip|sisas|claro|claro que si|dale|dale pues|hazlo|hazla|hagale|adelante|de una|por supuesto|correcto|exacto|asi es|confirmo|confirmado|eso|esa|ese|esta bien|asi esta bien|esta bien asi|dejalo asi)(?: |$)){1,3}(?:[a-z]{2,10}l[oa]s?)?(?: (?:por favor|porfa|ya|de una|nexa))*");
    /** Solo una respuesta («sí», «dale», «sí, pásala»), sin decir a qué. Sin nada preguntado no es una orden. */
    static boolean soloResponde(String dicho) { return P_RESPUESTA.matcher(Parecido.llano(dicho)).matches(); }

    /** ¿Frena lo que está por hacerse (un envío con su cuenta atrás, un apagado con sus 3 segundos)? Una despedida no. */
    static boolean cancela(String dicho) {
        String l = Parecido.llano(dicho);
        return !l.isEmpty() && P_CANCELA.matcher(l).matches();
    }

    // En la cuenta atrás de un envío no hace falta entender la frase entera: con una de estas palabras basta para no mandarlo
    private static final Pattern P_PARA = Pattern.compile("\\b(?:no|nop|nel|nada|nunca|tampoco|esper\\w*|aguant\\w*|cancel\\w*|anul\\w*|para|pare|par[ae]l[oae]s?|detente|detengan?|detengase|detengal[oa]|detenl[oa]|detenel[oa]|deten|fren[ae]\\w*|alto|quiet[oa]|dejal[oae]s?|dejel[oae]s?|deja|deje|dejame|olvid\\w*|cambi\\w*|corrij\\w*|corrig\\w*|borr\\w*|quit[ae]\\w*|cuelg\\w*|colg\\w*|cort[ae]\\w*|equivo\\w*|error|mentira\\w*|todavia|aun|despues|luego|momento|momentico|tantico|segundo|callate|callese|calla|cayate|silencio|basta|apagate|apaguese|stop)\\b");
    private static final Pattern ASI_SOLO = Pattern.compile("(?:" + RELLENO + " )*asi (?:no mas|nomas)(?: " + RELLENO + ")*");      // suelto no se sabe si es «mándalo así» o «déjalo así»: se pregunta
    /** ¿Hay que parar lo que está en su cuenta atrás (enviar, llamar, publicar, apagar)? Con la menor duda, sí: lo que no salió se puede mandar después; lo que salió, no. */
    static boolean para(String dicho) {
        String l = sinNoMas(Parecido.llano(dicho)); if (l.isEmpty() || afirma(l) || ASI_SOLO.matcher(l).matches()) return false;
        return yaNo(l) || cancela(l) || frena(l) || P_PARA.matcher(l).find();
    }
    /** Lo mismo cuando Nexa acaba de decir `aviso`: si lo oído es un pedazo de eso («no me esperes», del propio mensaje), es su voz y no frena. */
    static boolean para(String dicho, String aviso) { return para(dicho) && !esSuVoz(dicho, aviso); }

    // «Sí, no hay problema», «dale, no importa», «cómo no»: traen un «no» y son un sí
    private static final String INOFENSIVO = "(?:(?:me )?da (?:igual|lo mismo)|no hay (?:ningun )?(?:problema|lio|rollo|bronca|inconveniente|drama|de que preocuparse)|no hay (?:ningun )?afan|no importa|no pasa nada|no (?:te|se) preocup\\w+|no le veo problema|no tengo problema|no tiene problema|no me molesta|sin problemas?|sin lio|sin miedo|como no|por que no|como que no|no faltaba mas|no es nada malo|no esta mal)";
    private static final String AFIRMA = "(?:si|sip|sisas|claro|claro que si|por supuesto|obvio|dale|vale|listo|ok|okay|okey|bueno|bien|perfecto|correcto|exacto|eso|eso es|asi es|asi|de una|de acuerdo|adelante|hagale|hazle|hazlo|hagalo|ya|ya mismo|mandalo|mandala|mandele|mandelo|mandela|envialo|enviala|envielo|enviela|manda|envia|enviar|enviar ya|llamala|llamalo|llamela|llamelo|llama|llame|marca|marque|esta bien|todo bien|tranquila|gracias|senora|senor)";
    private static final Pattern P_INOFENSIVO = Pattern.compile("\\b" + INOFENSIVO + "\\b"), P_AFIRMA = Pattern.compile("(?:(?:" + RELLENO + "|" + AFIRMA + ") )*" + AFIRMA + "(?: (?:" + RELLENO + "|" + AFIRMA + "))*"),
        P_COMO_NO = Pattern.compile("(?:" + RELLENO + " )*(?:como no|por que no|no hay (?:ningun )?(?:problema|lio|rollo|inconveniente)|sin problemas?|no faltaba mas|no (?:l[oa] )?(?:canceles|pares|detengas|frenes)(?: nada)?)(?: " + RELLENO + ")*");

    /** «No importa» a secas: puede ser «no importa, mándalo» o «déjalo, no importa». Ni sale ni se olvida: se pregunta. */
    static boolean soloCortesia(String dicho) { return Parecido.llano(dicho).matches("(?:" + RELLENO + " )*(?:no importa|no pasa nada|(?:me )?da (?:igual|lo mismo)|tranquil[oa]|no (?:te|se) preocup\\w+)(?: " + RELLENO + ")*"); }
    /** ¿Es un sí, aunque traiga un «no» de cortesía? Un solo freno de verdad («sí, no, espera») y ya no lo es. */
    static boolean afirma(String dicho) {
        String l = sinNoMas(Parecido.llano(dicho)); if (l.isEmpty() || yaNo(l) || ASI_SOLO.matcher(l).matches()) return false;
        if (P_COMO_NO.matcher(l).matches()) return true;
        String sin = P_INOFENSIVO.matcher(l).replaceAll(" ").replaceAll("\\s+", " ").trim();
        return !sin.isEmpty() && P_AFIRMA.matcher(sin).matches();
    }

    private static final Pattern P_ESPERA = Pattern.compile("(?:(?:no|ay|uy|nexa|por favor|porfa|ya|mejor) )*(?:esper\\w*|aguant\\w*|un (?:momento|momentico|segundo|segundito)|momento|momentico|tantico|para|pare|detente|detengase)(?: (?:un|una|momento|momentico|segundo|segundito|tantico|poquito|ahi|ya|por favor|porfa|nexa|todavia|no))*");
    private static final Pattern P_SOLO_CALLA = Pattern.compile("\\b(?:callate|callese|callense|calla|cayate|callete|callada|silencio|silenciate|shh*|chito|basta|apagate|apaguese|pagate|desconectate|duermete|descansa|cierrate|vete|fuera|largate|no (?:me )?hables|no escuches|deja de (?:hablar|escuchar|oir|molestar)|par[ae] de hablar)\\b");
    /** ¿Le pide que se calle, y no solo que no haga algo? «Cállate» calla; «espera» o «cancela» frenan lo que iba a hacer. */
    static boolean soloCalla(String dicho) { return P_SOLO_CALLA.matcher(Parecido.llano(dicho)).find(); }

    // 0.7.2: el arrepentimiento que llega cuando el mensaje ya salió
    private static final Pattern P_NO_LO_MANDES = Pattern.compile("\\b(?:no|nunca) (?:(?:me|se|le|les|lo|la|los|las|vayas?|a) )*(?:mand|envi|escrib|dig|decir|respond|contest|compart)\\w*(?<a> (?:nada )?(?:a|al) .+)?|\\b(?:cancel|anul|par|deten)\\w*(?: a)? (?:el|ese|este|la|esa) (?:mensaje|envio|respuesta|correo|archivo|foto)(?<b> (?:de|a|al|para) .+)?"),
        P_RECIEN = Pattern.compile("(?:(?:nexa|no|ay|uy|oye|espera|espere|ya|mejor|dios|perdon) )*(?:cancel(?:a|e|al[oa]|el[oa]|ar)|espera|espere|esperate|no l[oa] (?:haga|hagas)|mejor no|me equivoque|era para otr[oa](?: persona)?|a (?:el|ella) no|a es[ea] no)(?: (?:nexa|no|por favor|porfa|ya|eso|espera|mejor))*");
    /**
     * ¿Le pide no mandar algo que salió hace `segundos` para `quien`? Decirle «Listo, no lo hago» sería mentirle. «Cancela» o «espera» a secas solo cuentan recién enviado:
     * más tarde pueden ser de otra cosa. Si nombra a otra persona, no es de este mensaje.
     */
    static boolean llegaTarde(String dicho, String quien, long segundos) {
        String l = Parecido.llano(dicho);
        if (l.isEmpty() || segundos < 0 || segundos > 120 || l.split(" ").length > 12) return false;
        if (segundos <= 20 && P_RECIEN.matcher(l).matches()) return true;
        java.util.regex.Matcher m = P_NO_LO_MANDES.matcher(l);
        if (!m.find()) return false;
        String a = m.group("a") != null ? m.group("a") : m.group("b"); if (a == null) return true;
        a = a.replaceFirst("^ (?:nada )?(?:al|a|de|para) (?:(?:mi|la|el) )?", "").trim();
        String q = Parecido.llano(quien).replaceFirst("^@", "");
        for (String x : a.split(" ")) if (x.length() > 2 && q.contains(x)) return true;
        return a.matches("(?:el|ella|nadie|todavia|aun|ahora|esa persona|ese|esa)(?: .*)?");
    }

    /** «Espera» o «un momento» solos: contestando una pregunta de sí o no, es que todavía no. */
    static boolean espera(String dicho) { return P_ESPERA.matcher(Parecido.llano(dicho)).matches(); }

    /** Un sí que trae un «no» de cortesía. «No canceles» no entra: a «¿lo cancelo?» sería que no. */
    static boolean siCortes(String dicho) { return P_INOFENSIVO.matcher(Parecido.llano(dicho)).find() && afirma(dicho); }

    /** ¿Lo oído (dos palabras o más) es un pedazo de lo que Nexa estaba diciendo? */
    static boolean esSuVoz(String oido, String aviso) {
        String a = Parecido.llano(oido).replaceFirst("^que (?=[a-z]+ )", ""), b = " " + Parecido.llano(aviso) + " ";
        return a.indexOf(' ') > 0 && b.contains(" " + a + " ");
    }

    // Colgar una llamada que acaba de marcar: solo una orden clara de colgar. «No», «espere» o «déjelo» pueden ser para quien ya contestó
    private static final Pattern P_CUELGA = Pattern.compile("(?:" + RELLENO + " )*(?:(?:cuelg[aou]\\w*|colg\\w+)(?: (?:ya|la|el|esa|ese|llamada|telefono))*|(?:cort|cancel|termin|fren|par|anul|deten)\\w* (?:la|esa|esta) llamada|cort(?:a|e|al[ao]|el[ao])|cancel(?:a|e|al[ao]|el[ao])(?: ya)?|(?:no|ya no|mejor no)(?: (?:l[aeo]s?|me l[ao]))? (?:llam|marqu)\\w*(?: (?:a|todavia|aun|ahora|mas|nada).*)?)(?: " + RELLENO + ")*");
    /** ¿Dice que se trata de la llamada? «Cancela» o «no la llames» a secas no. */
    static boolean nombraLlamada(String dicho) { return Parecido.llano(dicho).matches(".*\\b(?:cuelg|colg|cort|llamada).*"); }
    static boolean cuelga(String dicho) { return P_CUELGA.matcher(Parecido.llano(dicho)).matches(); }

    static boolean cancelaDictado(String dicho) { String l = Parecido.llano(dicho); return !l.isEmpty() && P_DICTADO.matcher(l).matches(); }

    /** ¿Para lo que Nexa está haciendo en ese momento? «Cállate», «cancela», «para» y «apágate», sí; «gracias» o «chao», no. */
    static boolean frena(String dicho) {
        return cancela(dicho) || de(dicho) == Fuerza.FUERTE && Parecido.llano(dicho).matches(".*\\b(?:callate|callese|calla|cayate|silencio|basta|apagate|apaguese|pagate|desconectate|duermete|cierrate|vete|para|parale|detente|frena|alto|olvidalo|olvidate|dejalo|deja eso|dejame|cancel[ao]|cancelalo|no quiero nada|ya no|no mas)\\b.*");
    }

    /** «para» o «pausa» solos con música sonando: es pausar la música, no callar a Nexa (que no está hablando). */
    static boolean esPausa(String dicho) {
        return Parecido.llano(dicho).matches("(?:(?:nexa|oye|ya|por favor|porfa) )*(?:para|pare|pausa|pausala|pausalo|pausa eso|detente|detenla|detenlo)(?: (?:por favor|porfa|ya|nexa))*");
    }

    /** ¿Es una despedida con agradecimiento? Para elegir el tono de vuelta. */
    static boolean agradece(String dicho) {
        String l = Parecido.llano(dicho);
        return l.contains("gracias") || l.contains("agradezco");
    }
}
