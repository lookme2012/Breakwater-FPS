import {Vector3} from 'three'
import {op,survival,zombies,perks} from './operations.js'

const {hypot,min,max,sin,cos}=Math
const radius=5,warning=5
export function director(g,sound){
 const {world,enemies,player:p}=g,dir=new Vector3()
 const sites=[]
 let spawnDelay=0,cursor=0,rng=1
 const next=()=>((rng=(Math.imul(rng,1664525)+1013904223)>>>0)/4294967296)
 function hidden(x,z){
   // Check both edges of the silhouette so a head can't appear around a corner.
   const dx=x-p.position.x,dz=z-p.position.z,n=hypot(dx,dz)||1
   for(const side of [-.34,0,.34])for(const y of [1.84,1.39,.85]){
    dir.set(dx+side*dz/n,y-p.position.y,dz-side*dx/n)
    const d=dir.length()
    if(world.ray(p.position,dir.normalize(),d)>d-.57)return false
   }
   return true
 }
 function candidates(){
   if(sites.length)return sites
   for(let x=-21;x<=21;x+=3)for(let z=-33;z<=21;z+=3){
     if(enemies.free(x,z))sites.push([x,z])
   }
   return sites
 }
 function deploy(preferred=[],first=false,options={}){
   const others=enemies.positions,pool=candidates()
   let best=null,score=-Infinity
   const ranked=[]
   const plan=[...preferred,...pool]
   for(let i=0;i<plan.length;i++){
    const [x,z]=plan[i],dx=x-p.position.x,dz=z-p.position.z
    const d=hypot(dx,dz)
    if(d<(first?17:zombies?10:13)||!enemies.free(x,z))continue
    let spacing=12
    for(const q of others)spacing=min(spacing,hypot(x-q.x,z-q.z))
    if(spacing<3.3)continue
    const rear=(dx*sin(p.yaw)+dz*cos(p.yaw))/d
    const value=(i<preferred.length?17:0)+spacing*1.28-Math.abs(d-(first?23:zombies?15:20))*.98+next()*9
    ranked.push({x,z,value,rear})
   }
   // Check the most suitable locations first. A hidden site always wins,
   // so the search can finish as soon as one passes the silhouette test.
   ranked.sort((a,b)=>b.value-a.value)
   for(const {x,z,value,rear} of ranked){
    if(hidden(x,z)){best=[x,z];break}
    if(first&&rear<=.05)continue
    const fallback=value+(rear>.05?23:-80)
    if(fallback>score){best=[x,z];score=fallback}
   }
   if(!best)return false
   enemies.spawn(...best,options)
   return true
 }
 function reset(){
   Object.assign(g,{deployment:'ready',preparation:0,elapsed:0,spawnLeft:0,rest:0,perkUsed:false,
    perks:[0,0,0],cleared:0,total:0,elite:false,modeSurvival:survival})
   spawnDelay=cursor=0
   rng=(world.stage+1)*9967+(zombies?718:survival?501:0)
 }
 function alert(){
   if(g.deployment!=='ready')return
   g.deployment='countdown';g.preparation=warning
   sound('ui')
 }
 function release(){
   const variant=zombies?(g.elite&&cursor===0||g.wave>=4&&cursor%8===5?2:g.wave>=2&&(cursor+g.wave)%4===0?1:0):0
   if(!deploy([],g.wave===1,{kind:zombies?'zombie':'soldier',wave:g.wave,variant}))return false
   cursor++;g.spawnLeft--
   return true
 }
 function beginWave(){
   enemies.sweep()
   g.wave++;g.elite=zombies&&g.wave%5===0
   g.total=zombies?min(64,5+g.wave*2):min(45,3+g.wave)
   g.spawnLeft=g.total;cursor=0;g.rest=0;g.banner=2.1
   const count=min(g.total,zombies?4+Math.floor(g.wave/4):3+Math.floor(g.wave/3),8)
   for(let i=0;i<count;i++)if(!release())break
   spawnDelay=1.6
   sound('siren')
 }
 function action(code){
   if(code==='KeyF'){
    if(g.deployment==='ready')alert()
    else if(g.rest>0)g.rest=min(g.rest,.12)
   }
   if(!g.rest||g.perkUsed)return
   const i=['Digit1','Digit2','Digit3'].indexOf(code)
   if(i<0||g.perks[i]>=perks[i].max)return
   g.perks[i]++;g.perkUsed=true
   g.toast=perks[i].name+'提升    LV '+g.perks[i];g.toastLife=1.3;sound('cache')
 }
 function step(dt){
   if(g.deployment==='ready'){
    if(hypot(p.position.x,p.position.z-19)>=radius||g.keys.has('KeyF'))alert()
    return true
   }
   if(g.deployment==='countdown'){
    g.preparation=max(0,g.preparation-dt)
    if(g.preparation>0)return true
    g.deployment=''
    if(survival)beginWave()
    else{
      for(const point of op.sentries)deploy([point],true)
      g.banner=1.8;sound('objective')
    }
    return true
   }
   g.elapsed+=dt
   if(!survival)return false
   if(g.rest>0){
    g.rest=max(0,g.rest-dt)
    if(!g.rest)beginWave()
   }else if(g.spawnLeft){
    spawnDelay-=dt
    const cap=zombies?min(12,6+Math.floor(g.wave/2)):min(8,4+Math.floor(g.wave/3))
    if(spawnDelay<=0&&enemies.alive<cap){
      release()
      spawnDelay=max(zombies?.54:1.08,(zombies?1.62:2.42)-g.wave*.088)
    }
   }else if(!enemies.alive){
    g.cleared=g.wave;g.rest=9;g.banner=0;g.perkUsed=false
    g.score+=250+min(750,50*g.wave)
    p.hp=100;g.reserve=min(210,g.reserve+90);g.grenades=min(3,g.grenades+1)
    sound('cache')
   }
   return true
 }
 return {action,step,reset,deploy}
}
