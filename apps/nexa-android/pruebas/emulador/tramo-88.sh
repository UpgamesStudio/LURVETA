# Tramo 88 (0.7.1): un encargo que se pone al día solo, y «avísame cuando termines» con uno andando. La casa es simulada (servidor-prueba.cjs).
P='paso:|fin ok|panel: |encargos:'
casa() { curl -s -H "Authorization: Bearer prueba" "http://localhost:8787/prueba?$1" > /dev/null; }
veces() { grep -c 'GET /casa/encargos' "$S/servidor-prueba${SUFIJO}.txt"; }
preparar
gancho "--es oido_prueba 1" 1; gancho "--es alma no" 1; $ADB shell pm grant $QUIEN android.permission.POST_NOTIFICATIONS > /dev/null 2>&1 || true
$ADB shell input keyevent 3; sleep 2; $ADB logcat -c || true
echo "=== ENCARGO AL DIA ==="
# Sin ninguno andando, la frase sigue como siempre
decir 'nexa avísame cuando termines' 5; espera_n 'fin ok' 1 30; marca 'SIN ENCARGO' "$P" 30; gancho "--es oido 'cállate'" 2; $ADB logcat -c || true
casa 'casa=si'; decir 'nexa buscame tres portatiles de menos de tres millones y me avisas' 1; espera_n 'panel: dice «Te busco tres' 1 25; gancho "--es oido 'sí, empieza'" 1; espera_n 'panel: dice «Listo, ya lo empecé' 1 25; sleep 1; foto e88-01-en-fila
# Dicho así, sin nombrar el encargo
decir 'nexa avísame cuando termines' 1; espera_n 'te aviso apenas termine' 1 20; sleep 2; marca 'AVISAME' "$P" 30; $ADB logcat -c || true
antes=$(veces); casa 'encargo=avanza'; decir 'nexa como va' 1; espera_n 'panel: dice «Sigo con el de' 1 20; sleep 1; foto e88-02-voy; marca 'COMO VA' "$P" 30; $ADB logcat -c || true
# Con la pantalla prendida se entera solo, en unos 15 segundos, sin que nadie pregunte ni Android corra el trabajo
casa 'encargo=termina'; t0=$(date +%s); espera_n 'encargos: listo, se avisa' 1 45; echo "se enteró en: $(( $(date +%s) - t0 )) s"; espera_n 'panel: dice «Terminé un encargo' 1 25; sleep 2; foto e88-03-termino; echo "preguntas al servidor: $(( $(veces) - antes ))"; marca 'SOLO' "$P" 40
decir 'nexa ya terminaste' 1; espera_n 'panel: dice «Ya está el de' 1 20; marca 'YA TERMINASTE' "$P" 30; gancho "--es oido 'gracias'" 3; $ADB logcat -c || true
# Con la pantalla apagada: el trabajo de Android queda para pronto, no a los 15 minutos
decir 'nexa buscame dos bicicletas baratas y me avisas' 1; espera_n 'panel: dice «Te busco dos' 1 25; gancho "--es oido 'sí, empieza'" 1; espera_n 'panel: dice «Listo' 1 25; gancho "--es oido 'gracias'" 2; $ADB shell dumpsys jobscheduler $QUIEN > "$S/e88-trabajo.txt" 2>&1 || true
echo "trabajo: $(grep -A25 '7321' "$S/e88-trabajo.txt" | grep -m1 -oE 'Minimum latency: [^ ]+|PERIODIC[^ ]*' )"; apaga; casa 'encargo=termina'; $ADB logcat -c || true
espera_n 'encargos: listo, se avisa' 1 200; echo "avisos con la pantalla apagada: $($ADB shell dumpsys notification --noredact | grep -c 'Terminé un encargo')"; marca 'APAGADA' "$P" 40
