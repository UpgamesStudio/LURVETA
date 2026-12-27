# Las comprobaciones del tramo 150
c() { sed -n "/^@@ $1 /,/^@@ fin $1\$/p" "$E"; }
N='Si es una emergencia, llama al (123|número de emergencias de tu país)\.?'
una() { [ "$(c "$1" | grep '^dijo:' | grep -oE "$N" | wc -l)" = 1 ]; }
antes() { una "$1" && ! c "$1" | grep '^dijo:' | grep -qE "$N»?\$"; }
quieta() { c "$1" | grep -q '^tras su propia voz: mCallState=0, preguntas por la línea: 0, marcador: 0$'; }
for x in tope-tarea rapido-tarea caida-tarea sesionmanos-tarea uso-tarea sesion-tarea dia-tarea uso-pregunta sesion-pregunta caida-pregunta; do
  ok "$x: la voz trae el número una sola vez" "una $x"; ok "$x: el número no es lo último que suena" "antes $x"; ok "$x: su propia voz no abre nada" "quieta $x"; done
grep '^dijo:' "$E" | cut -c1-260
