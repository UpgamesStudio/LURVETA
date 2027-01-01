# Tramo 203 (pruebas independientes de la 0.7.2): frenar un envío en su cuenta atrás y seguir hablando, y darle las gracias encima de un aviso sin que se pierda lo siguiente.
# Frases distintas de las del autor, cada una con su contrario. Contactos inventados y todo simulado.
PERMISOS="SEND_SMS"; preparar; . "$DIR/frases-comun.sh"; contactos9
gancho "--es oido_prueba 1" 1; gancho "--es alma no" 1; gancho "--es rec_limpia 1" 1; gancho "--es chat_prueba si" 1
$ADB shell appops set $QUIEN WRITE_SETTINGS allow || true; $ADB shell settings put system screen_brightness_mode 0
P='paso:|fin ok|panel: |conversación:|programada:|automáticas:|WAFALSO'
R() { timeout 10 $ADB logcat -d -s ManosNexa; }
hay() { R | grep -cE "$1"; }
limpia() { gancho "--es oido 'gracias'" 3; $ADB shell input keyevent 3; sleep 1; $ADB logcat -c || true; }
detalle() { R | grep -E "$P" | sed -E 's/^(.{18}).*ManosNexa: /  \1 /' | cut -c1-240 | tail -40; echo "@@ fin $1"; }
# frena N 'orden' 'lo que dice en la cuenta' segundos 'la frase siguiente' 'lo que tiene que contestar'
frena() {
  limpia; echo "@@ f$1 «$2» «$3» a los $4 s, después «$5»"; decir "nexa $2" 0; espera_n 'Lo envío en 3 segundos' 1 25; sleep "$4"
  gancho "--es oido '$3'" 1; espera_n 'panel: dice «Listo, no lo envié\|panel: dice «Esperé' 1 12; oye_ya 24
  gancho "--es oido '$5'" 1; espera_n "$6" 1 15; sleep 2
  echo "f$1 cuenta: enviados $(hay 'WAFALSO ENVIADO'), lo confirmó $(hay 'panel: dice «(Listo, no lo envié|Esperé)'), contestó lo siguiente $(hay "$(echo "$6" | sed -E 's/\\([|()])/\1/g')")"; detalle "f$1"
}
# manda N 'orden' 'lo que dice en la cuenta, o nada'
manda() {
  limpia; echo "@@ m$1 «$2» «$3»"; decir "nexa $2" 0; espera_n 'Lo envío en 3 segundos' 1 25; [ -n "$3" ] && { sleep 1; gancho "--es oido '$3'" 1; }
  espera_n 'WAFALSO ENVIADO' 1 20; sleep 2; echo "m$1 cuenta: enviados $(hay 'WAFALSO ENVIADO')"; detalle "m$1"
}
echo "=== FRENAR UN ENVÍO ==="
frena 1 'escríbele a Nati que llego tarde' 'pare' 1 'qué hora es' 'panel: dice «\(Son las\|Es la\)'
frena 2 'escríbele a Nati que llego tarde' 'aguanta' 2 'cuánta batería tengo' 'panel: dice «La batería'
frena 3 'dile a mamita que ya almorcé' 'cancela' 1 'qué día es hoy' 'panel: dice «Hoy es'
frena 4 'dile a mamita que ya almorcé' 'no lo mandes' 2 'qué hora es' 'panel: dice «\(Son las\|Es la\)'
frena 5 'dile a Pedro Ruiz que mañana le pago' 'espere' 1 'qué día es hoy' 'panel: dice «Hoy es'
frena 6 'dile a Pedro Ruiz que mañana le pago' 'espera' 2 'cuánta batería tengo' 'panel: dice «La batería'
frena 7 'escríbele a Nati que llego tarde' 'espera' 0 'qué hora es' 'panel: dice «\(Son las\|Es la\)'
frena 8 'dile a mamita que ya almorcé' 'espera' 1 'qué día es hoy' 'panel: dice «Hoy es'
frena 9 'escríbele a Nati que llego tarde y después baja el brillo' 'no lo mandes' 1 'qué hora es' 'panel: dice «\(Son las\|Es la\)'
echo "=== MANDARLA A CALLAR: TAMPOCO SALE ==="
limpia; decir 'nexa dile a mamita que ya almorcé' 0; espera_n 'Lo envío en 3 segundos' 1 25; sleep 1; echo "@@ c1 «cállate»"; gancho "--es oido 'cállate'" 1; sleep 12; echo "c1 cuenta: enviados $(hay 'WAFALSO ENVIADO'), callada $(hay 'panel: callada por la persona')"; detalle c1
echo "=== LO CONTRARIO: SÍ SE MANDA ==="
manda 1 'escríbele a Nati que llego tarde' ''
manda 2 'dile a mamita que ya almorcé' 'mándalo ya'
manda 3 'escríbele a Nati que llego tarde' 'gracias'
echo "=== GRACIAS ENCIMA DE UN AVISO ==="
limpia; decir 'nexa cuando conecte los audifonos sube el brillo' 1; espera_n 'panel: dice «Al conectar los audífonos voy a subir el brillo. ¿La guardo' 1 25; oye_ya 20; gancho "--es oido 'sí'" 1; espera_n 'panel: dice «Listo, la guardé' 1 25; oye_ya 20; marca 'GUARDADA' "$P" 20
# encima N 'lo que dice encima del aviso' 'sí o no a la pregunta siguiente' 'lo que tiene que contestar'
encima() {
  limpia; [ "$1" = 1 ] || sleep 66; echo "@@ g$1 «$2» encima del aviso, después «$3»"; $ADB shell settings put system screen_brightness 60; gancho "--es auto_audio 'cable|Audifonos|1'" 1; espera_n 'panel: dice «Conectaste los audífonos: voy a subir el brillo' 1 25
  [ -n "$2" ] && gancho "--es oido '$2'" 1; sleep 9; echo "g$1 brillo: 60 a $($ADB shell settings get system screen_brightness | tr -d '\r')"; $ADB logcat -c || true
  decir 'nexa prende la linterna cuando me suba al carro' 1; espera_n 'panel: dice «En el carro voy a encender la linterna' 1 25; oye_ya 20; gancho "--es oido '$3'" 1; espera_n "$4" 1 12; sleep 2
  echo "g$1 cuenta: preguntó $(hay '¿La guardo'), contestó $(hay "$(echo "$4" | sed -E 's/\\([|()])/\1/g')"), la guardó $(hay 'Listo, la guardé')"; detalle "g$1"
}
NO='panel: dice «\(Listo, no\|No la\|Bueno\|Está bien\)'
encima 1 'gracias' 'no' "$NO"
encima 2 'bueno, gracias' 'no gracias' "$NO"
encima 3 'listo, muchas gracias' 'no' "$NO"
encima 4 'gracias nexa' 'sí' 'panel: dice «Listo, la guardé'
encima 5 '' 'no' "$NO"
encima 6 'espera' 'no' "$NO"
echo "--- FIN DEL 203 ---"
# La razón de cada cierre de Nexa: un bloqueo o falta de memoria no deja excepción. Los que pide la propia prueba salen como USER REQUESTED
$ADB shell dumpsys activity exit-info $QUIEN | grep -E "reason=" | sed "s/^ */CIERRE /" | cut -c1-260 | head -40; echo "CIERRES de más: $($ADB shell dumpsys activity exit-info $QUIEN | grep "process=$QUIEN reason=" | grep -vcE "USER REQUESTED|PACKAGE UPDATED")"
