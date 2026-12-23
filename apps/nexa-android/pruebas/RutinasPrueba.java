package com.lurveta.nexa;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import java.util.Map;

// Prueba de las rutinas (Rutinas.java): cuándo se pide una, cómo se crea por voz, qué cabe y cómo se cuenta. Sin Android:
//   java -cp /tmp/ordenes com.lurveta.nexa.RutinasPrueba
public class RutinasPrueba {
    static int bien = 0, mal = 0;
    static void ok(String que, boolean v) { if (v) bien++; else { mal++; System.out.println("  ✗ " + que); } }
    static void es(String frase, String esperado) {
        String r = Ordenes.entender(frase);
        boolean v = esperado == null ? r == null || !r.contains("\"tipo\":\"rutina") : ("[" + esperado + "]").equals(r);
        if (v) bien++; else { mal++; System.out.println("  ✗ " + frase + "\n      esperado: " + esperado + "\n      obtenido: " + r); }
    }
    static void varias(String esperado, String... frases) { for (String f : frases) es(f, esperado); }

    public static void main(String[] a) {
        Rutinas.cargadas = Rutinas.deFabrica();
        // ── Pedir una de fábrica ──
        varias("{\"tipo\":\"rutina\",\"nombre\":\"buenas noches\"}", "buenas noches", "nexa, buenas noches", "Buenas noches, Nexa.", "buenas noches nexa", "ya me voy a dormir", "me voy a dormir", "hora de dormir", "hasta mañana",
            "activa el modo noche", "pon la rutina buenas noches", "activa buenas noches", "haz la rutina de buenas noches", "modo noche");
        varias("{\"tipo\":\"rutina\",\"nombre\":\"buenos días\"}", "buenos días", "nexa, buenos días", "buenos dias nexa", "buen día", "ya me desperté", "activa la rutina buenos días");
        // Un saludo con algo más no es la rutina, y los modos del teléfono tampoco
        varias(null, "buenas noches a todos", "buenas noches, abre WhatsApp", "dile a mamá buenas noches", "pon el modo avión", "activa el modo oscuro", "quita el modo no molestar", "buenas", "buenas tardes");
        ok("«buenas, abre WhatsApp» sigue abriendo WhatsApp", "[{\"tipo\":\"abrir_app\",\"app\":\"WhatsApp\"}]".equals(Ordenes.entender("buenas, abre WhatsApp")));

        // ── Crear por voz ──
        String clase = "{\"tipo\":\"rutina_crear\",\"nombre\":\"modo clase\",\"pasos\":[{\"tipo\":\"volumen\",\"nivel\":\"0\"},{\"tipo\":\"brillo\",\"direccion\":\"bajar\"}]}";
        varias(clase, "cuando diga modo clase, silencia y baja el brillo", "cuando diga modo clase silencia y baja el brillo", "nexa, cuando diga \"modo clase\", silencia y baja el brillo", "cuando te diga modo clase silencia el celular y baja el brillo",
            "cada vez que diga modo clase, silencia y baja el brillo", "crea una rutina modo clase que silencie y baje el brillo", "crea una rutina llamada modo clase que silencie y baje el brillo", "hazme una rutina que se llame modo clase: silencia y baja el brillo");
        es("cuando diga a trabajar, abre Spotify y sube el volumen al 60", "{\"tipo\":\"rutina_crear\",\"nombre\":\"a trabajar\",\"pasos\":[{\"tipo\":\"abrir_app\",\"app\":\"Spotify\"},{\"tipo\":\"volumen\",\"nivel\":\"60\"}]}");
        es("cuando diga cine, sube el brillo y abre YouTube", "{\"tipo\":\"rutina_crear\",\"nombre\":\"cine\",\"pasos\":[{\"tipo\":\"brillo\",\"direccion\":\"subir\"},{\"tipo\":\"abrir_app\",\"app\":\"YouTube\"}]}");
        // Lo que no cabe en una rutina se dice claro, y no se guarda nada
        for (String f : new String[] { "cuando diga llegué, escríbele a mamá que ya llegué", "cuando diga auxilio, llama a mamá", "crea una rutina salida que le diga a mamá por WhatsApp que ya salí", "cuando diga adiós, apaga el celular" }) {
            String r = Ordenes.entender(f);
            ok("no cabe en una rutina: " + f, r != null && r.startsWith("[{\"tipo\":\"decir\"") && r.contains("Una rutina no envía mensajes"));
        }
        ok("«crea una rutina» sin pasos claros lo dice", Ordenes.entender("crea una rutina bonita que haga cosas lindas").contains("No entendí qué debe hacer la rutina"));
        varias(null, "cuando diga hola", "cuando diga algo me avisas", "si te digo la verdad no sé");

        // ── Lista, qué hace, borrar, agregar, restaurar ──
        varias("{\"tipo\":\"rutinas\"}", "qué rutinas tengo", "mis rutinas", "dime mis rutinas", "cuáles son mis rutinas", "qué rutinas te sabes");
        varias("{\"tipo\":\"rutina_que\",\"nombre\":\"buenas noches\"}", "qué hace buenas noches", "qué hace la rutina buenas noches", "para qué sirve buenas noches", "dime qué hace la rutina de buenas noches");
        es("qué hace YouTube", null);
        varias("{\"tipo\":\"rutina_borrar\",\"nombre\":\"buenos días\"}", "borra la rutina buenos días", "elimina la rutina de buenos días", "quita la rutina buenos días");
        es("borra la rutina modo fiesta", "{\"tipo\":\"rutina_borrar\",\"nombre\":\"modo fiesta\"}");
        es("agrégale a buenas noches una alarma a las 6", "{\"tipo\":\"rutina_agregar\",\"nombre\":\"buenas noches\",\"pasos\":[{\"tipo\":\"alarma\",\"hora\":\"6\",\"minuto\":\"0\",\"duda\":\"1\"}]}");
        es("agrega a buenos días que abra Spotify", "{\"tipo\":\"rutina_agregar\",\"nombre\":\"buenos días\",\"pasos\":[{\"tipo\":\"abrir_app\",\"app\":\"Spotify\"}]}");
        ok("agregarle un envío no se puede", Ordenes.entender("agrégale a buenas noches que le escriba a mamá que ya me acosté").contains("Una rutina no envía mensajes"));
        varias("{\"tipo\":\"rutinas_restaurar\"}", "restaura las rutinas de fábrica", "deja las rutinas como estaban", "restablece las rutinas originales");

        // ── Una creada se pide por su nombre, y una rutina no llama a otra ──
        List<Rutinas.R> l = Rutinas.deFabrica();
        l.add(Rutinas.nueva("modo clase", "[{\"tipo\":\"volumen\",\"nivel\":\"0\"},{\"tipo\":\"brillo\",\"direccion\":\"bajar\"}]", false));
        Rutinas.cargadas = l;
        varias("{\"tipo\":\"rutina\",\"nombre\":\"modo clase\"}", "modo clase", "nexa, modo clase", "activa el modo clase", "pon modo clase", "activa la rutina modo clase", "pon la rutina clase");
        es("qué hace modo clase", "{\"tipo\":\"rutina_que\",\"nombre\":\"modo clase\"}");
        es("borra el modo clase", "{\"tipo\":\"rutina_borrar\",\"nombre\":\"modo clase\"}");
        ok("una rutina no puede llamar a otra", Rutinas.pasosDe("buenas noches") == null && Rutinas.pasosDe("modo clase") == null && Ordenes.entender("cuando diga a dormir, buenas noches") == null);
        ok("después de armar una, las rutinas siguen ahí", Ordenes.entender("modo clase") != null);
        Rutinas.cargadas = Rutinas.deFabrica();

        // ── Qué cabe ──
        ok("las de fábrica caben", Rutinas.prohibido(Rutinas.deFabrica().get(0).pasos) == null && Rutinas.prohibido(Rutinas.deFabrica().get(1).pasos) == null);
        ok("enviar, llamar, publicar, escribir, tocar y apagar no caben", Rutinas.prohibido("[{\"tipo\":\"whatsapp\",\"contacto\":\"mamá\",\"texto\":\"hola\"}]") != null && Rutinas.prohibido("[{\"tipo\":\"llamar\",\"contacto\":\"mamá\"}]") != null
            && Rutinas.prohibido("[{\"tipo\":\"publicar\",\"orden\":\"x\"}]") != null && Rutinas.prohibido("[{\"tipo\":\"escribir\",\"texto\":\"x\"}]") != null && Rutinas.prohibido("[{\"tipo\":\"tocar\",\"texto\":\"Enviar\"}]") != null
            && Rutinas.prohibido("[{\"tipo\":\"apagar\",\"modo\":\"apagar\"}]") != null && Rutinas.prohibido("[{\"tipo\":\"responder\",\"texto\":\"x\"}]") != null && Rutinas.prohibido("[{\"tipo\":\"emergencia\"}]") != null);
        ok("un paso desconocido o una lista vacía no caben", Rutinas.prohibido("[{\"tipo\":\"instalar\"}]") != null && Rutinas.prohibido("[]") != null && Rutinas.prohibido(null) != null && Rutinas.prohibido("[{\"otra\":\"cosa\"}]") != null);
        StringBuilder muchos = new StringBuilder("[");
        for (int i = 0; i < 9; i++) muchos.append(i == 0 ? "" : ",").append("{\"tipo\":\"linterna\",\"estado\":\"apagar\"}");
        ok("más de ocho pasos no", Rutinas.prohibido(muchos.append("]").toString()) != null);

        // ── Leer y unir pasos ──
        List<Map<String, String>> p = Rutinas.leer("[{\"tipo\":\"buscar\",\"texto\":\"la \\\"mejor\\\" salsa\",\"donde\":\"youtube\"},{\"tipo\":\"alarma\",\"hora\":6,\"minuto\":30}]");
        ok("lee textos con comillas y números", p.size() == 2 && "la \"mejor\" salsa".equals(p.get(0).get("texto")) && "6".equals(p.get(1).get("hora")) && "30".equals(p.get(1).get("minuto")));
        ok("al unir, bloquear queda de último", Rutinas.unir("[{\"tipo\":\"brillo\",\"nivel\":\"5\"},{\"tipo\":\"bloquear\"}]", "[{\"tipo\":\"alarma\",\"hora\":\"6\"}]").equals("[{\"tipo\":\"brillo\",\"nivel\":\"5\"},{\"tipo\":\"alarma\",\"hora\":\"6\"},{\"tipo\":\"bloquear\"}]"));

        // ── Contarlo ──
        ok("qué hace buenas noches", Rutinas.queHace(Rutinas.deFabrica().get(0)).equals("«Buenas noches» va a poner el brillo al 5 por ciento, dejar la música en silencio, apagar la linterna y bloquear el celular."));
        ok("qué hace buenos días", Rutinas.queHace(Rutinas.deFabrica().get(1)).equals("«Buenos días» va a poner el volumen al 60 por ciento, poner el brillo al 60 por ciento, decirte qué tienes hoy y decirte quién te escribió."));
        ok("qué hace una creada", Rutinas.queHace(l.get(2)).equals("«Modo clase» va a dejar la música en silencio y bajar el brillo."));
        ok("la lista", Rutinas.todas(l).startsWith("Tienes 3 rutinas: «buenas noches», «buenos días» y «modo clase».") && Rutinas.todas(new ArrayList<>()).startsWith("No tienes rutinas."));
        ok("el resumen, en una frase", Rutinas.resumen("buenas noches", Arrays.asList("Puse el brillo al 5 por ciento", "Dejé la música en silencio", "Bloqueé el teléfono"), new ArrayList<>()).equals("Buenas noches. Puse el brillo al 5 por ciento. Dejé la música en silencio. Bloqueé el teléfono."));
        ok("el resumen con algo que falló", Rutinas.resumen("modo clase", Arrays.asList("Dejé la música en silencio"), Arrays.asList("No pude cambiar el brillo")).equals("Modo clase. Dejé la música en silencio. Esto no pude: No pude cambiar el brillo."));
        ok("el resumen no duplica el punto de una pregunta", Rutinas.resumen("buenos días", Arrays.asList("Puse el volumen al 60 por ciento", "Tienes 2 mensajes. ¿Te los leo?"), new ArrayList<>()).equals("Buenos días. Puse el volumen al 60 por ciento. Tienes 2 mensajes. ¿Te los leo?"));
        for (String t : Rutinas.PERMITIDOS.split("\\|")) { java.util.Map<String, String> m = new java.util.LinkedHashMap<>(); m.put("tipo", t); ok("«" + t + "» tiene cómo contarse", !Rutinas.describir(m).equals(t)); }

        System.out.println("Rutinas: " + bien + " bien · " + mal + " mal");
        System.exit(mal == 0 ? 0 : 1);
    }
}
