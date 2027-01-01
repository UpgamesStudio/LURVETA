# Tramo 207 (pruebas independientes de la 0.7.2): mientras avisa una rutina le piden otra cosa y ella pregunta: el «sí» es para la pregunta, y la rutina se hace después. Todo simulado.
preparar; . "$DIR/frases-comun.sh"; gancho "--es oido_prueba 1" 1; gancho "--es alma no" 1; gancho "--es rec_limpia 1" 1; gancho "--es auto_borrar 1" 1
$ADB shell appops set $QUIEN WRITE_SETTINGS allow || true; $ADB shell settings put system screen_brightness_mode 0
P='paso:|fin ok|panel: |conversación:|programada:|automáticas:|recordatorios:'
R() { timeout 10 $ADB logcat -d -s ManosNexa; }
hay() { R | grep -cE "$1"; }
limpia() { gancho "--es oido 'gracias'" 3; $ADB shell input keyevent 3; sleep 1; $ADB logcat -c || true; }
detalle() { R | grep -E "$P" | sed -E 's/^(.{18}).*ManosNexa: /  \1 /' | cut -c1-240 | tail -36; echo "@@ fin $1"; }
brillo() { $ADB shell settings get system screen_brightness | tr -d '\r'; }
decir 'nexa cuando conecte los audifonos sube el brillo' 1; espera_n 'La guardo' 1 25; oye_ya 20; gancho "--es oido 'sí'" 1; espera_n 'panel: dice «Listo, la guardé' 1 25; oye_ya 20; marca 'GUARDADA' "$P" 20; t0=$(date +%s)
# cruza ID segundos 'lo que pide encima' 'la pregunta' 'lo que contesta' 'lo que tiene que pasar'
cruza() {
  limpia; local f=$((68 - $(date +%s) + t0)); [ $f -gt 0 ] && sleep $f; echo "@@ $1: a los $2 s del aviso «$3», y «$5»"; $ADB shell settings put system screen_brightness 60; gancho "--es auto_audio 'cable|Audifonos|1'" 0; espera_n 'panel: dice «Conectaste los audífonos' 1 25; t0=$(date +%s); sleep "$2"
  decir "nexa $3" 0; espera_n "$4" 1 25; local b1=$(brillo); oye_ya 20; sleep .5; local b2=$(brillo); gancho "--es oido '$5'" 1; espera_n "$6" 1 14; local b3=$(brillo); sleep 34
  echo "$1 cuenta: preguntó $(hay "$4"), la respuesta fue para la pregunta $(hay "$(echo "$6" | sed -E 's/\\([|()])/\1/g')"), brillo al preguntar $b1, al contestar $b2 y $b3, al final $(brillo), rutina hecha $(hay 'programada: la hago ahora'), frenada $(hay 'programada: (la frenó|frenada)')"; detalle "$1"
}
cruza r1 1 'prende la linterna cuando me suba al carro' 'La guardo' 'sí' 'panel: dice «Listo, la guardé'
cruza r2 3 'recuérdame mañana llamar al taller a las nueve' 'de la mañana o de la noche' 'de la noche' 'dice «.*9:00 de la noche'
cruza r3 0 'prende la linterna cuando llegue la noche' 'La guardo\|A qué hora\|¿' 'no' 'panel: dice «'
cruza r4 2 'recuérdame mañana regar las matas a las diez' 'de la mañana o de la noche' 'de la mañana' 'dice «.*10:00 de la mañana'
cruza r5 2 'qué hora es' 'panel: dice «\(Son las\|Es la\)' 'gracias' 'panel: '
cruza r6 4 'prende la linterna cuando me suba al carro' 'La guardo\|Ya tienes\|¿' 'sí' 'panel: dice «'
echo "--- FIN DEL 207 ---"
$ADB shell dumpsys activity exit-info $QUIEN | grep -E "reason=" | sed "s/^ */CIERRE /" | cut -c1-260 | head -40; echo "CIERRES de más: $($ADB shell dumpsys activity exit-info $QUIEN | grep "process=$QUIEN reason=" | grep -vcE "USER REQUESTED|PACKAGE UPDATED")"
