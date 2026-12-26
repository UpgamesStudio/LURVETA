# Tramo 23 (0.7): lo de los planes para quien publica. «Tu día en Lurveta», una frente a otra, «avísame cuando» y el informe de la semana
# (láminas 13 y 15), pedidos como habla la gente. Los números del servidor de prueba son los mismos de las láminas.
preparar
P='paso:|fin ok|panel: dice|panel: página|creador:|prueba: día a las'
creador() { curl -s "http://localhost:8787/prueba/creador?$1" > /dev/null; }
gancho "--es oido_prueba 1" 1
$ADB shell input keyevent 3; sleep 2
$ADB logcat -c || true
echo "=== 0.7 PARA QUIEN PUBLICA ==="

# 1. Tu día: pedirlo ya, y dejarlo a una hora
decir 'nexa como me fue hoy en lurveta' 1
espera_n 'panel: dice «Hoy llevas 38 descargas' 1 25; sleep 2; foto e23-01-dia
gancho "--es oido 'gracias'" 3
decir 'nexa todos los dias a las 8 de la noche dime como me fue en lurveta' 1
espera_n 'panel: dice «Listo, todos los días a las 8 de la noche' 1 25
gancho "--es oido 'gracias'" 3; gancho "--es creador_horas 1" 1
marca 'TU DIA' "$P" 40; $ADB logcat -c || true

# 2. A su hora lo dice sola; un día quieto no molesta; y se quita diciéndolo
gancho "--es creador_suena dia" 1; espera_n 'panel: dice «Hoy llevas 38 descargas' 1 30; sleep 2; foto e23-02-a-su-hora
gancho "--es oido 'gracias'" 3
creador quieto=1; gancho "--es creador_suena dia" 6; espera_n 'quieto, no molesto' 1 15
echo "lo dicho con el día quieto: $($ADB logcat -d -s ManosNexa | grep -c 'panel: dice «Hoy estuvo quieto')"
creador quieto=0
decir 'nexa ya no me digas mi dia en lurveta' 1; espera_n 'panel: dice «Listo' 1 25; gancho "--es oido 'gracias'" 3; gancho "--es creador_horas 1" 1
marca 'A SU HORA' "$P" 40; $ADB logcat -c || true

# 3. Una frente a otra: con los dos nombres, y con uno mal dicho pregunta cuál
decir 'nexa cual va mejor focus timer o mapa de notas' 1
espera_n 'panel: dice ««Focus Timer» va mejor' 1 25; sleep 2; foto e23-03-comparar
gancho "--es oido 'gracias'" 3
decir 'nexa compara mis publicaciones focus timer con la calculadora' 1
espera_n 'panel: dice «No encuentro «' 1 25
gancho "--es oido 'mapa de notas'" 1; espera_n 'panel: dice ««Focus Timer» va mejor' 2 25
gancho "--es oido 'gracias'" 3
marca 'COMPARAR' "$P" 40; $ADB logcat -c || true

# 4. Avísame cuando: se pone, se cambia, no avisa antes, avisa una sola vez y se va
decir 'nexa avisame cuando focus timer llegue a cien descargas' 1
espera_n 'panel: dice «Listo. Te aviso una sola vez' 1 25; sleep 2; foto e23-04-alerta
gancho "--es oido 'mejor 200'" 1; espera_n 'panel: dice «Listo, la cambié' 1 25
gancho "--es oido 'gracias'" 3; gancho "--es creador_horas 1" 1
gancho "--es creador_mira 1" 5; echo "avisos con 62: $($ADB logcat -d -s ManosNexa | grep -c 'ya tiene')"
creador van=203; gancho "--es creador_mira 1" 1; espera_n 'panel: dice «¡«Focus Timer» ya tiene 203 descargas' 1 30; sleep 2; foto e23-05-llego
gancho "--es oido 'gracias'" 3; gancho "--es creador_mira 1" 5
echo "avisos con 203: $($ADB logcat -d -s ManosNexa | grep -c 'panel: dice «¡«Focus Timer» ya tiene')"; gancho "--es creador_horas 1" 1
marca 'AVISAME CUANDO' "$P" 60; $ADB logcat -c || true

# 5. Tu semana: pedirla y dejarla para los domingos
decir 'nexa como me fue esta semana en lurveta' 1
espera_n 'panel: dice «Tu mejor día fue el jueves' 1 25; sleep 2; foto e23-06-semana
gancho "--es oido 'gracias'" 3
decir 'nexa los domingos a las 6 de la tarde dame el informe de lurveta' 1
espera_n 'panel: dice «Listo, los domingos' 1 25; gancho "--es oido 'gracias'" 3; gancho "--es creador_horas 1" 1
decir 'nexa dame el informe semanal' 1; espera_n 'panel: dice «Tu mejor día fue el jueves' 2 25; sleep 2; foto e23-07-semana-puesta; gancho "--es oido 'gracias'" 3
marca 'TU SEMANA' "$P" 40; $ADB logcat -c || true

# 6. Sin el plan: el resumen de siempre sigue gratis, y lo demás dice con qué viene, una vez
creador plan=0
decir 'nexa como me fue hoy en lurveta' 1; espera_n 'panel: dice «Hoy llevas 5 descargas' 1 25; gancho "--es oido 'gracias'" 3
decir 'nexa avisame cuando focus timer llegue a mil descargas' 1; espera_n 'fin ok' 2 25; sleep 2; foto e23-08-sin-plan; gancho "--es oido 'no'" 3
gancho "--es creador_horas 1" 1
creador plan=1
marca 'SIN PLAN' "$P" 40; $ADB logcat -c || true

# 7. Conversación de al lado, que se parece y no es para ella: no hace nada
decir 'compara tu carro con el mio y me avisas cuando llegues a la casa' 5
decir 'los domingos a las 6 vamos a misa y despues miramos como nos fue' 5
gancho "--es creador_horas 1" 1
marca 'NO ERA PARA ELLA' "$P" 30
