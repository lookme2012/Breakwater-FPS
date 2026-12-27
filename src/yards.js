import * as T from 'three'
import {op,stage} from './operations.js'
export function yard(w,k){
 const {scene,solid,model,bake,v,box:B,pipe:P,r}=w
 const {sign,shadow,glow,wire,rail,block,stack,container,hall,barrier,drum,flood,cement,slab,wash,dark,steel,galv,orange,yellow,stripe,iron,black,silver,red,navy,white,green,glass,whiteHot,signal,blueHot}=k
 const half=Math.PI/2
 const props=(x,z,id='cabinet',yaw=0)=>{
   const n='sim_'+id,m=model(n,x,0,z,yaw)
   const [a,b,c]=id==='cabinet'?[.87,1.65,.883]:id==='fence'?[1.23,1.07,.23]:[.575,1.8,1.024]
   const side=Math.abs(Math.sin(yaw))>.8,width=side?c:a,depth=side?a:c
   shadow(x,z,width+.54,depth+.55)
   if(id==='fence'){
     for(let s of [-1,1])solid(x+s*.5,.528,z,.069,1.056,.07)
     for(let h of [.54,1.03])solid(x,h,z,1,.061,.07)
   }else{
     w.cover(solid(x,b/2,z,width,b,depth),n,[m])
     if(id==='cabinet'){
       sign('FLAMMABLE',x,1.34,z+.454,.54,.098,0,'#221d19','#efb934',false)
       sign('!',x,.98,z+.455,.15,.185,0,'#fff8e9','#aa3219',false)
     }
   }
 }
 const fence=(x,z,count)=>{for(let j=0;j<count;j++)props(x+j*1.13,z,'fence')}
 for(const [x,z] of op.controls){
   block(dark,x,.92,z-.39,1.45,1.84,.78,'metal')
   B(yellow,x,1.03,z-.01,1.4,1.57,.085)
   B(black,x,1.19,z+.055,.97,.68,.06)
   if(stage===2){
     bake(new T.TorusGeometry(.265,.039,8,30).translate(x,1.18,z+.194),orange)
     const wheel=new T.Group()
     wheel.position.set(x,1.18,z+.194)
     for(let j=0;j<3;j++){
       const spoke=new T.Mesh(new T.CylinderGeometry(.021,.021,.26,8).translate(0,.13,0),orange)
       spoke.rotation.z=j*Math.PI*2/3;spoke.castShadow=true;wheel.add(spoke)
     }
     const tab=new T.Mesh(new T.BoxGeometry(.1,.064,.087),yellow)
     tab.position.y=.248;wheel.add(tab);scene.add(wheel)
     w.turnValve=progress=>wheel.rotation.z=-progress*4.6
     P(steel,x,1.18,z,x,1.18,z+.24,.075)
     for(let i of [-1,1]){P(steel,x+i*.6,.57,z-.46,x+i*1.24,.57,z-.46,.16);P(steel,x+i*1.24,-.1,z-.46,x+i*1.24,.57,z-.46,.16);solid(x+i,.36,z-.46,.8,.72,.32)}
   }else{
     B(glass,x-.13,1.2,z+.093,.57,.32,.022)
     sign("ARM",x-.13,1.2,z+.11,.31,.14,0,"#72efdf","#073237",false)
     for(let j=0;j<3;j++)B(j===1?signal:steel,x+.295,1.05+j*.15,z+.114,.115,.093,.062)
   }
   const lamp=new T.Mesh(new T.BoxGeometry(.72,.072,.17),blueHot.clone())
   lamp.position.set(x,1.87,z-.36);scene.add(lamp)
   const aura=glow(x,1.89,z-.23,1.7,0x78faff)
   w.controlState=(done,fraction)=>{
     w.turnValve?.(done?1:fraction)
     lamp.material.color.setHex(done?0x2cfa8a:0x71e6ff)
     aura.material.color.copy(lamp.material.color)
     aura.material.opacity=.4+.5*fraction
   }
   sign(stage===1?'CRANE  02':'VALVE  08',x,1.67,z+.049,.95,.151,0,'#171d1d')
   sign('//',x,.39,z+.05,1.36,.152,0,'#101315')
 }
 for(const s of [-1,1]){
   for(let z=-34;z<21;z+=3)B(yellow,2.2*s,.008,z,.082,.009,2.36)
   for(let z of [-29,-9,11]){
    const x=s*23.38
    P(galv,x,0,z,x,8,z,.1);solid(x,4,z,.2,8,.2);flood(x,7.87,z,1.9)
   }
 }
 if(op.hold)for(let j=0;j<64;j++){
   const a=j*Math.PI/32
   B(yellow,1.1+7.2*Math.sin(a),.013,-15.59+7.2*Math.cos(a),.51,.012,.108,2,0,a)
 }
 function crane(z,left,right,y,accent){
   const mid=(left+right)*.5,span=right-left+3
   for(let x of [left,right]){
     for(let a of [-1,1]){
       block(dark,x,.5,z+2.25*a,1.58,1,1.92,'metal')
       P(accent,x,.9,z+2.25*a,x,y,z+.49*a,.47)
       P(steel,x+.41,1,z+2.23*a,x+.41,y,z+.49*a,.076)
     }
     block(accent,x,1.34,z,1.17,.61,5.76,'metal')
     P(accent,x,4.3,z-1.72,x,4.3,z+1.72,.203)
     P(iron,x,.09,z-3.8,x,.09,z+3.8,.08)
     glow(x,y+1.75,z,1.2,0xfe481a,.8)
     B(signal,x,y+1.68,z,.16,.22,.16)
     flood(x,y-.71,z+1.09)
   }
   for(let d of [-1,1]){
     B(accent,mid,y,z+d,span,1.25,.48)
     B(steel,mid,y-.63,z+d,span,.092,.66)
     rail(left-1,y+.67,z+d,right+1,z+d)
     for(let j=0;j<span;j+=1.15)B(orange,left-1.4+j,y,z+d,.096,1.2,.624)
   }
   B(accent,mid,y+.41,z,span,.26,1.97)
   B(navy,right-2.4,y-1.38,z,2.1,2.19,2.34)
   B(glass,right-2.4,y-1.28,z+1.187,1.92,1.12,.06)
   sign('NORVIK   •   36 T',mid,y,z+1.34,4.7,.65,0,'#1b1e21','#e6ac32')
   wire(left,y-.74,z,right,y-.74,z,.76,.034)
   const hx=mid-2.6
   for(let d of [-.38,.38])P(black,hx+d,y,z,hx+d,y-3.95,z,.039)
   B(orange,hx,y-4,z,1.2,.69,.56)
   sign('//',hx,y-4,z+.295,1.1,.41,0,'#151515','#ffb321')
   bake(new T.TorusGeometry(.31,.088,8,20,Math.PI*1.58).rotateZ(half).translate(hx,y-4.64,z),iron)
 }
 if(stage===1){
   crane(1,-8.1,8.1,10.6,yellow)
   crane(-24,-17,15,14.8,orange)
   hall(-18,-31,10,8,7.4,'12',navy,stripe)
   w.flagMasts=[[-17,7.4,-27.4],[8.1,11.38,1]]
   w.vents=[[-4.4,.12,-8,2.8,1.9],[12.7,.1,-19,2.6,2.4]]
   const row=(x,z,side,...colors)=>colors.forEach((color,i)=>container(x,z,color,side,i*2.64))
   row(-5,11,false,navy,red);row(-7.64,11,false,white)
   row(6,12,false,red,green);row(10.44,10.16,true,navy,white)
   row(-15,8,true,red,white,navy);row(-20,14,false,green,red)
   row(19,14,false,navy,white);row(17,.6,true,green,red)
   row(-16,0,true,white,navy);row(-20,-10,false,red)
   row(-7,-6,true,red,green);row(7,-6,false,white,navy)
   row(15,-12,true,navy,green);row(19,-16,false,red)
   row(-8.1,-16,false,white,navy);row(7.8,-19,true,red)
   row(-11,-25,true,green);row(-1,-26,false,navy,red)
   row(11,-31,true,green,white);row(21,-33,true,red)
   props(4,14.18);props(-3,13.67,'trolley',-half)
   props(14.52,2.64);props(-10,-13);fence(-18,5,5);fence(8,-14,4)
   for(let d of [[3.4,8.1,3,true],[-4.2,2.7,4,true],[12,8,3],[9.55,-11,2,true],[-10,-20,3],[5,-24,3,true],[-2.74,-14,3]])stack(...d)
   for(let d of [[-1.92,8],[-9,-2],[2.72,.23],[-1.73,-8.7],[5,-13,true],[.82,-21],[17,-21],[-15,-15]])barrier(...d)
   for(let d of [[-3.27,12.87],[3.6,13.56],[2.69,13.71],[4.11,9.22],[-3.6,3.76],[8.65,4.83],[12.89,1.27],[-3.86,-6.48],[8.73,-7],[-2.27,-13],[5,-22]])drum(...d)
 }
 if(stage===2){
  function tank(x,z,R,H,label){
   const cyl=(m,y,h,radius)=>{
     const geo=new T.CylinderGeometry(radius,radius,h,48)
     const uv=geo.attributes.uv
     for(let i=0;i<uv.count;i++)uv.setXY(i,uv.getX(i)*6,uv.getY(i)*h/4)
     bake(geo.translate(x,y,z),m)
   }
   shadow(x,z,R*2.2,R*2.2)
   cyl(steel,.23,.46,R+.11);cyl(galv,H/2,H,R)
   cyl(stripe,H-.93,1.17,R+.018);cyl(stripe,1.19,.25,R+.018)
   for(let y=.64;y<H;y+=2.05)cyl(dark,y,.075,R+.046)
   for(let j=0;j<9;j++){
     const zoff=(j-4)*2*R/9
     solid(x,H/2,z+zoff,Math.sqrt(R*R-zoff*zoff)*2,H,2*R/9)
   }
   for(let i of [-1,1])P(iron,x+1.32+.26*i,.31,z+R+.08,x+1.32+.26*i,H+1,z+R+.08,.046)
   for(let h=.42;h<H+.2;h+=.38)P(steel,x+1.06,h,z+R+.08,x+1.58,h,z+R+.08,.032)
   for(let j=0;j<20;j++){
     const a=j*.314159,b=a+.314159,dx=Math.cos(a)*(R-.18),dz=Math.sin(a)*(R-.18)
     P(yellow,x+dx,H,z+dz,x+dx,H+1,z+dz,.032)
     for(let dh of [.54,1])P(yellow,x+dx,H+dh,z+dz,x+Math.cos(b)*(R-.18),H+dh,z+Math.sin(b)*(R-.18),.032)
   }
   B(iron,x,3.36,z+R,1.92,1.35,.14)
   sign(label,x,3.36,z+R+.078,1.74,1.05,0,'#f9f3df','#273339')
   B(signal,x,H+1,z,.17,.27,.17);glow(x,H+1,z,1.74,0xf63218)
   flood(x,5.2,z+R,.9)
   for(let i of [-1,1])P(i>0?orange:steel,x+i*.24,H-.16,z-R+.8,x+i*.24,H+1.48,z-R+.8,.117)
  }
  for(let t of [[-7.8,9.6,4,9.5,'08'],[10.8,10.1,4.5,8.7,'09'],[-7.3,-4.9,3.4,10.4,'06'],[7.2,-4.8,3.6,11.6,'07'],[-17.5,-13,4.1,13,'04'],[18,-21,4.2,12.5,'05'],[-8,-30,4.2,11.4,'02'],[9,-30,4.5,13,'03']])tank(...t)
  for(let z of [2.1,-20]){
   for(let x of [-10,10]){
     block(steel,x,2.88,z,.48,5.76,.48,'metal')
     B(yellow,x,1,z,.55,2,.55)
     P(steel,x,4,z,x*.8,5.52,z,.14)
   }
   B(dark,0,5.65,z,21.15,.33,2.48)
   rail(-10,5.8,z+1.2,10,z+1.2);flood(0,5.33,z+.5)
   for(let i=-1;i<=1;i++){
    P(i?orange:steel,-10,6.1,z+.64*i,10,6.1,z+.64*i,.24,12)
    for(let j=-9;j<=9;j+=2.25)P(iron,j,6.1,z+.64*i,j+.082,6.1,z+.64*i,.28,12)
   }
  }
  w.flagMasts=[[-7.3,10.4,-4.9],[9,13,-30]]
  w.vents=[[-7.8,10.98,6.4,2,3.6],[7.2,13,-7.6,3,3.3],[-12.66,.68,-3.41,1.85,1.56],[9.5,5.9,2,2,1.7]]
  hall(-19,7,7,11,6.7,'08',green,dark)
  hall(19,-1,8,12,7.2,'09',white,stripe)
  props(-4.17,13.54);props(3.1,13.29,'trolley',-half);props(-15.81,-3.2);props(3.5,-17.6)
  fence(5.7,4.34,4);fence(-19,-6.5,4);fence(-8,-11,5)
  for(let d of [[-2.8,9.46],[2.16,6.9],[-1.46,-1.14],[2.81,-9.46],[-2.51,-15.4,true],[6,-20],[2,-22],[-15,1.7],[12,-11]])barrier(...d)
  for(let d of [[-3,14,2],[4.58,11.2,3,true],[-8.2,3.5,3,true],[12.3,-3,3],[4.43,-12,4],[-8,-18,3,true]])stack(...d)
  for(let d of [[-2.12,13.38],[-2.93,12.97],[4.2,12.24],[-3.1,4.7],[-7.31,2.52],[4.35,-8.88],[-10.68,-2.26],[3.52,-12.4],[4,-18.42],[-2,-20]])drum(...d)
 }
 if(stage===3){
  w.flagMasts=[[-18,9.5,12],[18,9.5,12]]
  w.vents=[[-7,.12,3.5,1.8,2.2],[13,.2,-13,2.8,2.6]]
  for(let side of [-1,1]){
    const x=18*side
    block(navy,x,4.7,-6,1.2,9.4,36,'metal')
    B(orange,x,2.7,12,.98,5.3,.14)
    B(white,x*.96,5.73,-6,.08,1.08,36)
    for(let i=-22;i<12;i+=3){
      B(glass,x*.95,7.61,i,.26,1.64,2.68)
      B(steel,x*.94,7.61,i,.13,1.81,.071)
    }
    for(let j of [-16,-4,8]){
      block(steel,x*.9,2.47,j,.6,4.94,.61,'metal')
      B(yellow,x*.9,1.04,j,.67,2.08,.67)
    }
    for(let i=0;i<3;i++)P(i?steel:orange,x*.91,5.92+i*.49,-24,x*.91,5.92+i*.49,12,.172)
  }
  for(let i=0;i<7;i++){
    const z=12-i*6
    B(dark,0,7.57,z,36,.36,.34)
    B(steel,0,9.31,z,36,.25,.25)
    for(let j=-18;j<18;j+=2)P(steel,j,7.6,z,j+2,9.3,z,.075)
    for(let side of [-1,1]){
      P(steel,side*17.4,5.6,z,side*13,7.55,z,.14)
      if(i<6)block(white,side*10.6,9.61,z-3,15.45,.25,6,'metal')
    }
    if(i<6&&i%2)block(white,0,9.6,z-3,6,.25,6,'metal')
    for(let x of [-10,-3,3,10]){
     B(iron,x,7.29,z,2.51,.22,.42)
     B(x<0?blueHot:whiteHot,x,7.18,z+.05,2.3,.078,.43)
     glow(x,7.15,z,1.85,x<0?0x91d4ff:0xffbc73,.46)
    }
  }
  B(navy,0,8.68,12.23,36,2.21,.14)
  B(orange,0,7.58,12.27,36,.38,.18)
  sign('DRY DOCK     09',0,8.83,12.32,9.8,1.36)
  for(let x of [-8,8]){
    B(yellow,x,7.08,12.14,2.25,.77,.23)
    sign('//',x,7.09,12.27,2.2,.72,0,'#101010')
  }
  for(const [x,z,c] of [[-6,6,0x66abff],[5,-6,0xff883c],[-2,-18,0x96ccff]]){
    const lamp=new T.PointLight(c,68,14,2)
    lamp.position.set(x,5.83,z);scene.add(lamp)
  }
  for(let [x,z] of [[-10,8],[10,8],[-12,-3],[12,-4],[-11,-17],[10,-18]]){
    for(let y of [.17,2.25,4.33]){
      B(orange,x,y,z,6.15,.18,1.57)
      for(let j=-2;j<=2;j+=2){
       const h=1.11+r()*.66
       B(r()>.5?green:white,x+j,y+h*.5+.09,z,1.77,h,1.39)
       for(let d of [-.58,.58])B(iron,x+j+d,y+h*.5+.09,z,.043,h,1.43)
       B(galv,x+j,y+.55,z+.72,.36,.24,.01)
      }
    }
    for(let d of [-3,-1,1,3])for(let q of [-.76,.76])B(dark,x+d,3,z+q,.09,6,.09)
    solid(x,3,z,6,6,1.48);shadow(x,z,7,2.1)
  }
  container(-6,-26,navy,true);container(9,-26,red,true)
  container(-5,-8,green);container(5.72,.3,navy)
  container(-13,17,red,true);container(13,16,green,true)
  for(let d of [[3.4,12.8,4,true],[-4.15,9.9,4,true],[-4,3.7,2,true],[3,-5,3,true],[5.72,-13,4,true],[-4,-18,3,true],[3,-24,3],[-13,-11,3],[13,2,4,true]])stack(...d)
  for(let d of [[-1.81,6.57],[2.71,3.82],[-2.56,-2,true],[2.16,-9.27],[-2.69,-12.4],[.06,-21.46],[10,1],[-7,14]])barrier(...d)
  props(-3.41,13.6);props(-4.41,13.6);props(2.93,14,'trolley',-half);props(4.7,4.2);props(-4,-4,'trolley',-half)
  props(6.21,-17);props(-9.27,-13);fence(-11.94,11,5);fence(9.3,-8,4)
  for(let d of [[-2.53,13.94],[-3.46,12.7],[5,12],[-4.25,4.94],[4.64,-3.76],[-3,-7.2],[-5.41,-13],[6.25,-11.7],[2.86,-17.74],[-1.85,-21]])drum(...d)
 }
}
