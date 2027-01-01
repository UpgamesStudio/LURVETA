package com.lurveta.nexa;

import java.util.regex.Pattern;

/**
 * 0.7.2: qué quiso decir la persona cuando una llamada timbra y Nexa pregunta «¿Contestas?». De tú, de usted y como salga: «contéstale», «rechácela», «no gracias».
 *
 * Manda el verbo que viene con su «la» o su «le»: en español un «no» nunca va delante de él, así que «no, contéstale» es contestar y «no, rechácela» es rechazar.
 * Lo que no es ni lo uno ni lo otro no se adivina: contestar abre el micrófono a otra persona y rechazar no se deshace.
 */
final class Contesta {
    private Contesta() {}
    enum Que { SI, NO, DEJALA, NO_SE }

    private static final Pattern
        CONTESTALE = Pattern.compile("\\b(?:contest[ae]|respond[ea]|atiend[ea]|acept[ae]|cog[e]|coj[a])(?:me|se)?l[aoe]s?\\b"),
        RECHACELA = Pattern.compile("\\b(?:recha[zc][ae]|cuelg[a]|cuelgue|cort[ae]|ignor[ae]|cancel[ae])(?:me|se)?l[aoe]s?\\b"),
        NO_RECHACE = Pattern.compile("\\bno (?:me |se )?(?:l[aoe] )?(?:vayas? a (?:rechazar|colgar|cortar)\\w*|recha[zc]es?|cuelgues?|cortes?|ignores?|canceles?)\\b"),
        RECHAZA = Pattern.compile("\\b(?:recha[zc]\\w*|cuelg\\w*|colgar\\w*|cort(?:a|e|ar|arla)|ignor\\w*|cancel\\w*)\\b"),
        DEJALA = Pattern.compile("\\b(?:dej[ae](?:l[ao])?(?: que)? (?:sonar|sonando|suen[ae]|timbrar|timbrando|timbre)|que (?:suene|timbre)|esper[ae]\\w*|un (?:momento|momentico|segundo)|ya voy|yo contesto|yo (?:la|le) contesto|no (?:la |le )?toques? nada)\\b"),
        INOFENSIVO = Pattern.compile("\\b(?:no (?:importa|hay (?:ningun )?(?:problema|lio)|pasa nada|se preocupe|te preocupes)|como no|por que no)\\b"),
        NO = Pattern.compile("\\b(?:no|nop|nel|nanai|despues|mas tarde|luego|para nada|ni loc[oa])\\b"),
        SI = Pattern.compile("\\b(?:si|sisas|contest[ae]|contestar|responde|responda|responder|acept[ae]|aceptar|atiend[ea]|atender|dale|claro|de una|hagale|hazle|okay|okey|ok|p[aá]s[ae]mel[ao]|quiero hablar)\\b");

    /** l: lo que se oyó, sin tildes y en minúsculas. */
    static Que de(String dicho) {
        String l = Parecido.llano(dicho == null ? "" : dicho);
        if (l.isEmpty()) return Que.NO_SE;
        boolean contestale = CONTESTALE.matcher(l).find(), rechacela = RECHACELA.matcher(l).find();
        if (contestale != rechacela) return contestale ? Que.SI : Que.NO;
        if (contestale) return Que.NO_SE;                                        // «contéstale… no, cuélgale»: los dos, se pregunta
        if (DEJALA.matcher(l).find()) return Que.DEJALA;
        if (NO_RECHACE.matcher(l).find()) return SI.matcher(l).find() ? Que.SI : Que.NO_SE;
        if (RECHAZA.matcher(l).find()) return Que.NO;
        String sin = INOFENSIVO.matcher(l).replaceAll(" ").replaceAll("\\s+", " ").trim();
        if (!sin.equals(l) && SI.matcher(sin).find() && !NO.matcher(sin).find()) return Que.SI;      // «no importa, contesta»
        if (NO.matcher(l).find() && (!l.matches("(?:si|claro|como no|dale)\\b.*") || l.matches("claro que no\\b.*|si (?:claro )?(?:que )?no\\b.*") && !l.matches("si no hay (?:problema|lio)\\b.*") || Callar.yaNo(l))) return l.matches("(?:no hay (?:problema|lio)|por que no)") ? Que.SI : Que.NO;
        return SI.matcher(l).find() || l.equals("como no") ? Que.SI : Que.NO_SE;
    }
}
