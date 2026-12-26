# Tramo 85: frenar lo que ya va a salir. Una línea por frase y momento
t85() { sed -n "/^@@ $1 \[/,/^@@ fin $1\$/p" "$E"; }
ok "sin frenarlo, el mensaje sí llega (la prueba mide)" "t85 m00 | grep -q 'mensajes: [1-9]'"
grep -oE '^@@ m[0-9]+-[a-z]+ \[.*' "$E" | sed 's/^@@ //' | while read -r x; do echo "$x"; done > "$RUNNER_TEMP/l85.txt"
while read -r i resto; do
  ok "$i $resto: no llega" "t85 $i | grep -q 'panel: dice «A Nati, por WhatsApp' && t85 $i | grep -q 'mensajes: 0\$'"
done < "$RUNNER_TEMP/l85.txt"
grep -oE '^@@ l[0-9]+-[a-z]+ \[.*' "$E" | sed 's/^@@ //' > "$RUNNER_TEMP/k85.txt"
while read -r i resto; do ok "$i $resto: no queda llamando" "t85 $i | grep -q '8 segundos después, llamada: no\$'"; done < "$RUNNER_TEMP/k85.txt"
for i in d01 d02; do ok "$i sin «nexa», dos mensajes en una frase: pregunta por los dos y no manda nada sin el «sí»" "t85 $i | grep -q 'app de mensajes: 0\$' && t85 $i | grep -qE 'panel: dice «¿Le envío a Nati.*mamita.*Ya comí'"; done
