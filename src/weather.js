import * as T from 'three'
import {canvasMap,random} from './terrain.js'

export function createWeather(world){
 const {scene,box,pipe,material,bake}=world
 const rand=random(711),tau=2*Math.PI
 const graphite=material('',0x171d1c,.57,.29),rubber=material('',0x25282b,.56,.09)
 const rust=material('rust',0xc48146,.62,.31),galv=material('paint',0x959f98,.47,.42)
 // Braided supply lines sag across the road after the maintenance shutdown.
 rubber.onBeforeCompile=p=>{
   p.vertexShader='varying vec2 conduit;\n'+p.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n conduit=uv;')
   p.fragmentShader='varying vec2 conduit;\n'+p.fragmentShader.replace('#include <map_fragment>',`
     float strand=conduit.x*39.;
     float braid=sin((strand+conduit.y*6.)*6.283)*sin((strand-conduit.y*6.)*6.283);
     braid*=1.-smoothstep(.14,.72,fwidth(strand));
     float seam=smoothstep(.957,.984,cos((conduit.y+.027)*12.566));
     diffuseColor.rgb*=1.+.29*braid+.41*seam;`).replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
     roughnessFactor-=.11*seam+.07*braid;`)
 }
 rubber.customProgramCacheKey=()=>'braided-rubber'
 function hose(points,radius,mat){
  const path=new T.CatmullRomCurve3(points.map(([x,z],i)=>new T.Vector3(x,radius+.009+(i===3?.009:0),z)))
  const tube=new T.TubeGeometry(path,75,radius,11,false)
  if(mat===rubber){
    const uv=tube.attributes.uv,length=path.getLength()
    for(let i=0;i<uv.count;i++)uv.setX(i,uv.getX(i)*length)
  }
  bake(tube,mat)
  for(const t of [.21,.225,.84]){
    let g=new T.CylinderGeometry(radius*1.22,radius*1.22,.084,10)
    g.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),path.getTangentAt(t)))
    bake(g.translate(...path.getPointAt(t).toArray()),galv)
  }
 }
 hose([[-7.1,12.45],[-4.68,11.94],[-3.37,12.6],[-2.78,15.24],[-3.18,16.47],[-4.9,16.77],[-5.78,15.85]],.041,rubber)
 hose([[6.2,2.7],[4.81,3.3],[2.8,4.61],[-2.74,3.88],[-5.18,4.66],[-6.68,3.65],[-7.25,2.08]],.038,rubber)
 hose([[1.76,-16.45],[4.36,-15.78],[4.87,-14.22],[3.04,-11.23],[5.44,-7.1],[6.45,-6.4]],.053,graphite)
 hose([[1.46,-16.35],[3.97,-15.54],[4.32,-13.76],[2.93,-11.62],[5.16,-6.68],[6.4,-6.21]],.031,rust)
 // Vegetation concentrated along cracked edges, outside combat sight lines.
 const leafGeometry=[[],[],[]]
 for(const [x,z] of [[-3.89,15.46],[-5.48,13.91],[4.83,9.94],[-6.57,3.39],[5.43,2.53],[-8.08,-4.54],[-8.41,-14.77],[6.7,-19.02],[-12.82,-25.58],[-15.5,-28.81],[-16,8.75],[20,-8.54],[5.43,-7.6],[12.8,-17.7]]){
  for(let j=0;j<8;j++){
   const a=x+rand()*.75-.375,b=z+rand()*.42-.21,height=.094+rand()*.235
   for(let i=0;i<32;i++){
    let dst=leafGeometry[Math.floor(rand()*3)],t=rand()*tau
    let u=Math.sin(t),v=Math.cos(t),s=rand()*.088,h=height*(.35+.65*rand())
    let X=a+u*s,Z=b+v*s
    dst.push(X-.012*v,.004,Z+.012*u,X+.012*v,.004,Z-.012*u,X+u*h*.61,h*.86,Z+v*h*.61)
   }
  }
 }
 // Only the blade tips bend. Use the same wave field as the puddle shader,
 // with a faster leading pressure front and a damped return to rest.
 const wind={value:0}
 function bend(p){
   p.uniforms.wind=wind;p.uniforms.waves={value:world.waves}
   p.vertexShader='uniform float wind; uniform vec4 waves[4]; varying float heightMask;\n'+p.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
     heightMask=smoothstep(.005,.19,position.y);
     float gust=.097*sin(position.x*1.6+position.z*.47-wind*2.86)+.054*sin(position.z*4.2-wind*5.3);
     vec2 bend=vec2(gust+.074,gust*.41);
     for(int i=0;i<4;i++){
       vec4 w=waves[i];
       if(w.w<=0.)continue;
       vec2 dv=position.xz-w.xy;
       float r=length(dv),phase=w.z*10.6-r;
       if(phase>0.)bend+=dv/max(r,.045)*cos(phase*1.94)*exp(-phase*.75)*smoothstep(0.,.38,phase)*w.w*w.w/(.72+r*.43);
     }
     transformed.xz+=bend*position.y*heightMask;
     transformed.y*=1.-.36*heightMask*min(1.,dot(bend,bend));`)
 }
 const depth=new T.MeshDepthMaterial({depthPacking:T.RGBADepthPacking,side:T.DoubleSide})
 depth.onBeforeCompile=bend
 leafGeometry.forEach((data,i)=>{
   let geo=new T.BufferGeometry()
   geo.setAttribute('position',new T.Float32BufferAttribute(data,3))
   geo.computeVertexNormals()
   const m=new T.MeshStandardMaterial({color:[0x746937,0x3b4733,0xafa063][i],roughness:.98,side:T.DoubleSide})
   m.onBeforeCompile=p=>{
     bend(p)
     p.fragmentShader='varying float heightMask;\n'+p.fragmentShader.replace('#include <map_fragment>','#include <map_fragment>\n diffuseColor.rgb*=mix(.39,1.09,heightMask);')
   }
   const blades=new T.Mesh(geo,m);blades.receiveShadow=blades.castShadow=true;scene.add(blades)
   blades.customDepthMaterial=depth
 })
 const cloud=canvasMap(256,256,c=>{
   c.globalCompositeOperation='lighter'
   for(let j=0;j<520;j++){
     const angle=rand()*tau,rad=rand()**.62*92
     let x=128+Math.cos(angle)*rad,y=128+Math.sin(angle)*rad,s=6+rand()*29
     const grad=c.createRadialGradient(x,y,0,x,y,s)
     grad.addColorStop(0,'rgba(255,255,255,'+(.22-rad*.00165)+')')
     grad.addColorStop(1,'rgba(255,255,255,0)')
     c.fillStyle=grad;c.fillRect(x-s,y-s,s*2,s*2)
   }
 })
 const zones=world.vents??[[-6.15,.09,3.65,2.45,1.68],[5.69,1.67,1.28,1.98,1.55],[-8.17,1.34,-13.44,2.97,2.24],[8.34,1.3,-24.57,3.71,2.18],[-17,6.42,4.22,4.2,4.22]]
 // Tileable density and velocity fields. Each eddy samples several moving scales.
 const fieldRand=random(4923),n=256
 const data=new Uint8Array(n*n*4)
 for(let i=0;i<data.length;i++)data[i]=fieldRand()*255
 const noise=new T.DataTexture(data,n,n)
 noise.wrapS=noise.wrapT=T.RepeatWrapping
 noise.magFilter=T.LinearFilter;noise.minFilter=T.LinearMipmapLinearFilter
 noise.generateMipmaps=true;noise.needsUpdate=true
 const origins=[],plumes=[]
 const blast={value:new T.Vector4(0,0,0,-20)}
 world.disperse=p=>blast.value.set(p.x,p.y,p.z,wind.value)
 for(const [x,y,z,s,h] of zones){
  if(y<2){
   pipe(graphite,x,0,z,x,y+.12,z,.124,12)
   pipe(galv,x,y+.08,z,x,y+.16,z,.172,12)
   box(graphite,x,y+.18,z,.22,.024,.22)
  }
  for(let i=0;i<10;i++){
    origins.push(x,y+.16,z)
    plumes.push(s,h,(i+rand()*.38)/10,rand()*2-1)
  }
 }
 const geometry=new T.InstancedBufferGeometry().copy(new T.PlaneGeometry(1,1))
 geometry.setAttribute('origin',new T.InstancedBufferAttribute(new Float32Array(origins),3))
 geometry.setAttribute('flow',new T.InstancedBufferAttribute(new Float32Array(plumes),4))
 geometry.instanceCount=origins.length/3
 const steamMat=new T.ShaderMaterial({
  uniforms:{clock:wind,cloudField:{value:noise},blast},
  transparent:true,depthWrite:false,
  vertexShader:`
    attribute vec3 origin;attribute vec4 flow;
    uniform float clock;uniform vec4 blast;
    varying vec2 st;varying vec4 state;
    void main(){
      float age=fract(clock*(.275+flow.w*.044)+flow.z);
      float spin=flow.w*2.3+age*(.5+.51*flow.w);
      vec3 center=origin;
      float spread=pow(age,1.57);
      float eddy=sin(age*8.3+flow.z*3.6+clock*.39);
      center.y+=flow.y*(age+.07*age*eddy);
      center.x+=spread*(1.6+flow.w*.66+eddy*.31)+.062*flow.w;
      center.z+=age*(.55*flow.w+.23*cos(flow.z*17.+age*4.5));
      float r=distance(center,blast.xyz);
      float impact=max(0.,clock-blast.w-r*.07);
      float push=exp(-impact*1.73)*smoothstep(.0,.21,impact)*(1.-smoothstep(.2,8.,r));
      center+=(center-blast.xyz)*push*1.5;
      vec4 eye=viewMatrix*vec4(center,1.);
      float size=(.14+flow.x*(.17+.89*age))*(1.+push*.65);
      eye.xy+=position.xy*size*vec2(.71+.23*age,1.09);
      st=mat2(cos(spin),-sin(spin),sin(spin),cos(spin))*(uv-.5);
      float range=smoothstep(.16,1.9,-eye.z);
      state=vec4(age,flow.z*36.+flow.w,range*(1.-push*.8),clock);
      gl_Position=projectionMatrix*eye;
    }`,
  fragmentShader:`
    uniform sampler2D cloudField;
    varying vec2 st;varying vec4 state;
    vec4 field(vec2 q){return texture2D(cloudField,q/256.);}
    void main(){
      vec2 p=st*3.9+vec2(state.y,-state.w*.35);
      vec2 flow=field(p*.65+state.x*1.3).xy-.5;
      p+=flow*1.52;
      vec3 a=field(p).xyz;
      vec3 b=field(p*2.08+flow+vec2(0.,-state.x*5.)).yzx;
      vec3 c=field(4.42*p-b.xy*1.2).zxy;
      vec3 turbulence=a*.54+b*.31+c*.15;
      float radius=length(st)+.25*(turbulence.x-.51);
      float mask=1.-smoothstep(.105,.495,radius);
      float density=mix(.14,1.,smoothstep(.14,.86,turbulence.y));
      float life=smoothstep(.01,.15,state.x)*(1.-smoothstep(.19,1.,state.x));
      float alpha=density*life*mask*state.z*.24;
      vec3 tint=mix(vec3(.37,.44,.5),vec3(1.04,.98,.86),turbulence.z*.83+flow.y*.16);
      gl_FragColor=vec4(tint,alpha);
    }`
 })
 const plume=new T.Mesh(geometry,steamMat)
 plume.frustumCulled=false;plume.renderOrder=1;scene.add(plume)
 const masts=[]
 for(const [x,y,z] of world.flagMasts??[[6.43,10.95,3.55],[-9.36,8.44,-14.25],[-7.57,4.86,-29.36]]){
   pipe(galv,x,y,z,x,y+3.68,z,.04,9)
   const cloth=new T.PlaneGeometry(2.07,.93,20,7)
   const banner=new T.Mesh(cloth,new T.MeshStandardMaterial({color:0xcd471e,side:T.DoubleSide,roughness:.85}))
   banner.position.set(x,y+2.97,z);banner.castShadow=true;scene.add(banner)
   masts.push(banner)
 }
 const ex=world.exit
 const flare=new T.Sprite(new T.SpriteMaterial({map:cloud,color:new T.Color(5,1.04,.18),depthWrite:false,blending:T.AdditiveBlending}))
 flare.position.copy(ex);flare.position.y=.175;scene.add(flare)
 const markers=[]
 for(let i=0;i<10;i++){
    const m=new T.SpriteMaterial({map:cloud,color:0xff5f17,transparent:true,depthWrite:false})
    const sprite=new T.Sprite(m);scene.add(sprite);markers.push(sprite)
 }
 return time=>{
   wind.value=time
   flare.visible=world.pad.visible
   if(flare.visible)flare.scale.setScalar(.68+.17*Math.sin(time*19))
   markers.forEach((mark,i)=>{
     mark.visible=flare.visible
     if(!mark.visible)return
     const t=(time*.23+i*.1)%1
     mark.position.set(ex.x+t*t*2.1,.24+t*7.4,ex.z+t*.6*Math.sin(t*4))
     mark.material.rotation=t*2.65
     mark.material.opacity=.8*(1-t)
     mark.scale.setScalar(.53+3.15*t)
   })
   if(time<blast.value.w)blast.value.w=-20
   for(const flag of masts){
     const geo=flag.geometry,uv=geo.attributes.uv,p=geo.attributes.position
     for(let j=0;j<p.count;j++){
       const u=uv.getX(j),v=uv.getY(j)
       const fold=Math.sin(u*9+v*2-time*5.3)+Math.sin(u*14-v*2-time*3.1)*.42
       p.setXYZ(j,u*1.92,(v-.5)*.87-u*.23+fold*.05*u,fold*u*.24+.21*u)
     }
     p.needsUpdate=true;geo.computeVertexNormals()
   }
 }
}
