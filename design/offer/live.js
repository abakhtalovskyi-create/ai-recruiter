import * as THREE from 'three';
// Offer, live: two furry meshes drawn as stacked shells, the rest as plain solids.
const M=OFFER.meta,stage=document.getElementById('stage'),calm=matchMedia('(prefers-reduced-motion: reduce)').matches;
const small=matchMedia('(max-width:700px)').matches,SH=small?16:26;
const raw=atob(OFFER.bin),buf=new Uint8Array(raw.length);for(let i=0;i<raw.length;i++)buf[i]=raw.charCodeAt(i);OFFER.bin='';
const r=new THREE.WebGLRenderer({antialias:true,alpha:true});r.toneMapping=THREE.NeutralToneMapping;r.toneMappingExposure=1;r.setPixelRatio(Math.min(devicePixelRatio,small?1.75:2));stage.append(r.domElement);
const scene=new THREE.Scene(),cam=new THREE.PerspectiveCamera(24,1,.1,50);
const root=new THREE.Group(),up=new THREE.Group();up.rotation.x=-Math.PI/2;root.add(up);scene.add(root);
const neck=new THREE.Vector3(...M.neck),head=new THREE.Group(),body=new THREE.Group(),lan=new THREE.Group();head.position.copy(neck);lan.position.set(...M.lantern);up.add(head,body,lan);
const piv={head:neck,body:new THREE.Vector3(),lantern:new THREE.Vector3(...M.lantern)},grp={head,body,lantern:lan},U={time:{value:0},wag:{value:1}};
const view=(T,o,n)=>{const a=new T(n);new Uint8Array(a.buffer).set(buf.subarray(o,o+a.byteLength));return a};
const srgb=a=>{const o=new Float32Array(a.length);for(let i=0;i<a.length;i++){const x=a[i]/255;o[i]=x<=.04045?x/12.92:((x+.055)/1.055)**2.4}return o};
const WAG=`float wg=sin(time*2.1)*wag*tailT*tailT*.16;transformed.x+=wg;transformed.z+=abs(wg)*.25;`;
function geo(p){const g=new THREE.BufferGeometry(),q=view(Uint16Array,p.pos,p.nv*3),v=new Float32Array(p.nv*3),c=piv[p.group].toArray();for(let i=0;i<v.length;i++)v[i]=q[i]*p.s+p.lo[i%3]-c[i%3];
 g.setAttribute('position',new THREE.BufferAttribute(v,3));g.setAttribute('normal',new THREE.BufferAttribute(view(Int8Array,p.nrm,p.nv*3),3,true));g.setAttribute('color',new THREE.BufferAttribute(srgb(view(Uint8Array,p.col,p.nv*3)),3));
 g.setIndex(new THREE.BufferAttribute(view(p.wide?Uint32Array:Uint16Array,p.idx,p.nf),1));return g}
for(const p of OFFER.parts){const g=geo(p);let mesh;
 if(p.kind==='fur'){
  g.setAttribute('comb',new THREE.BufferAttribute(view(Int8Array,p.comb,p.nv*4),4,true));g.setAttribute('tailT',new THREE.BufferAttribute(p.tail===undefined?new Uint8Array(p.nv):view(Uint8Array,p.tail,p.nv),1,true));
  const layer=new Float32Array(SH);for(let i=0;i<SH;i++)layer[i]=i/(SH-1);
  const ig=new THREE.InstancedBufferGeometry();ig.index=g.index;for(const k in g.attributes)ig.setAttribute(k,g.attributes[k]);ig.instanceCount=SH;ig.setAttribute('layer',new THREE.InstancedBufferAttribute(layer,1));
  const m=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.72});
  m.onBeforeCompile=s=>{Object.assign(s.uniforms,U);
   s.vertexShader='attribute vec4 comb;attribute float layer,tailT;uniform float time,wag;varying vec3 vB;varying float vL,vLen;\n'+s.vertexShader.replace('#include <begin_vertex>',`vec3 transformed=position;vB=position;vL=layer;vLen=comb.w;
    vec3 tg=comb.xyz-normal*dot(comb.xyz,normal);tg/=max(length(tg),.001);transformed+=(normal*.62*layer*(1.-.35*layer)+tg*.72*pow(layer,1.35))*comb.w*.155;${WAG}`);
   s.fragmentShader=`varying vec3 vB;varying float vL,vLen;
    vec3 h3(vec3 p){p=fract(p*vec3(.1031,.1030,.0973));p+=dot(p,p.yxz+33.33);return fract((p.xxy+p.yxx)*p.zyx);}
    `+s.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
    float best=0.,tone=1.;vec3 q=vB*68.,b=floor(q-.5);
    for(int i=0;i<8;i++){vec3 o=b+vec3(i&1,(i>>1)&1,(i>>2)&1),h=h3(o+50.);float d=length(q-o-.5-(h-.5)*.7),len=.45+.55*h.x,w=.78*(1.-vL/len);if(w-d>best){best=w-d;tone=.80+.38*h.y;}}
    if(vL>.001&&best<=0.)discard;if(vL>.001&&vLen<.03)discard;
    diffuseColor.rgb*=tone*mix(.50,1.14,pow(vL,.7)+step(vLen,.03)*.6);`)};
  mesh=new THREE.Mesh(ig,m);mesh.frustumCulled=false;
 }else{
  const k=p.name,eye=k==='eye',m=p.emit?new THREE.MeshBasicMaterial({vertexColors:true,toneMapped:false,side:THREE.DoubleSide}):new THREE.MeshPhysicalMaterial({vertexColors:true,roughness:eye?.25:p.rough,metalness:0,clearcoat:eye?1:0,side:k==='roof'?THREE.DoubleSide:THREE.FrontSide});
  mesh=new THREE.Mesh(g,m)}
 grp[p.group].add(mesh)}
// lids: half a ball that rolls forward over the eye
const H=new THREE.Matrix4().set(M.H[0][0],M.H[0][1],M.H[0][2],0,M.H[1][0],M.H[1][1],M.H[1][2],0,M.H[2][0],M.H[2][1],M.H[2][2],0,0,0,0,1);
const lids=M.eyes.map(e=>{const a=new THREE.Group(),g=new THREE.Group();a.position.set(...e).sub(neck);a.setRotationFromMatrix(H);
 const d=new THREE.Mesh(new THREE.SphereGeometry(M.eyeR*1.085,40,20,0,6.2832,0,1.5708),new THREE.MeshStandardMaterial({color:'#f08227',roughness:.8,side:THREE.DoubleSide}));
 const l=new THREE.Mesh(new THREE.TorusGeometry(M.eyeR*1.085,.011,8,60),new THREE.MeshStandardMaterial({color:'#3a1a14'}));l.rotation.x=Math.PI/2;g.add(d,l);g.scale.z=1.05;a.add(g);head.add(a);return g});
// the half-ball starts out behind the eye and rolls over the top
const lid=k=>{for(const g of lids)g.rotation.x=.42+k*1.93};
scene.add(new THREE.HemisphereLight('#8fa4e8','#3a2c50',1.0));
const L=(c,i,x,y,z)=>{const l=new THREE.DirectionalLight(c,i);l.position.set(x,y,z);scene.add(l)};L('#ffe0b8',2.5,-2.6,3.4,3.6);L('#b9ccff',1.25,3.2,1.4,3);L('#86a8ff',2.6,2.4,2.6,-2.6);L('#ffb45a',1.9,-2.6,2,-2.2);
const pl=new THREE.PointLight('#ff9a3a',1.6,2.2,1.6);pl.position.set(.02,-.42,-.35);lan.add(pl);
const sh=document.createElement('canvas');sh.width=sh.height=128;const x=sh.getContext('2d'),gr=x.createRadialGradient(64,64,4,64,64,62);gr.addColorStop(0,'rgba(4,7,26,.75)');gr.addColorStop(1,'rgba(4,7,26,0)');x.fillStyle=gr;x.fillRect(0,0,128,128);
const fl=new THREE.Mesh(new THREE.PlaneGeometry(2.3,1.5),new THREE.MeshBasicMaterial({map:new THREE.CanvasTexture(sh),transparent:true,depthWrite:false}));fl.rotation.x=-Math.PI/2;fl.position.set(0,.005,0);scene.add(fl);
function size(){const w=stage.clientWidth,h=stage.clientHeight;if(!w||!h)return;r.setSize(w,h);cam.aspect=w/h;const d=Math.max(6.9,6.9*.84/(w/h));cam.position.set(0,1.45,d);cam.lookAt(0,1.2,0);cam.updateProjectionMatrix();draw(last)}
let px=0,py=0,yaw=-.06,ty=-.06,drag=null,joy=0,next=2,blink=-1,seen=true,last=0,moved=0;
addEventListener('pointermove',e=>{const b=stage.getBoundingClientRect();px=Math.max(-1,Math.min(1,(e.clientX-b.left-b.width/2)/(innerWidth*.5)));py=Math.max(-1,Math.min(1,(e.clientY-b.top-b.height*.4)/(innerHeight*.5)));if(drag!==null){ty+=(e.clientX-drag)*.011;moved+=Math.abs(e.clientX-drag);drag=e.clientX}},{passive:true});
stage.addEventListener('pointerdown',e=>{drag=e.clientX;moved=0;stage.setPointerCapture(e.pointerId)});
const drop=()=>{if(drag!==null&&moved<6)pet();drag=null};stage.addEventListener('pointerup',drop);stage.addEventListener('pointercancel',()=>drag=null);
function pet(){joy=last+1.9;if(calm){draw(last);setTimeout(()=>{joy=0;draw(last)},1200)}}
document.getElementById('pet').onclick=pet;document.getElementById('turn').onclick=()=>{ty+=Math.PI/2;if(calm){yaw=ty;draw(last)}};
let hy=0,hx=0;
function draw(t){last=t;const happy=t<joy||(calm&&joy>0);if(t>next&&blink<0){blink=t;next=t+2.4+Math.random()*3.5}
 let k=0;if(blink>=0){const a=(t-blink)/.2;k=a>=1?(blink=-1,0):Math.sin(a*Math.PI)}if(happy)k=1;lid(k);
 const e=calm?1:.07;yaw+=(ty-yaw)*e;const f=Math.cos(yaw)>.2?1:0;hy+=(px*.5*f-hy)*e;hx+=(py*.24*f-hx)*e;
 root.rotation.y=yaw;head.rotation.set(hx+(happy?-.10:0),happy?Math.sin(t*5)*.07:Math.sin(t*.7)*.025,hy,'ZXY');head.position.z=neck.z+Math.sin(t*1.9)*.008;
 body.scale.set(1+Math.sin(t*1.9)*.006,1+Math.sin(t*1.9)*.008,1);lan.rotation.y=Math.sin(t*1.4)*.05;U.time.value=happy?t*2.6:t;U.wag.value=1;r.render(scene,cam)}
addEventListener('pointermove',()=>calm&&requestAnimationFrame(()=>draw(last)),{passive:true});
new IntersectionObserver(([e])=>{seen=e.isIntersecting}).observe(stage);const ro=new ResizeObserver(size);ro.observe(stage);size();stage.classList.add('on');
window.__draw=draw;if(!calm)r.setAnimationLoop(t=>{if(seen&&!document.hidden)draw(t/1000)});
