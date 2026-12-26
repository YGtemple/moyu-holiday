/* Small original Web Audio score, plus synthesized water and UI sounds. */
(() => {
  'use strict';
  let ctx,master,bed,noise,beat=0,next=0,held=false;
  const state=Bay.state;
  function activate(){
    if(!state.sound)return;
    try{
      if(!ctx){
        const AC=window.AudioContext||window.webkitAudioContext;if(!AC)return;
        ctx=new AC();master=ctx.createGain();master.gain.value=.42;master.connect(ctx.destination);
        bed=ctx.createGain();bed.gain.value=.18;bed.connect(master);
        noise=ctx.createBuffer(1,Math.round(ctx.sampleRate*.65),ctx.sampleRate);
        const data=noise.getChannelData(0);
        for(let i=0;i<data.length;i++)data[i]=(Math.random()*2-1)*.72;
        next=ctx.currentTime+.04;
      }
      if(ctx.state==='suspended')ctx.resume().catch(()=>{});
      master.gain.setTargetAtTime(held?0:.42,ctx.currentTime,.025);
    }catch{ctx=null}
  }
  function configure(){
    if(state.sound) activate();
    if(!ctx)return;
    master.gain.setTargetAtTime(state.sound&&!held?.42:0,ctx.currentTime,.02);
    bed.gain.setTargetAtTime(state.music?.18:0,ctx.currentTime,.08);
  }
  function pause(flag){held=flag;if(!ctx)return;
    if(document.hidden){ctx.suspend().catch(()=>{});return}
    configure();
  }
  function tone(f,delay=0,life=.2,level=.18,type='sine',end=0,music=false){
    const t=ctx.currentTime+delay,o=ctx.createOscillator(),vol=ctx.createGain();
    o.type=type;o.frequency.setValueAtTime(f,t);
    if(end>0)o.frequency.exponentialRampToValueAtTime(end,t+life*.83);
    vol.gain.setValueAtTime(.0001,t);vol.gain.exponentialRampToValueAtTime(level,t+.011);
    vol.gain.exponentialRampToValueAtTime(.0001,t+life);
    o.connect(vol);vol.connect(music?bed:master);o.start(t);o.stop(t+life+.025);
  }
  function water(time,base,level){
    const t=ctx.currentTime,src=ctx.createBufferSource(),filter=ctx.createBiquadFilter(),gain=ctx.createGain();
    src.buffer=noise;filter.type='bandpass';filter.frequency.setValueAtTime(base,t);
    filter.frequency.exponentialRampToValueAtTime(base*.35,t+time);
    gain.gain.setValueAtTime(0,t);gain.gain.linearRampToValueAtTime(level,t+.03);
    gain.gain.exponentialRampToValueAtTime(.0001,t+time);src.connect(filter);filter.connect(gain);gain.connect(master);src.start();src.stop(t+time+.02);
  }
  function fx(kind,n=0){
    if(!state.sound||!ctx||held)return;
    const play=(notes,d=.082,l=.32)=>notes.forEach((f,i)=>tone(f,d*i,l,.19));
    switch(kind){
      case 'tap':tone(685,0,.097,.085,'sine',990);break;
      case 'cast':water(.34,1550,.2);tone(430,0,.28,.1,'sine',920);break;
      case 'drop':water(.48,2850,.29);tone(510,0,.17,.24,'sine',155);tone(350,.1,.16,.18,'sine',720);break;
      case 'fish':{const pitch=[495,587,740,880,988,1175,1320][Math.min(6,n)]||495;tone(pitch*.57,0,.14,.24,'sine',pitch);tone(pitch*1.49,.055,.34,.18);break}
      case 'clean':play([392,587,784],.054);break;
      case 'lift':tone(280,0,.23,.16,'triangle',590);water(.3,2500,.13);break;
      case 'new':play([587,740,880,1175,1480],.074,.55);break;
      case 'reward':play([988,1319,1760],.072,.45);break;
      case 'finish':play([440,587,740,659,880],.13,.5);break;
      case 'tick':tone(660,0,.1,.08);break;
      case 'empty':tone(440,0,.23,.1,'sine',253);break;
    }
  }
  // Soft, syncopated marimba sketch. Sparse phrases leave space for the splashes.
  const chords=[[50,57,61,66],[49,57,62,66],[47,54,57,64],[43,50,59,62],[47,54,62,69],[45,52,61,64],[43,50,57,59],[45,52,59,61]];
  const tune=[[78,0,0,76,0,74,0,0],[0,0,69,0,71,0,0,0],[0,74,0,0,78,0,81,0],[79,0,0,0,0,0,0,0],[0,0,78,0,81,83,0,0],[0,81,0,0,76,0,74,0],[71,0,74,0,0,69,0,0],[0,0,0,73,0,0,0,0]];
  const hz=n=>440*Math.pow(2,(n-69)/12);
  function update(){
    if(!ctx||!state.sound||!state.music||held||ctx.state!=='running')return;
    if(next<ctx.currentTime-.25)next=ctx.currentTime+.02;
    while(next<ctx.currentTime+.1){
      const delay=Math.max(0,next-ctx.currentTime),bar=Math.floor(beat/8)%8,k=beat%8,c=chords[bar];
      if(!k||k===5)tone(hz(c[k?1:0]),delay,1.25,.34,'sine',0,true);
      if([0,2,3,6].includes(k))tone(hz(c[({0:2,2:3,3:1,6:2})[k]]),delay,.83,.22,'triangle',0,true);
      const m=tune[bar][k];if(m&&(Math.floor(beat/64)%3)!==2){tone(hz(m),delay,.92,.29,'sine',0,true);tone(hz(m)*2,delay,.28,.047,'sine',0,true)}
      beat++;next+=k%2?.305:.375;
    }
  }
  window.Sounds={activate,configure,pause,fx,update};
})();
