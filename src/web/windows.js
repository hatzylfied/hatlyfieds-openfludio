'use strict';
let rollRevision=0;
const floating=new Map();
function bindFloat(el,key,i){
 const tab=el.firstChild,b=document.createElement('button');
 b.textContent='↗';b.title='Pop out piano roll · Drag tab away to detach';b.style.cssText='display:flex;align-items:center;justify-content:center;flex:none;width:24px;font-size:17px;color:var(--tc);opacity:1';
 tab.after(b);b.onclick=()=>detachRoll(key);
 let start;
 tab.onpointerdown=e=>{if(!e.button){start=e.clientY;tab.setPointerCapture(e.pointerId)}};
 tab.onpointermove=e=>{if(start!=null&&e.buttons===1&&(Math.abs(e.clientY-start)>48||e.clientX<3||e.clientX>innerWidth-3)){start=null;tab.releasePointerCapture(e.pointerId);detachRoll(key)}};
 tab.onpointercancel=()=>start=null;
 tab.onclick=e=>{if(start!=null||!e.detail)goTab(i);start=null};
}
function detachRoll(key){
 let old=floating.get(key);if(old&&!old.closed){old.focus();return old}
 let w=window.open('about:blank','_blank','popup,width=890,height=580');
 if(!w){toast('Could not open track window');return}
 floating.set(key,w);
 const track=()=>song.tracks.find(t=>t.tabId===key);
 let timer,gesture,velocityHint=0;
 function dock(){
  clearInterval(timer);if(floating.get(key)!==w)return;
  floating.delete(key);if(!w.closed)w.close();
  if(track())goTab(song.tracks.indexOf(track()));
 }
 setTimeout(()=>{
 if(w.closed||!track())return dock();
 const doc=w.document;
 doc.body.style.cssText='margin:0;background:#14171e;color:#eef2fa;font:14px Segoe UI;display:flex;flex-direction:column;height:100vh;overflow:hidden;user-select:none';
 doc.body.innerHTML='<style>header,footer{display:flex;gap:6px;align-items:center;padding:10px 12px}strong{flex:1;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}button,select{cursor:pointer;background:#292f3b;border:0;border-radius:6px;padding:8px;color:white}button:hover{background:#414b60}nav{display:flex;align-items:center;gap:6px;padding:0 12px 9px;border-bottom:1px solid #ffffff20}nav button{font-size:12px;padding:6px 10px}nav span{margin-left:auto;font-size:12px}button.on{color:var(--on);background:var(--accent)}canvas{flex:1;min-height:0;width:100%;cursor:crosshair}footer{color:#bac1d1;font-size:12px}</style><header><strong></strong><button>Play</button><button>Undo</button><button>Redo</button><select title="Snap"><option value=".5">1/8</option><option selected value=".25">1/16</option><option value=".125">1/32</option></select><button>−</button><button>+</button><button>↙ Dock</button></header><nav><button id="soloFloat">Solo</button><button id="muteFloat">Mute</button><button id="fitFloat">Fit notes</button><button id="tileFloat">Tile</button><button id="pinFloat">Pin on top</button><span id="rollInfo"></span></nav><canvas></canvas><footer>Drag to move · Right edge resizes · Right-click erases · Alt + wheel for velocity · Shift + wheel for time</footer>';
 const cv=doc.querySelector('canvas'),ctx=cv.getContext('2d'),title=doc.querySelector('strong'),buttons=doc.querySelectorAll('header button'),step=()=>+doc.querySelector('select').value;
 let scale=64,left=0,top=clamp((track().notes[0]?.p??60)+10,20,127),last='',hit=[];
 const by=id=>doc.getElementById(id);
 for(let prop of ['solo','mute'])by(prop+'Float').onclick=()=>{
  let t=track();checkpoint();t[prop]=!t[prop];commit(false);updateMix();refresh();last='';
 };
 by('tileFloat').onclick=()=>native('tile').catch(fail);
 by('pinFloat').onclick=e=>{w.chrome.webview.postMessage('pin');e.currentTarget.classList.toggle('on')};
 by('fitFloat').onclick=()=>{
  let t=track();scale=clamp((cv.clientWidth-64)/Math.max(1,end(t)),2,250);left=0;
  let high=t.notes.reduce((p,n)=>Math.max(p,n.p),0);top=clamp((high||60)+2,12,127);last='';
 };
 const actions=[()=>$('play').click(),()=>travel(historyBack,historyNext),()=>travel(historyNext,historyBack),()=>scale=Math.max(16,scale/1.3),()=>scale=Math.min(250,scale*1.3),dock];
 buttons.forEach((b,i)=>b.onclick=()=>{last='';actions[i]()});
 function draw(){
  let t=track();if(w.closed||!t||floating.get(key)!==w)return dock();
  let W=cv.clientWidth,H=cv.clientHeight,r=w.devicePixelRatio;
  if(prefs.followRoll&&playing&&(playhead<left||playhead>=left+(W-48)/scale))left=Math.max(0,playhead-.5);
  let sig=[prefs.theme,prefs.accent,t.solo,t.mute,rollRevision,W,H,r,t.name,t.c,left,top,scale,playing,playhead,t.notes.length,historyBack.length,historyNext.length].join('|');
  if(last===sig&&!gesture)return;last=sig;
  if(doc.title!==t.name+' • OpenFludio'){doc.title=t.name+' • OpenFludio';title.textContent=t.name}
  let skin=skins[prefs.theme];
  doc.body.style.background=skin[3];doc.body.style.color=skin[6];
  doc.body.style.setProperty('--accent',prefs.accent);doc.body.style.setProperty('--on',document.documentElement.style.getPropertyValue('--onaccent'));
  for(let prop of ['solo','mute'])by(prop+'Float').classList.toggle('on',!!t[prop]);
  if(Date.now()>velocityHint)by('rollInfo').textContent=t.notes.length+' notes';
  buttons[0].textContent=playing?'Pause':'Play';buttons[5].style.background=t.c;buttons[5].style.color='#10141a';
  cv.width=W*r;cv.height=H*r;ctx.scale(r,r);ctx.font='12px Segoe UI';
  function rect(x,y,a,b,c){ctx.fillStyle=c;ctx.fillRect(x,y,a,b)}
  function label(s,x,y){ctx.fillStyle=skin[7];ctx.fillText(s,x,y)}
  for(let p=top,y=26;y<H&&p>=0;y+=20,p--){
   let black=[1,3,6,8,10].includes(p%12);
   rect(0,y,W,19,black?skin[10]:skin[9]);rect(0,y,48,19,black?skin[2]:skin[11]);
   if(!(p%12))label('C'+(p/12-1),12,y+14)
  }
  ctx.save();ctx.beginPath();ctx.rect(48,0,W,H);ctx.clip();
  for(let b=Math.floor(left);b<left+W/scale;b++){
   let x=48+(b-left)*scale;rect(x,26,1,H,b%barSize()?skin[5]:skin[8]);if(!(b%barSize()))label(1+b/barSize(),x+5,18)
  }
  hit=[];for(let n of t.notes){
   let x=48+(n.b-left)*scale,y=26+(top-n.p)*20,a=Math.max(4,n.d*scale-1);
   if(x>W||x+a<48||y<26||y>H)continue;
   rect(x,y+1,a,17,gesture?.n===n?'white':n.muted?skin[8]:n.tint||t.c);hit.push({x,y,a,n})
  }
  rect(48+(playhead-left)*scale,0,2,H,prefs.accent);ctx.restore()
 }
 function point(e){let x=e.offsetX,y=e.offsetY;return {x,y,p:clamp(top-Math.floor((y-26)/20),0,127),b:Math.max(0,Math.floor((left+(x-48)/scale)/step())*step())}}
 cv.oncontextmenu=e=>e.preventDefault();
 cv.ondblclick=e=>{
  let h=hit.findLast(o=>e.offsetX>=o.x&&e.offsetX<=o.x+o.a&&e.offsetY>=o.y&&e.offsetY<o.y+20);
  if(h){let trackIndex=song.tracks.indexOf(track());goTab(trackIndex);window.focus();noteProperties(h.n)}
 };
 cv.onpointerdown=e=>{
  let {x,y,p,b}=point(e),t=track();last='';
  if(y<26)return seek(b);if(x<48)return audition(t.sound,p);
  let h=hit.findLast(o=>x>=o.x&&x<=o.x+o.a&&y>=o.y&&y<o.y+20),n=h?.n;
  if(e.button===2){if(n&&t.notes.includes(n)){checkpoint();selected.delete(n);t.notes.splice(t.notes.indexOf(n),1);commit()}return}
  if(e.button||gesture)return;
  cv.setPointerCapture(e.pointerId);checkpoint();
  if(!n){n={p,b,d:step(),v:104};t.notes.push(n)}
  gesture={n,x,b:n.b,d:n.d,resize:!h||x>h.x+h.a-Math.min(7,h.a*.35)};
  audition(t.sound,n.p);draw()
 };
 cv.onpointermove=e=>{
  if(!gesture)return;
  let {n,x,b,d,resize}=gesture,delta=Math.round((e.offsetX-x)/scale/step())*step();
  if(resize)n.d=Math.max(step(),d+delta);else{n.b=Math.max(0,b+delta);n.p=point(e).p}
 };
 function finish(){if(gesture){gesture=null;last='';commit()}}
 cv.onlostpointercapture=finish;cv.onpointerup=finish;w.addEventListener('blur',finish);
 cv.onwheel=e=>{e.preventDefault();if(e.altKey){
   let h=hit.findLast(o=>e.offsetX>=o.x&&e.offsetX<=o.x+o.a&&e.offsetY>=o.y&&e.offsetY<o.y+20);
   if(h){checkpoint();h.n.v=clamp(h.n.v-4*Math.sign(e.deltaY),1,127);commit();velocityHint=Date.now()+950;by('rollInfo').textContent='Velocity '+h.n.v}
  }else if(e.ctrlKey)actions[e.deltaY>0?3:4]();else if(e.shiftKey||e.deltaX)left=Math.max(0,left+(e.deltaX||e.deltaY)/scale);else top=clamp(top-3*Math.sign(e.deltaY),Math.min(127,Math.floor((cv.clientHeight-26)/20)),127)};
 doc.onkeydown=e=>{let k=e.key.toLowerCase();if(k===' '||e.ctrlKey&&['z','y','s'].includes(k)){e.preventDefault();if(k==='s')document.dispatchEvent(new KeyboardEvent('keydown',{key:'s',ctrlKey:true,bubbles:true}));else actions[k===' '?0:k==='y'||e.shiftKey?2:1]()}};
 closeTrackTab(key);timer=setInterval(draw,33);draw()
 },180);
 return w
}
