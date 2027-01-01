'use strict';
let openTracks=[],trackViews=new Map(),tabSelections=new Map();
const savedTabs=new WeakMap();
function ensureTrackIds(){
 const ids=new Set();
 for(const t of song.tracks){
  if(typeof t.tabId!=='string'||!/^[\da-f-]{36}$/.test(t.tabId)||ids.has(t.tabId))t.tabId=crypto.randomUUID();
  ids.add(t.tabId);
 }
 openTracks=openTracks.filter(id=>ids.has(id));
}
function rememberTrack(){
 if(!tr()?.tabId||!['roll','steps'].includes(view))return;
 let id=tr().tabId,prior=trackViews.get(id)||{};
 trackViews.set(id,{...prior,view,...(view==='roll'?{P,R,ox,oy,snap,tool}:{page:stepPage})});
 tabSelections.set(id,[...selected]);
}
function tabData(){
 rememberTrack();return {active:tr().tabId,open:[...openTracks],views:openTracks.map(k=>trackViews.get(k)||{})};
}
function initTabs(){for(let p of floating.values())p.close();floating.clear();
 trackViews.clear();tabSelections.clear();openTracks=[];ensureTrackIds();
 let state=savedTabs.get(song),ids=song.tracks.map(t=>t.tabId);
 if(state&&Array.isArray(state.open)&&Array.isArray(state.views)){
  idx=Math.max(0,ids.indexOf(state.active));
  state.open.forEach((key,i)=>{
   if(!ids.includes(key)||openTracks.includes(key))return;
   openTracks.push(key);
   let v=state.views[i]||{},p={view:v.view==='steps'?'steps':'roll',page:Number.isInteger(v.page)?clamp(v.page,0,100000):0};
   if([v.P,v.R,v.ox,v.oy].every(Number.isFinite)){
    Object.assign(p,{P:clamp(v.P,1.5,340),R:clamp(v.R,8,50),ox:v.ox,oy:v.oy,snap:v.snap,tool:v.tool});
   }
   trackViews.set(key,p);
  });
 }else openTracks=ids.slice(0,4);
}
function restoreTrack(){
 let v=trackViews.get(tr().tabId);
 if(!v)return;
 if(view==='steps'&&Number.isInteger(v.page)){stepPage=v.page;steps()}
 if(view==='roll'&&v.P){
  R=v.R;ox=v.ox;oy=v.oy;setZoom(v.P);
  let choice=[...$('snap').options].find(o=>+o.value===v.snap);
  if(choice){snap=v.snap;$('snap').value=choice.value}
  if(['draw','erase','split','select'].includes(v.tool))toolSet(v.tool);
  bound();paint();
 }
}
function goTab(i){
 if(i<0||!song.tracks[i]||drag)return;
 rememberTrack();idx=i;
 let id=tr().tabId;
 selected=new Set((tabSelections.get(id)||[]).filter(n=>tr().notes.includes(n)));
 trackList();inspector();
 setView(trackViews.get(id)?.view==='steps'?'steps':'roll');restoreTrack();
 $('tracks').children[i]?.scrollIntoView({block:'nearest'});
 $('inspector').scrollTop=0;status();grid.focus({preventScroll:true});
}
function closeTrackTab(key){
 let n=openTracks.indexOf(key);
 if(n<0||openTracks.length===1)return;
 openTracks.splice(n,1);
 if(key===tr().tabId)goTab(song.tracks.findIndex(t=>t.tabId===openTracks[Math.min(n,openTracks.length-1)]));
 else renderTrackTabs();
}
function renderTrackTabs(){
 ensureTrackIds();
 if(!openTracks.includes(tr().tabId))openTracks.push(tr().tabId);
 let bar=$('openTracks');
 bar.innerHTML=openTracks.map(key=>{
  let i=song.tracks.findIndex(t=>t.tabId===key),t=song.tracks[i];
  return '<div class="trackTab '+(i===idx?'chosen':'')+'" style="--tc:'+t.c+'"><button role="tab" aria-selected="'+(i===idx)+'" title="'+esc(t.name+' · '+t.sound.name)+'">'+icon(symbol(t.sound),15)+'<span>'+esc(t.name)+'</span></button>'+(openTracks.length>1?'<button title="Close tab · Keep track" aria-label="Close tab">'+icon('close',12)+'</button>':'')+'</div>';
 }).join('');
 [...bar.children].forEach((el,n)=>{
  let key=openTracks[n],i=song.tracks.findIndex(t=>t.tabId===key);
  bindFloat(el,key,i);
  if(el.children[2])el.children[2].onclick=()=>closeTrackTab(key);
  el.onauxclick=e=>{if(e.button===1)closeTrackTab(key)};
 });
 let a=bar.querySelector('.chosen');if(a)a.scrollIntoView({block:'nearest',inline:'nearest'});
}
$('openTracks').onwheel=e=>{if(e.deltaY){e.preventDefault();$('openTracks').scrollLeft+=e.deltaY}};
$('plusTab').onclick=e=>menu(e,[['New instrument track','plus',()=>instpacks('voices',true)],['New drum track','drum',()=>instpacks('drums',true)],null,...song.tracks.map((t,i)=>[t.name,symbol(t.sound),()=>goTab(i),openTracks.includes(t.tabId)?'Open':''])]);
function cycleTab(dir){
 let i=(openTracks.indexOf(tr().tabId)+dir+openTracks.length)%openTracks.length;
 goTab(song.tracks.findIndex(t=>t.tabId===openTracks[i]));
}
