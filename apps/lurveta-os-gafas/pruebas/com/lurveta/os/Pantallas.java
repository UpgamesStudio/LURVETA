package com.lurveta.os;

import java.awt.image.BufferedImage;
import java.io.File;
import java.util.function.Consumer;
import java.util.stream.IntStream;
import javax.imageio.ImageIO;

/** Pinta cada pantalla como la vería el ojo derecho. Uso: Pantallas <letra.ttf> <carpeta> */
public final class Pantallas {
    static BufferedImage cam, directo; static Optica op = new Optica(); static String letra; static File dir;

    static int tomar(BufferedImage b, double u, double v) {
        double x = u * b.getWidth() - .5, y = v * b.getHeight() - .5; int i = (int) Math.floor(x), j = (int) Math.floor(y); double f = x - i, g = y - j; double[] s = new double[4];
        for (int k = 0; k < 4; k++) { int xx = Math.max(0, Math.min(b.getWidth() - 1, i + (k & 1))), yy = Math.max(0, Math.min(b.getHeight() - 1, j + (k >> 1))); int c = b.getRGB(xx, yy); double w = ((k & 1) == 1 ? f : 1 - f) * ((k >> 1) == 1 ? g : 1 - g), a = (c >>> 24) / 255.; s[3] += w * a; s[0] += w * a * (c >> 16 & 255); s[1] += w * a * (c >> 8 & 255); s[2] += w * a * (c & 255); }
        return (int) (s[3] * 255) << 24 | (int) s[0] << 16 | (int) s[1] << 8 | (int) s[2];
    }
    /** La misma cuenta que el programa de la tarjeta gráfica (VisorGl). */
    static BufferedImage ojo(Hud h, BufferedImage hud, int o, int w, int alto) {
        BufferedImage im = new BufferedImage(w, alto, BufferedImage.TYPE_INT_RGB); double tapa = h.vista();
        IntStream.range(0, alto).parallel().forEach(j -> { for (int i = 0; i < w; i++) {
            double u = (i + .5) / w, v = (j + .5) / alto; double[] d = op.mira(o, u, v, true), c = op.enCamara(o, d[0], d[1]), p = op.enPanel(o, d[0], d[1], false); double r = 9, g = 9, b = 11;
            if (h.transparente) { int q = directo.getRGB(i * directo.getWidth() / w, j * directo.getHeight() / alto); r = (q >> 16 & 255) * .62; g = (q >> 8 & 255) * .62; b = (q & 255) * .62; }
            else if (h.camaraViva && c[0] > 0 && c[0] < 1 && c[1] > 0 && c[1] < 1) { int q = tomar(cam, (o + Math.max(.001, Math.min(.999, c[0]))) / 2, c[1]); r = (q >> 16 & 255) * tapa; g = (q >> 8 & 255) * tapa; b = (q & 255) * tapa; }
            double x = p[0] * Hud.W, y = p[1] * Hud.H, R = 36, qx = Math.abs(x - Hud.W / 2) - Hud.W / 2 + R, qy = Math.abs(y - Hud.H / 2) - Hud.H / 2 + R, sd = Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - R, m = Math.max(0, Math.min(1, .5 - sd));
            if (m > 0) { int q = tomar(hud, p[0], p[1]); double a = (q >>> 24) / 255. * m; double k = h.transparente ? 1 : 1 - a; r = Math.min(255, r * k + (q >> 16 & 255) * m); g = Math.min(255, g * k + (q >> 8 & 255) * m); b = Math.min(255, b * k + (q & 255) * m); }
            im.setRGB(i, j, (int) r << 16 | (int) g << 8 | (int) b);
        } });
        return im;
    }
    static Hud nuevo() { Hud h = new Hud(); h.hora = "3:45"; h.bateria = "82 %"; h.nexa = true; h.listo(); h.hz.medidor(lz); for (int i = 0; i < 120; i++) h.tick(1 / 60.); return h; }
    static LapizPC lz;
    static void corre(Hud h, double s) { for (int i = 0; i < s * 60; i++) h.tick(1 / 60.); }
    static void pinta(String n, Hud h) throws Exception { lz.limpiar(); h.dibuja(lz); ImageIO.write(ojo(h, lz.im, 1, 1280, 720), "png", new File(dir, n + ".png")); System.out.println(n); }
    static void una(String n, Consumer<Hud> f) throws Exception { Hud h = nuevo(); f.accept(h); pinta(n, h); }

    public static void main(String[] a) throws Exception {
        letra = a[0]; dir = new File(a[1]); dir.mkdirs(); lz = new LapizPC(Hud.W, Hud.H, 3, letra); File fc = new File(dir, "camara.png"), fd = new File(dir, "directo.png");
        if (fc.exists()) cam = ImageIO.read(fc); else ImageIO.write(cam = Escena.camara(op, 1280, 720), "png", fc);
        if (fd.exists()) directo = ImageIO.read(fd); else ImageIO.write(directo = Escena.ojo(op, 1, 1280, 720), "png", fd);
        { Hud h = new Hud(); h.hora = "3:45"; h.hz.medidor(lz); corre(h, 2.2); pinta("1-encendido", h); }
        una("2-reposo", h -> { });
        una("3-te-oye", h -> { h.hz.oir(true); h.hz.abrio(); h.hz.nivel(.7); corre(h, 1); h.hz.palabras("qué tengo al frente"); corre(h, .8); });
        una("4-responde", h -> { h.hz.decir("Tienes al frente una taza, una manzana y una planta.", 3.2); corre(h, 2.3); });
        una("5-pregunta", h -> { h.hz.preguntar("¿A cuál Nati?", new String[] { "Rojas", "Gómez" }, false, ""); corre(h, 1.4); });
        una("6-aviso", h -> { h.pendientes = 2; h.aviso("Mamita", "¿A qué hora llegas?"); corre(h, 1.2); });
        una("7-lupa", h -> { op.zoom = 2; h.zoom = 2; }); 
        op.zoom = 1;
        una("8-sin-camara", h -> { h.camaraViva = false; corre(h, 1); });
        una("9-sin-tapas", h -> { h.transparente = true; h.hz.decir("Te quedan veinte minutos para salir.", 2.4); corre(h, 1.9); });
        una("10-ayuda", h -> { h.ayuda("Puedes decirme", new String[] { "¿Qué tengo al frente?", "Léeme esto", "Acércalo", "Llama a mamá", "Quita la hora" }, 12); corre(h, 1); });
    }
}
