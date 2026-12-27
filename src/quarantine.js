import * as T from 'three'

export function quarantine(w,k){
 const {scene,solid,box:B,pipe:P,material:M,model,bake}=w
 const {sign,shadow,glow,wire,rail,block,stack,container,barrier,drum,flood,cement,slab,dark,steel,galv,yellow,iron,black,silver,navy,white,green,glass,whiteHot,signal,blueHot}=k
 const half=Math.PI/2,sides=[-1,1],west=-8.4,east=10.4
 const enamel=M('paint',0xba3026,.44,.38),cream=M('paint',0xffe6b9,.53,.26)
 const jade=M('paint',0x17787c,.48,.32),frost=M('wall',0xe6f2f5,.95,.02)
 const rust=M('rust',0x724a32,.75,.28)
 const lit=(x,y,z,col,power)=>{
   const light=new T.PointLight(col,power,13,2)
   light.position.set(x,y,z)
   scene.add(light)
 }
 w.vents=[[west,4.26,1.48,2.75,4.7],[west+.65,1.01,8.85,1.32,1.6],[19,8.28,-18,2.4,3.7]]
 w.flagMasts=[[-19,7.14,-5],[3.8,10.12,-28.3]]

 // Inset track, flush with the apron at the pedestrian crossings.
 for(const x of [west,east]){
   for(let z=-35.5;z<24;z+=.8){
     B(steel,x,.005,z,2.64,.016,.26,1.2)
     for(const s of sides)B(iron,x+s*.8,.016,z,.36,.019,.19)
   }
   for(const s of sides){
     B(rust,x+s*.8,.023,-6,.17,.03,59.85,1)
     B(silver,x+s*.8,.04,-6,.078,.024,59.85)
     for(let z=-35;z<23;z+=2)B(yellow,x+s*2.06,.009,z,.085,.01,1.62)
   }
 }
 for(let i=0;i<64;i++){
   const a=i*Math.PI/32
   B(yellow,1.1+7.2*Math.sin(a),.015,-15.59+7.2*Math.cos(a),.51,.012,.108,2,0,a)
 }

 function chassis(x,z){
   shadow(x,z,4,10.8)
   block(iron,x,1.03,z,3.04,.36,9.56,'metal')
   block(dark,x,.57,z,2.22,.67,3.8,'metal')
   for(const s of sides){
     const axle=z+s*3.04
     block(black,x,.56,axle,2.31,.66,2.46,'metal')
     B(steel,x,1.14,z+s*4.77,3.04,.18,.11)
     B(iron,x,.85,z+s*4.96,.41,.28,.43)
     solid(x,.85,z+s*4.96,.41,.28,.43)
     for(const d of sides){
       const X=x+d*1.14
       for(const off of [-.76,.76]){
         const Z=axle+off
         P(iron,X,.5,Z,X+.14*d,.5,Z,.45,20)
         P(steel,X+.14*d,.5,Z,X+.17*d,.5,Z,.35,18)
         P(black,X+.17*d,.5,Z,X+.25*d,.5,Z,.19,12)
         P(silver,X+.25*d,.5,Z,X+.27*d,.5,Z,.094,8)
       }
       B(dark,X+.18*d,.72,axle,.1,.21,1.58)
       for(let i=0;i<4;i++)B(steel,X+.19*d,.48+i*.072,axle,.16,.04,.52)
       P(iron,x+d*.99,.97,z+s*4.7,x+d*.99,.97,z+s*5,.15)
       P(black,x+d*.99,.97,z+s*5,x+d*.99,.97,z+s*5.08,.23,14)
     }
   }
 }
 function van(x,z,body){
   chassis(x,z)
   block(body,x,2.62,z,2.98,2.84,9.38,'metal',2.7)
   B(steel,x,4.07,z,3.15,.16,9.59)
   B(frost,x,4.17,z,3.08,.055,9.56)
   for(const s of sides){
     const X=x+s*1.51,Z=z+s*4.7
     for(let i=-4;i<=4;i++)B(dark,X,2.61,z+i*1.14,.13,2.79,.092)
     B(iron,X+.07*s,2.6,z,.066,2.7,2.79)
     B(body,X+.12*s,2.58,z,.072,2.52,2.62)
     for(const h of [1.34,3.89])B(steel,X+.16*s,h,z,.13,.085,4.21)
     for(const d of sides){
       P(galv,X+.18*s,1.54,z+d,X+.18*s,3.59,z+d,.031)
       B(steel,x+d*.75,2.62,Z,1.39,2.62,.11)
       for(const off of [.24,1.18])P(iron,x+d*off,1.34,Z+s*.11,x+d*off,3.91,Z+s*.11,.038)
     }
     sign('SEALED',X+.17*s,2.66,z,1.55,.35,s*half,'#f6ebd5','#a82119')
     sign('NR   774',X+.074*s,3.36,z-3.1*s,1.56,.33,s*half)
     sign('//',x,1.19,Z+s*.14,2.78,.19,s>0?0:Math.PI,'#171a1b','#edb232')
   }
 }
 // A short-hood diesel shunter with a raised cab and walkways.
 const nose=8.33
 chassis(west,3.55)
 block(enamel,west,2.28,2.18,2.24,2.16,6.85,'metal')
 block(dark,west,3.56,2.15,2.35,.4,6.88,'metal')
 block(enamel,west,2.93,6.8,2.94,3.46,2.69,'metal')
 block(enamel,west,1.91,8.22,2.21,1.52,.53,'metal')
 B(iron,west,4.68,6.8,3.21,.17,3.22)
 B(frost,west,4.8,6.8,3.16,.09,3.14)
 P(iron,west,3.73,1.48,west,4.43,1.48,.26,14)
 B(cream,west,2.12,8.51,2.22,.35,.06)
 B(black,west,1.27,nose,3.01,.35,.15)
 sign('//',west,1.29,nose+.09,2.96,.28,0,'#161818','#ffc344')
 sign('NV • 505',west,2.56,8.51,1.12,.27,0,'#f8eaca','#241d19',false)
 for(const s of sides){
   const X=west+s*1.48,eye=west+s*.7
   B(black,eye,3.63,8.172,1.3,1.37,.07)
   B(glass,eye,3.63,8.22,1.19,1.26,.034)
   P(iron,eye,3,8.25,eye+.44*s,3.82,8.25,.024)
   P(black,eye+.44*s,3.44,8.26,eye+.44*s,4.12,8.26,.025)
   B(iron,X,3.6,6.78,.071,1.38,2.25)
   for(const q of sides)B(glass,X+s*.05,3.6,6.78+q*.54,.036,1.24,1.01)
   B(cream,X,2.12,6.8,.05,.35,2.67)
   sign('505',X+s*.04,2.54,6.8,1.02,.4,s*half)
   for(let j=0;j<3;j++){
     const z=j*2.03+.16
     B(iron,west+s*1.13,2.52,z,.05,1.34,1.73)
     for(let i=0;i<9;i++)B(dark,west+s*1.17,1.96+i*.14,z,.083,.077,1.68)
   }
   rail(X,1.2,-1.05,X,5.42,cream,.97)
   P(black,eye,1.8,8.42,eye,1.8,8.59,.208,18)
   P(whiteHot,eye,1.8,8.59,eye,1.8,8.62,.146,18)
   glow(eye,1.8,8.68,2.49,0xffcb83,.82)
   P(black,west+s*.18,4.44,8.12,west+s*.18,4.44,8.37,.149,16)
   P(whiteHot,west+s*.18,4.44,8.37,west+s*.18,4.44,8.39,.104,16)
 }
 glow(west,4.44,8.45,2,0xffbd6e)
 lit(west,1.82,9.71,0xffa353,29)
 van(west,-6.87,green)
 van(west,-29.54,navy)
 van(east,8,white)
 van(east,-4,navy)
 van(east,-19,green)

 function crossingSignal(x,z){
   block(cement,x,.28,z,.57,.56,.57)
   P(galv,x,.5,z,x,4.84,z,.097)
   solid(x,2.65,z,.2,4.32,.2)
   block(black,x,4.17,z,.62,1.63,.34,'metal')
   for(let i=0;i<3;i++){
     const y=3.69+i*.48
     P(steel,x,y,z+.17,x,y,z+.27,.206,16)
     P(i===2?signal:glass,x,y,z+.27,x,y,z+.3,.157,16)
     B(iron,x,y+.209,z+.344,.44,.042,.42)
   }
   glow(x,4.65,z+.35,2.75,0xff2610,.87)
   B(cream,x,2.75,z,.46,.52,.23)
   sign('05',x,2.75,z+.125,.33,.34,0,'#202024')
   for(let j=0;j<3;j++)P(enamel,x,.6+j*.61,z,x,.92+j*.61,z,.104)
 }
 crossingSignal(-5.38,9.17)
 crossingSignal(7.53,10.78)
 crossingSignal(-6.32,-23.42)
 crossingSignal(8.18,-9.54)

 // The two island platforms are level with the loading lanes.
 function platform(x,z,id){
   const dir=Math.sign(x)
   for(const off of [-8,0,8]){
     const Z=z+off
     block(jade,x,2.56,Z,.32,5.12,.35,'metal')
     block(cement,x,.53,Z,.63,1.06,.67)
     for(const s of sides)P(steel,x,3.33,Z,x+s*2.53,4.91,Z,.115)
     B(iron,x,4.85,Z,5.57,.19,.24)
     B(blueHot,x-dir*1.3,4.71,Z,.18,.08,2.7)
     glow(x-dir*1.3,4.62,Z,2.7,0x87e1ff)
   }
   block(dark,x,5.06,z,5.57,.21,20.42,'metal')
   B(frost,x,5.2,z,5.51,.09,20.38)
   B(jade,x,5.03,z+10.23,5.6,.56,.13)
   sign(id,x,5.04,z+10.31,3.77,.35)
   for(const s of sides){
     B(cream,x+s*2.8,5.02,z,.096,.33,20.47)
     B(yellow,x+s*2.26,.009,z,.16,.011,20.26)
   }
 }
 platform(-13.31,3,'01     NORVIK')
 platform(14.84,-12,'02     NORTH')
 function station(x,z,height,code){
   block(slab,x,2.08,z,7.3,4.16,7.2)
   block(jade,x,(height+4.16)/2,z,7.37,height-4.16,7.28,'metal')
   block(dark,x,height,z,8.71,.23,8.36,'metal')
   B(frost,x,height+.14,z,8.67,.06,8.32)
   const front=z+3.65
   B(cream,x,4.12,front,7.45,.47,.2)
   for(const d of sides){
     B(iron,x+3.7*d,height-1.37,z,.14,1.92,6.74)
     for(let j=-2;j<3;j++)B(glass,x+3.78*d,height-1.37,z+j*1.32,.035,1.75,1.22)
     P(steel,x+3.43*d,0,front,x+3.43*d,height,front,.091)
   }
   for(let j=-3;j<=3;j++){
     B(black,x+j,height-1.37,front,.99,1.91,.119)
     B(j===2?whiteHot:glass,x+j,height-1.37,front+.074,.9,1.78,.041)
   }
   B(iron,x+1.33,1.62,front,3.01,3.24,.13)
   for(let i=0;i<19;i++)B(steel,x+1.33,.086+i*.166,front+.1,2.86,.134,.081)
   flood(x+1.33,3.47,front+.18,2.6)
   B(enamel,x-1.68,1.96,front,2.57,3.83,.26)
   sign(code,x-1.68,2.23,front+.141,2.03,1.05)
   sign('//',x-1.68,.54,front+.142,2.46,.24,0,'#181919','#ecae35')
   B(dark,x,height+.62,z,2.18,1,2)
   for(let j=0;j<6;j++)B(steel,x,height+.28+j*.13,z+1.03,2,.047,.09)
   rail(x-3.87,height+.17,z+3.97,x+3.87,z+3.97)
 }
 station(-19,-5,7,'01')
 station(19,-18,7.15,'02')
 station(.4,-31,9.96,'Q-05')
 B(enamel,.4,5.71,-27.26,7.41,2.38,.19)
 sign('NORVIK',.4,5.74,-27.15,6.17,1.4)
 for(const s of sides){
   const x=s*6.11
   block(dark,x,3.17,1,.37,6.34,.49,'metal')
   block(yellow,x,.71,1,.5,1.42,.59,'metal')
   P(steel,x,4.19,1,x-s*1.86,6.1,1,.113)
   for(let z of [1,-25]){
     B(iron,x,6.96,z,.31,.5,.37)
     B(signal,x,7.29,z,.23,.27,.23)
     glow(x,7.35,z,1.9,0xff3218)
   }
   block(dark,x,3.17,-25,.37,6.34,.49,'metal')
   wire(x,6.87,1,x,6.87,-25,1.44,.034)
 }
 for(const z of [1,-25]){
   for(const h of [6.06,6.7])B(steel,0,h,z,12.71,.16,.5)
   for(let j=-6;j<6;j++)P(steel,j,6,z,j+1,6.7,z,.066)
 }
 block(enamel,0,6.21,1.38,9.52,1.52,.18,'metal')
 sign('QUARANTINE',0,6.24,1.49,6.52,.89)
 for(const x of [-3.95,3.95]){
   B(cream,x,6.21,1.49,.31,1.03,.067)
   B(cream,x,6.21,1.5,1.03,.31,.061)
   flood(x,5.28,1.22)
 }
 // Offset inspection booths leave a broad sightline to the orange relay.
 for(const [x,z] of [[-3.54,1.18],[3.54,-4.84]]){
   block(jade,x,1.52,z,3.08,3.04,3.4,'metal')
   block(iron,x,3.1,z,3.57,.17,3.94,'metal')
   B(frost,x,3.2,z,3.53,.059,3.9)
   for(const d of sides){
     B(black,x,2.09,z+1.71*d,2.84,1.23,.059)
     B(black,x+1.55*d,2.09,z,.05,1.23,3.12)
     for(let i=-1;i<=1;i++){
       B(glass,x+i*.91,2.09,z+1.75*d,.86,1.1,.037)
       B(glass,x+1.59*d,2.09,z+i,.036,1.1,.93)
     }
     B(cream,x+1.56*d,1.22,z,.04,.24,3.4)
   }
   B(cream,x,1.22,z+1.73,3.08,.24,.064)
   B(blueHot,x,2.92,z+1.77,2.39,.084,.061)
   sign('INSPECTION',x,.84,z+1.72,2.31,.37)
   glow(x,2.92,z+1.87,2.52,0x6eefff)
 }
 lit(-2.22,3.05,4.1,0x6ecfff,36)
 lit(3.34,3.81,-8.08,0xff7539,47)
 container(-19,11,green,true)
 container(19,10,navy,true)
 container(19,10,white,true,2.64)
 container(-19,-19,white,true)
 container(17,-32,navy,true)
 for(const p of [[-3.45,7.53,3,true],[4.52,9.66,2,true],[-13,7,3],[14,3.7,3,true],[-4.18,-6,3],[6.74,-10.14,3],[-12,-17,4,true],[3.8,-24.8,3,true],[-14,-32,3,true]])stack(...p)
 for(const p of [[2.51,5.3],[-2.5,-3.2],[4.54,.96,true],[4.8,-11],[-3.45,-18,true],[.58,-21.34],[-13,-23],[15,1],[13,-25]])barrier(...p)
 for(const p of [[-4.1,8.68],[3.04,9.38],[-4.93,-4.92],[6.47,-8.8],[12.92,4.97],[-13,-18],[4.74,-23.68],[-19,-20.89]])drum(...p)
 // SimReady equipment at the two inspection approaches.
 for(const [x,z,cab] of [[-4.12,3.47,true],[4.45,12.47,false],[3.7,-2.6,true],[-12.72,-9,false],[14,-18,true]]){
   const id=cab?'sim_cabinet':'sim_trolley',h=cab?1.65:1.8
   const m=model(id,x,0,z,cab?0:-half)
   w.cover(solid(x,h/2,z,cab?.87:1.024,h,cab?.883:.575),id,[m])
   shadow(x,z,1.58,1.49)
   if(cab)sign('Q-05',x,1.25,z+.453,.54,.16,0,'#f8ecdf','#a82417',false)
 }
}
