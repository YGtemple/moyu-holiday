/* Persistent progress and game rules. No network calls, accounts or timers in storage. */
(() => {
  'use strict';
  const areas = [
    {name:'晴风湾', bg:'bay', needs:0, line:[.368,.342], caption:'白塔守着小小的港湾，风里有橘子汽水的味道。'},
    {name:'橘子海', bg:'sunset', needs:5, line:[.368,.382], caption:'夕阳把浪花染成金色，椰子树还醒着。'},
    {name:'星眠岛', bg:'moon', needs:13, line:[.390,.339], caption:'等晚风轻一点，就听得见鲸鱼唱歌。'}
  ];
  const names='小丑鱼 蓝倒吊 蝶鱼 河豚 鲭鱼 真鲷 绿海龟 蝠鲼 鲸鲨 火焰神仙鱼 马夫鱼 黄箱鲀 狮子鱼 翻车鱼 海马 章鱼 双髻鲨 宽吻海豚 海月水母 灯笼鱼 鹦鹉螺 刺龙虾 鱿鱼 小飞象章鱼 鮟鱇鱼 皇带鱼 座头鲸'.split(' ');
  const sizes=[1.03,1,.89,.86,1.18,1.05,1.23,1.48,1.86, 1.02,1.06,.92,1,1.03,.77,.98,1.54,1.71, .88,1.02,.91,.98,1.1,.84,1.13,1.54,1.83];
  const qualities=['常见','少见','珍稀','传说'];
  const species = names.map((name,id)=>{
    const n=id%9, rarity=n<3?0:n<6?1:n<8?2:3;
    return {name,id,rarity,tier:qualities[rarity], area:Math.floor(id/9), art:'f'+id, size:sizes[id],
      depth:['浅水','浅水','浅水','中层','中层','中层','深处','深处','深处'][n],
      coins:[8,9,10,13,14,16,24,32,60][n], points:[10,10,10,15,15,15,25,25,50][n]};
  });
  const gear = [
    {art:'camera',name:'水下相机',cost:[60,165,360],desc:n=>`每竿最多拍下 ${3+n} 位伙伴`,short:n=>`${3+n} 位`},
    {art:'magnet',name:'磁力泡泡',cost:[75,190,410],desc:n=>`泡泡钩的感应范围 ${[100,120,140,165][n]}%`,short:n=>[100,120,140,165][n]+'%'},
    {art:'rod',name:'轻盈鱼竿',cost:[55,150,320],desc:n=>`左右移动速度 ${[100,120,145,175][n]}%`,short:n=>[100,120,145,175][n]+'%'}
  ];
  // All boats share the same controls, camera and collision geometry.
  const fleet=[
    {art:'boat',name:'晴风小木船',desc:'第一次出海的老搭档。',cost:0},
    {art:'boat1',name:'橘子汽水',desc:'甲板上总有一股甜橙香。',cost:420},
    {art:'boat2',name:'樱花来信',desc:'风把春天寄到了海上。',cost:880},
    {art:'boat3',name:'海龟守护者',desc:'海龟捎来的净海谢礼。',clean:12},
    {art:'boat4',name:'星月领航员',desc:'连帽檐上都落满了星星。',cost:1680}
  ];
  const slot='moyu-holiday-v1';
  function today(t=new Date()) {return [t.getFullYear(),t.getMonth()+1,t.getDate()].map(x=>String(x).padStart(2,'0')).join('-')}
  function daily() {return {date:today(),fish:0,litter:0,casts:0,trial:0,quiz:0,claims:[]}}
  const blank=()=>({version:1,area:0,coins:0,gear:[0,0,0],fish:Array(27).fill(0),clean:[0,0,0],casts:0,best:0,combo:0,
    bestDate:'',trials:0,claims:[],unread:[],visited:[0],daily:daily(),
    outfit:0,owned:[0],zoneBest:[0,0,0],quick:false,
    sound:true,music:false,slow:false,calm:!!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches});
  const count=(x,max=99999999)=>Number.isFinite(x)?Math.max(0,Math.min(max,Math.floor(x))):0;
  function isDate(d){
    if(typeof d!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(d))return false;
    const date=new Date(d+'T00:00:00Z');return Number.isFinite(+date)&&date.toISOString().slice(0,10)===d;
  }
  const normalize=(v={})=>{
    const s=blank();
    if(v?.version!==1) return s;
    const distinct=(a,max)=>Array.isArray(a)?[...new Set(a.filter(n=>Number.isInteger(n)&&n>=0&&n<max))]:[];
    for(const k of ['coins','casts','best','trials','combo']) s[k]=count(v[k]);
    for(const k of ['sound','music','slow','calm','quick']) if(typeof v[k]==='boolean') s[k]=v[k];
    for(const k of ['gear','fish','clean','zoneBest']) s[k]=s[k].map((_,i)=>count(v[k]?.[i],k==='gear'?3:99999999));
    s.zoneBest=s.zoneBest.map(n=>Math.min(s.best,n));
    s.owned=distinct(v.owned,fleet.length).filter(i=>!fleet[i].clean);
    if(!s.owned.includes(0))s.owned.unshift(0);
    if(hasBoat(v.outfit,s))s.outfit=v.outfit;
    s.combo=count(s.combo,6);s.area=count(v.area,2);
    if(s.fish.filter(Boolean).length<areas[s.area].needs)s.area=0;
    s.claims=distinct(v.claims,8); s.unread=distinct(v.unread,27).filter(id=>s.fish[id]);s.visited=distinct(v.visited,3);
    if(!s.visited.includes(0))s.visited.unshift(0);
    if(!s.visited.includes(s.area))s.visited.push(s.area);
    if(isDate(v.bestDate))s.bestDate=v.bestDate;
    if(v.daily?.date===today()){
      for(const k of ['fish','litter','casts','trial'])s.daily[k]=count(v.daily[k]);
      s.daily.quiz=count(v.daily.quiz,5);
      s.daily.claims=distinct(v.daily.claims,4);
    }
    return s;
  };
  const state=blank();
  let storageIssue='',cached;
  function storageStatus(issue){
    if(issue===storageIssue)return;
    storageIssue=issue;
    // Wait for the action to finish drawing its result before notifying the player.
    queueMicrotask(()=>{if(storageIssue===issue)window.dispatchEvent(new Event('bay-storage'))});
  }
  function readSlot(){
    try{return localStorage.getItem(slot)}catch{if(storageIssue!=='protected')storageStatus('blocked');return undefined}
  }
  function decodeSlot(raw){
    if(raw===null)return blank();
    try{
      const value=JSON.parse(raw);
      if(validSave(value))return normalize(value);
    }catch{/* Leave damaged or newer data intact until an explicit import. */}
    storageStatus('protected');return null;
  }
  // Read the current value, not an event's newValue. A background tab can receive
  // several delayed storage events together. Ocean and Sounds share this object.
  function sync(){
    const raw=readSlot();
    if(raw===undefined||raw===cached)return '';
    const next=decodeSlot(raw);
    if(!next){cached=raw;return 'protected'}
    const reset=raw===null||state.area!==next.area||next.casts<state.casts||
      ['fish','clean','gear'].some(k=>state[k].some((n,i)=>next[k][i]<n));
    const progress=Object.keys(next).some(k=>!['sound','music','slow','calm','quick'].includes(k)&&
      JSON.stringify(state[k])!==JSON.stringify(next[k]));
    cached=raw;Object.assign(state,next);storageStatus('');
    return reset?'reset':progress?'progress':'prefs';
  }
  function save(confirmed=false){
    // Every exported value stays within the import format, even at the counter limit.
    for(const key of ['coins','casts','trials'])state[key]=count(state[key]);
    for(const key of ['fish','litter','casts','trial'])state.daily[key]=count(state.daily[key]);
    const raw=readSlot();
    if(raw===undefined)return false;
    if(raw!==cached){
      // A write landed between the action and its commit. Never replace it with
      // this page's older snapshot, even if its storage event is still pending.
      queueMicrotask(()=>window.dispatchEvent(new Event('bay-conflict')));
      return false;
    }
    if(storageIssue==='protected'&&confirmed!==true)return false;
    try{
      const next=JSON.stringify(state);
      if(next!==cached)localStorage.setItem(slot,next);
      cached=next;storageStatus('');
    }catch{if(storageIssue!=='protected')storageStatus('write')}
    return !storageIssue;
  }
  function replace(data) {
    if(!validSave(data))return false;
    Object.assign(state,normalize(data));return save(true);
  }
  const unique=()=>state.fish.filter(Boolean).length;
  const countIn=z=>state.fish.slice(z*9,z*9+9).filter(Boolean).length;
  const unlocked=z=>unique()>=areas[z].needs;
  const cleanCount=()=>state.clean.reduce((a,b)=>a+b,0);
  function checkDay(){if(state.daily.date===today())return false;state.daily=daily();return true}
  function hasBoat(i,s=state){
    if(!Number.isInteger(i)||!fleet[i])return false;
    return fleet[i].clean?s.clean.reduce((a,b)=>a+b,0)>=fleet[i].clean:s.owned.includes(i);
  }
  function equip(i){
    if(!Number.isInteger(i)||!fleet[i])return false;
    if(!hasBoat(i)){
      const cost=fleet[i].cost;
      if(!cost||state.coins<cost)return false;
      state.coins-=cost;state.owned.push(i);
    }
    state.outfit=i;save();return true;
  }
  const dailyMissions=[
    ['出海散心','完成 3 次抛竿',3,25,()=>state.daily.casts,'float'],
    ['浪花摄影师','拍下 10 位海洋伙伴',10,45,()=>state.daily.fish,'camera'],
    ['让海风更干净','回收 3 件海上垃圾',3,55,()=>state.daily.litter,'net'],
    ['分秒必争','完成 1 场限时挑战',1,40,()=>state.daily.trial,'time']
  ];
  const achievements=[
    ['第一张合影','点亮第一张图鉴',1,20,unique,'book'],
    ['海风正好','一竿拍到 3 位伙伴',3,35,()=>state.combo,'rod'],
    ['橘色的邀请','发现 5 种海洋伙伴',5,60,unique,'island'],
    ['小小守湾人','累计回收 6 件垃圾',6,80,cleanCount,'net'],
    ['追着星光走','发现 13 种海洋伙伴',13,110,unique,'map'],
    ['传说中的朋友','拍到任意海域的传说伙伴',1,120,()=>[8,17,26].filter(i=>state.fish[i]).length,'star'],
    ['风驰电掣','限时挑战中达到 500 分',500,160,()=>state.best,'cup'],
    ['全家福','点亮全部 27 张图鉴',27,300,unique,'chest']
  ];
  function tasks(tab=0) {
    checkDay();
    return (tab?achievements:dailyMissions).map(([name,desc,goal,reward,fn,art],i)=>{
      const current=Math.min(goal,fn()),claimed=(tab?state:state.daily).claims.includes(i);
      return {i,name,desc,goal,reward,current,art,claimed,ready:!claimed&&current>=goal};
    });
  }
  function claim(tab,i){
    const t=tasks(tab)[i];if(!t?.ready)return 0;
    (tab?state:state.daily).claims.push(i);state.coins+=t.reward;save();return t.reward;
  }
  function claimAll(){
    let total=0;
    for(const tab of [0,1])for(const task of tasks(tab))if(task.ready){
      (tab?state:state.daily).claims.push(task.i);total+=task.reward;
    }
    if(total){state.coins+=total;save()}
    return total;
  }
  // Unlimited practice, with one reward per new point in today's best round.
  function quizReward(correct){
    checkDay();const previous=state.daily.quiz;
    if(!Number.isInteger(correct)||correct<=previous||correct>5)return 0;
    const earned=10*(correct-previous);
    state.daily.quiz=correct;state.coins+=earned;save();return earned;
  }
  function buy(i){const level=state.gear[i],cost=gear[i]?.cost[level];if(!cost||state.coins<cost)return false;
    state.coins-=cost;state.gear[i]++;save();return true;
  }
  function settings(race) {
    const [capacity,magnet,rod]=race?[1,1,1]:state.gear;
    return {slots:3+capacity,reach:[1,1.2,1.4,1.65][magnet],speed:[1,1.2,1.45,1.75][rod],slow:state.slow&&!race,race};
  }
  // Recycled objects are a separate reward and never take a photo slot.
  function record(catchList,z){
    checkDay();const seen=unique(),fresh=[];let photos=0,litter=0,income=0;
    for(const id of catchList){
      if(id<0){litter++;income+=18;continue}
      if(state.fish[id]===0){fresh.push(id);state.unread.push(id);income+=10}
      state.fish[id]=count(state.fish[id]+1);photos++;income+=species[id].coins;
    }
    const bonus=Math.max(0,photos-1)*5;
    const visitor=state.clean[z]<2&&state.clean[z]+litter>=2;
    const before=cleanCount(),gift=fleet.findIndex(b=>before<b.clean&&before+litter>=b.clean);
    state.clean[z]=count(state.clean[z]+litter);state.daily.litter+=litter;state.daily.fish+=photos;state.daily.casts++;state.casts++;
    state.coins+=income+bonus;state.combo=Math.max(state.combo,photos);
    const opened=areas.findIndex(a=>a.needs>seen&&a.needs<=unique());
    save();return {all:[...catchList],fresh,photos,litter,income:income+bonus,bonus,opened,visitor,gift,complete:unique()===27&&seen<27};
  }
  function validSave(v){
    const validInt=(n,cap=99999999)=>Number.isInteger(n)&&n>=0&&n<=cap;
    const list=(a,len,cap)=>Array.isArray(a)&&a.length===len&&a.every(n=>validInt(n,cap));
    const ids=(a,len)=>Array.isArray(a)&&a.length<=len&&new Set(a).size===a.length&&a.every(n=>validInt(n,len-1));
    return !!v&&v.version===1&&validInt(v.area,2)&&['casts','coins','best','trials','combo'].every(k=>validInt(v[k]))&&
      list(v.fish,27)&&list(v.clean,3)&&list(v.gear,3,3)&&v.fish.filter(Boolean).length>=areas[v.area].needs&&
      ['sound','music','calm','slow'].every(k=>typeof v[k]==='boolean')&&(v.bestDate===''||isDate(v.bestDate))&&
      ids(v.unread,27)&&v.unread.every(i=>!!v.fish[i])&&ids(v.claims,achievements.length)&&ids(v.visited,3)&&v.visited.includes(0)&&
      (v.quick===undefined||typeof v.quick==='boolean')&&
      (v.zoneBest===undefined||list(v.zoneBest,3,v.best))&&
      (v.owned===undefined||ids(v.owned,fleet.length)&&v.owned.includes(0)&&v.owned.every(i=>!fleet[i].clean))&&
      (v.outfit===undefined||validInt(v.outfit,fleet.length-1)&&hasBoat(v.outfit,{clean:v.clean,owned:v.owned||[0]}))&&
      validInt(v.combo,6)&&!!v.daily&&isDate(v.daily.date)&&ids(v.daily.claims,dailyMissions.length)&&
      (v.daily.quiz===undefined||validInt(v.daily.quiz,5))&&
      ['fish','litter','casts','trial'].every(k=>validInt(v.daily[k]));
  }
  // Validate only after the achievement lists used by validSave have initialized.
  cached=readSlot();
  if(cached===undefined)cached=null;
  else Object.assign(state,decodeSlot(cached)||{});
  window.Bay={validSave,areas,species,gear,fleet,qualities,state,settings,save,sync,replace,persistent:()=>!storageIssue,
    storageIssue:()=>storageIssue,protectedCopy:()=>storageIssue==='protected'?cached:null,
    today,unique,countIn,unlocked,cleanCount,tasks,claim,claimAll,quizReward,buy,record,checkDay,equip,hasBoat};
})();
