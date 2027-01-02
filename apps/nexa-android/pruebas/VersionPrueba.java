package com.lurveta.nexa;

/** 0.6.7: qué se le cree al servidor sobre versiones, cuándo hay una nueva y cuándo una vieja deja de poder usarse. */
public class VersionPrueba {
    static int bien = 0, mal = 0;
    static void es(String que, Object obtenido, Object esperado) {
        if (String.valueOf(esperado).equals(String.valueOf(obtenido))) { bien++; return; }
        mal++;
        System.out.println("  ✗ " + que + "\n      esperado: " + esperado + "\n      obtenido: " + obtenido);
    }
    static Version.Info v(int codigo, String nombre, String sha, long bytes, String cambios, int minimo) { return Version.crear(codigo, nombre, sha, bytes, cambios, minimo); }

    public static void main(String[] a) {
        String sha = "ab".repeat(32);
        Version.Info i = v(14, "0.6.8", sha, 30000000, "Programar acciones y avisos de batería. Mira https://x.y/z <b>", 13);
        es("una respuesta buena se lee", i != null && i.codigo == 14 && i.minimo == 13, true);
        es("los cambios salen sin enlaces ni etiquetas", i.cambios, "Programar acciones y avisos de batería. Mira b");
        es("SHA-256 inválido: no se le cree", v(14, "0.6.8", "zz", 30000000, "", 0), null);
        es("tamaño absurdo: no se le cree", v(14, "0.6.8", sha, 900000000, "", 0), null);
        es("nombre raro: no se le cree", v(14, "0.6.8; rm", sha, 30000000, "", 0), null);
        es("código negativo: no se le cree", v(-3, "0.6.8", sha, 30000000, "", 0), null);

        es("vieja (13 con 14 publicada): hay nueva", Version.hayNueva(13, i), true);
        es("igual (14): no hay nueva", Version.hayNueva(14, i), false);
        es("más nueva que la publicada (15): no hay nueva", Version.hayNueva(15, i), false);

        long ahora = 1_800_000_000_000L;
        es("12 con mínima 13 y consulta reciente: bloqueada", Version.bloquea(12, i, ahora - 60000, true, ahora), true);
        es("13 con mínima 13: no", Version.bloquea(13, i, ahora - 60000, true, ahora), false);
        es("sin internet (última consulta falló): no se bloquea", Version.bloquea(12, i, ahora - 60000, false, ahora), false);
        es("consulta de hace 3 días: no se bloquea", Version.bloquea(12, i, ahora - 3 * 86400000L, true, ahora), false);
        es("nunca se consultó: no se bloquea", Version.bloquea(12, i, 0, true, ahora), false);
        Version.Info raro = v(14, "0.6.8", sha, 30000000, "", 99);
        es("una mínima mayor que la publicada se toma como la publicada", Version.minimoReal(raro), 14);
        es("…así que la 14 nunca queda por fuera", Version.bloquea(14, raro, ahora - 60000, true, ahora), false);

        es("bloqueada deja actualizar", Version.sirveBloqueada("actualizar"), true);
        es("bloqueada deja la emergencia", Version.sirveBloqueada("emergencia"), true);
        es("bloqueada no deja llamar", Version.sirveBloqueada("llamar"), false);
        es("bloqueada no deja WhatsApp", Version.sirveBloqueada("whatsapp"), false);

        es("lo que dice al avisar", Version.avisoNueva(i, false), "Hay una versión nueva de Nexa, la 0.6.8. Trae: Programar acciones y avisos de batería. Mira b. ¿La instalo?");
        es("obligatoria", Version.avisoNueva(v(14, "0.6.8", sha, 30000000, "", 0), true), "Esta versión de Nexa ya no se puede usar: hay que pasar a la 0.6.8. ¿La instalo?");
        es("obligatoria, con el número antes de la pregunta", Version.conNumero(Version.avisoNueva(v(14, "0.6.8", sha, 30000000, "", 0), true), "Si estás en peligro, el número de tu país es el 123."), "Esta versión de Nexa ya no se puede usar: hay que pasar a la 0.6.8. Si estás en peligro, el número de tu país es el 123. ¿La instalo?");
        es("el número del país", LineasPais.aviso(LineasPais.de("co", "")) + LineasPais.aviso(LineasPais.de("mx", "")) + LineasPais.aviso(LineasPais.de("", "Europe/Madrid")), "Si estás en peligro, el número de tu país es el 123.Si estás en peligro, el número de tu país es el 911.Si estás en peligro, el número de tu país es el 112.");
        String n1 = "Si estás en peligro, el número de tu país es el 123.";
        es("en voz, el número primero", LineasPais.enVoz("Sin conexión con Lurveta. " + n1), n1 + " Sin conexión con Lurveta.");
        es("en voz, sin número en tu país", LineasPais.enVoz("Tu sesión terminó. Si estás en peligro, busca el número de emergencias de tu país."), "Si estás en peligro, busca el número de emergencias de tu país. Tu sesión terminó.");
        es("en voz, lo demás igual", LineasPais.enVoz("Listo. Llamo a mamá.") + LineasPais.enVoz(n1) + LineasPais.enVoz(n1 + " ¿La actualizo?"), "Listo. Llamo a mamá." + n1 + n1 + " ¿La actualizo?");
        es("la línea, una vez", LineasPais.conAviso("Nexa no pudo", n1) + "|" + LineasPais.conAviso("Ya. " + n1, n1) + "|" + LineasPais.conAviso("", n1), "Nexa no pudo. " + n1 + "|Ya. " + n1 + "|" + n1);
        es("sin número confirmado, ninguno inventado", LineasPais.aviso(LineasPais.de("jp", "Asia/Tokyo")), "Si estás en peligro, busca el número de emergencias de tu país.");
        for (String v : new String[] { "Si es una emergencia, llama al 123.", "Si es una emergencia en Colombia, llama al 123.", "Si es una emergencia, llama también al 123.", "Si es una emergencia, llama al número de emergencias de tu país." })
            es("como la dice el servidor: sale con las palabras de ahora", LineasPais.conAviso("Hay mucha gente. " + v, n1) + "|" + Cupo.conNumero("/nexus/chat", "Se acabó tu uso. " + v, n1), "Hay mucha gente. " + n1 + "|Se acabó tu uso. " + n1);
        es("megas", Version.megas(30000000), "29 MB");

        es("«actualízate»", Ordenes.entender("actualízate"), "[{\"tipo\":\"actualizar\"}]");
        es("«nexa actualízate»", Ordenes.entender("nexa actualízate"), "[{\"tipo\":\"actualizar\"}]");
        es("«actualiza nexa»", Ordenes.entender("actualiza nexa"), "[{\"tipo\":\"actualizar\"}]");
        es("«instala la actualización»", Ordenes.entender("instala la actualización"), "[{\"tipo\":\"actualizar\"}]");
        es("«hay una versión nueva»", Ordenes.entender("hay una versión nueva"), "[{\"tipo\":\"actualizar\"}]");
        es("«actualiza WhatsApp» no es actualizar Nexa", String.valueOf(Ordenes.entender("actualiza whatsapp")).contains("actualizar"), false);

        System.out.println("Version: " + bien + " bien · " + mal + " mal");
        if (mal > 0) System.exit(1);
    }
}
