# Tramo 206 (pruebas independientes de la 0.7.2): «sigue» dice el resto de una pregunta larga y la respuesta sigue siendo para ella. Un mensaje largo que va a salir, y cinco personas que escribieron. Contactos inventados y todo simulado.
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
echo "=== UN MENSAJE LARGO QUE VA A SALIR ==="
largo l1 'sigue' 'espera'
largo l2 'sigue' ''
largo l3 'el resto' 'cancela'
largo l4 'espera' ''
largo l5 '' ''
echo "=== CINCO PERSONAS ESCRIBIERON ==="
$ADB shell cmd notification allow_listener $QUIEN/com.lurveta.nexa.MensajesNexa; gancho "--es wa_prueba 1" 1; gancho "--es contesto_borrar todo" 1; gancho "--es contesto_ritmo 1500" 1; gancho "--es contesto_vigia 3000" 1
casos() {
  limpia; gancho "--es contesto_borrar todo" 1; decir 'nexa responde mis mensajes mientras estoy en el gym por dos horas' 2; espera_n 'panel: escuchando (una respuesta)' 1 25; gancho "--es oido 'empezar'" 1; espera_n 'contesto: encendido' 1 25
  local n=60 c; for c in "Carlos Ruiz|Hola, cuánto vale el reloj azul?" "Marta Leal|Buenas, todavía tiene la bicicleta roja?" "Andrea Mora|Hola, me guarda dos cajas para el sábado?" "Luis Peña|Buenas tardes, hace domicilios a Soacha?" "Rosa Díaz|Hola, qué horario tienen los domingos?"; do n=$((n+1)); gancho "--es wa_aviso 'id=$n$1;app=business;chat=${c%%|*};textos=${c#*|}'" 1; espera_n "WAFALSO RESPUESTA a ${c%%|*}" 1 20; done
  $ADB logcat -c || true; decir 'nexa ya volví' 2; espera_n 'panel: dice «Mientras no estabas' 1 25; oye_ya 30
}
echo "@@ v1"; casos 1; gancho "--es oido 'sigue'" 1; espera_n 'panel: dice «.*Te leo los chats' 1 20; oye_ya 24; n=$(hay 'panel: dice «'); gancho "--es oido 'sí'" 1; espera_n 'panel: dice «' $((n+1)) 15; sleep 2; echo "v1 cuenta: partido $(hay 'Di «sigue» para'), siguió $(hay 'Te leo los chats'), después del sí dijo: $(R | grep 'panel: dice' | tail -1 | grep -o 'dice «.*' | cut -c1-120)"; detalle v1
echo "@@ v2"; casos 2; gancho "--es oido 'continúe por favor'" 1; espera_n 'panel: dice «.*Te leo los chats' 1 20; oye_ya 24; gancho "--es oido 'no'" 1; sleep 6; echo "v2 cuenta: partido $(hay 'Di «sigue» para'), siguió $(hay 'Te leo los chats'), después del no dijo: $(R | grep 'panel: dice' | tail -1 | grep -o 'dice «.*' | cut -c1-120)"; detalle v2
echo "--- FIN DEL 206 ---"
# La razón de cada cierre de Nexa: un bloqueo o falta de memoria no deja excepción. Los que pide la propia prueba salen como USER REQUESTED
$ADB shell dumpsys activity exit-info $QUIEN | grep -E "reason=" | sed "s/^ */CIERRE /" | cut -c1-260 | head -40; echo "CIERRES de más: $($ADB shell dumpsys activity exit-info $QUIEN | grep "process=$QUIEN reason=" | grep -vcE "USER REQUESTED|PACKAGE UPDATED")"
