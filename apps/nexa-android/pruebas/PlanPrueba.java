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
        // 0.6.4: una frase de audios o mensajes no termina en YouTube ni en la música, aunque el plan lo diga
        Plan.Resultado yt = Plan.validar(plan(p("tipo", "musica", "texto", "el audio que ella envió")), "reproduce el audio que ella envió");
        ok("audio de un chat: el plan no lo manda a la música", yt.vale() && "mensajes".equals(yt.pasos.get(0).get("tipo")) && "duda".equals(yt.pasos.get(0).get("modo")));
        Plan.Resultado yt2 = Plan.validar(plan(p("tipo", "buscar", "texto", "lo que me dijo nati", "donde", "youtube")), "ponme lo que me dijo nati");
        ok("lo que me dijo: tampoco a YouTube", yt2.vale() && "mensajes".equals(yt2.pasos.get(0).get("tipo")));
        Plan.Resultado can = Plan.validar(plan(p("tipo", "musica", "texto", "despacito")), "pon la canción despacito");
        ok("una canción sigue siendo música", can.vale() && "musica".equals(can.pasos.get(0).get("tipo")));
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
        // 0.6: lo nuevo del servidor para mensajes (modo, destino, literal)
        Plan.Resultado n = Plan.validar(plan(p("tipo", "whatsapp", "contacto", "Mamita", "texto", "como sigue", "modo", "pregunta")), "será que le preguntas a mamita cómo sigue");
        ok("una pregunta del servidor pasa con su modo", n.vale() && "pregunta".equals(n.pasos.get(0).get("modo")) && "como sigue".equals(n.pasos.get(0).get("texto")));
        n = Plan.validar(plan(p("tipo", "whatsapp", "destino", "aqui", "texto", "ya voy")), "escribe aquí que ya voy");
        ok("al chat que está a la vista, sin contacto", n.vale() && "aqui".equals(n.pasos.get(0).get("destino")));
        n = Plan.validar(plan(p("tipo", "whatsapp", "contacto", "Claude", "destino", "app", "texto", "hola", "literal", "si")), "dile a claude hola");
        ok("a un asistente, tal cual se dijo", n.vale() && "app".equals(n.pasos.get(0).get("destino")) && "si".equals(n.pasos.get(0).get("literal")));
        n = Plan.validar(plan(p("tipo", "whatsapp", "contacto", "Nati", "modo", "saludo")), "saluda a nati de mi parte");
        ok("un saludo no necesita texto", n.vale() && "saludo".equals(n.pasos.get(0).get("modo")));
        ok("un saludo que nadie pidió no pasa", !Plan.validar(plan(p("tipo", "whatsapp", "contacto", "Nati", "modo", "saludo")), "entra al chat de nati").vale());
        ok("una pregunta que nadie pidió no pasa", !Plan.validar(plan(p("tipo", "whatsapp", "contacto", "Nati", "texto", "como esta", "modo", "pregunta")), "abre whatsapp").vale());
        ok("un modo que no existe descarta el plan", !Plan.validar(plan(p("tipo", "whatsapp", "contacto", "Nati", "texto", "hola", "modo", "difusion")), "dile a nati hola").vale());
        ok("un destino que no existe descarta el plan", !Plan.validar(plan(p("tipo", "whatsapp", "contacto", "Nati", "texto", "hola", "destino", "todos")), "dile a nati hola").vale());
        ok("sin contacto ni destino no hay a quién", !Plan.validar(plan(p("tipo", "whatsapp", "texto", "hola")), "dile hola").vale());
        ok("«averigua con» también es pedir un envío", Plan.validar(plan(p("tipo", "whatsapp", "contacto", "Nati", "texto", "a que hora llega", "modo", "pregunta")), "averigua con nati a qué hora llega").vale());
        ok("«averigua» a secas no lo es", !Plan.validar(plan(p("tipo", "whatsapp", "contacto", "Nati", "texto", "el clima", "modo", "pregunta")), "averigua el clima de mañana").vale());
        ok("la versión del contrato que manda la app", "0.6.0".equals(Plan.VERSION));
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
        ok("cada acción del contrato tiene su fila", Plan.validar(plan(p("tipo", "info", "que", "bateria"), p("tipo", "media", "tecla", "pausa"), p("tipo", "pantalla", "modo", "leer"), p("tipo", "ajuste", "cual", "wifi", "estado", "apagar")), "pausa, lee la pantalla y apaga el wifi").vale());
        // 0.6.11: el plan nunca apaga ni cambia algo que la frase no nombra (así se apagaron el wifi y la tele sin pedirlo)
        ok("«cállate» no apaga el wifi", !Plan.validar(plan(p("tipo", "ajuste", "cual", "wifi", "estado", "apagar")), "cállate").vale());
        ok("una charla sin nombrarlo no apaga el wifi", !Plan.validar(plan(p("tipo", "ajuste", "cual", "wifi", "estado", "apagar")), "y entonces le dije que no fuera").vale());
        ok("«quítale el internet» sí apaga el wifi", Plan.validar(plan(p("tipo", "ajuste", "cual", "wifi", "estado", "apagar")), "quítale el internet").vale());
        ok("«apágate» no toca el botón de apagar la tele", !Plan.validar(plan(p("tipo", "tocar", "texto", "Apagar")), "apágate").vale());
        ok("una charla no toca el botón de encendido", !Plan.validar(plan(p("tipo", "tocar", "texto", "Power")), "qué rico ese partido").vale());
        ok("«apaga la tele» sí toca «Apagar»", Plan.validar(plan(p("tipo", "tocar", "texto", "Apagar")), "apaga la tele").vale());
        ok("tocar «Buscar» sigue igual aunque no lo nombre", Plan.validar(plan(p("tipo", "tocar", "texto", "Buscar")), "busca recetas de arepas").vale());
        // Las formas exactas que devuelve el servidor (modulos/nexus/plan.js), con los valores como texto, igual que los pasa la app
        String todo = "envía un mensaje, llama, publica y sube, escribe, apaga el celular y el bluetooth";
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
        // 0.5: recordatorios y mensajes, con la forma del contrato del servidor
        r = Plan.validar(plan(p("tipo", "recordatorio", "texto", "entregar la tarea", "dia", "manana", "hora", "15", "minuto", "0")), "mañana a las 3 pm tengo que entregar una tarea, recuérdamelo");
        ok("recordatorio con día y hora", r.vale() && "15".equals(r.pasos.get(0).get("hora")) && "manana".equals(r.pasos.get(0).get("dia")));
        r = Plan.validar(plan(p("tipo", "recordatorio", "texto", "cita con el odontólogo", "dia", "viernes", "hora", "10", "minuto", "0", "duda", "true", "cita", "true")), "recuérdame el viernes la cita con el odontólogo a las 10");
        ok("recordatorio con duda y cita", r.vale() && "true".equals(r.pasos.get(0).get("duda")) && "true".equals(r.pasos.get(0).get("cita")));
        ok("recordatorio con «en una hora»", Plan.validar(plan(p("tipo", "recordatorio", "texto", "sacar la ropa", "en_segundos", "3600")), "avísame en una hora que saque la ropa").vale());
        ok("recordatorio con una fecha", Plan.validar(plan(p("tipo", "recordatorio", "texto", "pagar", "dia", "2027-01-04", "hora", "8", "minuto", "0")), "recuérdame pagar el 4 de enero a las 8").vale());
        ok("recordatorio sin texto no", !Plan.validar(plan(p("tipo", "recordatorio", "dia", "manana")), "recuérdame mañana").vale());
        ok("recordatorio con un día raro no", !Plan.validar(plan(p("tipo", "recordatorio", "texto", "x", "dia", "anteayer")), "recuérdame x").vale());
        ok("recordatorio con una hora imposible no", !Plan.validar(plan(p("tipo", "recordatorio", "texto", "x", "hora", "25")), "recuérdame x a las 25").vale());
        ok("agenda, con día y sin día", Plan.validar(plan(p("tipo", "agenda", "dia", "manana")), "qué tengo mañana").vale() && Plan.validar(plan(p("tipo", "agenda")), "qué tengo pendiente").vale());
        ok("quitar un recordatorio", Plan.validar(plan(p("tipo", "recordatorio_quitar", "texto", "la tarea")), "cancela lo de la tarea").vale());
        ok("leer mensajes", Plan.validar(plan(p("tipo", "mensajes", "app", "WhatsApp Business", "de", "mamá")), "léeme lo que me mandó mamá al business").vale());
        ok("responder sin pedirlo no", !Plan.validar(plan(p("tipo", "responder", "texto", "ya voy")), "léeme los mensajes").vale());
        ok("ubicación y ruta", Plan.validar(plan(p("tipo", "ubicacion")), "dónde estoy").vale() && Plan.validar(plan(p("tipo", "navegar", "destino", "la casa", "modo", "caminando")), "llévame a la casa caminando").vale());
        ok("ruta sin destino no, y con un modo raro tampoco", !Plan.validar(plan(p("tipo", "navegar")), "llévame").vale() && !Plan.validar(plan(p("tipo", "navegar", "destino", "la casa", "modo", "volando")), "llévame a la casa").vale());
        ok("una rutina por su nombre", Plan.validar(plan(p("tipo", "rutina", "nombre", "buenas noches")), "buenas noches").vale() && !Plan.validar(plan(p("tipo", "rutina")), "haz la rutina").vale());
        ok("el servidor no puede crear ni borrar rutinas", !Plan.validar(plan(p("tipo", "rutina_crear", "nombre", "x")), "crea una rutina").vale() && !Plan.validar(plan(p("tipo", "rutina_borrar", "nombre", "x")), "borra la rutina x").vale());
        ok("responder pedido sí", Plan.validar(plan(p("tipo", "responder", "texto", "ya voy")), "respóndele que ya voy").vale());
        for (String t : Plan.ACCIONES) ok("«" + t + "» está en la tabla de campos", !"una acción que no conozco: ".concat(t).equals(Plan.validar(plan(p("tipo", t)), "envía llama publica escribe apaga el celular").motivo));
        ok("lo que falta por un permiso se dice sin repetir", Plan.sinPermiso(java.util.Arrays.asList("bajar el brillo", "bajar el brillo")).equals("No pude bajar el brillo, me falta un permiso.") && Plan.sinPermiso(java.util.Arrays.asList("bajar el brillo", "buscar el archivo para publicarlo")).equals("No pude bajar el brillo ni buscar el archivo para publicarlo, me faltan permisos."));
        System.out.println(bien + " bien · " + mal + " mal");
        System.exit(mal == 0 ? 0 : 1);
    }
}
