# Las comprobaciones del tramo 56 (temporal, fila 12). Lo carga resumen.sh.
ok "letra normal: la hoja queda idéntica, punto por punto" "cmp e56-1.0-business-antes.png e56-1.0-business-despues.png && cmp e56-1.0-largo-antes.png e56-1.0-largo-despues.png && cmp e56-1.0-whatsapp-antes.png e56-1.0-whatsapp-despues.png"
ok "letra al doble: «WhatsApp Business» cambia, y «WhatsApp» solo queda igual" "! cmp e56-2.0-business-antes.png e56-2.0-business-despues.png && cmp e56-2.0-whatsapp-antes.png e56-2.0-whatsapp-despues.png"
ok "las dieciséis fotos salieron" "[ \$(ls e56-*.png | wc -l) = 16 ]"
grep -E "cortes|corta" $E | sort | uniq -c | head -20
