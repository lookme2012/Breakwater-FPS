import {chromium} from 'playwright-core'
import assert from 'node:assert/strict'
import path from 'node:path'
import {pathToFileURL} from 'node:url'
import {launchGrenade,stepGrenade,initPlayer} from '../src/physics.js'
import * as T from 'three'
const testGrenade=(dt,blocked)=>{
 const player=initPlayer(),camera=new T.PerspectiveCamera(),g={mesh:new T.Group(),vel:new T.Vector3()}
 const world={boxes:blocked?[{minX:-5,maxX:5,minZ:18.4,maxZ:18.61,y0:0,y1:4,kind:'metal'}]:[]}
 launchGrenade(g,camera,player,world)
 const m=g.mesh.position
 if(blocked)assert.ok(m.z>18.66)
 else assert.ok(m.distanceTo(player.position)>.6&&m.x<-.1&&m.y<1.59)
 let contacts=0,minimum=Infinity
 while(g.fuse>0){
  stepGrenade(g,dt,world,()=>contacts++)
  minimum=Math.min(minimum,m.z)
  assert.ok(m.y>=.057999)
 }
 assert.ok(contacts>0)
 if(blocked)assert.ok(minimum>=18.66&&m.z>19)
 return {dt,blocked,minimum,contacts,z:m.z}
}
for(const blocked of [false,true])for(const dt of [1/95,1/144])console.log(testGrenade(dt,blocked))
const browser=await chromium.launch({channel:'chrome',headless:true})
try{
 const page=await browser.newPage({viewport:{width:1280,height:720}})
 const errors=[]
 page.on('pageerror',e=>errors.push(e.message))
 await page.addInitScript(()=>{window.__BW_INSPECT__=window.__BW_MANUAL__=true})
 await page.goto(pathToFileURL(path.resolve('断潮行动.html')).href)
 await page.waitForFunction(()=>window.inspectGame&&document.querySelector('#load').hidden)
 await page.locator('#begin').click()
 const stats=await page.evaluate(()=>{
  const {g}=window.inspectGame,p=g.player,k=g.keys
  const burst=[]
  for(const hz of [30,60,120,144]){
   g.clear()
   const dt=1/hz
   k.add('aim')
   let raised=0,peak=0
   while(p.ads<.999&&g.time<1){g.update(dt);raised=g.time}
   const start=g.time
   k.add('fire')
   while(g.time-start<1-.00001){g.update(dt);peak=Math.max(peak,p.recoil)}
   k.clear()
   const shots=g.shots
   for(let i=0;i<Math.ceil(hz*.5);i++)g.update(dt)
   burst.push({hz,raised,shots,peak,settled:p.recoil})
  }
  const tick=(n)=>{for(let i=0;i<n;i++)g.update(.01)}
  g.clear()
  k.add('tap');tick(4);k.add('tap');tick(18)
  const taps=g.shots
  g.action('KeyR');tick(105)
  const early=g.ammo
  tick(20);const inserted=g.ammo
  tick(80);const reserve=g.reserve
  g.clear()
  k.add('fire');tick(272);k.clear()
  const dry=g.ammo===0&&g.reload>0&&p.emptyReload
  tick(205)
  return {burst,taps,early,inserted,reserve,dry,full:g.ammo,reload:g.reload}
 })
 console.log(JSON.stringify(stats))
 for(const r of stats.burst){
  assert.equal(r.shots,12)
  assert.ok(r.raised<.24&&r.peak<.04&&r.settled<.0001)
 }
 assert.equal(stats.taps,2)
 assert.equal(stats.early,28)
 assert.equal(stats.inserted,30)
 assert.equal(stats.reserve,148)
 assert.ok(stats.dry&&stats.full===30&&!stats.reload)
 assert.deepEqual(errors,[])
}finally{await browser.close()}
