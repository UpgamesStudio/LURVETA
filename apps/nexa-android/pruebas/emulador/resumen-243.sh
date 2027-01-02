n=0; while IFS= read -r l; do n=$((n+1)); f="${l#*: }"; f="${f%% ·*}"; x=$(sed -nE 's/.*esperado ([0-9]+) .*/\1/p' <<< "$l"); ok "${l%% *} $f" "grep -qE ' salió $x( |$)' <<< '$l'"; done < <(grep -E '^[a-z][0-9]+ cuenta: ' "$E")
ok "se probaron todas" "[ $n = 15 ] || [ $n = 9 ]"; ok "Nexa no se reinició sola" "grep -q '^CIERRES de más: 0' '$E'"; grep -aE '^([a-z][0-9]+ cuenta|CIERRE)' "$E"
