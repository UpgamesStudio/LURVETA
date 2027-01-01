#!/usr/bin/env bash
# Prepara la segunda revisión del nombre «nexa» (OidoTexto.java): compila el puente a whisper.cpp y trae el modelo.
#   bash apps/nexa-android/herramientas/oido-texto.sh <carpeta de trabajo>
# Los flujos de GitHub lo corren ANTES de que exista la llave de firma: así ningún código de terceros corre con ella. Gradle solo
# empaqueta lo que queda en jniLibs y assets (no van en el repositorio).
#  · whisper.cpp (MIT), versión fija y comprobada por su commit
#  · el modelo base de Whisper (MIT), cuantizado, comprobado por su SHA-256
# Salen tres bibliotecas: la de cualquier ARM de 64 bits; la de los ARM de 2018 en adelante (usa sus instrucciones de producto punto y
# media precisión: la misma cuenta en mucho menos tiempo, y la que toca en casi todos los celulares); y la de x86_64, para que el Android
# de prueba corra la misma APK que se reparte.
set -euo pipefail
T="${1:?falta la carpeta de trabajo}"; A="$(cd "$(dirname "$0")/.." && pwd)/android/app/src/main"; mkdir -p "$T"
COMMIT=96ec4d9823e9d0211944172da35f9f29134af990
MODELO_SHA=1c4df6962b06cb1bbadd27997ed706f116f764b1c1cdf472f8cd3c4dfc98a731
NDK="${ANDROID_NDK_LATEST_HOME:-${ANDROID_NDK_HOME:?falta el NDK}}"
traer() { for i in 1 2 3 4; do "$@" && return 0; sleep $((i * 10)); done; return 1; }
traer git clone -q --depth 1 --branch v1.9.6 https://github.com/ggml-org/whisper.cpp "$T/whisper.cpp"
[ "$(git -C "$T/whisper.cpp" rev-parse HEAD)" = "$COMMIT" ] || { echo "::error::whisper.cpp no es la versión fija"; exit 1; }
R="$(find "$NDK" -name llvm-readelf | head -1)"; S="$(find "$NDK" -name llvm-strip | head -1)"
biblioteca() {      # abi nombre opciones…
  local abi="$1" nom="$2"; shift 2
  cmake -S "$A/cpp" -B "$T/$nom-$abi" -DWHISPER_DIR="$T/whisper.cpp" -DNOMBRE="$nom" -DCMAKE_TOOLCHAIN_FILE="$NDK/build/cmake/android.toolchain.cmake" \
    -DANDROID_ABI="$abi" -DANDROID_PLATFORM=android-26 -DCMAKE_BUILD_TYPE=Release "$@" > "$T/$nom-$abi.txt" 2>&1 || { tail -40 "$T/$nom-$abi.txt"; return 1; }
  cmake --build "$T/$nom-$abi" -j 4 --target "$nom" >> "$T/$nom-$abi.txt" 2>&1 || { tail -60 "$T/$nom-$abi.txt"; return 1; }
  mkdir -p "$A/jniLibs/$abi"; "$S" --strip-unneeded -o "$A/jniLibs/$abi/lib$nom.so" "$T/$nom-$abi/lib$nom.so"
  # Todo dentro de una sola biblioteca: si quedó pidiendo otra .so de whisper, ggml u OpenMP, no abriría en el teléfono
  if "$R" -d "$A/jniLibs/$abi/lib$nom.so" | grep NEEDED | grep -qiE 'whisper|ggml|omp|c\+\+_shared'; then echo "::error::lib$nom.so ($abi) depende de otra biblioteca"; return 1; fi
  # Android 15 con páginas de 16 KB: cada tramo de la biblioteca tiene que ir alineado a 16 KB o no abre
  if "$R" -lW "$A/jniLibs/$abi/lib$nom.so" | awk '$1=="LOAD" && $NF!="0x4000" && $NF!="0x10000" {m=1} END {exit !m}'; then echo "::error::lib$nom.so ($abi) no va alineada a 16 KB"; return 1; fi
}
biblioteca arm64-v8a oido_texto -DGGML_CPU_ARM_ARCH=armv8-a
biblioteca arm64-v8a oido_texto_rapido -DGGML_CPU_ARM_ARCH=armv8.2-a+dotprod+fp16
biblioteca x86_64 oido_texto_rapido -DGGML_SSE42=ON -DGGML_AVX=ON -DGGML_AVX2=ON -DGGML_FMA=ON -DGGML_F16C=ON -DGGML_BMI2=ON
# El modelo, comprimido aquí mismo a 4 bits (46 MB) con la herramienta de whisper.cpp: la cuenta de producto punto lo lee de a cuatro
# filas y es unas dieciséis veces más rápido que como venía. Da siempre el mismo archivo, y se comprueba
mkdir -p "$A/assets/oido-texto"; M="$A/assets/oido-texto/ggml-base-q4_0.bin"
traer curl -fsSL -o "$T/ggml-base.bin" https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-base.bin
cmake -S "$T/whisper.cpp" -B "$T/aqui" -DCMAKE_BUILD_TYPE=Release -DBUILD_SHARED_LIBS=OFF > "$T/aqui.txt" 2>&1 && cmake --build "$T/aqui" -j 4 --target whisper-quantize >> "$T/aqui.txt" 2>&1 || { tail -40 "$T/aqui.txt"; exit 1; }
"$(find "$T/aqui" -type f -name whisper-quantize | head -1)" "$T/ggml-base.bin" "$M" q4_0 > /dev/null
echo "$MODELO_SHA  $M" | sha256sum -c - || { echo "::error::el modelo no es el que se midió"; exit 1; }
ls -l "$A/jniLibs/"*/liboido* "$M"; sha256sum "$A/jniLibs/"*/liboido*
