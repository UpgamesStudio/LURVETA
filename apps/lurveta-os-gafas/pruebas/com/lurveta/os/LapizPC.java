package com.lurveta.os;

import java.awt.*;
import java.awt.geom.*;
import java.awt.image.BufferedImage;
import java.io.File;
import java.util.ArrayDeque;

/** El lápiz de Horizonte en un computador (Java2D): las pruebas pintan con el mismo motor que la app. */
final class LapizPC implements Horizonte.Lapiz {
    final BufferedImage im; private final Font f; private Graphics2D g; private Path2D.Double p = new Path2D.Double(); private double al = 1, sb, sa; private final ArrayDeque<Object[]> pila = new ArrayDeque<>();
    LapizPC(double w, double h, double esc, String letra) throws Exception {
        im = new BufferedImage((int) (w * esc), (int) (h * esc), BufferedImage.TYPE_INT_ARGB_PRE); f = Font.createFont(Font.TRUETYPE_FONT, new File(letra)); g = im.createGraphics();
        g.setRenderingHint(RenderingHints.KEY_ANTIALIASING, RenderingHints.VALUE_ANTIALIAS_ON); g.setRenderingHint(RenderingHints.KEY_TEXT_ANTIALIASING, RenderingHints.VALUE_TEXT_ANTIALIAS_ON); g.setRenderingHint(RenderingHints.KEY_STROKE_CONTROL, RenderingHints.VALUE_STROKE_PURE); g.setRenderingHint(RenderingHints.KEY_FRACTIONALMETRICS, RenderingHints.VALUE_FRACTIONALMETRICS_ON); g.scale(esc, esc);
    }
    void limpiar() { Graphics2D q = im.createGraphics(); q.setComposite(AlphaComposite.Clear); q.fillRect(0, 0, im.getWidth(), im.getHeight()); q.dispose(); al = 1; }
    private Color col(int c) { return new Color(c >> 16 & 255, c >> 8 & 255, c & 255, (int) Math.round(255 * Math.max(0, Math.min(1, al)))); }
    public void guardar() { pila.push(new Object[] { g, al }); g = (Graphics2D) g.create(); }
    public void restaurar() { g.dispose(); Object[] o = pila.pop(); g = (Graphics2D) o[0]; al = (double) o[1]; }
    public void alfa(double a) { al = a; }
    public void sombra(double b, double dy, double a) { sb = b; sa = a; } public void sinSombra() { sb = sa = 0; }
    public void empezar() { p = new Path2D.Double(); }
    public void mover(double x, double y) { p.moveTo(x, y); }
    public void linea(double x, double y) { if (p.getCurrentPoint() == null) p.moveTo(x, y); else p.lineTo(x, y); }
    public void curva(double a, double b, double x, double y) { if (p.getCurrentPoint() == null) p.moveTo(a, b); p.quadTo(a, b, x, y); }
    public void arco(double x, double y, double r, double a0, double a1) { double e = Math.toDegrees(a1 - a0); if (Math.abs(e) >= 359.99) p.append(new Ellipse2D.Double(x - r, y - r, 2 * r, 2 * r), false); else p.append(new Arc2D.Double(x - r, y - r, 2 * r, 2 * r, -Math.toDegrees(a0), -e, Arc2D.OPEN), p.getCurrentPoint() != null); }
    public void cerrar() { p.closePath(); }
    public void rect(double x, double y, double w, double h) { p.append(new Rectangle2D.Double(x, y, w, h), false); }
    public void llenar(int c, boolean par) {
        p.setWindingRule(par ? Path2D.WIND_EVEN_ODD : Path2D.WIND_NON_ZERO);
        if (sa > 0) for (int i = 1; i <= 5; i++) { g.setColor(new Color(0, 0, 0, (int) (255 * sa * .2))); g.setStroke(new BasicStroke((float) (sb * i * .4), BasicStroke.CAP_ROUND, BasicStroke.JOIN_ROUND)); g.draw(p); }
        g.setColor(col(c)); g.fill(p);
    }
    public void trazo(int c, double w) { g.setColor(col(c)); g.setStroke(new BasicStroke((float) w, BasicStroke.CAP_ROUND, BasicStroke.JOIN_ROUND)); g.draw(p); }
    public void recortar(boolean par) { p.setWindingRule(par ? Path2D.WIND_EVEN_ODD : Path2D.WIND_NON_ZERO); g.clip(p); }
    public void recortarRect(double x, double y, double w, double h) { g.clip(new Rectangle2D.Double(x, y, w, h)); }
    public void rellenoRect(double x, double y, double w, double h, int c) { g.setColor(col(c)); g.fill(new Rectangle2D.Double(x, y, w, h)); }
    public void texto(String s, double x, double y, double z, int c, char a) { g.setFont(f.deriveFont((float) z)); g.setColor(col(c)); g.drawString(s, (float) (a == 'c' ? x - ancho(s, z) / 2 : x), (float) y); }
    public double ancho(String s, double z) { return f.deriveFont((float) z).getStringBounds(s, new java.awt.font.FontRenderContext(null, true, true)).getWidth(); }
}
