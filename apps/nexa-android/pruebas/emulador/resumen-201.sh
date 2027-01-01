# Tramo 201: cada frase hizo algo y no pidió más confirmaciones de la cuenta. El detalle se lee en el archivo del tramo.
for i in $(seq -w 1 26); do ok "$(grep -m1 "^@@ $i «" "$E" | sed "s/^@@ //"): responde" "sed -n '/^@@ $i «/,/^@@ fin $i/p' '$E' | grep -q 'panel: dice\|fin ok'"; done
