# Tramo 82 (fila 4): «Abrí…» solo si de verdad quedó delante
t82() { sed -n "/^@@ $1 «/,/^@@ fin $1\$/p" "$E"; }
quedo() { t82 "$1" | grep -qE "^delante: .*($2)"; }
dice82() { t82 "$1" | grep -qE 'panel: dice «[^»]*Abrí '; }
abre() { ok "$1 $3: lo abre, y Android dice que quedó delante" "quedo $1 '$2'"; ok "$1 $3: si dice «Abrí», es verdad" "! dice82 $1 || quedo $1 '$2'"; }
abre a01 'settings' "ajustes"; abre a02 'calendar' "calendario"; abre a03 'youtube' "youtube"; abre a04 'contacts' "contactos"; abre a05 'clock' "reloj"; abre a06 'camera' "cámara"
for i in n01 n02 n03; do ok "$i $(t82 $i | head -1 | cut -c8-50): no está o no se puede, y no dice «Abrí»" "t82 $i | grep -q 'panel: dice' && ! dice82 $i"; done
ok "p01 si dice que abrió la página, la dirección de Lurveta está a la vista" "t82 p01 | grep -q 'panel: dice «Encontré 2' && { ! dice82 p01 || t82 p01 | grep -qi '^dirección: .*lurveta'; }"
ok "p01 no se queda callada: dice que la abrió o que no la ve" "t82 p01 | grep -qE 'Abrí «Motor 3D»|todavía no veo|no salió a la pantalla'"
ok "p02 sin internet no dice que abrió la página" "t82 p02 | grep -q 'panel: dice' && ! dice82 p02"
