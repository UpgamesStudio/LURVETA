package com.lurveta.nexa;

import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Ubicación (0.5): «¿dónde estoy?», «mi casa es aquí», «llévame a la casa». Java puro: entiende la frase, arma lo que se
 * dice y la dirección de la ruta. La posición la da el teléfono (UbicacionNexa) y no pasa por el servidor de Lurveta.
 * Se prueba sin Android con pruebas/LugaresPrueba.java.
 */
final class Lugares {
    private Lugares() { }

    /** Un lugar guardado. Con `punto` tiene coordenadas; sin él, solo la dirección que dictó la persona. */
    static final class L {
        String nombre = "", direccion = "";
        double lat, lng;
        boolean punto;
    }

    static final String VIA = "calle|carrera|cra|kra|kr|cl|cll|avenida|av|diagonal|dg|transversal|tv|autopista|kilometro|km|vereda|barrio|conjunto|manzana|circular|via";
    private static final String MODOS = "caminando|a pie|andando|a pata|en carro|en auto|en coche|en automovil|manejando|conduciendo|en moto|en taxi|en uber|en bus|en buseta|en colectivo|en transmilenio|en metro|en sitp"
        + "|en transporte(?: publico)?|en bicicleta|en cicla|en bici";
    private static final Pattern DONDE = Pattern.compile("^(?:(?:oye|a ver|dime|me dices|me puedes decir|puedes decirme|sabes|tu sabes) )?(?:"
        + "(?:en )?donde (?:estoy|ando|me encuentro|estamos|andamos|nos encontramos)(?: yo)?(?: ahora| ahorita| ahora mismo| en este momento| parado| parada| ubicado| ubicada)*"
        + "|(?:cual es|dime|dame|que|cual seria) (?:mi|la|nuestra) (?:ubicacion|direccion|posicion)(?: actual| de aqui| de aca| ahora)?"
        + "|mi (?:ubicacion|direccion)(?: actual)?"
        + "|en que (?:direccion|barrio|calle|carrera|ciudad|municipio|pueblo|lugar|sitio|zona|sector|localidad) (?:estoy|ando|me encuentro|estamos|andamos)(?: ahora| ahorita)?"
        + "|que (?:direccion|calle|carrera|barrio|ciudad|lugar|sitio) es (?:esta|este|esto|aqui|aca)"
        + "|(?:por )?donde (?:voy|vamos|ando|andamos)(?: ahora| ahorita)?"
        + "|donde queda (?:esto|aqui|aca)"
        + ")$");
    private static final String AQUI = "aqui|aca|donde estoy(?: ahora)?|en este (?:lugar|sitio|punto)|este (?:lugar|sitio|punto)|en esta (?:direccion|ubicacion)|aqui mismo|aca mismo";
    private static final Pattern GUARDA_A = Pattern.compile("^(?:(?:guarda|guardame|anota|anotame|recuerda|graba|apunta|aprende|aprendete|ten en cuenta) (?:que )?)?(?:mi|la|el|nuestra|nuestro) (.{2,30}?) (?:es|queda|esta) (?:" + AQUI + ")$");
    private static final Pattern GUARDA_B = Pattern.compile("^(?:(?:guarda|guardame|anota|recuerda|graba|apunta) (?:que )?)?(?:aqui|aca|este lugar|este sitio|esto|aqui mismo) (?:es|queda|esta|vivo|trabajo|estudio)(?: (?:mi|la|el|nuestra|nuestro) (.{2,30}))?$");
    private static final Pattern GUARDA_C = Pattern.compile("^(?:guarda|guardame|guardar|anota|anotame|graba|grabame|marca|marcame|apunta|registra) (?:(?:este|el|esta|la|mi) )?(?:lugar|sitio|punto|ubicacion|direccion|posicion|aqui|aca|donde estoy)(?: actual| de aqui)? (?:como|con el nombre(?: de)?|con nombre|y ponle|y llamalo|se llama) (?:(?:mi|la|el) )?(.{2,30})$");
    private static final Pattern GUARDA_D = Pattern.compile("^(?:(?:guarda|guardame|anota|recuerda|graba|apunta) (?:que )?)?(?:mi|la|el|nuestra|nuestro) (.{2,30}?) (?:queda|esta|es) en (?:la |el )?((?:" + VIA + ")\\b.{2,90})$");
    private static final Pattern NAVEGA = Pattern.compile("^(?:(?:"
        + "llevame|llevanos|lleveme|lleva|lleve|guiame|guianos|guieme|guia|guie|encaminame|encamina|navega|navegar|navegame"
        + "|(?:dime|indicame|muestrame|explicame|digame|indiqueme) (?:como|por donde) (?:llego|llegar|llegamos|voy|me voy|ir|irme)"
        + "|como (?:llego|llegar|llegamos|hago para llegar|hago para ir|voy|me voy|puedo llegar|puedo ir)"
        + "|por donde (?:llego|me voy|cojo|agarro|voy)"
        + "|(?:quiero|necesito|tengo que|me toca) (?:ir|irme|llegar|volver|devolverme|regresar)"
        + "|(?:abre|abreme|pon|ponme|traza|trazame|muestrame|dame|busca|buscame|calcula) (?:la|una|el) (?:ruta|camino|recorrido|navegacion)"
        + "|(?:la )?ruta|(?:el )?camino"
        + ") (?:hasta|hacia|al|a|para|pa|donde|adonde|a donde|de regreso (?:a|al)|de vuelta (?:a|al)|de aqui (?:a|al)|desde aqui (?:a|al|hasta)) )(.+)$");
    private static final Pattern QUITA = Pattern.compile("^(?:borra|borrame|elimina|eliminame|quita|quitame|olvida|olvidate de) (?:(?:el|la|mi) )?(?:(?:lugar|sitio|direccion|ubicacion)(?: guardad[oa])?(?: de| del)?(?: (?:mi|la|el))? (.{2,30})|donde (?:queda|es|esta) (?:mi|la|el) (.{2,30}))$");
    private static final Pattern LISTA = Pattern.compile("^(?:(?:dime|cuales son|que|cuales|muestrame|leeme) )?(?:(?:mis|los|que) )?(?:lugares|sitios|direcciones)(?: (?:tengo|tienes|hay|tengo yo))?(?: guardad[oa]s)?(?: tengo| tienes| hay)?$");

    private static String json(String s) { return s.replace("\\", "\\\\").replace("\"", "\\\""); }

    /** La orden de ubicación que haya en la frase, como un paso en JSON, o null. `l` es la frase llana; `original`, con sus tildes. */
    static String entender(String l, String original) {
        if (DONDE.matcher(l).matches()) return "{\"tipo\":\"ubicacion\"}";
        if (LISTA.matcher(l).matches() && l.matches(".*\\b(?:lugares|sitios|direcciones)\\b.*") && !l.equals("direcciones") && !l.equals("sitios")) return "{\"tipo\":\"lugares\"}";
        Matcher x = QUITA.matcher(l);
        if (x.matches()) { int g = x.group(1) != null ? 1 : 2; return "{\"tipo\":\"lugar_quitar\",\"nombre\":\"" + json(nombre(corte(original, l, x, g))) + "\"}"; }
        x = GUARDA_D.matcher(l);
        if (x.matches()) return "{\"tipo\":\"lugar_guardar\",\"nombre\":\"" + json(nombre(corte(original, l, x, 1))) + "\",\"direccion\":\"" + json(corte(original, l, x, 2)) + "\"}";
        x = GUARDA_A.matcher(l);
        if (x.matches() && !noEsLugar(x.group(1))) return "{\"tipo\":\"lugar_guardar\",\"nombre\":\"" + json(nombre(corte(original, l, x, 1))) + "\"}";
        x = GUARDA_C.matcher(l);
        if (x.matches()) return "{\"tipo\":\"lugar_guardar\",\"nombre\":\"" + json(nombre(corte(original, l, x, 1))) + "\"}";
        x = GUARDA_B.matcher(l);
        if (x.matches()) {
            String n = x.group(1) != null ? nombre(corte(original, l, x, 1)) : l.contains(" vivo") ? "casa" : l.contains(" trabajo") ? "trabajo" : l.contains(" estudio") ? "estudio" : "";
            if (!n.isEmpty() && !noEsLugar(n)) return "{\"tipo\":\"lugar_guardar\",\"nombre\":\"" + json(n) + "\"}";
        }
        x = NAVEGA.matcher(l);
        if (x.matches()) {
            String destino = corte(original, l, x, 1), dl = x.group(1), modo = "";
            Matcher mo = Pattern.compile("^(.+?) (" + MODOS + ")$").matcher(dl);
            if (mo.matches()) { modo = modo(mo.group(2)); destino = destino.substring(0, mo.end(1)).trim(); dl = mo.group(1); }
            // «Llévame al inicio» es la pantalla de inicio, y «¿cómo llego a fin de mes?» no es un sitio
            if (dl.matches("^(?:la |el |los |las )?(?:inicio|pantalla de inicio|pantalla principal|principio|atras|home|menu|ajustes|configuracion|fin de mes|tiempo|viejo|vieja|bano|cama|chat .+|app .+|aplicacion .+|pagina .+|ser .+|tener .+|hacer .+)$")) return null;
            // «Quiero ir a comer», «necesito ir a dormir»: eso no es un sitio
            if (l.matches("^(?:quiero|necesito|tengo que|me toca) .*") && dl.matches("^[a-zñ]+(?:ar|er|ir)(?:me|se|nos|te|le|lo|la)?(?: .*)?$")) return null;
            if (destino.length() < 2) return null;
            return "{\"tipo\":\"navegar\",\"destino\":\"" + json(destino) + "\"" + (modo.isEmpty() ? "" : ",\"modo\":\"" + modo + "\"") + "}";
        }
        return null;
    }

    // Cosas que «son aquí» sin ser un lugar que guardar: «el problema es aquí», «la idea es esta»
    private static boolean noEsLugar(String n) {
        return n.matches("^(?:problema|idea|cosa|asunto|tema|cuestion|error|falla|dano|dolor|verdad|vaina|pregunta|duda|pantalla|boton|celular|telefono|mensaje)\\b.*");
    }

    // El trozo de la frase original (con tildes y mayúsculas) que casó en el grupo g de la frase llana: tienen el mismo largo
    private static String corte(String original, String l, Matcher x, int g) {
        return original.length() == l.length() ? original.substring(x.start(g), x.end(g)).trim() : x.group(g).trim();
    }

    /** El nombre con que se guarda y se busca: sin «mi», «la», «el» y en minúsculas. «Mi casa», «la casa» y «casa» son el mismo. */
    static String nombre(String dicho) {
        String n = (dicho == null ? "" : dicho).trim().toLowerCase(new Locale("es")).replaceAll("^(?:(?:a|de|en|hasta|para)\\s+)?(?:mi|mis|la|el|los|las|nuestra|nuestro|al|del|un|una)\\s+", "").replaceAll("[.,;:]+$", "").trim();
        if (Parecido.llano(n).matches("hogar|casita|mi casa|casa mia|la casa")) return "casa";
        return n;
    }

    /** caminando, carro, bus o bici; "" si no lo dijo. */
    static String modo(String dicho) {
        String l = Parecido.llano(dicho == null ? "" : dicho);
        if (l.matches(".*\\b(?:caminando|a pie|andando|a pata|camino|caminar|pie)\\b.*")) return "caminando";
        if (l.matches(".*\\b(?:bus|buseta|colectivo|transmilenio|metro|sitp|transporte|publico)\\b.*")) return "bus";
        if (l.matches(".*\\b(?:bicicleta|cicla|bici)\\b.*")) return "bici";
        if (l.matches(".*\\b(?:carro|auto|coche|automovil|manejando|conduciendo|moto|taxi|uber)\\b.*")) return "carro";
        return "";
    }

    static String modoDicho(String modo) {
        switch (modo) { case "caminando": return "caminando"; case "bus": return "en bus"; case "bici": return "en bicicleta"; default: return "en carro"; }
    }

    static L buscar(List<L> todos, String destino) {
        String n = Parecido.llano(nombre(destino));
        if (n.isEmpty()) return null;
        for (L x : todos) if (Parecido.llano(x.nombre).equals(n)) return x;
        // «la casa de mi mamá» guardada como «casa de mamá»: mismas palabras sin «mi», «de», «la»
        String flojo = n.replaceAll("\\b(?:mi|de|del|la|el|los|las)\\b", " ").replaceAll("\\s+", " ").trim();
        for (L x : todos) if (Parecido.llano(x.nombre).replaceAll("\\b(?:mi|de|del|la|el|los|las)\\b", " ").replaceAll("\\s+", " ").trim().equals(flojo) && !flojo.isEmpty()) return x;
        return null;
    }

    /** ¿Es un sitio propio («casa», «trabajo») que solo sirve si está guardado? Lo demás se busca en el mapa tal cual. */
    static boolean propio(String destino) {
        return Parecido.llano(nombre(destino)).matches("casa|trabajo|oficina|colegio|universidad|u|escuela|estudio|taller|negocio|local|finca|apartamento|apto|gimnasio|gym|iglesia"
            + "|casa de (?:mi )?(?:mama|papa|abuela|abuelo|novia|novio|hermana|hermano|tia|tio|suegra|suegro|hija|hijo)");
    }

    /** «tu casa», «tu trabajo»; «la terminal» queda como se dijo. */
    static String tuyo(String nombre) {
        String l = Parecido.llano(nombre);
        if (l.matches("casa.*|oficina|finca|universidad|u|escuela|iglesia")) return "tu " + nombre;
        if (l.matches("trabajo|colegio|estudio|taller|negocio|local|apartamento|apto|gimnasio|gym")) return "tu " + nombre;
        return nombre;
    }

    // ── Decir una dirección ─────────────────────────────────────────────────────
    /** Una dirección como se lee en voz alta: «Cra. 7 #12-40» → «carrera 7 número 12-40». */
    static String leida(String d) {
        if (d == null) return "";
        String s = " " + d.trim() + " ";
        String[][] ab = { { "Ak\\.?", "avenida carrera" }, { "Ac\\.?", "avenida calle" }, { "Cra\\.?|Kra\\.?|Kr\\.?|Cr\\.?|Carrera", "carrera" }, { "Cll\\.?|Cl\\.?|Calle", "calle" }, { "Avda\\.?|Av\\.?|Avenida", "avenida" },
            { "Dg\\.?|Diag\\.?|Diagonal", "diagonal" }, { "Tv\\.?|Transv\\.?|Tr\\.?|Transversal", "transversal" }, { "Circ\\.?|Circular", "circular" }, { "Km\\.?", "kilómetro" }, { "Mz\\.?", "manzana" }, { "Apto\\.?", "apartamento" } };
        for (String[] a : ab) s = s.replaceAll("(?i)(?<=[ ,])(?:" + a[0] + ")(?=[ 0-9])", a[1]);
        s = s.replaceAll("\\s*(?:#|N[°ºo]\\.?|No\\.)\\s*", " número ").replaceAll("\\s+", " ").trim();
        return s;
    }

    /**
     * «Estás en la carrera 7 número 12-40, La Candelaria, Bogotá.» Con mala señal lo dice. `via` es la calle con su
     * número si el teléfono los dio; `linea`, la dirección entera de respaldo; `precision`, en metros (0 = no se sabe).
     */
    static String dondeDicho(String via, String barrio, String ciudad, String linea, float precision) {
        String v = leida(via), b = barrio == null ? "" : barrio.trim(), c = ciudad == null ? "" : ciudad.trim();
        if (v.isEmpty() && linea != null && !linea.trim().isEmpty()) {
            // La línea entera trae país y código postal al final: se dicen solo las dos o tres primeras partes
            String[] p = linea.split(",");
            StringBuilder s = new StringBuilder();
            for (int i = 0; i < Math.min(p.length, 3); i++) {
                String t = p[i].trim();
                if (t.isEmpty() || t.matches("\\d{4,}") || t.equalsIgnoreCase("Colombia")) continue;
                if (s.length() > 0) s.append(", ");
                s.append(i == 0 ? leida(t) : t);
            }
            v = s.toString(); b = ""; c = "";
        }
        if (v.isEmpty() && b.isEmpty() && c.isEmpty()) return "";
        StringBuilder s = new StringBuilder(precision > 400 ? "No tengo buena señal de ubicación. Más o menos estás por " : precision > 60 ? "Estás cerca de " : "Estás en ");
        boolean algo = false;
        if (!v.isEmpty()) { s.append(v.matches("(?i)^(?:calle|carrera|avenida|diagonal|transversal|circular|autopista|vía|via)\\b.*") ? "la " : "").append(v); algo = true; }
        if (!b.isEmpty() && !Parecido.llano(v).contains(Parecido.llano(b))) { s.append(algo ? ", " : "").append(b); algo = true; }
        if (!c.isEmpty() && !Parecido.llano(b).equals(Parecido.llano(c)) && !Parecido.llano(v).contains(Parecido.llano(c))) s.append(algo ? ", " : "").append(c);
        return s.append('.').toString();
    }

    /** Sin dirección: las coordenadas, dichas con «coma» para que se entiendan de oído. */
    static String coordenadas(double lat, double lng) {
        return "latitud " + numero(lat) + ", longitud " + numero(lng);
    }

    private static String numero(double v) {
        return (v < 0 ? "menos " : "") + String.format(Locale.US, "%.4f", Math.abs(v)).replace(".", " coma ");
    }

    static String haceDicho(long ms) {
        long min = Math.max(1, Math.round(ms / 60000.0));
        return min < 60 ? (min == 1 ? "un minuto" : min + " minutos") : min < 120 ? "una hora" : (min / 60) + " horas";
    }

    // ── La ruta ─────────────────────────────────────────────────────────────────
    /** La dirección que abre Google Maps guiando: con coordenadas si el lugar las tiene, o con el texto tal cual. */
    static String ruta(L lugar, String texto, String modo) {
        String q = lugar != null && lugar.punto ? String.format(Locale.US, "%.6f,%.6f", lugar.lat, lugar.lng) : codificar(lugar != null ? lugar.direccion : texto);
        if ("bus".equals(modo)) return "https://www.google.com/maps/dir/?api=1&destination=" + q + "&travelmode=transit";
        return "google.navigation:q=" + q + "&mode=" + ("caminando".equals(modo) ? "w" : "bici".equals(modo) ? "b" : "d");
    }

    /** Sin Google Maps: cualquier app de mapas que haya. */
    static String rutaSimple(L lugar, String texto) {
        return lugar != null && lugar.punto ? String.format(Locale.US, "geo:%.6f,%.6f?q=%.6f,%.6f", lugar.lat, lugar.lng, lugar.lat, lugar.lng) : "geo:0,0?q=" + codificar(lugar != null ? lugar.direccion : texto);
    }

    private static String codificar(String t) {
        try { return java.net.URLEncoder.encode(t == null ? "" : t.trim(), "UTF-8"); } catch (java.io.UnsupportedEncodingException e) { return ""; }
    }

    // ── Lo que dice Nexa ────────────────────────────────────────────────────────
    static String guardado(L l, boolean cambio) {
        String donde = l.direccion.isEmpty() ? "" : ": " + leida(l.direccion);
        return (cambio ? "Listo, cambié dónde queda " : "Listo, guardé ") + tuyo(l.nombre) + (l.punto && !cambio ? " aquí" : "") + donde + ".";
    }

    static String lista(List<L> todos) {
        if (todos.isEmpty()) return "No tienes lugares guardados. Cuando estés en uno, di: «nexa, mi casa es aquí».";
        List<String> n = new ArrayList<>();
        for (L l : todos) n.add(l.nombre + (l.direccion.isEmpty() ? "" : ", " + leida(l.direccion)));
        StringBuilder s = new StringBuilder(todos.size() == 1 ? "Tienes un lugar guardado: " : "Tienes " + todos.size() + " lugares guardados: ");
        for (int i = 0; i < n.size(); i++) s.append(i == 0 ? "" : i == n.size() - 1 ? "; y " : "; ").append(n.get(i));
        return s.append('.').toString();
    }

    static final String PREGUNTA_MODO = "¿Vas caminando, en carro o en bus? Dime cómo.";

    static String sinGuardar(String destino) {
        String n = nombre(destino);
        return "Todavía no sé dónde queda " + tuyo(n) + ". Dime la dirección, o cuando estés allá di: «nexa, " + (tuyo(n).startsWith("tu ") ? "mi " + n : n) + " es aquí».";
    }
}
