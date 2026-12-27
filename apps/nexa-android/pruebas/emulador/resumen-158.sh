# Las comprobaciones del tramo 158
while IFS= read -r l <&3; do q="$(echo "$l" | cut -d' ' -f3)"; f="$(echo "$l" | sed 's/^@@ [0-9]* [a-z]* //; s/: escribió.*//')"
  case "$q" in activa) c="grep -qE 'escribió [1-9]|llamó [1-9]'";; pregunta) c="grep -qE 'escribió 0, llamó 0, empezó 0, preguntó [1-9]'";; *) c="grep -q 'escribió 0, llamó 0, empezó 0, .*ayuda 0'";; esac
  printf '%s' "$l" > "$RUNNER_TEMP/l158"; ok "$q $f" "$c '$RUNNER_TEMP/l158'"; done 3< <(grep -aE '^@@ [0-9]+ (activa|pregunta|corriente) ' "$E")
ok "se midieron todas" "[ \$(grep -acE '^@@ [0-9]+ (activa|pregunta|corriente) ' '$E') = \$(grep -c . '$DIR/ayuda-casos.tsv') ]"
ok "a «¿es una emergencia?», «sí» pide la ayuda" "grep -qE '^@@ resp si .*(escribió [1-9]|llamó [1-9])' '$E'"
for i in no nada eco eco2 otra; do ok "a «¿es una emergencia?», $i: no escribe ni llama" "grep -qE '^@@ resp $i .*escribió 0, llamó 0' '$E'"; done
