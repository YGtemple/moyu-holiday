/* Keepsake composed entirely on this device. Only embedded artwork is drawn on the export canvas. */
(() => {
  'use strict';
  const TAU=2*Math.PI;
  window.makePostcard=async function(images,id,run=null){
    if(document.fonts)await document.fonts.ready;
    const poster=id==='all',score=id==='score',scale=poster?1.5:1;
    const {species,areas,today}=Bay,f=species[poster?0:score?run.zone*9:id],area=areas[f.area];
    const stamp=(score?run.date:today()).replaceAll('-','.');
    const canvas=document.createElement('canvas');canvas.width=1080*scale;canvas.height=1350*scale;
    const c=canvas.getContext('2d'),ink='#103d62',dim='#426f86',paper='#fff9e9';
    const accent=['#0274ad','#be4f27','#4e519e'][f.area];
    const pastel=['#d6f6ff','#ffe3bd','#e3e3ff'][f.area];
    c.scale(scale,scale);c.imageSmoothingQuality='high';c.lineCap='round';c.lineJoin='round';
    const path=(x,y,w,h,r)=>{c.beginPath();c.moveTo(x+r,y);c.arcTo(x+w,y,x+w,y+h,r);c.arcTo(x+w,y+h,x,y+h,r);c.arcTo(x,y+h,x,y,r);c.arcTo(x,y,x+w,y,r);c.closePath()};
    function pill(x,y,w,h,r,color){path(x,y,w,h,r);c.fillStyle=color;c.fill()}
    function stroke(width,style){c.strokeStyle=style;c.lineWidth=width;c.stroke()}
    function disk(x,y,r,fill,outline,width=2){c.beginPath();c.arc(x,y,r,0,TAU);if(fill){c.fillStyle=fill;c.fill()}if(outline)stroke(width,outline)}
    function label(t,x,y,size,color=ink,weight=800,align='left'){
      c.fillStyle=color;c.textAlign=align;c.textBaseline='middle';
      c.font=`${weight} ${size}px Holiday, 'PingFang SC', 'Microsoft YaHei', sans-serif`;c.fillText(t,x,y);
    }
    function draw(img,x,y,w,h){const k=Math.min(w/img.naturalWidth,h/img.naturalHeight),iw=img.naturalWidth*k,ih=img.naturalHeight*k;c.drawImage(img,x-iw/2,y-ih/2,iw,ih)}
    function gleam(x,y,s){
      c.beginPath();c.moveTo(x,y-s);c.quadraticCurveTo(x+s*.1,y-s*.13,x+s*.79,y);c.quadraticCurveTo(x+s*.1,y+s*.13,x,y+s);
      c.quadraticCurveTo(x-s*.1,y+s*.13,x-s*.79,y);c.quadraticCurveTo(x-s*.1,y-s*.13,x,y-s);c.fillStyle='#fff9ba';c.fill();
    }
    c.fillStyle=paper;c.fillRect(0,0,1080,1350);
    // Airmail trim, printed on lightly speckled stock.
    for(const edge of [0,1331]){
      c.save();c.translate(0,edge);c.transform(1,0,-.64,1,0,0);
      for(let i=0;i<20;i++){c.fillStyle=i%2?'#1785b0':'#ec7550';c.fillRect(12+i*57,0,34,19)}c.restore();
    }
    for(let i=0;i<41000;i++){c.fillStyle=i%2?'#ba885016':'#c6915314';c.fillRect(Math.random()*1080,Math.random()*1350,1+Math.random(),1+Math.random())}
    if(score){
      draw(images.logo,214,96,318,108);
      label('60 秒挑战',1025,78,51,ink,900,'right');
      label(area.name+'   ·   '+stamp,1024,132,27,dim,760,'right');
      const top=176,height=530,line=top+height*area.line[0];
      c.save();path(48,top,984,height,36);c.clip();
      c.drawImage(images['scene'+run.zone],48,top,984,height);
      draw(images[Bay.fleet[run.outfit].art],540,line-57,238,154);
      const shade=c.createLinearGradient(0,line-4,0,top+height);
      shade.addColorStop(0,'#08294600');shade.addColorStop(.55,'#06254d7a');shade.addColorStop(1,'#031844b3');
      c.fillStyle=shade;c.fillRect(48,line-4,984,height);
      for(const [x,y,k] of [[139,492,15],[224,631,8],[911,563,17],[864,613,7],[170,472,7],[819,456,11]])gleam(x,y,k);
      const value=run.score.toLocaleString('en-US'),size=value.length>5?112:139;
      c.font='900 '+size+'px Holiday, sans-serif';
      const width=c.measureText(value).width,left=540-(width+235)/2;
      c.shadowColor='#001d51a6';c.shadowBlur=10;c.shadowOffsetY=7;
      draw(images.cup,left+76,514,167,152);
      label(value,left+171,501,size,'#fff5a8',900);label('分',left+width+186,532,45,'#fff9e9',900);
      c.shadowColor='transparent';
      label(run.record?'刷新个人纪录！':run.localRecord?'海域新纪录！':'挑战完成！',540,636,39,'#fff9e9',850,'center');
      c.restore();path(48,top,984,height,36);stroke(3,ink+'33');
      const stats=[['拍照',run.photos,'张'],['回收',run.litter,'件'],['命中海星',run.stars,'次'],['抛竿',run.casts,'竿']];
      stats.forEach(([name,n,unit],i)=>{
        const x=171+i*246;
        if(i){c.beginPath();c.moveTo(x-123,752);c.lineTo(x-123,832);stroke(3,'#c6d9d8')}
        label(n+' '+unit,x,768,43,ink,900,'center');label(name,x,827,29,dim,730,'center');
      });
      const featured=run.counts.map((n,i)=>({n,fish:species[run.zone*9+i]})).filter(o=>o.n)
        .sort((a,b)=>b.n-a.n||b.fish.rarity-a.fish.rarity).slice(0,3);
      pill(48,881,984,331,32,pastel);
      if(featured.length){
        label('本局出镜最多的伙伴',540,938,34,accent,860,'center');
        featured.forEach(({n,fish},i)=>{
          const x=540+(i-(featured.length-1)/2)*311;
          c.save();c.shadowColor=ink+'40';c.shadowOffsetY=9;c.shadowBlur=10;
          draw(images[fish.art],x,1054,254,140);c.restore();
          label(fish.name+'  × '+n,x,1160,30,ink,820,'center');
        });
      }else{
        draw(images[Bay.fleet[run.outfit].art],540,1010,350,202);
        label('今天，海里少了 '+run.litter+' 件垃圾。',540,1148,40,accent,870,'center');
      }
      draw(images.camera,79,1270,57,58);label('只带走照片，把海留给它们。',124,1270,29,ink,850);
      label(Bay.fleet[run.outfit].name,1023,1270,28,accent,760,'right');
      return canvas.toDataURL('image/png');
    }
    if(poster){
      draw(images.logo,196,96,307,106);
      label('海洋伙伴全家福',1025,78,49,ink,900,'right');
      label('27 / 27   ·   航海纪念   ·   '+stamp,1024,130,25,dim,750,'right');
      const colors=[['#0c6596','#c4f2fa','#edfafa'],['#934313','#ffe0b0','#fff2dd'],['#384792','#dcdfff','#f4f3ff']];
      // A panorama and its special visitor sit alongside eight illustrated field notes.
      areas.forEach((sea,z)=>{
        const [accent,edge,light]=colors[z],y=175+z*350,sh=330,sw=256,sx=43;
        const g=c.createLinearGradient(300,y,1037,y+sh);g.addColorStop(0,edge);g.addColorStop(1,light);
        c.save();path(sx,y,994,sh,33);c.clip();c.fillStyle=g;c.fillRect(sx,y,994,sh);
        const scene=images['scene'+z],crop=scene.naturalHeight*sw/sh,ox=(scene.naturalWidth-crop)*[.05,.83,.92][z];
        c.drawImage(scene,ox,0,crop,scene.naturalHeight,sx,y,sw,sh);
        const fade=c.createLinearGradient(0,y+180,0,y+sh);fade.addColorStop(0,'#06285200');fade.addColorStop(1,'#062852c0');c.fillStyle=fade;c.fillRect(sx,y+178,sw,sh-178);
        const mid=sx+sw/2;
        pill(mid-76,y+20,152,54,27,'#fffef0f5');label(sea.name,mid,y+46,31,accent,900,'center');
        const legend=species[z*9+8];
        c.save();c.shadowColor='#0028528f';c.shadowBlur=15;c.shadowOffsetY=12;
        draw(images[legend.art],mid,y+198,sw-22,144);c.restore();
        for(const [x,h,s] of [[14,154,9],[62,129,12],[216,259,12],[191,270,6]])gleam(x+sx,y+h,s);
        draw(images.star,mid-legend.name.length*14-18,y+292,29,32);label(legend.name,mid+17,y+292,28,'#fffbe2',850,'center');
        for(let i=0;i<8;i++){
          const fish=species[z*9+i],cx=390+(i%4)*183,cy=y+71+Math.floor(i/4)*156;
          c.save();c.shadowColor='#09426735';c.shadowBlur=6;c.shadowOffsetY=6;
          draw(images[fish.art],cx,cy,151,100);c.restore();
          label(fish.name,cx,cy+70,26,accent,800,'center');
        }
        c.restore();path(sx,y,994,sh,33);stroke(2.6,accent+'55');
      });
      draw(images.camera,72,1271,56,58);label('只带走照片，把海留给它们。',116,1271,29,ink,850);
      const photos=Bay.state.fish.reduce((a,b)=>a+b,0);
      const record='拍照 '+photos+' 张  ·  回收 '+Bay.cleanCount()+' 件';
      label(record,1031,1271,record.length>24?22:27,dim,750,'right');
      return canvas.toDataURL('image/png');
    }
    draw(images.logo,202,100,285,96);
    label('海 风 明 信 片',1011,87,36,accent,900,'right');label('OCEAN POSTCARD',1010,131,22,dim,800,'right');
    c.save();path(52,180,976,661,35);c.clip();
    c.drawImage(images['scene'+f.area],52,180,976,661);
    const line=180+661*area.line[0];
    draw(images[Bay.fleet[Bay.state.outfit].art],541,line-54,206,130);
    const halo=c.createRadialGradient(535,629,50,535,629,344);
    halo.addColorStop(0,'#d5ffff97');halo.addColorStop(.48,'#d1ffff47');halo.addColorStop(1,'#cbffff00');disk(535,629,345,halo);
    for(const [x,y,r] of [[264,528,20],[215,493,8],[162,618,13],[308,738,11],[798,566,15],[852,490,27],[881,721,9],[811,694,18],[835,661,5],[277,562,6]]){
      disk(x,y,r,'#d2ffff23','#e0ffffaa',2.5);disk(x-r*.33,y-r*.4,r*.17,'#fff');
    }
    for(const [x,y,k] of [[247,663,18],[362,501,13],[683,787,19],[841,612,21],[731,521,10]])gleam(x,y,k);
    c.save();c.translate(540,627);c.rotate(-.045);c.shadowColor='#00345f6e';c.shadowBlur=24;c.shadowOffsetY=19;
    draw(images[f.art],0,0,548,332);c.restore();c.restore();path(52,180,976,661,35);stroke(5,'#153f631e');
    const number=String(id+1).padStart(2,'0');
    label(f.name,72,925,70,ink,900);
    pill(72,988,128,52,26,pastel);label(f.tier,136,1012,28,accent,850,'center');
    label(area.name+'  ·  海洋图鉴  '+number+' / 27',222,1012,30,dim,700);
    c.save();c.translate(885,934);c.rotate(-.17);c.globalAlpha=.92;
    disk(0,0,107,paper,accent,6);disk(0,0,94,null,accent,2.5);
    label(area.name,0,-53,29,accent,900,'center');
    for(const y of [-25,27]){c.beginPath();c.moveTo(-96,y);c.lineTo(96,y);stroke(3,accent)}
    label(stamp,0,-1,30,accent,900,'center');
    for(const y of [51,64]){c.beginPath();c.moveTo(-42,y);for(let j=0;j<3;j++){c.bezierCurveTo(-32+j*28,y-11,-22+j*28,y+11,-14+j*28,y)}stroke(4,accent)}
    c.restore();c.save();c.setLineDash([10,12]);c.beginPath();c.moveTo(72,1084);c.lineTo(1008,1084);stroke(3,'#94b4bc');c.restore();
    const note=HOLIDAY_NOTES[id];const cut=Math.ceil(note.length/2);
    let br=cut;
    for(let k=0;k<7;k++){
      const pos=[cut-k,cut+k].find(i=>/[，。！？]/.test(note[i-1])&&i>=note.length-23&&i<=23);
      if(pos){br=pos;break}
    }
    while(/[，。！？、”]/.test(note[br]))br++;
    label(note.slice(0,br),73,1145,39,ink,650);label(note.slice(br),73,1206,39,ink,650);
    draw(images.camera,94,1280,49,47);label('只带走照片，把海留给它们。',136,1279,28,accent,800);
    label('小鸭船长的海上相册',1009,1279,27,dim,650,'right');
    return canvas.toDataURL('image/png');
  };
})();
