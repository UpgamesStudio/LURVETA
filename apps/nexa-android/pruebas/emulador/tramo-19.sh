# Tramo 19 (0.7): lo que Nexa hace sola. Se crea hablando, lo dice antes de hacerlo, se frena con «espera», y escribir pregunta siempre.
preparar
P='paso:|fin ok|panel: dice|panel: página|panel: hoja|conversación: cerrada|automáticas:|programada:|prueba: automática'
$ADB shell pm grant com.lurveta.nexa android.permission.ACCESS_FINE_LOCATION || true
$ADB shell pm grant com.lurveta.nexa android.permission.ACCESS_BACKGROUND_LOCATION || true
$ADB shell appops set com.lurveta.nexa WRITE_SETTINGS allow || true
$ADB shell settings put system screen_brightness_mode 0; $ADB shell settings put system screen_brightness 200
gancho "--es oido_prueba 1" 1
$ADB shell input keyevent 3; sleep 2
$ADB logcat -c || true
echo "=== 0.7 LO QUE HACE SOLA ==="

# 1. Se crea hablando: repite lo que entendió y la guarda con el «sí»
decir 'nexa cuando conecte los audifonos baja el brillo y prende la linterna' 1
espera_n 'panel: dice «Al conectar los audífonos voy a bajar el brillo y encender la linterna. ¿La guardo' 1 25
sleep 1; foto e19-10-una-nueva
gancho "--es oido 'mejor sin la linterna'" 1
espera_n 'panel: dice «Al conectar los audífonos voy a bajar el brillo. ¿La guardo' 1 25
# «Cambiar algo» pregunta qué, y otro momento cambia el cuándo sin perder lo demás
gancho "--es oido 'cambiar algo'" 1
espera_n 'panel: dice «¿Qué le cambio' 1 25
gancho "--es oido 'mejor cuando me quite los audífonos'" 1
espera_n 'panel: dice «Al quitar los audífonos voy a bajar el brillo. ¿La guardo' 1 25
gancho "--es oido 'mejor cuando conecte los audífonos'" 1
espera_n 'panel: dice «Al conectar los audífonos voy a bajar el brillo. ¿La guardo' 2 25
gancho "--es oido 'sí'" 1
espera_n 'panel: dice «Listo, la guardé' 1 25
gancho "--es oido 'gracias'" 3
# Con un «no» no queda nada
decir 'nexa prende la linterna cuando me suba al carro' 1
espera_n 'panel: dice «En el carro voy a encender la linterna' 1 25
gancho "--es oido 'no'" 4
gancho "--es auto_estado 1" 1
foto e19-01-crear
# La conversación la cierra la persona. Si se cerraba sola por silencio justo antes del aviso de los audífonos, el «espera» de la prueba
# llegaba con el número de esa conversación cerrada y se descartaba; en un celular, lo que se dice abre siempre una escucha nueva
gancho "--es oido 'gracias'" 3
marca 'SE CREA HABLANDO' "$P" 40; $ADB logcat -c || true

# 2. Se conectan: lo dice, y con «espera» no lo hace. La siguiente vez sí
antes="$($ADB shell settings get system screen_brightness | tr -d '\r')"
espera_n 'conversación: cerrada' 1 20; sleep 2      # con la charla anterior abierta Nexa lo deja para después, y está bien
gancho "--es auto_audio 'cable|Audifonos|1'" 1
espera_n 'panel: dice «Conectaste los audífonos: voy a bajar el brillo' 1 30; oye_ya 24
echo "digo espera: $($ADB shell date +%H:%M:%S | tr -d '\r')"; gancho "--es oido 'espera'" 8
echo "brillo con espera: $antes $($ADB shell settings get system screen_brightness | tr -d '\r')"
gancho "--es oido 'gracias'" 2
marca 'ESPERA' "$P" 30; $ADB logcat -c || true
sleep 68      # un minuto entre una y otra, contado desde que se frenó
gancho "--es auto_audio 'cable|Audifonos|1'" 1
espera_n 'panel: dice «Conectaste los audífonos: voy a bajar el brillo' 1 30; foto e19-11-arranca
espera_n 'programada: la hago ahora' 1 40; sleep 4
echo "brillo sin frenar: $antes $($ADB shell settings get system screen_brightness | tr -d '\r')"
marca 'AUDIFONOS' "$P" 30; $ADB logcat -c || true

# 3. Llegar a un lugar: solo al llegar de verdad, y «la próxima vez» es una sola
gancho "--es ubica_prueba '4.598100,-74.076100,12'" 1
decir 'nexa mi casa es aquí' 8
decir 'nexa cuando llegue a casa recuerdame sacar la basura' 1
espera_n 'panel: dice «La próxima vez que llegues a la casa voy a recordarte: sacar la basura' 1 25
gancho "--es oido 'sí'" 1
espera_n 'panel: dice «Listo, la guardé' 1 25
gancho "--es oido 'gracias'" 3
gancho "--es auto_lugar 1" 2
echo "estando ya en casa: $($ADB logcat -d -s ManosNexa | grep -c 'automáticas: toca')"
gancho "--es ubica_prueba '4.638100,-74.076100,12'" 1; gancho "--es auto_lugar 1" 2
gancho "--es ubica_prueba '4.598200,-74.076100,12'" 1; gancho "--es auto_lugar 1" 1
espera_n 'panel: dice «Llegaste a la casa. Sacar la basura' 1 25; foto e19-02-llegar
gancho "--es oido 'gracias'" 2
gancho "--es ubica_prueba '4.638100,-74.076100,12'" 1; gancho "--es auto_lugar 1" 2
gancho "--es ubica_prueba '4.598200,-74.076100,12'" 1; gancho "--es auto_lugar 1" 5
echo "veces que lo dijo: $($ADB logcat -d -s ManosNexa | grep -c 'panel: dice «Llegaste a la casa')"
marca 'LLEGAR' "$P" 60; $ADB logcat -c || true

# 4. Escribir pregunta cada vez: con «no», nada sale; con «sí», sale
decir 'nexa cada vez que salga de la casa escribele a Nati que ya voy' 1
espera_n 'Te pregunto cada vez antes de escribir' 1 25
gancho "--es oido 'sí'" 1
espera_n 'panel: dice «Listo, la guardé' 1 25
gancho "--es oido 'gracias'" 3
gancho "--es ubica_prueba '4.638100,-74.076100,12'" 1; gancho "--es auto_lugar 1" 1
espera_n 'panel: dice «Saliste de la casa. ¿Le escribo a Nati' 1 25; sleep 1; foto e19-12-pregunta; oye_ya 16
echo "envíos sin contestar: $($ADB logcat -d -s ManosNexa | grep -c 'paso: whatsapp\|enviado y comprobado')"
gancho "--es oido 'no'" 5
echo "a secas, tomó el no: $($ADB logcat -d -s ManosNexa | grep -c 'Listo, esta vez no')"
if ! $ADB logcat -d -s ManosNexa | grep -q 'Listo, esta vez no'; then decir 'nexa no' 5; echo "con nexa delante, tomó el no: $($ADB logcat -d -s ManosNexa | grep -c 'Listo, esta vez no')"; fi
timeout 20 $ADB logcat -d -s ManosNexa | grep -iE 'panel:|conversación' | tail -n 14 || true
echo "envíos con no: $($ADB logcat -d -s ManosNexa | grep -c 'paso: whatsapp\|enviado y comprobado')"
gancho "--es oido 'gracias'" 2
marca 'PREGUNTA SIEMPRE' "$P" 50; $ADB logcat -c || true

# 5. El carro: pregunta una vez si ese bluetooth es el suyo, y se acuerda
decir 'nexa cuando me suba al carro sube el brillo' 1
espera_n '¿La guardo' 1 25
gancho "--es oido 'sí'" 1
espera_n 'panel: dice «Listo, la guardé. La próxima vez que se conecte al bluetooth del carro' 1 25
gancho "--es oido 'gracias'" 3
gancho "--es auto_audio 'bluetooth|Toyota Corolla|1'" 1
espera_n 'panel: dice «Se conectó «Toyota Corolla». ¿Es tu carro' 1 25; sleep 1; foto e19-14-es-tu-carro; oye_ya 16
echo "carro, digo sí a secas: $($ADB shell date +%H:%M:%S | tr -d '\r')"; gancho "--es oido 'sí'" 4; foto e19-15-tras-el-si
echo "carro, lo tomó a secas: $($ADB logcat -d -s ManosNexa | grep -c 'paso: Listo, ya lo conozco')"
if ! $ADB logcat -d -s ManosNexa | grep -q 'paso: Listo, ya lo conozco'; then echo "carro, digo nexa sí"; decir 'nexa sí' 4; fi
echo "carro, lo tomó al final: $($ADB logcat -d -s ManosNexa | grep -c 'paso: Listo, ya lo conozco')"
timeout 20 $ADB logcat -d -s ManosNexa | grep -iE 'panel:|conversación|automáticas' | tail -n 25 || true
espera_n 'panel: dice «Estás en el carro: voy a subir el brillo' 1 40
espera_n 'programada: la hago ahora' 1 30; sleep 3
gancho "--es auto_audio 'bluetooth|Toyota Corolla|0'" 3
marca 'CARRO' "$P" 40; $ADB logcat -c || true

# 6. Al dormir: de noche y al ponerlo a cargar, revisa la alarma. De día no
decir 'nexa pon una alarma a las 6 de la mañana' 6; gancho "--es oido 'gracias'" 2; $ADB shell input keyevent 3; sleep 1
$ADB shell cmd notification allow_listener com.lurveta.nexa/com.lurveta.nexa.MensajesNexa || true
decir 'nexa al dormir silencia el celular baja el brillo y revisa que haya alarma y que este cargando' 1
espera_n '¿La guardo' 1 25
gancho "--es oido 'sí'" 1
espera_n 'panel: dice «Listo, la guardé' 1 25
gancho "--es oido 'gracias'" 3
$ADB shell dumpsys battery unplug; sleep 2
gancho "--es auto_hora 15" 1; $ADB shell dumpsys battery set ac 1; sleep 6
echo "de día: $($ADB logcat -d -s ManosNexa | grep -c 'automáticas: toca (dormir')"
$ADB shell dumpsys battery unplug; sleep 2
gancho "--es auto_hora 22" 1; $ADB shell dumpsys battery set ac 1
espera_n 'panel: dice «Buenas noches: voy a .*revisar' 1 25
espera_n 'panel: dice «.*\(No tienes ninguna alarma puesta\|Tu alarma está puesta\)' 1 45; sleep 1; foto e19-13-buenas-noches; sleep 2
echo "timbre de noche: $($ADB shell settings get global mode_ringer | tr -d '\r')"
gancho "--es boton 'listo'" 2; gancho "--es oido 'gracias'" 2
# En la mañana, al desbloquear, Nexa quita el silencio que puso
gancho "--es auto_hora 7" 1; $ADB shell input keyevent 223; sleep 2; $ADB shell input keyevent 224; sleep 1; $ADB shell input keyevent 82; sleep 1; $ADB shell wm dismiss-keyguard; sleep 4
echo "timbre al despertar: $($ADB shell settings get global mode_ringer | tr -d '\r')"
gancho "--es auto_hora -1" 1; $ADB shell dumpsys battery reset; $ADB shell cmd audio set-ringer-mode NORMAL > /dev/null 2>&1 || true
marca 'DORMIR' "$P" 50; $ADB logcat -c || true

# 7. A una hora, con la alarma de verdad de Android
hora="$($ADB shell date -d "@$(( $($ADB shell date +%s | tr -d '\r') + 150 ))" +%H:%M | tr -d '\r')"
h="${hora%%:*}"; mi="${hora##*:}"; h=$((10#$h)); parte='de la mañana'; [ $h -ge 12 ] && parte='de la tarde'; [ $h -ge 19 ] && parte='de la noche'; h12=$(( h % 12 )); [ $h12 = 0 ] && h12=12
echo "hora pedida: $hora"
decir "nexa todos los días a las $h12:$mi $parte baja el brillo" 1
espera_n '¿La guardo' 1 25
gancho "--es oido 'sí'" 1
espera_n 'panel: dice «Listo, la guardé' 1 25
gancho "--es oido 'gracias'" 2
espera_n 'automáticas: toca (hora' 1 170
espera_n 'programada: la hago ahora' 1 40; sleep 3
marca 'A UNA HORA' "$P" 40; $ADB logcat -c || true

# 7b. Sin el permiso del brillo: lo que corre sola no abre ninguna pantalla, hace lo demás y lo cuenta; con el celular bloqueado, al desbloquear
delante_de() { $ADB shell dumpsys activity activities | grep -m1 -E 'topResumedActivity|mResumedActivity' | grep -oE '[a-z][a-zA-Z0-9_.]+/[A-Za-z0-9_.$]+' | head -1; }
decir 'nexa cuando me quite los audífonos baja el brillo y prende la linterna' 1; espera_n '¿La guardo' 1 25; gancho "--es oido 'sí'" 1; espera_n 'panel: dice «Listo, la guardé' 1 25; gancho "--es oido 'gracias'" 3
$ADB shell appops set com.lurveta.nexa WRITE_SETTINGS deny; $ADB shell input keyevent 3; sleep 2; $ADB logcat -c || true
gancho "--es auto_audio 'cable|Audifonos|0'" 1; espera_n 'me falta un permiso' 1 45; sleep 2; echo "sin permiso, delante: $(delante_de)"; foto e19-14-sin-permiso
echo "avisos de permiso: $($ADB shell dumpsys notification --noredact | grep -c 'android.title=String (Me falta un permiso)')"
gancho "--es oido 'gracias'" 2; decir 'nexa apaga la linterna' 4; gancho "--es oido 'gracias'" 2
marca 'SIN PERMISO' "$P" 40; $ADB logcat -c || true
$ADB shell input keyevent 223; sleep 60; gancho "--es auto_audio 'cable|Audifonos|1'" 1; espera_n 'fin ok' 1 45; sleep 3
echo "bloqueado, lo dijo ya: $($ADB logcat -d -s ManosNexa | grep -c 'panel: dice «No pude bajar el brillo')"
$ADB shell input keyevent 224; sleep 1; $ADB shell input keyevent 82; sleep 1; $ADB shell wm dismiss-keyguard; espera_n 'panel: dice «No pude bajar el brillo, me falta un permiso' 1 30; echo "sin permiso y bloqueado, delante: $(delante_de)"
gancho "--es oido 'gracias'" 2; $ADB shell appops set com.lurveta.nexa WRITE_SETTINGS allow
decir 'nexa ya no hagas nada cuando me quite los audífonos' 3; gancho "--es oido 'sí'" 2; gancho "--es oido 'gracias'" 2
marca 'SIN PERMISO BLOQUEADO' "$P" 40; $ADB logcat -c || true

# 8. Contarlas y borrar una
decir 'nexa que haces sola' 1
espera_n 'panel: dice «Hago' 1 25; foto e19-03-lista
gancho "--es oido 'borra la de los audífonos'" 1
espera_n 'panel: dice «Listo, borré la que hacía al conectar los audífonos' 1 25
gancho "--es oido 'gracias'" 3
gancho "--es auto_estado 1" 1
gancho "--es auto_audio 'cable|Audifonos|1'" 5
marca 'CONTAR Y BORRAR' "$P" 60
gancho "--es ubica_prueba ''" 1

# 9. «X no responde»: se congela una app de verdad y Android saca su aviso. Con un «sí» la cierra; sin respuesta no toca nada.
# No los Ajustes: Android les sigue mandando trabajo por detrás y los mata él solo, con el aviso, antes de que Nexa pueda tocarlo
$ADB logcat -c || true
$ADB shell settings put global hide_error_dialogs 0      # en el resto de la prueba esos avisos van escondidos
CONG=""; for a in com.google.android.deskclock com.android.deskclock com.google.android.contacts com.android.contacts com.google.android.calendar; do $ADB shell pm path $a 2> /dev/null | grep -q package: && { CONG=$a; break; }; done
CA=$($ADB shell cmd package resolve-activity --brief -a android.intent.action.MAIN -c android.intent.category.LAUNCHER $CONG | tr -d '\r' | tail -n 1)
$ADB shell am start -W -n "$CA" > /dev/null 2>&1; sleep 5; $ADB shell input tap 540 1700; sleep 2
echo "congelo $CONG"; $ADB shell "kill -STOP \$(pidof $CONG)"; sleep 1
# Un solo toque: cada `input` espera a que la app congelada conteste, y el segundo caía justo en «Cerrar app» del aviso de Android
timeout 3 $ADB shell input tap 500 900 || true
espera_n 'panel: dice «.* no responde. ¿La cierro?' 1 45; sleep 1; foto e19-05-no-responde
echo "aviso de Android a la vista: $($ADB shell dumpsys window windows | grep -c 'Application Not Responding')"
gancho "--es oido 'ciérrala'" 9; foto e19-06-cerrada
echo "la app sigue viva: $($ADB shell pidof $CONG | grep -c .)"; $ADB shell dumpsys activity exit-info $CONG | grep -m2 -E "reason=|description=" || true
marca 'NO RESPONDE' "$P|no responde:" 30
$ADB shell "kill -CONT \$(pidof $CONG)" > /dev/null 2>&1 || true
$ADB shell settings put global hide_error_dialogs 1 || true

# 10. Dentro de la app: va en el tramo 21, con las otras pantallas de la app
