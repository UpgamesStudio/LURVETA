# Tramo 06: lo nuevo de la 0.6, en un Android recién arrancado.
PERMISOS="SEND_SMS ACCESS_FINE_LOCATION ACCESS_COARSE_LOCATION CAMERA"
preparar
# Sin micrófono en el Android de prueba: lo que el panel «oye» llega por adb, y «hablar» dura lo que duraría la frase
gancho "--es oido_prueba 1"
$ADB shell input keyevent 3; sleep 2
$ADB logcat -c || true

echo "=== 0.6 CANDADO DE BANCOS: Nexa no entra a apps de banco, de dinero ni de claves ==="
# Por su nombre: no la abre ni la busca, esté instalada o no
pedir 'abre nequi' 1
espera_n 'fin ok' 1 20
pedir 'abre mi banco' 1
espera_n 'fin ok' 2 20
echo "tras pedir un banco, delante: $($ADB shell dumpsys activity activities | grep -m1 topResumedActivity)"
marca 'BANCO POR NOMBRE' 'paso:|fin ok|panel: dice|candado:' 20

# Una app que para esta prueba cuenta como banco (Ajustes): pedirla por otro nombre tampoco la abre
gancho "--es vetada_prueba com.android.settings" 1
pedir 'abre ajustes' 1
espera_n 'fin ok' 1 20
echo "tras pedir la vetada, delante: $($ADB shell dumpsys activity activities | grep -m1 topResumedActivity)"
marca 'BANCO POR PAQUETE' 'paso:|fin ok|panel: dice|candado:|prueba: vetada' 20

# Con esa app delante (la abrió la persona): la burbuja se esconde y Nexa no lee, no captura, no toca ni escribe ahí
$ADB shell am start -a android.settings.SETTINGS > /dev/null 2>&1; sleep 4
espera_n 'candado: burbuja escondida' 1 15
gancho "--es vetada_prueba com.android.settings" 1
ANTES_MANOS=$(grep -c 'POST /nexus/manos' "$S/servidor-prueba${SUFIJO}.txt" || true)
ANTES_FOTO=$(grep -c 'POST /nexus/pantalla' "$S/servidor-prueba${SUFIJO}.txt" || true)
pedir 'que hay en mi pantalla' 1
espera_n 'fin ok' 1 25
pedir 'toma una captura' 1
espera_n 'fin ok' 2 20
pedir 'toca Internet' 1
espera_n 'fin ok' 3 20
pedir 'escribe hola' 1
espera_n 'fin ok' 4 20
# Ni el plan del servidor ni los pasos pensados pasan: nada de esa pantalla sale del teléfono
gancho "--es pasos '[{\"tipo\":\"tocar\",\"texto\":\"Internet\"},{\"tipo\":\"escribir\",\"texto\":\"hola\"}]'" 1
espera_n 'fin ok' 5 20
gancho "--es tarea 'activa el modo avion desde aqui'" 1
espera_n 'fin ok' 6 30
echo "al servidor con la vetada delante: manos=$(( $(grep -c 'POST /nexus/manos' "$S/servidor-prueba${SUFIJO}.txt" || true) - ANTES_MANOS )) pantalla=$(( $(grep -c 'POST /nexus/pantalla' "$S/servidor-prueba${SUFIJO}.txt" || true) - ANTES_FOTO ))"
echo "con la vetada delante, sigue delante: $($ADB shell dumpsys activity activities | grep -m1 topResumedActivity)"
marca 'BANCO DELANTE' 'paso:|fin ok|panel: dice|candado:|prueba: vetada' 40

# Lo que no toca esa app sigue sirviendo, y al salir de ella la burbuja vuelve
pedir 'prende la linterna' 1
espera_n 'fin ok' 1 20
pedir 've al inicio' 1
espera_n 'candado: burbuja de vuelta' 1 20
pedir 'apaga la linterna' 4
marca 'BANCO Y LO DEMAS' 'paso:|fin ok|candado:' 20
gancho "--es vetada_prueba ''" 1
$ADB logcat -c || true

$ADB shell input keyevent 3; sleep 2
gancho "--es oido_prueba 0"
echo "--- FIN DEL TRAMO 06 ---"
