package com.lurveta.nexa;

import java.io.BufferedReader;
import java.io.InputStreamReader;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

// Cruce con el código real del servidor: lee lo que sale de pruebas/contrato-servidor.cjs (validarPlan de
// modulos/nexus/plan.js) y pasa cada plan por el validador de la app. Sin Android, sin red y sin modelo:
//   node pruebas/contrato-servidor.cjs ../../modulos/nexus/plan.js "$(java -cp /tmp/ordenes com.lurveta.nexa.ContratoPrueba acciones)" | java -cp /tmp/ordenes com.lurveta.nexa.ContratoPrueba
public class ContratoPrueba {
    public static void main(String[] a) throws Exception {
        if (a.length > 0 && a[0].equals("acciones")) { System.out.println(String.join(",", Plan.ACCIONES)); return; }
        BufferedReader in = new BufferedReader(new InputStreamReader(System.in, "UTF-8"));
        int bien = 0, mal = 0;
        String l;
        while ((l = in.readLine()) != null) {
            String[] c = l.split("\t", -1);
            if (c.length < 4) continue;
            String espera = c[0], frase = c[1], clase = c[2];
            List<Map<String, String>> pasos = new ArrayList<>();
            if (!c[3].isEmpty()) for (String p : c[3].split("\u001e")) {
                Map<String, String> m = new LinkedHashMap<>();
                for (String par : p.split("\u001f")) { int i = par.indexOf('='); if (i > 0) m.put(par.substring(0, i), par.substring(i + 1)); }
                pasos.add(m);
            }
            if (espera.equals("freno")) {
                if (pasos.isEmpty()) bien++; else { mal++; System.out.println("  ✗ «" + frase + "»: el servidor dejó pasar " + pasos); }
                continue;
            }
            if (pasos.isEmpty()) { mal++; System.out.println("  ✗ «" + frase + "»: el servidor no dio pasos (" + clase + ")"); continue; }
            Plan.Resultado r = Plan.validar(pasos, frase);
            if (r.vale() && r.pasos.size() == pasos.size()) bien++;
            else { mal++; System.out.println("  ✗ «" + frase + "»: la app descarta el plan del servidor (" + r.motivo + "): " + pasos); }
        }
        System.out.println("Contrato con el servidor: " + bien + " bien · " + mal + " mal");
        System.exit(mal == 0 && bien > 0 ? 0 : 1);
    }
}
