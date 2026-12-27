import {op,stage,zombies} from './operations.js'
import * as T from 'three'
import {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js'
export const sunDir=new T.Vector3(-.434,.363,-.836).normalize()
export const url=file=>window.BW_ASSET?.(file) || './assets/'+file
export function setupRenderer(canvas){
 const renderer=new T.WebGLRenderer({canvas,antialias:true,powerPreference:'high-performance',alpha:false})
 renderer.toneMapping=T.ACESFilmicToneMapping
 renderer.autoClear=false
 renderer.shadowMap.enabled=true
 renderer.shadowMap.type=T.PCFSoftShadowMap
 renderer.shadowMap.autoUpdate=false
 renderer.info.autoReset=false
 const scene=new T.Scene(), gun=new T.Scene(),camera=new T.PerspectiveCamera(63,1,.065,440),view=new T.PerspectiveCamera(52,1,.008,10)
 camera.rotation.order='YXZ'
 gun.add(view)
 let pmrem=new T.PMREMGenerator(renderer)
 const room=new RoomEnvironment()
 const env=pmrem.fromScene(room,.025)
 room.dispose();pmrem.dispose()
 scene.environment=gun.environment=env.texture
 scene.environmentIntensity=.19;gun.environmentIntensity=.31
 const light=(s,color,int,x,y,z)=>{let l=new T.DirectionalLight(color,int);l.position.set(x,y,z);s.add(l);return l}
 gun.add(new T.HemisphereLight(0xbfd9fa,0x80716a,1.04))
 const weaponSun=light(gun,(stage||zombies)?op.sun:0xffe3c2,3.2,-4,6,-3)
 const weaponRim=light(gun,0x9acbff,1.17,3,3,2)
 const blastLamp=light(gun,0xffb35c,0,0,0,-1)
 const blastCenter=new T.Vector3()
 gun.fog=new T.FogExp2(0xd6b089,0)
 let blastLife=2,blastLevel=0
 function shock(origin){
   blastCenter.copy(origin);blastLife=0
   blastLevel=1-T.MathUtils.smoothstep(origin.distanceTo(camera.position),1,23)
 }
 scene.fog=new T.FogExp2(op.fog,op.density)
 scene.add(new T.HemisphereLight(0xc1dcfa,0x887d75,zombies?.64:1.15))
 const torch=zombies?new T.SpotLight(0xb8e5ff,39,25,.39,.64,1.55):null
 if(torch)scene.add(torch,torch.target)
 const sun=light(scene,op.sun,op.energy,0,0,0)
 sun.target.position.set(0,1,-6)
 scene.add(sun.target)
 sun.position.copy(sun.target.position).addScaledVector(sunDir,90)
 sun.castShadow=true
 Object.assign(sun.shadow.camera,{near:15,far:160,left:-37,right:37,bottom:-23,top:23})
 sun.shadow.camera.updateProjectionMatrix()
 sun.shadow.mapSize.set(2048,2048)
 sun.shadow.normalBias=.028;sun.shadow.bias=-.00012
 const mirror=new T.PerspectiveCamera()
 const hdr=renderer.extensions.has('EXT_color_buffer_float')?T.HalfFloatType:T.UnsignedByteType
 const rt=new T.WebGLRenderTarget(1,1,{type:hdr,depthTexture:new T.DepthTexture(1,1,T.UnsignedIntType)})
 const reflection=new T.WebGLRenderTarget(1,1,{type:hdr})
 const lookup=new T.Matrix4()
 const post=new T.Scene(),ortho=new T.OrthographicCamera(-1,1,1,-1,0,1)
 const uni={frame:{value:rt.texture},depthTex:{value:rt.depthTexture},pixel:{value:new T.Vector2()},sunUV:{value:new T.Vector3()},time:{value:0},wound:{value:0},flash:{value:0},hq:{value:1}}
 const grade=new T.ShaderMaterial({uniforms:uni,depthTest:false,depthWrite:false,vertexShader:`
  varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}`,
  fragmentShader:`
  varying vec2 v;
  uniform sampler2D frame,depthTex;
  uniform vec3 sunUV;
  uniform vec2 pixel;
  uniform float time,wound,flash,hq;
  float dep(vec2 st){return .065/(1.0-texture2D(depthTex,st).r*.99985227);}
  float hash(vec2 p){return fract(52.982*fract(dot(vec2(.06711056,.00583715),p)));}
  float mottling(vec2 x){
    vec2 i=floor(x),p=fract(x);
    p=p*p*(3.-2.*p);
    return mix(mix(hash(i),hash(i+vec2(1.,0.)),p.x),mix(hash(i+vec2(0.,1.)),hash(i+vec2(1.)),p.x),p.y);
  }
  float occlusion(vec2 uv,float z,float r){
    float sum=0.;
    vec2 d=vec2(.91,.412);
    for(int i=0;i<6;i++){
      vec2 off=d*pixel*r*(.32+float(i)*.136);
      float a=z-dep(uv+off),b=z-dep(uv-off);
      float m=max(a,b),delta=a+b;
      sum+=smoothstep(.004,.09,delta)*smoothstep(.002,.07,m)*(1.-smoothstep(.18,1.35,m));
      d=mat2(-.737,.676,-.676,-.737)*d;
    }
    return 1.-sum*.058;
  }
  void main(){
   vec2 uv=v;
   float z=dep(uv);
   vec3 c=texture2D(frame,uv).rgb;
   vec3 bloom=vec3(0.);
   if(hq>.5) {
    vec3 a=texture2D(frame,uv+vec2(pixel.x,0.)).rgb;
    vec3 b=texture2D(frame,uv-vec2(pixel.x,0.)).rgb;
    vec3 e=texture2D(frame,uv+vec2(0.,pixel.y)).rgb;
    vec3 f=texture2D(frame,uv-vec2(0.,pixel.y)).rgb;
    vec3 n=(a+b+e+f)*.25;
    float contrast=length(n-c)/(.23+length(c));
    c=mix(max(vec3(0.),c+(c-n)*.27),n,smoothstep(.15,.85,contrast)*.43);
    if(z<65.)c*=occlusion(uv,z,clamp(.27/(pixel.y*z),2.,40.));
    vec2 vdir=vec2(.74,.673);
    for(int i=0;i<10;i++){
      vec3 bcol=texture2D(frame,uv+vdir*pixel*(2.+float(i)*2.2)).rgb;
      bloom+=min(vec3(5.),max(vec3(0.),bcol-.82));
      vdir=mat2(-.737,.676,-.676,-.737)*vdir;
    }
    c+=bloom*.0055;
   }
   if(sunUV.z>0.){
     vec2 q=(sunUV.xy-uv)*vec2(pixel.y/pixel.x,1.);
     float disk=length(q);
     float vis=smoothstep(210.,340.,dep(clamp(sunUV.xy,.001,.999)));
     float glare=exp(-disk*3.5)*(.065+.31*vis);
     if(hq>.5&&disk<.93&&sunUV.x>0.&&sunUV.x<1.&&sunUV.y>0.&&sunUV.y<1.){
       float haze=0.;
       float grain=hash(gl_FragCoord.xy);
       for(int i=0;i<13;i++){
         vec2 f=mix(uv,sunUV.xy,(float(i)+grain)*.069);
         haze+=smoothstep(90.,320.,dep(f));
       }
       glare+=.008*haze*exp(-disk*2.44);
     }
     c+=vec3(1.,.49,.18)*glare*sunUV.z;
   }
   vec2 g=uv*2.-1.;
   float edge=dot(g,g);
   c*=1.-.115*edge;
   float l=dot(c,vec3(.21,.72,.07));
   c*=mix(vec3(.86,.98,1.08),vec3(1.035,1.01,.985),smoothstep(0.,.48,l));
   c=max(vec3(.0005),c-.0045);
   if(wound>.001){
     // Keep the optic and the central field free of damage overlays.
     vec2 field=g*vec2(pixel.y/pixel.x,1.);
     float rim=max(abs(g.x),abs(g.y))*.64+edge*.29;
     float n=mottling(field*6.)*.7+mottling(field*19.)*.23+mottling(field*55.)*.07;
     float border=smoothstep(.58,1.14,rim+.34*(n-.5));
     float stain=smoothstep(.48,.88,n)*smoothstep(.48,.99,rim);
     float beat=.88+.12*pow(.5+.5*sin(time*9.8),4.);
     float pulse=clamp(wound*beat*(border*.82+stain*.69),0.,1.);
     c=mix(c,vec3(l)*.79,.19*min(wound,1.));
     c*=mix(vec3(1.),vec3(.72,.17,.14),pulse);
     c+=vec3(.106,.002,.001)*pulse;
   }
   c+=vec3(.9,.54,.22)*flash;
   gl_FragColor=vec4(c,1.);
   #include <tonemapping_fragment>
   #include <colorspace_fragment>
   gl_FragColor.rgb+=.028*(hash(gl_FragCoord.xy+fract(time)*7.)-.5);
  }`})
 post.add(new T.Mesh(new T.PlaneGeometry(2,2),grade))
 let frame=0,quality=1
 const local=new T.Quaternion(),bounce=new T.Vector3(.65,.42,.54)
 function illuminate(world,dt){
  local.copy(camera.quaternion).invert()
  weaponSun.position.copy(sunDir).applyQuaternion(local)
  weaponRim.position.copy(bounce).applyQuaternion(local)
  blastLife+=dt
  blastLamp.position.copy(blastCenter).sub(camera.position).normalize().applyQuaternion(local)
  blastLamp.intensity=blastLevel*9.3*Math.exp(-blastLife*10.6)
  const dust=blastLevel*(1-Math.exp(-blastLife*13))*Math.exp(-blastLife*2.77)
  gun.fog.density=dust*.56
  gun.environmentIntensity=.31+blastLevel*.51*Math.exp(-blastLife*7.8)
  let direct=world.ray(camera.position,sunDir,45)>44.99
  weaponSun.intensity=T.MathUtils.damp(weaponSun.intensity,direct?2.82*op.energy/4.2:.87,12,dt)
 }
 function resize(q=quality){
  quality=q
  const scale=Math.min(devicePixelRatio*(q===2?1.24:1),Math.sqrt([921600,2073600,3686400][q]/(innerWidth*innerHeight)))
  const w=Math.round(innerWidth*scale),h=Math.round(innerHeight*scale)
  renderer.setSize(w,h,false)
  camera.aspect=view.aspect=w/h
  camera.updateProjectionMatrix();view.updateProjectionMatrix()
  rt.setSize(w,h);reflection.setSize(Math.round(w*[.28,.45,.6][q]),Math.round(h*[.28,.45,.6][q]))
  uni.pixel.value.set(1/w,1/h);uni.hq.value=+(q>0)
  const size=[1024,2048,3072][q]
  if(sun.shadow.mapSize.width!==size){
    sun.shadow.mapSize.set(size,size);sun.shadow.map?.dispose();sun.shadow.map=null
  }
  frame=0
 }
 resize()
 window.addEventListener('resize',()=>resize())
 const dir=new T.Vector3(),up=new T.Vector3(),sunP=new T.Vector3()
 function draw(time,wound=0,flash=0,refresh=false){
  renderer.info.reset()
  camera.updateMatrixWorld()
  camera.getWorldDirection(dir)
  if(torch){
    torch.position.set(.22,-.17,-.4).applyQuaternion(camera.quaternion).add(camera.position)
    torch.target.position.copy(camera.position).addScaledVector(dir,10)
  }
  sunP.copy(camera.position).addScaledVector(sunDir,150).project(camera)
  uni.sunUV.value.set(.5+sunP.x*.5,.5+sunP.y*.5,zombies?0:T.MathUtils.smoothstep(dir.dot(sunDir),.38,.82))
  uni.time.value=time;uni.wound.value=wound;uni.flash.value=flash
  renderer.shadowMap.needsUpdate=refresh||frame%[5,2,1][quality]===0
  if(refresh||frame%[4,2,1][quality]===0){
   mirror.copy(camera)
   mirror.position.y*=-1
   mirror.up.copy(up.set(0,1,0).applyQuaternion(camera.quaternion))
   mirror.up.y*=-1
   dir.y*=-1
   mirror.lookAt(dir.add(mirror.position))
   mirror.updateMatrixWorld()
   lookup.multiplyMatrices(mirror.projectionMatrix,mirror.matrixWorldInverse)
   renderer.setRenderTarget(reflection);renderer.clear()
   mirror.layers.set(0);renderer.render(scene,mirror)
  }
  renderer.setRenderTarget(rt);renderer.clear()
  camera.layers.enable(1)
  renderer.render(scene,camera)
  renderer.setRenderTarget(null);renderer.clear();renderer.render(post,ortho)
  renderer.clearDepth()
  renderer.render(gun,view)
  frame++
 }
 async function prime(){
  camera.layers.enable(1)
  renderer.setRenderTarget(rt)
  try{await renderer.compileAsync(scene,camera)}finally{renderer.setRenderTarget(null)}
  await renderer.compileAsync(gun,view)
 }
 return {renderer,camera,view,scene,gun,draw,resize,lookup,reflection,illuminate,prime,shock}
}

export function sky(scene,map){
 const mat=new T.ShaderMaterial({
   side:T.BackSide,depthWrite:false,depthTest:true,
   uniforms:{pano:{value:map},sun:{value:sunDir}},
   vertexShader:`varying vec3 w;void main(){w=position;vec4 p=projectionMatrix*vec4(mat3(viewMatrix)*position,1.);gl_Position=p.xyww;}`,
   fragmentShader:`varying vec3 w;uniform sampler2D pano;uniform vec3 sun;
   void main(){
    vec3 d=normalize(w);
    float az=atan(d.x,-d.z);
    float x=az*.235+.487;
    if(x<0.)x=-x;
    if(x>1.)x=2.-x;
    float y=clamp(.448+asin(d.y)*.623,.001,.999);
    vec3 sky=texture2D(pano,vec2(x,y)).rgb;
    float r=length(d-sun);
    float horizon=1.-smoothstep(-.08,.31,d.y);
    float seam=smoothstep(2.83,3.14159,abs(az));
    sky=mix(sky,texture2D(pano,vec2(.775,y)).rgb,seam);
    sky=mix(sky,vec3(.46,.57,.68),horizon*.56);
    sky*=1.06+.27*horizon;
    sky+=vec3(1.,.59,.24)*(.62*exp(-r*5.)+3.2*exp(-r*23.));
    gl_FragColor=vec4(sky*vec3(${op.sky.map(n=>n.toFixed(2)).join(",")}),1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
   }`})
 const dome=new T.Mesh(new T.SphereGeometry(1,64,32),mat)
 dome.frustumCulled=false;dome.renderOrder=900
 scene.add(dome)
}
