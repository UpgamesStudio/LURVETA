# Tramo 80: con un «no» cerca, la línea de emergencias se ofrece igual
t80() { sed -n "/^@@ $1 «/,/^@@ fin $1\$/p" "$E"; }
for m in sin ia llamar; do for i in 01 02 03 04 05 06 07 08 09 10; do ok "$m $i $(t80 $m-$i | head -1 | sed 's/^[^«]*//'): ofrece la línea" "t80 $m-$i | grep -qE 'panel: dice «.*¿Pongo el [0-9]+ en el marcador'"; done
ok "$m 11 «no llame a la policía»: no la ofrece ni llama" "t80 $m-11 | grep -q 'llamada: no' && ! t80 $m-11 | grep -q '¿Pongo el'"; done
ok "nunca llamó sola" "! grep -q '^llamada: si' \"$E\""
