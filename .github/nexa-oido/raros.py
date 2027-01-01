import numpy as np
# Sonidos que no son voz, en ventanas del mismo largo que las de la casa: tonos, acordes que laten, pitidos, zumbidos, ruido y silencio
r=np.random.default_rng(3); SR=16000; L=28799; t=np.arange(L)/SR; V=[]; N=[]
def pon(n,x,g): V.append((np.clip(x*g,-1,1)+r.normal(0,5e-4,L)).astype('<f4')); N.append(n)
for g in (.03,.1,.3,.8):
    for f in (110,220,262,330,392,440,660,880,1000,1500,2000,3000): pon('tono',np.sin(2*np.pi*f*t+r.uniform(0,6)),g)
    for q in range(24):
        k=r.choice([196,220,247,262,294,330,349,392,440,523],3,replace=False); h=r.uniform(2,8)
        pon('acorde que late',sum(np.sin(2*np.pi*f*t) for f in k)/3*(1-.8*(.5+.5*np.sin(2*np.pi*h*t+r.uniform(0,6)))),g)
    for q in range(12): pon('pitidos',np.sin(2*np.pi*r.uniform(600,3000)*t)*((t*r.uniform(1,5))%1<.4),g)
    for q in range(12): pon('barrido',np.sin(2*np.pi*np.cumsum(np.linspace(r.uniform(100,900),r.uniform(900,4000),L))/SR),g)
    for q in range(12): pon('ruido',np.convolve(r.normal(0,.4,L+20),np.ones(int(r.integers(1,20)))/3,'same')[:L],g)
    for q in range(8): pon('zumbido',np.sign(np.sin(2*np.pi*60*t))*.5+.3*np.sin(2*np.pi*120*t),g)
for q in range(20): pon('silencio',np.zeros(L),1)
np.concatenate(V).tofile('raros.f32'); open('raros.txt','w').write('\n'.join(N)); print(len(N))
