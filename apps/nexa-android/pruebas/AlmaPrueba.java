package com.lurveta.nexa;

import java.io.File;
import java.io.FileInputStream;
import java.io.InputStream;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Random;
import java.util.Set;

/**
 * El alma (punto 32): las frases aprobadas se leen todas, cada resultado conocido va a su situación con su dato, lo que
 * trae una advertencia o algo sin comprobar se dice tal cual, las que cambian un valor siempre lo nombran, y no se
 * repiten hasta agotar las demás.
 */
public class AlmaPrueba {
    static int bien = 0, mal = 0;

    static void ok(String que, boolean c) { if (c) bien++; else { mal++; System.out.println("MAL: " + que); } }

    public static void main(String[] args) throws Exception {
        File f = new File("android/app/src/main/assets/alma-frases.txt");
        if (!f.exists()) f = new File("apps/nexa-android/android/app/src/main/assets/alma-frases.txt");
        Map<String, List<String>> fr;
        try (InputStream in = new FileInputStream(f)) { fr = AlmaFrases.leer(in); }

        // 1. El archivo aprobado: 40 situaciones y 272 frases
        ok("40 situaciones (hay " + fr.size() + ")", fr.size() == 40);
        int cotidianas = 0;
        for (Map.Entry<String, List<String>> e : fr.entrySet()) {
            ok("«" + e.getKey() + "» trae frases", !e.getValue().isEmpty());
            cotidianas += e.getValue().size();
            Set<String> vistas = new HashSet<>();
            for (String x : e.getValue()) ok("sin repetir dentro de «" + e.getKey() + "»: " + x, vistas.add(x));
        }
        ok("272 frases (hay " + cotidianas + ")", cotidianas == 272);

        // 2. Cada resultado conocido va a su situación, con su dato
        Object[][] casos = {
            { "linterna", "Encendí la linterna", "linterna_on", null, null },
            { "linterna", "Apagué la linterna", "linterna_off", null, null },
            { "volumen", "Subí el volumen al 80 por ciento", "volumen_sube", "n", "80" },
            { "volumen", "Bajé el volumen al 20 por ciento", "volumen_baja", "n", "20" },
            { "brillo", "Subí el brillo al 70 por ciento", "brillo_sube", "n", "70" },
            { "brillo", "Bajé el brillo al 10 por ciento", "brillo_baja", "n", "10" },
            { "abrir_app", "Abrí TikTok", "abrir_app", "app", "TikTok" },
            { "video", "Busqué «querer querernos» en YouTube y ya está sonando el primer video", "video", "cosa", "«querer querernos»" },
            { "alarma", "Puse una alarma para las 6:00 de la mañana", "alarma", "hora", "6:00 de la mañana" },
            { "temporizador", "Puse un temporizador de 10 minutos. Suena cuando se cumpla", "temporizador", "cosa", "10 minutos" },
            { "info", "Son las 3:05 de la tarde", "hora", "hora", "3:05 de la tarde" },
            { "info", "Son las 9:40 de la noche", "hora_noche", "hora", "9:40" },
            { "info", "Son las 4:10 de la madrugada", "hora_madrugada", "hora", "4:10" },
            { "info", "La batería está al 12 por ciento y no se está cargando. Queda poca", "bateria_baja", "n", "12" },
            { "info", "La batería está al 85 por ciento y no se está cargando", "bateria_bien", "n", "85" },
            { "foto", "Listo, tomé la foto.", "foto", null, null },
            { "buscar", "Busqué «clima en Bogotá» en Google", "buscar", "cosa", "«clima en Bogotá»" },
            { "ajuste", "Encendí el wifi", "ajuste", "cosa", "wifi encendido" },
            { "ajuste", "Apagué el Bluetooth", "ajuste", "cosa", "Bluetooth apagado" },
            { "bloquear", "Bloqueé el teléfono", "bloquear", null, null },
        };
        for (Object[] c : casos) {
            Map<String, String> d = AlmaFrases.situacion((String) c[0], (String) c[1]);
            ok("«" + c[1] + "» va a " + c[2], d != null && c[2].equals(d.get("_")));
            if (d != null && c[3] != null) ok("«" + c[1] + "» lleva " + c[3] + "=" + c[4] + " (trae " + d.get((String) c[3]) + ")", c[4].equals(d.get((String) c[3])));
            if (d != null) ok("la situación " + c[2] + " está en el archivo", fr.containsKey(d.get("_")));
        }

        // 3. Lo que trae una advertencia, algo sin comprobar o un caso raro se dice tal cual (sin alma)
        String[][] tal = {
            { "alarma", "Puse una alarma para las 6:00 de la mañana. Ojo: suena hoy, la próxima vez que sea esa hora" },
            { "alarma", "Puse una alarma para la 1:00 de la tarde" },
            { "musica", "Pedí «salsa» en Spotify" },
            { "musica", "Le di a reproducir en Spotify" },
            { "volumen", "El volumen ya está al máximo" },
            { "volumen", "Dejé la música en silencio" },
            { "volumen", "Puse el volumen al 50 por ciento" },
            { "brillo", "Subí el brillo al máximo" },
            { "abrir_app", "Abrí lurveta.com en el navegador" },
            { "video", "Busqué «juegos de pc» en YouTube y abrí el primer resultado" },
            { "info", "Es la 1:05 de la tarde" },
            { "info", "La batería está al 30 por ciento y no se está cargando" },
            { "info", "La batería está al 90 por ciento y se está cargando" },
            { "foto", "Listo, tomé la foto con la cámara de adelante." },
            { "foto", "Toqué el botón de la cámara, pero no pude comprobar que la foto quedó guardada. Mírala en la galería" },
            { "buscar", "Busqué «gatos» en YouTube" },
            { "ajuste", "El wifi ya estaba encendido" },
            { "ajuste", "Encendí la ubicación" },
            { "mensajes", "Enviado a Mamita." },
            { "emergencia", "Llamando a Mamita. Di «falsa alarma» para detenerlo." },
        };
        for (String[] t : tal) ok("«" + t[1] + "» se dice tal cual", AlmaFrases.situacion(t[0], t[1]) == null);

        // 4. Las que cambian o dicen un valor siempre lo nombran; ninguna queda con un hueco
        Map<String, String> muestra = new HashMap<>();
        muestra.put("n", "47"); muestra.put("app", "Spotify"); muestra.put("cosa", "«la lluvia»"); muestra.put("hora", "6:30");
        for (String s : new String[] { "volumen_sube", "volumen_baja", "brillo_sube", "brillo_baja", "alarma", "temporizador", "hora", "hora_noche", "hora_madrugada", "bateria_baja", "bateria_bien" })
            for (String x : fr.get(s)) ok("«" + x + "» (" + s + ") nombra el valor", x.contains("{n}") || x.contains("{hora}") || x.contains("{cosa}"));
        for (Map.Entry<String, List<String>> e : fr.entrySet()) {
            Map<String, String> d = new HashMap<>(muestra);
            d.put("_", e.getKey());
            for (String x : e.getValue()) {
                String y = AlmaFrases.llenar(x, d, true);
                ok("«" + x + "» se llena sin huecos", y != null && !y.contains("{") && !y.contains("}"));
                if (y != null) ok("«" + y + "» empieza con mayúscula", Character.isUpperCase(y.charAt(0)) || !Character.isLetter(y.charAt(0)));
            }
        }
        // sin el dato, la frase que lo necesita no sale
        Map<String, String> sin = new HashMap<>(); sin.put("_", "volumen_sube");
        ok("sin el número no sale «Volumen al {n}.»", AlmaFrases.llenar("Volumen al {n}. Así se oye bonito.", sin, false) == null);
        // las de la noche, solo de noche
        Map<String, String> bb = new HashMap<>(muestra); bb.put("_", "brillo_baja");
        ok("de día no sale «Perfecto para la noche»", AlmaFrases.llenar("Bajado al {n}. Perfecto para la noche.", bb, false) == null);
        ok("de noche sí", AlmaFrases.llenar("Bajado al {n}. Perfecto para la noche.", bb, true) != null);

        // 5. Sin repetir: en una vuelta salen todas una vez; al empezar otra, nunca la misma dos veces seguidas
        Random r = new Random(7);
        for (int total : new int[] { 2, 3, 8, 16 }) {
            List<Integer> dichas = new ArrayList<>();
            Set<Integer> vuelta = new HashSet<>();
            int antes = -1; boolean seguidas = false, repetidas = false;
            for (int k = 0; k < total * 5; k++) {
                int i = AlmaFrases.escoger(total, dichas, r);
                if (i == antes) seguidas = true;
                if (k < total && !vuelta.add(i)) repetidas = true;
                dichas.add(i); antes = i;
            }
            ok("con " + total + " frases, la primera vuelta no repite", !repetidas && vuelta.size() == total);
            ok("con " + total + " frases, nunca la misma seguida", !seguidas);
        }

        System.out.println("AlmaPrueba: " + bien + " bien · " + mal + " mal");
        if (mal > 0) System.exit(1);
    }
}
