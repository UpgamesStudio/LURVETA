"""Baja de Wikimedia Commons una mano abierta y una con el pulgar y el índice juntos, solo si su licencia deja mostrarlas, y anota
de quién son. Con ellas las capturas de la prueba se pueden guardar. Uso: fotos-libres.py <carpeta>"""
import html, json, os, re, sys, time, urllib.parse, urllib.request
AG = {'User-Agent': 'LurvetaOS-pruebas/1.0'}
FOTOS = {'pellizco': ['OK_Hand_Gesture.jpg', 'OK_Sign.jpg', 'OK_Hand_Gesture_(cropped).jpg', 'Okay.jpg'],
         'abierta': ['Open_Palm_of_the_Left_Hand,_Fingers.jpg', 'OpenHand.JPG', 'Palm_hand.JPG', 'Hand.JPG', 'FHand.jpg']}
def pide(u):
    for k in range(3):
        try: return urllib.request.urlopen(urllib.request.Request(u, headers=AG), timeout=30).read()
        except OSError as e: print('  otra vez:', e); time.sleep(4 * (k + 1))
    raise OSError(u)
def limpio(s): return re.sub(r'\s+', ' ', html.unescape(re.sub(r'<[^>]+>', ' ', s or ''))).strip()[:120]
d = sys.argv[1]; cred = []
for papel, nombres in FOTOS.items():
    n = 0
    for f in nombres:
        try:
            q = urllib.parse.urlencode({'action': 'query', 'titles': 'File:' + f, 'prop': 'imageinfo', 'iiprop': 'extmetadata|url|mime', 'iiurlwidth': 960, 'format': 'json'})
            i = next(iter(json.loads(pide('https://commons.wikimedia.org/w/api.php?' + q))['query']['pages'].values())).get('imageinfo')
            if not i: print('no está:', f); continue
            i = i[0]; m = i['extmetadata']; lic = limpio(m.get('LicenseShortName', {}).get('value')); autor = limpio(m.get('Artist', {}).get('value'))
            if not re.match(r'(CC0|CC BY(-SA)? \d|Public domain)', lic) or i['mime'] != 'image/jpeg': print('no sirve:', f, lic, i['mime']); continue
            n += 1; open(os.path.join(d, f'{papel}{"" if n == 1 else n}.jpg'), 'wb').write(pide(i.get('thumburl') or i['url']))
            cred.append(f'{papel}{"" if n == 1 else n}: «{f}», de {autor or "autor no indicado"}, {lic}. {i["descriptionurl"]}'); print(cred[-1])
        except (OSError, KeyError, ValueError) as e: print('falló', f, e)
open(os.path.join(d, 'CREDITOS.txt'), 'w').write('Fotos de Wikimedia Commons, recortadas y puestas sobre un fondo gris:\n' + '\n'.join(cred) + '\n')
sys.exit(0 if {'pellizco', 'abierta'} <= {re.match('[a-z]+', c).group() for c in cred} else 1)
