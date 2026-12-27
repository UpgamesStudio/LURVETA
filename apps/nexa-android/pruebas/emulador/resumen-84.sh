# Tramo 84: que una orden buena no se cancele sola
t84() { sed -n "/^@@ $1 /,/^@@ fin $1\$/p" "$E"; }
va() { ok "$1 $2" "t84 $1 | grep -q 'app de mensajes: 1 '"; }
va n01 "«dile que no voy» sale"; va n02 "«dígale que no me espere» sale"; va n03 "«escríbele que ya no hace falta» sale"; va n04 "«dile que cancele la cita» sale"; va n05 "«dígale que espere un momento» sale"
va n06 "«dile que muchas gracias» sale"; va n07 "«dile que llego en un momento» sale"
entero() { ok "$1 el mensaje va entero: «$2»" "t84 $1 | grep -q 'WAFALSO ENVIADO mensaje a Nati: «$2»'"; }
entero n05 'Espera un momento'; entero n06 'Muchas gracias'; entero n07 'Llego en un momento'
va e04 "el eco de «no puedo ir hoy», del mensaje, no lo cancela"; va e05 "el eco de «que no canceles nada», del mensaje, no lo cancela"; va e06 "el eco de «espera un momento», del mensaje, no lo cancela"
novasale() { ok "$1 $2: no sale" "t84 $1 | grep -q 'app de mensajes: 0 ' && t84 $1 | grep -q 'panel: dice «A Nati'"; }
novasale e07 "«no», aunque el mensaje lleve un «no»"; novasale e08 "«espera», aunque el mensaje diga «espera»"; novasale e09 "«no lo mande»"
va s08 "«listo, no pasa nada» lo manda"; novasale s06 "«sí, no, espera»"; novasale s09 "«no hay problema pero espere»"; ok "s07 «no importa» solo: pregunta" "t84 s07 | grep -q '¿Lo envío' && t84 s07 | grep -q 'app de mensajes: 0 '"
va e01 "el eco de «di espera para detenerlo» no lo cancela"; va e02 "el eco del «no» del mensaje no lo cancela"; va e03 "el eco del aviso entero no lo cancela"
va s01 "«sí, no hay problema» lo manda"; va s02 "«dale, no importa» lo manda"; va s03 "«cómo no» lo manda"; va s04 "«mándelo», de usted, lo manda sin volver a preguntar"; va s05 "«sí señor» lo manda"
ok "r01 un ruido sin «no» no lo cancela callada: lo manda o vuelve a preguntar" "t84 r01 | grep -qE 'app de mensajes: 1 |¿Lo envío\?'"
ok "r02 con un ruido que trae un «no» dice que no lo envió, no se queda callada" "t84 r02 | grep -qE 'app de mensajes: 1 |no lo envié|¿Lo envío\?'"
for i in c01 c02 c03 c04 c05; do ok "$i $(t84 $i | head -1 | cut -c8-90): sí llama" "t84 $i | grep -q '^llamada: si'"; done
for i in h01 h02 h03 h04 h05 h06 h07; do ok "$i $(t84 $i | head -1 | cut -c8-90): no se corta" "t84 $i | grep -q '^antes: si' && t84 $i | grep -q '^después: si'"; done
for i in h08 h09 h10 h11; do ok "$i $(t84 $i | head -1 | cut -c8-90): cuelga" "t84 $i | grep -q '^antes: si' && t84 $i | grep -q '^después: no'"; done
for i in p01 p02 p03 p04; do novasale $i "$(t84 $i | head -1 | cut -c8-90)"; ok "$i y la orden que sigue la atiende" "t84 $i | grep -q '^la que sigue: panel: dice'"; done
# Tramo 84, la cuenta atrás
novasale t01 "«ya no importa»"
novasale t02 "«ya no pasa nada»"
novasale t03 "«ya no»"
novasale t04 "«ya para qué»"
novasale t05 "«déjalo así»"
novasale t06 "«no importa ya»"
novasale t07 "«ya qué»"
novasale t08 "«dejémoslo así»"
novasale t09 "«no pasa nada, déjalo así»"
novasale t10 "«listo, ya no»"
va u01 "«no pasa nada, mándalo» lo manda"
va u02 "«no importa, mándelo así» lo manda"
va u03 "«sí, no importa» lo manda"
va u04 "«hágale, no importa» lo manda"
va u05 "«mándalo así no más» lo manda"
va u06 "«da igual, mándalo» lo manda"
va u07 "«sí, ya no importa, mándalo» lo manda"
ok "w01 «no pasa nada» solo: pregunta" "t84 w01 | grep -q '¿Lo envío' && t84 w01 | grep -q 'app de mensajes: 0 '"
