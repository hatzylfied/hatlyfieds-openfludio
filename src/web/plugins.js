'use strict';
{
 const css=document.createElement('style');
 css.textContent=`
 #vstDesk{padding:10px 20px}
 #vstFilter{min-width:80px;flex:1}
 #vstRows{margin-top:16px;border-radius:12px;padding:8px 14px;max-height:47vh;min-height:120px;overflow:auto;scrollbar-gutter:stable;background:var(--bg)}
 #vstRows .vstControl{display:grid;grid-template-columns:30% minmax(100px,1fr) 100px;align-items:center;gap:14px;padding:10px 4px;content-visibility:auto;contain-intrinsic-size:auto 44px}
 #vstRows label+label{border-top:1px solid var(--stroke)}
 #vstRows input{width:100%;margin:0}
 #vstRows span,#vstRows output{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
 #vstRows output{text-align:right;font:12px var(--mono);color:var(--green)}
 #vstRows .vstControl:focus-within span{color:var(--green)}
 #vstRows p,#vstHint{font-size:12px;line-height:1.55;color:var(--dim)}
 #pluginDesk #dllView{min-width:85px}
 #pluginDesk .openDll{font-size:12px}
 #pluginDesk .openDll span{flex:1}
 #vstControls,#render,#vHear{min-height:32px}
 #render,#vHear{flex:1}
 `;
 document.head.append(css)
}
// A note audition renders a short isolated passage through the same worker as export.
// Rendering is serialized by the host. Native plugins never run in the WebView.
function pluginCall(handle,op,extra={}){
 return native('vst',{token:handle.token,request:{op,...extra}});
}
function vstValues(sound,handle){
 if(!Array.isArray(sound.vstValues))return [];
 return sound.vstValues.slice(0,2048).filter(a=>Array.isArray(a)&&a.length===2&&Number.isInteger(a[0])&&a[0]>=0&&a[0]<handle.meta.parameters&&Number.isFinite(a[1])&&a[1]>=0&&a[1]<=1);
}
async function syncVstSettings(sound,handle){
 const values=vstValues(sound,handle),program=Number.isInteger(sound.program)?clamp(sound.program,0,Math.max(0,handle.meta.programs-1)):0;
 const signature=JSON.stringify([program,values]);
 if(signature===handle.applied)return;
 if(handle.meta.programs&&(program!==handle.program||!handle.applied&&program>0)){
  await pluginCall(handle,'program',{index:program});handle.program=program;
 }
 if(values.length)await pluginCall(handle,'update',{values});
 if(handle.applied)renders.delete(sound.uid);
 handle.applied=signature;
}
async function attachInstrument(catalogId){
 const target=tr(),old=target.sound,response=await native('plugin',{catalogId});
 if(!response)return false;
 const meta=response.meta,uid=crypto.randomUUID();
 const same=old.kind==='plugin'&&old.name===meta.name&&(!old.vstFormat||old.vstFormat===meta.format)&&(!catalogId||!old.catalogId||catalogId===old.catalogId);
 let patch={...(same?old:bank[0]),name:meta.name,kind:'plugin',uid,program:same?old.program||0:0,cut:same?old.cut:19500,catalogId,vstFormat:meta.format};
 response.program=0;
 try{
  await syncVstSettings(patch,response);
  if(target!==tr()||target.sound!==old){await native('release',{token:response.token});return false}
 }catch(error){await native('release',{token:response.token});throw error}
 plugins.set(uid,response);replace(patch);
 if(meta.editor&&prefs.openEditor&&meta.format!=='VST3')await pluginCall(response,'edit');
 return true;
}
function auditionPlugin(s,p,v,d){
 const handle=plugins.get(s.uid);
 if(!handle){toast('Reconnect '+s.name+' to preview notes');return}
 const ctx=audio(),length=clamp(d,.05,1.35);
 let source,volume,stopped=false;
 (async()=>{
  await syncVstSettings(s,handle);
  if(stopped)return;
  const result=await pluginCall(handle,'render',{bpm:song.bpm,duration:length+.25,events:[[0,144,p,clamp(Math.round(v),1,127)],[length,128,p,0]]});
  if(stopped||plugins.get(s.uid)!==handle)return;
  const pcm=new Int16Array(bytes64(result.pcm).buffer),buf=ctx.createBuffer(2,pcm.length/2,result.rate);
  for(let c=0;c<2;c++){
   const data=buf.getChannelData(c);
   for(let i=0;i<data.length;i++)data[i]=pcm[2*i+c]/32768;
  }
  source=ctx.createBufferSource();source.buffer=buf;
  volume=gain(ctx,.62*song.master,ctx.destination);
  source.connect(volume);source.onended=()=>volume.disconnect();source.start();
  volume.gain.setTargetAtTime(0,ctx.currentTime+buf.duration-.04,.008);
 })().catch(error=>{if(!stopped)fail(error)});
 return {stop(){
  stopped=true;
  if(source){volume.gain.cancelScheduledValues(ctx.currentTime);volume.gain.setTargetAtTime(0,ctx.currentTime,.009);source.stop(ctx.currentTime+.06)}
 }};
}
function instrumentControls(s,handle){
 const frozen='<p>The saved render is ready to play. Reconnect the instrument to edit its sound or notes.</p>';
 let buttons=frozen;
 if(handle){
  const m=handle.meta;
  buttons=(m.editor?'<button id="vEdit" class="line">Open plugin window</button>':'')+
    (m.programs?'<label>Program<select id="program">'+Array.from({length:m.programs},(_,i)=>'<option value="'+i+'" '+(i===s.program?'selected':'')+'>Preset '+(i+1)+'</option>').join('')+'</select></label>':'')+
    (m.parameters?'<button class="line" id="vstControls">'+icon('mix',14)+'Parameters · '+m.parameters+'</button>':'')+
    '<div class="row"><button id="vHear" class="line">'+icon('play',12)+'Test</button><button id="render" title="Update frozen track audio" class="primary">Render</button></div>'+
    '<p>'+(m.format==='VST3'?'Experimental VST3 · use Parameters if an editor is unavailable.':'Render after editing the native window.')+' Note previews use short renders.</p>';
 }
 return '<div class="stack">'+buttons+'<button id="reconnect" class="line">'+(handle?'Change plugin':'Reconnect plugin')+'</button></div>';
}
function bindInstrument(s,t){
 let handle=plugins.get(s.uid);
 $('reconnect').onclick=()=>library('plugins');
 if(!handle)return;
 if($('vEdit'))$('vEdit').onclick=()=>pluginCall(handle,'edit').catch(fail);
 if($('vstControls'))$('vstControls').onclick=()=>instrumentPanel(s,handle).catch(fail);
 $('vHear').onclick=()=>auditionPlugin(s,60,98,.5);
 if($('program'))$('program').onchange=async e=>{
  let program=+e.target.value;
  try{
   await pluginCall(handle,'program',{index:program});handle.program=program;
   if(t.sound!==s)return;
   checkpoint();s.program=program;delete s.vstValues;handle.applied=JSON.stringify([program,[]]);renders.delete(s.uid);commit();
   auditionPlugin(s,60,94,.5);
  }catch(error){e.target.value=s.program;fail(error)}
 };
 $('render').onclick=async e=>{
  let button=e.currentTarget;button.disabled=true;button.textContent='Rendering…';
  try{
   halt();await renderPlugin(t,clock(song),clock(song).sec(Math.max(1,end(t)))+2,true);
   if(song.tracks.includes(t)&&t.sound===s){drawPatch();dirty();toast('Instrument rendered')}
  }catch(error){fail(error)}
  finally{button.disabled=false;button.textContent='Render'}
 };
}
async function instrumentPanel(s,handle){
 dialog(s.name+' · Parameters','<section id="vstDesk"><div class="row"><input id="vstFilter" class="text" type="search" placeholder="Find a parameter"><button class="line" id="vstRead">Read plugin</button><button id="vstPreview" class="line">'+icon('play',14)+'Audition</button></div><div id="vstRows">Reading controls…</div><p id="vstHint">Apply saves the exposed values with your project. Use the plugin’s own preset manager for custom data.</p></section><div class="libfoot"><button id="vstCancel">Cancel</button><div class="space"></div><button id="vstApply" class="primary" disabled>Apply controls</button></div>',false);
 let root=$('vstDesk'),list=$('vstRows'),filter=$('vstFilter'),read=$('vstRead'),apply=$('vstApply'),params=[],busy=false;
 let original=null,edited=false,preview;
 const values=()=>params.map(p=>[p.index,p.value]);
 function draw(){
  const q=filter.value.toLowerCase().trim();
  let filtered=params.filter(p=>(p.name+' '+(p.index+1)).toLowerCase().includes(q));
  list.innerHTML=filtered.map(p=>'<label class="vstControl"><span>'+esc(p.name||'Control '+(p.index+1))+'</span><input type="range" min="0" max="1" step="'+(p.steps?1/p.steps:.001)+'" value="'+p.value+'"><output>'+esc(p.display?(p.display+' '+p.units):(p.value*100).toFixed(1)+'%')+'</output></label>').join('')||'<p>No matching controls</p>';
  [...list.querySelectorAll('input')].forEach((el,i)=>{
   rangeStyle(el);el.oninput=()=>{
    let p=filtered[i];p.value=+el.value;p.display='';edited=true;
    rangeStyle(el);el.nextSibling.textContent=(p.value*100).toFixed(1)+'%';
   };
  })
 }
 async function run(fn){
  if(busy)return;
  busy=true;read.disabled=apply.disabled=true;
  try{await fn()}catch(error){fail(error)}
  finally{busy=false;read.disabled=false;apply.disabled=!params.length}
 }
 async function fetchParameters(){
  await syncVstSettings(s,handle);
  params=await pluginCall(handle,'parameters');
  if(!root.isConnected)return;
  original=values();edited=false;draw()
 }
 read.onclick=()=>run(fetchParameters);filter.oninput=draw;
 $('vstPreview').onclick=()=>run(async()=>{
  if(!params.length)return;
  if(edited)await pluginCall(handle,'update',{values:values()});
  preview?.stop();
  if(root.isConnected)preview=auditionPlugin(s,60,98,.64);
 });
 let accepted=false;
 const cleanup=new MutationObserver(()=>{
  if(root.isConnected)return;
  cleanup.disconnect();preview?.stop();
  if(!accepted&&edited&&original?.length)pluginCall(handle,'update',{values:original}).catch(fail)
 });
 cleanup.observe($('dialog'),{childList:true});
 $('vstCancel').onclick=closeDialog;
 apply.onclick=()=>run(async()=>{
  let state=values();
  if(edited)await pluginCall(handle,'update',{values:state});
  if(!root.isConnected||s!==tr().sound)return;
  accepted=true;checkpoint();s.vstValues=state;
  handle.applied=JSON.stringify([s.program||0,state]);
  renders.delete(s.uid);closeDialog();commit();toast('Saved '+state.length+' controls');
 });
 filter.focus();await run(fetchParameters)
}
