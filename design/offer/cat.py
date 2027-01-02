"""Offer the cat: signed-distance body, groomed fur, scarf, window lantern. Run: python cat.py <pose> <out.png> [opts]"""
import numpy as np, math
from skimage.measure import marching_cubes
from scipy.ndimage import gaussian_filter, map_coordinates
from scipy.spatial import cKDTree

def hexc(h):
    c=np.array([int(h[i:i+2],16)/255 for i in (1,3,5)]); return np.where(c<=.04045,c/12.92,((c+.055)/1.055)**2.4)
ORANGE,DARK,CREAM,INK,YEL,PINK=map(hexc,("#ea7416","#9c3f0d","#fff0d8","#1d1522","#ffc53d","#e88f84"))
V=lambda *a:np.array(a,float)
def rot(rx=0,ry=0,rz=0):
    a,b,c=np.radians([rx,ry,rz]);X=np.array([[1,0,0],[0,np.cos(a),-np.sin(a)],[0,np.sin(a),np.cos(a)]])
    Y=np.array([[np.cos(b),0,np.sin(b)],[0,1,0],[-np.sin(b),0,np.cos(b)]]);Z=np.array([[np.cos(c),-np.sin(c),0],[np.sin(c),np.cos(c),0],[0,0,1]]);return Z@Y@X
def ell(p,c,r):
    q=(p-np.array(c))/np.array(r);k=np.linalg.norm(q,axis=-1);g=np.linalg.norm(q/np.array(r),axis=-1)+1e-9;return k*(k-1)/g
def cap(p,a,b,ra,rb):
    a,b=np.array(a,float),np.array(b,float);d=b-a;t=np.clip(((p-a)@d)/(d@d+1e-12),0,1);return np.linalg.norm(p-a-t[...,None]*d,axis=-1)-(ra+(rb-ra)*t),t
def smin(a,b,k): h=np.clip(k-np.abs(a-b),0,None)/k;return np.minimum(a,b)-h*h*k*.25
def smax(a,b,k): return -smin(-a,-b,k)
sst=lambda a,b,x:(lambda t:t*t*(3-2*t))(np.clip((x-a)/(b-a),0,1))
mix=lambda a,b,t:a+(b-a)*np.asarray(t)[...,None]
def bez(P,n):
    P=np.array(P,float);out=[]
    Q=np.vstack([2*P[0]-P[1],P,2*P[-1]-P[-2]])
    for i in range(len(P)-1):
        for t in np.linspace(0,1,n,endpoint=False):
            a,b,c,d=Q[i:i+4];out.append(.5*((2*b)+(c-a)*t+(2*a-5*b+4*c-d)*t*t+(3*b-a-3*c+d)*t**3))
    out.append(P[-1]);return np.array(out)

# ---------- head, in its own space: the face looks along -y
EYE=dict(x=.262,y=-.385,z=.03,r=.205)
def head_sdf(p,open_=0.,ear=(0,0)):
    q=p.copy();q[...,0]=np.abs(q[...,0]);s=p[...,0]
    d=ell(q,(0,.02,.03),(.67,.55,.53))
    d=smin(d,ell(q,(.36,-.08,-.2),(.33,.36,.27)),.2)
    d=smin(d,ell(q,(.095,-.50,-.2),(.145,.15,.115)),.09)
    d=smin(d,ell(q,(0,-.46,-.29-.05*open_),(.13,.13,.09)),.08)
    d=smin(d,ell(q,(0,-.50,-.08),(.09,.13,.09)),.1)
    e=q.copy()
    for side in (0,1):
        m=(s<0) if side==0 else (s>=0)
        a=ear[side]
        if a: e[m]=(q[m]-V(.42,.05,.36))@rot(0,a,0)+V(.42,.05,.36)
    f=e.copy();f[...,1]=(f[...,1]-.04)*1.55
    c1,_=cap(f,(.385,0,.30),(.56,0,.80),.25,.065)
    inn=e.copy();inn[...,1]=(inn[...,1]+.13)*1.3
    c2,_=cap(inn,(.40,0,.40),(.55,0,.75),.165,.03)
    d=smin(d,smax(c1*.75,-c2*.8,.03),.09)
    if open_>0:
        d=smax(d,-ell(p,(0,-.60,-.285),(.105*open_+.02,.17,.085*open_)),.02)
    return d
def head_col(p,nrm,ear=(0,0)):
    x,y,z=p.T;ax=np.abs(x);c=np.tile(ORANGE,(len(p),1))
    c=mix(c,DARK,sst(.6,.1,np.abs(nrm[:,2]-1))*0)
    top=sst(.27,.36,z)*sst(.25,.1,y)
    st=np.maximum(sst(.05,.028,ax),sst(.045,.024,np.abs(ax-.145-.12*(z-.3))))*top*sst(.9,.6,z)
    ck=sst(.45,.54,ax)*np.maximum(sst(.036,.02,np.abs(z+.02-.25*(ax-.5))),sst(.036,.02,np.abs(z+.17-.12*(ax-.5))))*sst(.35,.28,z)
    bk=sst(.1,.25,y)*sst(.05,.03,np.abs(((z+.05)%.24)-.12))*sst(.5,.4,z)
    c=mix(c,DARK,np.clip(st+ck+bk,0,1)*.92)
    mz=np.sqrt((ax/.27)**2+((z+.245)/.155)**2);c=mix(c,CREAM,sst(1.12,.88,mz)*sst(-.2,-.3,y))
    c=mix(c,CREAM,sst(-.27,-.36,z)*sst(.05,-.1,y))
    br=np.sqrt(((ax-.25)/.13)**2+((z-.285)/.05)**2);c=mix(c,CREAM,sst(1.1,.7,br)*sst(-.1,-.2,y)*.8)
    c=mix(c,hexc("#fff0d8"),0*x)
    inner=(z>.40)&(ax>.3)&(nrm[:,1]<-.1);a2=np.clip((z-.36)/.45,0,1)
    w=np.abs(ax-(.40+.155*(z-.40)/.37))/(.16*(1-a2)+.025);e=sst(1.0,.7,w)*inner*sst(.36,.44,z)
    c=mix(c,mix(np.tile(PINK,(len(p),1)),CREAM,.35*np.ones(len(p))),e)
    return c,e

# ---------- mesh helpers
def march(f,lo,hi,h):
    ax=[np.arange(a,b,h) for a,b in zip(lo,hi)];G=np.stack(np.meshgrid(*ax,indexing='ij'),-1).reshape(-1,3)
    D=np.concatenate([f(G[i:i+400000]) for i in range(0,len(G),400000)]).reshape([len(a) for a in ax])
    v,fc,_,_=marching_cubes(D,0);v=v*h+np.array(lo);g=np.stack(np.gradient(gaussian_filter(D,1)),-1)
    n=np.stack([map_coordinates(g[...,i],((v-np.array(lo))/h).T,order=1) for i in range(3)],-1);n/=np.linalg.norm(n,axis=1,keepdims=True)+1e-9
    return v,fc[:,::-1],n
def sample(v,f,n,N,rng):
    a=np.linalg.norm(np.cross(v[f[:,1]]-v[f[:,0]],v[f[:,2]]-v[f[:,0]]),axis=1);i=rng.choice(len(f),N,p=a/a.sum())
    u=np.sqrt(rng.random(N));w=rng.random(N);b=np.stack([1-u,u*(1-w),u*w],1)
    P=(v[f[i]]*b[...,None]).sum(1);M=(n[f[i]]*b[...,None]).sum(1);return P,M/np.linalg.norm(M,axis=1,keepdims=True)
def groom(P,M,comb,length,rng,lift=.5,clump=.55,nclump=9000,K=5):
    """Strands: leave along the normal, lie down along the comb, tips gather into locks."""
    T=comb-(comb*M).sum(1,keepdims=True)*M;T/=np.linalg.norm(T,axis=1,keepdims=True)+1e-6
    R=rng.normal(size=P.shape)*.16;L=length*rng.uniform(.7,1.15,len(P));ts=np.linspace(0,1,K)
    S=np.stack([P+(M*lift*t*(1-.35*t)+ (T*.95+R)*(t**1.25))[:]*L[:,None] for t in ts],1)
    c=rng.choice(len(P),min(nclump,len(P)),replace=False);_,j=cKDTree(P[c]).query(P);tip=S[c][j]
    amt=(clump*ts**1.6)[None,:,None]*rng.uniform(.5,1,(len(P),1,1))
    return S*(1-amt)+(P[:,None]*0+tip)*amt

# ---------- poses
BASE=dict(head=V(0,-.04,1.60),hr=(0,0,0),ear=(0,0),open=0,smile=1.,eyes='open',gaze=(0,0),lid=.0,tilt=0,low=0,
  body=[((0,.03,.62),(.41,.35,.40)),((0,.02,.93),(.31,.27,.30))],
  armL=[(-.27,-.02,1.02),(-.44,-.10,.82),(-.42,-.24,.64)],armR=[(.27,-.02,1.02),(.44,-.10,.82),(.42,-.24,.64)],
  legs=[((-.2,.03,.38),(-.215,-.02,.14),(-.225,-.13,.115),0),((.2,.03,.38),(.215,-.02,.14),(.225,-.13,.115),0)],
  tail=[(0,.30,.42),(.18,.62,.30),(.52,.70,.45),(.66,.60,.85),(.58,.58,1.18),(.72,.56,1.36)],
  neck=V(0,-.0,1.13),nr=(-4,0,0),scarf=.30,end=[(.16,-.33,1.10),(.22,-.44,.95),(.20,-.45,.72)],lantern=None,props=[],belly=1)
def P_(**k): d=dict(BASE);d.update(k);return d
def mir(a): return [(-x,y,z) for x,y,z in a]
