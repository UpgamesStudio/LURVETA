# Tramo 26 (0.7, láminas 15-1 y 15-2): «¿cómo me organizo hoy?». Con un calendario de verdad en el celular de prueba, a las 7 y pico de la
# mañana: arma el día, lo cambia hablando, con el «sí» deja recordatorios, y si la reunión se corre avisa una vez y pregunta.
PERMISOS="READ_CALENDAR WRITE_CALENDAR"
preparar
P='panel: |panel: dice|panel: página|panel: hoja|dia: |fin ok|paso:|prueba: día|recordatorios: '
# La hora del celular, por su zona: que allá sean las 7 y pico
X=$(( 10#$(date -u +%H) - 7 )); [ $X -gt 12 ] && X=$((X-24)); Z="Etc/GMT$([ $X -ge 0 ] && echo "+$X" || echo "$X")"
$ADB shell cmd alarm set-timezone "$Z" > /dev/null 2>&1; $ADB shell setprop persist.sys.timezone "$Z" > /dev/null 2>&1 || true; sleep 2
echo "hora del celular: $($ADB shell date '+%H:%M %Z' | tr -d '\r')"
CERO=$(( ( ( $(date +%s) - X*3600 ) / 86400 ) * 86400 + X*3600 ))      # la medianoche de allá
ms() { echo $(( ( CERO + $1*3600 + ${2:-0}*60 ) * 1000 )); }
AC='caller_is_syncadapter=true&account_name=prueba&account_type=LOCAL'
$ADB shell "content insert --uri 'content://com.android.calendar/calendars?$AC' --bind account_name:s:prueba --bind account_type:s:LOCAL --bind name:s:Prueba --bind calendar_displayName:s:Prueba --bind calendar_color:i:255 --bind calendar_access_level:i:700 --bind ownerAccount:s:prueba --bind visible:i:1 --bind sync_events:i:1" || true
CAL=$($ADB shell "content query --uri content://com.android.calendar/calendars --projection _id:account_name" | grep 'account_name=prueba' | sed -E 's/.*_id=([0-9]+).*/\1/' | tail -n 1 | tr -d '\r')
evento() { $ADB shell "content insert --uri content://com.android.calendar/events --bind calendar_id:i:$CAL --bind title:s:'$1' --bind dtstart:l:$2 --bind dtend:l:$3 --bind eventTimezone:s:$Z"; }
evento 'Reunión con Laura' "$(ms 9)" "$(ms 10)"; evento 'Recoger el paquete' "$(ms 17)" "$(ms 17 30)"
REU=$($ADB shell "content query --uri content://com.android.calendar/events --projection _id:title" | grep 'Laura' | sed -E 's/.*_id=([0-9]+).*/\1/' | tail -n 1 | tr -d '\r')
echo "calendario $CAL, reunión $REU"; eventos() { $ADB shell "content query --uri content://com.android.calendar/events --projection title:dtstart" | tr -d '\r' | sort | md5sum | cut -c1-8; }
gancho "--es dia_borrar 1" 1; gancho "--es oido_prueba 1" 1; $ADB shell input keyevent 3; sleep 2; $ADB logcat -c || true
echo "=== 0.7 TU DIA ARMADO ==="

# 1. Un pendiente sin hora, y el recordatorio de las 2
decir 'nexa recuerdame pagar la luz hoy a las 2 de la tarde' 1; espera_n 'recordatorios: guardado uno' 1 25; gancho "--es oido 'gracias'" 3
decir 'nexa anota de pendiente entregar la portada' 1; espera_n 'dia: pendientes, van 1' 1 25; gancho "--es oido 'gracias'" 3
A=$(eventos)
# 2. «¿Cómo me organizo hoy?»: la lámina 15-1. Sin el «sí» no guarda nada
decir 'nexa como me organizo hoy' 1; espera_n 'panel: página «tu día»' 1 25; sleep 3; foto e26-01-armado; gancho "--es dia_estado 1" 1
gancho "--es oido 'mejor no'" 3; gancho "--es dia_estado 1" 1; gancho "--es oido 'gracias'" 3
marca 'ARMADO' "$P" 40

# 3. Se cambia hablando, y con el «sí» queda
decir 'nexa ayudame a organizar mi dia que tambien tengo que lavar el carro' 1; espera_n '¿Lo dejo así?' 1 25; sleep 1
gancho "--es oido 'cambiar algo'" 1; espera_n '¿Qué cambio?' 1 20
gancho "--es oido 'quita lavar el carro'" 1; espera_n 'Listo, lo quité' 1 20
gancho "--es oido 'mueve la reunión con laura para las 3'" 1; espera_n 'no lo muevo' 1 20; sleep 1
gancho "--es oido 'sí, así'" 1; espera_n 'dia: aceptado' 1 25; sleep 2; gancho "--es dia_estado 1" 1; gancho "--es oido 'gracias'" 3
echo "calendario sin tocar: $([ "$(eventos)" = "$A" ] && echo sí || echo no)"
marca 'CON EL SI' "$P" 60

# 4a. Así quedó: la reunión a las 9 y la portada a las 2 y media
decir 'nexa muestrame mi dia armado' 1; espera_n 'panel: página «tu día»' 1 25; sleep 3; foto e26-02-aceptado; gancho "--es oido 'listo'" 3; marca 'ACEPTADO' "$P" 40
# 4b. La reunión se corre pero no choca con nada (de 11 a 12): no dice nada
$ADB shell "content update --uri content://com.android.calendar/events/$REU --bind dtstart:l:$(ms 11) --bind dtend:l:$(ms 12)"; sleep 15
echo "avisos sin choque: $($ADB logcat -d -s ManosNexa | grep -cE 'algo se corrió|se corrió\.')"; marca 'SIN CHOQUE' "$P" 40

# 4c. La reunión se corre: avisa una vez, pregunta y con el «sí» pasa lo suyo (lámina 15-2). Ahora va de 10 a 3 de la tarde: choca de verdad con la portada de las 2 y media y con pagar la luz de las 2, que era un recordatorio suyo: las dos en una sola pregunta
$ADB shell "content update --uri content://com.android.calendar/events/$REU --bind dtstart:l:$(ms 10) --bind dtend:l:$(ms 15)"
espera_n 'dia: algo se corrió' 1 40; espera_n 'panel: dice «La reunión se corrió' 1 30; sleep 3; foto e26-03-se-corrio
espera_n 'panel: escuchando' 1 40; echo "oye la respuesta sin «nexa»: $($ADB logcat -d -s ManosNexa | sed -n '/panel: dice «La reunión se corrió/,$p' | grep -c 'panel: escuchando')"
gancho "--es oido 'sí, pásalas'" 1; espera_n 'dia: movido' 2 20; espera_n 'fin ok' 1 10; sleep 2; foto e26-03b-movidas; gancho "--es oido 'gracias'" 3
$ADB shell "content update --uri content://com.android.calendar/events/$REU --bind description:s:nota"; sleep 8
echo "veces que avisó: $($ADB logcat -d -s ManosNexa | grep -c 'panel: dice «La reunión se corrió')"
marca 'SE CORRIO' "$P" 40

# 5. Verlo, quitarlo, y lo que no es de esto
decir 'nexa muestrame mi dia armado' 1; espera_n 'panel: página «tu día»' 1 25; sleep 3; foto e26-04-mi-dia; gancho "--es oido 'listo'" 3
decir 'nexa borra el plan de hoy' 1; espera_n 'dia: quitado' 1 20; gancho "--es dia_estado 1" 1; gancho "--es oido 'gracias'" 3
decir 'nexa mis pendientes' 1; espera_n 'fin ok' 1 20; sleep 2; gancho "--es oido 'gracias'" 3
decir 'nexa donde me cabe ir al banco' 1; espera_n 'te propongo' 1 25; sleep 1; gancho "--es oido 'dale'" 1; espera_n 'dia: aceptado' 1 20; gancho "--es oido 'gracias'" 3
marca 'VER Y QUITAR' "$P" 60

# 6. Con el día ya aceptado, sacar una sola cosa: se va del día y su recordatorio también, sin preguntarle a la IA. Lo que es con otra persona no se quita
gancho "--es dia_estado 1" 1
decir 'nexa quita ir al banco de mi dia' 1; espera_n 'dia: sacada una' 1 20; gancho "--es dia_estado 1" 1; gancho "--es oido 'gracias'" 3
decir 'nexa quita la reunion con laura de mi dia' 1; espera_n 'no lo quito yo' 1 20; gancho "--es oido 'gracias'" 3
decir 'nexa muestrame mi dia armado' 1; espera_n 'panel: página «tu día»' 1 25; sleep 3; foto e26-05-sin-banco; gancho "--es oido 'listo'" 3
decir 'nexa ya no voy a entregar la portada hoy' 1; espera_n 'dia: sacada una' 2 20; gancho "--es dia_estado 1" 1; gancho "--es oido 'gracias'" 3
marca 'SACAR UNA' "$P" 60
$ADB shell "content delete --uri 'content://com.android.calendar/calendars/$CAL?$AC'" > /dev/null 2>&1 || true; gancho "--es dia_borrar 1" 1
