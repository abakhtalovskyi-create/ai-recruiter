"""Live version: quantised meshes with groom directions for shell fur, and a plain GLB for other tools."""
import bpy,base64,json,sys,numpy as np
from cat import *;import build as B,poses
B.SC=(300,40)
B.clear();P=dict(poses.POSES['hero']);P['lid']=.0
O0=set(bpy.data.objects);B.build(P,False,1,.034)
hc=np.array(P['head']);H=rot(*P['hr']);T=bez(P['tail'],7)
out={'meta':{},'parts':[]};blob=bytearray()
def add(name,group,kind,v,n,c,f,cb=None,ln=None,tt=None,emit=0,rough=.5):
    f=np.array(f);w=(np.cross(v[f[:,1]]-v[f[:,0]],v[f[:,2]]-v[f[:,0]])*n[f].sum(1)).sum(1)<0;f[w]=f[w][:,::-1]
    lo=v.min(0);s=(v.max(0)-lo).max()/65535;rec=dict(name=name,group=group,kind=kind,nv=len(v),nf=len(f)*3,lo=lo.tolist(),s=float(s),emit=emit,rough=rough)
    def put(k,a):
        while len(blob)%4: blob.append(0)
        rec[k]=len(blob);blob.extend(a.tobytes())
    put('pos',np.round((v-lo)/s).astype('<u2'));put('nrm',np.round(n*127).astype('i1'));srgb=np.where(c<=.0031308,c*12.92,1.055*np.clip(c,0,1)**(1/2.4)-.055);put('col',np.round(np.clip(srgb,0,1)*255).astype('u1'))
    if cb is not None: put('comb',np.round(np.c_[cb,np.clip(ln/.13,0,1)]*127).astype('i1'))
    if tt is not None: put('tail',np.round(np.clip(tt,0,1)*255).astype('u1'))
    put('idx',f.astype('<u4' if len(v)>65535 else '<u2'));rec['wide']=len(v)>65535;out['parts'].append(rec)
import bmesh
for o in bpy.data.objects:
    if o.type=='MESH' and not o.name.startswith('glint'):
        bm=bmesh.new();bm.from_mesh(o.data);bmesh.ops.recalc_face_normals(bm,faces=bm.faces);bm.to_mesh(o.data);bm.free()
# furry parts straight from the field
v,f,n=march(lambda p:head_sdf(p,0,P['ear']),(-.95,-.85,-.72),(.95,.75,1.05),.034)
c,e=head_col(v,n);comb=v-V(0,-.62,-.02);comb[:,2]-=.10;ax=np.abs(v[:,0]);dn=np.linalg.norm(v-V(0,-.62,-.12),axis=1)
L=.022+.07*sst(.15,.75,dn);L=np.where((ax>.42)&(v[:,2]<.1),L+.05*sst(.42,.62,ax),L);ear=v[:,2]>.5;L=np.where(ear,.045,L)
comb[ear]=np.c_[np.sign(v[ear,0])*.45,0*v[ear,0]+.1,0*v[ear,0]+1];
for s in(-1,1): de=np.linalg.norm(v-V(s*EYE['x'],EYE['y'],EYE['z']),axis=1);L=np.minimum(L,.55*np.clip(de-EYE['r']*1.06,0,1))
L=np.minimum(L,.5*np.clip(np.linalg.norm(v-V(0,-.655,-.10),axis=1)-.05,0,1)+.004);comb/=np.linalg.norm(comb,axis=1,keepdims=True)
W=lambda p:p@H.T+hc
add('head','head','fur',W(v),n@H.T,c,f,comb@H.T,L)
bs=lambda p:B.body_sdf(p,P,T);v,f,n=march(bs,(-1.0,-.8,-.1),(1.15,.95,1.65),.034);c,cb,L=B.body_col(v,n,P,T)
tt=B.body_parts(v,P,T)[1][4];tail=np.where((tt[0]<.06)&(v[:,1]>.2),tt[1],0)
add('body','body','fur',v,n,c,f,cb,L,tail)
# everything else from the scene, one record per material
dg=bpy.context.evaluated_depsgraph_get();G={}
for o in bpy.data.objects:
    if o.type!='MESH' or o.name.split('.')[0] in('head','body'): continue
    ev=o.evaluated_get(dg);me=ev.to_mesh();me.calc_loop_triangles();base=o.name.split('.')[0]
    nv=len(me.vertices);v=np.empty(nv*3,'f');me.vertices.foreach_get('co',v);v=v.reshape(-1,3);t=np.empty(len(me.loop_triangles)*3,'i');me.loop_triangles.foreach_get('vertices',t)
    nn=np.empty(nv*3,'f');me.vertices.foreach_get('normal',nn);nn=nn.reshape(-1,3);m=me.materials[0];b=m.node_tree.nodes['Principled BSDF'];nm=m.name.split('.')[0]
    flat=base in('lan','roof')
    if flat: v=v[t];a,b_,c_=v[0::3],v[1::3],v[2::3];q=np.cross(b_-a,c_-a);q/=np.linalg.norm(q,axis=1,keepdims=True)+1e-9;nn=np.repeat(q,3,0);t=np.arange(len(v))
    if 'Col' in me.attributes: col=np.empty(nv*4,'f');me.attributes['Col'].data.foreach_get('color',col);col=col.reshape(-1,4)[:,:3]
    else: col=np.tile(np.array((b.inputs['Emission Color'] if nm in('pane','glint') else b.inputs['Base Color']).default_value)[:3],(len(v),1))
    g='head' if base.startswith(('eye','rim','glint','nose','m0','m1','wh')) else 'lantern' if base in('lan','roof','ring') else 'body'
    k=(g,'eye' if base.startswith('eye') else nm);G.setdefault(k,[]).append((v,nn,col,t.reshape(-1,3),b.inputs['Roughness'].default_value))
for (g,k),L_ in G.items():
    # scarf and eyes are far denser than a screen needs
    off=0;V_,N_,C_,F_=[],[],[],[]
    for v,n,c,t,r in L_: V_.append(v);N_.append(n);C_.append(c);F_.append(t+off);off+=len(v)
    add(k,g,'solid',np.vstack(V_),np.vstack(N_),np.vstack(C_).astype(float),np.vstack(F_),emit=1 if k in('pane','glint') else 0,rough=float(r))
out['meta']=dict(head=hc.tolist(),neck=(hc+V(0,.05,-.35)).tolist(),eyes=[(W(V(s*EYE['x'],EYE['y'],EYE['z']))).tolist() for s in(-1,1)],eyeR=EYE['r'],lantern=np.array(P['lantern']).tolist(),tailRoot=T[0].tolist(),H=H.tolist())
for p in out['parts']: print(p['group'],p['name'],p['nv'],p['nf']//3)
print(len(blob)/1e6,'MB');open('live.js','w').write('window.OFFER='+json.dumps(out)+';OFFER.bin="'+base64.b64encode(bytes(blob)).decode()+'";')
for o in list(bpy.data.objects):
    if o.type!='MESH': bpy.data.objects.remove(o)
bpy.ops.export_scene.gltf(filepath=''+__import__('os').path.abspath('out/offer.glb')+'',export_format='GLB',export_apply=True,export_vertex_color='MATERIAL')
