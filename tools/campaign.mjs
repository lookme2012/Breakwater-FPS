// Run the offline build with Playwright. Pass operation numbers to retest a subset,
// e.g. "node tools/campaign.mjs 2", or omit numbers to check all five in order.
import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'
import {fileURLToPath} from 'node:url'
import {chromium} from 'playwright-core'
import {operations} from '../src/operations.js'

const difficulty=process.argv.includes('--normal')?1:0
const ids=process.argv.slice(2).some(x=>/^\d+$/.test(x))?process.argv.slice(2).filter(x=>x!=='--normal').map(Number):[1,2,3,4,5]
assert.ok(ids.every(id=>[1,2,3,4,5].includes(id)),'Expected operation number(s) 1–5')
const output=new URL(difficulty?'../review/campaign-regular/':'../review/campaign/',import.meta.url)
await mkdir(output,{recursive:true})
const dist=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z)
const clamp=(a,limit)=>Math.max(-limit,Math.min(limit,a))

// Flood outward from the player. Pick the reachable cell nearest the
// destination, then shorten the path where the whole corridor is clear.
function route({bounds,boxes},start,goal){
 const step=.25,pad=.48,{minX,minZ,maxX,maxZ}=bounds
 const width=Math.floor((maxX-minX)/step)+1,height=Math.floor((maxZ-minZ)/step)+1
 const prev=new Int32Array(width*height).fill(-1),queue=new Int32Array(prev.length)
 const point=i=>({x:minX+i%width*step,z:minZ+Math.floor(i/width)*step})
 const solids=boxes.filter(b=>b.y1>.21&&b.y0<1.78)
 const open=({x,z})=>x>=minX+pad&&x<=maxX-pad&&z>=minZ+pad&&z<=maxZ-pad&&
   !solids.some(b=>x>b.minX-pad&&x<b.maxX+pad&&z>b.minZ-pad&&z<b.maxZ+pad)
 let first=-1,nearest=Infinity
 for(let i=0;i<prev.length;i++){
   const q=point(i)
   if(!open(q)){prev[i]=-2;continue}
   const d=dist(start,q)
   if(d<nearest){first=i;nearest=d}
 }
 assert.ok(first>=0&&nearest<1,'Player outside the walkable grid')
 prev[first]=queue[0]=first
 let best=first,tail=1,gap=Infinity
 for(let head=0;head<tail;head++){
   const i=queue[head],d=dist(point(i),goal)
   if(d<gap){best=i;gap=d}
   if(d<step/2)break
   for(const j of [i-1,i+1,i-width,i+width]){
     if(prev[j]!==-1)continue
     prev[j]=i
     queue[tail++]=j
   }
 }
 const reverse=[]
 for(let i=best;i!==first;i=prev[i])reverse.push(point(i))
 reverse.push(point(first))
 const clear=(a,b)=>{
   const n=Math.ceil(dist(a,b)/.09)
   for(let i=1;i<n;i++){
     if(!open({x:a.x+(b.x-a.x)*i/n,z:a.z+(b.z-a.z)*i/n}))return false
   }
   return true
 }
 const path=[]
 for(let a=start,i=reverse.length-1;i>=0;){
   let j=0
   while(j<i&&!clear(a,reverse[j]))j++
   path.push(a=reverse[j])
   i=j-1
 }
 return path
}

// Manual mode stops the animation loop. Advance the game's own simulation.
// Only the browser's keyboard and mouse handlers control movement and actions.
function observe(ticks){
 const {g}=window.inspectGame,p=g.player
 for(let i=0;i<ticks&&!g.ended;i++)g.update(1/60)
 const enemies=g.enemies.positions.map(target=>{
   const visible=[1.16,1.34,1.51].filter(y=>{
     const delta=target.clone().setY(y).sub(p.position),d=delta.length()
     return g.world.ray(p.position,delta.normalize(),d)>=d-.01
   })
   return {x:target.x,z:target.z,visible}
 })
 const {phase,wave,progress,objective,time,kills,hits,shots,ammo,reload,ended,won,score,guard}=g
 const {position,yaw,pitch,ads,hp}=p
 return {phase,wave,progress,objective,time,kills,hits,shots,ammo,reload,ended,won,score,guard,
   position,yaw,pitch,ads,hp,kick:p.kickX,recoil:p.recoil,enemies,state:window.inspectGame.state,
   sensitivity:g.config.sensitivity,level:g.config.level,relay:g.world.relay,exit:g.world.exit}
}

async function setup(page){
 const errors=[]
 page.on('pageerror',e=>errors.push(e.message))
 page.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,400))})
 page.on('request',r=>{if(/^https?:/.test(r.url()))errors.push('External request '+r.url().slice(0,140))})
 await page.addInitScript(()=>{
   window.__BW_INSPECT__=window.__BW_MANUAL__=true
   // Reproduce the existing gameplay test seed across cold launches.
   let s=123964
   Math.random=()=>((s=Math.imul(1664525,s)+1013904223>>>0)/4294967296)
 })
 return errors
}

async function play(page,id,fromResult){
 const op=operations[id-1]
 const url=new URL('../断潮行动.html#op'+id,import.meta.url)
 if(fromResult){
   await page.locator('#next').click()
   await page.waitForURL(url.href)
 }else await page.goto(url.href)
 await page.waitForFunction(()=>window.inspectGame?.state==='home',null,{timeout:60000})
 await page.waitForFunction(()=>window.inspectGame&&document.querySelector('#load').hidden,null,{timeout:60000})
 const stage=await page.evaluate(()=>window.inspectGame.g.world.stage)
 assert.equal(stage??0,id-1,'Wrong operation loaded')
 if(stage!==undefined){
   const missions=page.locator('#missions button')
   assert.equal(await missions.count(),operations.length)
   assert.equal(await missions.nth(stage).getAttribute('aria-pressed'),'true')
   assert.equal(await page.locator('#title').textContent(),op.title)
   if(fromResult)assert.match(await missions.nth(stage-1).getAttribute('class')||'',/\bcleared\b/)
 }
 const files=new Set()
 async function snapshot(name){
   await page.evaluate(()=>{
     const {g,paint,state}=window.inspectGame
     if(state!=='home')g.draw(true)
     if(state==='active')paint(60)
   })
   await page.screenshot({path:fileURLToPath(new URL('op'+id+'-'+name+'.png',output))})
   files.add(name)
 }
 await page.locator('#settingsBtn').click()
 await page.selectOption('#level',String(difficulty))
 await page.locator('#back').click()
 await snapshot('menu')
 const begin=await page.locator('#begin').boundingBox()
 let mouseX=Math.floor(begin.x+begin.width/2),mouseY=Math.floor(begin.y+begin.height/2)
 await page.mouse.click(mouseX,mouseY)
 await page.waitForFunction(()=>document.pointerLockElement===document.querySelector('#scene'),null,{timeout:8000})
 const start=await page.evaluate(observe,0)
 assert.equal(start.enemies.length,0)
 await page.keyboard.press('KeyF')
 await page.evaluate(()=>{const {g}=window.inspectGame;for(let i=0;i<302;i++)g.update(1/60)})
 let s=await page.evaluate(observe,0)
 assert.equal(s.enemies.length,op.sentries.length)
 assert.equal(s.level,difficulty)
 assert.equal(s.state,'active')
 const controls=new Set(),phases=new Set(),terminals=new Set()
 let reloaded=0,waypoints=[],planned=null,nextPlan=0,lastEvent='',lastProgress=0
 const updateInput=async keys=>{
   for(const k of new Set([...controls,...keys])){
     const down=keys.includes(k)
     if(down===controls.has(k))continue
     if(k==='left'||k==='right')await page.mouse[down?'down':'up']({button:k})
     else await page.keyboard[down?'down':'up'](k)
     if(down)controls.add(k)
     else controls.delete(k)
   }
 }
 async function turn(target,y,track=false){
   const p=s.position,angle=Math.atan2(p.x-target.x,p.z-target.z)-s.yaw-(track?s.kick:0)
   const yaw=Math.atan2(Math.sin(angle),Math.cos(angle))
   const pitch=Math.atan2(y-p.y,dist(p,target))-s.pitch-(track?s.recoil:0)
   const scale=.00205*s.sensitivity*(1-.47*s.ads)
   const dx=Math.round(-clamp(yaw,.32)/scale),dy=Math.round(-clamp(pitch,.18)/scale)
   if(dx||dy)await page.mouse.move(mouseX+=dx,mouseY+=dy)
   return Math.hypot(yaw,pitch)
 }
 const log=()=>({op:id,t:+s.time.toFixed(2),phase:s.phase,wave:s.wave,kills:s.kills,alive:s.enemies.length,
   shots:s.shots,hits:s.hits,hp:Math.round(s.hp),pos:[+s.position.x.toFixed(2),+s.position.z.toFixed(2)]})
 while(!s.ended&&s.time<200){
   assert.equal(s.state,'active')
   phases.add(s.phase)
   const {position:p,phase,objective,relay,exit,enemies}=s
   const event=[phase,s.wave,s.kills,objective?.x,objective?.z].join('/')
   if(event!==lastEvent){
     console.log(JSON.stringify({...log(),objective}))
     lastEvent=event
     lastProgress=s.time
   }
   if(s.time-lastProgress>50)break
   const keys=[]
   enemies.sort((a,b)=>dist(a,p)-dist(b,p))
   const target=enemies.find(e=>e.visible.length)
   if(!s.reload&&(!s.ammo||(!target&&s.ammo<18)||(phase===1&&s.ammo<30))){
     await page.keyboard.press('KeyR')
     reloaded++
   }
   if(target){
     // On regular difficulty track the muzzle rise during a defense, keeping
     // aim on the nearest visible part of the torso rather than chasing the head.
     const track=!!(phase===2&&difficulty)
     const y=track?(target.visible.includes(1.34)?1.34:target.visible[0]):target.visible[s.shots%target.visible.length]
     const error=await turn(target,y,track)
     if(error<.48)keys.push('right')
     if(!s.reload&&s.ads>.8&&error<.05)keys.push('left')
     planned=null
   }else{
     const station=objective||relay
     const goal=enemies[0]||(phase===3?exit:{x:station.x,z:station.z+(phase===1?1.6:2)})
     if(!planned||dist(planned,goal)>.9||s.time>=nextPlan){
       const world=await page.evaluate(()=>{
         const {boxes,bounds}=window.inspectGame.g.world
         return {bounds,boxes:boxes.map(({minX,maxX,minZ,maxZ,y0,y1})=>({minX,maxX,minZ,maxZ,y0,y1}))}
       })
       waypoints=route(world,p,goal)
       planned=goal
       nextPlan=s.time+1.45
     }
     while(waypoints.length&&dist(p,waypoints[0])<.32)waypoints.shift()
     if(waypoints.length){
       const next=waypoints[0]
       if(await turn(next,p.y)<.27)keys.push('KeyW')
     }else if(phase===1){
       await turn(station,station.y)
       keys.push('KeyF')
       terminals.add([station.x,station.z].join(','))
     }
   }
   await updateInput(keys)
   const before=s
   s=await page.evaluate(observe,3)
   if(s.shots>before.shots&&!files.has('combat'))await snapshot('combat')
   const name=terminals.size>1?'terminal-'+terminals.size:'terminal'
   if(s.phase===1&&s.progress>.3&&!files.has(name))await snapshot(name)
   if(s.phase===2&&s.guard>3&&!files.has('defense'))await snapshot('defense')
   if(s.phase===3&&s.progress>.1&&!files.has('extraction'))await snapshot('extraction')
 }
 await updateInput([])
 await snapshot(s.won?'result':'failed')
 console.log(JSON.stringify({...log(),won:s.won,state:s.state,score:s.score,terminals:[...terminals],guard:s.guard,reloaded}))
 assert.ok(s.won&&s.ended&&s.state==='result','Expected successful extraction '+JSON.stringify(s))
 assert.deepEqual([...phases],[0,1,2,3])
 assert.ok(s.hp>0&&s.hits>0&&!s.enemies.length&&reloaded&&files.has('combat'))
 assert.equal(s.kills,op.sentries.length+op.waves.flat().length)
 assert.equal(s.wave,op.waves.length)
 assert.equal(terminals.size,op.controls.length+1)
 if(op.hold)assert.ok(s.guard>=op.hold)
 assert.equal(await page.locator('#title').textContent(),'撤离成功')
 if(stage!==undefined)assert.equal(await page.locator('#next').isVisible(),id<operations.length)
}

const browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-unsafe-swiftshader']})
try{
 const page=await browser.newPage({viewport:{width:1600,height:900}})
 const errors=await setup(page)
 for(const [i,id] of ids.entries()){
   if(i&&id===ids[i-1])await page.goto('about:blank')
   await play(page,id,i>0&&id===ids[i-1]+1)
   assert.deepEqual(errors,[])
 }
}finally{await browser.close()}
