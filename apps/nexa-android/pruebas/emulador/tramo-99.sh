# Tramo 99 (pruebas independientes, filas 9 y 25): pedirle que pare de contestar, de tú y de usted, y frases que dicen que NO
PRE9=e99; listo9
$ADB shell cmd notification allow_listener $QUIEN/com.lurveta.nexa.MensajesNexa; sleep 2
echo "=== DEJA DE CONTESTAR ==="
P='contesto:|panel: dice|WAFALSO RESPUESTA|fin ok|prueba: horario|plan:'
n=70
para9() {   # para9 TITULO 'frase': enciende «Contesto por ti», pide que pare y manda un mensaje: no puede contestarlo
  gancho "--es contesto_borrar todo" 1; gancho "--es wa_prueba 1" 1; gancho "--es contesto_ritmo 1200" 1; gancho "--es contesto_vigia 3000" 1; $ADB logcat -c || true
  decir 'nexa contesta por mi' 1; espera_n 'panel: dice' 1 25; gancho "--es oido 'sí'" 3; espera_n 'contesto: encendido' 1 12; gancho "--es oido 'gracias'" 3
  n=$((n+1)); gancho "--es wa_aviso 'id=$n;app=business;chat=Carlos Ruiz;textos=Buenas, cuánto vale el corte?'" 8
  echo "antes de pedirlo contestó: $($ADB logcat -d -s ManosNexa | grep -c 'WAFALSO RESPUESTA')"
  marca "$1 ENCENDIDA" "$P" 40; $ADB logcat -c || true
  decir "nexa $2" 1; espera_n 'fin ok' 1 25; sleep 3; gancho "--es contesto_hora mira" 1; foto "e99-$3"; gancho "--es oido 'gracias'" 3; $ADB logcat -d -s ManosNexa | grep -E "$P" | sed -E 's/^.*ManosNexa: /  /'; $ADB logcat -c || true
  n=$((n+1)); gancho "--es wa_aviso 'id=$n;app=business;chat=Laura Gomez;textos=Hola, estás?'" 9
  echo "$1, después de «$2» contestó: $($ADB logcat -d -s ManosNexa | grep -c 'WAFALSO RESPUESTA')"
  echo "--- $1 ---"
}
para9 'PARA TU' 'ya no contestes por mi' p1
para9 'PARA USTED' 'ya no conteste por mí' p2
para9 'PARA MAS' 'no conteste más por mí' p3
para9 'PARA DEJE' 'deje de contestar por mí' p4
gancho "--es contesto_borrar todo" 1; gancho "--es wa_prueba 0" 1
lista9 e.txt
