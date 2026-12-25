# Tramo 16 (0.7): la asistencia nueva. Aquí, los recordatorios que se repiten, dichos como habla la gente. Nexa solo recuerda:
# no paga ni abre el banco. Qué se paga no queda en el registro del teléfono.
preparar
P='paso:|fin ok|panel: dice|recordatorios:|prueba: (repite|recordatorios)'
gancho "--es rec_limpia 1" 1
$ADB logcat -c || true
echo "=== 0.7 LO QUE SE REPITE ==="

# 1. Como lo diría él: al revés y sin la hora. Lo guarda para cada mes, a las 9, y lo dice
decir 'nexa el 24 me toca lo de railway acuerdame siempre' 1
espera_n 'panel: escuchando' 1 25
foto e16-01-guardado
gancho "--es rec_proximos 1" 1
gancho "--es oido 'mejor a las 8 de la mañana'" 1
espera_n 'panel: escuchando' 2 25
gancho "--es rec_proximos 1" 1
marca 'CADA MES' "$P" 30
gancho "--es oido 'gracias'" 3; $ADB logcat -c || true

# 2. Si falta el día lo pregunta; «el último» vale para los meses de 28, 30 o 31
decir 'nexa recuerdame pagar la luz cada mes' 1
espera_n 'panel: escuchando' 1 25
gancho "--es oido 'el último'" 1
espera_n 'panel: escuchando' 2 25
gancho "--es oido 'recuérdame pagar la luz el último día de cada mes'" 1
espera_n 'panel: escuchando' 3 25
gancho "--es rec_cuantos 1" 1
gancho "--es rec_proximos 1" 1
marca 'FALTA EL DIA' "$P" 30
gancho "--es oido 'gracias'" 3; $ADB logcat -c || true

# 3. Suena de verdad; «ya lo pagué» lo cierra y queda para la próxima, y sigue guardado
gancho "--es rec_limpia 1" 1
gancho "--es rec_prueba 'texto=pagar el arriendo;en=8;repite=semana:lunes,jueves;pago=1'" 1
espera_n 'recordatorios: suena' 1 40
espera_n 'panel: escuchando' 1 25
foto e16-02-suena
gancho "--es oido 'ya lo pagué'" 1
espera_n 'recordatorios: listo' 1 15
sleep 4
gancho "--es rec_proximos 1" 1
marca 'YA LO PAGUE' "$P" 30
$ADB logcat -c || true

# 4. Con el teléfono apagado se pasaron varias: dice solo una, y la próxima queda programada
gancho "--es rec_limpia 1" 1
gancho "--es rec_prueba 'texto=pagar el arriendo;hace=1900000;repite=dias:7;pago=1'" 1
gancho "--es rec_suena 1" 1
espera_n 'panel: escuchando' 1 25
gancho "--es oido 'gracias'" 4
gancho "--es rec_proximos 1" 1
marca 'APAGADO VARIAS' "$P" 30
$ADB logcat -c || true

# 5. «Ya pagué…» sin que esté sonando, y «¿qué pagos tengo?». Lo que no reconoce no lo toca
gancho "--es rec_limpia 1" 1
gancho "--es rec_prueba 'texto=pagar el arriendo;en=86400;repite=mes:15,30;pago=1'" 1
gancho "--es rec_prueba 'texto=pagar el internet;en=172800;repite=mes:10;pago=1'" 1
decir 'nexa que pagos me faltan' 1
espera_n 'panel: escuchando' 1 25
foto e16-03-pagos
gancho "--es oido 'ya pagué el arriendo'" 1
espera_n 'panel: escuchando' 2 25
gancho "--es oido 'ya pagué el gimnasio'" 1
espera_n 'panel: escuchando' 3 25
gancho "--es rec_proximos 1" 1
marca 'QUE PAGOS' "$P" 40
gancho "--es rec_limpia 1" 1
