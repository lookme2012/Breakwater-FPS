// Continuous contact tests for sub-centimetre fragments, casings and kicked gravel.
// Positions, velocity, radii and times use metre / second units throughout.
import * as T from 'three'
const {min,max,abs,sqrt,hypot,exp}=Math
const V=(x=0,y=0,z=0)=>new T.Vector3(x,y,z)
const up=V(0,1,0),n=V(),delta=V(),hit=V()
const radius=.332,half=.493

function intersect(o,d,pad=0){
  const a=this.axis,oc=delta.subVectors(o,this.center)
  const ao=a.dot(oc),ad=a.dot(d)
  const k=d.lengthSq()-ad*ad,l=oc.dot(d)-ao*ad,r=radius+pad,h=half+pad
  let result=Infinity
  // Wall intersection. Also test both endcaps to close the cylinder.
  const det=l*l-k*(oc.lengthSq()-ao*ao-r*r)
  if(k>1e-10&&det>=0){
    const t=(-l-sqrt(det))/k
    if(t>=0&&abs(ao+t*ad)<=h)result=t
  }
  if(abs(ad)>1e-8){
    const t=((ad>0?-h:h)-ao)/ad
    if(t>=0&&t<result&&oc.addScaledVector(d,t).lengthSq()<=r*r+h*h)result=t
  }
  return result
}
function faceNormal(p,out,pad=0){
  out.subVectors(p,this.center)
  const y=out.dot(this.axis)
  return abs(y)>=half+pad-.0001?out.copy(this.axis).multiplyScalar(Math.sign(y)):out.addScaledVector(this.axis,-y).normalize()
}
let platform
function sweep(boxes,p,v,dt,r){
  let limit=dt+1
  platform=null
  if(v.y<0&&p.y+v.y*dt<=r){
    limit=max(0,(r-p.y)/v.y)
    n.set(0,1,0)
  }
  const dx=v.x*dt,dz=v.z*dt,dy=v.y*dt
  const x0=p.x-r+min(0,dx),x1=p.x+r+max(0,dx)
  const z0=p.z-r+min(0,dz),z1=p.z+r+max(0,dz)
  const y0=p.y-r+min(0,dy),y1=p.y+r+max(0,dy)
  const sx=1/(v.x||1e-12),sy=1/(v.y||1e-12),sz=1/(v.z||1e-12)
  for(const b of boxes){
    if(x1<b.minX||x0>b.maxX||z1<b.minZ||z0>b.maxZ||y0>b.y1||y1<b.y0)continue
    if(b.body){
      const t=b.body.intersect(p,v,r)
      if(t<=dt&&t<limit){
        limit=t
        platform=b.body
        b.body.faceNormal(hit.copy(p).addScaledVector(v,t),n,r)
      }
      continue
    }
    const a=(b.minX-r-p.x)*sx,c=(b.maxX+r-p.x)*sx
    const d=(b.y0-r-p.y)*sy,e=(b.y1+r-p.y)*sy
    const f=(b.minZ-r-p.z)*sz,g=(b.maxZ+r-p.z)*sz
    const x=min(a,c),y=min(d,e),z=min(f,g),t=max(x,y,z)
    if(t<-.00001||t>dt||t>=limit||t>min(max(a,c),max(d,e),max(f,g)))continue
    if(y===t)n.set(0,sy<0?1:-1,0)
    else if(x===t)n.set(sx<0?1:-1,0,0)
    else n.set(0,0,sz<0?1:-1)
    limit=max(0,t);platform=null
  }
  return limit
}
// Each bounce consumes part of this step. A small separation prevents re-detecting
// the same face and a contact cap handles tight corners without unbounded loops.
export function advance(boxes,s,dt,r,restitution,friction,gravity=0){
  const {p,v}=s
  let contacts=0
  s.landed=false;s.platform=null;s.strikeSpeed=0
  if(p.y<r)p.y=r
  // Cap gravitational increments. At 15 Hz a single integration step would
  // re-accelerate a resting casing enough for it to bounce indefinitely.
  const steps=gravity?max(1,Math.ceil(dt*58)):1,h=dt/steps
  for(let i=0;i<steps;i++){
    v.y-=gravity*h
    let remain=h
    for(let j=0;j<3&&remain>1e-6;j++){
      const t=sweep(boxes,p,v,remain,r)
      if(t>remain){p.addScaledVector(v,remain);break}
      p.addScaledVector(v,t).addScaledVector(n,.00015)
      const speed=max(0,-v.dot(n))
      if(speed>s.strikeSpeed){
        s.strikeSpeed=speed
        if(s.normal){s.normal.copy(n);s.body=platform}
      }
      const roll=s.rolling&&n.y>.8&&speed<.75
      v.addScaledVector(n,speed).multiplyScalar(roll?exp(-4.3*h):friction)
      v.addScaledVector(n,roll?0:speed*(s.rolling&&platform?.49:restitution))
      if(n.y>.8){
        s.landed=true;s.platform=platform
        if(v.y<.23)v.y=0
      }
      contacts++;remain-=t
    }
  }
  return contacts
}

export function createProps(w,camera,ao,rubble){
  const drums=[],stones=[],moving=new Set(),stoneColor=new T.Color()
  const mat=new T.Matrix4(),q=new T.Quaternion(),dir=V(),scale=V(),pos=V(),tmp=V(),yaw=new T.Quaternion()
  const side=Math.PI/2, inertia=half*half*4/3+radius*radius*1.5
  const critical=Math.sqrt(2*9.81*(hypot(half,radius)-half)/inertia)
  let shadows,gravel
  function drum(x,z,heading){
    const matrix=w.model('barrel_03',x,0,z,heading,1.06)
    const box=w.solid(x,half,z,2*radius,2*half,2*radius)
    const body={box,matrix,home:V(x,0,z),p:V(x,0,z),center:V(x,half,z),axis:up.clone(),tilt:V(),
      v:V(),rock:V(),fall:V(),angle:0,omega:0,heading,yaw:heading,spin:0,wake:0,active:false,id:drums.length,intersect,faceNormal}
    Object.defineProperty(matrix,'body',{value:body})
    Object.defineProperty(box,'body',{value:body})
    drums.push(body)
  }
  function stone(x,z,size,heading){
    const h=size*.49
    const s={home:V(x,h,z),p:V(x,h,z),v:V(),r:h,size,heading,rot:V(0,heading,0),spin:V(),id:stones.length}
    stones.push(s)
  }
  function syncStone(s){
    q.setFromEuler(orientation.set(s.rot.x,s.rot.y,s.rot.z,'YXZ'))
    scale.set(1.6,.53,.86).multiplyScalar(s.size)
    gravel.setMatrixAt(s.id,mat.compose(s.p,q,scale))
    gravel.instanceMatrix.needsUpdate=true
  }
  const orientation=new T.Euler()
  function extent(x){return half*abs(x)+radius*sqrt(max(0,1-x*x))}
  // The render transform, ray cylinder, player AABB and contact shadow all use
  // the same centre and axis. Tilting raises the base onto its lowest rim.
  function syncDrum(b){
    const {p,box,axis:a,matrix,center}=b
    if(b.angle>0)a.copy(b.fall).multiplyScalar(Math.sin(b.angle)).setY(Math.cos(b.angle))
    else a.copy(b.tilt).setY(1).normalize()
    const ex=extent(a.x),ez=extent(a.z),ey=extent(a.y)
    center.set(p.x,p.y+ey,p.z)
    box.minX=p.x-ex;box.maxX=p.x+ex;box.minZ=p.z-ez;box.maxZ=p.z+ez
    box.y0=p.y;box.y1=p.y+ey*2
    q.setFromUnitVectors(up,a).multiply(yaw.setFromAxisAngle(up,b.yaw))
    matrix.compose(pos.copy(center).addScaledVector(a,-half),q,scale.setScalar(1.06))
    b.mesh.setMatrixAt(b.index,matrix);b.mesh.instanceMatrix.needsUpdate=true
    const s=Math.sin(b.angle)
    mat.makeRotationY(Math.atan2(a.x,a.z)).scale(scale.set(1-.16*s,1,1+.45*s)).setPosition(p.x,.011,p.z)
    shadows.setMatrixAt(b.id,mat)
    shadows.instanceMatrix.needsUpdate=true
  }
  function resetProps(){
    moving.clear()
    for(const wv of w.waves)wv.set(0,0,1,0)
    for(const wv of w.wakes)wv.set(0,0,1,0)
    for(const b of drums){
      b.p.copy(b.home);b.yaw=b.heading;b.wake=b.spin=b.angle=b.omega=0;b.active=false
      b.fall.setScalar(0)
      b.v.setScalar(0);b.tilt.setScalar(0);b.rock.setScalar(0)
      syncDrum(b)
    }
    for(const s of stones){
      s.p.copy(s.home);s.rot.set(0,s.heading,0);s.v.setScalar(0);s.spin.setScalar(0)
      syncStone(s)
    }
  }
  function finish(){
    shadows=new T.InstancedMesh(new T.PlaneGeometry(2.55,2.55).rotateX(-Math.PI/2),ao,drums.length)
    shadows.layers.set(1)
    gravel=new T.InstancedMesh(new T.DodecahedronGeometry(1,0),rubble,stones.length)
    gravel.receiveShadow=true;gravel.castShadow=true
    for(const s of stones)gravel.setColorAt(s.id,stoneColor.setScalar(.57+((s.id*237)%491)/440))
    for(const mesh of [gravel,shadows]){
      mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);mesh.frustumCulled=false
      w.scene.add(mesh)
    }
    resetProps()
  }
  function kickGravel(p,d,blast){
    const range=blast?4.7:.64
    for(const s of stones){
      const dsq=p.distanceToSquared(s.p)
      if(dsq>=range*range)continue
      const force=(1-sqrt(dsq)/range)*(blast?10:3.7)*(.88+.19*Math.sin(s.id))
      if(force<.2)continue
      dir.subVectors(s.p,p).setY(0).normalize()
      if(d)dir.addScaledVector(d,.53).normalize()
      dir.y=.41+.25*abs(Math.sin(s.id*7))
      s.v.addScaledVector(dir,force).clampLength(0,10)
      s.spin.set(dir.z,.27,-dir.x).multiplyScalar(force*4.3)
      moving.add(s)
    }
  }
  function impactProps(point,d,normal){
    if(point.y<.64)kickGravel(point,d,false)
    for(const b of drums){
      if(point.distanceToSquared(b.center)>.37)continue
      const a=tmp.subVectors(point,b.center),y=a.dot(b.axis)
      const rad=a.addScaledVector(b.axis,-y).length()
      if(abs(y)>half+.002||rad>radius+.002||min(abs(abs(y)-half),abs(rad-radius))>.002)continue
      b.faceNormal(point,normal)
      const force=.37+.26*abs(d.dot(normal))
      if(b.angle===side&&!b.omega){
        // The positive rolling direction is axis x up. Resolve the impulse
        // about the contact line, including the leverage of a high/low hit.
        const f=b.fall,tangent=f.x*d.z-f.z*d.x
        const torque=a.y*tangent-(f.x*a.z-f.z*a.x)*d.y
        const roll=force*2.55*(tangent+torque/radius)/1.72
        const axial=force*f.dot(d)
        b.v.x+=f.x*axial-f.z*roll;b.v.z+=f.z*axial+f.x*roll
        if(!b.p.y&&b.wake<.04)w.ripple(b.p,.44,f)
        b.active=true
        return b
      }
      b.v.x+=d.x*force;b.v.z+=d.z*force
      b.rock.addScaledVector(dir.copy(d).setY(0),(.16+y)*3.2)
      b.spin+=(a.z*d.x-a.x*d.z)*3.9
      b.active=true
      return b
    }
    return null
  }
  function clearAt(b,x,z,angle){
    const f=b.fall,s=Math.sin(angle),ex=extent(s*f.x),ez=extent(s*f.z)
    if((x-b.home.x)**2+(z-b.home.z)**2>1.16**2)return false
    if(abs(x-camera.position.x)<ex+.34&&abs(z-camera.position.z)<ez+.34)return false
    for(const c of w.boxes){
      if(c===b.box||c.y0>1.24||c.y1<.04||x+ex<c.minX||x-ex>c.maxX||z+ez<c.minZ||z-ez>c.maxZ)continue
      if(!c.body)return false
      const dx=c.body.p.x-x,dz=c.body.p.z-z,d=hypot(dx,dz)
      if(d<.001||d<extent((dx*f.x+dz*f.z)*s/d)+extent((dx*c.body.axis.x+dz*c.body.axis.z)/d))return false
    }
    return true
  }
  const advanceRim=t=>radius*(1-Math.cos(t))+half*Math.sin(t)
  function tryTip(b,p){
    const impulse=5.8*(1-p.distanceTo(b.center)/5.2)**2
    // Angular impulse about the bottom rim must raise the centre of mass
    // by hypot(radius,half)-half. Search either side for an unobstructed arc.
    const speed=impulse*(half+.14*radius)/inertia
    if(speed<critical*1.08||b.angle)return false
    const heading=Math.atan2(b.p.z-p.z,b.p.x-p.x)
    for(const offset of [0,.38,-.38,.78,-.78,1.17,-1.17,1.57,-1.57,1.95,-1.95]){
      b.fall.set(Math.cos(heading+offset),0,Math.sin(heading+offset))
      let open=true
      for(let i=1;i<=7;i++){
        const t=side*i/7,dist=advanceRim(t)
        if(!clearAt(b,b.p.x+b.fall.x*dist,b.p.z+b.fall.z*dist,t)){open=false;break}
      }
      if(open){
        b.omega=speed;b.tilt.setScalar(0);b.rock.setScalar(0)
        b.v.x=b.v.z=0;b.spin*=.32
        return true
      }
    }
    return false
  }
  function blastProps(p){
    kickGravel(p,null,true)
    const candidates=[]
    for(const b of drums){
      const distance=p.distanceTo(b.center)
      if(distance>5.2)continue
      const force=(1-distance/5.2)**2
      dir.subVectors(b.center,p).setY(0).normalize()
      b.v.addScaledVector(dir,force*4.83)
      b.rock.addScaledVector(dir,force*5.2)
      b.spin+=force*(b.id%2?3.8:-3.8)
      b.v.y+=force*1.86
      b.active=true
      if(!b.angle)candidates.push(b)
    }
    candidates.sort((a,b)=>p.distanceToSquared(a.center)-p.distanceToSquared(b.center))
    candidates.some(b=>tryTip(b,p))
  }
  function tip(b,h){
    const {p,v,fall:f}=b
    if(b.angle<side||b.omega){
      const old=b.angle
      b.omega+=9.81*(half*Math.sin(old)-radius*Math.cos(old))/inertia*h
      const angle=max(0,min(side,old+b.omega*h)),travel=advanceRim(angle)-advanceRim(old)
      const x=p.x+f.x*travel,z=p.z+f.z*travel
      if(!clearAt(b,x,z,angle)){
        b.omega=-max(3.9,abs(b.omega)*.55)
        // The player or another drum moved into the predicted arc.
        if(angle<old){b.angle=angle;if(!angle)b.omega=0}
        return
      }
      b.angle=angle;p.x=x;p.z=z
      if(angle===side){
        if(p.y<.015&&b.omega>.43)w.drumContact?.(b.center,min(1,b.omega*.22))
        if(b.omega>1.5){
          b.omega*=-.15
          if(p.y<.015)w.ripple(p,.88,f)
          const roll=b.spin*radius
          v.x=-f.z*roll;v.z=f.x*roll
        }else b.omega=0
      }else if(!angle)b.omega=0
    }else{
      // Roll and skid separately. Contact with a neighbouring crate can
      // arrest the endcap without stopping an unobstructed sideways roll.
      let roll=f.x*v.z-f.z*v.x,axial=f.dot(v)
      const dx=-f.z*roll*h,dz=f.x*roll*h
      if(clearAt(b,p.x+dx,p.z+dz,side)){
        p.x+=dx;p.z+=dz
        b.yaw+=roll*h/radius
        if(!p.y)b.wake+=abs(roll)*h
      }else roll*=-.24
      const x=p.x+f.x*axial*h,z=p.z+f.z*axial*h
      if(clearAt(b,x,z,side)){
        p.x=x;p.z=z
        if(!p.y)b.wake+=abs(axial)*h*.5
      }else axial*=-.12
      if(!p.y){
        if(b.wake>=.17){
          b.wake-=.17
          w.ripple(p,min(.65,.28+abs(roll)*.23),f)
        }
        // Rolling resistance of the hoops is lower than sliding friction.
        roll=Math.sign(roll)*max(0,abs(roll)*exp(-1.28*h)-.26*h)
        axial*=exp(-8.3*h)
      }
      v.x=f.x*axial-f.z*roll;v.z=f.z*axial+f.x*roll
    }
    b.spin*=exp(-2.1*h)
    b.rock.setScalar(0)
  }
  function slide(b,dt){
    const {p,v,tilt,rock}=b
    const x=p.x,z=p.z
    p.x+=v.x*dt;p.z+=v.z*dt
    // A drum must never push a stationary player or wander into the route.
    const limit=.74
    if((camera.position.x-p.x)**2+(camera.position.z-p.z)**2<.85**2||
       (p.x-b.home.x)**2+(p.z-b.home.z)**2>limit**2){
      p.x=x;p.z=z;v.x*=-.19;v.z*=-.19
    }
    const rr=radius+.45*hypot(tilt.x,tilt.z)
    for(const c of w.boxes){
      if(c===b.box||p.y>=c.y1||p.y+1.06<=c.y0||p.x+rr<c.minX||p.x-rr>c.maxX||p.z+rr<c.minZ||p.z-rr>c.maxZ)continue
      const other=c.body
      const ox=other?other.p.x:max(c.minX,min(c.maxX,p.x)),oz=other?other.p.z:max(c.minZ,min(c.maxZ,p.z))
      const dist=hypot(p.x-ox,p.z-oz),gap=rr+(other?extent(((p.x-ox)*other.axis.x+(p.z-oz)*other.axis.z)/max(.00001,dist)):0)
      if(dist>=gap||dist<.0001)continue
      const nx=(p.x-ox)/dist,nz=(p.z-oz)/dist
      const speed=v.x*nx+v.z*nz
      if(speed>=0)continue
      p.x=x;p.z=z
      v.x-=nx*speed*1.22;v.z-=nz*speed*1.22
      const bump=min(.38,-.56*speed)
      rock.x+=nx*bump;rock.z+=nz*bump
      if(other&&speed<-.16){
        other.v.x+=nx*speed*.56;other.v.z+=nz*speed*.56;other.active=true
      }
    }
  }
  function updateProps(dt){
    dt=max(0,min(dt,.08))
    for(const wave of w.waves)if((wave.z+=dt)>=1)wave.w=0
    for(const wave of w.wakes)if((wave.z+=dt)>=1)wave.w=0
    for(const b of drums)if(b.active){
      const {p,v,tilt,rock}=b
      // Keep the collision envelope from growing under a player on a drum
      // or against a player who is leaning on its edge.
      if(abs(p.x-camera.position.x)<.79&&abs(p.z-camera.position.z)<.79){
        p.y=0;v.setScalar(0);rock.setScalar(0);tilt.setScalar(0)
        if(!b.angle)b.omega=0
      }
      for(let remain=dt;remain>1e-6;){
        const h=min(1/100,remain);remain-=h
        rock.addScaledVector(tilt,-192*h).multiplyScalar(exp(-7.6*h))
        tilt.addScaledVector(rock,h).clampLength(0,.19)
        if(p.y>0||v.y>0){
          v.y-=9.81*h;p.y+=v.y*h
          if(p.y<0){
            if(v.y<-.68)w.ripple(p,.46,b.angle===side?b.fall:null)
            if(b.angle===side&&v.y<-.68)w.drumContact?.(b.center,min(1,-v.y*.42))
            p.y=0;v.y=v.y<-.84?-v.y*.19:0
          }
        }
        if(b.omega||b.angle){tip(b,h);continue}
        slide(b,h)
        const friction=exp(-(p.y>0?.95:6.65)*h)
        b.yaw+=b.spin*h;b.spin*=exp(-4.13*h)
        v.x*=friction;v.z*=friction
      }
      if(!b.omega&&v.lengthSq()<.0001&&rock.lengthSq()<.00025&&tilt.lengthSq()<.000004&&abs(b.spin)<.01&&p.y===0){
        b.active=false;b.spin=b.wake=0;v.setScalar(0);tilt.setScalar(0);rock.setScalar(0)
      }
      syncDrum(b)
    }
    for(const s of moving){
      const contacts=advance(w.boxes,s,dt,s.r,.31,.67,9.81)
      if(contacts)s.spin.multiplyScalar(.54)
      s.rot.addScaledVector(s.spin,dt)
      if(s.landed&&!s.platform&&s.v.lengthSq()<.033){
        s.rot.x=s.rot.z=0;s.v.setScalar(0);moving.delete(s)
      }
      syncStone(s)
    }
  }
  Object.assign(w,{impactProps,blastProps,updateProps,resetProps})
  return {drum,stone,finish}
}
