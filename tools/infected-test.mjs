import assert from 'node:assert/strict';
import * as T from 'three';
import {createEnemies} from '../src/enemies.js';

let seed=581;
Math.random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
const v=(...a)=>new T.Vector3(...a);
const scene=new T.Scene(),player={alive:true,position:v(0,1.64,1.11),feet:0};
const bounds={minX:-10,maxX:10,minZ:-22,maxZ:22};
const boxes=[{minX:-10,maxX:10,minZ:-2,maxZ:-1.8,y0:0,y1:2}];
const wall=new T.Box3(v(-10,0,-2),v(10,2,-1.8));
const world={boxes,bounds,ray(a,b,d){
  const p=new T.Ray(a,b).intersectBox(wall,v());
  return p?Math.min(d,p.distanceTo(a)):d;
}};
let time=0,kills=0,damage=[],sounds=[];
const ai=createEnemies(scene,world,{
  kill(){kills++},damage(n){damage.push({n,time})},
  tracer(){assert.fail('Fired a tracer')},
  sound(name){assert.notEqual(name,'enemy');sounds.push({name,time})}
});
function advance(t,hz=60){
  for(let i=0;i<Math.round(t*hz);i++){
    time+=1/hz;
    ai.update(1/hz,player);
  }
}
function spawn(variant,x=0,z=0,wave=1){
  ai.reset();damage=[];sounds=[];time=0;
  const root=ai.spawn(x,z,{kind:'zombie',variant,wave});
  assert(!root.getObjectByName('gun')&&!root.getObjectByName('aerial'));
  const mesh=root.children.find(c=>c.isSkinnedMesh);
  assert(mesh.geometry.attributes.position.array.every(Number.isFinite));
  return root;
}
assert(ai.free(0,0)&&!ai.free(0,-5)&&!ai.free(0,-1.9));
for(const variant of [0,1,2]){
  const root=spawn(variant);
  const hz=[30,60,144][variant];
  advance(.28,hz);
  const cue=sounds.find(s=>s.name==='claw');
  assert(cue&&!damage.length);
  advance(.6,hz);
  assert.equal(damage.length,1);
  assert(damage[0].time-cue.time>.32);
  console.log({variant,impact:damage[0]});
  const head=root.getObjectByName('head').getWorldPosition(v());
  const origin=head.clone().add(v(0,0,2));
  const hit=ai.hit(origin,v(0,0,-1),4,60);
  assert(hit.head&&hit.killed);
  assert.equal(ai.alive,0);
  advance(2,hz);
  assert(root.getObjectByName('head').getWorldPosition(v()).y<.77);
  for(const child of root.children)assert(child.matrixWorld.elements.every(Number.isFinite));
  const survivor=ai.spawn(2,2,{kind:'zombie',variant,wave:4});
  ai.sweep();
  assert(!root.parent&&survivor.parent&&ai.alive===1);
  player.position.z=-1.35;
  spawn(variant,0,-2.45);
  advance(2);
  assert(!damage.length&&!sounds.some(s=>s.name==='claw'));
  player.position.z=1.11;
  spawn(variant);
  advance(.18);
  player.position.z=4;
  advance(.59);
  assert.equal(damage.length,0);
  player.position.z=1.11;
  spawn(variant);
  player.alive=false;
  advance(2);
  assert(!damage.length);
  player.alive=true;
}
assert.equal(kills,3);
const arrivals=[];
for(const variant of [0,1,2]){
  player.position.z=12;
  spawn(variant);
  for(let i=0;i<900&&!damage.length;i++)advance(1/60);
  assert(damage.length&&sounds.some(s=>s.name==='groan'));
  arrivals.push(time);
}
assert(arrivals[1]<arrivals[0]&&arrivals[0]<arrivals[2]);
ai.reset();
assert.equal(scene.children.length,0);
console.log({arrivals,kills});
