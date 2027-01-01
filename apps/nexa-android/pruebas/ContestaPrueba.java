package com.lurveta.nexa;

/** 0.7.2: lo que se le responde a «¿Contestas?» mientras timbra, y lo que se pide cuando el mensaje ya salió. */
public class ContestaPrueba {
    private static int bien, mal;
    private static void de(Contesta.Que espera, String... frases) {
        for (String f : frases) { Contesta.Que r = Contesta.de(f); if (r == espera) bien++; else { mal++; System.out.println("✗ «" + f + "» → " + r + ", esperaba " + espera); } }
    }
    private static void tarde(boolean espera, String quien, long segundos, String... frases) {
        for (String f : frases) { boolean r = Callar.llegaTarde(f, quien, segundos); if (r == espera) bien++; else { mal++; System.out.println("✗ «" + f + "» a los " + segundos + " s de escribirle a " + quien + " → " + r); } }
    }
    public static void main(String[] a) {
        de(Contesta.Que.SI, "sí", "si", "contéstale", "contéstele", "contéstela", "contéstala", "respóndale", "respóndele", "sí, contéstale", "no, contéstale", "dale", "claro", "no importa, contesta", "sí, no hay problema",
            "no hay problema", "cómo no", "de una", "atiéndala", "pásamela", "cójala", "sí por favor", "no la rechaces, contesta", "aceptar", "contesta la llamada", "bueno, contéstale", "hágale", "conteste", "nexa, contéstale");
        de(Contesta.Que.NO, "no", "no gracias", "no, gracias", "rechácela", "recházala", "recházale", "rechácele", "no, rechácela", "cuélgale", "cuélguele", "cuélguela", "no contestes", "no le contestes", "no conteste", "no la conteste",
            "cancela", "ahora no", "después", "claro que no", "sí, recházala", "no puedo", "ya no", "sí, no, mejor no", "ignórala", "córtele", "no quiero contestarle", "dile que no", "luego", "no, rechaza la llamada", "ahorita no puedo", "nanai", "nexa, rechácela");
        de(Contesta.Que.DEJALA, "déjala sonar", "déjela sonar", "que suene", "espera", "espere un momento", "un momento", "ya voy", "yo contesto", "déjala que timbre");
        // Ni contestar ni rechazar se adivinan; y la pregunta de la propia Nexa no se responde sola
        de(Contesta.Que.NO_SE, "", "quién es", "qué hora es", "no la rechaces", "mamá", "contestas", "te llama mamita. contestas", "contéstale, no, cuélgale", "hola");

        tarde(true, "Nati", 60, "no lo mandes", "no lo mande", "no lo envíes", "no, no lo mandes", "no le mandes nada", "no le escribas a Nati", "no le digas nada a nati", "nexa, no lo mandes todavía", "cancela el mensaje", "no mandes ese mensaje", "cancela el mensaje a Nati");
        tarde(true, "Nati", 8, "cancela", "espera", "no, espera", "no lo hagas", "ay no, me equivoqué", "espera, no lo mandes", "a ella no");
        tarde(false, "Nati", 60, "cancela", "espera", "no lo hagas", "no le escribas a Carlos", "no le mandes nada a mi mamá", "cancela el mensaje a Carlos");
        tarde(false, "Nati", 8, "gracias", "cállate", "para", "no", "chao", "no apagues el wifi", "escríbele a Carlos", "cancela la alarma", "no me llames", "ya");
        tarde(false, "Nati", 200, "no lo mandes", "cancela");
        tarde(true, "@camila", 30, "no le escribas a Camila"); tarde(true, "", 30, "no lo mandes");
        System.out.println("CONTESTA: " + bien + " bien · " + mal + " mal");
        if (mal > 0) System.exit(1);
    }
}
