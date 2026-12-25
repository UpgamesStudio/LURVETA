# Lurveta OS en un servidor

La idea: un Android siempre a mano, con Lurveta OS de inicio, que Nexa usa como su propio celular. Sirve para probar cada cambio antes de tener las gafas.

## Qué pide

Lurveta OS corre sobre Android, así que hace falta un Android. En un servidor hay dos formas:

- **Emulador:** necesita que la máquina deje usar KVM.
- **Android en contenedor (redroid):** no usa KVM, pero necesita el módulo `binder` del núcleo y un contenedor con todos los permisos. Es lo que instala la carpeta `servidor/`; cada cambio se prueba instalándolo de cero en un Ubuntu 24.04 (`pruebas/servidor.sh`).

Railway no da ninguna de las dos cosas a sus servicios: lo dijo una persona de su equipo en el foro hace unos tres años y su asistente automático este año.

## Cómo queda separado

- En otro proveedor o en otra máquina, nunca en el proyecto de producción.
- Con una cuenta de prueba de Lurveta. Sin llaves, variables, base de datos ni usuarios de producción.
- El puerto de `adb` y la pantalla solo escuchan en la propia máquina (`127.0.0.1`). Quien quiera verla entra por SSH con llave o por una red privada. Un `adb` abierto a internet le da el Android, y con redroid quizá la máquina entera, a cualquiera.
- Nexa sigue sin acceso a apps de bancos.
- Se puede borrar y crear de nuevo sin perder nada: lo que importa está en el repositorio.

## Qué no se prueba ahí

Las cámaras de verdad, el retraso entre moverse y ver, el calor, el peso, la comodidad, la óptica, el micrófono en la calle, las llamadas y la batería.
