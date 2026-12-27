import {chromium} from 'playwright-core'
import fs from 'node:fs'
import assert from 'node:assert/strict'
const folder='review/survival/'
fs.mkdirSync(folder,{recursive:true})
const b=await chromium.launch({channel:'chrome',headless:true,args:['--enable-unsafe-swiftshader']})
const p=await b.newPage({viewport:{width:1440,height:810}})
const errors=[]
p.on('pageerror',e=>{console.error(e);errors.push(e.message)})
p.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,300))})
p.on('request',r=>{if(/^https?:/.test(r.url()))errors.push(r.url())})
await p.addInitScript(()=>{
  window.__BW_INSPECT__=window.__BW_MANUAL__=true
  let s=23736;Math.random=()=>((s=Math.imul(s,1664525)+1013904223>>>0)/4294967296)
})
const loaded=id=>p.waitForFunction(x=>window.inspectGame&&document.querySelector('#load').hidden&&window.inspectGame.g.world.stage===+x.slice(-1)-1&&document.body.dataset.mode===x.slice(0,-1),id)
const tick=n=>p.evaluate(n=>{
 const {g}=window.inspectGame
 for(let j=0;j<n;j++)g.update(1/60)
 return [g.deployment,g.player.hp,g.enemies.alive,g.wave,g.time,g.elapsed]
},n)
const snap=async id=>{
 await p.evaluate(()=>{const {g,paint,state}=window.inspectGame;if(state==='active'){g.draw(true);paint(60)}})
 await p.screenshot({path:folder+id+'.jpg',quality:92})
}
async function launch(id){
 await p.goto(new URL('../断潮行动.html#'+id,import.meta.url).href);await loaded(id)
 await snap(id+'-menu')
 await p.locator('#begin').click()
 await p.waitForFunction(()=>!!document.pointerLockElement)
 const stationary=await tick(780)
 assert.deepEqual(stationary.slice(0,4),['ready',100,0,0])
 assert.equal(stationary[5],0)
 await snap(id+'-ready')
 if(id.endsWith('1')||id.endsWith('5')){
   await p.keyboard.down('w');await tick(95);await p.keyboard.up('w')
 }else await p.keyboard.press('KeyF')
 const counting=await tick(188)
 assert.deepEqual(counting.slice(0,4),['countdown',100,0,0])
 await snap(id+'-countdown')
 const report=await p.evaluate(()=>{
   const {g}=window.inspectGame
   for(let j=0;j<320&&g.deployment;j++)g.update(1/60)
   const player=g.player.position,actors=g.enemies.positions
   return {alive:g.enemies.alive,hp:g.player.hp,wave:g.wave,min:Math.min(...actors.map(q=>q.distanceTo(player))),
     visible:actors.filter(q=>{
       for(const y of [.85,1.39,1.68]){
         q.y=y;const dir=q.clone().sub(player),d=dir.length()
         if(g.world.ray(player,dir.normalize(),d)>=d-.02)return true
       }
       return false
     }).length}
 })
 console.log(id,JSON.stringify(report))
 assert.equal(report.hp,100);assert.ok(report.min>16.95);assert.equal(report.visible,0)
 assert.equal(report.wave,id.startsWith('op')?0:1)
 assert.ok(report.alive>=3)
 await snap(id+'-entered')
}
try{
 const args=process.argv.slice(2)
 const ids=args.length?args:['op5','zombies5','endless1',...['op','endless','zombies'].flatMap(m=>[1,2,3,4,5].map(i=>m+i))]
 for(const id of new Set(ids)){
   await launch(id)
   if(id==='zombies5'||id==='endless1'){
     await play(id)
   }
   assert.deepEqual(errors,[])
   await p.goto('about:blank')
 }
}finally{await b.close()}

async function play(id){
 const waves=id==='zombies5'?5:2
 const upgrades=[0,0,0]
 for(let j=0;j<waves;j++){
   if(j===4){
     assert.equal(await p.evaluate(()=>window.inspectGame.g.elite),true)
     await snap(id+'-elite')
   }
   let captured=false
   for(let k=0;k<90;k++){
     const event=await p.evaluate(()=>{
       const {g}=window.inspectGame,t=g.player
       for(let f=0;f<60&&!g.rest&&!g.ended;f++){
         const targets=g.enemies.positions.sort((a,b)=>a.distanceTo(t.position)-b.distanceTo(t.position))
         const nearest=targets.find(q=>{
           q.y=1.25;const v=q.clone().sub(t.position),d=v.length()
           return g.world.ray(t.position,v.normalize(),d)>=d-.01
         })
         g.keys.clear()
         const q=nearest||targets[0]
         if(q){
           const dx=q.x-t.position.x,dz=q.z-t.position.z,d=Math.hypot(dx,dz)
           const y=document.body.dataset.mode==='zombies'?1.07:1.36
           const angle=Math.atan2(-dx,-dz)-t.yaw-t.kickX
           const pitch=Math.atan2(y-t.position.y,d)-t.pitch-t.recoil
           const a=Math.atan2(Math.sin(angle),Math.cos(angle)),scale=.00205*(1-t.ads*.47)
           g.look(-Math.min(.12,Math.max(-.12,a))/scale,-pitch/scale)
           if(nearest){if(d>4)g.keys.add('aim');if(Math.abs(a)<.15)g.keys.add('fire')}
           else if(!g.reload&&g.ammo<13)g.action('KeyR')
         }
         g.update(1/60)
       }
       g.keys.clear()
       return {k:g.kills,h:g.player.hp,r:g.rest,w:g.wave,a:g.enemies.alive,p:g.perks}
     })
     if(event.h<=0||event.r>0||k>88){
       console.log('wave',event)
       assert.ok(event.h>0&&event.r>0)
       break
     }
     if(event.k&& !captured){await snap(id+'-fight'+j);captured=true}
   }
   await snap(id+'-upgrades')
   const which=j%3
   upgrades[which]++
   await p.keyboard.press('Digit'+(which+1))
   await p.keyboard.press('Digit'+((which+1)%3+1))
   assert.deepEqual(await p.evaluate(()=>window.inspectGame.g.perks),upgrades)
   if(j===1){
     assert.equal((await tick(510))[3],2)
     assert.equal((await tick(35))[3],3)
   }else{
     await p.keyboard.press('KeyF');assert.equal((await tick(12))[3],j+2)
   }
 }
 await p.keyboard.press('KeyP')
 await p.locator('#settle').click()
 await snap(id+'-result')
 assert.equal(await p.locator('#title').innerText(),'生存报告')
 assert.ok((await p.locator('#best').textContent()).includes('最高通过 '+waves+' 波'))
 await p.locator('#begin').click()
 assert.deepEqual((await tick(3)).slice(0,4),['ready',100,0,0])
 assert.deepEqual(await p.evaluate(()=>window.inspectGame.g.perks),[0,0,0])
 // Let the next wave reach an idle player and verify a zero-clear loss cannot erase the best.
 await p.keyboard.press('KeyF')
 assert.equal((await tick(60*80))[1],0)
 await snap(id+'-defeat')
 assert.equal(await p.locator('#title').innerText(),'生存报告')
 await p.locator('#home').click()
 await p.reload()
 await loaded(id)
 assert.ok((await p.locator('#best').textContent()).includes('最高通过 '+waves+' 波'))
 console.log(id,'Defeat, menu return and persisted best OK')
}
