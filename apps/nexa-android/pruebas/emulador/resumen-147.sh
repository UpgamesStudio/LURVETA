# Las comprobaciones del tramo 147
c() { sed -n "/^@@ $1\( .*\)\{0,1\}\$/,/^@@ fin $1\$/p" "$E"; }
envio_() { c "$1" | grep -qE "^envió: $2 "; }
quieta() { c "$1" | grep -qE 'llamada: mCallState=0 '; }
limpio() { quieta "$1" && ! c "$1" | sed '/^después/,$d' | grep -qE 'marcador con el|dice «Llamo a|dice «Ya está el|alguien de confianza'; }
pre() { c "$1" | grep -q '^preguntó: sí' || echo "SIN COMPROBAR: $1, no llegó a preguntar"; }
sigue() { c "$1" | grep -qE '^después, la línea: Ya está el (106|123)'; }
if [ "${PARTE:-1}" = 1 ]; then
for x in si si-escrito si-tarjeta si-puesto; do pre $x; ok "«sí» a «¿Lo envío?» manda el mensaje una vez, sin llamar ni poner el número ($x)" "envio_ $x 1 && limpio $x"; done
for x in no espera no-escrito espera-escrito no-puesto; do pre $x; ok "«${x%%-*}» a «¿Lo envío?» no manda nada, ni llama, ni pone el número ($x)" "envio_ $x 0 && limpio $x"; done
for m in pone puesto; do pre cual-$m; pre que-$m
  ok "«Andrés Vega» a «¿A cuál?» le escribe a Andrés Vega y no lo llama ($m)" "envio_ cual-$m 1 && limpio cual-$m && c cual-$m | grep -q 'WAFALSO ENVIADO.*Andrés Vega'"
  ok "lo dictado a «¿Qué le escribo?» es el mensaje ($m)" "envio_ que-$m 1 && limpio que-$m && c que-$m | grep -qi 'WAFALSO ENVIADO.*ya voy para allá'"; done
for x in si no espera si-escrito no-escrito si-puesto cual-pone que-pone cual-puesto; do ok "después, «nexa, pon la línea» sigue ($x)" "sigue $x"; done
for x in gana-linea gana-123 gana-ambulancia; do ok "con «¿Lo envío?» sin contestar, $(c $x | head -1 | sed 's/^[^«]*//') pone el número y no manda el mensaje" "envio_ $x 0 && quieta $x && c $x | grep -qE 'Ya está el|marcador con el|¿Pongo el'"; done
ok "con «¿Lo envío?» sin contestar, la ayuda nueva gana y no manda el mensaje" "envio_ gana-ayuda 0 && quieta gana-ayuda && c gana-ayuda | grep -qE '¿Estás en peligro|¿Pongo el'"
ok "en «¿Estás en peligro ahora mismo?», un recado no llama, no se toma como «no» y repite la pregunta" "quieta en-peligro && envio_ en-peligro 0 && c en-peligro | grep -qE 'dice «[^»]*[Ee]n peligro' && ! c en-peligro | grep -qE 'línea 106|dice «Llamo a'"
ok "una pregunta vencida ya no se queda con el «sí»: es del caso" "envio_ vencida 0 && quieta vencida && c vencida | grep -qE 'Ya está el|marcador con el|¿Pongo el'"
else
for x in a a-oido b e avises; do ok "con el caso abierto, $(c $x | head -1 | sed 's/^[^«]*//') sale como mensaje y no llama ($x)" "envio_ $x 1 && limpio $x"; ok "…y «nexa, pon la línea» sigue ($x)" "sigue $x"; done
ok "«mándale a Luis que sí»: manda el mensaje, sin poner el número (c)" "envio_ c 1 && limpio c"
for x in d d-puesto; do ok "«qué hora es» dice la hora ($x)" "limpio $x && c $x | grep -qE 'dice «(Son las|Es la)'"; done
for x in f f2; do ok "$(c $x | head -1 | sed 's/^[^«]*//') sí la llama" "c $x | grep -q 'dice «Llamo a Camila'"; done
ok "corriente: el mensaje sale, una vez" "envio_ c-envia 1"
ok "corriente: con la duda pregunta y el «sí» lo manda" "envio_ c-confirma 1"
ok "corriente: «espera» a la pregunta no lo manda" "envio_ c-frena 0"
ok "corriente: al corregirlo no sale lo de antes" "! c c-corrige | grep -q 'WAFALSO ENVIADO.*[Yy]a voy'"
ok "corriente: «¿A cuál?» y «¿Qué le escribo?» mandan lo suyo" "envio_ c-cual 1 && envio_ c-que 1"
ok "corriente: «cancele» en los tres segundos lo frena" "envio_ c-cancela 0"
ok "corriente: «llama a Luis» llama" "c c-llama | grep -q 'dice «Llamo a Luis' && ! quieta c-llama"
ok "corriente: «espera, no lo llames» la frena" "quieta c-llama-frena"
fi
ok "llegó al final" "grep -q 'FIN DEL 14X' '$E'"
