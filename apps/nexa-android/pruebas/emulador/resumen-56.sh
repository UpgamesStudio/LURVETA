# Las comprobaciones del tramo 56 (0.7): lo que le toca a una rutina o a un recordatorio mientras la persona habla. El 57 las repite en la pública.
R='=== LO QUE ESPERA'
C1="tramo '$R' '--- ESPERA ---'"; C2="tramo '--- ESPERA ---' '--- YA NO ---'"; C3="tramo '--- YA NO ---' '--- RECUERDA ---'"; C4="tramo '--- RECUERDA ---' '--- SE CERRO ---'"; C5="tramo '--- SE CERRO ---' '--- RECORDATORIO ---'"
ok "mientras la persona habla con Nexa, la rutina no la corta" "$C1 | grep -q '^mientras habla: hechas 0, brillo 200\$'"
ok "al terminar la hace, una sola vez" "$C1 | grep -qE '^al terminar: hechas 1, brillo 1?[0-9]{1,2}\$'"
ok "si se quitó los audífonos antes, ya no la hace y queda un aviso" "$C2 | grep -qE '^ya no era así: hechas 0, brillo 200, avisos [1-9]'"
ok "lo que recuerda espera y sale una sola vez" "$C3 | grep -q '^mientras habla: dichas 0\$' && $C3 | grep -q '^al terminar: dichas 1\$'"
ok "si Android cierra la app mientras esperaba, al volver lo dice, una sola vez" "$C4 | grep -q '^tras cerrarse: dichas 1\$'"
ok "un recordatorio que suena en medio de la conversación espera a que termine" "$C5 | grep -q 'recordatorios: Nexa está hablando con la persona, espero' && [ \$($C5 | grep -c 'panel: dice «.*pagar el horno') -ge 2 ]"
[ "$T" = 57 ] && ok "con el plan vencido, la que solo recuerda sigue y la otra queda en pausa" "tramo '--- RECORDATORIO ---' '--- VENCIDO ---' | grep -q '^vencido: dichas 1, brillo 200\$'"
ok "el Android de prueba llegó hasta el final" "grep -q 'FIN LO QUE ESPERA' \$E"
