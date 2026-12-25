package com.lurveta.nexa;

import android.content.Context;
import android.media.AudioAttributes;
import android.media.AudioManager;
import android.media.AudioPlaybackConfiguration;
import android.media.ToneGenerator;
import android.os.Build;
import android.speech.tts.TextToSpeech;

/**
 * Los sonidos de Nexa y los de las demás apps, sin confundirlos.
 *
 * En la 0.5 Nexa preguntaba «¿suena música?» con AudioManager.isMusicActive(), que también dice «sí» por la voz y los
 * tonos de la propia Nexa: en un teléfono real casi siempre cerraba la conversación en vez de quedarse oyendo. Aquí
 * la voz de Nexa sale como asistente y sus tonos por el canal de accesibilidad, y «suena algo» mira solo lo que
 * reproducen las apps como música, video o juego.
 */
final class Sonido {
    private Sonido() {}

    /** Solo para las pruebas (lo pone PruebaOrden): fuerza la respuesta de suenaOtraApp. null = mirar de verdad. */
    static volatile Boolean dePrueba;

    /** La voz de Nexa sale como asistente: sigue el volumen de multimedia, pero no cuenta como música de otra app. */
    /** 0.6.9: la mejor voz en español instalada en el teléfono (VozElegida), sin preguntar. Devuelve su nombre, o null si deja la del motor. */
    static String elegirVoz(TextToSpeech voz) {
        try {
            java.util.Set<android.speech.tts.Voice> todas = voz.getVoices();
            if (todas == null) return null;
            java.util.List<VozElegida.Una> l = new java.util.ArrayList<>();
            java.util.Map<String, android.speech.tts.Voice> por = new java.util.HashMap<>();
            for (android.speech.tts.Voice v : todas) {
                java.util.Locale loc = v.getLocale();
                boolean falta = v.getFeatures() != null && v.getFeatures().contains(android.speech.tts.TextToSpeech.Engine.KEY_FEATURE_NOT_INSTALLED);
                l.add(new VozElegida.Una(v.getName(), loc == null ? "" : loc.getLanguage(), loc == null ? "" : loc.getCountry(), v.getQuality(), v.isNetworkConnectionRequired(), falta));
                por.put(v.getName(), v);
            }
            String n = VozElegida.mejor(l, java.util.Locale.getDefault().getCountry());
            if (n == null) return null;
            android.speech.tts.Voice v = por.get(n);
            if (v != null && voz.setVoice(v) == TextToSpeech.SUCCESS) { Registro.i("VozNexa", "voz: elegida " + n + " (calidad " + v.getQuality() + ", en el teléfono)"); return n; }
        } catch (Exception e) { /* se queda la del motor */ }
        return null;
    }

    static void comoAsistente(TextToSpeech voz) {
        if (voz == null || Build.VERSION.SDK_INT < 26) return;
        try {
            voz.setAudioAttributes(new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ASSISTANT).setContentType(AudioAttributes.CONTENT_TYPE_SPEECH).build());
        } catch (Exception ignorada) { /* un motor de voz que no acepta atributos: habla igual */ }
    }

    /** El generador de los tonos de escucha, fuera del canal de música (ahí contarían como «suena algo»). */
    static ToneGenerator tonos() {
        if (Build.VERSION.SDK_INT >= 26) {
            try { return new ToneGenerator(AudioManager.STREAM_ACCESSIBILITY, 45); } catch (Exception ignorada) { /* sin ese canal: el de avisos */ }
        }
        try { return new ToneGenerator(AudioManager.STREAM_NOTIFICATION, 45); } catch (Exception e) { return null; }
    }

    /**
     * Cuántas reproducciones ajenas hay en marcha ahora (música, video, juego o una nota de voz, también por el auricular).
     * Sirve para comprobar que algo empezó a sonar de verdad tras tocar «reproducir»: se compara antes y después.
     * -1 si este Android no lo deja saber.
     */
    static int ajenas(Context c) {
        try {
            AudioManager am = (AudioManager) c.getSystemService(Context.AUDIO_SERVICE);
            if (am == null || Build.VERSION.SDK_INT < 26) return -1;
            int n = 0;
            for (AudioPlaybackConfiguration x : am.getActivePlaybackConfigurations()) {
                AudioAttributes a = x.getAudioAttributes();
                int u = a == null ? AudioAttributes.USAGE_UNKNOWN : a.getUsage();
                if (u == AudioAttributes.USAGE_MEDIA || u == AudioAttributes.USAGE_GAME || u == AudioAttributes.USAGE_UNKNOWN || u == AudioAttributes.USAGE_VOICE_COMMUNICATION) n++;
            }
            return n;
        } catch (Exception e) {
            return -1;
        }
    }

    /** ¿Otra app está reproduciendo música, un video o un juego ahora mismo? La voz y los tonos de Nexa no cuentan. */
    static boolean suenaOtraApp(Context c) {
        Boolean p = dePrueba;
        if (p != null) return p;
        try {
            AudioManager am = (AudioManager) c.getSystemService(Context.AUDIO_SERVICE);
            if (am == null) return false;
            if (Build.VERSION.SDK_INT < 26) return am.isMusicActive();
            for (AudioPlaybackConfiguration x : am.getActivePlaybackConfigurations()) {
                AudioAttributes a = x.getAudioAttributes();
                int u = a == null ? AudioAttributes.USAGE_UNKNOWN : a.getUsage();
                if (u == AudioAttributes.USAGE_MEDIA || u == AudioAttributes.USAGE_GAME || u == AudioAttributes.USAGE_UNKNOWN) return true;
            }
            return false;
        } catch (Exception e) {
            return false;
        }
    }
}
