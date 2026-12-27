import {operations,stage,op,mode,survival,zombies} from './operations.js'
import {setupRenderer} from './render.js'
import {buildWorld} from './world.js'
import {newGame,phases} from './game.js'
import {createHUD,clock,accuracy} from './hud.js'

const $=id=>document.getElementById(id)
const gameCanvas=$('scene')
let state='boot',g,render,paint,manual=false,pausedLock=false,volumeBefore=.68
let last=0,fps=60,since=0,noticeTimer
const config={quality:1,level:1,sensitivity:1,fov:63,volumeLevel:.68,motion:true,contrast:false,fps:false}
let best=0
const bestWaveKey='bw-wave-'+mode+'-'+stage
let waveBest=0
const recordKey=i=>survival?'bw-score-'+mode+'-'+i:i?'bw-best-'+(i+1):'bw-best'
document.body.dataset.mode=mode
window.addEventListener('hashchange',()=>location.reload())
const select=(i,m=mode)=>{if(i!==stage||m!==mode)location.hash=m+(i+1)}
for(const b of $('modes').children){
  b.setAttribute('aria-pressed',String(b.dataset.mode===mode))
  b.onclick=()=>select(stage,b.dataset.mode)
}
$('site').textContent=op.site
for(const [i,x] of operations.entries()){
 const b=document.createElement('button')
 b.innerHTML='<i>0'+(i+1)+'</i>'+x.name
 b.setAttribute('aria-pressed',String(stage===i));b.title=x.title+' · '+x.site+' · '+(zombies?op.time:x.time)
 b.onclick=()=>select(i);$('missions').append(b)
}
$('next').onclick=()=>select(stage+1)
try{
 const data=JSON.parse(localStorage.getItem('bw-settings-v1')||'{}')
 for(let k in config)if(typeof data[k]===typeof config[k])config[k]=data[k]
 waveBest=Number(localStorage.getItem(bestWaveKey))||0
 best=Number(localStorage.getItem(recordKey(stage)))||0
}catch{}
function persist(){
 try{localStorage.setItem('bw-settings-v1',JSON.stringify(config));localStorage.setItem(recordKey(stage),String(best));if(survival)localStorage.setItem(bestWaveKey,String(waveBest))}catch{}
}
function notify(msg){
 $('notification').textContent=msg;$('notification').hidden=false
 clearTimeout(noticeTimer);noticeTimer=setTimeout(()=>$('notification').hidden=true,3500)
}
function sync(){
 for(let [k,val] of Object.entries(config)){
  const e=$(k)
  if(e.type==='checkbox')e.checked=val
  else e.value=val
  if(e.type==='range')e.nextElementSibling.value=k==='volumeLevel'?Math.round(val*100)+'%':k==='fov'?val+'°':val.toFixed(2)
 }
 $('toggleSound').querySelector('use').setAttribute('href',config.volumeLevel?'#volume':'#mute')
 $('toggleSound').ariaLabel=config.volumeLevel?'静音':'开启声音'
 g?.audio.setVolume(config.volumeLevel)
 g?.enemies.contrast(config.contrast)
}
function menu(mode){
 state=mode
 $('hud').hidden=true;$('menu').hidden=false;$('modal').hidden=true
 $('menu').className=mode
 if(document.pointerLockElement)document.exitPointerLock()
 g.keys.clear();g.queuedShot=0;g.audio.setActive(false)
 const result=mode==='result',paused=mode==='pause'
 const wave='第 '+Math.max(1,g.wave)+' 波'
 const label=zombies?'感染封锁':'无限防线'
 $('title').textContent=result?(survival?'生存报告':g.won?'撤离成功':'行动失败'):paused?'暂停行动':survival?label:op.title
 $('mode').textContent=result?'行动报告':paused?'任务进度':survival?op.site:'单人任务'
 $('chapter').textContent='0'+(paused&&!survival?g.phase+1:stage+1)
 $('english').textContent=result?(survival?'SURVIVAL REPORT':g.won?'EXTRACTED':'MISSION FAILED'):paused?'PAUSED':survival?(zombies?'OUTBREAK':'ENDLESS'):op.code
 $('mainText').textContent=result?'再次部署':paused?'继续行动':'开始行动'
 $('subactions').hidden=mode==='home'
 $('missions').hidden=$('modes').hidden=mode!=='home'
 $('next').hidden=survival||!result||!g.won||stage===operations.length-1
 for(const [i,b] of Array.from($('missions').children).entries()){
   try{b.classList.toggle('cleared',!survival&&Number(localStorage.getItem(recordKey(i)))>0)}catch{}
 }
 $('restart').hidden=result
 $('settle').hidden=!paused||!survival||!g.wave
 $('home').hidden=!$('settle').hidden
 $('best').textContent=best?(survival?'最高通过 '+waveBest+' 波   /   ':'个人最佳   /   ')+best+' PT':op.time+'   /   NORVIK'
 const stats='击倒 '+g.kills+' &nbsp; · &nbsp; 爆头 '+g.heads+' &nbsp; · &nbsp; 命中率 '+accuracy(g)
 const goal=g.deployment?'安全部署':survival?(g.rest?'战间补给':wave):phases[g.phase]
 $('description').innerHTML=result?
  (survival?'已通过 <em>'+g.cleared+'</em> 波 &nbsp; / &nbsp; ':'')+'得分 &nbsp;<em>'+g.score+'</em> &nbsp; / &nbsp; 用时 &nbsp;'+clock(g.elapsed)+'<br>'+stats:
  paused?'当前目标 &nbsp; <em>'+goal+'</em><br>已击倒 '+g.kills+' 人 &nbsp; · &nbsp; 行动时间 '+clock(g.elapsed):
  zombies?'避开感染者的近身扑击，每五波迎战重型尸潮。<br>波间补给并选择强化，尽可能活得更久。':
  survival?'抵挡不断增援的武装小队，坚守到最后一刻。<br>每波结束可补给和强化，暂停后可主动结算。':op.brief
}
function end(won){
 if(won||survival){waveBest=Math.max(waveBest,g.cleared);best=Math.max(g.score,best);persist()}
 menu('result')
}
function lockFailed(){
 if(state!=='active')return
 manual=true;notify('浏览器未锁定鼠标。可拖动视角，或按 P 暂停后重试。')
}
function play(reset=false){
 if(state==='active'||!g||!$('modal').hidden)return
 manual=false
 if(reset||state!=='pause')g.clear()
 state='active';$('menu').hidden=true;$('hud').hidden=false
 g.audio.start();g.audio.setVolume(config.volumeLevel);g.audio.setActive(true);g.audio.play('ui')
 try{gameCanvas.requestPointerLock()?.catch(lockFailed)}catch{lockFailed()}
 last=performance.now()
}
function closePanel(){
 $('modal').hidden=true
 if(state==='pause'){g.cam();g.draw(true)}
 $('begin').focus({preventScroll:true})
}
$('begin').onclick=()=>play()
$('settle').onclick=()=>{g.ended=true;end(false)}
$('restart').onclick=()=>play(true)
$('home').onclick=()=>{g.clear();menu('home')}
$('back').onclick=$('close').onclick=closePanel
$('modal').onclick=e=>{if(e.target===$('modal'))closePanel()}
for(let name of ['settings','controls'])$(name+'Btn').onclick=()=>{
 $('modal').hidden=false;$('settings').hidden=name!=='settings';$('controls').hidden=name!=='controls'
 $('close').focus({preventScroll:true})
}
for(let k in config)$(k).oninput=()=>{
 const e=$(k)
 config[k]=e.type==='checkbox'?e.checked:Number(e.value)
 if(k==='quality')render.resize(config.quality)
 sync();persist()
}
$('toggleSound').onclick=()=>{
 if(config.volumeLevel){volumeBefore=config.volumeLevel;config.volumeLevel=0}else config.volumeLevel=volumeBefore
 sync();persist()
}
$('fullBtn').onclick=async()=>{
 try{
   if(document.fullscreenElement)await document.exitFullscreen()
   else await document.documentElement.requestFullscreen()
 }catch{notify('当前窗口无法切换全屏，可按 F11。')}
}
document.addEventListener('pointerlockchange',()=>{
 if(document.pointerLockElement===gameCanvas){pausedLock=true;manual=false;return}
 if(pausedLock&&state==='active')menu('pause')
 pausedLock=false
})
document.addEventListener('pointerlockerror',lockFailed)
window.addEventListener('blur',()=>{if(state==='active')menu('pause')})
document.addEventListener('visibilitychange',()=>{if(document.hidden&&state==='active')menu('pause')})
window.addEventListener('contextmenu',e=>e.preventDefault())
window.addEventListener('keydown',e=>{
 const code=e.code
 if(state==='boot')return
 if(!$('modal').hidden){
  if(code==='Escape')closePanel()
  return
 }
 if(state!=='active'){
  if(e.repeat)return
  if(code==='Enter'&&(!e.target.closest('button')||e.target.id==='begin')){e.preventDefault();play()}
  if(code==='KeyP'&&state==='pause')play()
  return
 }
 if(code==='F11')return
 if(code==='Escape'||code==='KeyP'){if(!e.repeat)menu('pause');return}
 if(e.metaKey||e.altKey||code==='F5'||code==='F12')return
 e.preventDefault()
 if(!e.repeat)g.action(code)
 g.keys.add(code)
})
window.addEventListener('keyup',e=>g?.keys.delete(e.code))
window.addEventListener('mousemove',e=>{
 if(state==='active'&&(document.pointerLockElement===gameCanvas||manual))g.look(e.movementX,e.movementY)
})
window.addEventListener('mousedown',e=>{
 if(state!=='active'||e.target!==gameCanvas)return
 if(e.button===0){g.keys.add('fire');g.keys.add('tap')}
 if(e.button===2)g.keys.add('aim')
})
window.addEventListener('mouseup',e=>{
 if(e.button===0)g?.keys.delete('fire')
 if(e.button===2)g?.keys.delete('aim')
})
window.addEventListener('resize',()=>{if(state==='pause'||state==='result'){g.cam();g.draw(true)}})
function frame(t){
 if(!last)last=t
 const diff=(t-last)/1000
 if(state==='home'&&diff<.035)return
 if(diff<=0)return
 fps+=.073*(1/diff-fps);last=t
 const dt=Math.min(diff,.085)
 if(state==='active'){
  g.update(dt);g.draw()
  if(!g.ended)paint(fps)
 }else if(state==='home'){
  since+=dt;g.preview(since,dt);g.draw()
 }
}
async function boot(){
 try{
  render=setupRenderer(gameCanvas)
  render.resize(config.quality)
  const world=await buildWorld(render,n=>{
   $('bar').style.width=85*n+'%';$('loading').textContent='装载场景    '+Math.round(n*85)+'%'
  })
  $('bar').style.width='91%';$('loading').textContent='准备部署'
  await new Promise(resolve=>requestAnimationFrame(resolve))
  g=newGame(render,world,config,{end})
  $('bar').style.width='94%';$('loading').textContent='预热渲染与音效'
  // Prepare all material variants, including the first shot, before taking input.
  // Build the navigation grid and warm skinned meshes behind the loading cover.
  // None of these preview actors survive into the menu or the protected start.
  for(let i=0;i<3;i++)g.enemies.spawn(i-1,16,{kind:zombies?'zombie':'soldier',variant:i,wave:1})
  await render.prime()
  g.draw(true)
  g.enemies.reset()
  try{g.audio.prime()}catch(e){console.warn('Preload skipped',String(e))}
  paint=createHUD($('hud'),g)
  sync();menu('home');g.preview(0,0);g.draw(true)
  $('bar').style.width='100%'
  requestAnimationFrame(()=>$('load').hidden=true)
  if(window.__BW_INSPECT__){
    window.inspectGame={g,render,paint,frame,get state(){return state},menu,play}
  }
  if(!window.__BW_MANUAL__)render.renderer.setAnimationLoop(frame)
 }catch(e){
  console.error(e);$('loading').textContent='场景载入失败，请使用支持 WebGL 2 的浏览器。'
 }
}
boot()
