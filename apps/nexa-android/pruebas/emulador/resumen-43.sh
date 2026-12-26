# Las comprobaciones del tramo 43 (frenar). El 44 las repite en la pública. Lo carga resumen.sh.
ok "sin frenarlo, el mensaje sí sale" "grep -qE '^sin frenar: salió [1-9]' '$E'"
ok "en la cuenta atrás, las 12 formas de decir que no lo paran, sin volver a preguntar" "[ \$(grep -cE '^cuenta atrás, .*: salió 0, preguntó 0' '$E') -eq 12 ]"
ok "encima de su voz, las 12 formas lo paran" "[ \$(grep -cE '^encima, .*: salió 0' '$E') -eq 12 ]"
ok "dice a quién llama y marca al terminar" "grep -qE '^llamada sin frenar: mCallState=2' '$E'"
ok "si ya estaba marcando, «no la llame» cuelga" "grep -qE '^colgó al decir que no: mCallState=0' '$E'"
ok "las 6 formas frenan la llamada antes de marcar" "[ \$(grep -cE '^llamada, .*: mCallState=0' '$E') -eq 6 ]"
ok "dos mensajes sin «nexa»: pregunta por los dos, y con «no» no sale ninguno" "tramo '--- LLAMADAS ---' '--- LOS DOS ---' | grep -q 'panel: dice «¿Le envío a Nati.*ya voy.*Mamita.*Dime sí o no' && grep -qE '^los dos, con «no»: salió 0' '$E'"
