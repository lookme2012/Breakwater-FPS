import {chromium} from 'playwright-core'
import {pathToFileURL} from 'node:url'
import path from 'node:path'
import assert from 'node:assert/strict'
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-unsafe-swiftshader']})
const errors=[]
try {
 const page=await browser.newPage({viewport:{width:1280,height:720}})
 page.on('console',m=>{if(m.type()==='error')errors.push(m.text());console.log(m.text().slice(0,650))})
 page.on('pageerror',e=>{errors.push(e);console.log(e)})
 await page.addInitScript(()=>{
   window.__BW_INSPECT__=true;window.__BW_MANUAL__=true
   let s=123964;Math.random=()=>((s=Math.imul(1664525,s)+1013904223>>>0)/4294967296)
 })
 await page.goto(pathToFileURL(path.resolve('断潮行动.html')).href)
 await page.waitForFunction(()=>window.inspectGame&&document.querySelector('#load').hidden,null,{timeout:30000})
 const run=func=>page.evaluate(func)
 const step=async duration=>page.evaluate(duration=>{
  const {g}=window.inspectGame
  for(let i=0;i<duration;i+=16)g.update(Math.min(16,duration-i)*.001)
  return {hp:g.player.hp,shots:g.shots,alive:g.enemies.alive,grenades:g.grenades,ammo:g.ammo,phase:g.phase,kills:g.kills}
 },duration)
 await page.locator('#controlsBtn').click()
 assert.ok(await page.locator('#controls').isVisible())
 await page.keyboard.press('Escape')
 await page.locator('#settingsBtn').click()
 await page.selectOption('#quality','0')
 await page.check('#contrast')
 assert.equal(await run(()=>window.inspectGame.g.config.contrast),true)
 await page.locator('#back').click()
 await page.locator('#begin').click()
 assert.equal(await run(()=>window.inspectGame.state),'active')
 await page.keyboard.down('w');await page.keyboard.down('Shift')
 await step(150);await page.keyboard.press('Space');await step(280)
 assert.ok(await run(()=>window.inspectGame.g.player.feet>.8))
 await page.keyboard.up('Shift');await page.keyboard.up('w')
 await page.mouse.down()
 assert.equal((await step(50)).ammo,29)
 await page.mouse.up();await page.keyboard.press('r')
 assert.equal((await step(2130)).ammo,30)
 await page.keyboard.press('g')
 assert.equal((await step(2650)).grenades,2)
 await page.keyboard.press('p')
 assert.equal(await run(()=>window.inspectGame.state),'pause')
 await page.locator('#restart').click()
 assert.equal((await step(50)).hp,100)
 const calm=await step(65000)
 assert.equal(calm.hp,100);assert.equal(calm.alive,0)
 await page.keyboard.press('KeyF')
 assert.equal((await step(4800)).alive,0)
 assert.equal((await step(250)).alive,4)
 console.log('idling after deployment',await step(95000))
 assert.equal(await run(()=>window.inspectGame.state),'result')
 assert.equal(await page.locator('#title').textContent(),'行动失败')
 await page.locator('#begin').click()
 assert.equal((await step(50)).kills,0)
 await page.keyboard.press('KeyF')
 await step(5050)
 // Play using the same movement and fire commands. Do not modify health, hits, objectives or actors.
 const result=await run(()=>{
   const {g,paint}=window.inspectGame,p=g.player,dt=1/60
   function report(msg){console.log(msg,JSON.stringify([g.time,g.phase,g.wave,g.kills,g.shots,p.hp,p.position]))}
   function face(x,y,z){
    const dx=x-p.position.x,dz=z-p.position.z,dy=y-p.position.y
    p.yaw=Math.atan2(-dx,-dz)-p.kickX;p.pitch=Math.atan2(dy,Math.hypot(dx,dz))-p.recoil
   }
   function fight(phase){
    for(let i=0;i<3900&&g.phase===phase&&!g.ended;i++){
      const targets=g.enemies.positions.sort((a,b)=>a.distanceTo(p.position)-b.distanceTo(p.position))
      const e=targets.find(t=>{
       t.y=1.36;const d=t.distanceTo(p.position)
       return g.world.ray(p.position,t.clone().sub(p.position).normalize(),d)>d-.01
      })
      g.keys.delete('fire')
      if(e){
        g.keys.add('aim')
        face(e.x,i%24<14?1.53:1.24,e.z)
        if(p.ads>.8)g.keys.add('fire')
      }else if(g.ammo<16)g.action('KeyR')
      g.update(dt)
    }
    g.keys.clear()
    report('engaged')
   }
   function walk(...route){
     for(const [x,z] of route){
      for(let j=0;j<520&&!g.ended;j++){
       if(Math.hypot(x-p.position.x,z-p.position.z)<.24)break
       face(x,p.position.y,z);g.keys.add('KeyW')
       g.update(dt)
       if(j===519){report('blocked en route to '+x+', '+z);return}
      }
     }
     g.keys.clear()
     for(let i=0;i<26;i++)g.update(dt)
     report('arrived')
   }
   fight(0)
   if(g.phase===1){
     walk([0,1],[-1.9,.12],[-1.9,-3.75],[.3,-5.5],[.35,-14.27])
     g.keys.add('KeyF')
     for(let i=0;i<123;i++)g.update(dt)
     g.keys.clear()
     report('relay')
   }
   if(g.phase===2)fight(2)
   if(g.phase===3){
     walk([-.7,-14.6],[-4.2,-16.8],[-4.6,-22.6],[-7.8,-26.06],[-12.94,-26.2],[-13.05,-24.67],[-16.9,-24.67],[-17.1,-27],[-19,-29])
     for(let i=0;i<120;i++)g.update(dt)
   }
   g.draw(true);paint(60)
   return {won:g.won,phase:g.phase,hits:g.hits,shots:g.shots,alive:g.enemies.alive,kills:g.kills,hp:p.hp}
 })
 console.log('extraction',result)
 await page.screenshot({path:'review/mission-test.png'})
 assert.ok(result.won)
 assert.equal(result.kills,13)
 assert.deepEqual(errors,[])
}finally{await browser.close()}
