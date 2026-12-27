# Tramo 391 (pruebas independientes): la app lista, con sus ganchos, en el inicio de siempre. Las pruebas en sí, en filo.sh
preparar
P='paso:|fin ok|panel: dice'; N=$QUIEN
al_frente() { $ADB shell dumpsys activity activities | grep -m1 -E 'topResumedActivity|mResumedActivity' | grep -oE '[A-Za-z0-9_.]+/[A-Za-z0-9_.$]+' | head -1; }
# «uiautomator dump» apaga la accesibilidad mientras mira, y con ella a Nexa: la pantalla la mira ella misma
VE=0; pantalla() { local i; for i in 1 2 3 4; do VE=$((VE + 1)); gancho "--es que_se_ve $RANDOM$VE" 1; $ADB logcat -d -v raw -s NexaVe | tac | awk '/^vuelta /{exit} {print}' | tac > "$S/v20.xml"; grep -q '^fin ' "$S/v20.xml" && grep -q '<node' "$S/v20.xml" && return 0; sleep 1; done; return 0; }
se_ve() { local i; for i in 1 2 3 4; do pantalla; grep -qE "$1" "$S/v20.xml" && { echo sí; return; }; sleep 2; done; echo no; }
toca() { pantalla; local b; b="$(python3 - "$S/v20.xml" "$1" <<'PY'
import re,sys
for n in re.findall(r'<node [^>]*>', open(sys.argv[1], encoding='utf-8', errors='replace').read()):
    if re.search(sys.argv[2], ' '.join(re.findall(r'(?:text|content-desc)="([^"]*)"', n)).strip()):
        a,b,c,d = map(int, re.search(r'bounds="\[(-?\d+),(-?\d+)\]\[(-?\d+),(-?\d+)\]"', n).groups()); print((a+c)//2, (b+d)//2); break
PY
)"; [ -n "$b" ] || { echo "no encontré «$1»"; return 0; }; $ADB shell input tap $b; sleep "${2:-1}"; }
lista() { local i m; for i in $(seq 1 30); do m="lista$RANDOM"; gancho "--es que_se_ve $m" 1; [ "$($ADB logcat -d -s NexaVe | grep -c "fin $m")" -gt 0 ] && break; done; gancho "--es oido_prueba 1" 1; gancho "--es wa_prueba 1" 1; }
lista; $ADB shell input keyevent 3; sleep 2; $ADB logcat -c || true
echo "=== MIRADA ==="; . "$DIR/vista.sh"; echo "--- FIN MIRADA ---"
