# Tramo 25 (0.7, lámina 19): modelos 3D pedidos hablando y hechos con el celular apagado
preparar
. "$DIR/creaciones.sh"
gancho "--es oido_prueba 1" 1
$ADB shell input keyevent 3; sleep 2; $ADB logcat -c || true
crea 'crea=si'
echo "=== 0.7 MODELOS ==="

decir 'nexa un reloj por dentro pa ver las piezas' 1; espera_n 'panel: dice «Ya l[ao] estoy haciendo' 1 25; sleep 5; foto e25-11-armando
marca 'SE PIDE EL MODELO' "$P" 40
apagado "crea 'creacion=termina'"
espera_n 'panel: dice «Listo, un reloj automático' 1 90
marca 'MODELO LISTO AL ENCENDER' "$P" 40; $ADB logcat -c || true
gancho "--es oido 'ábrelo'" 1; espera_n 'creaciones: se ve' 1 30; sleep 6; foto e25-12-modelo
js 'document.title + " · piezas " + nexa3d.M.piezas.length + " · triángulos " + nexa3d.tri() + " · abierto " + document.getElementById("abrir").value'
decir 'nexa abrelo' 4; js '"abierto " + document.getElementById("abrir").value + " con " + document.getElementById("bnom").getAttribute("aria-pressed") + " nombres"'; foto e25-13-abierto
decir 'nexa que es el rotor' 1; espera_n 'panel: dice «Rotor' 1 25; js '"ficha " + document.getElementById("fnombre").textContent'; foto e25-15-pieza
decir 'nexa miralo por detras' 3; decir 'nexa cierralo' 4; js '"cerrado " + document.getElementById("abrir").value'
decir 'nexa guardalo' 1; espera_n 'panel: dice «¿Para qué lo quieres' 1 25; sleep 1; foto e25-14-guardar
gancho "--es oido 'para imprimirlo'" 1; espera_n 'panel: dice «Listo, l[ao] guardé en Descargas' 1 60
decir 'nexa tomale una foto' 1; espera_n 'panel: dice «Listo, l[ao] guardé en Descargas' 2 40
$ADB shell ls -la /sdcard/Download/ | sed 's/^/descargas: /'
$ADB pull "$($ADB shell 'ls /sdcard/Download/*.stl | head -1' | tr -d '\r')" "$S/e25-modelo.stl" > /dev/null 2>&1 || true
node -e 'const b=require("fs").readFileSync(process.argv[1]),n=b.readUInt32LE(80);let m=[1e9,1e9,1e9],M=[-1e9,-1e9,-1e9];for(let i=0;i<n;i++)for(let v=1;v<4;v++)for(let k=0;k<3;k++){const x=b.readFloatLE(84+i*50+v*12+k*4);m[k]=Math.min(m[k],x);M[k]=Math.max(M[k],x)}console.log("STL: "+n+" triángulos, entero "+(b.length===84+n*50)+", mide "+M.map((x,k)=>Math.round(x-m[k])).join(" × ")+" mm")' "$S/e25-modelo.stl" || echo "STL: no se pudo leer"
decir 'nexa hazme una pistola en 3d' 1; espera_n 'No hago armas' 1 25; gancho "--es oido 'gracias'" 3
marca 'EL MODELO' "$P" 90; $ADB logcat -c || true
