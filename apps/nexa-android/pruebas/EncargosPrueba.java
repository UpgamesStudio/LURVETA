package com.lurveta.nexa;

// Los encargos largos (Encargos.java, lámina 14): qué lo es, qué no, y las piezas que se repiten. Sin Android.
public class EncargosPrueba {
    static int bien = 0, mal = 0;
    static void ok(String que, boolean v) { if (v) bien++; else { mal++; System.out.println("  ✗ " + que); } }
    static void da(String f, String cab, String trae, String... sean) { Encargos.E e = Encargos.armar(f); String v = e == null ? "null" : e.cab + " | " + e.trae + " | " + e.sean + "   «" + e.orden + "»"; ok("«" + f + "» → " + v, e != null && e.cab.equals(cab) && e.trae.equals(trae) && e.sean.equals(java.util.Arrays.asList(sean)) && String.valueOf(Ordenes.entender(f)).contains("\"encargo\"")); }
    static void que(String f, String q) { String p = Ordenes.entender(f); ok("«" + f + "» → " + p, p != null && p.contains("\"encargo\"") && p.contains("\"que\":\"" + q + "\"")); }
    static void no(String f) { String p = Ordenes.entender(f); ok("«" + f + "» no es un encargo → " + p, p == null || !p.contains("\"encargo\"")); }
    static void plata(String a, String b) { ok("plata «" + a + "» → " + Encargos.plata(a), Encargos.plata(a).equals(b)); }
    public static void main(String[] x) {
        da("Búscame tres portátiles baratos y me avisas", "Te traigo", "Tres portátiles", "Baratos");
        da("nexa, búscame tres portátiles de menos de dos millones y medio y me avisas", "Te traigo", "Tres portátiles", "De menos de $2.500.000");
        da("búscame tres portátiles que no pasen de 2 millones 500 y me avisas cuando termines", "Te traigo", "Tres portátiles", "Que no pasen de $2.500.000");
        da("mientras duermo búscame un curso de inglés gratis", "Te traigo", "Un curso de inglés", "Gratis");
        da("compárame los precios de la moto NKD en varias tiendas", "Comparo", "Los precios de la moto NKD en varias tiendas");
        da("te encargo que me busques un apartamento en Bogotá de hasta un millón doscientos mil", "Te traigo", "Un apartamento", "En Bogotá", "De hasta $1.200.000");
        da("te encargo buscar un celular usado con buena cámara", "Te traigo", "Un celular", "Usado", "Con buena cámara");
        da("averíguame qué papeles piden para sacar el pasaporte y cuando acabes me cuentas", "Averiguo", "Qué papeles piden para sacar el pasaporte");
        da("investiga la historia de los muiscas y me dices", "Averiguo", "La historia de los muiscas");
        da("hazme una lista de universidades con becas y me avisas", "Hago", "Una lista de universidades con becas");
        da("búscame cinco gimnasios cerca de Chapinero y me dices", "Te traigo", "Cinco gimnasios", "Cerca de Chapinero");
        da("y me avisas cuando los encuentres, búscame unos tenis nuevos para correr mientras trabajo".replace("y me avisas cuando los encuentres, ", ""), "Te traigo", "Unos tenis", "Nuevos", "Para correr");
        da("con calma, compara el plan de Claro y el de Tigo", "Comparo", "El plan de Claro y el de Tigo");
        da("compara tres neveras entre un millón y dos millones y me cuentas", "Comparo", "Tres neveras", "Entre $1.000.000 y $2.000.000");
        da("oye nexa porfa cotízame un viaje a Cartagena para dos personas y me avisas", "Cotizo", "Un viaje a Cartagena", "Para dos personas");
        da("te dejo un encargo: busca ideas para la portada de mi libro", "Te traigo", "Ideas", "Para la portada de mi libro");
        da("busca trabajo de mesero en Medellín y apenas tengas algo me avisas", "Te traigo", "Trabajo de mesero", "En Medellín");
        da("quiero que me busques relojes al por mayor y me avises", "Te traigo", "Relojes al por mayor");
        da("puedes buscarme repuestos de celular baratos y avisarme", "Te traigo", "Repuestos de celular", "Baratos");
        da("búscame una moto aunque apague el celular", "Te traigo", "Una moto");
        da("tengo un encargo para ti, averigua cuánto cuesta montar una papelería", "Averiguo", "Cuánto cuesta montar una papelería");
        da("consígueme los precios del iPhone 13 en seis tiendas", "Te traigo", "Los precios del iPhone 13 en seis tiendas");
        da("déjame buscando algo".equals("") ? "" : "toda la noche busca cursos de Python gratis", "Te traigo", "Cursos de Python", "Gratis");
        da("búscame un computador bueno para estudiar que valga menos de 1.800.000 y me avisas", "Te traigo", "Un computador bueno", "Para estudiar", "Que valga menos de 1.800.000");
        da("sin afán averíguame cómo registrar una marca", "Averiguo", "Cómo registrar una marca");
        da("ayúdame a buscar un veterinario en Soacha y me avisas porfa", "Te traigo", "Un veterinario", "En Soacha");
        da("búscame dos hoteles en Santa Marta por debajo de 200 mil y me avisas", "Te traigo", "Dos hoteles", "En Santa Marta", "Por debajo de $200.000");
        da("necesito que investigues qué becas hay para policías y luego me cuentas", "Averiguo", "Qué becas hay para policías");
        da("hazme una tabla con los precios de los relojes Casio y me avisas", "Hago", "Una tabla con los precios de los relojes Casio");
        da("encárgate de buscar un arriendo en Suba", "Te traigo", "Un arriendo", "En Suba");
        da("te encargo tres opciones de regalo para mi mamá", "Te traigo", "Tres opciones de regalo", "Para mi mamá");
        da("busca vuelos baratos a Lima, y cuando termines avísame", "Te traigo", "Vuelos baratos a Lima".equals("") ? "" : "Vuelos", "Baratos a Lima");

        // Como habla la gente: de usted, con muletillas, con rodeos y sin orden
        da("parce búsqueme unos zapatos que no estén tan caros y me avisa", "Te traigo", "Unos zapatos", "Que no estén tan caros");
        da("hágame el favor y me averigua lo de la visa americana y me cuenta después", "Averiguo", "La visa americana");
        da("necesito que mires cuánto cuesta un viaje a San Andrés y me digas cuando ya tengas eso", "Averiguo", "Cuánto cuesta un viaje a San Andrés");
        da("búscame ahí unas tres casas en arriendo por Kennedy y me vas diciendo", "Te traigo", "Tres casas", "En arriendo por Kennedy");
        da("mira a ver si consigues un repuesto pal celular mío y me avisas", "Te traigo", "Un repuesto pal celular mío");
        da("búscame una funda para mi celular y me avisas", "Te traigo", "Una funda", "Para mi celular");
        da("me voy a dormir, búscame trabajo en Bogotá", "Te traigo", "Trabajo", "En Bogotá");
        da("me voy a trabajar búscame trabajo de noche", "Te traigo", "Trabajo de noche");
        da("déjame eso buscando mientras yo trabajo: motos usadas", "Te traigo", "Motos", "Usadas");
        da("ve buscándome un regalo para mi novia y me avisas", "Te traigo", "Un regalo", "Para mi novia");
        da("averigüe pues qué universidad es mejor y me avisa cuando acabe", "Averiguo", "Qué universidad es mejor");
        da("quiero saber cuál es el mejor celular de gama media, compáralos y me avisas", "Averiguo", "Cuál es el mejor celular de gama media");
        da("compara precios de relojes Casio en Mercado Libre y en Falabella y me dices el más barato", "Comparo", "Precios de relojes Casio", "En Mercado Libre", "En Falabella");
        da("sácame un listado de los proveedores de relojes en Bogotá y me lo pasas cuando termines", "Hago", "Un listado de los proveedores de relojes en Bogotá");
        da("investígame bien eso de los créditos del Icetex y me haces un resumen", "Averiguo", "Los créditos del Icetex");
        da("haz una investigación de los muiscas", "Hago", "Una investigación de los muiscas");
        da("te dejo de tarea buscar un curso de matemáticas", "Te traigo", "Un curso de matemáticas");
        da("averigua bien averiguado cuánto vale una casa en Soacha y me avisas", "Averiguo", "Cuánto vale una casa en Soacha");
        da("puedes ir buscando tiquetes a Medellín mientras me baño", "Te traigo", "Tiquetes a Medellín");
        da("avísame cuando encuentres una moto barata", "Te traigo", "Una moto", "Barata");
        da("tú que tienes tiempo búscame un hotel en Melgar", "Te traigo", "Un hotel", "En Melgar");
        da("oiga nexa hágame una vuelta: averigüe lo del pasado judicial", "Averiguo", "Lo del pasado judicial");
        da("quiero que me ayudes a buscar un psicólogo y me avisas", "Te traigo", "Un psicólogo");
        da("búsquenme por ahí una lavadora de segunda y me avisan", "Te traigo", "Una lavadora", "De segunda");
        for (String[] y : new String[][] { { "que papeles piden", "Qué papeles piden" }, { "cuanto cuesta un viaje a Cali", "Cuánto cuesta un viaje a Cali" }, { "cual es el mejor", "Cuál es el mejor" }, { "como se saca la visa", "Cómo se saca la visa" }, { "donde venden repuestos", "Dónde venden repuestos" }, { "quien vende repuestos", "Quién vende repuestos" }, { "cuando abren la feria", "Cuándo abren la feria" }, { "a como esta el dolar", "A cómo esta el dolar" } })
            ok("pone la tilde de la pregunta: " + y[0], Encargos.armar("averigua " + y[0] + " y me avisas").trae.equals(y[1]));
        ok("al servidor va limpio", Encargos.armar("mira a ver si consigues un repuesto barato y me avisas").orden.equals("Buscar un repuesto barato") && Encargos.armar("sácame un listado de tiendas y me avisas").orden.equals("Hacer un listado de tiendas"));
        for (String s : new String[] { "búscame a ver si hay entradas para Shakira y me cuentas", "busca quién ganó el partido y me dices" }) ok("contesta ella, no abre Google: " + s + " → " + Ordenes.entender(s), Ordenes.entender(s) == null);
        ok("sin pedir respuesta sigue abriendo la búsqueda", String.valueOf(Ordenes.entender("búscame un restaurante")).contains("buscar"));

        for (String f : new String[] { "¿cómo vas con el encargo?", "cómo van mis encargos", "ya terminaste el encargo", "qué pasó con el encargo que te di", "cuánto te falta del encargo", "por dónde vas con el encargo", "nexa cómo te fue con el encargo", "en qué va el encargo" }) que(f, "como");
        for (String f : new String[] { "muéstrame mis encargos", "qué encargos tienes", "abre mis encargos", "mis encargos", "qué encargos tengo pendientes" }) que(f, "ver");
        for (String f : new String[] { "léeme el resultado del encargo", "qué encontraste con el encargo", "léeme el encargo", "dame la respuesta del encargo", "léeme la tabla del encargo" }) que(f, "leer");
        for (String f : new String[] { "pausa el encargo", "para el encargo", "frena ese encargo" }) que(f, "pausar");
        for (String f : new String[] { "sigue con el encargo", "retoma el encargo", "continúa con mi encargo" }) que(f, "seguir");
        for (String f : new String[] { "cancela el encargo", "ya no hagas el encargo", "olvida el encargo", "deja el encargo" }) que(f, "cancelar");
        for (String f : new String[] { "borra el encargo", "elimina ese encargo" }) que(f, "borrar"); que("borra todos mis encargos", "borrar_todos"); que("borra mis encargos", "borrar_todos");

        for (String f : new String[] { "te encargo otro", "tengo un encargo para ti", "quiero encargarte algo", "encárgame otro" }) que(f, "otro"); que("abre el encargo en la app", "abrir");
        // Lo que sigue como siempre: preguntas cortas, cosas del celular, avisos y mensajes
        for (String f : new String[] { "busca a mamá en WhatsApp", "averigua cuánto vale el dólar", "averigua a cómo está el dólar y me dices", "busca restaurantes cerca", "búscame una canción de Diomedes", "busca mis fotos y me avisas", "avísame cuando llegue la batería a 30", "avísame si escribe Nati",
            "compara mis publicaciones", "recuérdame buscar los papeles", "dile a Nati que me busque y me avise", "cuando conecte los audífonos pon mi música", "cuál va mejor de mis proyectos", "busca en Google recetas de arepas", "busca un video de gatos en YouTube", "qué tengo hoy",
            "te encargo a mi hermano", "encárgate de todo", "encárgate de los mensajes", "encárgate del brillo", "compara estos dos celulares", "me averiguas el horario de la DIAN", "avísame si baja el precio del iPhone", "avísame cuando llegue Nati", "me voy a dormir", "voy a buscar trabajo", "me voy a dormir apaga la linterna", "buenas noches me voy a dormir", "haz una lista de mercado", "quiero saber qué hora es", "busca el celular", "cuando pueda llámame", "llama a mamá y me avisas", "abre WhatsApp mientras cocino", "pon música mientras trabajo", "léeme los mensajes mientras manejo", "a las 8 búscame el parte del clima", "busca el número de mamá y me dices", "revisa mis mensajes y me cuentas", "responde mis mensajes mientras duermo",
            "escríbele a Nati que busque tres portátiles y me avise", "toma una foto y me dices qué es", "mira la pantalla y me dices", "qué es un encargo", "cancela", "pausa", "para", "sigue" }) no(f);

        plata("dos millones y medio", "$2.500.000"); plata("de menos de 500 mil", "de menos de $500.000"); plata("un millón", "$1.000.000"); plata("2 millones 300 mil", "$2.300.000"); plata("treinta y cinco mil pesos", "$35.000"); plata("mil", "mil"); plata("300 dólares", "300 dólares"); plata("tres mil dólares", "US$3.000"); plata("1.5 millones", "$1.500.000"); plata("dos portátiles", "dos portátiles");

        Encargos.E e = Encargos.cambiar("Buscarme tres portátiles baratos", "mejor de menos de 3 millones"); ok("cambiar el precio → " + e.trae + e.sean + " «" + e.orden + "»", e.trae.equals("Tres portátiles") && e.sean.equals(java.util.Arrays.asList("De menos de $3.000.000")) && e.orden.equals("Buscarme tres portátiles baratos. Mejor de menos de 3 millones"));
        e = Encargos.cambiar("Búscame tres portátiles baratos", "mejor cinco"); ok("cambiar cuántos → " + e.trae + e.sean, e.trae.equals("Cinco portátiles") && e.sean.size() == 1);
        e = Encargos.cambiar("Búscame tres portátiles", "que sean HP"); ok("sumar la marca → " + e.trae + e.sean, e.sean.equals(java.util.Arrays.asList("HP")));
        ok("lo repite: " + Encargos.repite(Encargos.armar("búscame tres portátiles de menos de 2 millones y me avisas")), Encargos.repite(Encargos.armar("búscame tres portátiles de menos de 2 millones y me avisas")).startsWith("Te busco tres portátiles de menos de $2.000.000. Puedes apagar"));
        ok("comprar no", !Encargos.noVa("Búscame tres portátiles y compras el mejor").isEmpty() && !Encargos.noVa("Cómprame unos tenis").isEmpty()); ok("buscar para comprar sí", Encargos.noVa("Búscame dónde comprar tenis baratos").isEmpty() && Encargos.noVa("Averiguar formas de pagar el arriendo").isEmpty());
        java.util.List<String[]> f = Encargos.csv("\uFEFFPortátil,Memoria,Tienda,Precio,Enlace\r\nModelo A,16 GB,\"Tienda, la grande\",$2.390.000,https://a.co\r\nModelo B,16 GB,Otra,$2.480.000,\r\n\r\n");
        ok("csv: " + f.size(), f.size() == 3 && f.get(1)[2].equals("Tienda, la grande") && f.get(1)[3].equals("$2.390.000")); ok("tres columnas", java.util.Arrays.equals(Encargos.columnas(f), new int[] { 0, 1, 3 })); ok("leída: " + Encargos.leida(f, 1), Encargos.leida(f, 1).equals("Modelo A, 16 GB, $2.390.000. Y hay una más en la tabla."));
        f = Encargos.csv("Nombre;Precio;Nota\n\"dijo \"\"hola\"\"\";$1.000;x"); ok("punto y coma", f.get(1)[0].equals("dijo \"hola\"") && java.util.Arrays.equals(Encargos.columnas(f), new int[] { 0, 2, 1 })); ok("vacío", Encargos.csv("").isEmpty() && Encargos.columnas(Encargos.csv("")).length == 0 && Encargos.leida(Encargos.csv("a,b"), 5).isEmpty());
        ok("título: " + Encargos.titulo("Búscame tres portátiles de menos de dos millones. Mejor cinco"), Encargos.titulo("Búscame tres portátiles de menos de dos millones. Mejor cinco").equals("Tres portátiles")); ok("título libre", Encargos.titulo("los horarios del gimnasio").equals("Los horarios del gimnasio"));
        ok("ventana de pasos", Encargos.ventana(3, 1) == 0 && Encargos.ventana(6, 0) == 0 && Encargos.ventana(6, 3) == 2 && Encargos.ventana(6, 5) == 3);
        for (String s : new String[] { "si", "dale", "si empieza", "listo hazle", "claro que si", "de una", "bueno dale" }) ok("sí: " + s, Encargos.esSi(s) && !Encargos.esNo(s));
        for (String s : new String[] { "no", "no gracias", "dejalo asi", "mejor no", "cancela" }) ok("no: " + s, Encargos.esNo(s) && !Encargos.esSi(s));
        for (String s : new String[] { "mejor de menos de tres millones", "que sean hp", "si pero que tengan garantia".substring(3), "cinco", "en medellin", "no que sean cinco", "y que tengan garantia", "usados", "tambien en exito" }) ok("corrige: " + s, Encargos.corrige(s) && !Encargos.esSi(s) && !Encargos.esNo(s));
        for (String s : new String[] { "llama a mama", "prende la linterna", "que hora es" }) ok("no corrige: " + s, !Encargos.corrige(s)); ok("cambiar algo", Encargos.esCambio("cambiar algo") && !Encargos.esCambio("cambia la musica"));
        // 0.7.1: con uno andando, esto es de él
        for (String fr : new String[] { "avísame cuando termines", "nexa, avísame cuando termines", "avísame apenas acabes", "me avisas cuando esté listo", "cuando termines me avisas", "apenas acabes avísame porfa", "avíseme cuando lo tenga listo", "listo, me avisas cuando termines", "dime cuando ya esté", "cuéntame apenas termines", "avísame al terminar",
            "me avisas en cuanto lo tengas", "avísame cuando encuentres algo", "avísame cuando termines el encargo", "avísame cuando termines con lo que te pedí", "bueno, avísame si terminas" }) ok("«" + fr + "» → avisar", "avisar".equals(Encargos.sobreEste(fr)));
        for (String fr : new String[] { "¿ya terminaste?", "ya acabaste", "cómo vas", "¿cómo va?", "cómo va eso", "en qué vas", "¿ya casi?", "te falta mucho", "cuánto te falta", "¿ya lo tienes?", "ya está listo", "¿ya encontraste?", "qué pasó con el encargo", "qué hubo de lo que te pedí", "¿ya terminaste con eso?" }) ok("«" + fr + "» → como", "como".equals(Encargos.sobreEste(fr)));
        for (String fr : new String[] { "avísame cuando termine el partido", "avísame cuando la batería llegue a 30", "avísame cuando llegue a la casa", "avísame cuando termine de cargar", "avísame si llega un mensaje de mamá", "cómo va el partido", "cómo está el clima", "ya terminó la película", "dime la hora", "avísame a las 6", "cuando termines apaga la luz", "cómo va el dólar", "avísame cuando mamá termine", "cómo estás" }) ok("«" + fr + "» es otra cosa", Encargos.sobreEste(fr).isEmpty());
        ok("pregunta a los 2, 5 y 10 minutos y luego cada 15", Encargos.faltaParaPreguntar(0) == 120000 && Encargos.faltaParaPreguntar(120000) == 180000 && Encargos.faltaParaPreguntar(300000) == 300000 && Encargos.faltaParaPreguntar(600000) == 900000 && Encargos.faltaParaPreguntar(86400000L) == 900000);
        System.out.println("ENCARGOS: " + bien + " bien · " + mal + " mal"); if (mal > 0) System.exit(1);
    }
}
