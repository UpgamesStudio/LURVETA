# Arranca el Android de prueba y deja las ayudas. No se ejecuta solo: lo cargan emulador.sh y con-nexa.sh (ya definieron S, R y P)
SDK="$ANDROID_HOME"; IMG="system-images;android-34;google_apis;x86_64"; export PATH="$SDK/platform-tools:$SDK/emulator:$SDK/cmdline-tools/latest/bin:$PATH"
bien() { echo "✓ $1" | tee -a "$R"; }; mal() { echo "✗ $1" | tee -a "$R"; }; es() { if [ "$2" = "1" ]; then bien "$1"; else mal "$1"; fi; }
hay() { timeout 20 adb logcat -d -s "$1" 2>/dev/null | grep -cE "$2"; }
espera() { local i; for i in $(seq 1 "$3"); do [ "$(hay "$1" "$2")" -gt 0 ] && { echo 1; return; }; sleep 1; done; echo 0; }
banco() { local q="$1"; shift; timeout 20 adb shell am broadcast -n $P/.BancoReceiver -a $P.BANCO --es que "$q" "$@" > /dev/null; }
orden() { local op="$1"; shift; banco orden --es op "$op" "$@"; }
foto() { timeout 30 adb exec-out screencap -p ${2:+-d "$2"} > "$S/$1.png"; }

externa() { banco captura --es nombre "$1"; sleep 3; adb shell run-as $P cat files/$1.png > "$S/$1.png" 2>/dev/null; [ "$(stat -c %s "$S/$1.png" 2>/dev/null || echo 0)" -gt 20000 ] && echo 1 || echo 0; }
pantalla_externa() { adb shell settings put global overlay_display_devices 3840x1080/320; sleep 5; D="$(adb shell dumpsys display | grep -oE 'mDisplayId=[0-9]+' | sort -u | grep -v '=0$' | head -1 | cut -d= -f2 | tr -d '\r')"; echo "pantalla externa: $D"; }
gafas() { adb logcat -c; adb shell am start --display "$D" -n $P/.VisorActivity --es modo GAFAS --ez prueba true -f 0x18000000 > /dev/null 2>&1; }

yes | sdkmanager "$IMG" platform-tools emulator > /dev/null 2>&1
echo no | avdmanager create avd -n gafas -k "$IMG" -d pixel_6 --force > /dev/null 2>&1
emulator -avd gafas -no-window -no-audio -no-boot-anim -no-snapshot -gpu swiftshader_indirect -camera-back virtualscene -memory 4096 > "$S/emulador.txt" 2>&1 &
EMU=$!; trap 'adb emu kill > /dev/null 2>&1; kill $EMU 2>/dev/null' EXIT
timeout 300 adb wait-for-device; for i in $(seq 1 150); do [ "$(adb shell getprop sys.boot_completed 2>/dev/null | tr -d '\r')" = "1" ] && break; sleep 2; done
adb shell input keyevent 82; adb shell svc power stayon true; adb logcat -G 8M; adb logcat -c
