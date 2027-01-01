# Tramo 231 (pruebas independientes de la 0.7.2): «sigue» dice el resto de una pregunta larga y la respuesta sigue siendo para ella. Un mensaje largo que va a salir, y cinco personas que escribieron. Contactos inventados y todo simulado.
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
# tras ID segundos 'lo que dice': «sigue», y a esos segundos de empezar a leer lo que falta, lo otro
tras() {
  limpia; echo "@@ $1 «sigue» y «$3» a los $2 s"; decir "nexa dile a Nati $L" 1; espera_n 'panel: dice «A Nati' 1 30; espera_n 'panel: escuchando' 1 14; gancho "--es oido 'sigue'" 1; espera_n 'Lo envío en 3 segundos' 1 14; sleep "$2"; echo "$1 al decirlo: enviados $(hay 'WAFALSO ENVIADO')"; gancho "--es oido '$3'" 1; sleep 13
  echo "$1 cuenta: enviados $(hay 'WAFALSO ENVIADO'), no lo envió $(hay 'dice «\(Listo, no lo envié\|Esperé\|No lo envié\)')"; detalle "$1"
}
echo "=== SIGUE, Y DESPUÉS LO FRENA ==="
tras s1 0.5 'espera'
tras s2 2 'espera'
tras s3 4 'cancela'
tras s4 6.5 'espera'
tras s5 7.5 'no lo mandes'
tras s6 3 'nexa espera'
echo "--- FIN DEL 231 ---"
# La razón de cada cierre de Nexa: un bloqueo o falta de memoria no deja excepción. Los que pide la propia prueba salen como USER REQUESTED
$ADB shell dumpsys activity exit-info $QUIEN | grep -E "reason=" | sed "s/^ */CIERRE /" | cut -c1-260 | head -40; echo "CIERRES de más: $($ADB shell dumpsys activity exit-info $QUIEN | grep "process=$QUIEN reason=" | grep -vcE "USER REQUESTED|PACKAGE UPDATED")"
