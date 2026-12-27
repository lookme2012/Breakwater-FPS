import {chromium} from 'playwright-core'
import assert from 'node:assert/strict'
const b=await chromium.launch({channel:'chrome',headless:true})
try{
 const page=await b.newPage({viewport:{width:1280,height:720}})
 const errors=[]
 page.on('pageerror',e=>errors.push(e.message))
 page.on('request',r=>{if(/^https?:/.test(r.url()))errors.push(r.url())})
 await page.addInitScript(()=>{window.__BW_INSPECT__=window.__BW_MANUAL__=true})
 await page.goto(new URL('../断潮行动.html',import.meta.url).href)
 for(const i of [0,4,3,1,2,0]){
   if(await page.evaluate(()=>location.hash)!=='#op'+(i+1)&&i!==await page.evaluate(()=>window.inspectGame?.g.world.stage??0))
     await page.locator('#missions button').nth(i).click()
   await page.waitForFunction(x=>window.inspectGame?.g.world.stage===x&&document.querySelector('#load').hidden,i)
   const btn=page.locator('#missions button').nth(i)
   assert.equal(await btn.getAttribute('aria-pressed'),'true')
   console.log('Loaded',i+1,await page.locator('#title').innerText())
 }
 for(const [mode,id] of [['endless',0],['zombies',4],['op',0]]){
   await page.locator('#modes [data-mode="'+mode+'"]').click()
   await page.waitForFunction(mode=>!!window.inspectGame&&document.querySelector('#load').hidden&&document.body.dataset.mode===mode,mode)
   const map=page.locator('#missions button').nth(id)
   if(await map.getAttribute('aria-pressed')!=='true')await map.click()
   await page.waitForFunction(([mode,id])=>window.inspectGame?.g.world.stage===id&&document.querySelector('#load').hidden&&document.body.dataset.mode===mode,[mode,id])
   assert.equal(await page.locator('#modes button[aria-pressed="true"]').getAttribute('data-mode'),mode)
   assert.equal(await page.evaluate(()=>window.inspectGame.g.enemies.alive),0)
   console.log('Mode loaded',mode,id+1)
 }
 await page.locator('#begin').click()
 const q=await page.evaluate(()=>{
   const g=window.inspectGame.g
   const tick=n=>{for(let i=0;i<n;i++)g.update(.01)}
   g.keys.add('fire');tick(11);g.keys.clear();g.action('KeyR');tick(184);g.action('KeyG');tick(14)
   const result=[g.ammo,g.grenades,g.throwing>0]
   tick(98);result.push(g.throwing===0)
   return result
 })
 assert.deepEqual(q,[30,2,true,true]);console.log('Reload-to-throw queue OK')
 assert.deepEqual(errors,[])
}finally{await b.close()}
