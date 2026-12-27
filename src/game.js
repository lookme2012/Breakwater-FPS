import * as T from 'three'
import {createWeapon} from './weapon.js'
import {createEnemies} from './enemies.js'
import {createEffects} from './fx.js'
import {createAudio} from './audio.js'
import {createFlyover} from './flyover.js'
import {initPlayer,movePlayer,grenadeMesh,launchGrenade,stepGrenade} from './physics.js'
const {min,max,sin,cos,hypot,random}=Math,clamp=T.MathUtils.clamp
const vec=()=>new T.Vector3()
import {op,survival,zombies} from './operations.js'
import {director} from './director.js'
export const phases=op.stages
export function newGame(render,world,config,events) {
 const {scene,camera,gun,view}=render,keys=new Set(),player=initPlayer()
 const audio=createAudio(zombies),weapon=createWeapon(gun,view),fx=createEffects(scene,camera,world,(name,p,gain)=>audio.play(name,p,0,gain)),chopper=createFlyover(scene)
 const g={player,keys,audio,config,world,render}
 const grenades=[0,1,2].map(()=>({mesh:grenadeMesh(scene),vel:vec(),fuse:0}))
 const soundRay=vec()
 const sound=(name,pos,gain=1)=>{
  let occluded=false
  if(pos&&(name==='groan'||name==='claw'||name==='enemy'||name==='boom'||name==='bounce'||name==='step'||name==='drum')){
   const d=soundRay.subVectors(pos,player.position).length()
   occluded=d>.85&&world.ray(player.position,soundRay.normalize(),d)<d-(name==='drum'?.64:.18)
  }
  audio.play(name,pos,0,gain,occluded)
 }
 world.drumContact=(p,strength)=>sound('drum',p,strength)
 function strike(point,dir,kind,scale=1){
   fx.impact(point,dir,kind)
   if(point.distanceToSquared(player.position)<625)
     sound(kind==='metal'?'ping':kind==='ground'?'splash':'chip',point,scale)
 }
 const enemies=createEnemies(scene,world,{
   sound,damage,tracer(start,end,dir,material,nearest){
     fx.tracer(start,end)
     if(material&&end.distanceToSquared(player.position)<625)strike(end,dir,material,.8)
     const proximity=nearest.distanceTo(player.position)
     if(proximity<1.6&&random()<.3)sound('whiz',nearest)
     if(proximity>.42&&proximity<1.18){
       const side=(nearest.x-player.position.x)*cos(player.yaw)-(nearest.z-player.position.z)*sin(player.yaw)
       g.flyby=clamp(g.flyby+(1.18-proximity)*Math.sign(side)*.006,-.006,.006)
     }
   },kill(pos,head){
     g.kills++;g.heads+=+head;g.streak=g.time-g.lastKill<3.2?g.streak+1:1;g.lastKill=g.time
     const reward=(head?150:100)+25*(g.streak-1)
     g.score+=reward;g.reserve=min(210,g.reserve+12)
     g.toast=(head?'精准爆头':zombies?'清除感染者':'击倒敌军')+(g.streak>1?'  ×'+g.streak:'')+'    +'+reward
     g.toastLife=1.23;g.hit=.23;g.lethal=true;sound('kill')
   }
 })
 g.enemies=enemies
 const flow=director(g,sound)
 function clear(){
  keys.clear();Object.assign(player,initPlayer())
  world.resetProps?.();enemies.reset();fx.reset();chopper.reset();render.illuminate(world,2)
  for(let gr of grenades){gr.mesh.visible=false;gr.fuse=0}
  Object.assign(g,{time:0,ammo:30,reserve:150,kills:0,heads:0,shots:0,hits:0,streak:0,score:0,grenades:3,
   won:false,control:0,guard:0,inside:false,phase:0,wave:0,delay:0,progress:0,hold:false,hit:0,lethal:false,cooldown:0,throwing:0,reload:0,queuedAction:null,queuedShot:0,burst:0,lastShot:-1,changedMag:false,
   lastKill:-5,damageTime:-10,source:null,flyby:0,toastLife:0,shudder:0,flash:0,objective:null,banner:0,extraction:0,ended:false})
  world.pad.visible=false
  world.beacon.visible=!survival&&!op.controls.length
  world.controlState?.(false,0)
  flow.reset()
  world.animate(0);chopper.update(0)
  cam()
  weapon.update(0,player)
 }
 function damage(value,source){
   if(!player.alive||g.ended)return
   player.hp=max(0,player.hp-value*(1-.06*g.perks[1])*[.53,.9,1.3][config.level])
   g.damageTime=g.time;g.source=source.clone();g.shudder=min(.010,g.shudder+.0067)
   const side=Math.atan2(source.x-player.position.x,player.position.z-source.z)+player.yaw
   player.hitSide=sin(side);player.hitStrength=min(1,value*.09)
   sound('hurt')
   if(player.hp<=0){player.alive=false;finish(false)}
 }
 function finish(won){
   if(g.ended)return
   g.ended=true
   g.won=won
   if(won)g.score+=500+Math.round(max(0,180-g.elapsed)*2)
   events.end(won);keys.clear()
   sound(won?'success':'fail')
 }
 function cam(){
   const p=player,h=config.motion?g.shudder:0
   const motion=+config.motion,breath=g.time*2.54
   const stride=p.move*(1-p.air)*(1-p.ads*.84)*(1-min(1,p.slide*13))*motion
   const pulse=motion*Math.exp(-27*(g.time-g.lastShot))*(1-.47*p.ads)
   const tilt=pulse*.0028*sin(.54*g.burst+.5)+motion*(g.flyby+p.tilt+p.kickX*.6+sin(breath+.35)*.00087)+sin(p.stride)*stride*.008
   const pitch=motion*(sin(breath)*.00138*(1-.58*p.ads)-p.land*.032)+stride*.0029*sin(2*p.stride-.88)
   const yaw=motion*(cos(breath*.57)*.00105*(1-.63*p.ads))+stride*.0028*cos(p.stride-.76)
   camera.position.copy(p.position)
   camera.rotation.set(clamp(p.pitch+p.recoil+pitch+h*sin(g.time*88),-1.49,1.49),p.yaw+p.kickX+yaw+h*cos(g.time*61),tilt,'YXZ')
   const fov=config.fov*(1-p.ads*.39)+p.sprint*6+pulse*.38
   if(camera.fov!==fov){camera.fov=fov;camera.updateProjectionMatrix()}
   camera.updateMatrixWorld()
 }
 function look(dx,dy){
   const p=player,s=config.sensitivity*.00205*(1-p.ads*.47)
   dx*=s;dy*=s
   p.yaw-=dx;p.pitch=clamp(p.pitch-dy,-1.45,1.45)
   p.lookX+=dx;p.lookY+=dy
 }
 function action(code){
   flow.action(code)
   if(code==='Space')keys.add('jump')
   if((code==='KeyC'||code==='ControlLeft')&&player.sprint>.62&&player.ground){
    player.slide=.65;player.velocity.multiplyScalar(1.3)
   }
   if(g.throwing||g.reload){
     if((g.reload>.91&&code==='KeyG')||(g.throwing>.77&&code==='KeyR'))g.queuedAction=code
     return
   }
   if(code==='KeyG'&&g.grenades&&grenades.some(k=>k.fuse<=0)){g.throwing=.001;g.grenades--;sound('throw')}
   if(code==='KeyR'&&g.ammo<30&&g.reserve){
     player.emptyReload=g.ammo===0;g.changedMag=false;g.reload=.001
     sound(player.emptyReload?'reload':'swap')
   }
 }
 const aim=vec(),right=vec(),up=vec(),socket=vec()
 const recoilPath=[-.18,.2,.54,.62,.33,-.04,-.32,-.67,-.6,-.24,.27,.42]
 // First shot takes up slack. The support arm counters it on rounds two and
 // three, then pressure returns in longer waves. A repeated burst is learnable.
 const stockLoad=[1.26,.92,.81,1.08,1.17,.97,.83,1.04,1.14,.86,1.03,1.16,.93,.98,1.09,.84,1.06]
 function checkWall(dt){
   const p=player
   camera.getWorldDirection(aim)
   socket.copy(p.position).addScaledVector(right.setFromMatrixColumn(camera.matrixWorld,0),.135*(1-p.ads))
   socket.addScaledVector(up.setFromMatrixColumn(camera.matrixWorld,1),-.1)
   const d=min(world.ray(p.position,aim,1),world.ray(socket,aim,1))
   const goal=clamp((.92-d)*1.88,0,1)
   p.wall+=(goal-p.wall)*(1-Math.exp(-dt*(goal>p.wall?30:14)))
 }
 function shoot(){
   const p=player
   if(!g.ammo){if(g.reserve)action('KeyR');else sound('empty');g.cooldown=.23;return}
   camera.getWorldDirection(aim)
   right.setFromMatrixColumn(camera.matrixWorld,0);up.setFromMatrixColumn(camera.matrixWorld,1)
   const spread=(.0048+p.move*.009+p.air*.026+p.kick*.012)*(1-p.ads*.9)*(1-p.crouch*.35)
   aim.addScaledVector(right,(random()-.5)*spread).addScaledVector(up,(random()-.5)*spread).normalize()
   const d=world.ray(p.position,aim,145),kind=world.surface
   const hit=enemies.hit(p.position,aim,d,36*(1+.12*g.perks[0]))
   if(hit){
    g.hits++;g.hit=hit.killed?.235:.13;g.lethal=hit.killed
    if(!hit.killed)sound('hit')
    fx.impact(hit.point,aim,'soldier')
   }else if(d<145)strike(p.position.clone().addScaledVector(aim,d),aim,kind)
   weapon.fire();fx.eject();fx.muzzle(p.ads,p.wall);sound('shot')
   p.kick=1;p.sprint*=.25
   const continuous=g.time-g.lastShot<.118
   g.burst=continuous?g.burst+1:0
   const press=g.burst<stockLoad.length?g.burst:3+(g.burst-3)%(stockLoad.length-3)
   const impulse=stockLoad[press]*(1-.45*p.ads)*(1-.21*p.crouch)*(1+.4*p.air)*(1+.04*min(6,g.burst))
   // A fast bolt impulse and a smaller retained muzzle rise for controllable bursts.
   p.recoilV+=.755*impulse
   p.sideV+=(recoilPath[g.burst%recoilPath.length]+(random()-.5)*.24)*.53*impulse*(1+.16*sin(.35*g.burst))
   p.pitch=clamp(p.pitch+.00214*impulse,-1.45,1.45)
   g.shots++;g.ammo--;g.cooldown=(continuous?max(-.011,g.cooldown):0)+60/680
   g.lastShot=g.time;g.queuedShot=0
 }
 function ordnance(dt){
  if(g.throwing){
   let t=g.throwing
   g.throwing+=dt/(t<.43?.963:.755)
   if(t<.43&&g.throwing>=.43){
    const gr=grenades.find(k=>k.fuse<=0)
    launchGrenade(gr,camera,player,world)
   }
   if(g.throwing>=1)g.throwing=0
  }
  for(const gr of grenades)if(gr.fuse>0){
    stepGrenade(gr,dt,world,sound)
    if(gr.fuse>0)continue
    const pos=gr.mesh.position
    gr.mesh.visible=false
    fx.explosion(pos);render.shock(pos);sound('boom',pos)
    enemies.blast(pos,7,232)
    const d=pos.distanceTo(player.position)
    if(d<6.5&&world.ray(pos,aim.subVectors(player.position,pos).normalize(),d)>=d-.01)damage(131*(1-d/6.5),pos)
    g.shudder+=.058*max(0,1-d/24)
    g.flash=.275*max(0,1-d/26)
  }
 }
 function phase(n){
   g.phase=n;g.banner=2.4;g.progress=0;g.score+=250;sound('objective')
   g.objective=n===1?world.controls[g.control]:n===3?world.exit:null
   if(n===2){
     g.hold=false;if(op.hold)g.objective=world.relay
     g.wave=0;g.delay=1.1;g.reserve=180;g.grenades=3
     world.beacon.visible=false
   }
   if(n===3){world.pad.visible=true;g.extraction=0}
 }
 function mission(dt){
  const pos=player.position
  g.hold=false
  if(g.phase===0){
    if(!enemies.alive)phase(1)
  }else if(g.phase===1){
    g.hold=pos.distanceTo(g.objective)<2.65&&pos.z>g.objective.z-.18
    g.progress=clamp(g.progress+(g.hold&&keys.has('KeyF')?.56:-.37)*dt,0,1)
    world.controlState?.(g.control>0,g.progress)
    if(g.progress>=1){
      if(++g.control>=world.controls.length)phase(2)
      else{world.beacon.visible=true;g.objective=world.controls[g.control];g.hold=false;g.progress=0;g.score+=150;sound('objective')}
    }
  }else if(g.phase===2){
   if(op.hold){
    g.inside=hypot(pos.x-world.relay.x,pos.z-world.relay.z)<7.2
    if(g.inside)g.guard=min(op.hold,g.guard+dt)
    if(g.guard>=op.hold)g.objective=null
   }
   if(!enemies.alive){
    if(g.wave>=op.waves.length){if(!op.hold||g.guard>=op.hold)phase(3);return}
    if((g.delay-=dt)<0){
     const squads=op.waves
     for(const site of squads[g.wave])flow.deploy([site])
     g.wave++;g.delay=3.2;g.banner=1.64;sound('objective')
    }
   }
  }else{
   const d=hypot(pos.x-world.exit.x,pos.z-world.exit.z)
   g.progress=clamp(g.progress+dt*(d<2.18?.82:-1.4),0,1)
   if(g.progress>=1)finish(true)
  }
 }
 function step(dt){
  if(g.ended)return
  g.time+=dt
  g.cooldown-=dt;g.banner-=dt;g.hit-=dt;g.toastLife-=dt
  g.flyby*=Math.exp(-dt*19);g.flash*=Math.exp(-dt*9);g.shudder*=Math.exp(-dt*10)
  if(g.time-g.damageTime>4.15)player.hp=min(100,player.hp+dt*19)
  if(g.reload){
    g.reload+=dt/(1.96*(1-.08*g.perks[2]))
    if(g.reload>=.598&&!g.changedMag){
      const n=min(30-g.ammo,g.reserve);g.ammo+=n;g.reserve-=n;g.changedMag=true
    }
    if(g.reload>=1)g.reload=0
  }
  if(g.ammo+g.reserve===0){
   g.reserve=30;g.toast='应急弹匣    +30';g.toastLife=1.5
  }
  if(g.queuedAction&&!g.throwing&&!g.reload){const code=g.queuedAction;g.queuedAction=null;action(code)}
  world.updateProps?.(dt)
  movePlayer(player,keys,world,dt,sound,!g.throwing&&!g.reload)
  cam();checkWall(dt)
  g.queuedShot=keys.delete('tap')?.097:max(0,g.queuedShot-dt)
  if(!g.throwing&&!g.reload&&g.cooldown<=0){
    if(keys.has('fire')||g.queuedShot>0)shoot()
    else if(!g.ammo&&g.cooldown<-.21)action('KeyR')
  }
  ordnance(dt)
  if(g.ended)return
  enemies.update(dt,player)
  if(g.ended)return
  if(!flow.step(dt))mission(dt)
 }
 function update(dt){
   const n=Math.max(1,Math.ceil(dt*95))
   for(let i=0;i<n&&!g.ended;i++)step(dt/n)
   world.animate(g.time);chopper.update(g.time)
   audio.update(player.position,player.yaw,chopper.position)
   fx.update(dt)
   Object.assign(player,{time:g.time,burst:g.burst,firingAge:g.time-g.lastShot,ammo:g.ammo,reload:g.reload,throwing:g.throwing,worldFov:camera.fov,hurtAge:g.time-g.damageTime,motion:config.motion})
   render.illuminate(world,dt);weapon.update(dt,player)
   player.lookX=player.lookY=0
 }
 function preview(t,dt){
   chopper.update(.6+.2*sin(t*.5))
   world.animate(t)
   camera.position.set(-.22+.055*cos(t*.41),1.69,19)
   camera.rotation.set(.086+.004*sin(t*.31),.075+.009*cos(t*.28),0,'YXZ')
   camera.fov=config.fov;camera.updateProjectionMatrix()
   render.illuminate(world,dt||1);weapon.update(dt,{time:t})
 }
 function draw(refresh=false){
   render.draw(g.time,clamp((62-player.hp)/56,0,1)*(.40+.36*max(0,1-(g.time-g.damageTime)*.51))+max(0,.63-(g.time-g.damageTime)*2.12),g.flash,refresh)
 }
 clear()
 return Object.assign(g,{clear,look,action,update,preview,draw,cam})
}
