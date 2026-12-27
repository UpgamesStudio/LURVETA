# Las comprobaciones del tramo 88 (el encargo se pone al día solo). Lo carga resumen.sh.
ok "«avísame cuando termines», con un encargo andando: «Listo, te aviso apenas termine», sin preguntar nada" "tramo '--- SIN ENCARGO ---' '--- AVISAME ---' | grep -q 'panel: dice «Listo, te aviso apenas termine' && ! tramo '--- SIN ENCARGO ---' '--- AVISAME ---' | grep -qE '¿[Qq]ué debo|¿Cuándo te aviso|¿Qué hago'"
ok "«¿cómo va?» dice cómo va el encargo" "tramo '--- AVISAME ---' '--- COMO VA ---' | grep -q 'panel: dice «Sigo con el de tres'"
ok "con la pantalla prendida se entera solo en menos de 30 segundos y avisa" "tramo '--- COMO VA ---' '--- SOLO ---' | grep -q 'panel: dice «Terminé un encargo' && [ \$(grep -oE '^se enteró en: [0-9]+' '$E' | grep -oE '[0-9]+') -le 30 ]"
ok "…una sola vez" "[ \$(tramo '--- COMO VA ---' '--- SOLO ---' | grep -c 'se avisa') -eq 1 ]"
ok "«¿ya terminaste?» después de terminar: dice que ya está" "tramo '--- SOLO ---' '--- YA TERMINASTE ---' | grep -q 'panel: dice «Ya está el de'"
ok "con la pantalla apagada también avisa, sin esperar 15 minutos" "tramo '--- YA TERMINASTE ---' '--- APAGADA ---' | grep -q 'encargos: listo, se avisa' && grep -qE '^avisos con la pantalla apagada: [1-9]' '$E'"
