import * as T from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {url,sky} from './render.js'

export function canvasMap(w,h,paint) {
 const c=document.createElement('canvas');c.width=w;c.height=h
 paint(c.getContext('2d'),w,h)
 const m=new T.CanvasTexture(c)
 m.colorSpace=T.SRGBColorSpace
 m.anisotropy=4
 return m
}
export function random(seed){
 return ()=>((seed=(Math.imul(1664525,seed)+1013904223)>>>0)/4294967296)
}
// Paint stays in the drum's own cylindrical coordinates when it rocks and spins.
function drumPaint(){
 const r=random(6321)
 const tex=canvasMap(1024,512,c=>{
   c.fillStyle='#c58939';c.fillRect(0,42,1024,17)
   c.fillStyle='#dfd1a3';c.fillRect(0,64,1024,3);c.fillRect(0,434,1024,4)
   for(let i=0;i<1024;i+=512){
     c.save();c.translate(i+83,221)
     c.strokeStyle='#e3d3af';c.lineWidth=4
     c.beginPath();c.moveTo(-34,40);c.lineTo(0,6);c.lineTo(34,40);c.lineTo(0,74);c.closePath();c.stroke()
     c.fillStyle='#e3d3af';c.fillRect(-3,22,6,21);c.fillRect(-3,48,6,6)
     c.font='bold 26px Arial';c.fillText('N   /   07',64,32)
     c.font='bold 12px Arial';c.fillText('PORT    •    NORTH',65,54)
     c.fillRect(65,64,104,2)
     for(let j=0;j<33;j++)c.fillRect(269+j*3,25,1+r()*1.6,21+r()*9)
     c.font='11px monospace';c.fillText('TARE   0 2 1 6',269,68)
     c.restore()
   }
   c.globalCompositeOperation='destination-out'
   for(let i=0;i<13200;i++){
     c.globalAlpha=.32+r()*.68
     c.fillRect(r()*1024,r()*512,r()*5.2,r()*4.7)
   }
   for(let i=0;i<67;i++)c.fillRect(r()*1024,r()*512,r()*1.5,12+r()*94)
 })
 tex.wrapS=T.RepeatWrapping
 return tex
}
function weather(){
 const n=512, a=new Uint8Array(n*n*4),r=random(91)
 for (let i=0;i<n*n;i++){a[i*4+3]=255;a[i*4+2]=r()*255}
 for(let level=0;level<7;level++){
  let s=4<<level,b=Float32Array.from({length:s*s},()=>r()*2-1)
  for(let y=0;y<n;y++){
   const t=y*s/n,k=Math.floor(t),j=(k+1)%s,fy=t-k,v=fy*fy*(3-2*fy)
   for(let x=0;x<n;x++){
    const p=x*s/n,o=Math.floor(p),l=(o+1)%s,fx=p-o,u=fx*fx*(3-2*fx),i=(x+n*y)*4
    const h=(b[o+k*s]*(1-u)+b[l+k*s]*u)*(1-v)+(b[o+j*s]*(1-u)+b[l+j*s]*u)*v
    a[i]=T.MathUtils.clamp((level?a[i]:125)+h*72*.69**level,0,255)
    a[i+1]=T.MathUtils.clamp((level?a[i+1]:127)+h*(level<3?7:39),0,255)
   }
  }
 }
 const tex=new T.DataTexture(a,n,n)
 tex.wrapS=tex.wrapT=T.RepeatWrapping;tex.magFilter=T.LinearFilter;tex.minFilter=T.LinearMipmapLinearFilter;tex.generateMipmaps=true;tex.needsUpdate=true
 return tex
}

// Bake ground occlusion locally around each obstruction in world coordinates.
// A short contact lobe grounds the object. A broader lobe represents blocked skylight.
function floorOcclusion(boxes){
 const size=1536,k=size/64,mask=new Uint8Array(size*size).fill(255)
 for(const b of boxes){
  if(b.body||b.y0>.21||b.y1<.1)continue
  const radius=Math.min(2.3,.44+b.y1*.36)
  const x0=Math.max(0,Math.floor((b.minX+32-radius)*k)),x1=Math.min(size,Math.ceil((b.maxX+32+radius)*k))
  const z0=Math.max(0,Math.floor((b.minZ+38-radius)*k)),z1=Math.min(size,Math.ceil((b.maxZ+38+radius)*k))
  for(let z=z0;z<z1;z++){
    const wz=(z+.5)/k-38,dz=Math.max(0,wz-b.maxZ,b.minZ-wz)
    for(let x=x0;x<x1;x++){
      const wx=(x+.5)/k-32,dx=Math.max(0,wx-b.maxX,b.minX-wx)
      const d=Math.sqrt(dx*dx+dz*dz)
      if(d>radius)continue
      const amount=.53*Math.exp(-d*10.8)+.34*Math.pow(1-d/radius,2.5)
      const index=z*size+x
      mask[index]=Math.min(mask[index],255*(1-amount))
    }
  }
 }
 const t=new T.DataTexture(mask,size,size,T.RedFormat)
 t.minFilter=T.LinearMipmapLinearFilter;t.magFilter=T.LinearFilter;t.generateMipmaps=true;t.needsUpdate=true
 return t
}

function pavement({scene,lookup,reflection},textures,dirt,contact,waves,wakes,wakeAxes){
 let paint=canvasMap(2048,2048,(c,w,h)=>{
   c.scale(w/64,h/64);c.translate(32,38)
   function line(x,z,a,b,color='#f2b436'){c.fillStyle=color;c.fillRect(x,z,a,b)}
   for(let x of [-4.6,4.45]) {
    line(x,-37,.16,62);line(x+.24,-37,.06,62)
   }
   for(let i=-34;i<26;i+=4)line(-.07,i,.14,1.75,'#eeeade')
   for(let z of [5.1,14.2,-17.5,-27]){
     line(-4.6,z,9.2,.13,'#faf4e1');line(-4.6,z+.29,9.2,.06)
   }
   for(let i=-30;i<23;i+=4)for(let x of [-22,12])line(x,i,10,.085,'#dddaca')
   for(let i=0;i<16;i++){
     c.save();c.translate(-8+i*.97,-14);c.rotate(-.72);line(0,0,.37,1.85);c.restore()
   }
   c.fillStyle='#faf3d7';c.font='bold 1.74px Arial';c.textAlign='center';c.fillText('S L O W',0,13.55)
   c.fillText('02    //    NORTH',0,-18.2,8)
   for(let z of [-23,2.8,10.8,22]){
    c.beginPath();c.moveTo(-.9,z);c.lineTo(0,z-1.3);c.lineTo(.9,z);c.lineTo(.3,z-.26);c.lineTo(.3,z+1.06);c.lineTo(-.3,z+1.06);c.lineTo(-.3,z-.26);c.fill()
   }
 })
 const road=new T.MeshStandardMaterial({color:0x95928b,map:textures.road,normalMap:textures['road-n'],normalScale:new T.Vector2(.54,.54),roughness:.72,metalness:.04})
 road.onBeforeCompile=p=>{
  Object.assign(p.uniforms,{contact:{value:contact},reflection:{value:reflection.texture},lookup:{value:lookup},paint:{value:paint},grit:{value:dirt},waves:{value:waves}})
  Object.assign(p.uniforms,{wakes:{value:wakes},wakeAxes:{value:wakeAxes}})
  p.vertexShader='varying vec3 coord;\n'+p.vertexShader.replace('#include <project_vertex>','#include <project_vertex>\n coord=(modelMatrix*vec4(position,1.)).xyz;')
  p.fragmentShader=`varying vec3 coord; uniform sampler2D reflection,grit,paint,contact;uniform mat4 lookup;
    uniform vec4 waves[4],wakes[4]; uniform vec2 wakeAxes[4];\n`+p.fragmentShader
   .replace('#include <map_fragment>',`#include <map_fragment>
    vec2 pos=coord.xz;
    vec3 mist=texture2D(grit,pos*vec2(.091,.13)).rgb;
    vec3 chips=texture2D(grit,pos*.49).rgb;
    float ao=texture2D(contact,(pos+vec2(32.,38.))/64.).r;
    vec3 aggregate=texture2D(grit,pos*2.7).rgb;
    float wet=smoothstep(.465,.594,mist.r+.12*(chips.r-.5)+.065*(chips.g-.5)+.031*(aggregate.g-.5));
    vec2 ripple=vec2(0.);
    for(int j=0;j<4;j++){
      vec4 w=waves[j];
      if(w.w<=0.)continue;
      vec2 delta=pos-w.xy;
      float radius=length(delta);
      float x=(radius-w.z*(1.42+w.w))*(11.-w.w*4.);
      ripple+=delta/max(.037,radius)*sin(x*4.5)*exp(-x*x)*(1.-w.z)*w.w;
    }
    // The hoops displace a narrow strip of water, with curved wavefronts
    // around the ends. Footsteps and shots keep their own ripple slots.
    float wash=0.;
    vec2 wakeSlope=vec2(0.);
    for(int j=0;j<4;j++){
      vec4 w=wakes[j];
      if(w.w<=0.)continue;
      vec2 d=pos-w.xy;
      if(dot(d,d)>4.)continue;
      vec2 axis=wakeAxes[j];
      d-=axis*clamp(dot(d,axis),-.407,.407);
      float r=length(d);
      float life=(1.-w.z)*w.w;
      float x=(r-w.z*(1.12+.52*w.w)+.035*(chips.g-.5))*7.3;
      float slope=sin(5.1*x)*exp(-x*x)*life;
      wakeSlope+=d/max(r,.03)*slope;
      wash=max(wash,life*(1.-smoothstep(.03,.235,r)));
    }
    float crest=min(1.,length(wakeSlope));
    wet=max(wet,clamp((wash*.68+crest*.64)*(.62+.76*chips.g),0.,1.));
    ripple+=wakeSlope;
    vec4 stripe=texture2D(paint,(vec2(pos.x,-pos.y)+vec2(32.,26.))/64.);
    float amount=stripe.a*clamp(chips.g*2.25-.36,0.,1.)*.79;
    diffuseColor.rgb*=.68+.46*mist.g+.37*chips.r;
    diffuseColor.rgb=mix(diffuseColor.rgb,stripe.rgb*.83,amount);
    diffuseColor.rgb*=(1.-.30*wet)*(.93+.14*aggregate.g);
    `)
   .replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
    roughnessFactor=clamp(.54+.24*chips.g+.15*(aggregate.g-.5)-wet*(.36+.08*mist.g)-amount*.06,.16,.87);`)
   .replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
    normal=normalize(mix(normal,nonPerturbedNormal,.91*wet)+mat3(viewMatrix)*vec3(ripple.x,0.,ripple.y)*wet*.14);`)
   .replace('#include <opaque_fragment>',`vec4 ref=lookup*vec4(coord,1.);
    vec2 st=ref.xy/ref.w*.5+.5;
    vec2 distort=texture2D(normalMap,vNormalMapUv).xy-.5;
    st+=distort*vec2(.16,.29)*mix(1.,.084,wet)+vec2(mist.g-.5,chips.r-.5)*.006;
    vec2 waveView=(mat3(viewMatrix)*vec3(ripple.x,0.,ripple.y)).xy;
    st+=(waveView*.048+(aggregate.rg-.5)*.003)*wet;
    vec3 reflectionColor=texture2D(reflection,clamp(st,.003,.997)).rgb;
    float fres=pow(1.-abs(normalize(cameraPosition-coord).y),3.);
    float k=mix(.017+.068*fres,.082+.465*fres,wet)*ao;
    outgoingLight=mix(outgoingLight,reflectionColor,k)*mix(vec3(.025,.042,.056),vec3(1.),ao);
    outgoingLight+=vec3(.14,.17,.19)*crest*(.31+.69*wet)*(.33+chips.g)*ao;
    #include <opaque_fragment>`)
 }
 const geo=new T.PlaneGeometry(64,64)
 const uv=geo.attributes.uv
 for(let i=0;i<uv.count;i++)uv.setXY(i,uv.getX(i)*14,uv.getY(i)*14)
 let floor=new T.Mesh(geo,road)
 floor.rotation.x=-Math.PI/2;floor.position.z=-6;floor.receiveShadow=true
 floor.layers.set(1)
 scene.add(floor)
}

export async function builder(render,progress){
 const {scene}=render
 const textures={},models={},loader=new T.TextureLoader(),gltf=new GLTFLoader()
 let completed=0
 const done=()=>progress(++completed/20)
 const names=['road','wall','panels','sheet','paint','rust']
 await Promise.all([
  ...[...names,...names.map(n=>n+'-n'),'fjord'].map(async name=>{
   const tex=await loader.loadAsync(url(name+(name==='fjord'?'.png':'.webp')))
   if(!name.endsWith('-n'))tex.colorSpace=T.SRGBColorSpace
   if(name!=='fjord')tex.wrapS=tex.wrapT=T.RepeatWrapping
   tex.anisotropy=name==='road'?8:4
   textures[name]=tex;done()
  }),
  ...['barrel_03','rock_face_01','concrete_road_barrier_02','old_military_crate','sim_cabinet','sim_trolley','sim_fence'].map(async name=>{
   let root=(await gltf.loadAsync(url(name+'.glb'))).scene
   root.updateMatrixWorld()
   let list=[],material
   root.traverse(o=>{if(o.isMesh){material=o.material;list.push(o.geometry.clone().applyMatrix4(o.matrixWorld))}})
   let geo=list.length===1?list[0]:mergeGeometries(list)
   // The source scene contains only the left crate of a pair. Its authored
   // origin is half a metre off-centre. Match the pallet and collision box.
   if(name==='old_military_crate'){
     geo.computeBoundingBox()
     const center=geo.boundingBox.getCenter(new T.Vector3())
     geo.translate(-center.x,0,-center.z)
   }
   if(name.startsWith('sim_')){
     geo.computeVertexNormals()
     material.roughness=.58;material.metalness=.29;material.side=T.DoubleSide
     material.onBeforeCompile=p=>{
       p.vertexShader='varying vec3 localPos;\n'+p.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n localPos=position;')
       p.uniforms.patina={value:textures.rust}
       p.fragmentShader='varying vec3 localPos;uniform sampler2D patina;\n'+p.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
         vec2 st=vec2(localPos.x+localPos.z*.71,localPos.y+localPos.z*.1);
         float wear=texture2D(patina,st*.78).r;
         diffuseColor.rgb*=.72+min(.55,wear*1.9);
         diffuseColor.rgb*=.46+.54*smoothstep(0.,.53,localPos.y);`)
     }
     models[name]={geo,material,instances:[]};done();return
   }
   material.map.anisotropy=4;material.envMapIntensity=.5
   if(name!=='rock_face_01'){
    const drum=name==='barrel_03',crate=name==='old_military_crate'
    const ink=drum&&drumPaint()
    material.roughness=drum?.74:crate?.82:.88
    material.customProgramCacheKey=()=>name
    material.onBeforeCompile=p=>{
     p.vertexShader='varying vec3 loc;\n'+p.vertexShader.replace('#include <project_vertex>','#include <project_vertex>\n loc='+(drum?'position+vec3(float(gl_InstanceID)*.47,0.,0.)':'(modelMatrix*instanceMatrix*vec4(position,1.)).xyz')+';')
     p.uniforms.dirtTex={value:dirt}
     p.fragmentShader='varying vec3 loc; uniform sampler2D dirtTex;\n'+p.fragmentShader.replace('#include <map_fragment>',`#include <map_fragment>
      vec3 smear=texture2D(dirtTex,vec2((loc.x+loc.z)*.77,loc.y*.115)).rgb;
      vec3 patina=texture2D(dirtTex,(loc.xz+loc.y)*1.3).rgb;
      vec3 grain=texture2D(dirtTex,vec2((loc.x-loc.z)*3.6,loc.y*4.7)).rgb;
      float run=smoothstep(.54,.74,smear.g*.64+patina.g*.36);
      float fleck=smoothstep(.61,.79,grain.g*.78+patina.g*.22);
      float splash=(1.-smoothstep(.01,.24+.21*patina.r,loc.y))*(.55+.45*smear.g);
      float dirty=smoothstep(.29,.67,smear.r*.65+patina.g*.35);
      diffuseColor.rgb*=.50+.81*dirty;
      diffuseColor.rgb+=vec3(.046,.026,.012)*smoothstep(.68,.79,patina.g+smear.r*.18);
      diffuseColor.rgb*=.41+.68*smoothstep(.0,.28,loc.y);
      diffuseColor.rgb*=1.-.16*run-.12*splash;
      diffuseColor.rgb+=${drum?'vec3(.088,.048,.019)':'vec3(.046,.040,.034)'}*fleck*(.37+patina.g);
      `).replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
      roughnessFactor=clamp(roughnessFactor*(.89+.23*grain.g)-run*.13-splash*.17+fleck*.085,.19,.96);`)
     if(drum){
       p.uniforms.ink={value:ink}
       p.vertexShader='varying vec3 drumLocal;\n'+p.vertexShader.replace('#include <project_vertex>','#include <project_vertex>\n drumLocal=position;')
       p.fragmentShader='varying vec3 drumLocal; uniform sampler2D ink;\n'+p.fragmentShader.replace('#include <color_fragment>',`
        vec2 uvInk=vec2(atan(drumLocal.x,drumLocal.z)*.15915494+.5,drumLocal.y/.93047);
        vec4 stencil=texture2D(ink,uvInk);
        float paintWear=smoothstep(.24,.68,.72*grain.g+.28*patina.g);
        diffuseColor.rgb=mix(diffuseColor.rgb,stencil.rgb*(.47+.64*smear.r),stencil.a*(.47+.46*paintWear));
        #include <color_fragment>`)
     }
    }
   }
   models[name]={geo,material,instances:[]}; done()
  })
 ])
 const dirt=weather()
 sky(scene,textures.fjord)
 const boxes=[],batches=new Map(),mats=new Map()
 const waves=Array.from({length:4},()=>new T.Vector4(0,0,1,0))
 const wakes=waves.map(w=>w.clone()),wakeAxes=wakes.map(()=>new T.Vector2())
 let nextWave=0,nextWake=0
 function ripple(p,strength=.47,axis){
   if(!axis){waves[nextWave++%waves.length].set(p.x,p.z,0,strength);return}
   const i=nextWake++%wakes.length
   wakes[i].set(p.x,p.z,0,strength)
   wakeAxes[i].set(axis.x,axis.z)
 }
 const bounds={minX:-24,maxX:24,minZ:-36,maxZ:24}
 const v=(x=0,y=0,z=0)=>new T.Vector3(x,y,z)
 const up=v(0,1),object=new T.Object3D(),r=random(8919)
 function material(type,color,rough=.72,metal=.12){
  const key=[type,color,rough,metal].join()
  if(mats.has(key))return mats.get(key)
  let m=new T.MeshStandardMaterial({color,roughness:rough,metalness:metal})
  if(textures[type]){
    m.map=textures[type];m.normalMap=textures[type+'-n']
    m.normalScale.setScalar(type==='sheet'?1.5:.77)
    m.onBeforeCompile=p=>{
      p.uniforms.grunge={value:dirt}
      p.vertexShader='varying vec3 wc;\n'+p.vertexShader.replace('#include <project_vertex>','#include <project_vertex>\n wc=(modelMatrix*vec4(position,1.)).xyz;')
      p.fragmentShader='varying vec3 wc;uniform sampler2D grunge;\n'+p.fragmentShader.replace('#include <map_fragment>',`
      vec3 pat=texture2D(map,vMapUv).rgb;
      float value=dot(pat,vec3(.38,.48,.14));
      vec3 stains=texture2D(grunge,vec2((wc.x+wc.z)*.17,wc.y*.028)).rgb;
      float grit=texture2D(grunge,vMapUv*1.32).g;
      diffuseColor.rgb*=mix(vec3(value),pat,.18)*${type==='paint'?'3.8':type==='sheet'?'3.6':type==='rust'?'3.3':'1.48'};
      float streaks=texture2D(grunge,vec2((wc.x+wc.z)*.54,wc.y*.023)).g;
      diffuseColor.rgb*=.40+.43*stains.r+.52*grit+.33*streaks;
      diffuseColor.rgb+=vec3(.046,.026,.009)*smoothstep(.62,.73,grit*.54+stains.r*.22+streaks*.33);
      vec3 pits=texture2D(grunge,vMapUv*8.4).rgb;
      float drip=smoothstep(.61,.79,.61*streaks+.39*grit);
      float wear=smoothstep(.61,.81,.68*pits.g+.32*stains.r);
      diffuseColor.rgb*=mix(.42,1.,smoothstep(-.14,.85+stains.r,wc.y))*(1.-.16*drip);
      diffuseColor.rgb+=wear*${type==='sheet'||type==='paint'?'vec3(.107,.080,.054)':'vec3(.049,.041,.036)'};
      `).replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
      roughnessFactor=clamp(roughnessFactor+.19*(pits.g-.5)+.09*wear-drip*.16,.21,.98);`)
    }
    m.customProgramCacheKey=()=>type
  }
  mats.set(key,m);return m
 }
 function solid(x,y,z,w,h,d,kind='metal'){
   const b={minX:x-w/2,maxX:x+w/2,minZ:z-d/2,maxZ:z+d/2,y0:y-h/2,y1:y+h/2,kind}
   boxes.push(b)
   return b
 }
 function bake(geo,mat){
  if(!batches.has(mat))batches.set(mat,[])
  batches.get(mat).push(geo)
 }
 function box(m,x,y,z,w,h,d,tile=3,rx=0,ry=0,rz=0){
  const g=new T.BoxGeometry(w,h,d)
  const a=g.attributes.uv
  for(let i=0;i<24;i++){
   let s=i<8?d:w,t=i>=8&&i<16?d:h
   a.setXY(i,a.getX(i)*s/tile+.241*x,a.getY(i)*t/tile+z*.11)
  }
  if(rx||ry||rz)g.rotateX(rx).rotateY(ry).rotateZ(rz)
  bake(g.translate(x,y,z),m)
 }
 function pipe(m,x,y,z,X,Y,Z,radius,n=8){
  const dir=v(X-x,Y-y,Z-z),len=dir.length()
  if(len<.0001)return
  let geo=new T.CylinderGeometry(radius,radius,len,n)
  geo.applyQuaternion(new T.Quaternion().setFromUnitVectors(up,dir.normalize()))
  bake(geo.translate((x+X)/2,(y+Y)/2,(z+Z)/2),m)
 }
 function model(name,x,y,z,yaw=0,sx=1,sy=sx,sz=sx){
   object.position.set(x,y,z);object.rotation.set(0,yaw,0);object.scale.set(sx,sy,sz);object.updateMatrix()
   const transform=object.matrix.clone()
   models[name].instances.push(transform)
   return transform
 }
 // Keep AI rays cheap. Refine only visible shots with a short ray against
 // the struck cover so their decals follow the actual face and bevel.
 const detailSurfaces=new Map(),probe=new T.Raycaster(),hits=[]
 const normalMatrix=new T.Matrix3()
 function cover(box,name,matrices){
   const {geo,material}=models[name]
   detailSurfaces.set(box,matrices.map(m=>{
     const surface=new T.Mesh(geo,material)
     surface.matrixWorld.copy(m)
     return surface
   }))
 }
 function refineImpact(p,d,point,normal){
   for(const [b,parts] of detailSurfaces){
     if(p.x<b.minX-.001||p.x>b.maxX+.001||p.y<b.y0-.001||p.y>b.y1+.001||p.z<b.minZ-.001||p.z>b.maxZ+.001)continue
     const distance=Math.min(Math.abs(p.x-b.minX),Math.abs(p.x-b.maxX),Math.abs(p.z-b.minZ),Math.abs(p.z-b.maxZ),Math.abs(p.y-b.y0),Math.abs(p.y-b.y1))
     if(distance>.001)continue
     probe.ray.origin.copy(p).addScaledVector(d,-.28)
     probe.ray.direction.copy(d);probe.far=1.1;hits.length=0
     probe.intersectObjects(parts,false,hits)
     if(!hits.length)return false
     const h=hits[0]
     point.copy(h.point)
     normal.copy(h.face.normal).applyNormalMatrix(normalMatrix.getNormalMatrix(h.object.matrixWorld))
     if(normal.dot(d)>0)normal.negate()
     return true
   }
   return null
 }
 function finish(){
   pavement(render,textures,dirt,floorOcclusion(boxes),waves,wakes,wakeAxes)
   for(let [m,list] of batches){
    let mesh=new T.Mesh(mergeGeometries(list),m)
    mesh.castShadow=!m.transparent&&!m.isMeshBasicMaterial;mesh.receiveShadow=true
    if(m.userData.layer===1)mesh.layers.set(1)
    scene.add(mesh)
    for(let g of list)g.dispose()
   }
   for(let [name,{geo,material,instances}] of Object.entries(models)){
     const groups=new Map()
     for(const matrix of instances){
       const region=Math.floor(matrix.elements[12]/13)+'.'+Math.floor(matrix.elements[14]/14)
       if(!groups.has(region))groups.set(region,[])
       groups.get(region).push(matrix)
     }
     for(const part of groups.values()){
       let mesh=new T.InstancedMesh(geo,material,part.length)
       part.forEach((m,i)=>{
         mesh.setMatrixAt(i,m)
         if(m.body){
           m.body.mesh=mesh;m.body.index=i
           mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
           mesh.frustumCulled=false
         }
       })
       mesh.castShadow=name!=='rock_face_01';mesh.receiveShadow=true
       scene.add(mesh)
     }
   }
   batches.clear()
 }
 let last
 function ray(o,d,limit){
   last=undefined
   if(d.y<0&&o.y>0)limit=Math.min(limit,-o.y/d.y)
   const a=1/(d.x||1e-10),b=1/(d.y||1e-10),c=1/(d.z||1e-10)
   for(const box of boxes){
     const left=(box.minX-o.x)*a,right=(box.maxX-o.x)*a
     const near=(box.minZ-o.z)*c,far=(box.maxZ-o.z)*c
     const top=(box.y1-o.y)*b,bottom=(box.y0-o.y)*b
     const t=Math.max(Math.min(left,right),Math.min(near,far),Math.min(top,bottom))
     if(t>=limit||(t<.00001&&!box.body))continue
     if(t<=Math.min(Math.max(left,right),Math.max(near,far),Math.max(top,bottom))){
       const hit=box.body?box.body.intersect(o,d):t
       if(hit>=.00001&&hit<limit){limit=hit;last=box}
     }
   }
   return limit
 }
 return {scene,boxes,bounds,box,material,model,pipe,solid,bake,finish,ray,r,v,waves,wakes,ripple,cover,refineImpact,get surface(){return last?.kind||'ground'}}
}
