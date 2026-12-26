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

## La parte que trabaja: navegador y encargos
Va al lado de Android y puede ir sola, sin él: gasta mucha menos memoria. Necesita la fila de encargos encendida en Lurveta (`NEXA_CASA=1`).

1. En Lurveta, con tu sesión, crea una casa (`POST /casa/equipos`). Su clave se ve una sola vez.
2. En el servidor: `sudo bash servidor/encargos.sh instalar https://lurveta.com`. Pide la clave sin mostrarla.

**Varias personas a la vez.** `instalar https://lurveta.com 4` deja cuatro carriles. Cada carril hace un encargo a la vez, con su navegador, su carpeta y su red; no ve a los demás. Al terminar queda vacío: los archivos ya están en Lurveta. Cambiar cuántos son: `sudo bash servidor/encargos.sh carriles 6`. La clave tiene que ser la de una casa común con al menos esos carriles.

`pruebas/encargos-medida.js` mide cuánta memoria y procesador gasta cada uno con webs de verdad.

Después: `sudo bash servidor/encargos.sh estado`, `apagar`, `prender`, `actualizar` (trae los arreglos de seguridad del navegador), `clave` o `borrar`.

- **Dos contenedores sin permisos de más,** sin puertos abiertos y sin escribir en el disco del servidor. El que trabaja tiene la clave y la carpeta; el navegador no ve ninguna de las dos.
- **El navegador solo lee** y solo ve internet: ni este servidor, ni Android, ni la red del proveedor. No llena formularios ni descarga.
- **Cada encargo estrena navegador** y tiene su propia carpeta, que se borra a los 30 días.
- Chromium va sin su encierro propio, porque dentro de un contenedor pediría permisos que no conviene dar. Lo encierran el contenedor y el muro de red.
- La clave del modelo no está aquí. Se queda en Lurveta, que también cuenta los topes.

## Lo que no trae
Google Play, cámaras, micrófono, línea telefónica ni voz de Google. Las órdenes le llegan escritas.
