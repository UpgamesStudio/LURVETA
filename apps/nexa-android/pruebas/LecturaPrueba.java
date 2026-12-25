package com.lurveta.nexa;

// 0.6.10 · «Lectura clara» y el tamaño de letra: que se entienda como habla la gente (también con errores y sin nombrarla),
// que no se confunda con otras órdenes, qué hace cada pedido, y que los colores de Lectura clara den AAA (7:1).
public class LecturaPrueba {
    static int bien = 0, mal = 0;
    static void ok(String que, boolean v) { if (v) bien++; else { mal++; System.out.println("  ✗ " + que); } }

    static void es(String paso, String... frases) {
        for (String f : frases) {
            String r = Ordenes.entender(f);
            ok("«" + f + "» → " + paso + " (dio " + r + ")", r != null && r.startsWith("[{\"tipo\":\"lectura\"," + paso) && r.indexOf("\"tipo\"", 5) < 0);
        }
    }
    static void no(String... frases) { for (String f : frases) { String r = Ordenes.entender(f); ok("«" + f + "» no es de la letra (dio " + r + ")", r == null || !r.contains("\"lectura\"")); } }

    static double canal(int v) { double c = v / 255.0; return c <= .04045 ? c / 12.92 : Math.pow((c + .055) / 1.055, 2.4); }
    static double luz(int c) { return .2126 * canal((c >> 16) & 255) + .7152 * canal((c >> 8) & 255) + .0722 * canal(c & 255); }
    static double contraste(int a, int b) { double x = luz(a), y = luz(b); return (Math.max(x, y) + .05) / (Math.min(x, y) + .05); }

    public static void main(String[] a) {
        String si = "\"clara\":\"si\"", no = "\"clara\":\"no\"", mas = "\"letra\":\"mas\"", menos = "\"letra\":\"menos\"", normal = "\"letra\":\"normal\"", tope = "\"letra\":\"3\"";
        es(si, "no veo bien", "Nexa, no veo bien", "es que no veo bien", "no veo muy bien", "casi no veo la letra", "no alcanzo a leer", "no alcanzo a leer lo que dice ahí", "no puedo leer eso", "no logro leer esto",
            "no leo bien sin gafas", "me cuesta leer", "me cuesta mucho leer la letra", "se me dificulta leer", "veo borroso", "lo veo todo borroso", "veo mal", "veo muy poquito", "no se lee nada", "no se lee bien", "no se ve bien", "no se distingue la letra",
            "tengo la vista cansada", "tengo mala visión", "no tengo las gafas puestas", "se me quedaron las gafas", "dejé los lentes en la casa", "soy corto de vista", "ya no veo como antes", "quiero ver mejor", "hazlo más legible", "necesito leer mejor",
            "activa lectura clara", "enciende la lectura clara", "prende lectura clara", "pon el modo lectura", "lectura clara", "ponme lectura clara por favor", "modo alto contraste", "letra clara",
            "sube el contraste", "súbele al contraste", "más contraste", "ponle más contraste a la pantalla", "quiero más contraste", "auméntale el contraste", "alto contraste", "pon alto contraste", "falta contraste", "dame más contraste",
            "pon la letra más gruesa", "letra más oscura", "quiero la letra más clara", "ponme la letra más nítida", "la letra en negrita");
        es(no, "quita la lectura clara", "apaga lectura clara", "desactiva la lectura clara", "ya no quiero la lectura clara", "sácame del modo lectura", "sin lectura clara", "baja el contraste", "menos contraste", "quítale el contraste", "hay mucho contraste", "contraste normal", "deja el contraste como estaba");
        es(mas, "ponme la letra más grande", "letra más grande", "letras más grandes", "agranda la letra", "agrándame las letras", "agranda el texto", "aumenta la letra", "auméntale a la letra", "aumenta el tamaño de la letra", "sube el tamaño de la letra", "súbele a la letra",
            "la letra está muy pequeña", "la letra está muy chiquita", "esa letra es muy chiquitica", "las letras se ven muy pequeñas", "la letra es diminuta", "veo la letra muy pequeña", "qué letra tan chiquita", "quiero la letra grande", "pon letra grande", "hazme la letra más grandecita", "un poquito más grande la letra",
            "oye Nexa ponme la letra más grande por favor", "necesito las letras más grandes", "podrías poner la letra más grande", "puedes agrandar la letra", "agranda esa letra tan chiquita", "agrándale el tamaño al texto", "textos más grandes", "me puedes poner el texto más grande", "amplía la letra", "haz crecer la letra", "letrica más grande pues");
        es(menos, "letra más pequeña", "achica la letra", "ponme la letra más chiquita", "reduce la letra", "baja el tamaño de la letra", "bájale a la letra", "la letra está muy grande", "las letras están demasiado grandes", "esa letra quedó gigante", "menos grande la letra", "encoge la letra", "disminuye el tamaño del texto", "achica esa letra tan grande");
        es(normal, "letra normal", "pon la letra normal", "letra pequeña", "deja la letra como estaba", "vuelve la letra a como estaba antes", "tamaño de letra normal", "la letra original", "quiero la letra de tamaño normal", "deja las letras normales");
        es(tope, "la letra lo más grande que se pueda", "letra bien grande", "ponme la letra gigante", "letra muy grande", "pon la letra al máximo", "sube la letra al máximo", "letra enorme", "la letra más grande posible", "letras grandotas");
        es("\"letra\":\"cual\"", "cambia el tamaño de la letra", "tamaño de letra", "quiero cambiar la letra de tamaño");
        // Lo que se parece y es otra cosa
        no("no veo nada", "no veo bien la pantalla", "está muy oscuro", "sube el brillo", "sube el brillo que no veo", "la pantalla está muy oscura", "busca la letra de Persiana Americana", "pon la canción de letra grande", "cuál es esa letra", "qué dice ahí", "léeme esto", "léeme la letra pequeña del contrato",
            "dile a mamá que no veo bien", "escríbele a Nati que ponga la letra más grande", "mándale a Nati la letra de la canción", "respóndele que la letra está muy pequeña", "recuérdame comprar gafas", "sube el volumen", "más duro", "habla más claro", "pon música", "busca lentes de contraste", "traduce este texto",
            "copia el texto más largo", "escribe la letra a", "abre los contactos", "no veo a mamá en la lista", "llama a Clara", "escríbele a Clara", "modo oscuro", "toma una foto con más contraste", "recuérdame mañana que no veo bien de lejos");
        String dos = Ordenes.entender("pon la letra más grande y sube el volumen");
        ok("junto con otra orden: dos pasos (dio " + dos + ")", dos != null && dos.contains("\"lectura\"") && dos.contains("\"volumen\""));

        // Lo que hace cada pedido
        Lectura.Cambio c = Lectura.pide(false, -1, 1f, "si", "", "vista");
        ok("«no veo bien» la enciende, sube la letra a grande y ofrece el brillo", c.clara && Lectura.tamano(true, c.guardado) == 1 && c.dicho.contains("Lectura clara") && c.dicho.contains("sube el brillo"));
        ok("«no alcanzo a leer» ofrece leerlo", Lectura.pide(false, -1, 1f, "si", "", "leer").dicho.contains("lee la pantalla"));
        c = Lectura.pide(true, -1, 1f, "si", "", "vista");
        ok("«no veo bien» ya encendida: un paso más de letra", c.clara && c.guardado == 2);
        c = Lectura.pide(true, 3, 1f, "si", "", "vista");
        ok("«no veo bien» con todo al máximo: ofrece leer, sin fingir", c.guardado == 3 && c.dicho.contains("lee la pantalla"));
        c = Lectura.pide(true, -1, 1f, "no", "", "");
        ok("apagarla deja la letra como antes de encenderla", !c.clara && Lectura.tamano(false, c.guardado) == 0);
        ok("apagarla respeta el tamaño que la persona eligió", Lectura.tamano(false, Lectura.pide(true, 2, 1f, "no", "", "").guardado) == 2);
        ok("encenderla con la letra en normal la sube a grande", Lectura.tamano(true, Lectura.pide(false, 0, 1f, "si", "", "").guardado) == 1);
        c = Lectura.pide(false, -1, 1f, "", "mas", "");
        ok("más grande: de normal a grande", c.guardado == 1 && c.dicho.contains("grande"));
        ok("más grande en el tope lo dice", Lectura.pide(false, 3, 1f, "", "mas", "").guardado == 3 && Lectura.pide(false, 3, 1f, "", "mas", "").dicho.contains("más grande que puedo"));
        ok("más pequeña en normal no baja", Lectura.pide(false, 0, 1f, "", "menos", "").guardado == 0);
        ok("con la letra del teléfono al doble no promete más", Lectura.pide(false, -1, 2f, "", "mas", "").dicho.contains("más grande que puedo"));
        // Se suma a la del teléfono, con tope
        ok("se suma a la del teléfono", Math.abs(Lectura.total(1.3f, 1) - 1.495f) < .001);
        ok("nunca pasa del doble", Lectura.total(1.5f, 3) == 2f);
        ok("nunca achica la del teléfono", Lectura.total(2.4f, 0) == 2.4f && Lectura.total(2.4f, 3) == 2.4f);

        // La conversación: «más grande» sin repetir «la letra»
        ok("«más grande»", mas.equals(solo(Lectura.seguido("más grande"))));
        ok("«otro poquito más grande»", mas.equals(solo(Lectura.seguido("otro poquito más grande"))));
        ok("«así no, más pequeña»", menos.equals(solo(Lectura.seguido("así no, más pequeña"))));
        ok("«quedó muy grande»", menos.equals(solo(Lectura.seguido("quedó muy grande"))));
        ok("«déjala normal»", normal.equals(solo(Lectura.seguido("déjala normal"))));
        ok("«llama a mamá» no", Lectura.seguido("llama a mamá") == null);

        // Los colores
        for (boolean clara : new boolean[] { false, true }) {
            Tema.poner(clara, 1.15f); double pide = clara ? 7 : 4.5; String n = clara ? "Lectura clara" : "normal";
            int[][] pares = { { Tema.CR, Tema.BG }, { Tema.GR, Tema.BG }, { Tema.CR, Tema.CA }, { Tema.GR, Tema.CA }, { Tema.CR, Tema.CA2 }, { Tema.GR, Tema.CA2 }, { Tema.NOTA, Tema.BG }, { Tema.NOTA, Tema.CA }, { Tema.AM, Tema.BG }, { Tema.AM, Tema.CA }, { Tema.BG, Tema.AM }, { Tema.BG, Tema.CR }, { Tema.APAGADA, Tema.BG } };
            for (int i = 0; i < pares.length; i++) { double r = contraste(pares[i][0], pares[i][1]); ok(n + ", par " + i + ": " + Math.round(r * 100) / 100.0 + " a 1 (pide " + pide + ")", r >= pide); }
            if (clara) ok("los contornos se ven (3 a 1)", contraste(Tema.BD, Tema.BG) >= 3 && contraste(Tema.BD, Tema.CA) >= 3 && Tema.contorno(Tema.CA) != 0);
            ok(n + ": tamaño mínimo", clara ? Math.abs(Tema.z(13) * 1.15f - 18) < .01 && Tema.z(20) == 20 : Tema.z(13) == 13);
        }
        Tema.poner(false, 1f);
        System.out.println("Lectura clara: " + bien + " bien, " + mal + " mal");
        System.exit(mal == 0 ? 0 : 1);
    }
    static String solo(String paso) { return paso == null ? "" : paso.replaceAll("^\\{\"tipo\":\"lectura\",|\\}$", ""); }
}
