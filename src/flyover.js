import * as T from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';

const {sin,cos,abs,atan2,PI,min,max}=Math;
const V=(x=0,y=0,z=0)=>new T.Vector3(x,y,z);
const tau=PI*2,rad=PI/180;
const upper=V(0,1,0);
const steel=0x525854, paint=0x373f40, frame=0x21292b, rubber=0x12191c, silver=0x818785,
      insert=0x0e1416, tint=0x183841, ivory=0xc2c4b8, amber=0xeaae38, vermilion=0xda4423;

// All airframe details bake into shared color buffers. The two rotors
// have separate transforms so only a few draw calls move each frame.
function batch(parent){
  const parts=[],lenses=[];
  function push(g,color,glass=false){
    if(g.index)g=g.toNonIndexed();
    g.deleteAttribute('uv');
    const a=g.getAttribute('position'),c=new T.Color(color);
    const values=new Float32Array(a.count*3);
    for(let i=0;i<a.count;i++){
      const shading=glass?.61+.49*max(0,a.getY(i)+.45):1;
      values[3*i]=c.r*shading;values[3*i+1]=c.g*shading;values[3*i+2]=c.b*shading;
    }
    g.setAttribute('color',new T.BufferAttribute(values,3));
    (glass?lenses:parts).push(g);
  }
  function box(c,x,y,z,w,h,d,r=0,ry=0,rx=0){
    push(new T.BoxGeometry(w,h,d).rotateZ(r).rotateY(ry).rotateX(rx).translate(x,y,z),c);
  }
  function oval(c,x,y,z,w,h,d,s=12){
    push(new T.SphereGeometry(1,s,8).scale(w,h,d).translate(x,y,z),c);
  }
  function tube(c,a,b,r,s=8,r2=r){
    const p=V(...a),q=V(...b),dir=q.clone().sub(p);
    const m=p.add(q).multiplyScalar(.5);
    const g=new T.CylinderGeometry(r2,r,dir.length(),s);
    g.applyQuaternion(new T.Quaternion().setFromUnitVectors(upper,dir.normalize()));
    push(g.translate(m.x,m.y,m.z),c);
  }
  function panel(c,points,glass=false){
    const v=[];
    for(let i=1;i<points.length-1;i++)v.push(...points[0],...points[i],...points[i+1]);
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(v,3));
    g.computeVertexNormals();
    push(g,c,glass);
  }
  function finish(){
    for(const all of [parts,lenses]){
      if(!all.length)continue;
      const glass=all===lenses;
      const mat=new T.MeshStandardMaterial({vertexColors:true,roughness:glass?.116:.54,
        metalness:glass?.69:.29,side:T.DoubleSide,envMapIntensity:glass?2.2:1});
      if(glass)mat.emissive.setHex(0x163038);
      const geo=mergeGeometries(all);
      const mesh=new T.Mesh(geo,mat);
      mesh.castShadow=!glass;mesh.receiveShadow=true;
      parent.add(mesh);
      for(const g of all)g.dispose();
    }
  }
  return {push,box,oval,tube,panel,finish};
}

const sections=[
  [-4.48,-.48,.17,.24],[-4.32,-.425,.416,.613],[-3.98,-.361,.598,.87],
  [-3.76,-.31,.675,.945],[-3.35,-.143,.868,1.066],[-2.89,.023,1.074,1.168],
  [-2.54,.067,1.132,1.218],[-1.63,.075,1.155,1.245],[-.85,.072,1.186,1.26],
  [1.32,.085,1.175,1.241],[1.94,.16,1.064,1.093],[2.55,.269,.835,.854],
  [3.06,.366,.582,.621],[3.71,.43,.39,.441],[5.32,.615,.305,.332],
  [6.49,.731,.239,.265],[7.77,.84,.189,.194]
];
function shell(x,angle,side,offset=0){
  let i=1;
  while(i<sections.length-1&&x>sections[i][0])i++;
  const a=sections[i-1],b=sections[i],t=(x-a[0])/(b[0]-a[0]);
  const lerp=j=>a[j]+t*(b[j]-a[j]);
  const pow=v=>Math.sign(v)*abs(v)**.74;
  return [x,lerp(1)+(lerp(2)+offset)*pow(cos(angle*rad)),side*(lerp(3)+offset)*pow(sin(angle*rad))];
}

function fuselage(parent){
  const {push,box,oval,tube,panel,finish}=batch(parent);
  const verts=[],inds=[];
  const count=32;
  for(let i=0;i<sections.length;i++){
    for(let j=0;j<count;j++){
      verts.push(...shell(sections[i][0],j*360/count,1));
      const k=i*count+j,b=i*count+(j+1)%count;
      if(i)inds.push(k-count,b-count,b,k-count,b,k);
    }
  }
  const skin=new T.BufferGeometry();
  skin.setAttribute('position',new T.Float32BufferAttribute(verts,3));
  skin.setIndex(inds);skin.computeVertexNormals();push(skin,paint);
  oval(frame,-4.36,-.47,0,.215,.283,.466);
  for(const l of [-1,1]){
    const pt=(x,t,o=.024)=>shell(x,t,l,o);
    function strip(c,a,b,r=.018){
      const length=max(abs(a[0]-b[0])*2,abs(a[1]-b[1])/12);
      let prev=pt(...a);
      for(let i=1;i<=Math.ceil(length);i++){
        const f=i/Math.ceil(length);
        const next=pt(a[0]+(b[0]-a[0])*f,a[1]+(b[1]-a[1])*f);
        tube(c,prev,next,r,6);prev=next;
      }
    }
    function patch(c,x1,x2,a,b,glass=false,nx=3,ny=3){
      for(let i=0;i<nx;i++)for(let j=0;j<ny;j++){
        const x=x1+(x2-x1)*i/nx,y=x1+(x2-x1)*(i+1)/nx;
        const t=a+(b-a)*j/ny,q=a+(b-a)*(j+1)/ny;
        panel(c,[pt(x,t),pt(y,t),pt(y,q),pt(x,q)],glass);
      }
      if(glass){
        const border=[[x1,a],[x1,b],[x2,b],[x2,a]];
        for(let i=0;i<4;i++)strip(frame,border[i],border[(i+1)%4],.036);
      }
    }
    patch(tint,-3.956,-2.866,3,47,true,5,5);
    patch(tint,-3.638,-2.645,51,87,true);
    patch(tint,-2.557,-1.535,53,90,true);
    patch(tint,-3.921,-3.33,94,122,true);
    patch(0x10282f,-.968,-.116,57,88,true);
    patch(0x10282f,.088,.967,57,88,true);
    patch(tint,1.355,1.804,61,86,true);
    for(const x of [-2.608,-1.435,-1.16,1.163,1.953]){
      strip(frame,[x,41],[x,143],.014);
    }
    strip(steel,[-1.21,45],[1.503,45],.038);
    strip(frame,[-1.35,132],[1.494,132],.037);
    strip(frame,[-2.6,129],[-1.45,129]);
    for(let j=0;j<14;j++){
      const p=pt(-1.08+j*.165,121,.034);
      oval(steel,...p,.014,.014,.018,5);
    }
    for(const x of [-1.716,-.935]){
      const p=pt(x,97,.054);
      box(frame,...p,.245,.082,.051);
      box(silver,p[0],p[1]+.023,p[2]+l*.026,.173,.025,.029);
    }
    strip(amber,[-1.086,127],[1.08,127],.014);
    strip(silver,[-3.91,34],[-3.205,24],.014);
    strip(frame,[-3.905,32],[-3.038,28],.019);
    patch(vermilion,5.132,5.558,0,180,false,2,13);
    patch(ivory,5.64,5.721,0,180,false,1,13);
    patch(frame,6.636,6.811,0,180,false,1,13);
    for(const x of [3.75,4.823,6.344,7.135])strip(frame,[x,0],[x,180],.012);
    for(let j=0;j<4;j++)strip(steel,[2.157+.086*j,67],[2.157+.086*j,88],.024);
    strip(frame,[2.01,101],[3.287,101],.022);
    strip(amber,[2.22,95],[2.796,95],.027);
    strip(steel,[-2.57,104],[-1.93,104],.022);
    tube(frame,[3.18,.903,l*.16],[7.52,1.076,l*.098],.058,7);
    tube(steel,[2.46,-.431,l*.436],[5.5,.331,l*.078],.015,5);
    // Twin engine nacelles and infrared-suppressing exhausts.
    const z=.761*l;
    tube(steel,[-1.38,1.137,z],[1.647,1.177,z],.412,15,.375);
    oval(steel,-1.392,1.131,z,.345,.414,.414);
    tube(frame,[-1.65,1.15,z],[-1.733,1.15,z],.344,15,.337);
    tube(insert,[-1.735,1.15,z],[-1.766,1.15,z],.282,15);
    oval(paint,-1.756,1.15,z,.106,.093,.093);
    tube(frame,[1.412,1.19,z],[2.061,1.246,z+l*.177],.322,13,.262);
    tube(rubber,[2.061,1.246,z+l*.177],[2.094,1.249,z+l*.18],.219,13);
    for(let i=0;i<8;i++)box(frame,.561+.074*i,1.146,l*1.147,.043,.286,.025,-.128);
    for(const x of [-.912,.328,1.22])tube(frame,[x,1.14,z],[x+.034,1.14,z],.41,15);
    tube(frame,[-2.28,.948,l*.826],[-1.328,1.229,z],.112,8);
    // Sponsons, cargo steps and suspension.
    oval(paint,-1.93,-.56,l*1.178,.776,.326,.36);
    oval(steel,1.47,-.436,l*1.017,.576,.289,.302);
    tube(frame,[-1.237,-.967,l*1.36],[1.21,-.967,l*1.36],.061);
    for(const x of [-1.07,1.086])tube(steel,[x,-.721,l*.917],[x,-.967,l*1.36],.043);
    for(const x of [-2.15,-1.26])tube(steel,[x,-.533,l*1.269],[-1.686,-1.361,l*1.497],.067);
    tube(silver,[-1.7,-.713,l*1.404],[-1.686,-1.413,l*1.504],.054);
    tube(frame,[-1.682,-1.415,l*1.349],[-1.682,-1.415,l*1.692],.069,8);
    tube(rubber,[-1.68,-1.415,l*1.485],[-1.68,-1.415,l*1.745],.325,16);
    tube(steel,[-1.68,-1.415,l*1.746],[-1.68,-1.415,l*1.759],.151,12);
    tube(frame,[-1.68,-1.415,l*1.752],[-1.68,-1.415,l*1.791],.073,8);
    const fin=[[5.867,.712,l*.106],[6.46,.778,2.05*l],[6.971,.77,2.139*l],[6.943,.666,.108*l]];
    panel(paint,fin);
    tube(frame,fin[0],fin[1],.041);
    tube(frame,fin[1],fin[2],.04);
    tube(amber,fin[1],[6.343,.764,1.164*l],.042);
    panel(paint,[[6.878,.901,.116*l],[7.555,2.784,.116*l],[8.19,2.814,.116*l],[7.8,.78,.116*l]]);
    panel(vermilion,[[7.38,2.291,.123*l],[7.439,2.471,.123*l],[8.127,2.471,.123*l],[8.092,2.291,.123*l]]);
    tube(frame,[6.896,.902,.116*l],[7.555,2.784,.116*l],.054);
    tube(frame,[7.771,.83,.097*l],[7.83,.247,.094*l],.045);
  }
  tube(steel,[7.7,.874,0],[7.886,2.741,0],.181,8,.136);
  box(frame,7.873,2.799,0,.653,.111,.274);
  tube(steel,[7.736,1.922,-.224],[7.736,1.922,.393],.143,10);
  tube(frame,[3.519,.152,0],[3.752,-.428,0],.071);
  tube(steel,[4.153,.203,0],[3.752,-.428,0],.044);
  tube(rubber,[3.763,-.421,-.103],[3.763,-.421,.103],.224,13);
  tube(steel,[3.763,-.421,-.112],[3.763,-.421,.112],.087,9);
  oval(paint,-.087,1.282,0,1.688,.419,.721);
  tube(frame,[0,1.389,0],[0,2.02,0],.205,13,.126);
  tube(steel,[0,1.766,0],[0,1.878,0],.358,13);
  tube(frame,[0,1.951,0],[0,2.073,0],.339,13);
  oval(frame,-3.531,-.889,0,.328,.293,.306);
  tube(frame,[-3.459,-.91,0],[-3.825,-.985,0],.173,12);
  tube(0xe2e0cd,[-3.825,-.985,0],[-3.841,-.994,0],.128,12);
  tube(steel,[-2.704,-.881,.378],[-2.244,-1.281,.43],.074);
  tube(frame,[1.195,-.918,0],[1.31,-1.53,0],.036);
  tube(frame,[-2.477,-.936,0],[-2.276,-1.369,0],.022);
  tube(frame,[-3.806,-.595,.645],[-4.781,-.491,.748],.023);
  finish();
}

// Four hinged blade roots and thin translucent arcs approximate shutter
// integration while leaving a strong rotor silhouette at low frame rates.
function rotor(parent,tail=false){
  const origin=new T.Group(),shaft=new T.Group();
  if(tail){origin.position.set(7.736,1.922,.393);origin.rotation.x=PI/2;origin.scale.setScalar(.181)}
  else origin.position.set(0,2.056,0);
  parent.add(origin);origin.add(shaft);
  const {box,tube,oval,finish}=batch(shaft);
  const vertices=[],alpha=[],indices=[];
  for(let i=0;i<4;i++){
    const a=i*PI/2;
    const p=(radius,y,side=0)=>[cos(a)*radius+sin(a)*side,y,-sin(a)*radius+cos(a)*side];
    tube(silver,p(.134,0),p(1.148,.024),.095);
    tube(frame,p(.43,-.041,.166),p(.882,.108,.17),.057);
    tube(steel,p(.744,-.238,.16),p(.851,.04,.18),.026);
    box(frame,...p(4.106,.098),6.377,.063,.295,.021,a);
    box(amber,...p(7.034,.163),.207,.066,.303,.021,a);
    box(frame,...p(7.41,.17,.048),.529,.058,.239,.02,a-.176);
    const start=vertices.length/3;
    for(let j=0;j<=10;j++){
      const q=j/10,t=a+q*.736;
      for(const r of [.91,7.656]){
        vertices.push(cos(t)*r,.012+r*.022,-sin(t)*r);
        alpha.push(.024,.03,.036,.225*(1-q));
      }
      const k=start+j*2;
      if(j)indices.push(k-2,k,k+1,k-2,k+1,k-1);
    }
  }
  oval(paint,0,.105,0,.336,.202,.336);
  finish();
  const arcs=new T.BufferGeometry();
  arcs.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
  arcs.setAttribute('color',new T.Float32BufferAttribute(alpha,4));
  arcs.setIndex(indices);
  shaft.add(new T.Mesh(arcs,new T.MeshBasicMaterial({
    side:T.DoubleSide,vertexColors:true,transparent:true,depthWrite:false,forceSinglePass:true
  })));
  return shaft;
}

function lamps(parent){
  const n=64,pixels=new Uint8Array(n*n*4);
  for(let i=0;i<n*n;i++){
    const d=Math.hypot(i%n-32,(i/n|0)-32)/32;
    pixels.set([255,255,255,255*max(0,1-d)**3],i*4);
  }
  const map=new T.DataTexture(pixels,n,n);
  map.magFilter=T.LinearFilter;map.needsUpdate=true;
  function bulb(x,y,z,scale,r,g,b){
    const light=new T.Sprite(new T.SpriteMaterial({
      color:new T.Color(r,g,b),blending:T.AdditiveBlending,transparent:true,map,
      depthWrite:false
    }));
    light.position.set(x,y,z);light.scale.setScalar(scale);parent.add(light);
    return light;
  }
  bulb(-3.903,-1.038,.039,1.663,6.75,4.47,2.91);
  bulb(6.56,.796,2.112,.702,6,.12,.015);
  bulb(6.56,.796,-2.112,.702,.08,4.42,1.1);
  const beacon=bulb(7.86,2.91,0,1.22,7,.17,.02);
  const marker=bulb(-.237,-1.131,.08,.921,6,.086,.01);
  return time=>{
    beacon.material.opacity=.17+.83*Math.pow(max(0,cos(time*5.8)),9);
    marker.material.opacity=.22+.78*Math.pow(max(0,-cos(time*5.8)),8);
  };
}
function markings(parent){
  if(!globalThis.document)return;
  const canvas=document.createElement('canvas');canvas.width=512;canvas.height=128;
  const c=canvas.getContext('2d');
  c.fillStyle='#d0d5cb';c.font='bold 114px Impact, sans-serif';c.fillText('07',12,109);
  c.font='bold 49px Arial';c.fillText('COASTAL',175,61);
  c.fillStyle='#e7b931';c.fillRect(179,75,242,6);
  c.fillStyle='#b3b6af';c.font='bold 23px Arial';c.fillText('AIR SUPPORT   /   41',178,110);
  const tex=new T.CanvasTexture(canvas);tex.colorSpace=T.SRGBColorSpace;
  const mat=new T.MeshStandardMaterial({map:tex,roughness:.51,transparent:true,opacity:.76,depthWrite:false});
  for(const l of [-1,1]){
    const sign=new T.Mesh(new T.PlaneGeometry(1.385,.346),mat);
    sign.position.set(.034,-.129,1.273*l);
    sign.rotation.order='YXZ';sign.rotation.y=l<0?PI:0;sign.rotation.x=.094;
    parent.add(sign);
  }
}

// Most haze sits near the flooded pavement. Airborne silhouettes lose
// contrast at greater distance, with a smooth transition to full fog.
function aerial(shader){
  shader.fragmentShader=shader.fragmentShader.replace('#include <fog_fragment>',
    T.ShaderChunk.fog_fragment.replace('fogDensity * fogDensity',
      'fogDensity * fogDensity * mix(.18,1.,smoothstep(46.,102.,vFogDepth))'));
}
function gulls(scene){
  const flock=new T.BufferGeometry();
  const points=new Float32Array(7*18*3);
  const vertices=new T.BufferAttribute(points,3).setUsage(T.DynamicDrawUsage);
  flock.setAttribute('position',vertices);
  const mesh=new T.Mesh(flock,new T.MeshBasicMaterial({side:T.DoubleSide,color:0x232c33}));
  mesh.material.onBeforeCompile=aerial;mesh.name='Gulls';mesh.frustumCulled=false;scene.add(mesh);
  return t=>{
    let j=0;
    for(let i=0;i<7;i++){
      const phase=i*13.41,orbit=t*.114+phase;
      const x=-12+12*sin(orbit)+i*2.6,y=18+sin(i*4)*2.1+sin(t*.9+i)*.43;
      const z=-43+i*.8-15*cos(orbit);
      const flap=sin(t*9.3+phase)*max(0,cos(t*.86+phase))*.31;
      for(const side of [-1,1]){
        const point=(out,h,d)=>[x+sin(orbit)*out*side+cos(orbit)*d,y+h,z-cos(orbit)*out*side+sin(orbit)*d];
        const a=point(0,0,.202),b=point(0,-.016,-.262),c=point(.417,.126+flap*.46,.029),
          d=point(.386,.113+flap*.46,-.111),e=point(.837,.068+flap,-.306);
        points.set([...a,...b,...c,...b,...d,...c,...c,...e,...d],j);j+=27;
      }
    }
    vertices.needsUpdate=true;
  };
}

export function createFlyover(scene){
  const heli=new T.Group();
  heli.name='Coastal 07';heli.rotation.order='YZX';scene.add(heli);
  fuselage(heli);markings(heli);
  const main=rotor(heli),tail=rotor(heli,true),lights=lamps(heli),birds=gulls(scene);
  const path=new T.CatmullRomCurve3([
    V(.6,15.43,-29.86),V(-9.15,17.23,-23.13),V(-21.1,20.85,-21.42),
    V(-38,23.4,-21),V(-52,30.6,-42),V(-44,36,-74),
    V(-17,36,-102),V(20,42,-139),V(44,51,-190),V(73,72,-297)
  ]);
  const length=path.getLength(),dir=V(),next=V();
  heli.traverse(part=>{if(part.material)part.material.onBeforeCompile=aerial});
  let epoch=performance.now()*.001;
  function update(time){
    birds(time);
    const t=max(0,time);
    // Slow departure from a hover keeps the aircraft clear of the gantry hook.
    const distance=t<1?.44*t+.255*t*t:.695+.95*(t-1)+.92*(t-1)**2;
    const u=min(1,distance/length);
    path.getPointAt(u,heli.position);
    heli.visible=u<.84;
    if(!heli.visible)return;
    path.getTangentAt(u,dir);path.getTangentAt(min(1,u+.017),next);
    const yaw=atan2(dir.z,-dir.x),delta=atan2(next.z,-next.x)-yaw;
    heli.position.y+=sin(t*1.46)*.102;
    heli.rotation.y=yaw;
    heli.rotation.z=.078-.176*dir.y+.012*sin(t*.9);
    heli.rotation.x=max(-.32,min(.32,delta*1.63))+.03*sin(t*1.87);
    // The menu gently oscillates the position clock. The motor keeps
    // turning forward at its own speed even while holding position.
    const motor=performance.now()*.001-epoch;
    main.rotation.y=-27.485*motor+.18;
    tail.rotation.y=127.15*motor;
    lights(motor);
  }
  function reset(){epoch=performance.now()*.001;update(0)}
  reset();
  return {update,reset,get position(){return heli.position}};
}
