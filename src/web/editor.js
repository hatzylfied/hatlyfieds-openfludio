'use strict';
let song=example(),idx=0,view='roll',tool='draw',snap=.25,ghost=false,selected=new Set(),clipboard=[],drag=null,mouseKey=null;
let grid=$('grid'),g=grid.getContext('2d'),W=0,H=0,K=57,T=30,V=100,R=20,P=52,ox=0,oy=0,zoomed=false,arrScroll=0,arrH=84;
const tr=()=>song.tracks[idx],barSize=()=>song.meter[0]*4/song.meter[1];
function lengthB(){return Math.max(song.length,Math.ceil(song.tracks.reduce((e,t)=>Math.max(e,end(t)),0)/barSize())*barSize())}
const snapTo=b=>Math.max(0,snap?Math.round(b/snap)*snap:b),snapDown=b=>Math.max(0,snap?Math.floor(b/snap+1e-6)*snap:b);
const xOf=b=>K+(b-ox)*P,yOf=p=>T+(127-p)*R-oy,bOf=x=>ox+(x-K)/P,pOf=y=>clamp(127-Math.floor((y-T+oy)/R),0,127);
const wide=()=>Math.max(0,W-K-9),bottom=()=>H-V-10,tail=()=>Math.max(lengthB()+barSize()*4,wide()/P),vTotal=()=>view==='roll'?128*R:Math.max(bottom()-T,song.tracks.length*arrH);
const bound=()=>{ox=clamp(ox,0,Math.max(0,tail()-wide()/P));oy=clamp(oy,0,Math.max(0,128*R-bottom()+T));arrScroll=clamp(arrScroll,0,Math.max(0,song.tracks.length*arrH-bottom()+T))};
function rect(x,y,w,h,c){g.fillStyle=ink(c);g.fillRect(Math.round(x),Math.round(y),Math.round(w),Math.round(h))}
function round(x,y,w,h,c,r=3){g.fillStyle=ink(c);g.beginPath();g.roundRect(x,y,w,h,r);g.fill()}
function text(s,x,y,c='#a0a9b5',font='11px "Segoe UI"',align='left'){g.fillStyle=ink(c);g.font=font;g.textAlign=align;g.textBaseline='middle';g.fillText(s,x,y)}
function clip(x,y,w,h){g.save();g.beginPath();g.rect(x,y,w,h);g.clip()}
function triangle(x,y,r,c){g.fillStyle=ink(c);g.beginPath();g.moveTo(x-r,y);g.lineTo(x+r,y);g.lineTo(x,y+r*1.3);g.fill()}
function setZoom(p,anchor=K){
  let b=bOf(anchor);P=clamp(p,1.5,340);ox=b-(anchor-K)/P;
  $('zoom').value=100*Math.log(P/1.5)/Math.log(340/1.5);rangeStyle($('zoom'));bound();
}
function centerPitch(){
  let list=tr().notes,lo=127,hi=0;
  for(let n of list){lo=Math.min(lo,n.p);hi=Math.max(hi,n.p)}
  let mid=list.length?(lo+hi)/2:65;
  R=clamp(Math.floor((bottom()-T)/Math.max(19,hi-lo+5)),9,26);
  oy=(127.5-mid)*R-(bottom()-T)/2;bound();
}
function fit(){
  ox=0;setZoom(wide()/Math.max(barSize(),lengthB()));centerPitch();zoomed=true;
}
function layout(reset=false){
  if(view==='mix'||view==='steps')return;
  let d=window.devicePixelRatio||1,mid=H?(oy+(bottom()-T)/2)/R:0;
  W=grid.clientWidth;H=grid.clientHeight;
  if(!W||!H)return;
  grid.width=Math.round(W*d);grid.height=Math.round(H*d);g.setTransform(d,0,0,d,0,0);
  K=view==='roll'?57:94;V=view==='roll'?clamp(Math.round(H*.18),79,143):0;
  if(reset||!zoomed){ox=0;setZoom(wide()/(view==='roll'?barSize()*(wide()>620?4:3):Math.max(lengthB(),barSize()*4)));centerPitch();zoomed=true}
  else if(mid&&view==='roll')oy=mid*R-(bottom()-T)/2;
  bound();paint();
}
function lines(){
  let bar=barSize(),step=snap||.25;
  while(P*step<6)step*=2;
  for(let i=Math.floor(ox/step);i*step<=bOf(W);i++)rect(xOf(i*step),T,1,H-T,'#ffffff08');
  let beat=4/song.meter[1];
  if(beat*P>=12)for(let i=Math.floor(ox/beat);i*beat<=bOf(W);i++){let x=xOf(i*beat);rect(x,T,1,H-T,'#ffffff0d');rect(x,T-5,1,5,'#4e5560')}
  let skip=Math.max(1,2**Math.ceil(Math.log2(25/(bar*P))));
  for(let j=Math.floor(ox/bar/skip)*skip;j*bar<=bOf(W);j+=skip){
    let x=xOf(j*bar);rect(x,T-9,1,H-T+9,'#424750');text(j+1,x+7,14,'#bdc4ce','600 11px "Segoe UI"');
    if(bar*P>245)for(let n=1;n<song.meter[0];n++)text((j+1)+'.'+(n+1),x+n*beat*P+5,15,'#737d89','10px "Segoe UI"');
  }
  if(looping){let x=xOf(loopL),w=xOf(loopR||lengthB())-x;rect(x,0,w,3,'#69edbcaa');rect(x,3,w,T-3,'#69edbc08')}
}
function drawNotes(t,other=false){
  for(let n of t.notes){
    if(n.b+n.d<ox||n.b>bOf(W))continue;
    let x=Math.round(xOf(n.b)),w=Math.max(3,Math.round(xOf(n.b+n.d))-x-1),y=Math.round(yOf(n.p));
    if(y+R<T||y>bottom())continue;
    if(other){round(x,y+3,w,R-6,'#a9b7cb24');continue}
    let c=n.tint||t.c,picked=selected.has(n),sounding=playing&&!n.muted&&playhead>=n.b&&playhead<n.b+n.d;
    g.globalAlpha=n.muted?.34:picked||sounding?1:.64+.36*n.v/127;
    if(sounding&&prefs.motion&&w>7){g.shadowColor=c;g.shadowBlur=8}
    round(x+1,y+1,w-1,R-2,picked?'#f0fff9':c,Math.min(3,w/2));
    if(sounding&&prefs.motion)g.shadowBlur=0;
    if(n.ratchet>1&&w>=n.ratchet*3){
      for(let i=1;i<n.ratchet;i++)rect(x+w*i/n.ratchet,y+2,1,R-4,'#10232177');
    }
    if(n.slide&&w>=12){
      let rise=clamp(n.slide/6,-1,1)*(R-4)/2;
      g.beginPath();g.moveTo(x+2,y+R*.5+rise);g.lineTo(x+w-2,y+R*.5-rise);
      g.strokeStyle='#10232166';g.lineWidth=1.5;g.stroke()
    }
    if(n.gate<100&&w>=8)rect(x+1,y+R-3,Math.max(1,(w-2)*n.gate/100),2,'#10232188');
    g.globalAlpha=1;
    if(w>12){rect(x+4,y+2,w-7,1,'#ffffff46');if(R>=15&&w>=24)text(pitch(n.p),x+5,y+R*.5,'#102321e0','600 10px "Segoe UI"')}
    if(n.muted)rect(x+1,y+R*.5,w-1,1,'#bfc5cf');
    if(picked){g.strokeStyle=c;g.lineWidth=1.5;g.strokeRect(x+1,y+1,w-1,R-2)}
  }
}
function piano(){
  let top=pOf(T),low=pOf(bottom());
  rect(0,T,W,bottom()-T,'#1c1f24');
  clip(0,T,W,bottom()-T);
  for(let p=low;p<=top;p++){
    let y=yOf(p),dark=[1,3,6,8,10].includes(p%12),lit=mouseKey===p||activeVoices.has(p);
    rect(0,y,W,R,dark?'#16191e':'#1e2127');rect(0,y+R-1,W,1,p%12===0?'#393e47':'#10121688');
    if(highlight&&inScale(p))rect(K,y,W-K,R-1,tr().c+((p+12-tonic)%12===0?'20':'0c'));
    rect(0,y,K-1,R-1,lit?tr().c:dark?'#121418':'#363b44');
    if(dark&&!lit)rect(K-10,y,9,R-1,'#292d34');
    if(p%12===0||lit||R>=22&&!dark)text(pitch(p),p%12===0?K-10:K-11,y+R/2,lit?'#131619':p%12===0?'#f4f6fb':'#939ba7',p%12===0?'600 11px "Segoe UI"':'10px "Segoe UI"','right');
  }
  g.restore();
  rect(0,bottom(),W,V,'#171a1f');rect(0,bottom(),W,1,'#3b414b');
  clip(K,0,W-K-9,H-10);lines();g.restore();
  clip(K,T,W-K-9,bottom()-T);
  if(ghost)song.tracks.forEach(t=>{if(t!==tr())drawNotes(t,true)});
  drawNotes(tr());
  if(drag?.type==='box'){
    let x=Math.min(drag.x,drag.toX),y=Math.min(drag.y,drag.toY),w=Math.abs(drag.toX-drag.x),h=Math.abs(drag.toY-drag.y);
    rect(x,y,w,h,'#76edc023');g.strokeStyle=prefs.accent;g.setLineDash([4,3]);g.strokeRect(x,y,w,h);g.setLineDash([]);
  }
  g.restore();
  drawExprLane();
  rect(K-1,0,1,H,'#0e1013');text('NOTE',K/2,15,'#8c94a3','600 10px "Segoe UI"','center');
}
function arrange(){
  for(let i=0;i<song.tracks.length;i++){
    let t=song.tracks[i],y=T+i*arrH-arrScroll;
    if(y+arrH<T||y>H)continue;
    clip(0,T,W,H-T);rect(0,y,W,arrH-1,i===idx?'#23272e':'#1a1d22');
    rect(0,y,K-1,arrH-1,i===idx?'#30343b':'#22262c');rect(0,y+10,3,arrH-20,t.c);
    text(String(i+1).padStart(2,'0'),10,y+23,t.c,'11px Consolas');
    text(t.name.length>11?t.name.slice(0,10)+'…':t.name,10,y+43,'#e1e6ec','600 12px "Segoe UI"');
    text(t.notes.length+(t.notes.length===1?' note':' notes'),10,y+61,'#949daa');g.restore();
  }
  clip(K,0,W-K-9,H-10);lines();g.restore();
  clip(K,T,W-K-9,H-T-10);
  song.tracks.forEach((t,i)=>{
    if(!t.notes.length)return;
    let y=T+i*arrH-arrScroll;
    if(y+arrH<T||y>H)return;
    g.globalAlpha=t.mute?.32:1;
    for(let part of groupsFor(t)){
      let x=xOf(part.b),w=xOf(part.stop)-x;
      if(x>W||x+w<K)continue;
      round(x+1,y+5,Math.max(2,w-2),arrH-10,t.c+(selected.has(part.notes[0])?'50':'30'),5);rect(x+2,y+6,Math.max(1,w-4),2,t.c);
      clip(x+1,y,Math.max(1,w-2),arrH);text(part.label,Math.max(K,x)+8,y+20,t.c,'600 11px "Segoe UI"');
      let low=127,high=0;for(let n of part.notes){low=Math.min(low,n.p);high=Math.max(high,n.p)}
      if(t.sound.kind==='sample'&&!t.sound.slices&&part.notes.length===1&&w>12){
        let s=t.sound,n=part.notes[0],buf=s.reverse?reverseBuffer(s):attach(s);
        let data=buf.getChannelData(0),time=n.d*60/song.bpm,rate=2**(((s.mode==='shot'?0:n.p-s.root)+(s.fine+(n.cents||0))/100)/12)*(s.sync?song.bpm*buf.duration/(60*s.sync):1);
        let a=Math.floor((s.start*buf.duration+(n.offset||0)*rate)*buf.sampleRate),per=Math.max(1,time*rate*buf.sampleRate/w),limit=Math.floor(s.finish*data.length);
        for(let px=Math.max(0,Math.floor(K-x));px<Math.min(W-x,w);px++){
          let start=Math.floor(a+px*per),m=0;
          if(start>=limit)break;
          for(let j=start;j<Math.min(limit,start+per);j+=Math.max(1,Math.floor(per/45)))m=Math.max(m,Math.abs(data[j]));
          let h=Math.max(1,Math.min(20,m*23));rect(x+px,y+50-h,1,2*h,t.c);
        }
      }else for(let n of part.notes)rect(xOf(n.b)+2,y+arrH-15-(n.p-low)/Math.max(8,high-low)*(arrH-47),Math.max(1,n.d*P-1),3,t.c);
      g.restore();
    }
    g.globalAlpha=1;
  });
  g.restore();text('TRACK',12,15,'#8993a2','600 10px "Segoe UI"');
}
const firstB=t=>t.notes.reduce((x,n)=>Math.min(x,n.b),Infinity);
function paint(){
  if(!W||view==='mix'||view==='steps')return;
  rect(0,0,W,H,'#111419');rect(0,0,W,T,'#20242a');
  if(view==='roll')piano();else arrange();
  let x=xOf(playhead);if(x>=K&&x<W-7){rect(x,T-8,1,H-T,'#f5fff3d4');triangle(x,T-11,7,'#f2fcff')}
  let hx=$('scroll').firstChild,vy=$('scrollY').firstChild;
  $('scroll').style.left=K+'px';$('scrollY').style.bottom=(V+10)+'px';
  hx.style.left=(100*ox/tail())+'%';hx.style.width=(100*wide()/P/tail())+'%';
  vy.style.top=100*(view==='roll'?oy:arrScroll)/vTotal()+'%';vy.style.height=100*(bottom()-T)/vTotal()+'%';
}
function hit(x,y){let p=pOf(y),b=bOf(x);return tr().notes.findLast(n=>n.p===p&&n.b<=b&&n.b+Math.max(n.d,3/P)+.05/P>=b)}
function erase(n){if(n){selected.delete(n);tr().notes.splice(tr().notes.indexOf(n),1)}}
function seek(b){let was=playing;halt();playhead=clamp(b,0,lengthB());if(was)play().catch(fail);paint()}
grid.onpointerdown=e=>{
  grid.focus();e.preventDefault();
  let {offsetX:x,offsetY:y}=e,p=pOf(y),b=snapDown(bOf(x)),n=hit(x,y);
  grid.setPointerCapture(e.pointerId);
  let init=(type,extra={})=>drag={type,x,y,p,b,lastX:x,...extra};
  if(e.button===1){init('pan',{ox,oy});return}
  if(y<T){
    if(x<K)return;
    if(e.button===2){loopL=loopR=0;resync();paint();return}
    init('ruler',{before:playing});halt();playhead=clamp(snapTo(bOf(x)),0,lengthB());
    if(loopR&&(playhead<loopL||playhead>=loopR))loopL=loopR=0;
    paint();return;
  }
  if(view==='arrange'){
    let i=Math.floor((y-T+arrScroll)/arrH);if(!song.tracks[i])return;
    selectTrack(i);let part=groupsFor(tr()).findLast(c=>bOf(x)>=c.b&&bOf(x)<=c.stop);
    if(!part||x<K){selected.clear();paint();return}
    if(e.button===2){e.stopPropagation();clipOptions(e,tr(),part,snapTo(bOf(x)));return}
    checkpoint();
    let bunch=part.notes;
    if(e.ctrlKey){let id=crypto.randomUUID();bunch=bunch.map(n=>({...n,clip:id}));for(let n of bunch)tr().notes.push(n)}
    selected=new Set(bunch);init('clip',{notes:bunch.map(n=>({n,b:n.b})),events:tr().notes.length===bunch.length?copy(tr().events):[],min:part.b});
    return;
  }
  if(y>bottom()){
    if(x>K){checkpoint();init('velocity',{reset:e.button===2});editExprLane(x,y);paint()}
    else {e.stopPropagation();lanePicker(e)}
    return;
  }
  if(x<K){mouseKey=p;init('piano',{voice:audition(tr().sound,p,100,3)});paint();return}
  if(n&&e.button===2&&e.shiftKey){e.stopPropagation();noteMenu(e,n);return}
  if(n&&e.altKey&&e.button===0){toggleNoteMute([n]);return}
  if(e.button===2||tool==='erase'){checkpoint();init('erase');erase(n);paint();return}
  if((tool==='select'&&!n)||e.ctrlKey&&!n||e.shiftKey&&!n){
    if(!e.shiftKey)selected.clear();init('box',{toX:x,toY:y,orig:[...selected]});paint();return;
  }
  if(tool==='split'&&n){
    let at=snapTo(bOf(x)),end=n.b+n.d;if(at>n.b&&at<end){checkpoint();tr().notes.push({...n,b:at,d:end-at});n.d=at-n.b;commit()}return;
  }
  if(!n&&tool==='split')return;
  if(n){
    if(e.shiftKey&&selected.has(n)){selected.delete(n);paint();return}
    if(!selected.has(n)){if(!e.shiftKey)selected.clear();selected.add(n)}
    checkpoint();
    let resize=xOf(n.b+n.d)-x<Math.min(n.d*P*.38,8);
    if(e.ctrlKey&&!resize){let nodes=copy([...selected]);tr().notes.push(...nodes);selected=new Set(nodes)}
    init(resize?'resize':'move',{orig:[...selected].map(n=>({n,b:n.b,p:n.p,d:n.d}))});
    if(!n.muted)audition(tr().sound,n.p,n.v,.28,n);
  }else{
    checkpoint();let n={b,p,d:snap||.25,v:99};
    init('new',{n,group:addStamp(n)});
  }
  paint();
};
grid.onpointermove=e=>{
  let x=e.offsetX,y=e.offsetY,b=bOf(x),p=pOf(y),n=hit(x,y),d=drag;
  if(!d){
    let tip=view!=='roll'?'':y>bottom()?x<K?'Choose note controller':'Drag to draw · Right-click to reset':x>=K&&y>=T&&n?pitch(n.p)+'  ·  Velocity '+n.v+'  ·  Double-click for properties  ·  Shift + right-click for more':'';
    if(grid.title!==tip)grid.title=tip;
    grid.style.cursor=y<T?'pointer':view==='arrange'?'grab':x<K?'pointer':y>bottom()?'ns-resize':n&&xOf(n.b+n.d)-x<Math.min(n.d*P*.38,8)?'ew-resize':n?'move':'crosshair';
    return;
  }
  let raw=(x-d.x)/P,delta=snap?Math.round(raw/snap)*snap:raw;
  switch(d.type){
    case 'pan':ox=d.ox-raw;oy=d.oy+d.y-y;bound();break;
    case 'ruler':
      if(Math.abs(x-d.x)>5){
        loopL=clamp(Math.min(d.b,snapTo(b)),0,Math.max(0,lengthB()-.0625));
        loopR=clamp(Math.max(d.b,snapTo(b)),loopL+.0625,lengthB());looping=true;playhead=loopL;transport();
      }break;
    case 'box':{
      d.toX=x;d.toY=y;selected=new Set(d.orig);
      for(let n of tr().notes)if(n.b<=Math.max(b,bOf(d.x))&&n.b+n.d>=Math.min(b,bOf(d.x))&&n.p<=Math.max(p,d.p)&&n.p>=Math.min(p,d.p))selected.add(n);break;
    }
    case 'erase':if(x>K&&y> T&&y<bottom())erase(n);break;
    case 'new':for(let n of d.group)n.d=Math.max(snap||.03125,snapTo(b)-n.b);break;
    case 'velocity':editExprLane(x,y);break;
    case 'clip':delta=Math.max(-d.min,delta);d.notes.forEach(o=>o.n.b=o.b+delta);d.events.forEach((ev,i)=>tr().events[i][0]=Math.max(0,ev[0]+delta));break;
    case 'resize':for(let o of d.orig)o.n.d=Math.max(.015625,o.d+delta);break;
    case 'move':{
      if(scaleLock&&p!==d.p)p=nearest(p);
      let dp=p-d.p;for(let o of d.orig){delta=Math.max(-o.b,delta);dp=clamp(dp,-o.p,127-o.p)}
      for(let o of d.orig){o.n.b=o.b+delta;o.n.p=o.p+dp}
      if(d.lastP!==p&&p!==d.p)audition(tr().sound,p,84,.14);d.lastP=p;break;
    }
    case 'piano':if(p!==mouseKey){d.voice?.stop();d.voice=audition(tr().sound,p,100,3);mouseKey=p}break;
  }
  paint();status();
};
function release(){
  let d=drag;if(!d)return;drag=null;mouseKey=null;
  if(d.type==='piano')d.voice?.stop();
  else if(d.type==='ruler'){if(d.before)play().catch(fail)}
  else if(!['pan','box'].includes(d.type))commit();
  paint();status();
}
grid.onlostpointercapture=release;grid.onpointerup=release;grid.oncontextmenu=e=>e.preventDefault();
grid.ondblclick=e=>{
  if(view==='arrange'&&e.offsetY>T)setView('roll');
  else if(e.offsetY<T){loopL=loopR=0;resync();paint()}
  else if(view==='roll'&&e.offsetX>=K&&e.offsetY<bottom()&&!e.altKey&&!e.ctrlKey&&!e.shiftKey&&['select','draw'].includes(tool)){
    let n=hit(e.offsetX,e.offsetY);if(n)noteProperties(n);
  }
};
grid.onwheel=e=>{
  e.preventDefault();
  if(e.ctrlKey){setZoom(P*(e.deltaY>0?.85:1.18),e.offsetX)}
  else if(e.altKey&&view==='roll'){
    let n=e.offsetX>=K&&e.offsetY>=T&&e.offsetY<bottom()?hit(e.offsetX,e.offsetY):null;
    if(n){
      checkpoint();
      for(let target of selected.has(n)?selected:[n])target.v=clamp(target.v-(e.shiftKey?1:4)*Math.sign(e.deltaY),1,127);
      commit();toast(pitch(n.p)+'  ·  Velocity '+n.v,850);return;
    }
    let p=(e.offsetY-T+oy)/R;R=clamp(R+(e.deltaY>0?-2:2),7,48);oy=p*R-e.offsetY+T
  }
  else if(e.shiftKey||Math.abs(e.deltaX)>Math.abs(e.deltaY))ox+=(e.deltaX||e.deltaY)/P;
  else if(view==='roll')oy+=e.deltaY*.57;else arrScroll+=e.deltaY*.7;
  bound();paint();
};
for(let horiz of [true,false]){
  let s=$(horiz?'scroll':'scrollY');
  s.onpointerdown=e=>{
    let update=evt=>{
      let b=s.getBoundingClientRect();if(horiz)ox=tail()*(evt.clientX-b.left)/b.width-wide()/P/2;
      else {let v=vTotal()*(evt.clientY-b.top)/b.height-(bottom()-T)/2;if(view==='roll')oy=v;else arrScroll=v}
      bound();paint();
    };
    s.setPointerCapture(e.pointerId);update(e);s.onpointermove=update;s.onlostpointercapture=()=>s.onpointermove=null;
  }
}
function selection(){return selected.size?[...selected]:tr().notes}
function quantize(){
  if(!snap){toast('Choose a snap interval first.');return}
  checkpoint();for(let n of selection()){n.b=snapTo(n.b);n.d=Math.max(snap,snapTo(n.d))}commit();toast('Quantized to '+$('snap').selectedOptions[0].text);
}
function pasteNotes(data,at){
  if(!data.length)return;
  checkpoint();let offset=at-firstB({notes:data}),notes=data.map(n=>({...n,b:n.b+offset}));
  selected=new Set(notes);tr().notes.push(...notes);commit();
  if(xOf(at)>W-10||xOf(at)<K)ox=Math.max(0,at-1);bound();paint();
}
function duplicate(){let data=selection();if(data.length)pasteNotes(data,Math.ceil((end({notes:data})-1e-7)/(snap||.25))*(snap||.25))}
function removeNotes(){if(!selected.size)return;checkpoint();tr().notes=tr().notes.filter(n=>!selected.has(n));selected.clear();commit()}
function transpose(dp,db=0){if(!selected.size)return;checkpoint();for(let n of selected){n.p=clamp(n.p+dp,0,127);n.b=Math.max(0,n.b+db)}commit()}
