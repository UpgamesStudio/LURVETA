package com.lurveta.nexa;

/** 0.7.0: nombrar la policía, la ambulancia o los bomberos va antes que los contactos. */
public class SocorroPrueba {
    static int bien, mal;
    static void ok(String q, boolean b) { if (b) bien++; else { mal++; System.out.println("  ✗ " + q); } }
    public static void main(String[] a) {
        for (String s : new String[] { "la policía", "los bomberos", "una ambulancia", "123", "el 123", "la línea de emergencias", "emergencias", "ya a la policia", "la policia por favor", "la policía nacional", "la policia que me están robando", "la policía y a mi mamá", "mi mamá y a la policía", "la anbulancia", "bomberos rápido", "la policia ya mismo" }) ok("servicio «" + s + "»", Socorro.servicio(s));
        for (String s : new String[] { "Carlos Policía", "papá", "Nati", "mi hermano el policía", "Policía Carlos", "Andrea Bomberos", "", null, "Emergencia Vet", "mamita", "el doctor" }) ok("«" + s + "» es una persona", !Socorro.servicio(s));
        for (String s : new String[] { "ayuda, llame a la policía", "ayuda llama a los bomberos", "auxilio llama al 123", "socorro llama ya a la policía", "ayuda, llama una ambulancia", "ayuda llama a la policía y a mi mamá", "emergencia, llama a la policía" }) ok("«" + s + "» → línea y contactos: " + Socorro.cual(s), Socorro.cual(s) == 2);
        for (String s : new String[] { "llama a la policía", "llame a la ambulancia", "llama al 123", "llama a emergencias" }) ok("«" + s + "» → línea: " + Socorro.cual(s), Socorro.cual(s) == 1 && Socorro.urgente(s));
        for (String s : new String[] { "ayuda", "ayuda, llama a papá", "auxilio", "ayuda llama a Carlos Policía" }) ok("«" + s + "» → contactos primero: " + Socorro.cual(s), Socorro.cual(s) == 0 && Socorro.urgente(s));
        for (String s : new String[] { "llama a Nati", "falsa alarma", "prueba de emergencia", "no llame a la policía", "cuáles son mis contactos de emergencia", "ayúdame a buscar un restaurante", "sí", "" }) ok("«" + s + "» no pide la línea: " + Socorro.cual(s), Socorro.cual(s) == 0 && !Socorro.urgente(s));
        ok("ayuda a gritos", Socorro.grita("ayuda policía") && Socorro.grita("llama a la policía, auxilio") && Socorro.grita("nexa, ayúdame, llama a la policía"));
        ok("pedir un favor no es gritar", !Socorro.grita("me ayudas a llamar a la policía") && !Socorro.grita("ayúdame a llamar a la policía") && !Socorro.grita("llama a la policía"));
String[][] donde = { { "co", "us", "America/New_York", "123" }, { "us", "co", "America/Bogota", "911" }, { "", "co", "America/New_York", "123" }, { "", "", "America/Bogota", "123" }, { null, null, "America/Lima", "105" }, { "", "", "Europe/Madrid", "112" }, { "", "", "UTC", "112" }, { "", "", null, "112" }, { "CO", "", "UTC", "123" }, { "fr", "co", "America/Bogota", "112" }, { "", "mx", "America/Bogota", "911" }, { "", "", "America/Argentina/Ushuaia", "911" }, { "", "", "Pacific/Galapagos", "911" } };
        for (String[] d : donde) ok("red " + d[0] + ", SIM " + d[1] + ", zona " + d[2] + " → " + Socorro.numero(Socorro.pais(d[0], d[1], d[2]), null), Socorro.numero(Socorro.pais(d[0], d[1], d[2]), null).equals(d[3]));
        java.util.List<String[]> bo = java.util.Arrays.asList(new String[] { "119", "" }, new String[] { "118", "a" }, new String[] { "110", "p" }), fr = java.util.Arrays.asList(new String[] { "18", "" }, new String[] { "112", "pa" }), co = java.util.Arrays.asList(new String[] { "112", "pa" }, new String[] { "911", "pa" });
        ok("la de Android confirma o escoge", Socorro.numero("bo", bo).equals("110") && Socorro.numero("fr", fr).equals("112") && Socorro.numero("co", co).equals("123") && Socorro.numero("us", co).equals("911"));
        for (String c : new String[] { "hospital", "el hospital", "un hospital", "la cruz roja", "un médico", "una doctora", "un doctor", "urgencias", "a urgencias", "la clínica", "un enfermero", "centro de salud", "el centro médico", "la defensa civil", "un médico por favor", "hospital más cercano", "un médico urgente" }) ok("«" + c + "» es un servicio de salud cualquiera", Socorro.salud(c) && !Socorro.servicio(c));
        for (String c : new String[] { "mi médico", "doctor Pérez", "la doctora Ana", "Hospital San José", "Clínica del Norte", "Mamita", "Medicina legal", "el doctor de mi mamá", "enfermera Luz", "" }) ok("«" + c + "» es alguien suyo", !Socorro.salud(c));
        ok("sin artículo", Socorro.sinArticulo("un médico").equals("médico") && Socorro.sinArticulo("a la cruz roja").equals("cruz roja") && Socorro.sinArticulo("Ana").equals("Ana"));
        // Un peligro de ahora tampoco hace fila, aunque no diga a quién llamar
        for (String c : new String[] { "no puedo respirar", "me caí y no puedo levantarme", "ay no, llame a la ambulancia", "se está quemando la casa" }) ok("«" + c + "» no espera", Socorro.urgente(c));
        for (String c : new String[] { "sí", "no", "apaga la linterna", "dile a mamita que no puedo respirar de la risa", "estoy ahogada en deudas", "llama a mamita" }) ok("«" + c + "» no es una emergencia", !Socorro.urgente(c));
        for (String c : new String[] { "no se", "no lo se", "ay no se", "no se la verdad", "ya no se", "no se que hacer", "no se si", "no estoy seguro", "no estoy muy segura", "no tengo idea", "no te oigo", "no te entendi", "no entiendo", "no me acuerdo" }) ok("«" + c + "» no es un «no»", Socorro.duda(c));
        for (String c : new String[] { "no", "no gracias", "ya no", "no lo pongas", "no se preocupe", "no la llames", "no estoy en peligro", "estoy bien", "no quiero", "si", "", "no se ponga asi", "no senor" }) ok("«" + c + "» sí contesta", !Socorro.duda(c));
        System.out.println("SOCORRO: " + bien + " bien · " + mal + " mal"); if (mal > 0) System.exit(1);
    }
}
