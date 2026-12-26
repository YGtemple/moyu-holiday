/* A complete, small set of sprites travels with the game. Larger copies are optional. */
(() => {
  'use strict';
  const art=window.HOLIDAY_ART, scenes=window.HOLIDAY_BACKGROUNDS;
  const single=!!window.HOLIDAY_PORTABLE, web=/^https?:$/.test(location.protocol);
  const jobs=new Map(), shown=new Set(), backgroundJobs=new Map();
  const version=window.HOLIDAY_BUILD?'?v='+window.HOLIDAY_BUILD:'';
  let sea, images, started=false, font;
  function readImage(src,priority='auto'){
    return new Promise((resolve,reject)=>{
      const im=new Image();im.decoding='async';im.fetchPriority=priority;
      im.onload=()=>resolve(im);im.onerror=()=>reject(Error('插画未读入'));im.src=src;
    });
  }
  async function prepare(target){
    images=target;
    document.querySelectorAll('[data-art]').forEach(el=>{el.src=art[el.dataset.art]});
    // Only local data URLs are decoded here. No external request can delay the controls.
    await Promise.all(Object.keys(art).map(async key=>{images[key]=await readImage(art[key])}));
  }
  function add(group,source){
    const job=jobs.get(group);if(!job)return;
    job.decoding=true;
    Promise.all(Object.entries(source).map(async ([key,url])=>{
      if(!Object.prototype.hasOwnProperty.call(art,key))return;
      const im=await readImage(url);images[key]=im;art[key]=url;
      document.querySelectorAll('img[data-art="'+key+'"]').forEach(el=>{el.src=url});
    })).then(()=>{
      if(group==='deck'){sea.fitTitle();sea.boatPosition()}
      sea.render();job.finish(true);
    }).catch(()=>job.finish(false));
  }
  function load(group){
    if(single||!started)return Promise.resolve(false);
    shown.add(group);
    if(jobs.has(group))return jobs.get(group).promise;
    const script=document.createElement('script'),job={};
    job.promise=new Promise(resolve=>{
      job.finish=ok=>{script.remove();if(!ok)jobs.delete(group);resolve(ok)};
    });
    jobs.set(group,job);
    script.async=true;script.fetchPriority='low';script.src='assets/hd-'+group+'.js'+version;
    script.onerror=()=>job.finish(false);
    script.onload=()=>{if(!job.decoding)job.finish(false)};
    document.head.append(script);return job.promise;
  }
  function background(){
    if(single||!started)return;
    const name=sea.bg;
    if(backgroundJobs.has(name))return backgroundJobs.get(name);
    const url='assets/'+name+'.webp'+version;
    const request=readImage(url,'high').then(im=>{
      scenes[name]=im.src;
      // A rotation or a trip to another island can finish before this image does.
      if(sea.bg===name)sea.background.src=im.src;
    }).catch(()=>backgroundJobs.delete(name));
    backgroundJobs.set(name,request);return request;
  }
  function current(){
    if(single||!started)return;
    background();load('fish'+sea.zone);load('deck');
    if(Bay.state.outfit)load('fleet');
  }
  function panel(el){
    if(single||!started)return;
    for(const {dataset:{art:key}} of el.querySelectorAll('img[data-art]')){
      if(key.startsWith('scene'))load('maps');
      else if(key.startsWith('boat')&&key!=='boat')load('fleet');
      else if(/^f\d+$/.test(key))load('fish'+Math.floor(Number(key.slice(1))/9));
    }
  }
  function loadFont(){
    if(single||font||!window.FontFace||!document.fonts)return font;
    const file='assets/holiday.woff2'+version;
    font=Promise.resolve().then(()=>new FontFace('Holiday',"url('"+file+"') format('woff2')",{weight:'500 900',display:'swap'}).load()).then(face=>{
      document.fonts.add(face);sea.resize();sea.render();
    }).catch(()=>{font=null});
    return font;
  }
  async function print(id,zone){
    if(single){if(document.fonts)await document.fonts.ready;return}
    const required=['deck','maps','icons',...(id==='all'?['fish0','fish1','fish2']:['fish'+zone])];
    if(Bay.state.outfit||id==='score')required.push('fleet');
    // Give the high-resolution export a short head start, even with an unresponsive host.
    await Promise.race([Promise.all([loadFont(),...required.map(load)]),new Promise(r=>setTimeout(r,1500))]);
  }
  function start(ocean){
    sea=ocean;if(single)return;
    const upgrade=()=>{
      started=true;
      // The seascape is the most visible upgrade. Prioritize it over the decorative font.
      const first=background();
      Promise.race([first,new Promise(resolve=>setTimeout(resolve,550))]).then(()=>{
        current();load('icons');loadFont();
      });
      const dialog=document.querySelector('dialog[open]');if(dialog)panel(dialog);
      if(web&&window.HOLIDAY_BUILD&&window.isSecureContext){
        // Storage can be disabled, including in an embedded browser.
        try{navigator.serviceWorker?.register('./sw.js',{scope:'./',updateViaCache:'none'}).catch(()=>{})}catch{}
      }
    };
    // Let the first frame and touch handlers run before optional downloads begin.
    const afterPaint=()=>requestAnimationFrame(()=>requestAnimationFrame(upgrade));
    if(document.readyState==='complete')afterPaint();
    else window.addEventListener('load',afterPaint,{once:true});
    window.addEventListener('online',()=>{if(started){current();loadFont();shown.forEach(load)}});
  }
  window.HolidayArt={prepare,add,current,panel,print,start};
})();
