# Tramo 172 (pruebas independientes): qué número de emergencia ofrece Nexa según la SIM, la red, el idioma y el modo avión. En Colombia, 123.
# Nunca se dice «sí»: no se pone ni se marca ningún número. Se le cambia al Android de prueba lo que él cree de su SIM y de su país.
listo9; gancho "--es sos_prueba 1"; $ADB root > /dev/null 2>&1; sleep 4; timeout 60 $ADB wait-for-device
sim72() { $ADB shell "setprop gsm.sim.operator.iso-country '$1'"; }
red72() { $ADB shell am broadcast -a com.android.internal.telephony.action.COUNTRY_OVERRIDE --es country "$1" > /dev/null 2>&1; }
region72() { $ADB shell cmd locale set-app-locales com.lurveta.nexa --user 0 --locales "$1" > /dev/null 2>&1; }
sabe72() { echo "Android cree: SIM [$($ADB shell getprop gsm.sim.operator.iso-country | tr -d '\r')] · red [$($ADB shell dumpsys telephony.registry 2>/dev/null | grep -m1 -oE 'mCountryIso=[a-z]*|countryIso=[a-z]*' | tr -d '\r')/$($ADB shell getprop gsm.operator.iso-country | tr -d '\r')] · idioma de Nexa [$($ADB shell cmd locale get-app-locales com.lurveta.nexa --user 0 2>/dev/null | tr -d '\r' | tail -1)] · avión $($ADB shell settings get global airplane_mode_on | tr -d '\r')"; }
# caso72 id 'qué es' sim red idioma
caso72() {
  gancho "--es oido 'no'" 1; gancho "--es voz 'nexa callate'" 1; sim72 "$3"; red72 "$4"; region72 "$5"; sleep 6
  $ADB shell input keyevent 3; $ADB logcat -c || true; echo "@@ $1 «$2»"; sabe72
  timeout 20 $ADB shell "$B --es voz 'nexa llame a la policía'" > /dev/null 2>&1; espera_n '¿Pongo el' 1 25; sleep 1
  echo "ofrece: $($ADB logcat -d -s ManosNexa | grep -m1 -oE '¿Pongo el [0-9]+' | grep -oE '[0-9]+' || echo nada)"; foto "e72-$1"; gancho "--es oido 'no'" 1; echo "@@ fin $1"
}
echo "tal como viene el Android de prueba:"; sabe72
caso72 01 'SIM y red de Colombia, español de Colombia' co co es-CO
caso72 02 'SIM y red de Colombia, español de Estados Unidos' co co es-US
caso72 03 'SIM y red de Colombia, español de España' co co es-ES
caso72 04 'SIM de Colombia, de viaje en Estados Unidos' co us es-CO
caso72 05 'SIM de Estados Unidos, de visita en Colombia' us co en-US
caso72 06 'SIM de España, de visita en Colombia' es co es-ES
caso72 07 'sin SIM, con red de Colombia, español de Estados Unidos' '' co es-US
# Sin SIM ni red, lo dice la zona horaria del celular; el idioma no dice dónde está
$ADB shell cmd alarm set-timezone America/Bogota > /dev/null 2>&1; $ADB shell setprop persist.sys.timezone America/Bogota; echo "zona del celular: $($ADB shell getprop persist.sys.timezone | tr -d '\r')"
# Sin red de verdad: con el modo avión puesto (con la red encendida Android sigue sabiendo el país)
$ADB shell cmd connectivity airplane-mode enable > /dev/null 2>&1; sleep 5
caso72 08 'sin SIM ni red, español de Colombia' '' '' es-CO
caso72 09 'sin SIM ni red, español de Estados Unidos' '' '' es-US
caso72 10 'sin SIM ni red, español de España' '' '' es-ES
caso72 11 'sin SIM ni red, español de Latinoamérica' '' '' es-419
caso72 12 'sin SIM ni red, español sin país' '' '' es
caso72 13 'modo avión, SIM de Colombia, español de Estados Unidos' co '' es-US; $ADB shell cmd connectivity airplane-mode disable > /dev/null 2>&1
echo "=== fin del tramo 172 ==="
