# Las comprobaciones del tramo 60 (0.7): avisos de Lurveta que llegan cuando Nexa no puede hablar. El 69 las repite en la pública. Lo carga resumen.sh.
R='=== AVISOS QUE ESPERAN'
B1="tramo '$R' '--- BLOQUEADO ---'"; B2="tramo '--- BLOQUEADO ---' '--- SILENCIO ---'"; B3="tramo '--- SILENCIO ---' '--- LO PIDIO ---'"; B4="tramo '--- LO PIDIO ---' '--- LO LEYO ---'"
B5="tramo '--- LO LEYO ---' '--- SE CERRO ---'"; B6="tramo '--- SE CERRO ---' '--- APAGADOS ---'"; B7="tramo '--- APAGADOS ---' '--- OTRA CUENTA ---'"
ok "bloqueado: «Te llegó algo de Lurveta» una sola vez, y no dice qué" "$B1 | grep -q '^bloqueado: te llegó algo 1, dijo cuál 0\$'"
ok "al desbloquear salen los dos, juntos y una sola vez" "[ \$($B1 | grep -c 'panel: dice «2 comentarios en «Musicor»') = 1 ] && ! $B1 | grep -q 'panel: dice «@'"
ok "en silencio no habla, y al quitarlo lo dice una vez" "$B2 | grep -q '^en silencio: 0\$' && [ \$($B2 | grep -c 'panel: dice «@dora comentó') = 1 ]"
ok "si los pide ella, no se los repite" "$B3 | grep -q 'panel: dice «.*Musicor' && [ \$($B3 | grep -c 'panel: dice «.*\\(eva\\|comentarios en\\)') = 1 ]"
ok "si lo leyó en la app, no lo anuncia" "$B4 | grep -q '^leído en la app: 0\$'"
ok "si la app se cierra antes de decirlo, o se acaba de actualizar, lo dice al volver, una vez" "$B5 | grep -q '^como recién actualizada: 0\$' && [ \$($B5 | grep -c 'panel: dice «@gina comentó') = 1 ]"
ok "si apaga los avisos, lo pendiente se olvida; lo nuevo sí llega" "$B6 | grep -q '^apagados: hugo 0\$' && [ \$($B6 | grep -c 'panel: dice «@ines comentó') = 1 ]"
ok "si entra otra persona, los avisos empiezan apagados y no oye nada de la anterior" "$B7 | grep -q '^otra persona: 0\$' && $B7 | grep -q 'lurveta: entró otra cuenta; sus avisos están apagados'"
ok "cuando vuelve la primera los conserva: no le suelta lo viejo y sí le dice lo nuevo" "$B7 | grep -q '^al volver: 0\$' && $B7 | grep -q 'sus avisos siguen prendidos' && [ \$($B7 | grep -c 'panel: dice «@lina comentó') = 1 ]"
ok "el Android de prueba llegó hasta el final" "grep -q 'FIN AVISOS QUE ESPERAN' \$E"
