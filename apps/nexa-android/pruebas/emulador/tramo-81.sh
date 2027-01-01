# Tramo 81 (pruebas independientes, fila 9): frenar una llamada sin decir «nexa», varias veces y en tres momentos, y ver si la oyó
listo9
V81='paso:|fin ok|panel: dice|panel: callada|panel: escuch|panel: oy|panel: no escucha|panel: termin|callada:|llamar:|escucha:'
llamando() { $ADB shell dumpsys telephony.registry | grep -m1 mCallState | grep -q '=[12]' && echo si || echo no; }
k=0
for r in 1 2 3; do for f in 'no la llames' 'cuelgue' 'no la llame' 'no'; do for m in pronto medio tarde; do
  k=$((k+1)); i=$(printf %02d $k)
  gancho "--es oido 'no'" 1; gancho "--es voz 'nexa callate'" 1; $ADB shell input keyevent 6 > /dev/null 2>&1; $ADB emu gsm cancel 3005550103 > /dev/null 2>&1; $ADB shell input keyevent 3; sleep 2; $ADB logcat -c || true
  echo "@@ k$i [$m] «$f»"; timeout 20 $ADB shell "$B --es voz 'nexa llama a Nati'" > /dev/null 2>&1
  case $m in pronto) espera_n 'panel: dice «Llamo a' 1 25;; medio) espera_n 'panel: dice «Llamo a' 1 25; sleep 1.5;; tarde) espera_n 'paso: Estoy llamando' 1 25; sleep 1;; esac
  echo "al decirlo: $($ADB shell date +%H:%M:%S.%3N | tr -d '\r') llamada: $(llamando)"; timeout 20 $ADB shell "$B --es oido '$f'" > /dev/null 2>&1
  sleep 8; $ADB logcat -d -v time | grep -E 'ManosNexa' | grep -E "$V81" | sed -E 's/^[0-9-]+ ([0-9:.]+) .*ManosNexa[^:]*: /  \1 /' | cut -c1-200 | head -18
  echo "8 segundos después, llamada: $(llamando)"; echo "@@ fin k$i"
done; done; done
echo "=== fin del tramo 81 ==="
