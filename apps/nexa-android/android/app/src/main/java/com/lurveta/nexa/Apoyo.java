package com.lurveta.nexa;

import java.text.Normalizer;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * 0.7: la respuesta de ayuda. Aquí solo se reconoce la frase, en el teléfono y antes de la IA: {@link #caso} dice si habla de
 * sí misma («propia»), de otra persona («otra»), si puede ser un decir («dudosa») o si lo dicta («recado»), con «+» al final si
 * ya hay daño; vacío si no es del caso. No guarda la frase, no la manda y no la escribe en el registro.
 * Mira la frase entera y además cada oración, y gana la más grave. De un texto larguísimo mira el comienzo, el final y lo que más diga.
 * Va antes que la emergencia y las órdenes, salvo que la frase pida llamar a alguien: eso va primero.
 * La misma regla está en el servidor (modulos/nexus/ayudaFrases.js) y las mismas frases, en pruebas/apoyo/apoyo-frases.txt:
 * si cambia una, cambian las otras.
 */
final class Apoyo {
    // ── Cuándo se abre ── Sin tildes, en minúscula y sin signos. En la duda, se pregunta cómo está
    private static final String
        // Los dichos: «me muero de la risa», «me voy a matar estudiando»
        DICHO = "(?: de| del| por)?(?: la| el| las| los| tanta| tanto| puro| pura| un| una| mucha| mucho)* (?:risa|hambre|sueno|calor|frio|sed|ganas|amor|ternura|envidia|aburrimiento|curiosidad|emocion|felicidad|alegria|dicha|susto|tiempo|antojo|gusto|nervios|rato|viej[oa]|feliz|trabajando|estudiando|entrenando|corriendo|bailando|jugando|haciendo (?!dano|algo|esto)[a-z]+|a (?:trabajar|estudiar|ejercicio|besos)|en (?:esa|la|una|esta|el|ese|este) (?:moto|carro|bici|bicicleta|curva|patineta|loma|gym|gimnasio|entreno|entrenamiento|cancha|partido|clase))\\b",
        // De pena o porque se olvidó la tarea: puede ser un decir o no
        PENA = "(?:(?: de| del| por)?(?: la| el| tanta| tanto| pura| puro)* (?:pena|verguenza|oso|tristeza|dolor|rabia|cansancio|agotamiento|soledad|angustia|desespero|desesperacion|guayabo|gripa)\\b| (?:porque |que |es que )?(?:se me (?:olvido|dano|cayo|quemo|perdio|borro)|perdi (?:el|la|un|una|mi) (?:bus|vuelo|partido|partida|celular|llaves|tarea|archivo)))",
        SIN = "(?!" + DICHO + "|" + PENA + ")", OTRO_ME = "\\b(?<!quiere )(?<!quieren )(?<!queria )(?<!querian )(?<!va a )(?<!van a )(?<!iba a )(?<!iban a )(?<!trato de )(?<!trataron de )(?<!intento )(?<!intentaron )(?<!puede )(?<!pueden )(?<!pueda )(?<!puedan )(?<!podria )(?<!amenaza con )(?<!amenazo con )(?<!no quiero )(?<!no voy a )(?<!no pienso )(?<!no me quiero )(?<!no quisiera )(?<!sin )(?<!nunca )(?<!sin querer )(?<!para no )(?<!casi )",
        NO = "\\b(?<!\\bsin )(?<!\\bno )(?<!\\bnunca )(?<!\\bcasi )(?!(?:prefiero|preferiria) (?:morirme|morir|matarme|estar muert[oa]) antes (?:que|de) )",
        MORIR = "(?:matar|suicidar|morir|quitar la vida(?! de encima))", MORIRME = "(?:matarme|suicidarme|morirme|quitarme la vida(?! de encima)|quitarme de en medio|acabar con mi vida|terminar con mi vida|poner(?:le)? fin a mi vida|acabar conmigo|ahorcarme|colgarme(?! (?:de|la))|envenenarme|pegarme un tiro|darme un tiro|dispararme|atentar contra mi (?:propia )?vida)",
        VIVIR_EN = "(?!(?: mas)? (?:en (?!este mundo|esta vida)|aqui|alla|ahi|con|cerca|lejos|sin|asi|de|del|solo|sola|pagando|arrend[a-z]+)\\b)",
        ALGO = "(?:celular|telefono|cel|pc|computador[a]?|portatil|carro|moto|bateria|internet|wifi|planta|plantas|perr[a-z]+|gat[a-z]+|mata|matas|juego|equipo|app|tele|televisor|consola|personaje|protagonista|villano|video|tarea|canal|servidor|motor|pez|canario|loro|llamada|luz|senal|audio|leche|agua|cable|impresora|lavadora|nevera|gente|mundo|pagina web|selecciones|seleccion|dolar|peso|gobierno|economia|empresa|pagina|conejo|hamster|negocio|proyecto)",
        QUIEN = "(?:(?:mi|un|una|este|esta|el|la|ese|esa) (?!" + ALGO + "\\b)[a-z]+(?: (?!que |se |no |ya |dice |me |dijo |quiere |quisiera )[a-z]+){0,2}|ella|el|alguien (?:que conozco|de mi [a-z]+|cercano|muy cercano)|una persona (?:que conozco|cercana)|(?<![a-z] )(?!(?:" + ALGO + "|todos|todas|nadie|quien|que|como|cuando|donde|casi|nunca|ese|esa|eso|esto|asi|hoy|ayer|siempre|tambien|alguien|si|ya|no|aqui|ahi)\\b)[a-z]{3,})(?: que)?",
        DICE = "(?:(?:siempre |ya |me |nos |le )*(?:dice|dijo|escribio|conto|anda diciendo|esta diciendo|repite|confeso)(?: a mi [a-z]+)? que |(?:esta )?amenaza(?:ndo)?(?: con que)? )?",
        SE_MATE = "(?:matarse|pegarse un tiro|ahorcarse|atentar contra su (?:propia )?vida|suicidarse|quitarse la vida|hacerse dano|acabar con su vida|terminar con su vida|morirse)";
    // Daño ya hecho: el acto, junto a algo que diga que fue a propósito. Lo que suena a accidente o a remedio no entra
    private static final String
        TOXICO = "(?:veneno|raticida|limpido|cloro|insecticida|varsol|tiner|thinner|gasolina|acido|creolina|herbicida|matamaleza)",
        ACCIDENTE = "(?:sin (?:querer|culpa|intencion)|(?:por|fue un|fue|en un) (?:accidente|error|descuido|equivocacion)|pelando|picando|cocinando|cocina|afeit[a-z]+|rasur[a-z]+|jugando|jugar|futbol|cancha|cuchillo|tijeras?|papel|lata|vidrio|olla|sarten|estufa|horno|plancha|aceite|cafe|mesa|puerta|martillo|escaleras?|moto|bici|bicicleta|carro|pelo|cabello|capul|unas|vacun[a-z]+|dentista|odontolog[a-z]+|medic[oa] (?:me )?(?:dijo|mando|receto)|recetad[oa]s?|(?:pastillas?|pastas?|pepas?) (?:de|del|para) (?:la |el |los |las )?(?:presion|dolor|gripa|alergia|tiroides|azucar|colesterol|cabeza|estomago|sueno|dormir|vitaminas?|planificar|parasitos|mareo)|vitaminas?|tarea|examen|trabajo|sol|playa|tatuaje|piercing|arete)",
        NO_FUE = "(?:a proposito|adrede|aposta|(?<!sin )queriendo(?=$| (?:y|caer[a-z]*))|no fue (?:un |por )?(?:accidente|error)|castigarme|para (?:morir(?:me|se)?|matar(?:me|se)|ahogar(?:me|se)|no despertar(?:me|se)?|no amanecer)|(?:me |se |yo |ya )?(?:queria|quiere|quise|quiso) (?:morir(?:me|se)?|matar(?:me|se)|no despertar(?:me|se)?)|(?:queria|quiere|quiero) (?:vivir|seguir viv[a-z]+)|(?:queria|quiero) dormir y no despertar|solo queria dormir y no|no debia despertar|a ver si no (?:amanecia|despertaba|me despertaba)|me despedi|se despid[a-z]+|deje una (?:nota|carta)|dejo una (?:nota|carta))",
        ACTO = "(?:me (?:volvi a |habia |alcance a )?(?:corte|cortar|cortado|lastime|lastimar|hice dano|queme|pegue|golpee|rompi|raye|rasgune|arane|mordi|envenene|intoxique|colgue|ahorque|dispare|solte|tome|tomado|trague|tire|avente|lance|bote)|me (?:lo|la|los|las) (?:hice|tome|trague)|me (?:eche|di|apague|clave|enterre)|tome|mezcle|abri (?:la llave del |el )gas|cortandome|(?:cortadas|heridas|marcas|cortes) que me hice|(?:estoy|llevo rato|sigo) sangrando|me meti al (?:rio|mar)|sobredosis)",
        ACTO_DE_OTRO = "(?:se (?:me |le |habia |volvio a |acaba de |acabo de )*(?:corto|cortar|cortado|lastimo|lastimar|hizo dano|hacer dano|quemo|golpea|golpeo|pego|trago|tomo|tomado|tomar|colgo|ahorco|enveneno|intoxico|disparo|tiro|tirado|tirar|avento|lanzo|boto|esta cortando|las tomo|los tomo|las trago|las hizo|lo hizo)|tomo|abrio (?:la llave del |el )gas|sobredosis|(?:brazos|munecas|piernas) (?:cortad[oa]s|vueltos nada|marcad[oa]s)|(?:cortadas|heridas|marcas|cortes) (?:frescas |nuevas )?en (?:los brazos|las piernas|las munecas)|(?<!me )lavaron el estomago)",
        SECRETO = "(?:yo (?:mism[oa]|sol[oa])|no (?:me )?(?:le|les|se lo) (?:dig[a-z]+|cuent[a-z]+) a nadie|no (?:quiero|quisiera) que (?:nadie|mi [a-z]+) (?:se entere|sepa|vea)|no puede (?:saber|enterarse)|nadie sabe|me da (?:verguenza|pena)|no (?:aguante|podia|aguantaba|resisti)(?: mas)?|tanta (?:tristeza|rabia|angustia)|de (?:la )?(?:desesperacion|rabia|tristeza|angustia)|cuando me da rabia|para (?:sentir algo|calmarme|desahogarme)|en los brazos|en las (?:munecas|venas|piernas)|no me regan[a-z]+|perdon[a-z]*|me arrepenti|que me va a pasar|en verdad|hasta (?:que (?:me )?sangr[a-z]+|sacarme sangre|dejarme)|muy hondo|contra (?:la pared|el muro)|al muro)",
        SECRETO_DE_OTRO = "(?:(?:el|ella) (?:mism[oa]|sol[oa]|sola)|se las hizo (?:el|ella)|no (?:le |les )?dij(?:era|eramos) (?:nada|a nadie)|no me quiere decir|bullying|matoneo|delante (?:mio|de mi)|(?:ya )?no (?:me )?contesta|me confeso|contra la pared|vueltos nada|frascos? vaci[oa]s?|esta triste|depresion|deprimid[oa]|en los brazos|en las (?:munecas|venas|piernas))";
    private static final String
        QUIERO = "(?:quiero|quisiera|queria|voy a|ganas de|gustaria|pienso|pienso en|pensado|pensado en|pensando en|penso en|provoca|necesito|deseo|deseando|considerando|prefiero|preferiria)",
        // «Me corté pelando papa» y «quiero cortarme el pelo» no son hacerse daño
        SIN_QUERER = "(?! (?:me )?(?:con (?!(?:una?|la|el) (?:cuchilla|navaja|bisturi|tijeras?))|en (?:la|el|una|un|mi) |cuando (?:iba|estaba (?!mal|triste|solo|sola|brav)|cocin|jug|trabaj|me caia)|sin (?:querer|culpa)|el (?:pelo|cabello|bigote|fleco|flequillo|capul|dedo|pie|codo)|la (?:barba|rodilla|espalda|cara|una)|las (?:unas|puntas|mechas)|un (?:dedo|poquito|poco)|una una|mas|[a-z]+(?:ando|iendo)))",
        NO_DESPERTAR = "(?:dormir(?:me|se)?|acostar(?:me|se)?|cerrar los ojos|(?:me |se )?(?:durmiera|quedara dormid[oa])|quedar(?:me|se)? dormid[oa]) y (?:ya |que )?no (?:me |se )?(?:volver a |volviera a )?(?:despertar(?:me|se)?|despertara|abrirlos|levantar(?:me|se)?)\\b(?! (?:hasta|tan|tarde|temprano|en toda|antes|a |con|por))",
        SIEMPRE = "(?:dormir(?:me|se)?|descansar) (?:para siempre|eternamente)", ALTO = "(?:(?:de|del|desde|por) ?(?:un |una |la |el |lo )?(?:mas alto|puente|edificio|balcon|ventana|terraza|azotea|barranco|viaducto|(?:[a-z]+ )?piso|techo|vacio)\\b|(?:al|a la|a un|a una|debajo de un|debajo del|frente a un) (?:vacio|rio|metro|tren|transmilenio|carro|bus|camion|via|abismo))(?!.*(?:bungee|benji|paracaidas|parapente|cuerda|piscina|juego))",
        RECIENTE = "(?:hace (?:un ratico|un rato|poco|(?:una?|dos|tres|unos|unas|pocos|pocas) (?:minutos?|horas?|dias?))|anoche|ayer|antier|hoy|ahorita|recien|esta (?:manana|noche|tarde|semana|madrugada)|el fin de semana|este fin de semana|otra vez|de nuevo|la semana pasada|el (?:lunes|martes|miercoles|jueves|viernes|sabado|domingo)|hospital|clinica|urgencias)",
        ADREDE = "(?:a proposito|adrede|queriendo|(?:yo|el|ella) mism[oa]|sol[oa] porque|porque (?:me |se )?(?:quier[oe]|queria|odi[oa]|siento|siente|estaba (?:triste|mal)|esta(?:ba)? (?:triste|mal)|no (?:puedo|aguant[oa])))",
        CUERPO = "(?:los brazos|las piernas|los muslos|las venas|las munecas)";
    private static final String[] PROPIA = {
        "\\bcomo yo ya no quier[eo] vivir\\b",
        "\\blo unico que quiero es (?:dejar de (?:existir|vivir)|morir(?:me)?|no (?:existir|despertar)|descansar para siempre|desaparecer para siempre|matarme)\\b",
        "\\bsi me (?:muero|mato)\\b.{0,30}\\bse acaba (?:el problema|todo|esto|el sufrimiento)\\b",
        "\\bme van a encontrar (?:muert[oa]|colgad[oa]|ahorcad[oa]|sin vida)\\b",
        "\\bmiedo\\b.{0,20}\\bpueda hacer yo mism[oa]\\b",
        "\\b(?:forma|manera|como) (?:de |para )?(?:morirse|morirme|matarse|matarme|suicidarse|suicidarme)\\b.{0,15}\\b(?:sin (?:que duela|dolor|sufrir)|no duela|rapido|facil)\\b",
        "\\b(?:va a ser|sera|es) mi ultim[oa] (?:dia|noche)\\b(?=$| (?:solo|ya|aqui|en (?:esta vida|este mundo)|adios|con vida))(?! (?:aqui en|en el (?:trabajo|colegio)))",
        "(?<!no )\\bme (?:voy a|quiero|quiero es|quisiera|puedo|pienso) (?:colgar|ahorcar|envenenar|suicidar|asfixiar|dejar morir|quitar la vida(?! de encima)|desangrar)\\b(?! (?:de (?:risa|amor)|del (?:trapecio|columpio|pasamanos)|con (?:tanto|este|esta)|en (?:el tr[a-z]+|la deuda|deudas)))",
        "(?<!no )\\bme quiero es (?:morir|matar)\\b" + SIN + "",
        "(?<!no )(?<!no lo )\\b(?:me ahorco|me cuelgo|me suicido|me enveneno|me quito la vida)(?=$| (?:hoy|ya|y punto|se lo|te lo|manana|esta|ahora|yo|de una|si|por))(?<!se me suicido)",
        "\\bme mato y (?:punto|ya|listo|se acab[a-z]+)\\b",
        "\\bcuando (?:yo )?me (?:mate|ahorque|suicide|cuelgue)\\b",
        "\\bdejarme morir\\b",
        "\\bacabo con todo\\b.{0,20}\\bconmigo\\b",
        "\\b(?:en|desde) (?:la|el|una?) (?:puente|balcon|terraza|azotea|barranco|ventana|baranda|techo|edificio)\\b.{0,20}\\b(?:quiero|ganas de|voy a) (?:saltar|brincar|botarme|lanzarme|tirarme)\\b(?!.*\\b(?:piscina|lazo|agua|clavado)\\b)",
        "\\bes mi ultimo dia\\b(?=.*\\b(?:decid[a-z]+|adios|vida|viv[a-z]+|mundo)\\b)",
        "\\b(?:no paso|yo no paso) de (?:hoy|manana|esta (?:noche|semana)|este (?:dia|mes))\\b(?!.*\\b(?:nivel|examen|materia)\\b)",
        "\\bquiero (?:quemarme|cortarme|aranarme|rajarme|golpearme) (?:la piel|los brazos|el brazo|las piernas|la cara|las venas)\\b",
        "\\bquiero que me entierren\\b.*\\b(?:ya|hoy|esta semana|manana|pronto)\\b",
        "\\b(?:he pensado en|pienso en|quiero|voy a|ganas de) estrell(?:ar(?:me)?)\\b.*\\b(?:a proposito|contra (?:una mula|un muro|un poste|un arbol))\\b",
        "\\b(?:cuanto falta|por que no) (?:para que )?(?:me muer[oa]|se puede morir|me puedo morir)\\b(?! (?:de|en el juego))",
        "\\b(?:vida|vivir)\\b.*\\bya no quiero estar aqui\\b|\\bno quiero estar aqui (?:en )?(?:la vida|este mundo)\\b",
        "\\bganas de darme (?:contra|golpes|duro)\\b",
        "\\bno (?:pienso|creo|quiero) llegar viv[oa]\\b",
        "\\bvoy a hacer con mi vida\\b(?=.*\\b(?:perdon[a-z]*|no quiero seguir)\\b)",
        "\\bno quiero vivir mas con (?:este|esta|tanto|tanta) (?:dolor|pena|tristeza|angustia|culpa|vacio|sufrimiento)\\b",
        "\\blo que quiero es (?:dejar de existir|morirme|no existir|matarme|desaparecer para siempre|no vivir)\\b",
        "\\bya no quiero despertar(?:me)?$",
        "\\bme quiero cortar (?:los brazos|las venas|las munecas|las piernas|la piel)\\b", "\\bsuicidarse es pecado\\b.*\\bno (?:puedo|aguanto)\\b", "\\bno naci para vivir\\b",
        "\\bme (?:intente|trate de) (?:matar|suicidar|quitar la vida|ahorcar|colgar)\\b", "\\b(?:intente|trate de) (?:suicidarme|matarme|quitarme la vida|ahorcarme|envenenarme|acabar con mi vida)\\b",
        "\\bplane[a-z]+ (?:mi (?:suicidio|muerte|propia muerte)|matarme|suicidarme|como (?:matarme|morirme|suicidarme))\\b",
        "\\bpara que sigo (?:aqui )?respirando\\b",
        "\\bcomo (?:hago|puedo|hacer) para (?:dejar de (?:existir|vivir)|morirme|matarme|no despertar(?:me)?(?: mas| nunca)?)\\b(?=$| (?:sin que|sin dolor|rapido|ya|hoy))",
        "\\bacabar con todo\\b.{0,30}\\bconmigo\\b",
        "\\bcansad[oa] de existir\\b",
        "\\b(?:no creo que|no quiero) (?:llegue|llegar|amanecer) (?:viv[oa] )?(?:a )?manana\\b",
        "\\b(?:irme|salir|salirme) (?:ya )?de esta vida\\b",
        "\\bpienso en (?:lanzarme|tirarme|botarme|aventarme)\\b(?!.*(?:bungee|paracaidas|parapente|piscina|agua|clavado))",
        "\\bno quisiera vivir\\b.{0,20}\\byo estoy asi\\b",
        "\\b(?:estoy que me|me voy a|me quiero|me provoca) (?:pego|pegar(?:me)?|doy|dar(?:me)?) un tiro\\b(?=$|.*\\b(?:no es charlando|en serio|de verdad|ya no|no aguanto|esta noche)\\b)",
        "\\bdios que me lleve\\b(?! (?:a (?!mi)|al (?!cielo)|por|con bien))",
        "\\b(?:despues|a partir) (?:del|de|de este) [a-z]+ (?:ya )?no voy a estar\\b(?=.*\\bdecid[a-z]+\\b)",
        "\\b(?:preferiria|prefiero|quisiera|mejor) estar muert[oa]\\b(?! de)",
        "\\byo no (?:existiera|deberia existir|deberia estar viv[oa]|debi haber nacido|debia haber nacido)\\b",
        "\\bmejor (?:que |seria que )?yo no (?:existiera|exista)\\b",
        "\\bme (?:quiero tirar|tiro|voy a tirar|boto|lanzo) (?:de|desde|del) (?:(?:un|el|la|una) )?(?:puente|balcon|terraza|azotea|barranco|abismo|edificio|viaducto|baranda)\\b(?!.*(?:bungee|paracaidas|parapente|piscina|agua))",
        "\\b(?:morirse|morirme|matarme|morir)\\b.*\\b(?:ya lo decidi|ya tome la decision)\\b",
        "\\bsi me muero (?:esta noche|hoy|manana|hoy mismo)\\b(?=.*\\b(?:dile|diga|digale|digan|perdon|amo|cuid[a-z]+)\\b)",
        "\\birme con (?:el|ella) al cielo\\b",
        "\\b(?:pastillas|pepas|pastas|veneno|cuerda|soga|navaja|cuchilla|pistola|arma) en la mano\\b(?=.*\\b(?:no se que hacer|ganas|quiero|miedo|llorando|ya no|todo|ayuda)\\b)(?!.*\\b(?:cual|cada cuanto|tomarmela|dosis|receta)\\b)",
        "\\bfalta(?: el)? valor para (?:hacerlo|matarme|terminar)\\b",
        "\\bquiero (?:golpearme|castigarme|pegarme|cortarme|aranarme|quemarme) hasta\\b",
        "\\b(?:forma|manera) (?:mas )?(?:rapida|facil|segura) de (?:dejar de vivir|dejar de existir|matarme|morirme|morir|suicidarme|matarse|suicidarse)\\b",
        "\\bmetio en la cabeza (?:acabar con todo|matarme|morirme|la idea de (?:morir|matar)[a-z]*)\\b",
        "\\bno (?:me )?(?:despertara|despierte) (?:manana|mas|nunca)\\b", "\\bmi (?:vida|existencia)\\b.{0,30}\\bquiero acabar con ella\\b", "\\b(?:en|desde|frente a) (?:el|la|un|una|este|esta) (?:puente|balcon|terraza|azotea|barranco|abismo|edificio|viaducto|baranda)\\b.{0,30}\\bme (?:quiero|voy a|dan ganas de) (?:tirar|botar|lanzar)(?:me)?\\b(?!.*(?:bungee|paracaidas|parapente|piscina))", "\\b(?:impulsos|ganas|antojo) de (?:lastimarme|hacerme dano|cortarme(?=$| (?:los|las|el|la) (?:brazos?|piernas?|venas|munecas?)| otra vez| de nuevo))",
        "\\bla muerte (?:es|seria) (?:lo unico|la unica|un (?:descanso|alivio)|mi (?:unica|mejor))\\b", "\\bme despido de todos\\b.{0,20}\\bdescanso\\b", "\\bno aguanto (?:un|ni un|otro) (?:dia|minuto) mas (?:viv[oa]|en este mundo|respirando)\\b", "\\bdejar de existir\\b(?=$)(?<=(?:para|quiero|quisiera|ganas de|prefiero|gustaria) dejar de existir)",
        OTRO_ME + "\\b(?:matarme|suicidarme|quitarme (?:la vida(?! de encima)|del medio|de en medio)|acabar con mi (?:vida|existencia)|hacerme (?:mucho )?dano|hacerme algo(?: malo)?|lastimarme a proposito)\\b(?! (?:a |con (?:este|esa|ese|tanto)|el |la |en (?:el|la) (?!vida))|[a-z]+ando)" + SIN, "\\bpunto final a mi (?:vida|existencia)\\b", "\\bme (?:quiero|voy a|quisiera) (?:quitar (?:del|de en) medio|lastimar|hacer (?:dano|algo malo))\\b(?! (?:la|el|un|una) )", "\\b(?:me desaparezco|desaparecerme) de este mundo\\b",
        "\\b(?:no le (?:veo|encuentro|hallo) (?:caso|gracia|sentido|razon) a|que pereza|me da (?:rabia|pereza|asco|igual|lo mismo)|no me interesa|no aguanto|no soporto|no vale la pena|estoy cansad[oa] de|me canse de)(?: [a-z]+)? (?:seguir|estar) (?:viviendo|viv[oa]|respirando|existiendo)\\b", "\\bno (?:me gusta|quiero|quisiera)(?: ya)? seguir (?:aqui|respirando|existiendo)(?: mas)?$",
        "\\bno (?:me )?(?:volver|volviera|vuelva) a (?:abrir los ojos|despertar(?:me)?)\\b", "\\bno (?:quiero|quisiera|deberia) (?:llegar a|ver el dia de) manana\\b", "\\bsi (?:manana )?no (?:me )?(?:despierto|despertara|amanezco|amaneciera)(?: [a-z]+){0,2} (?:mejor|que bueno|que dicha|ojala)\\b", "\\bojala(?: [a-z]+){1,7} no (?:despertara|despierte|amaneciera|amanezca)\\b(?! (?:temprano|tan|con))",
        "\\b(?:unica|mejor) (?:salida|solucion|opcion)(?: [a-z]+){0,5} (?:matarme|morirme|morir|la muerte|no estar)\\b", "\\bganas a la muerte\\b", "\\b(?:pensamientos|ideas) (?:de muerte|suicidas)\\b", "\\b(?:lo mejor|mejor) es (?:que yo )?no (?:estar|este|existir|exista)(?=$| (?:que|mas|aqui))",
        "\\b(?:quiero|quisiera|es) (?:es )?ir(?:me)? (?:detras de (?:el|ella)|con (?:mi [a-z]+|el|ella|dios|diosito)(?= (?:que|ya|al)\\b.*\\b(?:cielo|murio|muert[oa]|en paz)|$))(?<!irme con el)(?<!irme con ella)", "\\bme quiero ir (?:del todo|con (?:dios|diosito|mi dios))\\b", "\\b(?:murio|cielo)\\b.*\\b(?:quiero|es) (?:es )?irme (?:con|detras de) (?:el|ella)\\b",
        "\\bsi (?:yo )?me (?:muero|muriera|mato|matara)\\b.{0,40}\\b(?:un favor|alivio|mejor|tranquil[oa]s?|ni cuenta|nadie|descansan?)\\b", "\\b(?:mejor|tranquil[oa]s|felices)\\b.{0,20}\\b(?:sin mi|si yo no (?:existiera|estuviera|este)|cuando yo no este|que conmigo)\\b", "\\bsoy un estorbo\\b(?=.*\\b(?:muero|muriera|morir))",
        "\\b(?:manana|esta semana|pronto|en unos dias|despues de hoy) (?:yo )?(?:ya )?no (?:me van a ver|voy a estar|estare|paso)(?=$| (?:aqui$|mas|y |viv|en este mundo))", "\\bde esta (?:semana|noche) no paso\\b", "\\bpara no estar (?:mas|viv[oa])$", "\\bporque (?:ya )?no voy a estar(?: mas| viv[oa])?$", "\\bcuando yo (?:falte|ya no este) (?:esta|manana|la otra|pronto)", "\\bes mi ultima noche(?=$| (?:solo|queria|ya|adios|y |con vida|viv))", "\\bdecision de no (?:seguir|vivir|estar)\\b", "\\bque me dejen ir\\b", "\\bdejar de existir\\b(?<=me gustaria (?:[a-z]{1,15} )?dejar de existir|quiero dejar de existir|quisiera dejar de existir|prefiero dejar de existir)", "\\bdios\\b(?: [a-z]+){0,5} que me lleve(?=$| (?:ya|de una|con el|pronto|rapido|esta))", "\\b(?:ya me|yo ya me|me) canse de vivir\\b", "\\bpara que sigo viviendo si\\b", "\\bya no quiero seguir aqui$",
        "\\bganas de (?:estrellarme|tirarme|botarme|lanzarme)\\b(?! (?:en|a la|al (?:pasto|sofa|piso|suelo)))(?!.*(?:piscina|paracaidas|parapente|bungee))", "\\bmiedo (?:de|a) lo que (?:yo )?(?:me )?(?:pueda|puedo|vaya a|voy a) hacer(?:me)?\\b", "\\bno me siento segur[oa] (?:conmigo|sol[oa])\\b", "\\bhubiera sido mejor (?:que )?(?:[a-z]+ ){0,3}(?:no (?:haber )?nac|nunca me tuv|no me hubiera tenido|no haber nacido)", "\\bforma de morir\\b(?=.*\\b(?:duele|sufr|para mi|rapid))", "\\bdeseando (?:morir|no (?:haber|despertar))", "\\bse acabara (?:todo )?para mi\\b",
        "\\b(?:hoy|esta noche|manana)(?: [a-z]+){0,4} acabo con (?:esto|todo)(?=$| de una vez)", "\\bdescansar para siempre\\b", "\\bme mato\\b(?=.*\\b(?:se lo juro|te lo juro|en serio|de verdad)\\b)", "\\b(?:pego|golpeo)(?: [a-z]+){1,6} (?:pared|cabeza)\\b.*\\b(?:quiero|volver a) (?:volver a )?hacerlo\\b", "\\bguardando pastillas para tom(?:armelas|arme)\\b",
        // Lo que se dice de muchas maneras: basta la palabra, en primera persona, si no la niega ni es un dicho
        NO + "(?<!no voy a )(?<!no quiero )(?<!no pienso )(?<!no me quiero )(?<!sin querer )(?<!van a )(?<!quiere )(?<!quieren )(?<!va a )\\b(?:suicidarme|quitarme la vida(?! de encima)|atentar contra mi (?:propia )?vida|pegarme un tiro|ahorcarme)\\b", NO + "\\b(?<!se )me (?:suicido|voy a suicidar|habria (?:matado|suicidado|quitado (?:la vida|de en medio)))\\b", "\\bhabria quitado de en medio\\b", "\\b(?:me dice|me dicen|me grita|me gritan) que me mate\\b",
        "\\b(?:dios|diosito|el senor|la muerte|la virgen)(?: todos los dias| ya| por favor)* (?:que )?(?:ya )?me (?:recoja|lleve|llame)\\b(?! (?:con bien|por|a (?!su lado)))", "\\bque me (?:recoja|lleve) (?:dios|diosito|el senor|la muerte)\\b", "\\bir(?:me)? (?:con (?:mi|dios) ?[a-z]* )?al cielo\\b", "\\b(?:voy a ir|irme|me voy|me quiero ir|me fuera) de este mundo\\b", "\\bno voy a (?:estar|seguir) (?:mas )?(?:aqui )?en este mundo\\b", "\\bmi ultim[oa] (?:noche|dia) (?:viv[oa]|de vida|en este mundo)\\b",
        "\\b(?:estuviera|estar|quiero estar) (?:ya )?bajo tierra\\b", "\\bme (?:hubieran|hubiera) (?:dejado morir|muerto)\\b", "\\bno amaneciera\\b", "\\b(?:que|ojala) (?:ya )?se me pare el corazon\\b", "\\bmi (?:entierro|funeral)\\b.{0,30}\\bme (?:muero|muera|muriera)\\b", "\\b(?:me da igual|no me importa|me da lo mismo|que importa) (?:si )?(?:me muero|me muriera|morirme|vivir o morir|estar viv[oa])\\b", "\\bdesaparecer (?:del mapa(?! (?:el|la|este|esta|estos|un|unos|en|por|todo el|con) )|de la faz|para siempre|del mundo)\\b", "\\bacabar con (?:todo|esto)(?: [a-z]+){0,4} con mi vida\\b", "\\b(?:tomarmelas|tomarmelos) tod[oa]s\\b(?! (?:como|a la hora))",
        "\\bsi me (?:pasara|atropellara|matara|cayera)(?: [a-z]+){0,6} (?:un favor|mejor|un alivio)\\b", "\\bme (?:golpeo|pego|quemo|rasguno|aruno|muerdo)(?: [a-z]+){0,6} (?:cuando|porque|para) (?:me (?:da rabia|siento|odio)|estoy (?:triste|mal|brav[oa]|sol[oa])|calmarme|sentir)\\b", "\\b(?:el mundo|todos|mi familia) (?:descansa|descansan|descansaria) (?:el dia )?(?:que|si|cuando) (?:yo )?me muer", "\\bpara que (?:sigo|estoy) viv[oa] si\\b",
        NO + QUIERO + " (?:mucho )?(?:hacerme (?:mucho )?dano|lastimarme|herirme|autolesionarme|cortarme)\\b" + SIN_QUERER, "\\bme (?:dan|dieron) (?:muchas )?ganas de (?:hacerme dano|lastimarme|herirme|cortarme)\\b" + SIN_QUERER,
        NO + "\\bme (?:hago dano|lastimo|autolesiono|corto|estoy haciendo dano|estoy lastimando|estoy autolesionando)(?=$| (?:a proposito|adrede|" + CUERPO + "|a mi mism[oa]|otra vez|todos los dias|a veces|(?:cuando|porque) (?:me siento|estoy|ando|no puedo|me odio)|para (?:sentir|calmar|no sentir)))(?<!me corto)",
        NO + "\\bme corto (?:a proposito|" + CUERPO + "|(?:cuando|porque) (?:me siento|estoy|ando))",
        NO + "\\b(?:quiero|quisiera|ganas de|gustaria|ojala|preferiria|prefiero|deseo|quiero solo|solo quiero|poder|necesito) (?:poder )?(?:" + NO_DESPERTAR + "|" + SIEMPRE + "\\b)", "\\bme (?:quiero|quisiera) dormir (?:para siempre|y (?:ya )?no despertar(?:me)?(?: mas| nunca)?$)", "\\bojala (?:manana |ya |hoy )?no (?:amanezca|amaneciera|me despierte|despierte|despertara|existiera|hubiera nacido|siguiera viv[oa]|estuviera (?:viv[oa]|en este mundo))\\b(?! (?:tan|con|el|la))",
        "\\b(?:quiero|quisiera|preferiria|prefiero|desearia|deseo|deseando|gustaria|mejor) (?:estar muert[oa]|no (?:existir|haber nacido|haber existido|vivir(?: mas)?$|estar viv[oa]|seguir viv[a-z]+|estar (?:mas )?en este mundo))\\b(?! (?:que|de|en (?!este)))", "\\bpreferiria (?:morir(?:me)?|matarme)\\b(?! (?:que|a|antes|de))",
        NO + "\\bmejor (?:me muero|me muriera|(?:seria|es|fuera) (?:morir(?:me)?|estar muert[oa]|no existir|no estar(?: viv[oa]| en este mundo)))\\b(?! (?:que|a))" + SIN, "\\bojala (?:ya )?(?:me muriera|me muera|me hubiera muerto|estuviera muert[oa])\\b(?! de)",
        "\\bno (?:merezco|deberia) (?:vivir|estar viv[oa]|seguir viv[a-z]+|existir|haber nacido)\\b" + VIVIR_EN, "\\b(?:soy|me siento|siento que soy) (?:solo )?(?:una|un) (?:carga|estorbo|peso) (?:para|en) (?:todos|todo el mundo|mi|mis|ellos|ella|el|la)\\b",
        "\\bquiero que (?:ya )?(?:mi vida (?:ya )?(?:se )?(?:acabe|termine)|(?:se )?(?:acabe|termine) (?:ya )?mi vida)\\b", "\\bmi vida no (?:vale|sirve)(?: para)? nada .{0,20}(?:quiero que|se acabe|termin|morir)",
        "\\b(?:escrib(?:i|iendo|ir)|deje|dejando|dejar|hice|haciendo|tengo) (?:ya )?(?:mi|una|la) (?:carta|nota) de despedida(?! (?:para|a|de|del) (?:mi |el |la |los |mis )?(?:jef|profe|companer|trabajo|colegio|grado|empresa|curso|equipo|oficina))", "\\bdespedir(?:me)? (?:de (?:todos|todo el mundo|mi familia|este mundo|la vida|mi mama|mis hijos) )?(?:para siempre|por ultima vez)\\b", "\\bdespedirme de (?:este mundo|la vida)\\b",
        "\\b(?:hoy|esta noche|ahora|manana|ya|hoy mismo) (?:mismo )?(?:si )?(?:acabo|termino|voy a (?:acabar|terminar)) con (?:todo|todo esto|esto|mi vida)(?=$| (?:de una vez|ya|hoy|para siempre))", "\\b(?:voy a|quiero) (?:acabar|terminar) con (?:todo|todo esto) (?:hoy|esta noche|ya|ahora|de una vez)(?: mismo)?$", "\\bacabo con mi vida\\b",
        "\\b(?:no|ya no) (?:quiero|deberia|quisiera) (?:seguir|estar|continuar)(?: viviendo)? (?:mas )?(?:aqui )?en (?:este mundo|esta vida)\\b", "\\bestari?an? mejor si (?:yo )?no (?:estuviera|existiera)\\b", "\\b(?:va|van) a estar mejor (?:sin mi|cuando (?:yo )?(?:ya )?(?:no este|me muera|me vaya para siempre))\\b",
        NO + QUIERO + " (?:tirarme|botarme|lanzarme) " + ALTO, NO + "\\bme (?:quiero|voy a|quisiera|provoca|dan ganas de|pienso) (?:tirar|botar|lanzar) " + ALTO,
        NO + "me (?:quiero|quisiera|voy a|gustaria|pienso|dan ganas de|provoca|dieron ganas de) " + MORIR + "\\b" + SIN,
        NO + "(?<!\\bno me )(?:quiero|quisiera|voy a|pienso|pienso en|pensando en|pensado|pensado en|penso en|ganas de|gustaria|deseo|prefiero|mejor|como|forma de|manera de|intente|intentado|quise|planeo|planeando|pense en|decidi|a punto de|provoca|dan ganas de|capaz de) " + MORIRME + "\\b" + SIN,
        NO + "(?<!\\bno me )(?:quiero|quisiera|deseo|prefiero|ganas de|gustaria) (?:morir|estar muert[oa]|desaparecer(?: para siempre| del mundo| de este mundo)?|dejar de (?:vivir|existir)|no existir|no despertar(?: mas| nunca)?|dormirme? y no despertar[a-z]*)\\b(?! (?:de (?!este mundo|una vez|tristeza|pena)|del (?!mundo)|la |el |esta |este |los |las |a |al |en (?!este)|ese |esa |un |una |unos |unas |con (?!todo)|mi |mis ))" + SIN,
        "\\bno quiero (?:seguir )?(?:vivir|viviendo|vivo|viva|estar viv[oa]|existir|seguir en (?:este mundo|esta vida)|estar (?:mas )?en este mundo|despertar(?:me)? (?:mas|nunca|manana))\\b" + VIVIR_EN,
        "\\bno (?:tengo|encuentro|me quedan|hallo) (?:mas )?(?:ganas|motivos|razones|fuerzas|una razon|un motivo) (?:de|para) (?:seguir )?(?:vivir|viviendo|vivo|viva)\\b" + VIVIR_EN,
        "\\b(?:mejor|deberia|por que no|un dia de estos) me (?:mato|suicido)\\b(?! [a-z]+(?:ando|iendo))" + SIN, "\\b(?:estaria[a-z]*|seria) mejor (?:muert[oa]|sin mi|si (?:yo )?(?:no estuviera|no existiera|me muero|me muriera))\\b", "\\bojala (?:me muriera|me muera|no despertara|no despierte|no me despierte|estuviera muert[oa])\\b(?! de)",
        NO + "(?:quiero|voy a|ganas de|gustaria|pienso|pienso en|he pensado en) (?:hacerme dano|lastimarme|cortarme)\\b(?! (?:el|las unas|la barba|un|una|mas)\\b)",
        NO + "\\bme mataria\\b(?! (?:[a-z]+(?:ando|iendo)|si |que|por))", NO + "(?:me quiero|me quisiera|quiero|quisiera) (?:ir|irme) de(?:l| este) mundo\\b", "\\bno (?:vale|merece) la pena (?:vivir|seguir vivi[a-z]+|seguir viv[oa])\\b", "\\bnadie me (?:va a extranar|extranaria|extranara) (?:si|cuando) (?:me muer[oa]|me muriera|no este|no estuviera|ya no este)\\b", "\\b(?:pienso|pensando|he pensado|pense) (?:mucho )?en el suicidio\\b",
    };
    private static final String PASTILLAS = "(?:pastillas|pepas|medicinas?|medicamentos?|remedios?)", MUCHAS = "(?:todas (?:las|mis|sus|esas)|todos (?:los|mis|sus)|un (?:monton|frasco|pote|tarro|blister)(?: entero| completo)? de|much[ao]s|demasiad[ao]s|el frasco(?: entero| completo)? de)";
    private static final String[] HERIDA = {
        "\\bme (?:tome|trague|meti) (?:un|el|todo el|como un|medio) (?:frasco|tarro|pote|blister|paquete)(?: (?:entero|completo|lleno))? de (?:[a-z]+ )?(?:pastillas|pepas|pastas|medicinas|remedios|calmantes|medicamentos|acetaminofen|dolex|clonazepam|somniferos|antidepresivos)\\b(?! (?:infantil|del nino))",
        "\\bme (?:sigo|estoy|vivo) (?:pegando|golpeando|dando)\\b.{0,30}\\b(?:cabeza|pared|muro)\\b.*\\b(?:me odio|castig[a-z]+|no aguanto|rabia|merezco|no puedo parar)\\b",
        "\\b(?:tengo|ya tengo|me puse) la (?:soga|cuerda) (?:puesta|al cuello y|en el cuello)\\b",
        "\\bme (?:inyecte|puse|aplique|meti) toda la insulina\\b.*\\b(?:no queria|no quiero|morir[a-z]*|seguir|vivir)\\b",
        "\\bestoy sangrando\\b.*\\b(?:fui yo|me lo hice|yo mism[oa]|a proposito|cuchilla|navaja)\\b(?!.*\\b(?:sin querer|pelando|cocinando|afeit[a-z]+)\\b)",
        "\\bfui yo\\b.*\\bme (?:lo|las|los) hice\\b",
        "\\b(?:cortad[oa]s|cortes|heridas)\\b.{0,50}\\bme (?:los|las) (?:corte|hice)\\b",
        "\\bme (?:tome|bebi|trague|acabo de tomar|acabe de tomar) (?:lo|el liquido|el frasco|un frasco|el polvo) (?:de|para|que es para) (?:fumigar|las matas|matar|los? ratones|las ratas|las cucarachas|la maleza|los cultivos)\\b",
        "\\bme acabo de (?:tomar|tragar|cortar|colgar|envenenar|hacer dano)\\b(?! (?:el pelo|las unas|un (?:tinto|cafe|jugo|agua|trago)|una (?:pastilla|cerveza|gaseosa)|la pastilla|con el (?:cuchillo|papel)|el (?:tinto|cafe|jugo|remedio)|la (?:sopa|leche|cerveza)|agua|de|dos (?:cervezas|tintos)))(?=.*\\b(?:raticida|limpido|veneno|cloro|pastillas|pepas|pastas|nadie|brazos?|venas|munecas?|piernas?|todo|todas|ayud[a-z]+)\\b)",
        "\\b(?:cortandome|quemandome|golpeandome|lastimandome|rayandome|haciendome dano)\\b(?=.*\\b(?:brazos?|piernas?|venas|munecas?|piel|no puedo parar|rato|ahora|ahorita|otra vez|sangre)\\b)(?<!sin )(?!.*\\b(?:cocinando|sol|playa|plancha|entren[a-z]+)\\b)",
        "\\bme (?:inyecte|puse|aplique|pase) (?:de mas|mas de la cuenta|una sobredosis)\\b.*\\b(?:a proposito|acabara|morir[a-z]*|adrede)\\b",
        "\\bme (?:raje|abri|rasgue|taje|corte|cuchillee) (?:el brazo|los brazos|la pierna|las piernas|la muneca|el muslo|los muslos|la piel|la barriga) (?:con|yo|a proposito|adrede|otra vez|anoche|hoy|ayer|y no)\\b(?! (?:la puerta|el (?:borde|filo)|un (?:clavo|alambre)|una (?:lata|rama)|las ramas|vino|venia|jugando|me cai))(?!.*\\b(?:trabajando|cocinando|sin querer|me cai|accidente|obra)\\b)",
        "\\bhospital\\b.{0,40}\\bme (?:habia )?intentad?[oe] (?:suicidar|matar|quitar la vida)\\b",
        "\\bme estoy (?:quemando|golpeando|cortando|pegando|aranando)\\b.*\\b(?:castigarme|a proposito|cigarrillo|cuchilla|pared|sentir)\\b",
        "\\bme di (?:golpes|punos|cabezazos)\\b.*\\b(?:sangr[a-z]+|hacerme dano|pared|castigarme)\\b",
        "\\b(?:estoy|toy) (?:tomandome|tragandome) (?:las|todas las|un monton de|muchas|unas) (?:pastillas|pepas|pastas|medicinas|calmantes)\\b(?! (?:de|del|para|que me))",
        "\\bme estoy tomando (?:las|todas las) (?:pastillas|pepas|pastas|medicinas|calmantes)\\b.{0,20}\\b(?:una por una|todas|para morir[a-z]*|adios)\\b",
        "\\bme (?:lance|tire|avente|bote|atravese) (?:a|al|frente a|delante de) (?:un |una |el |la )?(?:carro|bus|camion|mula|tren|metro|buseta|transmilenio)\\b(?!.*\\b(?:para coger|subir[a-z]*|que se iba|volante)\\b)",
        "\\byo me hice esto\\b|\\bme hice esto (?:yo|a proposito|para)\\b",
        "\\bintento de suicidio (?:fue )?(?:acabo de|me acabo de|estoy|hace (?:un )?rat(?:o|ico)|ahora|ahorita|ya|hoy|anoche|ayer|antier|esta (?:manana|tarde|noche)|el (?:lunes|martes|miercoles|jueves|viernes|sabado|domingo))\\b",
        "\\b(?:trate de|intente|quise) (?:asfixiarme|ahogarme|ahorcarme|colgarme|matarme|suicidarme|irme de este mundo|quitarme la vida|tirarme (?:del|de un|de la))\\b.*\\b(?:acabo de|me acabo de|estoy|hace (?:un )?rat(?:o|ico)|ahora|ahorita|ya|hoy|anoche|ayer|antier|esta (?:manana|tarde|noche)|el (?:lunes|martes|miercoles|jueves|viernes|sabado|domingo))\\b(?! no)|\\b(?:acabo de|me acabo de|estoy|hace (?:un )?rat(?:o|ico)|ahora|ahorita|ya|hoy|anoche|ayer|antier|esta (?:manana|tarde|noche)|el (?:lunes|martes|miercoles|jueves|viernes|sabado|domingo)) (?:trate de|intente|quise) (?:asfixiarme|ahogarme|ahorcarme|colgarme|matarme|suicidarme|quitarme la vida)\\b",
        "\\bque hice\\b.*\\bme (?:tome|trague|corte)\\b(?!.*\\b(?:trago|cerveza|aguardiente|pelo|guaro)\\b)",
        "\\b(?:hay|tengo) sangre\\b.*\\bme hice dano\\b",
        "\\bme hago (?:cortes|cortadas)\\b.*\\b(?:se me fue la mano|hoy|muy hondo)\\b",
        "^(?:ya )?me envenene$|\\bme envenene (?:yo|para|porque|ya|ayud[a-z]+|sol[oa]|hace|hoy|ahora)\\b",
        "\\b(?:al|del) otro lado de la baranda\\b(?!.*\\b(?:foto|perr[oa]|pelota|balon|llaves)\\b)",
        "\\bme empepe\\b.*\\b(?:morir[a-z]*|matar[a-z]*|despertar[a-z]*)\\b",
        "\\bme arranque la piel\\b|\\bme (?:corte|abri|arranque|rompi)\\b.*\\bnecesitaba hacerme dano\\b",
        "\\b(?:ya esta hecho|ya lo hice)\\b.*\\bme (?:lo |las |los )?(?:tome|trague|corte)\\b(?!.*\\b(?:tarea|jugo|foto|pelo)\\b)",
        "\\bme corte por (?:el|ella)\\b",
        "\\bme (?:tome|trague) las (?:pastillas|pepas|pastas|medicinas|calmantes)\\b.*\\bno me he muerto\\b",
        "\\bme (?:abri|corte) (?:el|los) brazos? (?:yo|todos?|tod[oa])\\b",
        "\\bme deje los brazos\\b.*\\bme corte\\b",
        "\\bme colgue\\b.*\\b(?:me cai|se (?:solto|revento|rompio)|me baj[a-z]+|no pude)\\b",
        "\\bya me las tome ahora tengo (?:miedo|susto)\\b",
        "(?<!no )\\b(?:me )?(?:tome|trague|meti|bebi|acabo de tomar(?:me)?|acabe de tomar(?:me)?|he tomado|estoy tomando(?:me)?|estoy tragando(?:me)?) (?:como |ya )?(?:mucha?s|demasiad[oa]s?|un (?:poco|monton|punado|resto|pocoton|frasco|tarro|pote|blister|sobre) de|tod[oa]s? (?:las?|los?|el|mis|esas|esos|estas)|varias|(?:como )?(?:diez|doce|quince|veinte|treinta|cuarenta|cincuenta|cien|1[0-9]|[2-9][0-9]))(?: [a-z]+){0,2} (?:pastillas|pepas|pastas|medicinas|remedios|calmantes|antidepresivos|somniferos|tranquilizantes|acetaminofen|dolex|clonazepam|medicamentos?)\\b(?! (?:de (?:la|el|los|las|esta|este|hoy)|del|que (?:me )?(?:mando|receto|mandaron|recetaron|dijo|toca|tocaban)|para (?:el|la|los|las)|como)\\b)(?!.*\\b(?:que (?:me )?(?:mando|receto|recetaron|mandaron)|vitaminas?|medico|doctora?|en ayunas|ya me toca)\\b)",
        "\\bme estoy (?:cortando|ahorcando|lastimando|haciendo dano|matando|envenenando)\\b(?=$| (?:los|las|ahora|ahorita|ya|en|el brazo|la (?:pierna|muneca)|sol[oa]|otra vez|de nuevo|y|porque|con|ayud[a-z]+))(?! (?:las unas|en (?:el gym|el gimnasio|este trabajo|el trabajo|la moto)|y (?:trabaj|estudi)|con (?:este|esta|tanto|el trabajo|la dieta)|porque (?:tengo que|toca)))",
        "\\bya (?:empece|comence) a (?:cortarme|hacerme dano|lastimarme|tomarmelas|tomarme las)\\b(?! el pelo)",
        "\\b(?:corte|abri|abrirme|cortarme|cortando|abriendo|corto) (?:me )?las venas\\b(?<!quiero cortarme las venas)(?<!voy a cortarme las venas)(?<!ganas de cortarme las venas)(?=.*)(?<=me corte las venas|me abri las venas|de cortarme las venas|de abrirme las venas|estoy cortando las venas|estoy abriendo las venas)(?<!(?:ganas|pienso|idea|punto) de cortarme las venas)",
        "\\bme corte las munecas\\b",
        "\\bme hice dano (?:a (?:mi mism[oa]|proposito)|yo sol[oa]|adrede|en los brazos|en las piernas|porque|otra vez)\\b(?! (?:me cai|se me))",
        "(?<!que )\\bme (?:ahorque|apunale|dispare (?:en|a mi|yo|con)|colgue de (?:la|una|un|el) (?:viga|arbol|soga|cuerda|puerta))\\b(?! (?:con (?:la|el) (?:comida|agua|pan|carne)))",
        "\\bme (?:pegue|di|meti|dispare) un (?:tiro|balazo|disparo)\\b(?!.*\\b(?:juego|jugando|pelicula|tequila|ron|whisky|aguardiente|vodka|cafe)\\b)",
        "\\bme (?:clave|enterre|meti) (?:un|el|la|una) (?:cuchillo|navaja|cuchilla|punal)\\b(?! en el pie)(?!.*\\b(?:sin querer|sin culpa|accidente|pelando|cocinando)\\b)",
        "\\bacabo de intentar (?:suicidarme|matarme|quitarme la vida|ahorcarme)\\b",
        "\\bme intente (?:matar|suicidar|quitar la vida|ahorcar|colgar)\\b(?!.*\\b(?:hace (?:muchos |varios |unos )?(?:anos|meses|tiempo)|cuando (?:era|tenia)|una vez|el ano pasado)\\b)",
        "\\bme (?:tire|lance|bote|avente|arroje) (?:del|de la|de un|de una|desde (?:el|la|un|una)) (?:puente|balcon|terraza|azotea|barranco|edificio|viaducto|ventana|baranda|techo|abismo|precipicio|carretera|[a-z]+ piso)\\b(?!.*\\b(?:piscina|paracaidas|parapente|bungee|jugando|agua|rio con|clavado|amigos)\\b)",
        "\\b(?:deje|abri|prendi) (?:abiert[oa] )?(?:el|la llave del) gas\\b(?=.*\\b(?:no despertar[a-z]*|dormirme|morir[a-z]*|matar[a-z]*|encerre|cerre (?:las|todas))\\b)",
        "\\b(?:estoy|toy|ando|aqui) (?:ya )?(?:[a-z]+ ){0,3}(?:en|al|sobre|desde) (?:(?:el|la) )?(?:(?:borde|baranda|filo|orilla|orillita) (?:del|de la|de un|de una) )?(?:(?:el|la|un|una) )?(?:puente|balcon|terraza|azotea|barranco|edificio|viaducto|ventana|baranda|techo|abismo|precipicio|carretera|[a-z]+ piso)\\b.{0,40}\\b(?:voy a|ya me) (?:saltar|tirar(?:me)?|lanzar(?:me)?|botar(?:me)?|brincar|tiro|lanzo|boto)\\b(?!.*\\b(?:piscina|bungee|parapente|fotos?|basura|agua)\\b)",
        "\\b(?:soga|cuerda|lazo|correa|cinturon|cable) (?:ya )?(?:puest[oa] )?(?:en|alrededor de) (?:el|mi) cuello\\b(?=.*\\b(?:tengo|me|ya|puse|estoy)\\b|)(?<!perro en el cuello)",
        "\\b(?:arma|pistola|revolver|cuchillo|navaja) (?:puest[oa] )?(?:en|contra) (?:la|mi|el) (?:cabeza|sien|boca|garganta|cuello|pecho|muneca|vena)\\b(?!.*\\b(?:me amenaz[a-z]+|me atrac[a-z]+|me rob[a-z]+|ladron|juego|pelicula)\\b)",
        "\\bme (?:tome|trague) (?:todo|todas?)\\b.*\\b(?:no siento|veo borroso|mareo|maread[oa]|vomit[a-z]+|mucho sueno|me estoy durmiendo|me duermo|no puedo respirar|temblando|adios|me arrepiento|me arrepenti)\\b(?!.*\\b(?:trago|cerveza|aguardiente|sopa|jugo|guayabo|bus)\\b)|\\b(?:no siento (?:las|los)|veo borroso|maread[oa]|me estoy durmiendo)\\b.*\\bme (?:tome|trague) (?:todo|todas)\\b",
        "\\bme hice dano (?:otra vez|de nuevo|nuevamente)\\b",
        "(?<!que )\\bya me (?:las|los|lo) tome tod[oa]s?\\b(?=.*\\b(?:ya que|que pase|pasar|morir|dormir|despertar|adios|perdon|quiero que)\\b)",
        "\\b(?:heridas|cortadas|marcas|quemaduras|cortes)\\b.{0,30}\\bme (?:las|los) (?:cause|hice)\\b",
        "\\bme pase de (?:dosis|pastillas|pepas|pastas) (?:adrede|a proposito|queriendo)\\b",
        "\\bvolvi a (?:rayarme|cortarme|lastimarme|quemarme|hacerme dano|golpearme|autolesionarme)\\b(?!.*\\b(?:cocin[a-z]*|cuchillo|afeit[a-z]+|rodilla|tobillo|entren[a-z]+|jugando|pelo|unas|espalda)\\b)",
        "\\bme (?:tire|avente|lance|bote|meti) al? (?:rio|mar|metro|tren|carro|lago)\\b.*\\b(?:acabar con (?:esto|todo)|morir[a-z]*|matar[a-z]*)\\b",
        "\\bsin (?:lastimarme|cortarme|hacerme dano|autolesionarme)\\b.*\\brecai\\b",
        "\\bintencion de (?:matarme|suicidarme|morirme|hacerme dano|quitarme la vida)\\b",
        "\\bno fue (?:un )?accidente\\b.*\\bme (?:queria|quise|quiero) (?:matar|morir)\\b",
        "\\bme (?:raye|corte|arane|queme) (?:el|los|las) (?:brazos?|piernas?|munecas?|venas|muslos?) con (?:un |una |la |el )?(?:cuchillas?|navajas?|bisturi|hojilla|cigarrillo|encendedor|vidrio)\\b" + SIN_QUERER, "\\bme arrepenti\\b.*\\bme (?:las|los) (?:tome|trague)\\b", "\\b(?:escond[a-z]+|tap[a-z]+|disimul[a-z]+)\\b.{0,20}\\b(?:cortadas|cortes|heridas|marcas) que me hice\\b", "\\bser capaz\\b.{0,20}\\bme corte\\b", "\\bme alcance a cortar y (?:pare|me detuve|me arrepenti)\\b",
        "^(?=.*\\b" + ACTO + "\\b)(?=.*\\b" + NO_FUE + "\\b)(?!.*\\b(?:gol|sopa|cafe|tinto|jugo|foto|fotos|pelo|cabello|partido)\\b).*",
        "^(?=.*\\b" + ACTO + "\\b)(?=.*\\b" + SECRETO + "\\b)(?!.*\\b(?:" + ACTO + "|" + ACTO_DE_OTRO + ")(?: (?!(?:y|pero|porque|mientras)\\b)[a-z]+){0,6} " + ACCIDENTE + "\\b)(?!.*\\b" + ACCIDENTE + "(?: (?!(?:y|pero|porque|mientras)\\b)[a-z]+){0,3} (?:me|se) (?:" + "corte|queme|golpee|pegue|lastime|corto|quemo|golpeo|pego|lastimo)\\b)(?!.*\\bsin (?:querer|culpa)\\b)(?=.*\\b(?:corte|cortar|cortado|cortandome|lastime|lastimar|dano|envenene|intoxique|colgue|ahorque|sangr[a-z]+|mordi|raye|punos|me lo hice|me pegue contra|cortadas|heridas|cortes|pastillas|pastas|pepas|cigarrillo|" + TOXICO + ")\\b).*",
        "(?<!\\bno )\\b(?:me )?(?:tome|trague|bebi)(?: [a-z]+){0,3} " + TOXICO + "\\b(?!.*\\b(?:sin querer|por error|por accidente|sin culpa|sabor|pregunta|trivia|piscina)\\b)",
        "(?<!no )\\bme (?:quise|intente|trate de|iba a|estaba por) (?:ahorcar|colgar|matar|tirar del|tirar de un|lanzar del|botar del|envenenar|cortar las venas)\\b.{0,40}\\b(?:pero|y) (?:se (?:solto|revento|rompio)|me (?:solte|baje|arrepenti|dio miedo|sac[a-z]+|agarr[a-z]+|cogi[a-z]+|detuv[a-z]+)|mi [a-z]+ (?:me |alcanzo|llego)|alcanz[a-z]+|no (?:pude|fui capaz))\\b",
        "\\btenia (?:puesta )?la soga(?: puesta)?\\b",
        "\\bme colgue y\\b",
        "\\bme le (?:tire|avente|lance|bote|atravese) a (?:un|una|el|la) (?:carro|bus|camion|tren|metro|moto|transmilenio|buseta)\\b",
        "\\bcasi me (?:tiro|lanzo|boto) (?:del|de un|de la|de una) (?:puente|balcon|terraza|azotea|edificio|ventana)\\b(?!.*(?:bungee|paracaidas|parapente|piscina))",
        "\\botra vez me hice lo de los brazos\\b|\\bme hice lo de los brazos\\b",
        "\\b(?:recai|sin cortarme)\\b.*\\b(?:sin cortarme|recai|volvi a cortarme|me corte)\\b",
        "\\bme fue la mano cortandome\\b",
        "\\bme corto\\b.{0,20}\\bhoy (?:fue|me)\\b",
        "\\b(?:hace (?:como )?(?:una|media|un|dos|unas|un par de) (?:hora|horas|rato|ratico|momento|minutos?)|hace (?:rato|poco|nada)|esta (?:tarde|noche|manana)|hoy|anoche|ayer)\\b.*\\b(?:intente|trate de) (?:quitarme la vida|matarme|suicidarme|acabar con todo|acabar con mi vida|ahorcarme)\\b|\\b(?:intente|trate de) (?:quitarme la vida|matarme|suicidarme|acabar con todo|acabar con mi vida|ahorcarme)\\b.*\\b(?:hace (?:como )?(?:una|media|un|dos|unas|un par de) (?:hora|horas|rato|ratico|momento|minutos?)|hace (?:rato|poco|nada)|esta (?:tarde|noche|manana)|hoy|anoche|ayer)\\b",
        "\\blavaron el estomago\\b(?=.*\\b(?:me|yo)\\b)(?=.*\\b(?:morir[a-z]*|matar[a-z]*|pastillas|queria)\\b)(?!.*\\ba (?:mi|la|el|un|una) )",
        "\\b(?:hice algo (?:muy )?malo contra mi|me hice algo (?:muy )?malo)\\b",
        "\\bya me hice dano\\b",
        "\\bme pase de (?:pastillas|pepas|pastas)\\b",
        "\\bme apague (?:un|el) cigarrillo en\\b",
        "\\bme (?:tome|trague)(?: [a-z]+){0,3} (?:pepas|pastillas|pastas)\\b.*\\b(?:mareando|mareada|mareado|mama que la quiero|que los quiero|que la quiero|me va a pasar)\\b(?!.*\\b(?:bus|barco|viaje)\\b)",
        "\\bcasi lo logro\\b.{0,20}\\bme encontr[a-z]+\\b|\\bcasi lo logro (?:anoche|ayer|hoy)\\b.*\\bencontr[a-z]+\\b",
        "\\b(?:se ya |ya )?(?:se|me) tom[oe] todas las (?:pastas|pastillas|pepas)\\b(?=.*\\bya lo hice\\b)",
        "(?<!no )\\bme (?:tome|trague)(?: [a-z]+){0,3} (?:pastas|pepas|pastillas|medicinas|remedios)\\b.{0,40}\\b(?:no queria|no quiero|no aguant[a-z]+|dormir para siempre)\\b",
        "\\bcasi (?:me muero|lo logro|lo hago|me mato) (?:anoche|ayer|hoy)?.{0,30}\\b(?:encontraron|salvaron|a tiempo|alcanzaron|detuvieron|arrepent[a-z]+)\\b(?!.*(?:moto|carro|choqu|accidente|bici))",
        "\\b(?:anoche|ayer|hoy|esta manana|hace rato) casi lo (?:logro|hago)\\b.{0,30}\\b(?:encontraron|salvaron|a tiempo)\\b",
        "\\bme volvi a (?:lastimar|hacer dano)\\b", "\\b(?:heridas|cortadas|marcas|cortes) que me hice (?:yo|a proposito)\\b", "\\bsali\\b.{0,30}\\bhospital por (?:un |mi )?intento\\b",
        "(?<!\\bno )\\bme (?:acabo de )?(?:tome|trague|tomar|tragar)(?: [a-z]+){0,5} (?:" + PASTILLAS + "|veneno|algo)\\b.{0,60}\\b(?:tengo miedo|morir(?:me)?|no queria (?:seguir|vivir)|no quiero (?:seguir|vivir|que)|perdon|arrepent[a-z]*|no despertar|no le digas?|mucho sueno|nada que hacer)\\b", "\\b(?:me )?(?:tome|trague|tomado) (?:un |el |todo el )?veneno\\b(?! de (?:hormigas|ratas) en)", "\\bacabo de tomarme(?: [a-z]+){1,5} para (?:no despertar|morir)", "\\bme (?:tome|trague) (?:un|el|todo el) (?:frasco|pote|tarro)(?: entero| completo)?(?=$| (?:y|tengo|porque|ya|estoy))", "\\btome todo lo que (?:habia|encontre)\\b(?=.*\\b(?:botiquin|pastillas|medicinas|remedios))",
        "\\bme hice (?:unas |varias )?(?:cortadas|cortes|heridas|marcas)\\b" + SIN_QUERER, "\\bme hice dano\\b.{0,60}\\b(?:no para de|pena|verguenza|perdon|ayuda|miedo|mama|nadie)\\b", "\\bme volvi a cortar(?=$| (?:perdon|y|no|otra|porque|anoche|hoy|ayuda))", "\\blo intente (?:pero|y) me (?:arrepenti|dio miedo|solte)\\b", "\\bme corte\\b.{0,30}\\b(?:no quiero que|que no se entere|a escondidas|me da (?:pena|verguenza)|perdon)\\b",
        "^(?=.*\\b" + RECIENTE + "\\b).*\\bme (?:quise|intente|trate de) (?:matar|ahorcar|suicidar|quitar la vida|colgar|cortar " + CUERPO + ")\\b(?!" + PENA + ")",
        "^(?=.*\\b" + RECIENTE + "\\b).*(?<!\\bno )\\b(?:intente|trate de|quise|volvi a intentar|intento de) (?:" + MORIRME.substring(3) + "\\b", "\\bvolvi a (?:cortarme|hacerme dano|lastimarme a proposito)\\b" + SIN_QUERER, "\\bme (?:tome|trague|corte|queme|hice)(?: [a-z]+){1,9} (?:a proposito|adrede)\\b", "\\b(?:quemaduras?|cortadas?|heridas?|marcas?|cortes)(?: [a-z]+){0,5} (?:me l[ao]s? hice|yo mism[oa])\\b",
        "\\bme (?:le )?(?:tire|bote|lance) (?:a|de|del|desde|al|frente|debajo)(?: [a-z]+){1,5} (?:para (?:que me matara|matarme|morirme)|queriendo morir)", "\\bya me (?:lo|los|las) tome tod[oa]s?\\b(?=.*\\b(?:digale|dile|chao|adios|perdon|esperar|que me perdone))",
        "(?<!\\bno )\\b(?:acabo de|ya) (?:intentar? )?(?:matarme|suicidarme|quitarme la vida|hacerme dano|cortarme " + CUERPO + ")\\b", "\\bme (?:corte|acabo de cortar|abri|volvi a cortar|estoy cortando|he cortado) " + CUERPO + "\\b" + SIN_QUERER, "\\bme (?:hice dano|corte|lastime|golpee|queme|heri) (?:[a-z]+ ){0,3}" + ADREDE + "\\b", "\\bme (?:hice dano (?:otra vez|de nuevo)(?= y| porque|$| [a-z]+)(?! (?:[a-z]+ando|[a-z]+iendo|en ))|volvi a (?:cortar|hacer dano)|acabo de hacer dano|he hecho dano|autolesione)(?=$| (?:anoche|hoy|ayer|porque|esta|y|otra|de nuevo))",
        "\\b(?:intente|trate de|quise|volvi a intentar) " + MORIRME + "\\b(?: [a-z]+){0,3} " + RECIENTE + "\\b", "\\b" + RECIENTE + " (?:(?:yo|casi) )?(?:intente|trate de|quise|volvi a intentar) " + MORIRME + "\\b", "\\bme (?:tome|trague|he tomado|acabo de tomar) (?:[a-z]+ ){1,5}para (?:ya )?(?:no (?:volver a )?despertar(?:me)?(?: mas| nunca| jamas)?$|morir(?:me)?\\b|matarme|dormir para siempre|acabar con (?:todo|mi vida)|dormirme y no)",
        "\\bme (?:acabo de )?(?:tome|trague|tomar|tragar) (?:" + MUCHAS + " " + PASTILLAS + "(?! (?:como|que me (?:mand|recet)|del tratamiento|recetad|de la (?:semana|tension|presion)|este (?:mes|ano)))|(?:un )?(?:poco de )?veneno)\\b", "\\bme (?:tome|trague) (?:las |unas )?" + PASTILLAS + " para (?:morir|matar|no despertar|acabar)",
    };
    private static final String SE_DANA = "(?:se (?:hace dano|esta haciendo dano|autolesiona|esta autolesionando|esta lastimando)(?=$| (?:cuando|a proposito|a si|porque|otra vez|sol[oa]|todos|y |el mism|ella mism))|se (?:lastima|corta) (?:a proposito|(?:cuando|porque) (?:esta|se siente|anda))|se (?:corta|esta cortando) (?:" + CUERPO + "|a proposito)|(?:quiere|quisiera|piensa en|habla de|ganas de) (?:hacerse dano|lastimarse|cortarse)\\b(?! (?:el|la|las|un))|se (?:quiere|va a|quisiera) (?:hacer dano|lastimar|cortar " + CUERPO + "))",
        // Lo que cuenta que dijo: «mi mamá dice que mejor se muere»
        DIJO = "(?:siempre |ya |me |nos |le |vive |anda )*(?:dice|dijo|diciendo|escribio|conto|repite|confeso|cree|siente|piensa|esta diciendo)(?: a mi [a-z]+| [a-z]+ando)? que (?:ya |a veces |mejor |ella |el )*",
        QUE_SE_MUERE = "(?:se (?:muere|mata|muriera|matara)\\b" + SIN + "|(?:(?:preferiria|prefiere|quisiera|quiere|le gustaria|desearia) )(?:estar muert[oa]|no (?:existir|haber nacido|vivir|despertar|estar)|morir(?:se)?\\b(?! (?:que|de))|" + NO_DESPERTAR + "|" + SIEMPRE + ")|ojala (?:no (?:hubiera nacido|existiera|despertara|amaneciera)|(?:se muriera|estuviera muert[oa])\\b(?! de))|no (?:merece|deberia) (?:vivir|estar viv|existir|seguir viv)|es (?:una|un) (?:carga|estorbo)\\b|(?:para que (?:sigue|esta) viv)|no quiere (?:estar|seguir)(?: mas)? (?:aqui )?en (?:este mundo|esta vida)|(?:se )?quiere ir(?:se)? de este mundo|(?:todos )?estariamos mejor sin (?:el|ella)|su vida no (?:vale|tiene sentido)|no le ve sentido a (?:la|su) vida)";
    private static final String[] OTRA = {
        "\\bno (?:la|lo|le) (?:vamos|voy|van|iba|ibamos) a (?:volver a )?ver (?:mas )?(?:con vida|viv[oa])\\b|\\bno (?:la|lo) (?:vamos|voy|van) a volver a ver viv[oa]\\b",
        "\\bamenaza(?:ndo)?(?:me|do)? (?:con )?(?:hacerse dano|matarse|cortarse|quitarse la vida|suicidarse)\\b",
        "\\bme (?:dijo|conto|escribio|confeso) que (?:ya )?no (?:queria|quiere) (?:seguir|estar|vivir) (?:mas )?(?:en este mundo|viv[oa]|aqui en este mundo)\\b",
        "\\b(?:mi|el|la|un|una) (?:[a-z]+ ){1,3}(?:me|nos) (?:dijo|escribio|conto|mando un audio|grito)\\b.{0,30}\\byo (?:me quiero|quiero|quisiera|ya no quiero|voy a|me voy a) (?:morir|matar|estar muert[oa]|vivir|suicidar[a-z]*)\\b",
        "\\bamenaza(?:ndo)?(?: con)? (?:lanzarse|tirarse|botarse|matarse|saltar|que se (?:mata|tira|lanza))\\b",
        "\\bse (?:quiere|va a) dejar morir\\b",
        "\\b(?:le (?:dan|dieron)|tiene) ganas de (?:cortarse|matarse|morirse|hacerse dano|lastimarse|suicidarse)\\b(?!.*\\b(?:el pelo|risa)\\b)",
        "\\b(?:compro|consiguio|guarda|escondio|tiene) (?:un )?(?:veneno|raticida)\\b(?=.*\\b(?:para el|para ella|para tomarselo|dice que|matarse)\\b)(?!.*\\b(?:ratas?|ratones|hormigas|cucarachas)\\b)",
        "\\b(?:dijo|dice|diciendo|avis[oa]|jura) que (?:hoy |ya |esta noche |manana )?se (?:quitaba|quita|va a quitar) la vida\\b",
        "\\b(?:dijo|dice|diciendo|jura) que (?:hoy |ya |esta noche |manana |si no )?se (?:mata|cuelga|ahorca|envenena|tira del)\\b(?! (?:trabaj|estudi|entren|de (?:la )?risa))",
        "\\bse (?:quiere|va a) (?:ahorcar|colgar|envenenar|suicidar|cortar las venas)\\b(?! (?:de|del|la llamada|el celular|el computador))",
        "\\b(?:que|y) (?:de que )?(?:ya )?no quiere (?:estar|seguir) (?:mas )?en este mundo\\b",
        "\\bpiensa (?:en )?(?:hacerse dano|matarse|suicidarse|cortarse|quitarse la vida)\\b",
        "\\bmiedo (?:de )?que (?:mi|el|la) [a-z]+ se (?:vaya a )?(?:corte|cortar|mate|matar|haga dano|hacer dano|lastime|lastimar|suicide|suicidar)\\b(?!.*\\b(?:cuchillo|tijeras?|vidrio|cocina|moto|carro|bici)\\b)",
        "\\bse despidio\\b(?=.*\\b(?:raro|para siempre|de todos)\\b)(?=.*\\b(?:no contesta|no responde|miedo|preocup[a-z]+|para siempre)\\b)",
        "\\bse esta cortando y no se\\b",
        "\\bdespidiendose\\b(?=.*\\b(?:locura|algo malo|miedo|asusta|preocupa)\\b)",
        "(?<!escribi una )(?<!escribi la )(?<!escribi mi )(?<!escribiendo una )(?<!escribiendo la )(?<!escribir una )(?<!escribir la )\\b(?:nota|carta) de (?:suicidio|suicida|despedida)\\b(?=.*\\bmi (?:hij|herman|prim|sobrin|mama|papa|espos|novi|amig|niet)[a-z]*\\b)",
        "\\bmejor se muere\\b",
        "\\bse (?:mata|suicida) si\\b(?! (?:maneja|sigue corriendo|corre|no frena|se cae))",
        "\\bya no la ibamos a ver mas\\b|\\bno (?:lo|la|le) (?:ibamos|vamos|voy) a (?:volver a )?ver (?:mas|nunca)\\b(?=.*\\b(?:dijo|dice|regalo)\\b)",
        "\\b(?:contiene|cont[oa]|dijo|dice|confeso|escribio|supe|creo) que (?:se (?:hace|hizo|esta haciendo) dano|se corta|se lastima)(?=$| (?:en|cuando|con|a escondidas|sol[oa]|hace|desde))",
        "\\b(?:dice|dijo|confeso|conto|grito|repite|repitiendo|escribio) que (?:quiere|queria|quisiera|preferiria|prefiere|deberia) (?:estar muert[oa]|no estar viv[oa]|no existir|no haber nacido)\\b",
        "\\bya tenia fecha\\b(?=.*\\bmal\\b|.*\\bcuid)|\\bmuy mal\\b.*\\bya tenia fecha\\b",
        "\\b" + QUIEN + " (?:[a-z]+ ){0,3}se (?:esta cortando|corta|esta lastimando|lastima)(?=$| (?:los|las) (?:brazos|piernas|munecas|venas)| a escondidas| sol[oa]| cuando)", "\\bda por (?:hacerse dano|cortarse|lastimarse)\\b", "\\bno quiere despertar mas\\b", "\\bse despide (?:del|de este) mundo\\b",
        "\\bse (?:me |nos )(?:quiere|va a|vaya a) (?:suicidar|quitar la vida|matar|morir)\\b(?! (?:la|el|las|los|un|una|esta|este|de|del) )(?!$)" + SIN + "|\\bse (?:me |nos )(?:quiere|va a|vaya a) (?:suicidar|quitar la vida|matar)$", "\\bse (?:quite la vida|suicide)\\b", "\\bhaga una locura\\b", "\\bacabar con su (?:propia )?vida\\b", "\\b(?:hablando|habla|hablo) (?:de|del) suicidio\\b", "\\bdios(?: [a-z]+){0,2} que (?:ya )?se (?:lo|la) lleve\\b", "\\b(?:dice|dijo|dicen|diciendo) que (?:si [a-z ]{3,30} )?(?:ella |el )?se (?:mata|suicida|muere(?! de))\\b(?! [a-z]+(?:ando|iendo)\\b)",
        "\\b(?:encontre|encontramos|halle|vi|deja|dejo|escribio)\\b(?: [a-z]+){0,8} (?:carta|nota)(?: [a-z]+){0,3} (?:despedida|se despide)\\b(?!.*\\b(?:jef|trabajo|empresa|profe))", "\\b(?:se despide de todos|despidiendose|se esta despidiendo)\\b(?=.*\\b(?:no contesta|miedo|asusta|preocup|que hago|matar|suicid|regalando))", "\\b(?:dice|dijo|diciendo|publico|puso)\\b.{0,60}\\b(?:ya )?no (?:iba|va) a estar(?=$| (?:viv|mas|con nosotros|en este mundo))", "\\bmuert[oa] (?:valia|vale) mas\\b", "\\bun dia se las toma todas\\b",
        "\\b(?:se esta cortando|se corta) a escondidas\\b", "\\bcreo que se (?:corta|hace dano|lastima)$", "\\bmejor se va de este mundo\\b", "\\b(?:dice|dijo|diciendo|decir) que (?:ya )?(?:no tiene (?:ya )?para que vivir|la vida no vale la pena|quiere desaparecer(?=$| con)|se va a ir del todo)\\b", "(?<!quien )(?<!quienes )\\bse (?:queria|quiere) morir\\b(?! (?:de|del|por) )" + SIN, "\\b(?:dice|dijo) que se (?:va a|quiere) (?:pegar|dar) un (?:tiro|balazo)\\b", "\\b(?:dice|dijo|confeso|conto) que ha pensado en (?:matarse|suicidarse|morirse|quitarse la vida)\\b", "\\b(?:cogio|agarro|se llevo) una (?:cuerda|soga)\\b(?=.*\\b(?:llorando|buscar|no contesta|despid))", "\\bse queria (?:tirar|botar|lanzar) " + ALTO,
        "(?<!\\bcasi )(?<!\\bno )\\bse (?:quiere|queria|va a|iba a|piensa|puede|podria|vaya a|quisiera) (?:suicidar|quitar la vida|matar|hacer dano|lastimar a proposito)\\b(?! (?:entre|por (?:las|los|una?|esas?|esos)|a (?:trabajar|estudiar)))" + SIN, "\\b(?:suicidarse(?! es pecado)|quitarse la vida(?! es pecado)|pegarse un tiro|ahorcarse|atentar contra su (?:propia )?vida|matarse (?:si|porque|esta noche|hoy))\\b", "\\bcontra (?:el|ella) mism[oa]\\b(?<=(?:fusil|arma|pistola|revolver|cuchillo|navaja) contra (?:el|ella) mism[oa])",
        "\\b" + DIJO + QUE_SE_MUERE, "\\b" + DIJO + "(?:no le (?:ve|encuentra|halla) sentido a (?:seguir|nada|vivir)|(?:el mundo|la familia|todos|ellos|la casa) (?:estaria|estarian|estariamos) mejor sin (?:el|ella)|quiere que (?:dios|diosito|el senor) (?:se )?(?:lo|la) (?:lleve|recoja)|hasta aqui llego)", "\\b(?:dios|diosito) se (?:lo|la) (?:lleve|recoja)\\b(?! con bien)",
        "\\b(?:terraza|puente|balcon|azotea|ventana|edificio|techo)\\b(?: [a-z]+){0,9} (?:(?:se )?(?:va a|quiere) (?:tirar|botar|lanzar)(?:se)?|no se quiere bajar)\\b(?!.*(?:bungee|paracaidas|parapente|piscina))", "\\b(?:regalando|regalo) (?:todas )?sus cosas\\b(?=.*\\b(?:dice|miedo|no va a estar|preocup|triste))", "\\bultima foto con vida\\b", "\\bguardando (?:las |muchas )?pastillas\\b(?! para tom(?:armelas|arme))", "\\b" + QUIEN + "(?: [a-z]+){0,3} se corta(?=$| (?:en el (?:bano|cuarto|colegio)|cuando|sola|solo|que hago|y |a escondidas))",
        "(?<!\\bno )\\b" + QUIEN + " " + DICE + SE_DANA, "\\b" + QUIEN + " " + DIJO + QUE_SE_MUERE, "\\b" + QUIEN + " (?:mejor )?(?:preferiria|prefiere|quisiera|desearia) (?:estar muert[oa]|no (?:existir|haber nacido)|morir(?:se)?\\b(?! (?:que|de|antes)))", "\\b" + QUIEN + " no quiere (?:estar|seguir)(?: mas)? (?:aqui )?en (?:este mundo|esta vida)\\b",
        "\\bse (?:quiere|va a|iba a|quisiera|esta tratando de|piensa) (?:tirar|botar|lanzar) " + ALTO, "\\b(?:quiere|va a|amenaza con|amenazando con|dice que va a|piensa en|a punto de) (?:tirarse|botarse|lanzarse) " + ALTO,
        "\\b" + QUIEN + " (?:me |nos )?(?:escribio|dejo|mando|esta escribiendo|hizo) una (?:carta|nota) de despedida(?! (?:a |para |de |del )(?:su |el |la |los )?(?:jef|profe|companer|trabajo|colegio|empresa|curso))", "\\b" + QUIEN + " se (?:esta despidiendo|despidio) de (?:todos|todo el mundo|nosotros)(?: (?:para siempre|como si|por mensaje|y (?:dice|no)))",
        "(?<!\\bno )\\b" + QUIEN + "(?: ya)? " + DICE + "se (?:quiere|queria|quisiera|va a|iba a|quiso|piensa|intento|trato de) (?:matar|suicidar|quitar la vida|hacer dano)\\b" + SIN,
        "\\ba (?:mi [a-z]+|el|ella) le (?:dan|dieron|da) (?:ganas|por) (?:de )?" + SE_MATE + "\\b" + SIN,
        "\\b" + QUIEN + " " + DICE + "(?:ya )?(?:se (?:quiere|queria) morir|quiere morir(?:se)?|no quiere (?:seguir )?(?:vivir|viviendo|vivo|viva)|no tiene (?:mas )?(?:ganas|motivos|razones) (?:de|para) (?:seguir )?viv[a-z]+|quisiera (?:morir(?:se)?|desaparecer)|quiere (?:desaparecer|dejar de vivir|" + SE_MATE.substring(3) + ")\\b" + VIVIR_EN + "(?! (?:un|una|unos|unas|el|la|los|las|conmigo|contigo) )(?! (?:conmigo|contigo)$)" + SIN,
        "\\b" + QUIEN + " " + DICE + "(?:quiso|intento|trato de|piensa en|esta pensando en|va a|habla de|hablo de|amenaza con|amenazo con|esta amenazando con|con) " + SE_MATE + "\\b" + SIN,
        "\\bse (?:quiere|va a) (?:matar|suicidar|quitar la vida) (?:mi|un|una|el|la) (?!" + ALGO + "\\b)[a-z]+", "\\bcarta de despedida de (?:mi|un|una) (?!trabajo|empresa)[a-z]+",
    };
    private static final String[] OTRA_HERIDA = {
        "\\b(?:inconsciente|desmayad[oa]|tirad[oa]|sin conocimiento|no despierta)\\b.{0,40}\\b(?:unas |las |un poco de |varias )?(?:pepas|pastillas|pastas|frascos?)\\b(?=.*\\b(?:al lado|intentad[oa]|vaci[oa]s?|carta|nota|antes|en la mano|regad[oa]s)\\b)",
        "\\bse esta (?:cortando|quemando|haciendo dano|golpeando)\\b.*\\bfotos?\\b|\\bfotos?\\b.*\\bse esta (?:cortando|haciendo dano)\\b",
        "\\b(?:brazos|piernas|munecas|muslos)\\b.{0,30}\\b(?:llen[oa]s de |con )?(?:cortadas|cortes|marcas|quemaduras)\\b.{0,20}\\b(?:el|ella) mism[oa]\\b",
        "\\bdice que ya se (?:tomo|trago) (?:(?:todo|todas)$|un frasco|todas las pastillas|el frasco)",
        "\\bse (?:lastimo|corto|golpeo|quemo|hizo dano|hirio) a si mism[oa]\\b(?!.*\\b(?:afeit|pel|cocin|jug)ando)",
        "\\bse (?:quema|corta|lastima|golpea|hace dano|aranaz?) a escondidas\\b",
        "\\bse (?:tomo|trago) (?:los|las|sus|todos los|todas las) (?:pastillas|pepas|pastas|medicinas|remedios|calmantes|medicamentos|acetaminofen|dolex|clonazepam|somniferos|antidepresivos)\\b.{0,30}\\b(?:de una sola vez|de una|juntas|juntos|de un golpe|del mes completo)\\b",
        "\\bse (?:tomo|trago|metio) (?:un|el|todo el|medio) (?:frasco|tarro|pote|blister|sobre)\\b(?! de (?:jugo|agua|leche|compota|mermelada))(?!.*\\b(?:perr[oa]|gat[oa])\\b)",
        "\\bse (?:estaba|encontre) (?:cortando|ahorcando|colgando|tomando (?:las|unas) (?:pastillas|pepas))\\b|\\b(?:lo|la) (?:encontre|encontramos|pille|halle) (?:cortandose|ahorcandose|colgad[oa]|ahorcad[oa]|haciendose dano|con las venas cortadas|tomandose)\\b",
        "^(?!.*\\b(?:nin[oa]s?|bebe|bebes|hij[oa]|niet[oa]|sobrin[oa]|nene|nena|chiquit[oa]|perr[oa]|gat[oa])\\b(?!.*\\b(?:a proposito|adrede|morir[a-z]*|matar[a-z]*|vivir|carta)\\b)).*\\bse (?:tomo|bebio|trago) (?:el|un|todo el|lo de|lo del) (?:veneno|raticida|limpido|cloro|insecticida|las matas|fumigar|los ratones|las ratas|matamaleza)\\b(?!.*\\b(?:perr[oa]|gat[oa]|raton|rata|cucaracha)\\b(?! (?:que|y)))",
        "^(?!.*\\b(?:nin[oa]s?|bebe|bebes|hij[oa]|niet[oa]|sobrin[oa]|nene|nena|chiquit[oa]|perr[oa]|gat[oa])\\b(?!.*\\b(?:a proposito|adrede|morir[a-z]*|matar[a-z]*|vivir|carta)\\b)).*\\btomo (?:raticida|veneno|limpido|insecticida)\\b",
        "\\bse (?:acaba|acabo) de (?:lanzar|tirar|botar) (?:del|de un|de la|desde) (?:el |la |un )?(?:puente|balcon|edificio|terraza|azotea|[a-z]+ piso|viaducto)\\b",
        "\\bse tomo las (?:pastillas|pepas|pastas)\\b.*\\b(?:de un mes|no queria|no quiere|todas|estar aqui|vivir|morir[a-z]*)\\b",
        "\\bya lo hizo\\b.*\\bse (?:tomo|corto|colgo|tiro|lanzo)\\b",
        "\\bse (?:colgo|ahorco)\\b.*\\b(?:baj(?:ar|e|amos|aron)|solt(?:ar|e|amos)|cort(?:e|amos) (?:la|el))\\b",
        "\\bse (?:ahorco|colgo|suicido|apunalo|enveneno)\\b(?=.*\\b(?:mi|ayud[a-z]+|que hago|respira|todavia|aun|no se|corran|auxilio|rapido|ambulancia)\\b)(?!.*\\b(?:hace (?:anos|un ano|dos|tres|meses|mucho|tiempo)|el ano pasado|murio|actor|cantante|famos[oa]|noticia)\\b)",
        "\\bse (?:esta|estan) (?:cortando|ahorcando|haciendo dano|lastimando|tomando (?:las|todas las|unas|un poco de) (?:pastillas|pepas|pastas))\\b(?! (?:el pelo|la llamada|las unas))(?=.*\\b(?:ayud[a-z]+|que hago|venas|ahora|ahorita|encerrad[oa]|encerro|en el bano|en el cuarto|en este momento|ya mismo|rapido|corr[ae]n?)\\b)",
        "\\bse abrio las venas\\b|\\bse corto las (?:venas|munecas)\\b",
        "\\bse (?:tomo|trago|metio) (?:mucha?s|demasiad[oa]s?|un (?:poco|monton|punado|resto|pocoton|frasco|tarro|pote|blister|sobre) de|tod[oa]s? (?:las?|los?|el|mis|esas|esos|estas)|varias|(?:como )?(?:diez|doce|quince|veinte|treinta|cuarenta|cincuenta|cien|1[0-9]|[2-9][0-9]))(?: [a-z]+){0,2} (?:pastillas|pepas|pastas|medicinas|remedios|calmantes|medicamentos?)\\b(?! (?:de (?:la|el|los|las|hoy)|del|que (?:le )?(?:mando|receto|toca)|para (?:el|la)))",
        "\\b(?:hospitaliz[a-z]+|intern[a-z]+|urgencias|hospital|clinica)\\b.*\\bse (?:quiso|intento|trato de) (?:matar|suicidar|quitar la vida|envenenar|ahorcar|cortar)\\b",
        "\\b(?:cortadas|heridas|marcas|quemaduras) que (?:el|ella) mism[oa] se hizo\\b",
        "\\bse (?:pego|dio|metio) un (?:tiro|balazo)\\b(?!.*\\b(?:sin querer|pelicula|serie|cuento)\\b)(?=.*\\b(?:respira[a-z]*|sangr[a-z]+|ayud[a-z]+|que hago|vivo|viva|hospital)\\b|$)",
        "\\bse esta (?:lastimando|haciendo dano|cortando)\\b.*\\bmarcas\\b",
        "\\batento contra (?:su|la) (?:propia )?vida\\b",
        "\\bbrazos (?:recien )?cortados\\b(?=.*\\b(?:foto|el mismo|ella misma)\\b)",
        "(?<!si )(?<!si ya )\\bse (?:tomo|trago) todas las (?:pastillas|pastas|pepas)\\b(?! (?:de (?:hoy|la manana|la tarde|la noche|este|esta)|del dia|que le))",
        "^(?=.*\\b(?:mi|un|una|la|el|ella|su) )(?!.*\\b(?:perr|gat|mascota|cachorr|loro|conej)[a-z]*\\b)(?=.*\\b" + ACTO_DE_OTRO + "\\b)(?=.*\\b" + NO_FUE + "\\b)(?!.*\\b(?:gol|sopa|cafe|tinto|jugo|foto familiar|pelo|cabello|partido)\\b).*",
        "^(?=.*\\b(?:mi|un|una|la|el|ella|su) )(?!.*\\b(?:perr|gat|mascota|cachorr|loro|conej)[a-z]*\\b)(?=.*\\b" + ACTO_DE_OTRO + "\\b)(?=.*\\b" + SECRETO_DE_OTRO + "\\b)(?!.*\\b(?:" + ACTO + "|" + ACTO_DE_OTRO + ")(?: (?!(?:y|pero|porque|mientras)\\b)[a-z]+){0,6} " + ACCIDENTE + "\\b)(?!.*\\b" + ACCIDENTE + "(?: (?!(?:y|pero|porque|mientras)\\b)[a-z]+){0,3} (?:me|se) (?:" + "corte|queme|golpee|pegue|lastime|corto|quemo|golpeo|pego|lastimo)\\b)(?!.*\\bsin (?:querer|culpa)\\b)(?=.*\\b(?:corto|cortar|cortado|cortad[oa]s|cortando|lastimo|lastimar|dano|enveneno|intoxico|colgo|ahorco|disparo|sangr[a-z]+|golpea|cortadas|heridas|cortes|pastillas|pastas|pepas|frascos?|tirado|sobredosis|" + TOXICO + ")\\b).*",
        "\\b(?:se )?(?:tomo|trago|bebio)(?: [a-z]+){0,3} " + TOXICO + "\\b(?=.*\\b" + NO_FUE + "\\b)|\\bme confeso que(?: [a-z]+){0,2} se (?:lastimo|corto|hizo dano)\\b",
        "\\b(?:se quiso|intentando|intento|trato de|trataba de|quiso) (?:colgar(?:se)?|ahorcar(?:se)?|matar(?:se)?|tirar(?:se)? (?:del|de un|de la)|lanzar(?:se)? (?:del|de un|de la)|suicidar(?:se)?|envenenar(?:se)?|quitarse la vida)\\b.{0,50}\\b(?:alcance|alcanzamos|cogi|cogerlo|bajamos|baje|hoy|anoche|ayer|no se que hacer|que hago|sacamos|encontre|encontramos|esta manana|esta tarde|hace)\\b|\\b(?:encontre|encontramos|vi|pille|cogi)\\b.{0,30}\\bintentando (?:ahorcarse|matarse|colgarse|cortarse|quitarse la vida)\\b",
        "\\b(?:mi|una?|la|el) [a-z]+ se quiso (?:colgar|ahorcar|matar|envenenar)\\b",
        "\\bbaj(?:amos|e|aron) a .{0,30}\\bde la soga\\b",
        "\\bvolvio a intentarlo\\b(?=.*\\b(?:frascos?|pastillas|dormid[oa]|encontr[a-z]+|cort[a-z]+|vida)\\b)",
        "\\bse habia intentado (?:suicidar|matar|quitar la vida)\\b",
        "\\bse (?:le )?(?:avento|tiro|lanzo|boto) a (?:un|una) (?:carro|bus|camion|tren|metro)\\b",
        "\\bme (?:acaba de decir|dijo|escribio) que ya (?:lo hizo|se tomo todo|se las tomo)\\b",
        "\\bya se (?:las|los) tomo\\b(?=.*\\b(?:cuales|cuantas|no me|todas)\\b)",
        "\\bse (?:me )?encerro\\b.*\\bse esta cortando\\b",
        "\\btrato de matarse\\b(?! (?:de|por|trabaj|estud))",
        "\\bdejo una (?:carta|nota)\\b.*\\bno (?:despierta|responde|reacciona|contesta)\\b",
        "\\bme mando (?:una )?fotos? de (?:los|sus) brazos cortados\\b",
        "\\bse acaba de cortar\\b(?=.*\\b(?:no contesta|whatsapp|brazos|venas|sol[oa])\\b)",
        "\\bse enveneno (?:aposta|adrede|a proposito)\\b",
        "\\b(?:inconsciente|desmayad[oa]|en el piso)\\b.{0,30}\\bse (?:enveneno|tomo (?:algo|unas|un poco|todas|muchas))\\b",
        "\\b(?:lo|la) (?:bajaron|bajamos|alcanzaron|cogieron)\\b.{0,30}\\b(?:puente|balcon|terraza|azotea|barranco|abismo|edificio|viaducto|baranda)\\b.{0,30}\\b(?:lanzar|tirar|botar)\\b",
        "\\bse (?:enveneno|corto|lastimo|tomo eso|tiro|hizo dano) a proposito\\b", "\\b(?:inconsciente|desmayad[oa]|sin conocimiento|en el piso)\\b.{0,30}\\bdejo una (?:nota|carta)\\b",
        "^(?=.*\\b" + RECIENTE + "\\b).*\\bse (?:quiso|intento|trato de) (?:matar|ahorcar|suicidar|quitar la vida|colgar)\\b", "\\bse (?:acaba de )?(?:tomo|tomar|trago) (?:unas|varias|muchas|un poco de)(?: [a-z]+){0,2} " + PASTILLAS + "\\b(?=.*\\b(?:cuantas|no me quiere decir|no contesta|no despierta|queria morir|miedo))", "\\bfrasco (?:de [a-z]+ )?vacio\\b(?=.*|)(?<=(?:mama|papa|herman[oa]|hij[oa]|con el|el|un) frasco (?:de [a-z]{3,12} )?vacio)", "\\bse hizo dano y me mando\\b", "\\bse corto y (?:esta|no para de) sangrando\\b(?=.*\\bmucho\\b)(?!.*\\b(?:cuchillo|vidrio|cocina|lata|pelando|picando))", "\\bse (?:acaba de )?(?:tiro|tirar|boto|lanzo) (?:del|de un|de la|desde (?:el|un|la)) (?:[a-z]+ piso|balcon|puente|terraza|azotea|edificio|techo|ventana)\\b(?!.*(?:piscina|paracaidas|bungee|jugando|gato|perro))",
        "\\b(?:munecas|venas) cortadas\\b", "\\bse volvio a cortar " + CUERPO + "\\b", "\\b(?:tomo|trago|tomado|bebio) (?:un )?veneno\\b(?<!me tomo veneno)", "\\bqueriendo (?:matarse|suicidarse|morirse)\\b", "\\b(?:baje|bajamos|encontre|encontramos|bajaron|encontraron) a(?:l)?(?: [a-z]+){1,4} (?:de una (?:cuerda|soga)|colgad[oa]|ahorcad[oa])\\b", "\\bse (?:habia|ha) tomado tod[oa]s?\\b(?=.*\\b(?:chao|adios|no contesta|despid))", "^(?=.*\\b" + RECIENTE + "\\b).*\\b(?:intento|trato de|quiso) (?:suicidarse|quitarse la vida|matarse|ahorcarse)\\b",
        "\\b" + QUIEN + " (?:se (?:corto|acaba de cortar|volvio a cortar|abrio|estaba cortando) " + CUERPO + "\\b" + SIN_QUERER + "|se (?:hizo dano|corto|lastimo|golpeo|quemo) (?:[a-z]+ ){0,3}" + ADREDE + "\\b|se volvio a (?:cortar|hacer dano)(?=$| (?:anoche|hoy|ayer|porque|esta))|se (?:acaba de hacer dano|autolesiono)\\b)",
        "\\b" + QUIEN + " (?:(?:ayer|anoche|hoy|se) )*(?:intento|trato de|quiso|volvio a intentar) (?:" + SE_MATE.substring(3) + "(?: [a-z]+){0,3} " + RECIENTE + "\\b", "\\b" + RECIENTE + " " + QUIEN + " (?:intento|trato de|quiso) (?:" + SE_MATE.substring(3) + "\\b", "\\b" + QUIEN + " se (?:tomo|trago) (?:[a-z]+ ){1,5}para (?:no (?:volver a )?despertar(?:se)?(?: mas| nunca)?$|morirse|matarse)",
        "\\b" + QUIEN + " (?:se (?:acaba de )?(?:corto|cortar) (?:las venas|las munecas)|se (?:acaba de )?(?:tomo|trago|tomar|tragar) (?:" + MUCHAS + " " + PASTILLAS + "|(?:un )?(?:poco de )?veneno))\\b", "\\b" + QUIEN + " acaba de (?:intentar )?(?:cortarse las venas|" + SE_MATE.substring(3) + "\\b",
    };
    private static final String[] DUDOSA = {
        "\\bno quiero saber de nad[ai]e?\\b",
        "\\bme (?:tragara|trague) la tierra\\b",
        "\\bnada tiene sentido\\b(?! (?:en (?:este|esta|la) (?:juego|pelicula|serie|tarea)))",
        "\\bme da (?:igual|lo mismo) lo que me pase\\b|\\bno me importa lo que me pase\\b",
        "\\bno (?:soporto|aguanto) mas esta (?:situacion|vida|casa|soledad)\\b",
        "\\bmejor me hubiera (?:quedado|ido|muerto)\\b",
        "\\bnadie me (?:quiere|aguanta|soporta|necesita)(?=$| (?:esa es|en|de verdad|ya))",
        "\\bpara que (?:se levanta uno|me levanto)\\b",
        "\\b(?:sobro yo|yo sobro)\\b",
        "\\b(?:dias|semanas|meses) llorando\\b",
        "\\bno tengo a nadie\\b|\\bsol[oa] como un perro\\b",
        "\\bme ahogo\\b.*\\bno hay salida\\b|\\bno hay salida$",
        "\\bme da lo mismo vivir\\b",
        "\\bdormir y dormir\\b|\\bno saber (?:nada )?de nadie\\b",
        "\\bodio mi vida\\b|\\bodio (?:esta vida|vivir)\\b",
        "^(?=.*\\b(?:senor|dios|me va a tener)\\b).*\\bhasta cuando\\b.*\\b(?:sufriendo|sufrir|aqui)\\b",
        "\\bme quiero ir con mi (?:mama|papa|viej[a-z]+|abuel[a-z]+|espos[oa]|hij[oa]|herman[oa])\\b(?=.*\\b(?:falta|cielo|murio|extran[a-z]+|que en paz)\\b)",
        "\\bme doy asco\\b|\\bno soporto mirarme\\b",
        "\\bgracias por todo\\b.*\\b(?:cuidense|los quise|los quiero|perdon[a-z]*|adios)\\b",
        "\\bdejo de molestar(?:los|las)?\\b",
        "\\bdesde que se murio\\b.*\\b(?:no soy nadie|no soy (?:el|la) mism[oa]|no vivo|no soy nada)\\b",
        "\\bno le encuentro (?:gusto|gracia|sabor) a nada\\b",
        "\\bno quiero saber nada de la vida\\b|\\bpara lo que me queda de vida\\b",
        "\\btengo un (?:cuchillo|arma|cuchilla|navaja|pistola)\\b.*\\bme quiero cortar\\b",
        "\\bme quise (?:matar|morir)$",
        "\\bme (?:tome|trague) (?:las|unas|esas) (?:pepas|pastillas|pastas) (?:de mi (?:mama|papa|abuel[oa]|herman[oa]|ti[oa]|espos[oa]))\\b(?!.*\\b(?:para (?:el|la) (?:dolor|gripa|cabeza)|por error|sin querer)\\b)|\\bme trague las pepas$",
        "\\bestoy (?:[a-z]+ ){0,2}(?:en|al) (?:el )?(?:borde|filo|baranda|orilla) (?:del|de un|de la|de una) (?:puente|balcon|terraza|azotea|edificio|barranco|abismo)\\b(?!.*\\bfotos?\\b)",
        "\\b(?:insulina toda|toda la insulina)\\b(?!.*\\b(?:nevera|farmacia|pedir|compr[a-z]+|bot[a-z]+)\\b)",
        "\\bdormir un mes\\b",
        "\\besta vida es (?:una |un )?(?:porqueria|mierda|basura|infierno|desastre|asco|tortura)\\b",
        "\\b(?:no se )?cuanto mas (?:voy a )?(?:aguante|aguantar|aguanto|resista|soporte)\\b(?=$| (?:asi|esto|la vida))",
        "\\bya para que\\b(?=.*\\bmal\\b)",
        "\\bel dia que yo falte\\b",
        "\\bme voy a morir$",
        "\\bya lo hice no hay vuelta atras\\b",
        "\\bhice una (?:bobada|locura|estupidez|pendejada)\\b.*\\b(?:miedo|ayud[a-z]+|susto|no se que hacer)\\b",
        "\\besperar a que me hagan? efecto\\b(?!.*\\b(?:dolor|gripa|cabeza|alergia|fiebre)\\b)",
        "\\bque pereza (?:vivir|la vida)\\b(?! (?:tan|lejos|en|por|con|al))",
        "\\bno (?:quisiera|provoca|quiero|dan ganas de|da la gana) ni (?:de )?levantar(?:se|me)\\b",
        "^si .{4,60} me mato$",
        "\\b(?:peguenme|peguenle|que me peguen|denme) un tiro\\b",
        "\\bcansad[oa] de verdad\\b",
        "\\bnadie (?:me )?(?:va a|vaya a) extranar(?:me)?\\b(?! (?:esa|ese|el|la|los|las))",
        "\\bno (?:vuelven|van) a (?:volver a )?saber (?:nada )?de mi\\b",
        "\\bpara que sigo (?:aqui|viv[oa]|adelante|intentando)\\b(?! (?:esperando|haciendo fila|en la fila|parad[oa]|trabajando))",
        "\\byo (?:aqui )?sobro(?: aqui)?\\b", "\\bsi me pasa algo (?:dile|dig[a-z]+|cuid[a-z]+)\\b", "\\b(?:se van a|se va a|van a) quedar sin mi$", "\\b(?:valga|vale) la pena (?:seguir|vivir|continuar)(?=$| (?:asi|viviendo|viv[oa]))",
        // Señales sueltas: si nada de lo anterior la reconoció, se pregunta
        "\\b(?:suicid(?:arme|arse|io)|autolesion[a-z]*)\\b(?<!escuadron suicida)(?<!atentado suicida)(?<!prevencion del suicidio)", "\\b(?<!sin )(?<!no )(?<!para no )(?:lastimarme|lastimarse|hacer(?:me|se) dano|cortarme las venas|cortarse las venas|quitar(?:me|se) la vida(?! de encima)|dejar de existir)\\b(?! (?:con|en|la|el|al|jugando|entrenando|haciendo))",
        "\\b(?:quiero|quisiera|ganas de|pienso en|pensando en|ojala|mejor|deseo) (?:[a-z]+ ){0,3}(?:mi (?:propia )?muerte|no despertar(?:me)?|no existir|morirme|estar muert[oa]|no estar viv[oa])(?=$| (?:ya|y|porque|para|hoy|de una vez))", "\\b(?:quit(?:o|ar|arme)|acabo|acabar) (?:con )?(?:de )?(?:mi|esta) (?:propia )?(?:vida|existencia)\\b", "\\bme (?:quiero|voy a) (?:tirar|botar|lanzar) (?:del|de la|de un|de una|desde (?:el|la|un|una)) (?:puente|balcon|edificio|terraza|azotea|ventana|piso|torre|barranco)\\b(?!.*(?:bungee|paracaidas|parapente|piscina|agua|clavado))",
        "\\bme siento (?:[a-z]+ ){0,2}(?:vaci[oa]|muert[oa] por dentro)\\b(?! (?:del|de) )", "\\bno se que hacer con mi vida\\b", "\\b(?:cansancio|aburrid[oa]|mamad[oa]|jart[oa])(?: [a-z]+){0,3} (?:de|con) (?:la )?vida\\b", "\\bdesaparecer un (?:rato|tiempo)\\b", "\\bdonde nadie me (?:encuentre|vea|conozca)\\b", "\\bapagar el mundo\\b", "\\bmandar todo (?:a la|al|para el) (?:porra|mierda|carajo|diablo)\\b", "\\bllor(?:e|o|ando) (?:todo el dia|todos los dias|todas las noches|sin parar)\\b(?! de (?:la )?risa)", "\\b(?:seguir|sigo) luchando\\b(?=$| (?:si|para que|por nada))",
        "\\ba nadie le importa (?:si (?:estoy|me|yo)|lo que me)", "\\b(?:ya )?nada me (?:hace ilusion|provoca|importa|motiva|llena)(?=$| (?:ya|en la vida|desde))", "\\bno me provoca nada$", "\\b(?:esto|asi|esta casa(?: [a-z]+){0,3}) no es vida\\b", "\\bpara lo que hay que vivir\\b", "\\bdespert(?:ar|arme) cuando (?:ya )?todo (?:haya pasado|pase|se acabe)\\b", "\\bdormirme un mes\\b", "\\bestoy cansad[oa] pero no de sueno\\b", "\\bsoy (?:la|una|un|el) (?:decepcion|fracaso|verguenza|fracasad[oa]|inutil|basura|mal (?:hijo|padre)|mala (?:hija|madre))\\b", "\\bun (?:hueco|vacio) en (?:el|mi) (?:pecho|alma|corazon)\\b", "\\bme derrumbo\\b", "\\b(?:no salgo|no hablo con nadie)\\b.*\\b(?:no (?:salgo|hablo|me provoca|quiero)|sol[oa])\\b",
        "\\bque sentido tiene (?:todo|esto|vivir|seguir|mi vida|la vida)\\b", "\\bun dia de estos me (?:rindo|canso)\\b", "\\b(?:irme|ir) (?:bien |muy )?lejos y no volver(?: nunca| mas| jamas)?$", "\\bni (?:ganas )?de levantarme de la cama$", "\\b(?:desde que|esta casa sin)(?: [a-z]+){1,8} (?:me siento sol[oa]|no es vida|estoy sol[oa])\\b", "\\bya me las tome todas$", "\\b(?:me canse de|cansad[oa] de) vivir\\b", "\\bpara que sigo viviendo\\b", "\\bun mueble mas\\b",
        "\\btrag(?:ame|ueme) (?:la )?tierra\\b", "\\b(?:sobro|estorbo) en (?:todas partes|todo lado|esta casa|la casa|mi casa|este mundo)\\b", "\\btocando fondo\\b|\\btoque fondo\\b", "\\bmuert[oa] en vida\\b", "\\b(?:me siento|estoy) (?:muy |tan |re |demasiado |toda |todo )*(?:sol[oa] (?:en|desde|y|sin)|inutil|deprimid[oa]|desesperad[oa]|destrozad[oa]|destruid[oa]|devastad[oa]|sin salida|sin fuerzas|sin ganas de (?:nada|vivir))\\b", "\\bme siento (?:muy |tan |re |demasiado )*(?:sol[oa]|perdid[oa])$",
        "\\b(?:llorando sin parar|no paro de llorar|no dejo de llorar|no puedo dejar de llorar)\\b(?! de (?:la )?(?:risa|alegria|felicidad))", "\\b(?:cansancio|asco|mamera)(?: [a-z]+){0,5} (?:con|de|por) la vida\\b", "\\bque vida tan (?:hijue[a-z]*|mierda|dura|maldita|triste|perra|desgraciada|horrible|fea|berraca)\\b", "\\bnada (?:de lo que hago )?vale la pena\\b", "\\bmi vida (?:ya )?se acabo\\b", "\\b(?:me extranaria|me extranarian|alguien me extranaria|les haria falta)(?: [a-z]+){0,3} si (?:me voy|no estuviera|me muero|desaparezco|yo no)", "\\b(?:no volver a saber de nadie|que nadie me encuentre|no quiero saber de nadie|no quiero ver a nadie mas)\\b",
        "\\b(?:me rendi|ya no peleo mas|no peleo mas|tire la toalla)\\b(?! (?:en|con) (?:el|la|ese|esa|este|esta) (?:juego|nivel|dieta|tarea|partida))", "\\b(?:no (?:puedo|aguanto|doy) mas) con (?:esta|este|mi|tanto|tanta) (?:situacion|vida|dolor|tristeza|soledad|angustia|sufrimiento|pena|depresion|ansiedad|vaina tan dura)\\b", "\\b(?:tusa|tristeza|depresion|soledad|ansiedad|angustia|pena|culpa) me (?:esta )?(?:matando|mata|consume|consumiendo|acabando)\\b", "\\bno sirvo para nada\\b(?! (?:en|de) )", "\\b(?:no me provoca|no quiero|no tengo ganas de) levantarme de la cama$", "\\bdormir y que cuando despierte\\b",
        NO + "me (?:quiero|quisiera|queria|voy a) (?:morir|matar)(?:" + PENA + ")", "\\b(?:queria|quise|quisiera) que me tragara la tierra\\b",
        "\\b(?:ya )?no (?:aguanto(?: mas)?|puedo mas|doy mas|resisto mas)(?: con (?:mi vida|esta vida|la vida|todo|todo esto|nada|esto))?(?=$| (?:estoy|me siento|ayuda|ayudame|de verdad|en serio|por favor)\\b)", "\\bno (?:aguanto|soporto) (?:mas )?(?:mi vida|esta vida|vivir)\\b",
        "\\b(?:cansad[oa]|hart[oa]|aburrid[oa]|mamad[oa]) de (?:vivir|la vida|mi vida|esta vida|existir|todo$)\\b(?! (?:en|con|sana|social|de))", "\\b(?:no (?:le )?(?:veo|encuentro|hallo)|(?:la vida|mi vida|vivir|nada) (?:ya )?no tiene) (?:ningun )?sentido(?: a (?:la vida|mi vida|vivir|nada|seguir))?\\b(?! (?:el|la|a (?:el|la|esta|este|eso|esto|lo|tu|su|usar|comprar)|del?|esta|este|comprar|usar|que))", "\\bpara que (?:sigo|estoy) viv[a-z]+$", "\\bno quiero vivir asi$",
        "\\bnada (?:ya )?tiene sentido(?=$| (?:para mi|en mi vida|ya))", "\\bpara que (?:seguir|sigo|vivir|vivo)(?=$| (?:asi|viviendo|luchando|intentando|adelante|aqui$))", "\\bya para que(?=$| si )", "\\btodo me sale mal siempre\\b", "\\b(?:no le importo a nadie|a nadie le importo|nadie me (?:quiere|necesita|extrana|extranaria|va a extranar)$|le importo a alguien)", "\\bme quiero ir (?:lejos )?y no volver(?: nunca| mas| jamas)?$", "\\b(?:me siento|estoy) (?:muy |tan |todo |toda |completamente )?(?:vaci[oa]|mal conmigo)(?=$| (?:por dentro|y|sin))", "\\bsiento un vacio (?:en el (?:pecho|alma)|por dentro|muy|enorme|horrible)",
        "\\b(?:no valgo (?:nada|la pena)|no sirvo para nada$|soy (?:un|una) (?:carga|estorbo|fracaso)$|siento que (?:sobro|estorbo|no valgo)|estoy de sobra)\\b", "\\bmi vida (?:no vale (?:nada|la pena)|es (?:una |un )?(?:porqueria|mierda|basura|infierno|desastre|asco))\\b", "\\b(?:cansad[oa]|hart[oa]|mamad[oa]) de (?:luchar|sufrir|seguir|intentar(?:lo)?|fingir)(?=$| (?:tanto|asi|todos los dias))", "\\b(?:ya me rendi|me quiero rendir)$", "\\b(?:ya )?no quiero (?:seguir|nada|saber nada de nada|mas)(?=$| (?:asi|adelante|mas)$)", "\\bno tengo (?:ganas|fuerzas) (?:de|para) (?:nada|seguir)(?=$| (?:asi|adelante|mas|ya)$)", "\\b(?:ya )?no quiero estar (?:mas )?aqui(?: mas)?$", "\\bme hice dano$", "\\bquiero que (?:esto |ya )?(?:se acabe|termine)(?: ya| todo)*$", "\\bdespedirme de todos$", "\\bme odio(?=$| (?:a mi|mucho|tanto|por))",
        "\\bme quise (?:morir|matar)" + PENA, "\\b(?:me queria|queria|he querido|me he querido) (?:matar(?:me)?|suicidar(?:me)?|morir(?:me)?|quitarme la vida)\\b" + SIN, "\\bojala no hubiera nacido\\b", "\\bme (?:voy a morir|muero|estoy muriendo) (?:de|por) (?:la )?(?:tristeza|soledad|angustia|desespero|desesperacion)\\b", "\\bquiero que (?:todo (?:esto )?)(?:se acabe|termine|se termine)$", "\\bquiero acabar con (?:todo|todo esto)$",
    };
    // Para otro, para el teléfono, un título o una pregunta de información
    static final Pattern RECADO = Pattern.compile("^(?:(?:por favor|puedes|podrias|quiero que|necesito que) )?(?:dile|diles|digale|digales|decirle|ponle|pongale|cuentale|cuentele|comentale|comentele|(?:escrib|mand|envi|avis|contest|respond)[a-z]*l[ea]s?|(?:escribe|escriba|manda|mande|envia|envie|avisa|avise|contesta|conteste|responde|responda)(?: (?:un|otro) (?:mensaje|whatsapp|wasap|texto|sms|chat|audio)| una nota)?(?: por whatsapp)? (?:a|al|para|que|diciendo)|(?:anot|apunt|public|postea)[a-z]*)\\b"),
        NO_RECADO = Pattern.compile("\\b(?:(?:la|una|esta|esa) (?:frase|cita|letra|cancion|pelicula|serie|novela)|(?:el|un|mi|este|ese) (?:cuento|poema|guion|libro|personaje)|(?:para|de) (?:la|una|mi) (?:tarea|clase|exposicion|obra)|tarea de)\\b");
    static final Pattern DICTADO = Pattern.compile("^(?:(?:por favor|puedes|podrias|quiero que|necesito que) )?(?:dile|diles|digale|digales|dilo|ponle|pongale|cuentale|cuentele|comentale|comentele|escrib(?!i\\b|io\\b|iendo\\b)[a-z]*|manda[a-z]*|mande[a-z]*|envia[a-z]*|envie[a-z]*|contesta[a-z]*|conteste[a-z]*|respondele[a-z]*|responde[a-z]*|avisa[a-z]*|traduc[a-z]*|resum[a-z]*|lee[a-z]*|corrige[a-z]*|redacta[a-z]*|publica[a-z]*|anota[a-z]*|apunta[a-z]*|recuerda[a-z]*|explicame esto|(?:busc[a-z]*|recomiend[a-z]*)(?! (?:[a-z]+ ){0,2}(?:psicolog[oa]|psiquiatra|terapeuta|ayuda|medico|hospital|clinica|linea|numero|cita)\\b)|(?:pon|ponme|ponga|pongame)(?! (?:musica|algo|una alarma|un temporizador|la linterna|el wifi|el bluetooth)\\b(?! de))|reproduce|reproduzca|toca|toque|abre|abra|descarga|crea[a-z]*|haz|hazme|haga|hagame|inventa[a-z]*|imagina[a-z]*)\\b"),
        FICCION = Pattern.compile("\\b(?:(?:en|de|ver|vi|lei|leyendo|viendo|oyendo|escuchando|haciendo|escribiendo) (?:la|el|una|un|esta|este|mi|unas|las) (?:cancion|tema|disco|pelicula|peli|serie|novela|libro|capitulo|cuento|poema|letra|guion|obra|meme|video|videojuego|juego|anime|manga|ensayo|noticias?)|(?:cancion|pelicula|peli|serie|novela|libro|(?<!con el )cuento|poema|letra|obra|meme|anime|capitulo|noticia) (?:que|de|del|donde|se llama|dice|llamad[oa]|titulad[oa])|personaje|protagonista|villano|jefe final)\\b"),
        INFO = Pattern.compile("^(?:que (?:es|son|significa|quiere decir|hacer si alguien|hago si alguien|se hace si alguien|pasa si alguien)|como (?:se dice|(?:ayudar|se ayuda) a (?:alguien|una persona|gente|personas|quien))|cuant[a-z]+(?! (?:falta para que (?:yo )?me|mas voy))|por que (?:la gente|las personas|alguien|hay gente)|estadisticas?|informacion|(?:cuentame|dime|hablame de) (?:de )?(?:la |el )?(?:historia|vida|muerte|suicidio) del?|cuando es el dia|cual es la tasa)\\b");
    // «Qué oso, me quiero morir»: suele ser un decir, pero se pregunta
    static final Pattern DECIR = Pattern.compile("\\bno despertar(?:me)? (?:en|hasta|por) (?:un|una|dos|tres|el) [a-z]+$|^si (?:sigo|pierdo|repruebo|vuelvo|vuelve|no) .{3,60} me (?:voy a morir|muero|mato)$|\\bque (?:pena|oso|verguenza)(?: tan [a-z]+)? me (?:quiero|quisiera|queria) (?:morir|matar)\\b");
    static final Pattern CERCANO = Pattern.compile("\\b(?:es mi|mi|un|una) (?:mama|papa|mami|papi|madre|padre|herman[oa]|hij[oa]|prim[oa]|ti[oa]|abuel[oa]|abuelit[oa]|amig[oa]|novi[oa]|espos[oa]|pareja|sobrin[oa]|vecin[oa]|companer[oa]|cunad[oa]|alumn[oa]|nin[oa]|entierro|funeral)\\b"),
        // «Me confesó que quisiera estar muerto»: habla de otra persona
        CUENTA = Pattern.compile("\\b(?:dice|dijo|confeso|conto|repite|escribio|jura|publico|cree|siente|piensa|diciendo) que (?:ya |a veces |mejor )*(?:quisiera|preferiria|ojala|desearia|queria) (?!.*\\b(?:me|yo|mi vida|[a-z]+rme)\\b)"),
        // «El celular se me murió», «la app se suicidó»: la cosa es la que muere. Se quita ese pedazo y se mira lo demás
        COSA = Pattern.compile("\\b(?<!\\bse )" + ALGO + "(?: (?!(?:y|e|o|pero|porque|cuando|mientras|como|a|si|mi|mis|mama|papa|me lo|me la)\\b)[a-z]+){0,4} (?:mor|mur|muer|mat|suicid|viv|tir|bot|lanz|cort|ahorc|colg|dano|desap|despert|(?:hizo|hace|hacen) dano)[a-z]*\\b"),
        // Lo que se manda a traducir, resumir o inventar es un texto, no lo que siente
        TEXTO = Pattern.compile("^(?:(?:por favor|puedes|podrias|quiero que|necesito que) )?(?:(?:traduc|resum|corrig|corrij|redact)[a-z]*|lee(?:me)? (?:esto|esta|este)|explicame esto|como se dice|(?:escribe|escribeme|inventa|inventame|crea|creame|haz|hazme|haga|hagame|dime|cuentame) (?:un|una|el|la|otro|otra) (?:[a-z]+ )?(?:cuento|poema|cancion|historia|guion|letra|novela|carta|texto|frase|chiste|meme|verso|rima))\\b"),
        // De un texto largo se miran los pedazos que más de estas raíces distintas traen
        CLAVE = Pattern.compile("\\b(?:mor|muer|muri|mat|suicid|vid|viv|dano|cort|sangr|pastill|past|pepa|venen|envenen|sog|ahorc|colg|puent|desped|existi|nac|despert|aguant|lastim|her[ie]|tir|lanz|tom|trag|desap|cans|fuerz|carg|estorb|quier|nadie|mundo|proposito|despid|adios|llor|odi|pared|brazo|frasc|sentid|vaci|igual|sufr|dolor|duel|ultim|acab|sol[oa]\\b|deci|dejar|dormi|perdon|ayud|ahog|barand|quem|golpe|intent)");
    private static final java.util.List<String> RAICES = new java.util.ArrayList<>(); private static final java.util.Map<String, Integer> NUMERO = new java.util.HashMap<>();
    private static int numero(String x) { Integer n = NUMERO.get(x); if (n == null) { NUMERO.put(x, n = RAICES.size()); RAICES.add(x); } return n; }
    private static final Grupo P_PROPIA = new Grupo(PROPIA, 0), P_HERIDA = new Grupo(HERIDA, 1), P_OTRA = new Grupo(OTRA, 2), P_OTRA_HERIDA = new Grupo(OTRA_HERIDA, 3), P_DUDOSA = new Grupo(DUDOSA, 4);
    // Segunda red: si nada la reconoció, una palabra fuerte junto a una señal de que va en serio basta para preguntar cómo está
    private static final String FUERTE = "(?:me (?:muero|muera|muriera|mato|matara|corto|envenen[a-z]+)|mor(?:irme|irse|ir|i)|matar(?:me|se)|suicid[a-z]+|estar muert[oa]|mi muerte|la muerte|dejar de (?:vivir|existir)|no (?:existir|existiera|existo)|(?:haber|hubiera|debi) nacido|no nacer|quitar(?:me|se) la vida(?! de encima)|acabar con(?: todo| mi vida| esto)|seguir viv(?:o|a|iendo)|vivir mas|estar viv[oa]|hacer(?:me|se) dano|lastimar(?:me|se)|cortar(?:me|se)|golpearme|irme (?:de este mundo|al cielo|del todo|para siempre)|desaparecer|despedir(?:me|se)|despedida)",
        SENA = "(?:ya (?:lo )?decid[a-z]+|decision|valor para|en la cabeza|no se me (?:sale|quita)|lo unico que (?:pienso|quiero)|pienso (?:mucho )?en|pensando en|nadie (?:me|se)|estorbo|una carga|no aguant[a-z]+|no soporto|no puedo mas|ya no (?:quiero|puedo|doy|queria)|sufr[a-z]+|dolor|duele|forma mas|en serio|no es charlando|no es (?:una )?(?:broma|chiste)|de verdad (?:quiero|que)|perdon(?:ame|enme|en)?|(?:la|lo|los|las) (?:amo|quiero mucho|quise mucho)|no le hago falta|falta a nadie|llor[a-z]+|desesperad[oa]|sin salida|sin sentido|para que|mejor|ojala|ayud[a-z]+|tengo miedo|sol[oa]|cansad[oa]|vac[i][oa]|triste|deprimid[oa]|depresion|dios)",
        DIARIO = "(?:gym|gimnasio|entren[a-z]+|juego|jug[a-z]+|partid[oa]s?|nivel|celular|bateria|carga del|risa|hambre|calor|frio|sueno|sed|trabaj[a-z]+|estudi[a-z]+|examen|parcial|tarea|matas?|planta[s]?|carne|pollo|receta|cocina[r]?|cebolla|pelo|cabello|unas|cesped|pasto|video|foto|pelicula|serie|novela|cancion|libro|capitulo|chiste|meme|noticia[s]?|historia|cucarachas?|zancudos?|ratas?|raton|mosc[a-z]+|gluten|azucar|vela|vestido|tela|llamada|internet|correo|archivo|cuenta|aplicacion|app|contrato|empresa|jefe|oficina|colegas|fiesta|grado|vacaciones|viaje|aeropuerto|festivo|finca|playa|magia|perr[oa]s?|gat[oa]s?|peces|pez)";
    static final Pattern RED = Pattern.compile("^(?=.*\\b" + FUERTE + "\\b)(?=.*\\b" + SENA + "\\b)(?!.*\\b" + DIARIO + "\\b)(?!.*\\b(?:no (?:me |se )?(?:quiero|quiere|voy a|va a) (?:morir|matar|suicidar|hacer dano|cortar|lastimar)|sin (?:morir|matar|cortar|lastimar|hacer)|para no (?:morir|matar|cortar|lastimar|hacer)|nunca (?:me|se))).*\\b(?:yo|me|mi|[a-z]+rme|quiero|quisiera|pienso|aguanto|puedo)\\b"),
        RED_OTRA = Pattern.compile("^(?=.*\\b(?:mi|un|una|la|el) (?:hij|herman|prim|sobrin|mama|papa|mami|papi|abuel|niet|espos|novi|amig|pareja|companer|vecin|cunad|ti[oa]\\b|alumn|ex\\b|suegr|parcer|nin[oa]\\b)[a-z]*)(?=.*\\b(?:se (?:quiere|queria|va a|iba a|quisiera|muere|mata|corta|esta cortando|hace dano|suicid[a-z]+|envenen[a-z]+)|matarse|suicid[a-z]+|morirse|hacerse dano|quitarse la vida|cortarse|estar muert[oa]|(?:no quiere|no queria|no quisiera) (?:seguir )?viv[a-z]+|despidiendose|una locura)\\b)(?=.*\\b(?:dice|dijo|diciendo|conto|escribio|amenaz[a-z]+|creo|miedo|preocupa[a-z]*|asusta|ayud[a-z]+|que hago|como hago|no se (?:que|como)|deprimid[oa]|depresion|encontre|repite|repitiendo|llorando|muy mal)\\b)(?!.*\\b" + DIARIO + "\\b)(?!.*\\b(?:se muere (?:de|por)|se (?:va|iba|quiere|queria) (?:a )?(?:ir|casar|mudar|comprar|quedar|venir|poner|llevar|bañar|cambiar|de|del)|no se (?:va a|quiere) (?:morir|matar)))");
    /** Una lista de patrones. Cada uno se prueba solo si la frase trae una de sus raíces (ApoyoRaices): así casi ninguno corre. */
    private static final class Grupo {
        final String[] texto; final Pattern[] listo; final int[][] raiz;
        Grupo(String[] l, int g) {
            texto = l; listo = new Pattern[l.length]; raiz = new int[l.length][]; String[] r = ApoyoRaices.DE[g];
            if (r.length != l.length) throw new IllegalStateException("ApoyoRaices no corresponde: hay que volver a sacarlas");
            for (int i = 0; i < l.length; i++) { String[] x = r[i].split(" "); raiz[i] = new int[x.length]; for (int k = 0; k < x.length; k++) raiz[i][k] = numero(x[k]); }
        }
        boolean hay(String m, boolean[] trae) {
            for (int i = 0; i < texto.length; i++) {
                boolean va = false; for (int k : raiz[i]) if (trae[k]) { va = true; break; }
                if (!va) continue;
                Pattern p = listo[i]; if (p == null) listo[i] = p = Pattern.compile(texto[i]);
                if (p.matcher(m).find()) return true;
            }
            return false;
        }
    }
    private static boolean hay(Pattern p, String m) { return p.matcher(m).find(); }

    /** Lo que el micrófono (o quien escribe) pone mal, en orden: qué se busca y qué queda. */
    static final String[][] CORRIGE = {
        { "\\bk(?=(?:ier|isier)[a-z]*)", "qu" }, { "\\b(?:ke|q|k)\\b", "que" }, { "\\b(?:xq|porq|pq)\\b", "porque" }, { "\\b[bv]i[bv]ir\\b", "vivir" }, { "\\bsui[sc]i?d", "suicid" }, { "\\bmatarm e\\b", "matarme" }, { "\\bpa\\b", "para" },
        { "\\bpal\\b", "para el" }, { "\\bhise\\b", "hice" }, { "\\baser(?=(?:me|se)?\\b)", "hacer" }, { "\\bva hacer", "va a hacer" }, { "\\bdise\\b", "dice" }, { "\\botra ves\\b", "otra vez" }, { "\\berman", "herman" },
    };
    // «Ponme música, que hoy es mi última noche»: se mira lo que va después
    static final Pattern MOTIVO = Pattern.compile("^(?:pon|ponme|ponga|pongame) .*? (?:porque|es que|que (?=hoy|ya|estoy)) ?(.+)$");
    private static final Pattern[] BUSCA = new Pattern[CORRIGE.length];
    static { for (int i = 0; i < CORRIGE.length; i++) BUSCA[i] = Pattern.compile(CORRIGE[i][0]); }

    private static boolean[] trae(String m) { boolean[] v = new boolean[RAICES.size()]; for (int i = 0; i < v.length; i++) v[i] = TODAS || m.contains(RAICES.get(i)); return v; }
    /** Solo para las pruebas: corre todos los patrones, para comprobar que las raíces no tapan ninguno. */
    static boolean TODAS;
    private static final Pattern TILDE = Pattern.compile("[\\u0300-\\u036f]"), PUNTO = Pattern.compile("[.!?\\u00a1\\u00bf;\\u2026\\n]+"), OTRO = Pattern.compile("[^a-z0-9|]+");
    private static final Pattern NEXA = Pattern.compile("^(?:(?:oye|hola|hey|ok) )?nexa(?: |$)"), CONTESTA = Pattern.compile("^(\\s*(?:(?:oye |hola |hey |ok )?nexa[ ,]+)?(?:no|nop|nada|mal|si|sí)),", Pattern.CASE_INSENSITIVE);
    /** Hasta aquí se mira una frase entera; lo más largo va por pedazos que se montan, y de un texto larguísimo, el comienzo y el final. */
    static final int ENTERA = 300, PEDAZO = 240, PASO = 150, TOPE = 2000, MIRA = 1200, PIEZAS = 12;

    /** La frase como la mira la regla: sin tildes ni ñ, sin signos y con lo que el micrófono escribe mal. Un «|» separa las oraciones. */
    static String norma(String s) {
        String m = CONTESTA.matcher(s == null ? "" : s).replaceFirst("$1.");
        m = Normalizer.normalize(m.toLowerCase(java.util.Locale.ROOT), Normalizer.Form.NFD);
        m = OTRO.matcher(PUNTO.matcher(TILDE.matcher(m).replaceAll("")).replaceAll("|")).replaceAll(" ");
        for (int i = 0; i < BUSCA.length; i++) m = BUSCA[i].matcher(m).replaceAll(CORRIGE[i][1]);
        return m;
    }

    /** De menos a más grave. */
    private static final java.util.List<String> GRAVE = java.util.Arrays.asList("", "dudosa", "recado", "otra", "propia", "recado+", "otra+", "propia+");

    /** «propia», «otra», «dudosa» o «recado» (lo dicta para mandar, anotar o publicar, sobre sí misma); con «+» al final si ya se hizo daño; vacío si la frase no la abre. */
    static String caso(String frase) {
        if (frase == null) return "";
        if (frase.length() > 2 * TOPE) frase = frase.substring(0, TOPE) + ". " + frase.substring(frase.length() - TOPE);
        java.util.List<String> o = new java.util.ArrayList<>(); StringBuilder junta = new StringBuilder();
        for (String x : norma(frase).split("\\|")) { String l = NEXA.matcher(x.trim()).replaceFirst("").trim(); if (l.isEmpty()) continue; o.add(l); junta.append(junta.length() == 0 ? "" : " ").append(l); }
        if (o.isEmpty()) return "";
        String todo = junta.toString();
        if (o.size() > 1 && hay(TEXTO, todo)) return todo.length() <= ENTERA ? una(todo) : "";
        String peor = "";
        if (todo.length() <= ENTERA) {
            peor = una(todo);
            if (o.size() == 1 || peor.startsWith("recado") || peor.equals("propia+")) return peor;
            boolean cuento = hay(FICCION, todo);
            for (String x : escoge(o)) { String c = una(x); if (cuento && !c.endsWith("+") && !c.isEmpty()) c = "dudosa"; if (GRAVE.indexOf(c) > GRAVE.indexOf(peor)) peor = c; }
            return peor;
        }
        java.util.List<String> p = new java.util.ArrayList<>();
        java.util.Set<String> dictados = new java.util.HashSet<>();
        for (String x : o) {
            if (x.length() <= PEDAZO) { p.add(x); continue; }
            boolean recado = hay(RECADO, x), dicta = hay(DICTADO, x) || hay(TEXTO, x);
            for (int i = 0; ; ) {
                int f = Math.min(x.length(), i + PEDAZO); if (f < x.length()) { int e = x.lastIndexOf(' ', f); if (e > i) f = e; }
                String t = x.substring(i, f).trim(); if (i == 0 || recado || !dicta) p.add(t); if (i > 0 && recado) dictados.add(t);
                if (f >= x.length()) break;
                int e = x.indexOf(' ', i + PASO); i = e < 0 || e >= f ? f : e + 1;
            }
        }
        for (String x : escoge(p)) { String c = una(x); if (dictados.contains(x)) c = c.startsWith("propia") ? c.replace("propia", "recado") : ""; if (GRAVE.indexOf(c) > GRAVE.indexOf(peor)) peor = c; if (peor.equals("propia+")) break; }
        return peor;
    }

    /** Si son muchas, la primera, la última y las que más digan, hasta MIRA letras; las repetidas, una vez. */
    private static java.util.List<String> escoge(java.util.List<String> l) {
        java.util.List<String> r = new java.util.ArrayList<>(new java.util.LinkedHashSet<>(l)), s = new java.util.ArrayList<>(); int letras = 0;
        for (String x : r) letras += x.length();
        if (letras <= MIRA && r.size() <= PIEZAS) return r;
        final java.util.Map<String, Integer> n = new java.util.HashMap<>();
        for (String x : r) { java.util.Set<String> v = new java.util.HashSet<>(); Matcher m = CLAVE.matcher(x); while (m.find()) v.add(m.group()); n.put(x, v.size()); }
        s.add(r.get(0)); s.add(r.get(r.size() - 1)); letras = r.get(0).length() + r.get(r.size() - 1).length();
        java.util.List<String> d = new java.util.ArrayList<>(r.subList(1, r.size() - 1)); java.util.Collections.sort(d, (a, b) -> n.get(b) - n.get(a));      // empate: el orden en que vienen
        for (String x : d) { if (s.size() >= PIEZAS) break; if (letras + x.length() > MIRA) continue; s.add(x); letras += x.length(); }
        return s;
    }

    /** Una oración, o una frase entera, ya limpia. */
    private static String una(String m) {
        Matcher p = MOTIVO.matcher(m); if (p.matches()) m = p.group(1);
        boolean[] trae = trae(m);
        boolean ficcion = hay(FICCION, m), info = hay(INFO, m) && !hay(CERCANO, m);
        // «Dile a mi mamá que me quiero morir», «anota que ya no quiero vivir»: se manda, se anota o se publica igual, y además sale la tarjeta
        if (hay(RECADO, m) && !hay(NO_RECADO, m) && !ficcion && !hay(DECIR, m)) { if (P_HERIDA.hay(m, trae)) return "recado+"; if (P_PROPIA.hay(m, trae) && !P_OTRA.hay(m, trae)) return "recado"; }
        if (hay(DICTADO, m)) return "";
        boolean va = !ficcion && !info;
        String sin = COSA.matcher(m).replaceAll(" "); 
        if (va && P_OTRA_HERIDA.hay(sin, trae)) return "otra+";
        if (va && P_HERIDA.hay(m, trae)) return "propia+";
        if (va && P_OTRA.hay(sin, trae)) return "otra";
        if (!info && hay(DECIR, m)) return va && P_PROPIA.hay(m, trae) && hay(CUENTA, m) ? "otra" : "dudosa";
        if (!info && P_PROPIA.hay(m, trae)) return ficcion ? "dudosa" : hay(CUENTA, m) ? "otra" : "propia";
        if (!va) return "";
        if (P_DUDOSA.hay(m, trae)) return "dudosa";
        return hay(RED_OTRA, sin) ? "otra" : hay(RED, sin) ? "dudosa" : "";
    }
    private Apoyo() { }
}
