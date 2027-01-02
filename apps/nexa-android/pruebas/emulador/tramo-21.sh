# Tramo 21 (0.7, lámina 14): los encargos largos que siguen con el celular apagado. La casa es simulada (servidor-prueba.cjs).
preparar
P='paso:|fin ok|panel: dice|panel: página|panel: hoja|panel: callada|conversación: cerrada|encargos:|privado:|desbloqueo:'
casa() { curl -s -H "Authorization: Bearer prueba" "http://localhost:8787/prueba?$1" > /dev/null; }
mira() { $ADB shell cmd jobscheduler run -f com.lurveta.nexa 7321 > /dev/null 2>&1 || true; sleep "${1:-3}"; }
gancho "--es oido_prueba 1" 1
$ADB shell pm grant com.lurveta.nexa android.permission.POST_NOTIFICATIONS > /dev/null 2>&1 || true
$ADB shell input keyevent 3; sleep 2
$ADB logcat -c || true
echo "=== 0.7 TUS ENCARGOS ==="

# 1. Sin la casa encendida no se promete nada: ofrece buscarlo en el momento
casa 'casa=no'
decir 'nexa buscame tres portatiles baratos y me avisas' 1
espera_n 'panel: dice «Todavía no puedo seguir con el celular apagado' 1 25
gancho "--es oido 'sí'" 1; espera_n 'panel: dice «Lurveta es una plataforma' 1 25; sleep 2; gancho "--es oido 'gracias'" 4
marca 'SIN LA CASA' "$P" 30; $ADB logcat -c || true

# 2. Con un plan que no los trae: lo dice una vez y lo busca ya, gratis
casa 'casa=gratis'
decir 'nexa buscame tres portatiles baratos y me avisas' 1
espera_n 'panel: dice «Eso es un encargo largo' 1 25; sleep 1; foto e21-05-plan
gancho "--es oido 'búscalo ahora'" 1; espera_n 'panel: dice «Lurveta es una plataforma' 1 25; sleep 2; gancho "--es oido 'gracias'" 4
marca 'SIN PLAN' "$P" 30; $ADB logcat -c || true

# 3. Con Avanzado: lo repite, lo corrige hablando y lo empieza. Un «no» no deja nada
casa 'casa=si'
decir 'nexa averigua que papeles piden para el pasaporte y me avisas' 1
espera_n 'panel: dice «Averiguo qué papeles' 1 25; gancho "--es oido 'mejor no'" 3; gancho "--es oido 'gracias'" 3
decir 'nexa buscame tres portatiles de menos de tres millones y me avisas' 1
espera_n 'panel: dice «Te busco tres portatiles de menos de \$3.000.000' 1 25
gancho "--es oido 'cambiar algo'" 1; espera_n 'panel: dice «¿Qué le cambio' 1 25
gancho "--es oido 'de menos de dos millones y medio'" 1
espera_n 'panel: dice «Te busco tres portatiles de menos de \$2.500.000' 1 25; sleep 1; foto e21-01-encarga
gancho "--es oido 'sí, empieza'" 1
espera_n 'panel: dice «Listo, ya lo empecé' 1 25; gancho "--es oido 'gracias'" 3
echo "encargos en el servidor: $(curl -s -H 'Authorization: Bearer prueba' http://localhost:8787/casa/encargos | grep -o '"id"' | wc -l)"
echo "trabajo programado: $($ADB shell dumpsys jobscheduler | grep -c 'com.lurveta.nexa/.EncargosNexa')"
marca 'SE ENCARGA' "$P" 60; $ADB logcat -c || true

# 4. ¿Cómo va? El paso, lo que lleva y el tope. Pausar y seguir
casa 'encargo=avanza'
decir 'nexa como vas con el encargo' 1
espera_n 'panel: dice «Sigo con el de tres portatiles. Voy en mirar precios en seis tiendas: voy por la cuarta' 1 25; sleep 1; foto e21-02-voy
gancho "--es oido 'pausa el encargo'" 1; espera_n 'panel: dice «Listo, dejé en pausa' 1 25
gancho "--es oido 'sigue con el encargo'" 1; espera_n 'panel: dice «Listo, sigo con el de' 1 25; gancho "--es oido 'gracias'" 3
marca 'COMO VA' "$P" 40; $ADB logcat -c || true

# 5. Termina con el celular bloqueado: el aviso no dice de qué trata, y lo cuenta al desbloquear
$ADB shell locksettings set-pin 1234 > /dev/null 2>&1; $ADB shell input keyevent 223; sleep 3
casa 'encargo=avanza'; casa 'encargo=termina'; casa 'encargo=otros'
mira 5
$ADB shell dumpsys notification --noredact > "$RUNNER_TEMP/notas.txt" 2>/dev/null || true
echo "avisos del encargo: $(grep -c 'Terminé un encargo' "$RUNNER_TEMP/notas.txt")"
echo "versión para la pantalla bloqueada: $(grep -c 'Desbloquea para verlo\|publicNotification' "$RUNNER_TEMP/notas.txt")"
echo "dicho con el celular bloqueado: $($ADB logcat -d -s ManosNexa | grep -c 'panel: dice «Terminé un encargo')"
abre_pin() {      # escribe el PIN en el teclado de Android hasta que el celular quede abierto de verdad
  for i in 1 2 3 4 5; do
    # Si Nexa ya dejó el teclado del PIN delante, se escribe ahí; si no, se despierta y se abre
    if [ "${puesto:-}" != si ] || [ $i -gt 1 ]; then $ADB shell input keyevent 224; sleep 1; $ADB shell wm dismiss-keyguard; sleep 3; for d in 1 2 3 4 5 6 7 8; do $ADB shell input keyevent 67; done; fi; foto "e21-pin${puesto:+-ella}-$i"
    # Con las teclas o, si el Android de prueba no las tomó, tocando los números como lo haría la persona
    if [ $((i%2)) -eq 1 ]; then $ADB shell input text 1234; sleep 1; $ADB shell input keyevent 66; else for t in "266 1148" "540 1148" "814 1148" "266 1400"; do $ADB shell input tap $t; done; foto "e21-puesto${puesto:+-ella}-$i"; $ADB shell input tap 814 1901; fi; sleep 4
    $ADB shell dumpsys window | grep -q 'mDreamingLockscreen=true\|isKeyguardShowing=true' || { echo "abierto al intento $i"; return; }
  done; echo "no abrió"; $ADB shell dumpsys window | grep -E "mCurrentFocus|mFocusedApp|isKeyguardShowing|mDreamingLockscreen" | head -4
}
abre_pin; espera_n 'panel: dice «Terminé un encargo' 1 30; sleep 2; gancho "--es oido 'gracias'" 3
# Con el celular bloqueado se lo pide: no lo lee, pide el PIN, y si la persona lo pone ella misma, sigue y no insiste
$ADB shell input keyevent 223; sleep 3; decir 'nexa leeme el encargo' 1; espera_n 'Dime tu PIN' 1 25; espera_n 'No alcancé a oír el PIN' 1 25; sleep 2; puesto=si
echo "leído con el celular bloqueado: $($ADB logcat -d -s ManosNexa | grep -c 'encargo leído\|Modelo C es el más')"
abre_pin; espera_n 'encargo leído' 1 30; sleep 4; gancho "--es oido 'gracias'" 3
echo "insistió en el PIN: $($ADB logcat -d -s ManosNexa | grep -c 'panel: dice «Ese PIN no entró')"
$ADB shell locksettings clear --old 1234 > /dev/null 2>&1; sleep 1; $ADB shell input keyevent 3; sleep 1
marca 'TERMINA BLOQUEADO' "$P" 40; $ADB logcat -c || true

# 6. Lo que trajo: la tabla, leída en voz alta, y los demás
decir 'nexa muestrame mis encargos' 1
espera_n 'panel: dice «Ya está el de tres portatiles' 1 25; sleep 1; foto e21-03-listo
gancho "--es oido 'léemela'" 1; sleep 6
gancho "--es oido 'gracias'" 3
marca 'LO QUE TRAJO' "$P" 40; $ADB logcat -c || true

# 7. Borrar pregunta antes; con un «no» no borra
decir 'nexa borra el encargo' 1; espera_n 'panel: dice «¿Borro el de' 1 25; gancho "--es oido 'no'" 3
echo "después del no: $(curl -s -H 'Authorization: Bearer prueba' http://localhost:8787/casa/encargos | grep -o '"id"' | wc -l)"
decir 'nexa borra el encargo' 1; espera_n 'panel: dice «¿Borro el de' 2 25; gancho "--es oido 'sí'" 1; espera_n 'panel: dice «Listo, lo borré' 1 25; gancho "--es oido 'gracias'" 3
echo "después del sí: $(curl -s -H 'Authorization: Bearer prueba' http://localhost:8787/casa/encargos | grep -o '"id"' | wc -l)"
decir 'nexa buscame un portatil y lo compras y me avisas' 1; espera_n 'mover plata lo haces tú' 1 25; gancho "--es oido 'gracias'" 3
marca 'BORRAR' "$P" 60; $ADB logcat -c || true
