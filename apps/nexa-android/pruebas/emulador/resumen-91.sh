# Las comprobaciones del tramo 91 (el micrófono se queda quieto y la nota de la llamada se va). Lo carga resumen.sh.
num() { grep -m1 -oE "$1" "$E" | grep -oE '[0-9]+$'; }
ok "al encender, abre el micrófono una vez y se queda" "[ \$(num '^aperturas al empezar: [0-9]+') -eq 1 ]"
ok "con la accesibilidad apagada suelta el micrófono y no lo vuelve a abrir" "grep -qE '^con la accesibilidad apagada: suelta=[1-9][0-9]* abre=0' '$E'"
ok "Android cierra y abre el servicio tres veces con la app viva: el micrófono no parpadea (como mucho una apertura en 40 s, y nadie se lo quita)" "grep -qE '^misma app: si · aperturas en 40 s: [01] · se lo quitan: 0' '$E'"
ok "…y sigue oyendo" "tramo '--- ABIERTA OTRA VEZ ---' '--- QUIETO ---' | grep -q 'con micrófono=true'"
ok "sin la accesibilidad el micrófono ni se abre, tampoco con el dictado de Google, y no queda el aviso «Nexa te escucha»" "grep -qE '^sin accesibilidad: abre=0 dictado=0 lo sabe=[1-9][0-9]* aviso=0' '$E'"
for l in bloqueado desbloqueado; do
  ok "$l: dice «no» y la llamada se rechaza" "grep -q '^$l: mCallState=0' '$E'"
  ok "$l: «Listo, no contesté.» se quita solo" "[ \$(num '^$l: ventanas antes [0-9]+') -ge \$(num '^$l: ventanas antes [0-9]+, después [0-9]+') ]"
done
llama() { grep -qE "^llamada, «$1»: estado $2, otra vez preguntó 0" "$E"; }
ok "«contéstale» y «no, contéstele» contestan" "llama 'contéstale' 2 && llama 'no, contéstele' 2"
ok "«rechácela», «no gracias» y «cuélguele» rechazan" "llama 'rechácela' 0 && llama 'no gracias' 0 && llama 'cuélguele' 0"
ok "«déjala sonar» y «cállate» ni contestan ni rechazan: sigue timbrando" "llama 'déjala sonar' 1 && llama 'cállate' 1"
ok "si el micrófono queda sordo mientras timbra, no lo dice encima ni quita «¿Contestas?», y el «sí» contesta" "grep -qE '^sordo mientras timbra: lo dijo 0, hoja [1-9][0-9]*, estado 1' '$E' && grep -q '^sordo, «sí»: estado 2' '$E' && grep -q '^sordo en la llamada: lo dijo 0' '$E'"
ok "…y lo dice al terminar la llamada" "grep -qE '^sordo, al terminar la llamada: lo dijo [1-9]' '$E'"
vol() { local n; n=$(grep -m1 -oE "^volumen, «$1»: -?[0-9]+" "$E" | grep -oE '\-?[0-9]+$'); [ -n "$n" ] && [ "$n" -ge "$2" ] && [ "$n" -le "$3" ]; }
ok "«hasta la mitad» deja el volumen en la mitad, subiendo y bajando" "vol 'baja el volumen hasta la mitad' 40 60 && vol 'sube el volumen hasta la mitad' 40 60"
ok "«bájele todo», «póngale volumen cero» y «apague todo el sonido» lo dejan en cero; «súbale todo», al máximo" "vol 'bájele todo' 0 0 && vol 'póngale volumen cero' 0 0 && vol 'apague todo el sonido' 0 0 && vol 'súbale todo' 100 100 && vol 'súbele todo' 100 100"
