# Arranca el Android de prueba y deja las ayudas. No se ejecuta solo: lo carga inicio-celular.sh (ya definió S, R y P)
SDK="$ANDROID_HOME"; IMG="system-images;android-${API:-34};google_apis;${ABI:-x86_64}"; export PATH="$SDK/platform-tools:$SDK/emulator:$SDK/cmdline-tools/latest/bin:$PATH"
bien() { echo "✓ $1" | tee -a "$R"; }; mal() { echo "✗ $1" | tee -a "$R"; }; es() { if [ "$2" = "1" ]; then bien "$1"; else mal "$1"; fi; }
hay() { adb logcat -d -s "$1" 2>/dev/null | grep -cE "$2"; }
espera() { local i; for i in $(seq 1 "$3"); do [ "$(hay "$1" "$2")" -gt 0 ] && { echo 1; return; }; sleep 1; done; echo 0; }
banco() { local q="$1"; shift; adb shell am broadcast -n $P/.BancoReceiver --es hace "$q" "$@" > /dev/null; }
orden() { local op="$1"; shift; banco orden --es op "$op" "$@"; }
foto() { adb exec-out screencap -p ${2:+-d "$2"} > "$S/$1.png"; }
frente() { adb shell dumpsys activity activities | grep -m1 -E 'topResumedActivity|mResumedActivity' | grep -oE '[A-Za-z0-9_.]+/[A-Za-z0-9_.$]+' | head -1; }
esta() { local i; for i in $(seq 1 "${2:-10}"); do frente | grep -qE "$1" && { echo 1; return; }; sleep 1; done; echo "   al frente: $(frente)" >&2; echo 0; }
# Lo que hay en pantalla, leído como lo lee TalkBack: «hay» dice si está; «donde», en qué punto
mira() { adb shell rm -f /sdcard/v.xml; adb shell uiautomator dump /sdcard/v.xml > /dev/null 2>&1; adb shell cat /sdcard/v.xml > "$S/v.xml" 2> /dev/null; python3 - "$S/v.xml" "$1" <<'PY'
import html,re,sys
for n in re.findall(r'<node [^>]*>', open(sys.argv[1], encoding='utf-8', errors='replace').read()):
    if any(t and re.search(sys.argv[2], html.unescape(t)) for t in re.findall(r' (?:text|content-desc)="([^"]*)"', n)):
        a,b,c,d = map(int, re.search(r'bounds="\[(-?\d+),(-?\d+)\]\[(-?\d+),(-?\d+)\]"', n).groups()); print((a+c)//2, (b+d)//2); break
PY
}
ve() { local i; for i in 1 2 3 4 5; do [ -n "$(mira "$1")" ] && { echo 1; return; }; sleep 1; done; echo 0; }
toca() { local i b; for i in 1 2 3 4; do b="$(mira "$1")"; [ -n "$b" ] && { adb shell input tap $b; sleep "${2:-1}"; return; }; sleep 1; done; echo "   no encontré «$1»" >&2; { echo "── no encontré «$1»"; adb shell uiautomator dump /sdcard/v2.xml; adb shell dumpsys window | grep -E "mCurrentFocus|mFocusedApp|mFocusedWindow"; adb shell dumpsys activity activities | grep -E "^ *\* (Hist|Task)|topResumed" | head -12; adb logcat -d | tail -60; } >> "$S/que-pasa.txt" 2>&1; return 1; }

adb() { timeout 90 "$SDK/platform-tools/adb" "$@"; }     # ninguna espera sin límite: un Android que no arranca tiene que decirse en minutos

# avdmanager y emulator no buscan los Android en la misma carpeta si no se les dice
export ANDROID_AVD_HOME="$HOME/.android/avd"; mkdir -p "$ANDROID_AVD_HOME"
for k in 1 2 3; do yes | sdkmanager --install emulator platform-tools "$IMG" > "$S/sdk.txt" 2>&1; [ -x "$SDK/emulator/emulator" ] && [ -d "$SDK/system-images" ] && break; tail -n 5 "$S/sdk.txt"; sleep 15; done
echo no | avdmanager create avd --force -n lurveta --abi google_apis/${ABI:-x86_64} --package "$IMG" --device ${EQUIPO:-pixel_6} | tail -1; emulator -list-avds
type antes > /dev/null 2>&1 && antes     # lo que una prueba necesite cambiarle al celular simulado antes de prenderlo
nohup "$SDK/emulator/emulator" -port 5554 -avd lurveta -no-window -noaudio -no-boot-anim -no-snapshot -no-metrics -gpu swiftshader_indirect -camera-back virtualscene -memory 4096 -accel on > "$S/emulador.txt" 2>&1 &
EMU=$!; trap 'adb emu kill > /dev/null 2>&1; kill $EMU 2>/dev/null' EXIT
LISTO=0; for i in $(seq 1 100); do kill -0 $EMU 2>/dev/null || break; [ "$(adb shell getprop sys.boot_completed 2>/dev/null | tr -d '\r')" = "1" ] && { LISTO=1; break; }; sleep 3; done
[ $LISTO = 1 ] || { mal "el Android de prueba arranca"; tail -n 40 "$S/emulador.txt"; exit 1; }
echo "arrancó en ${SECONDS} s"; adb shell input keyevent 82; adb shell svc power stayon true; adb shell settings put secure immersive_mode_confirmations confirmed; adb logcat -G 8M; adb logcat -c
