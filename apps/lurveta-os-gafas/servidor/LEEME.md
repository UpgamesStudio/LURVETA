# La casa de Nexa: instalarla en un servidor

Un Android siempre prendido, con Lurveta OS de inicio. No es parte de la Lurveta que usan todos y no lleva ninguna de sus llaves.

**Hace falta:** un servidor con Ubuntu 24.04, 4 GB de memoria (8 si va a tener más herramientas) y 40 GB de disco. No sirve Railway, ni un servidor que no deje cargar módulos del núcleo.

## Pasos
1. **Crear el servidor** en la página del proveedor, con Ubuntu 24.04 y tu llave SSH. La cuenta, el pago y los términos son tuyos.
2. **Copiar** esta carpeta y los dos APK: `scp -r servidor LurvetaOS.apk Nexa.apk ubuntu@IP:`
3. **Instalar:** `ssh ubuntu@IP`, y ahí `sudo bash servidor/instalar.sh LurvetaOS.apk Nexa.apk`
4. **Verla** desde tu computador. En una ventana: `ssh -N -L 5555:127.0.0.1:5555 ubuntu@IP`. En otra: `adb connect 127.0.0.1:5555 && scrcpy -s 127.0.0.1:5555`

Los dos APK van firmados con la misma llave: si no, se rechazan entre sí.

## Cuidarla
`sudo casa estado`, `foto`, `reiniciar`, `respaldo`, `volver <archivo>` o `borrar`.

## Puertas
- De afuera solo entra SSH con llave. `adb` escucha únicamente en `127.0.0.1`.
- El Android sale a internet, pero no llega a la máquina, a otras redes privadas ni a los datos internos del proveedor.
- Corre con todos los permisos porque redroid lo pide. Por eso el servidor no guarda nada más.
- Con una cuenta de prueba de Lurveta. Sin apps de bancos y sin tus sesiones personales.

## Lo que no trae
Google Play, cámaras, micrófono, línea telefónica ni voz de Google. Las órdenes le llegan escritas.
