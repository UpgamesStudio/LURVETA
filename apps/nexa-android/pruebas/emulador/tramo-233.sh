# Tramo 233 (pruebas independientes de la 0.7.2): «sigue» dice el resto de una pregunta larga y la respuesta sigue siendo para ella. Un mensaje largo que va a salir, y cinco personas que escribieron. Contactos inventados y todo simulado.
PERMISOS="SEND_SMS"; preparar; . "$DIR/frases-comun.sh"; contactos9
gancho "--es oido_prueba 1" 1; gancho "--es alma no" 1; gancho "--es chat_prueba si" 1
P='paso:|fin ok|panel: |conversación:|WAFALSO|contesto:'
R() { timeout 10 $ADB logcat -d -s ManosNexa; }
hay() { R | grep -c "$1"; }
limpia() { gancho "--es oido 'cállate'" 2; $ADB shell input keyevent 3; sleep 1; $ADB logcat -c || true; }
detalle() { R | grep -E "$P" | sed -E 's/^(.{18}).*ManosNexa: /  \1 /' | cut -c1-520 | tail -30; echo "@@ fin $1"; }
L='que mañana salimos temprano para la finca y que lleven ropa de cambio y botas porque ha llovido mucho y el camino está lleno de barro y que no se les olvide la comida de los perros ni las llaves del portón grande y que el tío recoge a los niños a las siete en la esquina de la panadería y que si alguien no alcanza a llegar me avise antes de las seis para pasar por la casa y que también lleven efectivo porque allá no hay cajero ni buena señal'
# largo ID 'después del primer pedazo' 'después del resto'
largo() {
  limpia; echo "@@ $1 mensaje largo, «$2», «$3»"; decir "nexa dile a Nati $L" 1; espera_n 'panel: dice «A Nati' 1 30; espera_n 'panel: escuchando' 1 14
  [ -n "$2" ] && { gancho "--es oido '$2'" 1; espera_n 'panel: dice «' 2 14; }; echo "$1 tras lo primero: enviados $(hay 'WAFALSO ENVIADO')"
  [ -n "$3" ] && { espera_n 'panel: escuchando' 2 14; gancho "--es oido '$3'" 1; }
  sleep 14; echo "$1 cuenta: enviados $(hay 'WAFALSO ENVIADO'), dijo el resto $(hay 'panel: dice «.*Lo envío en 3 segundos'), no lo envió $(hay 'dice «\(Listo, no lo envié\|Esperé\|No lo envié\)')"; detalle "$1"
}

# caso ID momento 'palabra': antes = mientras lee el primer pedazo; hueco = al terminarlo; durante = mientras lee lo que falta; despues = cuando ya terminó de leer todo
caso() {
  limpia; echo "@@ $1 $2 «$3»"; decir "$ORDEN" 1; espera_n "$EMPIEZA" 1 ${TOPE:-30}
  case $2 in antes) sleep 2.5;; *) espera_n 'panel: escuchando' 1 14;; esac
  case $2 in durante|despues) gancho "--es oido 'sigue'" 1; espera_n 'panel: sigue con lo que faltaba' 1 6; [ $2 = durante ] && sleep 1.5 || { espera_n 'panel: escuchando' 2 12; sleep .5; };; esac
  local a=$(hay "$SALIO"); [ -n "$3" ] && gancho "--es oido '$3'" 1; sleep ${ESPERO:-14}
  echo "$1 cuenta: $2 «$3» · salió antes de decirlo $a · al final salió $(hay "$SALIO") · lo confirmó $(hay "${NOSALE:-dice «\(Listo, no lo envié\|Esperé\|No lo envié\)}") · dijo el resto $(hay 'panel: sigue con lo que faltaba')"; detalle "$1"
}
matriz() { local n=0 m p; for m in $2; do for p in $3; do n=$((n+1)); caso "$1$n" $m "${p//_/ }"; done; done; }

$ADB shell cmd notification allow_listener $QUIEN/com.lurveta.nexa.MensajesNexa; gancho "--es wa_prueba 1" 1; gancho "--es api http://10.0.2.2:8787 --es token prueba --es usuario prueba" 2
echo "=== RESPONDER UNA NOTIFICACIÓN ==="
gancho "--es wa_aviso 'id=91;app=whatsapp;chat=Nati;textos=a qué hora salimos'" 2
ORDEN="nexa respóndele a Nati $L"; EMPIEZA='panel: dice «\(A \|Le \|Respondo\).*Nati'; SALIO='WAFALSO RESPUESTA\|WAFALSO ENVIADO\|respuesta enviada'
matriz r "hueco durante despues" "espera no"
echo "=== UN MENSAJE EN LURVETA ==="
ORDEN="nexa escríbele a @mama en Lurveta $L"; EMPIEZA='panel: dice «A @mama'; SALIO='dice «Enviado a @mama'
matriz u "hueco durante despues" "espera no"
echo "=== PROGRAMADO PARA DENTRO DE UN MINUTO ==="
ORDEN="nexa en un minuto escríbele a Nati ${L/que mañana/que}"; EMPIEZA='programada: aviso antes de hacerla'; TOPE=110; SALIO='WAFALSO ENVIADO'; NOSALE='programada: frenada\|dice «Listo, no la hago'; ESPERO=34
prog() {
  limpia; echo "@@ $1 programado, $2 «$3»"; decir "$ORDEN" 1; espera_n 'panel: dice «' 1 25; R | grep 'panel: dice' | tail -1 | grep -o 'dice «.*' | cut -c1-460; espera_n 'panel: escuchando' 1 20; gancho "--es oido 'sí'" 2; espera_n "$EMPIEZA" 1 110; $ADB logcat -c || true; espera_n 'panel: escuchando' 1 16
  case $2 in durante|despues) gancho "--es oido 'sigue'" 1; [ $2 = durante ] && sleep 1.5 || { espera_n 'panel: escuchando' 2 12; sleep .5; };; esac
  local a=$(hay "$SALIO"); [ -n "$3" ] && gancho "--es oido '$3'" 1; sleep $ESPERO; echo "$1 cuenta: $2 «$3» · salió antes de decirlo $a · al final salió $(hay "$SALIO") · lo confirmó $(hay "$NOSALE") · dijo el resto $(hay 'panel: sigue con lo que faltaba')"; detalle "$1"
}
prog p1 hueco espera; prog p2 durante espera; prog p3 despues no; prog p4 hueco ''
echo "=== MAÑANA DENTRO DEL MENSAJE ==="
ORDEN='nexa en un minuto escríbele a Nati que mañana no voy'; prog p5 hueco ''
echo "--- FIN DEL 233 ---"
# La razón de cada cierre de Nexa: un bloqueo o falta de memoria no deja excepción. Los que pide la propia prueba salen como USER REQUESTED
$ADB shell dumpsys activity exit-info $QUIEN | grep -E "reason=" | sed "s/^ */CIERRE /" | cut -c1-260 | head -40; echo "CIERRES de más: $($ADB shell dumpsys activity exit-info $QUIEN | grep "process=$QUIEN reason=" | grep -vcE "USER REQUESTED|PACKAGE UPDATED")"
