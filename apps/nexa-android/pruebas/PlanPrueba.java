package com.lurveta.nexa;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

// Prueba de la validación del plan del servidor (Plan.java). Sin Android:
//   java -cp /tmp/ordenes com.lurveta.nexa.PlanPrueba
public class PlanPrueba {
    static int bien = 0, mal = 0;
    static void ok(String que, boolean v) { if (v) bien++; else { mal++; System.out.println("  ✗ " + que); } }

    static Map<String, String> p(String... pares) { Map<String, String> m = new LinkedHashMap<>(); for (int i = 0; i + 1 < pares.length; i += 2) m.put(pares[i], pares[i + 1]); return m; }
    @SafeVarargs static List<Map<String, String>> plan(Map<String, String>... pasos) { List<Map<String, String>> l = new ArrayList<>(); for (Map<String, String> x : pasos) l.add(x); return l; }

    public static void main(String[] a) {
        Plan.Resultado r = Plan.validar(plan(p("tipo", "buscar", "texto", "querer querernos", "donde", "YouTube"), p("tipo", "elegir", "n", "1")), "abre youtube y busca querer querernos y pon el primer video");
        ok("buscar y elegir valen", r.vale() && r.pasos.size() == 2 && "youtube".equals(r.pasos.get(0).get("donde")) && "1".equals(r.pasos.get(1).get("n")));
        ok("un tipo desconocido tumba el plan", !Plan.validar(plan(p("tipo", "instalar", "app", "x")), "instala x").vale());
        ok("coordenadas no existen: tocar pide texto", !Plan.validar(plan(p("tipo", "tocar", "x", "10", "y", "20")), "toca ahí").vale());
        ok("campos de más se descartan", !Plan.validar(plan(p("tipo", "abrir_app", "app", "YouTube", "paquete", "com.mal")), "abre youtube").pasos.get(0).containsKey("paquete"));
        ok("más de seis pasos no", !Plan.validar(plan(p("tipo", "inicio"), p("tipo", "inicio"), p("tipo", "inicio"), p("tipo", "inicio"), p("tipo", "inicio"), p("tipo", "inicio"), p("tipo", "inicio")), "ve al inicio").vale());
        ok("plan vacío no", !Plan.validar(plan(), "hola").vale());
        ok("elegir 9 está fuera de rango", !Plan.validar(plan(p("tipo", "elegir", "n", "9")), "pon el noveno").vale());
        ok("brillo con nivel", Plan.validar(plan(p("tipo", "brillo", "nivel", "40")), "pon el brillo como al cuarenta").vale());
        ok("brillo sin nivel ni dirección no", !Plan.validar(plan(p("tipo", "brillo")), "el brillo").vale());
        ok("brillo con dirección rara no", !Plan.validar(plan(p("tipo", "brillo", "direccion", "al lado")), "el brillo").vale());
        // Nada que no se pidió
        ok("abrir un chat no trae mensaje", !Plan.validar(plan(p("tipo", "whatsapp", "contacto", "mamá", "texto", "hola")), "entra al chat de mamá").vale());
        ok("un mensaje pedido sí va", Plan.validar(plan(p("tipo", "whatsapp", "contacto", "mamá", "texto", "ya voy")), "dile a mamá que ya voy").vale());
        ok("el chat solo, sí", Plan.validar(plan(p("tipo", "chat", "contacto", "mamá", "app", "WhatsApp Business")), "entra a whatsapp business y entra al chat de mamá").vale());
        ok("llamar sin pedirlo no", !Plan.validar(plan(p("tipo", "llamar", "contacto", "mamá")), "busca a mamá").vale());
        ok("llamar pedido sí", Plan.validar(plan(p("tipo", "llamar", "contacto", "mamá")), "márcale a mi mamá").vale());
        ok("tocar «Enviar» sin pedirlo no", !Plan.validar(plan(p("tipo", "tocar", "texto", "Enviar")), "abre el chat").vale());
        ok("tocar «Buscar» sí", Plan.validar(plan(p("tipo", "tocar", "texto", "Buscar")), "abre el buscador").vale());
        ok("publicar sin pedirlo no", !Plan.validar(plan(p("tipo", "publicar", "orden", "x", "archivo", "a.apk")), "abre lurveta").vale());
        // La pantalla no es el celular
        r = Plan.validar(plan(p("tipo", "apagar", "modo", "apagar")), "apaga la pantalla del celular nada más");
        ok("«apaga la pantalla del celular» se vuelve bloquear", r.vale() && "bloquear".equals(r.pasos.get(0).get("tipo")));
        ok("apagar sin nombrar el celular no", !Plan.validar(plan(p("tipo", "apagar", "modo", "apagar")), "apágalo").vale());
        r = Plan.validar(plan(p("tipo", "apagar", "modo", "apagar")), "apaga el celular");
        ok("«apaga el celular» sí (y la app lo confirma en voz alta)", r.vale() && "apagar".equals(r.pasos.get(0).get("tipo")));
        ok("cada acción del contrato tiene su fila", Plan.validar(plan(p("tipo", "info", "que", "bateria"), p("tipo", "media", "tecla", "pausa"), p("tipo", "pantalla", "modo", "leer"), p("tipo", "ajuste", "cual", "wifi", "estado", "apagar")), "x").vale());
        // Las formas exactas que devuelve el servidor (modulos/nexus/plan.js), con los valores como texto, igual que los pasa la app
        String todo = "envía un mensaje, llama, publica y sube, escribe, apaga el celular";
        String[][][] delServidor = {
            { { "tipo", "abrir_app", "app", "TikTok" } }, { { "tipo", "buscar", "texto", "juegos de pc", "donde", "play store" } }, { { "tipo", "buscar", "texto", "panaderías", "donde", "maps" } },
            { { "tipo", "buscar", "texto", "arepas" } }, { { "tipo", "elegir", "n", "2" } }, { { "tipo", "video", "texto", "querer querernos", "app", "youtube" } }, { { "tipo", "musica" } },
            { { "tipo", "musica", "texto", "vallenato", "app", "spotify" } }, { { "tipo", "media", "tecla", "anterior" } }, { { "tipo", "chat", "contacto", "mamá", "app", "whatsapp business" } },
            { { "tipo", "whatsapp", "contacto", "mamá", "texto", "ya voy", "app", "whatsapp" } }, { { "tipo", "llamar", "contacto", "mamá", "app", "telefono" } }, { { "tipo", "llamar", "contacto", "mamá", "app", "whatsapp" } },
            { { "tipo", "colgar" } }, { { "tipo", "brillo", "direccion", "bajar", "poco", "true" } }, { { "tipo", "volumen", "nivel", "30" } }, { { "tipo", "bloquear" } }, { { "tipo", "apagar", "modo", "reiniciar" } },
            { { "tipo", "captura" } }, { { "tipo", "inicio" } }, { { "tipo", "atras" } }, { { "tipo", "recientes" } }, { { "tipo", "notificaciones" } }, { { "tipo", "linterna", "estado", "encender" } },
            { { "tipo", "ajuste", "cual", "bluetooth", "estado", "apagar" } }, { { "tipo", "alarma", "hora", "5", "minuto", "30" } }, { { "tipo", "temporizador", "segundos", "600" } }, { { "tipo", "info", "que", "almacenamiento" } },
            { { "tipo", "pantalla", "modo", "describir" } }, { { "tipo", "pantalla", "modo", "traducir", "idioma", "inglés" } }, { { "tipo", "publicar", "orden", "publica musica.apk", "archivo", "musica.apk" } },
            { { "tipo", "capacidades" } }, { { "tipo", "tocar", "texto", "Buscar" } }, { { "tipo", "escribir", "texto", "hola" } }, { { "tipo", "decir", "texto", "Listo" } },
        };
        for (String[][] caso : delServidor) {
            Plan.Resultado v = Plan.validar(plan(p(caso[0])), todo);
            ok("forma del servidor: " + String.join(" ", caso[0]) + (v.vale() ? "" : " → " + v.motivo), v.vale());
        }
        r = Plan.validar(plan(p("tipo", "llamar", "contacto", "mamá", "app", "telefono")), "llama a mamá");
        ok("llamar por teléfono no sale por WhatsApp", r.vale() && !r.pasos.get(0).containsKey("app"));
        r = Plan.validar(plan(p("tipo", "llamar", "contacto", "mamá", "app", "whatsapp")), "llama a mamá por whatsapp");
        ok("llamar por WhatsApp conserva la app", r.vale() && "whatsapp".equals(r.pasos.get(0).get("app")));
        for (String t : Plan.ACCIONES) ok("«" + t + "» está en la tabla de campos", !"una acción que no conozco: ".concat(t).equals(Plan.validar(plan(p("tipo", t)), "envía llama publica escribe apaga el celular").motivo));
        System.out.println(bien + " bien · " + mal + " mal");
        System.exit(mal == 0 ? 0 : 1);
    }
}
