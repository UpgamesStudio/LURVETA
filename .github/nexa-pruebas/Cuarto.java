import android.content.Context;
import android.media.AudioAttributes;
import android.media.AudioFormat;
import android.media.AudioManager;
import android.media.AudioTrack;
import android.os.Looper;
import java.io.File;
import java.lang.reflect.Method;
import java.nio.file.Files;
import java.util.Random;

/**
 * El «cuarto» del celular de prueba: lo que se ponga en una carpeta (audio crudo de 16 bits a 16 kHz) es lo que oye cualquier app que
 * abra el micrófono para reconocer voz. Usa la puerta que Android trae para sus propias pruebas (una AudioPolicy que inyecta); solo root
 * puede abrirla. Entre una cosa y otra hay un ruido de fondo bajito, como en cualquier casa. La app no sabe nada de esto.
 * Se corre con app_process, dentro del Android de prueba: Cuarto <carpeta>
 */
public class Cuarto {
    static final int HZ = 16000, N = HZ / 50;

    static Object llama(Object o, String m, Class<?>[] t, Object... a) throws Exception {
        Method x = (o instanceof Class ? (Class<?>) o : o.getClass()).getDeclaredMethod(m, t); x.setAccessible(true); return x.invoke(o instanceof Class ? null : o, a);
    }

    public static void main(String[] args) throws Exception {
        Looper.prepareMainLooper();
        Class<?> at = Class.forName("android.app.ActivityThread");
        Context c = (Context) llama(llama(at, "systemMain", new Class<?>[0]), "getSystemContext", new Class<?>[0]);
        AudioAttributes.Builder ab = new AudioAttributes.Builder(); llama(ab, "setCapturePreset", new Class<?>[] { int.class }, 6);   // VOICE_RECOGNITION
        String P = "android.media.audiopolicy.";
        Object rb = Class.forName(P + "AudioMixingRule$Builder").getConstructor().newInstance();
        try { llama(rb, "setTargetMixRole", new Class<?>[] { int.class }, 1); } catch (NoSuchMethodException e) { System.out.println("sin setTargetMixRole"); }
        llama(rb, "addRule", new Class<?>[] { AudioAttributes.class, int.class }, ab.build(), 2);
        Object regla = llama(rb, "build", new Class<?>[0]);
        Object mb = Class.forName(P + "AudioMix$Builder").getConstructor(regla.getClass()).newInstance(regla);
        AudioFormat f = new AudioFormat.Builder().setSampleRate(HZ).setEncoding(AudioFormat.ENCODING_PCM_16BIT).setChannelMask(AudioFormat.CHANNEL_OUT_MONO).build();
        llama(mb, "setFormat", new Class<?>[] { AudioFormat.class }, f); llama(mb, "setRouteFlags", new Class<?>[] { int.class }, 2);
        Object mezcla = llama(mb, "build", new Class<?>[0]);
        Object pb = Class.forName(P + "AudioPolicy$Builder").getConstructor(Context.class).newInstance(c);
        llama(pb, "addMix", new Class<?>[] { mezcla.getClass() }, mezcla); llama(pb, "setLooper", new Class<?>[] { Looper.class }, Looper.getMainLooper());
        Object politica = llama(pb, "build", new Class<?>[0]);
        AudioManager am = (AudioManager) c.getSystemService(Context.AUDIO_SERVICE);
        System.out.println("registrada: " + AudioManager.class.getMethod("registerAudioPolicy", politica.getClass()).invoke(am, politica));
        final AudioTrack t = (AudioTrack) llama(politica, "createAudioTrackSource", new Class<?>[] { mezcla.getClass() }, mezcla);
        System.out.println("pista: " + (t == null ? "no" : "" + t.getState())); t.play();
        final File d = new File(args[0]);
        new Thread(() -> {
            Random r = new Random(1); byte[] s = null; int k = 0; short[] b = new short[N];
            while (true) {
                try {
                    if (s == null) { File a = new File(d, "suena.pcm"); if (a.exists()) { s = Files.readAllBytes(a.toPath()); k = 0; a.delete(); } }
                    for (int i = 0; i < N; i++) {
                        double v = r.nextGaussian() * 18;
                        if (s != null && k + 1 < s.length) { v += (short) ((s[k] & 255) | (s[k + 1] << 8)); k += 2; }
                        b[i] = (short) Math.max(-32767, Math.min(32767, v));
                    }
                    if (s != null && k + 1 >= s.length) { s = null; new File(d, "listo").createNewFile(); }
                    int n = t.write(b, 0, N); if (n < 0) { System.out.println("escribir: " + n); Thread.sleep(200); }
                } catch (Exception e) { System.out.println(e); }
            }
        }).start();
        Looper.loop();
    }
}
