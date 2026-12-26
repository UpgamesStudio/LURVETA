package com.lurveta.nexa;

import java.util.*;

/** 0.7, lámina 16: «¿qué hago aquí?». */
public class GuiaPrueba {
    static int bien, mal;
    static void ok(String q, boolean b, Object v) { if (b) bien++; else { mal++; System.out.println("  ✗ " + q + "\n      " + v); } }
    static void aqui(String... fs) { for (String f : fs) { String r = Guia.entender(f); ok("«" + f + "» dice dónde está", r != null && r.contains("\"aqui\""), r); String e = Ordenes.entender(f); ok("«" + f + "» llega de punta a punta", e != null && e.contains("guia_paso"), e); } }
    static void meta(String f, String m) { String r = Guia.entender(f); ok("«" + f + "»", r != null && r.contains("\"que\":\"meta\"") && (m.isEmpty() ? !r.contains("\"meta\":\"") || !r.matches(".*\"meta\":\"[^\"]+\".*\"meta\".*") : r.contains(m)), r); }
    static void no(String... fs) { for (String f : fs) { String r = Guia.entender(f); ok("«" + f + "» no es de esto", r == null, r); } }
    static void s(String que, String... fs) { for (String f : fs) ok("«" + f + "» → " + que, Guia.sigue(f).equals(que), Guia.sigue(f)); }
    public static void main(String[] a) {
        aqui("¿qué hago aquí?", "qué hago acá", "nexa, ¿y ahora qué hago aquí?", "cómo hago aquí", "no entiendo esta pantalla", "no sé qué hacer aquí", "no sé qué tocar", "cómo se usa esto" .replace("esto", "esta app"), "para qué sirve esta pantalla", "ayúdame con esta pantalla", "explícame esta parte", "estoy perdido en esta app", "me perdí aquí", "y ahora qué toco", "por dónde empiezo aquí", "qué toca hacer aquí", "no sé cómo seguir", "cómo funciona esta vaina", "en qué pantalla estoy en el celular", "qué es esta pantalla", "ay nexa no entiendo nada de esta app", "qué sigue ahora");
        meta("llévame paso a paso", ""); meta("guíame paso a paso", ""); meta("explícame despacio paso a paso", "");
        meta("enséñame a cambiar la foto de perfil", "cambiar la foto de perfil"); meta("guíame para cambiar el tamaño de la letra", "cambiar el tamano de la letra"); meta("llévame paso a paso para mandar mi ubicación", "mandar mi ubicacion"); meta("cómo cambio el nombre aquí", "cambio el nombre");
        meta("cómo hago para cambiar la foto de WhatsApp", "cambiar la foto de whatsapp"); meta("explícame cómo silenciar un grupo", "silenciar un grupo"); meta("me enseñas a hacer un grupo en WhatsApp", "hacer un grupo en whatsapp"); meta("cómo se hace para bloquear un contacto", "bloquear un contacto"); meta("ayúdame a cambiar el idioma del celular", "cambiar el idioma del celular"); meta("dónde activo las notificaciones en esta app", "activo las notificaciones");
        no("qué hago", "cómo estás", "qué hay aquí", "dónde estoy", "enséñame inglés", "enséñame a cocinar arroz", "enséñame la foto", "ayúdame", "ayúdame a publicar", "cómo hago arroz", "dime cómo está el clima", "explícame la fotosíntesis", "llama a mamá", "qué puedo hacer aquí", "lee lo que hay aquí", "qué hiciste hoy", "ayúdame con la tarea", "cómo se llama esta canción", "no entiendo a mi mujer", "guíame a la casa", "llévame a la casa", "cómo hago para bajar de peso", "sube el volumen", "qué hago de comer", "qué hago mañana");
        s("otra", "otra vez", "repite", "cómo así", "dónde está", "no lo veo", "no entendí"); s("hazlo", "tócalo tú", "hazlo tú", "dale tú", "tóquelo usted", "no puedo"); s("ya", "ya", "ya lo toqué", "listo", "ya la puse", "qué sigue", "y ahora qué", "siguiente");
        s("salir", "salir", "ya no más", "déjalo así", "para", "no gracias"); s("leer", "léemelo", "qué dice"); s("atras", "devolvernos", "atrás"); s("", "llama a mamá", "quiero cambiar la foto", "sube el brillo");
        ok("arriba a la derecha", Guia.donde(276, 50, 366, 84, 390, 844).equals("arriba, a la derecha"), Guia.donde(276, 50, 366, 84, 390, 844)); ok("centro", Guia.donde(139, 380, 251, 460, 390, 844).equals("en el centro"), Guia.donde(139, 380, 251, 460, 390, 844));
        ok("abajo", Guia.donde(24, 744, 366, 812, 390, 844).equals("abajo"), Guia.donde(24, 744, 366, 812, 390, 844)); ok("arriba centro", Guia.donde(139, 60, 251, 100, 390, 844).equals("arriba, en el centro"), null); ok("mitad izquierda", Guia.donde(10, 400, 60, 440, 390, 844).equals("en la mitad, a la izquierda"), null);
        for (String[] x : new String[][] { { "Contraseña", "", "clave" }, { "Código de verificación", "", "codigo" }, { "Pagar $12.900", "", "pago" }, { "Confirmar", "Total a pagar 20.000", "pago" }, { "Eliminar chat", "", "borrar" }, { "Uninstall", "", "borrar" }, { "Editar", "", "" }, { "Confirmar", "tu nombre", "" }, { "Foto de perfil", "", "" }, { "Continuar", "", "" } }) ok("«" + x[0] + "» es " + x[2], Guia.delicado(false, x[0], x[1]).equals(x[2]), Guia.delicado(false, x[0], x[1]));
        ok("campo de clave", Guia.delicado(true, "", "").equals("clave"), null);
        ok("lo útil", Guia.loUtil(Arrays.asList("Atrás", "Más opciones", "Foto", "Nombre", "foto", "Correo", "Otro")).equals(Arrays.asList("Foto", "Nombre", "Correo")), Guia.loUtil(Arrays.asList("Atrás", "Más opciones", "Foto", "Nombre", "foto", "Correo", "Otro")));
        ok("dónde estás", Guia.aqui("Perfil", "WhatsApp", Arrays.asList("Foto", "Nombre")).equals("Estás en «Perfil», de WhatsApp. Aquí puedes tocar «Foto» o «Nombre». ¿Qué quieres hacer?"), Guia.aqui("Perfil", "WhatsApp", Arrays.asList("Foto", "Nombre"))); ok("sin botones", Guia.aqui("", "Reloj", new ArrayList<>()).contains("No veo botones"), null);
        System.out.println("Guía: " + bien + " bien · " + mal + " mal"); if (mal > 0) System.exit(1);
    }
}
