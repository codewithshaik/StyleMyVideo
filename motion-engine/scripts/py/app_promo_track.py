"""Original track for the app-promo film: 128.571 BPM (one beat = exactly 14 frames at 30 fps / 28 at 60), 92 beats.
Everything is synthesised here; no samples.
Usage: app_promo_track.py <out.wav>"""
import sys
import numpy as np, soundfile as sf
from scipy.signal import butter, sosfilt
SR=48000; BEAT=28/60; N=92; L=int((N*BEAT+0.05)*SR); rng=np.random.default_rng(7)
T=lambda b:int(round(b*BEAT*SR))
def filt(x,f,kind,o=2): return sosfilt(butter(o,np.array(f)/(SR/2),kind,output='sos'),x,axis=0)
def add(bus,x,b,g=1,pan=0):
    i=T(b); x=x[:max(0,L-i)]
    if x.ndim==1: x=np.stack([x*np.cos((pan+1)*np.pi/4),x*np.sin((pan+1)*np.pi/4)],1)*1.2
    bus[i:i+len(x)]+=x*g
t=lambda d:np.arange(int(d*SR))/SR
bus=lambda:np.zeros((L,2))
def saw(f,d,det=(0,),ph=None):
    x=t(d); o=np.zeros(len(x))
    for k in det:
        p=(x*f*2**(k/1200)+(rng.random() if ph is None else ph))%1; o+=2*p-1
    return o/len(det)**.6
hz=lambda m:440*2**((m-69)/12)
# drums
x=t(.36); kick=np.sin(2*np.pi*(47*x+ (170/38)*(1-np.exp(-38*x))))*np.exp(-x*8.5); kick[:200]+=rng.normal(0,.35,200)*np.linspace(1,0,200); kick=np.tanh(kick*1.8)*.85
x=t(.24); cl=filt(rng.normal(0,1,len(x)),[900,7500],'band'); env=np.exp(-x*22); 
for d in(.0,.011,.022): env+=np.where(x>=d,np.exp(-(x-d)*160),0)*.9
clap=cl*env*.55
x=t(.05); hat=filt(rng.normal(0,1,len(x)),8500,'high')*np.exp(-x*95)
x=t(.2); ohat=filt(rng.normal(0,1,len(x)),7500,'high')*np.exp(-x*17)
x=t(2.6); crash=filt(rng.normal(0,1,(len(x),2)),4500,'high')*np.exp(-x*2.1)[:,None]*.5
x=t(.12); rim=np.sin(2*np.pi*1700*x)*np.exp(-x*70)+np.sin(2*np.pi*820*x)*np.exp(-x*55)
D,Hh,B,S,P,V,F=[bus() for _ in range(7)]
full=lambda b:(8<=b<48)or(52<=b<71)or(78<=b<86)
kicks=[]
for b in range(N):
    if full(b) or (48<=b<52 and b%2==0): add(D,kick,b,.95); kicks.append(b)
    if full(b) and b%2==1: add(D,clap,b,.62)
    if b in(15,35,47,65): 
        for k in(.5,.75): add(D,clap,b+k,.34)
    if b>=4 and b<88:
        for q in range(4):
            g=[.20,.10,.0,.14][q]*(1 if full(b) else .55); add(Hh,hat,b+q*.25+(.02 if q%2 else 0),g*(.85+.3*rng.random()),.25*(-1)**q)
    if (16<=b<48)or(52<=b<71)or(78<=b<86): add(Hh,ohat,b+.5,.26)
    if full(b) and b%4==2: add(D,rim,b+.75,.22,.4)
for b in(8,16,27,36,52,78,88): add(D,crash,b,.55)
# build-ups: snare rolls + noise risers into the drops
for a,z in((4,8),(48,52),(74,78)):
    s=a
    while s<z-.01:
        p=(s-a)/(z-a); add(D,clap,s,.10+.32*p); s+=.5 if p<.5 else .25
    x=t((z-a)*BEAT); n=rng.normal(0,1,(len(x),2)); p=(x/x[-1]); lo=filt(n,[600,3000],'band'); hi=filt(n,[3000,12000],'band')
    add(F,(lo*(1-p)[:,None]*.5+hi*p[:,None])*(p**2.2)[:,None]*.34,a)
# harmony: F# minor, 4-beat chords
ch=[(42,[66,69,73,76]),(38,[66,69,74,78]),(45,[64,69,73,76]),(40,[64,68,71,76])]
at=lambda b:ch[int(b//4)%4]
for bar in range(0,N,4):
    root,notes=at(bar)
    # pad
    if bar<88:
        d=4*BEAT; x=t(d); y=np.zeros((len(x),2))
        for i,m in enumerate(notes): y[:,i%2]+=saw(hz(m-12),d,(-9,0,8)); y[:,(i+1)%2]+=saw(hz(m-12),d,(-6,4,11))*.7
        y=filt(y,900 if bar<8 or bar in(48,72,76) else 1500,'low'); y*=np.minimum(1,np.minimum(x/.04,(d-x)/.04))[:,None]; add(P,y,bar,.055)
    # stabs: syncopated
    if 8<=bar<88 and bar!=48:
        for off in(0,.75,1.5,2.75,3.5):
            if not(full(bar+off)): continue
            d=.23; x=t(d); y=np.zeros((len(x),2))
            for i,m in enumerate(notes): 
                w=saw(hz(m),d,(-12,-4,5,13)); y[:,0]+=w*(.8 if i%2 else 1); y[:,1]+=np.roll(w,190)*(1 if i%2 else .8)
            e=np.exp(-x*15); y=filt(y,[260,4200],'band')*e[:,None]; add(S,y,bar+off,.15)
    # pluck melody
    mel=[(0,76),(.5,73),(1,78),(1.5,76),(2.25,73),(3,71),(3.5,73)] if (bar//4)%2==0 else [(0,81),(.75,78),(1.5,76),(2,73),(2.75,76),(3.5,78)]
    for off,m in mel:
        b=bar+off
        if b>=86: continue
        g=.16 if b<8 or 48<=b<52 or 71<=b<78 else (.11 if (b>=16) else .0)
        if g==0: continue
        d=.42; x=t(d); y=(np.sin(2*np.pi*hz(m)*x+1.6*np.exp(-x*22)*np.sin(2*np.pi*hz(m)*2*x))+.3*np.sin(2*np.pi*hz(m+12)*x)*np.exp(-x*20))*np.exp(-x*9)*np.minimum(1,x/.002)
        for k in range(3): add(V,y,b+k*.75,g*.42**k,(-.55,.55,-.2)[k] if k else 0)
    # vocal-like formant chop on the phrase ends (synthesised "oh")
    if bar%8==4 and full(bar):
        for off,m in((2.5,66),(3,69),(3.5,66)):
            d=.3; x=t(d); src=saw(hz(m)*1,d,(-5,5)); y=sum(filt(src,[f*.9,f*1.1],'band')*a for f,a in((480,1),(860,.8),(2500,.25)))
            add(V,y*np.minimum(1,np.minimum(x/.015,(d-x)/.08)),bar+off,.5)
    # bass
    for off,l in((.5,.42),(1.5,.42),(2.25,.2),(2.5,.42),(3.5,.42)):
        b=bar+off
        if not full(b): continue
        m=root if off!=3.5 else root+(12 if (bar//4)%2 else 7); d=l*BEAT; x=t(d); y=np.sin(2*np.pi*hz(m)*x)+.45*filt(saw(hz(m),d,(0,)),520,'low'); y=np.tanh(1.5*y)*np.minimum(1,np.minimum(x/.004,(d-x)/.02)); add(B,y,b,.36)
# final hit + tail
root,notes=42,[54,61,66,69,73,78]
x=t(4*BEAT); y=np.zeros((len(x),2))
for i,m in enumerate(notes): y[:,0]+=saw(hz(m),x[-1]+1/SR,(-10,0,9))[:len(x)]; y[:,1]+=saw(hz(m),x[-1]+1/SR,(-7,3,12))[:len(x)]
y=filt(y,2600,'low')*np.exp(-x*1.5)[:,None]; add(S,y,88,.10); add(D,kick,88,1.15)
sub=np.sin(2*np.pi*(hz(30)*x+18*(1-np.exp(-6*x))/6))*np.exp(-x*1.9); add(D,sub,88,.75)
# stop: silence the bed for the last half beat before the big hits
def duck(z,l,g):
    for X in(D,Hh,B,S,P,V): X[T(z-l):T(z)]*=g
duck(8,.5,.12); duck(78,.5,.12); duck(88,1,.15)
# sidechain
sc=np.ones(L); r=t(.30); shape=1-.78*np.exp(-r*9)*np.minimum(1,1)
for b in kicks: i=T(b); n=min(len(r),L-i); sc[i:i+n]=np.minimum(sc[i:i+n],shape[:n])
for X in(B,S,P): X*=sc[:,None]
V*=(.55+.45*sc)[:,None]
# small room
def verb(X,g):
    o=X.copy()
    for d,a in((.029,.5),(.043,.42),(.071,.33),(.113,.24),(.171,.17)): k=int(d*SR); o[k:]+=X[:-k,::-1]*a*g
    return o
mix=D+Hh+B+verb(S,.6)+P+verb(V,.9)+F
mix=filt(mix,28,'high'); mix[-int(.35*SR):]*=np.linspace(1,0,int(.35*SR))[:,None]**1.5
mix=np.tanh(mix*1.15/np.percentile(np.abs(mix),99.7)*.8); mix*=.86/np.abs(mix).max()
sf.write(sys.argv[1],mix,SR,subtype='PCM_24'); print('ok',len(mix)/SR)
