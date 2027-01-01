package com.lurveta.nexa;

import java.util.Arrays;
import java.util.HashSet;
import java.util.Set;

/** La regla de la segunda revisión del nombre y la biblioteca de cada procesador. */
public class NombreOidoPrueba {
    static int bien, mal;
    static void v(String q, boolean ok) { if (ok) bien++; else { mal++; System.out.println("✗ " + q); } }
    static Set<String> de(String s) { return new HashSet<>(Arrays.asList(s.split(" "))); }
    public static void main(String[] a) {
        for (String t : new String[] { "Nexa", " ¡Nexa!", "Oye, Nexa.", "Hola Nexa, abre YouTube", "Nexa, llama a mamá", "Nitza", "Oye Alexa", "nexá", "hey nexa qué hora es", "Nexa, nexa, nexa, nexa", "Oye Nexa, Nexa, pon música" }) v("llama: " + t, NombreOido.llama(t));
        for (String t : new String[] { "", " ", "Nexa dijo que Nexa no abre", "le dije a nexa y nexa me contestó", "Ayer fuimos al mercado.", "va a llover toda la semana", "conexión con el servidor", "Gracias por ver el video", "[Música]", "la mesa", "el examen" })
            v("no llama: " + t, !NombreOido.llama(t));
        for (String t : new String[] { "Nexa", "Oye, Nexa.", "Bueno, Nexa, abre YouTube", "¡Ay! Alexa", "Buenas tardes, Nexa" }) v("empieza por ella: " + t, NombreOido.empieza(t));
        for (String t : new String[] { "Le dije a Nexa que no", "El Nexa entre los dos", "No, Alexa", "¿Por qué Nexa?", "", "mañana madrugo" }) v("no empieza por ella: " + t, !NombreOido.empieza(t));
        v("hablar de ella no la despierta si el detector no estuvo clarísimo", !NombreOido.despierta("Le dije a Nexa que no", false) && NombreOido.despierta("Mamá, Nexa", true) && NombreOido.despierta("Oye Nexa", false));
        v("clarísimo, pero el texto no trae su nombre: no", !NombreOido.despierta("el examen es la próxima semana", true));
        NombreOido.Firmeza f = new NombreOido.Firmeza();
        for (String t : new String[] { "Alexa, Menes, la próxima.", "Alexa Mini, Sla", " Alexa, Miniza, Pro.", "Alexa Menesa Proxy", "Alexa, mi nes la primera.", "Alexa, menas", "Alexa, Ministerio" }) v("es «el examen», no su nombre: " + t, !NombreOido.despierta(t, true));
        for (String t : new String[] { "Alexa, mira esto", "Alexa, mándale un mensaje", "Alexa, menciona a Ana", "Alexa, minimiza", "Alexa, menos volumen", "Alexa, mi música", "Mixa", "Pola, Nexa" }) v("sí es su nombre: " + t, NombreOido.despierta(t, false));
        for (String t : new String[] { " Mexar.", "Me sa", "", " ¡Ah!" }) v("breve: «" + t + "»", NombreOido.breve(t, 2));
        for (String t : new String[] { "Me sacaron un examen", "¿Por qué no hay que usar?", "Alexa, Menes" }) v("no es breve: " + t, !NombreOido.breve(t, 2));
        v("sin trozos no vale la pena mirar", !f.vale(1) && !f.vale(2));
        for (int i = 0; i < 2; i++) f.paso(0.95f, 0.9f);
        v("dos trozos firmes no alcanzan", !f.vale(1) && !f.vale(2) && !f.clara(1));
        f.paso(0.6f, 0.2f);
        v("el tercero, más flojo, alcanza solo para la segunda mirada", !f.vale(1) && f.vale(2));
        for (int i = 0; i < 3; i++) f.paso(0.88f, 0.4f);
        v("cinco claros a los 0,4 s; para la segunda mirada tendrían que ser más claros", f.vale(1) && f.clara(1) && !f.clara(2));
        f.reiniciar(false, false); for (int i = 0; i < 9; i++) f.paso(0.99f, 0.05f);
        v("si el verificador dice que no, no cuenta", !f.vale(1) && !f.vale(2) && !f.sola());
        f.reiniciar(false, false); for (int i = 0; i < 8; i++) f.paso(0.95f, 0.9f);
        boolean antes = f.segura(); f.paso(0.95f, 0.9f);
        v("con ruido, segura con nueve trozos, no con ocho, y nunca sin mirar el texto", !antes && f.segura() && !f.sola());
        f.reiniciar(false, true); for (int i = 0; i < 6; i++) f.paso(0.95f, 0.9f);
        antes = f.segura(); f.paso(0.95f, 0.9f);
        v("«oye, Nexa» en un cuarto callado: segura con siete", !antes && f.segura() && !f.sola());
        v("segura, pero es una frase de verdad: no", !NombreOido.breve("Me sacaron un examen de sangre.", 3) && !NombreOido.breve("un examen", 3) && NombreOido.breve("¿Qué dorra?", 3) && NombreOido.breve("Eee, Nets, ah!", 3));
        for (String t : new String[] { "Un ex-saren.", "Un ex anion.", "Un examen.", "El anexo.", "El anaxo.", "Punexamen.", "Un Maxarin.", "Por un examen." }) v("es otra palabra: " + t, NombreOido.otra(t) && !NombreOido.breve(t, 2));
        for (String t : new String[] { "Nixer.", "Pai nexa.", "Polinexa.", "¿Ennaxa?", "Nets, eh,", "Vamos, Alexa.", "El exa.", "¿Qué pasa? ¿Qué pasa? ¿" }) v("no es otra palabra: " + t, !NombreOido.otra(t));
        v("la llama para hablarle del examen", NombreOido.despierta("Nexa, recuérdame el examen", false));
        for (String t : new String[] { "El nexo entre los dos", "la conexión", "el anexo", "Un ex-saren.", "Un ex anion.", "Un examen.", "Del anexo", "Punexamen.", "Un Maxarin." }) v("otra palabra: " + t, !NombreOido.despierta(t, true));
        f.reiniciar(true, true); for (int i = 0; i < 4; i++) f.paso(0.95f, 0.9f);
        antes = f.sola(); f.paso(0.95f, 0.9f);
        v("con el cuarto en calma bastan cinco, no cuatro", !antes && f.sola());
        v("ARM nuevo (A75 y A55, como los Helio G85)", "oido_texto_rapido".equals(NombreOido.elige("arm64-v8a", de("fp asimd evtstrm aes pmull sha1 sha2 crc32 atomics fphp asimdhp cpuid asimdrdm lrcpc dcpop asimddp"))));
        v("ARM viejo (A53)", "oido_texto".equals(NombreOido.elige("arm64-v8a", de("fp asimd evtstrm aes pmull sha1 sha2 crc32 cpuid"))));
        v("ARM con producto punto y sin media precisión", "oido_texto".equals(NombreOido.elige("arm64-v8a", de("fp asimd asimddp"))));
        v("sin saber qué trae, la de siempre", "oido_texto".equals(NombreOido.elige("arm64-v8a", de(""))));
        v("32 bits: ninguna", NombreOido.elige("armeabi-v7a", de("neon vfpv4")) == null);
        v("x86 sin AVX2: ninguna", NombreOido.elige("x86_64", de("sse4_2 avx")) == null);
        v("x86 con todo", "oido_texto_rapido".equals(NombreOido.elige("x86_64", de("sse4_2 avx avx2 fma f16c bmi2"))));
        v("con las instrucciones nuevas mira 384", NombreOido.contexto("oido_texto_rapido") == 384);
        v("sin ellas, 256, para alcanzar a contestar", NombreOido.contexto("oido_texto") == 256);
        System.out.println((mal == 0 ? "✓ " : "✗ ") + "segunda revisión del nombre: " + bien + " bien, " + mal + " mal");
        if (mal > 0) System.exit(1);
    }
}
