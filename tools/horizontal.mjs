// Gameplay capture for the local review reel. Uses only the game's own mix.
import {chromium} from 'playwright-core'
import {pathToFileURL} from 'node:url'
import fs from 'node:fs'
import path from 'node:path'
import {finished} from 'node:stream/promises'
import {execFileSync} from 'node:child_process'
import assert from 'node:assert/strict'
const take=process.argv[2]||'zombies5'
const [id,variant='main']=take.split('-')
assert.ok(/^\w+$/.test(variant))
assert.ok(/^(op|endless|zombies)[1-5]$/.test(id))
const out='review/horizontal/'+take
fs.mkdirSync('review/horizontal',{recursive:true})
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-unsafe-swiftshader','--disable-background-timer-throttling']})
try{
 const page=await browser.newPage({viewport:{width:1920,height:1080}})
 page.on('console',m=>console.log(m.text().slice(0,240)));page.on('pageerror',e=>console.error(e))
 await page.addInitScript(()=>{
   window.__BW_INSPECT__=window.__BW_MANUAL__=true
   localStorage.setItem('bw-settings-v1',JSON.stringify({quality:2,level:1,sensitivity:1,fov:63,volumeLevel:.72}))
   let s=123964;Math.random=()=>((s=Math.imul(1664525,s)+1013904223>>>0)/4294967296)
   // Tap the limiter output inside this page only. No device input.
   const nativeConnect=AudioNode.prototype.connect
   AudioNode.prototype.connect=function(dest,...args){
     if(dest===this.context.destination){
       window.mix=this.context.createMediaStreamDestination()
       nativeConnect.call(this,window.mix)
     }
     return nativeConnect.call(this,dest,...args)
   }
 })
 await page.goto(pathToFileURL(path.resolve('断潮行动.html')).href+'#'+id)
 await page.waitForFunction(()=>window.inspectGame&&document.querySelector('#load').hidden)
 await page.locator('#begin').click()
 const summary=await page.evaluate(async variant=>{
   const {g,paint}=window.inspectGame,p=g.player,stage=g.world.stage+1,campaign=document.body.dataset.mode==="op",undead=document.body.dataset.mode==="zombies"
   const screen=document.createElement('canvas');screen.width=1920;screen.height=1080
   const ctx=screen.getContext('2d',{alpha:false}),hud=document.querySelector('#hud'),scene=document.querySelector('#scene')
   const stream=screen.captureStream(0)
   stream.addTrack(mix.stream.getAudioTracks()[0])
   const rec=new MediaRecorder(stream,{mimeType:'video/webm;codecs=vp8,opus',videoBitsPerSecond:44000000,audioBitsPerSecond:256000})
   const chunks=[]
   rec.ondataavailable=e=>chunks.push(e.data)
   const done=new Promise(resolve=>rec.onstop=resolve)
   const {hypot,sin,cos,exp,atan2,min,max,abs}=Math
   const wrap=a=>atan2(sin(a),cos(a))
   const limit=(v,cap)=>max(-cap,min(cap,v))
   const dist=(x,z)=>hypot(x-p.position.x,z-p.position.z)
   const angle=(x,z)=>wrap(atan2(p.position.x-x,p.position.z-z)-p.yaw)
   let speedX=0,speedY=0,tick=1/60
   // Damped mouse velocity. Never read or cancel the camera's recoil.
   function face(x,y,z,rate=8){
     const yaw=angle(x,z),pitch=atan2(y-p.position.y,dist(x,z))-p.pitch
     const scale=g.config.sensitivity*.00205*(1-p.ads*.47)
     const f=1-exp(-tick*21)
     speedX+=(limit(yaw*rate,3.45-p.ads*1.84)-speedX)*f
     speedY+=(limit(pitch*rate,1.16)-speedY)*f
     g.look(Math.round(-speedX*tick/scale),Math.round(-speedY*tick/scale))
     return hypot(yaw,pitch)
   }
   const draw=()=>{
     g.draw();paint(60)
     ctx.drawImage(scene,0,0,1920,1080);ctx.drawImage(hud,0,0,1920,1080)
     stream.getVideoTracks()[0].requestFrame()
   }
   for(let j=0;j<12;j++){await new Promise(requestAnimationFrame);draw()}
   let last=performance.now(),start=last,frames=0,chosen=false
   const actions=[],timing=[]
   let target=null,nextLook=0,fireUntil=0,pauseUntil=0,holdUntil=0,hold=null,bursts=0
   let sight=false
   const check={walking:0,braced:0,close:0,longest:0,firstTen:0}
   function observe(t){
     // Intermittent observations of visible torso positions. Commit to a
     // contact through a burst, rather than cycling by nearest distance.
     if(t<nextLook)return
     nextLook=t+.084+.014*sin(7.22*t)
     const visible=g.enemies.positions.filter(q=>{
       q.y=1.23
       const d=q.distanceTo(p.position)
       return g.world.ray(p.position,q.clone().sub(p.position).normalize(),d)>d-.01
     })
     if(target){
       const gap=q=>hypot(q.x-target.x,q.z-target.z)
       const q=visible.sort((a,b)=>gap(a)-gap(b))[0]
       if(q&&gap(q)<.87){
         const r=.49/(t-target.at)
         target.vx=target.vx*.51+(q.x-target.x)*r
         target.vz=target.vz*.51+(q.z-target.z)*r
         Object.assign(target,{x:q.x,z:q.z,at:t})
         return
       }
       if(t-target.at<.28)return
       target=null
     }
     const cost=q=>dist(q.x,q.z)+abs(angle(q.x,q.z))*1.3
     const q=visible.sort((a,b)=>cost(a)-cost(b))[0]
     if(q)target={x:q.x,z:q.z,vx:0,vz:0,at:t,start:t}
   }
   function engage(t){
     const u=t-target.start,d=dist(target.x,target.z)
     const lead=min(.21,t-target.at+.093)
     const x=target.x+target.vx*lead+.052*sin(6.1*t)
     const z=target.z+target.vz*lead+.046*sin(5.8*t)
     const y=(undead?1.11:1.21)+.043*sin(t*4.4)-min(.16,max(0,d-6)*.017)
     const a=face(x,y,z,10.7)
     if(campaign&&d>3.4&&p.position.z>1.2&&u<(stage===4?1.2:.63)&&abs(angle(x,z))<.75&&!p.slide)g.keys.add('KeyW')
     if(campaign&&stage===2&&u>.45&&u<1.3)g.keys.add('KeyA')
     if(!campaign&&!undead&&u<.6&&a<.45)g.keys.add('KeyD')
     if(undead&&d<3.1&&p.position.z<17.1)g.keys.add('KeyS')
     sight=(!campaign||stage!==1&&stage!==4||g.kills>0)&&d>5.2&&a<(sight?.44:.26)&&(!undead||d<7.1&&variant!=='elite')
     if(sight)g.keys.add('aim')
     if((!undead||d<(variant==='elite'?3.82:5.6)||p.hp<64)&&!g.reload&&!g.throwing&&t>pauseUntil&&u>.165&&t-target.at<.13&&a<.021+.185/d){
       const length=[.50,.36,.456,.41,.54][bursts++%5]
       fireUntil=t+length;pauseUntil=fireUntil+.164+.04*sin(5*t)
     }
   }
   let slid=false,thrown=false,reloaded=false
   {
     g.action('KeyF')
     for(let j=0;j<300&&g.preparation>0;j++)g.update(1/60)
   }
   let testAim=null
   if(variant==='blast'){
     // Rehearse the available throws with the actual game physics. Pick a spot in frame.
     let mark,err=Infinity
     const fx=g.world.blastProps
     g.world.blastProps=function(point,...args){mark=point.clone();return fx.apply(this,[point,...args])}
     for(let j=0;j<27;j++){
       g.clear()
       speedX=speedY=0;mark=null
       const x=[-1.32,-1.6,-1.05][j%3],y=-.35-Math.floor(j/3)*.76
       for(let k=0;k<203;k++){
         if(k===20)g.keys.add('fire')
         if(k===38)g.keys.clear()
         if(k===52)g.action('KeyG')
         if(k<54)face(-2.08,.65,13.38,7.9)
         else if(k<100)face(x,y,13.38,10.6)
         else face(-1.91,.78,13.15,5.1)
         if(k===105)g.keys.add('KeyD')
         if(k===159)g.keys.clear()
         if(k===168)g.keys.add('KeyC')
         g.update(1/60)
       }
       if(!mark)continue
       const e=hypot(mark.x+1.39,mark.z-13.83)
       if(e<err){err=e;testAim={x,y,pos:mark.toArray()}}
       if(e<.67)break
     }
     console.log('Selected throw '+JSON.stringify(testAim))
     g.world.blastProps=fx
     g.clear();g.action('KeyF')
     for(let j=0;j<300;j++)g.update(1/60)
     speedX=speedY=0
   }
   if(variant==='elite'){
     // Reach the fifth wave using combat inputs before rolling the cameras.
     for(let j=1;j<=4;j++){
       const {g}=window.inspectGame,t=g.player
       for(let f=0;f<3600&&!g.rest&&!g.ended;f++){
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

       if(g.ended||!g.rest)throw new Error('Uncleared wave '+j)
       actions.push(['cleared',j,g.kills])
       g.action('Digit'+([1,2,3,1][j-1]))
       if(!g.reload&&g.ammo<30)g.action('KeyR')
       for(let n=0;n<141;n++)g.update(1/60)
       g.action('KeyF')
       for(let n=0;n<9;n++)g.update(1/60)
     }
     if(g.wave!==5)throw new Error('Wrong wave')
     await new Promise(res=>setTimeout(res,1000))
   }
   const initial=g.time
   const blast=g.world.blastProps
   g.world.blastProps=function(point,...args){actions.push(['boom',g.time-initial,...point.toArray()]);return blast.apply(this,[point,...args])}
   let restAt=0
   const spawnSprint=[0,1.62,1.27,0,1.73,1.10][stage]
   const sprint=campaign?spawnSprint:0
   function traverse(t){
     const aim=[[0,0],[.08,1.5],[-1.5,1.25],[0,0],[.23,1.55],[-.9,1.85]][stage]
     face(aim[0]+.32*sin(1.86*t),aim[1]+.14*sin(t*4),-1,6.8)
     g.keys.add('KeyW')
     if(t<sprint-.10)g.keys.add('ShiftLeft')
     if((stage===1||stage===4)&&!slid&&t>sprint-.15){
       g.action('KeyC');slid=true;actions.push(['slide',t])
     }
   }
   rec.start(700)
   // Let the browser select an encoder and complete its GPU readback warmup on the intro.
   const encoderStart=performance.now()
   for(let i=0;i<65;i++){await new Promise(requestAnimationFrame);draw()}
   last=start=performance.now()
   const preRoll=(start-encoderStart)*.001
   while(!g.ended&&g.time-initial<(campaign?9.2:variant==='elite'?21:undead?16.4:13)&&performance.now()-start<23200){
    await new Promise(requestAnimationFrame)
    const now=performance.now(),dt=testAim?1/60:Math.min(.062,Math.max(.001,(now-last)/1000))
    timing.push(now-last);last=now;frames++;tick=dt
    const t=g.time-initial
    g.keys.clear()
    if(t<sprint){
      traverse(t)
    }else if(testAim&&frames<=238){
       const k=frames-1
       if(k>=20&&k<38)g.keys.add('fire')
       if(k===52){g.action('KeyG');actions.push(['throw',t,testAim])}
       if(k<54)face(-2.08,.65,13.38,7.9)
       else if(k<100)face(testAim.x,testAim.y,13.38,10.6)
       else face(-1.91,.78,13.15,5.1)
       if(k>=105&&k<159)g.keys.add('KeyD')
       if(k>=168)g.keys.add('KeyC')
    }else if(variant==='drums'&&t<4.27){
      if(t<.9)face(-2.08,.65,13.38,7.9)
      else if(t<1.7)face(-1.94,.62,13.38,8.5)
      else face(-1.91,.58+.29*sin(1.58*t),13.15,5.1)
      if(t>.32&&t<.62)g.keys.add('fire')
      if(t>.86&&!thrown){g.action('KeyG');thrown=true;actions.push(['throw',t])}
      if(t>1.74&&t<2.67)g.keys.add('KeyD')
      if(t>2.80&&t<3.97)g.keys.add('KeyC')
      if(t>3.97)g.keys.add('KeyW')
    }else if(campaign&&stage===3&&t<3.7){
      // Throw just short of the barriers in the oil yard. Follow the rebound.
      if(t<.91)g.keys.add('KeyW')
      if(t<.9)face(-.72,-.26,10.2,6.9)
      else face(-1.23,.86,6.6,5.8)
      if(t>.44&&!thrown){g.action('KeyG');thrown=true;actions.push(['throw',t])}
      if(t>1.6&&t<2.55)g.keys.add('KeyA')
      if(t>2.31&&t<3.35)g.keys.add('KeyC')
      if(t>3.4)g.keys.add('KeyW')
    }else if(campaign&&!reloaded&&g.kills>=(stage===2?1:2)&&g.ammo<30){
      g.action('KeyR');reloaded=true;actions.push(['reload',t])
    }else if(g.rest){
      if(!restAt)restAt=t
      if(!g.reload&&g.ammo<30)g.action('KeyR')
      if(!chosen&&t>restAt+1.45){chosen=true;g.action('Digit1')}
      if(t>restAt+2.5)break
    }else if(t<holdUntil){
      const age=t-hold.time
      if(hold.sight&&age<.19)g.keys.add('aim')
      face(hold.x,1.05-.68*min(1,age*1.95),hold.z,5.4)
    }else{
      observe(t)
      if(target)engage(t)
      else{
        if(p.position.z>(campaign?.78:undead?12.8:13.3))g.keys.add('KeyW')
        if(!g.reload&&g.ammo<10)g.action('KeyR')
        face((campaign?1.5:3.8)*sin(.9*t),1.46,-2.2,4.3)
      }
    }
    if(!g.rest&&t<fireUntil)g.keys.add('fire')
    const shots=g.shots,kills=g.kills,phase=g.phase
    g.update(dt);draw()

    if(g.shots>shots){
      if(t<10)check.firstTen++
      if(p.move>.19)check.walking++
      if(p.ads>.9&&p.move<.12)check.braced++
      if(target&&dist(target.x,target.z)<7)check.close++
      check.longest=max(check.longest,g.burst+1)
    }
    if(g.kills>kills&&target){
      hold={x:target.x+target.vx*.15,z:target.z+target.vz*.15,time:t,sight}
      holdUntil=t+(undead?.316:.48)
      fireUntil=min(fireUntil,t+.145)
      target=null;sight=false
    }
    if(g.kills>kills||g.shots>shots&&shots%3===0)actions.push([+t.toFixed(2),g.shots,g.kills,Math.round(p.hp),+p.position.x.toFixed(1),+p.position.z.toFixed(1)])

   }
   window.captureCheck={...check,hits:g.hits,heads:g.heads,level:g.config.level}
   rec.stop();await done
   const blob=new Blob(chunks)
   window.getChunk=async offset=>{
    const part=await blob.slice(offset,offset+524288).arrayBuffer()
    const bytes=new Uint8Array(part)
    let s=''
    for(let i=0;i<bytes.length;i+=8192)s+=String.fromCharCode(...bytes.subarray(i,i+8192))
    return btoa(s)
   }
   timing.sort((a,b)=>a-b)
   return {duration:(performance.now()-start)*.001,gameSeconds:g.time-initial,cleared:g.cleared,preRoll,phase:g.phase,actions,p95:timing[Math.floor(.95*frames)],p99:timing[Math.floor(.99*frames)],max:timing.at(-1),position:p.position.toArray(),frames,shots:g.shots,kills:g.kills,bytes:blob.size}
 },variant)
 console.log(summary)
 fs.writeFileSync(out+'.json',JSON.stringify(summary,null,2))
 const stream=fs.createWriteStream(out+'.webm')
 for(let i=0;i<summary.bytes;i+=524288)stream.write(Buffer.from(await page.evaluate(i=>getChunk(i),i),'base64'))
 stream.end();await finished(stream)
 const check=await page.evaluate(()=>window.captureCheck)
 const probe=(...args)=>execFileSync('ffprobe',['-v','error',...args,out+'.webm'],{encoding:'utf8'})
 const {streams}=JSON.parse(probe('-show_entries','stream=codec_name,channels,width,height','-of','json'))
 const pts=probe('-select_streams','v:0','-show_entries','frame=pts_time','-of','csv=p=0')
   .trim().split(/\s+/).map(Number).filter(t=>t>=summary.preRoll)
 const maxGap=Math.max(...pts.map((t,i)=>t-(i?pts[i-1]:summary.preRoll)))
 console.log('Input and capture checks',{...check,streams,maxGap})
 assert.ok(streams.some(s=>s.codec_name==='opus'&&s.channels>0))
 assert.ok(streams.some(s=>s.width===1920&&s.height===1080))
 assert.ok(summary.duration>6.5&&check.level===1)
 if(!id.startsWith('op'))assert.ok(summary.shots&&summary.kills)
 fs.writeFileSync(out+'-cadence.json',JSON.stringify({...check,streams,maxGap,frames:pts.length,fps:pts.length/summary.duration}))
 console.log('Captured FPS',pts.length/summary.duration)
}finally{await browser.close()}
