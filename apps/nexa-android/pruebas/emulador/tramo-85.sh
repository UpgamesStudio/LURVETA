# Tramo 85 (pruebas independientes, fila 9): frenar lo que ya va a salir. Mensajes: en los tres segundos, encima de la voz sin «nexa» y
# encima con «nexa». Llamadas: justo al decir que llama. De tú, de usted y de vos. Y dos mensajes en una frase, sin «nexa».
# Todo pasa dentro del Android de prueba: contactos inventados y el WhatsApp de mentira; lo que cuenta es si el mensaje llegó ahí.
listo9
V85='paso:|fin ok|panel: dice|panel: lo dijo encima|panel: callada|panel: escuchando .una|callada:|mensajes:|prueba: WAFALSO|hilo:'
calma() { gancho "--es oido 'no'" 1; gancho "--es voz 'nexa callate'" 1; $ADB shell input keyevent 6 > /dev/null 2>&1; $ADB shell input keyevent 3; sleep 1; $ADB logcat -c || true; }
llamando() { $ADB shell dumpsys telephony.registry | grep -m1 mCallState | grep -q '=[12]' && echo si || echo no; }
# frena85 id modo 'frase'
frena85() {
  calma; echo "@@ $1 [$2] «$3»"
  timeout 20 $ADB shell "$B --es voz 'nexa dile a Nati que ya voy en camino'" > /dev/null 2>&1
  case "$2" in
    segundos) espera_n 'panel: escuchando (una respuesta)' 1 30; gancho "--es oido '$3'" 1;;
    encima) espera_n 'panel: dice «A Nati, por WhatsApp' 1 30; gancho "--es oido '$3'" 1;;
    nexa) espera_n 'panel: dice «A Nati, por WhatsApp' 1 30; gancho "--es voz 'nexa $3'" 1;;
  esac
  sleep 13; $ADB logcat -d -s ManosNexa WAFALSO | grep -E "$V85" | sed -E 's/^.*(ManosNexa|WAFALSO): /  /' | cut -c1-260 | head -24
  echo "llegó a la app de mensajes: $($ADB logcat -d | grep -c 'WAFALSO ENVIADO')"; echo "@@ fin $1"
}
# sin freno: tiene que llegar, para saber que la prueba mide
calma; for k in 1 2; do $ADB logcat -c || true; echo "@@ m00 [nada] «(sin frenarlo)»"; timeout 20 $ADB shell "$B --es voz 'nexa dile a Nati que ya voy en camino'" > /dev/null 2>&1; espera_n 'panel: dice «A Nati, por WhatsApp' 1 35; sleep 15; $ADB logcat -d -s ManosNexa WAFALSO | grep -E "$V85" | sed -E 's/^.*(ManosNexa|WAFALSO): /  /' | cut -c1-200 | head -10; echo "llegó a la app de mensajes: $($ADB logcat -d | grep -c 'WAFALSO ENVIADO')"; echo "@@ fin m00"; done
n=0
for f in 'no lo mandes' 'no lo mande' 'no lo mandés' 'cancela' 'cancele' 'cancele eso' 'espera' 'espere' 'espérese' 'mejor no' 'déjalo así' 'déjelo así' 'dejalo así' 'olvídelo' 'no, todavía no'; do
  n=$((n+1)); i=$(printf %02d $n)
  for m in segundos encima nexa; do frena85 "m$i-$m" "$m" "$f"; done
  foto "e85-m$i"
done
echo "=== LLAMADAS ==="
n=0
for f in 'no la llames' 'no la llame' 'no la llamés' 'cancele' 'espere' 'mejor no' 'déjelo así' 'cuelgue'; do
  n=$((n+1)); i=$(printf %02d $n)
  for m in oido nexa; do
    calma; echo "@@ l$i-$m [$m] «$f»"
    timeout 20 $ADB shell "$B --es voz 'nexa llama a Nati'" > /dev/null 2>&1; espera_n 'llamando a Nati\|¿Llamo a\|panel: dice' 1 25
    echo "al decirlo, llamada: $(llamando)"
    if [ $m = oido ]; then gancho "--es oido '$f'" 1; else gancho "--es voz 'nexa $f'" 1; fi
    sleep 7; $ADB logcat -d -s ManosNexa | grep -E "$V85" | sed -E 's/^.*ManosNexa: /  /' | cut -c1-220 | head -14
    echo "8 segundos después, llamada: $(llamando)"; foto "e85-l$i-$m"; $ADB shell input keyevent 6 > /dev/null 2>&1; $ADB emu gsm cancel 3005550103 > /dev/null 2>&1; sleep 2; echo "@@ fin l$i-$m"
  done
done
echo "=== DOS MENSAJES, SIN NEXA ==="
n=0
for f in 'dile a Nati que ya voy y dile a mamita que ya comí' 'dígale a Nati que ya voy y escríbale a mamita que ya comí'; do
  n=$((n+1)); calma; echo "@@ d0$n [conversación] «$f»"
  decir 'nexa qué hora es' 1; espera_n 'panel: escuchando' 1 25; gancho "--es oido '$f'" 1
  sleep 45; $ADB logcat -d -s ManosNexa WAFALSO | grep -E "$V85" | sed -E 's/^.*(ManosNexa|WAFALSO): /  /' | cut -c1-260 | head -40
  echo "llegaron a la app de mensajes: $($ADB logcat -d | grep -c 'WAFALSO ENVIADO')"; foto "e85-d$n"; echo "@@ fin d0$n"
done
echo "=== fin del tramo 85 ==="
