# Arranca el Android de prueba y deja las ayudas. No se ejecuta solo: lo cargan emulador.sh y con-nexa.sh (ya definieron S, R y P)
SDK="$ANDROID_HOME"; IMG="system-images;android-34;google_apis;x86_64"; export PATH="$SDK/platform-tools:$SDK/emulator:$SDK/cmdline-tools/latest/bin:$PATH"
bien() { echo "✓ $1" | tee -a "$R"; }; mal() { echo "✗ $1" | tee -a "$R"; }; es() { if [ "$2" = "1" ]; then bien "$1"; else mal "$1"; fi; }
hay() { adb logcat -d -s "$1" 2>/dev/null | grep -cE "$2"; }
espera() { local i; for i in $(seq 1 "$3"); do [ "$(hay "$1" "$2")" -gt 0 ] && { echo 1; return; }; sleep 1; done; echo 0; }
banco() { local q="$1"; shift; adb shell am broadcast -n $P/.BancoReceiver -a $P.BANCO --es que "$q" "$@" > /dev/null; }
orden() { local op="$1"; shift; banco orden --es op "$op" "$@"; }
foto() { adb exec-out screencap -p ${2:+-d "$2"} > "$S/$1.png"; }

# captura de lo que sale a las gafas: espera a que el PNG termine de escribirse (sin tarjeta gráfica tarda) y revisa que esté entero
externa() { banco captura --es nombre "$1"; [ "$(espera BANCO "captura: $1 0" 40)" = 1 ] || { echo 0; return; }; adb exec-out run-as $P cat files/$1.png > "$S/$1.png" 2>/dev/null; tail -c 12 "$S/$1.png" | grep -aqc IEND && echo 1 || echo 0; }
pantalla_externa() { adb shell settings put global overlay_display_devices 3840x1080/320; sleep 5; D="$(adb shell dumpsys display | grep -oE 'mDisplayId=[0-9]+' | sort -u | grep -v '=0$' | head -1 | cut -d= -f2 | tr -d '\r')"; echo "pantalla externa: $D"; }
gafas() { adb logcat -c; adb shell am start --display "$D" -n $P/.VisorActivity --es modo GAFAS --ez prueba true -f 0x18000000 > /dev/null 2>&1; }

adb() { timeout 90 "$SDK/platform-tools/adb" "$@"; }     # ninguna espera sin límite: un Android que no arranca tiene que decirse en minutos

# avdmanager y emulator no buscan los Android en la misma carpeta si no se les dice
export ANDROID_AVD_HOME="$HOME/.android/avd"; mkdir -p "$ANDROID_AVD_HOME"
for k in 1 2 3; do yes | sdkmanager --install emulator platform-tools "$IMG" > "$S/sdk.txt" 2>&1; [ -x "$SDK/emulator/emulator" ] && [ -d "$SDK/system-images" ] && break; tail -n 5 "$S/sdk.txt"; sleep 15; done
echo no | avdmanager create avd --force -n gafas --abi google_apis/x86_64 --package "$IMG" --device pixel_6 | tail -1; emulator -list-avds
nohup "$SDK/emulator/emulator" -port 5554 -avd gafas -no-window -noaudio -no-boot-anim -no-snapshot -no-metrics -gpu swiftshader_indirect -camera-back virtualscene -memory 4096 -accel on > "$S/emulador.txt" 2>&1 &
EMU=$!; trap 'adb emu kill > /dev/null 2>&1; kill $EMU 2>/dev/null' EXIT
LISTO=0; for i in $(seq 1 100); do kill -0 $EMU 2>/dev/null || break; [ "$(adb shell getprop sys.boot_completed 2>/dev/null | tr -d '\r')" = "1" ] && { LISTO=1; break; }; sleep 3; done
[ $LISTO = 1 ] || { mal "el Android de prueba arranca"; tail -n 40 "$S/emulador.txt"; exit 1; }
echo "arrancó en ${SECONDS} s"; adb shell input keyevent 82; adb shell svc power stayon true; adb shell settings put secure immersive_mode_confirmations confirmed; adb logcat -G 8M; adb logcat -c
