#!/usr/bin/env python3
"""Compara dos mapping.txt de R8: qué clases y miembros quedaron en una y no en la otra."""
import re, sys
def lee(f):
    d, c = {}, None
    for l in open(f, encoding='utf-8'):
        if l.startswith('#') or not l.strip(): continue
        if not l[0].isspace():
            m = re.match(r'(\S+) -> (\S+):', l); c = m.group(1) if m else None
            if c: d[c] = set()
        elif c and '#' != l.strip()[:1]:
            m = re.match(r'\s+(?:\d+:\d+:)?(.*?)(?::\d+)* -> (\S+)', l)
            if m: d[c].add(re.sub(r':\d+(?::\d+)?$', '', m.group(1)))
    return d
a, b = lee(sys.argv[1]), lee(sys.argv[2])
print('@ clases: la que se reparte %d, la copia de prueba %d' % (len(a), len(b)))
fa, fb = sorted(set(a) - set(b)), sorted(set(b) - set(a))
print('@ solo en la que se reparte: %d %s' % (len(fa), fa[:40])); print('@ solo en la copia: %d %s' % (len(fb), [c for c in fb if 'Synthetic' not in c][:60]))
S = lambda s: {m for m in s if 'Synthetic' not in m and 'lambda$' not in m}
x = [(c, sorted(S(a[c]) - S(b[c])), sorted(S(b[c]) - S(a[c]))) for c in sorted(set(a) & set(b)) if 'Synthetic' not in c and S(a[c]) != S(b[c])]
print('@ fuera de com.lurveta, clases distintas: %s' % [c for c, p, q in x if not c.startswith('com.lurveta')][:40]); print('@ clases a las que les falta algo en la que se reparte, sin contar ganchos: ver la lista')
print('@ clases con miembros distintos: %d' % len(x))
for c, p, q in x[:120]: print('@   %s · solo en la que se reparte: %s · solo en la copia: %s' % (c, p[:5], q[:8]))
