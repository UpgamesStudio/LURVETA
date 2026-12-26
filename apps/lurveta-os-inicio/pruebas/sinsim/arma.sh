#!/usr/bin/env bash
# Arma SinSim para usarla con app_process. Uso: arma.sh <salida.jar>
set -eu
D="$(cd "$(dirname "$0")" && pwd)"; J="$1"; T="$(mktemp -d)"; B="$(ls -d "$ANDROID_HOME"/build-tools/* | sort -V | tail -1)"; P="$(ls -d "$ANDROID_HOME"/platforms/android-*/android.jar | sort -V | tail -1)"
javac -nowarn -source 11 -target 11 -cp "$P" -d "$T" "$D"/*.java 2>&1 | grep -v '^warning\|^Note\|^[0-9]* warning' || true
"$B/d8" --min-api 28 --lib "$P" --output "$J" "$T"/*.class; ls -l "$J" | awk '{print "herramienta de prueba: " $5 " bytes"}'
