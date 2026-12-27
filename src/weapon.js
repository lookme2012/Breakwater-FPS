import {op as currentMission} from './operations.js'
// K17. Model space in millimeters, one batch per moving part.
import * as T from 'three';
import { grenadeMesh } from './physics.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

const PI=Math.PI, Q=PI/2, TAU=2*PI;
const {sin,cos,abs,sqrt,max,min}=Math;
const V=(x=0,y=0,z=0)=>new T.Vector3(x,y,z);
const lerp=T.MathUtils.lerp, clamp=(x,a=0,b=1)=>min(b,max(a,x));
const smooth=(a,b,x)=>{const s=clamp((x-a)/(b-a));return s*s*(3-2*s)};
function rng(seed) {return ()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296)}
function canvas(w,h) {
  const c=document.createElement('canvas'); c.width=w;c.height=h;
  return c.getContext('2d');
}
function surfaceTexture(){
  const n=512, r=rng(14), ctx=canvas(n,n);
  ctx.fillStyle='#000';ctx.fillRect(0,0,n,n);
  for(let i=0;i<1400;i++){
    const x=r()*n,y=r()*n,l=1+56*r()**5, a=TAU*r();
    ctx.strokeStyle='rgba(0,255,0,'+(r()*.65+.12)+')';
    ctx.lineWidth=.35+r()*.9;
    ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x+l*cos(a),y+l*sin(a));ctx.stroke();
  }
  const img=ctx.getImageData(0,0,n,n), pix=img.data;
  const tile=Array.from({length:4096},r);
  const noise=(x,y,s)=>{
    x*=s/n;y*=s/n;const u=x|0,v=y|0;
    const get=(i,j)=>tile[(i%s)+(j%s)*64];
    return lerp(lerp(get(u,v),get(u+1,v),x-u),lerp(get(u,v+1),get(u+1,v+1),x-u),y-v);
  };
  for(let y=0,i=0;y<n;y++)for(let x=0;x<n;x++,i+=4){
    pix[i]=r()*255;
    pix[i+2]=255*(noise(x,y,8)*.46+noise(x,y,32)*.26+noise(x,y,64)*.28);
    pix[i+3]=127+60*sin(x*PI/2+y*PI/4)+52*cos(y*PI/2-x*PI/4);
  }
  const tex=new T.DataTexture(new Uint8Array(pix.buffer),n,n);
  tex.wrapS=tex.wrapT=T.RepeatWrapping;tex.magFilter=T.LinearFilter;
  tex.generateMipmaps=true;tex.minFilter=T.LinearMipmapLinearFilter;tex.needsUpdate=true;
  return tex;
}
// Cache the model's small-scale occlusion in object space. Rasterize each
// assembly once at 2 mm per voxel, then use mips for wider contact shadows.
function contacts() {
  const W=120,H=160,D=400,WH=W*H;
  const field=new Uint8Array(W*H*D);
  const tex=new T.Data3DTexture(field,W,H,D);
  tex.format=T.RedFormat;tex.generateMipmaps=true;tex.unpackAlignment=1;
  tex.magFilter=T.LinearFilter;tex.minFilter=T.LinearMipmapLinearFilter;tex.needsUpdate=true;
  function cache(obj,ox,oy,oz,limit=144){
    const g=obj.children[0].geometry, p=g.attributes.position.array, ix=g.index.array, coord=new Float32Array(p.length);
    for(let j=0;j<p.length;j+=3){
      coord[j]=(.5*(p[j]+ox)+72)/W;
      coord[j+1]=(.5*(p[j+1]+oy)+118)/H;
      coord[j+2]=(.5*(p[j+2]+oz)+210)/D;
    }
    g.setAttribute('volumeUv',new T.BufferAttribute(coord,3));
    for(let i=0;i<ix.length;i+=3){
      const a=ix[i]*3,b=ix[i+1]*3,c=ix[i+2]*3;
      if(p[a+2]+oz>limit||p[b+2]+oz>limit||p[c+2]+oz>limit)continue;
      const x=coord[a]*W,y=coord[a+1]*H,z=coord[a+2]*D;
      const ux=(p[b]-p[a])*.5,uy=(p[b+1]-p[a+1])*.5,uz=(p[b+2]-p[a+2])*.5;
      const vx=(p[c]-p[a])*.5,vy=(p[c+1]-p[a+1])*.5,vz=(p[c+2]-p[a+2])*.5;
      const nu=1+Math.floor(1.35*sqrt(ux*ux+uy*uy+uz*uz)),nv=1+Math.floor(1.35*sqrt(vx*vx+vy*vy+vz*vz));
      for(let u=0;u<=nu;u++){
        const t=u/nu, bx=x+t*ux,by=y+t*uy,bz=z+t*uz;
        for(let v=0;v<=nv*(1-t);v++){
          const k=v/nv,X=(bx+k*vx)|0,Y=(by+k*vy)|0,Z=(bz+k*vz)|0;
          if(X>0&&X<W-1&&Y>0&&Y<H-1&&Z>0&&Z<D-1)field[X+Y*W+Z*WH]=255;
        }
      }
    }
  }
  return {tex,cache};
}
function finish(tex,volume) {
  const mat=new T.MeshStandardMaterial({vertexColors:true,roughness:1,metalness:1});
  mat.userData.heldMag={value:0};
  mat.userData.release={value:0};
  mat.userData.elbow={value:0};
  const wrist=mat.userData.wrist={value:new T.Matrix4()};
  mat.userData.seconds={value:0};
  mat.userData.clampHand={value:1};mat.userData.openPalm={value:0};mat.userData.spent={value:0};
  mat.onBeforeCompile=sh=>{
    sh.uniforms.uGrasp=mat.userData.clampHand;
    sh.uniforms.uHeldMag=mat.userData.heldMag;
    sh.uniforms.uSeconds=mat.userData.seconds;
    sh.uniforms.uFinish={value:tex};sh.uniforms.uContact={value:volume};
    const varying='varying vec3 vGunPosition, vGunNormal, vFinish, vOcclusion;\n';
    sh.uniforms.uRelease=mat.userData.release;
    sh.uniforms.uElbow=mat.userData.elbow;
    sh.uniforms.uWrist=wrist;
    sh.uniforms.uOpen=mat.userData.openPalm;
    sh.uniforms.uSpent=mat.userData.spent;
    // Per-vertex travel is weighted from the base of each gloved finger.
    // Open the hand as it leaves either grip, and articulate normals with it.
    sh.vertexShader=varying+'attribute vec3 finish,volumeUv;attribute float bend;uniform float uOpen,uSpent,uRelease,uElbow;uniform mat4 uWrist;\n'+sh.vertexShader
      .replace('#include <beginnormal_vertex>',[
        '#include <beginnormal_vertex>',
        'float bendAngle=bend<2.?bend*uOpen:0.;',
        // Roll the distal, middle and proximal phalanges out of the grip
        // separately. The index leads, the last two fingers trail the palm.
        'float finger=clamp((position.z+41.)/66.,0.,1.);',
        'float fan=bend<0.?smoothstep(.04+.13*finger,.87+.13*finger,uRelease):0.;',
        'float distal=fan*smoothstep(12.,31.,position.x);',
        'float middle=fan*smoothstep(-11.,23.,position.x);',
        'float proximal=fan*smoothstep(-43.,-6.,position.x);',
        'float a=distal*(-1.06+.12*finger),b=middle*(-.41+.025*finger);',
        'float h=mix(bendAngle,-.19+.065*finger,proximal);',
        'mat2 tipJoint=mat2(cos(a),sin(a),-sin(a),cos(a));',
        'mat2 midJoint=mat2(cos(b),sin(b),-sin(b),cos(b));',
        'mat2 hinge=mat2(cos(h),sin(h),-sin(h),cos(h));',
        'objectNormal.xy=hinge*midJoint*tipJoint*objectNormal.xy;',
        // Flex at the cuff. Palm and fingers stay fixed on their contact surfaces.
        'float armWeight=step(130.,volumeUv.z*800.-420.-position.z)*smoothstep(39.,89.,position.z);',
        'objectNormal=mix(objectNormal,mat3(uWrist)*objectNormal,armWeight);'
      ].join('\n'))
      .replace('#include <begin_vertex>',[
        '#include <begin_vertex>',
        'vec2 pivot=mix(vec2(-43.,-8.),vec2(-40.,-22.),proximal);',
        'if(fan>0.){',
        'vec2 dip=vec2(20.,-29.);',
        'vec2 pip=vec2(-2.,-32.);',
        'transformed.xy=tipJoint*(transformed.xy-dip)+dip;',
        'transformed.xy=midJoint*(transformed.xy-pip)+pip;',
        'transformed.z+=proximal*(finger-.44)*49.*smoothstep(-32.,46.,transformed.x);',
        '}',
        'transformed.xy=hinge*(transformed.xy-pivot)+pivot;',
        'if(bend>0.&&bend<1.){',
        '  float thumb=uRelease*smoothstep(0.,.34,bend);',
        '  transformed+=thumb*vec3(-8.,6.,-14.);',
        '}',
        // Bow the elbow toward the shoulder during the forward throw.
        // Begin past the watch so the glove and cuff stay rigid.
        'float sleeve=step(130.,volumeUv.z*800.-420.-position.z)*smoothstep(179.,488.,position.z)*uElbow;',
        'transformed.yz+=sleeve*vec2(204.,386.);',
        'transformed=mix(transformed,(uWrist*vec4(transformed,1.)).xyz,armWeight);',
        'if(bend>2.)transformed.y-=uSpent*17.;',
        'vGunPosition=position;vGunNormal=normal;vFinish=finish;vOcclusion=volumeUv;'
      ].join('\n'));
    sh.fragmentShader=varying+'uniform sampler2D uFinish;uniform sampler3D uContact;uniform float uGrasp,uHeldMag,uSeconds;\n'+sh.fragmentShader
    .replace('#include <color_fragment>',[
      '#include <color_fragment>',
      'vec3 dirs=normalize(vGunNormal)/vec3(120.,160.,400.);',
      'float closeOcclusion=textureLod(uContact,vOcclusion+dirs*1.62,1.42).r;',
      'float softOcclusion=textureLod(uContact,vOcclusion+dirs*3.62,2.56).r;',
      'float broadOcclusion=textureLod(uContact,vOcclusion+dirs*7.8,3.65).r;',
      'float contact=clamp((closeOcclusion-.066)*.93+(softOcclusion-.05)*1.38+(broadOcclusion-.036)*1.33,0.,.82);',
      'vec3 p=vGunPosition;',
      'float assemblyId=vOcclusion.z*800.-420.-p.z;',
      'float isHand=step(130.,assemblyId);',
      'float isMagazine=step(23.,-assemblyId);',
      'float palm=length((p-vec3(-40.,-81.,-252.))/vec3(38.,50.,73.));',
      'float thumb=length((p-vec3(-33.,-61.,-277.))/vec3(27.,24.,47.));',
      'float squeeze=1.-smoothstep(.48,1.50,min(palm,thumb));',
      'float joint=1.-smoothstep(24.,43.,length(p.xy-vec2(0.,9.)));',
      'contact+=.78*uGrasp*mix(squeeze,joint,isHand)*(1.-contact);',
      'float palmShade=1.-smoothstep(.18,1.,length((p-vec3(-20.,-72.,2.))/vec3(23.,54.,54.)));',
      'contact+=uHeldMag*(.62*isMagazine*palmShade+.57*isHand*joint)*(1.-contact);',
      'vec3 weights=pow(abs(normalize(vGunNormal)),vec3(4.0));',
      'weights/=max(dot(weights,vec3(1.0)),0.001);',
      'float weave=step(0.9,vFinish.y);',
      'vec3 pGun=vGunPosition*mix(0.0094,0.0060,weave);',
      'vec4 surface=texture2D(uFinish,pGun.yz)*weights.x+texture2D(uFinish,pGun.xz)*weights.y+texture2D(uFinish,pGun.xy)*weights.z;',
      'float grain=surface.r-0.5;',
      'float peen=texture2D(uFinish,vec2(p.x+.57*p.y,p.z)*vec2(.006,.019)).b-.5;',
      'float freckle=texture2D(uFinish,vec2(p.x+p.y*.45,p.z+p.y)*.0047).r-.5;',
      'float synthetic=step(.61,vFinish.y);',
      'float dirt=surface.b-0.5;',
      'float cloth=(surface.a-0.5)*weave;',
      'float edge=vFinish.z*(0.023+0.185*smoothstep(0.50,0.76,surface.b+grain*0.32));',
      'vec2 q=abs(p.xy-vec2(0.,-2.))-vec2(22.,17.5);',
      'float distanceToShell=length(max(q,vec2(0.)))+min(max(q.x,q.y),0.)-12.;',
      'float band=abs(abs(p.z+17.)-22.5);',
      'float scuff=1.-smoothstep(.52,1.55,abs(distanceToShell)+band*.86);',
      'float pitting=surface.b+grain*.32+surface.g*.76;',
      'float chip=scuff*(.037+.42*smoothstep(.50,.79,pitting));',
      'edge+=chip*(1.-isHand);',
      'float scrape=surface.g*(0.038+vFinish.x*0.13)*(1.-synthetic*.72)*smoothstep(.12,.33,vFinish.y);',
      'float dye=surface.b+.22*(texture2D(uFinish,pGun.xz*.62).b-.5);',
      'float oxide=smoothstep(.021,.31,peen+.42*dirt+.18*grain)*(1.-synthetic);',
      'float textile=step(.68,vFinish.y)*isHand;',
      'float leatherGrain=smoothstep(-.24,.29,freckle+.18*grain)-.5;',
      'float pressed=smoothstep(.25,.34,grain+peen*.22)*textile;',
      'float camo=smoothstep(.459,.478,dye)+smoothstep(.578,.595,dye)*.57-.56;',
      'diffuseColor.rgb*=1.+weave*camo*.29+textile*(leatherGrain*.25-pressed*.14);',
      'diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.031,.029,.026),oxide*.19);',
      'diffuseColor.rgb*=1.0+grain*0.36+dirt*0.61+cloth*0.74;',
      'diffuseColor.rgb+=vec3(0.90,0.94,0.98)*(scrape+edge)*(1.0-weave);',
      'diffuseColor.rgb+=vec3(0.09,0.071,0.047)*smoothstep(0.66,0.90,surface.b+grain*0.24)*smoothstep(.12,.33,vFinish.y);'
    ].join('\n'))
    .replace('#include <normal_fragment_maps>',[
      '#include <normal_fragment_maps>',
      'float bumpHeight=.000012*(grain*.61+peen+.44*dirt+surface.g)+.00004*(leatherGrain*textile+cloth*1.17);',
      'vec3 tangentX=dFdx(-vViewPosition),tangentY=dFdy(-vViewPosition);',
      'vec3 t1=cross(tangentY,normal),t2=cross(normal,tangentX);',
      'float determinantN=dot(tangentX,t1);',
      'vec3 derivativeN=sign(determinantN)*(dFdx(bumpHeight)*t1+dFdy(bumpHeight)*t2)/max(abs(determinantN),.0000000002);',
      'normal=normalize(normal-clamp(derivativeN,vec3(-.105),vec3(.105)));'
    ].join('\n'))
    .replace('#include <opaque_fragment>',[
      'outgoingLight*=1.-contact;',
      'vec3 dial=p-vec3(-119.,-15.,146.);',
      'vec2 clockXY=vec2(dial.x,dot(dial.yz,vec2(.54,-.842)));',
      'float crystal=step(vFinish.y,.19)*isHand;',
      'vec2 sweep=vec2(sin(uSeconds),cos(uSeconds));',
      'float dotLed=1.-smoothstep(.48,1.48,length(clockXY-13.46*sweep));',
      'float reflection=pow(1.-abs(dot(normal,normalize(vViewPosition))),3.);',
      'outgoingLight+=crystal*(vec3(.09,.18,.22)*(.055+reflection)+vec3(1.21,.36,.013)*dotLed);',
      '#include <opaque_fragment>'
    ].join('\n'))
    .replace('#include <roughnessmap_fragment>','#include <roughnessmap_fragment>\n roughnessFactor=clamp(vFinish.y+.033+grain*.12+dirt*.26+.19*oxide+.063*peen-edge*.69,0.21,1.0);')
    .replace('#include <metalnessmap_fragment>','#include <metalnessmap_fragment>\n metalnessFactor=clamp(vFinish.x+.84*edge-.16*oxide,0.0,1.0);');
  };
  return mat;
}
const finishColor=(hex,metal,rough,wear=0)=>[new T.Color(hex),metal,rough,wear];
const gun=finishColor(0x41474a,.55,.506,.62), carbon=finishColor(0x24272a,.29,.56,.27),
  oxideBlue=finishColor(0x282e32,.39,.592,.33),crystal=finishColor(0x0e191d,.21,.17),
  dark=finishColor(0x151518,.06,.7), gap=finishColor(0x090a0b,.01,.84),
  steel=finishColor(0x76797b,.83,.32,.79), machined=finishColor(0x555a5b,.68,.39,.65),
  bronze=finishColor(0x4e5150,.42,.54,.52), coyote=finishColor(0x625748,.21,.64,.49),
  alloy=finishColor(0x424948,.49,.55,.58), yellow=finishColor(0xf3ad44,.36,.52),
  red=finishColor(0xde4925,.19,.38), rubber=finishColor(0x272b2b,.01,.68),
  brass=finishColor(0xcb9752,.74,.33), ink=finishColor(0xd1c9b9,.12,.62),
  leather=finishColor(0x32302b,.02,.72), cloth=finishColor(0x383a35,.01,.95),
  canvasTan=finishColor(0x5b513f,.01,.95), webbing=finishColor(0x34342f,0,.94),
  seam=finishColor(0x88816e,.01,.91), pad=finishColor(0x2f302d,.04,.77);

// Batch details into flat arrays so the entire receiver is one draw.
function assembly(parent,mat){
  const pos=[],normal=[],color=[],finish=[],indices=[],bend=[];
  let digit=0;
  const root=new T.Group();parent.add(root);
  function add(geometry,m,x,y,z,rx=0,ry=0,rz=0) {
    if(rx||ry||rz)geometry.applyMatrix4(new T.Matrix4().makeRotationFromEuler(new T.Euler(rx,ry,rz)));
    const p=geometry.attributes.position.array,n=geometry.attributes.normal.array,base=pos.length/3;
    const [c,metal,rough,wear]=m;
    const isBevel=geometry.type==='RoundedBoxGeometry';
    const isRing=!!geometry.userData.ring;
    for(let i=0;i<p.length;i+=3){
      const nx=n[i],ny=n[i+1],nz=n[i+2];
      pos.push(p[i]+x,p[i+1]+y,p[i+2]+z);
      normal.push(nx,ny,nz);
      const x0=p[i]+x,z0=p[i+2]+z;
      if(digit===5)bend.push(3); // top cartridge in the old magazine
      else if(digit<0)bend.push(.34*(1-smooth(-20,48,z0)));
      else if(digit>0)bend.push(-(.83-digit*.068)*smooth(-44,16,x0));
      else bend.push(0);
      const a=isBevel?clamp((1-max(abs(nx),abs(ny),abs(nz)))*4):isRing?abs(nz)*(1-abs(nz))*4:0;
      color.push(c.r,c.g,c.b);finish.push(metal,rough,wear*a);
    }
    const ix=geometry.index?.array;
    if(ix)for(let i=0;i<ix.length;i++)indices.push(base+ix[i]);
    else for(let i=0;i<p.length/3;i++)indices.push(base+i);
    geometry.dispose();
  }
  function box(m,x,y,z,w,h,d,b=0,rx=0,ry=0,rz=0) {
    add(b?new RoundedBoxGeometry(w,h,d,b>2?2:1,b):new T.BoxGeometry(w,h,d),m,x,y,z,rx,ry,rz);
  }
  function cyl(m,x,y,z,r,h,axis='z',n=20,r2=r){
    add(new T.CylinderGeometry(r,r2,h,n),m,x,y,z,axis==='z'?Q:0,0,axis==='x'?-Q:0);
  }
  function oval(m,x,y,z,w,h,d,rx=0,ry=0,rz=0) {
    add(new T.SphereGeometry(1,18,12).scale(w*.5,h*.5,d*.5),m,x,y,z,rx,ry,rz);
  }
  function tube(m,r,points,count=16,sides=8,closed=false){
    const curve=new T.CatmullRomCurve3(points.map(p=>V(...p)),closed);
    add(new T.TubeGeometry(curve,count,r,sides,closed),m,0,0,0);
  }
  function screw(x,y,z,r,axis='z',side=1) {
    const cap=(m,rad,h,off,n=16)=>cyl(m,x+(axis==='x'?off*side:0),y+(axis==='y'?off*side:0),z+(axis==='z'?off*side:0),rad,h,axis,n);
    cap(gap,r*1.27,.56,0); cap(machined,r,1.1,.42);cap(carbon,.8*r,.28,1);cap(gap,.49*r,.24,1.15,6);
  }
  function end(){
    const mesh=new T.BufferGeometry();
    for(const [name,a] of Object.entries({position:pos,normal,color,finish}))mesh.setAttribute(name,new T.Float32BufferAttribute(a,3));
    mesh.setAttribute('bend',new T.Float32BufferAttribute(bend,1));
    mesh.setIndex(indices);root.add(new T.Mesh(mesh,mat));
    pos.length=normal.length=color.length=finish.length=indices.length=bend.length=0;
    return root;
  }
  return {root,add,box,cyl,oval,tube,screw,end,articulate(n){digit=n}};
}
function rect(x,y,w,h,r){
  const s=new T.Path(),a=x-w*.5,b=x+w*.5,c=y-h*.5,d=y+h*.5;
  s.moveTo(a+r,c);s.lineTo(b-r,c);s.absarc(b-r,c+r,r,-Q,0);
  s.lineTo(b,d-r);s.absarc(b-r,d-r,r,0,Q);s.lineTo(a+r,d);
  s.absarc(a+r,d-r,r,Q,PI);s.lineTo(a,c+r);s.absarc(a+r,c+r,r,PI,3*Q);
  return s;
}
function hood(outer,inner,depth,bevel){
  const shape=new T.Shape(rect(...outer).getPoints(10));shape.holes.push(rect(...inner));
  const geo=new T.ExtrudeGeometry(shape,{depth,bevelSegments:2,bevelSize:bevel,bevelThickness:bevel,curveSegments:9});
  geo.userData.ring=true;return geo;
}
function makeLabels(mat) {
  const c=canvas(1024,1024), arr=new Map();
  let top=0,display=null;
  function label(parent,x,y,z,w,h,text,rx=0,ry=0,rz=0,fill='#d3d3c9',font='bold 50px Consolas, monospace',custom){
    const H=64,W=min(1024,Math.round(H*w/h)),Y=top;top+=H;
    c.save();c.translate(0,Y);c.fillStyle=fill;c.font=font;c.textAlign='center';c.textBaseline='middle';
    if(custom)custom(c,W,H);
    else c.fillText(text,W/2,H/2,W-4);
    c.restore();
    if(text===currentMission.time)display={W,H,Y,fill,font};
    const g=new T.PlaneGeometry(w,h);
    const u=g.attributes.uv;for(let i=0;i<4;i++)u.setXY(i,u.getX(i)*W/1024,1-(Y+H*(1-u.getY(i)))/1024);
    g.applyMatrix4(new T.Matrix4().makeRotationFromEuler(new T.Euler(rx,ry,rz))).translate(x,y,z);
    if(!arr.has(parent))arr.set(parent,[]);
    arr.get(parent).push(g);
  }
  function bake(){
    const tex=new T.CanvasTexture(c.canvas);tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=4;
    mat.map=tex;
    for(const [parent,geos] of arr){
      const geo=new T.BufferGeometry(),ix=[];
      for(const name of ['position','normal','uv'])geo.setAttribute(name,new T.Float32BufferAttribute(geos.flatMap(g=>Array.from(g.attributes[name].array)),name==='uv'?2:3));
      geos.forEach((g,i)=>{for(const n of g.index.array)ix.push(n+4*i);g.dispose()});
      geo.setIndex(ix);parent.add(new T.Mesh(geo,mat));
    }
  }
  let previous=0;
  function tick(t) {
    const elapsed=Math.floor(t/60);
    if(elapsed===previous||!display)return;
    previous=elapsed;
    const {W,H,Y,fill,font}=display,n=(+currentMission.time.slice(0,2)*60+Number(currentMission.time.slice(-2))+elapsed)%1440;
    c.save();c.clearRect(0,Y,W,H);c.fillStyle=fill;c.font=font;
    c.textAlign='center';c.textBaseline='middle';
    c.fillText(String(Math.floor(n/60)).padStart(2,'0')+':'+String(n%60).padStart(2,'0'),W/2,Y+H/2,W-4);
    c.restore();mat.map.needsUpdate=true;
  }
  return {label,bake,tick};
}

function buildSight(a,label){
  const {root,box,cyl,screw,add}=a;
  // A stepped, radiused shroud with a separately sealed optical cell.
  add(hood([0,-2,68,59,12],[0,.5,62,49,10],44,.75),alloy,0,0,-39);
  add(hood([0,-2,61,52,10],[0,0,52,41,8],48,.8),carbon,0,0,-42);
  add(hood([0,0,52,41,8],[0,0,49,38,6],5,.25),dark,0,0,-10);
  add(hood([0,0,59,46,10],[0,0,55,43,8],1,.24),gun,0,0,6.6);
  add(hood([0,0,55,43,8],[0,0,52,40,7],1,.22),dark,0,0,6.8);
  box(gap,0,-33,-16,60,20,65,3);
  box(gun,0,-33,-14,60.8,19,66,3.5);
  box(carbon,0,-33,18,58,18,5,2);
  box(dark,0,-33.5,20.5,40,12,1.8,.8);
  box(gun,0,-45,-20,49,7,90,1.8);
  box(carbon,0,-49,-15,42,5,80,1.2);
  box(machined,0,-52,-15,25,6,79,1.5);
  box(gap,0,-37,-68,46,15,45,4);
  box(alloy,0,-38,-71,47,15,38,4);
  for(let i=0;i<5;i++)box(carbon,0,-30,-60-5*i,35,1.1,2,.48);
  for(const s of [-1,1]){
    box(coyote,s*30.9,-20,-16,8,35,51,2);
    box(carbon,s*34.9,-17,-14,1.5,21,41,.5);
    for(const z of [-28,0])screw(s*35.6,-17,z,3.6,'x',s);
    box(gun,s*30,-31,-21,9,17,45,2);
    screw(s*24,-33,20.56,3.3);
    box(gun,s*12,-33.5,21.6,11,9.3,2.5,1.2);
    box(rubber,s*12,-33.5,22.7,9,7.1,1.4,.68);
    box(ink,s*12,-33.5,23.48,4.7,.73,.18);
    if(s>0)box(ink,s*12,-33.5,23.48,.73,4.7,.18);
    box(carbon,s*17,-51,-16,7,12,72,1.4);
    for(const z of [-42,7])screw(s*20.5,-51,z,3,'x',s);
  }
  box(gap,0,-33.5,21.3,11,9,3,1);
  box(rubber,0,-33.5,22,9.5,7,2.7,1.25);
  label(root,0,-33.3,23.57,7.6,5.6,'NV');
  label(root,0,-44.9,25.25,25,4.6,'A R C - 2',0,0,0,'#ded7c5');
  // Witness lines, serial plate and recessed fasteners on the protective hood.
  for(const s of [-1,1]){
    box(ink,s*9,25.94,5.92,4.6,.64,.2);
    box(ink,s*9,27.1,5.92,.66,2.35,.2);
    box(ink,s*9,28.36,2.6,.66,.18,5.1);
    screw(s*18.5,28.3,-4.6,1.84,'y');
    screw(s*18.5,28.3,-32.6,1.84,'y');
    box(carbon,s*27.6,-3.2,6.91,2.4,1.1,.36);
    box(ink,s*27.6,-3.2,7.06,1.8,.58,.18);
  }
  box(gap,0,28.39,-18,29,.59,13,.27);
  box(gun,0,28.74,-18,28,.34,12,.14);
  label(root,0,29.04,-20.6,23,3.4,'R F  •  2 4 9 0',-Q);
  label(root,0,29.04,-15,23,4.7,'',-Q,0,0,'#e5e2dc',undefined,(c,w,h)=>{
    let x=5;const r=rng(442);while(x<w-9){const t=1+r()*6;c.fillRect(x,4,t,h-8);x+=t+1+r()*5}
  });
  label(root,-35.84,-15.3,-14,19,6.2,'ARC / 02',0,-Q);
  for(let i=0;i<5;i++)box(i===2?yellow:ink,-33+(i-2)*2.25,-23.5,15.57,1,i===2?2.6:1.65,.25);
  box(yellow,0,26.1,5.99,2.3,.72,.27);
  // Battery, retaining collar and calibrated click wheel.
  cyl(oxideBlue,-33,-30,-20,11,49);
  for(let i=0;i<3;i++)cyl(carbon,-33,-30,-10-i*1.68,11.14,.74);
  cyl(gap,-33,-30,5,10,3);
  cyl(gun,-33,-30,10,10.8,8);
  cyl(carbon,-33,-30,14.3,9,.9);
  cyl(alloy,-33,-30,14.9,7.4,.75);
  box(dark,-33,-30,15.37,11,2.1,.3,.13,0,0,-.4);
  for(let i=0;i<32;i++){
    const t=TAU*i/32;
    box(machined,-33+10.6*cos(t),-30+10.6*sin(t),10,.85,1.2,6,.3,0,0,t);
  }
  box(yellow,-33,-20.4,14.6,2.4,2.6,.7);
  cyl(carbon,34,-20,-16,10.8,7,'x');cyl(gun,39,-20,-16,9,4,'x');
  for(let i=0;i<22;i++){
    const t=TAU*i/22;
    box(carbon,39,-20+9*cos(t),-16+9*sin(t),4,.9,1.5,.32,t);
  }
  screw(41,-20,-16,6,'x');
  // Thumb-safe lever, locking catch and fine knurling.
  box(gun,-24,-47,-7,6,11,60,2);
  box(carbon,-29,-48,8,8,10,24,2);
  cyl(alloy,-28,-48,16,6,13,'y',8);
  screw(-28,-41.4,16,3,'y');
  for(let i=0;i<5;i++)box(machined,-32.8,-48,1+i*3,1,7,1);
}
function lensOf(root){
  const tex=new T.ShaderMaterial({
    uniforms:{ads:{value:0}},transparent:true,depthWrite:false,
    vertexShader:'varying vec2 p; varying vec3 eyePos;void main(){ p=position.xy;vec4 eye=modelViewMatrix*vec4(position,1.0);eyePos=eye.xyz;gl_Position=projectionMatrix*eye;}',
    fragmentShader:[
      'varying vec2 p;varying vec3 eyePos;uniform float ads;',
      'void main(){',
      'vec3 ray=normalize(eyePos);vec2 q = abs(p)-vec2(18.6,13.0);float rim=length(max(q,0.0))+min(max(q.x,q.y),0.0)-6.0;',
      'if(rim>0.0)discard;',
      'float side=smoothstep(-7.,0.,rim);',
      'float film=smoothstep(-12.,20.,p.y+ray.x*16.);',
      'vec3 glow=mix(vec3(.007,.014,.021),vec3(.013,.065,.085),film);',
      'float sheen=0.085*exp(-pow(abs((p.y+.37*p.x+ray.y*14.-7.)/6.),2.));',
      'float fringe=pow(clamp(abs(p.x)/24.,0.,1.),3.5);',
      'glow+=vec3(.045,.018,.059)*fringe*(.75-.58*ads)+vec3(.0,.05,.10)*side*.34;',
      'float glint=exp(-abs(p.x+p.y*1.57+ray.x*47.-23.)*.28);',
      'glow+=vec3(.24,.10,.06)*glint*(1.-ads);',
      'vec2 d=206.*eyePos.xy/max(.001,-eyePos.z);',
      'float r=length(d);float tick=min(abs(d.x),abs(d.y));',
      'float aa=clamp(fwidth(r)*.48,.08,.35);float dotMask=1.-smoothstep(.47-aa,.47+aa,r);',
      'float ring=(1.-smoothstep(.065,.31,abs(r-4.6)))*smoothstep(.6,1.05,tick);',
      'float bar=(1.-smoothstep(.08,.22,tick))*smoothstep(3.5,4.,r)*(1.-smoothstep(5.4,5.8,r));',
      'float mask=clamp(dotMask*1.2+ring*.7+bar*.82,0.,1.)*smoothstep(.77,.924,ads);',
      'float hot=(.55*exp(-r*1.4)+.23*exp(-abs(r-4.6)*2.5))*smoothstep(.79,.94,ads);',
      'gl_FragColor=vec4(mix(glow+sheen*.17,vec3(3.1,.004,.001),clamp(mask+hot,0.,1.)),clamp(.16+.28*side+.12*film+sheen+mask+hot,0.,1.));',
      '#include <tonemapping_fragment>',
      '#include <colorspace_fragment>',
      '}'
    ].join('\n')
  });
  const lens=new T.Mesh(new T.PlaneGeometry(49,38),tex);lens.position.z=-7;
  lens.renderOrder=8;root.add(lens);
  return tex.uniforms.ads;
}

function buildRifle(a,label){
  const {root,box,cyl,oval,tube,screw}=a;
  // Upper, lower, buffer, grip, magazine well and guard.
  box(gun,0,-79,8,47,41,229,6);
  cyl(carbon,0,-82,17,22,220,'z',8);
  box(carbon,0,-102,14,45,18,201,3);
  box(coyote,0,-111,19,45,18,204,3);
  box(alloy,0,-119,-42,48,37,84,3,.08);
  box(gun,0,-136,-42,50,8,86,2,.08);
  box(rubber,0,-161,82,36,106,48,6,-.23);
  for(let i=0;i<9;i++)box(dark,0,-140-i*8,101+i*2,32,3,4,1);
  for(const s of [-1,1]){
    tube(carbon,3.1,[[8*s,-118,49],[8*s,-140,56],[8*s,-144,27],[8*s,-142,4],[8*s,-120,-10]]);
    box(machined,s*22,-84,7,3.8,27,157,1.7);
    box(carbon,s*23.5,-81,-18,2.6,19,95,1.25);
    box(gap,s*24.3,-81,-21,2.6,15,83,.85);
    box(steel,s*25.7,-83,-29,.6,11,58,.25);
    box(gap,s*26.2,-83,-43,.8,8,22,.32);
    box(gun,s*25.4,-101,-29,3.5,16,80,1.4);
    box(alloy,s*24,-125,-47,2.4,14,67,.7,.08);
    cyl(gun,s*24,-113,45,7,5,'x');
    box(carbon,s*28,-114,52,5,6,25,1.6,-.26);
    box(red,s*30.5,-112.5,44,1.2,1.5,7,.56,-.26);
    for(const [y,z,r] of [[-101,84,4],[-109,-75,4],[-82,82,3],[-109,-4,2.8]])screw(s*23.6,y,z,r,'x',s);
    for(let i=0;i<4;i++)box(carbon,s*24,-68,65+i*8,3,10,4,1,.42);
  }
  tube(steel,2.7,[[0,-116,32],[0,-128,30],[0,-137,25]],7);
  label(root,-24.9,-123,-44,51,9,'K17  /  5.56',0,-Q,.08);
  label(root,-27.3,-101,-24,50,6,'MADE IN SECTOR 04',0,-Q);
  cyl(gun,0,-87,176,18,122);
  for(let i=0;i<5;i++)cyl(carbon,0,-87,132+i*3,20,1.8);
  box(carbon,0,-96,213,50,63,93,8);
  box(rubber,0,-77,216,53,26,87,9);
  // Top rail and countersunk mounting screws.
  box(gun,0,-61,-137,24,10,489,2);
  box(carbon,0,-55,-137,15,5.5,489,1);
  for(let i=0;i<48;i++){
    const z=103-i*10.1;
    box((i%5===0)?machined:gun,0,-54,z,23,5,6,.92);
    if(i%7===0)screw(0,-51.45,z,1.95,'y');
  }
  // Flip-down rear sight.
  box(carbon,0,-49,78,33,9,44,2);
  box(gun,0,-44,73,22,7,29,1.8);
  cyl(carbon,0,-44,94,6.8,43,'x',24);
  for(const s of [-1,1]){
    box(gun,s*13.5,-43.5,79,5.8,9,34,1.65);
    cyl(gun,s*20,-44,94,7.7,6,'x',16);
    screw(s*23.3,-44,94,5,'x',s);
  }
  box(dark,0,-39.7,72,13,2.7,23,1);
  box(machined,0,-38.7,72,11,1.8,20,.75);
  for(let i=0;i<7;i++)box(dark,0,-37.66,64+i*2.5,9,.44,1);
  label(root,0,-51,100.9,17,4,'+   R   ◀');
  // Ventilated handguard and barrel.
  cyl(dark,0,-81,-108,25,27,'z',16);
  cyl(coyote,0,-81,-241,27,269,'z',8);
  box(coyote,0,-81,-247,50.5,41,258,6);
  for(const s of [-1,1]){
    for(let i=0;i<7;i++){
      const z=-141-i*35;
      box(alloy,s*25,-83,z,2.5,14,30,1.21);
      box(gap,s*26.1,-83,z,2,10,26,.93);
      box(carbon,s*19.6,-62,z,10,2.4,23,1,0,0,-s*.77);
    }
    for(const z of [-126,-163,-365])screw(s*25.4,-94,z,3,'x',s);
  }
  cyl(gun,0,-81,-383,22,23,'z',12);
  cyl(carbon,0,-81,-420,12,71);
  cyl(steel,0,-81,-451,15,10);
  cyl(gun,0,-81,-489,18,75,'z',24);
  for(let i=0;i<4;i++)cyl(carbon,0,-81,-461-i*4,19,2.1);
  for(let i=0;i<3;i++){
    cyl(gap,0,-81,-488-i*13,18.3,7,'z',24);
    for(const s of [-1,1])box(gun,0,-81+s*16,-490-i*13,13,5,13,.7);
  }
  // Pressure switch, cable and offset torch.
  box(carbon,0,-50,-284,25,11,66,2);
  box(dark,0,-44,-283,20,5,54,2);
  for(let i=0;i<11;i++)box(rubber,0,-41.5,-261-i*4.45,16,1.8,2.2,.57);
  tube(dark,2.2,[[0,-47,-310],[-3,-44,-335],[-9,-45,-350],[-28,-56,-335],[-37,-69,-309],[-40,-72,-289],[-39,-58,-276],[-37,-59,-301]],28,8);
  box(gun,-26,-70,-341,17,28,48,2);
  cyl(oxideBlue,-39,-62,-341,13.5,82);
  for(let i=0;i<7;i++)cyl(i%3===1?rubber:carbon,-39,-62,-313-i*2.9,13.76,1.1);
  cyl(carbon,-39,-62,-304,14,12);
  cyl(alloy,-39,-62,-300,10,6);
  cyl(dark,-39,-62,-296,7,4);
  cyl(gun,-39,-62,-392,17,39);
  for(let i=0;i<6;i++)cyl(carbon,-39,-62,-375-i*4,18,2.2);
  cyl(steel,-39,-62,-405,17.5,1.5);
  box(alloy,0,-48,-351,34,10,47,2);
  box(coyote,0,-40,-349,27,12,40,2);
  box(carbon,0,-34,-349,22,3,26,1.4);
  for(const s of [-1,1])screw(s*8,-40,-328,3);
}
function buildHandle(a,label){
  const {root,box,screw}=a;
  box(carbon,0,-67,97,15,10,58,1.5);
  box(gun,0,-63,123,53,13,17,2);
  box(carbon,0,-63,130,33,11,6,2);
  label(root,0,-63,133.1,20,6.9,'K17',0,0,0,'#e5dac5','900 60px Arial');
  for(const s of [-1,1]){
    box(carbon,27*s,-64,118,27,13,16,2.2,0,s*.42);
    for(let i=0;i<6;i++)box(gun,s*(19+i*3.56),-63,130-i*1.58,1.65,10,3.5,.73,0,s*.42);
    screw(20*s,-56.9,120,3,'y');
  }
}
function buildMagazine(a){
  const {box}=a;
  box(carbon,0,-34,0,36,85,66,3,.085);
  box(carbon,0,-101,-12,36,71,66,3,.24);
  for(const s of [-1,1])for(let i=-1;i<2;i++){
    box(gun,17.6*s,-40,i*20,3,60,7,1.2,.085);
    box(gun,17.6*s,-103,-13+i*20,3,57,7,1.2,.24);
  }
  box(dark,0,-131,-19,40,12,70,2,.24);
  box(coyote,0,-96,-11,40,23,70,1.4,.24);
  box(yellow,0,-91,-10,40.4,5,70.4,.5,.24);
  box(gap,0,7.4,0,29,3,59,1.25);
  a.articulate(5);
  a.cyl(brass,5.5,8,4,5.9,45,'z',16,5.3);
  a.cyl(bronze,5.5,8,-22,5.3,10,'z',16,1.1);
  a.articulate(0);
}

// Sculpted cross-sections. Folds taper into the cuff while each finger curves independently.
function sleeve(stations,amount=0){
  const n=32,p=[],ix=[];
  for(let j=0;j<stations.length;j++){
    const [x,y,z,w,h,spin=0]=stations[j];
    for(let i=0;i<n;i++){
      const a=TAU*i/n,r=1+amount*(.055*cos(a*5+j*.9)+.024*sin(11*a-j*.6)+.045*sin(3*a+j*1.13));
      const dx=r*w*cos(a),dy=r*h*sin(a);
      p.push(x+dx*cos(spin)-dy*sin(spin),y+dx*sin(spin)+dy*cos(spin),z+amount*3.1*sin(a*3+j*.31));
      if(j>0){
        const k=j*n+i,l=j*n+(i+1)%n;
        ix.push(k-n,l-n,k,k,l-n,l);
      }
    }
  }
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(p,3));
  g.setIndex(ix);g.computeVertexNormals();return g;
}
function buildHand(a,label){
  const {root,box,cyl,oval,tube,add}=a;
  // Palm and index saddle. Each digit takes a separate path around the handguard.
  const handBase=sleeve([
    [-39,-7,-46,4,4],[-39,-5,-39,13,15,-.12],[-44,-4,-30,16,20,-.25],
    [-47,-8,-19,19,23,-.26],[-49,-9,-6,21,28,-.34],[-47,-9,13,23,31,-.55],
    [-41,-13,31,26,35,-.65],[-39,-17,41,32,34,-.72],[-42,-21,54,34,31,-.62],
    [-53,-27,64,34,31,-.48],[-62,-34,73,31.5,26,-.46],[-71,-42,87,32,26,-.37],
    [-77,-44,98,36,29,-.31]
  ],.27);
  function stitch(path,r=.385){
    const ray=new T.CatmullRomCurve3(path.map(v=>V(...v)));
    const n=Math.floor(ray.getLength()/3.35);
    for(let i=0;i<n;i++){
      const dots=[.04,.37,.705].map((u,k)=>{
        const p=ray.getPointAt((i+u)/n);
        if(k===1)p.y+=.18;
        return p.toArray();
      });
      tube(seam,r,dots,2,5);
    }
  }
  function seamOn(shape,samples,h){
    return samples.map(([row,column])=>{
      const k=32*row+column;
      const p=V().fromBufferAttribute(shape.attributes.position,k);
      return p.addScaledVector(V().fromBufferAttribute(shape.attributes.normal,k),h).toArray();
    });
  }
  const knuckleLine=[[3,13],[4,14],[5,14],[6,13],[7,12],[8,11],[9,10],[10,9]];
  tube(webbing,1,seamOn(handBase,knuckleLine,.33),16,6);
  stitch(seamOn(handBase,knuckleLine,.94));
  add(handBase,leather,0,0,0);
  oval(webbing,-22,-26,9,61,38,92,.13);
  const fingers=[
    [[-50,5,-29],[-48,-10,-37],[-37,-22,-38],[-22,-29,-39],[6,-30,-39],[24,-23,-40],[31,-9,-43],[32,2,-45]],
    [[-57,4,-7],[-53,-14,-15],[-41,-26,-16],[-21,-33,-17],[9,-32,-17],[26,-24,-18],[33,-8,-20],[33,4,-21]],
    [[-56,-4,12],[-49,-20,6],[-37,-31,6],[-17,-35,5],[10,-34,5],[29,-22,4],[32,-10,1]],
    [[-49,-11,32],[-43,-26,26],[-28,-34,26],[-6,-36,25],[19,-32,25],[29,-20,21]]
  ];
  fingers.forEach((path,i)=>{
    a.articulate(i+1);
    tube(i===0?pad:leather,11.2-i*.47,path,21,10);
    const [x,y,z]=path[0],tip=path[path.length-1];
    oval(rubber,...tip,21-i,22-i,19-i);
    oval(webbing,x-3,y-4,z,26-i,28-i,21,.28,0,-.22);
    oval(rubber,x-5,y-3,z+1,24-i,24-i,19,.28,0,-.22);
    tube(dark,.73,path.slice(1,5).map(([X,Y,Z])=>[X-4,Y-1,Z+9.5-i*.5]),10,5);
  });
  a.articulate(0);
  tube(pad,7,[[-55,1,-30],[-62,1,-13],[-65,-3,0],[-61,-9,17],[-53,-19,34]],14,9);
  // Separate thenar mound, index joint and web of the thumb.
  oval(cloth,-43,-3,33,45,42,51,.74,-.42,-.2);
  oval(leather,-44,8,19,41,39,49,.85,-.24,-.46);
  tube(dark,4.5,[[-46,16,-19],[-50,15,-4],[-54,8,5],[-58,5,18],[-59,-4,28]],15,8);
  a.articulate(-1);
  const panel=sleeve([
    [-24,32,-44,2,2],[-25,33,-42,8,6,-.32],[-27,34,-39,11,9,-.39],
    [-30,35,-33,12.8,11.6,-.48],[-33,35,-25,13.4,11.1,-.39],
    [-36,33,-18,13.6,12,-.41],[-37,32,-15,13,11.1,-.44],
    [-38,31,-11,14,12,-.45],[-39,29,-6,15.8,14.1,-.54],
    [-40,27,0,16,14.9,-.55],[-41,25,7,15,14.1,-.54],[-41,22,12,15,15.3,-.56],
    [-41,18,17,16.6,16.1,-.47],[-38,12,24,18,18.7,-.44],
    [-37,7,32,19.8,21,-.37],[-35,0,41,22,23,-.31],
    [-39,-8,50,24,22,-.29],[-44,-15,58,24,21,-.25],
    [-47,-21,65,16,15],[-50,-27,70,8,8]
  ],.2);
  const pt=V(),nrm=V();
  function at(row,i,off=.42){
    const idx=row*32+i;
    pt.fromBufferAttribute(panel.attributes.position,idx);
    nrm.fromBufferAttribute(panel.attributes.normal,idx);
    return pt.addScaledVector(nrm,off).toArray();
  }
  // Molded leather with a welt sewn on its perimeter.
  function patch(material,rows,height){
    const p=[],ix=[],width=9;
    rows.forEach(([row,lo,hi],j)=>{
      for(let i=0;i<width;i++){
        const k=j*width+i,edge=(j===0||j===rows.length-1||i===0||i===width-1);
        const index=lerp(lo,hi,i/(width-1)),rise=edge?.12:height;
        p.push(...V(...at(row,Math.floor(index),rise)).lerp(V(...at(row,Math.ceil(index),rise)),index%1).toArray());
        if(j>0&&i>0)ix.push(k-width-1,k-width,k-1,k-1,k-width,k);
      }
    });
    const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.setIndex(ix);g.computeVertexNormals();add(g,material,0,0,0);
  }
  patch(leather,[[1,2,15],[2,1,16],[3,1,16],[4,1,16],[5,2,15],[6,3,14],[7,4,13]],.97);
  patch(dark,[[6,6,12],[7,4,14],[8,4,14],[9,5,14],[10,6,13],[11,7,12]],1.58);
  patch(pad,[[7,6,13],[8,5,13],[9,6,13],[10,6,12]],2.16);
  patch(webbing,[[12,5,10],[13,4,11],[14,4,12],[15,4,12],[16,4,11],[17,5,10],[18,6,9]],1.35);
  patch(leather,[[13,6,10],[14,5,11],[15,5,11],[16,5,10],[17,6,9]],1.99);
  const seamPath=[[4,14],[5,14],[7,14],[9,14],[11,13],[13,13],[14,13],[15,14],[16,14],[17,13]];
  tube(leather,1.08,seamPath.map(([r,i])=>at(r,i,.32)),21,6);
  stitch(seamPath.map(([r,i])=>at(r,i+1,.63)),.35);
  tube(dark,.93,[4,6,8,10,12,14].map(i=>at(6,i,.34)),12,7);
  tube(leather,.93,[4,6,8,10,12,14].map(i=>at(11,i,.34)),12,7);
  tube(dark,.87,[3,4,5,6,7,8,9,10,11,12,13].map(i=>at(16,i,1.5)),16,6);
  add(panel,canvasTan,0,0,0);
  a.articulate(0);
  // Angled wrist closure with a folded fabric tab and a worn embossed mark.
  add(sleeve([[-56,-29,66,34,29],[-62,-35,71,36,31],[-66,-37,80,37,32],[-74,-41,93,38,32],[-80,-45,103,39,32]],.16),webbing,0,0,0);
  box(dark,-65,-12,88,52,8,26,3.4,.49,.2,-.11);
  box(canvasTan,-65,-8.8,90,49,6,23,2.7,.49,.2,-.11);
  box(rubber,-65,-5,92,41,3.3,16,1.34,.49,.2,-.11);
  stitch([[-87,-6,84],[-75,-5,83],[-63,-7,80],[-49,-8,78]],.33);
  stitch([[-83,-5.1,103],[-68,-7.8,101.3],[-52,-9.1,98],[-44,-10.5,95]],.31);
  for(let i=-1;i<=1;i++)box(coyote,-69+i*4.7,-3-i*.5,93-i,2.1,1.3,10,.51,.49,-.1);
  tube(webbing,1.2,[[-91,-7,90],[-84,-7,98],[-69,-8,101],[-52,-9,98],[-41,-12,93]],12,7);
  tube(webbing,1.1,[[-65,-14,59],[-56,-12,62],[-44,-10,65],[-36,-14,67]],13,6);
  tube(seam,.5,[[-66,-13,61],[-56,-11,64],[-44,-9,67],[-36,-14,69]],13,6);
  const folds=[];
  for(let j=0;j<37;j++){
    const z=95+4*j+.26*j*j,k=z-96;
    const strap=smooth(118,132,z)-smooth(162,175,z);
    const r=lerp(min(61,36+sqrt(j)*5.5)+sin(j*2.32)*4.94,42.5,strap);
    folds.push([-79-k*.96,-43-k*.465-max(0,k-144)*.82,z,r*1.09,r*.95,-.25]);
  }
  const ripples=folds.flatMap((row,j)=>{
    if(!j||j===folds.length-1)return [row];
    const slice=neighbor=>row.map((n,i)=>lerp(n,neighbor[i],.18));
    return [slice(folds[j-1]),slice(folds[j+1])];
  });
  add(sleeve(ripples,.8),cloth,0,0,0);
  tube(webbing,2.1,[[-114,-45,106],[-132,-39,130],[-189,-62,180],[-256,-108,249],[-377,-260,365]],24);
  const watch=[[-106,-56,126,46,44],[-109,-58,129,54,48],[-114,-61,133,55,51],[-136,-73,157,58,53],[-141,-76,162,56,52],[-144,-78,165,46,43]];
  const strapBase=sleeve(watch,.05);
  for(const j of [2,3]){
    const route=Array.from({length:14},(_,i)=>[j,(i+29)%32]);
    stitch(seamOn(strapBase,route,1.24),.45);
  }
  add(strapBase,dark,0,0,0);
  add(sleeve([[-115,-61,134,56,52],[-133,-71,154,58,54]],.03),webbing,0,0,0);
  for(const row of [1,4]){
    const [x,y,z,w,h]=watch[row],path=[];
    for(let i=0;i<=20;i++){
      const theta=-1.1+i*.184;
      path.push([x+w*cos(theta),y+h*sin(theta),z]);
    }
    tube(pad,1.54,path,28,6);
  }
  const wx=-119,wy=-15,wz=146;
  box(dark,wx-2,wy-12,wz-2,43,25,50,6,.57,-.1,-.05);
  box(webbing,wx,wy-4,wz-2,44,10,55,3,.57,-.1,-.05);
  box(dark,wx,wy,wz,47,14,47,6,.57,.08,-.08);
  for(const side of [-1,1]){
    box(dark,wx,wy-10-side*12,wz+side*19,28,22,18,2.2,.57);
    box(webbing,wx,wy-2-side*15,wz+side*23,24,4,13,1.7,.57);
  }
  for(const side of [-1,1])for(const end of [-1,1]){
    box(gun,wx+side*13,wy-end*13,wz+end*20,7,9,14,2,.57);
    screwTop(wx+side*13,wy+4-end*13,wz+end*20+3);
  }
  function screwTop(x,y,z){add(new T.CylinderGeometry(1.7,1.7,1.3,7).rotateX(.57),steel,x,y,z)}
  for(const side of [-1,1]){
    box(carbon,wx+side*22,wy+5,wz+1,7,10,24,2,.57);
    for(const k of [-1,1])cyl(gun,wx+side*26,wy+4-k*5,wz+2+k*7,3.4,4,'x',12);
  }
  const W=(m,r,d,off,n=24)=>add(new T.CylinderGeometry(r,r,d,n).rotateX(.57),m,wx,wy+.85*off,wz+.54*off);
  W(carbon,24,9,6,16);W(machined,22,5,11,24);W(dark,21,3,14);W(gap,17,1.5,16);
  W(gun,16.4,.5,16.65);W(crystal,15.9,.55,17);
  label(root,wx,wy+10.5,wz+16.65,16,4.2,'LOCAL',-Q+.57,0,0,'#edbc65');
  label(root,wx,wy+15.4,wz+9.1,26,10,currentMission.time,-Q+.57,0,0,'#afd7cf');
  for(let i=0;i<12;i++){
    const t=TAU*i/12,r=18.6;
    for(let j=1;j<5;j++){
      const a=t+j*TAU/60;
      box(machined,wx+19.18*cos(a),wy+13.51-19.18*sin(a)*.54,wz+8.72+19.18*sin(a)*.85,.89,.78,.34,0,.57,-a);
    }
    box(i%3===0?yellow:ink,wx+r*cos(t),wy+13.6-r*sin(t)*.54,wz+8.7+r*sin(t)*.85,2.7,1.2,.8,0,.57,-t);
  }
}
function buildGrip(a){
  const {oval,tube}=a;
  oval(webbing,26,-162,100,76,101,95,-.35,.28);
  oval(cloth,56,-176,151,105,94,150,-.54,.53);
  for(let i=0;i<3;i++){
    const y=-147-i*19,z=58+i*5;
    tube(leather,11,[[41,y,89],[24,y,z+6],[5,y,z],[-15,y,z+7],[-19,y,92]],12,10);
    oval(pad,35,y,z+8,22,20,30,0,.57);
  }
  tube(leather,10.5,[[43,-138,89],[35,-130,59],[28,-127,28],[4,-127,21],[0,-128,33]],13,10);
  tube(leather,14,[[12,-153,120],[-21,-133,111],[-30,-125,89],[-29,-121,62]],12,10);
  oval(canvasTan,-29,-121,65,27,27,42);
  oval(leather,-28,-122,53,28,28,25,-.21);
  tube(dark,1.1,[[-19,-138,106],[-33,-120,90],[-34,-111,70],[-29,-114,50]],14,6);
  tube(webbing,1.17,[[-15,-138,112],[-29,-119,92],[-31,-110,72]],13,6);
}

function buildFlash(root) {
  const ctx=canvas(512,512),rand=rng(33);
  ctx.translate(256,256);ctx.globalCompositeOperation='lighter';
  const paint=(x,y,w,h,r,alpha)=>{
    ctx.save();ctx.translate(x,y);ctx.rotate(r);ctx.scale(w,h);
    const grad=ctx.createRadialGradient(0,0,0,0,0,1);
    grad.addColorStop(0,'rgba(255,255,230,1)');grad.addColorStop(.13,'rgba(255,185,45,.9)');
    grad.addColorStop(.42,'rgba(255,87,9,.38)');grad.addColorStop(1,'rgba(191,57,1,0)');
    ctx.fillStyle=grad;ctx.globalAlpha=alpha;ctx.fillRect(-1,-1,2,2);ctx.restore();
  };
  paint(0,0,250,250,0,.39);paint(0,0,147,147,0,.51);
  // Uneven incandescent plumes and a scattering of fast, fine ejecta.
  for(let i=0;i<123;i++){
    const j=i%7,a=[.36,1.64,3.22,4.94,5.6,2.56,1.4][j]+.74*(rand()-.5);
    const k=rand()**1.25,r=k*[167,106,181,77,127,148,88][j];
    const puff=(.52+rand()*.67)*(1.-.77*k);
    paint(r*cos(a),r*sin(a),(24+rand()*82)*puff,(20+rand()*45)*puff,a+rand()*.39,.31+rand()*.52);
  }
  for(let i=0;i<31;i++){
    const a=rand()*TAU,r=76+rand()*148;
    paint(r*cos(a),r*sin(a),2+rand()*13,.86+rand()*2.2,a,1);
  }
  const smokeCanvas=canvas(192,192);
  for(let i=0;i<500;i++){
    const a=rand()*TAU,d=rand()**.72*75,x=96+cos(a)*d,y=96+sin(a)*d,r=rand()*11+5;
    const grad=smokeCanvas.createRadialGradient(x,y,0,x,y,r);
    const tone=140+rand()*60;
    grad.addColorStop(0,'rgba('+tone+','+(tone+3)+','+(tone+7)+',.36)');
    grad.addColorStop(1,'rgba('+tone+','+(tone+3)+','+(tone+7)+',0)');
    smokeCanvas.fillStyle=grad;smokeCanvas.fillRect(x-r,y-r,r*2,r*2);
  }
  const smokeTex=new T.CanvasTexture(smokeCanvas.canvas);smokeTex.colorSpace=T.SRGBColorSpace;
  const vapor=new T.Sprite(new T.SpriteMaterial({map:smokeTex,transparent:true,depthWrite:false}));
  vapor.visible=false;root.add(vapor);
  const tex=new T.CanvasTexture(ctx.canvas);tex.colorSpace=T.SRGBColorSpace;
  const flash=new T.Sprite(new T.SpriteMaterial({map:tex,transparent:true,blending:T.AdditiveBlending,depthWrite:false,toneMapped:false}));
  flash.position.set(0,-81,-548);flash.visible=false;root.add(flash);
  const light=new T.PointLight(0xff8132,0,1.16,1.6);light.position.set(0,-22,-482);root.add(light);
  return {flash,light,vapor};
}
export function createWeapon(scene,camera) {
  const rig=new T.Group();rig.name='K17';rig.scale.setScalar(.001);camera.add(rig);
  const shadow=contacts(),tex=surfaceTexture(), metal=finish(tex,shadow.tex),decals=new T.MeshStandardMaterial({transparent:true,depthWrite:false,roughness:.61});
  const {label,bake,tick}=makeLabels(decals);
  const body=assembly(rig,metal);
  buildRifle(body,label);buildSight(body,label);buildGrip(body);
  body.end();
  const parts=(fn)=>{const a=assembly(rig,metal);fn(a,label);return a.end()};
  const mag=parts(buildMagazine),bolt=parts(buildHandle),hand=parts(buildHand);
  shadow.cache(body.root,0,0,0);shadow.cache(mag,0,-128,-43);
  shadow.cache(bolt,0,0,0);shadow.cache(hand,0,0,218,378);
  const glass=lensOf(rig),{flash,light,vapor}=buildFlash(rig);bake();
  // Watch lettering is a separate draw. Its rigid transform matches the
  // fully weighted wrist vertices, including the pivot behind the palm.
  const wristPivot=V(-55,-29,65),watch=hand.children[1];
  watch.matrixAutoUpdate=false;
  metal.userData.wrist.value=watch.matrix;
  // Exact damped second-order response. A single solver handles both low and
  // high frame rates without per-frame smoothing constants or Euler overshoot.
  function channel(omega,ratio=.9){
    let x=0,v=0;
    const a=ratio*omega,b=omega*sqrt(1-ratio*ratio);
    return (goal,dt)=>{
      if(!dt){x=goal;v=0;return x}
      const e=Math.exp(-a*dt),c=cos(b*dt),s=sin(b*dt)/b,d=x-goal;
      x=goal+e*(d*c+(v+a*d)*s);
      v=e*(v*c-(a*v+omega*omega*d)*s);
      return x;
    };
  }
  const shoulder=channel(36,.92),runIn=channel(24,.9),gait=channel(25,.84);
  const yawLag=channel(29,.78),pitchLag=channel(28,.77),sideLag=channel(21,.84);
  const brace=channel(28,.8),slideIn=channel(29,.83),landing=channel(31,.59),airborne=channel(23,.82);
  const sightShift=channel(42,.65),stockSettle=channel(27,.66);
  const shoulderPressure=channel(18,.69),counterPull=channel(14,.61),elbowTorque=channel(19,.66);
  const stanceLoad=channel(22,.69);
  const travelLag=channel(16,.64),turnLag=channel(12.5,.57),turnPitch=channel(14.5,.61);
  const carrySight=channel(20,.68),carryRun=channel(15,.72),gripLoad=channel(30,.54);
  const forearmPitch=channel(19,.57),forearmYaw=channel(16,.64),forearmRoll=channel(17,.6);
  const pressureBed=channel(11,.71),stockTravel=channel(24,.68),boreWalk=channel(15,.68);
  const random=rng(937);
  const impulses=Array.from({length:8},()=>({age:1,side:0,pressure:1,speed:1,delay:0}));
  let cursor=0,shot=1,clock=0,stride=0,jerk=0,flashScale=0,burst=0;
  let tossCount=0,previousCast=0,style=0;
  const euler=new T.Euler(),onMag=V(),gripQ=new T.Quaternion();
  const gripTarget=V(4,-74,-9), gripAngle=new T.Quaternion().setFromEuler(new T.Euler(1.53,.16,.14));
  // Camera-local wrist poses and grenade center in metres. The launch pose
  // projects to the same screen point as the world camera's release offset.
  const prop=grenadeMesh(camera),aimQ=new T.Quaternion(),inverse=new T.Quaternion(),palm=V();
  for(const o of prop.children){
    o.material.roughness=.62;
    o.material.bumpMap=tex;
    o.material.bumpScale=.00021;
  }
  const depth=Math.tan(63*PI/360)/Math.tan(camera.fov*PI/360);
  const poses=[
    [0,.05,-.11,-.5,0,0,0],
    [.085,-.063,-.181,-.42,.36,-.09,-.07],
    [.153,-.157,-.222,-.331,1.16,-.37,-.14],
    [.202,-.206,-.158,-.363,1.39,-.31,-.13],
    [.261,-.253,-.089,-.419,1.59,-.16,-.165],
    [.329,-.297,-.102,-.422*depth,1.62,-.07,-.26],
    [.38,-.291,-.135,-.546*depth,1.56,-.135,-.36],
    [.43,-.24,-.16,-.64*depth,1.41,-.23,-.4],
    [.493,-.188,-.119,-.689*depth,1.30,-.24,-.295],
    [.574,-.146,-.088,-.711*depth,1.135,-.245,-.039],
    [.654,-.129,-.079,-.68*depth,.958,-.242,.16],
    [.725,-.142,-.107,-.62*depth,.707,-.261,.22],
    [.818,-.143,-.185,-.556,.382,-.225,.045],
    [.927,-.013,-.136,-.491,.076,-.046,-.068],
    [1,.058,-.081,-.52,0,0,0]
  ];
  const pose=new Float32Array(6);
  function tossPose(t){
    let k=0;
    while(k<poses.length-2&&poses[k+1][0]<t)k++;
    const a=poses[max(0,k-1)],b=poses[k],c=poses[k+1],d=poses[min(poses.length-1,k+2)];
    const span=c[0]-b[0],u=clamp((t-b[0])/span),v=1-u;
    for(let i=1;i<=6;i++)pose[i-1]=lerp(b[i],c[i],u*u*(3-2*u))+
      span*u*v*(v*(c[i]-a[i])/(c[0]-a[0])-u*(d[i]-b[i])/(d[0]-b[0]));
  }
  function fire(){
    // First impact, shoulder compression, then an active correction from
    // the support arm. The correction lags behind consecutive impacts.
    burst=shot<.13?burst+1:0;
    const sustained=1-Math.exp(-.36*burst);
    const phase=.81*burst-.47+.17*sin(.4*burst);
    const push=sin(phase),brace=cos(phase*.75-.38);
    shot=0;jerk=(random()-.5)*2;
    const hit=impulses[cursor++%impulses.length];
    hit.age=0;hit.side=.67*push+.44*jerk;
    hit.pressure=(1.04-.13*sustained+.19*brace)*(.925+random()*.15);
    hit.speed=(1.05-.115*sustained-.14*push+.075*sustained*sin(burst*1.93))*(.934+random()*.132);
    hit.delay=.014+sustained*(.016+.011*brace+.004*push);
    flash.material.rotation=random()*TAU;flashScale=193+random()*103;
  }
  const windowed=(x,a,b,c,d)=>smooth(a,b,x)-smooth(c,d,x);
  function update(dt,state={}){
    const {move=0,sprint=0,ads=0,reload:r=0,throwing=0,kick=0,lookX=0,lookY=0,crouch=0,
      air=0,land=0,slide=0,wall=0,emptyReload=true}=state;
    dt=clamp(dt,0,.096);
    if(!dt){
      shot=1;clock=stride=burst=tossCount=previousCast=0;
      for(const p of impulses)p.age=1;
    }
    clock+=dt;
    const t=state.time??clock;
    tick(t);
    metal.userData.seconds.value=TAU*t/60;
    // Pick a stance at windup and keep it through the release even if the
    // player turns or stands midway. The grenade always leaves at t = .43.
    if(throwing>0&&!previousCast){
      style=clamp((tossCount++%2 ? .8 : -.82)+.45*crouch+.26*move-.4*(state.pitch||0),-1,1);
    }
    previousCast=throwing;
    const toss=windowed(throwing,.005,.408,.498+.048*style,.998);
    const lift=windowed(r,.013,.213,emptyReload?.782:.634,emptyReload?.986:.948);
    const release=emptyReload?windowed(r,.791,.837,.883,.959):windowed(r,.603,.666,.758,.867);
    const squeeze=windowed(r,.568,.59,.599,.634);
    const catchGrip=emptyReload?windowed(r,.928,.966,.967,.998):windowed(r,.819,.857,.871,.943);
    const returning=emptyReload?smooth(.798,.964,r):smooth(.618,.859,r);
    const sweep=4*returning*(1-returning);
    const shoulderTarget=clamp((ads-.012)/.934);
    const eased=clamp(shoulder(shoulderTarget,dt));
    // Travel supplied by the player controller already has zero velocity
    // at both ends. Do not introduce a second lag after it reaches the cheek.
    const aim=state.adsTravel===undefined?eased:lerp(ads,eased,1.16*ads*(1-ads));
    const sight=aim*(1-lift)*(1-toss);
    const hip=1-sight,arc=4*hip*sight;
    const shift=(sightShift(shoulderTarget,dt)-aim)*arc;
    const free=(1-lift)*(1-toss);
    const ready=hip*free;
    const run=clamp(runIn(sprint,dt))*free*(1-.31*sight)*smooth(0,.43,hip);
    const low=clamp(slideIn(smooth(0,.22,slide),dt))*ready;
    const contact=clamp(brace(wall,dt))*ready*(1-.6*run);
    const floating=clamp(airborne(air,dt))*ready;
    const impact=landing(clamp(land/.115),dt)*ready;
    const stance=stanceLoad(clamp((state.crouchV||0)*.18,-1,1),dt)*free*(1-.94*sight)*(1-low);
    const drift=gait(move,dt)*(.98-.54*crouch)*(1-.8*air)*(.25+.75*free)*(1-.74*low);
    const angX=yawLag(clamp(lookX/max(.006,dt),-5.4,5.4),dt);
    const angY=pitchLag(clamp(lookY/max(.006,dt),-4.1,4.1),dt);
    const heading=state.yaw??0,vel=state.velocity;
    const side=sideLag(vel?clamp((vel.x*cos(heading)-vel.z*sin(heading))*.22,-1,1):0,dt);
    const settle=stockSettle(move,dt)-move;
    const forward=vel?clamp((-vel.x*sin(heading)-vel.z*cos(heading))/6.8,-1,1):move*(.68+.32*sprint);
    // The shoulder leads changes of direction. Preserve momentum through
    // the stop, even if the next action is already raising the optic.
    const coast=travelLag(forward,dt)-forward;
    const bank=angX-turnLag(angX,dt),nod=angY-turnPitch(angY,dt);
    const seatStock=sight-carrySight(sight,dt);
    const brake=carryRun(run,dt)-run;
    const palmCatch=gripLoad(catchGrip+.72*windowed(throwing,.85,.914,.928,.985),dt);
    stride=state.stride??(stride+(7.65+2.74*sprint)*dt*move);
    const sway=sin(stride-.32),heel=sin(stride*2-.97),liftFoot=cos(stride*2-.41);
    const step=drift*(.36*heel-.64*liftFoot+.14*sin(stride*4+.27));
    const walk=hip*(1-.4*lift);
    // Capture the rearward impact, delayed muzzle rise and spring return.
    // Overlapping impulses add rather than restarting the kick waveform.
    let back=0,rise=0,twist=0,wrist=0,tilt=0,load=0,lean=0;
    for(const p of impulses){
      if(p.age>.54)continue;
      // A longer, lower frequency shoulder response links consecutive rounds.
      if(!p.age&&state.firingAge>=0&&state.firingAge<dt)p.age=state.firingAge;
      const age=(p.age+min(.008,dt*.46))*p.speed;
      const carry=p.pressure*(1-Math.exp(-46*age))*Math.exp(-7.3*age);
      load+=carry;lean+=carry*p.side;
      const stock=1.67*p.pressure*Math.exp(-29*age)*sin(52*age);
      back+=stock;
      rise+=1.95*p.pressure*Math.exp(-20*age)*sin(36*age);
      // The shoulder catches the stock first, the wrist trails the muzzle.
      const lag=max(0,age-p.delay);
      const follow=1.94*p.pressure*Math.exp(-21*lag)*sin(33*lag);
      wrist+=follow;
      tilt+=p.side*follow;
      twist+=stock*p.side;
      p.age+=dt;
    }
    back+=.135*kick;rise+=.075*kick;
    load=1.44*Math.tanh(load/1.44);
    // The butt compresses the shoulder before the shooter can pull down.
    // Keep the slower correction alive briefly as the last round clears.
    const compression=shoulderPressure(load,dt);
    const control=counterPull(compression,dt);
    const torque=elbowTorque(lean,dt);
    // Build pressure over a burst. The instant bolt impulse is carried
    // on a slower moving stock, then the planted arm pulls it back down.
    const chain=1-Math.exp(-.52*(state.burst??burst));
    const sustained=chain*(1-smooth(.086,.24,state.firingAge??shot));
    const bed=pressureBed(load*(.75+.52*sustained),dt);
    const travel=stockTravel(load+.38*back,dt);
    const steer=boreWalk(.74*lean+clamp((state.kickX||0)*125,-.75,.75),dt);
    const slideBack=back*(1-.41*sustained);
    // The first impact is mostly straight back. Once the shoulder is
    // loaded the moving bolt still has a short, distinct second stroke.
    // The hand starts to push forward only after the muzzle has risen.
    const cycle=(back-.38*wrist)*(.96-.19*sustained);
    const deflect=(load-.73*control)*free*(1-.31*crouch+.2*air);
    const cant=(lean-.64*torque)*free;
    // Cheek weld constrains vertical travel and keeps the folded front
    // sight below the reticle. Rearward travel and cant stay independent.
    const bounce=rise*(2.32+1.55*hip)-wrist*.48*sight+load*(1.34+1.3*hip)+deflect*2.9
      +(compression-.77*control)*3.4+bed*2.36+steer*1.48;
    const muzzle=rise*(.019+.026*hip)+.011*load+.023*deflect+.012*bed;
    // Limit sustained rise independently of per-shot motion. Limiting
    // the sum made the sight hover almost still in a long burst.
    const cheek=4.52*Math.tanh((bounce-rise*1.35)/4.52);
    const stockY=lerp(bounce,cheek+cycle*1.76+.83*rise-.96*wrist,sight);
    const stockPitch=lerp(muzzle,.036*Math.tanh(muzzle/.036),sight);
    const rollShift=lift*(.034*sin(r*16)-.04*windowed(r,.18,.223,.241,.313)
      +.054*windowed(r,.52,.577,.592,.668)-.031*windowed(r,.69,.778,.804,.872));
    const pull=emptyReload?windowed(r,.715,.774,.785,.819):0;
    const letGo=emptyReload?windowed(r,.715,.774,.804,.876):0;
    const slap=windowed(r,.577,.597,.612,.648)-.64*windowed(r,.612,.65,.673,.733);
    const rackKick=emptyReload?windowed(r,.726,.78,.797,.84)-.64*windowed(r,.79,.829,.844,.901):0;
    // The right hand takes the full load as the magazine clears. The muzzle
    // starts to drop before the support hand can guide the new one home.
    const weight=windowed(r,.2,.31,.322,.508)-.58*windowed(r,.392,.524,.567,.623);
    const dip=windowed(r,.252,.414,.42,.568);
    const seat=r-.583;
    const rebound=seat>0?Math.exp(-27*seat)*sin(88*seat):0;
    const aspect=min(1,camera.aspect/1.5);
    const small=free*(1-sight*.87);
    const lateral=small*(sin(t*1.7)*1.42+drift*sway*(5.5+4*run)-2.65*angX-5.3*side);
    const vertical=small*(sin(t*2.31)*1.27+step*(3.8+6.6*run)+2.45*angY-5.6*settle);
    const weightShift=free*(1-.78*sight);
    const swingX=weightShift*(-5.4*bank-9*coast-8*brake+12*seatStock);
    const swingY=weightShift*(4.2*nod-13*coast-9*brake-8*seatStock);
    const surge=free*(1-.57*sight)*(-21*coast-10*brake-13*seatStock);
    rig.position.set(
      (hip*104*aspect+lateral-4.3*arc+6*shift+lift*16+rollShift*71-11*sweep+weight*17+dip*9+rebound*24-run*17+low*7+contact*23
        +swingX+twist*.84+tilt*.83+cant*2.94+torque*1.8+steer*5.6+toss*(96+18*style)-palmCatch*6)*.001,
      (-hip*51+vertical-4.7*arc-3.2*shift+lift*24-12*sweep+4*catchGrip+14.5*slap+weight*12-dip*13+rebound*19-3*rackKick-run*37-low*11-contact*43
        -floating*11-impact*15-toss*129+hip*crouch*3+stockY+stance*15+swingY-palmCatch*8)*.001,
      (-262+sight*63-lift*85-19*sweep+lift*9*cos(15*r)+6*rackKick+run*17+low*12+contact*32
        +floating*8+impact*9+lerp(slideBack*16.36,cycle*6.94,sight)+travel*3.9+bed*4.1+load*1.61+surge-palmCatch*9
        -weight*27+dip*12+rebound*9+toss*22-5*arc+small*drift*heel*2.6)*.001);
    rig.rotation.set(
      hip*.117+walk*(.011*step+.009*angY)-.017*arc+stockPitch+lift*.049-.034*sweep+.024*catchGrip+slap*.057+.057*weight-.063*dip+.087*rebound
        -run*(.153+.031*heel)-low*.026-contact*.29-toss*.22-floating*.059-impact*.052+stance*.026
        +weightShift*(.014*nod-.044*coast-.038*brake+.047*seatStock)-.031*palmCatch,
      hip*.122*aspect+walk*(.015*drift*sway+.009*angX+.016*side)+.012*arc
        +lift*.156+.51*rollShift+.038*dip+.014*cant+.005*torque+run*(.326+.041*sway)+low*.052+twist*.007+tilt*.006-toss*.39+contact*.089
        +weightShift*(.017*bank+.054*brake-.032*seatStock)+.015*steer,
      hip*(-.065+.014*drift*sway+.013*angX-.031*side)-arc*.093+shift*.076-lift*.947+.14*sweep-.042*catchGrip+rollShift-.151*weight+.149*rebound+.034*cant+.026*torque
        +run*(.278+.045*sin(stride+.22))-low*.245+contact*.31+twist*.011+tilt*.014+floating*.072
        +free*(.015*bank+.078*brake-.058*seatStock+.04*coast)+.043*steer+.048*palmCatch-.091*toss*style,'YXZ');
    glass.value=sight;
    // The old magazine clears the well along its axis and arcs away. The
    // replacement starts below the frame and follows its own path back up.
    // Feed lips approach the receiver, align, then hit the stop at speed.
    const withdraw=smooth(.205,.371,r);
    const insert=.831*smooth(.396,.541,r)+.169*clamp((r-.534)/.049)**1.73;
    const drop=withdraw-insert;
    const swap=smooth(.365,.422,r);
    const swing=drop*drop;
    const turn=lerp(-1,1,swap);
    mag.position.set(-9*drop+(turn*38-19)*swing,-128-347*drop+1.4*rebound,
      -43-12*drop+turn*43*swing);
    mag.rotation.set(.046*drop+(.156+.13*turn)*swing,.31*turn*swing,-.23*swing);
    bolt.position.z=45*pull;
    const grip=windowed(r,.013,.194,emptyReload?.604:.618,emptyReload?.719:.859);
    const rack=emptyReload?windowed(r,.604,.719,.802,.969):0;
    const reaching=clamp(grip+rack);
    const search=4*reaching*(1-reaching), transfer=4*grip*rack;
    const opening=clamp(.88*search+.82*transfer+(.16+.41*(letGo-pull))*rack+.65*toss);
    const end=emptyReload?.967:.859;
    metal.userData.clampHand.value=(1-smooth(.015,.071,r)+smooth(end-.07,end,r))*(1-toss);
    metal.userData.heldMag.value=grip*(1-release);
    metal.userData.openPalm.value=clamp(opening+.49*release-.075*squeeze,-.08,1.08);
    metal.userData.spent.value=emptyReload?1-swap:0;
    // Rigid contact constraints on the magazine and charging handle.
    // Reach, seat and release are continuous between those two grips.
    onMag.copy(gripTarget).applyQuaternion(mag.quaternion).add(mag.position);
    hand.position.set(
      grip*onMag.x-5*rack-52*search-37*transfer,
      -90*(1-reaching)+grip*onMag.y-111*rack-66*search-32*transfer,
      -262*(1-reaching)+grip*onMag.z+(116+45*letGo)*rack-7*search+14*transfer);
    gripQ.copy(mag.quaternion).multiply(gripAngle);
    // The cuff uses YXZ and the throw uses ZYX. Never inherit their
    // scratch Euler order here: the magazine pitches through 90° while
    // the hand's XYZ middle axis stays well away from its singularity.
    const handRotation=euler.setFromQuaternion(gripQ,hand.rotation.order);
    hand.rotation.set(handRotation.x*grip+1.16*rack+.32*search,
      handRotation.y*grip-.22*rack+.19*search-.07*transfer,handRotation.z*grip+.476*rack-.055*search+.12*transfer);
    // Push the magazine home, strip the palm away, roll the wrist under
    // the fore-end, then let the last fingers close around the rail.
    hand.position.x+=5*squeeze-12*release+24*sweep*returning;
    hand.position.y+=10*squeeze+34*sweep*(returning-.18)-3*catchGrip;
    hand.position.z+=5*squeeze-38*sweep*returning;
    hand.rotation.x+=.079*squeeze-.68*sweep*returning;
    hand.rotation.y+=-.095*release-.207*sweep*returning;
    hand.rotation.z+=.093*squeeze+.192*sweep-.089*catchGrip;
    const trailing=(wrist-rise)*free;
    hand.position.z+=trailing*2.9;
    hand.position.y+=trailing*1.65;
    hand.rotation.x+=trailing*.025;
    hand.rotation.z+=(tilt-twist)*.018*free;
    // Rotate the forearm around the wrist without dragging fingertips
    // through the handguard. The cuff trails angular changes and then
    // braces against the shoulder as the hand reestablishes contact.
    const pitchLoad=forearmPitch(.095*step+.16*run-.22*coast+.23*seatStock-.15*bed+.18*sweep+.21*palmCatch,dt);
    const yawLoad=forearmYaw(-.052*angX+.18*side+.21*run-.17*seatStock-.12*steer+.14*search,dt);
    const rollLoad=forearmRoll(.061*angY+.18*brake+.18*seatStock-.09*bed-.19*sweep+.12*palmCatch,dt);
    const onRail=(1-toss)*(1-.58*reaching);
    watch.quaternion.setFromEuler(euler.set(
      onRail*(pitchLoad+.049*rise-.056*trailing-.114*catchGrip),
      onRail*(yawLoad+.062*bank+.027*twist),
      onRail*(rollLoad-.045*tilt+.045*step),'YXZ'));
    watch.position.copy(wristPivot).applyQuaternion(watch.quaternion).negate().add(wristPivot);
    watch.updateMatrix();
    metal.userData.release.value=windowed(throwing,.393,.504+.015*style,.635+.056*style,.841+.034*style)+
      release*.704+.39*transfer+.56*windowed(r,.012,.071,.104,.185);
    metal.userData.elbow.value=windowed(throwing,.263,.398,.54,.798);
    prop.visible=throwing>=.121&&throwing<.43;
    if(throwing>0){
      const follow=windowed(throwing,.43,.65,.711,.96);
      const draw=windowed(throwing,.175,.277,.301,.43);
      tossPose(throwing-.047*style*follow);
      // A short low sweep or a longer reach, both converging on the same
      // launch point. Pronation leads the return, then the fingers close.
      pose[0]+=style*(.042*draw+.043*follow);
      pose[1]+=style*(.04*draw+.042*follow);
      pose[2]-=style*.038*follow;
      pose[3]+=style*(.115*draw-.19*follow);
      pose[4]-=style*(.146*draw+.244*follow);
      pose[5]+=style*(.22*draw+.41*follow);
      const detach=windowed(throwing,.002,.153,.759+.042*style,.971);
      const holding=windowed(throwing,.095,.16,.405,.562);
      const stretch=windowed(throwing,.392,.541,.703,.963);
      const spread=windowed(throwing,.001,.094,.135,.204)+windowed(throwing,.371,.475,.623+.05*style,.864+.035*style);
      metal.userData.openPalm.value=spread*.98+.145*holding;
      metal.userData.clampHand.value=1-detach;
      metal.userData.heldMag.value=.8*holding;
      palm.fromArray(pose);
      const fovRatio=Math.tan((state.worldFov??63)*PI/360)/Math.tan(63*PI/360);
      palm.z*=1+(fovRatio-1)*windowed(throwing,.263,.43,.5,.722);
      if(prop.visible){
        prop.position.copy(palm);
        prop.rotation.set((pose[3]-1.41)*.76,pose[4]+.23,pose[5]-.23,'ZYX');
      }
      aimQ.setFromEuler(euler.set(pose[3],pose[4],pose[5],'ZYX'));
      inverse.copy(rig.quaternion).invert();
      // Keep the free hand independent of the rolling shoulder stock.
      hand.position.lerp(palm.sub(rig.position).applyQuaternion(inverse).multiplyScalar(1000),detach);
      hand.quaternion.slerp(aimQ.premultiply(inverse),detach);
      hand.scale.set(1+.154*holding,1+.215*holding,1+.094*holding+.04*stretch);
    }else hand.scale.setScalar(1);
    // The stock shifts first and the arms recover more slowly. Optic stays usable.
    // Keep a little angular momentum crossing the last few degrees of alignment.
    const crossing=free*sight*(1-.64*sight)
    rig.rotation.z+=crossing*(angX*.019-side*.021)
    rig.rotation.y+=crossing*.005*angX
    rig.rotation.x+=crossing*.0049*angY
    const dtHit=state.hurtAge??10;
    if(state.motion&&dtHit<.39&&dtHit>=0){
      const response=(state.hitStrength??0)*Math.exp(-12*dtHit)*sin(33*dtHit)*(1-.71*sight)*(1-.78*toss);
      const side=(state.hitSide||0)*response;
      rig.rotation.z+=side*.079+response*lift*.05;
      rig.rotation.x-=response*.035;
      rig.position.x+=side*.015;
      rig.position.y-=response*(.008+.005*lift);
    }
    const heat=clamp(1-shot/.035);
    flash.visible=heat>0;
    if(flash.visible){
      flash.scale.setScalar(flashScale*(1-.493*sight)*(1.12-.14*heat));
      flash.material.opacity=heat*heat*(1.09-.53*sight-.43*run-.56*contact);
    }
    vapor.visible=shot<.31;
    if(vapor.visible){
      vapor.scale.setScalar(141+shot*747);
      vapor.material.opacity=.234*windowed(shot,0,.045,.072,.31)*(1-sight*.83);
      vapor.material.rotation=jerk*2.3+shot*1.4;
      vapor.position.set(-shot*115,-81+shot*382,-556-shot*272);
    }
    light.intensity=.52*heat*(1-.46*sight);
    shot+=dt;
  }
  function dispose(){
    camera.remove(rig,prop);
    prop.traverse(o=>{o.geometry?.dispose();o.material?.dispose()});
    rig.traverse(o=>{o.geometry?.dispose();if(o.material){o.material.map?.dispose();o.material.dispose()}});
    tex.dispose();shadow.tex.dispose();
  }
  update(0);
  return {update,fire,dispose};
}
