# Tramo 73 (pruebas de la pública, fila 28): «trae mis rutinas» que se queda sin contestar el número y se pide otra vez.
preparar
P='panel: dice|panel: página|pase: |prueba: pase|fin ok'
otro() { curl -s -H "Authorization: Bearer prueba" "http://localhost:8787/prueba/otro?haz=$1"; echo; }
gancho "--es pase_borrar 1" 1; gancho "--es auto_borrar 1" 1; gancho "--es oido_prueba 1" 1; $ADB shell input keyevent 3; sleep 2; $ADB logcat -c || true
echo "=== TRAER OTRA VEZ ==="
for v in 1 2; do
  otro tiene > /dev/null; decir 'nexa trae mis rutinas' 1; espera_n 'pase: pregunto el número\|No pude conectarme' "$v" 40; sleep 3; foto "e73-0$v-vuelta"; gancho "--es oido 'gracias'" 4
done
marca 'DOS VUELTAS' "$P" 40; grep -E 'pareja|otro celular' "$S/servidor-prueba${SUFIJO}.txt" | tail -12; echo "--- EL SERVIDOR ---"
otro tiene > /dev/null; decir 'nexa trae mis rutinas' 1; espera_n 'pase: pregunto el número\|No pude conectarme' 1 40; sleep 3; foto e73-03-vuelta; gancho "--es oido 'gracias'" 4; marca 'TERCERA' "$P" 40
