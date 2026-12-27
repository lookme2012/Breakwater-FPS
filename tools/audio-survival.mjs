import {chromium} from 'playwright-core'
import {readFile} from 'node:fs/promises'
import assert from 'node:assert/strict'

// Exercise the actual Web Audio graph offline without a server or audio files.
const source=await readFile(new URL('../src/audio.js',import.meta.url))
const browser=await chromium.launch({channel:'chrome',headless:true})
try{
  const page=await browser.newPage()
  const result=await page.evaluate(async ({uri,rate})=>{
    const {createAudio}=await import(uri)
    function setup(seconds,zombies){
      const ctx=new OfflineAudioContext(2,rate*seconds,rate),sources=[]
      // Offline contexts only resume after a scheduled suspension.
      ctx.resume=()=>Promise.resolve()
      window.AudioContext=function(){return ctx}
      const make=ctx.createBufferSource.bind(ctx)
      ctx.createBufferSource=()=>{const src=make();sources.push(src);return src}
      const audio=createAudio(zombies)
      audio.prime();audio.start();audio.setVolume(1)
      delete ctx.resume
      return {ctx,sources,audio}
    }
    function tone({sources},hz){
      const bed=sources.find(s=>s.loop&&s.buffer.numberOfChannels===2).buffer
      const data=bed.getChannelData(0)
      let a=0,b=0
      for(let i=0;i<data.length;i++){
        const w=2*Math.PI*i*hz/bed.sampleRate
        a+=data[i]*Math.sin(w);b+=data[i]*Math.cos(w)
      }
      return Math.hypot(a,b)*2/data.length
    }
    const day=setup(1),night=setup(13,true)
    const {ctx,sources,audio}=night
    const left={x:-4,y:1.6,z:0},right={...left,x:4}
    audio.play('groan',left,.05)
    audio.play('claw',right,1.55)
    audio.play('siren',left,2.05)
    audio.play('cache',right,3.55)
    const begin=sources.length,groans=[]
    for(let i=0;i<400;i++){
      const t=5+i*.01,p=i%3?right:left
      const before=sources.length
      audio.play('groan',p,t)
      if(sources.length>before)groans.push(sources.at(-1))
      audio.play('claw',p,t)
      if(i%9===0)audio.play('shot',null,t)
      if(i%59===0)audio.play('hurt',null,t)
    }
    const crowd=sources.length-begin
    audio.play('boom',left,6);audio.play('siren',null,6.25)
    audio.play('cache',null,7);audio.play('groan',left,9.5)
    const pause=ctx.suspend(9.7).then(()=>{audio.setActive(false);audio.play('siren');return ctx.resume()})
    const unpause=ctx.suspend(10.6).then(()=>{audio.setActive(true);audio.play('groan',left);return ctx.resume()})
    const mute=ctx.suspend(11.5).then(()=>{audio.setVolume(0);audio.play('cache');return ctx.resume()})
    const output=await ctx.startRendering()
    await Promise.all([pause,unpause,mute])
    const channels=[output.getChannelData(0),output.getChannelData(1)]
    const rms=(from,to)=>channels.map(data=>{
      let square=0
      for(let i=from*rate|0;i<to*rate;i++)square+=data[i]**2
      return Math.sqrt(square/((to-from)*rate))
    })
    let peak=0
    for(const data of channels)for(const v of data)peak=Math.max(peak,Math.abs(v))
    return {peak,crowd,samples:new Set(groans.map(s=>s.buffer)).size,pitches:new Set(groans.map(s=>s.playbackRate.value)).size,
      day:[tone(day,49),tone(day,53)],night:[tone(night,49),tone(night,53)],
      groan:rms(.06,.78),claw:rms(1.56,1.84),siren:rms(2.1,2.99),cache:rms(3.55,3.8),bed:rms(4.3,5),
      paused:rms(10.2,10.5),resumed:rms(10.7,11.2),muted:rms(12,13)}
  },{uri:'data:text/javascript;base64,'+source.toString('base64'),rate:Number(process.argv[2]||48000)})
  console.log(result)
  assert.ok(result.peak>0&&result.peak<1)
  assert.ok(result.crowd<110&&result.samples>1&&result.pitches>5)
  assert.ok(result.day[0]>result.day[1]*5&&result.night[1]>result.night[0]*5)
  assert.ok(result.groan[0]>result.groan[1]*2&&result.claw[1]>result.claw[0]*2)
  for(const [l,r] of [result.siren,result.cache])assert.ok(l>.025&&Math.abs(1-l/r)<.12)
  assert.ok(result.bed.every(v=>v>.001&&v<.03)&&result.resumed[0]>.025)
  assert.ok([...result.paused,...result.muted].every(v=>v<1e-6))
}finally{await browser.close()}
