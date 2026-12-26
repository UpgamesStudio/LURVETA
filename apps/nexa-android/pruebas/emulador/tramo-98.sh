# Tramo 98 (pruebas independientes, filas 1, 10, 21, 24 y 27): a su hora de verdad. Los tramos 16, 19 y 23 fuerzan la hora con un
# gancho; aquí se deja todo pedido hablando, se reinicia el celular entero y se mueve el reloj: tiene que sonar solo, con su alarma.
preparar
P='paso:|fin ok|panel: dice|panel: página|panel: hoja|creador:|recordatorios:|automáticas:|programada:|luego:|prueba: (repite|día|para|autom)'
listo98() { gancho "--es oido_prueba 1" 1; gancho "--es alma no" 1; $ADB shell "settings put global auto_time 0; settings put system screen_brightness_mode 0; settings put system screen_brightness 200; locksettings set-disabled true" > /dev/null 2>&1; }
listo98; en_bogota; $ADB logcat -c || true
# El permiso del brillo se da como lo daría la persona, en la pantalla de Android, para ver si aguanta el reinicio
permiso() { $ADB shell appops get com.lurveta.nexa WRITE_SETTINGS | tr -d '\r' | head -1; }
$ADB shell appops set com.lurveta.nexa WRITE_SETTINGS default; $ADB shell am start -W -a android.settings.action.MANAGE_WRITE_SETTINGS -d package:com.lurveta.nexa > /dev/null 2>&1; sleep 4
echo "permiso del brillo, quitado: $(permiso)"; $ADB shell input tap 540 1158; sleep 3; foto e98-0-permiso; echo "permiso del brillo, dado en la pantalla: $(permiso)"; $ADB shell input keyevent 3; sleep 1; $ADB logcat -c || true
fecha() { $ADB shell date "+%Y-%m-%d_%H:%M:%S" | tr -d '\r'; }
echo "=== A SU HORA DE VERDAD ==="; echo "al empezar: $(fecha)"
# Las fechas de abajo son del domingo 27 de diciembre de 2026 en adelante: más tarde de las 9 de la noche del 26 los saltos irían hacia atrás
[ "$($ADB shell date +%m%d%H | tr -d '\r')" -le 122621 ] || echo "OJO: el reloj ya pasó del 26 a las 9 de la noche; hay que correr las fechas de este tramo"
pide98() { decir "nexa $1" 1; espera_n "$2" "${3:-1}" 30; [ -n "$4" ] && { oye_ya 25; gancho "--es oido '$4'" 1; espera_n "$5" 1 30; }; gancho "--es oido 'gracias'" 3; }
pide98 'el 24 me toca lo de railway acuerdame siempre' 'panel: dice «Listo'
pide98 'recuerdame pagar la luz el ultimo dia de cada mes' 'panel: dice «Listo' 2
pide98 'todos los dias a las 8 de la noche dime como me fue en lurveta' 'panel: dice «Listo, todos'
pide98 'los domingos a las 6 de la tarde dame el informe de lurveta' 'panel: dice «Listo, los domingos'
pide98 'todos los dias a las 6 de la mañana baja el brillo' '¿La guardo' 1 'sí' 'panel: dice «Listo, la guardé'
$ADB shell appops set com.lurveta.nexa MANAGE_EXTERNAL_STORAGE allow || true
$ADB shell "dd if=/dev/urandom of=/sdcard/Download/musica.apk bs=1024 count=300" > /dev/null 2>&1 || true
pide98 'publica musica.apk en dos horas y ponle Musicor' '¿Lo dejo listo para' 1 'dale' 'panel: dice «Listo, dejo «Musicor» para'
T0=$($ADB shell date +%s | tr -d '\r')
gancho "--es rec_proximos 1" 1; gancho "--es creador_horas 1" 1; gancho "--es luego_estado 1" 1
marca 'LO QUE DEJÓ PEDIDO' "$P" 80

echo "permiso del brillo, antes de reiniciar: $(permiso)"
reinicio_real
gancho "--es rec_proximos 1" 1; gancho "--es creador_horas 1" 1; gancho "--es luego_estado 1" 1
marca 'TRAS REINICIAR' "$P" 40
echo "alarmas puestas por Nexa tras reiniciar: $($ADB shell dumpsys alarm | grep -cE "tag=.*com.lurveta.nexa")"
echo "permiso del brillo, tras reiniciar: $(permiso)"; $ADB shell appops set com.lurveta.nexa WRITE_SETTINGS allow; echo "permiso del brillo, para la rutina: $(permiso)"
listo98; $ADB shell input keyevent 3

# salta TITULO 'cuándo (segundos o fecha)' 'patrón' foto: pone el reloj unos 30 s antes y espera a que pase solo
salta() {
  $ADB logcat -c || true; $ADB shell "input keyevent 224; input keyevent 82; date $2" > /dev/null 2>&1; echo "reloj en: $(fecha)"
  espera_n "$3" 1 130; echo "pasó o se acabó la espera: $(fecha)"; sleep 3; foto "e98-$4"; oye_ya 25; echo "brillo: $($ADB shell settings get system screen_brightness | tr -d '\r')"
  marca "$1" "$P" 40; gancho "--es oido '${5:-no}'" 2; gancho "--es oido 'gracias'" 3; $ADB shell settings put system screen_brightness 200
}
salta 'PUBLICAR A SU HORA' "@$((T0 + 7060))" '¿Publico «Musicor»' 1-publicar
salta 'TU DIA A SU HORA' "$($ADB shell date +%m%d | tr -d '\r')19592026.30" 'panel: dice «Hoy llevas' 2-dia
salta 'INFORME DEL DOMINGO' "122717592026.30" 'panel: dice «Tu mejor día' 3-informe
salta 'RUTINA A LAS 6' "122805592026.30" 'paso: Bajé el brillo' 4-rutina
# La misma, al otro día y sin el permiso del brillo: corre sola, así que no abre pantallas; deja un aviso
$ADB shell appops set com.lurveta.nexa WRITE_SETTINGS deny; echo "permiso del brillo, para la que va sin él: $(permiso)"
salta 'RUTINA SIN PERMISO' "122905592026.30" 'fin ok=' 4b-sin-permiso
echo "sin permiso, delante: $($ADB shell dumpsys window | grep -m1 -o 'mCurrentFocus.*' | tr -d '\r'), brillo $($ADB shell settings get system screen_brightness | tr -d '\r')"
echo "sin permiso, avisos de Nexa: $($ADB shell dumpsys notification --noredact | awk '/NotificationRecord\(/{n=($0 ~ /pkg=com.lurveta.nexa/)} n && /android\.(title|text|bigText)=/' | tr -s ' ' | tr '\n' ' ' | cut -c1-500)"
$ADB shell "appops set com.lurveta.nexa WRITE_SETTINGS allow; input keyevent 3" > /dev/null 2>&1; sleep 2
salta 'ULTIMO DIA DE DICIEMBRE' "123108592026.30" 'panel: dice «Recordatorio.*luz' 5-luz 'ya lo pagué'
salta 'EL 24 DE ENERO' "012408592027.30" 'panel: dice «Recordatorio.*railway' 6-railway 'ya lo pagué'
# sin saltarse ninguno: un celular prendido pasa por el 31 de enero y el 24 de febrero antes del 28
gancho "--es oido 'listo'" 3
salta 'EL 31 DE ENERO' "013108592027.30" 'panel: dice «Recordatorio.*luz' 7-enero 'ya lo pagué'
salta 'EL 24 DE FEBRERO' "022408592027.30" 'panel: dice «Recordatorio.*railway' 7-railway 'ya lo pagué'
salta 'ULTIMO DIA DE FEBRERO' "022808592027.30" 'panel: dice «Recordatorio.*luz' 8-febrero
echo "=== fin del tramo 98 ==="
