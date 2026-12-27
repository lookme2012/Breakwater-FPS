import {chromium} from 'playwright-core'
import path from 'node:path'
import {pathToFileURL} from 'node:url'
import assert from 'node:assert/strict'
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-unsafe-swiftshader']})
try{
 const [w='1366',quality='1',count='126']=process.argv.slice(2)
 const page=await browser.newPage({viewport:{width:+w,height:Math.round(+w*9/16)}})
 const errors=[],external=[]
 page.on('console',m=>{if(m.type()==='error')errors.push(m.text());console.log(m.text().slice(0,600))})
 page.on('pageerror',e=>{errors.push(e.message);console.log(e)})
 page.on('request',request=>{if(/^https?:/.test(request.url()))external.push(request.url())})
 await page.addInitScript(q=>{window.__BW_INSPECT__=true;localStorage.setItem('bw-settings-v1',JSON.stringify({quality:q}))},+quality)
 await page.goto(pathToFileURL(path.resolve('断潮行动.html')).href)
 await page.waitForFunction(()=>window.inspectGame&&document.querySelector('#load').hidden)
 console.log('initial',await page.evaluate(()=>{
   const {render}=window.inspectGame
   const gl=render.renderer.getContext(),info=gl.getExtension('WEBGL_debug_renderer_info')
   return [info?gl.getParameter(info.UNMASKED_RENDERER_WEBGL):'unknown',gl.drawingBufferWidth,gl.drawingBufferHeight]
 }))
 await page.locator('#begin').click()
 await page.waitForFunction(()=>document.pointerLockElement!==null,null,{timeout:5000})
 await page.mouse.move(535,333)
 await page.keyboard.down('w')
 await page.mouse.down()
 const perf=await page.evaluate(async count=>{
   const {g,render}=window.inspectGame,probe=count>126,events=[]
   let updateMS=0,drawMS=0
   if(probe){
     const u=g.update,d=g.draw
     const gl=render.renderer.getContext()
     for(const op of ['drawElements','drawElementsInstanced','drawArrays','drawArraysInstanced','compileShader','linkProgram','getProgramParameter','texSubImage2D','texImage2D','generateMipmap','bufferData','bufferSubData','getUniformLocation','bindFramebuffer','clear']){
       const call=gl[op].bind(gl)
       gl[op]=(...a)=>{
         const t=performance.now(),result=call(...a),elapsed=performance.now()-t
         if(elapsed>3)console.log(JSON.stringify({op,time:g.time,elapsed,params:a.filter(x=>typeof x==='number')}))
         return result
       }
     }
     let prev=0
     const check=()=>{
       const list=render.renderer.info.programs
       if(list.length>prev)console.log('programs',g.time,list.length,list.slice(prev).map(p=>p.name||p.type).join(','))
       prev=list.length
     }
     g.update=dt=>{const s=performance.now();u(dt);updateMS=performance.now()-s}
     g.draw=refresh=>{const s=performance.now();d(refresh);drawMS=performance.now()-s;check()}
   }
   for(let i=0;i<22;i++)await new Promise(requestAnimationFrame)
   const frames=[]
   const start=performance.now()
   for(let n=0;n<count;n++){
     await new Promise(requestAnimationFrame)
     frames.push(performance.now())
     if(probe)events.push({n,dt:+(frames.at(-1)-(frames.at(-2)??start)).toFixed(2),update:+updateMS.toFixed(2),draw:+drawMS.toFixed(2),calls:render.renderer.info.render.calls,shots:g.shots,hp:g.player.hp})
     if(frames.at(-1)-start>count*60||g.ended)break
   }
   const stop=performance.now()
   if(probe){
    const percentile=field=>events.map(x=>x[field]).sort((a,b)=>a-b)[Math.floor(.95*events.length)]
    console.log(JSON.stringify({updateP95:percentile('update'),submitP95:percentile('draw'),callsP95:percentile('calls')}))
    for(const e of events.filter(e=>e.dt>32||e.draw+e.update>16).slice(0,16))console.log(JSON.stringify(e))
   }
   const durations=frames.map((t,i)=>t-(i?frames[i-1]:start)).sort((a,b)=>a-b)
   const pct=n=>durations[Math.min(durations.length-1,Math.floor(n*durations.length))]
   return {frames:frames.length,fps:1000*frames.length/(stop-start),p95ms:pct(.95),p99ms:pct(.99),over34ms:durations.filter(t=>t>34).length,time:g.time,ammo:g.ammo,shots:g.shots,position:g.player.position}
 },Number(count))
 console.log(perf)
 await page.mouse.up()
 await page.keyboard.up('w')
 await page.keyboard.press('p')
 await page.waitForFunction(()=>window.inspectGame.state==='pause')
 await page.locator('#begin').click()
 await page.waitForFunction(()=>window.inspectGame.state==='active')
 console.log('resume',await page.evaluate(()=>window.inspectGame.g.time))
 assert.ok(perf.shots>0)
 assert.deepEqual(errors,[])
 assert.deepEqual(external,[])
}finally{await browser.close()}
