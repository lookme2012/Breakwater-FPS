import * as T from 'three'
import {advance} from './props.js'
const {min,max,hypot,sin,cos}=Math
export const damp=(a,b,k,dt)=>b+(a-b)*Math.exp(-k*dt)
const clamp=T.MathUtils.clamp
const radius=.305
export function initPlayer(){
 return {position:new T.Vector3(0,1.64,19),velocity:new T.Vector3(),alive:true,yaw:0,pitch:.012,kick:0,recoil:0,kickX:0,hp:100,
   feet:0,ground:true,move:0,sprint:0,crouch:0,ads:0,air:0,slide:0,land:0,stride:0,step:0,tilt:0,lookX:0,lookY:0,
   burst:0,firingAge:1,adsTravel:0,recoilV:0,sideV:0,landV:0,crouchV:0,wall:0,emptyReload:false,hurtAge:10,hitSide:0,hitStrength:0,motion:true}
}
// Exact critical-damping solution. Recoil is a velocity impulse, independent of render rate.
function settle(p,x,v,w,dt){
 const b=p[v]+w*p[x],fall=Math.exp(-w*dt)
 p[x]=(p[x]+b*dt)*fall
 p[v]=(p[v]-b*w*dt)*fall
}
export function movePlayer(p,keys,world,dt,sound,ready){
 const f=+keys.has('KeyW')-keys.has('KeyS'),s=+keys.has('KeyD')-keys.has('KeyA')
 const aim=keys.has('aim')&&ready
 const low=keys.has('KeyC')||keys.has('ControlLeft')
 const run=f>0&&keys.has('ShiftLeft')&&!low&&!aim&&!keys.has('fire')
 p.slide=max(0,p.slide-dt)
 // Start rising at the previous stance velocity. A first-order lerp gives
 // maximum speed on the first frame and makes nearby cover appear to pop.
 const down=+(low||p.slide>0)
 p.crouch-=down
 settle(p,'crouch','crouchV',p.slide>0?24:down?16:12.8,dt)
 p.crouch+=down
 if(p.crouch<0||p.crouch>1){p.crouch=clamp(p.crouch,0,1);p.crouchV=0}
 p.sprint=damp(p.sprint,+run,13,dt)
 // Finite travel makes the sight settle on target even after an interrupted raise.
 p.adsTravel=clamp(p.adsTravel+dt*(aim?4.95:-6.72),0,1)
 p.ads=p.adsTravel*p.adsTravel*(3-2*p.adsTravel)
 settle(p,'recoil','recoilV',17+2*p.ads,dt)
 settle(p,'kickX','sideV',23,dt)
 settle(p,'land','landV',17,dt)
 p.kick=damp(p.kick,0,19,dt)
 p.tilt=damp(p.tilt,-s*.017+(p.slide>0?.06:0),9,dt)
 const heading=p.yaw
 let speed=(aim?2.42:run?7.4:4.52)*(1-p.crouch*.46)/max(1,hypot(s,f))
 const pos=p.position,vel=p.velocity
 if(p.slide<=0){
  const accel=p.ground?16:3.2
  vel.x=damp(vel.x,(cos(heading)*s-sin(heading)*f)*speed,accel,dt)
  vel.z=damp(vel.z,(-sin(heading)*s-cos(heading)*f)*speed,accel,dt)
 }else{
  vel.x*=Math.exp(-dt*1.8);vel.z*=Math.exp(-dt*1.8)
 }
 if(keys.delete('jump')&&p.ground){
   p.slide=0;p.ground=false;vel.y=6.85
 }
 const height=1.78-p.crouch*.64
 const near=(b)=>pos.x>b.minX-radius&&pos.x<b.maxX+radius&&pos.z>b.minZ-radius&&pos.z<b.maxZ+radius
 for(let axis of ['x','z']){
  const old=pos[axis]
  pos[axis]+=vel[axis]*dt
  for(const b of world.boxes){
    if(!near(b)||p.feet>=b.y1-.001||p.feet+height<=b.y0)continue
    if(p.ground&&p.feet+.21>=b.y1){p.feet=b.y1;continue}
    pos[axis]=old;vel[axis]=0;break
  }
 }
 pos.x=clamp(pos.x,world.bounds.minX+radius,world.bounds.maxX-radius)
 pos.z=clamp(pos.z,world.bounds.minZ+radius,world.bounds.maxZ-radius)
 vel.y-=18*dt
 let floor=0
 for(const b of world.boxes)if(near(b)&&b.y1<=p.feet+.01)floor=max(floor,b.y1)
 p.feet+=vel.y*dt
 if(p.feet<=floor){
  if(vel.y<-3){p.landV=min(5.2,-vel.y*.66);if(floor<.1)world.ripple?.(pos,.5);sound('land')}
  p.feet=floor;vel.y=0;p.ground=true
 }else p.ground=false
 const rate=hypot(vel.x,vel.z)
 p.move=damp(p.move,min(1,rate/4.3),15,dt)
 p.air=damp(p.air,+!p.ground,12,dt)
 const pace=rate/(1.54+.55*p.sprint-.34*p.crouch)
 if(p.ground&&rate>.22&&!p.slide){
  p.stride+=Math.PI*pace*dt
  if(p.stride>=p.step){
    p.step=p.stride+Math.PI
    if(p.feet<.1)world.ripple?.(pos,.21+p.sprint*.15)
    sound('step',null,p.crouch>.6?.45:1+p.sprint*.34)
  }
 }
 const bob=sin(p.stride*2)*p.move*(.014+.008*p.sprint)*(1-p.ads)*(1-p.air)*(1-min(1,p.slide*12))
 pos.y=p.feet+1.64-.63*p.crouch-p.land+bob
}
let lacquer=null
function canisterFinish(){
 if(lacquer||typeof document==='undefined')return lacquer
 const a=document.createElement('canvas')
 a.width=1024;a.height=336
 const c=a.getContext('2d'),gradient=c.createLinearGradient(0,0,0,336)
 gradient.addColorStop(0,'#212821');gradient.addColorStop(.14,'#596249')
 gradient.addColorStop(.51,'#46533d');gradient.addColorStop(.88,'#535942')
 gradient.addColorStop(1,'#1e281e');c.fillStyle=gradient;c.fillRect(0,0,1024,336)
 let seed=9821
 const rand=()=>((seed=(Math.imul(1664525,seed)+1013904223)>>>0)/4294967296)
 c.textAlign='center'
 for(let x=128;x<1024;x+=256){
   c.fillStyle='#efd186';c.font='900 40px Arial';c.fillText('K-06',x,122)
   c.font='bold 24px Arial';c.fillText('FRAG   /   07',x,180)
   c.font='bold 20px Consolas';c.fillText('LOT 6419-B',x,270)
   for(let i=0;i<20;i++)c.fillRect(x-48+i*5,281,1+rand()*3,13)
 }
 for(let i=0;i<16700;i++){
   const x=rand()*1024,y=rand()*336
   const metal=Math.min(y,336-y,Math.abs(y-74),Math.abs(y-140),Math.abs(y-235))<9
   c.fillStyle=rand()>.48?(metal?'#bab8a27f':'#bfbeaa35'):'#13171162'
   c.fillRect(x,y,rand()*(metal?9:4),rand()*3.4)
 }
 const map=new T.CanvasTexture(a);map.colorSpace=T.SRGBColorSpace;map.anisotropy=4
 lacquer=map
 return map
}
export function grenadeMesh(scene){
 const body=new T.Group()
 function part(geo,color,y,z=0,metalness=.5){
   const m=new T.Mesh(geo,new T.MeshStandardMaterial({color,metalness,roughness:.47}))
   m.position.set(0,y,z);body.add(m);m.castShadow=true
   return m
 }
 const ring=(a,b,h,y,color)=>part(new T.CylinderGeometry(a,b,h,40),color,y)
 const caseBody=ring(.039,.039,.079,0,0x415039)
 const coat=canisterFinish()
 if(coat){
   caseBody.material.map=coat
   caseBody.material.color.setHex(0xffffff);caseBody.material.metalness=.31
   caseBody.material.roughnessMap=coat;caseBody.material.roughness=.95
 }
 ring(.026,.039,.018,.048,0x343f31)
 ring(.039,.028,.016,-.046,0x414c3a)
 ring(.0396,.0396,.008,.024,0xeab046)
 for(const y of [-.038,-.016,.006,.038]){
   ring(.0405,.0405,.0023,y,0x263024)
   ring(.04035,.0407,.00078,y+.00123,0x8a896d)
 }
 for(const y of [.019,.029])ring(.0398,.0398,.00088,y,0x856633)
 ring(.021,.021,.006,.058,0x212923)
 ring(.018,.021,.003,.062,0x686758)
 part(new T.BoxGeometry(.026,.026,.047),0x302f28,.068)
 part(new T.BoxGeometry(.015,.006,.071),0x939389,.083,.013)
 part(new T.BoxGeometry(.015,.102,.005),0x565751,.034,.046).rotation.x=.05
 part(new T.CylinderGeometry(.005,.005,.032,10),0xac9d7f,.073,-.011).rotation.z=Math.PI/2
 scene.add(body);body.visible=false
 return body
}
const release=new T.Vector3(),gap=.058
function overlaps(p,world){
 if(p.y<gap)return 'ground'
 for(const b of world.boxes)if(p.x>b.minX-gap&&p.x<b.maxX+gap&&p.z>b.minZ-gap&&p.z<b.maxZ+gap&&p.y>b.y0-gap&&p.y<b.y1+gap)return b.kind||'solid'
 return ''
}
export function launchGrenade(g,camera,player,world){
 const {vel,mesh}=g,p=mesh.position
 camera.getWorldDirection(vel)
 // The throwing hand swings in from below and left. Sweep the entire release arc against cover.
 release.set(-.24,-.16,-.64).applyQuaternion(camera.quaternion)
 p.copy(player.position)
 for(let i=0;i<18;i++){
   p.addScaledVector(release,1/18)
   if(overlaps(p,world)){p.addScaledVector(release,-1/18);break}
 }
 vel.multiplyScalar(18.4).addScaledVector(release,-1.3).addScaledVector(player.velocity,.52)
 vel.y+=3.45
 mesh.quaternion.copy(camera.quaternion);mesh.rotateZ(-.63)
 g.spin=16;g.silent=0;g.still=false;g.fuse=1.97
 mesh.visible=p.distanceToSquared(player.position)>.07
 g.body=null;g.normal??=new T.Vector3()
 g.rolling=true;g.v=vel;g.p=p;g.eye=player.position
}
const contact=new T.Vector3()
export function stepGrenade(g,dt,world,sound){
 const {vel,mesh}=g,p=mesh.position
 g.fuse-=dt;g.silent-=dt
 if(g.still)return
 vel.multiplyScalar(Math.exp(-.044*dt))
 const hits=advance(world.boxes,g,dt,gap,.38,.74,12)
 if(hits){
  if(g.strikeSpeed>1.1&&g.silent<=0){
    sound('bounce',p,min(1,g.strikeSpeed*.3));g.silent=.075
    if(g.body){
      contact.copy(g.normal).multiplyScalar(-min(.53,g.strikeSpeed*.06))
      g.body.v.add(contact);g.body.rock.addScaledVector(contact,.49)
      g.body.active=true
    }
    if(p.y<.13)world.ripple?.(p,.38)
  }
  g.spin*=g.strikeSpeed>.75?-.61:Math.exp(-4.3*dt)
  if(g.landed&&!g.platform&&vel.lengthSq()<.008){g.still=true;vel.setScalar(0)}
 }
 if(!mesh.visible&&p.distanceToSquared(g.eye)>.076)mesh.visible=true
 mesh.rotateX(g.spin*dt);mesh.rotateZ(g.spin*dt*.43)
}
