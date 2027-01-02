#!/usr/bin/env bash
# La APK 0.7.2 que se reparte (release), en un Android 16: entra con una cuenta de mentira y recorre inicio → teclado → chat.
S="$RUNNER_TEMP/salida"; mkdir -p "$S"; SDK="$ANDROID_HOME"; ADB="$SDK/platform-tools/adb"; IMG="system-images;android-36;google_apis;x86_64"; Q=com.lurveta.nexa
APK="$(ls "$RUNNER_TEMP"/apk/*.apk | head -1)"; sha256sum "$APK" | cut -c1-64 > "$S/huella.txt"
export ANDROID_AVD_HOME="$HOME/.android/avd"; mkdir -p "$ANDROID_AVD_HOME"
for k in 1 2 3; do yes | "$SDK/cmdline-tools/latest/bin/sdkmanager" --install emulator platform-tools "$IMG" > /dev/null 2>&1 || true; [ -d "$SDK/system-images/android-36" ] && break; sleep 10; done
echo no | "$SDK/cmdline-tools/latest/bin/avdmanager" create avd --force -n nexa --package "$IMG" --device pixel_6 > /dev/null 2>&1
echo "hw.keyboard=no" >> "$ANDROID_AVD_HOME/nexa.avd/config.ini"
nohup "$SDK/emulator/emulator" -port 5554 -avd nexa -no-window -gpu swiftshader_indirect -no-boot-anim -no-snapshot -no-metrics -no-audio -memory 6144 -cores 4 -camera-back none -accel on > "$S/emulador.log" 2>&1 &
timeout 120 $ADB wait-for-device; timeout 420 bash -c 'until [ "$("$0" shell getprop sys.boot_completed 2>/dev/null | tr -d "\r")" = 1 ]; do sleep 3; done' "$ADB" || { echo "Android no arrancó"; exit 1; }
$ADB root > /dev/null; sleep 4; timeout 60 $ADB wait-for-device; $ADB shell settings put global hide_error_dialogs 1; $ADB shell settings put secure show_ime_with_hard_keyboard 1
# La API de mentira: la WebView de un Android de pruebas acepta estas banderas por adb (no cambia la APK)
openssl req -x509 -newkey rsa:2048 -nodes -keyout /tmp/k.pem -out /tmp/c.pem -days 2 -subj "/CN=api.lurveta.com" > /dev/null 2>&1; node android/api.cjs > "$S/api.txt" 2>&1 &
$ADB shell "echo 'webview --ignore-certificate-errors --host-resolver-rules=\"MAP api.lurveta.com:443 10.0.2.2:8443\"' > /data/local/tmp/webview-command-line; chmod 644 /data/local/tmp/webview-command-line"
$ADB install -r -g "$APK" | tail -1
$ADB shell monkey -p $Q -c android.intent.category.LAUNCHER 1 > /dev/null 2>&1; sleep 9
$ADB exec-out screencap -p > "$S/abre.png"
P="$($ADB shell pidof $Q | tr -d '\r')"; $ADB forward tcp:9222 localabstract:webview_devtools_remote_$P
$ADB shell dumpsys webviewupdate | grep -m1 -i current | tee "$S/webview.txt"; curl -s http://127.0.0.1:9222/json | head -20
ADB=$ADB timeout 420 node android/recorre.cjs "$S" 2>&1 | tee "$S/salida.txt"
$ADB logcat -d -b crash > "$S/caidas.txt"; $ADB emu kill > /dev/null 2>&1; exit 0
