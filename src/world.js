import {quarantine} from './quarantine.js'
import {yard} from './yards.js'
import {op,stage,zombies} from './operations.js'
import * as T from 'three'
import {builder,canvasMap} from './terrain.js'
import {createWeather} from './weather.js'
import {createProps} from './props.js'

export async function buildWorld(render,progress=()=>{}){
 const w=await builder(render,progress)
 const {scene,box:B,pipe:P,solid,model,material:M,r,v,bake}=w
 const pi=Math.PI,half=pi/2
 const cement=M('wall',0xc2bab0,.89,.015),slab=M('panels',0xada9a1,.83,.015),wash=M('wall',0xf4e8ce)
 const dark=M('paint',0x303b3d,.57,.47),steel=M('rust',0x959487,.49,.48),galv=M('paint',0xdedacc,.38,.52)
 const orange=M('rust',0xff6625,.63,.23),yellow=M('paint',0xffb12c,.47,.23),stripe=M('wall',0xc73f20,.64,.08)
 const iron=M('',0x252a2a,.58,.48),black=M('',0x121719,.71,.11),silver=M('',0xb7bdba,.34,.58)
 const red=M('sheet',0xe85822,.66,.29),navy=M('sheet',0x40667a,.57,.34),white=M('sheet',0xdbd7c5,.56,.21)
 const green=M('sheet',0x586d64,.63,.21),glass=M('',0x19343d,.15,.6)
 const whiteHot=new T.MeshBasicMaterial({color:new T.Color(5,3.1,1.4)})
 const signal=new T.MeshBasicMaterial({color:new T.Color(5,.16,.02)})
 const blueHot=new T.MeshBasicMaterial({color:new T.Color(.55,2.4,3.3)})
 const signMats=new Map()
 function sign(text,x,y,z,width,height,rot=0,color='#ebe6d2',bg='',distress=true,incline=0){
  const id=[text,color,bg,distress].join()
  if(!signMats.has(id)){
   let map=canvasMap(768,384,(c,a,b)=>{
    if(bg){c.fillStyle=bg;c.fillRect(0,0,a,b)}
    c.fillStyle=color
    if(text==='//'){
     for(let i=-3;i<12;i++){c.beginPath();c.moveTo(84*i,b);c.lineTo(84*i+40,b);c.lineTo(84*i+165,0);c.lineTo(84*i+125,0);c.fill()}
    }else{
     c.textAlign='center';c.textBaseline='middle';c.font='364px Impact, Arial Black'
     c.translate(a/2,b*.52);c.scale(a*.94/c.measureText(text).width,1.11);c.fillText(text,0,0);c.resetTransform()
    }
    if(distress){
     c.globalCompositeOperation='destination-out'
     for(let i=0;i<6000;i++){c.globalAlpha=r()*.9;c.fillRect(r()*a,r()*b,r()*4,r()*6)}
    }
   })
   signMats.set(id,new T.MeshStandardMaterial({map,roughness:.71,transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1}))
  }
  bake(new T.PlaneGeometry(width,height).rotateX(incline).rotateY(rot).translate(x,y,z),signMats.get(id))
 }
 const spot=canvasMap(128,128,c=>{
  const g=c.createRadialGradient(64,64,0,64,64,64)
  for(let [n,a] of [[0,1],[.08,.75],[.26,.25],[.6,.056],[1,0]])g.addColorStop(n,'rgba(255,255,255,'+a+')')
  c.fillStyle=g;c.fillRect(0,0,128,128)
 })
 function glow(x,y,z,size,col=0xff9141,opacity=.48){
   let s=new T.Sprite(new T.SpriteMaterial({map:spot,color:col,opacity,blending:T.AdditiveBlending,depthWrite:false,transparent:true}))
   s.position.set(x,y,z);s.scale.setScalar(size);scene.add(s);return s
 }
 const ao=new T.MeshBasicMaterial({color:0x090706,map:spot,transparent:true,depthWrite:false,opacity:.87})
 ao.userData.layer=1
 const props=createProps(w,render.camera,ao,M('',0x534f44,.93,.05))
 function shadow(x,z,a,b){
  bake(new T.PlaneGeometry(a*2.2,b*2.2).rotateX(-half).translate(x,.012,z),ao)
 }
 function block(m,x,y,z,a,b,c,type='concrete',tile=4){
  B(m,x,y,z,a,b,c,tile);solid(x,y,z,a,b,c,type)
  if(y-b/2<.1)shadow(x,z,a+.6,c+1)
 }
 function rail(x,y,z,X,Z,m=yellow,h=1.08){
  const n=Math.ceil(Math.hypot(X-x,Z-z)/1.75)
  for(let i=0;i<=n;i++){
   let xx=x+(X-x)*i/n,zz=z+(Z-z)*i/n
   P(m,xx,y,zz,xx,y+h,zz,.033)
  }
  for(let dy of [.5,h])P(m,x,y+dy,z,X,y+dy,Z,.033)
  P(iron,x,y+.09,z,X,y+.09,Z,.061)
 }
 function wire(x,y,z,X,Y,Z,dip,rad=.025,m=black){
   let prev=[x,y,z]
   for(let i=1;i<=18;i++){
    let a=i/18,next=[x+(X-x)*a,y+(Y-y)*a-4*dip*a*(1-a),z+(Z-z)*a]
    P(m,...prev,...next,rad,5);prev=next
   }
 }
 function flood(x,y,z,wide=1.6){
  B(dark,x,y,z,wide,.28,.33)
  B(whiteHot,x,y-.035,z+.175,wide*.89,.112,.044)
  glow(x,y-.04,z+.29,wide*1.55)
 }
 function container(x,z,m,side=false,y=0){
  const a=side?6.14:2.54,b=side?2.54:6.14,t=side?half:0
  block(m,x,y+1.31,z,a,2.6,b,'metal',2.57)
  const border=m===red?stripe:m===white?steel:dark
  for(const sign of [-1,1]){
   for(const h of [.095,2.55]){
    B(border,x,y+h,z+sign*b*.5,a+.08,.16,.077)
    B(border,x+sign*a*.5,y+h,z,.077,.16,b+.08)
   }
   for(const edge of [-1,1]){
    let xx=x+sign*a/2,zz=z+edge*b/2
    B(border,xx,y+1.3,zz,.134,2.58,.134)
    for(const dy of [.12,2.49]){
     B(iron,xx,y+dy,zz,.183,.22,.18)
     B(black,xx,y+dy,zz+edge*.094,.08,.073,.01)
    }
   }
  }
  for(let k of [-1,1]){
   let xx=x+k*(side?a/2:0),zz=z+k*(side?0:b/2)
   for(let j of [-1.04,-.24,.24,1.04]){
    const X=xx+(side?k*.077:j),Z=zz+(side?j:k*.077)
    P(steel,X,y+.12,Z,X,y+2.47,Z,.032)
    for(let dy of [.26,.92,1.77,2.39])B(iron,X,y+dy,Z,side?.085:.17,.074,side?.17:.085)
    P(silver,X,y+.85,Z,X+(side?0:Math.sign(j)*.32),y+.85,Z+(side?Math.sign(j)*.32:0),.03)
   }
   B(iron,xx+(side?k*.02:0),y+1.31,zz+(side?0:k*.02),.052,2.34,.052)
  }
  sign(m===navy?'NX-16':m===red?'BX•42':m===green?'R-04':'DX/71',x+(side?-1.71:.6),y+2.01,z+b/2+.025,side?1.78:.59,side?.45:.204,0,'#adaea2')
  sign('TARE   02 240',x+(side?1.41:-.66),y+1.39,z+b/2+.025,.66,.128)
  sign('!',x+(side?-2.56:.74),y+.52,z+b/2+.028,.17,.24,0,'#252422','#eba337',false)
  if(!side)for(let s of [-1,1])sign('NORVIK',x+s*(a*.5+.023),y+1.66,z,2.98,.625,s*half,'#b7b6a8')
 }
 function stack(x,z,n=3,duo=false){
   let a=duo?2.03:1.016,d=1.19
   solid(x,.068,z,a,.136,d)
   shadow(x,z,a+.64,d+.65)
   for(let i=0;i<6;i++)B(steel,x,.115,z+(.5-i/5)*1.02,a,.05,.16,1)
   for(let k of [-.41,0,.41])B(steel,x+a*k,.046,z,.105,.094,d,1)
   const crates=[]
   for(let j=0;j<n;j++)for(let k of [-1,1])for(let i=0;i<1+duo;i++){
    crates.push(model('old_military_crate',x+(duo?(i-.5)*1.005:0),.14+j*.368,z+k*.292,r()*.059-.03,1.22))
   }
   w.cover(solid(x,.136+n*.184,z,a,n*.368,d),'old_military_crate',crates)
 }
 function drum(x,z){
  props.drum(x,z,r()*6.28)
 }
 function barrier(x,z,dir=false){
  const reverse=x>1.1||z< -10
  const cast=model('concrete_road_barrier_02',x+(dir&&reverse?-.09:0),0,z+(!dir&&reverse?-.09:0),(dir?half:0)+(reverse?pi:0),1.85,1.04,1.31)
  w.cover(solid(x,.536,z,dir?.58:2.86,1.07,dir?2.86:.58,'concrete'),'concrete_road_barrier_02',[cast])
  shadow(x,z,dir?1.17:3.15,dir?3.15:1.17)
  if(!dir){
    const tilt=reverse?-.26:-.102,face=z+(reverse?.027:.168)
    if(z>4||z< -12)sign('//',x,.855,face,2.41,.145,0,'#1a1918','#e99f33',true,tilt)
    else for(let d of [-1.04,1.04])sign('//',x+d,.846,face+.002,.36,.135,0,'#13181c','#cec3a2',true,tilt)
  }
 }
 function gate(x,z,width=4.3){
  B(black,x,1.82,z,width+.32,3.65,.19)
  for(let i=0;i<27;i++)B(i%3===0?steel:dark,x,.07+i*.128,z+.117,width,.116,.087)
  for(let t of [-1,1]){
    B(orange,x+t*(width/2+.175),1.87,z+.133,.172,3.75,.19)
    P(yellow,x+t*(width/2+.36),0,z+.41,x+t*(width/2+.36),1.15,z+.41,.095)
  }
  B(steel,x,3.71,z+.26,width+.7,.21,.81)
  flood(x,3.48,z+.33,2.3)
  sign('KEEP   CLEAR',x,1.9,z+.172,1.4,.19,0,'#dfdbcf')
 }
 function hall(x,z,width,depth,height,code,m,accent){
  const front=z+depth/2,left=x-width/2,right=x+width/2
  block(cement,x,2,z,width,4,depth)
  block(m,x,(height+4)/2,z,width+.08,height-4,depth+.08,'metal',2.8)
  B(steel,x,height,z,width+.6,.29,depth+.47)
  B(dark,x,4.17,z,width+.4,.28,depth+.32)
  const cx=left+2.21
  B(accent,cx,height/2,front+.096,3.85,height-.22,.17)
  sign(code,cx,height*.66,front+.192,3.06,Math.min(height*.46,4.85))
  sign('TURBINE   HALL',cx,2.76,front+.192,2.66,.4)
  sign('//',cx,.78,front+.197,3.82,.29,0,'#191e20','#eda72a')
  gate(x+2.05,front+.16,Math.min(width*.45,5.1))
  for(let i=0;i<width-5.8;i+=1.29){
   const X=left+5.13+i
   B(iron,X,height-1.83,front+.08,1.3,1.93,.14)
   for(let j of [-.415,.415]){
    B(r()>.89?whiteHot:glass,X,height-1.78+j,front+.16,1.166,.76,.028)
   }
  }
  for(const s of [-1,1]){
   let xx=x+s*width/2
   for(let i=0;i<depth;i+=2.6){
    const zz=front-i
    B(steel,xx,2.03,zz,.33,4.07,.23)
    B(dark,xx,height-1.98,zz,.28,3.95,.153)
    if(i<depth-2.42){
     B(iron,xx,height-1.83,zz-1.3,.28,1.9,2.37)
     for(let j of [-1.87,-.73])B(glass,xx+s*.154,height-1.83,zz+j,.039,1.59,1.06)
    }
   }
   for(let h of [1.18,1.61,3.34]){
    let coating=h===1.18?orange:steel
    P(coating,xx+s*.31,h,front-.24,xx+s*.31,h,front-depth,.125,12)
    const joint=new T.TorusGeometry(.31,.125,9,12,half).rotateX(half)
    if(s<0)joint.rotateY(-half)
    bake(joint.translate(xx,h,front-.24),coating)
    P(dark,xx,h,front+.07,xx-s*.1,h,front+.07,.17,14)
    for(let j=0;j<depth;j+=2.6)P(iron,xx+s*.31,h,front-j,xx+s*.31,h,front-j-.089,.166,12)
   }
   solid(xx,1.74,z,.85,3.48,depth)
   rail(xx,height+.15,z-depth/2,xx,front,steel)
  }
  B(dark,x,4.05,front+.57,width+.54,.17,1.41)
  rail(left,4.12,front+1.22,right,front+1.22)
  for(let a=left+.24;a<right;a+=2.5)P(iron,a,3.32,front+.1,a,4,front+1.1,.064)
  for(let t of [-1,1]){
   let xx=right-.51+t*.29
   P(yellow,xx,.62,front+1.27,xx,height+1.14,front+1.27,.036)
  }
  for(let i=.68;i<height+1.17;i+=.32)P(steel,right-.82,i,front+1.27,right-.19,i,front+1.27,.024)
  rail(left,height+.14,front,right,front,orange)
  for(let i=0;i<3;i++){
   B(dark,x+i*1.81,height+.61,z,1.64,1.04,2.55)
   for(let j=0;j<7;j++)B(steel,x+i*1.81,height+.27+j*.113,z+1.29,1.49,.045,.05)
  }
  for(let X of [left+.37,right-1]){
   P(steel,X,height,front,X,height+2,front,.05)
   B(signal,X,height+2,front,.185,.18,.18)
   glow(X,height+2.19,front,1.74,0xff3511)
  }
 }
 w.stage=stage
 if(stage)(stage===4?quarantine:yard)(w,{sign,shadow,glow,wire,rail,block,stack,container,hall,barrier,drum,flood,cement,slab,wash,dark,steel,galv,orange,yellow,stripe,iron,black,silver,red,navy,white,green,glass,whiteHot,signal,blueHot})
 else{
 hall(13.8,-2.9,15.4,12.8,10.8,'02',navy,stripe)
 hall(-15.5,-19,13,9.5,8.4,'01',white,dark)
 hall(14.9,-32.4,15,9.9,8.2,'03',green,stripe)
 hall(-18.8,15.5,10.3,13,7.5,'04',white,dark)
 // Service annexes and blast walls.
 for(let [x,z,h,a,b] of [[-21.2,-1.4,4.28,5.9,12],[-6.4,-32.8,4.8,9.3,6.8],[19.3,19.4,4.8,10.8,8.2]]){
  block(slab,x,h/2,z,a,h,b)
  B(dark,x,h,z,a+.3,.21,b+.3)
  rail(x-a/2,h,z+b/2,x+a/2,z+b/2)
  for(let off of [-a*.37,a*.37])P(orange,x+off,0,z+b/2+.14,x+off,h,z+b/2+.14,.108)
  flood(x,h-.56,z+b/2+.24)
 }
 // Maintenance gantry across the apron
 for(let x of [-17.5,-8.2]){
  for(let z of [-7,-3.6]){
   block(cement,x,.535,z,1.28,1.07,1.28)
   block(orange,x,6.89,z,.71,11.64,.72,'metal')
   for(let h of [1.32,4.45,10.25,12.58])B(steel,x,h,z,.89,.23,.87)
   P(orange,x,8.5,z,x+(x<-10?2.8:-2.8),12.3,z,.202)
  }
  for(let j of [0,1,2]){
    P(orange,x,1.2+j*3.6,-7,x,4.8+j*3.6,-3.6,.113)
    P(orange,x,1.2+j*3.6,-3.6,x,4.8+j*3.6,-7,.113)
  }
  B(steel,x,12.59,-5.3,1.3,.74,5.4)
 }
 for(let z of [-6.84,-3.76]){
  B(orange,-10,13.55,z,25.85,1.26,.62)
  for(let x=-22.75;x<1.92;x+=1.22){
   B(stripe,x,13.53,z,.099,1.36,.711)
   P(orange,x,14,z,x+.61,15.65,z,.059)
   P(orange,x+1.22,14,z,x+.61,15.65,z,.059)
  }
  B(orange,-10,15.66,z,25.92,.233,.32)
 }
 rail(-22.9,14.2,-3.39,2.93,-3.39,iron)
 B(dark,-10,12.91,-5.33,25.86,.16,4.1)
 sign('NORD  //  18 T',-11.24,13.61,-3.38,4.38,.72)
 sign('//',1.68,13.59,-3.4,2.4,.94,0,'#1f1c18','#e99b23')
 B(yellow,-8.8,11.87,-3.71,2.06,2.08,2.42)
 B(glass,-8.8,12.04,-2.47,1.9,1.35,.055)
 B(glass,-7.757,12.04,-3.71,.087,1.35,1.89)
 for(let x of [-9.04,-8.31])B(iron,x,12,-2.42,.077,1.8,.08)
 flood(-8.8,10.76,-2.43)
 for(let x of [-4.55,-3.91])for(let z of [-5.94,-4.64])P(iron,x,13,z,-4.23,7.92,-5.26,.038)
 B(orange,-4.23,7.86,-5.3,.65,.81,.52)
 sign('//',-4.23,7.88,-5.03,.61,.48,0,'#171614','#efa824')
 bake(new T.TorusGeometry(.27,.079,8,18,5).rotateZ(2.44).translate(-4.23,7.32,-5.3),steel)
 for(let x of [-22.85,2.86]){
  B(signal,x,15.91,-3.7,.22,.23,.22);glow(x,16.1,-3.7,2.05,0xff3b12)
 }
 // Pipe bridge and transmission masts
 for(let x of [-7.1,6.1]){
  block(cement,x,2.8,-20.8,.81,5.6,1.67)
  P(steel,x,3.13,-20.14,x-Math.sign(x)*2.34,5.58,-20.14,.16)
 }
 for(let j=0;j<3;j++){
  let z=-20.7+(j-1)*.85
  P(j===1?orange:steel,-17,6.1,z,20,6.1,z,.369,16)
  for(let x=-10;x<20;x+=3)P(dark,x,6.1,z,x+.14,6.1,z,.414,12)
 }
 B(dark,.1,5.51,-20.77,27,.31,3.1)
 solid(.1,6,-20.77,27,1.24,3.1)
 rail(-12,5.7,-19.16,14,-19.16)
 sign('▼ 5.2 M',0,5.54,-19.15,2,.45,0,'#17171a','#ecc04a')
 for(let j=0;j<3;j++){
  wire(-21,12+j*.42,14,6.45,12.13+j*.46,2.97,2.54+j*.14)
  wire(-21,12+j*.42,14,-17.54,14.1+j*.42,-3.44,1.35)
 }
 P(steel,-21,0,14,-21,14,14,.157)
 for(let x of [-33,29,51]){
  let z=x<0?-38:x===29?-51:10
  for(let i=0;i<9;i++){
   const y=i*3.62,a=2.54-i*.236,b=a-.236
   for(let s of [-1,1])for(let t of [-1,1]){
    P(iron,x+s*a,y,z+t*a,x+s*b,y+3.62,z+t*b,.118)
    P(iron,x+s*a,y,z+t*a,x-s*b,y+3.62,z+t*b,.066)
    P(iron,x+s*a,y,z+t*a,x+s*b,y+3.62,z-t*b,.064)
   }
  }
  for(let y of [24,28,32]){
   P(steel,x-5.4,y,z,x+5.4,y,z,.174)
   for(let s of [-1,1]){
    P(steel,x+s*.7,y-2.4,z,x+s*5.4,y,z,.133)
    if(x===29)wire(x+s*5.4,y,z,51+s*5.4,y,10,4.1,.041)
   }
  }
 }
 }
 for(let x of [-24.4,24.4]){
  block(slab,x,.73,-6,.84,1.46,62)
  rail(x,1.46,-36,x,24,steel)
  for(let i=0;i<5;i++)model('rock_face_01',x*1.39,-3,-39+i*19,-Math.sign(x)*half,4.75,3.6+r()*4.6,4.1)
 }
 for(let z of [-36.4,24.4]){
  block(cement,0,.58,z,49,1.16,.8)
  rail(-24,1.17,z,24,z,orange)
 }
 for(let x of [-43,46])model('rock_face_01',x,-7,-67,0,6,4+r()*2,6)
 for(let x of [-23,0,24])model('rock_face_01',x,stage===2?-12:-5,stage===2?58:47,-pi,7,6+r()*4,5)
 if(stage===2){
   for(const i of [-21.7,-10.5]){
     block(dark,i,2.73,23.57,.4,5.46,.44,'metal')
     B(yellow,i,1.41,23.57,.46,2.82,.51)
     B(signal,i,5.58,23.57,.18,.27,.18)
     glow(i,5.6,23.57,2.23,0xff4623)
     wire(i,5.37,23.58,-23.85,2.54,15,.76)
   }
   B(dark,-16.1,5.04,23.57,11.5,.78,.34)
   sign('SOUTH  GATE   /   03',-16.1,5.04,23.38,4.48,.43,pi,'#f4ddb9')
   for(let i of [-19.88,-12.32])sign('//',i,5.04,23.38,2.51,.55,pi,'#191b1a','#f2ad38')
 }
 if(!stage){
 // Three approaches from the landing pad to the relay
 container(-6.93,11.23,red)
 container(-9.61,11.23,navy)
 container(9,10.32,navy,true)
 container(-9.49,1.71,green,true)
 container(-9.6,1.71,white,true,2.64)
 container(-15.1,-9.63,red,true)
 container(-3.98,-8.13,navy)
 container(11.49,-15.78,red,true)
 container(20.44,-19.03,white)
 container(-14.52,-28.55,navy)
 container(4.25,-32.17,green)
 container(-17.25,-33.39,red,true)
 container(20,6.83,green,true)
 for(const [x,z,n,d] of [[-4.19,13.13,3,true],[-4.64,11.75,2],[-5.42,15.17,2],[5.02,9.28,3],[-12.53,6.8,4,true],[8.04,4.36,3,true],[12.6,4.84,2],[-8.13,-9.87,3],[10.58,-13.67,3,true],[-2.75,-26,3,true],[-19.4,-21,4],[13.95,-23,3,true]])stack(x,z,n,d)
 for(let [x,z] of [[-3.68,14.36],[-4.47,14.58],[-3.8,15.09],[3.65,9.44],[4.48,10.45],[6.2,8.23],[-6,3.16],[-5.5,2.31],[-1.84,-7.94],[2.68,-12.3],[2.22,-13.16],[17,3.95],[-18,-24],[10.54,-12.5],[-8.51,-8.44],[11.63,11.99]])drum(x,z)
 for(let data of [[-2.41,6.41],[2.73,10.87],[3.28,-1.7],[.31,-1.7],[-6.32,-12.3],[4.42,-10.56],[-1,-22],[-20,-10],[-10.1,-25.34],[17,-13.3,true]])barrier(...data)
 }
 // Relay cabinet with cooling fins, displays and aerials
 block(dark,1.1,1.08,-16.41,2.4,2.16,1.17,'metal')
 B(orange,1.1,1.06,-15.81,2.34,2.03,.04)
 B(black,.76,1.27,-15.76,1.29,.87,.13)
 const lcd=canvasMap(512,320,(c,a,b)=>{
  c.fillStyle='#073846';c.fillRect(0,0,a,b)
  c.fillStyle='#115866'
  for(let j=0;j<32;j++)c.fillRect(0,j*10,a,1)
  for(let j=0;j<52;j++)c.fillRect(j*10,0,1,b)
  c.fillStyle='#5bfaf8'
  c.font='bold 24px Consolas';c.fillText('UPLINK   |   RX-07',27,47)
  c.font='bold 18px Consolas';c.fillText('FREQUENCY      156.71 MHz',27,274)
  c.fillText('RSSI  -64 dBm       '+op.time+':20',27,300)
  c.strokeStyle='#8cf7ff';c.lineWidth=3;c.strokeRect(25,68,457,168);c.beginPath()
  for(let i=0;i<455;i++)c.lineTo(i+26,152+Math.sin(i*.17)*Math.sin(i*.031)*62+r()*7)
  c.stroke()
 })
 const screen=new T.Mesh(new T.PlaneGeometry(1.17,.74),new T.MeshBasicMaterial({map:lcd}))
 screen.position.set(.76,1.27,-15.668);scene.add(screen)
 for(let i=0;i<6;i++)B(i===0?signal:dark,.27+i*.186,.684,-15.71,.126,.097,.068)
 for(let j=0;j<8;j++)B(steel,1.88,.79+j*.11,-15.762,.51,.057,.12)
 for(let x of [.23,1.98]){
   P(steel,x,2.12,-16.55,x,4.62,-16.55,.055)
   P(iron,x,4.52,-16.55,x,6.77,-16.55,.016)
 }
 sign('LINK   /   07',.77,1.94,-15.75,1.15,.21)
 sign('RELAY',1.1,1.48,-17.013,1.66,.43,pi)
 w.relay=v(1.1,1.3,-15.59);w.exit=v(op.exit[0],.05,op.exit[1])
 w.controls=[...op.controls.map(([x,z])=>v(x,1.29,z+.22)),w.relay]
 const beacon=glow(.76,1.35,-15.54,2.21,0x53ddff)
 w.beacon=beacon
 const pad=new T.Mesh(new T.RingGeometry(2.1,2.19,64),new T.MeshBasicMaterial({color:0xffbf43}))
 pad.rotation.x=-half;pad.position.copy(w.exit);pad.layers.set(1);scene.add(pad);w.pad=pad;pad.visible=false
 // Small grounded detail
 for(let k=0;k<21;k++){
  const x=r()<.5?-5.16:5.17,z=-34+r()*56
  B(black,x,.013,z,.41,.016,.75)
  for(let i=0;i<11;i++)B(steel,x,.026,z-.345+i*.068,.412,.017,.035)
 }
 for(let k=0;k<630;k++){
  const x=(r()<.5?-1:1)*(1.85+r()**.53*12),z=-31+r()*49
  const d=.018+r()**2*.116
  props.stone(x,z,d,r()*6)
 }
 let redLamp
 if(zombies){
   const locations=[[-4.62,14.78],[6.24,-4.86],[-5.83,-22.17]]
   for(const [x,z] of locations){
     P(iron,x,.07,z,x,2.46,z,.042)
     B(steel,x,.08,z,.41,.15,.41)
     B(black,x,2.41,z,.26,.12,.26)
     P(signal,x,2.47,z,x,2.7,z,.099)
     B(iron,x,2.7,z,.23,.048,.23)
     solid(x,1.32,z,.15,2.64,.15)
     glow(x,2.57,z,1.87,0xff2b15,.85)
     const lamp=new T.PointLight(0xff3c20,32,9,1.8)
     lamp.position.set(x,2.59,z+.19);scene.add(lamp)
     if(!redLamp)redLamp=lamp
   }
 }
 const weather=createWeather(w)
 w.finish()
 props.finish()
 const sparks=new Float32Array(480*3)
 for(let i=0;i<sparks.length;i+=3){sparks[i]=r()*44-22;sparks[i+1]=r()*12;sparks[i+2]=19-r()*47}
 let a=new T.BufferGeometry();a.setAttribute('position',new T.BufferAttribute(sparks,3))
 let sp=new T.Points(a,new T.PointsMaterial({color:0xffcd83,size:.03,opacity:.67,map:spot,transparent:true,blending:T.AdditiveBlending,depthWrite:false}))
 scene.add(sp)
 w.animate=t=>{
   weather(t)
   if(redLamp)redLamp.intensity=24+19*Math.pow(.5+.5*Math.sin(t*3.6),2)
   sp.position.x=Math.sin(t*.4)*1.6
   sp.position.y=Math.sin(t*.8)*.56
   beacon.material.opacity=.34+.15*Math.sin(t*4)
 }
 return w
}
