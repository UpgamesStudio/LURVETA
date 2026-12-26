package com.lurveta.os;

import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.content.pm.ResolveInfo;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.drawable.AdaptiveIconDrawable;
import android.graphics.drawable.BitmapDrawable;
import android.graphics.drawable.Drawable;
import android.os.Build;
import android.provider.MediaStore;

import java.text.Collator;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import java.util.Locale;
import java.util.regex.Pattern;

/** Las apps de este celular, con el dibujo de Órbita que les toca. La lista no sale del celular. */
final class Apps {
    private Apps() {}
    private static final String[][] DIBUJOS = { { "camara", "camera|\\.cam$" }, { "foto", "photos|gallery|galeria" }, { "tel", "dialer|\\.phone$|contacts|incallui" }, { "reloj", "clock|reloj|alarm" }, { "menu", "calculator|calculadora" }, { "mapa", "\\.maps|waze|navigation" }, { "ajustes", "^com\\.android\\.settings|\\.settings$" }, { "nota", "music|spotify|deezer|soundcloud|radio" }, { "play", "youtube|video|netflix|musically|ugc\\.trill|vlc|player" }, { "subir", "^com\\.lurveta\\.(?!nexa|os)|upgames" }, { "msj", "whatsapp|messag|mms|telegram|securesms|orca|signal" }, { "lupa", "chrome|browser|firefox|opera|brave" } };
    static String dibujo(String paquete) { for (String[] d : DIBUJOS) if (Pattern.compile(d[1]).matcher(paquete).find()) return d[0]; return null; }

    /** Se llama fuera del hilo principal. */
    static List<Inicio.App> leer(Context c, List<Inicio.App> propias, java.util.function.Predicate<String> vetada) {
        PackageManager m = c.getPackageManager(); List<Inicio.App> l = new ArrayList<>(propias);
        for (ResolveInfo r : m.queryIntentActivities(new Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER), 0)) {
            String p = r.activityInfo.packageName; if (p.equals("com.lurveta.os")) continue; Inicio.App a = new Inicio.App(p + "/" + r.activityInfo.name, r.loadLabel(m).toString().trim(), dibujo(p)); if (a.nombre.isEmpty()) continue; a.vetada = vetada.test(p) || vetada.test(a.nombre); if (!a.vetada && a.icono == null) a.imagen = silueta(c, r, m); l.add(a);
        }
        l.add(new Inicio.App("ajustes-os", "Lurveta OS", "casa")); Collator k = Collator.getInstance(new Locale("es")); l.sort((a, b) -> k.compare(a.nombre, b.nombre)); return l;
    }
    /** El icono de un solo color que algunas apps traen (Android 13 en adelante). Sin él, va la inicial: así nada desentona. */
    private static Object silueta(Context c, ResolveInfo r, PackageManager m) {
        if (Build.VERSION.SDK_INT < 33) return null; try { Drawable d = r.loadIcon(m); if (!(d instanceof AdaptiveIconDrawable)) return null; Drawable s = ((AdaptiveIconDrawable) d).getMonochrome(); if (s == null) return null; Bitmap b = Bitmap.createBitmap(96, 96, Bitmap.Config.ARGB_8888); s = s.mutate(); s.setTint(Inicio.CREMA); s.setBounds(-24, -24, 120, 120); s.draw(new Canvas(b)); return new BitmapDrawable(c.getResources(), b); } catch (RuntimeException e) { return null; }
    }

    static android.content.SharedPreferences prefs(Context c) { return c.getSharedPreferences("inicio", Context.MODE_PRIVATE); }

    // ── El dial: las que la persona pone; la primera vez, las que casi todos usan ──
    static List<Inicio.App> dial(Context c, List<Inicio.App> todas) {
        String g = prefs(c).getString("dial", null); List<Inicio.App> d = new ArrayList<>(); if (g != null) { for (String id : g.split("\n")) for (Inicio.App a : todas) if (a.id.equals(id)) d.add(a); if (!d.isEmpty()) return d; }
        PackageManager m = c.getPackageManager(); ResolveInfo cam = m.resolveActivity(new Intent(MediaStore.INTENT_ACTION_STILL_IMAGE_CAMERA), 0); String camara = cam == null ? "" : cam.activityInfo.packageName;
        for (String p : new String[] { camara.isEmpty() || camara.equals("android") ? "camera" : camara, "com.zhiliaoapp.musically", "com.whatsapp", "com.google.android.youtube", "photos", "com.spotify.music", "^com\\.lurveta", "chrome", "messag", "\\.maps", "settings" }) { if (d.size() >= 7) break; for (Inicio.App a : todas) if (!a.vetada && !d.contains(a) && a.id.contains("/") && Pattern.compile(p).matcher(a.id.substring(0, a.id.indexOf('/'))).find()) { d.add(a); break; } } return d;
    }
    static void guardar(Context c, List<Inicio.App> d) { StringBuilder s = new StringBuilder(); for (Inicio.App a : d) s.append(a.id).append('\n'); prefs(c).edit().putString("dial", s.toString().trim()).apply(); }
    static Intent abrir(String id) { String[] p = id.split("/", 2); return new Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER).setClassName(p[0], p[1]).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_RESET_TASK_IF_NEEDED); }
}
