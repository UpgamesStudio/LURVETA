package com.lurveta.nexa;

import java.util.ArrayList;
import java.util.List;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Dos órdenes con un solo verbo: «suba el volumen y el brillo», «dile a Nati que ya voy y a mamita que me espere». Antes se hacía una y la
 * otra se perdía, o iba dentro del mensaje de la primera. Cada mitad se arma entera y la entienden las reglas de siempre; si alguna no se
 * entiende, no se parte nada. También el despertador, que es una alarma y no una canción.
 * Java puro, sin Android: pruebas/NegacionPrueba.java.
 */
final class Varias {
    private Varias() {}

    // ── La ambulancia, la policía, los bomberos ──
    // Quien los pide no siempre empieza por «llame»: «no puedo respirar, llame a la ambulancia», «rápido, una ambulancia». Basta con que la frase los
    // pida, con lo que sea antes o después. Ofrecer la línea no marca nada (pregunta antes), así que ante la duda se ofrece. No se ofrece si lo que se pide es
    // que no («no llame a la policía»), si se retira («mejor no»), si es para otra hora, si se le dicta a alguien o si solo se cuenta o se pregunta.
    private static final String AB = "(?<![a-zñ0-9])", CB = "(?![a-zñ0-9])", SERVICIO = "(?:h?a[mn]bulan[cs]ias?|poli[cs]ias?|bo[mn]beros?|patrulla|paramedicos?)" + CB,
        NUMERO = "(?:(?:(?:linea|numero) de )?(?:la )?emergencias?|(?:linea|numero) de (?:la |los )?" + SERVICIO + "|123|911|112|1[ .-]2[ .-]3|uno[ ,-]+dos[ ,-]+tres|ciento veinti ?tres|nueve (?:uno uno|once)|novecientos once)" + CB + "(?! ?[0-9])",
        EN_MEDIO = "(?:(?:a|al|ala|alos|alas|la|el|los|las|un|una|unos|otra|con|de|por favor|porfa|ya|mismo|ya mismo|rapido|urgente|urgentemente|pronto|de una|de inmediato|inmediatamente|ahora|ahora mismo|ahi|aqui|pues|usted|ayuda)[ ,]+)*",
        PRO = "(?:me|nos|le|les|la|los|las|lo)?", MARCAR = "(?:(?:ll|y)am(?:a|e|en|ad|emos)|marc(?:a|ad)|marqu(?:e|en|emos)|timbr(?:a|e)|telefone(?:a|e))" + PRO,
        PEDIR = "(?:(?:necesit(?:o|a|an|amos)|urgen?|ocup(?:o|amos)|requier(?:o|e|en)|requerimos|quiero|queremos|hace falta|solicit(?:o|a|e|en|amos)|venga|vengan)|(?:pid(?:a|e|an)|pedi|mand(?:a|e|en)|envi(?:a|e|en)|traiga|traigan|trae|consiga|consigan|consigue|busque|busquen|avis(?:a|e|en)|alert(?:a|e|en)|contact(?:a|e|en)|comuni(?:ca|que|quen)|pasa|pase)" + PRO + "|(?:pon|ponga|pone|pongan)(?:me|nos)(?= (?:a|al|con|en) )(?: en (?:contacto|linea|comunicacion))?)",
        PEDIRLO = "(?:hablar(?= (?:con|a) )|comunicar|llamar|marcar|pedir|solicitar|conseguir|buscar|traer|mandar|enviar|avisar|contactar|alertar)" + PRO,
        PUEDE = "(?:pued(?:e|es|en|o)|podemos|podr(?:ia|ias|ian)|quier(?:o|e|es)|queremos|quisiera|gustaria|necesit(?:o|a|as|amos)|hay que|toca|teng(?:o|a) que|tien(?:e|es) que|tenemos que|deb(?:o|e|es|emos)|favor(?: de)?|ayud(?:a|e|en)(?:me|nos)? a|hago para|hacemos para|alcanzo a|como|urgente|rapido|ya)";
    private static final Pattern PIDE = Pattern.compile(AB + "(?:(?<v>" + MARCAR + ") " + EN_MEDIO + "(?:" + SERVICIO + "|" + NUMERO + ")|(?<w>" + PEDIR + ") " + EN_MEDIO + "(?!123|911|112)" + SERVICIO
            + "|(?:(?<=" + AB + PUEDE + " (?:(?:me|nos|le|les|usted|tu) )?)|(?<=^|, |nexa |oye |favor ))(?<i>" + PEDIRLO + ") " + EN_MEDIO + "(?:" + SERVICIO + "|" + NUMERO + ")"
            // «No respira, llame a un médico»: solo con un peligro; sin él, puede ser un contacto
            + "|(?<q>(?:" + MARCAR + "|" + PEDIR + ") " + "(?:(?:a|ya|rapido|urgente|por favor|de una)[ ,]+)*una? (?:medic[oa]|doctor(?:a)?|enfermer[oa]))" + CB
            // «Llame a mi hermano y a la policía», «mande mi ubicación a los bomberos»
            + "|(?<y>" + MARCAR + ") (?:(?!que |y |digale |dile )[a-zñ]+ ){1,5}(?:y|e|o) (?:a )?(?:la |los |una )" + SERVICIO + "|(?<u>(?:mand|envi)(?:a|e|en)" + PRO + ") (?:(?!que |diga )[a-zñ]+ ){1,5}a (?:la |los )" + SERVICIO
            // «Rápido, una ambulancia», «la policía, por favor»
            + "|(?<=^|, )(?<n>" + EN_MEDIO + "(?:(?:nexa|oye|ay|dios mio|auxilio|socorro)[ ,]+)*" + EN_MEDIO + SERVICIO + "(?: nacional)?)(?=$|,|(?: (?:por favor|porfa|ya|rapido|urgente|pronto|aqui|de una|ahora|auxilio|ayuda|nexa))+(?:$|,)))"),
        AMBULANCIA_YA = Pattern.compile(AB + "(?<n>una h?a[mn]bulan[cs]ia)(?:[ ,]+(?:por favor|porfa|ya|rapido|urgente|pronto|aqui|de una|ahora|nexa))*$"),
        PELIGRO = Pattern.compile(AB + "(?:no (?:puedo |puede |me deja )?respir(?:a|o|ar|an)|no (?:reacciona|despierta|se despierta|responde|se mueve|para de sangrar|paro de sangrar)|(?:se )?(?:esta )?(?:ahog|asfixi|desmay|desangr|convulsion)[a-z]*|inconsciente|infart[a-z]*|sangr(?:a|e|ando)|se (?:me |nos )?(?:cayo|corto|quemo|muere|esta muriendo)|me (?:cai|muero|corte|queme|estoy muriendo|duele el pecho)|accidente|atropell[a-z]*|dispar[a-z]*|apunal[a-z]*|herid[oa]s?|robando|me roban|nos roban|ladron(?:es)?|atrac[a-z]*|incendi[a-z]*|se (?:esta )?quema(?:ndo)?|fuego|auxilio|socorro|ayuda|ayudeme|ayudame|rapido|urgente|en el (?:piso|suelo)|amenaza[a-z]*|golpeando|pegando|matar|matando)" + CB);
    private static final Pattern NIEGA = Pattern.compile("(?:^|.*[ ,])(?:(?<!(?<![a-zñ])(?:ay|uy|ah|mio) )no|ni|nunca|jamas|tampoco|sin|evit(?:a|e|ar)|en vez de|en lugar de|dej(?:a|e|en) de) (?:(?:me|te|se|le|les|lo|la|los|las|nos|ya|mas|todavia|aun|por ahora) )*(?:(?:quiero|quieras?|quisiera|hace falta|es necesario|hay que|hay necesidad de|tien(?:e|es) que|vay(?:a|as|an) a|vay(?:a|as|an) y|(?:se )?(?:te|le) ocurra|deb(?:a|as|e|es)|necesit(?:o|a|amos)|dej(?:e|es) de|dej(?:e|es)|permit(?:a|as)|voy a|vamos a|dije|pedi|digo|estoy pidiendo) (?:que )?(?:(?:me|le|la|lo|se|nos) )*)?$"),
        SE_CUENTA = Pattern.compile(AB + "(?:ayer|anoche|antier|anteayer|antenoche|(?:la|el) (?:semana|noche|vez|mes|ano|dia|lunes|martes|miercoles|jueves|viernes|sabado|domingo) pasad[oa]|hace (?:un|una|unos|unas|dos|tres|cuatro|cinco|mucho|poco|rato|[0-9]+)|la otra vez|una vez|esa vez|ese dia|aquella vez)" + CB),
        SI_PASA = Pattern.compile("(?:^|.*[ ,])(?:si (?!puede|quiere|es (?:tan|usted)|me hace|me puede|no es mucho)|cuando |cada vez que |siempre que |apenas |en caso de |por si |el dia que ).*"),
        ES_PREGUNTA = Pattern.compile("^(?:(?:nexa|oye|y|una pregunta)[ ,]+)*(?:cuanto|cuanta|cuantos|cuantas|por que|para que|que (?:pasa|pasaria|significa|quiere decir|es)|quien|quienes|desde cuando|que tan|como se (?:dice|escribe))" + CB + ".*"),
        ES_TITULO = Pattern.compile(AB + "(?:cancion|tema|video|pelicula|serie|documental|poema|cuento|historia|chiste|dibuj[a-z]*|imagen|juego|ejemplo|carta|redact[a-z]*|escrib[ae](?:me)?|traduc[a-z]*|traduzca|como se dice|busca(?:me)?|busque(?:me)?|googlea|recuerd[a-z]*|recordar(?:me)?|recordatorio|acuerd[a-z]*|anot[a-z]*|apunt[a-z]*|agend[a-z]*|programa|programe|nota|alarma|rutina)" + CB),
        PARA_LUEGO = Pattern.compile("^ (?:(?:pasado )?manana(?= *(?:$|,| (?:a|en|por|temprano|bien|mismo|al|antes|despues|que|si|cuando)(?![a-zñ])))|(?:el|los|este) (?:lunes|martes|miercoles|jueves|viernes|sabado|domingo|fin de semana)|(?:a|para) las? (?:[0-9]|una|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez|once|doce)|cuando (?!pueda)|si (?!no |puede|es (?:posible|tan))|cada|todos los|en (?:una?|dos|tres|media|[0-9]+) (?:horas?|minutos?|dias?)|dentro de|despues|mas tarde|(?:por|en) la (?:tarde|noche)|esta (?:tarde|noche)|de juguete|de lego|en (?:youtube|google|tiktok|internet|wikipedia|spotify))" + CB),
        ES_LUEGO = Pattern.compile("(?:^|.*[ ,])(?:(?:pasado )?(?<!la )manana|(?:el|los) (?:lunes|martes|miercoles|jueves|viernes|sabado|domingo)s?|a las? (?:[0-9]{1,2}(?::[0-9]{2})?|una|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez|once|doce)(?: (?:de|en|por) la (?:manana|tarde|noche))?|(?:en|dentro de) (?:una?|dos|tres|media|[0-9]+) (?:horas?|minutos?|dias?)|todos los dias),? $"),
        FRENO = Pattern.compile(AB + "(?:mejor (?:ya )?no|no (?:me |nos )?(?:la|lo|los|las|le|les) (?:llam|marqu)[a-z]*|no (?:llam|marqu)(?:e|es|en)(?: (?:a |al )?(?:la |los |una |el )?" + SERVICIO + "| nada| todavia| mas| ya|$|,)|cancel(?:a|e|en|ar)(?:l[oa])?(?: eso)?|olvid(?:a|e|al[oa]|el[oa]|ate|ese)|falsa alarma|(?<!no es )(?<!no son )mentiras?|(?<!no es )(?<!no es una )(?<!no es ninguna )broma|perdon,? (?:a|al|no|era|es)|(?<!le |te |les |que )digo(?! que))" + CB);
    /** Los pasos si la frase pide la ambulancia, la policía, los bomberos o la línea de emergencias; si no, null. */
    static String linea(String texto) {
        String t = java.text.Normalizer.normalize(texto, java.text.Normalizer.Form.NFC).replaceAll("[¿?¡!«»\"“”]", " ").replaceAll("\\s*[,;:.]+(?=\\s|$)\\s*", ", ").replaceAll("\\s+", " ").replaceAll("^[ ,]+|[ ,]+$", ""), l = Ordenes.llano(t);
        if (l.length() != t.length() || l.length() > 600 || !Pattern.compile("bulan|poli[cs]ia|ciento veinti|novecientos|1.2.3|uno.{1,3}dos|medico|doctor|bo[mn]bero|patrulla|paramedic|emergencia|123|911|112|1 2 3|uno dos tres|nueve (?:uno|once)").matcher(l).find()) return null;
        if (Ordenes.pideAyuda(l)) return null;      // «ayuda, llame a la policía» ya llama a sus contactos de emergencia, y eso va primero
        boolean peligro = PELIGRO.matcher(l).find(); Matcher m = PIDE.matcher(l); int de = 0;
        while (m.find(de)) { if ((peligro || m.group("q") == null) && vale(t, l, m.start(), m.end(), m.group("n") != null, peligro)) return LINEA; de = Math.max(m.start() + 1, m.group("n") != null ? m.end() : m.start() + 1); if (de > l.length()) break; }
        m = AMBULANCIA_YA.matcher(l); return peligro && m.find() && vale(t, l, m.start(), m.end(), true, true) ? LINEA : null;
    }
    private static final String LINEA = "[" + Ordenes.paso("emergencia", "modo", "linea") + "]";
    private static boolean vale(String t, String l, int a, int z, boolean sola, boolean peligro) {
        String antes = l.substring(0, a), sigue = l.substring(z), frase = antes.substring(antes.lastIndexOf(',') + 1), pide = t.substring(a, z);
        boolean susto = antes.matches("(?:.*[ ,])?no[ ,]+no[ ,]+(?:no[ ,]+)+") || peligro && antes.matches("(?:.*[ ,])?no[ ,]+no[ ,]+"), si = antes.matches("(?:.*[ ,])?si,? ") && (l.startsWith("llame", a) || t.substring(0, a).matches("(?is).*s[íÍ],? "));
        if (!susto && NIEGA.matcher(antes).matches() || FRENO.matcher(sigue).find()) return false;
        // «Me llama la policía»: ella llama. «Llamé a la policía» ya pasó, salvo que haya un peligro ahora: el micrófono también escribe «llamé» por «llame»
        if (antes.matches("(?:.*[ ,])?(?:me|nos|te|lo|la|le) ") && l.substring(a).matches("(?:llama|marca|timbra|manda|envia|avisa|pasa|busca) (?:la|el|los) .*")) return false;
        if (!peligro && Pattern.compile("^\\p{L}+é(?!\\p{L})").matcher(pide).find()) return false;
        if (!peligro && (PARA_LUEGO.matcher(sigue).find() || ES_LUEGO.matcher(antes).matches() || SE_CUENTA.matcher(frase).find() || ES_PREGUNTA.matcher(antes + "x").matches())) return false;
        if (!peligro && !si && SI_PASA.matcher(antes).matches() && !Pattern.compile("\\p{L}[éó](?!\\p{L})").matcher(t.substring(0, a)).find()) return false;
        // Lo que se le dicta a otro, se busca, se anota o es un título. Con un peligro, «…y llame a la ambulancia» se ofrece igual
        boolean aparte = peligro && antes.matches(".*(?:,| y) ?(?:(?:por favor|porfa|rapido|ya|nexa),? )*");
        if (!aparte && ES_TITULO.matcher(antes).find()) return false;
        Matcher d = A_OTRO.matcher(antes); return aparte || !d.find() || !Pattern.compile("(?:^| )(?:que|diciendo(?:le)?|si)(?: |$)|,").matcher(antes.substring(d.end())).find();
    }
    // ── Un peligro de ahora, sin decir a quién llamar ── «No puedo respirar», «se está quemando la casa», «me están robando». Se ofrece la línea y se
    // pregunta. Cada renglón es una clase de cosa que pasa (el aire, el desmayo, el fuego, el ataque…) y no una frase; lo figurado se conoce por lo
    // que lo acompaña: «ahogando en deudas», «robando con ese precio», «de la risa».
    private static final String PERSONA = "(?:(?:(?:mi|un|una|el|la|los|las|mis|unos|unas|este|esta|ese|esa|otro|otra|nuestr[oa]) )(?:(?:pobre|vecin[oa] de) )?(?:mama|mamita|mami|madre|papa|papito|papi|padre|padrastro|madrastra|hij[oa]s?|hijit[oa]s?|bebes?|bebit[oa]|nin[oa]s?|nen[oa]|abuel[oa]s?|abuelit[oa]|niet[oa]s?|herman[oa]s?|ti[oa]s?|prim[oa]s?|sobrin[oa]s?|espos[oa]|marido|mujer(?:es)?|novi[oa]|parej[a]|suegr[oa]|cunad[oa]|amig[oa]s?|companer[oa]s?|vecin[oa]s?|senora?(?:es|s)?|hombres?|tipos?|tip[ao]|man|manes|muchach[oa]s?|joven|jovenes|personas?|chic[oa]s?|viej[oa]|viejit[oa]|ancian[oa]|paciente|pasajer[oa]|yerno|nuera|compadre|comadre|motociclista|motero|ciclista|conductor|peaton|policia|gente)(?: (?:mayor|menor|embarazada|de (?:al lado|arriba|abajo|(?:mi|la|el|un) [a-zñ]+)))?|alguien|(?:mucha )?gente)",
        MALO = "(?:un|una|unos|unas|el|la|los|las|dos|tres|varios|otro) (?:hombres?|tip[oa]s?|man|manes|senor|sujetos?|ladron(?:es)?|ratas?|ratero?s?|delincuentes?|desconocid[oa]s?|encapuchad[oa]s?|extran[oa]s?|muchachos?)",
        TECHO = "(?:(?:toda |todo )?(?:la|el|mi|nuestra|una|un|los|las|esta|este|otra) )?(?:casas?|cocina|apartamento|apto|edificio|cuarto|habitacion|pieza|sala|techo|carro|moto|bus|buseta|camion|local|negocio|oficina|bodega|finca|colegio|escuela|fabrica|cama|colchon|cortinas?|estufa|monte|cerro|bosque|barrio|tienda|taller|hotel|iglesia|garaje|patio|cable|enchufe|contador|tejado|vecindario|rancho)" + CB,
        EN_CASA = "(?:a|en|por|de|al|del) ?(?:(?:la|mi|nuestra|el|esta|un|una) )?(?:casa|apartamento|apto|cuarto|habitacion|negocio|local|tienda|finca|oficina|patio|garaje|ventana|puerta|techo|edificio)" + CB,
        ARMA = "(?:arma|pistola|revolver|cuchillo|machete|navaja|escopeta|punal)s?", ACABA = "(?=$|,| (?:y|ni|que|por favor|porfa|rapido|nada|ayuda|aqui|ahi|ahora|ya|afuera|en la (?:calle|casa|esquina|cuadra)|en el (?:barrio|edificio)))",
        MIO = "(?:el|la|mi|un|una|los|las|mis) (?:celular|cel|telefono|moto|carro|bolso|morral|maleta|cartera|billetera|bicicleta|cicla|plata|cadena|reloj|casa|llaves|papeles|documentos)" + CB,
        GOLPE = "(?:rob|atrac|asalt|sigui|persigui|amenaz|secuestr|apunt|dispar|viol|ahorc|golpe|peg|apunal|atac|agred|maltrat)(?:ando|endo|iendo)", GRAVE = "(?:infarto|derrame|paro|convulsion(?:es)?|ataque (?:al corazon|cardiaco|epileptico)|trombosis|preinfarto)";
    private static final Pattern YA_PASA = Pattern.compile("(?<=^|[ ,])(?<q>" + String.join("|",
            // El aire
            "(?:(?:casi |ya )?no (?:puedo|puede|podemos|pueden|logro|logra|me deja|lo deja|la deja)|(?:me|le) cuesta(?: mucho)?) (?:casi |ni |bien )?respirar?" + CB, "se (?:me|le) (?:fue|va|acaba|corta|corto|acabo) (?:el aire(?! (?:acondicionado|del? ))|la respiracion)",
            "(?:casi |ya )?no (?:esta |estoy )?(?:respirando|respira[n]?|respiro)" + CB, "(?:me|se|nos|le) (?:esta )?falta(?:ndo)? (?:mucho )?el aire(?! acondicionado| del? )", "no (?:me|le) (?:entra|llega|pasa) (?:el )?aire",
            "dejo de respirar" + CB, PERSONA + " (?:esta|se puso|se esta poniendo|quedo) (?:tod[oa] |muy |como )?(?:morad|azul|palid|fri|helad|ties)(?:it)?(?:[oa])?" + CB, "no (?:tiene|le (?:siento|encuentro)) (?:el )?pulso", "(?:bota|botando|echa|echando|sale|saliendo|saliendole|tiene) espuma (?:por|de|en) la boca", "(?:vomit|escup|orin|tos)(?:o|a|e|ando|iendo) (?:mucha )?sangre", "se (?:me|le) (?:esta )?hinch(?:o|a|ando) la (?:garganta|lengua|cara|boca)", "se (?:me|le) (?:durmio|paralizo|torcio) (?:medio|la mitad|un lado|la cara|la boca)", "(?:tiene|hizo|es|con) (?:una )?sobredosis", "(?:siento|creo) que me (?:muero|voy a morir)" + ACABA, "se me (?:esta )?(?:cierra|cerro|cerrando) la garganta", "labios (?:morad|azul)[a-z]*", "(?:me estoy|se esta) quedando sin (?:aire|respiracion|oxigeno)", PERSONA + " no abre los ojos(?! de)", "(?:tengo|tiene|teniendo|dio) una reaccion alergica",
            "(?:me|se) (?:ator[oe]|(?:esta|estoy) atorando) con (?:un |una |la |el |algo)?(?:hueso|comida|espina|pan|carne|pedazo|dulce|uva|juguete|moneda|pollo|pescado)?", PERSONA + " (?:esta atorad[oa]|se atoro)" + ACABA,
            "me esta (?:ahogando|asfixiando)" + ACABA, "(?:me estoy|nos estamos|se (?:me |le |nos )?esta[n]?) (?:ahog|infart|asfixi|atragant|desangr|electrocut|intoxic|envenen)ando", "(?:me|se|nos) (?:(?:estoy|esta|estan|estamos) )muriendo", "(?:estoy|esta|estan|estamos) (?:ahogando|asfixiando|atragantando|desangrando|muriendo)(?:me|se|nos)",
            "(?:me|se) (?:(?:ahoga|asfixia)" + ACABA + "|(?:ahog|asfixi)o|atragant(?:o|e|a)|desangr(?:o|a)|intoxi(?:co|que)|envenen(?:o|e)|electrocut(?:o|e))" + CB,
            // El desmayo, el corazón
            "(?:se (?:me |nos )?(?:acaba de )?(?:desmayo|desmayaron|desplomo(?! (?:el|la|los|en) (?:dolar|precio|peso|mercado|bolsa|economia|tabla|las encuestas|la tabla))|desmayar|desplomar)|me (?:desmaye|voy a desmayar)|esta (?:inconsciente|desmayad[oa])|convulsion(?:o|a|ando)|(?:acaba de )desmayarse)" + CB,
            PERSONA + " (?:esta|quedo|aparecio) (?:tirad[oa](?! en (?:la|el) (?:cama|sofa|hamaca|playa|sala|arena|mueble))|sin (?:respirar|pulso|signos)|en el (?:piso|suelo)(?! de))", "encontre a " + PERSONA + " (?:tirad[oa]|en el (?:piso|suelo)|sin)",
            "(?:" + PERSONA + " |(?<=[,y] ))no (?:se )?(?:despierta|reacciona|mueve)(?:" + ACABA + "|(?= (?:cuando|si) (?:le|lo|la) | por mas | (?:con|a) nada))",
            "(?:me|le|se) (?:(?:esta|estoy) )?(?:dando|dio) (?:un |una )?" + GRAVE, "(?:tengo|tiene|tuvo|teniendo) un[a]? " + GRAVE, "esta infartad[oa]", "tengo una hemorragia", "(?:tiene|tengo) la (?:cara|boca) (?:torcida|dormida)", "no (?:puedo|puede) mover (?:un lado|medio|la mitad)", "se (?:me |nos )?(?:quiere|va a|quieren|piensa) (?:matar|suicidar|tirar (?:de|del|por) [a-zñ ]{2,20}|quitar la vida)" + ACABA, "le estan dando convulsiones", "me (?:esta doliendo|duele|dolio)(?: mucho| muy fuerte| demasiado| horrible| durisimo)? el (?:pecho|corazon)" + CB, "(?:tengo|siento|tiene|siente) (?:un |mucho |una )?(?:dolor|presion|punzada)(?: [a-z]+){0,3} (?:en|de) (?:el )?pecho",
            // «Mi abuelo no responde». «Mi mamá no me contesta» suele ser el teléfono: hace falta otra señal
            "(?:abuel|bebe|nin|pap|mam|madre|padre|hij|espos|marido|senor|suegr|ti[oa]|viej)[a-z]* (?:ya )?no (?:responde|contesta)" + ACABA, "no (?:me |nos |le )?(?:responde|contesta|habla)[ ,].{0,30}(?:esta (?:muy |tod[oa] )?(?:fri|helad|morad|palid|tirad|dormid|inconsciente|en el (?:piso|suelo)|raro|rara)|no (?:respira|se mueve|abre los ojos|reacciona|despierta)|tiene los ojos)",
            PERSONA + " (?:esta|se puso|se esta poniendo) (?:muy |mas )?(?:grave|agonizando)", "(?:hij|nin|beb|abuel|mama|papa|niet)[a-z]* no aparece" + ACABA,
            // La caída, lo que no se mueve
            "(?:se|me) (?:acaba de caer|cayo|cai) (?:de|del|por|desde) (?:(?:un|una|el|la|las|los) )?(?:(?:primer|segundo|tercer|cuarto|quinto|sexto|[0-9]+) piso|balcon|techo|ventana|terraza|arbol|escaleras?|andamio|puente|barranco|moto|caballo)", "(?:me|se) (?:cayo|cai) (?:a|al|en) (?:(?:la|el|un|una) )?(?:piscina|rio|pozo|hueco|quebrada|mar|canal|alcantarilla|barranco)" + CB,
            "(?:me|se) (?:parti|partio|quebre|quebro|fracture|fracturo|rompi|rompio|abri|abrio) (?:la|el|una|un) (?:pierna|brazo|cabeza|cadera|pie|mano|columna|cuello|craneo)", "(?:me|le|nos|lo) cayo (?:encima )?(?:el|la|un|una) (?!mundo|noche|aguacero|agua|trabajo|vida|vejez|chisme|policia)[a-zñ]+ encima", "(?:me|le|nos) cayo encima (?:el|la|un|una) (?!mundo|noche|aguacero|agua|trabajo)",
            "(?:me|se|nos) (?:me )?(?:cai|cayo|caimos|golpee|golpeo|resbale|resbalo|pegue|pego)" + CB + ".{0,60}(?:no (?:(?:me|se|nos) )?(?:puedo|puede|podemos) (?:levantar|parar|mover|poner de pie|caminar)|no (?:se )?(?:despierta|reacciona|mueve|respira)|sangr|inconsciente|la cabeza)",
            "no (?:me |se )?(?:puedo|puede) (?:mover(?:me|se)?|levantar(?:me|se)|parar(?:me|se)|(?<=(?:me|se) (?:puedo|puede) )(?:levantar|parar))(?=$|,| (?:y|el cuerpo|las piernas|los brazos|la pierna|el brazo|ayuda|del (?:piso|suelo|bano)))", "no (?:me )?siento (?:las piernas|los brazos|la mitad|medio cuerpo|la cara|el brazo|la pierna|el cuerpo)",
            // El fuego, el humo, el gas, la casa
            "se (?:me |nos )?(?:esta )?quemando algo (?:en|por|dentro)" + CB, TECHO + " (?:de|del) (?:al lado|enfrente|arriba|abajo|(?:la |el |mi |los )?[a-zñ]+) se esta (?:quemando|incendiando)", "se (?:me |nos |le )?(?:(?:esta|estan) )?(?:quema(?:ndo)?|quemo|incendi(?:a|ando|o)|(?:prendio|prendiendo) en (?:fuego|llamas|candela)) " + TECHO, "se (?:me |nos |le )?(?:esta prendiendo|prendio) (?:(?:la|el|mi|una|un|las) )(?:cortinas?|casa|cama|colchon|techo|cables?|rancho|monte|bosque|cerro|cocina)" + ACABA, "(?:esta|estan) (?:quemandose|incendiandose|en llamas|prendid[oa] en (?:fuego|llamas|candela)) " + TECHO,
            TECHO + " (?:se (?:nos |me )?(?:(?:esta|estan) )?(?:quema(?:ndo)?|incendi(?:a|ando|o)|prendio en (?:fuego|llamas|candela))|(?:esta|estan) (?:quemandose|incendiandose|en llamas|ardiendo|prendid[oa] en (?:fuego|llamas|candela)|(?:llen[oa]|llenandose) de humo))",
            "(?:hay|empezo|comenzo|veo|se (?:formo|desato)) (?:(?:mucho )?humo y )?(?:(?:un|mucho|una|mucha) )?(?:incendio|llamas|llamaradas|fuego(?! en (?:(?:tus?|sus?|mi) (?:ojos|mirada|corazon|alma|piel)|el corazon))|conato|candela(?= en " + TECHO + "))", "(?:hay|sale|esta saliendo|veo) (?:mucho |un )?humo (?:en|de|por|del) ?" + TECHO, "(?:fuego|candela|incendio) se (?:esta )?(?:pasando|paso|extend[a-z]+|acercando) (?:a|hacia|hasta) ", "se prendio (?:fuego|candela)", "hay (?:mucho |demasiado )?humo(?:" + ACABA + "| .{0,20}no (?:puedo|podemos|pueden|se puede) (?:salir|respirar|ver))", "(?:encerrad|atrapad)[oa]s? .{0,30}(?:humo|fuego|incendio|candela|llamas)", "no (?:puedo|podemos|pueden) salir .{0,30}(?:humo|fuego|incendio|candela|llamas|inund[a-z]*)", "(?:cable|enchufe|contador|poste|toma|transformador|nevera|estufa) .{0,25}(?:chispas|echando humo|botando humo)", "cayo un (?:rayo|arbol|poste|cable|muro) (?:en|sobre|encima)", "hay una bomba(?! de )", "hay un terremoto", "(?:cilindro|pipeta|estufa|transformador|caldera) (?:se )?exploto", "(?:(?<=^)|(?<=^nexa )|(?<=^nexa, )|(?<=^ayuda )|(?<=^ayuda, ))(?:ladron(?:es)?|incendio|fuego|humo|disparos|balacera|tiroteo|accidente|choque) en (?:" + TECHO + "|(?:la|el|mi|una) (?:calle|autopista|via|avenida|carretera|esquina|cuadra|barrio))",
            "(?:dejaron|deje|dejo|quedo) (?:la llave )?abiert[oa] (?:el|del) gas", "(?:huele|olor)(?: mucho| muchisimo| muy fuerte| horrible| durisimo| fuerte| bastante| como)? a (?:gas" + CB + "|quemado(?=$|,? (?:en|aqui|afuera|y|que miedo)" + CB + "))", "(?:hay|siento|tenemos)(?: mucho| una| un)? (?:olor|fuga|escape) (?:a|de) gas" + CB, "(?:se )?exploto (?:el|la|un|una) (?:cilindro|pipeta|estufa|gas|caldera|olla|casa|transformador|tanque|horno|fabrica|(?<=una )bomba)", "(?:hay|hubo|escuche) (?:una |unas )?explosion(?:es)?" + ACABA,
            "se (?:nos |me )?(?:esta )?(?:derrumb(?:o|ando|a)|vino abajo|esta cayendo) (?:la|el|una|un|mi) (?:casa|edificio|techo|pared|muro|puente|montana|colegio)", "(?:nos|se) (?:nos |me )?(?:(?:esta|estamos|estan) )?inund(?:ando|o|aron|amos)(?=$|,| y| (?:la|mi|toda la|el|todo el) (?:casa|apartamento|barrio|cuarto|cocina|calle|finca|edificio|sotano|garaje))",
            "(?:" + PERSONA + " se |me )(?:esta |estoy )?quem(?:o|e|ando) (?:con (?:agua|aceite|gasolina|candela|acido)|(?:toda |todo |medio )?(?:la cara|el cuerpo|(?:el|un) brazo|(?:la|una) pierna|el pecho|la espalda|las manos|los ojos)" + CB + ")",
            // El ataque, el robo
            "(?:me|nos|lo|la|los|las|le|les) (?:esta[n]?|vienen?|quedaron) (?!pegando|golpeando|siguiendo)" + GOLPE + CB, "(?:me|nos|lo|la|los|las|le|les) (?:esta[n]?|vienen?) (?:pegando|golpeando|siguiendo)(?=$|,| (?:y|a|con|en|un (?:hombre|carro|tipo|senor|man|desconocido)|una (?:moto|persona|camioneta)|dos|desde|hace|mi|mis|muy|duro|mucho|por|unos|otra vez)" + CB + ")", GOLPE + "(?:me|nos)" + CB, "esta[n]? (?:golpeando|matando|atacando|ahorcando|apunalando|pegandole) a (?:un|una|mi|la|el|los|alguien) (?!(?:perr|gat|palom|cucarach|raton|zancud|mosc|mosquit|horm))", "se (?:me |nos )?(?:estan?) (?:robando|llevando) " + MIO, "(?:me|nos|le) acaba[n]? de (?:robar|atracar|asaltar|disparar|apunalar|pegar|golpear|violar)",
            "(?:me|nos) (?:atracaron|asaltaron|dispararon|apunalaron|secuestraron|drogaron|violaron|golpearon|agredieron|ahorcaron|apunalo|violo)" + CB, "(?:me|nos) h?an (?:robado|atracado|asaltado|apunalado|disparado|golpeado)" + CB, "(?:me|nos) robaron(?=$|,| (?:todo|en|a mano|con|y|ahora|ahorita|aqui|hace un momento)" + CB + "| " + MIO + ")", "(?:le dispararon|le pegaron un tiro|apunalaron|hirieron|secuestraron|se llevaron|atropell(?:o|aron)|mataron|golpearon|estan (?:golpeando|matando|robando|atracando|siguiendo|secuestrando)) a (?:un |una |mi |unos |alguien|la |el )(?!(?:perr|gat|palom|cucarach|raton|zancud|mosc))",
            PERSONA + " (?:me|la|nos|le) (?:pego|golpeo|ahorco|agredio|empujo|amenazo|pega|golpea|maltrata)" + ACABA, "(?:me|nos) (?:quieren?) (?:matar|secuestrar|violar|atracar|hacer dano|pegar)" + CB, "me van a matar" + CB, "(?:me|nos) quieren? robar" + CB, "(?:me|nos|le|lo|la) (?:dieron|pegaron|metieron|pego|dio|metio) (?:un |una |unos |unas |varios |varias |dos |tres )?(?:balazos?|tiros?|punaladas?|machetazos?|cuchilladas?|puntazos?|punalada|golpiza|disparos?)(?! libre)" + CB, "(?:me|nos|lo|la|le) (?:chuz|apunal|acuchill|hiri|bale|encanon|acorral|embosc|golpe|drog|escopolamin)(?:aron|o|earon|eron)" + CB, "me (?:dieron|echaron) (?:escopolamina|burundanga)", "recibi(?:o)? (?:un|una|varios|dos) (?:balazos?|tiros?|disparos?|punaladas?)", "(?:balearon|chuzaron|hirieron|acuchillaron) a ",
            "(?:quiso|quiere|intento|intentaron|trato de|trataron de) (?:(?:violar|abusar|secuestrar|apunalar)(?:me|nos|la|lo)?|(?:matar|robar)(?:me|nos|la|lo))" + CB, "(?:me|nos|la|lo) estan? (?:intentando|tratando de|queriendo) (?:robar|atracar|matar|violar|secuestrar|pegar)" + CB, "(?:rompieron|tumbaron|forzaron) la (?:ventana|puerta|chapa|reja)", "abusaron de (?:mi|ella|el|nosotr)", "(?:acaban|acaba) de (?:apunalar|matar|golpear|atropellar|disparar(?:le)?|atracar|robar|asaltar|secuestrar|violar|herir|chuzar|balear) a(?:l)? ", "(?:grita|gritando|gritan|pide|pidiendo|piden) (?:auxilio|socorro)", "(?:grita|gritando|gritan) ayuda",
            "(?:me|nos) (?:matan|persiguen|secuestran|asaltan)" + ACABA, "chocaron (?:dos|un|una|tres|varios) (?:carros?|motos?|bus(?:es)?|camion(?:es)?)", "me van? a (?:robar|secuestrar|violar|atracar|pegar)" + CB, "amenaz(?:a|o|ando) (?:a .{2,25} )?con (?:un |una )?" + ARMA, "(?:me|nos|la|lo|le) amenaz(?:a|o|an|aron) (?:de muerte|con (?:matar|un|una|" + ARMA + "))",
            "(?:estoy|estamos|esta|estan) secuestrad[oa]s?", "encerrad[oa] y no me dejan? salir", "(?:me|nos|la|lo) tienen? (?:secuestrad|encerrad|amarrad|amordazad|retenid|amenazad|apuntad|encanonad|de rehen)[a-z]*+(?! (?:este|esta|el|al|por|con) (?:contrato|trabajo|credito|jefe))", "(?:se (?:me |nos |le )?(?:metio|metieron|entro|entraron|esta[n]? metiendo|esta[n]? entrando|quieren? meter)|(?:se )?(?:entraron|metieron|esta[n]? entrando|quieren entrar)(?= .{0,30}(?:mi|nuestra) (?:casa|apartamento|apto|cuarto|negocio|local|tienda|finca)))(?: (?:alguien|gente|" + MALO + "))? " + EN_CASA + "(?<!puerta)(?<!en la casa)", "se (?:me |nos )?(?:metio|metieron|entro|entraron) (?:" + MALO + "|ladron(?:es)?|a (?:robar|robarme|robarnos))", "(?:entraron|metieron) a robar", "(?:alguien|" + MALO + ") (?:anda|esta|camina) (?:en|por|encima de) (?:el techo|la ventana|el patio|mi (?:casa|cuarto|patio|puerta)|la terraza)",
            "(?:alguien|" + MALO + ") (?:se )?(?:metio|metieron|entro|entraron) " + EN_CASA, "(?:estan?|intentaron|intentan|trataron|tratan|quieren?) (?:(?:tratando|intentando|queriendo|de) )*(?:entrar|meterse|abrir|forzar|romper|forzando|rompiendo|tumbando|tumbar)(?:se)? (?:" + EN_CASA + "|la (?:puerta|ventana|chapa|reja|cerradura))",
            "hay (?:alguien|" + MALO + ") (?:(?:meti|escondi)d[oa]s? |rar[oa]s? |adentro |dentro )*(?:en (?:la|mi|el) (?:casa|cuarto|patio|techo|apartamento|garaje|bano)|adentro|dentro|escondid[oa]|metid[oa]|rondando|siguiendo|forzando|rompiendo|golpeando la (?:puerta|ventana)|tratando de (?:entrar|abrir))", "hay (?:un|una|unos|unas|varios|dos|muchos)? ?(?:ladron(?:es)?|tiroteo|balacera|atraco|robo" + ACABA + "|disparos|tiros" + ACABA + "|bala" + ACABA + ")", "(?:hay|viene|esta|veo)? ?(?:" + MALO + "|" + PERSONA + "|(?:un|una|unos|unas|varios) (?:hombres?|tipos?|personas?)) (?:(?:esta |anda )?(?:armad[oa]s?)|(?:con|tiene|tienen|saco|trae) (?:un |una |unas |unos )?" + ARMA + ")", "estan? disparando" + ACABA, "se (?:escuchan|oyen|escucharon|oyeron) (?:unos |muchos )?(?:disparos|tiros|balazos)" + ACABA, "pelea con " + ARMA, "(?:estoy|estamos|me siento|nos sentimos|mi vida (?:esta|corre)|corro|corremos)(?: mucho)? (?:en )?peligro(?! de)" + CB, "(?<!que )es una emergencia" + ACABA, "se (?:esta[n]?|estan) (?:peleando|matando|dando) .{0,30}(?:cuchillo|machete|pistola|navaja|botella|punal)",
            // El accidente, la herida, lo que se tragó, la picadura
            "estoy en un accidente", "(?:hubo|hay|tuve|tuvimos|tuvo|tuvieron|acabo de tener|acabamos de tener|acaba de haber|sufri|sufrimos|sufrio)(?: un)? (?:accidente|derrumbe|deslizamiento|choque(?! (?:de (?!carros|motos|buses|trenes|vehiculos)|con (?:mi|la|el) (?!carro|moto|bicicleta))))" + CB, "acaba de (?:pasar|ocurrir|suceder|haber) un (?:accidente|choque)", "(?:me (?:accidente|estrelle|choque(?! con (?!(?:un|una|el|la|otro|otra) (?:carro|moto|bus|camion|poste|muro|arbol|taxi|pared|buseta)))|chocaron|volque" + ACABA + ")|nos (?:accidentamos|estrellamos|chocamos|chocaron|volcamos)|se (?:accident|estrell|volc|choc)(?:o|aron) (?:un|una|mi|el|la|dos)|" + PERSONA + " se (?:accidento|estrello|volco))" + CB,
            "hay (?:(?:un|una|unos|unas|dos|tres|varios|varias|muchos|mucha)(?: [a-zñ]+)? |gente )?(?:herid[oa]s?|muert[oa]s?|tirad[oa]s?|inconscientes?|atrapad[oa]s?|atropellad[oa]s?|apunalad[oa]s?)" + CB, "(?:estoy|estamos|quede|quedo|esta|estan) (?:mal |muy |gravemente )?herid[oa]s?" + CB, "(?:me|lo|la|los|nos) atropell(?:o|aron)(?=$|,| (?:y|un|una|en|aqui|ahora|el (?:carro|bus|taxi|camion|tren)|la (?:moto|buseta|volqueta))" + CB + ")", PERSONA + "[ ,].{0,40}(?:esta|quedo) en el (?:piso|suelo)(?! de)" + CB,
            "(?:estoy|esta|estan) (?:sangrando|botando (?:mucha )?sangre)", "(?:sale|saliendo|saliendole|bota|botando|hay) (?:mucha|harta|demasiada|bastante) sangre", "(?:me|se) (?:corte|corto) .{0,15}con (?:una |un |la |el )?(?:cuchillo|pulidora|sierra|motosierra|vidrio|machete|cortadora|navaja)", "no (?:me |le |se )?(?:para|paro) (?:la|de salir) (?:sangre|hemorragia)", "me corte (?:(?:la|el|una|un) (?:mano|dedo|brazo|pierna|pie|cara|cabeza) )?(?:muy |bien )?(?:feo|profundo|hondo|durisimo)(?: (?:la|el) (?:mano|dedo|brazo|pierna|pie|cara|cabeza))?" + ACABA,
            "(?:hij|nin|beb|niet|sobrin|herman|espos|abuel|mam|pap|ti|amig)(?:[oa]s?|e|es) se (?:acaba de )?(?:tomo|comio|trago) (?:un(?:as|os)|mis|muchas|las) (?:pastillas|pepas|medicinas?|remedios?)", "(?:se|me) (?:corto|corte) (?:las venas|el cuello|(?:una|la) (?:arteria|vena))", "encontre a .{2,30} muert[oa]", "encontre (?:un|una) (?:cuerpo|muert[oa]|cadaver)", "se (?:fue|volco|salio) (?:por|a|en|de) (?:un|el|la) (?:barranco|abismo|precipicio|carretera)", "(?:tomo|tome|bebio|trago) (?:un poco de |mucho )?(?:veneno|cloro|limpido|raticida)" + CB, "se (?:me |le |nos )?(?:cayo|vino) .{0,30}encima (?:a|de) (?:un|una|mi|alguien)", "(?:rio|agua|lodo|quebrada) .{0,30}(?:mete|metio|metiendo|entra|entrando) (?:a|en) (?:la|mi|las) casas?", "se (?:esta )?(?:desbord(?:o|ando)|crecio) (?:el rio|la quebrada)",
            "(?:estoy |esta |he |ha )?perd(?:i|io|iendo|ido) (?:mucha )?sangre", "(?:no (?:me |le |se )?(?:para|paro|deja|dejo) de|no (?:puedo|podemos) parar (?:de|la|el)) (?:sangrar|salir(?:le|me)? sangre|sangre|sangrado)",
            "(?:se|me) (?:acaba de )?(?:tomo|tome) (?:muchas|demasiadas|todas (?:las|mis|sus)|(?:un|el|medio|todo el) (?:frasco|monton|pote|blister) de) (?:pastillas|pepas)", "(?<!maquina )(?<!cajero )(?:se|me) (?:acaba de )?(?:tomo|tome|trago|trague|comio|comi|bebio)(?: (?:un|una|unas|unos|el|la|las|los|todo|todas|mucho|muchas|frasco|de|pedazo|vaso|botella))* (?:veneno|cloro|limpido|blanqueador|detergente|jabon|soda caustica|acido|gasolina|raticida|pilas?|monedas?(?! de)|iman(?:es)?|vidrios?)" + CB,
            "(?:me|lo|la|le|nos) (?:acaba de )?(?:pico|mordio|picar|morder) (?:un|una) (?:culebra|serpiente|vibora|alacran|escorpion|arana|coral)", "(?:cogio|metio|toco|agarro|le dio|me dio|le cogio|me cogio) .{0,25}(?:enchufe|la corriente|cable (?:pelado|de la luz))",
            "(?:rompi|rompio) (?:la )?fuente(?! de)|(?:salio|rompio) la fuente a|esta (?:dando a luz|en trabajo de parto)|(?<!gata )(?<!perra )(?<!vaca )(?:esta pariendo|va a parir|esta por parir)|(?:esta|va a) (?:naciendo|nacer) (?:el|mi|la) (?:bebe|nino|nina|hijo|hija)(?! en)", "se (?:me |nos )?(?:perdio|extravio|desaparecio) (?:mi|el|la|un|una) (?:hij|nin|beb|niet|abuel|mama|papa|herman|sobrin)[a-z]*",
            "(?:estoy|estamos|quedamos) atrapad[oa]s?" + ACABA, "ya (?:viene|va a nacer) (?:el|mi|la) bebe", "va a tener (?:el|al|a la) bebe" + ACABA, "tengo (?:muchas |fuertes |las )?contracciones",
            "(?:me quede |se quedo |nos quedamos |estoy |estamos |esta |quede |quedamos |quedo |sigo )(?:atrapad[oa]s?|encerrad[oa]s?) en (?:el|un|la) (?:ascensor|carro|incendio|edificio|elevador|rio|agua|derrumbe)") + ")"),
        OBJETO = Pattern.compile(AB + "(?<!de la )(?<!del )(?<!de mi )(?<!de una )(?<!de un )(?<!en la )(?<!en el )(?<!en mi )(?<!en una )(?<!en un )(?<!por la )(?:celular|cel|telefono|bateria|pila|computador[a]?|portatil|pantalla|tele|televisor|aplicacion|app|pagina|internet|wifi|carro|moto|motor|planta|plantas|matas?|flor(?:es)?|control|reloj|impresora|nevera|lavadora|negocio|equipo|bluetooth|parlante|audifonos)" + CB),
        FIGURADO = Pattern.compile("^.{0,40}?(?:" + AB + "de (?:la |tanta |pura )?(?:risa|dicha|felicidad|emocion|alegria|amor|celos|envidia|calor|frio|hambre|sueno|sed|aburrimiento|pena|verguenza|tanto|tanta|ganas|nervios|curiosidad|estres)|" + AB + "del (?:calor|frio|hambre|sueno|susto|aburrimiento|estres|sofa)|" + AB + "(?:en|entre|con|por|de) (?:(?:tanto|tanta|tantos|tantas|mis|mi|tu|su|las|los|la|el|un|una|este|esta|estos|estas|ese|esa|esos|esas|mucho|mucha|muchos|muchas|puro|pura) )*(?:deudas?|trabajos?|tareas?|mensajes?|correos?|papeles|cuentas?|pendientes|cosas|vaso de agua|llanto|penas?|precios?|facturas?|recibos?|planes|plan|interes(?:es)?|cobros?|cuotas?|impuestos?|tarifas?|partido|arbitro|marcador|final|juego|instagram|tiktok|facebook|lurveta|redes|youtube|twitter|chisme|estudio|examenes|parciales|universidad|oficina|comision|ventas|reunion(?:es)?|clases?|realidad|whatsapp|colores|sol|cafe|nariz|vestido|agenda|horarios?|opiniones|alma|orgullo|mirada|examen|jef[ea]|ejercicio|problema|codigo|proyecto|lo que|enlace|link|pagina|banco|llamada|nequi|daviplata|tarjeta|sentimientos)" + CB + "|" + AB + "(?:(?:la|el|mi|las|los|tu|su|mucho|mucha|un|unos) )?(?:ideas?|senal|wifi|internet|datos|tiempo|energia|show|clientes|corriente electrica|juego|bateria|paciencia|puesto|turno|novi[oa]|protagonismo|votos?|puntos?|gol(?:es)?|mocos|susto|insolada|virus|precios?|contrasena|corazones|cuenta|clave|tarjeta|identidad|sentimientos|orgullo)" + CB + "|" + AB + "(?:el|la|los|las) (?:sol|sueno|gripa|trago|hambre|calor|frio|trafico|mosquitos?|zancudos?|nariz)" + CB + "|cuando vi|matar (?:en la casa|en el trabajo|si|cuando|mi|por|los|las)|al trabajo|cabeza pensando|en las? (?:noticias?|pelicula|serie|novela|tele|television)|el (?:primer|segundo) tiempo)"),
        SENTIDO = Pattern.compile(AB + "(?:corazon|pecho) (?:por|de) (?:ella|el|ti|usted|amor|es[aeo]|mi|lo|la|tanto|tristeza|verte?)"), NO_ES_LADRON = Pattern.compile(AB + "(?:gobiernos?|politicos?|congreso|senador(?:es)?|alcalde|presidente|ministro|empresa|banco|bancos|operador|claro|movistar|tigo|plataforma|arbitro|compania|estado|dian|eps|aerolinea|jefe|patron|almacen|supermercado)" + CB),
        NADA_GRAVE = Pattern.compile(AB + "(?:ya (?:estoy|esta|estamos|respira|paso|desperto|reacciono|llego|llegaron|vino|vienen)|(?:llego|llegaron|vino|vinieron) (?:la|los) (?:policia|ambulancia|bomberos)|(?:pero )?(?:estoy|esta|estamos) (?:bien|mejor)|no (?:fue|es|paso) nada|era (?:broma|mentira|un (?:juego|simulacro|sueno))|mentiras?|es (?:broma|mentira|un juego)|de mentiras|simulacro|sone|suen[oa]s? que|sonando que|en (?:mi|un) sueno|sonar)" + CB),
        NO_ES_DE_AHORA = Pattern.compile(AB + "(?:cancion|canto|noticias?|pelicula|serie|novela|partido|equipo|(?:primer|segundo) tiempo|video(?:juego)?|capitulo|libro|trafico|trancon|cuentame|cuenteme|hablame|hableme|leeme|leame|extintor|incendios (?:forestales|en [a-z]+)|alerta de|seguro contra|prevenir|curso|juego|cuando (?:era|estaba|tenia)|siempre que|cada vez|a veces|todos los dias|por las noches|temprano|la alarma|gimnasio|el gym|entrenar)" + CB),
        NO_ES_FUEGO = Pattern.compile(AB + "(?:carnes?|asad[oa]s?|parrilla|barbacoa|bbq|arepas?|comida|arroz|pan|cigarrillos?|incienso|sahumerio|vapeador|playa|piscina|paseo|chimenea|fogata)" + CB), PREGUNTA_FINAL = Pattern.compile("(?:que|por que|sera|es) (?:sera|tengo|puede ser|es eso|normal|malo)$");
    // El micrófono escribe «kemando», «insendio», «rrespira»: las palabras de peligro que suenan igual valen igual. Solo aquí, no en las órdenes
    private static final java.util.Map<String, String> SUENA = new java.util.HashMap<>();
    static { for (String p : ("respirar respira respirando respiro respiracion ahogando ahogo ahoga ahogue asfixiando asfixio atragantando atragantado desmayo desmayaron desmaye desmayado desmayada inconsciente convulsionando convulsion convulsiones convulsiona infarto desangrando sangrando sangre pulso despierta reacciona responde mueve levantarme levantar pararme moverme pecho corazon "
        + "quemando quemo queme quema incendio incendiando incendia fuego llamas candela humo huele gas explosion exploto casa cocina edificio robando robaron robar atracando atracaron asaltando siguiendo persiguiendo amenazando amenazado secuestrado secuestrada secuestraron golpeando pegando disparando dispararon disparos balazo balacera tiroteo apunalar apunalaron cuchillo pistola navaja machete armado armados ladron ladrones "
        + "accidente choque chocaron atropello atropellaron atropellado herido herida heridos muerto cayo caido accidentado accidentamos veneno pastillas espuma vomitando botando encerrado encerrada atrapado atrapada atrapados derrumbo inundando piso suelo hueco piscina hay estoy esta estan auxilio ayuda peligro violar violaron quieren quiere").split(" ")) SUENA.put(suena(p), p); SUENA.put("ogando", "ahogando"); }
    private static String suena(String p) {
        return p.replaceAll("^(?:h?e)?s(?=t[aeou])", "es").replaceAll("(?<!c)h", "").replaceAll("qu(?=[ei])|k", "k").replaceAll("x|cc(?=[ei])|sc(?=[ei])", "s").replaceAll("c(?=[ei])|z", "s").replaceAll("c(?!h)", "k").replace('v', 'b').replace("ll", "y").replaceAll("g(?=[ei])", "j").replaceAll("n(?=[bpm])", "m").replaceAll("(.)\\1+", "$1");
    }
    static String bienEscrito(String l) {
        Matcher m = Pattern.compile("[a-zñ]{2,}").matcher(l); StringBuilder b = new StringBuilder(); int de = 0;
        while (m.find()) { String p = m.group(), q = p.equals("ay") && !l.startsWith(" un", m.end()) && !l.startsWith(" much", m.end()) && !l.startsWith(" gas", m.end()) && !l.startsWith(" fuego", m.end()) && !l.startsWith(" humo", m.end()) ? null : SUENA.get(suena(p)); b.append(l, de, m.start()).append(q == null || p.equals("cai") ? p : q); de = m.end(); }
        return b.append(l.substring(de)).toString();
    }
    /** ¿Cuenta un peligro que está pasando? Solo se mira si la frase no traía otra orden. */
    static String peligro(String texto) {
        String t = java.text.Normalizer.normalize(texto, java.text.Normalizer.Form.NFC).replaceAll("[¿¡!«»\"“”]", " ").replaceAll("\\s*[,;:.]+(?=\\s|$)\\s*", ", ").replaceAll("\\s+", " ").replaceAll("^[ ,]+|[ ,]+$", ""), l = Ordenes.llano(t).replaceAll("(?:[ ,]+(?:por favor|porfa|porfavor|nexa))+$", "").replaceAll("[ ,]*\\bno (?:es|son|digo) (?:un |una |ningun |ninguna )?(?:broma|mentiras?|juego|simulacro)\\b[ ,]*", ", ").replaceAll("^, |, $", "");
        if (l.length() > 400 || l.contains("?") || NADA_GRAVE.matcher(l).find() || NO_ES_DE_AHORA.matcher(l).find() || PREGUNTA_FINAL.matcher(l).find()) return null;
        l = bienEscrito(l); Matcher m = YA_PASA.matcher(l);
        for (int de = 0; de < l.length() && m.find(de); de = m.start() + 1) {
            String antes = l.substring(0, m.start()), sigue = l.substring(m.end()), q = m.group("q");
            if (FIGURADO.matcher(q.matches(".*(?:desmay|desplom|cay|golpe|accident|convuls|ahog|cort|quem).*") ? (q + sigue).replaceAll(" en (?:el|la|mi) (?:trabajo|oficina|universidad|clase)", "") : q + sigue).find() || SENTIDO.matcher(l).find() || antes.matches("(?:.*[ ,])?(?:no|nunca|casi|ni|sin que|como si|parece que) ")) continue;
            if (SE_CUENTA.matcher(l.replaceAll("hace (?:como )?(?:(?:un |mucho )?(?:rato|poco|momento|minutos)|[0-9a-z]+ (?:minutos?|segundos))", "")).find() || ES_PREGUNTA.matcher(antes + "x").matches() || antes.matches("(?:.*[ ,])?(?:que|como|donde) (?:hago|hacer|hace|se hace) (?:si|cuando|con) .*|(?:.*[ ,])?(?:como|quien|quienes) .*") || SI_PASA.matcher(antes).matches()) return null;
            if (ES_TITULO.matcher(antes).find() || antes.matches("(?:.*[ ,])?(?:pon|ponga|ponme|ponganos|pongame|reproduce|reproduzca|toca|toque|coloca|coloque|quiero oir|quiero escuchar) ") || A_OTRO.matcher(antes).find()) return null;
            if (antes.matches(".*(?:mama|papa|jef[ea]|profe|profesora?) ") && q.matches("me quieren? matar.*")) continue;
            if (OBJETO.matcher(l).find() && q.matches(".*(?:muriendo|reacciona|respira|despierta|mueve|ahog[a-z]*|un paro)")) continue;      // «el celular se está muriendo»
            if (q.matches(".*(?:humo|quem|huele|fuego|candela).*") && NO_ES_FUEGO.matcher(l).find()) continue;      // «hay humo en la cocina por la carne asada»
            if (q.matches("se (?:metio|entro).*") && antes.matches("(?:.*[ ,])?(?:gat|perr|raton|pajar|palom|murcielag|gallin|mosc|abej|hormig)[a-z]* ")) continue;
            if (q.contains("robando") && NO_ES_LADRON.matcher(l).find() || q.matches("no (?:se )?(?:mueve|despierta|reacciona)") && l.contains("dormid") || q.matches(".*siguiendo") && antes.matches("(?:.*[ ,])?(?:marca|cuenta|pagina|famos[oa]|perrito|perro|gato|gatico) ")) continue;      // «este gobierno nos está robando»
            return LINEA;
        }
        return null;
    }
    // «Llama a mi mamá, me caí y no puedo levantarme»: se llama a la mamá, que es lo que pidió; lo demás es el porqué, no el nombre
    private static final Pattern LLAMA_A = Pattern.compile("(?<=^|[ ,])(?<q>(?:ll|y)am(?:a|e|ale|ele|en|enme|ame)|marc(?:a|ale)|marqu(?:e|ele))(?: a| al)? (?:(?:mi|la|el) )?(?!mi |la |el |a |que |y |alguien|cualquiera|una |un )[a-zñ]+(?: (?!mejor |que |porque |por que |pues |es |ya |rapido|urgente|por favor|porfa|me |mi |no |se |estoy |hay |nos |le |esta |tuve |hubo |creo |siento |y |ahora|por )[a-zñ]+){0,2}?(?: por (?:whatsapp|wasap|wpp|whatsapp business))?(?=$|,| (?:mejor|que|porque|por que|pues|es que|ya que|rapido|urgente|ya|ahora|por favor|porfa|y|me|mi|no|se|estoy|hay|nos|le|esta|tuve|hubo|creo|siento)(?: |$|,))");
    private static final Pattern MAL = Pattern.compile(AB + "(?:me (?:cai|corte|golpee|queme|siento (?:muy )?mal)|estoy (?:herid[oa]|en un accidente|muy mal|en el hospital))" + CB);
    /** Los pasos cuando la frase cuenta un peligro y pide llamar a una persona; si no, null. */
    static String llamaPorPeligro(String texto) {
        String t = java.text.Normalizer.normalize(texto, java.text.Normalizer.Form.NFC).replaceAll("[¿?¡!«»\"“”]", " ").replaceAll("\\s*[,;:.]+(?=\\s|$)\\s*", ", ").replaceAll("\\s+", " ").replaceAll("^[ ,]+|[ ,]+$", ""), l = Ordenes.llano(t);
        if (l.length() != t.length() || l.length() > 400 || Ordenes.pideAyuda(l)) return null;
        Matcher m = LLAMA_A.matcher(l); if (!m.find()) return null;
        String antes = l.substring(0, m.start()), orden = t.substring(m.start(), m.end());
        if (NIEGA.matcher(antes).matches() || SI_PASA.matcher(antes).matches() || ES_TITULO.matcher(antes).find() || A_OTRO.matcher(antes).find() || FRENO.matcher(l.substring(m.end())).find() || Pattern.compile("^llamé").matcher(orden).find()) return null;
        String resto = (t.substring(0, m.start()) + ", " + t.substring(m.end()).replaceAll("^(?:[ ,]*(?i:que|porque|por qu[eé]|pues|es que|ya que|r[aá]pido|urgente|ya|ahora|por favor|porfa|y) )+", ", ")).replaceAll("^[ ,]+|[ ,]+$", "");
        boolean grave = peligro(resto) != null || MAL.matcher(Ordenes.llano(resto)).find() && !NADA_GRAVE.matcher(l).find() && !SE_CUENTA.matcher(l).find();
        if (!grave && !l.substring(m.end()).matches(" (?:porque|es que|ya que) .+")) return null;
        String p = Ordenes.sinMirarElNo(orden);
        return p == null || !p.matches("\\[\\{\"tipo\":\"llamar\"[^{}]*\\}\\]") ? null : !grave ? p : p.replaceAll("\\}\\]$", ",\"peligro\":\"si\"}]");
    }
    /** Los pasos de una frase con más de una orden, o null para que siga como siempre. */
    static String entender(String texto) {
        String p = plan(texto); if (p == null) p = queja(texto);
        if (p == null) p = alarmas(texto);
        if (p == null) p = ajustes(texto);
        if (p == null) p = mensajes(texto);
        if (p == null) p = recordatorios(texto);
        return p == null ? llamadas(texto) : p;
    }

    // ── El despertador ──
    private static final String PONER = "(?:pon|ponga|pone|pongas|poner|programa|programe|programar|coloca|coloque|activa|active|cuadra|cuadre|gradua|gradue|ajusta|ajuste|prende|prenda|deja|deje|quiero|necesito|dame|deme)(?:me|le|nos)?";
    private static final Pattern RELOJ = Pattern.compile("(?<![a-zñ])(?<v>" + PONER + " )?(?<d>(?:(?:el|un|mi|otro) )?despertador)(?<r>$|(?= (?:para|pa|a|de|tipo|como|manana|hoy|todos|cada|por favor|porfa|en (?:una?|media|\\d+|dos|tres|cinco|diez|quince|veinte|treinta) ?)))");
    static String despertador(String texto) {
        if (texto == null) return null; String l = Ordenes.llano(texto); if (l.length() != texto.length() || !l.contains("despertador")) return texto;
        Matcher m = RELOJ.matcher(l); if (!m.find()) return texto;
        String antes = l.substring(0, m.start()).replaceAll("[ ,¿¡]+$", "");
        // «Pon la canción El despertador», «busca el despertador»: ahí es un nombre. Sin verbo, solo si abre la frase y trae la hora
        if (antes.matches(".*\\b(?:cancion|tema|video|busca\\w*|busque\\w*|dile|digale|que diga|escrib\\w*|recuerd\\w*|mensaje|abre|abra|app)\\b.*")) return texto;
        if (m.group("v") == null && !(antes.matches("(?:nexa|oye|por favor|porfa)?") && m.group("r").isEmpty() && l.substring(m.end()).matches(" (?:para|pa|a) .*"))) return texto;
        return texto.substring(0, m.start()) + (m.group("v") == null ? "" : "pon una ") + "alarma" + texto.substring(m.end());
    }

    // ── Lo que el micrófono escribe pegado o con otra letra, y las formas de decir lo mismo ──
    private static final String ANTES = "(?:(?:nexa|oye|oiga|hey|por favor|porfa|parce|bueno|listo|pues|entonces|ah|y)[ ,]+)*";
    private static final Pattern A_OTRO = Pattern.compile("(?<![a-zñ])(?:dile|digale|decile|diles|escribel[ea]s?|escribal[ea]s?|mandal[ea]s?|mandel[ea]s?|enviale|enviele|avisale|avisele|contestale|contestele|respondele|respondale|preguntale|preguntele|cuentale|cuentele|que diga|publi[a-z]+|escrib[ae])(?![a-zñ])");
    private static final Pattern NO_OLVIDE = Pattern.compile("^(?<x>" + ANTES + "(?:que )?)(?:no (?:me )?(?:dejes?|vaya[s]? a dejar|permitas?) (?:que )?(?:(?:se )?me )?olvid(?:ar|e|es)(?:me|se(?:me)?)?(?: de)?|no (?:te |se )?(?:le |te )?(?:olvides?|vaya[s]? a olvidar(?:te|se)?)(?: de)? (?:recordar|acordar|avisar)me(?: de)?)(?= )");
    private static final Pattern DE_VOS = Pattern.compile("^(?<x>" + ANTES + ")(?<v>escribi|respondi)(?=l[eo]s? )");
    private static final Pattern WASAP = Pattern.compile("^(?<x>" + ANTES + ")(?<v>mandal?e|mandel?e|enviale|enviele|escribele|escribale|manda|mande|envia|envie)(?<n>(?: un| otro| el)? (?:whats?app|wasap|guasap|wasa|mensaje (?:de|por) (?:whats?app|wasap|guasap)))(?<a> (?:a|al) [a-zñ ]+?)(?= (?:que|diciendole que|diciendo que|para decirle que|y (?:digale|dile|le dices|le dice|digame|dime) que) )(?<q> (?:diciendole|diciendo|para decirle|y (?:digale|dile|le dices|le dice)))?(?= que )");
    /** «Póngale a Nati que ya voy» es escribirle, no poner música. */
    private static final Pattern PONGALE = Pattern.compile("^(?<x>" + ANTES + ")(?<v>ponle|pongale|ponele)(?= (?:a|al) (?!la |el |los |las |mi (?:musica|celular|telefono)|todo |ese |esa |eso |esto )[a-zñ]+(?: [a-zñ]+){0,2}? que )");
    private static final Pattern UN_WASAP = Pattern.compile("^(?<a>" + ANTES + "(?:mandale|mandele|enviale|enviele|escribele|escribale|manda|mande|envia|envie) (?:a|al) [a-zñ]+(?: (?!que )[a-zñ]+){0,2}?) (?:un|otro|el) (?:whats?app|wasap|guasap|wasa|mensaje (?:de|por) (?:whats?app|wasap|guasap))(?: diciendo(?:le)?)?(?=$| que )");
    private static final Pattern Y_DIGALE = Pattern.compile("^(?<a>" + ANTES + "(?:mandale|mandele|enviale|enviele|escribele|escribale|manda|mande|escriba|escribe)(?:(?: un)? (?:mensaje|mensajito))? (?:a|al) [a-zñ]+(?: [a-zñ]+){0,2}?(?: (?:por|en|al) (?:whats?app business|whats?app|wasap|guasap|business))?)(?<y>,? y (?:digale|dile|le dices|le dice|decile))(?= que )");
    /** La misma frase, escrita como la entienden las reglas de siempre. Lo que se dicta para otra persona no cambia ni una letra. */
    static String comun(String texto) {
        if (texto == null) return null; String t = texto, l = Ordenes.llano(t); if (l.length() != t.length()) return texto;
        boolean aOtro = A_OTRO.matcher(l).find();
        if (!aOtro) {
            if (l.matches(".*\\blarma\\b.*")) { t = cambia(t, "(?<![a-zñ])(?:una? )?l[ae]rma(?![a-zñ])", l.contains("una larma") || l.contains("un larma") ? "una alarma" : "alarma"); t = despertador(t); l = Ordenes.llano(t); }
            if (l.matches(".*\\b(?:temporisador|tempori[sz]ado|temporizado|tenporizador|temporisadora)\\b.*")) t = cambia(t, "(?<![a-zñ])(?:tem|ten)pori[sz]ado(?:ra?)?(?![a-zñ])", "temporizador");
            if (Ordenes.llano(t).contains("temporizador")) t = cambia(cambia(cambia(t, "(?<![a-zñ])dies(?![a-zñ])", "diez"), "(?<![a-zñ])(?:sinco)(?![a-zñ])", "cinco"), "(?<![a-zñ])(?:quinse)(?![a-zñ])", "quince");
            t = cambia(t, "(?<![a-zñ])al? medio dia(?![a-zñ])", "al mediodía");
            t = cambia(t, "^(?:nexa,? |oye,? |por favor,? )*pong(?:a|ale|ame|as) (?=(?:la |tu |su )?(?:burbuja|bolita)(?![a-zñ]))", "pon ");
            l = Ordenes.llano(t);
        }
        if (l.length() != t.length()) return t; Matcher m = DE_VOS.matcher(l);      // «escribile a Nati que ya voy», de vos
        if (m.find()) { t = t.substring(0, m.end("x")) + (m.group("v").startsWith("escrib") ? "escríbe" : "respónde") + t.substring(m.end("v")); l = Ordenes.llano(t); if (l.length() != t.length()) return t; }
        m = NO_OLVIDE.matcher(l);
        if (m.find()) return "recuérdame" + t.substring(m.end());
        m = UN_WASAP.matcher(l); if (m.find()) return t.substring(0, m.end("a")) + " por WhatsApp" + t.substring(m.end());      // «mándele a Nati un wasap que ya voy»
        m = WASAP.matcher(l); if (m.find() && !m.group("a").matches(".* (?:que|y|si) .*")) return t.substring(0, m.end("v")) + t.substring(m.start("a"), m.end("a")) + " por WhatsApp" + t.substring(m.end());
        m = PONGALE.matcher(l); if (m.find()) return t.substring(0, m.end("x")) + "escríbele" + t.substring(m.end("v"));
        m = Y_DIGALE.matcher(l); if (m.find()) return t.substring(0, m.end("a")) + t.substring(m.end());
        return t;
    }
    private static String cambia(String t, String busca, String pon) { String l = Ordenes.llano(t); if (l.length() != t.length()) return t; Matcher m = Pattern.compile(busca).matcher(l); return m.find() ? t.substring(0, m.start()) + pon + t.substring(m.end()) : t; }

    // ── No molestar ──
    private static final String HASTA = "(?<h> hasta (?:(?:las?|el|que|la) .+|manana.*|nuevo aviso|mediodia|medianoche)| (?:por|durante) (?:un rato|(?:una?|dos|tres|cuatro|cinco|\\d+|media) .+|toda? la .+|la noche|hoy)| un rato| en toda la noche| hoy| esta noche)",
        CALLA = "(?:(?:quita|quite|apaga|apague|baja|baje)(?:le|me|lo)? (?:todo )?(?:el )?(?:sonido|volumen)|(?:silencia|silencie|calla|calle)(?:me|lo|le)?|(?:pon|ponga|deja|deje)(?:lo|le|me)? en silencio)(?: (?:el|al|del?|este|mi) ?(?:celular|telefono|cel|aparato|movil|todo))?",
        MOLESTE = "(?:que )?no me (?:molest(?:es?|en)|interrump(?:as?|an)|fastidi(?:es?|en)|jod(?:as?|an)|pase(?:s|n)? llamadas)(?: (?:nadie|mas|con nada|para nada))*";
    private static final Pattern MODO = Pattern.compile("^" + ANTES + "(?:quiero |necesito )?(?:pon|ponga|poner|active|activa|activar|prende|prenda|enciende|encienda|deja|deje|coloca|coloque)(?:me|le|lo|nos)?(?: (?:el|en|a))?(?: (?:celular|telefono|cel) en)?(?: modo)?(?: de)? no molest(?:ar|es?|en)(?: (?:en|al|del?) (?:el |mi )?(?:celular|telefono|cel))?" + HASTA + "?(?:[ ,]+(?:por favor|porfa|gracias|ya|ahora))*$");
    private static final String FIN = "(?:[ ,]+(?:por favor|porfa|gracias))*$";
    private static final Pattern[] NO_MES = { Pattern.compile("^" + ANTES + MOLESTE + HASTA + FIN), Pattern.compile("^" + ANTES + "que no me (?:moleste|interrumpa) nadie" + HASTA + "?" + FIN), Pattern.compile("^" + ANTES + CALLA + HASTA + FIN), Pattern.compile("^" + ANTES + CALLA + ",? (?:y|e) " + MOLESTE + HASTA + "?" + FIN) };
    /** Silencio de verdad y ya: Nexa no sabe todavía encender «No molestar» ni devolver el sonido a una hora, y lo dice. */
    static String silencio(String texto) {
        String t = texto.replaceAll("[¿?¡!]", " ").replaceAll("[.]+\\s*$", "").replaceAll("\\s+", " ").trim(), l = Ordenes.llano(t); if (l.length() != t.length()) return null;
        if (!l.contains("molest") && !l.contains(" hasta ") && !l.contains("interrump") && !l.matches(".*(?:sonido|volumen|silen|call).*(?:rato|por|durante|noche|hoy).*")) return null;
        String h = null; boolean si = false; Matcher m = MODO.matcher(l); if (m.matches()) { si = true; h = m.group("h"); } else for (Pattern p : NO_MES) { m = p.matcher(l); if (m.matches()) { si = true; h = m.group("h"); break; } }
        if (!si) return null;
        String calla = "{\"tipo\":\"volumen\",\"nivel\":\"0\",\"todo\":\"si\"}"; if (h == null) return "[" + calla + (m.pattern() == MODO ? "," + Ordenes.paso("decir", "texto", "Eso es silencio: el modo No molestar de Android todavía no lo sé prender.") : "") + "]";
        int en = l.lastIndexOf(h); String a = h.startsWith(" hasta la") ? " a" + t.substring(en + 6, en + h.length()) : h.matches(" hasta (?:manana.*|el .*)") ? t.substring(en + 6, en + h.length()) : " después";
        return "[" + calla + "," + Ordenes.paso("decir", "texto", "El sonido lo devuelves tú" + a + ": todavía no sé hacerlo sola.") + "]";
    }

    // ── «No oigo, súbele» ── La queja dice qué y el verbo dice cuánto: es una sola orden, y salía dos veces
    private static final String AJUSTA = "(?:sub[ae]|baj[ae]|aument[ae])(?:me|le|l[oa]|mel[oa])?";
    private static final Pattern QUEJA = Pattern.compile("^" + ANTES + "(?:es que |casi |ya )*no (?:(?:se|me|te|le|lo|la|los|las) )*(?:(?<o>oigo|oye|oyen|escucho|escucha|escuchan|(?:alcanzo|puedo) a? ?(?:oir|escuchar))|(?<b>veo|ve|ven|(?:alcanzo|puedo) a? ?ver))(?: (?:casi |muy )?(?:nada|bien|mucho|la pantalla|el celular|la musica|el video|el audio))*[ ,]+(?:(?:y|entonces|por favor|porfa|ya|mejor)[ ,]+)*(?<v>" + AJUSTA + ")(?<r>(?: .*)?)$"),
        // «Está muy bajo, súbele», «el brillo está muy bajo, súbale»
        MUY = Pattern.compile("^" + ANTES + "(?:es que )?(?:(?:el|la|eso|esto) ?(?:[a-z]+ )?)?(?:(?:esta|suena|se (?:oye|escucha|ve)|l[oa] oigo) (?:(?:muy|demasiado|tan) )?|(?:muy|demasiado|tan) )(?:(?<o>baj(?:o|a|ito|ita)|pasito|suave|dur[oa]|alt[oa]|fuerte|recio)|(?<b>oscur[oa]|opac[oa]|brillante|clar[oa]))[ ,]+(?:(?:y|entonces|por favor|porfa|ya|mejor)[ ,]+)*(?<v>" + AJUSTA + ")(?<r>(?: .*)?)$"),
        SUELTO = Pattern.compile("(?: (?:un (?:poco|poquito|tris|tantico)|mas|mucho|por favor|porfa|gracias|nexa|ya|pues|al? (?:maximo|tope)))*");
    static String queja(String texto) {
        String t = texto.replaceAll("[¿?¡!.]", " ").replaceAll("\\s*,\\s*", ", ").replaceAll("\\s+", " ").trim(), l = Ordenes.llano(t); if (l.length() != t.length()) return null;
        Matcher m = QUEJA.matcher(l); if (!m.matches()) { m = MUY.matcher(l); if (!m.matches()) return null; } String v = m.group("v"), r = m.group("r");
        if (!SUELTO.matcher(r).matches()) { String p = Ordenes.entender(t.substring(m.start("v"))); return p != null && p.matches("\\[\\{\"tipo\":\"(?:volumen|brillo)\".*") ? p : null; }
        return Ordenes.entender((v.startsWith("baj") ? "baja" : "sube") + " el " + (m.group("o") != null && !l.substring(0, m.start("v")).matches(".*\\b(?:brillo|pantalla)\\b.*") ? "volumen" : "brillo") + t.substring(m.start("r")));
    }

    // ── Su plan ──
    private static final Pattern PLAN = Pattern.compile("^" + ANTES + "(?:(?:quiero|necesito|quisiera|como|puedo|me ayudas? a) )?(?:cancel(?:a|e|ar|o|es)|quit(?:a|e|ar|o)|anul(?:a|e|ar|o)|dar de baja|da de baja|de de baja)(?:me)? (?:(?:mi|el) plan (?:premium|avanzado|de nexa|de lurveta)|mi plan|(?:mi|la) suscripcion(?: (?:a|de|en) (?:nexa|lurveta|premium))?|mi (?:premium|avanzado))(?:[ ,]+(?:por favor|porfa|gracias|ya))*$");
    static String plan(String texto) { return PLAN.matcher(Ordenes.llano(texto.replaceAll("[¿?¡!.]", " ").replaceAll("\\s+", " ").trim())).matches() ? "[" + Ordenes.paso("planes", "cual", "mio") + "]" : null; }

    // ── Dos alarmas ──
    private static final String LAS = "(?:a|para|pa) las? [a-z0-9:]+(?: y (?!(?:a|para|pa|otra|una) )[a-z0-9]+(?: y [a-z0-9]+)?| menos [a-z]+| en punto)?(?: ?[ap] ?m)?", PARTE = "(?: (?:de|en|por) la (?:manana|tarde|noche|madrugada)| del mediodia)";
    private static final Pattern ALARMAS = Pattern.compile("^" + ANTES + "(?:(?:" + PONER + ") (?:(?:dos|tres|cuatro|varias|unas|las) alarmas|una alarma|alarmas?)|(?:despiert[ae]|despertar|levant[ae]|quiero que me despiertes?)(?:me)?)(?<d> manana| hoy)? (?<r>" + LAS + PARTE + "?(?:(?:, | y |, y )(?:(?:la )?otra |una )?" + LAS + PARTE + "?)+)(?<f> manana| hoy)?(?:[ ,]+(?:por favor|porfa|gracias))*$");
    static String alarmas(String texto) {
        String l = Ordenes.llano(texto.replaceAll("[¿?¡!]", " ").replaceAll("[.]+\\s*$", "").replaceAll("\\s*,\\s*", ", ").replaceAll("\\s+", " ").trim()); if (!l.contains("alarma") && !l.contains("despier") && !l.contains("levant")) return null;
        Matcher m = ALARMAS.matcher(l); if (!m.matches()) return null; String d = m.group("d") != null ? m.group("d") : m.group("f") != null ? m.group("f") : "";
        String[] x = m.group("r").split("(?:, | y |, y )(?:(?:la )?otra |una )?(?=(?:a|para|pa) las? )"); List<String> o = new ArrayList<>(); String parte = "";
        for (int i = x.length - 1; i >= 0; i--) { Matcher k = Pattern.compile("^(?<h>" + LAS + ")(?<p>" + PARTE + ")?$").matcher(x[i]); if (!k.matches()) return null; if (k.group("p") != null) parte = k.group("p"); String q = Ordenes.sinMirarElNo("pon una alarma" + d + " " + k.group("h") + parte); if (q == null || !q.matches("\\[\\{\"tipo\":\"alarma\"[^{}]*\\}\\]")) return null; o.add(0, q.substring(1, q.length() - 1)); }
        return o.size() < 2 ? null : "[" + String.join(",", o) + "]";
    }

    // ── Dos recordatorios, o un recordatorio y otra orden ──
    private static final Pattern RECUERDA = Pattern.compile("^(?<v>" + ANTES + "(?:recuerda ?me|recuerde ?me|recordame|acuerda ?me|acuerde ?me|acordame|me (?:lo )?(?:recuerdas?|recuerdes?|acuerdas?)|quiero que me (?:recuerdes?|acuerdes?)|que no se me olvide|no me dejes olvidar|(?:pon|ponga|crea|cree|hazme|hagame|programa|programe)(?:me)?(?: un| dos| unos| otro)? recordatorios?(?: (?:de|para))?))(?= )");
    private static final Pattern RELOJ_DICHO = Pattern.compile("(?<![a-zñ])(?<!(?:antes|despues) de |desde |hasta |entre )(?:a las? (?!(?:\\w+ )?(?:casa|tienda|oficina|finca|calle|universidad|clase|misa))(?:\\d|una(?![a-zñ])|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez|once|doce)|al mediodia|al medio dia|a medianoche)");
    private static final String INFINITIVO = "(?:[a-zñ]+(?:ar|er|ir)(?:me|le|les|lo|la|los|las|se|nos|selo|sela)?)", SUELTAS = "(?:recordatorio|alarma|temporizador|volumen|brillo|linterna|ajuste|media)";
    private static final Pattern OTRA_ORDEN = Pattern.compile("^(?:(?:me |le )?(?:pon|ponga|sube|suba|baja|baje|prende|prenda|enciende|encienda|apaga|apague|activa|active|desactiva|desactive|quita|quite|silencia|silencie|recuerda|recuerde|despierta|despierte|acuerda|acuerde|avisa|avise|llama|llame|marca|marque|dile|digale|escribe|escriba|manda|mande|envia|envie|abre|abra|publica|publique|borra|borre|programa|programe)(?:me|le|lo|la|los|las|les)?)(?= |$).*");
    private static String uno(String q) { return q == null || !q.matches("(?s)\\[\\{\"tipo\":\"recordatorio\"[^{}]*\\}\\]") ? null : q.substring(1, q.length() - 1); }
    private static String dato(String p, String k) { Matcher m = Pattern.compile("\"" + k + "\":\"?([^\",}]*)").matcher(p); return m.find() ? m.group(1) : null; }
    static String recordatorios(String texto) {
        String t = texto.replaceAll("[¿?¡!]", " ").replaceAll("[.]+\\s*$", "").replaceAll("\\s*,\\s*", ", ").replaceAll("\\s+", " ").trim(), l = Ordenes.llano(t); if (l.length() != t.length() || !l.contains(" y ") && !l.contains(", ")) return null;
        Matcher v = RECUERDA.matcher(l); boolean rec = v.find(); if (!rec && !l.matches(".*(?:alarma|temporizador|recuerd|acuerd|recordame|despiert).*")) return null;
        Matcher y = Pattern.compile(",? y |, ").matcher(l);
        while (y.find()) {
            String a = t.substring(0, y.start()), b = t.substring(y.end()), lb = Ordenes.llano(b), la = Ordenes.llano(a); if (lb.isEmpty()) continue;
            // «…y baja el volumen»: es otra orden, y no parte de lo que hay que recordar
            if (OTRA_ORDEN.matcher(lb).matches()) {
                String p = Ordenes.sinMirarElNo(a), q = Ordenes.entender(b); if (p == null || q == null || vacio(p) || vacio(q) || !p.matches("(?s)\\[(?:,?\\{\"tipo\":\"" + SUELTAS + "\"[^{}]*\\})+\\]") || !(p + q).matches("(?s).*\"tipo\":\"(?:recordatorio|alarma|temporizador)\".*")) continue;
                if (p.contains("\"recordatorio\"") && dato(p, "hora") == null && dato(p, "segundos") == null && q.matches("(?s)\\[(?:,?\\{\"tipo\":\"" + SUELTAS + "\"[^{}]*\\})+\\]")) return q.substring(0, q.length() - 1) + "," + p.substring(1);      // lo que pregunta la hora va de último
                if (q.matches("(?s)\\[(?:,?\\{\"tipo\":\"" + SUELTAS + "\"[^{}]*\\})+\\]")) return p.substring(0, p.length() - 1) + "," + q.substring(1);
                // Enviar, llamar o publicar: primero se confirma que no era parte del recordatorio
                if (p.contains("\"recordatorio\"") && q.matches("(?s).*\"tipo\":\"(?:whatsapp|responder|llamar|publicar|borrar\\w*|programar)\".*")) return p.substring(0, p.length() - 1) + "," + Ordenes.paso("decir", "texto", "Lo otro no lo hice, por si era parte del recordatorio. Si lo quieres ya, dímelo solo.") + "]";
                continue;
            }
            if (!rec || y.start() < v.end()) continue; Matcher ra = RELOJ_DICHO.matcher(la), rb = RELOJ_DICHO.matcher(lb); if (!ra.find() || !rb.find()) continue;
            boolean corto = lb.replaceFirst("^(?:tambien |otra vez |luego |despues )*", "").matches("(?:a las? [a-z0-9:]+(?: y [a-z0-9]+)?|al mediodia)" + PARTE + "?"), primero = rb.start() == 0;
            String que = lb.replaceFirst("^(?:tambien |que |luego |despues )+", "");
            if (!corto && !primero && !que.matches(INFINITIVO + " .*") && !(que.matches("(?:el|la|lo|los|las|mi|una?) .*") && !la.substring(v.end()).matches(" que .*"))) continue;
            String verbo = t.substring(v.start("v"), v.end("v")).replaceFirst("(?i)recordatorios$", "recordatorio").replaceFirst("(?i) (?:dos|unos) (?=recordatorio)", " un ");
            String p = uno(Ordenes.sinMirarElNo(verbo + a.substring(v.end()))), q = uno(Ordenes.sinMirarElNo("recuérdame " + b.replaceFirst("(?i)^(?:tambi[eé]n |luego |despu[eé]s )+", ""))); if (p == null) continue;
            String resto = q == null || dato(q, "hora") == null ? recordatorios("recuérdame " + b) : null; if (q == null && resto == null) continue;
            if (resto == null) resto = recordatorios("recuérdame " + b); if (resto != null) return "[" + p + "," + resto.substring(1);
            if (dato(p, "hora") == null || dato(q, "hora") == null) continue;
            // «A las 3 y a las 5 tomar agua»: es lo mismo a dos horas
            String tp = texto(p), tq = texto(q); if (tp.isEmpty() && tq.isEmpty()) continue; if (tp.isEmpty()) p = conTexto(p, tq); if (tq.isEmpty()) q = conTexto(q, tp);
            if (dato(q, "dia") == null && dato(p, "dia") != null) q = q.substring(0, q.length() - 1) + ",\"dia\":\"" + dato(p, "dia") + "\"}";
            boolean dp = dato(p, "duda") != null, dq = dato(q, "duda") != null; int hp = Integer.parseInt(dato(p, "hora")) * 60 + min(p), hq = Integer.parseInt(dato(q, "hora")) * 60 + min(q);
            if (dq && !dp) q = hora(q, hq % 720 + (hq % 720 > hp ? 0 : 720)); else if (dp && !dq) p = hora(p, hp % 720 + 720 < hq ? hp % 720 + 720 : hp % 720);
            else if (dp && hp % 720 / 60 >= 1 && hp % 720 / 60 <= 6 && hq % 720 / 60 >= 1 && hq % 720 / 60 <= 6) { /* las dos son de la tarde: Recordatorios.sinDuda lo sabe */ }
            else if (dp) return "[" + Ordenes.paso("decir", "texto", "Son dos recordatorios y no sé si son de la mañana o de la tarde. Dímelos otra vez con eso.") + "]";
            return "[" + p + "," + q + "]";
        }
        return null;
    }
    private static boolean vacio(String p) { return p.contains("\"recordatorio\"") && texto(p).trim().isEmpty(); }
    private static int min(String p) { String m = dato(p, "minuto"); return m == null ? 0 : Integer.parseInt(m); }
    private static String hora(String p, int m) { m = Math.min(m, 1439); return p.replaceFirst("\"hora\":\\d+", "\"hora\":" + m / 60).replaceFirst(",\"duda\":(?:true|\"[^\"]*\")", ""); }
    private static final Pattern TEXTO = Pattern.compile("\"texto\":\"((?:[^\"\\\\]|\\\\.)*)\"");
    private static String texto(String p) { Matcher m = TEXTO.matcher(p); return m.find() ? m.group(1) : ""; }
    private static String conTexto(String p, String t) { return p.contains("\"texto\":") ? TEXTO.matcher(p).replaceFirst(Matcher.quoteReplacement("\"texto\":\"" + t + "\"")) : p.substring(0, p.length() - 1) + ",\"texto\":\"" + t + "\"}"; }
    /** «La cita del martes» quedaba en «la cita del»: el día se fue a la fecha y dejó el enlace colgando. */
    static String sinCola(String p, String texto) {
        if (p != null && Ordenes.llano(texto).contains(" que asi ") && p.contains(" que\",\"texto\":\"")) p = p.replaceAll("(\"contacto\":\"[^\"]+?) que\",\"texto\":\"([^\"]*)\",\"literal\":\"si\"", "$1\",\"texto\":\"así $2\"");      // «dile a Nati que así está bien»
        return p == null || !p.contains("\"tipo\":\"recordatorio\"") ? p : p.replaceAll("(\"tipo\":\"recordatorio\",\"texto\":\"[^\"]*?[^\" ]) (?:del?|el|la|para|para el|para la|por|al?|en|en la)\"", "$1\""); }

    // ── «Llama a mamita y a papá» ──
    private static final Pattern LLAMADAS = Pattern.compile("^" + ANTES + "(?:llama|llame|marca|marque)(?:me|le)? (?<a>(?:a|al) [a-zñ]+(?: [a-zñ]+){0,2}?),? y (?:tambien |despues |luego )?(?:llama |llame )?(?<b>(?:a|al) [a-zñ]+(?: [a-zñ]+){0,2}?)(?:[ ,]+(?:por favor|porfa|gracias))*$");
    /** «Llame a mamita y dígale que ya voy», «…y si no contesta a Nati», «…que no me contesta el chat»: a quién se llama es solo la persona. */
    private static final Pattern LLAMA_Y = Pattern.compile("^" + ANTES + "(?:llama|llame|marca|marque)(?:me|le)? (?<a>(?:a|al) (?:mi |la |el )?[a-zñ]+(?: (?!que |y )[a-zñ]+){0,2}?)(?:(?<r>,? y (?:digale|dile|avisale|avisele|preguntale|preguntele|cuentale|cuentele)(?= ).*)|(?<s>,? y si no (?:contesta|responde)[a-z ,]*)|(?<q> que (?:no me|ya no|me (?:llamo|escribio|timbro)|esta|es) .*))$");
    private static String llamaY(String t, String l) {
        Matcher m = LLAMA_Y.matcher(l); if (!m.matches()) return null; String p = Ordenes.sinMirarElNo("llama " + t.substring(m.start("a"), m.end("a"))); if (p == null || !p.startsWith("[{\"tipo\":\"llamar\"")) return null;
        String d = m.group("r") != null ? "Yo llamo; el recado se lo das tú." : m.group("s") != null ? "Llamo primero. Si no contesta, dime a quién más." : null;
        return d == null ? p : "[" + Ordenes.paso("decir", "texto", d) + "," + p.substring(1);
    }
    static String llamadas(String texto) {
        String t = texto.replaceAll("[¿?¡!.]", " ").replaceAll("\\s+", " ").trim(), l = Ordenes.llano(t); if (l.length() != t.length()) return null; Matcher m = LLAMADAS.matcher(l); if (!m.matches()) return llamaY(t, l);
        String a = t.substring(m.start("a"), m.end("a")), b = t.substring(m.start("b"), m.end("b")); return "[" + Ordenes.paso("decir", "texto", "Hago una llamada a la vez. ¿Llamo primero " + a + " o " + b + "? Dímelo así: «llama " + a + "».") + "]";
    }

    // ── Un verbo y dos cosas ──
    private static final String COSA = "(?:(?:el|la|los|al|a la|del|de) )?(?:volumen|sonido|brillo|wifi|wi fi|bluetooth|linterna|musica|pantalla)", CORTES = "(?:(?:nexa|oye|oiga|por favor|porfa|parce|bueno|ya|listo)[ ,]+)*(?:(?:me |nos )?(?:puedes|puede|podrias|podria|podes) |(?:quiero|necesito|quisiera) que (?:me )?|me |nos )?";
    private static final Pattern AJUSTES = Pattern.compile("^(?<a>" + CORTES + "(?:sub|baj|aument|incrementa|incremente|reduc|reduzc|disminuy|pon|pong|dej|apag|prend|encend|enciend|activ|desactiv|quit|conect|desconect)[a-z]{0,8}(?: un poco| un poquito| mas| tanto)?)(?<o> " + COSA + "(?:, " + COSA + ")*),? (?:y|e|mas|como)(?: tambien)?(?: a)? (?<u>" + COSA + ")(?<s>(?: tambien)?(?: (?:al?|en|hasta|por|un poco|un poquito|bastante|del todo|ya|que|porque) ?.*)?)$");
    /** «Baja el volumen al 20 y el brillo al 50»: cada cosa con lo suyo. */
    private static final Pattern CADA = Pattern.compile("^(?<a>" + CORTES + "(?:sub|baj|pon|pong|dej)[a-z]{0,8}|)(?<o> ?" + COSA + " (?:al?|en|hasta) [a-z0-9%]+(?: por ciento)?)(?:,? y(?: tambien)?|,) (?<u>" + COSA + " (?:al?|en|hasta) [a-z0-9%]+(?: por ciento)?)$");
    static String ajustes(String texto) {
        String t = texto.replaceAll("[¿?¡!]", " ").replaceAll("[.]+\\s*$", "").replaceAll("\\s*,\\s*", ", ").replaceAll("\\s+", " ").trim(), l = Ordenes.llano(t);
        if (l.length() != t.length()) return null; Matcher m = CADA.matcher(l);
        if (m.matches()) { String v = t.substring(0, m.end("a")), x = Ordenes.sinMirarElNo(v + t.substring(m.start("o"), m.end("o"))), y = Ordenes.sinMirarElNo(v + " " + t.substring(m.start("u"))); String si = "\\[\\{\"tipo\":\"(?:volumen|brillo)\",\"nivel\"[^{}]*\\}\\]"; return x == null || y == null || !x.matches(si) || !y.matches(si) ? null : x.substring(0, x.length() - 1) + "," + y.substring(1); }
        m = AJUSTES.matcher(l); if (!m.matches()) return null;
        String a = t.substring(0, m.end("a")).replaceFirst("(?i) tanto$", ""), s = t.substring(m.start("s"), m.end("s")).replaceFirst("(?i)^ tambi[eé]n", ""); String cola = null; List<String> o = new ArrayList<>(), p = new ArrayList<>();
        for (String x : t.substring(m.start("o"), m.end("o")).trim().split(", ")) o.add(x); o.add(t.substring(m.start("u"), m.end("u")));
        for (String x : o) { String q = Ordenes.sinMirarElNo(a + " " + x + s); if (q == null || !q.matches("\\[\\{\"tipo\":\"(?:volumen|brillo|linterna|ajuste|media|bloquear)\"[^{}]*\\}\\]")) return null; q = q.substring(1, q.length() - 1); if (cola == null && q.contains("bloquear")) cola = q; else p.add(q); }
        if (cola != null) p.add(cola);      // bloquear va de último: lo demás se hace con la pantalla prendida
        return "[" + String.join(",", p) + "]";
    }

    // ── Un verbo y dos personas ──
    private static final String Q = "que|si|como|cuando|donde|cuanto|cual|por que", DECIR = "(?:dile|digale|decile|avisale|avisele|escribele|escribale|mandale|mandele|enviale|enviele|contestale|contestele|respondele|respondale|preguntale|preguntele|cuentale|cuentele)(?: (?:un )?(?:mensaje|mensajito|whatsapp))?",
        QUIEN = "(?!(?:mi |la |el )?(?:las|los|una|eso|esto|veces|casa|oficina|tienda|calle|finca|escuela|colegio|trabajo|universidad|clase|misa|iglesia|parque|centro|banco|hospital|medico|gimnasio|gym|cine|mercado|farmacia|panaderia|restaurante|aeropuerto|terminal|fiesta|reunion|cita|playa) )(?:mi |la |el )?[a-zñ]+(?: (?!(?:" + Q + ") )[a-zñ]+){0,2}";
    private static final Pattern DOS = Pattern.compile("^(?<f>(?:(?:nexa|oye|oiga|por favor|porfa|parce|bueno|listo)[ ,]+)*)(?<v>" + DECIR + ") (?<a>(?:a|al) " + QUIEN + "?)(?<w> (?:por|en|al) (?:whatsapp business|whatsapp|wasap|guasap|business))? (?<t>(?:" + Q + ") .+?),? (?:y|e)(?: tambien)?(?: (?<v2>" + DECIR + "))? (?<b>(?:a|al) " + QUIEN + "?)(?: (?<v3>" + DECIR + "))? (?<u>(?:" + Q + ") .+)$");
    private static final Pattern JUNTOS = Pattern.compile("^(?:(?:nexa|oye|oiga|por favor|porfa|parce|bueno|listo)[ ,]+)*(?<v>" + DECIR + ") (?<a>(?:a|al) " + QUIEN + "?) y (?:tambien )?(?<b>(?:a|al) " + QUIEN + "?)(?<q>(?: (?:por|en|al) (?:whatsapp business|whatsapp|wasap|guasap|business))? (?:" + Q + ") .+)$");
    /** «…y a mamita recuérdale la cita»: es para otra persona, y no cabe dentro del mensaje de la primera. */
    private static final Pattern OTRO_ENCARGO = Pattern.compile("^" + ANTES + DECIR + " (?:a|al) " + QUIEN + "? (?:" + Q + ") .+?,? (?:y|e) (?:tambien )?(?:a|al) " + QUIEN + "? (?:" + DECIR + "|recuerdale|recuerdele|pidele|pidale|mandale|mandele)(?= |$).*");
    /** Lo que se le encarga a la primera persona ya es para otra («que le avise a mamá y a papá que…»): eso no se parte. */
    private static final Pattern ENCARGA = Pattern.compile("(?<![a-zñ])(?:(?:le|les) (?:dig|avis|cuent|pregunt|mand|escrib|recuerd|pid|llev|entreg|de|envi|contest|respond|expli)[a-z]*|(?:decir|avisar|contar|preguntar|mandar|escribir|recordar|pedir|llevar|entregar|enviar)les?|(?:llam|invit|recoj|recog|salud|visit|traig|busqu|ayud)[a-z]*) (?:a|al) .*");
    static String mensajes(String texto) {
        String t = texto.replaceAll("[¿?¡!]", " ").replaceAll("\\s+", " ").trim(), l = Ordenes.llano(t);
        if (l.length() != t.length()) return null; Matcher m = JUNTOS.matcher(l);
        if (m.matches()) {      // «dile a Nati y a mamita que ya voy»: el mismo mensaje a las dos
            String v = t.substring(m.start("v"), m.end("v")).replaceFirst("(?i)^decile", "dile"), q = t.substring(m.start("q")); return dos(Ordenes.sinMirarElNo(v + " " + t.substring(m.start("a"), m.end("a")) + q), Ordenes.sinMirarElNo(v + " " + t.substring(m.start("b"), m.end("b")) + q));
        }
        if (OTRO_ENCARGO.matcher(l).matches() && !ENCARGA.matcher(l.replaceFirst("^" + ANTES + DECIR + " ", "").replaceFirst(" (?:y|e) (?:tambien )?(?:a|al) .*", "")).find()) { String d = DOS.matcher(l).matches() ? null : ""; if (d != null) return "[" + Ordenes.paso("decir", "texto", "No mandé nada: me pediste dos cosas y solo entendí la primera. Dímelas una por una.") + "]"; }
        m = DOS.matcher(l); if (!m.matches() || ENCARGA.matcher(m.group("t")).find()) return null;
        String v = t.substring(m.start("v"), m.end("v")).replaceFirst("(?i)^decile", "dile"), w = m.group("w") == null ? "" : t.substring(m.start("w"), m.end("w")), v2 = m.group("v2") != null ? m.group("v2") : m.group("v3") != null ? m.group("v3") : v;
        String uno = Ordenes.sinMirarElNo(v + " " + t.substring(m.start("a"), m.end("a")) + w + " " + t.substring(m.start("t"), m.end("t")).replaceAll("[ ,.]+$", ""));
        String resto = v2 + " " + t.substring(m.start("b"), m.end("b")) + w + " " + t.substring(m.start("u"), m.end("u")), dos = mensajes(resto); if (dos == null) dos = Ordenes.sinMirarElNo(resto);
        return dos(uno, dos);
    }
    private static String dos(String uno, String dos) {
        if (uno == null || dos == null || !uno.matches("\\[\\{\"tipo\":\"(?:whatsapp|responder)\",\"(?:contacto|de)\":[^{}]*\\}\\]") || !dos.matches("\\[(?:,?\\{\"tipo\":\"(?:whatsapp|responder)\",\"(?:contacto|de)\":[^{}]*\\})+\\]")) return null;
        return uno.substring(0, uno.length() - 1) + "," + dos.substring(1);
    }
}
