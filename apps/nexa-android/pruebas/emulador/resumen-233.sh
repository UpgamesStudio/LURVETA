n=0; while IFS= read -r l; do i="${l% *}"; f="${l#*: }"; f="${f% · salió*}"; n=$((n+1)); case "$f" in *«sigue»|*«») continue;; esac; ok "$i $f: no sale" "grep -q 'al final salió 0' <<< '$l'"; done < <(grep -E '^[arup][0-9]+ cuenta: ' "$E")
ok "se probaron las 17" "[ $n = 17 ]"; ok "Nexa no se reinició sola" "grep -q '^CIERRES de más: 0' '$E'"; grep -aE '^([arup][0-9]+ cuenta|CIERRE)' "$E"
