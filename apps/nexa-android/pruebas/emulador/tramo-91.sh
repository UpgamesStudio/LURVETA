# Tramo 91 (pruebas independientes, fila 10): la rutina que toca mientras Nexa habla no se pierde. Antes esperaba 15 segundos una sola vez y se perdía
# sin avisar. Aquí Nexa lee un texto largo unos 45 segundos; en medio toca la rutina. Al terminar tiene que hacerse, o quedar un aviso que diga cuál.
preparar
P='paso:|fin ok|panel: dice|automáticas:|programada:|recordatorios:'
brillo91() { $ADB shell settings get system screen_brightness | tr -d '\r'; }
avisos91() { $ADB shell dumpsys notification --noredact | awk '/NotificationRecord\(/{n=($0 ~ /pkg=com.lurveta.nexa/)} n && /android\.(title|text|bigText)=/' | tr -s ' ' | tr '\n' ' ' | cut -c1-500; }
crea91() { decir "nexa $1" 1; espera_n '¿La guardo\|panel: dice «Listo\|La próxima vez\|voy a recordarte' 1 25; oye_ya 20; gancho "--es oido 'sí'" 1; espera_n 'guardé\|panel: dice «Listo' 1 20; gancho "--es oido 'gracias'" 3; }
# ocupa91: Nexa lee en voz alta y la charla sigue abierta. suelta91: cuánto duró de verdad ocupada, y se cierra como lo haría la persona
ocupa91() { $ADB shell "settings put system screen_brightness 200; input keyevent 224" > /dev/null 2>&1; gancho "--es abierta_ms 60000" 1; gancho "--es texto_falso largo" 4; $ADB logcat -c || true; decir 'nexa lee todo' 1; espera_n 'panel: dice' 1 30; T91=$(date +%s); }
suelta91() { while [ $(( $(date +%s) - T91 )) -lt 45 ]; do sleep 1; done; echo "$1, ocupada: $(( $(date +%s) - T91 )) s; durante ese rato, la rutina: hecha $($ADB logcat -d -s ManosNexa | grep -c 'automáticas: toca'), brillo $(brillo91)"; gancho "--es oido 'para'" 2; gancho "--es oido 'gracias'" 2; gancho "--es abierta_ms 0" 1; $ADB shell input keyevent 3; }
queda91() { local i; for i in $(seq 1 50); do $ADB logcat -d -s ManosNexa | grep -q "$2" && break; sleep 1; done; sleep 10; foto "e91-$3"; echo "$1, al terminar: veces $($ADB logcat -d -s ManosNexa | grep -c "$2"), brillo $(brillo91), avisos: $(avisos91)"; }
gancho "--es oido_prueba 1" 1; gancho "--es alma no" 1; gancho "--es auto_borrar 1" 1; en_bogota
$ADB shell "settings put global auto_time 0; settings put system screen_brightness_mode 0; appops set com.lurveta.nexa WRITE_SETTINGS allow; input keyevent 3" > /dev/null 2>&1; sleep 2; $ADB logcat -c || true
echo "=== LA RUTINA QUE TOCA MIENTRAS HABLA ==="
crea91 'cuando conecte los audifonos baja el brillo'; gancho "--es auto_estado 1" 1; marca 'LAS CREA' "$P|prueba: autom" 30

ocupa91; gancho "--es auto_audio 'cable|Audifonos|1'" 1; suelta91 'audífonos'; queda91 'audífonos' 'paso: Bajé el brillo' 1-audifonos; marca 'AUDIFONOS EN MEDIO' "$P" 60; gancho "--es oido 'gracias'" 2

# Se los quitó antes de que pudiera: ya no tiene sentido hacerla, y no la hace callada
sleep 64; ocupa91; gancho "--es auto_audio 'cable|Audifonos|1'" 6; gancho "--es auto_audio 'cable|Audifonos|0'" 1; suelta91 'se los quitó'; sleep 25; echo "se los quitó, al terminar: brillo $(brillo91), avisos: $(avisos91)"; marca 'SE LOS QUITO' "$P" 40

# La que solo recuerda algo
gancho "--es auto_borrar 1" 1; crea91 'cuando conecte los audifonos recuerdame tomar agua'; sleep 64; ocupa91; gancho "--es auto_audio 'cable|Audifonos|1'" 1; suelta91 'recuerda'; queda91 'recuerda' 'panel: dice «.*[Tt]omar agua' 2-recuerda; marca 'LA QUE RECUERDA' "$P" 60; gancho "--es oido 'gracias'" 2

# A una hora: el reloj llega a las 7 de la noche con Nexa hablando
gancho "--es auto_borrar 1" 1; crea91 'todos los dias a las 7 de la noche baja el brillo'; $ADB shell "date $($ADB shell date +%m%d | tr -d '\r')1858$($ADB shell date +%Y | tr -d '\r').10" > /dev/null 2>&1; sleep 3; ocupa91
$ADB shell "date $($ADB shell date +%m%d | tr -d '\r')1859$($ADB shell date +%Y | tr -d '\r').50" > /dev/null 2>&1; suelta91 'a una hora'; echo "reloj: $($ADB shell date +%H:%M:%S | tr -d '\r')"; queda91 'a una hora' 'paso: Bajé el brillo' 3-hora; marca 'A UNA HORA' "$P" 60
gancho "--es auto_borrar 1" 1; $ADB shell settings put global auto_time 1
echo "=== fin del tramo 91 ==="
