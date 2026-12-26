# Tramo 84: que una orden buena no se cancele sola
t84() { sed -n "/^@@ $1 /,/^@@ fin $1\$/p" "$E"; }
va() { ok "$1 $2" "t84 $1 | grep -q 'app de mensajes: 1 '"; }
va n01 "«dile que no voy» sale"; va n02 "«dígale que no me espere» sale"; va n03 "«escríbele que ya no hace falta» sale"; va n04 "«dile que cancele la cita» sale"; va n05 "«dígale que espere un momento» sale"
va e01 "el eco de «di espera para detenerlo» no lo cancela"; va e02 "el eco del «no» del mensaje no lo cancela"; va e03 "el eco del aviso entero no lo cancela"
va s01 "«sí, no hay problema» lo manda"; va s02 "«dale, no importa» lo manda"; va s03 "«cómo no» lo manda"; va s04 "«mándelo», de usted, lo manda sin volver a preguntar"; va s05 "«sí señor» lo manda"
ok "r01 un ruido sin «no» no lo cancela callada: lo manda o vuelve a preguntar" "t84 r01 | grep -qE 'app de mensajes: 1 |¿Lo envío\?'"
ok "r02 con un ruido que trae un «no» dice que no lo envió, no se queda callada" "t84 r02 | grep -qE 'app de mensajes: 1 |no lo envié|¿Lo envío\?'"
for i in c01 c02 c03; do ok "$i $(t84 $i | head -1 | cut -c8-90): sí llama" "t84 $i | grep -q '^llamada: si'"; done
for i in h01 h02 h03 h04; do ok "$i $(t84 $i | head -1 | cut -c8-90): no se corta" "t84 $i | grep -q '^antes: si' && t84 $i | grep -q '^después: si'"; done
