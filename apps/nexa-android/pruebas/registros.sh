#!/usr/bin/env bash
# Punto 26: nada privado en el registro del teléfono. Mira el código de la app (no el de pruebas):
#   · nadie escribe en el registro por fuera de Registro.java, que calla los detalles en la versión que se reparte;
#   · los avisos (w, e), que sí salen en esa versión, no pegan datos de la persona a su frase.
#   bash apps/nexa-android/pruebas/registros.sh   → imprime «Registros: N bien · M mal» y sale con 1 si algo está mal
cd "$(dirname "$0")/../android/app/src/main/java/com/lurveta/nexa" || exit 1
bien=0; mal=0
ok() { if [ "$2" = "0" ]; then bien=$((bien+1)); else echo "  ✗ $1"; echo "$3" | head -n 8 | sed 's/^/      /'; mal=$((mal+1)); fi; }
fuera="$(grep -n 'Log\.[a-z]*(' *.java | grep -v '^Registro\.java:' | grep -v 'Registro\.[iwe](' || true)"
ok "nadie escribe en el registro por fuera de Registro.java" "$([ -z "$fuera" ] && echo 0 || echo 1)" "$fuera"
imp="$(grep -n 'import android.util.Log;' *.java | grep -v '^Registro\.java:' || true)"
ok "nadie más importa android.util.Log" "$([ -z "$imp" ] && echo 0 || echo 1)" "$imp"
# En un aviso, lo que venga de la persona o de otros (contacto, texto, nombre, número, quién llama, lo dicho, la orden) no se pega
priv="$(grep -n 'Registro\.[we](' *.java | grep -E '\+ *(contacto|texto|nombre|numero|quien|dicho|orden|mensaje|chat|tarea|frase|k\[0\]|a\.optString|l\b)' || true)"
ok "los avisos que salen en la versión final no pegan datos de la persona" "$([ -z "$priv" ] && echo 0 || echo 1)" "$priv"
sys="$(grep -n 'System\.\(out\|err\)\.print\|printStackTrace' *.java | grep -v -E '^(Ordenes|Parecido|Cuidado|Capacidades|Plan|Mensajes|Billetes|Recordatorios|Lugares|Rutinas|Vetadas|Limites)\.java:' || true)"
ok "nada sale por la salida estándar ni con printStackTrace" "$([ -z "$sys" ] && echo 0 || echo 1)" "$sys"
echo "Registros: $bien bien · $mal mal"
[ "$mal" = "0" ]
