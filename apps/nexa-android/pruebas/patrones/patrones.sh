#!/usr/bin/env bash
# Corre las pruebas puras anotando cada patrón que usan y los pasa por ICU, el motor de Android: bash patrones.sh <clases compiladas>
set -euo pipefail
# El Java 21 trae por dentro con qué retocar una clase sin bajar nada; en GitHub viene instalado, pero no es el que se usa por defecto
[ -z "${JAVA_HOME_21_X64:-}" ] || export JAVA_HOME="$JAVA_HOME_21_X64" PATH="$JAVA_HOME_21_X64/bin:$PATH"
D="$(cd "$(dirname "$0")" && pwd)"; C="$1"; T="$(mktemp -d)"; X="--add-exports java.base/jdk.internal.org.objectweb.asm=ALL-UNNAMED"; mkdir -p "$T/p/java/util/regex" "$T/o" "$T/s" "$T/f/java/util/regex"
cp "$D/RxLog.java" "$T/f/java/util/regex/"; javac $X -d "$T/o" "$D/Haz.java"; javac --patch-module java.base="$T/f" -d "$T/p" "$T/f/java/util/regex/RxLog.java"; java $X -cp "$T/o" Haz "$T/p"
for c in "$D"/../*Prueba.java; do n="$(basename "$c" .java)"; a=""; case "$n" in VozPropiaPrueba) a="$D/../../../.." ;; HablaPrueba) a="$D/../habla.txt 1" ;; ContratoPrueba) continue ;; esac
  echo "$n${a:+ $a}"; done | xargs -P 4 -L 1 sh -c 'timeout 60 java --patch-module java.base="$0/p" -Dpatrones="$0/s" -Dfile.encoding=UTF-8 -cp "$1" com.lurveta.nexa.$2 $3 $4 > /dev/null 2>&1 || true' "$T" "$C" || true
cat "$T"/s/*.txt | sort -u | python3 "$D/icu.py"
