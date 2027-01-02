package com.lurveta.os;

import android.content.Context;
import android.graphics.Canvas;
import android.graphics.Paint;
import android.graphics.Path;
import android.graphics.RectF;
import android.graphics.Typeface;

import java.util.ArrayList;

/** El Canvas de Android como lápiz del inicio. */
final class LapizInicio implements Inicio.Pluma {
    private Canvas k; private final Path p = new Path(); private final RectF ov = new RectF(); private float alfa = 1, sb, sdy; private int sa; private final ArrayList<Float> alfas = new ArrayList<>();
    private final Paint pt = new Paint(Paint.ANTI_ALIAS_FLAG), tp = new Paint(Paint.ANTI_ALIAS_FLAG | Paint.SUBPIXEL_TEXT_FLAG);
    LapizInicio(Context c) { this.c = c; pt.setStrokeCap(Paint.Cap.ROUND); pt.setStrokeJoin(Paint.Join.ROUND); tp.setTypeface(f5 = letra(c, "outfit-500.ttf")); }
    private Typeface f5, f4; private float ap; private final Context c;
    static Typeface letra(Context c, String n) { try { return Typeface.createFromAsset(c.getAssets(), n); } catch (RuntimeException e) { return Typeface.DEFAULT; } }
    @Override public void peso(int p) { if (p < 500 && f4 == null) f4 = letra(c, "outfit-400.ttf"); tp.setTypeface(p < 500 ? f4 : f5); }
    @Override public void apretado(double px) { ap = (float) px; }
    @Override public void imagen(Object o, double x, double y, double z, int col) { android.graphics.drawable.Drawable d = (android.graphics.drawable.Drawable) o; k.save(); k.translate((float) x, (float) y); k.scale((float) z / 96, (float) z / 96); d.setBounds(0, 0, 96, 96); d.setAlpha(Math.round(255 * Math.max(0, Math.min(1, alfa)))); d.draw(k); k.restore(); }
    void en(Canvas c) { k = c; alfa = 1; alfas.clear(); }
    private int conAlfa(int col) { int a = Math.round(((col >>> 24) & 255) * Math.max(0, Math.min(1, alfa))); return (col & 0x00FFFFFF) | (a << 24); }
    @Override public void guardar() { k.save(); alfas.add(alfa); }
    @Override public void restaurar() { k.restore(); if (!alfas.isEmpty()) alfa = alfas.remove(alfas.size() - 1); }
    @Override public void alfa(double a) { alfa = (float) a; }
    @Override public void sombra(double b, double dy, double a) { sb = (float) b; sdy = (float) dy; sa = (int) Math.round(255 * a); }
    @Override public void sinSombra() { sb = 0; sa = 0; }
    @Override public void empezar() { p.reset(); }
    @Override public void mover(double x, double y) { p.moveTo((float) x, (float) y); }
    @Override public void linea(double x, double y) { if (p.isEmpty()) p.moveTo((float) x, (float) y); else p.lineTo((float) x, (float) y); }
    @Override public void curva(double a, double b, double x, double y) { if (p.isEmpty()) p.moveTo((float) a, (float) b); p.quadTo((float) a, (float) b, (float) x, (float) y); }
    @Override public void arco(double x, double y, double r, double a0, double a1) { ov.set((float) (x - r), (float) (y - r), (float) (x + r), (float) (y + r)); float e = (float) Math.toDegrees(a1 - a0); if (Math.abs(e) >= 359.99f) p.addOval(ov, Path.Direction.CW); else p.arcTo(ov, (float) Math.toDegrees(a0), e, p.isEmpty()); }
    @Override public void cerrar() { p.close(); }
    @Override public void rect(double x, double y, double w, double h) { p.addRect((float) x, (float) y, (float) (x + w), (float) (y + h), Path.Direction.CW); }
    @Override public void llenar(int col, boolean par) { p.setFillType(par ? Path.FillType.EVEN_ODD : Path.FillType.WINDING); pt.setStyle(Paint.Style.FILL); pt.setColor(conAlfa(col)); if (sa > 0) pt.setShadowLayer(sb, 0, sdy, sa << 24); else pt.clearShadowLayer(); k.drawPath(p, pt); pt.clearShadowLayer(); }
    @Override public void trazo(int col, double w) { pt.setStyle(Paint.Style.STROKE); pt.setStrokeWidth((float) w); pt.setColor(conAlfa(col)); pt.clearShadowLayer(); k.drawPath(p, pt); }
    @Override public void recortar(boolean par) { p.setFillType(par ? Path.FillType.EVEN_ODD : Path.FillType.WINDING); k.clipPath(p); }
    @Override public void recortarRect(double x, double y, double w, double h) { k.clipRect((float) x, (float) y, (float) (x + w), (float) (y + h)); }
    @Override public void rellenoRect(double x, double y, double w, double h, int col) { pt.setStyle(Paint.Style.FILL); pt.setColor(conAlfa(col)); pt.clearShadowLayer(); k.drawRect((float) x, (float) y, (float) (x + w), (float) (y + h), pt); }
    @Override public void texto(String t, double x, double y, double z, int col, char al) { tp.setTextSize((float) z); tp.setLetterSpacing(ap / (float) z); tp.setColor(conAlfa(col)); tp.setTextAlign(al == 'c' ? Paint.Align.CENTER : Paint.Align.LEFT); k.drawText(t, (float) x, (float) y, tp); }
    @Override public double ancho(String t, double z) { tp.setTextSize((float) z); tp.setLetterSpacing(ap / (float) z); return tp.measureText(t); }
}
