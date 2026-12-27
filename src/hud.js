import {op,stage,survival,zombies,perks,modeNames,mode,actionLabel} from './operations.js'
import {Vector3,MathUtils} from 'three'
import {phases} from './game.js'
const {cos,sin,PI,max,min,round,hypot,atan2}=Math
const tau=PI*2,clamp=MathUtils.clamp
const white='#f7f7ef',amber='#ffbd52',teal='#8decf6',red='#ff5c3d'
export const clock=t=>String(Math.floor(t/60)).padStart(2,'0')+':'+String(Math.floor(t%60)).padStart(2,'0')
export const accuracy=g=>round(g.hits/max(1,g.shots)*100)+'%'
export function createHUD(canvas,g){
 const c=canvas.getContext('2d'),p=g.player,world=g.world,point=new Vector3()
 const vector=new Path2D('M0 11h16V9h10V5h4v4h34V6h5V3h10v4h4V5h9v5h10v2h13l17-3v14h-7l-8-6H94l-3 9h-5l2-9h-9l-2 11h-8l2-12H25v-2H0z')
 let W,H,S
 function resize(){
   const ratio=min(2,devicePixelRatio)
   canvas.width=round(innerWidth*ratio);canvas.height=round(innerHeight*ratio)
   S=ratio*max(.67,min(innerWidth/1480,innerHeight/820))
   W=canvas.width/S;H=canvas.height/S
   c.setTransform(S,0,0,S,0,0);c.textBaseline='middle'
 }
 resize();window.addEventListener('resize',resize)
 function text(s,x,y,size,color=white,align='left',weight='bold',font='Bahnschrift, Arial, Microsoft YaHei'){
   c.fillStyle=color;c.font=weight+' '+size+'px '+font;c.textAlign=align;c.fillText(s,x,y)
 }
 function rect(x,y,w,h,col){c.fillStyle=col;c.fillRect(x,y,w,h)}
 function line(x,y,X,Y,col=white,width=1.7){
   c.strokeStyle=col;c.lineWidth=width;c.beginPath();c.moveTo(x,y);c.lineTo(X,Y);c.stroke()
 }
 function arc(x,y,r,col,w=1,a=0,b=tau){
   c.strokeStyle=col;c.lineWidth=w;c.beginPath();c.arc(x,y,r,a,b);c.stroke()
 }
 function diamond(x,y,r,col){
   c.save();c.translate(x,y);c.rotate(PI/4);rect(-r,-r,r*2,r*2,col);c.restore()
 }
 function radar(){
  const rad=77,scale=3.67
  c.save();c.translate(125,113)
  c.beginPath();c.arc(0,0,rad,0,tau);c.clip()
  rect(-rad,-rad,rad*2,rad*2,'#061117ad')
  c.save();c.scale(scale,scale);c.translate(-p.position.x,-p.position.z)
  for(let i=-40;i<=40;i+=5){
    line(-40,i,40,i,'#a4cddb26',.19);line(i,-40,i,40,'#a4cddb26',.19)
  }
  for(let b of world.boxes)if(b.y0<1.75&&b.y1>.25){
    rect(b.minX,b.minZ,b.maxX-b.minX,b.maxZ-b.minZ,b.y1>1.7?'#93a3a981':'#93a3a943')
  }
  c.restore()
  c.save();c.rotate(-p.yaw)
  c.beginPath();c.moveTo(0,0);c.arc(0,0,rad,-2.41,-.73);c.closePath()
  c.fillStyle='#a7e9fb1a';c.fill()
  c.fillStyle=teal;c.beginPath();c.moveTo(0,-10);c.lineTo(7,7);c.lineTo(0,4);c.lineTo(-7,7);c.fill();c.restore()
  arc(0,0,rad*.54,'#ffffff35')
  for(const e of g.enemies.positions){
   const dx=(e.x-p.position.x)*scale,dz=(e.z-p.position.z)*scale,d=hypot(dx,dz),m=min(1,(rad-6)/d)
   if(d>rad*1.6&&g.enemies.alive>1)continue
   diamond(dx*m,dz*m,4.7,'#551714');diamond(dx*m,dz*m,3.46,red)
  }
  if(g.objective){
    const dx=(g.objective.x-p.position.x)*scale,dz=(g.objective.z-p.position.z)*scale,m=min(1,(rad-8)/hypot(dx,dz))
    diamond(dx*m,dz*m,5.2,amber);diamond(dx*m,dz*m,2.4,'#132631')
  }
  c.restore()
  arc(125,113,rad,'#e6edef9f',1.33);arc(125,113,rad+4,amber,2,-1.72,-1.42)
  text('N',125,23,14,white,'center')
  const caption=survival?op.name:op.zones[g.phase]
  text(caption,125,213,15,white,'center')
 }
 function compass(){
  let dir=((-p.yaw/PI*180)%360+360)%360
  c.save();c.translate(W/2,29)
  const cardinal=['N','NE','E','SE','S','SW','W','NW']
  for(let i=round(dir/5)*5-50;i<=dir+50;i+=5){
    let x=(i-dir)*4.85;c.globalAlpha=clamp(1.36-Math.abs(x)/190,0,1)
    if(i%15===0)text(i%45===0?cardinal[((i+360)%360)/45]:String((360+i)%360),x,1,i%45?12:16,white,'center')
    line(x,14,x,i%15===0?24:19,white,1.35)
  }
  c.globalAlpha=1;diamond(0,29,3,amber);text(String(round(dir)%360).padStart(3,'0'),0,48,15,white,'center')
  c.restore()
 }
 function equipment(){
   c.save();c.translate(W-49,H-61)
   c.fillStyle=white;c.save();c.translate(-253,-26);c.fill(vector);c.restore()
   text('K17',-248,23,17)
   text('全自动',-199,23,13,'#cccfcf')
   for(let i=0;i<5;i++)rect(-149+i*5,17,3,10,amber)
   text(String(g.ammo).padStart(2,'0'),-51,-6,52,g.ammo<=6?red:white,'right')
   text(String(g.reserve).padStart(3,'0'),0,5,21,'#dfdfd5','right')
   rect(-106,18,106,4,'#ffffff59')
   rect(-106,18,106*g.ammo/30,4,amber)
   if(g.reload){
     const alpha=min(1,g.reload*12,(1-g.reload)*12)
     c.globalAlpha=alpha
     const stage=g.changedMag?(p.emptyReload?'拉栓上膛':'重新握持'):'更换弹匣'
     text(stage,-122,-53,15,white,'right')
     rect(-106,-55,106,3,'#ffffff5c');rect(-106,-55,g.reload*106,3,amber)
     c.globalAlpha=1
   }
   c.translate(-296,-6)
   arc(-19,2,7,white,5);rect(-22,-14,6,8,white);line(-22,-13,-12,-13,white,3)
   text('× '+g.grenades,0,3,16)
   text('G',-19,29,13,'#dce6eb','center')
   c.restore()
   c.save();c.translate(46,H-58)
   rect(0,-9,22,7,white);rect(7,-16,8,21,white)
   text(String(Math.ceil(p.hp)),35,-3,27,p.hp<35?red:white)
   text(survival?modeNames[mode]:'VANGUARD   /   07',222,-1,13,'#cee0e2','right')
   for(let i=0;i<10;i++){
    rect(i*22.4,17,20,6,'#ffffff45')
    rect(i*22.4,17,20*clamp((p.hp-i*10)/10,0,1),6,p.hp<35?red:teal)
   }
   c.restore()
 }
 function deployment(){
   const active=g.deployment==='countdown',x=W/2,y=H*.755
   const col=active?amber:teal
   c.save();c.translate(x,y)
   rect(-194,-34,388,76,'#08111bdd')
   rect(-194,-34,3,76,col)
   text(active?'接敌倒计时   '+Math.ceil(g.preparation):'安全准备区',0,-11,20,col,'center')
   text(active?'寻找掩体，观察周围':'走出 5 米准备区，或按 F 开始',0,17,16,white,'center')
   const progress=active?1-g.preparation/5:min(1,hypot(p.position.x,p.position.z-19)/5)
   rect(-194,41,388,2,'#b7dcef40')
   rect(-194,41,388*progress,2,col)
   c.restore()
 }
 function waveInfo(){
   const total=g.spawnLeft+g.enemies.alive,col=zombies?red:teal
   c.save();c.translate(W-46,49)
   rect(-3,-7,3,63,col)
   text(g.rest?'第 '+g.wave+' 波已清除':(g.elite?'重型尸潮':'第 '+g.wave+' 波'),-16,2,21,white,'right')
   text(g.rest?'下一波   '+Math.ceil(g.rest)+' 秒':'剩余 '+total+' / '+g.total+(zombies?'  感染者':'  敌军'),-16,31,16,col,'right')
   text(g.score+' PT   /   '+clock(g.elapsed),-16,58,15,white,'right')
   text('火力 '+g.perks[0]+'     护甲 '+g.perks[1]+'     快换 '+g.perks[2],-16,84,13,'#d2dde6','right')
   c.restore()
   if(g.banner>0&&!g.rest){
    c.save();c.globalAlpha=clamp(g.banner*2.3,0,1)
    text((g.elite?'重型尸潮':zombies?'感染潮':'敌军来袭')+'   /   '+String(g.wave).padStart(2,'0'),W/2,123,25,col,'center')
    c.restore()
   }
   if(g.rest){
     const full=perks.every((q,i)=>g.perks[i]>=q.max)
     c.save();c.translate(W/2,H*.695);c.scale(min(1,W/820),min(1,W/820))
     rect(-318,-36,636,152,'#060e16ed')
     rect(-318,-36,636*g.rest/9,3,col)
     text('补给完成   /   '+(g.perkUsed?'已强化':full?'强化已满':'按数字键选择强化'),-295,-9,18,white)
     text('F  提前迎战    '+Math.ceil(g.rest)+'s',294,-9,16,col,'right')
     for(let i=0;i<3;i++){
       const q=perks[i],n=g.perks[i],x=-296+201*i
       const ink=n>=q.max||g.perkUsed?'#8a9da9':amber
       rect(x,14,190,82,'#1f2b35')
       rect(x+12,26,25,25,ink);text(i+1,x+24.5,39,16,'#0c181e','center')
       text(q.name,x+48,39,18)
       text(n===q.max?'MAX':q.effect,x+13,72,15,ink)
       for(let j=0;j<5;j++)rect(x+123+j*10,36,7,6,j<n?teal:'#42515f')
     }
     c.restore()
   }
 }
 function objective(){
   if(g.deployment)return deployment()
   if(survival)return waveInfo()
   const a=g.enemies.alive
   const amount=g.wave+' / '+op.waves.length+' 波'
   const defense=op.hold&&g.guard<op.hold?(g.inside?'坚守 ':'返回守区 ')+Math.ceil(op.hold-g.guard)+' 秒   ·   '+amount:null
   const interaction=op.controls[g.control]?.[2]||actionLabel
   const detail=[a+' 名敌军',interaction+'   ·   按住 F',defense||(a?'第 '+amount+'   ·   '+a+' 名敌军':'增援抵达   '+Math.ceil(g.delay)+' 秒'),'进入黄色撤离圈'][g.phase]
   c.save();c.translate(W-46,49)
   rect(-3,-6,3,44,amber)
   text('0'+(g.phase+1)+'   /   '+phases[g.phase],-16,3,19,white,'right')
   text(detail,-16,30,15,amber,'right');text(clock(g.elapsed),-16,59,16,white,'right')
   c.restore()
   if(g.objective&&!g.hold&&g.progress===0){
     const dist=g.objective.distanceTo(p.position)
     point.copy(g.objective);point.y+=1.75
     const dir=atan2(point.x-p.position.x,p.position.z-point.z)+p.yaw
     point.project(g.render.camera)
     let x=clamp(W*(.5+.5*point.x),38,W-38),y=clamp(H*(.5-.5*point.y),164,H-146)
     if(point.z>1){x=sin(dir)<0?38:W-38;y=H*.5}
     diamond(x,y,10,amber);diamond(x,y,7,'#101a1fd9');diamond(x,y,3,amber)
     text(round(dist)+' m',x,y+27,15,amber,'center')
   }
   if(g.banner>0){
    c.save();c.globalAlpha=clamp(g.banner*1.9,0,1)
    const label=g.phase===2&&g.wave>0?'敌军增援   /   0'+g.wave:phases[g.phase]
    text(label,W/2,121,27,amber,'center')
    c.restore()
   }
 }
 function reticle(){
  c.save();c.translate(W*.5,H*.5)
  c.shadowBlur=3
  if(p.ads<.96&&!g.reload&&!g.throwing){
    c.globalAlpha=(1-p.ads)*(1-p.sprint*.83)
    const gap=9+p.move*6+p.kick*11+p.air*9
    for(let i=0;i<4;i++){line(gap,0,gap+7,0,white,1.6);c.rotate(PI/2)}
    arc(0,0,1,white,1.6)
  }
  c.globalAlpha=1
  if(g.hit>0){
   c.save();c.rotate(PI/4)
   const progress=clamp(g.hit/(g.lethal?.235:.13),0,1)
   const jump=4.8*progress*progress,dist=7+jump
   c.globalAlpha=Math.min(1,progress*2.6)
   for(let i=0;i<4;i++){line(dist,0,dist+(g.lethal?13:9),0,g.lethal?red:white,1.44+progress*1.37);c.rotate(PI/2)}
   c.restore()
  }
  if(g.toastLife>0){c.globalAlpha=min(1,g.toastLife*3);text(g.toast,50,-19-g.toastLife*11,18,amber);c.globalAlpha=1}
  let msg=g.reload?'':g.hold?'按住  F   '+(op.controls[g.control]?.[2]||actionLabel):g.phase===3&&g.progress>0?'正在撤离':g.ammo<7?'R   换弹':''
  if(msg){
   if(g.hold)rect(-112,64,224,34,'#07111cb8')
   text(msg,0,84,17,white,'center')
   const progress=g.progress
   if(progress>0){rect(-77,104,154,4,'#ffffff68');rect(-77,104,154*progress,4,amber)}
  }
  if(g.source&&g.time-g.damageTime<1.4){
   const a=atan2(g.source.x-p.position.x,p.position.z-g.source.z)+p.yaw-PI/2
   c.globalAlpha=clamp(1.4-(g.time-g.damageTime),0,1)
   arc(0,0,113,red,5,a-.38,a+.38)
  }
  c.restore()
 }
 return fps=>{
   c.clearRect(0,0,W,H)
   c.shadowColor='#020609e0';c.shadowBlur=4*S;c.shadowOffsetY=1*S
   radar();compass();equipment();objective();reticle()
   if(g.config.fps)text(round(fps)+' FPS',11,12,13,teal)
 }
}
