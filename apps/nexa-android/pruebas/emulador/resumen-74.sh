# Las comprobaciones del tramo 74 (cuenta Gratis: los planes se ven de verdad)
ok "«ver Premium», dicho: la página de planes se dibuja" "tramo '=== VER LOS PLANES' '--- DICHO ---' | grep 'prueba: web' | grep -qE 'La asistencia es gratis, siempre|Que se |Premium por '"
ok "«Ver Avanzado», tocado: la página se dibuja" "tramo '--- DICHO ---' '--- TOCADO ---' | grep 'prueba: web' | grep -qE 'La asistencia es gratis, siempre|Todo lo de Premium|Avanzado'"
# Los precios: los del servidor, y ninguno de la vez anterior
dice74() { tramo "$1" "$2" | grep 'prueba: web' | grep 'dice: ' | tail -n 1; }
# muestra DESDE HASTA 'los que van' 'los que no pueden salir'
muestra() { local t p; t=$(dice74 "$1" "$2"); [ -n "$t" ] || return 1; for p in $3; do echo "$t" | grep -qF "$p" || return 1; done; for p in $4; do echo "$t" | grep -qF "$p" && return 1; done; return 0; }
for n in nuevos inventados todas hoy; do for c in PREMIUM PAGAR AVANZADO; do echo "$n, $c: $(awk -v f="--- PRECIOS $n $c ---" '/prueba: web .*dice: /{u=$0} index($0,f){print u}' "$E" | sed 's/.*dice: //' | cut -c1-330)"; done; done
ok "Premium muestra los precios nuevos del servidor (6,29, 14,29 y 99,99)" "muestra '--- TOCADO ---' '--- PRECIOS nuevos PREMIUM ---' '6,29 14,29 99,99' '5,99 13,99'"
ok "Avanzado muestra los precios nuevos del servidor (19,99 y 146,99)" "muestra '--- PRECIOS nuevos PAGAR ---' '--- PRECIOS nuevos AVANZADO ---' '19,99 146,99' '18,99 139,99'"
ok "al elegir cómo pagar sale el mismo precio, y en pesos el que manda el servidor" "muestra '--- PRECIOS nuevos PREMIUM ---' '--- PRECIOS nuevos PAGAR ---' '14,29 57.000' '13,99 56.000'"
ok "con precios inventados en el servidor, Premium muestra esos" "muestra '--- PRECIOS nuevos AVANZADO ---' '--- PRECIOS inventados PREMIUM ---' '7,77 15,55 88,88' '6,29 14,29 99,99 5,99 13,99'"
ok "con precios inventados en el servidor, Avanzado muestra esos" "muestra '--- PRECIOS inventados PAGAR ---' '--- PRECIOS inventados AVANZADO ---' '23,45 161,61' '19,99 146,99 18,99 139,99'"
ok "con precios inventados, el de pagar también" "muestra '--- PRECIOS inventados PREMIUM ---' '--- PRECIOS inventados PAGAR ---' '15,55 62.000' '14,29 57.000'"
encimados() { awk -v f="--- PRECIOS $1 $2 ---" '/prueba: web .*encimados: /{u=$0} index($0,f){print u}' "$E" | grep -o 'encimados: [0-9]* .*\] dice' | cut -c1-260; }
for n in todas hoy; do for c in PREMIUM AVANZADO; do echo "$n, $c: $(encimados $n $c)"; done; done
ok "con la lista entera, la página de Premium cabe: ningún texto encima de otro" "encimados todas PREMIUM | grep -q 'encimados: 0 '"
ok "con la lista entera, la página de Avanzado cabe: ningún texto encima de otro" "encimados todas AVANZADO | grep -q 'encimados: 0 '"
ok "con la lista entera, páginas, modelos 3D y documentos salen en Premium" "awk '/prueba: web .*dice: /{u=\$0} /--- PRECIOS todas PREMIUM ---/{print u}' '$E' | grep -qi 'documentos' "
