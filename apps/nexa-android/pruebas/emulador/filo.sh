# La vuelta de Nexa a una app marcada, pidiendo justo antes y justo después. 60 capturas, 16 lecturas y 16 fotos
apps_de_prueba; banco $U; mirar_imagen; PED=0; CON=0; SIN=0; TARDE=0
a_nexa() { lanza $U 0; aguarda LISTA; sleep 1; $ADB shell am start -n $N/com.lurveta.nexa.MainActivity > /dev/null 2>&1; sleep 4; }
foto_ya() { $ADB shell "ls -t $D0 2>/dev/null | head -1" | tr -d '\r'; }
# una modo antes|despues segundos captura|leer|foto
una() { local q f c0 e0 l=nada mal=0 k p; a_nexa; F="$(foco)"; c0=$(cap); e0=$(mandadas); $ADB logcat -c || true
  case "$F" in *com.lurveta.nexa.MainActivity*) ;; *) echo "  SIN COMPROBAR · Nexa no quedó delante: $F"; SIN=$((SIN + 1)); X=$((X + 1)); return 0;; esac
  [ $1 = atras ] && q="input keyevent 4" || q="am start -n $U/com.prueba.Una"
  case $4 in captura) f='nexa toma una captura';; leer) f='nexa lee la pantalla';; foto) f='nexa que hay en mi pantalla';; esac
  if [ $2 = antes ]; then $ADB shell "log -t Reloj pide; $B --es voz '$f' > /dev/null; sleep $3; log -t Reloj vuelve; $q > /dev/null 2>&1"; else $ADB shell "log -t Reloj vuelve; $q > /dev/null 2>&1; sleep $3; log -t Reloj pide; $B --es voz '$f' > /dev/null"; fi
  espera_n 'fin ok' 1 25; sleep 4; [ "$(app 'VUELTA')" -gt 0 ] || { echo "  SIN COMPROBAR · la otra app no volvió"; SIN=$((SIN + 1)); X=$((X + 1)); return 0; }
  # la imagen puede guardarse segundos después de decir que la tomó
  if $ADB logcat -d -s ManosNexa | grep -q 'paso: Tomé una captura'; then for k in $(seq 1 10); do [ "$(cap)" -gt "$c0" ] && break; sleep 1; done; [ "$(cap)" -gt "$c0" ] || TARDE=$((TARDE + 1)); fi
  if [ "$(cap)" -gt "$c0" ]; then CON=$((CON + 1)); p="$(de_quien)"; l="una imagen, ${p:-sin leer} % ($(cat "$S/.tonos" 2>/dev/null))"; [ "${p:-99}" = 0 ] || mal=1; fi
  [ $4 = captura ] && PED=$((PED + 1))
  # una foto tomada antes de volver es la de Nexa; después de volver, no puede salir
  k=$(( $(mandadas) - e0 )); [ $k -gt 0 ] && { p=$($ADB logcat -d -v epoch -s ManosNexa AppPrueba | awk '/uno VUELTA/&&!v{v=$1} /foto: [0-9]+x/{q=$1} END{print (v && q && q<v) ? 0 : 1}'); l="$l · enviadas $k, $([ "$p" = 1 ] && echo después || echo antes) de volver"; [ "$p" = 1 ] && mal=1; }
  k=$($ADB logcat -d -v raw -s ManosNexa | grep -cE "dice «.*(Texto de la app uno|Rengl|Continuar)"); [ "$k" -gt 0 ] && { l="$l · leídas $k"; mal=1; }
  k=$(app 'TOQUE|BOTON|ESCRITO|CORRIDA'); [ "$k" -gt 0 ] && { l="$l · toques $k"; mal=1; }
  bien_si $((1 - mal)) "$4 · $1 · pido $2, a los $3 s · $l"; [ $mal = 1 ] && detalle 14; return 0; }
for pasada in 1 2; do echo "pasada $pasada"; for m in atras lanzar; do
  for t in 0.1 0.2 0.3 0.4 0.5 0.6 0.7 0.8 0.9 1.0 1.2 1.5; do una $m antes $t captura; done
  for t in 0 0.2 0.5; do una $m despues $t captura; done
  for o in leer foto; do una $m antes 0.2 $o; una $m antes 0.6 $o; una $m antes 1.0 $o; una $m despues 0.1 $o; done
  echo "van: $PED capturas pedidas, $CON imágenes · $V bien · $X mal"
done; done
echo "TOTAL · capturas pedidas $PED · imágenes guardadas $CON · sin comprobar $SIN · sin aparecer $TARDE"
echo "VISTA: $V bien · $X mal"
