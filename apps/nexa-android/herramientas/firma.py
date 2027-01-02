#!/usr/bin/env python3
"""Firma fija para las APK de prueba de Nexa, a partir de UNA sola frase secreta.

Por qué existe: cada compilación en GitHub creaba una firma nueva, y Android no deja instalar una APK encima de
otra con firma distinta. Con una firma fija, la versión nueva se instala sobre la anterior y no se pierden la
sesión, los permisos ni lo guardado en el teléfono.

Cómo funciona: la frase (secreto NEXA_FIRMA del repositorio) se estira con scrypt y de ahí salen, siempre iguales,
la llave RSA de 2048 bits y su certificado. La misma frase da siempre la misma firma; otra frase da otra firma.
La llave solo existe dentro de la máquina que compila: no se guarda en el repositorio ni sale en el registro.

Uso (dentro del flujo de GitHub):
    NEXA_FIRMA='la frase' python3 firma.py <carpeta>
        escribe <carpeta>/nexa-firma.p12 (alias «nexa») y <carpeta>/nexa-firma.clave, y muestra solo la huella
        del certificado, que es pública: va dentro de cada APK.
    NEXA_FIRMA_PUBLICA_1='…' NEXA_FIRMA_PUBLICA_2='…' python3 firma.py --publica <carpeta>
        lo mismo para la app pública, que tiene su propia firma: sale de dos frases, hacen falta las dos y nunca se usa
        NEXA_FIRMA en su lugar. Si falta alguna, no escribe nada y termina con 3; si alguna es corta o son iguales, con 4. Perderlas es no poder actualizarla nunca.
    python3 firma.py --autoprueba
        comprueba, con una frase de ejemplo, que la firma que sale es la de siempre.

Solo usa la biblioteca estándar de Python y openssl para empaquetar. No toca la red.
"""
import hashlib
import math
import os
import subprocess
import sys
import tempfile

SAL = b"lurveta-nexa-firma-de-prueba-v1"
SAL_PUBLICA = b"lurveta-nexa-firma-publica-v1"
NOMBRE, NOMBRE_PUBLICA = "Nexa, version de prueba", "Nexa"
E = 65537
PRIMOS = [2, 3, 5, 7, 11, 13, 17, 19, 23, 29, 31, 37, 41, 43, 47, 53, 59, 61, 67, 71, 73, 79, 83, 89, 97, 101, 103, 107,
          109, 113, 127, 131, 137, 139, 149, 151, 157, 163, 167, 173, 179, 181, 191, 193, 197, 199, 211, 223, 227, 229]
MINIMO = 16   # letras de la frase


def semilla(frase, sal=SAL):
    return hashlib.scrypt(frase.encode("utf-8"), salt=sal, n=2 ** 15, r=8, p=1, dklen=64, maxmem=2 ** 27)


def chorro(sem, etiqueta, largo):
    """Bytes que dependen solo de la semilla y de la etiqueta."""
    sal, i = b"", 0
    while len(sal) < largo:
        sal += hashlib.sha512(sem + b"|" + etiqueta + b"|" + i.to_bytes(8, "big")).digest()
        i += 1
    return sal[:largo]


def es_primo(n):
    for p in PRIMOS:
        if n == p:
            return True
        if n % p == 0:
            return False
    d, r = n - 1, 0
    while d % 2 == 0:
        d //= 2
        r += 1
    # Miller-Rabin con testigos fijos y otros sacados del propio número: el resultado no depende del azar
    testigos = PRIMOS[:24] + [2 + int.from_bytes(hashlib.sha256(n.to_bytes(256, "big") + bytes([k])).digest(), "big") % (n - 4) for k in range(16)]
    for a in testigos:
        x = pow(a, d, n)
        if x in (1, n - 1):
            continue
        for _ in range(r - 1):
            x = x * x % n
            if x == n - 1:
                break
        else:
            return False
    return True


def primo(sem, etiqueta):
    c = int.from_bytes(chorro(sem, etiqueta, 128), "big") | (3 << 1022) | 1
    while not (math.gcd(c - 1, E) == 1 and es_primo(c)):
        c += 2
    return c


# --- DER mínimo ---
def der(etq, cuerpo):
    n = len(cuerpo)
    if n < 128:
        largo = bytes([n])
    else:
        b = n.to_bytes((n.bit_length() + 7) // 8, "big")
        largo = bytes([0x80 | len(b)]) + b
    return bytes([etq]) + largo + cuerpo


def entero(v):
    return der(0x02, v.to_bytes(v.bit_length() // 8 + 1, "big"))


def sec(*partes):
    return der(0x30, b"".join(partes))


def oid(texto):
    p = [int(x) for x in texto.split(".")]
    cuerpo = bytes([p[0] * 40 + p[1]])
    for v in p[2:]:
        trozo = [v & 0x7F]
        v >>= 7
        while v:
            trozo.append(0x80 | (v & 0x7F))
            v >>= 7
        cuerpo += bytes(reversed(trozo))
    return der(0x06, cuerpo)


NULO = b"\x05\x00"
RSA = sec(oid("1.2.840.113549.1.1.1"), NULO)
SHA256_RSA = sec(oid("1.2.840.113549.1.1.11"), NULO)
SHA256_INFO = bytes.fromhex("3031300d060960864801650304020105000420")


def nombre(comun):
    def parte(o, texto):
        return der(0x31, sec(oid(o), der(0x0C, texto.encode("utf-8"))))
    return sec(parte("2.5.4.10", "Lurveta"), parte("2.5.4.3", comun))


def generar(frase, sal=SAL, comun=NOMBRE):
    """Devuelve (llave en DER PKCS#1, certificado en DER, clave para el almacén)."""
    sem = semilla(frase, sal)
    p, q = primo(sem, b"p"), primo(sem, b"q")
    if p < q:
        p, q = q, p
    n = p * q
    d = pow(E, -1, math.lcm(p - 1, q - 1))
    llave = sec(entero(0), entero(n), entero(E), entero(d), entero(p), entero(q), entero(d % (p - 1)), entero(d % (q - 1)), entero(pow(q, -1, p)))
    publica = sec(RSA, der(0x03, b"\x00" + sec(entero(n), entero(E))))
    vigencia = sec(der(0x17, b"260101000000Z"), der(0x18, b"20560101000000Z"))   # 30 años, fechas fijas
    cuerpo = sec(der(0xA0, entero(2)), entero(1), SHA256_RSA, nombre(comun), vigencia, nombre(comun), publica)
    k = (n.bit_length() + 7) // 8
    t = SHA256_INFO + hashlib.sha256(cuerpo).digest()
    m = int.from_bytes(b"\x00\x01" + b"\xff" * (k - len(t) - 3) + b"\x00" + t, "big")
    s = pow(m, d, n)
    assert pow(s, E, n) == m
    cert = sec(cuerpo, SHA256_RSA, der(0x03, b"\x00" + s.to_bytes(k, "big")))
    return llave, cert, chorro(sem, b"clave del almacen", 24).hex()


def pem(tipo, datos):
    import base64
    b = base64.b64encode(datos).decode()
    return "-----BEGIN %s-----\n%s\n-----END %s-----\n" % (tipo, "\n".join(b[i:i + 64] for i in range(0, len(b), 64)), tipo)


def huella(cert):
    return hashlib.sha256(cert).hexdigest()


def de_la_publica(una, dos):
    """Las dos frases, en su orden y sin que se puedan confundir al juntarlas."""
    return "%d|%s|%s" % (len(una), una, dos)


def escribir(frase, carpeta, sal=SAL, comun=NOMBRE):
    llave, cert, clave = generar(frase, sal, comun)
    os.makedirs(carpeta, exist_ok=True)
    viejo = os.umask(0o077)
    try:
        with tempfile.TemporaryDirectory() as tmp:
            kp, cp, pp = (os.path.join(tmp, x) for x in ("k.pem", "c.pem", "p"))
            for ruta, texto in ((kp, pem("RSA PRIVATE KEY", llave)), (cp, pem("CERTIFICATE", cert)), (pp, clave)):
                with open(ruta, "w") as f:
                    f.write(texto)
            salida = os.path.join(carpeta, "nexa-firma.p12")
            subprocess.run(["openssl", "pkcs12", "-export", "-inkey", kp, "-in", cp, "-name", "nexa", "-out", salida, "-passout", "file:" + pp],
                           check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        with open(os.path.join(carpeta, "nexa-firma.clave"), "w") as f:
            f.write(clave)
    finally:
        os.umask(viejo)
    return huella(cert)


# La firma que da la frase de ejemplo. Si un cambio en este archivo la altera, también cambiaría la firma real y
# habría que desinstalar la app para actualizarla: por eso la prueba la deja fija.
FRASE_DE_EJEMPLO = "esta frase es solo de ejemplo y no firma nada"
HUELLA_DE_EJEMPLO = "e749e16f83fc11f075901525350ac5e1c4f228342294c06f8ffb392a727f67a1"
HUELLA_PUBLICA_DE_EJEMPLO = "deab12942849e35b26046a5b1a5177bed8c9f62e3af4e9f39ea28c2e76dde875"


def publica(carpeta):
    una, dos = (os.environ.get("NEXA_FIRMA_PUBLICA_%d" % i, "").strip() for i in (1, 2))
    faltan = [n for n, f in (("NEXA_FIRMA_PUBLICA_1", una), ("NEXA_FIRMA_PUBLICA_2", dos)) if not f]
    if faltan:
        print("Falta " + " y ".join(faltan) + ": la pública no lleva su firma y no se puede publicar.")
        return 3
    cortas = [n for n, f in (("NEXA_FIRMA_PUBLICA_1", una), ("NEXA_FIRMA_PUBLICA_2", dos)) if len(f) < MINIMO]
    if cortas or una == dos:
        print(("Tiene que ser más larga, de %d letras o más: " % MINIMO + " y ".join(cortas) if cortas else "Las dos frases son iguales y tienen que ser distintas")
              + ". La pública no lleva su firma y no se puede publicar.")
        return 4
    print("Firma de la pública lista. Huella del certificado (pública): " + escribir(de_la_publica(una, dos), carpeta, SAL_PUBLICA, NOMBRE_PUBLICA))
    return 0


def main():
    if sys.argv[1:] == ["--autoprueba"]:
        h = huella(generar(FRASE_DE_EJEMPLO)[1])
        otra = huella(generar(FRASE_DE_EJEMPLO + ".")[1])
        bien = h == HUELLA_DE_EJEMPLO and otra != h
        print(("✓" if bien else "✗") + " firma fija: la frase de ejemplo da la huella de siempre" + ("" if bien else " (salió " + h + ")"))
        p = huella(generar(de_la_publica(FRASE_DE_EJEMPLO, FRASE_DE_EJEMPLO + "."), SAL_PUBLICA, NOMBRE_PUBLICA)[1])
        alreves = huella(generar(de_la_publica(FRASE_DE_EJEMPLO + ".", FRASE_DE_EJEMPLO), SAL_PUBLICA, NOMBRE_PUBLICA)[1])
        suya = p == HUELLA_PUBLICA_DE_EJEMPLO and p not in (h, otra, alreves)
        print(("✓" if suya else "✗") + " firma de la pública: la suya, siempre la misma y distinta de la de prueba" + ("" if suya else " (salió " + p + ")"))
        return 0 if bien and suya else 1
    if len(sys.argv) == 3 and sys.argv[1] == "--publica":
        return publica(sys.argv[2])
    if len(sys.argv) != 2:
        print(__doc__)
        return 2
    frase = os.environ.get("NEXA_FIRMA", "").strip()
    if len(frase) < MINIMO:
        print("NEXA_FIRMA falta o es muy corta: usa una frase de %d letras o más." % MINIMO)
        return 1
    print("Firma fija lista. Huella del certificado (pública): " + escribir(frase, sys.argv[1]))
    return 0


if __name__ == "__main__":
    sys.exit(main())
