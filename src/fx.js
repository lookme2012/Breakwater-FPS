// Shared, fixed-size particle batches. No render resources are allocated per shot.
import * as T from 'three';
import {advance} from './props.js';
const {cos,sin,pow,min,max,abs,sqrt,exp}=Math;
const TAU=Math.PI*2;
const rand=(a=0,b=1)=>a+(b-a)*Math.random();
const V=(x=0,y=0,z=0)=>new T.Vector3(x,y,z);
const clamp=x=>min(1,max(0,x));
const smooth=x=>(x=clamp(x),x*x*(3-2*x));
const lerp=T.MathUtils.lerp;
function pool(capacity,create){
  const items=Array.from({length:capacity},()=>({active:false,p:V(),v:V(),...create()}));
  let next=0;
  function take(){
    const item=items[next++%items.length];item.active=true;item.age=0;
    return item;
  }
  return {items,take};
}
function textures(){
  // Combustion mask. The red channel stores turbulent density, green
  // provides coarse self-shadowing and blue is the local burn temperature.
  let seed=901351;
  const noise=Float32Array.from({length:256*256},()=>(seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  function n(x,y){
    const i=Math.floor(x),j=Math.floor(y);
    const q=(a,b)=>noise[(a&255)|((b&255)<<8)],u=smooth(x-i);
    return lerp(lerp(q(i,j),q(i+1,j),u),lerp(q(i,j+1),q(i+1,j+1),u),smooth(y-j));
  }
  function tex(p,size){
    const t=new T.DataTexture(p,size,size);t.magFilter=T.LinearFilter;
    t.minFilter=T.LinearMipmapLinearFilter;t.generateMipmaps=true;t.needsUpdate=true;
    return t;
  }
  const size=256, pixels=new Uint8Array(size*size*4), scars=new Uint8Array(size*size*4),soot=new Uint8Array(size*size*4);
  for(let y=0,i=0;y<size;y++)for(let x=0;x<size;x++,i+=4){
    const u=x/128-1,v=y/128-1,r=sqrt(u*u+v*v);
    const a=x*.028+n(x*.019,y*.019),b=y*.028+n(x*.022+9,y*.023+15);
    let density=0;
    for(let k=1,g=.48;k<=32;k*=2.07,g*=.53)density+=g*n(a*k,b*k);
    const d=(density-.45),f=smooth((1-r)*4);
    pixels[i]=255*clamp((.95-r+d*1.46)*1.62)*f;
    pixels[i+1]=255*clamp(.64+d*.78+1.45*(density-n(a-.37,b+.31)*.47-.21)+v*.23);
    pixels[i+2]=255*clamp(.79-r*.68+d*2.4+n(a*3,b*3)*.22);
    pixels[i+3]=255;
    const theta=Math.atan2(v,u),irregular=r+.18*d+.034*sin(6*theta)+.027*sin(23*theta);
    const dust=smooth((.9-r)*1.4)*(n(x*.47,y*.47)*.65+.35);
    const crack=pow(max(0,cos(theta*8+n(x*.074,y*.074)*2.62)),24)*smooth((.95-r)*2);
    const exposed=clamp((.31-irregular)*34);
    const hole=smooth((.185-irregular)*24);
    const edge=(.52+.39*sin(theta+1.2)+d*.86+.25*(n(x*.34,y*.34)-.5))*exposed;
    const rgb=clamp(lerp(.056+edge,.004,hole)-crack*.22);
    scars[i]=255*rgb;scars[i+1]=242*rgb;scars[i+2]=222*rgb;
    scars[i+3]=255*max(exposed,clamp(dust+crack*.72));
    const rays=pow(max(0,.74*cos(theta*32)+.23*cos(theta*16)+.21*cos(theta*83)),2);
    const ash=clamp(.12+d*.59+.23*n(x*.21,y*.21)-.13*rays);
    soot[i]=ash*71;soot[i+1]=ash*63;soot[i+2]=ash*57;
    soot[i+3]=255*clamp((1.09-r*1.39+d*.54+rays*.36+n(x*.6,y*.6)*.14)*f);
  }
  return {cloud:tex(pixels,size),chip:tex(scars,size),soot:tex(soot,size)};
}
function embers(tex,glow){
  const vs=[
    'attribute float alpha; varying vec2 vUv;varying vec4 tint;varying float clearance;',
    'void main(){vUv=uv;tint=vec4(instanceColor,alpha);clearance=(instanceMatrix*vec4(position,1.)).y;',
    'gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);}'
  ].join('\n');
  const fs=[
    'uniform sampler2D packedCloud;varying vec2 vUv;varying vec4 tint;varying float clearance;',
    'void main(){',
    'float fade=smoothstep(-.008,.27,clearance);vec3 mask=texture2D(packedCloud,vUv).rgb;float r=length(vUv-.5)*2.;',
    glow?[
      'float heat=smoothstep(.33,.94,mask.b);',
      'vec3 c=vec3(1.,.053,.003)+heat*vec3(.27,.19,.012)+pow(heat,6.)*vec3(.56,.77,.34);',
      'float a=(mask.r*(.22+heat*.92)+.38*exp(-r*r*4.5))*(1.-smoothstep(.77,1.,r));',
      'gl_FragColor=vec4(c*tint.rgb,a*tint.a*fade);'
    ].join('\n'):[
      'vec3 c=tint.rgb*mix(.21,1.25,mask.g);',
      'gl_FragColor=vec4(c,tint.a*mask.r*fade);'
    ].join('\n'),
    '#include <tonemapping_fragment>',
    '#include <colorspace_fragment>',
    '}'
  ].join('\n');
  return new T.ShaderMaterial({vertexShader:vs,fragmentShader:fs,transparent:true,depthWrite:false,
    blending:glow?T.AdditiveBlending:T.NormalBlending,uniforms:{packedCloud:{value:tex}}});
}
function streakShader(){
  return new T.ShaderMaterial({
    transparent:true,depthWrite:false,blending:T.AdditiveBlending,side:T.DoubleSide,forceSinglePass:true,
    vertexShader:[
      'varying vec2 st;varying vec3 tint;',
      'void main(){st=uv;tint=instanceColor;',
      'gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);}'
    ].join('\n'),
    fragmentShader:[
      'varying vec2 st;varying vec3 tint;',
      'void main(){float y=abs(st.y*2.-1.);',
      'float a=(.54*exp(-y*y*38.)+.46*exp(-y*y*4.1))*smoothstep(0.,.93,st.x)*(1.-smoothstep(.94,1.,st.x));',
      'gl_FragColor=vec4(tint*vec3(1.,.18+.58*exp(-y*11.),.025+.29*exp(-y*19.)),a);',
      '#include <tonemapping_fragment>',
      '#include <colorspace_fragment>',
      '}'
    ].join('\n')
  });
}
function casingGeo(){
  // A recessed primer ring, crimp groove, shoulder and open, soot-darkened mouth.
  const profile=[[0,-21.1,0x33291e],[1,-21.1,0x33291e],[1.6,-21.7,0xaaa08b],[2.1,-21.65,0x82725d],
    [2.2,-21.2,0x423125],[2.5,-21.7,0xc19049],[4.9,-21.7,0xedbf6e],[5.45,-21.2,0xce9c55],
    [5.45,-20.1,0xb88c41],[4.9,-19.8,0x6b4e29],[4.9,-19.15,0x805929],[5.45,-18.88,0xb88841],
    [5.45,-18.2,0xe9ba67],[5.01,11,0xe5b566],[4.84,11.5,0xe2b667],[3.75,15,0xc3975c],
    [3.75,19.2,0xaf8345],[3.5,19.65,0xd9b573],[3.3,19.48,0x513c24],[3.3,13,0x201814],[0,13,0x171513]];
  const g=new T.LatheGeometry(profile.map(([r,y])=>new T.Vector2(r*.001,y*.001)),14);
  const colors=[],c=new T.Color();
  for(let i=0;i<g.attributes.position.count;i++){
    c.setHex(profile[i%profile.length][2]);colors.push(c.r,c.g,c.b);
  }
  g.setAttribute('color',new T.Float32BufferAttribute(colors,3));return g;
}
export function createEffects(scene,camera,world,contactSound){
  const maps=textures(),matrix=new T.Matrix4(),quaternion=new T.Quaternion(),scale=V();
  const local=new T.Quaternion(),euler=new T.Euler();
  const color=new T.Color(),Y=V(0,1),Z=V(0,0,1);
  const basisX=V(),basisY=V(),basisZ=V(),middle=V(),origin=V(),view=V(),axis=V(),normal=V(),surfacePos=V();
  const batches=[];
  function batch(geo,material,n,order=0){
    const mesh=new T.InstancedMesh(geo,material,n);
    mesh.frustumCulled=false;mesh.visible=false;mesh.count=0;mesh.renderOrder=order;
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
    batches.push(mesh);scene.add(mesh);return mesh;
  }
  function commit(mesh,n){
    mesh.visible=n>0;mesh.count=n;
    if(n){
      mesh.instanceMatrix.needsUpdate=true;
      if(mesh.instanceColor)mesh.instanceColor.needsUpdate=true;
    }
  }
  const plane=()=>new T.PlaneGeometry(1,1);
  const decals=batch(plane(),new T.MeshBasicMaterial({map:maps.chip,transparent:true,depthWrite:false,
    polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2}),96,3);
  const burns=batch(plane(),new T.MeshBasicMaterial({map:maps.soot,transparent:true,depthWrite:false,
    polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2}),8,2);
  burns.layers.set(1);
  const dust=batch(plane(),embers(maps.cloud,false),136,7);
  const fire=batch(plane(),embers(maps.cloud,true),52,8);
  const trails=batch(plane(),streakShader(),196,9);
  const flakes=batch(new T.DodecahedronGeometry(1,0),new T.MeshStandardMaterial({roughness:.75}),104);
  const shells=batch(casingGeo(),new T.MeshStandardMaterial({vertexColors:true,roughness:.29,metalness:.72}),42);
  // setColorAt normally creates instanceColor on the first visible frame.
  // Allocate it before compileAsync so the first impact uses a warm program.
  for(const mesh of [decals,dust,fire,trails,flakes]){
    mesh.setColorAt(0,color.setScalar(1));
    mesh.instanceColor.setUsage(T.DynamicDrawUsage);
  }
  for(const mesh of [dust,fire]){
    const a=new T.InstancedBufferAttribute(new Float32Array(mesh.instanceMatrix.count),1);
    mesh.geometry.setAttribute('alpha',a.setUsage(T.DynamicDrawUsage));
  }
  const echo=new T.PointLight(0xff882d,0,11,1.6);scene.add(echo);
  let echoTime=0,impactTime=0,impactPower=0;
  const fumes=pool(136,()=>({color:new T.Color()})),heat=pool(52,()=>({color:new T.Color()}));
  const shots=pool(196,()=>({start:V()})),fragments=pool(104,()=>({rot:V(),spin:V(),size:V(),color:new T.Color()}));
  const brass=pool(42,()=>({rot:V(),spin:V(),size:V(1,1,1)}));
  let mark=0,burn=0;
  const anchors=Array.from({length:96},()=>({body:null,transform:new T.Matrix4(),metal:false,age:0}));
  // Find a face that opposes the incoming direction. On small unboxed
  // props, the impact cloud is still valid but floating decals are omitted.
  function face(p,d,ground){
    normal.copy(d).negate().normalize();
    if(ground&&abs(p.y)<.13){normal.copy(Y);return true}
    let best=.075;
    for(const b of world.boxes){
      if(b.body)continue;
      if(p.x<b.minX-best||p.x>b.maxX+best||p.z<b.minZ-best||p.z>b.maxZ+best||p.y<b.y0-best||p.y>b.y1+best)continue;
      const x=abs(p.x-(d.x>0?b.minX:b.maxX)),y=abs(p.y-(d.y>0?b.y0:b.y1)),z=abs(p.z-(d.z>0?b.minZ:b.maxZ));
      if(x<best&&abs(d.x)>.03){best=x;normal.set(d.x>0?-1:1,0,0)}
      if(y<best&&abs(d.y)>.03){best=y;normal.set(0,d.y>0?-1:1,0)}
      if(z<best&&abs(d.z)>.03){best=z;normal.set(0,0,d.z>0?-1:1)}
    }
    if(best===.075&&abs(p.y)<.033){normal.copy(Y);return true}
    return best<.075;
  }
  const tangent=V();
  function scorch(p,n,r,metal,body,dir){
    const index=mark++%96;
    const glance=1-clamp(-dir.dot(n));
    // The exposed lip of a glancing gouge follows the projected incoming vector.
    quaternion.setFromUnitVectors(Z,n);
    const roll=rand(0,TAU);
    tangent.copy(dir).applyQuaternion(local.copy(quaternion).invert());
    quaternion.multiply(local.setFromAxisAngle(Z,glance>.12?Math.atan2(tangent.y,tangent.x)+sin(roll)*.14:roll));
    middle.copy(p).addScaledVector(n,rand(.005,.009));
    scale.set(r*rand(.86,1.13)*(1+glance*(body?.7:1.5)),r,1);
    decals.setMatrixAt(index,matrix.compose(middle,quaternion,scale));
    const a=anchors[index];a.body=body;a.metal=metal;a.age=0;
    a.brightness=.76+.13*cos(roll)+.31*glance;
    if(body)a.transform.copy(body.matrix).invert().multiply(matrix);
    decals.setColorAt(index,color.setHex(metal?0xc6d6e2:0x7f786f).multiplyScalar(a.brightness));
    commit(decals,min(mark,96));
  }
  function puff(p,v,r,life,hex,alpha,drag=2,flame=false,lift=.32,wait=0){
    const s=(flame?heat:fumes).take();s.p.copy(p);s.v.copy(v);
    s.r=r;s.life=life;s.alpha=alpha;s.color.setHex(hex);
    s.drag=drag;s.spin=rand(-.91,.91);s.angle=rand(-.57,.57);
    s.lift=lift;s.age=-wait;s.flat=1;return s;
  }
  function spark(p,v,size,life,light){
    const s=shots.take();
    s.p.copy(p);s.v.copy(v);s.start.copy(p);
    s.size=size;s.life=life;s.light=light;s.trace=false;
    return s;
  }
  function debris(p,v,r,hex){
    const s=fragments.take();
    s.p.copy(p);s.v.copy(v);s.color.setHex(hex);
    s.rot.set(rand(0,TAU),rand(0,TAU),rand(0,TAU));
    s.spin.set(rand(-31,31),rand(-29,29),rand(-22,22));
    s.life=rand(.65,1.3);s.size.set(r,r*rand(.3,.8),r*rand(.4,.85));s.rest=false;
  }
  // Reuse a single unshadowed flash light. Smoke and hot particles remain
  // in world space after the player moves the barrel away.
  const discharge=new T.PointLight(0xffa858,0,4.8,1.8)
  scene.add(discharge)
  let peak=0,fireTime=0,heatLoad=0
  const bore=V(),cloudMotion=V(),port=V()
  function muzzle(ads=0,wall=0){
    bore.set(.134*(1-ads),-.103+.049*ads,-.92).applyQuaternion(camera.quaternion)
    const distance=bore.length()
    bore.normalize()
    const gap=world.ray?.(camera.position,bore,distance)??distance
    port.copy(camera.position).addScaledVector(bore,max(.01,gap-.055))
    fireTime=.066;heatLoad=min(1,heatLoad+.203)
    peak=(4.7+2.8*heatLoad)*(1-wall*.68)
    discharge.position.copy(port)
    if(gap<.68)return
    cloudMotion.set(.14*sin(heatLoad*13)-.08,.19+.26*heatLoad,-.97).applyQuaternion(camera.quaternion)
    puff(port,cloudMotion,.33+heatLoad*.23,.35+.32*heatLoad,0xcad7db,(.101+.062*heatLoad)*(1-.76*ads),2.24,false,.52)
  }
  function tracer(start,end){
    if(fireTime<.038&&start.distanceToSquared(camera.position)<22*22){
      peak=8.2;fireTime=.065;discharge.position.copy(start)
    }
    axis.subVectors(end,start);
    const len=axis.length();
    if(len<.16)return;
    const life=max(.051,min(.157,len/206));
    const s=spark(start,axis.multiplyScalar(1/life),.021,life,3.2);
    s.trace=true;
  }
  function eject(){
    const s=brass.take();
    // At a corner the ejection port can be beyond the near wall. Sweep to it
    // first so brass always starts on the same side of cover as the player.
    axis.set(.162,-.108,-.27).applyQuaternion(camera.quaternion);
    const distance=axis.length();axis.normalize();
    const gap=world.ray?.(camera.position,axis,distance+.015)??distance+.015;
    s.p.copy(camera.position).addScaledVector(axis,max(.01,gap-.015));
    s.v.set(rand(1.7,3.05),rand(1.3,2.25),rand(-.28,.34)).applyQuaternion(camera.quaternion);
    s.rot.set(1.38,rand(-1,1),rand(-1,1));s.spin.set(rand(15,32),rand(-20,22),rand(-40,-25));
    s.rest=false;s.life=5.2;s.nextPing=0;s.ringGain=.98;
  }
  function impact(point,dir,kind){
    const metal=kind==='metal',ground=kind==='ground',cloth=kind==='soldier';
    const body=!cloth&&world.impactProps?.(point,dir,normal);
    const detail=!body&&!ground&&!cloth?world.refineImpact?.(point,dir,surfacePos,normal):null;
    if(detail)point=surfacePos;
    const hit=body||detail||face(point,dir,ground);
    if(ground&&point.y<.05)world.ripple?.(point,.42);
    if(!cloth&&hit&&detail!==false)scorch(point,normal,rand(.092,.15)*(metal?.74:1),metal,body,dir);
    if(cloth)normal.copy(dir).negate();
    const p=middle.copy(point).addScaledVector(normal,.028);
    if(!cloth){
      if(echoTime<=0&&point.distanceToSquared(camera.position)<18*18){
        echo.position.copy(p).addScaledVector(normal,.133);
        echo.color.setHex(metal?0xffb35e:0xffcb92);
        impactTime=.081;impactPower=metal?2.9:.58;
      }
      const glance=1-clamp(-dir.dot(normal));
      const scatter=metal?clamp(.18+.42*glance+rand(-.11,.47)):.5;
      const count=metal?Math.round(5+14*scatter):ground?1:4;
      for(let i=0;i<count;i++){
        axis.copy(normal).multiplyScalar(rand(1.7,4.2));
        axis.x+=rand(-4.2,4.2);axis.y+=rand(-2.2,5.3);axis.z+=rand(-4.2,4.2);
        if(axis.dot(normal)<.1)axis.reflect(normal);
        if(metal)axis.multiplyScalar(1.12-.37*glance).addScaledVector(view.copy(dir).reflect(normal),rand(.4,3.7)+glance*6.1);
        spark(p,axis,rand(.006,.019),rand(.1,metal?.26+.23*scatter:.21),rand(2.1,7.2)*(.71+.59*scatter));
      }
      if(metal||(!ground&&Math.random()<.5)){
        puff(p,axis.copy(normal).multiplyScalar(.34),metal?.17+.26*scatter:.19,.055+.048*scatter,0xffe2bc,2+2.5*scatter,2,true);
      }
      for(let i=0;i<(metal?3:8);i++){
        axis.set(rand(-1.4,1.4),rand(.18,2.85),rand(-1.4,1.4)).addScaledVector(normal,rand(1.,2.88));
        if(axis.dot(normal)<0)axis.reflect(normal);
        debris(p,axis,rand(.006,.026),metal?0x494648:i%2?0x756c5b:0x393b38);
      }
    }
    for(let i=0;i<(cloth?3:metal?2:5);i++){
      axis.set(rand(-.82,.82),rand(-.24,1.42),rand(-.82,.82)).addScaledVector(normal,rand(.38,2.35));
      if(!cloth&&axis.dot(normal)<.02)axis.reflect(normal);
      const rgb=cloth?(i?0x60312a:0x452323):metal?0xa6aaac:ground?0x958771:0xb6afa4;
      puff(p,axis,rand(.32,.74)*(cloth?.65:metal?.78:1),rand(.31,.79)*(cloth?.53:1),rgb,cloth?.65:metal?.39:.53,3);
    }
  }

  function explosion(point){
    const p=origin.copy(point);p.y=max(.16,p.y+.09);
    world.blastProps?.(p);world.disperse?.(p);
    echo.color.setHex(0xff882d);
    echo.position.copy(p);echo.position.y+=.72;echoTime=.4;impactTime=0;
    if(p.y<.72){
      world.ripple?.(p,1.15);
      const i=burn++%8;
      quaternion.setFromUnitVectors(Z,Y).multiply(local.setFromAxisAngle(Z,rand(0,TAU)));
      burns.setMatrixAt(i,matrix.compose(axis.set(p.x,.004,p.z),quaternion,scale.set(rand(2.54,3.14),2.82,1)));
      commit(burns,min(burn,8));
    }
    for(let i=0;i<28;i++){
      const a=TAU*i/28+rand(-.11,.11),speed=rand(4.7,13.2);
      axis.set(cos(a)*speed,rand(.29,1.65),sin(a)*speed);
      puff(p,axis,rand(1.24,2.8),rand(.51,1.22),0x998d7b,.59,3.2,false,.085).flat=rand(.29,.48);
    }
    for(let i=0;i<18;i++){
      const a=TAU*i/18,r=rand(.2,6.1),h=rand(1.4,8.2);
      axis.set(cos(a)*r,h,sin(a)*r);
      puff(p,axis,rand(1.44,3.21),rand(1.39,2.47),i%3?0x343235:0x584e47,.83,2.85,false,1.14,rand(.015,.13));
      puff(p,axis,rand(1.24,2.58),rand(.24,.61),0xffe2bb,rand(.42,1.26),4.3,true,.2,rand(0,.068));
    }
    // Cool secondary roll-ups outlive the flash and drift with the wind.
    for(let i=0;i<11;i++){
      const a=TAU*i/11,r=rand(.35,3.13);
      axis.set(cos(a)*r+.49,rand(1.35,5.5),sin(a)*r);
      puff(p,axis,rand(1.69,3.1),rand(2.54,4.55),i%2?0x514941:0x3e3c3a,.68,2.13,false,1.35,rand(.12,.4));
    }
    // A brief white-hot centre, then the darker, rising products of combustion.
    puff(p,axis.set(0,2.5,0),4.85,.153,0xffffff,5.5,0,true);
    for(let i=0;i<74;i++){
      const a=rand(0,TAU),r=rand(1.9,17.8);
      axis.set(cos(a)*r,rand(1.2,14.1),sin(a)*r);
      spark(p,axis,rand(.009,.037),rand(.17,.79),rand(2,9.2));
      if(i<49)debris(p,axis.multiplyScalar(rand(.4,.94)),rand(.012,.063),i%3?0x332f2d:0x695b4d);
      if(i<10){
        axis.multiplyScalar(1.27);
        for(let k=1;k<=3;k++){
          puff(p,axis,rand(.38,.74),.38+k*.09,0x514a42,.66,2+k*1.24,false,.24);
        }
      }
    }
  }
  function plumes(items,mesh,dt,glow){
    const attr=mesh.geometry.attributes.alpha;
    let n=0;
    for(const s of items)if(s.active){
      if(s.age>=s.life){s.active=false;continue}
      s.age+=dt;
      if(s.age<0)continue;
      const f=clamp(s.age/s.life),size=s.r*(glow?.48+.55*smooth(f*2.3):.21+.79*(1-(1-f)**3));
      s.v.multiplyScalar(exp(-s.drag*dt));s.v.y+=s.lift*dt;
      if(!glow&&s.life>1.8){
        s.v.x+=dt*(.64+.59*sin(s.p.z*3+s.age*2.2));
        s.v.z+=dt*.36*cos(s.p.x*2-s.age*2.5);
      }
      s.p.addScaledVector(s.v,dt);
      const alpha=s.alpha*(1-smooth(f))*(glow?1-f*.58:smooth(f*8+.4));
      quaternion.copy(camera.quaternion).multiply(local.setFromAxisAngle(Z,s.angle+s.spin*s.age));
      mesh.setMatrixAt(n,matrix.compose(s.p,quaternion,scale.set(size,size*s.flat,1)));
      mesh.setColorAt(n,s.color);attr.setX(n++,alpha);
    }
    if(n)attr.needsUpdate=true;
    commit(mesh,n);
  }
  function paintTrails(dt){
    let n=0;
    for(const s of shots.items)if(s.active){
      if(s.age>=s.life){s.active=false;continue}
      const step=min(dt,s.life-s.age);
      s.age+=step;
      if(!s.trace){
        s.v.multiplyScalar(exp(-2.15*step));s.v.y-=10.1*step;
      }
      if(s.trace)s.p.addScaledVector(s.v,step);
      else if(advance(world.boxes,s,step,.004,.37,.73))s.light*=.68;
      const frac=s.age/s.life;
      const span=s.trace?min(s.age,max(.017,s.life*.31)):min(.034,s.age);
      middle.copy(s.p).addScaledVector(s.v,-span*.5);
      view.subVectors(camera.position,middle);
      const dist=view.length();
      if(dist<.16)continue;
      const width=max(s.size,(s.trace?.00215:.00165)*dist);
      basisX.copy(s.v).normalize();
      basisY.crossVectors(view,basisX);
      if(basisY.lengthSq()<.00001)basisY.copy(Y);
      basisY.normalize();
      basisZ.crossVectors(basisX,basisY);
      basisX.multiplyScalar(max(.026,s.v.length()*span));
      basisY.multiplyScalar(width);
      matrix.makeBasis(basisX,basisY,basisZ).setPosition(middle);
      trails.setMatrixAt(n,matrix);
      const strength=s.light*(s.trace?1:1-smooth(frac));
      trails.setColorAt(n++,color.setRGB(strength,strength,strength));
    }
    commit(trails,n);
  }
  function bodies(items,mesh,dt,metal){
    let n=0;
    for(const s of items)if(s.active){
      s.age+=dt;
      if(s.age>=s.life){s.active=false;continue}
      if(!s.rest){
        const r=metal?.0055:s.size.y*.91;
        const contacts=advance(world.boxes,s,dt,r,metal?.39:.33,metal?.73:.61,9.81);
        if(metal&&contacts&&s.strikeSpeed>.8&&s.age>=s.nextPing){
          contactSound?.('casing',s.p,s.ringGain*min(1.14,s.strikeSpeed*.27));
          s.ringGain*=.59;s.nextPing=s.age+.07;
          if(s.landed&&!s.platform&&s.strikeSpeed>3.2)world.ripple?.(s.p,.16);
        }
        if(contacts)s.spin.multiplyScalar(metal?.54:.39);
        if(s.landed&&!s.platform&&s.v.lengthSq()<.053){
          s.rest=true;
          s.rot.x=metal?Math.PI*.5:0;s.rot.z=0;
        }else if(s.landed&&s.platform&&s.v.lengthSq()<.053){
          s.rot.x=metal?Math.PI*.5:0;s.rot.z=0;s.spin.setScalar(0);
        }
        if(!s.rest)s.rot.addScaledVector(s.spin,dt);
      }
      quaternion.setFromEuler(euler.set(s.rot.x,s.rot.y,s.rot.z,'YXZ'));
      scale.copy(s.size).multiplyScalar(smooth((s.life-s.age)*5));
      mesh.setMatrixAt(n,matrix.compose(s.p,quaternion,scale));
      if(!metal)mesh.setColorAt(n,s.color);
      n++;
    }
    commit(mesh,n);
  }
  function update(dt){
    dt=max(0,min(dt,.06));
    for(let i=0;i<decals.count;i++){
      const a=anchors[i];
      if(a.metal&&a.age<.23){
        a.age+=dt;
        const glow=exp(-a.age*26);
        decals.setColorAt(i,color.setRGB(.57+3.7*glow,.66+.71*glow,.74-.38*glow).multiplyScalar(a.brightness));
        decals.instanceColor.needsUpdate=true;
      }
      if(!a.body)continue;
      decals.setMatrixAt(i,matrix.multiplyMatrices(a.body.matrix,a.transform));
      decals.instanceMatrix.needsUpdate=true;
    }
    plumes(fumes.items,dust,dt,false);plumes(heat.items,fire,dt,true);
    paintTrails(dt);bodies(brass.items,shells,dt,true);bodies(fragments.items,flakes,dt,false);
    echoTime=max(0,echoTime-dt);impactTime=max(0,impactTime-dt);
    fireTime=max(0,fireTime-dt)
    discharge.intensity=peak*pow(fireTime/.066,2.25)
    heatLoad*=exp(-1.25*dt)
    echo.intensity=124*pow(echoTime/.4,3)+impactPower*pow(impactTime/.081,2);
  }
  function reset(){
    for(const source of [heat,fumes,shots,brass,fragments])for(const s of source.items)s.active=false;
    peak=discharge.intensity=fireTime=heatLoad=0;
    mark=burn=0;echoTime=impactTime=0;echo.intensity=0;
    for(const a of anchors)a.body=null;
    for(const mesh of batches)commit(mesh,0);
  }
  function dispose(){
    for(const mesh of batches){
      scene.remove(mesh);mesh.dispose();mesh.geometry.dispose();mesh.material.dispose();
    }
    scene.remove(discharge,echo);maps.cloud.dispose();maps.chip.dispose();maps.soot.dispose();
  }
  return {update,reset,muzzle,tracer,impact,eject,explosion,dispose};
}
