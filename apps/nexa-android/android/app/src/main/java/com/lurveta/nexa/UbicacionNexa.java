package com.lurveta.nexa;

import android.Manifest;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.location.Address;
import android.location.Geocoder;
import android.location.Location;
import android.location.LocationManager;
import android.net.Uri;
import android.os.Build;
import android.os.Looper;
import android.util.Log;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;

/**
 * Ubicación (0.5): dónde está el teléfono, la dirección de ese punto, los lugares guardados y la ruta en el mapa.
 * La posición sale del teléfono y la dirección, del servicio de direcciones del propio Android: nada de esto pasa por el
 * servidor de Lurveta ni queda en el registro. Qué se entiende y qué se dice está en Lugares.java (Java puro).
 */
final class UbicacionNexa {
    private UbicacionNexa() { }
    private static final String TAG = "ManosNexa";
    private static final String MAPS = "com.google.android.apps.maps";
    private static final Object candado = new Object();

    /** Solo en pruebas (las fija PruebaOrden): el punto «lat,lng,precisión», la dirección «vía|barrio|ciudad» y no abrir el mapa. */
    static volatile String pruebaPunto, pruebaDireccion;
    static volatile boolean pruebaRuta;

    static boolean permitida(Context c) {
        return c.checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED || c.checkSelfPermission(Manifest.permission.ACCESS_COARSE_LOCATION) == PackageManager.PERMISSION_GRANTED;
    }

    static boolean encendida(Context c) {
        if (pruebaPunto != null) return true;
        try {
            LocationManager lm = (LocationManager) c.getSystemService(Context.LOCATION_SERVICE);
            return lm != null && (lm.isProviderEnabled(LocationManager.GPS_PROVIDER) || lm.isProviderEnabled(LocationManager.NETWORK_PROVIDER));
        } catch (Exception e) { return false; }
    }

    /** La mejor posición conocida con menos de `edadMs`, o null. */
    static Location reciente(Context c, long edadMs) {
        if (pruebaPunto != null) return dePrueba();
        try {
            LocationManager lm = (LocationManager) c.getSystemService(Context.LOCATION_SERVICE);
            if (lm == null) return null;
            Location mejor = null;
            for (String p : lm.getProviders(true)) {
                Location l = lm.getLastKnownLocation(p);
                if (l == null || System.currentTimeMillis() - l.getTime() > edadMs) continue;
                if (mejor == null || l.getAccuracy() < mejor.getAccuracy()) mejor = l;
            }
            return mejor;
        } catch (SecurityException | IllegalArgumentException e) { return null; }
    }

    private static Location dePrueba() {
        try {
            String[] p = pruebaPunto.split(",");
            Location l = new Location("prueba");
            l.setLatitude(Double.parseDouble(p[0].trim())); l.setLongitude(Double.parseDouble(p[1].trim()));
            l.setAccuracy(p.length > 2 ? Float.parseFloat(p[2].trim()) : 10f);
            l.setTime(System.currentTimeMillis() - (p.length > 3 ? Long.parseLong(p[3].trim()) * 1000L : 0));
            return l;
        } catch (Exception e) { return null; }
    }

    /**
     * Dónde está el teléfono ahora. Se llama desde el hilo de trabajo y espera hasta `esperaMs`. `siTarda` corre si no hay una
     * posición de hace un momento y toca pedirla (para avisar en voz: «un momento…»). Si no llega ninguna nueva, entrega la
     * última conocida, por vieja que sea: quien llama mira su hora. null si no hay ninguna.
     */
    static Location actual(Context c, long esperaMs, Runnable siTarda) {
        Location ya = reciente(c, 45000);
        if (ya != null) return ya;
        final Location[] nueva = { null };
        final CountDownLatch llego = new CountDownLatch(1);
        try {
            LocationManager lm = (LocationManager) c.getSystemService(Context.LOCATION_SERVICE);
            if (lm == null) return null;
            boolean pidio = false;
            for (String p : new String[] { LocationManager.GPS_PROVIDER, LocationManager.NETWORK_PROVIDER }) {
                if (!lm.isProviderEnabled(p)) continue;
                pidio = true;
                if (Build.VERSION.SDK_INT >= 30) lm.getCurrentLocation(p, null, c.getMainExecutor(), l -> { if (l != null) synchronized (nueva) { if (nueva[0] == null || l.getAccuracy() < nueva[0].getAccuracy()) nueva[0] = l; } if (l != null) llego.countDown(); });
                else lm.requestSingleUpdate(p, l -> { synchronized (nueva) { if (nueva[0] == null || l.getAccuracy() < nueva[0].getAccuracy()) nueva[0] = l; } llego.countDown(); }, Looper.getMainLooper());
            }
            if (pidio) {
                if (siTarda != null) siTarda.run();
                llego.await(esperaMs, TimeUnit.MILLISECONDS);
            }
        } catch (SecurityException | IllegalArgumentException e) { return null; }
        catch (InterruptedException e) { Thread.currentThread().interrupt(); }
        synchronized (nueva) { if (nueva[0] != null) return nueva[0]; }
        return reciente(c, Long.MAX_VALUE / 2);
    }

    /** { vía con número, barrio, ciudad, línea entera } de ese punto, o null si el teléfono no puede averiguarla (sin internet, sin servicio). */
    @SuppressWarnings("deprecation")
    static String[] direccion(Context c, double lat, double lng) {
        if (pruebaDireccion != null) {
            if (pruebaDireccion.isEmpty()) return null;
            String[] p = (pruebaDireccion + "|||").split("\\|", -1);
            return new String[] { p[0], p[1], p[2], "" };
        }
        try {
            if (!Geocoder.isPresent()) return null;
            List<Address> l = new Geocoder(c, new Locale("es", "CO")).getFromLocation(lat, lng, 1);
            if (l == null || l.isEmpty()) return null;
            Address a = l.get(0);
            String linea = a.getMaxAddressLineIndex() >= 0 && a.getAddressLine(0) != null ? a.getAddressLine(0) : "";
            String primera = linea.split(",")[0].trim();
            // La primera parte de la línea ya viene como se escribe aquí («Cra. 7 #12-40»); si no parece una vía, se arma con sus piezas
            String via = primera.matches("(?i)^(?:" + Lugares.VIA + "|ak|ac|cr|tr|circ|vía)\\b.*") ? primera
                : a.getThoroughfare() == null ? "" : a.getThoroughfare() + (a.getSubThoroughfare() == null ? "" : " #" + a.getSubThoroughfare());
            String barrio = a.getSubLocality() == null ? "" : a.getSubLocality();
            String ciudad = a.getLocality() != null ? a.getLocality() : a.getSubAdminArea() != null ? a.getSubAdminArea() : "";
            return new String[] { via, barrio, ciudad, linea };
        } catch (Exception e) {
            return null;
        }
    }

    /** El punto de una dirección dictada, si el teléfono puede averiguarlo; null si no (se guarda solo el texto). */
    @SuppressWarnings("deprecation")
    static double[] punto(Context c, String direccion) {
        if (pruebaDireccion != null) return null;
        try {
            if (!Geocoder.isPresent()) return null;
            List<Address> l = new Geocoder(c, new Locale("es", "CO")).getFromLocationName(direccion, 1);
            if (l == null || l.isEmpty() || !l.get(0).hasLatitude()) return null;
            return new double[] { l.get(0).getLatitude(), l.get(0).getLongitude() };
        } catch (Exception e) {
            return null;
        }
    }

    // ── Los lugares guardados (en el teléfono) ─────────────────────────────────
    static List<Lugares.L> leer(Context c) {
        List<Lugares.L> l = new ArrayList<>();
        try {
            JSONArray a = new JSONArray(Ajustes.lugares(c));
            for (int i = 0; i < a.length(); i++) {
                JSONObject o = a.getJSONObject(i);
                Lugares.L x = new Lugares.L();
                x.nombre = o.optString("nombre"); x.direccion = o.optString("direccion"); x.lat = o.optDouble("lat", 0); x.lng = o.optDouble("lng", 0); x.punto = o.optBoolean("punto");
                if (!x.nombre.isEmpty()) l.add(x);
            }
        } catch (Exception e) { Log.w(TAG, "ubicación: la lista de lugares no se pudo leer"); }
        return l;
    }

    private static void escribir(Context c, List<Lugares.L> l) {
        JSONArray a = new JSONArray();
        try {
            for (Lugares.L x : l) a.put(new JSONObject().put("nombre", x.nombre).put("direccion", x.direccion).put("lat", x.lat).put("lng", x.lng).put("punto", x.punto));
        } catch (Exception ignorada) { /* claves fijas */ }
        Ajustes.lugares(c, a.toString());
    }

    /** Guarda el lugar; si ya había uno con ese nombre, lo cambia. Devuelve true si lo cambió. */
    static boolean guardar(Context c, Lugares.L nuevo) {
        synchronized (candado) {
            List<Lugares.L> l = leer(c);
            Lugares.L ya = Lugares.buscar(l, nuevo.nombre);
            if (ya != null) l.remove(ya);
            l.add(nuevo);
            escribir(c, l);
            Log.i(TAG, "ubicación: lugar " + (ya != null ? "cambiado" : "guardado") + " (" + (nuevo.punto ? "con punto" : "solo la dirección") + "), van " + l.size());
            return ya != null;
        }
    }

    static Lugares.L quitar(Context c, String nombre) {
        synchronized (candado) {
            List<Lugares.L> l = leer(c);
            Lugares.L ya = Lugares.buscar(l, nombre);
            if (ya == null) return null;
            l.remove(ya);
            escribir(c, l);
            Log.i(TAG, "ubicación: lugar borrado, quedan " + l.size());
            return ya;
        }
    }

    // ── La ruta ─────────────────────────────────────────────────────────────────
    /** Abre la ruta guiada. Devuelve con qué: "maps", "otra" (otra app de mapas, sin guía de voz asegurada) o null si no hay ninguna. */
    static String abrirRuta(Context c, Lugares.L lugar, String texto, String modo) {
        String uri = Lugares.ruta(lugar, texto, modo);
        if (pruebaRuta) { Log.i(TAG, "ubicación: ruta de prueba " + uri); return "maps"; }
        try {
            Intent i = new Intent(Intent.ACTION_VIEW, Uri.parse(uri)).setPackage(MAPS).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            c.startActivity(i);
            return "maps";
        } catch (Exception sinMaps) { /* no está Google Maps: cualquier otra app de mapas */ }
        try {
            c.startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(Lugares.rutaSimple(lugar, texto))).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
            return "otra";
        } catch (Exception sinMapas) {
            return null;
        }
    }
}
