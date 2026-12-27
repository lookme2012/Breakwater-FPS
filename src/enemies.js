import * as THREE from 'three';
import { infectedModel, infectedPose, infectedTypes } from './infected.js';
const V = (x=0,y=0,z=0) => new THREE.Vector3(x,y,z);
const {sin,cos,abs,sqrt,min,max,PI,atan2,hypot} = Math;
const rand = (a,b) => a+(b-a)*Math.random();
const approach = (a,b,rate,dt) => a+(b-a)*(1-Math.exp(-rate*dt));
const clamp = (t,l=0,h=1) => min(h,max(l,t));
const rad = PI*2;
const down = V(0,-1,0);

// Procedural atlas. Each band has independent sensor response and weave.
function surfaces() {
  const w=256,h=w*4,n=4*w*h;
  const rgb=new Uint8Array(n), orm=new Uint8Array(n);
  let seed=5119;
  const next=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);
  const noise=Array.from({length:65536},next);
  function sample(x,y,f){
    x*=f/w;y*=f/w;
    const i=x|0,j=y|0,xi=x-i,yi=y-j;
    const c=(p,q)=>noise[(p%f)+(q%f)*256];
    return (c(i,j)*(1-xi)+c(i+1,j)*xi)*(1-yi)+(c(i,j+1)*(1-xi)+c(i+1,j+1)*xi)*yi;
  }
  const palette=[[.50,.52,.50],[.62,.63,.58],[.84,.85,.81],[.72,.72,.67],[.96,.94,.90]];
  for(let y=0;y<h;y++) for(let x=0;x<w;x++){
    const k=y>>8,t=y%w,i=(y*w+x)*4;
    const f=next()-.5,d=sample(x,t,16)-.5;
    let a=1+f*.22+d*.19;
    let c=[1,1,1];
    if(k===0) {
      const v=sample(x,t,8)*.45+sample(x,t,20)*.30+sample(x,t,50)*.17+sample(x,t,80)*.08;
      c=palette[(v<.34)?0:(v<.42)?1:(v<.56)?2:(v<.62)?3:4];
      a+=((x+y)%4<2?.03:-.03);
    } else if(k===1) a+=sin(t*PI*.5)*.055;
    else if(k===2) a=.97+f*.14+d*.20+(next()>.995?.3:0);
    else {
      // Distant ridgeline and cloudy sky reflected in the mirrored visor.
      const ridge=109+22*sin(x*rad*5/256)+7*cos(x*rad*18/256)+16*d;
      const glint=Math.exp(-((t-176-13*sin(x*rad*5/256))**2/180));
      a=(t>ridge?.54+.35*sample(x,t,6)+.48*glint:.14+.23*sample(x,t,8))+f*.05;
      if(t<34)a*=.47;
    }
    for(let j=0;j<3;j++)rgb[i+j]=clamp(224*c[j]*a,0,255);
    orm[i]=255;
    orm[i+1]=clamp([232,210,132,46][k]+40*d+28*f,0,255);
    orm[i+2]=[0,12,155,204][k];
    rgb[i+3]=orm[i+3]=255;
  }
  const make=bytes=>{
    const tex=new THREE.DataTexture(bytes,w,h);
    tex.generateMipmaps=true;tex.minFilter=THREE.LinearMipmapLinearFilter;
    tex.magFilter=THREE.LinearFilter;tex.needsUpdate=true;return tex;
  };
  const map=make(rgb),spec=make(orm);
  const material=new THREE.MeshStandardMaterial({map,vertexColors:true,metalness:1,roughness:1,roughnessMap:spec,metalnessMap:spec});
  material.userData.outline={value:0};
  material.onBeforeCompile=shader=>{
    shader.uniforms.outline=material.userData.outline;
    shader.fragmentShader='uniform float outline;\n'+shader.fragmentShader;
    shader.fragmentShader=shader.fragmentShader.replace('#include <emissivemap_fragment>', `
      #include <emissivemap_fragment>
      // Soft environmental bounce keeps helmet and firearm readable in backlight.
      float visor=step(.75,vMapUv.y);
      float steel=step(.5,vMapUv.y);
      float rim=pow(1.0-max(dot(normal,normalize(vViewPosition)),0.0),3.0);
      totalEmissiveRadiance+=diffuseColor.rgb * (.063+.09*steel+.36*visor);
      totalEmissiveRadiance+=vec3(.55,.69,.84)*rim*(.024+.022*steel);
      float signal=smoothstep(.16,.42,diffuseColor.r-diffuseColor.g);
      totalEmissiveRadiance+=vec3(.41,.044,.005)*signal;
      // Infected irises and bioluminescent growth tips carry HDR vertex colours.
      totalEmissiveRadiance+=vColor.rgb*smoothstep(1.25,2.0,vColor.r);
      totalEmissiveRadiance+=outline*(vec3(.92,.132,.017)*(.08+.85*rim+.73*signal)+vec3(.19,.064,.025)*visor);
    `);
  };
  return material;
}
const joints=['hip','chest','head','gun','thighL','shinL','bootL','thighR','shinR','bootR','armL','foreL','armR','foreR','handL','handR','aerial'];
const unarmed=joints.filter(id=>id!=='gun'&&id!=='aerial');

// Profiles defined in joint-local space. The rifle and soldier use one skinned draw.
function tailor(variant=0,distant=false,infected=false){
  const bones=infected?unarmed:joints;
  const p=[],n=[],col=[],uv=[],bone=[],weights=[],idx=[];
  const cloth=[variant===1?0x878c88:variant===2?0xa0967f:0x959784,0], rig=[variant===1?0x484c48:variant===2?0x645f50:0x56574a,1], leather=[0x373b35,1], seam=[0x858570,1],
    sand=[0x777861,1], black=[0x292e2e,2], gunmetal=[0x4c5355,2], edge=[0x555a57,2],
    warm=[0xe94b1b,1], tape=[0xff6925,1], boot=[0x46483f,1], mask=[0x454849,1];
  let joint=0;
  function part(id){joint=bones.indexOf(id)}
  const quat=new THREE.Quaternion(),nor=V();
  function loft(mat,x,y,z,layers,s=12,round=1,fold=0,rot=null) {
    const fabric=mat===cloth&&fold>0&&!distant;
    if(fabric){
      const rows=[];
      for(let i=0;i<layers.length;i++){
        const a=layers[i-1],b=layers[i];
        if(i&&b[0]-a[0]>.022)rows.push([(a[0]+b[0])*.5,(a[1]+b[1])*.5,(a[2]+b[2])*.5,
          ((a[3]??0)+(b[3]??0))*.5,((a[4]??1)+(b[4]??1))*.5]);
        rows.push(b);
      }
      layers=rows;s+=6;
    }
    if(!distant&&s>=9&&round>.45)s=Math.ceil(s*1.52/4)*4
    if(distant&&s>9)s=mat[1]===3?16:9;
    const base=p.length/3, c=new THREE.Color(mat[0]);
    const y0=layers[0][0],y1=layers[layers.length-1][0];
    if(rot)quat.setFromEuler(new THREE.Euler(...rot));
    const pow=v=>Math.sign(v)*Math.pow(abs(v),round);
    const ring=s+1;
    const pos=(i,j)=>{
      const [h,w,d,off=0]=layers[i],th=rad*j/s;
      const clothFold=.35*sin(4*th+1.07*i)+.35*sin(3*th+1.4*i)
        +.31*cos(.63*i+th*2)*sin(2.73*i+3*sin(th*2))+.12*cos(th*7+.41*i);
      const ripple=fold*(fabric?clothFold:.55*sin(5*th+1.5*i)+.45*sin(3*th+2.6*i));
      return V(pow(sin(th))*w*(1+ripple),h+fold*.035*sin(3*th+.6*i),off+pow(cos(th))*d*(1+ripple));
    };
    const last=layers.length-1;
    for(let i=0;i<=last;i++){
      const shade=layers[i][4]??1;
      for(let j=0;j<=s;j++){
        const pt=pos(i,j);
        const across=pos(i,j+1).sub(pos(i,j-1));
        const vert=pos(min(i+1,last),j).sub(pos(max(0,i-1),j));
        nor.crossVectors(across,vert).normalize();
        if(round<.5) {
          const a=(j%s)*rad/s;
          nor.set(Math.sign(sin(a))*abs(sin(a))**1.5,nor.y,Math.sign(cos(a))*abs(cos(a))**1.5).normalize();
        }
        if(rot){pt.applyQuaternion(quat);nor.applyQuaternion(quat)}
        p.push(x+pt.x,y+pt.y,z+pt.z);n.push(nor.x,nor.y,nor.z);
        const m=shade*(.88+.12*nor.y)*(fold?.96+.04*cos(5*j+i):1)*(fabric?1+cos(i*2.21+sin(4*j))*.105:1);
        const light=mat[2]??1;
        col.push(c.r*m*light,c.g*m*light,c.b*m*light);
        const u=j/s,v=(layers[i][0]-y0)/(y1-y0);
        uv.push(.01+u*.98,(mat[1]+.01+v*.98)/4);
        bone.push(joint,0,0,0);weights.push(1,0,0,0);
        if(i&&j){const b=base+i*ring+j;idx.push(b-ring-1,b-ring,b,b-ring-1,b,b-1)}
      }
    }
    for(let j=1;j<s-1;j++){
      const b=base+last*ring;
      idx.push(base,base+j+1,base+j,b,b+j,b+j+1);
    }
  }
  function panel(mat,x,y,z,w,h,d,angle=0,r=.005){
    if(distant&&max(w,h,d)<.074&&mat!==warm&&mat!==tape)return;
    const a=w/2,b=h/2,c=d/2,bv=min(r,b*.4,a*.38,c*.38);
    const rot=Array.isArray(angle)?angle:angle?[angle,0,0]:null;
    if(distant){
      loft(mat,x,y,z,[[-b,a,c,0,.84],[b,a,c,0,1.1]],8,.21,0,rot);
      return;
    }
    loft(mat,x,y,z,[[-b,a-bv,c-bv,0,.6],[-b+bv,a,c],[b-bv,a,c],[b,a-bv,c-bv,0,1.15]],8,.21,0,rot);
  }
  function tube(mat,x,y,z,r,length,angle=PI/2){
    if(distant&&r<.013&&length<.16)return;
    const rot=Array.isArray(angle)?angle:[angle,0,0];
    loft(mat,x,y,z,[[-length/2,r,r,0,.72],[length/2,r,r]],9,1,0,rot);
  }

  if(infected){
    infectedModel(variant,distant,part,loft,panel);
  }else{
  part('hip');
  loft(cloth,0,0,0,[[-.147,.12,.106,0,.57],[-.082,.19,.143,-.024],[-.016,.201,.132,-.015],[.064,.172,.11,0,.53]],16,.76,.08);
  loft(leather,0,0,0,[[-.031,.196,.144,-.02],[.04,.188,.144,-.02]],16,.7);
  panel(gunmetal,0,.003,.137,.091,.052,.021);
  panel(edge,0,.003,.15,.064,.035,.006);
  for(const l of [-1,1]){
    for(let j=0;j<2;j++)panel(rig,l*(.086+.062*j),.008,.123-.033*j,.052,.087,.057,[0,l*.42,0]);
    panel(boot,l*.197,-.023,-.072,.076,.103,.113);
  }
  part('chest');
  loft(cloth,0,0,0,[[.002,.164,.103,0,.47],[.052,.173,.125],[.09,.187,.119],[.243,.192,.136],[.372,.216,.145],[.43,.216,.136],[.471,.187,.112],[.503,.091,.085]],16,.83,.07);
  loft(mask,0,0,0,[[.424,.104,.098],[.496,.093,.091,.016],[.54,.081,.079,.038],[.612,.076,.07,.053]],12,.86,.1);
  loft(rig,0,0,0,[[.066,.169,.138,0,.47],[.098,.187,.159],[.263,.197,.163],[.37,.192,.159],[.443,.143,.141]],16,.48);
  panel(leather,0,.261,.157,.308,.314,.038);
  panel(rig,0,.272,.179,.293,.287,.019);
  panel(boot,0,.367,.193,.163,.051,.016);
  panel(warm,0,.367,.203,.112,.016,.007);
  for(const l of [-1,1]){
    panel(rig,l*.128,.454,.084,.07,.075,.168,[.48,0,l*.1]);
    panel(boot,l*.131,.413,.15,.062,.065,.035,.2);
    panel(gunmetal,l*.131,.396,.173,.056,.026,.018);
    for(let j=0;j<3;j++)panel(leather,l*.188,.15+j*.047,-.012,.028,.029,.21);
    panel(rig,l*.201,.15,-.053,.058,.17,.114);
    panel(leather,l*.2,.202,-.056,.078,.049,.121);
    panel(seam,l*.2,.187,-.056,.078,.009,.121);
  }
  for(let j=-1;j<=1;j++){
    const x=j*.099;
    panel(black,x,.216,.206,.079,.21,.043,-.052);
    panel(gunmetal,x,.309,.201,.084,.022,.052);
    panel(sand,x,.178,.223,.092,.167,.075,-.035);
    for(let k=0;k<3;k++) panel(rig,x,.138+k*.047,.264,.087,.031,.011);
    panel(boot,x,.268,.225,.018,.115,.079,.06);
  }
  panel(leather,0,.253,-.188,.327,.375,.154);
  panel(rig,0,.25,-.24,.31,.336,.137);
  panel(sand,0,.21,-.309,.251,.193,.036);
  for(let i=0;i<4;i++)panel(rig,0,.14+.043*i,-.332,.25,.026,.016);
  for(const l of [-1,1])panel(boot,l*.092,.24,-.333,.026,.301,.018);
  panel(warm,0,.348,-.312,.126,.021,.008);
  for(const l of [-1,1]){
    panel(seam,l*.116,.208,-.33,.009,.18,.009);
    panel(gunmetal,l*.091,.272,-.35,.038,.041,.016);
    panel(leather,l*.09,.272,-.359,.024,.023,.004);
    for(const y of [.15,.19,.23,.27]){
      panel(seam,l*.072,y,-.337,.029,.005,.003);
      panel(seam,l*.031,y,-.337,.028,.005,.003);
    }
  }
  panel(black,-.169,.354,-.199,.069,.168,.082);

  tube(gunmetal,-.177,.45,-.199,.011,.05,0);
  part('aerial');
  tube(black,0,.1245,0,.0055,.249,0);

  part('head');
  loft(mask,0,0,0,[[-.136,.061,.067,.031,.47],[-.119,.073,.088,.026],[-.078,.087,.108,.026],[-.026,.099,.118,.026],[.032,.103,.116,.004],[.083,.091,.084]],16,.82,.04);
  loft(leather,0,0,0,[[-.132,.074,.087,.026],[-.116,.079,.093,.028],[-.098,.085,.1,.026],[-.084,.087,.103,.024]],16,.78,.062);
  panel(black,0,-.049,.142,.083,.076,.036,.25);
  // Angled respirator cartridges with ribs and an offset comms microphone.
  for(const l of [-1,1]){
    tube(black,l*.062,-.067,.113,.032,.047,[PI/2,l*.78,0]);
    tube(gunmetal,l*.079,-.064,.132,.029,.01,[PI/2,l*.78,0]);
    tube(black,l*.083,-.064,.136,.022,.01,[PI/2,l*.78,0]);
    for(let i=-1;i<=1;i++)panel(edge,l*.087,-.064+i*.01,.14,.034,.003,.004,[0,l*.78,0]);
    panel(seam,l*.134,.054,.03,.013,.006,.112);
  }
  tube(black,-.121,-.046,.071,.005,.155,[PI/2-.43,.16,0]);
  tube(black,-.094,-.088,.147,.005,.065,[PI/2,1.16,0]);
  panel(boot,-.055,-.09,.166,.034,.021,.018);
  for(let i=0;i<4;i++)panel(gunmetal,0,-.074+i*.012,.167-i*.003,.053,.005,.009,.21);
  loft(black,0,0,0,[[-.031,.096,.122,.02],[-.015,.109,.132,.02],[.038,.11,.134,.017],[.056,.1,.119,.017]],24,.8);
  loft([0xd76a26,3],0,.002,.054,[[-.026,.089,.098,0,.57],[-.021,.099,.103],[.012,.107,.105],[.035,.104,.105],[.04,.097,.101,0,.63]],28,.73);
  panel(black,0,-.022,.156,.026,.011,.018);
  for(const l of [-1,1]){
    const rot=[-.05,l*.37,-l*.087];
    panel(boot,l*.098,.012,.095,.023,.038,.054,rot);
    panel(black,l*.066,-.029,.127,.056,.014,.015,rot);
    panel(gunmetal,l*.097,.013,.098,.025,.019,.034,rot);
    panel(black,l*.018,-.024,.148,.023,.011,.025,[0,0,-l*.48]);
    panel(boot,l*.092,-.059,.039,.018,.113,.025,[.28,0,-l*.28]);
    panel(black,l*.114,-.011,-.006,.052,.116,.096,.08);
    panel(rig,l*.133,-.009,-.004,.033,.088,.075,.08);
    panel(gunmetal,l*.151,.025,-.003,.012,.091,.018,-.22);
  }
  loft(rig,0,0,0,[[.025,.124,.141,-.004,.5],[.046,.14,.154,-.003],[.091,.131,.147,-.006],[.129,.111,.125,-.012],[.157,.071,.084,-.019],[.168,.031,.039,-.018]],20,.88,.024);
  loft(boot,0,0,0,[[.025,.13,.157,-.002],[.041,.142,.16,-.002],[.051,.143,.156,-.003]],20,.79);
  for(const l of [-1,1]){
    panel(gunmetal,l*.129,.068,.023,.029,.045,.162,-.03);
    panel(warm,l*.143,.068,.015,.009,.019,.083);
    panel(leather,l*.077,.142,-.041,.068,.036,.09,[0,0,-l*.49]);
  }
  panel(leather,0,.103,.133,.073,.084,.039,-.36);
  panel(gunmetal,0,.1,.16,.048,.062,.027,-.24);
  tube(black,0,.134,.163,.014,.077,[0,0,PI/2]);
  panel(black,0,.081,-.153,.117,.055,.044);
  panel(tape,0,.08,-.178,.08,.013,.008);
  if(variant===1){
    // Folded night optics and a counterweight on the breach team helmets.
    panel(black,0,.163,.154,.052,.102,.051,-.28);
    tube(gunmetal,0,.189,.124,.017,.153,[0,0,PI/2]);
    for(const l of [-1,1]){
      tube(black,l*.051,.198,.13,.032,.104,-.33);
      tube(gunmetal,l*.051,.238,.115,.035,.023,-.33);
      tube(black,l*.051,.251,.11,.029,.007,-.33);
      panel(boot,l*.051,.125,-.112,.081,.069,.053,.35);
    }
  }else if(variant===2){
    panel(boot,0,.154,-.038,.102,.061,.136,-.156);
    panel(gunmetal,0,.191,-.031,.075,.032,.075);
    panel(tape,0,.188,.011,.035,.012,.008);
    tube(gunmetal,.138,.087,.083,.021,.095);
    tube(black,.138,.087,.134,.024,.023);
  }

  for (const l of [-1,1]) {
    const s=l===1?'L':'R';
    part('thigh'+s);
    loft(cloth,0,0,0,[[-.469,.065,.066,0,.48],[-.419,.081,.084],[-.371,.096,.091,-.008],[-.347,.084,.097],[-.314,.097,.097],[-.248,.094,.1],[-.173,.105,.109],[-.107,.107,.114],[-.042,.103,.103,0,.76],[.023,.079,.074,0,.54]],14,.85,.09);
    panel(rig,l*.097,-.199,.014,.055,.173,.138);
    panel(sand,l*.105,-.149,.014,.057,.055,.153);
    if(l===-1){
      panel(black,-.131,-.154,.007,.042,.192,.074);
      panel(gunmetal,-.132,-.079,-.029,.042,.055,.147,.25);
      panel(leather,-.134,-.204,.013,.061,.118,.088);
    }
    loft(boot,0,0,0,[[-.332,.098,.099],[-.302,.102,.104]],12,.68);
    part('shin'+s);
    loft(cloth,0,0,0,[[-.377,.061,.063,0,.55],[-.34,.079,.079],[-.317,.065,.072],[-.292,.076,.081,-.009],[-.248,.069,.076,-.013],[-.211,.087,.086,-.017],[-.128,.081,.088,-.013],[-.089,.082,.078],[-.044,.08,.084],[.034,.077,.081],[.057,.059,.056]],14,.8,.11);
    loft(leather,0,0,0,[[-.129,.085,.091,-.011],[-.094,.086,.096,-.012]],12,.76);
    panel(boot,0,-.025,.077,.143,.182,.054,.074);
    panel(rig,0,-.022,.102,.114,.129,.042,.085);
    for(let j=0;j<3;j++)panel(leather,0,-.055+.031*j,.124,.071,.009,.006);
    loft(boot,0,0,0,[[-.445,.072,.097,.014],[-.388,.073,.088],[-.36,.069,.081],[-.343,.074,.078]],12,.66);
    part('boot'+s);
    loft(boot,0,0,0,[[-.091,.073,.154,.064],[-.041,.074,.155,.064],[-.013,.066,.137,.051],[.015,.062,.093,.012],[.058,.067,.071]],14,.58);
    loft(black,0,0,0,[[-.111,.074,.159,.064],[-.082,.076,.158,.064]],14,.56);
    for(let j=0;j<4;j++)panel(leather,0,-.041+j*.015,.156-j*.02,.094,.012,.015,-.18);

    part('arm'+s);
    loft(cloth,0,0,0,[[-.348,.056,.051,0,.5],[-.303,.069,.067],[-.263,.067,.072],[-.232,.074,.083],[-.191,.074,.08],[-.153,.079,.081],[-.087,.081,.088],[-.035,.091,.091],[.022,.083,.084],[.055,.063,.065],[.069,.026,.029]],14,.91,.1);
    loft(warm,0,0,0,[[-.196,.082,.088],[-.139,.087,.087]],14,.9,.03);
    loft(tape,0,0,0,[[-.161,.087,.091],[-.149,.086,.092]],14,.9,.03);
    panel(boot,l*.081,-.064,.003,.022,.102,.108);
    panel(rig,l*.095,-.062,.004,.016,.082,.094);
    panel(sand,l*.103,-.053,.004,.007,.018,.072);
    panel(leather,l*.106,-.053,.018,.003,.018,.003);
    for(let j=0;j<4;j++)panel(seam,l*.104,-.085,-.02+j*.014,.01,.009,.005);
    loft(boot,0,0,0,[[-.207,.084,.09],[-.195,.085,.09]],14,.91,.035);
    part('fore'+s);
    loft(cloth,0,0,0,[[-.265,.046,.047],[-.222,.059,.061],[-.198,.055,.061],[-.173,.066,.062],[-.129,.06,.062],[-.094,.075,.072],[-.048,.071,.071],[-.015,.068,.069],[.028,.061,.064],[.042,.037,.038]],14,.89,.12);
    panel(boot,0,-.04,-.048,.114,.134,.046,.08);
    loft(leather,0,0,0,[[-.288,.05,.054],[-.238,.058,.055],[-.224,.055,.055]],12,.85);
    loft(boot,0,0,0,[[-.335,.035,.034],[-.309,.047,.049],[-.291,.046,.053],[-.263,.039,.04]],12,.76);
    part('hand'+s);
    // Fingers follow the grip, then remain attached to the wrist after release.
    panel(boot,l*.002,-.004,.019,.053,.069,.083,.025);
    panel(leather,l*.028,.004,.016,.017,.061,.074,-.013);
    for(let i=0;i<4;i++){
      if(l>0){
        const z=-.019+i*.019;
        tube(leather,-.035,-.005,z,.011,.086,[0,0,PI/2]);
        tube(boot,-.075,.007,z,.011,.029,0);
        panel(rig,.035,.001,z,.013,.022,.014);
      }else{
        const y=.019-i*.018;
        tube(leather,.031,y,.027,.011,.065,[0,0,PI/2]);
        tube(boot,.061,y,.016,.011,.032,.86);
        panel(rig,-.03,y,.029,.012,.015,.022);
      }
    }
    if(l>0)tube(boot,.014,.044,.018,.015,.071,.92);
    else tube(boot,.027,.024,-.009,.013,.058,[0,0,1.3]);
  }

  part('gun');
  panel(black,0,0,.104,.048,.094,.17,-.08);
  panel(boot,0,-.004,.049,.056,.11,.097);
  panel(gunmetal,0,.023,.225,.052,.057,.191);
  panel(black,0,-.008,.306,.074,.106,.224);
  panel(gunmetal,0,.024,.321,.077,.068,.249);
  panel(black,0,.061,.419,.047,.026,.432);
  panel(black,0,-.091,.243,.047,.125,.059,.31);
  panel(gunmetal,0,-.115,.375,.051,.169,.079,-.21);
  panel(black,0,-.189,.391,.059,.023,.086,-.21);
  panel(black,0,.007,.551,.067,.092,.245);
  for(let i=0;i<9;i++){
    panel(gunmetal,0,.046,.46+i*.023,.074,.021,.015);
    panel(gunmetal,0,.078,.218+i*.028,.057,.011,.014);
  }
  panel(black,0,.092,.291,.067,.031,.092);
  for(const l of [-1,1]){
    panel(black,l*.038,.012,.343,.006,.026,.104);
    panel(edge,l*.041,.022,.353,.006,.007,.082);
    for(let i=0;i<6;i++)panel(gunmetal,l*.035,.007,.465+i*.029,.007,.017,.017);
    for(let i=0;i<3;i++)tube(edge,l*.04,-.018,.24+i*.057,.005,.007,[0,0,PI/2]);
    panel(black,l*.023,-.13,.361,.009,.102,.012,-.21);
    panel(black,l*.023,-.13,.395,.009,.102,.012,-.21);
  }
  tube(gunmetal,0,.136,.296,.042,.118);
  tube(black,0,.136,.353,.044,.029);
  tube([0x6a4026,3],0,.136,.369,.034,.006);
  tube(black,0,.014,.723,.018,.195);
  tube(gunmetal,0,.014,.841,.029,.149);
  tube(black,0,.014,.909,.031,.028);
  tube(black,.055,.014,.61,.025,.168);
  tube([0x9f9f8e,3],.055,.014,.696,.018,.006);
  tube(black,0,.184,.287,.014,.028,0);
  tube(gunmetal,.038,.136,.297,.015,.031,[0,0,PI/2]);
  tube(black,0,.014,.927,.019,.009);
  for(const z of [.79,.806,.82])tube(black,0,.014,z,.03,.006);
  }

  const g = new THREE.BufferGeometry();
  for(const [name,data,size] of [['position',p,3],['normal',n,3],['color',col,3],['uv',uv,2],['skinWeight',weights,4]])g.setAttribute(name,new THREE.Float32BufferAttribute(data,size));
  g.setAttribute('skinIndex',new THREE.Uint16BufferAttribute(bone,4));
  g.setIndex(idx);
  // Prepack rigid attachment vertices for exact support heights after impact.
  const supports=bones.map(()=>[]);
  for(let i=0;i<p.length/3;i++)supports[bone[i*4]].push(p[i*3],p[i*3+1],p[i*3+2]);
  g.userData.contact=supports.map((coords,i)=>({name:bones[i],points:new Float32Array(coords),
    radius:Math.sqrt(coords.reduce((v,x,j)=>j%3?v:max(v,x*x+coords[j+1]**2+coords[j+2]**2),0))}));
  return g;
}

// Bone transforms live in the yaw frame of the actor. Foot contacts are
// stored in world space, so translating or turning the root cannot drag them.
const downAxis=V(0,1,0),sideList=[1,-1],axis=V(),foldAxis=V(),tmp=V();
const relAngle=a=>atan2(sin(a),cos(a));
const smooth=t=>t*t*(3-2*t);
const transform=(v,b)=>v.applyQuaternion(b.quaternion).add(b.position);
const inverseHeading=(p,yaw)=>{
  const x=p.x*cos(yaw)-p.z*sin(yaw);
  p.z=p.x*sin(yaw)+p.z*cos(yaw);p.x=x;return p;
};
const localPoint=(e,p)=>inverseHeading(p.sub(e.root.position),e.yaw);
const rowquat=new THREE.Quaternion();
// Align the negative Y axis with a limb. Resolve twist inside the limb's
// own heading frame, keeping elbow and knee pads facing outwards.
function aimLimb(bone,direction,yaw){
  inverseHeading(direction,yaw).normalize();
  bone.quaternion.setFromUnitVectors(down,direction).premultiply(rowquat.setFromAxisAngle(downAxis,yaw));
}
function chain(a,b,end,pole,upper,lower,yaw){
  const d=max(.0001,axis.copy(end).sub(a.position).length());
  axis.normalize();
  const mid=clamp((upper*upper-lower*lower+d*d)/(2*d),0,upper);
  const bend=sqrt(max(0,upper*upper-mid*mid));
  foldAxis.copy(pole).addScaledVector(axis,-pole.dot(axis)).normalize();
  b.position.copy(a.position).addScaledVector(axis,mid).addScaledVector(foldAxis,bend);
  aimLimb(a,tmp.copy(b.position).sub(a.position),yaw);
  aimLimb(b,tmp.copy(end).sub(b.position),yaw);
}

function makeFeet(e){
  e.pelvisYaw=e.yaw;
  e.facing=e.yaw;e.gaze=e.yaw;e.body=e.yaw;
  e.turn=0;e.lean=0;e.firing=100;e.impact=V();e.torque=0;
  e.hits=[];e.brace=0;e.weight=0;e.rockX=0;e.rockZ=0;
  e.stance=0;e.heel=0;e.bob=0;e.gait=0;e.activeFoot=null;e.lastFoot=0;
  e.shoulders=0;e.elbows=0;e.load=0;e.bank=0;e.push=0;e.trail=0;
  e.buckle=0;e.limp=0;e.unload=0;e.lastPose={};e.sampleDt=0;
  for(const name of Object.keys(e.b))e.lastPose[name]=new THREE.Matrix4();
  e.dipRate=0;e.peeking=0;e.cover=0;e.aimPoint=V();e.clear=1;
  e.yieldUntil=0;e.watchUntil=0;e.checkCover=0;
  e.feet=sideList.map(side=>{
    const point=V(side*.161,.111,side*.117).applyAxisAngle(downAxis,e.yaw).add(e.root.position);
    return {side,s:side>0?'L':'R',point,from:V(),to:V(),desired:V(),heading:e.yaw+side*.145,pitch:0,t:0};
  });
}
function planStep(e,f,out,ahead){
  const v=hypot(e.vx,e.vz);
  const yaw=e.pelvisYaw+clamp(e.lowerRate*ahead,-.36,.36);
  const forward=v>.03?(e.vx*sin(yaw)+e.vz*cos(yaw))/v:0;
  const strafe=(1-abs(forward))*e.move;
  const width=.161-.054*e.move+.053*strafe+.021*e.dip;
  const offset=.117-.098*e.move+.112*strafe+.043*e.dip;
  const brace=max(0,f.side*e.brace)*(1-.76*e.move);
  const sore=max(0,f.side*e.limp),catching=max(0,-f.side*e.limp);
  const x=f.side*(width+.091*brace+.068*catching);
  const z=f.side*offset-.105*e.dip+.118*brace*e.impact.z-.121*sore;
  const pos=e.root.position;
  out.set(pos.x+x*cos(yaw)+z*sin(yaw)+e.vx*ahead,.111,
          pos.z-x*sin(yaw)+z*cos(yaw)+e.vz*ahead);
  const yawFoot=yaw+f.side*(.145-.082*e.move+.194*sore);
  if(ahead>0){
    // When strafing, bring the trailing foot up to the planted foot and
    // then step out. Never set a landing target across the stance ankle.
    const other=e.feet[f.side===1?1:0].point;
    const dx=out.x-other.x,dz=out.z-other.z;
    let lateral=clamp((dx*cos(yaw)-dz*sin(yaw))*f.side,.17,.875);
    let along=clamp(dx*sin(yaw)+dz*cos(yaw),-.638,.638);
    const scale=min(1,.884/hypot(lateral,along));
    lateral=max(.17,lateral*scale)*f.side;along*=scale;
    out.x=other.x+lateral*cos(yaw)+along*sin(yaw);
    out.z=other.z-lateral*sin(yaw)+along*cos(yaw);
  }
  // Clip the boot footprint against solid edges, accounting for the toe.
  e.grid.limitFoot(pos,out,yawFoot);
  return yawFoot;
}
function feet(e,dt,speed){
  let stepping=e.activeFoot;
  const localVx=e.vx*cos(e.yaw)-e.vz*sin(e.yaw);
  const localVz=e.vx*sin(e.yaw)+e.vz*cos(e.yaw);
  const moving=clamp(speed/1.8);
  // Lead with the pelvis when advancing diagonally. Preserve the facing
  // direction during a backwards step rather than turning through 180°.
  const bias=clamp(atan2(localVx,abs(localVz)+.02),-.59,.59)*moving*(localVz<-.37?-1:1);
  const angle=relAngle(e.yaw+bias-e.pelvisYaw);
  e.lowerRate=clamp(angle*8.9,-4.65,4.65);
  e.pelvisYaw+=e.lowerRate*dt;
  e.pelvisYaw=e.yaw+clamp(relAngle(e.pelvisYaw-e.yaw),-.69,.69);
  const turn=abs(e.lowerRate);
  const hardTurn=clamp((turn-.75)/3.35);
  const flank=clamp(abs(localVx)/max(.1,speed));
  if(!stepping){
    let best=.095,chosen=null;
    for(const f of e.feet){
      const heading=planStep(e,f,f.desired,0);
      const err=hypot(f.point.x-f.desired.x,f.point.z-f.desired.z);
      const pivot=abs(relAngle(heading-f.heading));
      const run=speed>.48&&f.side!==e.lastFoot;
      const score=err+.23*pivot+(run?.195:0)+(f.side*localVx>0?.018:0);
      if(score>best){chosen=f;best=score}
    }
    if(chosen){
      e.activeFoot=stepping=chosen;
      const f=chosen;
      f.t=0;f.duration=clamp(.312-speed*.037-.092*flank-.091*hardTurn,.142,.275);
      f.from.copy(f.point);f.fromYaw=f.heading;
      f.endYaw=planStep(e,f,f.to,f.duration*1.43);
      f.lift=.035+.029*moving+.07*e.move*e.move;
    }
  }
  let heel=0;
  if(stepping){
    const f=stepping;
    const sore=max(0,f.side*e.limp),catching=max(0,-f.side*e.limp);
    f.t=clamp(f.t+dt*(1-.18*sore+.26*catching)/f.duration);
    const u=f.t,k=smooth(u);
    const final=planStep(e,f,f.desired,f.duration*(1.43-u));
    const adjust=clamp(dt*28)*(1-smooth(clamp((u-.43)/.5)));
    f.to.lerp(f.desired,adjust);
    f.endYaw+=relAngle(final-f.endYaw)*adjust;
    f.heading=f.fromYaw+relAngle(f.endYaw-f.fromYaw)*k;
    f.point.lerpVectors(f.from,f.to,k);
    const other=e.feet[f.side===1?1:0].point;
    const gx=f.point.x-other.x,gz=f.point.z-other.z;
    const span=hypot(gx,gz);
    if(span<.196){
      const yaw=e.pelvisYaw;
      const lateral=f.side*(gx*cos(yaw)-gz*sin(yaw));
      const along=gx*sin(yaw)+gz*cos(yaw);
      const push=(sqrt(max(0,.196*.196-along*along))-lateral)*f.side;
      f.point.x+=cos(yaw)*push;f.point.z-=sin(yaw)*push;
      e.grid.limitFoot(e.root.position,f.point,f.heading);
    }
    const swing=sin(PI*u);
    const travel=clamp(f.from.distanceTo(f.to)/.52);
    f.pitch=sin(rad*u)*travel*(.097+.134*e.move);
    const sole=.111*cos(f.pitch)+max(.223*sin(f.pitch),-.095*sin(f.pitch));
    f.point.y=sole+f.lift*swing*swing*(1-.37*sore+.12*catching);
    // Stance foot carries the weight. Double support has the lowest hips.
    e.stance=approach(e.stance,-f.side*swing,15,dt);
    heel=swing*swing;
    e.gait=f.side*(1-2*k);
    if(u>=1){
      f.point.y=.111;f.pitch=0;e.activeFoot=null;e.lastFoot=f.side;
    }
  }else{
    e.stance=approach(e.stance,0,10,dt);
    e.gait=approach(e.gait,0,10,dt);
  }
  e.heel=approach(e.heel,heel,34,dt);
  // The hips exchange weight first. The shoulder girdle counters the
  // stride, with a little more lag at the elbows of the loaded arms.
  // Transfer weight onto the planted leg through the instep. At foot
  // strike the pelvis is already turning but the rifle is still trailing.
  e.load=approach(e.load,e.stance,27,dt);
  e.push=approach(e.push,e.gait*moving,32,dt);
  e.shoulders=approach(e.shoulders,e.push,23,dt);
  e.elbows=approach(e.elbows,e.shoulders,17,dt);
  e.bank=approach(e.bank,e.load,18,dt);
  e.trail=approach(e.trail,localVx,6.4,dt);
  e.lean=approach(e.lean,clamp(localVx*.046,-.132,.132),9,dt);
}
// Radio whip bows with the backpack. When the soldier falls the flexible
// tip folds along the ground instead of pushing up the entire torso.
const whip=V(),whipForward=V();
function aerial(e){
  const {aerial:a,chest}=e.b;
  transform(a.position.set(-.174,.421,-.192),chest);
  const sway=.083*e.move*sin(e.phase+.53)+.053*pulse(e.firing,.071);
  const tip=whip.set(-.08+sway,.984,-.16+e.lean).normalize().applyQuaternion(chest.quaternion);
  if(a.position.y+tip.y*.249<.008){
    const dy=clamp((.008-a.position.y)/.249,-1,1);
    const lateral=sqrt(max(0,1-dy*dy))/max(.001,hypot(tip.x,tip.z));
    tip.set(tip.x*lateral,dy,tip.z*lateral);
  }
  a.quaternion.setFromUnitVectors(downAxis,tip);
  if(e.rig&&e.rig.nearby.length){
    const start=whipForward.copy(a.position).applyAxisAngle(downAxis,e.yaw).add(e.root.position);
    tip.applyAxisAngle(downAxis,e.yaw);
    a.scale.y=clamp((e.rig.world.ray(start,tip,.256)-.006)/.249,.015,1);
  }
}
const pole=V(),hand=V(),knee=V(),chestPoint=V(),targetPoint=V();
function positionLegs(e,dt,swivel){
  const {hip}=e.b;
  const m=e.move,c=e.dip;
  const base=.958-.337*c-.083*m+.052*m*(e.heel-.44)
    +.004*sin(e.clock*2.71)+.007*(1-e.aim)*sin(e.phase)-.093*e.weight*(1-.46*c);
  hip.position.set(.057*e.load+e.lean*.22+.053*e.rockX-.091*e.unload,base,-.112*c-.028*m+.058*e.rockZ);
  hip.rotation.set(.049*c+.062*e.weight,swivel+.149*e.push-.126*e.limp,-.084*e.load-.094*e.buckle-.122*e.limp,'YXZ');
  let ceiling=base+.04;
  for(const f of e.feet){
    const boot=e.b['boot'+f.s],thigh=e.b['thigh'+f.s];
    localPoint(e,boot.position.copy(f.point));
    boot.rotation.set(f.pitch,relAngle(f.heading-e.yaw),0,'YXZ');
    transform(thigh.position.set(f.side*.103,-.036,.002),hip);
    const dx=thigh.position.x-boot.position.x,dz=thigh.position.z-boot.position.z;
    const limit=boot.position.y+sqrt(max(.155,.86*.86-dx*dx-dz*dz));
    ceiling=min(ceiling,base+limit-thigh.position.y);
  }
  // Lower the pelvis just enough to avoid hyperextending a planted leg.
  e.bob=approach(e.bob,max(0,base-ceiling),11,dt);
  const adjust=max(base-ceiling,e.bob,0);
  hip.position.y-=adjust;
  for(const f of e.feet){
    const boot=e.b['boot'+f.s],thigh=e.b['thigh'+f.s],shin=e.b['shin'+f.s];
    thigh.position.y-=adjust;
    const rot=swivel+.36*relAngle(f.heading-e.pelvisYaw);
    const kneeLoad=max(0,f.side*e.buckle);
    knee.set(f.side*(.156+.193*c-.46*kneeLoad)+.08*e.load-.185*e.limp,.044,1).applyAxisAngle(downAxis,rot);
    chain(thigh,shin,boot.position,knee,.433,.431,rot);
  }
}
const pulse=(t,peak)=>t<peak*10?(t/peak)*Math.exp(1-t/peak):0;
function pose(e,dt){
  const {hip,chest,head,gun}=e.b;
  if(dt>0){
    for(const name in e.b)e.lastPose[name].copy(e.b[name].matrixWorld);
    e.sampleDt=dt;
  }
  const {move:m,dip:c,yaw,aim}=e;
  const speed=hypot(e.vx,e.vz);
  // Each hit travels through the shoulder, neck and legs on a separate
  // clock. A second round does not reset a half-completed reaction.
  let lateral=0,forward=0,twist=0,whip=0,nod=0,flinch=0,shoulder=0,reach=0;
  let supportArm=0,triggerArm=0,elbowL=0,elbowR=0,barrelKick=0,wobble=0;
  e.weight=e.rockX=e.rockZ=e.brace=e.buckle=e.limp=e.unload=0;
  // The threatened shoulder comes up first. Tuck the chin and then
  // roll away, keeping both palms on the weapon throughout recovery.
  if(e.evade){
    const {age:t,side,strength}=e.evade;
    const tuck=strength*pulse(t,.076)**2;
    const roll=strength*pulse(max(0,t-.021),.092)**2;
    shoulder=side*.88*strength*pulse(t,.049)**2;
    nod=.64*tuck;whip=-side*.55*tuck;
    lateral=-side*.37*roll;forward=.24*roll;
    twist=-side*.29*roll;flinch=.53*roll;
  }
  for(let i=e.hits.length-1;i>=0;i--){
    const h=e.hits[i],t=e.clock-h.time;
    if(t>.84){e.hits.splice(i,1);continue}
    // A sharp local impact, a slower spinal recoil and a subsequent
    // effort to straighten up. Each round keeps its own travelling wave.
    const kick=pulse(t,h.arm?.032:.041)**2;
    const recover=pulse(max(0,t-.097),.097)**2;
    const strike=pulse(max(0,t-(h.leg?.026:.006)),h.high?.053:.078)**2-.31*recover;
    const neck=pulse(max(0,t-.03),.064)**2-.32*pulse(max(0,t-.141),.104)**2;
    const load=pulse(max(0,t-(h.leg?0:.029)),h.leg?.091:.125)**2;
    // Carry the shock through the struck joint first. The support hand
    // slides back along the fore-end, while a trigger-side hit knocks the
    // stock out of the shoulder. Recover each hand on its own clock.
    if(h.arm){
      const release=pulse(max(0,t-h.delay),h.fore?.048:.062)**2;
      const tighten=pulse(max(0,t-.089),.071)**2;
      const loss=h.grip*(release-.24*tighten);
      const lift=h.grip*(kick-.64*pulse(max(0,t-.03),.068)**2);
      if(h.foot>0){supportArm+=loss;elbowL+=lift}
      else{triggerArm+=loss;elbowR+=lift}
      barrelKick+=h.foot*loss;
    }else if(h.leg){
      // A weight-bearing leg crumples. A raised leg shortens its reach
      // and the opposite foot takes the next, faster, recovery step.
      const buckle=pulse(t,h.lower?.052:.071)**2*h.force;
      const limp=pulse(max(0,t-.037),.129)**2*h.force;
      e.limp+=h.foot*(.59*buckle+.71*limp);
      e.unload+=h.foot*(limp-.34*buckle)*(.61+.66*h.planted);
      wobble+=h.foot*buckle*(.53+.41*h.planted);
    }
    lateral+=h.side*strike*(h.arm?.83:1);forward+=h.z*strike;twist+=h.twist*(strike*.64+kick*.36);
    shoulder+=h.side*kick*(h.arm?1.36:h.high?.99:.14);
    reach+=h.foot*(h.arm?.84:.37)*pulse(max(0,t-.025),.08)**2;
    whip+=h.side*neck;nod+=h.z*neck;
    flinch+=strike*h.force;
    e.weight+=load*h.force*(h.high?.75:1.17);
    e.buckle+=h.foot*load*h.force*(h.leg?1:.31);
    e.rockX+=load*h.side;e.rockZ+=load*h.z;
    e.brace+=pulse(t,.157)*h.foot*h.force*1.52;
  }
  e.buckle=Math.tanh(e.buckle);e.weight=1.31*Math.tanh(e.weight/1.31);
  e.limp=Math.tanh(e.limp);e.unload=Math.tanh(e.unload);
  supportArm=Math.tanh(supportArm);triggerArm=Math.tanh(triggerArm);
  elbowL=Math.tanh(elbowL);elbowR=Math.tanh(elbowR);
  barrelKick=Math.tanh(barrelKick);wobble=Math.tanh(wobble);
  e.brace=clamp(e.brace,-1,1);
  lateral=Math.tanh(lateral);forward=Math.tanh(forward);twist=Math.tanh(twist);
  shoulder=Math.tanh(shoulder);whip=Math.tanh(whip);nod=Math.tanh(nod);
  e.rockX=clamp(e.rockX,-1,1);e.rockZ=clamp(e.rockZ,-1,1);
  if(e.infected){
    const gait=e.variant===0?.47:e.variant===2?.23:.065;
    e.limp=clamp(e.limp+gait*m*e.side,-1,1);
  }
  feet(e,dt,speed);
  const swivel=relAngle(e.pelvisYaw-yaw);
  positionLegs(e,dt,swivel);
  if(e.infected){
    infectedPose(e,lateral,forward,twist,whip,nod,shoulder);
    e.root.rotation.y=yaw;
    e.root.updateMatrixWorld();
    return;
  }
  // The eyes lead the barrel, the shoulders follow, then the feet settle.
  const lead=relAngle(e.gaze-yaw),lag=relAngle(e.body-yaw);
  const breathe=sin(e.clock*2.68)*.007;
  const lift=e.gait*m, roll=e.stance;
  const recoil=pulse(e.firing,.023)-.085*pulse(e.firing,.093);
  const back=pulse(e.firing,.044);
  const evade=clamp(e.dipRate*.23,-.55,1);
  // Carry low when moving to contact. Covering shooters keep a higher stance.
  const carry=(e.variant===0?1:e.variant===1?-.68:.35)*(.42+.58*(1-e.aim*m))
  const loose=smooth(clamp((max(e.ready,e.wait,.67-e.sight)-.042)/.38))*smooth(clamp(e.firing/.14))
  const march=clamp(m*(1-.4*c))*(1-.9*e.cover)
  const tuck=loose*march*(.55+.45*carry)
  const transfer=.147*e.bank-.047*e.push+carry*(.072+.065*march)+.054*lift*march;
  const brake=clamp((e.vx*cos(yaw)-e.vz*sin(yaw)-e.trail)*.093,-.126,.126);
  const shoulderYaw=carry*.125+.14*tuck+lag-.199-.094*aim+.13*swivel-.242*e.shoulders
    +.473*twist-.64*e.lean*evade;
  chest.position.copy(hip.position);
  chest.rotation.set(.095+.096*carry*march+.15*c+.126*m+.033*aim+breathe+.361*forward-.033*back+.158*e.weight+.077*evade+.048*(.5-e.heel)*m,
    shoulderYaw,transfer-.153*e.peeking-e.lean-brake-.43*lateral-.137*e.rockX+.142*e.unload,'YXZ');
  const low=max(1-aim,e.cover);
  gun.position.copy(transform(chestPoint.set(-.104,.477,.095),chest));
  gun.position.z-=.066*tuck+.047*recoil+.084*e.cover;
  gun.position.y-=.066*tuck+(.043+.011*cos(e.clock*2))*low;
  gun.position.x+=.023*e.elbows+.034*reach-.058*triggerArm;
  gun.position.y-=.054*abs(reach)+.061*triggerArm;
  gun.position.z+=.051*triggerArm-.025*supportArm;
  const target=localPoint(e,targetPoint.copy(e.aimPoint));
  const diff=target.sub(gun.position);
  const bearing=clamp(atan2(diff.x,diff.z),-.45,.45);
  const drop=clamp(atan2(-diff.y,hypot(diff.x,diff.z)),-.56,.56);
  const aimYaw=aim*bearing+(1-aim)*lead*.65;
  const aimPitch=aim*drop+(1-aim)*e.pitch;
  const sway=(.009+.018*low)*lift+breathe*.31;
  // Let the barrel swing around the hand still carrying the load. Recover
  // the sightline before a pending burst can resume, without changing AI
  // cooldowns or hit probabilities.
  const windup=max(e.ready,e.wait,.67-e.sight);
  const ready=e.hits.length&&!e.evade?1-smooth(clamp(min(windup,e.firing)/.107)):0;
  const freeAim=1-ready*(1-smooth(clamp((e.stun-.25)/.29)));
  const sag=.237*flinch+.293*supportArm-.325*triggerArm+.127*abs(wobble);
  const sweep=.447*lateral+.12*e.rockX+.267*barrelKick+.204*wobble;
  gun.rotation.set(aimPitch+.37*tuck+.303*low-.061*recoil+sway+freeAim*clamp(sag,-.46,.66)-1.15*e.cover,
    aimYaw-.269*low-.19*e.cover+.01*lift+freeAim*clamp(sweep,-.639,.639),
    .077*carry+.23*tuck-.114*low-.047*recoil+.033*roll-.213*lateral-.097*e.peeking-.398*barrelKick-.16*wobble,'YXZ');
  head.position.copy(transform(chestPoint.set(-.013-.014*aim,.646-.018*aim,.079+.033*aim),chest));
  head.position.y+=.006*breathe-.01*back-.029*e.weight;
  head.position.x+=.033*whip+.017*e.bank;
  head.rotation.set(.056+.78*aimPitch+.026*low-.04*back+.325*nod+.211*e.weight,
    lead+.111*low*sin(e.clock*1.4)+.26*twist,
    .047+.104*aim-.094*e.peeking-.312*whip,'YXZ');
  for(const f of e.feet){
    const l=f.side,a=e.b['arm'+f.s],u=e.b['fore'+f.s];
    transform(a.position.set(l*.207,.393+.018*aim,.028+(l>0?.026:0)),chest);
    const struck=max(0,l*shoulder),joint=l>0?elbowL:elbowR;
    a.position.z-=.029*carry*l+.085*struck+.037*l*e.shoulders;
    a.position.y+=.012*carry*l+.057*struck+.025*l*e.bank-.025*max(0,l*reach)+.033*joint;
    transform(l===1?hand.set(.039,-.042,.546-.088*supportArm):hand.set(-.026,-.083,.232),gun);
    // A forward reach of the support shoulder keeps the palm on the
    // handguard, even when the sling swings across the plate carrier.
    const d=tmp.copy(hand).sub(a.position).length();
    if(d>.612)a.position.addScaledVector(tmp,(d-.612)/d);
    pole.set(l*(l===1?.33:.66)+.18*l*low+.46*e.elbows+.55*reach+.91*l*joint,-1+.36*joint,
      (l===1?-.08:-.24)+l*.22*e.elbows-.19*evade-.39*joint).applyAxisAngle(downAxis,shoulderYaw);
    chain(a,u,hand,pole,.299,.321,shoulderYaw);
    const palm=e.b['hand'+f.s];
    palm.position.copy(hand);palm.quaternion.copy(gun.quaternion);
  }
  aerial(e);
  e.root.rotation.y=yaw;
  e.shadow.scale.set(1.86,1.57,1);
  e.root.updateMatrixWorld();
}

// Particle constraints are created from the exact animated pose at impact.
// The pack, nose, palms, boot toes and rifle have their own collision points.
// The body is free to rotate in any direction; no fixed death clip is played.
function fallRig(e,dir,head,world){
  e.root.updateMatrixWorld(true);
  const p={},nodes=[],links=[],b=e.b,wrist={};
  const forward=V(sin(e.yaw),0,cos(e.yaw)),right=V(forward.z,0,-forward.x);
  const shot=dir.clone();shot.y=clamp(shot.y,-.43,.36);
  const drift=V(e.vx,0,e.vz).multiplyScalar(.55);
  const hit=e.hits.at(-1),struck=hit.foot;
  const torque=clamp(-dir.z*cos(e.yaw)-dir.x*sin(e.yaw),0,1);
  const q=new THREE.Quaternion().setFromAxisAngle(downAxis,-e.yaw);
  const create=(id,joint,x,y,z,r,impact,mass=1)=>{
    const pos=V(x,y,z).applyMatrix4(b[joint].matrixWorld);
    // Inherit point velocity, including local animation and angular motion.
    // Trim impossible spikes (e.g. a root pushed out of moving cover).
    const v=drift.clone();
    if(e.sampleDt){
      const was=tmp.set(x,y,z).applyMatrix4(e.lastPose[joint]);
      v.copy(pos).sub(was).multiplyScalar(1/e.sampleDt).clampLength(0,3.2);
      v.lerp(drift,joint==='gun'?.78:.35);
    }
    v.addScaledVector(shot,impact);
    const supported=joint!=='gun'&&!joint.startsWith('boot')&&!joint.startsWith('shin');
    const node={p:pos,old:pos.clone(),v,r,w:1/mass,floor:false,supported};
    nodes.push(node);p[id]=node;
    return node;
  };
  const link=(a,b,stiff=1,minDist=null,maxDist=null)=>{
    a=p[a];b=p[b];const d=a.p.distanceTo(b.p);
    links.push({a,b,stiff,min:minDist??d,max:maxDist??d});
  };
  const rigid=(ids,k=1)=>{
    for(let i=0;i<ids.length;i++)for(let j=0;j<i;j++)link(ids[i],ids[j],k);
  };
  const hips=create('hip','hip',0,0,0,.185,.73,2.15);
  const front=smooth(clamp((torque-.47)/.44));
  // Estimate where the upper body will be relative to the supporting
  // ankle in the next fraction of a stride. When several shots land,
  // keep falling with the existing motion instead of alternating left
  // and right as the forward hands cross the ray.
  const stagger=front>.35&&e.hits.length>1;
  const span=b.head.position.x-b.hip.position.x;
  const support=e.activeFoot?-e.activeFoot.side:e.load;
  const crossSpeed=drift.dot(right);
  const imbalance=span*2.6+.26*crossSpeed-.19*support+.91*shot.dot(right)
    +.24*hit.side+(hit.leg?.24:.085)*struck;
  const free=right.clone().multiplyScalar(stagger?Math.sign(imbalance)||struck:struck);
  const gap=world.ray(hips.p,free,1.36);
  if(world.ray(hips.p,free.clone().negate(),1.36)>gap+.1)free.negate();
  const side=free.dot(right)>0?1:-1;
  const room=world.ray(p.hip.p,dir,1.25);
  const pinned=torque*clamp((.92-room)/.48);
  const lean=front*(head?1.18:e.hits.at(-1).high?1:.74);
  // A planted foot carries the first load. If a step was already underway,
  // carry that leg through the impulse instead of picking up the other one.
  const step=front>.35&&pinned<.64?(e.activeFoot?.side??side):0;
  const brace=step?{feet:[],legs:[],step,scale:(head?.86:hit.leg?.91:1)*(.98+.19*e.role),
    front,forward,side,height:hips.p.y,low:hit.leg,load:clamp(.5+.5*step*e.load)}:null;
  const balance=brace&&stagger?{
    side,scale:brace.scale,axis:forward.clone().multiplyScalar(-side),speed:clamp(1.94+.53*abs(imbalance)+.24*e.move,1.94,2.85),
    extension:step===side?.8:1,torso:[],near:side>0?'L':'R',far:side>0?'R':'L'
  }:null;
  hips.v.y-=.49;
  create('neck','chest',0,.462,0,.12,1.86+torque*1.14,1.27);
  const gear=e.infected?(e.variant===2?.46:.25):1;
  create('pack','chest',0,.242,-.253*gear,.105,1.37,1.6);
  create('chest','chest',0,.231,.186*gear,.102,1.62,1.21);
  create('head','head',0,0,0,e.infected?.118:.166,head?3.36:2.37+torque*.93,1.14);
  create('face','head',0,.035,.117,.064,head?2.46:1.91,.42);
  for(const f of e.feet){
    const {side:l,s}=f;
    const arm='arm'+s,fore='fore'+s,thigh='thigh'+s,shin='shin'+s,boot='boot'+s;
    // Corner contacts keep the vest, radio pack and belt clear of concrete.
    create('sidePack'+s,'chest',l*.106,.295,-.265*gear,.102,1.66,.63);
    create('lowerPack'+s,'chest',l*.106,.132,-.281*gear,.079,1.68,.45);
    create('plate'+s,'chest',l*.098,.167,.196*gear,.093,1.32,.51);
    create('belt'+s,'hip',l*.179,-.029,-.059,.082,.673,.54);
    create(arm,arm,0,0,0,.097,1.91+torque*.97+l*e.torque*.42);
    create(fore,fore,0,0,0,.091,l>0?2.25:1.52).v.addScaledVector(right,l*(l>0?1.29:.91));
    wrist[s]=b[fore].quaternion.clone().invert().multiply(b['hand'+s].quaternion);
    create('hand'+s,'hand'+s,0,0,0,.084,l>0?2.12:1.08).v.addScaledVector(right,l*(.77+e.role*.44));
    create(thigh,thigh,0,0,0,.124,.63,1.37).v.y-=.59;
    create(shin,shin,0,0,0,.128,.32).v.addScaledVector(forward,.55).addScaledVector(right,.22*l);
    create(boot,boot,0,0,0,.111,.22,.94).v.multiplyScalar(.27);
    create('toe'+s,boot,0,-.054,.162,.057,.17,.52);
    create('heel'+s,boot,0,-.052,-.04,.059,.12,.54);
    link(boot,'heel'+s);link('heel'+s,'toe'+s);link(shin,'heel'+s,.71);
    link(arm,fore);link(fore,'hand'+s);link(arm,'hand'+s,.9,.263,.615);
    link(thigh,shin);link(shin,boot);link(boot,'toe'+s);
    const folded=min(.412+.166*torque-(balance&&l===side?.119:0),p[thigh].p.distanceTo(p[boot].p));
    link(thigh,boot,.95,folded,.857);
    if(brace){
      const swing=l===step;
      const kneeLimit=links.at(-1);
      brace.legs.push({kneeLimit,swing,folded,length:min(.853,p[thigh].p.distanceTo(p[boot].p))});
      const start=p[boot].p;
      const goal=start.clone();
      if(swing){
        // Catch the backwards travel with a short diagonal step. Shorten
        // the stride near obstacles using the same bounds as live feet.
        goal.addScaledVector(forward,-.31+.16*pinned).addScaledVector(right,l*(.18+.04*e.role));
        goal.lerp(hips.p.clone().addScaledVector(right,l*.307).addScaledVector(forward,-.245),.42);
        e.grid.limitFoot(hips.p,goal,f.heading);
      }
      goal.y=.111;
      const delta=goal.sub(start);
      for(const id of [boot,'heel'+s,'toe'+s]){
        const n=p[id];
        const carry=swing?n.v.clone().clampLength(0,1.85):V();
        brace.feet.push({n,origin:n.p.clone(),delta,swing,target:V(),carry});
        n.v.copy(carry);
      }
    }
    // If the torso falls backwards, the heels slide out in front before
    // the weight settles. A small asymmetric stride avoids mirrored knees.
    const slips=l===(front>.5?-side:struck)&&e.feet.find(f=>f.side!==l).point.y<.145;
    const slide=brace?0:torque*(slips?1.87:1.07);
    for(const id of [boot,'heel'+s,'toe'+s]){
      p[id].slide=slide;
      p[id].v.addScaledVector(forward,slide);
      p[id].ankle=true;
      if(!brace){
        if(slips)p[id].v.addScaledVector(right,(.41+1.3*front)*l).y+=.69;
        else p[id].v.addScaledVector(forward,-1.37*front);
      }
    }
    p[shin].v.addScaledVector(forward,(brace?.31:slips?1.27:.32)*torque);
    if(slips&&!brace)p[shin].v.addScaledVector(right,l*.52).y+=.39;
    link('head',shin,.84,.432,1.59);
    link('chest',shin,.88,.287,1.46);
    link('hip','toe'+s,.88,.483,1.19);link(shin,'toe'+s,.78);
    link('hip',shin,.61,.366,.542);
    link('hip',boot,.63,min(.44,hips.p.distanceTo(p[boot].p)),.891);
    link('neck',fore,.81,.169,.564);
    link('hip','hand'+s,.81,.224,.946);
    link('chest','hand'+s,.79,.217,.773);
    link('head','hand'+s,.92,.268,1.12);
    link('pack',fore,.97,.218,.811);
    link('chest',fore,.83,.214,.711);
  }
  rigid(['hip','neck','pack','chest','armL','armR'],.82);
  rigid(['hip','thighL','thighR']);
  // Relative yaw at the waist. The carrier is rigid but its lower edge
  // can rotate over the belt before the pelvis follows the shoulders.
  const slack=(a,b,k,d)=>{
    const len=p[a].p.distanceTo(p[b].p);
    link(a,b,k,len-d*front,len+d*front);
  };
  for(const l of ['L','R']){
    slack('thigh'+l,'neck',.58,balance?.044:.025);
    slack('thigh'+l,'arm'+l,.33,balance?.046:.026);
    slack('thigh'+l,'pack',.127,.035);
    for(const support of ['plate'+l,'sidePack'+l,'lowerPack'+l]){
      for(const anchor of ['hip','neck','chest','pack','arm'+l])link(anchor,support,.86);
    }
    for(const anchor of ['hip','pack','thigh'+l,'chest'])slack(anchor,'belt'+l,.76,anchor==='pack'||anchor==='chest'?.048:0);
    link('head','arm'+l,.154);
  }
  link('neck','head',.87);
  link('head','face',1);link('neck','face',.39);
  link('chest','head',.53,.333,.548);
  link('pack','head',.53,.326,.648);
  link('shinL','shinR',.86,.191,.691);
  link('neck','handL',.74,.232,.95);link('neck','handR',.74,.232,.95);
  link('pack','handL',.78,.269,1.26);link('pack','handR',.78,.269,1.26);
  link('bootL','bootR',.68,.207,1.22);
  // Preserve angular momentum of a backwards impact. Without this
  // rotation the lower edge of a loaded pack can balance like a chair.
  const spin=torque*clamp((room-.48)/.77)*(brace?.37:1.43);
  // A wall behind the carrier arrests the upper back. Let the hips slide
  // out below it so the helmet doesn't rebound ahead of the chest.
  if(pinned>0){
    for(const n of [hips,p.thighL,p.thighR,p.shinL,p.shinR])n.v.addScaledVector(forward,1.4*pinned);
    for(const n of [p.head,p.neck,p.face])n.v.addScaledVector(forward,-1.82*pinned);
  }
  if(spin>0)for(const node of nodes){
    const radius=tmp.copy(node.p).sub(p.hip.p);
    node.v.addScaledVector(forward,-radius.y*spin);
    if(!node.ankle)node.v.y+=radius.dot(forward)*spin;
  }
  if(e.infected){
    // A collapsing runner carries the forearms through the lunge.
    for(const s of ['L','R']){
      p['fore'+s].v.addScaledVector(drift,.53).y-=.88;
      p['hand'+s].v.addScaledVector(drift,.78).y-=1.49;
    }
  }else{
  // The stock comes out of the pocket as the support hand peels away.
  // Pitch about the trigger rather than translating the rifle upright.
  create('gun','gun',0,0,0,.066,1.54,.97);
  create('tip','gun',0,.014,.921,.043,1.54,1.08);
  create('mag','gun',0,-.145,.387,.081,1.54,.51);
  create('optic','gun',0,.136,.269,.077,1.54,.43);
  const eject=world.ray(p.gun.p,free.clone().negate(),1.12)>.74?-side:side;
  const barrel=p.tip.p.clone().sub(p.gun.p).normalize();
  const angular=right.clone().multiplyScalar(3.73-front*.92).addScaledVector(barrel,-1.62+front*(1.62+eject*(6.54+.72*e.role)));
  const toss=-.94+front*(.94+eject*1.62);
  angular.y+=-1.23+front*(1.23+eject*2.2);
  for(const n of [p.gun,p.tip,p.mag,p.optic]){
    n.v.addScaledVector(right,toss).add(tmp.copy(n.p).sub(p.handR.p).cross(angular).negate());
    n.v.addScaledVector(shot,-1.29*front).y-=.97;
  }
  p.handR.v.addScaledVector(shot,.46).addScaledVector(right,toss*(1-.75*front)).y-=.97;
  p.handL.v.y-=2.26;p.foreL.v.y-=2.7;
  p.foreR.v.y-=.76;
  p.neck.v.addScaledVector(right,.32*struck);
  p['arm'+(struck===1?'L':'R')].v.y-=.79;
  rigid(['gun','tip','mag','optic']);
  link('chest','mag',.66,.248,100);link('hip','mag',.71,.282,100);
  link('hip','gun',.88,.26,100);link('hip','tip',.86,.35,100);
  }
  const nearby=world.boxes.filter(a=>a.y0<2.1&&a.y1>.016&&
    hips.p.x>a.minX-3.4&&hips.p.x<a.maxX+3.4&&hips.p.z>a.minZ-3.4&&hips.p.z<a.maxZ+3.4);
  const recoilSide=balance?side:e.role<.5?-1:1;
  p.head.v.addScaledVector(right,recoilSide*torque*.93);
  p.neck.v.addScaledVector(right,recoilSide*torque*.68);
  // Roll and twist around the belt. The bracing leg trails the upper
  // body and the trigger elbow opens to the outside of the silhouette.
  if(front>0){
    const omega=forward.clone().multiplyScalar(-side*lean*((brace?1.28:3.93)+.86*pinned));
    omega.y=side*lean*((brace?3.28:3.52)-1.1*pinned);
    for(const id of ['head','face','neck','pack','chest','armL','armR',
      'plateL','plateR','sidePackL','sidePackR','lowerPackL','lowerPackR']){
      const n=p[id];
      if(balance)balance.torso.push(n);
      n.v.add(tmp.copy(n.p).sub(hips.p).cross(omega).negate());
    }
    p.foreR.v.addScaledVector(right,-2.43*front);
    p.foreL.v.addScaledVector(right,1.81*front);
    p.handL.v.addScaledVector(right,1.41*front);
    p.thighL.v.addScaledVector(forward,side*.74*front);
    p.thighR.v.addScaledVector(forward,-side*.74*front);
  }
  const top=[p.head,p.neck,p.armL,p.armR,p.face,p.chest,p.pack,p.sidePackL,p.sidePackR];
  const startHip=b.hip.quaternion.clone();
  return {p,nodes,links,nearby,q,wrist,world,free,top,right,struck,head,brace,startHip,balance,friction:0,age:0};
}

// The supporting leg yields, the other catches for a beat, then both
// knees fold. Limit shortening only; extension and collisions remain free.
function catchStep(rig,dt){
  const b=rig.brace,t=rig.age/b.scale;
  const u=clamp((t-.012)/.223);
  const lift=.104*sin(PI*u)**2;
  for(const foot of b.feet){
    foot.target.copy(foot.origin);
    if(foot.swing)foot.target.addScaledVector(foot.delta,smooth(u)).addScaledVector(foot.carry,t*(1-u)**2).y+=lift;
    foot.weight=.86*smooth(clamp(((foot.swing?.406:.292)-t)/.082));
  }
  for(const leg of b.legs){
    const {kneeLimit,swing,length,folded}=leg;
    const give=swing?.115*smooth(clamp(t/.165))+.145*smooth(clamp((t-.305)/.142)):
      .076*smooth(clamp(t/.192))+.195*smooth(clamp((t-.212)/.157));
    kneeLimit.min=max(folded,length-give);
  }
  // A brief eccentric contraction brakes vertical velocity. Transfer load
  // to the second leg as it lands, then let the knees and shoulder give.
  const weight=smooth(clamp((t-.025)/.098))*(1-smooth(clamp((t-.24)/.17)));
  const belt=rig.p.hip;
  const compression=.083*smooth(clamp(t/.177))+.117*smooth(clamp((t-.24)/.19));
  const support=weight*clamp(9.81+102*(b.height-compression-belt.p.y)-8*belt.v.y,0,23)*(b.low?.64:1);
  for(const n of rig.nodes)if(n.supported)n.v.y+=support*dt;
  const heel=sin(PI*clamp((t-.146)/.14))**2*dt*(1.1-b.load*.4);
  const loaded=(rig.balance?b.step:b.side)>0?'L':'R';
  rig.p['shin'+loaded].v.addScaledVector(b.forward,7.8*heel);
  belt.v.addScaledVector(rig.free,(rig.balance?-4.3:5.8)*heel);
  // The head and shoulders lead the belt after the failed recovery.
  if(t>.125&&t<.475){
    const drift=sin((t-.125)*PI/.35)*dt*b.front;
    if(!rig.balance){
      for(const n of rig.top)n.v.addScaledVector(rig.free,10.3*drift);
      rig.p.hip.v.addScaledVector(rig.free,-5.1*drift);
    }
    // Follow the lost shoulder with the upper arm. The opposite hand
    // trails for a moment before reaching out to break the fall.
    const near=b.side>0?'L':'R',far=near==='L'?'R':'L';
    rig.p['arm'+near].v.y-=6.8*drift;
    rig.p['arm'+far].v.y+=4.2*drift;
    rig.p['fore'+near].v.addScaledVector(rig.free,7.9*drift);
    rig.p['hand'+near].v.addScaledVector(rig.free,12.5*drift).y-=5.3*drift;
    if(t>.223){
      rig.p.head.v.addScaledVector(b.forward,9.6*drift);
      rig.p['hand'+far].v.addScaledVector(b.forward,10.4*drift);
    }
  }
  if(t>.475)rig.brace=null;
}

function repel(node,box){
  const a=node.p,r=node.r;
  if(a.x<box.minX-r||a.x>box.maxX+r||a.y<box.y0-r||a.y>box.y1+r||a.z<box.minZ-r||a.z>box.maxZ+r)return;
  const x=a.x-clamp(a.x,box.minX,box.maxX),y=a.y-clamp(a.y,box.y0,box.y1),z=a.z-clamp(a.z,box.minZ,box.maxZ);
  const d2=x*x+y*y+z*z;
  if(d2>=r*r)return;
  if(d2>.0000001){
    const push=r/sqrt(d2)-1;
    a.x+=x*push;a.y+=y*push;a.z+=z*push;
    if(y>0)node.floor=true;
  }else{
    const side=min(a.x-box.minX,box.maxX-a.x,a.z-box.minZ,box.maxZ-a.z,box.y1-a.y);
    if(side===a.x-box.minX)a.x=box.minX-r;
    else if(side===box.maxX-a.x)a.x=box.maxX+r;
    else if(side===a.z-box.minZ)a.z=box.minZ-r;
    else if(side===box.maxZ-a.z)a.z=box.maxZ+r;
    else{a.y=box.y1+r;node.floor=true}
  }
}
// Regulate only the roll component of angular velocity as the loaded knee
// buckles. A twist about the spine or a backwards deflection remains free.
const rollRadius=V(),rollVelocity=V();
function tipOver(rig,dt){
  const {balance:b,free,p,age}=rig;
  const {hip,neck}=p;
  const offset=rollRadius.copy(neck.p).sub(hip.p);
  const velocity=rollVelocity.copy(neck.v).sub(hip.v);
  const x=offset.dot(free),y=offset.y;
  const angle=atan2(x,y);
  const rate=(y*velocity.dot(free)-x*velocity.y)/max(.068,x*x+y*y);
  const t=age/b.scale;
  const release=1-smooth(clamp((age-.36)/.24));
  // The near shoulder goes first. Use angular acceleration, so a stance
  // that is already tipping needs much less help than a counter-step.
  const desired=clamp(b.speed*t+.07,.04,1.18);
  const moment=clamp((desired-angle)*124+(b.speed-rate)*18,-86,105)*dt*release;
  for(const n of b.torso){
    rollRadius.copy(n.p).sub(hip.p);
    n.v.addScaledVector(rollVelocity.crossVectors(b.axis,rollRadius),moment);
  }
  const buckle=sin(PI*clamp((age-.08)/.31))**2*dt*b.extension;
  p['shin'+b.near].v.addScaledVector(free,17*buckle).y-=13*buckle;
  p['thigh'+b.near].v.y-=24*buckle;
  p['shin'+b.far].v.addScaledVector(free,-9*buckle);
  // The outside elbow trails as the lower palm reaches for the surface.
  // Weight in the glove arrests the backswing before it clears the helmet.
  const reach=sin(PI*clamp((age-.104)/.38))**2*dt;
  const palm=p['hand'+b.near],elbow=p['fore'+b.near];
  palm.v.addScaledVector(free,7*reach).y-=reach*(15+6*b.extension);
  elbow.v.y-=reach*8;
  const trailing=p['hand'+b.far],raised=clamp((trailing.p.y-neck.p.y+.12)/.28);
  trailing.v.y-=reach*(4+22*raised);
  p['fore'+b.far].v.y-=reach*(4+11*raised);
  const sink=clamp((.44-y)/.28)*release;
  for(const n of [hip,p.thighL,p.thighR])n.v.y-=dt*sink*14;
}
function integrateFall(rig,dt){
  const {nodes,links,nearby}=rig;
  rig.age+=dt;
  const {hip,head}=rig.p;
  if(rig.brace)catchStep(rig,dt);
  if(rig.balance&&rig.age<.60)tipOver(rig,dt);
  if(rig.balance&&rig.age>.44&&rig.age<1.56){
    const slump=clamp((hip.p.y-.32)/.2)*smooth(clamp((rig.age-.44)/.24));
    for(const n of [hip,rig.p.thighL,rig.p.thighR])n.v.y-=dt*slump*11;
    // Roll off the lower corner of the pack in the existing direction
    // of lean if the torso has stopped high above the grounded hip.
    const tip=clamp((head.p.y-.34)/.21)*clamp((.49-hip.p.y)/.19);
    if(tip>0){
      const dir=tmp.copy(head.p).sub(hip.p);dir.y=0;dir.normalize();
      for(const n of rig.top)n.v.addScaledVector(dir,dt*tip*19).y-=dt*tip*8;
    }
  }
  // The trigger elbow opens a beat later. The glove drops away from the
  // grip as the flexed elbow straightens, before the pelvis bottoms out.
  if(rig.age>.052&&rig.age<.181){
    const fall=dt*sin((rig.age-.052)*Math.PI/.129);
    rig.p.foreR.v.addScaledVector(rig.right,-11*fall).y-=13*fall;
    rig.p.handR.v.addScaledVector(rig.right,-7*fall).y-=21*fall;
  }
  // When the pelvis has bottomed out the unsupported torso tips around
  // the lower rim of the carrier. Stop imparting torque on ground contact.
  const sag=clamp((.595-hip.p.y)/.31)*clamp((head.p.y-.329)/.208)*clamp((1.19-rig.age)/.26);
  if(sag>0){
    for(const n of rig.top){
      n.v.addScaledVector(rig.free,13.4*sag*dt);
      n.v.y-=5.1*sag*dt;
    }
    hip.v.addScaledVector(rig.free,-4.6*sag*dt);
  }
  for(const n of nodes){
    n.old.copy(n.p);n.floor=false;
    n.v.y-=9.81*dt;
    n.p.addScaledVector(n.v,dt);
  }
  for(let iter=0;iter<7;iter++){
    for(const edge of links){
      const {a,b}=edge;
      const d=tmp.copy(b.p).sub(a.p).length();
      if(d<.00001||(d>=edge.min&&d<=edge.max))continue;
      const k=(d-clamp(d,edge.min,edge.max))*edge.stiff/(d*(a.w+b.w));
      a.p.addScaledVector(tmp,k*a.w);b.p.addScaledVector(tmp,-k*b.w);
    }
    if(rig.brace)for(const foot of rig.brace.feet)foot.n.p.lerp(foot.target,foot.weight);
    for(const n of nodes){
      for(const block of nearby)repel(n,block);
      if(n.p.y<n.r){n.p.y=n.r;n.floor=true}
    }
  }
  let speed=0;
  for(const n of nodes){
    const strike=n.v.y;
    const drag=n.floor?(n.slide&&rig.age<.42?2.55:26):rig.age>1.26?7.6:1.68;
    n.v.copy(n.p).sub(n.old).multiplyScalar(Math.exp(-drag*dt)/dt);
    // Contact depenetration must never launch a boot off the floor.
    if(n.floor)n.v.y=strike<-.86?min(.53,-.096*strike):0;
    n.v.clampLength(0,7);
    speed+=n.v.lengthSq();
  }
  rig.friction=speed/nodes.length;
}

const armX=V(),armZ=V(),armY=V(),basis=new THREE.Matrix4(),jointQ=new THREE.Quaternion();
// Small rigid protrusions such as goggle frames and the rolled heel of a
// boot lie outside the solver's spheres. Project their final contact against
// the actual static planes. This is only run while the fallen rig is moving.
const correction=V();
function settleGear(e){
  for(const {name,points,radius} of e.skin.geometry.userData.contact){
    if(name==='aerial')continue;
    const joint=e.b[name],m=joint.matrixWorld.elements;
    let lift=0,x=0,z=0;
    if(m[13]<radius){
      for(let i=0;i<points.length;i+=3){
        const y=points[i]*m[1]+points[i+1]*m[5]+points[i+2]*m[9]+m[13];
        lift=max(lift,.001-y);
      }
    }
    for(const block of e.rig.nearby){
      const {minX,maxX,minZ,maxZ,y0,y1}=block;
      if(m[12]<minX-radius||m[12]>maxX+radius||m[13]>y1+radius||m[14]<minZ-radius||m[14]>maxZ+radius)continue;
      for(let i=0;i<points.length;i+=3){
        const px=points[i]*m[0]+points[i+1]*m[4]+points[i+2]*m[8]+m[12];
        if(px<=minX||px>=maxX)continue;
        const pz=points[i]*m[2]+points[i+1]*m[6]+points[i+2]*m[10]+m[14];
        if(pz<=minZ||pz>=maxZ)continue;
        const py=points[i]*m[1]+points[i+1]*m[5]+points[i+2]*m[9]+m[13]+lift;
        if(py<=y0||py>=y1)continue;
        const dx=m[12]<=minX?minX-px:m[12]>=maxX?maxX-px:100;
        const dz=m[14]<=minZ?minZ-pz:m[14]>=maxZ?maxZ-pz:100;
        const dy=m[13]>=y1?y1-py:100;
        if(dy<abs(dx)&&dy<abs(dz))lift+=dy+.001;
        else if(abs(dx)<abs(dz)){if(abs(dx)>abs(x))x=dx}
        else if(dz!==100&&abs(dz)>abs(z))z=dz;
      }
    }
    if(lift||x||z){
      correction.set(x,lift,z).clampLength(0,.068).applyQuaternion(e.rig.q);
      joint.position.add(correction);
      joint.updateMatrixWorld();
    }
  }
  if(e.b.aerial){aerial(e);e.b.aerial.updateMatrixWorld()}
}
function followRig(e,dt){
  const rig=e.rig;
  if(rig.rest||dt<=0)return;
  const {p,q}=rig;
  const sub=max(1,Math.ceil(dt*120));
  for(let k=0;k<sub;k++)integrateFall(rig,dt/sub);
  const b=e.b,{chest,head,hip,gun}=b,root=e.root;
  const ox=p.hip.p.x,oz=p.hip.p.z;
  root.position.set(ox,0,oz);
  const move=(joint,id)=>localPoint(e,joint.position.copy(p[id].p));
  const setFrame=(joint,x,y)=>{
    y.normalize();armZ.crossVectors(x,y).normalize();
    x.crossVectors(y,armZ).normalize();
    joint.quaternion.setFromRotationMatrix(basis.makeBasis(x,y,armZ)).premultiply(q);
  };
  const span=(out,a,b)=>out.copy(p[a].p).sub(p[b].p);
  move(hip,'hip');chest.position.copy(hip.position);move(head,'head');
  // Reconstruct the spine from the carrier. Animated shoulder offsets are
  // asymmetric, so their span is not a reliable rest axis for the chest.
  span(armY,'neck','hip');
  setFrame(chest,armX.crossVectors(armY,span(armZ,'chest','pack')),armY);
  setFrame(hip,span(armX,'thighL','thighR'),span(armY,'neck','hip'));
  hip.quaternion.slerp(rig.startHip,1-smooth(clamp(e.fall/.197)));
  // Keep the belt over the loaded foot while the shoulders leave it.
  const flex=smooth(clamp((e.fall-.062)/.136))*(1-smooth(clamp((e.fall-.256)/.31)));
  hip.rotateX(.21*flex);
  hip.rotateZ(flex*(rig.balance?.side*.22||.094*rig.struck));
  const blend=clamp(e.fall/.29);
  // On a wall-supported fall, the heavy helmet settles toward the chest
  // once spinal tension releases. The face stays clear of the carrier.
  const slump=smooth(clamp((e.fall-.35)/.58))*clamp((p.head.p.y-.35)/.246);
  head.position.add(tmp.set(.033*e.side,-.048,.076).multiplyScalar(slump).applyQuaternion(chest.quaternion));
  head.position.y-=.062*slump;
  const snap=pulse(e.fall,.064)*(rig.head?1:.54);
  jointQ.copy(chest.quaternion).multiply(rowquat.setFromEuler(
      new THREE.Euler(.094*blend+.82*slump-.34*snap+.255*flex,.3*e.side*blend+.23*snap*rig.struck,
      .106*blend+.19*slump*e.side-.32*snap*rig.struck)));
  head.quaternion.slerp(jointQ,1-Math.exp(-24*dt));
  for(const f of e.feet){
    const {s,side}=f;
    const links=[['arm','fore'],['fore','hand'],['thigh','shin'],['shin','boot']];
    for(const [a,bone] of links){
      const joint=b[a+s];
      move(joint,a+s);
      aimLimb(joint,span(tmp,bone+s,a+s).applyQuaternion(q),side*blend*.44);
    }
    const palm=b['hand'+s];move(palm,'hand'+s);
    palm.quaternion.copy(b['fore'+s].quaternion).multiply(rig.wrist[s]);
    const release=smooth(clamp((e.fall-(side>0?.016:.077))/.13));
    palm.rotateX(.47*release);palm.rotateZ(-side*.31*release);
    const boot=b['boot'+s];move(boot,'boot'+s);
    const z=span(armZ,'toe'+s,'heel'+s).normalize();
    const right=span(armX,'shin'+s,'boot'+s).cross(z).normalize();
    armY.crossVectors(z,right).normalize();
    boot.quaternion.setFromRotationMatrix(basis.makeBasis(right,armY,z)).premultiply(q);

  }
  if(gun){
    move(gun,'gun');
    armZ.copy(p.tip.p).sub(p.gun.p).normalize();
    armX.copy(p.optic.p).sub(p.mag.p).cross(armZ).normalize();
    armY.crossVectors(armZ,armX).normalize();
    gun.quaternion.setFromRotationMatrix(basis.makeBasis(armX,armY,armZ)).premultiply(q);
  }
  const drop=clamp(e.fall/.77);
  e.shadow.scale.set(1.86+drop,1.57+drop,1);
  root.updateMatrixWorld();
  settleGear(e);
  rig.rest=(e.fall>1.09&&rig.friction<.00088)||e.fall>2.58;
}
function decal(fire){
  const w=96,bytes=new Uint8Array(w*w*4);
  for(let i=0;i<w*w;i++){
    const x=(i%w-48)/48,y=(Math.floor(i/w)-48)/48;
    const d=hypot(x,y),a=atan2(y,x);
    const power=d>=1?0:fire?clamp((1-d)**4+(cos(a*7+sin(a*15)*.14)+1)**4*.025*(1-d)**2):clamp(1-d)**2;
    bytes[i*4]=255;bytes[i*4+1]=fire?clamp(120+power*188,0,255):255;
    bytes[i*4+2]=fire?clamp(46+power*195,0,255):255;
    bytes[i*4+3]=255*power;
  }
  const t=new THREE.DataTexture(bytes,w,w);
  t.magFilter=THREE.LinearFilter;t.minFilter=THREE.LinearFilter;t.needsUpdate=true;
  return t;
}
function operator(shared,x,z,variant,grid,wave=0){
  const root=new THREE.Group();
  const infected=wave?infectedTypes[variant]:null;
  root.name=infected?['Infected dockhand','Infected sprinter','Infected diver'][variant]:'Security detail';
  root.position.set(x,0,z);
  const b={};
  const list=(infected?unarmed:joints).map(id=>{
    const joint=b[id]=new THREE.Bone();
    joint.name=id;
    root.add(joint);
    return joint;
  });
  const detail=infected?(shared.infected[variant]??={near:tailor(variant,false,true),far:tailor(variant,true,true)}):shared.variants[variant];
  const skin=new THREE.SkinnedMesh(detail.near,shared.mat);
  const skeleton=new THREE.Skeleton(list,list.map(()=>new THREE.Matrix4()));
  skin.bind(skeleton,new THREE.Matrix4());
  skin.boundingSphere=new THREE.Sphere(V(0,.87,0),1.84);
  skin.castShadow=true;skin.receiveShadow=true;
  root.add(skin);
  const shadow=new THREE.Mesh(shared.plane,shared.shade);
  shadow.rotation.x=-PI/2;shadow.position.y=.021;
  root.add(shadow);
  const flash=infected?null:new THREE.Sprite(shared.flash);
  if(flash){b.gun.add(flash);flash.position.set(0,.014,.973);flash.visible=false}
  const e={root,skin,b,detail,flash,shadow,grid,hp:100,phase:rand(0,rad),move:0,dip:0,yaw:atan2(-x,19-z),
    aim:0,kick:0,stun:0,fall:0,clock:rand(0,3),vx:0,vz:0,side:Math.random()>.5?1:-1,pitch:0,
    sight:0,ready:rand(1,1.65),wait:0,burst:0,rethink:0,destination:null,memory:V(),contact:false,
    role:Math.random(),variant,crouch:false,guard:0,sinceSeen:0,
    incoming:null,evade:null,nextEvade:0};
  makeFeet(e);
  if(infected){
    e.infected=infected;e.waveBoost=min(8,wave-1);e.nextArm=e.side;
    e.hp=infected.hp+e.waveBoost*(variant===2?5:2);
    e.groan=rand(.1,1.85);
    e.shadow.scale.set(1.67,1.46,1);
    root.userData={kind:'zombie',variant,wave};
  }
  pose(e,0);
  return e;
}

// Shared flood field, rebuilt only when the target changes cell.
// Padding for shoulders lets a squad pass through narrow corridors.
function navigation(world){
  const {minX,maxX,minZ,maxZ}=world.bounds, step=.64, radius=.335;
  const boxes=world.boxes.filter(b=>b.y0<1.73&&b.y1>.10);
  function open(x,z) {
    if(x<=minX+radius||x>=maxX-radius||z<=minZ+radius||z>=maxZ-radius)return false;
    for(const b of boxes)if(x>b.minX-radius&&x<b.maxX+radius&&z>b.minZ-radius&&z<b.maxZ+radius)return false;
    return true;
  }
  const cols=Math.ceil((maxX-minX)/step)+1,rows=Math.ceil((maxZ-minZ)/step)+1;
  const all=Array(cols*rows).fill(null),cells=[];
  for(let j=0;j<rows;j++)for(let i=0;i<cols;i++){
    const x=minX+i*step,z=minZ+j*step,id=j*cols+i;
    if(!open(x,z))continue;
    const node={id,x,z,edges:[],dist:Infinity};
    all[id]=node;cells.push(node);
  }
  for(const cell of cells){
    for(const d of [1,-1,cols,-cols,cols+1,cols-1,1-cols,-cols-1]){
      const to=all[cell.id+d];
      if(!to||!open((cell.x+to.x)/2,(cell.z+to.z)/2))continue;
      if(abs(d)>1&&abs(d)!==cols&&(!all[cell.id+Math.sign(d)*cols]||!all[cell.id+d-Math.sign(d)*cols]))continue;
      cell.edges.push(to);
    }
  }
  function nearest(x,z){
    const p=all[Math.round((z-minZ)/step)*cols+Math.round((x-minX)/step)];
    if(p)return p;
    let best=Infinity,ret=null;
    for(const c of cells){
      const d=(x-c.x)**2+(z-c.z)**2;
      if(d<best){best=d;ret=c}
    }
    return ret;
  }
  let last;
  function track(pos){
    const target=nearest(pos.x,pos.z);
    if(!target||last===target)return;
    for(const c of cells)c.dist=Infinity;
    target.dist=0;
    const todo=[target];
    for(let i=0;i<todo.length;i++) {
      const p=todo[i];
      for(const next of p.edges)if(next.dist===Infinity){next.dist=p.dist+1;todo.push(next)}
    }
    last=target;
  }
  function waypoint(pos,side){
    let p=nearest(pos.x,pos.z);
    if(!p)return null;
    for(let i=0;i<3;i++){
      let best=null, score=Infinity;
      for(const next of p.edges){
        if(next.dist>=p.dist)continue;
        const cost=(next.x-last.x)**2+(next.z-last.z)**2+side*next.x*4;
        if(cost<score){score=cost;best=next}
      }
      if(!best||!clear(pos,best))break;
      p=best;
    }
    return p;
  }
  function clear(a,b){
    const dx=b.x-a.x,dz=b.z-a.z,n=Math.ceil(hypot(dx,dz)/.22);
    for(let i=1;i<=n;i++)if(!open(a.x+dx*i/n,a.z+dz*i/n))return false;
    return true;
  }
  function limitFoot(root,out,yaw){
    const tx=.064*sin(yaw),tz=.064*cos(yaw);
    const x=out.x+tx,z=out.z+tz;
    const dx=x-root.x,dz=z-root.z;
    const mx=.081+.08*abs(sin(yaw)),mz=.081+.08*abs(cos(yaw));
    let fraction=1;
    for(const b of boxes){
      if(b.y0>.385||x<b.minX-mx||x>b.maxX+mx||z<b.minZ-mz||z>b.maxZ+mz)continue;
      const distX=dx>0?(b.minX-mx-root.x)/dx:(b.maxX+mx-root.x)/(dx||-.00001);
      const distZ=dz>0?(b.minZ-mz-root.z)/dz:(b.maxZ+mz-root.z)/(dz||-.00001);
      fraction=min(fraction,clamp(max(distX,distZ)));
    }
    out.x=clamp(root.x+fraction*dx,minX+mx,maxX-mx)-tx;
    out.z=clamp(root.z+fraction*dz,minZ+mz,maxZ-mz)-tz;
  }
  const mobile=boxes.filter(b=>b.body);
  function resolveMovingCover(p){
    for(const b of mobile){
      const l=b.minX-radius-.002,r=b.maxX+radius+.002;
      const n=b.minZ-radius-.002,f=b.maxZ+radius+.002;
      if(p.x<=l||p.x>=r||p.z<=n||p.z>=f)continue;
      const candidates=[[l,p.z],[r,p.z],[p.x,n],[p.x,f]];
      let d=Infinity,selected=null;
      for(const [x,z] of candidates){
        const distance=hypot(x-p.x,z-p.z);
        if(distance<d&&open(x,z)){d=distance;selected=[x,z]}
      }
      if(selected){p.x=selected[0];p.z=selected[1]}
    }
  }
  return {open,nearest,track,clear,waypoint,limitFoot,resolveMovingCover};
}

// Physics hit proxies move with the bones. The head is never inflated to
// include the shoulders, and the rifle itself does not count as body mass.
const volumes=[
  ['head',.018,.157,4],['hip',.006,.215,1],['chest',.22,.224,1],['chest',.395,.208,1]
];
for(const s of ['L','R']){
  for(const [bone,offsets,r] of [['thigh',[-.125,-.297,-.402],.123],['shin',[-.071,-.224,-.36],.105],
    ['boot',[-.044],.101],['arm',[-.061,-.21],.098],['fore',[-.033,-.154,-.287],.084]]){
    for(const offset of offsets)volumes.push([bone+s,offset,r,.85]);
  }
}
export function createEnemies(scene,world,hooks){
  const cloud=decal(false),fire=decal(true);
  const variants=[0,1,2].map(v=>({near:tailor(v),far:tailor(v,true)}));
  const shared={variants,infected:[],mat:surfaces(),plane:new THREE.PlaneGeometry(1,1),
    shade:new THREE.MeshBasicMaterial({map:cloud,color:0x030609,transparent:true,depthWrite:false,opacity:.84}),
    flash:new THREE.SpriteMaterial({map:fire,color:new THREE.Color(4.4,1.95,.62),transparent:true,blending:THREE.AdditiveBlending,depthWrite:false,toneMapped:false})};
  const actors=[],fx=[];
  const feetPlane=new THREE.InstancedMesh(shared.plane,shared.shade,48);
  feetPlane.frustumCulled=false;feetPlane.count=0;feetPlane.layers.set(1);
  const footprint=new THREE.Object3D();
  function footContacts(player){
    let amount=0;
    for(const e of actors){
      const close=e.root.position.distanceToSquared(player.position);
      if(close>26*26)continue;
      for(const f of e.feet){
        // As soon as a fatal hit takes over, the old gait contacts are
        // stale. Keep the contact shadow under the actual supporting boot.
        const dead=e.hp<=0;
        const sole=dead?e.rig.p['boot'+f.s].p:f.point;
        const clearance=max(0,sole.y-.111);
        const width=1-clamp(clearance/.235);
        if(width>.03&&amount<48){
          footprint.rotation.set(-PI/2,f.heading,0,'YXZ');
          footprint.position.set(sole.x+sin(f.heading)*.044,.01,sole.z+cos(f.heading)*.044);
          footprint.scale.set(.41*width,.69*width,1);
          footprint.updateMatrix();
          feetPlane.setMatrixAt(amount++,footprint.matrix);
        }
        if(dead)continue;
        if(f.offFloor&&clearance<.002){
          f.offFloor=false;
          if(close<90&&e.move>.28){
            world.ripple?.(f.point,.22);
            hooks.sound?.('step',f.point,.41*e.move);
          }
        }
        if(clearance>.041)f.offFloor=true;
      }
    }
    feetPlane.count=amount;
    if(amount)feetPlane.instanceMatrix.needsUpdate=true;
  }
  let grid,alive=0,active=0;
  const test=V(),ray=V();
  function los(a,b,tol=.035){
    const dist=ray.copy(b).sub(a).length();
    return dist<.01||world.ray(a,ray.multiplyScalar(1/dist),dist)>=dist-tol;
  }
  function free(x,z){
    if(!grid){grid=navigation(world);grid.track({x:0,z:19})}
    return grid.open(x,z)&&Number.isFinite(grid.nearest(x,z)?.dist);
  }
  function spawn(x,z,options){
    if(!grid){grid=navigation(world);grid.track({x:0,z:19})}
    if(!grid.open(x,z)){
      const p=grid.nearest(x,z);
      if(p){x=p.x;z=p.z}
    }
    const wave=options?.kind==='zombie'?max(1,options.wave|0):0;
    const e=operator(shared,x,z,wave?clamp(options.variant|0,0,2):actors.length%3,grid,wave);
    if(!feetPlane.parent)scene.add(feetPlane);
    actors.push(e);scene.add(e.root);alive++;
    return e.root;
  }
  function remove(e){
    scene.remove(e.root);e.skin.skeleton.dispose();
  }
  function sweep(){
    for(let i=actors.length-1;i>=0;i--)if(actors[i].hp<=0){
      remove(actors[i]);actors.splice(i,1);
    }
    feetPlane.count=0;
  }
  function reset(){
    for(const e of actors)remove(e);
    for(const f of fx){scene.remove(f.s);f.s.material.dispose()}
    actors.length=0;fx.length=0;alive=0;active=0;feetPlane.count=0;
    grid?.track({x:0,z:19});
    scene.remove(feetPlane);
  }
  function puff(point,color,size,duration,velocity,hot=false){
    if(fx.length>52)return;
    const s=new THREE.Sprite(new THREE.SpriteMaterial({color,map:hot?fire:cloud,blending:hot?THREE.AdditiveBlending:THREE.NormalBlending,transparent:true,depthWrite:false,opacity:.83}));
    s.position.copy(point);s.scale.setScalar(size*.3);
    scene.add(s);fx.push({s,t:0,size,duration,velocity,hot});
  }
  function wound(e,point,amount,head,direction,site='chest'){
    inverseHeading(e.impact.copy(direction),e.yaw).multiplyScalar(clamp(.31+amount/69,.42,1.34));
    const offset=localPoint(e,point.clone());
    e.torque=clamp((offset.z*e.impact.x-offset.x*e.impact.z)*3,-1,1);
    const high=site==='head'||site==='chest'||site.startsWith('arm')||site.startsWith('fore');
    const arm=site.startsWith('arm')||site.startsWith('fore'),leg=!high&&site!=='hip';
    const sign=(arm||leg)?(site.endsWith('L')?1:-1):abs(offset.x)>.053?Math.sign(offset.x):e.hits.length?-e.hits.at(-1).foot:e.side;
    const force=clamp(.33+amount/63,.42,1.06);
    const fore=site.startsWith('fore'),lower=site.startsWith('shin')||site.startsWith('boot');
    const planted=e.activeFoot?.side===sign?1-sin(PI*e.activeFoot.t):1;
    const grip=force*(fore?1.19:.91)*(1+.13*e.move-.14*e.dip+.21*pulse(e.firing,.052));
    e.hits.push({time:e.clock,high,arm,leg,fore,lower,planted,grip,delay:fore?.004:.015,force,foot:sign,
      side:clamp(e.impact.x*.91+sign*force*(high?.735:.39),-1,1),
      z:e.impact.z*(high?1:.51),twist:clamp(e.torque+.35*sign*force,-1,1)});
    if(e.hits.length>5)e.hits.shift();
    e.hp-=amount;e.stun=1;
    e.incoming=null;
    e.guard=rand(.65,1.3);e.rethink=0;
    const killed=e.hp<=0;
    if(killed){
      alive--;if(e.flash)e.flash.visible=false;
      e.rig=fallRig(e,direction,head,world);
      hooks.kill(point.clone(),head);
    }
    puff(point,e.infected?0x79352b:0x938576,.47,.4,V(rand(-.5,.5),.23,rand(-.5,.5)));
    for(let j=0;j<4;j++)puff(point,e.infected?0x501d19:j?0x413933:0xffb06a,.096,rand(.12,.23),V(rand(-1.2,1.2),rand(-.35,1.1),rand(-1.2,1.2)),!e.infected&&j===0);
    return killed;
  }
  function hit(origin,dir,maxDistance,damage){
    let distance=maxDistance,choice=null,mult=0,site;
    for(const e of actors){
      if(e.hp<=0)continue;
      for(const [name,y,r,factor] of volumes){
        test.set(0,y,name==='hip'?.017:0).applyMatrix4(e.b[name].matrixWorld).sub(origin);
        const projected=dir.dot(test), d2=test.lengthSq()-projected*projected;
        if(projected<=0||d2>r*r)continue;
        const entry=max(0,projected-sqrt(r*r-d2));
        if(entry<distance){distance=entry;choice=e;mult=factor;site=name}
      }
    }
    // Use only the segment up to the first obstruction or body. Defer
    // cover probes so the impact renderer can still read world.surface.
    for(const e of actors){
      if(e.infected||e===choice||e.hp<=0||e.guard>0||e.clock<e.nextEvade)continue;
      for(const bone of [e.b.head,e.b.chest]){
        test.set(0,bone===e.b.head?0:.28,0).applyMatrix4(bone.matrixWorld).sub(origin);
        const along=dir.dot(test);
        if(along<=0||along>=distance)continue;
        test.addScaledVector(dir,-along);
        const gap=test.length();
        if(gap>=(e.incoming?.gap??.92))continue;
        e.incoming={origin:origin.clone(),gap,offset:test.clone().negate()};
      }
    }
    if(!choice)return null;
    const point=origin.clone().addScaledVector(dir,distance),head=mult>1;
    const killed=wound(choice,point,damage*mult,head,dir,site);
    return {point,distance,killed,head,site};
  }
  function blast(position,radius,damage){
    for(const e of actors){
      if(e.hp<=0)continue;
      const p=e.b.hip.getWorldPosition(V()),d=position.distanceTo(p);
      // Anticipate the pressure wave. A solid divider muffles the response.
      if(!e.infected&&d<radius*2.58&&d>radius*.42){
        const toHead=los(position,e.b.head.getWorldPosition(test))
        const side=(position.x-p.x)*cos(e.yaw)-(position.z-p.z)*sin(e.yaw)
        e.startle={delay:.035+d*.006+.076*e.role,side:Math.sign(side)||e.side,
          strength:(toHead?1:.48)*clamp((radius*2.58-d)*.097,.33,1)}
      }
      if(d<radius&&los(position,p))wound(e,p,damage*(1-.82*d/radius),false,p.clone().sub(position).normalize());
    }
  }

  function evade(e){
    const {origin,gap,offset}=e.incoming;
    e.incoming=null;
    if(!los(e.b.head.getWorldPosition(test),origin,0))return;
    const pos=e.root.position;
    const across=V(origin.z-pos.z,0,pos.x-origin.x).normalize();
    const away=offset.dot(across)>0?-1:1;
    const side=clamp((offset.x*cos(e.yaw)-offset.z*sin(e.yaw))/.32,-1,1);
    // Duck in place behind a sill, or step to a reachable firing angle
    // with low cover. In the open, step away from the passing round.
    let goal=null;
    const sheltered=!los(test.copy(pos).setY(1.03),origin);
    if(!sheltered){
      for(const sign of [away,-away]){
        const p=pos.clone().addScaledVector(across,sign*.73);
        if(!grid.clear(pos,p)||!los(p.setY(1.49),origin))continue;
        if(!los(p.setY(1.03),origin)){goal=p;break}
        if(sign===away)goal=p;
      }
    }
    e.evade={age:0,side,strength:clamp((1.12-gap)*1.32,.31,1),goal,sheltered};
    e.nextEvade=e.clock+1.85+.81*e.role;
  }

  // Inspect reachable nearby positions. Prefer cover after being hit,
  // otherwise hold a firing angle from the desired standoff distance.
  function choose(e,target,dist){
    const pos=e.root.position,safe=e.guard>0;
    const dx=(target.x-pos.x)/dist,dz=(target.z-pos.z)/dist;
    let best=null, score=-100;
    const desired=7+e.role*11;
    for(let i=0;i<12;i++){
      const len=rand(1.1,4.6),angle=rand(-1,1)*.87;
      const side=(i<7?e.side:-e.side)*cos(angle)*len;
      const toward=(sin(angle)+clamp((dist-desired)/9,-1,1))*len*.75;
      const p=V(pos.x+dz*side+dx*toward,1.45,pos.z-dx*side+dz*toward);
      if(!grid.clear(pos,p))continue;
      const angleOpen=los(p,target);
      p.y=1.02;
      const shields=!los(p,target);
      const range=hypot(target.x-p.x,target.z-p.z);
      let v=(angleOpen!==safe?4:0)+(shields?1.65:0)-abs(range-desired)*.65+(i<7?1:0)+Math.random();
      // Avoid reserving another operator's firing position on a low wall.
      if(shields&&angleOpen)for(const other of actors){
        if(other===e||other.hp<=0)continue;
        const seat=other.destination??other.root.position;
        const a=p.x-seat.x,b=p.z-seat.z;
        if(abs(a*dx+b*dz)<1.6)v-=2.3*clamp((3.55-abs(a*dz-b*dx))/2);
      }
      if(v>score){score=v;best=p}
    }
    e.crouch=safe||Math.random()<.25;
    e.rethink=rand(1.4,2.45);
    e.destination=best;
    e.side*=-1;
  }

  function shoot(e,player,dist){
    const start=e.flash.getWorldPosition(V());
    const chest=e.b.chest.getWorldPosition(V()).add(V(0,.33,0));
    if(!los(chest,start)){e.burst=0;e.wait=.3;e.rethink=0;return}
    const target=player.position.clone();
    const speed=player.velocity?hypot(player.velocity.x,player.velocity.z):0;
    const chance=clamp(.62-.015*dist-.041*speed-.075*e.move,.12,.56);
    const connect=Math.random()<chance;
    if(!connect){
      const offset=rand(.48,1.82)*(Math.random()>.5?1:-1);
      target.x+=cos(e.yaw)*offset;target.z-=sin(e.yaw)*offset;
      target.y+=rand(-.68,.3);
    }else target.y-=rand(.05,.39);
    const dir=target.clone().sub(start),len=dir.length();
    dir.normalize();
    // A miss continues into the yard and strikes real cover beyond the player.
    const limit=connect?len:Math.min(105,len+57);
    const end=world.ray(start,dir,limit);
    const material=end<limit-.002?world.surface:null;
    const nearest=start.clone().addScaledVector(dir,Math.min(end,len));
    e.flash.visible=true;e.flash.scale.setScalar(rand(.44,.74));e.firing=0;
    e.wait=rand(.127,.179);
    hooks.tracer(start.clone(),start.clone().addScaledVector(dir,end),dir,material,nearest);
    hooks.sound('enemy',start);
    if(connect&&end>=len-.027)hooks.damage(rand(7,10),e.root.position.clone());
    if(--e.burst<=0){e.wait=rand(1.38,2.24);e.rethink=0}
    if(Math.random()<.38)puff(start,0xb4ae9f,.42,.45,dir.multiplyScalar(.31).add(V(0,.25,0)));
  }

  // Test from the body centre, never from an outstretched hand that could
  // already be beyond a wall. Repeat at contact to allow dodges and cover.
  const victim=V();
  function inReach(e,player,padding){
    const p=e.root.position,t=player.position;
    const x=t.x-p.x,z=t.z-p.z,d=hypot(x,z);
    if(!player.alive||d>e.infected.reach+padding||player.feet>1.32||t.y>3.01)return false;
    if(x*sin(e.yaw)+z*cos(e.yaw)<d*(padding?.89:.75))return false;
    victim.copy(t).y=clamp(t.y-.24,.83,1.78);
    return los(test.copy(p).setY(1.18),victim,0)&&los(test.setY(1.41),t,0);
  }
  function pursue(e,dt,player){
    const pos=e.root.position,target=player.position,type=e.infected;
    grid.resolveMovingCover(pos);
    const dx=target.x-pos.x,dz=target.z-pos.z,dist=max(.001,hypot(dx,dz));
    if(dist>18)e.skin.geometry=e.detail.far;
    else if(dist<15)e.skin.geometry=e.detail.near;
    e.clock+=dt;e.wait-=dt;e.groan-=dt;e.stun=max(0,e.stun-dt*5.6);
    if(!player.alive)e.swing=null;
    if(player.alive&&e.groan<=0&&dist<19&&!e.swing){
      hooks.sound?.('groan',pos.clone(),e.variant===2?1:.67);
      e.groan=rand(3.8,6.1);
    }
    // Reuse the common flood field for long routes. Aim for the player
    // directly once the last bend clears, including at a cover edge.
    const direct=dist<3.6&&(grid.clear(pos,target)||inReach(e,player,.4));
    const goal=direct?target:grid.waypoint(pos,e.side);
    const ax=goal?goal.x-pos.x:0,az=goal?goal.z-pos.z:0,len=hypot(ax,az);
    if(!e.swing&&player.alive&&len>.01){
      const delta=relAngle(atan2(ax,az)-e.yaw);
      e.yaw+=clamp(delta*12,-6.8,6.8)*dt;
    }
    if(!e.swing&&e.wait<=0&&e.stun<.52&&inReach(e,player,.15)){
      e.swing={age:0,side:e.nextArm};e.nextArm*=-1;
      hooks.sound?.('claw',pos.clone(),e.variant===2?1.18:.9);
    }
    let vx=0,vz=0;
    if(e.swing){
      // Lock the heading on the audible wind-up. Only the final third of
      // the swing moves the supporting foot and carries the hands forward.
      const u=(e.swing.age+=dt)/type.wind;
      if(u>.57&&u<1.08&&dist>.91){
        const burst=min(2.7,(dist-.87)*10)*sin(PI*(u-.57)/.51);
        vx=burst*sin(e.yaw);vz=burst*cos(e.yaw);
      }
    }else if(player.alive&&len>.04&&(!direct||dist>1.0)){
      const drag=1-(e.variant===1?.06:.19)*sin(e.phase)*e.side;
      const speed=type.speed*(.95+.10*e.role+.013*e.waveBoost)*drag*(1-.58*e.stun);
      vx=ax/len*speed;vz=az/len*speed;
    }
    for(const other of actors)if(other!==e&&other.hp>0){
      const x=pos.x-other.root.position.x,z=pos.z-other.root.position.z;
      const d=hypot(x,z),gap=e.variant===2||other.variant===2?.89:.76;
      if(d<gap&&d>.001){
        const force=(gap-d)*(e.swing?2:6)/d;
        vx+=x*force;vz+=z*force;
      }
    }
    if(dist<.8){
      const force=(.8-dist)*12/dist;
      vx-=dx*force;vz-=dz*force;
    }
    const accel=e.swing?26:11;
    e.vx=approach(e.vx,vx,accel,dt);e.vz=approach(e.vz,vz,accel,dt);
    const x=pos.x+e.vx*dt,z=pos.z+e.vz*dt;
    if(grid.open(x,pos.z))pos.x=x;else e.vx=0;
    if(grid.open(pos.x,z))pos.z=z;else e.vz=0;
    const speed=hypot(e.vx,e.vz);
    e.move=approach(e.move,clamp(speed/2.28),11,dt);
    e.phase+=dt*(3.65+speed*2.18);
    e.pitch=approach(e.pitch,clamp(atan2(1.47-target.y,dist),-.32,.31),9,dt);
    if(e.swing){
      if(e.swing.age>=type.wind&&!e.swing.spent){
        e.swing.spent=true;
        if(inReach(e,player,0))hooks.damage(type.damage,pos.clone());
      }
      if(e.swing.age>=type.wind+type.recover){e.swing=null;e.wait=type.delay}
    }
    pose(e,dt);
  }
  function think(e,dt,player){
    const pos=e.root.position,target=player.position;
    grid.resolveMovingCover(pos);
    const dx=target.x-pos.x,dz=target.z-pos.z;
    const dist=max(.01,hypot(dx,dz));
    if(dist>21)e.skin.geometry=e.detail.far;
    else if(dist<18)e.skin.geometry=e.detail.near;
    const seen=player.alive&&dist<43&&los(e.b.head.getWorldPosition(test),target);
    if(e.startle&&(e.startle.delay-=dt)<=0){
      const {strength,side}=e.startle
      e.startle=null
      const edge=V(dz/dist*side,0,-dx/dist*side)
      const offset=pos.clone().addScaledVector(edge,(.75+e.role)*strength)
      e.evade={age:0,side,strength,goal:grid.clear(pos,offset)?offset:null,sheltered:strength>.55,blast:true}
      e.nextEvade=e.clock+.86;e.burst=0;e.rethink=.41
      e.incoming=null
    }
    if(e.incoming)evade(e);
    if(e.evade&&(e.evade.age+=dt)>.51)e.evade=null;
    const dodge=e.guard<=0||e.evade?.blast?e.evade:null;
    e.clock+=dt;e.wait-=dt;e.ready-=dt;e.guard-=dt;e.rethink-=dt;
    e.stun=max(0,e.stun-dt*5.6);
    e.firing+=dt;
    e.flash.visible=e.firing<.046;
    if(seen){
      if(!e.sight){e.rethink=0;e.sight=.001}
      e.sight+=dt;e.sinceSeen=0;e.contact=true;e.memory.copy(target);
      if(e.rethink<=0)choose(e,target,dist);
    }else{
      e.sinceSeen+=dt;
      if(e.sinceSeen>.24&&!dodge){e.sight=0;e.burst=0}
      if(e.guard<=0||e.sinceSeen>1.5){
        // Search the last visible corner before following the squad route.
        // A player can break contact and flank a guard during this interval.
        const investigate=e.contact&&e.sinceSeen<1.67&&grid.clear(pos,e.memory);
        e.destination=investigate?e.memory:grid.waypoint(pos,e.side);
        e.crouch=false;
      }
    }
    // When neighbours reach the same sill, one covers the other. Give the
    // low operator a turn on the next peek. Never interrupt a burst or a
    // dodge, or crouch for a partner without actual low cover.
    if(actors.length>1&&seen&&!dodge&&!e.burst&&e.guard<=0&&e.clock>=e.checkCover&&e.clock>=e.watchUntil){
      e.checkCover=e.clock+.09+.12*e.role;
      for(const other of actors){
        if(other===e||other.hp<=0||!other.sight||other.dip>.48||other.clock<other.yieldUntil)continue;
        const a=other.root.position.x-pos.x,b=other.root.position.z-pos.z;
        if(abs(a*dx+b*dz)>1.58*dist||abs(a*dz-b*dx)>3.65*dist)continue;
        if(los(test.copy(pos).setY(1.03),target)||los(test.copy(other.root.position).setY(1.03),target))continue;
        const interval=.38+.24*e.role;
        e.yieldUntil=e.clock+interval;
        e.watchUntil=e.yieldUntil+.84;
        other.watchUntil=max(other.watchUntil,other.clock+interval+.19);
        break;
      }
    }
    const yielding=e.clock<e.yieldUntil&&!dodge&&e.guard<=0;
    const watching=e.clock<e.watchUntil&&!yielding&&e.guard<=0;
    const goal=dodge?dodge.goal:yielding?null:e.destination;
    let vx=0,vz=0;
    if(goal&&player.alive){
      const x=goal.x-pos.x,z=goal.z-pos.z,d=hypot(x,z);
      if(d>.19){
        const speed=dodge?2.16:seen?(dist>20?2.55:e.guard>0?2.82:1.47):2.94;
        vx=x/d*speed*(1-.22*e.dip);vz=z/d*speed*(1-.22*e.dip);
      }
    }
    for(const other of actors)if(other!==e&&other.hp>0){
      const p=other.root.position,x=pos.x-p.x,z=pos.z-p.z,d=hypot(x,z);
      if(seen&&dist>2.6&&d<7.6&&!dodge&&!yielding&&e.guard<=0){
        const ahead=-(dx*x+dz*z)/dist,off=(dz*x-dx*z)/dist
        if(ahead>.63&&ahead<dist-1.5&&abs(off)<1.22){
          const factor=(1.22-abs(off))*(off>0?1:-1)*2.35
          vx+=dz/dist*factor;vz-=dx/dist*factor
        }
      }
      if(d>.001&&d<1.16){vx+=x/d*(1.16-d)*2.95;vz+=z/d*(1.16-d)*2.95}
    }
    if(dist<2.12){
      const withdraw=(2.12-dist)*4.26,turn=withdraw*(e.variant===0?-.45:.55)
      vx+=(-dx*withdraw+dz*turn)/dist;vz-= (dz*withdraw+dx*turn)/dist
    }
    e.vx=approach(e.vx,vx,9,dt);e.vz=approach(e.vz,vz,9,dt);
    const x=pos.x+e.vx*dt,z=pos.z+e.vz*dt;
    if(grid.open(x,pos.z))pos.x=x;else e.vx=0;
    if(grid.open(pos.x,z))pos.z=z;else e.vz=0;
    const speed=hypot(e.vx,e.vz);
    e.move=approach(e.move,clamp(speed/2.68),11,dt);
    e.phase+=dt*(5.6+speed*1.95)*(1+.038*(e.variant-1));
    const desire=dodge?(dodge.sheltered?1:(dodge.blast?.63:.395)*dodge.strength)*(1-smooth(clamp((dodge.age-.16)/.17)))
      :yielding?1:e.crouch&&!watching?clamp(1.14-speed*.36,e.guard>0?.56:.26,1):0;
    const runningLow=e.variant===0?.41:e.variant===2?.18:0
    const gaitDip=(dodge||e.guard>0?0:runningLow)*clamp(speed*.53)*clamp((e.ready+.08)*2.1)*(1-e.cover)
    e.dipRate+=(126*(max(gaitDip,desire)-e.dip)-20*e.dipRate)*dt;
    e.dip=clamp(e.dip+e.dipRate*dt);
    e.aim=approach(e.aim,e.sight>0?1:.19,6,dt);
    let yaw=seen?atan2(dx,dz):atan2(e.vx,e.vz);
    if(!seen&&dodge&&e.contact)yaw=atan2(e.memory.x-pos.x,e.memory.z-pos.z);
    else if(!seen&&speed<.61)yaw=e.destination===e.memory?
      atan2(e.memory.x-pos.x,e.memory.z-pos.z)+.51*sin(e.clock*3.7):e.yaw;
    const delta=atan2(sin(yaw-e.yaw),cos(yaw-e.yaw));
    const want=clamp(delta*10.2,-5.3,5.3);
    e.turn=approach(e.turn,want,18,dt);
    e.yaw+=e.turn*dt;
    e.gaze+=clamp(relAngle(yaw-e.gaze)*17,-7.15,7.15)*dt;
    e.gaze=e.yaw+clamp(relAngle(e.gaze-e.yaw),-.56,.56);
    e.body+=relAngle(e.yaw-e.body)*(1-Math.exp(-13*dt));
    if(seen||dodge&&e.contact)e.aimPoint.copy(e.memory).y-=.16;
    else e.aimPoint.set(pos.x+sin(e.gaze)*8,1.39,pos.z+cos(e.gaze)*8);
    // Retain the weapon behind a wall and break a burst until the barrel
    // has cleared it. Leave the actual shot path to the visibility check.
    const origin=test.copy(pos);origin.y=1.39-.34*e.dip;
    const clearance=min(world.ray(origin,ray.set(sin(e.yaw),0,cos(e.yaw)),1.28),dist-.21);
    e.cover=approach(e.cover,clamp((1.14-clearance)*2),19,dt);
    if(e.cover>.13){
      e.burst=0;
      if(seen&&e.sight>.45){
        e.crouch=false;e.rethink=min(e.rethink,.19);
      }
    }
    e.peeking=approach(e.peeking,e.crouch&&speed<.57?e.side*.65:0,6,dt);
    e.pitch=approach(e.pitch,clamp(atan2(1.415-e.dip*.27-target.y,dist),-.58,.58),9,dt);
    pose(e,dt);
    const settled=!e.evade||e.evade.age>.31;
    if(seen&&settled&&e.cover<.12&&e.stun<.25&&e.ready<0&&e.wait<0&&e.sight>.67&&abs(delta)<.24&&dist<35){
      if(!e.burst&&active<2){e.burst=Math.floor(rand(2,4.98));active++}
      if(e.burst>0)shoot(e,player,dist);
    }
  }
  function update(dt,player){
    if(!grid)return;
    grid.track(player.position);
    active=0;
    for(const e of actors)if(e.hp>0&&e.burst>0)active++;
    for(let i=actors.length-1;i>=0;i--){
      const e=actors[i];
      if(e.hp>0){
        if(e.infected)pursue(e,dt,player);else think(e,dt,player);
        continue;
      }
      e.fall+=dt;
      followRig(e,dt);
      if(e.fall>10){remove(e);actors.splice(i,1)}
    }
    footContacts(player);
    for(let i=fx.length-1;i>=0;i--){
      const f=fx[i];f.t+=dt;
      const q=f.t/f.duration;
      f.s.position.addScaledVector(f.velocity,dt);
      f.s.material.opacity=max(0,1-q)*.83;
      f.s.scale.setScalar(f.size*(.25+q));
      if(q>=1){scene.remove(f.s);f.s.material.dispose();fx.splice(i,1)}
    }
  }
  return {spawn,free,sweep,update,hit,blast,reset,contrast(value){shared.mat.userData.outline.value=+value},get alive(){return alive},get positions(){return actors.filter(e=>e.hp>0).map(e=>e.root.position.clone())}};
}
