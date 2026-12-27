// World coordinates in metres. Auxiliary controls are operated before the main relay.
export const operations=[
 {name:'水电站',title:'断潮行动',code:'BREAKWATER',site:'诺维克水电站',time:'14:26',
  brief:'突入诺维克水电站，夺回中继站控制权。<br>击退增援后，前往西北码头撤离。',
  stages:['肃清前哨','接入中继站','守住中继站','前往撤离点'],
  zones:['前哨广场','中继机房','中继机房','西北码头'],
  sentries:[[-1.01,2.43],[3.41,3.24],[-13,-2],[.47,-10.38]],controls:[],
  waves:[[[3.2,3.8],[-12.5,-10.7],[17,-20],[-4.4,-26.7]],[[-19,-29],[5.6,-27],[1.4,3.9],[11,-11.8],[-14.4,-7.4]]],
  exit:[-19.14,-28.9],fog:0xa2b6bf,density:.0132,sun:0xffd49d,energy:4.2,sky:[1,1,1]},
 {name:'货运港',title:'落日封港',code:'LOCKDOWN',site:'南岬集装箱港',time:'18:07',
  brief:'穿过货柜区，解锁东侧吊机和北侧调度台。<br>拦截两队增援，前往东岸栈桥撤离。',
  stages:['突破货柜区','解锁货运系统','拦截增援','前往东岸'],
  zones:['装卸通道','调度区','调度区','东岸栈桥'],
  sentries:[[1.45,6],[-4,1],[10.4,1],[-11,-12],[3,-10]],controls:[[13,3,'启动吊机']],
  waves:[[[-11,1],[4,8],[20,-6],[-5,-27]],[[15,-28],[5,-30],[-18,-18],[-2,8],[10,-6]]],
  exit:[19,-26],fog:0xc9a887,density:.017,sun:0xffbc76,energy:4.7,sky:[1.27,.77,.52]},
 {name:'油库',title:'冷雾断流',code:'WHITEOUT',site:'北岭储油区',time:'05:38',
  brief:'关闭西侧泄压阀，再到泵站切断供油。<br>留在泵站附近稳压 15 秒，清场后向南撤离。',
  stages:['肃清罐区','关闭输油管线','守住泵站','返回南门'],
  zones:['储油罐区','泄压管线','泵站','南侧闸口'],
  sentries:[[-2.5,6],[5,3],[-13,3],[2,-10],[15,-12]],controls:[[-14,-3,'关闭泄压阀']],
  hold:15,waves:[[[5,5],[-12,-9],[-7,-26],[16,-10],[4,-29],[-1,8]]],
  exit:[-16,17.6],fog:0x94b9cd,density:.027,sun:0xc4e5ff,energy:2.55,sky:[.52,.73,.97]},
 {name:'船坞',title:'最后船坞',code:'DRY DOCK',site:'九号船舶修造厂',time:'20:45',
  brief:'进入船坞，启动北侧终端上传航线数据。<br>在终端附近守满 24 秒，击退三波增援后撤离。',
  stages:['突入维修库','上传航线','守住终端','前往后门'],
  zones:['维修车间','航线终端','装配区','北侧出口'],
  sentries:[[1.7,7],[-4,1],[9,3],[-14,-8],[3,-11]],controls:[],
  hold:24,waves:[[[4,5],[-9,-9],[15,-18],[-2,-29]],[[-13,-23],[10,-28],[2,10],[17,-10]],[[-17,5],[-4,-30],[4,-30],[14,-9],[-6,-4]]],
  exit:[1,-31.2],fog:0x667582,density:.017,sun:0xffc98a,energy:3.6,sky:[.37,.49,.72]},
 {name:'车站',title:'隔离车站',code:'TERMINUS',site:'西湾铁路隔离站',time:'16:51',
  brief:'穿过封锁的货运站，接入铁路信号系统。<br>坚守 20 秒，击退两波增援后前往西北出口。',
  stages:['清理站台','重置信号','守住信号站','前往西北出口'],
  zones:['装卸区','信号机房','信号机房','西北出口'],
  sentries:[[-15,-1],[-13,-15],[16,-3],[13.84,-16.5],[5.4,-17]],controls:[],
  hold:20,waves:[[[-16,5],[-13,-21],[-4,-30],[14,-27],[17,-8]],[[-20,-16],[-11.9,-30],[6,-30],[19,-28],[5,6]]],
  exit:[-18,-28],fog:0xa29b91,density:.017,sun:0xffd3a0,energy:4.3,sky:[1.08,.86,.74]}
]
const route=globalThis.location?.hash.match(/^#(op|endless|zombies)([1-5])$/)
export const stage=Number(route?.[2]||1)-1
export const mode=route?.[1]||'op'
export const survival=mode!=='op',zombies=mode==='zombies'
export const modeNames={op:'战役模式',endless:'无尽模式',zombies:'僵尸模式'}
export const op=zombies?{...operations[stage],time:'02:17',fog:0x364953,density:.025,energy:1.45,sun:0xa8cdff,sky:[.063,.14,.26]}:operations[stage]
export const perks=[
 {name:'火力',effect:'伤害 +12%',max:5},
 {name:'护甲',effect:'减伤 +6%',max:5},
 {name:'快换',effect:'换弹耗时 −8%',max:5}
]
export const actionLabel=['接入中继站','开启调度台','切断供油','上传航线','重置信号'][stage]
