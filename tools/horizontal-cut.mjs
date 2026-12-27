// Run after horizontal.mjs. All material comes from the captured local match.
import fs from 'node:fs'
import {execFileSync} from 'node:child_process'
import assert from 'node:assert/strict'
const dir='review/horizontal/'
const cuts=[
 // source, offset after preroll, length in frames, title, subtitle, accent, display time
 ['op5',.167,210,'断潮行动','BREAKWATER   /   隔离车站','#ffba52',2.5],
 ['op1',.490,159,'诺维克水电站','战役   /   HYDRO STATION','#ffba52',1.71],
 ['op2',.167,156,'落日封港','战役   /   LOCKDOWN','#ffba52',1.84],
 ['op4',5.033,201,'最后船坞','战役   /   DRY DOCK','#ffba52',1.97],
 ['op3-blast',.107,240,'冷雾断流','战役   /   WHITEOUT','#ffba52',2.09],
 ['endless1',4.489,300,'无尽模式','ENDLESS   /   水电站','#72fae7',2.21],
 ['zombies5',8.182,165,'僵尸模式','OUTBREAK   /   隔离车站','#ff835e',2.07],
 ['zombies5-elite',8.062,186,'重型尸潮','OUTBREAK   /   第 05 波','#ff835e',1.9],
 ['zombies5-elite',17.426,183]
]
const total=cuts.reduce((x,q)=>x+q[2],0)
assert.equal(total,1800)
const args=[],vf=[],af=[]
const num=n=>n.toFixed(6)
let offset=0
for(let i=0;i<cuts.length;i++){
 const [id,at,frames]=cuts[i],q=JSON.parse(fs.readFileSync(dir+id+'.json')),duration=frames/60
 assert.ok(at+duration<q.duration)
 console.log(num(offset),id,at,at+duration)
 args.push('-threads','3','-ss',num(q.preRoll+at-.04),'-t',num(duration+.18),'-i',dir+id+'.webm')
 vf.push('['+i+':v]trim=start=0.04,settb=1/60000,setpts=N*1000,trim=end_frame='+frames+'[f'+i+']')
 // MediaRecorder and Web Audio delay the gun report by three video frames.
 const leading=(i===0?.04:0)+.05
 const samples=frames*800+(i?1920:0)+(i<cuts.length-1?1920:0)
 af.push('['+i+':a]aresample=48000,atrim=start_sample='+Math.round(leading*48000)+':end_sample='+(samples+Math.round(leading*48000))+',asetpts=PTS-STARTPTS[a'+i+']')
 offset+=duration
}
const vd=cuts.map((c,i)=>'[f'+i+']').join('')+'concat=n='+cuts.length+':v=1:a=0,settb=1/60000,setpts=N*1000,fps=60,setsar=1'
for(let i=1;i<cuts.length;i++){
 af.push((i>1?'[mix'+(i-1)+']':'[a0]')+'[a'+i+']acrossfade=ns=3840:c1=qsin:c2=qsin[mix'+i+']')
}
af.push('[mix'+(cuts.length-1)+']afade=t=in:d=.017,afade=t=out:st=29.865:d=.135,apad=whole_dur=30,atrim=end=30[aud]'.replaceAll('d=.','d=0.'))
const run=(a,opts={})=>execFileSync('ffmpeg',['-loglevel','error','-y',...a],{stdio:'inherit',...opts})
if(process.argv.includes('--mix')){
 run([...args,'-filter_complex',af.join(';'),'-map','[aud]','-c:a','pcm_f32le',dir+'mix.wav'])
}else if(process.argv.includes('--titles')){
 const {chromium}=await import('playwright-core')
 const browser=await chromium.launch({channel:'chrome',headless:true})
 try{
 const page=await browser.newPage()
 const mark=fs.readFileSync('index.html','utf8').match(/<symbol id="insignia".*? d="([^"]+)"/)[1]
 for(let i=0;i<cuts.length;i++){
   if(!cuts[i][3])continue
   const url=await page.evaluate(({i,cue,mark})=>{
     const [,,,label,sub,col]=cue,can=document.createElement('canvas')
     can.width=1440;can.height=480
     const c=can.getContext('2d')
     c.scale(2,2)
     // A soft local shade makes the type readable on both sunset and dark concrete.
     c.save();c.scale(1,.219)
     const vignette=c.createRadialGradient(0,550,0,0,550,680)
     vignette.addColorStop(0,'rgba(4,10,14,.67)');vignette.addColorStop(.55,'rgba(5,11,16,.49)');vignette.addColorStop(1,'rgba(6,11,16,0)')
     c.fillStyle=vignette;c.fillRect(0,0,720,1100);c.restore()
     c.shadowColor='rgba(0,0,0,.82)';c.shadowOffsetY=3;c.shadowBlur=8
     const x=68
     c.fillStyle=col
     if(i===0){
       c.save();c.translate(x,40);c.scale(.58,.58);c.fill(new Path2D(mark));c.restore()
     }else{
       c.save();c.translate(x+8,57);c.transform(1,0,-.37,1,0,0)
       for(let j=0;j<3;j++)c.fillRect(9*j,0,5.4,17)
       c.restore()
     }
     c.font='700 24px "Bahnschrift","Microsoft YaHei",sans-serif'
     c.letterSpacing='2.6px'
     c.fillText(sub,x+(i?43:52),i?74:68)
     c.save();c.translate(x-3,i===0?154:150);c.transform(1,0,-.096,1,0,0)
     c.font='900 '+(i===0?74:59)+'px "Microsoft YaHei",sans-serif'
     c.letterSpacing='3.1px'
     c.fillStyle=c.strokeStyle='#fffdf4'
     c.lineWidth=i===0?2:1.35;c.lineJoin='round'
     c.strokeText(label,0,0);c.fillText(label,0,0)
     c.restore()
     return can.toDataURL('image/png')
   },{i,cue:cuts[i],mark})
   fs.writeFileSync(dir+'card'+i+'.png',Buffer.from(url.split(',')[1],'base64'))
 }
 }finally{await browser.close()}
}else{
 const plain=process.argv.includes('--plain'),proof=process.argv.includes('--proof')
 const ff=[...vf,vd+'[base]']
 let prev='base',t=0
 for(let i=0;i<cuts.length&&!plain;i++){
   const item=cuts[i]
   if(!item[3])continue
   args.push('-i',dir+'card'+i+'.png')
   const delay=t+(i?.1:0),d=item[6]
   ff.push('['+(cuts.length+i)+':v]scale=720:240:flags=lanczos:out_color_matrix=bt709,format=yuva420p,loop=loop=-1:size=1:start=0,trim=end_frame='+Math.round(60*d)+',settb=1/60000,setpts=N*1000,fade=t=in:d=0.127:alpha=1,fade=t=out:st='+(d-.21)+':d=0.197:alpha=1,setpts=PTS+'+delay+'/TB[card'+i+']')
   const x="'-24*pow(max(0,1-(t-"+delay+")/0.25),3)'"
   ff.push('['+prev+'][card'+i+']overlay=x='+x+':y=711:repeatlast=0:eof_action=pass:format=yuv420:enable=between(t\\,'+delay+'\\,'+(delay+d)+')[label'+i+']')
   prev='label'+i
   t+=item[2]/60
 }
 const extra=proof?",select='eq(n,22)+eq(n,273)+eq(n,401)+eq(n,583)+eq(n,786)+eq(n,1014)+eq(n,1379)+eq(n,1481)+eq(n,1789)',scale=570:-2,tile=3x3:padding=3":''
 ff.push('['+prev+']format=yuv420p'+extra+'[picture]')
 const proc=[...args,'-filter_complex_threads','5','-filter_complex',ff.join(';'),'-map','[picture]']
 if(proof){
   run([...proc,'-frames:v','1','-q:v','2',dir+'proof.jpg'])
 }else{
   const out=plain?'断潮行动_30秒横屏_纯实机.mp4':'断潮行动_30秒横屏.mp4'
   run([...args,'-i',dir+'mix.wav','-filter_complex_threads','5','-filter_complex',ff.join(';'),'-map','[picture]','-map',(plain?9:17)+':a:0','-r','60','-fps_mode','cfr','-t','30','-c:v','libx264','-crf','16','-preset','medium','-g','120','-bf','2','-profile:v','high','-level:v','4.2','-threads','12','-pix_fmt','yuv420p','-maxrate','22M','-bufsize','36M','-colorspace','bt709','-color_primaries','bt709','-color_trc','bt709','-color_range','tv','-c:a','aac','-ar','48000','-b:a','224k','-af','volume=-1.2dB','-movflags','+faststart','-metadata','title=断潮行动 · BREAKWATER',out])
   console.log(out)
 }
}
