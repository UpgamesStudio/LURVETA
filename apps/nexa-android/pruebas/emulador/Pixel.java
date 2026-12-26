import java.awt.image.BufferedImage;
import java.io.File;
import javax.imageio.ImageIO;

/**
 * ¿El panel de Nexa es de un color liso, sin dejar ver lo que hay debajo? Mira la columna del centro de una captura, de
 * abajo hacia arriba, y busca la primera franja de 24 px o más de un mismo color exacto: el borde inferior del panel.
 *   java -Djava.awt.headless=true apps/nexa-android/pruebas/emulador/Pixel.java captura.png
 */
public class Pixel {
    public static void main(String[] a) throws Exception {
        BufferedImage b = ImageIO.read(new File(a[0]));
        int x = b.getWidth() / 2, alto = b.getHeight();
        // Solo el tercio de abajo: ahí queda el panel
        for (int y = alto - 1; y > alto * 2 / 3; y--) {
            int c = b.getRGB(x, y) & 0xFFFFFF, n = 0;
            if (c != 0x09090B) continue;
            while (y - n > 0 && (b.getRGB(x, y - n) & 0xFFFFFF) == c) n++;
            if (n >= 24) { System.out.println(String.format("fondo del panel: #%06x liso, %d px, a %d px del borde de abajo", c, n, alto - 1 - y)); return; }
            y -= n;
        }
        System.out.println(String.format("fondo del panel: no hay una franja lisa #09090b (abajo al centro hay #%06x)", b.getRGB(x, alto - 120) & 0xFFFFFF));
    }
}
