ok "queda puesta y sigue puesta tras reiniciar" "tramo 'PUESTA ---' 'TRAS REINICIAR ---' | grep -qE 'alertas 1'"
ok "la mira sola, sin gancho, y avisa que llegó" "tramo 'TRAS REINICIAR ---' 'AVISA SOLA ---' | grep -q 'panel: dice «¡«Focus Timer» ya tiene 203'"
ok "deja también la notificación" "grep -qE '^notificaciones: .*(Llegaste|Focus)' \"$E\""
ok "avisa una sola vez" "[ \$(tramo 'TRAS REINICIAR ---' 'AVISA SOLA ---' | grep -c 'creador: llegó una alerta') = 1 ] && grep -q 'al volver a mirar: 0\$' \"$E\""
