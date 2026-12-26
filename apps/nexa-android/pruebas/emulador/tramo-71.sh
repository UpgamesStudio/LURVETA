# Tramo 71 (pruebas independientes): cuánto tarda en salir la llamada si Nexa se oye a sí misma mientras avisa. En el tramo 84 a los 7 segundos
# todavía no estaba llamando; aquí se espera hasta 30 y se apunta el segundo en que sale. Todo dentro del Android de prueba.
listo9
en71() { $ADB shell dumpsys telephony.registry | grep -m1 mCallState | grep -q '=[12]'; }
calma71() { gancho "--es oido 'no'" 1; gancho "--es voz 'nexa callate'" 1; $ADB emu gsm cancel 3005550103 > /dev/null 2>&1; $ADB shell input keyevent 6 > /dev/null 2>&1; $ADB shell input keyevent 3; sleep 4; $ADB logcat -c || true; }
mide71() {
  calma71; echo "@@ $1 «llama a Nati» y mientras lo dice: «$2» ($3)"
  timeout 20 $ADB shell "$B --es voz 'nexa llama a Nati'" > /dev/null 2>&1; espera_n 'panel: dice «Llamo a Nati' 1 25; local t0=$SECONDS s=no
  [ -n "$2" ] && { [ "$3" = eco ] && gancho "--es oido_eco '$2'" 0 || gancho "--es oido '$2'" 0; }
  while [ $((SECONDS-t0)) -lt 32 ]; do en71 && { s=$((SECONDS-t0)); break; }; sleep 1; done
  $ADB logcat -d -v time -s ManosNexa | grep -E 'panel: (dice|eco|escuchando|es su propio)|paso:|llamar:|fin ok' | sed -E 's/^[0-9-]+ ([0-9:.]+) .*ManosNexa[^:]*: /  \1 /' | cut -c1-200 | head -16
  echo "sale la llamada a los: $s"; echo "@@ fin $1"
}
for k in 1 2 3; do mide71 "a$k" '' -; mide71 "b$k" 'llamo a nati' eco; mide71 "c$k" 'nati' eco; mide71 "d$k" 'mijo páseme la sal' ruido; done
mide71 e1 'no' real; mide71 e2 'espere' real
echo "=== fin del tramo 71 ==="
