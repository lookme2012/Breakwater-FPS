// Original sample synthesis for the outdoor yard. Short layered events are
// rendered to reusable mono buffers at first use. The shared stereo impulse
// response adds a few near concrete reflections and a diffuse mountain tail.
const rate=32000, tau=Math.PI*2;
const {min,max,exp,sin,sqrt,abs}=Math;
// Isolate synthesis from the random sequence used by NPCs and ballistics.
let soundSeed=0x65ef991
const rand=()=>((soundSeed=Math.imul(1664525,soundSeed)+1013904223>>>0)/4294967296)
const range=(a,b)=>a+(b-a)*rand();
const noise=()=>rand()*2-1;
const coeff=hz=>1-exp(-tau*hz/rate);
const survival={groan:1.12,claw:.38,siren:1.03,cache:.6};
const variants={shot:4,enemy:4,step:4,groan:5,claw:3};
const duration={
  shot:.53,enemy:.74,boom:2.52,bounce:.52,throw:.47,reload:1.96,swap:1.96,empty:.19,
  step:.32,land:.55,hit:.19,kill:.58,hurt:.59,objective:1.65,success:3.75,
  fail:3.62,ui:.17,casing:.42,whiz:.27,ping:.44,splash:.32,chip:.38,drum:.81,...survival
};

// A rough, irregular glottal pulse train mixed with breath. Three resonances
// move from an open vowel to a constricted one as the pitch falls away.
function groan(mix){
  const root=range(68,106),size=range(.83,1.14),bend=range(.17,.46);
  const n=mix.length*range(.73,1)|0;
  function formant(hz,shift,width){
    const r=exp(-Math.PI*width/rate);
    let a=0,b=0;
    return (x,open)=>{
      const w=(hz+open*shift)*size*tau/rate;
      const y=2*r*Math.cos(w)*a-r*r*b+2*(1-r)*sin(w)*x;
      b=a;a=y;return y;
    };
  }
  const throat=formant(315,226,87),mouth=formant(765,354,139),rasp=formant(1580,310,288);
  let phase=0,jitter=0;
  for(let i=0;i<n;i++){
    const t=i/rate,u=i/n,open=sin(Math.PI*min(1,u*1.24));
    jitter+=.014*(noise()-jitter);
    phase+=root/rate*(.94+bend*open-.27*u+.045*sin(31*t)+.59*jitter);
    const cycle=phase%1;
    const pulse=(cycle<.1?sin(cycle*5*tau):0)-.064;
    const voice=pulse*(.82+.32*sin(Math.PI*phase)+jitter);
    const x=voice+noise()*(.10+.17*u);
    const envelope=min(1,u*10,(1-u)*2.4)*(.78+.22*sin(22*t+1.3*sin(16*t)));
    mix[i]=envelope*(.57*voice+2.4*throat(x,open)+1.43*mouth(x,open)+.62*rasp(x,open));
  }
}

function synth(context,name){
  const len=Math.ceil(duration[name]*rate);
  const buf=context.createBuffer(1,len,rate), mix=buf.getChannelData(0);
  // Difference between two single-pole filters, with a short attack and
  // decaying amplitude. The scale roughly compensates for passband width.
  function band(t,dur,amp,lo,hi,attack=.001,decay=5){
    let a=0,b=0,env=1;
    const fast=coeff(hi),slow=coeff(lo),n=(dur*rate)|0;
    const start=(t*rate)|0, release=exp(-decay/n),rise=1/(attack*rate);
    const gain=amp*sqrt(.92/max(.02,fast-slow));
    for(let i=0;i<n&&i+start<len;i++){
      const x=noise();a+=(x-a)*fast;b+=(x-b)*slow;
      mix[i+start]+=(a-b)*gain*min(1,i*rise)*env;env*=release;
    }
  }
  // Damped, optionally chirped resonances of shells, steel and pressure waves.
  function mode(t,dur,amp,hz,end=hz,attack=.001,decay=6){
    const n=(dur*rate)|0,start=(t*rate)|0,r=exp(-decay/n),drift=exp(-8/n);
    const floor=end*tau/rate,rise=1/(attack*rate);
    let env=amp,pitch=(hz-end)*tau/rate,phase=0;
    for(let i=0;i<n&&i+start<len;i++){
      phase+=floor+pitch;pitch*=drift;
      mix[i+start]+=sin(phase)*env*min(1,i*rise);env*=r;
    }
  }
  function latch(t,amp,pitch=1){
    band(t,.042,amp,490*pitch,7700*pitch,.0002);
    mode(t,.036,amp*.46,620*pitch,450*pitch);
    mode(t+.002,.053,amp*.23,2550*pitch);
    mode(t+.003,.068,amp*.09,3966*pitch);
    band(t+.012,.031,amp*.58,1450*pitch,4900*pitch);
  }
  function chime(t,amp,key,decay=.3){
    mode(t,decay,amp,key,key,.003);
    mode(t,decay*.68,amp*.42,key*2.04);
    mode(t,decay*.45,amp*.17,key*3.13);
    mode(t,decay*.51,amp*.23,key*1.506);
  }
  function scrape(t,dur,amp){
    band(t,dur,amp,760,3900,dur*.32,2.8);
    band(t+.033,dur*.74,amp*.66,150,720,dur*.22,3.2);
  }
  switch(name) {
    case 'groan':
      groan(mix);break;
    case 'claw':
      band(0,.19,1.68,140,1610,.08,2.8);
      band(.031,.139,1.26,750,5250,.056,2.9);
      mode(.052,.12,.38,374,86,.028,3.5);
      for(let i=0;i<3;i++)band(.084+i*.014,.066,.61,1320,7360,.001,4.8);
      band(.12,.245,.94,74,650,.002);
      mode(.12,.196,.68,221,56,.002);break;
    case 'siren': {
      // Two short ascending bursts with an uneven, slightly detuned overtone.
      const n=.46*rate|0;
      for(const start of [0,.55*rate|0]){
        let phase=0;
        for(let i=0;i<n;i++){
          const u=i/n;
          phase+=tau/rate*(282+193*min(1,u*2.1)-94*u*u*u);
          mix[start+i]=min(1,u*16,(1-u)*4)*(.65*sin(phase)+.32*sin(phase*2)+.15*sin(phase*3.017));
        }
      }
      break;
    }
    case 'cache':
      latch(0,.62,.76);latch(.056,.37,1.31);
      chime(.068,.49,659.25,.34);chime(.145,.44,987.77,.45);break;
    case 'shot': case 'enemy': {
      const far=name==='enemy',f=far?.76:1;
      // Supersonic crack, pressure front, low body, receiver travel.
      band(0,.029,1.58,870,13300,.00012,5.7);
      band(.001,.063,.79,270,6500,.0001);
      band(.003,.142,1.13,72,1350,.0014);
      band(.012,.253,.89,34,360,.003);
      mode(.001,.064,.92,486*f,123*f,.00045,4.7);
      mode(.003,.17,.79,181*f,60*f,.002,4.9);
      mode(.012,.23,.55,98*f,40*f,.004,5.7);
      band(.042,.36,.41,93,971,.012);
      if(far){
        band(.063,.44,.58,57,549,.019);
        mode(.027,.292,.21,161,72,.006);
        band(.153,.48,.32,102,1655,.028);
      }else{
        latch(.023,.34,1.14);
        band(.031,.075,.24,1370,5700,.009);
        latch(.058,.49,.77);
        band(.119,.35,.23,87,1290,.023);
      }
      break;
    }
    case 'boom': {
      band(0,.096,1.4,236,6830,.0003);
      band(.005,.46,1.59,27,1170,.004);
      band(.029,1.38,1.22,16,236,.024);
      mode(.001,.39,1.1,206,41,.002,4.3);
      mode(.009,.86,.94,117,30,.009);
      mode(.076,1.15,.86,64,26,.038);
      band(.125,2.31,.66,29,503,.094,4.9);
      for(let j=0;j<9;j++){
        const t=range(.062,.74);
        band(t,range(.052,.25),.45*(1-t),320,range(1310,5200),.004);
      }
      for(let j=0;j<17;j++){
        const t=range(.28,1.42);
        latch(t,range(.017,.114),range(.4,1.42));
      }
      break;
    }
    case 'empty':
      latch(0,.66,1.19);mode(.003,.091,.24,1485);break;
    case 'swap': case 'reload':
      scrape(0,.26,.57);latch(.097,.84,.84);
      band(.157,.17,.48,830,5760,.019);
      latch(.212,.58,1.27);scrape(.269,.32,.83);
      latch(.42,.43,.72);scrape(.554,.388,.75);
      band(.78,.15,.69,200,3660,.016);latch(.83,.54,1.34);
      band(1.131,.105,.84,64,1220,.005);mode(1.142,.14,.64,273,122);
      latch(1.152,.88,.85);latch(1.188,.52,1.16);
      scrape(1.225,.41,.57);
      if(name==='reload'){
        latch(1.417,.54,1.25);band(1.423,.156,.73,962,6160,.014);
        latch(1.519,1.05,.91);mode(1.526,.16,.35,373,199);
        latch(1.597,.51,1.39);
      }
      scrape(1.605,.29,.69);break;
    case 'drum': {
      // Two rim contacts, then the flexing steel shell and loose gravel.
      band(0,.041,.87,360,5400,.0004);
      band(.006,.24,1.09,46,495,.003);
      mode(.001,.41,.67,125,81,.002);
      mode(.002,.52,.47,220,192,.002);
      mode(.004,.38,.22,479,463,.003);
      mode(.027,.72,.17,308,295,.003);
      band(.036,.054,.54,731,6100,.0004);
      band(.072,.42,.33,750,3700,.028);
      break;
    }
    case 'bounce': case 'casing': {
      const brass=name==='casing',key=brass?range(2630,3140):range(528,648);
      for(const [t,g] of [[0,1]]){
        band(t,.045,.43*g,1100,7800,.00018);
        chime(t,.33*g,key,.131);
        mode(t,.088,.16*g,key*1.413);
        if(!brass)band(t,.117,.76*g,55,712);
      }
      break;
    }
    case 'throw':
      latch(.002,.71,1.27);chime(.01,.22,1644,.18);
      scrape(.04,.24,.85);band(.123,.332,1.2,170,1340,.12,3.6);
      band(.186,.26,.7,910,6100,.056);break;
    case 'step': case 'land': {
      const hard=name==='land', f=hard?.68:1;
      band(0,.076,.65,91,1650,.004);
      mode(.002,.14,.63,148*f,62*f,.003);
      band(.014,.2,.91,58,387,.013);
      band(.019,.17,.64,620,5200,.009);
      scrape(.054,.205,.5);
      if(hard){band(.046,.32,1.14,39,348,.005);latch(.095,.25,.68);scrape(.12,.36,.64)}
      for(let i=0;i<8;i++)band(range(.004,.122),range(.013,.039),range(.10,.29),790,range(2700,7300));
      break;
    }
    case 'whiz':
      band(.001,.181,.76,1270,8830,.015);
      band(.006,.25,.56,450,3550,.027);
      mode(.004,.126,.21,2190,839,.011);
      break;
    case 'ping':
      band(0,.033,.96,1800,12800,.0005);
      mode(.003,.15,.52,973,684);mode(.002,.34,.29,2810,2263);
      band(.039,.264,.56,230,2130,.005);
      chime(.029,.17,3280,.285);break;
    case 'splash':
      band(0,.049,.87,840,4970,.0005);band(.005,.222,.72,220,1770,.004);
      for(let i=0;i<6;i++)mode(range(.023,.142),.047,.18,range(670,820),range(1400,3100));
      break;
    case 'chip':
      band(0,.068,.96,680,9100,.0002);mode(.004,.093,.67,419,152);
      band(.022,.14,.58,120,790,.004);
      for(let i=0;i<6;i++)band(range(.046,.25),.047,range(.07,.33),1700,4900,.001);
      break;
    case 'hit': case 'kill': {
      band(0,.047,1.06,1800,8800,.0003);
      mode(.002,.058,.41,2352,1114);
      band(.009,.09,.44,180,1660);
      mode(.004,.128,.45,368,112);
      if(name==='kill'){
        band(.022,.29,.75,64,628,.006);
        mode(.028,.251,.71,147,46);
        chime(.029,.27,1047,.22);chime(.054,.16,1568,.275);
        band(.061,.42,.36,1500,7200,.031);
      }
      break;
    }
    case 'hurt':
      band(.001,.25,.97,80,1760,.0006);mode(.001,.243,.9,248,59);
      band(.027,.49,.83,31,288,.014);
      mode(.117,.36,.18,80,43,.03);break;
    case 'ui':
      latch(0,.34,1.51);mode(.003,.132,.21,1221,1104,.001);break;
    case 'objective': case 'success': case 'fail': {
      const brief=name==='objective',win=name==='success',len=brief?1.59:3.57;
      const pitches=brief?[146.83,220,329.63,587.33]:win?[73.42,110,146.83,220,277.18,329.63,440]:[69.3,103.83,138.59,146.83,207.65,277.18];
      const root=pitches[0];
      band(0,.28,.82,58,2430,.003);band(.04,len,.27,143,3310,.21);
      mode(0,.42,.76,173,47,.003);mode(.031,len*.56,.42,root*.5,root*.5,.08);
      pitches.forEach((hz,i)=>{
        const t=i*(brief?.095:.156),d=len-t,g=.43/(1+i*.21);
        mode(t,d,g,hz,hz,win||brief?.068:.22,4.6);
        mode(t,d,g*.52,hz*1.006,hz*1.002,.145,5.7);
        mode(t,d*.78,g*.22,hz*1.998,hz*2,.111,4.3);
        if(brief||win)chime(t,g*.47,hz*2.002,min(d,.73));
      });
      if(!brief){
        band(.808,1.7,.5,47,541,.097);
        mode(.942,1.52,.41,116,win?55:34,.011);
        if(win)chime(.949,.14,880,1.75);
      }
      break;
    }
  }
  for(let i=0;i<len;i++)mix[i]=Math.tanh(mix[i]*1.34)*min(1,(len-i)/280);
  return buf;
}

function impulse(ctx){
  const taps=[[.021,.57],[.052,.48],[.093,.41],[.124,.23],[.201,.15],[.32,.072],[.617,.035]];
  const n=ctx.sampleRate*1.82|0,buf=ctx.createBuffer(2,n,ctx.sampleRate);
  for(let c=0;c<2;c++){
    const a=buf.getChannelData(c);
    let f=0,b=0;
    for(let i=0;i<n;i++){
      const t=i/ctx.sampleRate;
      f+=.38*(noise()-f);b+=.022*(f-b);
      a[i]=(f-b)*.050*exp(-3.55*t)*min(1,max(0,(t-.027)*32));
    }
    for(const [time,amp] of taps){
      const i=(time+range(-.003,.003))*ctx.sampleRate|0;
      a[i]+=amp;a[i+1]+=amp*.67;a[i+2]+=amp*.31;
    }
  }
  return buf;
}

// A slowly breathing bed of wind, surf and distant pumps. The rotor uses a
// second loop with blade-pass pulses and a turbine whine, spatialized live.
function ambience(ctx,rotor,zombies=false){
  const sr=24000,time=rotor?2:7,channels=rotor?1:2;
  const n=sr*time,buf=ctx.createBuffer(channels,n,sr);
  for(let c=0;c<channels;c++){
    const data=buf.getChannelData(c);
    let f=0,g=0,low=0,slow=0;
    for(let i=0;i<n;i++){
      const t=i/sr,phase=t*tau;
      const x=noise();
      f+=.55*(x-f);g+=.13*(x-g);low+=.038*(x-low);slow+=.01*(x-slow);
      if(rotor){
        const rotorPhase=phase*17.5+.031*sin(phase*2);
        const pulse=((1+sin(rotorPhase))*.5)**8;
        const engine=.12*sin(phase*69)+.036*sin(phase*348+.8*sin(phase*3))+.018*sin(phase*723);
        data[i]=engine+(.2+1.9*pulse)*(low-slow)+(.17+.8*pulse)*(g-low)
          +(.03+.115*pulse)*(f-g)+.27*pulse*sin(rotorPhase*4+.44);
      }else if(zombies){
        const wave=phase/time;
        const gust=.49+.14*sin(wave+.67*c)+.16*sin(wave*3+.51*c);
        const pulse=(.5+.5*sin(wave*4))**9;
        const sub=sin(phase*53+.38*sin(wave*4))+.37*sin(phase*106);
        const wind=1.31*(low-slow)+.19*(g-low)+.032*(f-g)+.029*sin(phase*181+.91*sin(wave*3+c));
        data[i]=(.043+.15*pulse)*sub+gust*wind;
      }else{
        const wave=phase/time;
        const gust=.71+.15*sin(wave*3+c)+.17*sin(wave*2+.58*c);
        const pump=.067*sin(phase*49+.48*c)+.019*sin(phase*100+.37*sin(phase))+.022*sin(phase*73);
        data[i]=pump+gust*(1.41*(low-slow)+.17*(g-low)+.058*(f-g));
      }
    }
    const gap=data[n-1]-data[0];
    for(let i=0;i<128;i++)data[i]+=gap*(1-i/128);
  }
  return buf;
}
const level={shot:.81,enemy:.84,boom:1.17,bounce:.39,throw:.43,reload:.46,swap:.46,empty:.44,drum:.76,
  step:.29,land:.47,hit:.36,kill:.54,hurt:.55,objective:.53,success:.61,fail:.58,ui:.38,casing:.15,whiz:.34,ping:.38,splash:.27,chip:.35,
  groan:.41,claw:.46,siren:.24,cache:.43};
const wetness={shot:.18,enemy:.33,boom:.37,bounce:.21,drum:.28,step:.081,land:.13,objective:.25,success:.31,fail:.28,
  groan:.24,claw:.12,siren:.21,cache:.09};
const clamp=x=>max(0,min(1,x));
export function createAudio(zombies=false){
  let ctx,bus,field,verb,rotor,gain,pan,filter;
  let active=true,volume=.82,listener={x:0,y:1.6,z:0},yaw=0;
  let foot=-1,previousDist=0,previousTime=-1;
  const cache=new Map(),voices=new Set();
  const ready={groan:0,claw:0};
  function makeGain(out,vol){
    const g=ctx.createGain();g.gain.value=vol;g.connect(out);return g;
  }
  function loop(buffer,out){
    const s=ctx.createBufferSource();s.buffer=buffer;s.loop=true;s.connect(out);s.start();
    return s;
  }
  function start(){
    if(ctx){if(ctx.state==='suspended')ctx.resume();return}
    const AC=globalThis.AudioContext||globalThis.webkitAudioContext;
    if(!AC)return;
    try{ctx=new AC({latencyHint:'interactive'})}catch{return}
    if(ctx.state==='suspended')ctx.resume();
    const limiter=ctx.createDynamicsCompressor();
    limiter.threshold.value=-10;limiter.knee.value=7;limiter.ratio.value=7;
    limiter.attack.value=.002;limiter.release.value=.13;
    if(zombies){
      // The compressor can pass a brief attack when a whole group rushes.
      // Leave ordinary levels linear and ease the peaks toward -0.45 dBFS.
      const peaks=ctx.createWaveShaper();
      peaks.curve=Float32Array.from({length:1025},(_,i)=>{
        const x=(i-512)/256;
        return abs(x)<=.7?x:Math.sign(x)*(.7+.25*Math.tanh((abs(x)-.7)*4));
      });
      peaks.connect(ctx.destination);
      limiter.connect(makeGain(peaks,.5));
    }else limiter.connect(ctx.destination);
    bus=makeGain(limiter,volume);
    field=makeGain(bus,active?1:0);
    verb=ctx.createConvolver();verb.normalize=false;
    verb.buffer=impulse(ctx);verb.connect(field);
    const bed=makeGain(field,0);
    loop(ambience(ctx,false,zombies),bed);
    bed.gain.setTargetAtTime(.145,ctx.currentTime,.6);
    pan=ctx.createStereoPanner();pan.connect(field);
    gain=makeGain(pan,0);
    filter=ctx.createBiquadFilter();filter.type='lowpass';filter.Q.value=.3;filter.connect(gain);
    rotor=loop(ambience(ctx,true),filter);
  }
  function setVolume(v){
    volume=clamp(v);
    if(ctx)bus.gain.setTargetAtTime(volume,ctx.currentTime,.022);
  }
  function setActive(v){
    if(active===v)return;
    active=v;
    if(!ctx)return;
    field.gain.setTargetAtTime(active?1:0,ctx.currentTime,.028);
    if(!active){
      ready.groan=ready.claw=0;
      for(const voice of voices)voice.stop(ctx.currentTime+.08);
    }
  }
  function bearing(pos){
    const dx=pos.x-listener.x,dz=pos.z-listener.z,dy=pos.y-listener.y;
    const distance=Math.hypot(dx,dy,dz),norm=max(1,Math.hypot(dx,dz));
    const side=(dx*Math.cos(yaw)-dz*sin(yaw))/norm;
    const back=max(0,(dx*sin(yaw)+dz*Math.cos(yaw))/norm);
    return {distance,side,back};
  }
  function update(playerPosition,cameraYaw,helicopterPosition){
    listener=playerPosition;yaw=cameraYaw;
    if(!ctx)return;
    const now=ctx.currentTime;
    if(!helicopterPosition){
      gain.gain.setTargetAtTime(0,now,.15);return;
    }
    const {distance,side,back}=bearing(helicopterPosition);
    const dt=now-previousTime;
    if(dt>.006){
      const rate=previousTime<0||dt>.25?0:(distance-previousDist)/dt;
      const pitch=max(.87,min(1.09,1-rate/344));
      rotor.playbackRate.setTargetAtTime(pitch,now,.12);
      previousTime=now;previousDist=distance;
    }
    const range=clamp((164-distance)/140);
    gain.gain.setTargetAtTime((1-back*.34)*range*range*.334,now,.106);
    filter.frequency.setTargetAtTime(460+range*range*4960*(1-.52*back),now,.078);
    pan.pan.setTargetAtTime(side*.84,now,.059);
  }
  function sample(name){
    const variations=variants[name]||1;
    const id=name+(rand()*variations|0);
    if(!cache.has(id))cache.set(id,synth(ctx,name));
    return cache.get(id);
  }
  function play(name,position,offset=0,gain=1,occluded=false){
    const global=name==='success'||name==='fail'||name==='ui';
    if(!ctx||(!active&&!global)||!duration[name]||volume<=0)return;
    // Keep a crowd from summing dozens of near-identical cues in one frame.
    if(name==='groan'||name==='claw'){
      const when=ctx.currentTime+offset;
      if(when<ready[name])return;
      ready[name]=when+(name==='groan'?.35:.105);
    }
    const src=ctx.createBufferSource();
    src.buffer=sample(name);
    const cue=name==='siren'||name==='cache';
    const fixed=global||cue||name==='objective'||name==='reload'||name==='swap';
    if(!fixed){
      const wide=name==='step'||name==='claw';
      src.playbackRate.value=name==='groan'?range(.83,1.17):wide?range(.89,1.13):range(.955,1.05);
    }
    let amp=level[name]*gain,channel=0,lp=15900,send=wetness[name]??.065;
    if(position&&!cue){
      const {distance:d,side,back}=bearing(position);
      channel=side*.88;
      amp*=min(1,1.48/(1+.093*d))*(1-back*.18);
      if(name==='boom')amp=max(amp,.51);
      lp=max(1250,15900/(1+d*.074))*(1-.43*back);
      send*=1+.43*min(1,d/27);
      offset+=min(.17,d/343);
      if(occluded){lp=min(lp,960);amp*=.51;send*=1.7}
    }else if(name==='casing')channel=range(.39,.77);
    else if(name==='step')channel=.106*(foot*=-1);
    else if(name==='shot')channel=range(.025,.078);
    let input=src;
    if(lp<14000){
      input=ctx.createBiquadFilter();input.type='lowpass';input.frequency.value=lp;
      input.Q.value=.39;src.connect(input);
    }
    const stereo=ctx.createStereoPanner();stereo.pan.value=channel;
    input.connect(stereo);
    const direct=makeGain(global?bus:field,amp);
    stereo.connect(direct);
    const reflection=makeGain(verb,send);
    direct.connect(reflection);
    if(!global)voices.add(src);
    src.onended=()=>{
      voices.delete(src);src.disconnect();input.disconnect();
      stereo.disconnect();direct.disconnect();reflection.disconnect();
    };
    src.start(ctx.currentTime+offset);

  }
  function prime(){
    if(!globalThis.OfflineAudioContext)return;
    const offline=new OfflineAudioContext(1,16,rate);
    for(const name in duration){
      if(!zombies&&survival[name])continue;
      const n=variants[name]||1;
      for(let i=0;i<n;i++)cache.set(name+i,synth(offline,name));
    }
  }
  return {start,setVolume,setActive,update,play,prime};
}
