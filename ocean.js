/* The canvas only owns the sea, skiff, creatures and physics. All menus are HTML. */
(() => {
  'use strict';
  const {areas,species,state}=Bay, TAU=Math.PI*2;
  const clamp=(v,min,max)=>Math.max(min,Math.min(max,v));
  const lerp=(a,b,t)=>a+(b-a)*t;
  const smooth=x=>x*x*(3-2*x);
  const unit=(n,s)=>{const v=Math.sin(n*76.7+s*129.3)*16441.93;return v-Math.floor(v)};
  const trash=['bottle','can','boot'];
  function circle(c,x,y,r,fill,stroke,width=1){
    c.beginPath();c.arc(x,y,Math.max(0,r),0,TAU);
    if(fill){c.fillStyle=fill;c.fill()}if(stroke){c.lineWidth=width;c.strokeStyle=stroke;c.stroke()}
  }
  function star(c,x,y,r,shade='#fff'){
    c.beginPath();c.moveTo(x,y-r);c.quadraticCurveTo(x+.12*r,y-.12*r,x+.78*r,y);
    c.quadraticCurveTo(x+.12*r,y+.12*r,x,y+r);c.quadraticCurveTo(x-.12*r,y+.12*r,x-.78*r,y);
    c.quadraticCurveTo(x-.12*r,y-.12*r,x,y-r);c.fillStyle=shade;c.fill();
  }
  const sprite=(id)=>id<0?trash[-id-1]:'f'+id;
  class Ocean {
    constructor(images,notify){
      this.canvas=document.getElementById('ocean');this.background=document.getElementById('seaArt');
      this.ctx=this.canvas.getContext('2d');this.art=images;this.notify=notify;
      this.time=0;this.wave=0;this.phase='idle';this.zone=state.area;this.items=[];this.objects=[];this.particles=[];
      this.aimKey=0;this.pointer=null;this.race=false;this.serial=0;this.bg='';this.target=null;
      this.resize();this.reset(state.area);
    }
    resize(){
      const box=this.canvas.getBoundingClientRect(),w=this.w=box.width||innerWidth,h=this.h=box.height||innerHeight;
      const d=this.dpr=Math.min(devicePixelRatio||1,2,Math.sqrt(4400000/(w*h)));
      const pixelW=Math.round(w*d),pixelH=Math.round(h*d);
      if(this.canvas.width!==pixelW)this.canvas.width=pixelW;
      if(this.canvas.height!==pixelH)this.canvas.height=pixelH;
      this.ctx.setTransform(d,0,0,d,0,0);
      this.ctx.imageSmoothingEnabled=true;this.ctx.lineCap='round';this.ctx.lineJoin='round';
      this.tall=w/h<.88;this.narrow=w/h<1.11;this.compact=h<545;
      this.scale=clamp(Math.min(1.5*w,h)/840,.52,1.62);this.measureControls();
      this.updateScene();
      if(this.objects.length&&this.phase==='idle' && this.layoutNarrow!==this.narrow)this.populate();
      else if(this.objects.length)this.place();
    }
    updateScene(){
      const {tall,w,h,zone}=this,sea=areas[zone];
      const name=sea.bg+(tall?'-tall':'');
      if(name!==this.bg){
        this.bg=name;this.background.src=window.HOLIDAY_BACKGROUNDS[name];
        HolidayArt.current();
        document.getElementById('game').dataset.sea=zone;
      }
      this.line=sea.line[tall?1:0]*h;
      this.fitTitle();
      const padding=parseFloat(getComputedStyle(document.getElementById('game')).paddingBottom)||0;
      this.floor=h-Math.min(h*.192,(this.compact?48:Math.max(65,78*this.scale))+padding);
      this.voyage=this.floor-this.line;
      this.u=Math.min(h*.112,w*(this.narrow?.174:.085));
      this.radius=clamp(this.u*.244,14,34);
      this.boatPosition();
    }
    fitTitle(){
      // Use real label widths (including font and the coin total) and protect the skipper's hat.
      const {w,h,tall,line}=this,el=id=>document.getElementById(id),title=el('wordmark');
      const game=el('game'),active=game.classList.contains('active');
      if(active)game.classList.add('measuring');
      title.removeAttribute('style');
      const gap=clamp(h*.012,5,12),ratio=(title.naturalHeight/title.naturalWidth||.31)+.035;
      const mid=w/2,width=title.offsetWidth,base=title.getBoundingClientRect();
      const left=el('location').getBoundingClientRect().right+gap,right=el('wallet').getBoundingClientRect().left-gap;
      const free=Math.min(right-left,2*(right-mid+w*.047),2*(mid-left+w*.047));
      const stacked=tall||free<width*.77;
      let x=base.left+base.width/2,y=parseFloat(getComputedStyle(title).top),dw=width;
      if(stacked){
        y=Math.max(el('hud').getBoundingClientRect().bottom+gap+width*.0175,tall?y:0);
      }else{
        dw=Math.min(dw,free);
        x=clamp(x,left+dw/2,right-dw/2);
        y=Math.max(y,parseFloat(getComputedStyle(game).paddingTop)+dw*.0175);
      }
      const boat=Math.min(h*(tall?.272:.352),w*(tall?.555:.303));
      const minWidth=Math.min(dw,w*.34,h*(tall?.206:.19));
      const usable=line-gap-y;
      this.boatW=clamp((usable-minWidth*ratio)/.598,boat*.68,boat);
      dw=Math.min(dw,Math.max(1,(usable-this.boatW*.598)/ratio));
      // A short split-screen can leave less than a line of sky below the HUD.
      if(dw<60){
        const freeTop=parseFloat(getComputedStyle(game).paddingTop)+3;
        const inRow=Math.min(width,right-left,(line-gap-freeTop-this.boatW*.598)/ratio);
        if(inRow>=60){
          dw=inRow;x=clamp(mid,left+dw/2,right-dw/2);y=freeTop;
        }else{
          title.style.visibility='hidden';
          this.boatW=clamp(usable/.598,boat*.68,boat);
        }
      }
      this.boatH=this.boatW*.623;
      title.style.width=dw+'px';title.style.left=x+'px';title.style.top=y+'px';
      if(active)game.classList.remove('measuring');
    }
    reset(zone=this.zone,race=false,find=null){
      this.zone=zone;this.race=race;this.target=find;this.phase='idle';this.age=0;this.items=[];this.particles=[];
      this.pointer=null;this.aimKey=0;this.serial=0;this.wave=0;this.depth=0;this.config=Bay.settings(race);this.focus=null;
      this.updateScene();this.populate();
    }
    populate(){
      // Evenly spaced lanes leave small pockets between groups. All positions are normalized for rotation.
      const {zone,narrow,race}=this;const off=zone*9,visitor=state.clean[zone]>=2;this.layoutNarrow=narrow;
      const clean=-1-((state.clean[zone]+zone)%3);
      const layout=narrow?[
        [[.23,0],[.76,2]],[[.142,1],[.494,3],[.845,clean]],[[.24,4],[.78,5]],[[.26,6],[.78,visitor?8:7]]
      ]:[
        [[.092,1],[.363,0],[.648,2],[.924,1]],[[.202,3],[.477,4],[.755,5]],
        [[.09,5],[.354,6],[.607,4],[.864,clean]],[[.208,2],[.516,7],[.805,visitor?8:3]]
      ];
      if(visitor&&narrow)layout[3][0][1]=this.deepGuest();
      // Put the guide on a specific sprite. A species may have more than one individual.
      let guide=null;
      if(this.target<0){
        guide=layout[narrow?1:2].at(-1);this.target=guide[1];
        const middle=layout[narrow?1:2][1];[guide[1],middle[1]]=[middle[1],guide[1]];guide=middle;
      }
      if(this.target!==null&&this.target>=off&&this.target<off+9&&(visitor||this.target%9!==8)){
        const idx=this.target%9,row=narrow&&idx===1?1:idx<3?0:idx<4?1:idx<=5?(narrow?2:1):3;
        const candidates=layout[row];
        guide=candidates[narrow?(idx===1?0:row===1||idx===8?1:0):1];
        const prior=candidates.find(v=>v[1]===idx)||layout.flat().find(v=>v[1]===idx);
        if(prior)prior[1]=guide[1];
        guide[1]=idx;
      }
      this.objects=[];
      for(let row=0;row<4;row++){
        const entries=layout[row],dir=[1,-1,1,-1][row];
        entries.forEach(([nx,i],col)=>{
          const id=i>=0?i+off:i,seed=row*7+col+1;
          const obj={id,nx,row,col,dir,seed,phase:unit(seed,18)*TAU,caught:false,fade:1,
            v:(narrow?[.066,.058,.072,.049]:[.036,.03,.039,.026])[row],
            amp:.93+unit(seed,5)*.16,tag:false};
          obj.tag=entries[col]===guide;
          obj.anchor=nx;obj.drifting=!race&&entries.some(pair=>pair[1]<0);
          this.objects.push(obj);
        });
      }
      this.place();this.markStar();
    }
    deepGuest(){
      const i=this.zone*9+6;
      if(!this.race&&!!state.fish[i]!==!!state.fish[i+1])return state.fish[i]?7:6;
      return 6+state.casts%2;
    }
    markStar(){
      this.prize=null;
      if(!this.race)return;
      const visible=this.objects.filter(a=>a.id>=0&&!a.caught&&a.x>.04*this.w&&a.x<.96*this.w);
      const mid=visible.filter(a=>a.x>.17*this.w&&a.x<.83*this.w&&a.row>0);
      const offers=mid.length?mid:visible;
      if(offers.length)this.prize=offers[(this.serial*5+this.zone+Math.floor(this.serial/2))%offers.length];
    }
    prepare(){
      this.focus=null;this.items=[];
      if(this.layoutNarrow!==this.narrow){this.populate();return}
      // The floating debris rides a gentle cross-current. A recovered item is replaced in a new gap.
      const debris=this.objects.find(a=>a.id<0);
      if(debris?.caught&&!this.race){
        const lane=this.objects.filter(b=>b.row===debris.row&&b!==debris);
        const beside=lane[(this.serial+this.zone)%lane.length];
        [debris.id,beside.id]=[beside.id,debris.id];beside.caught=true;
      }
      // Change the school only after landing. A tap always follows the fish actually on screen.
      for(const a of this.objects){
        const was=a.id;
        if(a.id<0)a.id=-1-((state.clean[this.zone]+this.zone)%3);
        if(a.row===3&&state.clean[this.zone]>=2){
          if(a.col===(this.narrow?1:2))a.id=this.zone*9+8;
          else if(this.narrow&&a.col===0)a.id=this.zone*9+this.deepGuest();
          else if(!this.narrow)a.id=this.zone*9+(a.col===1?7:6);
        }
        if(!a.caught&&!this.race&&(a.x<.025*this.w||a.x>.975*this.w)){
          const i=a.id%9;
          if(i>=0&&i<=5&&this.objects.some(b=>b!==a&&b.id===a.id)){
            const base=i<3?0:3;
            const others=[0,1,2].map(k=>base+(i+this.serial+k)%3+this.zone*9);
            a.id=others.find(j=>!this.objects.some(b=>b.row===a.row&&b.id===j))??a.id;
          }
        }
        if(a.caught||was!==a.id){a.caught=false;a.fade=.12}
      }
      this.place();this.markStar();
    }
    measureControls(){
      const home=document.getElementById('game'),active=home.classList.contains('active');
      if(active)home.classList.add('measuring');
      const top=Math.min(document.getElementById('castArea').getBoundingClientRect().top,document.getElementById('dock').getBoundingClientRect().top);
      if(active)home.classList.remove('measuring');
      this.margin=Math.max(0,this.h-top);
    }
    place(){
      const {w,h,u,wave,narrow,line}=this;
      if(this.margin==null)this.measureControls();
      const room=h-this.margin-line;
      const compact=clamp((115-room)/55,0,1);
      const ceiling=line+lerp(Math.max(24,u*.67),14,compact);
      const bottom=Math.max(ceiling+30,h-this.margin-lerp(u*.54+Math.max(5,h*.01),11,compact));
      const pitch=this.pitch=(bottom-ceiling)/3;
      for(const a of this.objects){
        const {id,phase,row}=a,kind=species[id],im=this.art[sprite(id)];
        const size=u*(kind?kind.size:.64)*a.amp*(narrow?.92:1);
        const aspect=im.naturalHeight/im.naturalWidth;
        a.width=Math.min(size,(pitch*(id%9===8?1.06:.91+.11*compact))/aspect);
        a.height=a.width*aspect;
        const sway=Math.sin(wave*.75+phase)*.093+(unit(a.seed,71)-.5)*.22;
        a.y=ceiling+(row+sway*(row===3?.54:.79)*(1-.65*compact))*pitch;
        a.x=(a.nx+Math.sin(phase+wave*.44)*.014)*w;
        a.tilt=Math.sin(wave*1.5+phase)*(id<0?.21:.062);
      }
    }
    boatPosition(){
      const {w,line,boatW:b,boatH:bh,wave:t}=this;
      const x=w*.5-b*.074+Math.sin(t*.63)*b*.009,y=line-bh*.458+Math.sin(t*1.44)*bh*.014;
      const tilt=Math.sin(t*1.12+.5)*.019+(this.phase==='launch'?Math.sin(this.age/.43*Math.PI)*.052:0);
      this.boat={x,y,tilt};
      const dx=b*[.482,.480,.480,.480,.480][state.outfit],dy=-bh*[.31,.317,.305,.305,.293][state.outfit];
      this.eye={x:x+dx*Math.cos(tilt)-dy*Math.sin(tilt),y:y+dx*Math.sin(tilt)+dy*Math.cos(tilt)};
    }
    get isActive(){return this.phase!=='idle'}
    get photos(){return this.items.reduce((n,id)=>n+(id>=0?1:0),0)}
    get reach(){return this.radius*(this.config?.reach||1)}
    get starSize(){return clamp(34*this.scale,23,54)}
    get recycleSize(){return clamp(this.scale*11,7.6,15)}
    emblem(a){
      // Move the marker beside its owner before it can cover the next lane.
      if(this.pitch<24){
        const r=a.id<0?this.recycleSize:this.starSize*.47;
        return {x:a.width*.39+r*.68,y:-a.height*.09,r};
      }
      return a.id<0?{x:a.width*.396,y:-a.height*.37,r:this.recycleSize}:
        {x:a.width*.24+this.starSize*.22,y:-a.height*.46-this.starSize*.04,r:this.starSize*.47};
    }
    hit(x,y){
      // Give the visible badge priority. Its touch padding must yield to a nearby fish.
      let visible=null,nearest=Infinity,badge=null,edge=Infinity,best=null,min=3;
      for(const a of this.objects){
        if(a.caught)continue;
        if(a===this.prize||a.id<0){
          const mark=this.emblem(a),distance=Math.hypot(x-a.x-mark.x,y-a.y-mark.y),d=distance-mark.r;
          // On a short landscape screen, two badges can overlap. Aim at the nearer center.
          if(d<=1.25&&distance<nearest){visible=a;nearest=distance}
          if(d<edge&&d<=Math.max(6,mark.r*.36)){edge=d;badge=a}
        }
        const dist=Math.hypot((x-a.x)/(a.width*.46+10),(y-a.y)/(a.height*.46+10));
        if(dist<=1.16&&dist<min){best=a;min=dist}
      }
      if(this.pitch<24&&min<.27&&nearest>4)return best;
      return visible||(min<.72?best:badge||best);
    }
    retarget(x,y){
      if(!this.isActive||this.phase==='finish')return false;
      const target=this.hit(x,y);
      if(!target||target.id>=0&&this.photos>=this.config.slots)return false;
      if(this.phase==='rise'&&target.y>this.line+this.depth*this.voyage+target.height*.43+this.reach)return false;
      this.aimKey=0;this.focus=target;this.pointer=target.x/this.w;
      return true;
    }
    steer(px){
      if(!this.isActive||this.phase==='finish')return;
      this.focus=null;this.pointer=clamp(px/this.w,.017,.983);
    }
    key(dir){this.aimKey=dir;if(dir){this.focus=null;this.pointer=null}}
    suggest(){
      const w=this.w,seen=state.fish;
      const pool=this.objects.filter(a=>a.x>.026*w&&a.x<.974*w&&!a.caught);
      const debris=pool.find(a=>a.id<0),near=a=>Math.abs(a.x/w-.5)+a.row*.025;
      if(state.casts===0){const first=pool.find(a=>a.id===0);if(first)return first}
      const fresh=pool.filter(a=>a.id>=0&&!seen[a.id]).sort((a,b)=>near(a)-near(b));
      // Rotate easy automatic shots between discovery, clean-up and familiar faces.
      if(debris&&((state.clean[this.zone]<2&&(!fresh.length||state.casts%3===2))||
        (!fresh.length&&state.casts%3===2)))return debris;
      if(fresh.length)return fresh[0];
      const fav=pool.filter(a=>a.id>=0).sort((a,b)=>seen[a.id]-seen[b.id]||near(a)-near(b));
      return fav[0]||debris;
    }
    begin(x,y){
      if(this.isActive)return false;
      this.config=Bay.settings(this.race);
      const w=this.w;let lock=null;
      if(typeof x==='number')lock=this.hit(x,y);
      else {
        lock=this.objects.find(a=>a.tag&&a.x>0&&a.x<w);
        if(!lock&&!this.race)lock=this.suggest();
      }
      // A guide is for one cast only. Steer away or reel early to release it.
      this.objects.forEach(a=>a.tag=false);this.target=null;
      this.focus=lock;this.pointer=clamp((lock?.x??x??w*.525)/w,.024,.976);
      this.nx=clamp(this.eye.x/w+.013,.03,.97);this.depth=0;this.age=0;this.items=[];this.phase='launch';
      this.aimKey=0;this.serial++;Sounds.fx('cast');this.notify('launch');return true;
    }
    reel(auto=false){
      if(this.phase!=='sink')return;
      this.phase='rise';this.age=0;if(!auto)this.focus=null;Sounds.fx('lift');this.notify('rise');
    }
    advance(dt){
      this.time+=dt;this.age+=dt;
      const calm=state.calm,pace=this.race?1.22:state.slow?.62:1;
      const swim=dt*pace*(this.phase==='idle'&&calm?.15:1);
      this.wave+=swim;
      const waitRow=this.phase!=='idle'?-1:this.race?this.prize?.row:this.target!==null?this.objects.find(a=>a.tag)?.row:-1;
      // Keep the first automatic subject in sight even if the player watches the bay for a while.
      const welcome=this.phase==='idle'&&!this.race&&this.target===null&&this.zone===0&&state.casts===0;
      const f=this.focus;
      const tether=f&&((f.dir>0&&f.nx>=.938)||(f.dir<0&&f.nx<=.062));
      for(const a of this.objects){
        if(welcome&&a.row===0){
          a.nx=a.anchor+Math.sin(this.wave*.65)*(this.narrow?.09:.025);
        }else if(a.drifting){
          a.nx=a.anchor+Math.sin(this.wave*.55+a.phase)*.035;
        }else if(a.row!==waitRow&&!(tether&&a.row===f.row)){
          const current=1+.18*Math.sin(this.wave*.8+a.row*2.3);
          a.nx+=a.dir*a.v*swim*current;
        }
        if(a===f)a.nx=clamp(a.nx,.035,.965);
        if(a.nx>1.112)a.nx-=1.224;if(a.nx<-.112)a.nx+=1.224;
        a.fade=Math.min(1,a.fade+dt*4);
      }
      this.place();this.boatPosition();
      if(this.isActive)this.physics(dt);
      for(let i=this.particles.length-1;i>=0;i--){
        const p=this.particles[i];p.life-=dt;if(p.life<=0){this.particles.splice(i,1);continue}
        p.x+=p.vx*dt;p.y+=p.vy*dt;p.vy+=p.g*dt;
      }
    }
    physics(dt){
      const {w,line,voyage,config:cfg}=this;
      if(this.focus&&(this.focus.caught||this.focus.x<0||this.focus.x>w||
        this.phase==='rise'&&this.focus.y>line+this.depth*voyage+this.focus.height*.43+this.reach))this.focus=null;
      if(this.focus)this.pointer=this.focus.x/w;
      const maxMove=(this.narrow?.92:.71)*cfg.speed*(cfg.race?1.1:1)*dt;
      if(this.aimKey)this.nx+=maxMove*this.aimKey;
      else if(this.pointer!==null){
        const step=this.phase==='launch'?dt*2.36:maxMove;
        this.nx+=clamp(this.pointer-this.nx,-step,step);
      }
      this.nx=clamp(this.nx,.014,.986);
      if(this.phase==='launch'){
        if(this.age>=(cfg.race?.275:.43)){
          this.phase='sink';this.age=0;this.depth=0;
          this.splash(this.nx*w,line);Sounds.fx('drop');this.notify('sink');
        }
        return;
      }
      if(this.phase==='finish'){
        if(this.age>=.29){
          this.phase='idle';this.age=0;this.aimKey=0;
          this.notify('land',this.items.slice());
        }
        return;
      }
      const descent=cfg.race?2.2:cfg.slow?5.15:3.36;
      const returnTime=this.photos>=cfg.slots?.76:(cfg.race?1.44:cfg.slow?3.94:2.35);
      this.depth+=dt*(this.phase==='sink'?1/descent:-1/returnTime);
      const x=this.nx*w,y=line+this.depth*voyage;
      const hits=[];
      for(const a of this.objects){
        if(a.caught||a.x<0||a.x>w)continue;
        const dx=(a.x-x)/(a.width*.43+this.reach),dy=(a.y-y)/(a.height*.43+this.reach);
        if(dx*dx+dy*dy<=1)hits.push(a);
      }
      hits.sort((a,b)=>Number(b===this.focus)-Number(a===this.focus));
      for(const a of hits){
        if(a.id>=0&&(this.photos>=cfg.slots||(this.focus?.id>=0&&this.focus!==a&&this.photos===cfg.slots-1)))continue;
        this.capture(a);
      }
      // A full camera must not cut short a clean-up target. Debris uses no slots.
      if(this.phase==='sink'&&(this.depth>=1||this.photos>=cfg.slots&&!(this.focus?.id<0))){this.depth=Math.min(this.depth,1);this.reel(true)}
      if(this.phase==='rise'&&this.depth<=0){this.depth=0;this.age=0;this.phase='finish';this.splash(x,line);this.notify('finish')}
    }
    capture(a){
      a.caught=true;if(this.focus===a)this.focus=null;
      this.items.push(a.id);const fish=species[a.id];
      this.particles.push({type:'photo',x:a.x,y:a.y,vx:a.dir*45,vy:-32,g:0,life:.54,ttl:.54,a:{...a}});
      const n=this.photos;
      const gain=fish?fish.points+Math.max(0,n-1)*5+(a===this.prize?30:0):30;
      const label=this.race?(fish?fish.name+'  +'+gain:'回收  +30'):(fish?fish.name+(n>1?'  ×'+n:''):'净海  +18');
      this.particles.push({type:'text',text:label,x:clamp(a.x,72,this.w-72),y:a.y-a.height*.36,vx:0,vy:-39*this.scale,g:0,life:1.12,ttl:1.12,fish});
      if(!state.calm)for(let i=0;i<11;i++){
        const t=i*.57,r=Math.random()*80+54;
        this.particles.push({type:'star',x:a.x,y:a.y,vx:Math.cos(t)*r,vy:Math.sin(t)*r-22,g:32,life:.51,ttl:.51,size:(3+Math.random()*8)*this.scale});
      }
      Sounds.fx(fish?'fish':'clean',n);this.notify('photo',{id:a.id,gain,n,star:a===this.prize});
    }
    splash(x,y){
      if(state.calm)return;
      for(let i=0;i<17;i++){
        const life=.31+Math.random()*.3;
        this.particles.push({type:'drop',x,y,vx:(Math.random()-.5)*235*this.scale,vy:(-90-Math.random()*162)*this.scale,g:800*this.scale,life,ttl:life,size:(2+Math.random()*4)*this.scale});
      }
    }
    render(){
      const {ctx:c,w,h}=this;c.clearRect(0,0,w,h);
      this.ambient(c);this.skiff(c);
      for(const a of this.objects)if(!a.caught&&a.x>-a.width&&a.x<w+a.width)this.animal(c,a);
      this.lineArt(c);this.effects(c);
    }

    ambient(c){
      const {w,h,line,wave:t,scale:s,zone}=this;
      c.save();
      // Glints sit on the painted waterline. The particles below it move a little more slowly.
      const count=this.narrow?23:53;
      for(let i=0;i<count;i++){
        const x=unit(i,8)*w+Math.sin(t*.82+i)*11*s,y=line+(unit(i,2)-.55)*h*.047;
        const power=Math.max(0,Math.sin(t*(1.08+unit(i,9))+i*21));
        if(power<.13)continue;
        c.globalAlpha=.78*power;c.fillStyle=zone===1?'#fff5a2':'#f2ffff';
        c.beginPath();c.ellipse(x,y,(3+unit(i,57)*20)*s*power,Math.max(.6,1.13*power*s),-.035,0,TAU);c.fill();
        if(i%6===0)star(c,x,y,(5+unit(i,39)*5)*s*power);
      }
      if(zone===2)for(let i=0;i<22;i++){
        const a=Math.sin(i*1.5+t*1.26)*.5+.5;
        c.globalAlpha=.76*a;star(c,w*unit(i,3),line*unit(i,4)*.8,(1.8+3*a)*s,'#fff3c5');
      }
      // Schools far behind the playable fish are deliberately small and monochrome.
      c.fillStyle=zone===1?'#005775':'#014892';c.globalAlpha=.14;
      for(let j=0;j<(this.narrow?2:3);j++){
        const dir=j%2?1:-1;
        const origin=(((unit(j,33)+dir*t*.012)%1.35+1.35)%1.35-.16)*w;
        for(let i=0;i<7;i++){
          const x=origin+unit(i,12+j)*s*137,y=line+(h-line)*(.32+j*.239)+s*(Math.sin(t+i)*3+unit(i,23+j)*38);
          const r=s*(4+unit(i,7+j)*6);c.beginPath();c.ellipse(x,y,r,r*.42,.06*Math.sin(t*2+j),0,TAU);c.fill();
          c.beginPath();c.moveTo(x-dir*.62*r,y);c.lineTo(x-dir*1.5*r,y-.43*r);c.lineTo(x-dir*1.47*r,y+.43*r);c.fill();
        }
      }
      for(let i=0;i<(this.narrow?25:53);i++){
        const drift=(unit(i,31)+t*(.018+.032*unit(i,18)))%1;
        const x=w*unit(i,64)+Math.sin(i+t*.81)*s*13,y=h-(h-line)*drift,r=.85+Math.pow(unit(i,37),3)*6.6*s;
        c.globalAlpha=Math.min(1,drift*7,(1-drift)*6)*(.24+unit(i,44)*.46);
        if(r<2.3)circle(c,x,y,r,'#d1ffff');
        else {circle(c,x,y,r,'#baffff27','#bffaff',Math.max(.7,r*.152));circle(c,x-r*.31,y-r*.4,r*.238,'#fff')}
      }
      c.restore();
    }
    skiff(c){
      const {boat:{x,y,tilt},boatW:b,boatH:h,line,wave:t}=this;
      c.save();c.translate(x-b*.062,line);
      c.fillStyle='#00568557';c.beginPath();c.ellipse(0,h*.024,b*.445,h*.069,0,0,TAU);c.fill();
      for(let k=0;k<3;k++){
        const f=(k/3+t*.32)%1;c.globalAlpha=1-f;c.beginPath();
        c.ellipse(0,h*.016,b*(.41+f*.146),h*(.049+f*.07),-.021,0,TAU);
        c.strokeStyle='#eaffff';c.lineWidth=b*.007;c.stroke();
      }
      c.restore();c.save();c.translate(x,y);c.rotate(tilt);c.drawImage(this.art[Bay.fleet[state.outfit].art],-b/2,-h/2,b,h);
      c.restore();c.save();
      for(let i=0;i<26;i++){
        const u=(i/25-.5)*2,flow=Math.sin(i*1.38+t*2.34);
        const px=x-b*.067+b*(.373+.018*flow)*u,py=line+h*(.048-.047*u*u+.009*flow);
        c.globalAlpha=.74+.24*flow;c.beginPath();c.ellipse(px,py,b*(.011+.012*unit(i,52)),h*(.006+.006*unit(i,11)),0,0,TAU);
        c.fillStyle=i%3===0?'#8bfffb':'#fff';c.fill();
      }
      c.restore();
    }
    animal(c,a){
      const {width:w,height:h,id,x,y,dir,phase}=a,im=this.art[sprite(id)],t=this.wave;
      const selected=a.tag||this.focus===a,rare=id>=0&&id%9>=6;
      c.save();c.translate(x,y);c.globalAlpha=a.fade;
      if(selected||id%9===8){
        const r=Math.max(w,h)*.82;
        const g=c.createRadialGradient(0,0,r*.05,0,0,r);
        g.addColorStop(0,'#fffcb398');g.addColorStop(.55,'#fdee6548');g.addColorStop(1,'#ffe87000');circle(c,0,0,r,g);
      }
      if(selected){
        const r=Math.max(w,h)*.56+4+Math.sin(t*4)*1.5;
        c.lineWidth=2.4;c.strokeStyle='#fff59b';
        for(let i=0;i<4;i++){
          const q=Math.PI*.5*i+t*.32;c.beginPath();c.arc(0,0,r,q-.42,q+.42);c.stroke();
        }
      }
      c.save();c.rotate(a.tilt);
      const fin=Math.sin(t*(a.row===3?2.8:4.6)+phase);
      c.scale(id>=0&&dir===1?-1:1,1);c.drawImage(im,-w*.5,-h*.5,w,h);c.restore();
      if(rare||selected){
        const n=id%9===8?4:2;
        for(let i=0;i<n;i++){
          const strength=.52+Math.sin(t*2.2+phase+i*2.2)*.48;
          const tx=w*(i%2?.43:-.45),ty=h*(i>1?.31:-.41);
          star(c,tx,ty,strength*this.scale*(i?7:10),i%2?'#fff8ae':'#fff');
        }
      }
      if(a===this.prize){
        const sz=this.starSize,mark=this.emblem(a);c.drawImage(this.art.star,mark.x-sz*.5,mark.y-sz*.5,sz,sz);
      }
      if(id<0){
        const {r,x,y}=this.emblem(a);
        circle(c,x,y,r,'#12ad85','#fff',Math.max(1.2,1.85*this.scale));
        c.save();c.translate(x,y);c.strokeStyle='#fff';c.lineWidth=r*.155;
        for(let i=0;i<2;i++){
          c.beginPath();c.arc(0,0,r*.56,.42,2.96);c.stroke();
          c.beginPath();c.moveTo(-r*.26,r*.23);c.lineTo(-r*.55,r*.066);c.lineTo(-r*.68,r*.385);c.stroke();c.rotate(Math.PI);
        }
        c.restore();
      }else if(!state.calm&&fin>.25){
        const i=(t*.69+phase)%1;c.globalAlpha=a.fade*.56*(1-i);
        circle(c,dir*(w*.51+i*8),-h*(.037+i*.47),1.15+this.scale*i*2,null,'#efffff',1.25);
      }
      c.restore();
    }
    lineArt(c){
      const {eye,w,wave:t,line,phase,depth,voyage,scale:s,age,config}=this;
      const resting=phase==='idle',start=phase==='launch',end=phase==='finish';
      const idleX=eye.x+this.boatW*(.038+.015*Math.sin(t*1.7)),idleY=line+Math.sin(t*2.2)*s*3;
      const f=resting?0:start?smooth(Math.min(1,age/(config.race?.275:.43))):end?1-smooth(Math.min(1,age/.29)):1;
      const x=resting?idleX:lerp(idleX,this.nx*w,f);
      const y=resting?idleY:start||end?lerp(idleY,line,f)-Math.sin(f*Math.PI)*this.boatH*.64:line+depth*voyage;
      const floatSize=clamp(this.boatW*.047,7,17),bob=resting||start||end;
      const fx=bob?x:lerp(eye.x,x,.92),fy=bob?y:line+Math.sin(t*3)*s*1.7;
      c.save();c.beginPath();c.moveTo(eye.x,eye.y);
      c.quadraticCurveTo(lerp(eye.x,fx,.42)+s*(resting?3:1),lerp(eye.y,fy,.51)+Math.abs(fx-eye.x)*.055,fx,fy);
      c.lineWidth=clamp(s*2.85,1.9,3.9);c.strokeStyle='#13466495';c.stroke();
      c.lineWidth=clamp(s*1.44,1.1,2.3);c.strokeStyle='#fffde6';c.stroke();
      if(!bob){
        const offset=Math.sin(t*2)*Math.min(9,(y-line)*.065);
        c.beginPath();c.moveTo(fx,fy);c.quadraticCurveTo(fx+offset,(fy+y)/2,x,y);
        c.lineWidth=Math.max(2.9,4*s);c.strokeStyle='#01578490';c.stroke();
        c.lineWidth=Math.max(1.75,2.25*s);c.strokeStyle='#ecffff';c.stroke();
      }
      if(resting||!bob){
        c.save();c.translate(fx,fy);c.scale(1,.24);circle(c,0,0,floatSize*1.65,'#0092ac7a','#ecffff',2.5);c.restore();
      }
      c.save();c.translate(fx,fy-floatSize*.36);c.rotate(.23+Math.sin(t*2.4)*.115);
      c.fillStyle='#dc4219';c.fillRect(-floatSize*.13,-floatSize*1.51,floatSize*.26,floatSize*.8);
      circle(c,0,0,floatSize,'#fff3d5','#7d3b2a',Math.max(1.1,1.4*s));
      c.beginPath();c.arc(0,0,floatSize,Math.PI,TAU);c.fillStyle='#ff431e';c.fill();
      circle(c,-floatSize*.31,-floatSize*.52,floatSize*.18,'white');c.restore();
      if(!bob){
        c.save();c.translate(x,y);
        const r=this.reach,glow=c.createRadialGradient(0,0,r*.6,0,0,r*1.58);
        glow.addColorStop(0,'#a1faff30');glow.addColorStop(.41,'#72ffff7c');glow.addColorStop(1,'#71f9ff00');
        circle(c,0,0,r*1.58,glow);circle(c,0,0,r,'#9bfaff45','#fff',Math.max(1.8,r*.096));
        c.beginPath();c.arc(0,0,r*.81,-2.69,-1.85);c.strokeStyle='#fff';c.lineWidth=r*.091;c.stroke();
        c.beginPath();c.arc(0,0,r*.84,.36,.94);c.strokeStyle='#ffc7fd';c.stroke();
        // A little golden J-shaped wand in the bubble is the aiming point.
        const b=Math.min(r,23*s+3);c.beginPath();c.moveTo(0,-b*.62);c.lineTo(0,b*.21);
        c.bezierCurveTo(0,b*.69,-b*.63,b*.67,-b*.54,b*.12);
        c.lineTo(-b*.39,b*.27);c.strokeStyle='#804323';c.lineWidth=b*.235;c.stroke();c.strokeStyle='#ffcf46';c.lineWidth=b*.147;c.stroke();
        circle(c,0,-b*.58,b*.138,'#ffb42c','#844b1f',1);circle(c,0,-b*.58,b*.063,'#fff');
        star(c,r*.5,-r*.41,r*.21,'#fffff5');c.restore();
      }
      c.restore();
    }
    effects(c){
      for(const p of this.particles){
        const f=Math.max(0,p.life/p.ttl);c.save();c.globalAlpha=Math.min(1,f*2);c.translate(p.x,p.y);
        if(p.type==='drop')circle(c,0,0,p.size*f,'#deffff','#b8faff',1);
        else if(p.type==='star')star(c,0,0,p.size*(.55+.6*f),f>.65?'#fff':'#ffed78');
        else if(p.type==='photo'){
          const a=p.a,r=(.51+(1-f)*.41)*Math.max(a.width,a.height);
          circle(c,0,0,r,'#eaffff22','#fff',Math.max(1,3*f));
          c.globalAlpha=f;c.rotate(a.tilt);c.scale(a.dir===1&&a.id>=0?-1:1,1);
          c.drawImage(this.art[sprite(a.id)],-a.width*.5,-a.height*.5,a.width,a.height);
        }else if(p.type==='text'){
          const size=clamp(22*this.scale,15,32);c.font=`900 ${size}px Holiday, 'Microsoft YaHei', sans-serif`;
          c.textAlign='center';c.textBaseline='middle';const half=c.measureText(p.text).width/2+7;
          const x=clamp(p.x,half,this.w-half)-p.x;
          c.lineWidth=Math.max(3.4,size*.233);c.strokeStyle='#003c77';c.strokeText(p.text,x,0);
          c.fillStyle=p.fish?'#fff8a0':'#abffce';c.fillText(p.text,x,0);
        }
        c.restore();
      }
    }
  }
  window.Ocean=Ocean;
})();
