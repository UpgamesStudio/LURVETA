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
        v("firme tres trozos y con un pico alto: es su nombre", NombreOido.suena(3, 0.95f));
        v("dos trozos no alcanzan, aunque el texto diga «Alexa, menes»", !NombreOido.suena(2, 0.95f));
        v("firme pero sin pico: no", !NombreOido.suena(8, 0.93f));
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
