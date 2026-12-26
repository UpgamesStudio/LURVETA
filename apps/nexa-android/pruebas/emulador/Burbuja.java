import java.awt.image.BufferedImage;
import java.io.File;
import javax.imageio.ImageIO;

/** De qué color está la burbuja en su orilla: cuenta el crema, el negro y el ámbar exactos de Nexa en la franja derecha de una captura. */
public class Burbuja {
    public static void main(String[] a) throws Exception {
        BufferedImage b = ImageIO.read(new File(a[0])); int w = b.getWidth(), h = b.getHeight(), crema = 0, negro = 0, ambar = 0;
        for (int y = h * 25 / 100; y < h * 80 / 100; y++) for (int x = w - w * 13 / 100; x < w; x++) { int c = b.getRGB(x, y) & 0xFFFFFF; if (c == 0xF4F1EC) crema++; else if (c == 0x09090B) negro++; else if (c == 0xF2A65A) ambar++; }
        String q = ambar > crema && negro > crema ? "brasa" : crema > negro && ambar > 0 ? "papel" : negro > crema && ambar > 0 ? "orbita" : crema > 0 && ambar == 0 ? "hilo" : "ninguna";
        System.out.println(q + " (crema " + crema + ", negro " + negro + ", ambar " + ambar + ")");
    }
}
