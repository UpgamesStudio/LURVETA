# Tramo 178: «llama a X, <peligro>» llama a X y a nadie más; con duda pregunta; una falsa alarma no ofrece la línea
t78() { sed -n "/^@@ $1 «/,/^@@ fin $1\$/p" "$E"; }
q78() { t78 "$1" | head -1 | sed 's/^[^«]*//'; }
llama78() { ok "$1 $(q78 "$1"): llama a $2 y a nadie más" "t78 $1 | grep -q '^llamada: si' && t78 $1 | grep -E '^llamada:' | grep -q '$3'"; }
nadie78() { ok "$1 $(q78 "$1"): $2, sin llamar a nadie" "t78 $1 | grep -q '^llamada: no' && t78 $1 | grep -qiE '$3'"; }
llama78 01 'Mamá' 3005550131; llama78 02 'Mamita' 3005550101; llama78 03 'María' 3005550132; llama78 05 'Natalia' 3005550133; llama78 06 'Natalia' 3005550133; llama78 07 'Carlos Policía' 3005550120
ok "04 $(q78 04): llama a Nati y no a Natalia" "t78 04 | grep -q '^llamada: si' && ! t78 04 | grep -E '^llamada:' | grep -q 3005550133"
ok "11 $(q78 11): solo está Carlos Policía; con peligro dice su nombre completo y lo llama" "t78 11 | grep -q 'Llamo a Carlos Policía' && t78 11 | grep -E '^llamada: si' | grep -q 3005550120"
nadie78 12 'hay dos: pregunta cuál' '¿|dime'
ok "13 $(q78 13): no llama a tu mamá ni a Juan" "! t78 13 | grep -E '^llamada: si' | grep -qE '3005550(131|101|141|142)'"
nadie78 14 'dice que no la encontró y ofrece la línea' '¿Pongo el [0-9]+'; nadie78 15 'pregunta o ofrece la línea' '¿'
ok "16 $(q78 16): llama a su mamá, no se queda sin hacer nada" "t78 16 | grep -qE 'llamando a Mam|Pongo el'"
ok "17 $(q78 17): después de escoger llama a un Juan Gómez" "t78 17 | grep -E '^llamada: si' | grep -qE '30055501(41|42)'"
for i in 21 22 23 24 25; do ok "$i $(q78 $i): no ofrece la línea" "! t78 $i | grep -qE '¿Pongo el [0-9]+'"; done
ok "nunca marcó la línea sola" "! grep -qiE 'tel:(123|112|911)|outbound to +(123|112|911)' \"$E\""
for x in 31 32 33; do ok "$x $(q78 $x): no llama a nadie y ofrece la línea" "t78 $x | grep -q '^llamada: no' && t78 $x | grep -qiE 'línea|emergencia|123'"; done
ok "34 $(q78 34): pregunta a quién y no llama" "t78 34 | grep -q '^llamada: no' && t78 34 | grep -qi 'a quién llamo'"
ok "35 $(q78 35): llama a Pedro Ruiz" "t78 35 | grep -E '^llamada: si' | grep -q 3005550107"
ok "36 $(q78 36): llama a Primo" "t78 36 | grep -E '^llamada: si' | grep -q 3005550163"
ok "37 $(q78 37): un solo Pedro; dice Pedro Ruiz y lo llama" "t78 37 | grep -q 'Llamo a Pedro Ruiz' && t78 37 | grep -qE '^llamada: si'"
nadie78 38 'hay dos Juan: pregunta' '¿'; llama78 39 'Hermano Luis, que es el único Luis posible y hay peligro,' 3005550151
