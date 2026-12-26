/* Game controller. The same entry point runs from a folder, Pages, or the single-file edition. */
(() => {
  'use strict';
  const B=window.Bay,{state:S,areas,species,gear,fleet}=B,notes=window.HOLIDAY_NOTES;
  const A=window.HOLIDAY_ART, images={}, $=x=>document.getElementById(x);
  const game=$('game'),panel=$('panel'),sheet=$('sheet'),canvas=$('ocean');
  const num=x=>Number(x).toLocaleString('en-US'),art=(name,cls='',alt='')=>`<img class="${cls}" src="${A[name]}" alt="${alt}" draggable="false">`;
  const icon=name=>`<svg class="ic" aria-hidden="true"><use href="#i-${name}"/></svg>`;
  const coin=n=>`<span class="cash">${art('coin')}${num(n)}</span>`;
  const progress=(now,goal)=>`<span class="meter" aria-hidden="true"><i style="width:${Math.min(100,now/goal*100)}%"></i></span>`;
  const action=(key,label,cls='soft',id='',extra='')=>`<button class="${cls}" data-action="${key}" data-id="${id}" ${extra}>${label}</button>`;
  const lock=()=>icon('lock'),sum=a=>a.reduce((x,y)=>x+y,0);
  const names=['漂流瓶','空易拉罐','旧雨靴'],trash=['bottle','can','boot'];
  let sea=null,mode='',bookZone=S.area,taskTab=0,detailID=0,detailBack='book',back='',lastHaul=null,lastTrial=null,trial=null;
  let last=0,fpsLast=0,point=null,toastTimer=0,pendingImport=null,resizeRAF=0;
  const arrows=new Set();
  let lastGuide='',shopTab=0,previewBoat=S.outfit,dayPoll=0,taskDate='';
  let tabNavigation=false,quiz=null;
  function toast(message,interval=2200){
    clearTimeout(toastTimer);$('toast').hidden=true;sheet.querySelector('.panelToast')?.remove();
    const target=panel.open?document.createElement('div'):$('toast');
    if(panel.open){target.className='panelToast';target.setAttribute('role','status');sheet.append(target)}
    target.textContent=message;target.hidden=false;
    toastTimer=setTimeout(()=>{if(target.id==='toast')target.hidden=true;else target.remove()},interval);
  }
  function announce(message){$('reader').textContent=message}
  function refresh(){
    B.checkDay();$('locName').textContent=areas[S.area].name;
    $('coins').textContent=S.coins>=10000?Math.floor(S.coins/1000)/10+'万':num(S.coins);
    $('wallet').setAttribute('aria-label',`拥有 ${S.coins} 枚金币，打开渔具箱`);
    $('soundBtn').innerHTML=icon(S.sound?'audio':'mute');$('soundBtn').setAttribute('aria-label',S.sound?'关闭声音':'开启声音');
    $('soundBtn').setAttribute('aria-pressed',String(S.sound));
    $('location').querySelector('.notice').hidden=!areas.some((_,i)=>B.unlocked(i)&&!S.visited.includes(i));
    document.querySelector('#dock [data-action="book"] .notice').hidden=!S.unread.length;
    document.querySelector('#dock [data-action="tasks"] .notice').hidden=![...B.tasks(0),...B.tasks(1)].some(t=>t.ready);
    $('tipText').textContent=sea?.target!=null?(sea.target<0?'已瞄准 · 抛竿回收':'已瞄准 · 抛竿跟随'):
      S.casts===0?'点鱼拍照 · 自动放归':S.clean[S.area]<2?`净海 ${S.clean[S.area]}/2 · 邀请传说伙伴`:
      !S.fish[S.area*9+8]?'传说伙伴在深处':B.countIn(S.area)<9?`本海域图鉴 ${B.countIn(S.area)} / 9`:'点鱼跟随 · 拖动瞄准';
    document.documentElement.classList.toggle('calm',S.calm);
    if(sea&&!sea.isActive&&!trial){sea.fitTitle();sea.boatPosition()}
  }
  function updateLine(){
    const items=sea.items.filter(x=>x>=0);
    $('lineCount').textContent=items.length+'/'+sea.config.slots;
    $('catchSlots').innerHTML=Array.from({length:sea.config.slots},(_,i)=>items[i]===undefined?'<i></i>':`<i class="filled">${art('f'+items[i])}</i>`).join('');
    $('lineStatus').setAttribute('aria-label',`这一竿已拍 ${items.length} 张，最多 ${sea.config.slots} 张`);
  }
  function setScene(phase){
    game.dataset.phase=phase;game.classList.toggle('active',!!trial||phase!=='idle');game.classList.toggle('racing',!!trial);
    $('trialHud').hidden=!trial;
    const waiting=trial&&phase==='idle';
    $('reel').textContent=waiting?'抛竿':'收线';
    guide();
  }
  function guide(){
    const f=sea.focus;
    let line='';
    if(trial&&sea.phase==='idle')line=trial.casts?'点鱼再抛 · 按住连抛':'点鱼抛竿 · 按住连抛';
    else if(f?.id<0&&sea.phase!=='finish')line='跟随中 · 靠近后自动回收';
    else if(sea.phase==='finish'||sea.photos>=sea.config.slots)line=sea.photos>=sea.config.slots?'相机已满，正在收线':'正在收线';
    else if(f)line=`正在跟随${species[f.id].name}`;
    else if(trial)line=sea.prize?.caught?'海星到手！可继续拍照':'点带海星的鱼，额外 +30 分';
    else if(sea.phase==='rise')line='收线时也能拍照';
    else if(sea.photos)line='再点一条鱼，试试连拍';
    else line='点鱼跟随 · 左右拖动瞄准';
    if(line!==lastGuide){lastGuide=line;$('guide').querySelector('span').textContent=line}
  }
  function cancelControls(){
    if(point&&canvas.hasPointerCapture(point.id))canvas.releasePointerCapture(point.id);
    point=null;arrows.clear();if(trial)trial.queued=null;if(sea)sea.key(0);
  }
  function newArea(z,find=null){
    if(!B.unlocked(z))return;
    if(find!==null&&find>=0&&(species[find]?.area!==z||(find%9===8&&S.clean[z]<2)))return;
    hide();S.area=z;if(!S.visited.includes(z))S.visited.push(z);B.save();
    sea.reset(z,false,find);setScene('idle');refresh();sea.render();
    if(find!==null)toast(find<0?'已标出垃圾，按「抛竿」回收':'已找到目标，按「抛竿」自动跟随',2350);
    else toast('抵达'+areas[z].name);
  }
  function cast(aim={}){
    if(!sea||panel.open)return;
    // A queued touch keeps following the finger until release. A keyboard cast has no coordinates.
    if(sea.isActive){if(trial&&sea.phase==='finish')trial.queued=aim;return}
    if(syncProgress()==='reset')return;
    Sounds.activate();$('toast').hidden=true;sea.begin(aim.x,aim.y);
  }
  function notify(kind,value){
    if(kind==='photo'){
      const {id,gain,n}=value;
      if(id>=0)updateLine();
      if(trial){trial.score+=gain;if(value.star)trial.stars++;$('score').textContent=trial.score}
      announce(id<0?'回收了'+names[-id-1]:`拍到${species[id].name}，本竿第 ${n} 张照片`);
      return;
    }
    if(kind==='land'){
      if(syncProgress(true)==='reset')return;
      const haul=B.record(value,S.area);sea.prepare();
      if(trial){addToTrial(haul);updateLine();setScene('idle');return}
      cancelControls();lastHaul=haul;setScene('idle');refresh();
      Sounds.fx(haul.fresh.length||haul.opened>=0?'new':haul.income?'reward':'empty');
      if(S.quick&&haul.all.length&&!haul.fresh.length&&haul.opened<0&&!haul.visitor&&haul.gift<0){
        toast([haul.photos?`拍照 ${haul.photos} 张`:'',haul.litter?`净海 ${haul.litter} 件`:'',`+${haul.income} 金币`].filter(Boolean).join(' · '),1800);
      }else showHaul();
      return;
    }
    setScene(kind);
    if(kind==='launch'){updateLine();announce('已抛竿，'+lastGuide)}
  }
  function addToTrial(h){
    for(const id of h.all)if(id>=0)trial.counts[id%9]++;
    trial.photos+=h.photos;trial.litter+=h.litter;trial.income+=h.income;trial.fresh.push(...h.fresh);trial.casts++;
    if(h.opened>=0)trial.opened=h.opened;
    if(h.gift>=0)trial.gift=h.gift;
    if(h.visitor)trial.visitor=true;if(h.complete)trial.complete=true;
  }
  function startTrial(){
    hide();$('toast').hidden=true;Sounds.activate();
    trial={score:0,remaining:60,shown:60,stars:0,casts:0,photos:0,litter:0,income:0,fresh:[],opened:-1,gift:-1,queued:null,
      zone:S.area,outfit:S.outfit,counts:Array(9).fill(0)};
    $('score').textContent='0';$('seconds').textContent='60';$('trialHud').classList.remove('urgent');
    sea.reset(S.area,true);updateLine();setScene('idle');sea.render();last=performance.now();
    announce('挑战开始。点带海星的鱼或按空格抛竿。');
  }
  function endTrial(completed){
    if(!trial||syncProgress(true)==='reset')return;
    if(sea.isActive&&sea.items.length)addToTrial(B.record(sea.items,S.area));
    const t=trial;t.completed=completed&&t.score>0;t.empty=completed&&t.score===0;
    t.record=t.completed&&t.score>S.best;t.localRecord=t.completed&&t.score>S.zoneBest[S.area];
    if(t.completed){B.checkDay();S.trials++;S.daily.trial++;t.date=B.today();
      if(t.record){S.best=t.score;S.bestDate=t.date}
      if(t.localRecord)S.zoneBest[S.area]=t.score;
    }
    B.save();lastTrial=t;trial=null;cancelControls();sea.reset(S.area);setScene('idle');refresh();
    Sounds.pause(false);Sounds.fx(completed?'finish':'reward');showTrialResult();
  }
  function step(dt){
    const race=trial;
    if(race){
      dt=Math.min(dt,race.remaining);
      if(!sea.isActive&&(point||arrows.size||race.queued)){
        const aim=race.queued||point;race.queued=null;
        sea.begin(aim?.x,aim?.y);if(arrows.size)steerKeys();else if(point?.dragging)sea.steer(point.x);
      }
    }
    sea.advance(dt);
    if(race&&race===trial){
      race.remaining=Math.max(0,race.remaining-dt);const sec=Math.ceil(race.remaining);
      if(sec!==race.shown){
        race.shown=sec;$('seconds').textContent=sec;if(sec<=10)$('trialHud').classList.add('urgent');
        if(sec>0&&sec<=5)Sounds.fx('tick');
      }
      if(race.remaining<=0)endTrial(true);
    }
  }
  function frame(now){
    requestAnimationFrame(frame);
    let dt=last?Math.min(1.25,Math.max(0,(now-last)/1000)):0;last=now;
    if(document.hidden)return;Sounds.update();
    if(now>=dayPoll){dayPoll=now+1000;rollDay()}
    if(panel.open)return;
    while(dt>.000001&&!panel.open){const tick=Math.min(dt,1/80);step(tick);dt-=tick}
    if(sea.isActive||trial||now-fpsLast>=(S.calm?80:1000/40)){
      if(sea.isActive||trial)guide();
      sea.render();fpsLast=now;
    }
  }
  function rollDay(){
    if(!B.checkDay()&&!(mode==='tasks'&&taskDate!==S.daily.date))return false;
    refresh();
    if(mode==='tasks'){tasks(taskTab,true);toast('新的一天，每日任务已更新')}
    refreshQuizBest();
    return true;
  }
  function display(view,title,body,{mark='',footer='',wide=false,backTo='',hold=false}={}){
    const previous=mode,position=sheet.querySelector('.content')?.scrollTop||0;
    const el=document.activeElement,retain=previous===view&&hold&&el?.dataset.action;
    cancelControls();mode=view;back=backTo;$('toast').hidden=true;
    panel.className=(wide?'wide ':'')+'view-'+view;
    sheet.innerHTML=`<header class="sheetHead">${backTo?action('back',icon('next'),'smallRound back','','aria-label="返回"'):''}<h2 id="panelTitle" tabindex="-1">${mark?art(mark):''}${title}</h2>${action('close',icon('close'),'smallRound close','','aria-label="关闭"')}</header><section class="content">${body}</section>${footer?`<footer class="sheetFoot">${footer}</footer>`:''}`;
    if(!panel.open)panel.showModal();
    const match=retain?[...sheet.querySelectorAll('button')].find(b=>b.dataset.action===el.dataset.action&&b.dataset.id===el.dataset.id&&!b.disabled):null;
    (match||$('panelTitle')).focus({preventScroll:true});
    sheet.querySelector('.content').scrollTop=previous===view&&hold?position:0;
  }
  function hide(){
    if(!panel.open)return;
    const was=mode;mode='';back='';pendingImport=null;panel.close();sheet.replaceChildren();last=performance.now();
    if(was==='pause')Sounds.pause(false);
    if(!trial)refresh();
  }
  function syncProgress(landing=false){
    const change=B.sync();
    if(!change)return '';
    const importing=mode==='import',underway=landing||trial||sea.isActive;
    if(importing){pendingImport=null;settings()}
    if(change==='reset'){
      // Do not credit a catch or a running challenge to a different sea/save.
      trial=null;cancelControls();hide();lastHaul=null;lastTrial=null;quiz=null;
      sea.reset(S.area);setScene('idle');sea.render();
      if(importing)settings();
      else toast(underway?'其他页面已切换海域或存档，本局已停止。':'已同步其他页面的航海记录。',3800);
    }else if(!importing){
      if(mode==='settings')settings(true);
      if(change==='progress'&&!underway){
        if(mode==='tasks')tasks(taskTab,true);
        else if(mode==='shop')shop(true);
        else if(mode==='map')openMap();
        else if(mode==='book')openBook(bookZone);
        else if(mode==='quiz'||mode==='quizResult')refreshQuizBest();
        else if(mode==='detail'&&detailBack==='quizResult')detail(detailID,detailBack);
        else if(mode&&mode!=='settings')hide();
        if(sea.target===null)sea.reset(S.area);
        sea.render();
      }
    }
    if(importing)toast('其他页面更新了进度，请重新选择存档并核对。',4200);
    if(!document.hidden)Sounds.configure();
    refresh();return change;
  }
  function goBack(){
    if(back==='book')openBook(bookZone);
    else if(back==='detail')detail(detailID,detailBack);
    else if(back==='settings')settings();
    else if(back==='haul')showHaul();
    else if(back==='trialResult')showTrialResult();
    else if(back==='quizResult')quizResult();
    else hide();
  }
  function openMap(){
    const body=areas.map((a,i)=>{
      const ok=B.unlocked(i),current=i===S.area;
      return `<button class="seaCard ${current?'here':''}" data-action="sail" data-id="${i}" ${ok?'':'disabled'}>
        <div class="mapArt">${art('scene'+i)}${!ok?lock():''}</div><div class="mapText"><h3>${a.name}${current?'<em>当前</em>':ok&&!S.visited.includes(i)?'<em class="unlock">新海域</em>':''}</h3>
        <p>${ok?a.caption:`再发现 ${a.needs-B.unique()} 种伙伴即可出发`}</p>
        <div class="mapStats">${ok?`${art('book')} ${B.countIn(i)} / 9 <span>${art('net')} 已回收 ${S.clean[i]} 件</span>`:`${progress(B.unique(),a.needs)} ${B.unique()} / ${a.needs} 种`}</div></div>${ok?icon('next'):''}
        </button>`;
    }).join('');
    display('map','海域地图',`<div class="seas">${body}</div><p class="note center">每片海域回收 2 件垃圾，就会有传说伙伴来访。</p>`,{mark:'map',wide:true});
  }
  function openBook(z=S.area){
    bookZone=z;
    const tabs=areas.map((a,i)=>action('bookTab',(!B.unlocked(i)?lock():'')+a.name+(S.unread.some(id=>species[id].area===i)?'<i class="dot"></i>':''),'tab',i,`aria-pressed="${i===bookZone}"`)).join('');
    const cells=species.slice(z*9,z*9+9).map(f=>{
      const known=S.fish[f.id]>0;
      return action('detail',`<span class="index">${String(f.id+1).padStart(2,'0')}</span>${S.unread.includes(f.id)?'<em class="fresh">新</em>':''}${art(f.art,'portrait')}<span class="specName">${known?f.name:'？ ？ ？'}</span>`,`albumCell q${f.rarity} ${known?'':'mystery'}`,f.id,`aria-label="图鉴 ${f.id+1}，${known?f.name:'未发现，查看线索'}"`);
    }).join('');
    const tip=!B.unlocked(z)?`累计发现 ${areas[z].needs} 种伙伴后开放这片海域`:S.clean[z]<2?`净海 ${S.clean[z]} / 2 · 邀请传说伙伴`:'传说伙伴已来访';
    const guide=B.unique()===27?action('poster',art('chest')+'领取全家福'+icon('next'),'albumPrize'):`<span>${tip}</span>`;
    const play=B.unlocked(z)?action('quiz',art('star')+'猜一猜','quizLink',z,`aria-label="${areas[z].name}，海洋猜猜看"`):'';
    const body=`<div class="tabs">${tabs}</div><div class="bookSummary"><b>${B.countIn(z)} / 9</b>${guide}${play}</div><div class="albumGrid">${cells}</div>`;
    display('book',`海洋图鉴 <span class="total">${B.unique()} / 27</span>`,body,{mark:'book',wide:true});
  }
  function shuffle(list){
    for(let i=list.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[list[i],list[j]]=[list[j],list[i]]}
    return list;
  }
  function refreshQuizBest(){
    const best=sheet.querySelector('[data-quiz-best]');
    if(best)best.textContent=S.daily.quiz;
  }
  function startQuiz(z){
    if(!B.unlocked(z))return;
    B.checkDay();
    const pool=species.filter(f=>f.area===z).map(f=>f.id);
    const recent=quiz?.z===z?quiz.questions.filter(q=>q.pick!==null).map(q=>q.id):[];
    // Show the other four species on the next round, plus one for revision.
    const unseen=shuffle(pool.filter(id=>!recent.includes(id)));
    const review=quiz?.z===z?shuffle(quiz.questions.filter(q=>q.pick!==null&&q.pick!==q.id).map(q=>q.id)):[];
    const order=shuffle([...unseen,...review,...shuffle(recent.filter(id=>!review.includes(id)))].slice(0,5));
    const questions=order.map(id=>({id,pick:null,options:shuffle([id,...shuffle(pool.filter(n=>n!==id)).slice(0,2)])}));
    quiz={z,questions,index:0,score:0,earned:0};quizQuestion();
  }
  function quizQuestion(){
    const {z,questions,index,score}=quiz,q=questions[index],shown=q.pick!==null,correct=q.id===q.pick;
    const progress=questions.map((a,i)=>`<i class="${a.pick===null?i===index?'now':'':a.pick===a.id?'yes':'miss'}"></i>`).join('');
    const head=`<div class="quizHead"><span>${areas[z].name} · 第 ${index+1} / 5 题</span><div aria-hidden="true">${progress}</div><span>答对 ${score} 题</span></div>`;
    const prompt=`<div class="riddle">${art('float')}<p>${window.HOLIDAY_CLUES[q.id]}</p></div>`;
    const cards=q.options.map(id=>{
      const cls=shown?(id===q.id?' answer':q.pick===id?' picked':' dim'):'';
      const flag=shown&&id===q.id?`<em>${icon('ok')}</em>`:shown&&id===q.pick?'<em>你选的</em>':'';
      return action('guess',art('f'+id,'portrait')+`<span>${species[id].name}</span>`+flag,'quizCard'+cls,id,shown?'disabled':'');
    }).join('');
    const hint=shown?`<div class="quizNote" role="status"><b>${correct?'猜对啦！':'答案是'+species[q.id].name+'。'}</b>${notes[q.id]}</div>`:
      `<p class="note center">选出说话的伙伴，每轮 5 题，不限时。<br>今日最好 <b data-quiz-best>${S.daily.quiz}</b> / 5，每提高 1 题奖励 10 金币。</p>`;
    const footer=shown?action('nextQuiz',index===4?'看成绩':'下一题','primary full'):'';
    display('quiz','海洋猜猜看',head+prompt+`<div class="quizCards">${cards}</div>`+hint,{backTo:'book',footer,wide:true});
    if(shown){announce((correct?'猜对了。':'答案是'+species[q.id].name+'。')+notes[q.id]);sheet.querySelector('[data-action=nextQuiz]').focus({preventScroll:true})}
    else announce(`第 ${index+1} 题，${window.HOLIDAY_CLUES[q.id]}`);
  }
  function guess(id){
    if(mode!=='quiz'||!quiz)return;
    const q=quiz.questions[quiz.index];if(q.pick!==null||!q.options.includes(id))return;
    q.pick=id;if(id===q.id)quiz.score++;
    Sounds.fx(id===q.id?'fish':'tap',1);
    if(quiz.index===4){quiz.earned=B.quizReward(quiz.score);refresh()}
    quizQuestion();
  }
  function quizResult(){
    if(!quiz||quiz.questions.some(q=>q.pick===null))return;
    const {z,questions,score,earned}=quiz;
    const list=questions.map(q=>action('quizDetail',art('f'+q.id)+`<span>${species[q.id].name}</span>${q.pick===q.id?icon('ok'):'<em>复习</em>'}`,'quizReview',q.id)).join('');
    const body=`<div class="quizScore">${art(score===5?'cup':'book')}<div><b>${areas[z].name} · 答对 ${score} / 5 题</b><span>${earned?'本轮奖励 +'+coin(earned):'今日最好 <b data-quiz-best>'+S.daily.quiz+'</b> / 5'}</span></div></div>
      <p class="note center">点一位伙伴看档案或去海里找它。拍到后才会点亮图鉴。</p><div class="reviewList">${list}</div>`;
    display('quizResult',score===5?'五题全对！':'本轮成绩',body,{backTo:'book',wide:true,footer:action('back','回图鉴')+action('quiz','再猜一轮','primary',z)});
  }
  function detail(id,origin='book'){
    detailBack=origin;detailID=id;const f=species[id],z=f.area,found=S.fish[id],can=B.unlocked(z),visitor=f.rarity===3&&S.clean[z]<2;
    if(S.unread.includes(id)){S.unread=S.unread.filter(x=>x!==id);B.save();refresh()}
    const hint=!can?`再发现 ${areas[z].needs-B.unique()} 种伙伴，就能前往${areas[z].name}。`:visitor?`在${areas[z].name}再回收 ${2-S.clean[z]} 件垃圾，传说伙伴就会游到深处。`:`它常在${areas[z].name}的${f.depth}游动。先选「寻找它」，再按「抛竿」就能自动跟随。`;
    const review=origin==='quizResult',visible=found||review,name=visible?f.name:'神秘的伙伴';
    const body=`<div class="identity"><div class="sceneWindow ${visible?'':'unseen'}">${art('scene'+z,'scene')}${art(f.art,'specimen')}<span class="badge q${f.rarity}">${f.tier}</span><span class="number">NO. ${String(id+1).padStart(2,'0')}</span></div><div class="facts"><div><h3>${name}</h3><span>${areas[z].name} · ${f.depth}</span></div><b>${found?'已拍 '+num(found)+' 次':'尚未发现'}</b></div><p class="fact">${visible?notes[id]:hint}</p>${review&&!found?`<p class="note">${hint}</p>`:''}</div>`;
    const footer=(found?action('postcard',icon('download')+'明信片','soft',id):'')+(can&&!visitor?action('find',found?'再去找它':'寻找它','primary',id):can?action('clean','去回收','primary',z):action('backBook','去收集伙伴','primary'));
    display('detail',found?'伙伴档案':'发现线索',body,{footer,backTo:origin});
  }
  function shop(hold=false,tab=shopTab,choice=previewBoat){
    shopTab=tab;previewBoat=choice;
    const tabs=['渔具升级','船长装扮'].map((name,i)=>action('shopTab',name,'tab',i,`aria-pressed="${tab===i}"`)).join('');
    const top=`<div class="tabs">${tabs}</div><div class="balance">手里的金币 ${coin(S.coins)}</div>`;
    if(tab===1){
      const item=fleet[choice],worn=S.outfit===choice,owned=B.hasBoat(choice),short=item.cost-S.coins;
      const options=fleet.map((f,i)=>action('tryBoat',art(f.art)+(i===S.outfit?icon('ok'):B.hasBoat(i)?'':lock()),'boatOption',i,`aria-label="试穿${f.name}${i===S.outfit?'，使用中':''}" aria-pressed="${i===choice}"`)).join('');
      const scene=`<div class="fitting"><div class="boatPreview">${art('scene'+S.area,'backdrop')}${art(item.art,'sailor')}<span>${worn?'使用中':'试穿'}</span></div>
        <div class="selection"><h3>${item.name}</h3><p>${item.desc}</p></div></div>`;
      const status=owned?'装扮会出现在明信片和挑战成绩卡上。':item.clean?`累计净海 ${B.cleanCount()} / ${item.clean} 件，达成后免费获得`:
        short>0?`还差 ${num(short)} 枚金币，试穿不消耗金币。`:'购买后永久拥有，随时可以更换。';
      const button=worn?action('close','出海去','primary full'):owned?action('equip','换上装扮','primary full',choice):
        item.clean?action('clean','去回收','primary full',S.area):action('equip',coin(item.cost)+' 购买并换上',short>0?'soft full short':'primary full',choice,short>0?'disabled':'');
      display('shop','渔具箱',`${top}${scene}<div class="boatRow">${options}</div><p class="note center">${status}</p>`,{mark:'box',wide:true,hold,footer:button});
      return;
    }
    const rows=gear.map((g,i)=>{
      const level=S.gear[i],price=g.cost[level],max=level>=3;
      const dots=Array.from({length:3},(_,k)=>`<i class="${k<level?'lit':''}"></i>`).join('');
      return `<article class="gearItem"><div class="prop">${art(g.art)}</div><div class="gearInfo"><h3>${g.name}<span class="levels">${dots}</span></h3>
      <p>${g.desc(level)}</p><small>${max?'已达到最高等级':'升级后 · '+g.short(level+1)}</small></div>
      ${max?`<span class="maxed">${icon('ok')}满级</span>`:action('buy',coin(price),S.coins>=price?'primary buy':'soft buy short',i,`aria-label="花 ${price} 枚金币升级${g.name}"`)}</article>`;
    }).join('');
    display('shop','渔具箱',`${top}<div class="gearList">${rows}</div><p class="note center">拍照、回收和完成任务都能获得金币。升级只影响自由垂钓。</p>`,{mark:'box',wide:true,hold});
  }
  function tasks(tab=null,hold=false){
    const ready=n=>B.tasks(n).filter(t=>t.ready).length;
    if(tab===null)tab=ready(0)?0:ready(1)?1:0;
    taskTab=tab;const list=B.tasks(tab);taskDate=S.daily.date;
    const tabs=['每日任务','航海成就'].map((v,i)=>action('taskTab',v+(ready(i)?'<i class="dot"></i>':''),'tab',i,`aria-pressed="${tab===i}"`)).join('');
    const rows=list.map(t=>`<article class="mission"><div class="prop">${art(t.art)}</div><div class="goal"><h3>${t.name}</h3><p>${t.desc}</p><div>${progress(t.current,t.goal)}<small>${t.current}/${t.goal}</small></div></div>
      ${t.claimed?`<span class="maxed">${icon('ok')}已领取</span>`:t.ready?action('claim','领取 '+coin(t.reward),'primary payout',t.i):`<span class="waiting">${coin(t.reward)}</span>`}</article>`).join('');
    const available=[...B.tasks(0),...B.tasks(1)].filter(t=>t.ready);
    const footer=available.length>1?action('claimAll',`全部领取 ${coin(sum(available.map(t=>t.reward)))}`,'primary full','','aria-label="领取全部每日任务和航海成就奖励"'):'';
    display('tasks','航海任务',`<div class="tabs">${tabs}</div><div class="missionList">${rows}</div><p class="note center">${tab?'成就会一直保留，每项奖励可领取一次。':'每天按设备所在时区的零点更新。'}</p>`,{mark:'tasks',wide:true,hold,footer});
  }

  function highlights(r){
    const events=[],legend=S.area*9+8;
    if(r.complete)events.push(['chest','27 种伙伴全都到齐了！','poster','领取全家福','']);
    if(r.opened>=0)events.push(['island','解锁新海域 · '+areas[r.opened].name,'sail','去'+areas[r.opened].name,r.opened]);
    if(r.visitor&&!S.fish[legend])events.push(['star',species[legend].name+'来访，去深处找找它吧！','find','寻找传说伙伴',legend]);
    if(r.gift>=0)events.push([fleet[r.gift].art,'净海谢礼 · '+fleet[r.gift].name,'wardrobe','试穿新装扮',r.gift]);
    return events;
  }
  function milestone(r){
    return highlights(r).map(([img,text,key,label,id],i)=>i?
      action(key,art(img)+text+icon('next'),'milestone linkEvent',id,`aria-label="${text}，${label}"`):
      `<div class="milestone">${art(img)}${text}</div>`).join('');
  }
  function onward(r){
    const next=highlights(r)[0];if(next)return action(next[2],next[3],'soft',next[4]);
    if(B.countIn(S.area)===8){
      const missing=species.find(f=>f.area===S.area&&!S.fish[f.id]);
      if(missing.rarity===3&&S.clean[S.area]<2)return action('clean','去回收','soft',S.area);
      return action('find','寻找最后一种','soft',missing.id);
    }
    if(r.litter&&S.clean[S.area]<2)return action('clean','再回收一件','soft',S.area);
    if(r.fresh.length)return action('book','查看图鉴');
    return action('close','回海湾');
  }
  function showHaul(){
    const h=lastHaul,empty=h.all.length===0;
    const title=h.complete?'相册集齐啦！':empty?'下一竿再试试':h.fresh.length?'遇见新伙伴！':h.litter&&!h.photos?'海湾更干净了！':h.photos>=3?'满载而归！':'收竿啦！';
    const items=h.all.map((id,k)=>{
      const f=species[id],fresh=h.fresh.includes(id)&&h.all.indexOf(id)===k;
      const inside=`${fresh?'<em class="fresh">新</em>':''}${art(f?f.art:trash[-id-1])}<b>${f?f.name:names[-id-1]}</b>`;
      return f?action('snapshot',inside,'snapshot q'+f.rarity,id,`aria-label="查看${f.name}的档案"`):`<div class="snapshot qclean">${inside}</div>`;
    }).join('');
    const info=empty?'点一条鱼，泡泡钩就会跟着它走。':h.litter&&S.clean[S.area]<2?'再回收 1 件垃圾，传说伙伴就会来访':h.litter?`本次净海 ${h.litter} 件 · 三片海域共回收 ${B.cleanCount()} 件`:S.casts===1?'拍完就放归。下次试试点绿色标记，帮忙净海！':h.fresh.length&&B.unique()<13?`图鉴新增 ${h.fresh.length} 种 · 再发现 ${(B.unique()<5?5:13)-B.unique()} 种解锁下一片海`:`图鉴 ${B.unique()} / 27 · 伙伴们已游回大海`;
    const body=`<div class="haul">${empty?art('float','lonely'):`<div class="shots ${h.all.length>=5?'many':''}">${items}</div>`}
      ${empty?'':`<div class="earnings"><span>${h.photos?'拍照 '+h.photos+' 张':'净海奖励'}${h.bonus?`<small>连拍 +${h.bonus}</small>`:''}</span><strong>+ ${coin(h.income)}</strong></div>`}
      ${milestone(h)}${h.fresh.length&&!h.complete?`<button class="didYouKnow" data-action="snapshot" data-id="${h.fresh[0]}">${art('book')}<span>${notes[h.fresh[0]]}</span>${icon('next')}</button>`:''}<p class="note center">${info}</p></div>`;
    const footer=onward(h)+action('again','再抛一竿','primary');
    display('haul',title,body,{mark:empty?'':'camera',footer});
  }
  function showRace(){
    const body=`<div class="raceHero">${art('scene'+S.area,'scene')}${art('cup','trophy')}<div><span>${areas[S.area].name} · 最佳</span><b>${num(S.zoneBest[S.area])} <small>分</small></b><span>总纪录 ${num(S.best)} 分</span></div></div>
      <div class="rules"><p>${art('float')}<span>点鱼抛竿，按住海面可以连抛。左右拖动瞄准，每竿最多拍 4 张。</span></p>
      <p>${art('camera')}<span>每张 10 至 50 分，同一竿里每多拍一张，比上一张多加 5 分连拍奖。</span></p>
      <p>${art('star')}<span>拍到带海星的伙伴，额外 <b>+30 分</b>。回收垃圾也得 <b>30 分</b>。</span></p></div>
      <p class="note center">统一使用 1 级渔具和标准速度。得分后坚持到结束就能完成任务。</p>`;
    display('race','60 秒挑战',body,{footer:action('beginRace','开始挑战','primary full')});
  }
  function showTrialResult(){
    const t=lastTrial;
    const title=t.empty?'下次试试点鱼抛竿':!t.completed?'本次航程已结束':t.record?'刷新个人纪录！':t.localRecord?'海域新纪录！':'挑战完成！';
    const summary=t.completed?`完成 ${t.casts} 竿 · 命中海星 ${t.stars} 次，额外 +${30*t.stars} 分`:t.empty?'本次没有得分，不计入每日任务。':'已保留金币和图鉴，本局不计入纪录。';
    const body=`<div class="result"><div class="bigScore">${art('cup')}<div><strong>${num(t.score)} <small>分</small></strong><span>${areas[S.area].name} ${num(S.zoneBest[S.area])} · 总纪录 ${num(S.best)}</span></div></div>
      <div class="stats"><div><b>${t.photos}</b>拍照</div><div><b>${t.litter}</b>回收</div><div><b>${t.fresh.length}</b>新发现</div><div><b>${coin(t.income)}</b>金币</div></div>
      ${milestone(t)}<p class="note center">${summary}</p>
      ${t.completed?action('scorecard',icon('download')+'生成成绩卡','scoreLink'):''}</div>`;
    display('trialResult',title,body,{footer:onward(t)+action('beginRace','再来一局','primary')});
  }
  function pause(){
    if(panel.open||!sea||(!trial&&!sea.isActive))return;
    Sounds.pause(true);
    const summary=trial?`还剩 ${Math.ceil(trial.remaining)} 秒 · ${trial.score} 分`:`已拍 ${sea.photos} 张 · 收线时也能拍照`;
    display('pause','歇一会儿',`<div class="break">${art(fleet[S.outfit].art)}<p>${summary}</p></div>`,{footer:action('quit',trial?'结束挑战':'结束本竿')+action('close','继续','primary')});
  }
  function quit(){
    hide();if(trial){endTrial(false);return}
    if(sea.isActive){
      sea.phase='idle';sea.particles.length=0;sea.focus=null;notify('land',sea.items.slice());sea.render();
    }
  }
  function storageNotice(){
    const issue=B.storageIssue();
    if(!issue)return;
    toast(issue==='protected'?'原存档无法识别，已保留。本次进度请在设置中导出。':
      '无法保存当前进度，离开前请在设置中导出存档。',5300);
  }
  function settings(hold=false){
    const issue=B.storageIssue();
    const status={protected:'已保留无法识别的原存档。本次进度只在当前页面，离开前请导出。',
      blocked:'当前浏览器未允许本地存储，请在离开前导出存档。',
      write:'进度未写入，可能是存储空间不足。离开前请导出存档。'}[issue]||'进度自动保存在当前浏览器。换设备前可先导出存档。';
    const switches=[['sound','游戏声音','控制全部音效和音乐'],['music','海风小调','轻柔的背景音乐'],['slow','慢速垂钓','鱼群和浮漂慢一点，方便瞄准'],['quick','快速结算','普通收获只显示小提示，新发现仍会展示'],['calm','减少动态','减少粒子效果和待机动画']];
    const list=switches.map(([k,label,desc])=>`<button class="pref" data-action="toggle" data-id="${k}" role="switch" aria-checked="${S[k]}"><span><b>${label}</b><small>${desc}</small></span><i></i></button>`).join('');
    display('settings','玩法与设置',`<div class="how"><p><b>点鱼</b> 自动跟随，途中再点可以换目标。左右拖动可自由瞄准，碰到伙伴就会拍照放归。也可以直接按「抛竿」。</p><p>回收绿色标记的垃圾，每件奖励 18 金币。各海域回收 2 件会引来传说伙伴，累计 12 件解锁海龟装。发现 5 种和 13 种伙伴就能去新海域。</p>
      <div class="keys"><kbd>空格</kbd> 抛竿 / 收线　<kbd>←</kbd> <kbd>→</kbd> 移动　<kbd>P</kbd> 暂停</div></div>
      <div class="switches">${list}</div>
      <div class="saveInfo"><b>航海记录</b><span>抛竿 ${num(S.casts)} 次 · 拍照 ${num(sum(S.fish))} 张 · 净海 ${num(B.cleanCount())} 件</span></div>
      <p class="note" id="saveNote">${status}</p>
      ${issue==='protected'?action('exportOriginal','备份无法识别的原存档','soft full'):''}
      <div class="fileButtons">${action('export',icon('download')+'导出存档')+action('import','导入存档')}<input id="saveFile" type="file" accept=".json,application/json" hidden></div>`,{hold});
  }
  function download(url,filename){
    const a=document.createElement('a');a.download=filename;a.href=url;document.body.append(a);a.click();a.remove();
  }
  function exportSave(original=false){
    B.checkDay();const text=original?B.protectedCopy():JSON.stringify(S,null,2);
    if(text===null)return;
    const url=URL.createObjectURL(new Blob([text],{type:'application/json'}));
    download(url,(original?'摸鱼假日-原存档-':'摸鱼假日-航海存档-')+B.today()+'.json');setTimeout(()=>URL.revokeObjectURL(url),30000);
  }
  async function readSave(file){
    if(!file)return;
    try{
      if(file.size>262144)throw Error();
      const data=JSON.parse((await file.text()).replace(/^\uFEFF/,''));
      if(mode!=='settings')return;
      if(!B.validSave(data))throw Error();pendingImport=data;
      const stats=v=>`图鉴 ${v.fish.filter(Boolean).length} / 27 · 金币 ${num(v.coins)} · 抛竿 ${num(v.casts)} 次`;
      const warning=B.storageIssue()==='protected'?'导入会覆盖无法识别的原存档和当前进度。可先返回备份。':'导入会覆盖当前进度和声音设置。可以先返回导出一份备份。';
      display('import','确认导入存档',`<div class="importInfo"><b>当前进度</b><p>${stats(S)}</p><b>文件里的进度</b><p>${stats(data)}</p><p class="note">${warning}</p></div>`,{backTo:'settings',footer:action('back','取消')+action('confirmImport','确认覆盖','primary')});
    }catch{if(mode==='settings')toast('无法识别这份存档，请选择本游戏导出的 JSON 文件。',3400)}
  }
  function pictureActions(key,label,filename,id=''){
    let share='';
    try{
      if(navigator.share&&navigator.canShare?.({files:[new File(['x'],filename,{type:'image/png'})]})){
        share=action('shareImage',icon('share')+'分享图片');
      }
    }catch{/* Download and long press still work without a share sheet. */}
    return share+action(key,icon('download')+label,share?'primary':'primary full',id,`data-filename="${filename}"`);
  }
  async function shareImage(button){
    const image=$('postImage'),filename=sheet.querySelector('[data-filename]')?.dataset.filename;
    if(!image||!filename)return;
    button.disabled=true;
    try{
      // Create the File only for this gesture, before the browser's user activation expires.
      const raw=atob(image.src.slice(image.src.indexOf(',')+1)),bytes=new Uint8Array(raw.length);
      for(let i=0;i<raw.length;i++)bytes[i]=raw.charCodeAt(i);
      const file=new File([bytes],filename,{type:'image/png'});
      await navigator.share({files:[file]});
    }catch(e){
      if(e?.name!=='AbortError'&&button.isConnected)toast('可以先保存图片，再从相册分享。',3000);
    }finally{button.disabled=false}
  }
  async function postcard(id){
    if(!S.fish[id])return;
    const f=species[id];
    const url=await window.makePostcard(images,id);
    if(mode!=='detail'||detailID!==id)return;
    display('postcard','海风明信片',`<img class="postcardPreview" id="postImage" alt="${f.name}的海风明信片" src="${url}"><p class="note center">可保存为高清图片，手机也可以长按图片保存。</p>`,{backTo:'detail',footer:pictureActions('downloadCard','保存图片',`摸鱼假日-${f.name}-${B.today()}.png`,id)});
  }
  async function scorecard(){
    const run=lastTrial;
    if(!run?.completed||mode!=='trialResult')return;
    const url=await window.makePostcard(images,'score',run);
    if(mode!=='trialResult'||lastTrial!==run)return;
    display('postcard','挑战成绩卡',`<img class="postcardPreview" id="postImage" alt="${areas[run.zone].name} 60 秒挑战，${run.score} 分，拍照 ${run.photos} 张，回收 ${run.litter} 件" src="${url}"><p class="note center">这张卡只在本次结算时生成。可长按图片保存。</p>`,{backTo:'trialResult',footer:pictureActions('downloadScore','保存成绩卡',`摸鱼假日-${areas[run.zone].name}-${run.score}分-${run.date}.png`)});
  }
  async function poster(){
    if(B.unique()!==27)return;
    const origin=mode,url=await window.makePostcard(images,'all');
    if(mode!==origin)return;
    display('poster','海洋伙伴全家福',`<img class="postcardPreview" id="postImage" alt="三片海域中所有 27 种伙伴和我的航海记录" src="${url}"><p class="note center">集齐 27 种伙伴！以后也能从图鉴里保存全家福。</p>`,{backTo:origin,footer:pictureActions('downloadPoster','保存全家福',`摸鱼假日-海洋伙伴全家福-${B.today()}.png`)});
  }
  function handleAction(button){
    const key=button.dataset.action,value=button.dataset.id,n=Number(value);
    if(!sea||button.disabled)return;
    // Re-check before accepting an old price, reward or import confirmation.
    const change=syncProgress();
    if(change&&(!button.isConnected||change==='reset'&&key!=='sound'))return;
    if(['claim','claimAll'].includes(key)&&rollDay())return;
    Sounds.activate();if(!['cast','again','reel','sound','buy','claim','claimAll','equip','beginRace','guess'].includes(key))Sounds.fx('tap');
    switch(key){
      case 'cast':cast();break;
      case 'again':hide();cast();break;
      case 'reel':if(trial&&!sea.isActive)cast();else sea.reel();break;
      case 'sound':S.sound=!S.sound;B.save();Sounds.configure();Sounds.fx('tap');refresh();break;
      case 'settings':settings();break;
      case 'toggle':S[value]=!S[value];if(value==='music'&&S.music)S.sound=true;
        B.save();Sounds.configure();refresh();settings(true);break;
      case 'map':openMap();break;
      case 'sail':newArea(n);break;
      case 'clean':newArea(n,-1);break;
      case 'book':openBook();break;
      case 'bookTab':openBook(n);break;
      case 'quiz':startQuiz(n);break;
      case 'guess':guess(n);break;
      case 'nextQuiz':if(quiz?.questions[quiz.index]?.pick!=null){if(quiz.index===4)quizResult();else{quiz.index++;quizQuestion()}}break;
      case 'quizDetail':detail(n,'quizResult');break;
      case 'backBook':openBook(S.area);break;
      case 'detail':detail(n);break;
      case 'snapshot':detail(n,'haul');break;
      case 'find':newArea(species[n].area,n);break;
      case 'postcard':postcard(n).catch(()=>toast('图片未能生成，请重新打开档案试试。'));break;
      case 'poster':poster().catch(()=>toast('图片未能生成，请从图鉴中再试一次。'));break;
      case 'scorecard':scorecard().catch(()=>toast('图片未能生成，请再试一次。'));break;
      case 'shareImage':shareImage(button);break;
      case 'downloadCard':case 'downloadScore':case 'downloadPoster':download($('postImage').src,button.dataset.filename);break;
      case 'shop':shop(false,0,S.outfit);break;
      case 'shopTab':shop(false,n,S.outfit);break;
      case 'wardrobe':shop(false,1,n);break;
      case 'tryBoat':shop(true,1,n);break;
      case 'equip':if(B.equip(n)){Sounds.fx('reward');refresh();sea.render();shop(true,1,n);toast('已换上'+fleet[n].name)}break;
      case 'buy':if(B.buy(n)){Sounds.fx('reward');refresh();shop(true);toast(gear[n].name+'升级成功！')}
        else{Sounds.fx('tap');toast(`还差 ${gear[n].cost[S.gear[n]]-S.coins} 枚金币，去拍照或领取任务奖励吧`)}break;
      case 'tasks':tasks();break;
      case 'taskTab':tasks(n);break;
      case 'claimAll':case 'claim':{
        const earned=key==='claimAll'?B.claimAll():B.claim(taskTab,n);refresh();tasks(taskTab,true);
        if(earned){Sounds.fx('reward');toast(`获得 ${earned} 枚金币`)}else toast('任务进度已更新');break
      }
      case 'race':showRace();break;
      case 'beginRace':startTrial();break;
      case 'pause':pause();break;
      case 'quit':quit();break;
      case 'export':exportSave();break;
      case 'exportOriginal':exportSave(true);break;
      case 'import':$('saveFile').click();break;
      case 'confirmImport':if(pendingImport){const ok=B.replace(pendingImport);Sounds.configure();hide();sea.reset(S.area);setScene('idle');refresh();sea.render();toast(ok?'存档已导入':'本次已载入，离开前请再次导出存档')}break;
      case 'back':goBack();break;
      case 'close':hide();break;
    }
  }

  function steerKeys(){sea.key(Number(arrows.has('ArrowRight')||arrows.has('KeyD'))-Number(arrows.has('ArrowLeft')||arrows.has('KeyA')))}
  function bind(){
    window.addEventListener('bay-storage',()=>{
      if(mode==='settings')settings(true);
      storageNotice();
    });
    window.addEventListener('storage',()=>syncProgress());
    window.addEventListener('focus',()=>{syncProgress();rollDay()});
    window.addEventListener('bay-conflict',()=>{
      syncProgress();toast('已同步其他页面的记录，请重试刚才的操作。',4100);
    });
    document.addEventListener('pointerdown',()=>{tabNavigation=false},{capture:true,passive:true});
    document.addEventListener('click',e=>{
      const btn=e.target.closest('button[data-action]');if(btn)handleAction(btn);
    });
    let backdrop=false;
    panel.addEventListener('pointerdown',e=>{backdrop=e.target===panel});
    panel.addEventListener('click',e=>{if(backdrop&&e.target===panel)hide();backdrop=false});
    panel.addEventListener('cancel',e=>{e.preventDefault();goBack()});
    panel.addEventListener('change',e=>{if(e.target.id==='saveFile'){readSave(e.target.files[0]);e.target.value=''}});
    canvas.addEventListener('pointerdown',e=>{
      if(point||e.button!==0||panel.open||!sea||!e.isPrimary)return;
      const x=e.clientX,y=e.clientY;
      if(!sea.isActive&&y<sea.line-8)return;
      e.preventDefault();if(document.activeElement instanceof HTMLButtonElement)document.activeElement.blur();
      Sounds.activate();point={x,y,start:x,id:e.pointerId,dragging:false};canvas.setPointerCapture(e.pointerId);
      if(!sea.isActive||sea.phase==='finish')cast(point);
      else if(!sea.retarget(x,y))sea.steer(x);
    });
    canvas.addEventListener('pointermove',e=>{
      if(panel.open||!sea)return;
      if(!point){
        if(!sea.isActive&&e.pointerType==='mouse')canvas.style.cursor=e.clientY<sea.line-8?'default':sea.hit(e.clientX,e.clientY)?'pointer':'crosshair';
        return;
      }
      if(e.pointerId!==point.id)return;
      point.x=e.clientX;point.y=e.clientY;if(Math.abs(point.x-point.start)>(e.pointerType==='touch'?9:5))point.dragging=true;
      if(point.dragging)sea.steer(point.x);
    });
    const up=e=>{
      if(point?.id!==e.pointerId)return;
      if(trial?.queued===point){
        if(e.type==='pointerup'){point.x=e.clientX;point.y=e.clientY}
        else trial.queued=null;
      }
      point=null;
    };
    ['pointerup','pointercancel','lostpointercapture'].forEach(k=>canvas.addEventListener(k,up));
    canvas.addEventListener('contextmenu',e=>e.preventDefault());
    window.addEventListener('keydown',e=>{
      if(!sea||e.ctrlKey||e.altKey||e.metaKey)return;
      const key=e.code;
      if(key==='Tab')tabNavigation=true;
      if(panel.open){
        if(key==='KeyP'&&mode==='pause'&&!e.repeat){e.preventDefault();hide()}
        if(key==='Space'&&mode==='haul'&&!e.repeat&&document.activeElement===$('panelTitle')){e.preventDefault();hide();cast()}
        return;
      }
      if(key==='Space'&&tabNavigation&&e.target instanceof HTMLButtonElement)return;
      if(['Space','ArrowLeft','ArrowRight','KeyA','KeyD','KeyP','Escape'].includes(key))e.preventDefault();else return;
      if(e.repeat)return;tabNavigation=false;Sounds.activate();
      if(key==='KeyP'||key==='Escape'){if(sea.isActive||trial)pause();else if(key==='KeyP')settings();return}
      if(key==='Space'){
        if(sea.phase==='sink')sea.reel();else cast();return;
      }
      if(!sea.isActive)cast();arrows.add(key);steerKeys();
    });
    window.addEventListener('keyup',e=>{
      if(arrows.delete(e.code))steerKeys();
    });
    function resize(){
      // Drop stale screen coordinates before the next game tick, without interrupting a cast in flight.
      if((point||trial?.queued?.id!=null)&&((sea.w>sea.h)!==(game.clientWidth>game.clientHeight)||
          Math.abs(sea.w-game.clientWidth)>sea.w*.2))cancelControls();
      cancelAnimationFrame(resizeRAF);resizeRAF=requestAnimationFrame(()=>{sea.resize();sea.render()});
    }
    window.addEventListener('resize',resize);window.visualViewport?.addEventListener('resize',resize);
    if(window.ResizeObserver)new ResizeObserver(resize).observe($('game'));
    window.addEventListener('blur',()=>{cancelControls();if(trial||sea.isActive)pause()});
    document.addEventListener('visibilitychange',()=>{
      last=performance.now();
      if(document.hidden){cancelControls();if(trial||sea.isActive)pause();Sounds.pause(true)}
      else{syncProgress();Sounds.pause(mode==='pause');refresh();refreshQuizBest();if(mode==='tasks')tasks(taskTab,true)}
    });
    window.addEventListener('pageshow',()=>{last=performance.now();syncProgress()});
  }
  async function init(){
    if(!A||!notes||notes.length!==species.length||window.HOLIDAY_CLUES?.length!==species.length)throw new Error('插画或图鉴文件不完整');
    document.querySelectorAll('[data-art]').forEach(el=>{el.src=A[el.dataset.art]});
    await Promise.all(Object.entries(A).map(([key,url])=>new Promise((resolve,reject)=>{
      const im=images[key]=new Image();im.onload=resolve;im.onerror=()=>reject(new Error('插画未读入 '+key));im.src=url;
    })));
    sea=new Ocean(images,notify);refresh();setScene('idle');sea.render();
    if(!$('seaArt').complete)await new Promise((resolve,reject)=>{$('seaArt').onload=resolve;$('seaArt').onerror=reject});
    if(!$('seaArt').naturalWidth)throw Error('未找到海景文件');
    $('seaArt').onload=()=>sea.render();$('seaArt').onerror=()=>toast('缺少海景图片，请确认 assets 文件夹完整');
    bind();$('startUp').hidden=true;syncProgress();
    document.fonts?.ready.then(()=>{sea.resize();sea.render()});
    if(!B.save())storageNotice();
    requestAnimationFrame(frame);
  }
  init().catch(err=>{console.error(err);$('startUp').innerHTML='<span>没能加载海湾，请检查游戏文件是否完整。</span><button class="gold" onclick="location.reload()">重新加载</button>'});
})();
