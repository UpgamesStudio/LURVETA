#!/bin/bash
# Rueda todos los planos. Se puede parar y volver a lanzar: no repite los cuadros que ya están en cuadros/.
# Uso: PYTHON=/ruta/al/python/con/bpy ./rodar.sh [--alto]
cd "$(dirname "$0")"
for p in fachada mesa boceto carpeta ciudad llegada tuyo interruptor cuartos patio cielo; do "${PYTHON:-python3}" escenas.py $p "$@" 2>&1 | grep -E 'CUADRO|Error:'; done
