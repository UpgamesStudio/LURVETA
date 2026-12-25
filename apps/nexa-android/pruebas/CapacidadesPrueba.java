package com.lurveta.nexa;

import java.util.Arrays;
import java.util.Collections;

// Prueba de la lista única de capacidades (Capacidades.java) y de que cada ejemplo que anuncia es de verdad
// una orden directa (Ordenes.java). Sin Android:
//   javac -d /tmp/ordenes …/Ordenes.java …/Parecido.java …/Capacidades.java pruebas/CapacidadesPrueba.java
//   java -cp /tmp/ordenes com.lurveta.nexa.CapacidadesPrueba
public class CapacidadesPrueba {
    static int bien = 0, mal = 0;
    static void ok(String que, boolean v) { if (v) bien++; else { mal++; System.out.println("  ✗ " + que); } }

    public static void main(String[] a) {
        String todo = Capacidades.dicho(Collections.<String>emptySet());
        ok("lo dicho nombra llamar", todo.contains("llamar") && todo.contains("WhatsApp") && todo.contains("brillo") && todo.contains("pantalla") && todo.contains("publicar"));
        // Pasa de 430 letras: el panel lo dice en dos partes («di sigue»). Que no crezca más que eso
        ok("lo dicho cabe en dos partes para oírlo (" + todo.length() + ")", todo.length() < 600);
        ok("lo dicho no trae símbolos", !todo.matches("(?s).*[*#`_\\[\\]].*"));
        String sin = Capacidades.dicho(Arrays.asList("contactos", "llamadas", "archivos"));
        ok("sin Contactos no ofrece llamar ni mandar WhatsApp", !sin.contains("llamar,") && !sin.contains("mandar WhatsApp") && !sin.contains("contestar"));
        // Leer los mensajes no depende de Contactos, sino del acceso a notificaciones
        ok("con el acceso a notificaciones ofrece leer los mensajes", sin.contains("leerte los mensajes de WhatsApp"));
        String sinAvisos = Capacidades.dicho(Arrays.asList("notificaciones"));
        ok("sin el acceso a notificaciones no ofrece leer mensajes y dice qué falta", !sinAvisos.contains("leerte los mensajes") && sinAvisos.contains("el acceso a las notificaciones"));
        ok("ofrece la cámara", todo.contains("leer billetes y papeles"));
        String sinCamara = Capacidades.dicho(Arrays.asList("camara"));
        ok("sin el permiso de la cámara no la ofrece y dice qué falta", !sinCamara.contains("leer billetes") && sinCamara.contains("el permiso de la cámara"));
        ok("ofrece los recordatorios", todo.contains("recordarte cosas y citas"));
        ok("ofrece las rutinas", todo.contains("hacer rutinas"));
        ok("ofrece la ubicación", todo.contains("decirte dónde estás y guiarte"));
        ok("sin el permiso de ubicación no la ofrece y dice qué falta", !Capacidades.dicho(Arrays.asList("ubicacion")).contains("decirte dónde estás") && Capacidades.dicho(Arrays.asList("ubicacion")).contains("el permiso de ubicación"));
        ok("sin Contactos dice qué permiso falta", sin.contains("Contactos") && sin.contains("Teléfono") && sin.contains("archivos"));
        ok("sin archivos no ofrece publicar", !sin.contains("publicar archivos"));
        String lista = Capacidades.lista(Collections.<String>emptySet());
        ok("la lista tiene una línea por capacidad", lista.split("\n- ").length - 1 == Capacidades.TODAS.length);
        ok("la lista sin permisos separa lo que falta", Capacidades.lista(Arrays.asList("contactos")).contains("Con un permiso más también puedo") && Capacidades.lista(Arrays.asList("contactos")).contains("(falta Contactos)"));
        ok("las negritas de la lista cierran", lista.split("\\*\\*", -1).length % 2 == 1);
        ok("los ejemplos dichos son frases", Capacidades.ejemplosDichos(Collections.<String>emptySet()).startsWith("Por ejemplo: «abre WhatsApp»"));
        ok("la ayuda tiene sus líneas", Capacidades.ayuda().split("\n").length == Capacidades.TODAS.length - 1);
        // Cada ejemplo anunciado tiene que ser una orden directa de verdad
        for (Capacidades.C c : Capacidades.TODAS) {
            if (c.clave.equals("contestar")) continue;
            for (String e : c.ejemplos.split(" · ")) {
                String r = Ordenes.entender(e);
                if (c.clave.equals("lurveta")) ok("«" + e + "» es una orden de Lurveta", r != null && r.contains("\"tipo\":\"lurveta\""));      // 0.7: ya no pasan por el chat
                else ok("«" + e + "» es una orden directa", r != null);
            }
        }
        System.out.println(bien + " bien · " + mal + " mal");
        System.exit(mal == 0 ? 0 : 1);
    }
}
