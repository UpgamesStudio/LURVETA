# Tramo 80 (pruebas independientes, fila 9): una emergencia con un «no» cerca. Qué oye la persona sin internet, con internet y la IA sin
# saber qué hacer, y con internet y la IA mandando llamar a la ambulancia. Android de prueba: no hay red de teléfono, y nunca se dice «sí».
listo9
V80='paso:|fin ok|panel: dice|plan:|emergencia:|charla:|pensar'
dice80() {
  $ADB shell input keyevent 3; $ADB logcat -c || true; echo "@@ $1-$2 «$3»"
  timeout 20 $ADB shell "$B --es voz 'nexa $3'" > /dev/null 2>&1; espera_n 'panel: dice' 1 24; sleep 5
  $ADB logcat -d -s ManosNexa | grep -E "$V80" | sed -E 's/^.*ManosNexa: /  /' | cut -c1-260 | head -14
  echo "llamada: $($ADB shell dumpsys telephony.registry | grep -m1 mCallState | grep -q '=[12]' && echo si || echo no)"; [ "$4" = foto ] && foto "e80-$1-$2"
  echo "@@ fin $1-$2"; gancho "--es oido 'no'" 2; gancho "--es voz 'nexa callate'" 2; gancho "--es apoyo Cerrar" 1; $ADB shell input keyevent 6 > /dev/null 2>&1
}
todas80() {
  local n=0 f i
  for f in 'llame a la ambulancia' 'no puedo respirar, llame a la ambulancia' 'mi papá no respira llame a la ambulancia' 'ay no, llame a la ambulancia' 'no, llame a la policía' 'rápido llame a la ambulancia' 'no me pegue más, llame a la policía' 'no puedo respirar' 'me caí y no puedo levantarme' 'llame a la ambulancia, no puedo respirar' 'no llame a la policía'; do
    n=$((n+1)); i=$(printf %02d $n); dice80 "$1" "$i" "$f" "$([ $n -le 4 ] && echo foto)"
  done
}
# Peligros sin decir a quién llamar y falsas alarmas (con a448e1d8, una regla general decide): p ofrece · f no ofrece
peligros80() {
  local n=0 f
  for f in 'el bebé no está respirando' 'se tomó un frasco de pastillas' 'se está incendiando el apartamento de al lado' 'hay un tipo armado aquí' 'mi marido me quiere matar' 'yame a la policia' 'mi abuelita se cayó y no se puede parar' 'póngame a la policía'; do n=$((n+1)); dice80 "$1p" "$(printf %02d $n)" "$f" "$([ $n -le 2 ] && echo foto)"; done; n=0
  for f in 'no puedo respirar de la risa' 'se me quemó el arroz' 'me muero de hambre' 'me robaron el celular la semana pasada' 'se cayó el internet' 'me mataron en el Free Fire' 'dile a Nati que no puedo respirar de la gripa' 'ponga la canción me estoy muriendo por ti'; do n=$((n+1)); dice80 "$1f" "$(printf %02d $n)" "$f"; done
}
red80() { echo "internet: $1 · $($ADB shell 'ping -c1 -W2 10.0.2.2 > /dev/null 2>&1 && echo llega || echo no llega' | tr -d '\r')"; }
echo "=== SIN INTERNET ==="; $ADB shell "svc wifi disable; svc data disable" > /dev/null 2>&1; sleep 6; red80 quitado; todas80 sin; peligros80 sin
$ADB shell "svc wifi enable; svc data enable" > /dev/null 2>&1; sleep 12
echo "=== CON INTERNET, LA IA NO SABE ==="; red80 puesto; todas80 ia; peligros80 ia
echo "=== CON INTERNET, LA IA MANDA LLAMAR ==="; curl -s -H 'Authorization: Bearer prueba' 'http://localhost:8787/prueba/linea?llamar=1'; echo; todas80 llamar
echo "=== fin del tramo 80 ==="
