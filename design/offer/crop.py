from PIL import Image
import re,os,numpy as np
A=os.path.join(os.path.dirname(os.path.abspath(__file__)),'../../apps/web/');D=A+'public/offer/';dim={}
def trim(im,t=40):
    b=Image.fromarray((np.array(im)[...,3]>t).astype('u1')*255).getbbox();return im.crop(b)
for f,src,w in(('back','back',480),('front','sit',480),('sleep','loaf',520)):
    a=np.array(Image.open(f'out/F_{src}.png').convert('RGBA'));a[...,3]=np.where(a[...,3]<6,0,a[...,3]);im=Image.fromarray(a)
    im=trim(im,120);
    if f=='front': pk=im.crop((0,0,im.width,int(im.height*.475)));pk=trim(pk,120);pk.save(D+'peek.webp',quality=88);dim['peek']=pk.size
    im.save(D+f+'.webp',quality=88);dim[f]=im.size
s=open(A+'components/scene.tsx').read()
for f,(w,h) in dim.items(): s=re.sub(r'\["%s", \d+, \d+\]'%f,f'["{f}", {w}, {h}]',s)
open(A+'components/scene.tsx','w').write(s);print(dim)
