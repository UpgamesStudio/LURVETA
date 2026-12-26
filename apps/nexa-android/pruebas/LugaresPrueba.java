package com.lurveta.nexa;

import java.util.ArrayList;
import java.util.List;

// Prueba de la ubicación (Lugares.java): qué entiende, cómo dice una dirección y qué ruta abre. Sin Android:
//   java -cp /tmp/ordenes com.lurveta.nexa.LugaresPrueba
public class LugaresPrueba {
    static int bien = 0, mal = 0;
    static void ok(String que, boolean v) { if (v) bien++; else { mal++; System.out.println("  ✗ " + que); } }
    static void es(String frase, String esperado) {
        String r = Ordenes.entender(frase);
        boolean v = esperado == null ? r == null || !r.matches(".*\"tipo\":\"(?:ubicacion|navegar|lugar_guardar|lugar_quitar|lugares)\".*") : ("[" + esperado + "]").equals(r);
        if (v) bien++; else { mal++; System.out.println("  ✗ " + frase + "\n      esperado: " + esperado + "\n      obtenido: " + r); }
    }
    static void varias(String esperado, String... frases) { for (String f : frases) es(f, esperado); }
    static Lugares.L lugar(String nombre, String direccion, double lat, double lng, boolean punto) { Lugares.L l = new Lugares.L(); l.nombre = nombre; l.direccion = direccion; l.lat = lat; l.lng = lng; l.punto = punto; return l; }

    public static void main(String[] a) {
        // ── ¿Dónde estoy? ──
        varias("{\"tipo\":\"ubicacion\"}", "¿dónde estoy?", "nexa, ¿dónde estoy?", "dime dónde estoy", "oye dónde estoy", "sabes dónde estoy", "dónde estoy ahora", "en dónde estoy", "dónde me encuentro", "dónde estamos",
            "cuál es mi ubicación", "dime mi ubicación", "dame mi ubicación actual", "cuál es mi dirección", "mi ubicación", "en qué barrio estoy", "en qué calle estoy", "en qué dirección estoy", "en qué ciudad estoy",
            "qué dirección es esta", "qué calle es esta", "qué barrio es este", "por dónde voy", "dónde ando", "dónde queda esto");
        // La pantalla se sigue preguntando de sus otras formas
        varias(null, "dónde quedé", "dónde estoy metido", "en qué app estoy", "¿qué estoy viendo?", "dónde está el botón de enviar", "dónde quedó mi celular");

        // ── Guardar un lugar ──
        varias("{\"tipo\":\"lugar_guardar\",\"nombre\":\"casa\"}", "mi casa es aquí", "nexa, mi casa es aquí", "mi casa queda aquí", "la casa es acá", "aquí es mi casa", "aquí vivo", "acá queda mi casa", "guarda que mi casa es aquí",
            "guarda este lugar como mi casa", "guarda esta ubicación como casa", "guarda aquí como la casa", "guarda donde estoy como casa", "anota este sitio como mi casa", "mi casa es donde estoy");
        varias("{\"tipo\":\"lugar_guardar\",\"nombre\":\"trabajo\"}", "mi trabajo es aquí", "aquí trabajo", "aquí es el trabajo", "guarda este lugar como el trabajo", "marca este punto como trabajo");
        es("guarda este lugar como la casa de mi mamá", "{\"tipo\":\"lugar_guardar\",\"nombre\":\"casa de mi mamá\"}");
        es("la tienda de don Luis queda aquí", "{\"tipo\":\"lugar_guardar\",\"nombre\":\"tienda de don Luis\"}".toLowerCase().replace("luis", "luis"));
        es("mi casa queda en la calle 10 número 5-20 en Soacha", "{\"tipo\":\"lugar_guardar\",\"nombre\":\"casa\",\"direccion\":\"calle 10 número 5-20 en Soacha\"}");
        es("el trabajo queda en carrera 7 con calle 72", "{\"tipo\":\"lugar_guardar\",\"nombre\":\"trabajo\",\"direccion\":\"carrera 7 con calle 72\"}");
        es("mi casa está en el barrio Compartir, manzana 4 casa 12", "{\"tipo\":\"lugar_guardar\",\"nombre\":\"casa\",\"direccion\":\"barrio Compartir, manzana 4 casa 12\"}");
        varias(null, "el problema es aquí", "la idea es esta", "aquí es", "el botón está aquí", "mi celular está aquí");

        // ── Llévame ──
        varias("{\"tipo\":\"navegar\",\"destino\":\"la casa\"}", "llévame a la casa", "nexa, llévame a la casa", "llévame hasta la casa", "guíame a la casa", "cómo llego a la casa", "dime cómo llegar a la casa", "quiero ir a la casa",
            "necesito llegar a la casa", "ruta a la casa", "abre la ruta a la casa", "ponme la ruta para la casa", "navega a la casa", "llévame de vuelta a la casa", "indícame cómo llego a la casa");
        varias("{\"tipo\":\"navegar\",\"destino\":\"casa\"}", "llévame a casa", "quiero volver a casa", "cómo llego a casa", "llévame pa casa");
        varias("{\"tipo\":\"navegar\",\"destino\":\"trabajo\"}", "llévame al trabajo", "cómo llego al trabajo");
        es("llévame a la casa caminando", "{\"tipo\":\"navegar\",\"destino\":\"la casa\",\"modo\":\"caminando\"}");
        es("llévame a la casa a pie", "{\"tipo\":\"navegar\",\"destino\":\"la casa\",\"modo\":\"caminando\"}");
        es("cómo llego al trabajo en bus", "{\"tipo\":\"navegar\",\"destino\":\"trabajo\",\"modo\":\"bus\"}");
        es("llévame al centro comercial Mercurio en carro", "{\"tipo\":\"navegar\",\"destino\":\"centro comercial Mercurio\",\"modo\":\"carro\"}");
        es("quiero ir a la terminal de transporte en transmilenio", "{\"tipo\":\"navegar\",\"destino\":\"la terminal de transporte\",\"modo\":\"bus\"}");
        es("llévame a la calle 13 con carrera 7 en bici", "{\"tipo\":\"navegar\",\"destino\":\"la calle 13 con carrera 7\",\"modo\":\"bici\"}");
        es("llévame donde mi mamá", "{\"tipo\":\"navegar\",\"destino\":\"mi mamá\"}");
        // No es un sitio
        varias(null, "llévame al inicio", "llévame a la pantalla de inicio", "cómo llego a fin de mes", "quiero ir a comer", "necesito ir a dormir", "necesito ir al baño", "tengo que ir a trabajar", "cómo voy", "la ruta");
        es("llévame al inicio", null);
        ok("«llévame al inicio» sigue siendo la pantalla de inicio", "[{\"tipo\":\"inicio\"}]".equals(Ordenes.entender("llévame al inicio")));

        // ── Borrar y listar ──
        varias("{\"tipo\":\"lugar_quitar\",\"nombre\":\"trabajo\"}", "borra el lugar trabajo", "elimina el lugar guardado del trabajo", "olvida dónde queda el trabajo", "quita la dirección de mi trabajo");
        varias("{\"tipo\":\"lugares\"}", "qué lugares tengo guardados", "mis lugares", "dime mis lugares guardados", "cuáles son mis lugares", "qué sitios tengo guardados", "lugares guardados");
        // Lo de los recordatorios no se confunde con lugares
        ok("«borra lo de la tarea» sigue siendo un recordatorio", Ordenes.entender("borra lo de la tarea").contains("recordatorio_quitar"));

        // ── El nombre con que se guarda ──
        ok("mi casa, la casa y casa son el mismo", Lugares.nombre("Mi casa").equals("casa") && Lugares.nombre("la casa").equals("casa") && Lugares.nombre("casa").equals("casa") && Lugares.nombre("a mi casa").equals("casa"));
        ok("un nombre propio se conserva", Lugares.nombre("la tienda de don Luis").equals("tienda de don luis"));
        List<Lugares.L> todos = new ArrayList<>();
        todos.add(lugar("casa", "", 4.5981, -74.0761, true));
        todos.add(lugar("casa de mi mamá", "calle 10 # 5-20, Soacha", 0, 0, false));
        ok("busca la casa dicha de varias formas", Lugares.buscar(todos, "la casa") == todos.get(0) && Lugares.buscar(todos, "mi casa") == todos.get(0) && Lugares.buscar(todos, "casa") == todos.get(0));
        ok("busca la casa de mamá aunque falte el «mi»", Lugares.buscar(todos, "la casa de mamá") == todos.get(1) && Lugares.buscar(todos, "casa de mi mama") == todos.get(1));
        ok("un sitio que no está guardado no aparece", Lugares.buscar(todos, "el trabajo") == null && Lugares.buscar(todos, "la terminal") == null);
        ok("casa y trabajo son sitios propios; la terminal no", Lugares.propio("la casa") && Lugares.propio("mi trabajo") && Lugares.propio("la casa de mi mamá") && !Lugares.propio("la terminal de transporte") && !Lugares.propio("Éxito de la 80"));

        // ── El modo ──
        ok("modos", Lugares.modo("caminando").equals("caminando") && Lugares.modo("a pie").equals("caminando") && Lugares.modo("voy en bus").equals("bus") && Lugares.modo("en transmilenio").equals("bus")
            && Lugares.modo("en carro").equals("carro") && Lugares.modo("en moto").equals("carro") && Lugares.modo("en cicla").equals("bici") && Lugares.modo("no sé").isEmpty());

        // ── Decir una dirección ──
        ok("abreviaturas leídas", Lugares.leida("Cra. 7 #12-40").equals("carrera 7 número 12-40") && Lugares.leida("Cl. 72 # 10 - 34").equals("calle 72 número 10 - 34") && Lugares.leida("Av. Boyacá No. 15-20").equals("avenida Boyacá número 15-20")
            && Lugares.leida("Dg. 40 Sur").equals("diagonal 40 Sur") && Lugares.leida("Ak 68 #24-10").equals("avenida carrera 68 número 24-10"));
        ok("una dirección sin abreviaturas queda igual", Lugares.leida("calle 10 número 5-20 en Soacha").equals("calle 10 número 5-20 en Soacha"));
        ok("dónde estoy, con buena señal", Lugares.dondeDicho("Cra. 7 #12-40", "La Candelaria", "Bogotá", null, 12f).equals("Estás en la carrera 7 número 12-40, La Candelaria, Bogotá."));
        ok("con señal regular dice «cerca de»", Lugares.dondeDicho("Cl. 13 #4-20", "", "Soacha", null, 90f).equals("Estás cerca de la calle 13 número 4-20, Soacha."));
        ok("con mala señal lo avisa", Lugares.dondeDicho("", "Compartir", "Soacha", null, 800f).equals("No tengo buena señal de ubicación. Más o menos estás por Compartir, Soacha."));
        ok("solo con la línea entera, sin país ni código postal", Lugares.dondeDicho("", "", "", "Cra. 7 #12-40, La Candelaria, Bogotá, 111711, Colombia", 10f).equals("Estás en la carrera 7 número 12-40, La Candelaria, Bogotá."));
        ok("barrio y ciudad iguales no se repiten", Lugares.dondeDicho("Calle 5", "Soacha", "Soacha", null, 10f).equals("Estás en la calle 5, Soacha."));
        ok("sin nada, nada", Lugares.dondeDicho("", "", "", "", 10f).isEmpty());
        ok("coordenadas de oído", Lugares.coordenadas(4.59812, -74.07613).equals("latitud 4 coma 5981, longitud menos 74 coma 0761"));
        ok("hace cuánto", Lugares.haceDicho(40000).equals("un minuto") && Lugares.haceDicho(12 * 60000).equals("12 minutos") && Lugares.haceDicho(70 * 60000).equals("una hora") && Lugares.haceDicho(5 * 3600000).equals("5 horas"));

        // ── La ruta ──
        ok("ruta a un punto, caminando", Lugares.ruta(todos.get(0), "la casa", "caminando").equals("google.navigation:q=4.598100,-74.076100&mode=w"));
        ok("ruta en carro y en bici", Lugares.ruta(todos.get(0), "", "carro").endsWith("&mode=d") && Lugares.ruta(todos.get(0), "", "bici").endsWith("&mode=b"));
        ok("ruta en bus: las opciones de transporte", Lugares.ruta(todos.get(0), "", "bus").equals("https://www.google.com/maps/dir/?api=1&destination=4.598100,-74.076100&travelmode=transit"));
        ok("ruta a una dirección dictada", Lugares.ruta(todos.get(1), "", "carro").equals("google.navigation:q=calle+10+%23+5-20%2C+Soacha&mode=d"));
        ok("ruta a un sitio cualquiera", Lugares.ruta(null, "terminal de transporte", "caminando").equals("google.navigation:q=terminal+de+transporte&mode=w"));
        ok("sin Google Maps, cualquier mapa", Lugares.rutaSimple(todos.get(0), "").equals("geo:4.598100,-74.076100?q=4.598100,-74.076100") && Lugares.rutaSimple(null, "la terminal").equals("geo:0,0?q=la+terminal"));

        // ── Lo que dice ──
        ok("guardado aquí", Lugares.guardado(todos.get(0), false).equals("Listo, guardé tu casa aquí."));
        ok("guardado con dirección", Lugares.guardado(todos.get(1), false).equals("Listo, guardé tu casa de mi mamá: calle 10 número 5-20, Soacha."));
        ok("cambiado", Lugares.guardado(todos.get(0), true).equals("Listo, cambié dónde queda tu casa."));
        ok("lista", Lugares.lista(todos).equals("Tienes 2 lugares guardados: casa; y casa de mi mamá, calle 10 número 5-20, Soacha.") && Lugares.lista(new ArrayList<>()).startsWith("No tienes lugares guardados."));
        ok("sin guardar", Lugares.sinGuardar("la casa").equals("Todavía no sé dónde queda tu casa. Dime la dirección, o cuando estés allá di: «nexa, mi casa es aquí»."));

        System.out.println("Lugares: " + bien + " bien · " + mal + " mal");
        System.exit(mal == 0 ? 0 : 1);
    }
}
