# Tramo 98 (pruebas independientes, filas 1, 10, 21, 24 y 27): a su hora de verdad. Los tramos 16, 19 y 23 fuerzan la hora con un
# gancho; aquí se deja todo pedido hablando, se reinicia el celular entero y se mueve el reloj: tiene que sonar solo, con su alarma.
preparar
P='paso:|fin ok|panel: dice|panel: página|panel: hoja|creador:|recordatorios:|automáticas:|programada:|luego:|prueba: (repite|día|para|autom)'
listo98() { gancho "--es oido_prueba 1" 1; gancho "--es alma no" 1; $ADB shell "settings put global auto_time 0; settings put system screen_brightness_mode 0; settings put system screen_brightness 200; locksettings set-disabled true" > /dev/null 2>&1; }
listo98; $ADB logcat -c || true
fecha() { $ADB shell date "+%Y-%m-%d_%H:%M:%S" | tr -d '\r'; }
echo "=== A SU HORA DE VERDAD ==="; echo "al empezar: $(fecha)"
pide98() { decir "nexa $1" 1; espera_n "$2" "${3:-1}" 30; [ -n "$4" ] && { gancho "--es oido '$4'" 1; espera_n "$5" 1 30; }; gancho "--es oido 'gracias'" 3; }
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

touch "$RUNNER_TEMP/apagando"; $ADB shell reboot > /dev/null 2>&1 || true; sleep 25
timeout 200 $ADB wait-for-device; timeout 300 bash -c 'until [ "$("$0" shell getprop sys.boot_completed 2>/dev/null | tr -d "\r")" = "1" ]; do sleep 4; done' "$ADB"
rm -f "$RUNNER_TEMP/apagando"; $ADB root > /dev/null 2>&1; sleep 6; timeout 60 $ADB wait-for-device; $ADB shell input keyevent 82; sleep 15
echo "reinició: $(fecha), accesibilidad: $($ADB shell settings get secure enabled_accessibility_services | tr -d '\r')"
gancho "--es rec_proximos 1" 1; gancho "--es creador_horas 1" 1; gancho "--es luego_estado 1" 1
marca 'TRAS REINICIAR' "$P" 40
echo "alarmas puestas por Nexa tras reiniciar: $($ADB shell dumpsys alarm | grep -cE "tag=.*com.lurveta.nexa")"
listo98; $ADB shell input keyevent 3

# salta TITULO 'cuándo (segundos o fecha)' 'patrón' foto: pone el reloj unos 30 s antes y espera a que pase solo
salta() {
  $ADB logcat -c || true; $ADB shell "input keyevent 224; input keyevent 82; date $2" > /dev/null 2>&1; echo "reloj en: $(fecha)"
  espera_n "$3" 1 130; echo "pasó o se acabó la espera: $(fecha)"; sleep 3; foto "e98-$4"; echo "brillo: $($ADB shell settings get system screen_brightness | tr -d '\r')"
  marca "$1" "$P" 40; gancho "--es oido '${5:-no}'" 2; gancho "--es oido 'gracias'" 3; $ADB shell settings put system screen_brightness 200
}
salta 'PUBLICAR A SU HORA' "@$((T0 + 7060))" '¿Publico «Musicor»' 1-publicar
salta 'TU DIA A SU HORA' "$($ADB shell date +%m%d | tr -d '\r')19592026.30" 'panel: dice «Hoy llevas' 2-dia
salta 'INFORME DEL DOMINGO' "122717592026.30" 'panel: dice «Tu mejor día' 3-informe
salta 'RUTINA A LAS 6' "122805592026.30" 'paso: Bajé el brillo' 4-rutina
salta 'ULTIMO DIA DE DICIEMBRE' "123108592026.30" 'panel: dice «Recordatorio.*luz' 5-luz 'ya lo pagué'
salta 'EL 24 DE ENERO' "012408592027.30" 'panel: dice «Recordatorio.*railway' 6-railway 'ya lo pagué'
# sin saltarse ninguno: un celular prendido pasa por el 31 de enero y el 24 de febrero antes del 28
gancho "--es oido 'listo'" 3
salta 'EL 31 DE ENERO' "013108592027.30" 'panel: dice «Recordatorio.*luz' 7-enero 'ya lo pagué'
salta 'EL 24 DE FEBRERO' "022408592027.30" 'panel: dice «Recordatorio.*railway' 7-railway 'ya lo pagué'
salta 'ULTIMO DIA DE FEBRERO' "022808592027.30" 'panel: dice «Recordatorio.*luz' 8-febrero
echo "=== fin del tramo 98 ==="
