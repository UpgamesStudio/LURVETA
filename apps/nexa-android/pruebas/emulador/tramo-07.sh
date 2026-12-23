# Tramo 07: el PIN dictado, diez veces seguidas. Comprueba que en todo lo que escribe el proceso de Nexa (también las
# líneas de Android, no solo las de Nexa) nunca aparecen las cifras del PIN de prueba ni sus palabras.
preparar
gancho "--es oido_prueba 1"
gancho "--es pin_prueba 1" 1
$ADB shell input keyevent 3; sleep 2
CRUDO7="$RUNNER_TEMP/nexa-crudo-07.txt"; : > "$CRUDO7"
# Con la etiqueta de quien escribe cada línea, para saber si fue Nexa o Android
guarda7() { $ADB logcat -d -v tag --pid="$($ADB shell pidof com.lurveta.nexa | tr -d '\r')" >> "$CRUDO7" 2>/dev/null || true; }
apaga7() { $ADB shell input keyevent 223; sleep 3; }
$ADB shell locksettings set-disabled false || true
$ADB shell locksettings set-pin 1234 || echo "no se pudo poner PIN"
sleep 2
echo "=== 0.6 PIN DIEZ VECES ==="
for k in 1 2 3 4 5 6 7 8 9 10; do
  $ADB logcat -c || true
  apaga7
  decir 'nexa abre los ajustes' 9
  gancho "--es secreto 'uno dos tres cuatro'" 9
  gancho "--es estado pin-$k" 1
  echo "vuelta $k: $($ADB logcat -d -s ManosNexa | grep -E 'prueba: estado pin-'$k':|desbloqueo: (listo|ese PIN no entró)' | sed 's/.*ManosNexa: //' | tr '\n' ' ')"
  guarda7
  $ADB shell input keyevent 3; sleep 2
done
echo "--- PIN DIEZ VECES ---"
echo "líneas revisadas del proceso de Nexa: $(wc -l < "$CRUDO7" | tr -d ' ')"
echo "veces que salieron las cifras o las palabras del PIN: $(grep -cE '(^|[^0-9])1234([^0-9]|$)|uno dos tres|1 2 3 4' "$CRUDO7" || true)"
# Dónde, con las cifras tapadas y la etiqueta de quien la escribió
grep -E '(^|[^0-9])1234([^0-9]|$)|uno dos tres|1 2 3 4' "$CRUDO7" | sed -E 's/1234/####/g; s/uno dos tres( cuatro)?/(palabras del PIN)/g; s/1 2 3 4/# # # #/g' | cut -c1-200 | head -n 10 | sed 's/^/  en: /' || true
$ADB shell locksettings clear --old 1234 || true
gancho "--es pin_prueba 0" 1
