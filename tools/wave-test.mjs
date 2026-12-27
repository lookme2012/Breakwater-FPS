// Exercise the real wave director for 100 waves without drawing or simulating combat.
// Each child imports the same module graph as the game using the requested hash.
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {fileURLToPath} from 'node:url'
import {Vector3} from 'three'
if(!process.argv[2]){
 for(const mode of ['endless','zombies'])execFileSync(process.execPath,[fileURLToPath(import.meta.url),mode],{stdio:'inherit'})
}else{
 const mode=process.argv[2],zombies=mode==='zombies'
 globalThis.location={hash:'#'+mode+'5'}
 const {director}=await import('../src/director.js')
 const live=[],group=[],sounds=[]
 const player={position:new Vector3(0,1.64,19),yaw:0,hp:100}
 const enemies={free:()=>true,sweep(){group.length=0},
  get positions(){return live},get alive(){return live.length},
  spawn(x,z,opts){
   const p=new Vector3(x,0,z)
   assert.ok(p.distanceTo(player.position)>=(opts.wave===1?17:zombies?10:13))
   assert.ok(live.every(q=>q.distanceTo(p)>=3.3))
   assert.equal(opts.kind,zombies?'zombie':'soldier')
   group.push(opts);live.push(p)
  }}
 const g={world:{stage:4,ray:()=>1},enemies,player,keys:new Set(),wave:0,score:0}
 const flow=director(g,e=>sounds.push(e))
 flow.reset()
 for(let i=0;i<600;i++)flow.step(.1)
 assert.equal(g.deployment,'ready');assert.equal(g.elapsed,0)
 flow.action('KeyF');flow.step(4.99);assert.equal(g.wave,0)
 flow.step(.02)
 let spawned=0
 for(let wave=1;wave<=100;wave++){
   assert.equal(g.wave,wave);assert.ok(live.length>0)
   assert.equal(g.total,zombies?Math.min(64,5+2*wave):Math.min(45,3+wave))
   assert.equal(g.elite,zombies&&wave%5===0)
   if(g.elite)assert.equal(group[0].variant,2)
   g.grenades=2;g.reserve=55;player.hp=40
   for(let j=0;j<900&&!g.rest;j++){
     if(j%6===0)live.shift()
     flow.step(.2)
     assert.ok(live.length<=(zombies?12:8))
   }
   assert.equal(g.rest,9);assert.equal(g.cleared,wave)
   assert.equal(group.length,g.total)
   assert.ok(group.every(o=>o.wave===wave))
   if(zombies&&wave>=2)assert.ok(group.some(o=>o.variant===1))
   assert.equal(g.reserve,145);assert.equal(player.hp,100);assert.equal(g.grenades,3)
   spawned+=group.length
   for(const n of [1,2,3])flow.action('Digit'+n)
   assert.equal(g.perks.reduce((x,y)=>x+y,0),Math.min(wave,15))
   assert.ok(g.perks.every(x=>x>=0&&x<=5))
   if(wave%2){flow.action('KeyF');flow.step(.13)}
   else{flow.step(8.9);assert.equal(g.wave,wave);flow.step(.11)}
 }
 assert.equal(g.wave,101);assert.equal(sounds.filter(x=>x==='cache').length,115)
 console.log(mode,{cleared:g.cleared,spawned,next:g.wave,perks:g.perks})
}
