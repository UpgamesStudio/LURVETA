package com.lurveta.nexa;

import android.content.Context;
import android.graphics.Canvas;
import android.graphics.Paint;
import android.graphics.RectF;
import android.os.SystemClock;
import android.provider.Settings;
import android.view.View;

/**
 * La burbuja de Nexa sobre otras apps: es el aro de Órbita, y su forma dice qué pasa sin abrir la app.
 * Lista: el aro con su punto. Te oye: el aro con rayos alrededor. Trabaja: un arco que da vueltas.
 * Hecho: el aro cerrado con el centro ámbar. Falló: el aro abierto abajo, con el punto caído.
 */
final class AroBurbuja extends View {
    static final int LISTA = 0, OYE = 1, TRABAJA = 2, HECHO = 3, FALLO = 4;
    static final String[] NOMBRES = { "lista", "te oye", "trabaja", "hecho", "falló" };
    private static final int FONDO = 0xFF09090B, CREMA = 0xFFF4F1EC, AMBAR = 0xFFF2A65A, CARRIL = 0xFF232227, BORDE = 0xFF2E2D33;

    private final Paint p = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final RectF o = new RectF();
    private final boolean quieto;       // el teléfono tiene las animaciones apagadas: nada gira ni late
    private int estado = LISTA;
    private long desde = SystemClock.uptimeMillis();

    AroBurbuja(Context c) {
        super(c);
        float escala = 1f;
        try { escala = Settings.Global.getFloat(c.getContentResolver(), Settings.Global.ANIMATOR_DURATION_SCALE, 1f); } catch (Exception ignorada) { /* sin ese ajuste */ }
        quieto = escala == 0f;
        setContentDescription("Hablar con Nexa");
    }

    private boolean suelto;             // sin el círculo de fondo: el aro como ícono de una tarjeta
    private int tinta = CREMA, punto = AMBAR;

    /** El aro solo, con otros colores: para la cabeza de una tarjeta. */
    void suelto(int tinta, int punto) { suelto = true; this.tinta = tinta; this.punto = punto; invalidate(); }

    private boolean sorda;              // no oye «nexa»: el aro en gris y tachado en ámbar (pantalla 1-2)
    private static final int GRIS = 0xFF6B6660;

    void sorda(boolean si) {
        if (sorda == si) return;
        sorda = si;
        setContentDescription(si ? "Nexa no te está oyendo. Toca para hablar" : estado == LISTA ? "Hablar con Nexa" : "Nexa: " + NOMBRES[estado] + ". Toca para hablar");
        invalidate();
    }

    int estado() { return estado; }

    void estado(int e) {
        if (e == estado) return;
        estado = e;
        desde = SystemClock.uptimeMillis();
        setContentDescription(e == LISTA ? (sorda ? "Nexa no te está oyendo. Toca para hablar" : "Hablar con Nexa") : "Nexa: " + NOMBRES[e] + ". Toca para hablar");
        invalidate();
    }

    private void aro(Canvas c, float cx, float cy, float r, float ancho, int color, float desdeGrados, float barrido) {
        p.setStyle(Paint.Style.STROKE); p.setStrokeCap(Paint.Cap.ROUND); p.setStrokeWidth(ancho); p.setColor(color);
        o.set(cx - r, cy - r, cx + r, cy + r);
        c.drawArc(o, desdeGrados, barrido, false, p);
    }

    private void punto(Canvas c, float x, float y, float r, int color) {
        p.setStyle(Paint.Style.FILL); p.setColor(color);
        c.drawCircle(x, y, r, p);
    }

    @Override protected void onDraw(Canvas c) {
        final float w = Math.min(getWidth(), getHeight()), cx = getWidth() / 2f, cy = getHeight() / 2f, u = w / 56f;
        final long t = SystemClock.uptimeMillis() - desde;
        if (!suelto) {
            punto(c, cx, cy, w / 2f - u, FONDO);
            p.setStyle(Paint.Style.STROKE); p.setStrokeWidth(Math.max(1f, u)); p.setColor(BORDE);
            c.drawCircle(cx, cy, w / 2f - u, p);
        }
        final int CREMA = tinta, AMBAR = punto;      // en una tarjeta ámbar el aro va en negro y el punto en crema
        final float k = suelto ? 1.55f : 1f;         // suelto, el dibujo llena la vista
        switch (estado) {
            case OYE: {
                aro(c, cx, cy, 8.5f * u, 3.4f * u, CREMA, 0, 360);
                p.setStrokeWidth(1.5f * u); p.setColor(CREMA);
                for (int i = 0; i < 18; i++) {
                    double a = Math.toRadians(i * 20 + 10);
                    // cada rayo late a su ritmo, como una voz; quieto, todos iguales
                    float largo = quieto ? 3.2f * u : (2.2f + 2.6f * (float) (0.5 + 0.5 * Math.sin(t / 170.0 + i * 1.9))) * u;
                    float r0 = 13.2f * u, r1 = r0 + largo;
                    c.drawLine(cx + (float) Math.cos(a) * r0, cy + (float) Math.sin(a) * r0, cx + (float) Math.cos(a) * r1, cy + (float) Math.sin(a) * r1, p);
                }
                punto(c, cx + 8.5f * u, cy, 2.9f * u, AMBAR);
                break;
            }
            case TRABAJA: {
                float giro = quieto ? 150 : (t * 0.3f) % 360;
                aro(c, cx, cy, 11f * u, 4.2f * u, CARRIL, 0, 360);
                aro(c, cx, cy, 11f * u, 4.2f * u, CREMA, giro, 200);
                double a = Math.toRadians(giro);
                punto(c, cx + (float) Math.cos(a) * 11f * u, cy + (float) Math.sin(a) * 11f * u, 3.4f * u, AMBAR);
                break;
            }
            case HECHO:
                aro(c, cx, cy, 11.5f * u, 4.6f * u, CREMA, 0, 360);
                punto(c, cx, cy, 5.6f * u, AMBAR);
                break;
            case FALLO:
                aro(c, cx, cy - 2.5f * u * k, 10.5f * u * k, 4.6f * u * k, CREMA, 90 + 36, 360 - 72);
                punto(c, cx, cy + 13.5f * u * k, 3.3f * u * k, AMBAR);
                break;
            default: {
                // El logo: mismo trazo que O.logo en www/orbita/nucleo.js (aro de radio 29 y grosor 14 en una caja de 77,5)
                float s = w * 0.56f * k / 77.5f, ax = cx - 2.75f * s, ay = cy + 2.75f * s;
                if (sorda && !suelto) {
                    // sin oído: el aro en gris, sin su punto, y una raya ámbar que lo cruza (el «!» va aparte, fuera de la burbuja)
                    // como en el dibujo 1-2 (burbuja de 30): aro de 15 y trazo 5, abierto donde iría el punto; raya de 12,6 y trazo 3,4
                    float d = 0.9f * u;
                    aro(c, cx, cy, 15f * d, 5f * d, GRIS, -45 + 16, 360 - 32);
                    p.setStyle(Paint.Style.STROKE); p.setStrokeCap(Paint.Cap.ROUND); p.setStrokeWidth(3.4f * d); p.setColor(AMBAR);
                    float r = 12.6f * d;
                    c.drawLine(cx - r, cy - r, cx + r, cy + r, p);
                    break;
                }
                aro(c, ax, ay, 29f * s, 14f * s, CREMA, -12, 294);
                punto(c, cx + 28.25f * s, cy - 28.25f * s, 10.5f * s, AMBAR);
            }
        }
        if (!quieto && (estado == OYE || estado == TRABAJA) && isShown()) postInvalidateOnAnimation();
    }
}
