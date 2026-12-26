package com.lurveta.nexa;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

// Valida el plan que devuelve el servidor (POST /nexus/plan) antes de ejecutarlo: solo acciones que esta versión conoce,
// con sus datos y tamaños, y nada que envíe, llame o publique si la frase no lo pidió. El contrato está en el README.
// Java puro (sin clases de Android) para poder probarlo en cualquier máquina: pruebas/PlanPrueba.java.
final class Plan {
    private Plan() {}

    /** Lo que no se hizo en algo que corría solo por falta de un permiso: «No pude bajar el brillo ni publicar, me falta un permiso». */
    static String sinPermiso(java.util.List<String> que) {
        java.util.List<String> l = new java.util.ArrayList<>(new java.util.LinkedHashSet<>(que));
        return "No pude " + String.join(" ni ", l) + (l.size() > 1 ? ", me faltan permisos." : ", me falta un permiso.");
    }

    /** Los tipos que esta versión ejecuta por un camino directo. Se mandan al servidor para que no use otros. */
    static final String[] ACCIONES = {
        "abrir_app", "buscar", "elegir", "video", "musica", "media", "chat", "whatsapp", "llamar", "colgar", "brillo", "volumen", "bloquear", "apagar",
        "captura", "inicio", "atras", "recientes", "notificaciones", "linterna", "ajuste", "alarma", "temporizador", "info", "pantalla", "publicar",
        "capacidades", "tocar", "escribir", "decir", "despertar",
        // 0.5 (el servidor las devuelve cuando tenga la propuesta de recordatorios y mensajes; mientras, las ignora)
        "recordatorio", "agenda", "recordatorio_quitar", "mensajes", "responder", "ubicacion", "navegar", "rutina",
    };
    static final int MAX_PASOS = 6;
    /** La versión del contrato que entiende esta app. El servidor solo devuelve los campos nuevos (modo, destino, literal) a quien la manda. */
    static final String VERSION = "0.6.0";

    private static final String[][] CAMPOS = {
        // tipo, campos obligatorios (separados por |; «a/b» = al menos uno), campos opcionales
        { "abrir_app", "app", "" }, { "buscar", "texto", "donde" }, { "elegir", "n", "" }, { "video", "texto", "app" }, { "musica", "", "texto|app|mias" }, { "media", "tecla", "" },
        { "chat", "contacto", "app" }, { "whatsapp", "contacto/destino", "texto|app|modo|literal" }, { "llamar", "contacto", "app" }, { "colgar", "", "" },
        { "brillo", "nivel/direccion", "poco" }, { "volumen", "nivel/direccion", "poco" }, { "bloquear", "", "" }, { "apagar", "modo", "" },
        { "captura", "", "" }, { "inicio", "", "" }, { "atras", "", "" }, { "recientes", "", "" }, { "notificaciones", "", "" },
        { "linterna", "estado", "" }, { "ajuste", "cual|estado", "" }, { "alarma", "hora", "minuto" }, { "temporizador", "segundos", "" }, { "info", "que", "" },
        { "pantalla", "modo", "idioma|pregunta" }, { "publicar", "orden", "archivo" }, { "capacidades", "", "modo" }, { "tocar", "texto", "" }, { "escribir", "texto", "" }, { "decir", "texto", "" }, { "despertar", "", "" },
        { "recordatorio", "texto", "dia|hora|minuto|duda|en_segundos|cita" }, { "agenda", "", "dia" }, { "recordatorio_quitar", "texto", "" },
        { "mensajes", "", "app|de|modo" }, { "responder", "texto", "" }, { "ubicacion", "", "" }, { "navegar", "destino", "modo" }, { "rutina", "nombre", "" },
    };
    private static final Map<String, String> VALORES = new LinkedHashMap<>();
    static {
        VALORES.put("media.tecla", "play|pausa|siguiente|anterior");
        VALORES.put("buscar.donde", "google|youtube|tiktok|spotify|play store|maps|chrome|internet|web|navegador");
        VALORES.put("video.app", "youtube|tiktok");
        VALORES.put("musica.mias", "si");
        VALORES.put("chat.app", "whatsapp|whatsapp business");
        VALORES.put("whatsapp.app", "whatsapp|whatsapp business");
        // 0.6: «pregúntale a mamita cómo está» (modo), al chat que está a la vista o a un asistente (destino), o tal cual se dijo (literal)
        VALORES.put("whatsapp.modo", "pregunta|saludo");
        VALORES.put("whatsapp.destino", "aqui|app");
        VALORES.put("whatsapp.literal", "si");
        VALORES.put("llamar.app", "telefono|whatsapp|whatsapp business");
        VALORES.put("brillo.direccion", "subir|bajar");
        VALORES.put("volumen.direccion", "subir|bajar");
        VALORES.put("apagar.modo", "apagar|reiniciar");
        VALORES.put("linterna.estado", "encender|apagar");
        VALORES.put("ajuste.cual", "wifi|bluetooth");
        VALORES.put("navegar.modo", "caminando|carro|bus|bici");
        VALORES.put("ajuste.estado", "encender|apagar");
        VALORES.put("info.que", "bateria|hora|fecha|almacenamiento|volumen|red");
        VALORES.put("pantalla.modo", "describir|leer|traducir|pregunta|botones");
        VALORES.put("capacidades.modo", "ejemplos");
        String dia = "hoy|manana|pasado|lunes|martes|miercoles|jueves|viernes|sabado|domingo|\\d{4}[- ]\\d{2}[- ]\\d{2}";
        VALORES.put("recordatorio.dia", dia);
        VALORES.put("agenda.dia", dia);
        VALORES.put("mensajes.app", "whatsapp|whatsapp business");
        VALORES.put("mensajes.modo", "leer|audio|resumen|siguiente|repite|duda");
    }
    // campo numérico → { mínimo, máximo }
    private static final Map<String, int[]> NUMEROS = new LinkedHashMap<>();
    static {
        NUMEROS.put("elegir.n", new int[] { 1, 5 });
        NUMEROS.put("brillo.nivel", new int[] { 0, 100 });
        NUMEROS.put("volumen.nivel", new int[] { 0, 100 });
        NUMEROS.put("alarma.hora", new int[] { 0, 23 });
        NUMEROS.put("alarma.minuto", new int[] { 0, 59 });
        NUMEROS.put("temporizador.segundos", new int[] { 1, 86400 });
        NUMEROS.put("recordatorio.hora", new int[] { 0, 23 });
        NUMEROS.put("recordatorio.minuto", new int[] { 0, 59 });
        NUMEROS.put("recordatorio.en_segundos", new int[] { 1, 604800 });
    }

    static final class Resultado {
        final List<Map<String, String>> pasos = new ArrayList<>();
        String motivo;                           // por qué se descartó el plan entero; null si vale
        boolean vale() { return motivo == null && !pasos.isEmpty(); }
    }

    private static String[] fila(String tipo) {
        for (String[] f : CAMPOS) if (f[0].equals(tipo)) return f;
        return null;
    }

    static boolean esNumero(String tipo, String campo) { return NUMEROS.containsKey(tipo + "." + campo); }

    /** ¿La frase nombra ese botón? Alguna palabra de su etiqueta (de 3 letras o más) dicha tal cual. */
    static boolean nombra(String dicho, String etiqueta) {
        String d = " " + Parecido.llano(dicho) + " ", et = Parecido.llano(etiqueta == null ? "" : etiqueta);
        // El botón de encendido cuenta como nombrado si la frase pide apagar o prender algo («apaga la tele»); «apágate» no
        if (et.matches(".*\\b(?:apagar|apagado|apaga|encender|encendido|enciende|prender|prendido|power|on|off)\\b.*")
            && d.matches(".*\\b(?:apaga|apagala|apagalo|apagar|apaguen|prende|prendela|prendelo|prender|enciende|enciendela|enciendelo|encender)\\b.*")) return true;
        for (String w : Parecido.llano(etiqueta == null ? "" : etiqueta).split(" ")) if (w.length() >= 3 && d.contains(" " + w + " ")) return true;
        return false;
    }

    /**
     * @param pasos  lo que mandó el servidor: una lista de { tipo, …datos } con todos los valores como texto
     * @param frase  lo que dijo la persona, para no hacer nada que no pidió
     */
    static Resultado validar(List<Map<String, String>> pasos, String frase) {
        Resultado r = new Resultado();
        if (pasos == null || pasos.isEmpty()) { r.motivo = "el plan vino vacío"; return r; }
        if (pasos.size() > MAX_PASOS) { r.motivo = "el plan trae demasiados pasos"; return r; }
        boolean actuar = Cuidado.pideActuar(frase);
        String dicho = Parecido.llano(frase == null ? "" : frase);
        for (Map<String, String> p : pasos) {
            String tipo = p == null ? null : p.get("tipo");
            String[] f = tipo == null ? null : fila(tipo);
            if (f == null || !Arrays.asList(ACCIONES).contains(tipo)) { r.motivo = "una acción que no conozco: " + tipo; return r; }
            Map<String, String> limpio = new LinkedHashMap<>();
            limpio.put("tipo", tipo);
            List<String> permitidos = new ArrayList<>();
            for (String grupo : (f[1] + "|" + f[2]).split("\\|")) for (String c : grupo.split("/")) if (!c.isEmpty()) permitidos.add(c);
            for (String c : permitidos) {
                String v = p.get(c);
                if (v == null) continue;
                v = v.replaceAll("[\\u0000-\\u001f\\u007f]+", " ").trim();
                if (v.isEmpty()) continue;
                int[] rango = NUMEROS.get(tipo + "." + c);
                if (rango != null) {
                    int n;
                    try { n = (int) Math.round(Double.parseDouble(v)); } catch (Exception e) { r.motivo = "un número que no entiendo en " + tipo; return r; }
                    if (n < rango[0] || n > rango[1]) { r.motivo = "un número fuera de rango en " + tipo; return r; }
                    v = String.valueOf(n);
                } else {
                    String vale = VALORES.get(tipo + "." + c);
                    if (vale != null) { v = Parecido.llano(v); if (!v.matches(vale)) { r.motivo = "un dato que no conozco en " + tipo + ": " + c; return r; } }
                    else if (c.equals("poco")) v = "1";
                    else if (c.equals("duda") || c.equals("cita")) { if (!Parecido.llano(v).matches("true|1|si")) continue; v = "true"; }
                    else if (v.length() > 500) v = v.substring(0, 500);
                }
                limpio.put(c, v);
            }
            for (String grupo : f[1].split("\\|")) {
                if (grupo.isEmpty()) continue;
                boolean alguno = false;
                for (String c : grupo.split("/")) alguno |= limpio.containsKey(c);
                if (!alguno) { r.motivo = "a " + tipo + " le falta " + grupo.replace("/", " o "); return r; }
            }
            // Nada que la persona no pidió: enviar, llamar, publicar o escribir en un campo
            boolean envia = (tipo.equals("whatsapp") && (limpio.containsKey("texto") || limpio.containsKey("modo"))) || tipo.equals("publicar") || tipo.equals("escribir") || tipo.equals("responder");
            if (envia && !actuar) { r.motivo = "el plan quería enviar o publicar algo que no pediste"; return r; }
            if (tipo.equals("llamar") && !actuar) { r.motivo = "el plan quería llamar y no lo pediste"; return r; }
            if (tipo.equals("tocar") && !actuar && Cuidado.riesgoDeTocar(limpio.get("texto"), "", "", "") != null) { r.motivo = "el plan quería tocar un botón que envía o cambia algo"; return r; }
            // 0.6.11: el wifi o el bluetooth solo se tocan si la frase los nombra (así se apagó el wifi con un «apágate»)
            if (tipo.equals("ajuste") && !dicho.matches(".*\\b(?:wifi|wi fi|guaifai|guifi|internet|red|redes|bluetooth|blutu\\w*|datos)\\b.*")) { r.motivo = "el plan quería cambiar el " + limpio.get("cual") + " y la frase no lo nombra"; return r; }
            // 0.6.11: un botón que apaga, enciende o cambia algo (el de encendido de un control de tele, un interruptor) solo si la frase lo nombra
            if (tipo.equals("tocar") && Cuidado.esInterruptor(limpio.get("texto")) && !nombra(dicho, limpio.get("texto"))) { r.motivo = "el plan quería tocar «" + limpio.get("texto") + "» y la frase no lo nombra"; return r; }
            // Apagar el celular solo si la frase lo nombra; apagar la pantalla es bloquear
            if (tipo.equals("apagar") && (!dicho.matches(".*\\b(?:celular|cel|telefono|movil|dispositivo|equipo)\\b.*") || (dicho.matches(".*\\bpantalla\\b.*") && !dicho.matches(".*\\b(?:apaga\\w*|reinicia\\w*) (?:el |mi |este )?(?:celular|cel|telefono|movil)\\b.*")))) {
                limpio.clear(); limpio.put("tipo", "bloquear");
                if (!dicho.matches(".*\\bpantalla\\b.*")) { r.motivo = "el plan quería apagar el celular y la frase no lo nombra"; return r; }
            }
            // «telefono» es la llamada de siempre: sin app (con app, la llamada sale por WhatsApp)
            if (tipo.equals("llamar") && "telefono".equals(limpio.get("app"))) limpio.remove("app");
            // 0.6.4: si la frase habla de un audio, un mensaje o un chat, el plan no lo manda a música, a video ni a YouTube
            if ((tipo.equals("musica") || tipo.equals("video") || (tipo.equals("buscar") && (limpio.get("donde") == null || limpio.get("donde").matches("youtube|tiktok"))))
                && Ordenes.hablaDeMensajes(dicho) && !Ordenes.pideMedio(dicho)) {
                limpio.clear(); limpio.put("tipo", "mensajes"); limpio.put("modo", "duda");
            }
            r.pasos.add(limpio);
        }
        return r;
    }
}
