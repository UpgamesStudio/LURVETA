import java.awt.Color;
import java.awt.Font;
import java.awt.Graphics2D;
import java.awt.RenderingHints;
import java.awt.image.BufferedImage;
import java.io.File;
import javax.imageio.ImageIO;

/**
 * Dibuja las «fotos» que la cámara de Nexa toma en el Android de prueba: letras como las de un billete o un papel sobre un
 * fondo liso. No son fotos de billetes: solo traen el texto que un lector de letras encontraría en uno.
 *   java -Djava.awt.headless=true apps/nexa-android/pruebas/emulador/Imagenes.java CARPETA
 */
public class Imagenes {
    static void pinta(File f, Color fondo, int tam, String... lineas) throws Exception {
        BufferedImage b = new BufferedImage(960, 1280, BufferedImage.TYPE_INT_RGB);
        Graphics2D g = b.createGraphics();
        g.setRenderingHint(RenderingHints.KEY_TEXT_ANTIALIASING, RenderingHints.VALUE_TEXT_ANTIALIAS_ON);
        g.setColor(fondo);
        g.fillRect(0, 0, 960, 1280);
        g.setColor(new Color(25, 25, 35));
        int y = 260;
        for (String l : lineas) {
            boolean grande = l.startsWith("#");
            if (grande) l = l.substring(1);
            g.setFont(new Font(Font.SANS_SERIF, Font.BOLD, grande ? tam * 2 : tam));
            y += grande ? tam * 2 + 40 : tam + 34;
            g.drawString(l, 70, y);
        }
        g.dispose();
        ImageIO.write(b, "png", f);
    }

    public static void main(String[] a) throws Exception {
        File d = new File(a[0]);
        d.mkdirs();
        Color papel = new Color(246, 244, 236);
        // Dos tomas del mismo billete de 50 mil (la segunda, un poco distinta, como dos fotos seguidas)
        pinta(new File(d, "b50a.png"), new Color(232, 224, 238), 44, "BANCO DE LA REPUBLICA", "COLOMBIA", "#50", "CINCUENTA MIL PESOS", "AB 12345678");
        pinta(new File(d, "b50b.png"), new Color(228, 222, 236), 46, "BANCO DE LA REPUBLICA", "COLOMBIA", "#50", "CINCUENTA MIL PESOS", "AB 12345678");
        // Otro billete: si las dos tomas no coinciden, Nexa no dice ningún valor
        pinta(new File(d, "b20.png"), new Color(238, 226, 214), 44, "BANCO DE LA REPUBLICA", "COLOMBIA", "#20", "VEINTE MIL PESOS", "CD 87654321");
        // Un papel con letras de imprenta
        pinta(new File(d, "papel.png"), papel, 40, "Cita de control", "Jueves 14 de enero", "Consultorio 204", "Lleve su documento");
        // Una hoja sin letras
        pinta(new File(d, "vacio.png"), papel, 40);
        System.out.println("imágenes de prueba: " + String.join(" ", d.list()));
    }
}
