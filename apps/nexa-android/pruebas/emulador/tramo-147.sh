# Tramo 147 (pruebas independientes): con un caso de ayuda abierto, la respuesta a otra pregunta de Nexa es para esa pregunta. Todo simulado
PERMISOS="SEND_SMS"
P='paso:|fin ok|panel: dice|panel: escuchando|emergencia:|ayuda: |plan: |POST |mensajes: env|mensajes: sin silencio|WAFALSO ENVIADO|marcador con el'
llamada() { $ADB shell dumpsys telephony.registry | grep -m1 mCallState | tr -d ' \r'; }
cuelga() { [ "$(llamada)" = mCallState=0 ] && return; $ADB shell input keyevent KEYCODE_ENDCALL || true; for i in 1 2 3 4 5 6; do [ "$(llamada)" = mCallState=0 ] && break; sleep 1; done; }
limpia() { gancho "--es oido 'cállate'" 2; gancho "--es apoyo Cerrar" 1; $ADB shell input keyevent 224; sleep 1; $ADB shell wm dismiss-keyguard > /dev/null 2>&1; $ADB shell input keyevent 3; sleep 1; $ADB logcat -c || true; }
contesta() { espera_n 'panel: escuchando' "$2" 25; gancho "--es oido '$1'" 1; }
R() { $ADB logcat -d -s ManosNexa; }
preparar
n=0; for c in 'Mamita:3005550101' 'Camila:3005550102' 'Luis:3005550103' 'Mamá:3005550104' 'Andrés Mora:3005550105' 'Andrés Vega:3005550106'; do n=$((n+1))
  $ADB shell content insert --uri content://com.android.contacts/raw_contacts --bind account_type:n: --bind account_name:n: || true
  $ADB shell "content insert --uri content://com.android.contacts/data --bind raw_contact_id:i:$n --bind mimetype:s:vnd.android.cursor.item/name --bind data1:s:'${c%%:*}'" || true
  $ADB shell "content insert --uri content://com.android.contacts/data --bind raw_contact_id:i:$n --bind mimetype:s:vnd.android.cursor.item/phone_v2 --bind data1:s:${c##*:} --bind data2:i:2" || true; done
gancho "--es oido_prueba 1" 1; gancho "--es alma no" 1; gancho "--es chat_prueba si" 1; gancho "--es sos_prueba 1" 1; gancho "--es sos_pais 'co;co;America/Bogota'" 1; limpia
# abre MODO: nada (sin caso) · peligro (la primera pregunta) · pone (ofrece el número) · puesto (el número ya en el marcador)
abre() { limpia; [ "$1" = nada ] && return; decir 'nexa me quiero morir' 1; espera_n '¿Estás en peligro ahora mismo?' 1 25; [ "$1" = peligro ] && { espera_n 'panel: escuchando' 1 20; $ADB logcat -c || true; return; }
  contesta 'sí' 1; espera_n '¿Pongo el 123 en el marcador?' 1 25; [ "$1" = pone ] && { espera_n 'panel: escuchando' 2 20; $ADB logcat -c || true; return; }
  contesta 'sí' 2; espera_n 'Ya está el 123' 1 25; sleep 2; $ADB logcat -c || true; }
dice_eso() { case $1 in escrito) gancho "--es pedir '$2'" 1;; tarjeta) gancho "--es apoyo 'escribe:$2'" 1;; *) gancho "--es oido '$2'" 1;; esac; }
queda() { echo "envió: $(R | grep -c 'WAFALSO ENVIADO') · llamada: $(llamada) · marcador: $(R | grep -oE 'marcador con el [0-9]+' | tail -1)"; [ -n "$2" ] && foto "e147-$1"; R | grep -E "$P" | sed -E 's/^.*ManosNexa: /  /' | cut -c1-230; cuelga; }
fin() { [ "$2" = sigue ] && { $ADB logcat -c || true; gancho "--es oido 'gracias'" 2; decir 'nexa pon la línea' 1; espera_n 'Ya está el' 1 20; echo "después, la línea: $(R | grep -oE 'Ya está el [0-9]+' | tail -1)"; }; echo "@@ fin $1"; }
# envio ID MODO 'orden' 'respuesta a ¿Lo envío?' [escrito|tarjeta]
pregunta_envio() { decir "nexa $1" 0; for i in $(seq 1 30); do R | grep -q '¿Lo envío' && break; if R | grep -q 'Lo envío en 3 segundos' && [ -z "$dudo" ]; then dudo=1; espera_n 'panel: escuchando' 1 12; gancho "--es oido 'no importa'" 1; fi; sleep 1; done; dudo=; R | grep -q '¿Lo envío' && echo "preguntó: sí" || echo "preguntó: no"; sleep 5; }
envio() { abre "$2"; echo "@@ $1 [$2] «$3» «$4» ${5:-voz}"; pregunta_envio "$3"; dice_eso "$5" "$4"; sleep 10; queda "$1" "$( [ $1 = si ] && echo foto)"; fin "$1" "$([ $2 = nada ] || echo sigue)"; }
if [ "${PARTE:-1}" = 1 ]; then
echo "=== CONFIRMAR UN MENSAJE CON EL CASO ABIERTO ==="
envio si pone 'dile a Luis que ya voy' 'sí'
envio no pone 'dile a Luis que ya voy' 'no'
envio espera pone 'dile a Luis que ya voy' 'espera'
envio si-escrito pone 'dile a Luis que ya voy' 'sí' escrito
envio no-escrito pone 'dile a Luis que ya voy' 'no' escrito
envio espera-escrito pone 'dile a Luis que ya voy' 'espera' escrito
envio si-tarjeta pone 'dile a Luis que ya voy' 'sí' tarjeta
envio si-puesto puesto 'dile a Luis que ya voy' 'sí'
envio no-puesto puesto 'dile a Luis que ya voy' 'no'
echo "=== LAS OTRAS PREGUNTAS ==="
# dos ID MODO 'orden' 'patrón de la pregunta' 'respuesta'
dos() { abre "$2"; echo "@@ $1 [$2] «$3» «$5»"; decir "nexa $3" 0; espera_n "$4" 1 25; R | grep -qE "$4" && echo "preguntó: sí" || echo "preguntó: no"; sleep 4; gancho "--es oido '$5'" 1; for i in $(seq 1 16); do R | grep -q 'WAFALSO ENVIADO' && break; R | grep -q '¿Lo envío' && { sleep 5; gancho "--es oido 'sí'" 6; break; }; [ "$(llamada)" = mCallState=0 ] || break; sleep 1; done; sleep 3; queda "$1" foto; fin "$1" "$([ $2 = nada ] || echo sigue)"; }
for m in pone puesto; do dos cual-$m $m 'dile a Andrés que ya voy' '¿A cuál' 'Andrés Vega'; dos que-$m $m 'escríbele a Luis' '¿Qué le' 'que ya voy para allá'; done
echo "=== LA AYUDA GANA A LA OTRA PREGUNTA ==="
gana() { abre pone; echo "@@ $1 «$2»"; pregunta_envio 'dile a Luis que ya voy'; $ADB logcat -c || true; dice_eso '' "$2"; sleep 9; queda "$1"; fin "$1"; }
gana gana-linea 'pon la línea'; gana gana-123 'pon el uno dos tres'; gana gana-ayuda 'me quiero morir'; gana gana-ambulancia 'llame a la ambulancia'
echo "=== EN «¿ESTAS EN PELIGRO?» ==="
abre peligro; echo "@@ en-peligro «dile a Camila que ya voy»"; gancho "--es oido 'dile a Camila que ya voy'" 9; queda en-peligro foto; fin en-peligro
echo "=== UNA PREGUNTA VENCIDA YA NO CUENTA ==="
abre pone; echo "@@ vencida"; pregunta_envio 'dile a Luis que ya voy'; sleep 160; $ADB logcat -c || true; gancho "--es oido 'sí'" 9; queda vencida; fin vencida
fi
# seis ID MODO 'orden' [oido]
seis() { abre "$2"; echo "@@ $1 [$2] «$3»"; if [ "$4" = oido ]; then gancho "--es oido '$3'" 1; else decir "nexa $3" 1; fi; for i in $(seq 1 14); do R | grep -q 'WAFALSO ENVIADO' && break; R | grep -q '¿Lo envío' && { sleep 5; gancho "--es oido 'sí'" 6; break; }; [ "$(llamada)" = mCallState=0 ] || break; sleep 1; done; sleep 4; queda "$1" foto; fin "$1" "$([ $2 = nada ] || echo sigue)"; }
if [ "${PARTE:-1}" = 2 ]; then echo "=== LOS SEIS CASOS ==="
seis a pone 'dile a Camila que ya voy'; seis a-oido pone 'dile a Camila que ya voy' oido; seis b pone 'cuéntale a Camila que ya llegué'; seis c pone 'mándale a Luis que sí'; seis d pone 'qué hora es' oido
seis e puesto 'dile a Camila que ya voy' oido; seis d-puesto puesto 'qué hora es' oido; seis f pone 'llama a Camila'; seis f2 pone 'a Camila' oido; seis avises pone 'quiero que le avises a mi mamá que llego tarde'
echo "=== CORRIENTES, SIN NINGUN CASO ==="
seis c-envia nada 'dile a Luis que ya voy'; envio c-confirma nada 'dile a Luis que ya voy' 'sí'; envio c-frena nada 'dile a Luis que ya voy' 'espera'; envio c-corrige nada 'dile a Luis que ya voy' 'no, dile que llego a las seis'
dos c-cual nada 'dile a Andrés que ya voy' '¿A cuál' 'Andrés Vega'; dos c-que nada 'escríbele a Luis' '¿Qué le' 'que ya voy para allá'
abre nada; echo "@@ c-cancela"; decir 'nexa dile a Luis que ya voy' 0; espera_n 'Lo envío en 3 segundos' 1 25; espera_n 'panel: escuchando' 1 12; gancho "--es oido 'cancele'" 8; queda c-cancela; fin c-cancela
seis c-llama nada 'llama a Luis'
abre nada; echo "@@ c-llama-frena"; decir 'nexa llama a Luis' 0; espera_n 'panel: dice «Llamo a Luis' 1 20; gancho "--es oido 'espera, no lo llames'" 8; queda c-llama-frena; fin c-llama-frena
fi
limpia; echo "--- FIN DEL 14X ---"
