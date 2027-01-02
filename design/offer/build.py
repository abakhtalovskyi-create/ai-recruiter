import bpy,sys,os,json,numpy as np,math,time
from cat import *
import poses
def body_parts(p,P,t_pts):
    q=p;D=[];I=[]
    d=ell(q,*P['body'][0])
    for b in P['body'][1:]: d=smin(d,ell(q,*b),.25)
    core=d;lab=[];
    limbs=[]
    for A in (P['armL'],P['armR']):
        a=bez(A,8);best=np.full(len(p),9.);bt=np.zeros(len(p))
        for i in range(len(a)-1):
            s0,s1=i/(len(a)-1),(i+1)/(len(a)-1)
            dd,t=cap(p,a[i],a[i+1],.125-.02*s0,.125-.02*s1);m=dd<best;best=np.where(m,dd,best);bt=np.where(m,s0+(s1-s0)*t,bt)
        h=np.linalg.norm(p-a[-1],axis=1)-.135;best2=smin(best,h,.06);bt=np.where(h<best,1,bt);limbs.append((best2,bt,a))
    for hip,ank,foot,yaw in P['legs']:
        dd,t=cap(p,hip,ank,.19,.14);R=rot(0,0,yaw);ft=ell((p-np.array(foot))@R,(0,-.03,0),(.145,.235,.115));
        toe=np.minimum.reduce([ell((p-np.array(foot))@R,(x,-.20,-.01),(.062,.075,.078)) for x in (-.075,0,.075)])
        ft=smin(ft,toe,.035)
        best=smin(dd,ft,.1);bt=np.where(ft<dd,1,t*.55);limbs.append((best,bt,np.array([hip,ank,foot],float)))
    best=np.full(len(p),9.);bt=np.zeros(len(p))
    for i in range(len(t_pts)-1):
        s0,s1=i/(len(t_pts)-1),(i+1)/(len(t_pts)-1);r=lambda s:.085+.03*math.sin(min(s,1)*2.6)
        dd,t=cap(p,t_pts[i],t_pts[i+1],r(s0),r(s1));m=dd<best;best=np.where(m,dd,best);bt=np.where(m,s0+(s1-s0)*t,bt)
    limbs.append((best,bt,t_pts));return core,limbs
def body_sdf(p,P,T):
    core,L=body_parts(p,P,T);d=core
    for i,(x,_,_) in enumerate(L): d=smin(d,x,(.1,.1,.14,.14,.06)[i])
    return d
def body_col(p,n,P,T):
    core,L=body_parts(p,P,T);c=np.tile(ORANGE,(len(p),1));comb=np.tile(V(0,0,-1),(len(p),1));ln=np.full(len(p),.085)
    b=P['body'][0][0];w=np.sqrt(((p[:,0]-b[0])/.27)**2+((p[:,2]-b[2]-.08)/.44)**2);belly=sst(1.1,.8,w)*sst(.0,-.12,p[:,1]-b[1]);
    st=sst(.045,.025,np.abs(((p[:,2]+.04*np.sin(p[:,0]*6))%.2)-.1))*sst(.14,.24,np.abs(p[:,0]-b[0]))*sst(-.12,0,p[:,1]-b[1]+.05)
    c=mix(c,DARK,st*.9);c=mix(c,CREAM,belly*P['belly'])
    al=np.stack([core]+[x for x,_,_ in L],1);k=al.argmin(1)
    for i,(d,t,a) in enumerate(L):
        m=k==i+1
        if not m.any(): continue
        cc=np.tile(ORANGE,(m.sum(),1));tt=t[m]
        if i<2: cc=mix(cc,DARK,np.maximum(sst(.05,.03,np.abs(tt-.34)),sst(.05,.03,np.abs(tt-.56)))*.9);cc=mix(cc,CREAM,sst(.74,.80,tt));ln[m]=.065-.025*sst(.7,1,tt)
        elif i<4: cc=mix(cc,CREAM,sst(.50,.56,tt));ln[m]=.06-.02*sst(.5,1,tt)
        else: cc=mix(cc,DARK,sst(.3,.5,np.sin(tt*math.pi*2*4.6))*.9*(tt<.84));cc=mix(cc,CREAM,sst(.84,.88,tt));ln[m]=.13
        j=np.clip((tt*(len(a)-1)).astype(int),0,len(a)-2);tg=a[j+1]-a[j];comb[m]=tg/np.linalg.norm(tg,axis=1,keepdims=True)
        bl=sst(0,.05,core[m]-d[m]) if i<4 else np.ones(m.sum());c[m]=c[m]+(cc-c[m])*bl[:,None]
    return c,comb,ln

# ---------- blender side
def mat(name,col=None,rough=.5,emit=0,vc=False,sss=0,coat=0,sheen=0,metal=0):
    m=bpy.data.materials.new(name);m.use_nodes=True;nt=m.node_tree;b=nt.nodes['Principled BSDF'];b.inputs['Roughness'].default_value=rough;b.inputs['Metallic'].default_value=metal
    if col is not None: b.inputs['Base Color'].default_value=(*col,1)
    if vc: a=nt.nodes.new('ShaderNodeAttribute');a.attribute_name='Col';nt.links.new(a.outputs['Color'],b.inputs['Base Color'])
    if emit: b.inputs['Emission Color'].default_value=(*col,1);b.inputs['Emission Strength'].default_value=emit
    if sss: b.inputs['Subsurface Weight'].default_value=sss;b.inputs['Subsurface Scale'].default_value=.05
    if emit: b.inputs['Base Color'].default_value=(*(np.array(col)*.05),1);b.inputs['Specular IOR Level'].default_value=.1
    if coat: b.inputs['Coat Weight'].default_value=coat;b.inputs['Coat Roughness'].default_value=.02
    if sheen: b.inputs['Sheen Weight'].default_value=sheen
    return m
def mesh(name,v,f,m,col=None,smooth=True,parent=None):
    me=bpy.data.meshes.new(name);me.from_pydata(np.asarray(v,float),[],[list(map(int,x)) for x in f] if not isinstance(f,np.ndarray) else f.tolist());me.update()
    if col is not None:
        a=me.color_attributes.new('Col','FLOAT_COLOR','POINT');a.data.foreach_set('color',np.c_[col,np.ones(len(col))].astype('f').ravel())
    if smooth: me.polygons.foreach_set('use_smooth',np.ones(len(me.polygons),bool))
    o=bpy.data.objects.new(name,me);bpy.context.collection.objects.link(o)
    if m: me.materials.append(m)
    return o
def hair(name,S,col,r0,m):
    n,K,_=S.shape;c=bpy.data.hair_curves.new(name);c.add_curves([K]*n);c.attributes['position'].data.foreach_set('vector',S.astype('f').ravel())
    a=c.attributes.new('radius','FLOAT','POINT');a.data.foreach_set('value',np.tile(r0*np.linspace(1,.12,K),n).astype('f'))
    a=c.attributes.new('Col','FLOAT_COLOR','CURVE');a.data.foreach_set('color',np.c_[col,np.ones(n)].astype('f').ravel())
    c.materials.append(m);o=bpy.data.objects.new(name,c);bpy.context.collection.objects.link(o);return o
def hairmat():
    m=bpy.data.materials.new('fur');m.use_nodes=True;nt=m.node_tree;nt.nodes.clear();o=nt.nodes.new('ShaderNodeOutputMaterial');h=nt.nodes.new('ShaderNodeBsdfHairPrincipled');a=nt.nodes.new('ShaderNodeAttribute');a.attribute_name='Col'
    h.parametrization='COLOR';h.inputs['Roughness'].default_value=.42;h.inputs['Radial Roughness'].default_value=.5;h.inputs['Random Roughness'].default_value=.2
    nt.links.new(a.outputs['Color'],h.inputs['Color']);nt.links.new(h.outputs[0],o.inputs['Surface']);return m
def sph(c,r,nu=64,nv=48,R=np.eye(3),th=(0,math.pi)):
    """Poles along -y so that an iris is a ring of vertices."""
    t=np.linspace(*th,nv);u=np.linspace(0,2*math.pi,nu,endpoint=False);T,U=np.meshgrid(t,u,indexing='ij')
    v=np.stack([np.sin(T)*np.cos(U),-np.cos(T),np.sin(T)*np.sin(U)],-1).reshape(-1,3);f=[(i*nu+j,i*nu+(j+1)%nu,(i+1)*nu+(j+1)%nu,(i+1)*nu+j) for i in range(nv-1) for j in range(nu)]
    return (v*np.array(r))@R.T+np.array(c),f,T.ravel()
def tube(pts,r,nu=12,rf=None,up=None):
    pts=np.array(pts,float);n=len(pts);tg=np.gradient(pts,axis=0);tg/=np.linalg.norm(tg,axis=1,keepdims=True);ref=np.array(up if up is not None else (0,0,1.));v=[]
    for i in range(n):
        a=np.cross(tg[i],ref);a/=np.linalg.norm(a)+1e-9;b=np.cross(a,tg[i]);rr=r*(rf(i/(n-1)) if rf else 1)
        v+= [pts[i]+rr*(a*math.cos(u)+b*math.sin(u)) for u in np.linspace(0,2*math.pi,nu,endpoint=False)]
    f=[(i*nu+j,i*nu+(j+1)%nu,(i+1)*nu+(j+1)%nu,(i+1)*nu+j) for i in range(n-1) for j in range(nu)]
    return np.array(v),f+[tuple(range(nu)),tuple((n-1)*nu+j for j in range(nu))[::-1]]
def rbox(name,size,loc,R,m,bev=.012):
    s=np.array(size)/2;v=np.array([[x,y,z] for x in(-1,1) for y in(-1,1) for z in(-1,1)])*s
    o=mesh(name,v@R.T+loc,[(0,1,3,2),(4,6,7,5),(0,4,5,1),(2,3,7,6),(0,2,6,4),(1,5,7,3)],m,smooth=False)
    b=o.modifiers.new('b','BEVEL');b.width=bev;b.segments=3;return o

def build(P,fur=True,dens=1.,h=.02,seed=1):
    rng=np.random.default_rng(seed);H=rot(*P['hr']);hc=np.array(P['head']);M={};O=[]
    W=lambda p:p@H.T+hc
    skin=mat('skin',vc=True,rough=.75,sheen=.2);fm=hairmat()
    # head
    hs=lambda p:head_sdf(p,P['open'],P['ear'])
    v,f,n=march(hs,(-.95,-.85,-.72),(.95,.75,1.05),h);c,e=head_col(v,n,P['ear'])
    if P['open']>0:
        ins=sst(.0,.012,-ell(v,(0,-.60,-.285),(.115*P['open']+.02,.18,.095*P['open'])))*(v[:,1]>-.61);c=mix(c,hexc('#5a1820'),ins)
    O.append(mesh('head',W(v),f,skin,c*.9))
    eyes=[V(s*EYE['x'],EYE['y'],EYE['z']) for s in(-1,1)];r=EYE['r']
    if fur:
        N=int(260000*dens);p,m=sample(v,f,n,N,rng);c,e=head_col(p,m,P['ear'])
        comb=p-V(0,-.62,-.02);comb[:,2]-=.10;comb/=np.linalg.norm(comb,axis=1,keepdims=True)
        ax=np.abs(p[:,0]);dn=np.linalg.norm(p-V(0,-.62,-.12),axis=1)
        L=.022+.07*sst(.15,.75,dn);L=np.where((ax>.42)&(p[:,2]<.1),L+.05*sst(.42,.62,ax),L);ear=p[:,2]>.5;L=np.where(ear,.045,L);L=np.where(e>.3,.05,L)
        comb[ear]=V(0,0.1,1);comb[ear,0]=np.sign(p[ear,0])*.45
        inn=e>.3;comb[inn]=np.c_[-np.sign(p[inn,0])*.1,-.6*np.ones(inn.sum()),.5*np.ones(inn.sum())]
        keep=np.ones(N,bool)
        for E in eyes:
            de=np.linalg.norm((p-E)*V(1,1,.93),axis=1);keep&=de>r*1.10;L=np.minimum(L,.016+.45*np.clip(de-r*1.1,0,1))
        keep&=np.linalg.norm((p-V(0,-.655,-.10))*V(1,1,1.3),axis=1)>.062
        if P['open']>0: keep&=ell(p,(0,-.60,-.285),(.112*P['open']+.02,.18,.092*P['open']))>0
        # tabby colours vary a little from hair to hair
        c=c*rng.uniform(.82,1.12,(N,1));S=groom(p[keep],m[keep],comb[keep],L[keep],rng)
        O.append(hair('fur_head',S.reshape(-1,3).__matmul__(H.T).__add__(hc).reshape(S.shape),c[keep],.0021,fm))
    # eyes
    em=mat('eye',vc=True,rough=.42);glow=mat('glint',V(1,.86,.5),emit=3.2);lidm=mat('lid',ORANGE*.85,rough=.7,sheen=.3);rim=mat('rim',hexc('#3a1a14'),rough=.5)
    for s,E in zip((-1,1),eyes):
        G=rot(-P['gaze'][1]*100,0,P['gaze'][0]*100+s*7);sc=V(1,1,1.08)
        if P['eyes'] in('open',):
            v,f,T=sph((0,0,0),(r,r,r),96,160,G);a=np.degrees(T);c=np.tile(hexc('#fff6e6'),(len(v),1))
            c=mix(c,hexc('#7a3d06'),sst(63,61,a));iris=mix(np.tile(hexc('#ffb52e'),(len(v),1)),hexc('#ffe27a'),sst(.2,-.9,v[:,2]/r));c=mix(c,iris,sst(59,56,a));c=mix(c,V(.004,.003,.006),sst(40,38.5,a))
            O.append(mesh(f'eye{s}',W(v*sc+E),f,em,c))
            v,f,_=sph((0,0,0),(r*1.055,)*3,64,32);O.append(mesh(f'rim{s}',W(v*sc+E+V(0,.030,0)),f,rim))
            # the glint is a lit window with four panes
            for gx in(-1,1):
                for gz in(-1,1):
                    q=[];g=5
                    for i in range(g):
                        for j in range(g): q.append((-.30+gx*.088+(i/(g-1)-.5)*.145,.36+gz*.105+(j/(g-1)-.5)*.175))
                    q=np.array(q);y=-np.sqrt(1-(q**2).sum(1));vv=np.c_[q[:,0],y,q[:,1]]*r*1.006
                    O.append(mesh('glint',W(vv*sc+E),[(i*g+j,(i+1)*g+j,(i+1)*g+j+1,i*g+j+1) for i in range(g-1) for j in range(g-1)],glow))
            for which,amt in(('lid',P['lid']),('low',P['low'])):
                if amt<=0: continue
                # a shell that covers the ball down to the lid line
                up=1 if which=='lid' else -1;tl=P['tilt']*s if up>0 else 0
                th=np.linspace(0,1,24);u=np.linspace(0,2*math.pi,64,endpoint=False);lim=math.acos(1-2*amt);pts=[]
                for t in th:
                    for a in u: pts.append((math.sin(t*lim)*math.cos(a),math.sin(t*lim)*math.sin(a),up*math.cos(t*lim)))
                v=np.array(pts)*r*1.075@rot(0,tl,0).T;f=[(i*64+j,i*64+(j+1)%64,(i+1)*64+(j+1)%64,(i+1)*64+j) for i in range(23) for j in range(64)]
                o=mesh(which,W(v*sc+E),f,lidm);so=o.modifiers.new('s','SOLIDIFY');so.thickness=.014;O.append(o)
                if fur:
                    N=int(9000*dens);a=rng.uniform(0,2*math.pi,N);z=rng.uniform(math.cos(lim)+.03,1,N);q=np.c_[np.sqrt(1-z*z)*np.cos(a),np.sqrt(1-z*z)*np.sin(a),up*z]@rot(0,tl,0).T;q=q[q[:,1]<.35];w=q*r*1.075*sc+E
                    S=groom(w,q,w-V(0,-.62,-.02),np.full(len(w),.024),rng,nclump=700);O.append(hair('fur_lid',(S.reshape(-1,3)@H.T+hc).reshape(S.shape),np.tile(ORANGE,(len(w),1))*rng.uniform(.82,1.12,(len(w),1)),.0021,fm))
        else:
            v,f,_=sph((0,0,0),(r*1.0,)*3,64,48);O.append(mesh('shut',W(v*sc+E+V(0,.02,0)),f,lidm))
            if fur:
                N=int(16000*dens);q=rng.normal(size=(N,3));q/=np.linalg.norm(q,axis=1,keepdims=True);q=q[q[:,1]<.2];w=q*r*sc+E+V(0,.02,0)
                cb=w-V(0,-.62,-.02);S=groom(w,q,cb,np.full(len(w),.03),rng,nclump=900);cc=np.tile(ORANGE,(len(w),1))*rng.uniform(.82,1.12,(len(w),1))
                O.append(hair('fur_lid',(S.reshape(-1,3)@H.T+hc).reshape(S.shape),cc,.0021,fm))
            up=1 if P['eyes']=='happy' else -1;a=np.radians(np.linspace(-58,58,30));x=np.sin(a)*.86;z=up*(np.cos(a)-.80)*.95
            y=-np.sqrt(np.clip(1-x**2-z**2,0,1));O.append(mesh('lash',*tubeW(np.c_[x,y,z]*r*1.10*sc+E+V(0,.01,0),.017,W,lambda t:.35+.65*math.sin(math.pi*t)**.5),rim))
    # nose, mouth, whiskers
    nm=mat('nose',hexc('#c9544e'),rough=.3,sss=.2,coat=.4);ink=rim
    v,f,_=sph((0,0,0),(1,1,1),48,32);v=v*V(.066,.045,.046);v[:,0]*=1+.45*np.clip(v[:,2]/.046,-1,1);O.append(mesh('nose',W(v+V(0,-.665,-.095)),f,nm))
    def front(x,z):
        y=-.85
        for _ in range(60):
            d=head_sdf(np.array([[x,y,z]]),0,P['ear'])[0]
            if d<.001: break
            y+=d*.7
        return V(x,y-.012,z)
    sm=P['smile'];pts=[front(0,z) for z in np.linspace(-.13,-.205,6)];O.append(mesh('m0',*tubeW(pts,.0085,W,None,(1,0,0)),ink))
    for s in(-1,1):
        t=np.linspace(0,1,22);x=s*.165*t;z=-.205-.05*np.sin(t*math.pi*.80)*1+.055*sm*t**2.2;O.append(mesh('m1',*tubeW([front(a,b) for a,b in zip(x,z)],.0095,W,lambda t:1-.55*t**3),ink))
        wm=mat('whisk',V(1,.95,.86),rough=.4)
        for k in range(3):
            a=V(s*.17,-.60,-.19-.035*k);b=a+V(s*.34,-.02,.05-.06*k);d=b+V(s*.20,.10,-.05-.035*k);O.append(mesh('wh',*tubeW(bez([a,b,d],10),.0042,W,lambda t:1-.85*t),wm))
    if P['open']>0:
        v,f,_=sph((0,0,0),(.075*P['open']+.01,.09,.04),32,24);O.append(mesh('tongue',W(v+V(0,-.50,-.345)),f,mat('tongue',hexc('#e8736f'),rough=.35,sss=.3)))
    # body
    T=bez(P['tail'],7);allp=np.vstack([T]+[np.array(a) for a in(P['armL'],P['armR'])]+[np.array(l[:3]) for l in P['legs']]+[np.array([b[0] for b in P['body']])])
    lo=allp.min(0)-.5;hi=allp.max(0)+.5;lo[2]=max(lo[2],allp[:,2].min()-.3);bs=lambda p:body_sdf(p,P,T)
    v,f,n=march(bs,lo,hi,h);c,_,_=body_col(v,n,P,T);O.append(mesh('body',v,f,skin,c*.9))
    if fur:
        N=int(330000*dens);p,m=sample(v,f,n,N,rng);c,cb,L=body_col(p,m,P,T);c=c*rng.uniform(.82,1.12,(N,1));keep=p[:,2]>lo[2]+.0
        O.append(hair('fur_body',groom(p[keep],m[keep],cb[keep],L[keep],rng,lift=.5),c[keep],.0023,fm))
    # toe lines
    if P['scarf']: O+=scarf(P)
    if P['lantern'] is not None: O+=lantern(P['lantern'],P.get('lrot',(0,0,8)))
    return O
def tubeW(p,r,W,rf=None,up=None):
    v,f=tube(p,r,10,rf,up);return W(v),f
SC=(640,72)
def scarf(P):
    m=mat('scarf',vc=True,rough=.85,sheen=.6);R=rot(*P['nr']);c0=np.array(P['neck']);out=[];nu,nv=SC
    for k,(R0,r,z0) in enumerate([(P['scarf'],.115,.0),(P['scarf']-.035,.10,.10)]):
        u=np.linspace(0,2*math.pi,nu,endpoint=False);w=np.linspace(0,2*math.pi,nv,endpoint=False);U,Q=np.meshgrid(u,w,indexing='ij')
        # knitted: rows of little v's
        row=Q*10/(2*math.pi)*1.;st=U*62/(2*math.pi);kn=np.abs(np.sin(math.pi*(st+.5*np.abs(((row)%1)-.5)*2)))**.6*np.abs(np.sin(math.pi*row))**.4
        rr=r*(1+.05*np.sin(3*U+k))+.017*kn;x=(R0+rr*np.cos(Q))*np.cos(U)*1.03;y=(R0+rr*np.cos(Q))*np.sin(U)*.95;z=z0+rr*np.sin(Q)*.85+.015*np.sin(2*U+k*2)
        v=np.stack([x,y,z],-1).reshape(-1,3)@R.T+c0;i,j=np.meshgrid(np.arange(nu),np.arange(nv),indexing='ij');a=lambda i,j:(i%nu)*nv+j%nv
        f=np.stack([a(i,j),a(i+1,j),a(i+1,j+1),a(i,j+1)],-1).reshape(-1,4);col=mix(np.tile(YEL*.62*V(1,.78,.6),(nu*nv,1)),YEL,sst(.1,.6,kn.ravel()));out.append(mesh('scarf',v,f,m,col))
    pts=bez(P['end'],30);n=len(pts);W=.105;nw=60;t=np.linspace(0,1,n);tg=np.gradient(pts,axis=0);tg/=np.linalg.norm(tg,axis=1,keepdims=True)
    side=np.array(P.get('endside',(1,.15,0)),float);A=side-(tg@side)[:,None]*tg;A/=np.linalg.norm(A,axis=1,keepdims=True);B=np.cross(tg,A)
    q=np.linspace(0,2*math.pi,nw*2,endpoint=False);ca,sa=np.cos(q),np.sin(q);ex=np.sign(ca)*np.abs(ca)**.5*W;ey=np.sign(sa)*np.abs(sa)**.6*.034
    Tn=np.repeat(t[:,None],len(q),1);kn=np.abs(np.sin(math.pi*(Tn*17+.5*np.abs((ex/W*3.5)%1-.5)*2)))**.6*np.abs(np.sin(math.pi*ex/W*3.5))**.4
    v=pts[:,None]+A[:,None]*(ex*(1+.1*Tn))[...,None]+B[:,None]*(ey+np.sign(sa)*.013*kn)[...,None];nq=len(q)
    f=[(i*nq+j,i*nq+(j+1)%nq,(i+1)*nq+(j+1)%nq,(i+1)*nq+j) for i in range(n-1) for j in range(nq)]+[tuple(range((n-1)*nq,n*nq))]
    col=mix(np.tile(YEL*.62*V(1,.78,.6),(n*nq,1)),YEL,sst(.1,.6,kn.ravel()));stripe=sst(.05,.035,np.abs(Tn.ravel()-.82));col=mix(col,hexc('#fff3df'),stripe*.95);out.append(mesh('scarf_end',v.reshape(-1,3),f,m,col))
    fm=mat('fringe',YEL,rough=.9,sheen=.5);rng=np.random.default_rng(3)
    for s in np.linspace(-.9,.9,9):
        a=pts[-1]+A[-1]*s*W*1.08;d=tg[-1]*.11+rng.normal(size=3)*.008;out.append(mesh('fr',*tube([a-tg[-1]*.02,a+d*.5,a+d],.013,8,lambda t:1-.3*t,(0,1,.1)),fm))
    return out
def lantern(top,r=(0,0,8),s=1.):
    """A lit window you can carry."""
    R=rot(*r);top=np.array(top,float);out=[];fr=mat('frame',hexc('#26345f'),rough=.35,coat=.4);gl=mat('pane',hexc('#ffb52e'),emit=1.25);br=mat('brass',hexc('#e0a53a'),rough=.25,metal=1)
    w,d,hh=.34*s,.22*s,.40*s;c=V(0,0,-.17*s-hh/2);B=lambda sz,l,m,b=.01:out.append(rbox('lan',V(*sz),top+R@(c+V(*l)),R,m,b))
    B((w-.03,d-.03,hh-.03),(0,0,0),gl)
    for x in(-1,1):
        for y in(-1,1): B((.045,.045,hh),(x*w/2,y*d/2,0),fr)
    for z in(-1,1):
        B((w+.06,d+.06,.045),(0,0,z*hh/2),fr)
    for y in(-1,1): B((.026,.02,hh),(0,y*(d/2-.003),0),fr,.004);B((w,.02,.026),(0,y*(d/2-.003),.03),fr,.004)
    for x in(-1,1): B((.02,.026,hh),(x*(w/2-.003),0,0),fr,.004);B((.02,d,.026),(x*(w/2-.003),0,.03),fr,.004)
    # little roof
    z0=hh/2+.02;a=[(-w/2-.06,-d/2-.06,z0),(w/2+.06,-d/2-.06,z0),(w/2+.06,d/2+.06,z0),(-w/2-.06,d/2+.06,z0),(-.05,-.03,z0+.10),(.05,-.03,z0+.10),(.05,.03,z0+.10),(-.05,.03,z0+.10)]
    o=mesh('roof',(np.array(a)+c)@R.T+top,[(3,2,1,0),(4,5,6,7),(0,1,5,4),(1,2,6,5),(2,3,7,6),(3,0,4,7)],mat('roof',hexc('#e2553d'),rough=.4,coat=.3),smooth=False);b=o.modifiers.new('b','BEVEL');b.width=.012;b.segments=3;out.append(o)
    th=np.linspace(0,2*math.pi,40);zz=-.17*s+.11+.045;out.append(mesh('ring',*tube(np.c_[np.cos(th)*.07,0*th,np.sin(th)*.085-.03]@R.T+top,.0095,8,None,(0,1,0)),br))
    l=bpy.data.lights.new('lan','POINT');l.energy=16*s;l.color=(1,.62,.22);l.shadow_soft_size=.12;o=bpy.data.objects.new('lanl',l);o.location=top+R@(c+V(0,-d/2-.16,0));bpy.context.collection.objects.link(o)
    return out

def light(name,loc,aim,e,size,col):
    l=bpy.data.lights.new(name,'AREA');l.energy=e;l.size=size;l.color=col;o=bpy.data.objects.new(name,l);o.location=loc;bpy.context.collection.objects.link(o);look(o,aim);return o
def look(o,aim):
    from mathutils import Vector
    o.rotation_euler=(Vector(aim)-Vector(o.location)).to_track_quat('-Z','Y').to_euler()
def stage(mode,cam,aim,lens,res,samples,floor=0):
    s=bpy.context.scene;s.render.engine='CYCLES';s.cycles.device='CPU';s.cycles.samples=samples;s.cycles.use_denoising=True;s.cycles.use_adaptive_sampling=True;s.cycles.adaptive_threshold=.03
    s.cycles.max_bounces=8;s.cycles.transparent_max_bounces=4;s.render.resolution_x,s.render.resolution_y=res;s.render.film_transparent=mode!='night';s.view_settings.view_transform='Khronos PBR Neutral';s.view_settings.exposure=.05
    c=bpy.data.cameras.new('c');c.lens=lens;o=bpy.data.objects.new('c',c);o.location=cam;bpy.context.collection.objects.link(o);look(o,aim);s.camera=o
    w=bpy.data.worlds.new('w');s.world=w;w.use_nodes=True;bg=w.node_tree.nodes['Background'];bg.inputs[0].default_value=(.16,.21,.42,1);bg.inputs[1].default_value=.55
    light('key',(-2.6,-3.6,3.6),(0,0,1.1),230,1.8,(1,.86,.68));light('fill',(3.2,-3,1.6),(0,0,1),70,2.6,(.62,.74,1));light('rimR',(2.2,2.6,2.8),(0,0,1.3),300,1.2,(.55,.68,1));light('rimL',(-2.6,2.2,2.2),(0,0,1.2),170,1.0,(1,.72,.36))
    if mode=='night':
        g=mat('floor',hexc('#1b2a5c'),rough=.8);n=60;y=np.r_[np.linspace(-6,2,20),2+3*np.sin(np.linspace(0,math.pi/2,20)),np.full(5,5)];z=np.r_[np.zeros(20),3*(1-np.cos(np.linspace(0,math.pi/2,20))),np.linspace(3,12,5)]
        v=[(x,a,b) for a,b in zip(y,z+floor) for x in(-14,14)];mesh('floor',v,[(2*i,2*i+1,2*i+3,2*i+2) for i in range(len(y)-1)],g)
    if mode=='alpha' and floor is not None:
        o=mesh('catch',[(-9,-9,floor),(9,-9,floor),(9,9,floor),(-9,9,floor)],[(0,1,2,3)],mat('c',V(.2,.2,.2)));o.is_shadow_catcher=True
def clear(): bpy.ops.wm.read_factory_settings(use_empty=True)
if __name__=='__main__':
    import argparse;a=argparse.ArgumentParser();a.add_argument('pose');a.add_argument('out');a.add_argument('--nofur',action='store_true');a.add_argument('--dens',type=float,default=1);a.add_argument('--w',type=int,default=500);a.add_argument('--hh',type=int,default=640);a.add_argument('--s',type=int,default=48);a.add_argument('--mode',default='night');a.add_argument('--cam',type=float,nargs=3);a.add_argument('--aim',type=float,nargs=3);a.add_argument('--lens',type=float);a.add_argument('--t',type=int,default=0);a.add_argument('--mh',type=float,default=.02)
    a=a.parse_args();clear();P=poses.POSES[a.pose];t=time.time();build(P,not a.nofur,a.dens,a.mh);print('built',time.time()-t)
    stage(a.mode,a.cam or P.get('cam',(-.5,-6.4,1.55)),a.aim or P.get('aim',(0,0,1.2)),a.lens or P.get('lens',62),(a.w,a.hh),a.s,P.get('floor',0) if a.mode=='night' or 'floor' not in P else None);poses.extra(a.pose,P)
    bpy.context.scene.render.threads_mode='FIXED' if a.t else 'AUTO';bpy.context.scene.render.threads=a.t or 4;bpy.context.scene.render.filepath=os.path.abspath(a.out);bpy.ops.render.render(write_still=True);print('done',time.time()-t)
