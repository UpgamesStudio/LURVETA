package com.lurveta.os;

import java.io.File;
import java.util.List;
import java.util.function.Consumer;
import javax.imageio.ImageIO;

/** Pinta el inicio del celular con los mismos datos de las láminas, para ponerlos al lado. Uso: InicioPantallas <letra.ttf> <carpeta> */
public final class InicioPantallas {
    static Inicio nuevo() {
        Inicio i = new Inicio(); i.quieto = true; i.hora = "3:45"; i.fecha = "Viernes 25 de diciembre"; i.siguiente = "Siguiente: turno, 6:00 p. m."; i.esInicio = true; i.al = new Nadie();
        String[][] d = { { "Cámara", "camara" }, { "TikTok", "" }, { "WhatsApp", "msj" }, { "YouTube", "play" }, { "Fotos", "foto" }, { "Spotify", "nota" }, { "Lurveta", "subir" } }; for (String[] x : d) i.dial.add(new Inicio.App(x[0], x[0], x[1])); i.dial.get(2).nota = "2 mensajes";
        String[][] t = { { "Ajustes", "ajustes" }, { "Calculadora", "menu" }, { "Cámara", "camara" }, { "Fotos", "foto" }, { "Lurveta", "subir" }, { "Mapas", "mapa" }, { "Nequi", "candado" }, { "Reloj", "reloj" }, { "Spotify", "nota" } }; for (String[] x : t) { Inicio.App a = new Inicio.App(x[0], x[0], x[1]); a.vetada = x[1].equals("candado"); i.apps.add(a); }
        i.cosas = List.of(new Inicio.Cosa("Llamar al taller", 16.5, "Recordatorio"), new Inicio.Cosa("Turno", 18, "Calendario"), new Inicio.Cosa("Sacar la basura", 21, "Todos los días")); i.mensajes = List.of(new Inicio.Mensaje("Rosa", "¿Vienes hoy? Hice sancocho."), new Inicio.Mensaje("Mamá", "Un audio de 20 segundos")); return i;
    }
    static class Nadie implements Inicio.Oyente { public void abrir(Inicio.App a) { } public void opciones(Inicio.App a) { } public void llamar() { } public void emergencia() { } public void hablar() { } public void cancelar() { } public void elige(int i, String s) { } public void leer() { } public void ajuste(String c) { } public void usar(boolean si) { } public void encargo(String q, String d) { } public void buscando(boolean si) { } public void toque() { } }
    static File dir; static String letra;
    static void una(String n, Consumer<Inicio> f) throws Exception { Inicio i = nuevo(); f.accept(i); LapizInicioPC l = new LapizInicioPC(Inicio.W, i.H, 2, letra); i.dibuja(l); ImageIO.write(l.im, "png", new File(dir, n + ".png")); }
    public static void main(String[] a) throws Exception {
        letra = a[0]; dir = new File(a[1]); dir.mkdirs();
        una("inicio", i -> { }); una("todas", i -> i.pantalla = "todas"); una("grande", i -> i.modo = "grande"); una("hoy", i -> i.pantalla = "hoy"); una("salida", i -> i.pantalla = "ajustes");
        una("oye", i -> { i.est = "oyendo"; i.dicho = "Abre TikTok y súbele el volumen"; i.pasos.addAll(List.of("Abro TikTok", "Subo el volumen")); i.quieto = false; i.nivel = .8; for (int k = 0; k < 40; k++) i.tick(1. / 30); });
        una("responde", i -> { i.est = "pregunta"; i.titulo = "Rosa te escribió"; i.dicho = "¿Vienes hoy? Hice sancocho."; i.ops = new String[] { "Responder", "Ahora no" }; });
        una("corta", i -> i.H = 740); una("larga", i -> { i.H = 900; i.bordeAlto = 52; i.bordeBajo = 48; });
    }
}
