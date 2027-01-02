# Tramo 24 (0.7, lámina 16): «¿qué hago aquí?». Nexa dice dónde estás y te lleva de a un paso: lo dice, lo marca y espera a que lo toques tú.
# En una pantalla de perfil de mentira igual a la del dibujo, que cuenta quién tocó qué.
preparar
P='paso:|fin ok|panel: dice|panel: guía|guía:|prueba: PERFIL tocaron|prueba: marca'
tocar_en() { local q; q="$($ADB logcat -d -s ManosNexa | grep -oE "prueba: PERFIL $1 en [0-9]+,[0-9]+" | tail -1 | grep -oE '[0-9]+,[0-9]+$')"; [ -n "$q" ] && $ADB shell input tap ${q%,*} ${q#*,} || echo "no encontré «$1»"; }
ver_marca() { echo "marca en pantalla: $($ADB shell dumpsys window windows | grep -c 'Window{.*com.lurveta.nexa.*}:' ) ventanas"; }
gancho "--es oido_prueba 1" 1
$ADB logcat -c || true
echo "=== 0.7 QUÉ HAGO AQUÍ ==="

# 1. Dónde estás, con lo que se puede tocar
gancho "--es texto_falso perfil" 4
decir 'nexa y ahora que hago aqui' 1; espera_n 'panel: dice «Estás en' 1 25; sleep 2; foto e24-01-donde
echo "sin haber tocado nada: $($ADB logcat -d -s ManosNexa | grep -c 'PERFIL tocaron')"

# 2. Se le dice qué se quiere: un paso, y espera. Ella no toca nada
gancho "--es oido 'quiero cambiar la foto'" 1; espera_n 'panel: dice «Toca «Editar»' 1 30; sleep 2; foto e24-02-paso
sleep 6; echo "ella sola no tocó: $($ADB logcat -d -s ManosNexa | grep -c 'PERFIL tocaron')"
# 3. «Otra vez» repite el mismo paso
gancho "--es oido 'otra vez'" 1; espera_n 'panel: dice «Toca «Editar»' 2 20; sleep 2
tocar_en editar; espera_n 'panel: dice «Bien' 1 30; sleep 2; foto e24-03-bien
marca 'UN PASO' "$P" 60; 

# 4. «Tócalo tú»: ahí sí lo toca ella, y sigue. Lo que viene es una clave: ese paso es de la persona
gancho "--es oido 'tocalo tu'" 1; espera_n 'panel: dice «Hecho' 1 30; sleep 2; foto e24-04-tuyo
gancho "--es oido 'tocalo tu'" 1; espera_n 'panel: dice «Ese paso es solo tuyo' 1 25; sleep 1
marca 'LO TUYO' "$P" 60
# 5. «Ya la puse»: sigue, y el botón que viene no tiene nombre: lo dice y no adivina
gancho "--es oido 'ya la puse'" 1; espera_n 'De esto no estoy segura' 1 30; sleep 2; foto e24-05-no-se
echo "tocó el que no tiene nombre: $($ADB logcat -d -s ManosNexa | grep -c 'PERFIL tocaron x')"
marca 'NO ADIVINA' "$P" 60
gancho "--es oido 'salir'" 1; espera_n 'panel: dice «Listo, hasta aquí' 1 20; sleep 4
marca 'SALIR' "$P" 40

# 6. De una vez, dicho de otra forma; y «cállate» la cierra con todo y marca
$ADB shell input keyevent 3; sleep 1; gancho "--es texto_falso perfil" 4
decir 'nexa ensename a cambiar la foto de perfil' 1; espera_n 'panel: dice «Toca «Editar»' 1 30
gancho "--es oido 'callate'" 3; espera_n 'guía: termina' 1 15; tocar_en editar; sleep 5
echo "sigue hablando tras callarla: $($ADB logcat -d -s ManosNexa | grep -c 'panel: dice «Bien')"
marca 'CALLADA' "$P" 40
# 7. Con lo de la persona encima: otra orden la suelta y se cumple
gancho "--es texto_falso perfil" 4
decir 'nexa llevame paso a paso para cambiar la foto de perfil' 1; espera_n 'panel: dice «Toca «Editar»' 1 30
decir 'nexa sube el brillo' 1; espera_n 'paso: .*brillo' 1 25; sleep 2
marca 'OTRA ORDEN' "$P" 40
