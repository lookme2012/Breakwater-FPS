// The dockhands, sprinters and salvage divers share one skinned draw per actor.
const {sin,cos,min,max}=Math;
const ramp=x=>{x=max(0,min(1,x));return x*x*(3-2*x)};
export const infectedTypes=[
  {hp:66, speed:1.94, reach:1.29, wind:.49, recover:.50, delay:.63, damage:13, shoulder:.20},
  {hp:60, speed:3.73, reach:1.26, wind:.37, recover:.38, delay:.61, damage:10, shoulder:.177},
  {hp:146,speed:1.55, reach:1.41, wind:.65, recover:.61, delay:.76, damage:24, shoulder:.259}
];

export function infectedModel(variant,far,part,loft,panel){
  const fast=variant===1,big=variant===2;
  const girth=fast?.87:big?1.29:1;
  const skin=[fast?0xbf9980:big?0x94b5ab:0xbac5a1,1];
  const hollow=[fast?0x694338:big?0x4a6059:0x657154,1];
  const bruise=[0x712f35,1],crust=[0x49242c,1],coal=[0x19181a,1],teeth=[0xe7d5a9,1];
  const eye=[fast?0xff4820:big?0xffb328:0xff8431,1,7];
  const jacket=[fast?0x9b342d:big?0x35555c:0xbe7834,1];
  const stripe=[fast?0xe2b7a1:big?0xffac3c:0xd0d7ac,1],edge=[big?0x26363c:0x493328,1];
  const denim=[fast?0x344149:big?0x4a534f:0x414b55,1],shoe=[0x382f2a,1];
  const oval=(mat,x,y,z,w,h,d,rot=null,s=8)=>{
    loft(mat,x,y,z,[[-h,.37*w,.37*d,0,.7],[-.52*h,.86*w,.86*d],[0,w,d],
      [.58*h,.83*w,.83*d],[h,.31*w,.31*d]],s,.97,0,rot);
  };
  // Salt crusts with a dark root and luminous, split centre.
  function colony(x,y,z,size,side){
    const rot=[0,side*.4,-side*.5];
    oval(crust,x,y,z,size,size*1.34,size*.84,rot);
    oval(bruise,x+side*size*.21,y+size*.26,z+size*.32,size*.85,size*1.13,size*.72,rot);
    oval([0xf17b27,1,2.7],x+side*size*.36,y+size*.6,z+size*.77,size*.40,size*.54,size*.33,rot);
  }
  part('head');
  // Pinched jaw, high cheekbones, hollow temples and exposed incisors.
  loft(skin,0,0,0,[[-.116,.048,.054,.047,.51],[-.087,.072,.076,.035,.54],
    [-.047,.076,.096,.016,.67],[-.022,.094,.111,.012],[.002,.09,.108,.003,.6],
    [.035,.10,.121,.003],[.076,.097,.114,-.008],[.113,.079,.091,-.012],
    [.138,.046,.061,-.016],[.144,.019,.03,-.019]],16,.87,.021);
  oval(hollow,0,-.11,.08,.061,.041,.052);
  oval(crust,0,-.079,.114,.055,.05,.021,[.04,0,-.13]);
  oval(coal,-.003,-.079,.125,.047,.043,.018,[.04,0,-.13]);
  oval(skin,0,-.127,.112,.05,.024,.027,[.13,0,-.127]);
  loft(skin,0,0,.118,[[-.042,.016,.019,.01,.53],[-.027,.019,.025,.013],
    [.006,.011,.013],[.029,.016,.009]],8,.85);
  for(const l of [-1,1]){
    const r=[0,l*.29,l*.18];
    oval(hollow,l*.098,-.009,-.009,.017,.035,.022);
    oval(hollow,l*.058,-.036,.086,.031,.032,.022,[0,l*.45,-l*.4]);
    oval(skin,l*.062,-.018,.094,.029,.015,.023,r);
    oval(crust,l*.04,.007,.108,.036,.024,.019,r);
    oval(coal,l*.04,.005,.116,.033,.019,.014,r);
    oval(eye,l*.038,.006,.127,.018,.010,.009,r);
    oval(skin,l*.043,.029,.108,.045,.017,.026,[.08,l*.31,l*.3]);
    if(far)continue;
    oval(bruise,l*.014,-.037,.139,.007,.004,.006);
    oval([0xffddaa,1,6],l*.036,.006,.135,.006,.008,.005);
    oval(bruise,l*.069,-.064,.078,.009,.037,.012,[.05,l*.35,-l*.43]);
    for(let i=0;i<4;i++){
      const x=l*(.005+i*.010);
      oval(teeth,x,-.049-i*.002,.138-i*.001,.005,.008+i*.001,.005);
      if(i!==2||l<0)oval(teeth,x,-.111+i*.002,.139-i*.001,.005,.009,.006);
    }
  }
  if(!far){
    for(let j=0;j<7;j++){
      const t=j*.76;
      oval(j%2?hollow:bruise,-.057+.027*sin(t),.082+.031*cos(t),.084+.015*sin(t)-.015*cos(t),
        .007,.012,.006,[0,-.35,-.42]);
    }
  }
  if(fast){
    for(let i=0;i<8;i++)oval(coal,.017*sin(i*4),.131-.0016*(i-2)**2,.048-i*.021,
      .019,.041+.012*(i%3),.019,[-.68,.1,.2*cos(i)]);
  }else if(big){
    colony(.072,.079,.045,.041,1);
    colony(.101,.045,.02,.029,1);
  }else{
    oval([0x3e4037,1],0,.098,-.046,.096,.054,.089,[-.5,0,.15],12);
    for(const l of [-1,1])oval([0x3e4037,1],l*.087,.051,-.028,.015,.049,.062,[-.3,0,0]);
  }

  part('hip');
  loft(denim,0,0,0,[[-.148,.143,.099,0,.46],[-.08,.192,.128],[-.012,.188,.131],[.042,.16,.10]],12,.83,.06);
  loft(shoe,0,0,0,[[-.025,.192,.137],[.024,.189,.134]],12,.76);
  panel([0xa08861,2],-.019,0,.137,.084,.043,.012);
  part('chest');
  loft(skin,0,0,0,[[.374,.12,.095,0,.46],[.467,.115,.088,.017],
    [.541,.074,.074,.052],[.621,.064,.063,.088]],12,.9,.02);
  const torso=(mat,rows,fold=.055)=>loft(mat,0,0,0,rows.map(([y,w,d,z,m])=>
    [y,w*girth,d*girth,z,m]),16,.82,fold);
  torso(jacket,[[-.017,.162,.113,0,.48],[.026,.19,.136],[.069,.175,.125],
    [.119,.163,.108,0,.71],[.174,.174,.128],[.261,.192,.14],[.35,.212,.145],
    [.41,.217,.139],[.461,.178,.113],[.495,.094,.09]]);
  torso(edge,[[.427,.133,.112,.013],[.484,.117,.098,.024],[.51,.093,.087,.025]]);
  torso(stripe,[[.238,.196,.149],[.277,.206,.154]],.024);
  if(!fast)torso(stripe,[[.208,.191,.146],[.222,.195,.147]],.022);
  for(const l of [-1,1]){
    const x=l*.116*girth;
    panel(stripe,x,.364,.126*girth,.043,.216,.012,[.103,l*.4,-l*.17]);
    panel(stripe,x,.357,-.123*girth,.043,.201,.011,[-.08,-l*.4,l*.16]);
    if(!far){
      panel(edge,l*.087,.156,.125*girth,.105,.022,.013,[0,l*.31,l*.23]);
      for(let i=0;i<4;i++){
        const u=l*(.022+i*.039);
        loft(i===2?edge:jacket,u,.046,.124*girth-.034*i*i/9,
          [[-.08-.057*sin(i*3.76+l),.005,.004,0,.47],[0,.032,.013],[.032,.029,.009]],6,.8,.1,[.13,l*.21,l*.06]);
      }
    }
  }
  panel(edge,0,.312,.15*girth,.025,.243,.015,[.04,0,.021]);
  if(!far){
    for(let i=0;i<6;i++)panel([0x857860,2],0,.209+i*.039,.16*girth,.012,.012,.006);
    for(let j=0;j<4;j++){
      oval(j%2?bruise:crust,-.064,.368-j*.026,.145*girth,.049-.005*j,.009,.01,[0,-.22,-.41]);
    }
  }
  if(big){
    for(let i=0;i<6;i++)colony(-.123-.033*i,.479-.019*(i-2)**2,.02+.043*sin(i*5),.058+.021*cos(2*i),-1);
    colony(.129,.39,.153,.047,1);
  }else colony(-.085,.448,.103,fast?.036:.031,-1);

  for(const l of [-1,1]){
    const s=l>0?'L':'R';
    part('thigh'+s);
    const leg=fast?.9:big?1.1:1;
    loft(denim,0,0,0,[[-.465,.059,.066,0,.42],[-.408,.081,.085],[-.36,.081,.093],
      [-.314,.089,.088],[-.262,.083,.09],[-.103,.098*leg,.112*leg],[.027,.085,.09]],12,.88,.08);
    part('shin'+s);
    loft(denim,0,0,0,[[-.414,.069,.071],[-.36,.074,.08],[-.323,.061,.074],
      [-.221,.079,.081,-.014],[-.147,.082,.088,-.006],[-.066,.073,.073],[.05,.074,.081]],12,.93,.092);
    if(l>0||fast){
      oval(edge,0,-.026,.072,.062,.074,.022);
      oval(hollow,0,-.026,.078,.053,.063,.023);
      if(!far)for(const i of [-1,1])panel(denim,0,.029*i-.019,.101,.092,.011,.01,[.13,0,.14*i]);
    }else loft(stripe,0,0,0,[[-.32,.078,.083],[-.285,.08,.084]],10,.9,.05);
    part('boot'+s);
    loft(shoe,0,0,0,[[-.087,.072,.153,.059],[-.041,.072,.153,.059],
      [-.022,.068,.138,.051],[.019,.065,.087,.016],[.089,.065,.074]],12,.62,.03);
    loft(coal,0,0,0,[[-.111,.075,.154,.061],[-.082,.076,.155,.061]],12,.56);
    if(!far)for(let i=0;i<3;i++)panel(edge,0,-.037+i*.019,.162-i*.022,.087,.011,.009);

    part('arm'+s);
    const bulk=big?1.41:fast?.94:1;
    const arm=(mat,rows)=>loft(mat,0,0,0,rows.map(([y,w,d=w,z=0])=>[y,w*bulk,d*bulk,z]),12,.96,.047);
    arm(skin,[[-.329,.045],[-.28,.055],[-.225,.056,.063],[-.157,.071,.078,.01],
      [-.099,.064],[-.036,.075],[.015,.074],[.055,.052]]);
    const hem=fast?-.045:l>0?-.218:-.114;
    arm(jacket,[[hem,.078],[hem+.024,.084],[hem*.5,.081],[.004,.086],[.043,.069],[.072,.029]]);
    if(!fast)arm(stripe,[[hem+.018,.085],[hem+.043,.088]]);
    if(big&&l<0)colony(-.079,-.098,.039,.049,-1);
    part('fore'+s);
    arm(skin,[[-.339,.029],[-.293,.034],[-.225,.036,.04],[-.128,.05,.057],
      [-.079,.058,.061],[-.032,.054],[.026,.048],[.043,.025]]);
    if(l>0)arm(bruise,[[-.285,.036],[-.223,.042]]);
    if(!far){
      for(let i=0;i<3;i++)oval(i===1?bruise:hollow,(i-1)*.019,-.147,.047-.006*(i%2),
          .004,.086-.013*i,.007,[.089,0,-l*.14]);
    }
    part('hand'+s);
    loft(skin,0,0,0,[[-.092,.046,.021],[-.067,.057,.025],[-.026,.048,.031],[.019,.031,.029]],10,.73,.03);
    for(let i=0;i<4;i++){
      const x=i-1.5,length=.098-.016*Math.abs(x);
      loft(i===3?hollow:skin,x*.025,-.077,0,[[-length,.007,.007,-.031,.49],
        [-length*.68,.009,.01,-.003],[-.032,.011,.012,.007],[0,.012,.013]],6,.9,0,[0,0,x*.202]);
    }
    oval(hollow,-l*.056,-.061,-.019,.015,.048,.016,[.48,0,-l*.61]);
  }
}

export function infectedPose(e,lateral,forward,twist,whip,nod,shoulder){
  const {hip,chest,head}=e.b,fast=e.variant===1,big=e.variant===2;
  const type=e.infected,m=e.move,t=e.phase,sw=e.swing;
  const u=sw?sw.age/type.wind:0,after=sw?max(0,sw.age-type.wind)/type.recover:0;
  const draw=ramp(u/.61)*(1-ramp((u-.61)/.35));
  const strike=ramp((u-.6)/.4)*(1-ramp((after-.09)/.91));
  const rake=ramp((u-.77)/.42)*(1-ramp((after-.19)/.81));
  const sway=(.12*e.bank+.057*sin(t*1.04))*m;
  const slump=fast?.44:big?.285:.33;
  const windSide=(sw?.side??1)*draw;
  const turn=-.23*e.shoulders+.26*twist+.28*windSide-.14*e.side;
  chest.position.copy(hip.position);
  chest.rotation.set(slump+.067*sin(t)+.08*m+.43*forward+.18*e.weight-.31*draw+.282*strike,
    turn,sway-.105*e.side-.36*lateral-.12*e.rockX+.12*windSide,'YXZ');
  head.position.set(0,.632,.089).applyQuaternion(chest.quaternion).add(chest.position);
  head.position.x+=.024*whip;
  head.rotation.set(.088+.061*sin(t*1.17)+.39*nod-.35*draw+.23*strike+e.pitch,
    .066*sin(.71*t)+.13*turn+.17*twist,.17*e.side+.082*sin(t*1.92)-.38*whip+.083*windSide,'YXZ');
  for(const f of e.feet){
    const l=f.side,upper=e.b['arm'+f.s],fore=e.b['fore'+f.s],palm=e.b['hand'+f.s];
    const dominant=big||l===sw?.side;
    const reach=strike*(dominant?1:.68);
    const flex=draw*(dominant?1:.62),hit=max(0,l*shoulder);
    const pump=e.elbows*l*(fast?.93:big?.34:.46);
    const hanging=l===e.side;
    const idle=(fast?.25:hanging?.16:.74)+pump+.12*sin(t+.8*l);
    const lift=idle*(1-reach-flex)+flex*(big?2.32:1.36)+reach*1.58;
    upper.position.set(l*type.shoulder,.414+.014*e.bank*l,.01+.037*reach-.036*hit)
      .applyQuaternion(chest.quaternion).add(chest.position);
    upper.rotation.set(-lift+.49*hit,l*(.12+.75*flex-.39*rake)+turn*.22,
      l*(.17+.12*sin(t+.2*l)+.51*flex-.13*reach),'YXZ');
    fore.position.set(0,-.299,0).applyQuaternion(upper.quaternion).add(upper.position);
    fore.quaternion.copy(upper.quaternion);
    fore.rotateX(-((fast?1.13:hanging?.4:.68)+.13*sin(t+l))*(1-reach)-.24*flex-.08*reach);
    fore.rotateZ(-l*(.16+.17*rake));
    palm.position.set(0,-.321,0).applyQuaternion(fore.quaternion).add(fore.position);
    palm.quaternion.copy(fore.quaternion);
    palm.rotateX(.48+.17*sin(t*1.21+l)-.69*flex+.36*rake);
    palm.rotateY(l*.33);
  }
}
