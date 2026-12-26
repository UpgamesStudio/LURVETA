package com.lurveta.nexa;

import java.security.KeyPair;
import java.util.*;

/** 0.7, lámina 15-4: las mismas rutinas en varios celulares. */
public class PasePrueba {
    static int bien, mal;
    static void ok(String q, boolean b, Object v) { if (b) bien++; else { mal++; System.out.println("  ✗ " + q + "\n      " + v); } }
    static void da(String que, String... fs) { for (String f : fs) { String r = Pase.entender(f); ok("«" + f + "» → " + que, r != null && r.contains("\"que\":\"" + que + "\""), r); } }
    static void no(String... fs) { for (String f : fs) { String r = Pase.entender(f); ok("«" + f + "» no es de esto", r == null, r); } }
    static Pase.R r(String id, String cuando, long t, boolean borrada) { Pase.R r = new Pase.R(); r.id = id; r.cuando = cuando; r.t = t; r.borrada = borrada; r.dicho = id + t; return r; }
    static String ver(List<Pase.R> l) { StringBuilder b = new StringBuilder(); for (Pase.R r : l) if (!r.borrada) b.append(r.dicho).append(' '); return b.toString().trim(); }
    static boolean falla(java.util.concurrent.Callable<?> c) { try { c.call(); return false; } catch (Exception e) { return true; } }

    public static void main(String[] a) throws Exception {
        da("pasar", "pasa mis rutinas a mi otro celular", "nexa, pásame las rutinas al otro teléfono", "quiero tener mis rutinas en mi celular del trabajo", "copia mis rutinas en el celular nuevo", "manda las rutinas a mi otro cel", "sincroniza mis rutinas", "quiero que mis rutinas estén también en el otro celular", "lleva mis rutinas al celular nuevo por favor", "comparte mis rutinas con mi otro teléfono", "pon mis rutinas también en mi otro celular", "pasa todas mis rutinas al segundo celular", "pasa al celular nuevo mis rutinas");
        da("traer", "trae mis rutinas", "trae mis rutinas a este celular", "tráeme las rutinas del otro celular", "nexa baja aquí mis rutinas", "recupera mis rutinas", "copia aquí las rutinas de mi otro celular", "pon aquí las rutinas que tengo en mi otro teléfono", "carga aquí mis rutinas");
        da("aqui", "que las rutinas suenen aquí", "que suenen aquí", "haz las rutinas en este celular", "que mis rutinas suenen mejor en este celular", "prende las rutinas aquí".replace("prende las rutinas", "que las rutinas funcionen"), "hazlas aquí"); da("alla", "que las rutinas suenen en el otro celular", "que suenen en mi celular del trabajo", "que mis rutinas funcionen en el otro teléfono");
        da("ver", "en qué celulares están mis rutinas", "qué celulares tienen mis rutinas", "muéstrame los celulares con mis rutinas"); da("soltar", "deja de pasar mis rutinas", "ya no compartas mis rutinas con el otro celular", "borra mis rutinas de Lurveta", "quita mis rutinas del otro celular", "deja de sincronizar mis rutinas");
        da("nombre", "este celular es el del trabajo", "llama a este celular el de la casa", "este celular se llama OPPO negro", "ponle a este celular celular de mamá"); ok("el nombre", Pase.entender("este celular es el del trabajo").contains("Celular del trabajo"), Pase.entender("este celular es el del trabajo"));
        no("mis rutinas", "borra la rutina de los audífonos", "pasa la canción", "trae el celular", "este celular es muy lento", "este celular es nuevo", "suena música aquí", "cuando llegue a la casa prende el wifi", "haz la rutina de la noche", "pasa el mensaje a mamá", "comparte mi ubicación", "copia el texto", "qué rutinas tengo", "llama a mi otro celular", "busca mi celular", "manda un mensaje a mi mamá", "crea una rutina", "sincroniza el calendario", "deja de seguir", "quita las rutinas");
        ok("cifras", Pase.cifras("481 293").equals("481293") && Pase.cifras("cuatro ocho uno dos nueve tres").equals("481293") && Pase.cifras("es el cuarenta y ocho doce noventa y tres").equals("481293") && Pase.cifras("dice cuatro ocho uno, dos nueve tres").equals("481293") && Pase.cifras("veintiuno treinta cero cero").equals("213000") && Pase.cifras("cero cero siete, uno dos tres").equals("007123"), Pase.cifras("es el cuarenta y ocho doce noventa y tres"));
        ok("lo que no son seis cifras", Pase.cifras("cuatro ocho uno").isEmpty() && Pase.cifras("no sé").isEmpty() && Pase.cifras("llama al 300 123 45 67").isEmpty() && Pase.cifras("4812934").isEmpty(), Pase.cifras("cuatro ocho uno"));

        // Los dos acuerdan lo mismo; con alguien en medio, los números no coinciden
        for (int i = 0; i < 20; i++) {
            KeyPair A = Pase.par(), B = Pase.par(), X = Pase.par(); byte[] pa = Pase.publica(A), pb = Pase.publica(B), px = Pase.publica(X), na = Pase.azar(16), nb = Pase.azar(16), nx = Pase.azar(16);
            byte[] sa = Pase.secreto(A.getPrivate(), pb, pa, na, pb, nb), sb = Pase.secreto(B.getPrivate(), pa, pa, na, pb, nb); String n = Pase.numero(pa, na, pb, nb);
            ok("el mismo secreto", Arrays.equals(sa, sb) && sa.length == 32 && n.matches("\\d{6}"), n); byte[] llave = Pase.azar(32), env = Pase.cerrar(sa, llave, "pase|daniel"); ok("la llave llega", Arrays.equals(llave, Pase.abrir(sb, env, "pase|daniel")), "");
            ok("en medio: el número cambia", !Pase.numero(pa, na, px, nx).equals(Pase.numero(px, nx, pb, nb)), ""); ok("en medio: no abre", falla(() -> Pase.abrir(Pase.secreto(X.getPrivate(), pa, pa, na, px, nx), env, "pase|daniel")), ""); ok("de otra cuenta no abre", falla(() -> Pase.abrir(sb, env, "pase|otro")), "");
            byte[] otra = pa.clone(); otra[40] ^= 1; ok("un punto fuera de la curva no pasa", falla(() -> Pase.deOtro(otra)), ""); ok("el compromiso", Pase.iguales(Pase.compromiso(pa, na), Pase.compromiso(pa.clone(), na.clone())) && !Pase.iguales(Pase.compromiso(pa, na), Pase.compromiso(px, na)), "");
            byte[] roto = env.clone(); roto[20] ^= 1; ok("un bloque cambiado no abre", falla(() -> Pase.abrir(sb, roto, "pase|daniel")), "");
        }
        // Juntar
        ok("vale el último cambio", ver(Pase.junta(Arrays.asList(r("a", "llega:casa", 5, false), r("b", "despertar", 9, false)), Arrays.asList(r("a", "llega:casa", 8, false), r("b", "despertar", 3, false)))).equals("a8 b9"), "");
        ok("lo borrado no vuelve", ver(Pase.junta(Arrays.asList(r("a", "llega:casa", 9, true)), Arrays.asList(r("a", "llega:casa", 8, false)))).isEmpty() && ver(Pase.junta(Arrays.asList(r("a", "llega:casa", 9, true)), Arrays.asList(r("a", "llega:casa", 12, false)))).equals("a12"), "");
        List<Pase.R> j = Pase.junta(Arrays.asList(r("a", "llega:casa", 5, false)), Arrays.asList(r("z", "llega:casa", 7, false))); ok("no quedan dos para lo mismo", ver(j).equals("z7") && j.size() == 2, ver(j)); ok("juntar otra vez no cambia nada", ver(Pase.junta(j, j)).equals("z7"), "");
        // Lo privado no pasa
        ok("pasa lo normal", Pase.pasa("hora:18:00:dia", "[{\"tipo\":\"whatsapp\",\"contacto\":\"Nati\",\"texto\":\"ya voy para allá\"}]", "escríbele a Nati ya voy para allá") && Pase.pasa("llega:casa", "[{\"tipo\":\"ajuste\",\"cual\":\"wifi\"}]", "prende el wifi"), "");
        ok("un teléfono se queda", !Pase.pasa("despertar", "[{\"tipo\":\"llamar\",\"contacto\":\"300 123 4567\"}]", "llama al 300 123 4567") && !Pase.pasa("despertar", "[{\"tipo\":\"llamar\",\"numero\":\"123\"}]", "llama"), "");
        Pase.R q = r("n", "llega:casa", 1, false); q.pasos = "[{\"tipo\":\"whatsapp\",\"contacto\":\"Nati\",\"texto\":\"ya llegué\"}]"; ok("sitio y gente", Pase.sitio(q).equals("casa") && Pase.gente(q).toString().equals("[Nati]"), Pase.gente(q));
        System.out.println(bien + " bien · " + mal + " mal"); if (mal > 0) System.exit(1);
    }
}
