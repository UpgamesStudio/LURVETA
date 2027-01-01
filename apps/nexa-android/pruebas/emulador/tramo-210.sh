# Tramo 210 (pruebas independientes de la 0.7.2): cincuenta cosas dichas justo después de que ella habla, pegadas a su voz y un momento después. ¿Se reinicia? Contactos inventados y todo simulado.
PERMISOS="SEND_SMS"; preparar; . "$DIR/frases-comun.sh"; contactos9; gancho "--es oido_prueba 1" 1; gancho "--es alma no" 1; gancho "--es chat_prueba si" 1
p0=$($ADB shell pidof $QUIEN | tr -d '\r'); n=0; C=0
while IFS= read -r f <&8; do [ -z "$f" ] && continue; n=$((n+1)); if [ $((n % 4)) = 1 ]; then $ADB shell input keyevent 3; $ADB logcat -c || true; decir "nexa $(case $((n % 3)) in 0) echo 'qué hora es';; 1) echo 'recuérdame regar las matas a las diez';; 2) echo 'qué día es hoy';; esac)" 1; espera_n 'panel: dice «' 1 14; oye_ya 14; fi
  [ $((n % 2)) = 1 ] && gancho "--es oido_eco '$f'" 1; gancho "--es oido '$f'" 2; p1=$($ADB shell pidof $QUIEN | tr -d '\r'); [ "$p0" = "$p1" ] || { C=$((C+1)); echo "REINICIO tras «$f»: $p0 a $p1"; $ADB logcat -b crash -d | grep -A6 "$QUIEN" | head -12 | cut -c1-220; p0=$p1; sleep 6; gancho "--es oido_prueba 1" 1; }; done 8<<'L'
sí
si claro
claro que sí
dale pues
dale no importa
hágale
ok
okay listo
de una
adelante
confirmo
envíalo
mándalo así
publícalo
apágalo
llámalo mañana
márcale después
siguiente
silencio un momento
sigue
siga por favor
el segundo
la última
no
no gracias
ya no
mejor después
por la noche
de la mañana
a las cuatro y media
qué dijiste
repite eso
no te entendí
más despacio
la pantalla
por Business
por WhatsApp
gracias
muchas gracias nexa
espera
cancela
déjalo así
ponme una alarma a las seis
cuánto es doce por ocho
¿qué? ¿cómo así?
100 % seguro
(nada) [prueba] *uno*
la número 3, la de $20.000
jajaja
eh este pues
L
echo "h cuenta: dichas $n, reinicios $C"
echo "--- FIN DEL 210 ---"
$ADB shell dumpsys activity exit-info $QUIEN | grep -E "reason=" | sed "s/^ */CIERRE /" | cut -c1-260 | head -40; echo "CIERRES de más: $($ADB shell dumpsys activity exit-info $QUIEN | grep "process=$QUIEN reason=" | grep -vcE "USER REQUESTED|PACKAGE UPDATED")"
