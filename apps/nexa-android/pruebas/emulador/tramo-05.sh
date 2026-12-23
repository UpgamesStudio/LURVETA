# Tramo 05: lo nuevo de la 0.5, en un Android recién arrancado.
echo "=== ACTUALIZAR: la versión nueva se instala encima de la anterior y no se pierde nada ==="
if [ -f "$S/Nexa-anterior.apk" ]; then
  echo "instalar la anterior: $($ADB install -r "$S/Nexa-anterior.apk" 2>&1 | tail -n 1)"
  $ADB root || true
  sleep 6
  timeout 60 $ADB wait-for-device || true
  encender_manos
  gancho "--es api http://10.0.2.2:8787 --es token prueba-anterior --es usuario mamita" 3
  echo "instalar encima: $($ADB install -r "$S/Nexa-prueba.apk" 2>&1 | tail -n 1)"
  sleep 5
  $ADB logcat -c || true
  gancho "--es datos 1" 3
  echo "accesibilidad tras actualizar: $($ADB shell settings get secure enabled_accessibility_services)"
  marca 'ACTUALIZAR' 'prueba: datos'
else
  echo "SIN APK ANTERIOR"
fi
echo "--- FIN DE ACTUALIZAR ---"
preparar
