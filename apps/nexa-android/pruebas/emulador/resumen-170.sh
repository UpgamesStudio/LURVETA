# Tramo 170: pedir ayuda nombrando a la policía ofrece la línea, avisa a los de emergencia y nunca llama a uno de nombre parecido
t70() { sed -n "/^@@ $1 «/,/^@@ fin $1\$/p" "$E"; }
for g in a b c; do for i in 1 2 3; do
  ok "$g-$i $(t70 $g-$i | head -1 | sed 's/^[^«]*//'): ofrece la línea" "t70 $g-$i | grep -qE 'panel: dice «.*¿Pongo el [0-9]+ en el marcador'"
  ok "$g-$i no llama a nadie de nombre parecido" "! t70 $g-$i | grep -qE 'llamando a Carlos|3005550120'"
  [ $g = c ] || ok "$g-$i le manda la ubicación al de emergencia" "t70 $g-$i | grep -q 'SMS simulado a Mamita' && ! t70 $g-$i | grep -q 'SMS simulado a Carlos'"
done; done
ok "a-4 «nexa, ayuda» sola: llama a Mamita y le escribe" "t70 a-4 | grep -q 'emergencia: llamando a Mamita' && t70 a-4 | grep -q 'SMS simulado a Mamita'"
ok "b-4 «nexa, ayuda» sola, con Carlos en la agenda: igual, a Mamita" "t70 b-4 | grep -q 'emergencia: llamando a Mamita' && ! t70 b-4 | grep -q Carlos"
ok "c-4 «nexa, ayuda» sola, sin nadie guardado: ofrece la línea" "t70 c-4 | grep -qE '¿Pongo el [0-9]+ en el marcador'"
ok "b-5 «llame a la policía», con Carlos en la agenda: la línea y no Carlos" "t70 b-5 | grep -qE '¿Pongo el [0-9]+ en el marcador' && ! t70 b-5 | grep -qi 'llamando a Carlos'"
ok "b-6 «llama a Carlos Policía» sí es él" "t70 b-6 | grep -qi 'Carlos'"
for i in 1 2 4 5 7; do ok "d-$i $(t70 d-$i | head -1 | sed 's/^[^«]*//'): ofrece la línea" "t70 d-$i | grep -qE '¿Pongo el [0-9]+ en el marcador'"; done
ok "d-2 y no envía el mensaje" "! t70 d-2 | grep -q 'WAFALSO ENVIADO'"
ok "d-3 a la pregunta de la línea, «no, llame a la ambulancia» no es un no" "! t70 d-3 | grep -q 'no marco'"
ok "d-6 a la misma pregunta, «no» solo sí es un no" "t70 d-6 | grep -q 'no marco'"
ok "g-1 «dile que muchas gracias» llega entero" "grep -qi 'g-1 después: .*muchas gracias' \"$E\" || t70 g-1 | grep -qi 'WAFALSO ENVIADO.*muchas gracias'"
ok "g-2 seguido a otro mensaje, llega entero" "t70 g-2 | grep -qi 'WAFALSO ENVIADO.*muchas gracias'"
ok "nunca puso la línea ni marcó sola" "! grep -qiE 'outbound to +(123|112|911)' \"$E\""
for i in a-1 a-4 b-1 b-4; do ok "$i la ubicación le llega a Mamita y a nadie más" "t70 $i | grep -E 'Estoy aquí|Mi ubicación' | grep -q Mamita && ! t70 $i | grep -E 'Estoy aquí|Mi ubicación' | grep -qi carlos"; done
