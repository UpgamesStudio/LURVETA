package com.lurveta.nexa;

import java.util.ArrayList;
import java.util.List;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * 0.6.5 (punto 45): leer en voz alta lo que dice la pantalla de cualquier app, por partes. Su pedido del 24 de diciembre:
 * «que responda a "qué dice ahí", "léeme esto", "cuál es esa letra"… para todo lo que diga en la pantalla, y que pida
 * especificar, porque no voy a esperar a que lea toda la pantalla para que llegue a lo que quiero».
 * Java puro, sin Android, para probarlo solo: pruebas/LeerPantallaPrueba.java.
 *
 * Lo que se lee aquí es contenido: solo sale como frase para decir. Nunca pasa por las reglas de órdenes.
 */
final class LeerPantalla {
    private LeerPantalla() {}

    /** Lo que hay en la pantalla, ya separado: el título, los textos (de arriba abajo), los botones y los precios. */
    static final class Partes {
        Mensajes.Pieza titulo;
        final List<Mensajes.Pieza> textos = new ArrayList<>(), botones = new ArrayList<>(), precios = new ArrayList<>();
        int alto;
        int letras() { int n = titulo == null ? 0 : titulo.texto.length(); for (Mensajes.Pieza p : textos) n += p.texto.length(); return n; }
    }

    static boolean esPrecio(String t) { return t.toLowerCase().replace('\u00a0', ' ').matches(PRECIO); }

    private static final String HORA = "^\\d{1,2}:\\d{2}(?:\\s?(?:a|p)\\.?\\s?m\\.?)?$";
    static final String PRECIO = ".*(?:\\$\\s?\\d|\\d[\\d.,]*\\s?(?:pesos|cop|usd|dolares|euros|mil pesos)\\b|\\bcop\\s?\\d|\\busd\\s?\\d|€\\s?\\d|\\d\\s?€).*";
    // Lo que no se lee si no lo piden: menús, íconos, navegación
    private static final String RUIDO = "^(?:mas opciones|more options|atras|back|navegar hacia arriba|navigate up|menu|menú|buscar|search|cerrar|close|compartir|share|inicio|home|ajustes|settings|\\d{1,3}\\s?%|bateria.*|wifi.*|senal.*)$";

    /**
     * Separa las piezas de la pantalla. `alto`/`ancho`: de la pantalla. Lo que está en la barra de arriba (hora, batería)
     * o es la barra de navegación de abajo no entra.
     */
    static Partes partes(List<Mensajes.Pieza> piezas, int ancho, int alto) {
        Partes r = new Partes();
        r.alto = alto;
        List<Mensajes.Pieza> l = new ArrayList<>(piezas);
        l.sort((a, b) -> a.arriba != b.arriba ? Integer.compare(a.arriba, b.arriba) : Integer.compare(a.izq, b.izq));
        java.util.HashSet<String> vistos = new java.util.HashSet<>();
        // La barra de abajo: tres o más botones cortos en la misma fila, en el último 12 %
        List<Mensajes.Pieza> abajo = new ArrayList<>();
        for (Mensajes.Pieza p : l) if (p.clic && p.arriba > alto * 0.88 && (p.texto.length() <= 16 && p.texto.length() > 0 || p.texto.isEmpty() && p.desc.length() <= 16)) abajo.add(p);
        boolean barraAbajo = abajo.size() >= 3;
        for (Mensajes.Pieza p : l) {
            if (p.abajo < alto * 0.035) continue;                                // la barra de estado
            String t = p.texto.isEmpty() ? "" : p.texto.replaceAll("\\s+", " ").trim(), ll = Parecido.llano(t);
            if (barraAbajo && abajo.contains(p)) continue;
            if (t.isEmpty()) {
                // Un botón con solo descripción (ícono) cuenta como botón, pero no como texto
                String d = p.desc.replaceAll("\\s+", " ").trim();
                if (p.clic && !d.isEmpty() && d.length() <= 40 && !Parecido.llano(d).matches(RUIDO) && vistos.add("b:" + d.toLowerCase())) r.botones.add(new Mensajes.Pieza(p.id, d, d, true, p.izq, p.arriba, p.der, p.abajo));
                continue;
            }
            if (t.toLowerCase().matches(HORA) || ll.matches(RUIDO) || !vistos.add(ll)) continue;
            if (p.clic && t.length() <= 40) { r.botones.add(p); continue; }
            if (r.titulo == null && r.textos.isEmpty() && p.arriba < alto * 0.18 && t.length() <= 80) { r.titulo = p; continue; }
            r.textos.add(p);
            if (esPrecio(t)) r.precios.add(p);
        }
        return r;
    }

    /** «Hay un título, 12 textos y 5 botones. ¿Te leo el título, lo de arriba, lo de abajo o todo?» */
    static String resumen(Partes p) { return resumen(p, false); }

    /** Con el título ya dicho: «Hay además 7 textos y 2 botones. ¿Te leo lo de arriba, lo de abajo o todo?» */
    static String resumen(Partes p, boolean tituloDicho) {
        List<String> hay = new ArrayList<>();
        if (p.titulo != null && !tituloDicho) hay.add("un título");
        if (!p.textos.isEmpty()) hay.add(p.textos.size() == 1 ? "un texto" : p.textos.size() + " textos");
        if (!p.precios.isEmpty()) hay.add(p.precios.size() == 1 ? "un precio" : p.precios.size() + " precios");
        if (!p.botones.isEmpty()) hay.add(p.botones.size() == 1 ? "un botón" : p.botones.size() + " botones");
        String h = hay.isEmpty() ? "No veo texto" : (tituloDicho ? "Hay además " : "Hay ") + junta(hay);
        StringBuilder op = new StringBuilder();
        if (p.titulo != null && !tituloDicho) op.append("el título, ");
        op.append("lo de arriba, lo de abajo");
        if (!p.precios.isEmpty()) op.append(", los precios");
        op.append(" o todo");
        return h + ". ¿Te leo " + op + "?";
    }

    /** El texto con su punto final, para leerlo como frase. */
    static String punto(String t) { t = t.replaceAll("\\s+", " ").trim(); return t.matches(".*[.!?:;…»)]$") ? t : t + "."; }

    private static String junta(List<String> l) {
        if (l.size() == 1) return l.get(0);
        return String.join(", ", l.subList(0, l.size() - 1)) + " y " + l.get(l.size() - 1);
    }

    /** ¿Es poco y se lee de una vez, sin preguntar? */
    static boolean pocoTexto(Partes p) { return p.textos.size() <= 4 && p.letras() <= 240; }

    /**
     * Lo pedido, en trozos para decir (el primero se dice; los demás con «sigue»). `parte`: arriba, abajo, titulo, parrafo
     * (con `n`), precio, botones, de (lo que dice `texto`), desde (desde donde dice `texto`), todo, letra.
     * Lista vacía: no hay eso en la pantalla.
     */
    static List<String> leer(Partes p, String parte, int n, String texto) {
        List<String> trozos = new ArrayList<>();
        List<Mensajes.Pieza> sel = new ArrayList<>();
        switch (parte == null ? "todo" : parte) {
            case "titulo": if (p.titulo != null) sel.add(p.titulo); break;
            case "arriba": {
                for (Mensajes.Pieza x : conTitulo(p)) if (x.cy() < p.alto / 2) sel.add(x);
                // Un producto justo arriba de la mitad se lleva su precio, que quedó abajo
                int i = sel.isEmpty() ? -1 : p.textos.indexOf(sel.get(sel.size() - 1));
                if (i >= 0 && i + 1 < p.textos.size() && !esPrecio(p.textos.get(i).texto) && esPrecio(p.textos.get(i + 1).texto)) sel.add(p.textos.get(i + 1));
                break;
            }
            case "abajo": {
                for (Mensajes.Pieza x : p.textos) if (x.cy() >= p.alto / 2) sel.add(x);
                // Un precio no se lee sin su producto: si lo de abajo empieza por un precio, va con el nombre de arriba
                int i = sel.isEmpty() ? -1 : p.textos.indexOf(sel.get(0));
                if (i > 0 && esPrecio(sel.get(0).texto) && !esPrecio(p.textos.get(i - 1).texto)) sel.add(0, p.textos.get(i - 1));
                break;
            }
            case "parrafo": {
                List<Mensajes.Pieza> largos = new ArrayList<>();
                for (Mensajes.Pieza x : p.textos) if (x.texto.length() >= 12) largos.add(x);
                if (largos.isEmpty()) largos = p.textos;
                int k = n <= 0 ? 1 : n;
                if (k <= largos.size()) sel.add(largos.get(k - 1));
                break;
            }
            case "ultimo": if (!p.textos.isEmpty()) sel.add(p.textos.get(p.textos.size() - 1)); break;
            case "precio": {
                // Cada precio con lo que tiene al lado (el nombre del producto suele ir justo antes)
                for (Mensajes.Pieza x : p.precios) {
                    int i = p.textos.indexOf(x);
                    String antes = i > 0 && !esPrecio(p.textos.get(i - 1).texto) && p.textos.get(i - 1).texto.length() <= 80 ? p.textos.get(i - 1).texto + ": " : "";
                    trozos.add(antes + x.texto);
                }
                return juntarTrozos(trozos);
            }
            case "botones": {
                List<String> b = new ArrayList<>();
                for (Mensajes.Pieza x : p.botones) b.add(x.texto);
                if (!b.isEmpty()) trozos.add((b.size() == 1 ? "Hay un botón: " : "Hay " + b.size() + " botones: ") + String.join(", ", b) + ".");
                return trozos;
            }
            case "de": {
                // «Lo que dice Nati»: lo que va después de su nombre, hasta el siguiente nombre corto o tres textos
                List<Mensajes.Pieza> todos = conTitulo(p);
                String q = Parecido.llano(texto == null ? "" : texto);
                for (int i = 0; i < todos.size(); i++) {
                    if (q.isEmpty() || !Parecido.llano(todos.get(i).texto).contains(q)) continue;
                    Mensajes.Pieza x = todos.get(i);
                    if (Parecido.llano(x.texto).length() > q.length() + 3) { sel.add(x); continue; }      // el nombre va dentro del texto
                    for (int j = i + 1; j < todos.size() && j <= i + 3; j++) { if (todos.get(j).texto.length() <= 24 && j > i + 1) break; sel.add(todos.get(j)); }
                }
                break;
            }
            case "desde": {
                List<Mensajes.Pieza> todos = conTitulo(p);
                String q = Parecido.llano(texto == null ? "" : texto);
                int i0 = -1;
                for (int i = 0; i < todos.size() && i0 < 0; i++) if (!q.isEmpty() && Parecido.llano(todos.get(i).texto).contains(q)) i0 = i;
                if (i0 >= 0) {
                    Mensajes.Pieza x = todos.get(i0);
                    int k = Parecido.llano(x.texto).indexOf(q);
                    trozos.add(x.texto.substring(Math.max(0, Math.min(k, x.texto.length()))));
                    for (int i = i0 + 1; i < todos.size(); i++) trozos.add(todos.get(i).texto);
                    return juntarTrozos(trozos);
                }
                break;
            }
            case "letra": {
                // Lo corto (una o dos letras, un código raro) se deletrea; si no hay, lo más pequeño de la pantalla
                for (Mensajes.Pieza x : conTitulo(p)) if (x.texto.replaceAll("\\s", "").length() <= 3) trozos.add(deletrear(x.texto));
                if (trozos.isEmpty()) {
                    Mensajes.Pieza menor = null;
                    for (Mensajes.Pieza x : conTitulo(p)) if (menor == null || (x.abajo - x.arriba) < (menor.abajo - menor.arriba)) menor = x;
                    if (menor != null && menor.texto.length() <= 24) trozos.add(deletrear(menor.texto));
                }
                return trozos;
            }
            default: sel.addAll(conTitulo(p));
        }
        for (Mensajes.Pieza x : sel) trozos.add(x.texto);
        return juntarTrozos(trozos);
    }

    private static List<Mensajes.Pieza> conTitulo(Partes p) {
        List<Mensajes.Pieza> l = new ArrayList<>();
        if (p.titulo != null) l.add(p.titulo);
        l.addAll(p.textos);
        return l;
    }

    /** Junta textos en trozos de unas 450 letras, cortando entre frases, para decirlos uno a uno. */
    static List<String> juntarTrozos(List<String> textos) {
        List<String> out = new ArrayList<>();
        StringBuilder b = new StringBuilder();
        for (String t0 : textos) {
            String t = t0.replaceAll("\\s+", " ").trim();
            if (t.isEmpty()) continue;
            if (!t.matches(".*[.!?:;…»)]$")) t = t + ".";
            if (b.length() > 0 && b.length() + t.length() > 450 && t.length() <= 450) { out.add(b.toString()); b.setLength(0); }
            // Un texto largo se parte; el primer pedazo va con lo que ya había (un título no se lee solo)
            while (b.length() + t.length() + 1 > 450) {
                int cab = 450 - b.length() - (b.length() > 0 ? 1 : 0);
                int k = cab >= 120 ? t.lastIndexOf(". ", cab) : -1;
                if (k < 60 && cab >= 120) k = t.lastIndexOf(' ', cab);
                if (k < 60) {
                    if (b.length() > 0) { out.add(b.toString()); b.setLength(0); continue; }
                    k = Math.min(449, t.length() - 1);
                }
                if (b.length() > 0) b.append(' ');
                b.append(t, 0, k + 1);
                out.add(b.toString().trim()); b.setLength(0);
                t = t.substring(k + 1).trim();
            }
            if (b.length() > 0) b.append(' ');
            b.append(t);
        }
        if (b.length() > 0) out.add(b.toString());
        return out;
    }

    private static final String[] NOMBRES = { "a", "be", "ce", "de", "e", "efe", "ge", "hache", "i", "jota", "ka", "ele", "eme", "ene", "o", "pe", "cu", "erre", "ese", "te", "u", "uve", "uve doble", "equis", "ye", "zeta" };

    /** «B» → «Es la letra B, be, mayúscula». «Ñ» → eñe. Un número o un signo se dice como es. Más de una: una por una. */
    static String deletrear(String t) {
        String s = t.replaceAll("\\s+", "");
        if (s.isEmpty()) return "";
        List<String> d = new ArrayList<>();
        for (int i = 0; i < s.length(); ) {
            int c = s.codePointAt(i);
            i += Character.charCount(c);
            d.add(letra(c));
        }
        if (d.size() == 1) return Character.isLetter(s.codePointAt(0)) ? "Es la letra " + d.get(0) + "." : "Es " + d.get(0) + ".";
        return "Dice «" + t.trim() + "»: " + String.join(", ", d) + ".";
    }

    private static String letra(int c) {
        String ch = new String(Character.toChars(c));
        if (Character.isDigit(c)) return "el número " + ch;
        if (ch.equalsIgnoreCase("ñ")) return "eñe" + (Character.isUpperCase(c) ? " mayúscula" : "");
        String base = Parecido.llano(ch);
        if (base.length() == 1 && base.charAt(0) >= 'a' && base.charAt(0) <= 'z') {
            String acento = !base.equals(ch.toLowerCase()) ? " con tilde" : "";
            return NOMBRES[base.charAt(0) - 'a'] + acento + (Character.isUpperCase(c) ? " mayúscula" : "");
        }
        switch (ch) {
            case "@": return "arroba";
            case ".": return "punto";
            case ",": return "coma";
            case "-": return "guion";
            case "_": return "guion bajo";
            case "/": return "barra";
            case "#": return "numeral";
            case "$": return "signo de pesos";
            case "%": return "por ciento";
            case "&": return "y";
            case "+": return "más";
            case "*": return "asterisco";
            default: return "«" + ch + "»";
        }
    }

    /** Lo que se le contesta a «¿te leo…?» o se dice en la orden: { parte, n, texto }, o null si no habla de una parte. */
    static String[] parteDicha(String l0) {
        String l = Parecido.llano(l0 == null ? "" : l0).trim();
        Matcher x;
        if (l.matches("(?:lee |leeme |dime |y )?(?:todo|toda la pantalla|todo lo que dice|todo eso|todito|completo|todo completo)(?: por favor)?")) return new String[] { "todo", "0", null };
        if (l.matches(".*\\b(?:el |los )?(?:titulo|encabezado|titular)\\b.*")) return new String[] { "titulo", "0", null };
        if (l.matches(".*\\blo (?:de )?(?:arriba|de encima|primero|del principio)\\b.*|.*\\b(?:arriba|al principio)$")) return new String[] { "arriba", "0", null };
        if (l.matches(".*\\blo (?:de )?(?:abajo|del final|ultimo)\\b.*|.*\\b(?:abajo|al final)$")) return new String[] { "abajo", "0", null };
        if (l.matches(".*\\b(?:precios?|cuanto (?:cuesta|vale|sale)|el valor)\\b.*")) return new String[] { "precio", "0", null };
        if (l.matches(".*\\b(?:botones|el boton|los botones|opciones)\\b.*")) return new String[] { "botones", "0", null };
        if ((x = Pattern.compile(".*\\b(?:el |la )?(primer|primero|primera|segundo|segunda|tercer|tercero|tercera|cuarto|cuarta|quinto|quinta|ultimo|ultima) (?:parrafo|texto|renglon|linea|mensaje|punto)\\b.*").matcher(l)).matches()) {
            String n = x.group(1);
            if (n.startsWith("ult")) return new String[] { "ultimo", "0", null };
            return new String[] { "parrafo", n.startsWith("prim") ? "1" : n.startsWith("seg") ? "2" : n.startsWith("ter") ? "3" : n.startsWith("cua") ? "4" : "5", null };
        }
        if ((x = Pattern.compile(".*\\b(?:desde|a partir de) (?:donde dice |lo que dice |la parte de |)(.{2,})$").matcher(l)).matches()) return new String[] { "desde", "0", x.group(1).trim() };
        if ((x = Pattern.compile("^(?:(?:lee|leeme|dime) )?(?:lo que dice|lo que escribio|lo de|la parte de) (?!(?:(?:mi|la|tu|esta|esa|este|ese|el) )?(?:pantalla|letrero|cartel|aviso|anuncio|papel|hoja|imagen|foto|aqui|ahi|alli|aca|esto|eso)$|en (?:la|mi|esta) pantalla|en pantalla)(.{2,})$").matcher(l)).matches()) return new String[] { "de", "0", x.group(1).trim() };
        if (l.matches(".*\\b(?:esa|esta|la|una|que) (?:letra|letrica|letrita)\\b.*|.*\\bdeletrea(?:me|lo|la)?\\b.*|.*\\b(?:que|cual) (?:letra|caracter|signo|simbolo) es\\b.*") && !l.matches(".*\\b(?:cancion|canciones|musica|tema)\\b.*")) return new String[] { "letra", "0", null };
        return null;
    }
}
