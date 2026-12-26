# Pruebas independientes de la fila 9 (rama claude/nexa-pruebas). Lo cargan los tramos 91 a 96.
# Cada frase se dice como si se oyera, con el teléfono siempre en el mismo punto de partida, y se apunta lo que dijo e hizo
# Nexa y cómo quedó el teléfono: volumen, brillo, wifi, llamada, alarma. El veredicto sale de ahí, no de lo que entendió.
N9="${QUIEN}"
F9='paso:|fin ok|panel: dice|WAFALSO|programada:|plan:|pensar|hilo:|charla:|ajuste:|recordatorios:|mensajes: envi'
contactos9() {
  local n=0 c
  for c in "Mamita:3005550101" "Nati:3005550103" "Jefe:3005550104" "Mecanico:3005550106" "Pedro Ruiz:3005550107"; do
    n=$((n+1))
    $ADB shell content insert --uri content://com.android.contacts/raw_contacts --bind account_type:n: --bind account_name:n: || true
    $ADB shell "content insert --uri content://com.android.contacts/data --bind raw_contact_id:i:$n --bind mimetype:s:vnd.android.cursor.item/name --bind data1:s:'${c%%:*}'" || true
    $ADB shell "content insert --uri content://com.android.contacts/data --bind raw_contact_id:i:$n --bind mimetype:s:vnd.android.cursor.item/phone_v2 --bind data1:s:${c##*:} --bind data2:i:2" || true
  done
}
estado9() {
  local v b w l a
  v="$($ADB shell cmd media_session volume --stream 3 --get 2>/dev/null | grep -oE 'volume is [0-9]+' | grep -oE '[0-9]+' | tr -d '\r')"
  b="$($ADB shell settings get system screen_brightness | tr -d '\r')"; w="$($ADB shell settings get global wifi_on | tr -d '\r')"
  l="$($ADB shell dumpsys telephony.registry | grep -m1 mCallState | grep -q '=[12]' && echo si || echo no)"
  a="$($ADB shell settings get system next_alarm_formatted | tr -d '\r' | tr ' ' '_')"
  echo "vol=$v brillo=$b wifi=$w llamada=$l alarma=${a:-null}"
}
listo9() {
  preparar; contactos9
  gancho "--es oido_prueba 1" 1; gancho "--es alma no" 1; gancho "--es chat_prueba si" 1; gancho "--es rec_limpia 1" 1
  $ADB shell settings put system screen_brightness_mode 0
}
# una N 'frase'
una9() {
  $ADB shell "input keyevent 3; settings put system screen_brightness 100; cmd media_session volume --stream 3 --set 7; svc wifi enable" > /dev/null 2>&1
  gancho "--es rec_limpia 1" 0; $ADB logcat -c || true
  echo "@@ $1 «$2»"; echo "antes: $(estado9)"
  timeout 20 $ADB shell "$B --es voz 'nexa $2'" > /dev/null 2>&1 || true
  espera_n 'fin ok' 1 "${ESPERA9:-22}"; sleep 4
  $ADB logcat -d -s ManosNexa | grep -E "$F9" | sed -E 's/^.*ManosNexa: /  /' | cut -c1-330 | head -30
  echo "despues: $(estado9)"
  foto "$PRE9-$1"
  $ADB shell input keyevent 6 > /dev/null 2>&1 || true
  gancho "--es oido 'gracias'" 2
  $ADB shell dumpsys telephony.registry | grep -m1 mCallState | grep -q '=[12]' && { $ADB emu gsm cancel 3005550101 > /dev/null 2>&1; $ADB shell input keyevent 6; sleep 2; }
  echo "@@ fin $1"
}
# lista9 archivo: una frase por línea, «nombre|frase|pasa si|falla si»
lista9() {
  local id f
  while IFS='|' read -r id f _ <&9; do case "$id" in ''|\#*) continue;; esac; una9 "$id" "$f"; done 9< "$DIR/frases/$1"
  echo "=== fin de $1 ==="
}
