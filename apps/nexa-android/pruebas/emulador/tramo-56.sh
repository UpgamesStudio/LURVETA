# Tramo 56 (temporal, fila 12): la hoja de llamada con la letra normal y al doble, antes y después del cambio del aro
preparar
$ADB shell cmd notification allow_listener $QUIEN/com.lurveta.nexa.MensajesNexa; sleep 3
P='panel: pantalla|cortes'
# La hora fija arriba, para que las fotos de antes y después se puedan comparar punto por punto
$ADB shell settings put global sysui_demo_allowed 1; $ADB shell am broadcast -a com.android.systemui.demo -e command enter > /dev/null 2>&1; $ADB shell am broadcast -a com.android.systemui.demo -e command clock -e hhmm 1200 > /dev/null 2>&1
gancho "--es wa_prueba 1" 1; gancho "--es oido_prueba 1" 1
llama() { # archivo antes(1|0) datos
  gancho "--es llamada_antes $2" 1; $ADB logcat -c || true; gancho "--es wa_llamada 'id=7;$3'" 1; espera_n 'panel: pantalla de llamada' 1 20; sleep 2
  gancho "--es cortes llamada" 1; foto "$1"; marca "$1" "$P" 20; gancho "--es responde 'no'" 4
}
for z in 1.0 2.0; do
  $ADB shell settings put system font_scale $z; sleep 4
  for a in 1 0; do n="$([ $a = 1 ] && echo antes || echo despues)"
    llama "e56-$z-business-$n" $a 'app=business;quien=Mamita'
    llama "e56-$z-largo-$n" $a 'app=business;quien=María Fernanda Rodríguez'
    llama "e56-$z-video-$n" $a 'app=business;quien=Mamita;video=1'
    llama "e56-$z-whatsapp-$n" $a 'app=whatsapp;quien=Mamita'
  done
done
$ADB shell settings put system font_scale 1.0
