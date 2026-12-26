package com.lurveta.nexa;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/** «No apagues el wifi» no lo apaga aunque el plan del servidor lo traiga. */
public final class PlanNoPrueba {
    static int bien, mal;
    static void ok(String q, boolean b, Object v) { if (b) bien++; else { mal++; System.out.println("  ✗ " + q + "\n      " + v); } }
    static Map<String, String> p(String s) { Map<String, String> m = new LinkedHashMap<>(); String[] x = s.split(" "); m.put("tipo", x[0]); for (int i = 1; i < x.length; i++) { String[] y = x[i].split("="); m.put(y[0], y[1]); } return m; }
    static List<Map<String, String>> plan(String s) { List<Map<String, String>> l = new ArrayList<>(); for (String x : s.split(" ; ")) l.add(p(x)); return l; }
    static void frena(String frase, String... planes) { for (String s : planes) ok("frena «" + frase + "» → " + s, PlanNo.choca(plan(s), frase) != null, null); }
    static void deja(String frase, String... planes) { for (String s : planes) { String c = PlanNo.choca(plan(s), frase); ok("deja «" + frase + "» → " + s, c == null, c); } }

    public static void main(String[] a) {
        // Lo que se pide que no, no se hace, dicho de tú, de usted, con rodeos y mal dictado
        for (String f : new String[] { "no apagues el wifi", "nexa no me apague el wifi", "no quiero que apagues el wifi", "no vayas a apagar el wifi", "oye por favor no me quites el wifi", "ya no apagues mas el wifi", "no lo apagues", "no desactives el wifi porfa", "nunca me apagues el wifi", "no no apagues el wifi" }) { frena(f, "ajuste cual=wifi estado=apagar"); ok("pura «" + f + "»", PlanNo.pura(f), null); }
        frena("no prendas el bluetooth", "ajuste cual=bluetooth estado=encender"); frena("no subas el volumen", "volumen direccion=subir", "volumen nivel=80"); frena("no bajes el brillo", "brillo direccion=bajar", "brillo nivel=10"); frena("no me prenda la linterna", "linterna estado=encender");
        frena("no llames a mamá", "llamar contacto=mama"); frena("no la llames todavía", "llamar contacto=mama"); frena("no le mandes nada a Nati", "whatsapp contacto=nati texto=hola", "responder texto=hola"); frena("no le escribas a Nati", "whatsapp contacto=nati"); frena("no quiero que publiques eso", "publicar orden=x"); frena("no lo publique", "publicar orden=x");
        frena("no borres mis recordatorios", "recordatorio_quitar texto=x"); frena("no me pongas la alarma", "alarma hora=6"); frena("no apagues el celular", "apagar modo=apagar"); frena("no reinicies el teléfono", "apagar modo=reiniciar"); frena("no bloquees la pantalla", "bloquear"); frena("no abras WhatsApp", "abrir_app app=whatsapp", "chat contacto=nati"); frena("no pongas música", "musica texto=x", "media tecla=play"); frena("no pauses la música", "media tecla=pausa"); frena("no me cambies la canción", "media tecla=siguiente"); frena("no toques nada", "tocar texto=comprar"); frena("no compres eso", "tocar texto=comprar"); frena("no hagas nada", "volumen direccion=subir", "abrir_app app=x"); frena("no me leas los mensajes", "mensajes modo=leer"); frena("no tomes captura", "captura"); frena("no me cuelgues la llamada", "colgar");
        frena("mándele a Nati que ya voy ah no no lo mande", "whatsapp contacto=nati texto=voy"); frena("dile a Nati que ya voy, mejor no le digas", "whatsapp contacto=nati texto=voy"); frena("escríbele a mamá que llegué, no, no lo envíes", "whatsapp contacto=mama texto=llegue");
        // La otra mitad de la frase sí se hace
        deja("no apagues el wifi, apaga el bluetooth", "ajuste cual=bluetooth estado=apagar"); frena("no apagues el wifi, apaga el bluetooth", "ajuste cual=wifi estado=apagar ; ajuste cual=bluetooth estado=apagar"); deja("no subas el volumen, bájalo", "volumen direccion=bajar"); frena("no subas el volumen, bájalo", "volumen direccion=subir"); deja("no llames a Ana, llama a Luis", "llamar contacto=luis"); deja("no me llames, escríbele a Nati que ya voy", "whatsapp contacto=nati texto=voy"); deja("no apagues la pantalla y sube el brillo", "brillo direccion=subir"); deja("baja el volumen pero no lo quites", "volumen direccion=bajar"); deja("pon música pero no subas el volumen", "musica texto=x");
        deja("no pongas esa música, pon música suave", "musica texto=suave");
        // No son «no lo hagas»: quejas, preguntas y lo que va dentro de un mensaje o un recordatorio
        deja("no sube el volumen", "volumen direccion=subir"); deja("no oigo nada, sube el volumen", "volumen direccion=subir"); deja("no veo, prende la linterna", "linterna estado=encender"); deja("no prende el wifi, préndelo", "ajuste cual=wifi estado=encender"); deja("dile a Nati que no me llame", "whatsapp contacto=nati texto=x"); deja("dile a mamá que no apague el horno", "whatsapp contacto=mama texto=x"); deja("recuérdame no comprar pan", "recordatorio texto=x"); deja("escríbele a Juan que no mande nada", "whatsapp contacto=juan texto=x"); deja("sube el volumen", "volumen direccion=subir"); deja("no sé qué hora es", "info que=hora"); deja("no puedo dormir, pon música suave", "musica texto=suave"); deja("no encuentro el wifi, ábreme los ajustes", "abrir_app app=ajustes"); deja("por qué no suena la alarma", "info que=volumen"); deja("no apagues el wifi", "decir texto=listo");
        for (String f : new String[] { "no apagues el wifi, apaga el bluetooth", "no oigo nada, sube el volumen", "dile a Nati que no me llame", "no sube el volumen", "sube el volumen", "no sé", "no", "no gracias", "recuérdame no comprar pan" }) ok("no es pura «" + f + "»", !PlanNo.pura(f), null);
        // Lo que ya hace y se le pide que no siga
        for (String[] x : new String[][] { { "no conteste más por mí", "deja de contestar por mi" }, { "nexa no respondas por mí", "deja de responder por mi" }, { "no me avises más", "deja de avisar" }, { "ya no contestes por mí", "deja de contestar por mi" }, { "no apagues el wifi", null } }) ok("deja «" + x[0] + "»", java.util.Objects.equals(PlanNo.deja(x[0]), x[1]), PlanNo.deja(x[0]));
        System.out.println(bien + " bien · " + mal + " mal"); if (mal > 0) System.exit(1);
    }
}
