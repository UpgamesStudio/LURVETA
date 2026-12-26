import java.lang.reflect.Method;

/** Saca o mete la SIM del celular simulado, como root: CLASSPATH=… app_process / SinSim 0 (sin SIM) o 1 (con SIM). Dice qué orden aceptó Android. */
public class SinSim {
    public static void main(String[] a) {
        int si = Integer.parseInt(a[0]);
        try {
            Object b = Class.forName("android.os.ServiceManager").getMethod("getService", String.class).invoke(null, "phone");
            Object t = Class.forName("com.android.internal.telephony.ITelephony$Stub").getMethod("asInterface", android.os.IBinder.class).invoke(null, b);
            for (Method m : t.getClass().getMethods()) if (m.getName().startsWith("setSimPowerState")) {
                Class<?>[] p = m.getParameterTypes(); Object[] v = new Object[p.length]; int n = 0;
                for (int k = 0; k < p.length; k++) v[k] = p[k] == int.class ? (n++ == 0 ? 0 : si) : null;
                try { m.invoke(t, v); System.out.println("aceptó " + m); } catch (Throwable e) { System.out.println("no quiso " + m + ": " + (e.getCause() == null ? e : e.getCause())); }
            }
        } catch (Throwable e) { e.printStackTrace(); }
        System.exit(0);
    }
}
