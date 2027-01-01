'use strict';
let calls=new Map(),seq=0,libraryItems=[],historyBack=[],historyNext=[],pending=null,changed=false,previewVoice,previewID=0,libPick=null;
chrome.webview.addEventListener('message',e=>{
  if(e.data.midi){midiInput(...e.data.midi);return}
  let {id,value,error}=e.data,p=calls.get(id);if(!p)return;calls.delete(id);
  error?p.reject(Error(error)):p.resolve(value);
});
function native(cmd,props={}){
  return new Promise((resolve,reject)=>{let id=++seq;calls.set(id,{resolve,reject});chrome.webview.postMessage({id,cmd,...props})});
}
async function saveBytes(bytes,ext,name){
  let key=crypto.randomUUID();
  for(let i=0;i<bytes.length;i+=512*1024)await native('chunk',{key,data:base64(bytes.subarray(i,i+512*1024))});
  let saved=await native('save',{key,name,ext});
  if(saved)toast(ext.toUpperCase()+' saved');else toast('');return saved;
}
function dirty(value=true){changed=value;scheduleDraft(value);$('title').classList.toggle('dirty',value);native('dirty',{value}).catch(fail)}
function snapshot(){return {song:copy(song),idx}}
function checkpoint(){if(!pending)pending=snapshot()}
function commit(replay=true){rollRevision++;
  if(pending&&JSON.stringify(pending.song)!==JSON.stringify(song)){
    historyBack.push(pending);if(historyBack.length>60)historyBack.shift();historyNext=[];dirty();
    if(replay)resync();
  }
  pending=null;bound();status();paint();if(view==='steps')steps();
}
function travel(from,to){
  if(!from.length)return;
  halt();to.push(snapshot());let p=from.pop();song=p.song;idx=p.idx;selected.clear();pending=null;dirty();refresh();centerPitch();paint();
}
function transport(){
  $('play').innerHTML=icon(playing?'pause':'play',19);$('loop').classList.toggle('on',looping);$('metro').classList.toggle('on',metro);$('record').classList.toggle('on',recording);
  $('meter').textContent=song.meter.join('/');status();
}
function status(){
  $('undo').disabled=!historyBack.length;$('redo').disabled=!historyNext.length;
  $('noteCount').textContent=(selected.size?selected.size+' selected  ·  ':'')+tr().notes.length+(tr().notes.length===1?' note':' notes');
  $('hint').textContent=tr().sound.drums?(recording?'Recording drums · Click Record to stop':'Pads · A S D F   G H J K   Z X C V   1 2 3 4   ·   R to record'):recording?'Recording · A W S E D F T G Y H U J K':view==='arrange'?'Drag clips   ·   Ctrl + drag copies   ·   Right-click for clip tools':view==='steps'?'Right-click a row name to fill every fourth step':view==='mix'?'Drag to mix   ·   M mute   ·   S solo':tool==='draw'?'Draw or drag notes   ·   Right-click to erase   ·   Ctrl + wheel to zoom':tool==='select'?'Drag a box to select   ·   Shift to add   ·   Delete to remove':tool==='split'?'Click a note to split at the grid':'Paint over notes to erase';
}
function refresh(){
  document.title=song.name+(liteEdition?' • OpenFludio Lite':' • OpenFludio');$('title').textContent=song.name;$('bpm').value=+song.bpm.toFixed(2);$('bpm').style.width=clamp(String($('bpm').value).length*9+10,42,76)+'px';
  transport();trackList();inspector();masterUI();paint();if(view==='mix')mixer();if(view==='steps')steps();
}
function reset(songNew){
  halt();song=songNew;idx=0;initTabs();pending=null;historyBack=[];historyNext=[];selected.clear();loopL=loopR=playhead=0;arrScroll=ox=0;dirty(false);setView(trackViews.get(tr().tabId)?.view||'roll');refresh();restoreTrack();$('tracks').children[idx]?.scrollIntoView({block:'nearest'});
  const used=new Set(song.tracks.map(t=>t.sound.uid)),ids=new Set(song.tracks.map(t=>t.sound.id));
  for(let [key,p] of plugins)if(!used.has(key)){native('release',{token:p.token}).catch(fail);plugins.delete(key)}
  for(let key of renders.keys())if(!used.has(key))renders.delete(key);
  for(let key of assets.keys())if(!ids.has(key)&&!fontIds.has(key)&&!factoryIds.has(key))assets.delete(key);
  sampleCache.clear();
  if(tr().notes.length&&firstB(tr())>=wide()/P){ox=Math.max(0,Math.floor(firstB(tr())/barSize())*barSize());paint()}
}
const fileBase=s=>s.replace(/\.[^.]+$/,'').slice(0,100);
function projectData(){
  let files={},frozen={};
  for(let t of song.tracks){
    let s=t.sound;
    if(['sample','font'].includes(s.kind))files[s.id]=packedAsset(s.id);
    if(s.kind==='plugin'){
      let audio=renders.get(s.uid);if(!audio)throw Error('Render '+s.name+' before saving.');
      frozen[s.uid]={data:audio.pcm,sig:audio.sig};
    }
  }
  return {version:1,song,files,frozen,tabs:tabData()};
}
function validPatch(s){
  if(!s||!['synth','sample','kit','plugin','font'].includes(s.kind)||typeof s.name!=='string')throw Error('Invalid instrument.');
  if(s.drums&&!kitValid(s))throw Error('Invalid drum kit.');
  if(s.cat&&(!Number.isFinite(s.purr)||!Number.isFinite(s.glide)))throw Error('Invalid cat synthesizer settings.');
  if(s.slices&&(!Array.isArray(s.slices)||s.slices.length<2||s.slices.length>65||s.slices.some((x,i)=>!Number.isFinite(x)||x<0||x>1||i&&x<=s.slices[i-1])))throw Error('Invalid slice markers.');
  if(s.sync!=null&&(!Number.isFinite(s.sync)||s.sync<0||s.sync>512))throw Error('Invalid sync length.');
  if(s.kind==='font'&&(!Number.isInteger(s.index)||typeof s.bankName!=='string'))throw Error('Invalid SoundFont patch.');
  for(let field of ['wave','wave2'])if(!['sine','triangle','sawtooth','square'].includes(s[field]))throw Error('Unknown waveform.');
  for(let k of ['a','d','s','r','mix','tune','fine','res','cut','start','finish']){
    let v=s[k],[_,lo,hi]=params[k];if(!Number.isFinite(v)||v<lo||v>hi)throw Error('Invalid instrument setting '+k);
  }
  if(!(s.finish>s.start)||!Number.isInteger(s.root)||s.root<0||s.root>127||!Number.isInteger(s.oct)||Math.abs(s.oct)>2||!['shot','hit','pitch','loop'].includes(s.mode))throw Error('Invalid sample settings.');
}
async function unpack(data){
  if(data.version!==1||!data.song?.tracks?.length)throw Error('Unknown OpenFludio project format.');
  let p=data.song;
  const finite=(v,min,max)=>Number.isFinite(v)&&v>=min&&v<=max;
  if(typeof p.name!=='string'||!finite(p.bpm,1,10000)||!finite(p.master,0,1.3)||!finite(p.length,.001,10000000)||!finite(p.meter[0],1,255)||!finite(p.meter[1],1,64)||!Array.isArray(p.tempos)||!Array.isArray(p.meters)||!Array.isArray(p.tracks))throw Error('Invalid project timing.');
  for(let m of p.tempos)if(!finite(m.b,0,1e7)||!finite(m.v,1,10000))throw Error('Invalid tempo change.');
  let mapped=new Map();
  for(let t of p.tracks){
    if(typeof t.name!=='string'||!/^#[0-9a-f]{6}$/i.test(t.c)||!Array.isArray(t.notes)||!Array.isArray(t.events)||!finite(t.vol,0,1.3)||!finite(t.pan,-1,1)||!finite(t.space,0,1)||!finite(t.delay,0,1))throw Error('Invalid track.');
    for(let n of t.notes)if(!finite(n.b,0,1e7)||!finite(n.d,.000001,1e7)||!Number.isInteger(n.p)||!finite(n.p,0,127)||!finite(n.v,1,127))throw Error('Invalid note.');
    for(let n of t.notes)validateNoteExpression(n);
    for(let e of t.events)if(!Array.isArray(e)||e.length!==4||!finite(e[0],0,1e7)||![160,176,208,224].includes(e[1])||!finite(e[2],0,127)||!finite(e[3],0,127))throw Error('Invalid MIDI event.');
    for(let lane of [t.lane,t.panLane,t.sweepLane])if(lane!==undefined&&(!Array.isArray(lane)||lane.some((x,i)=>!finite(x.b,0,1e7)||!finite(x.v,0,1)||i&&x.b<=lane[i-1].b)))throw Error('Invalid automation');
    if(t.fx!==undefined&&(!t.fx||typeof t.fx!=='object'||Object.keys(fxDefaults).some(k=>!finite(t.fx[k],-18,18))))throw Error('Invalid effects');
    let s=t.sound;validPatch(s);if(s.drums)await loadKit(s);
    if(s.kind==='sample'){
      if(!mapped.has(s.id))mapped.set(s.id,await restoreAsset(data.files[s.id],s));
      s.id=mapped.get(s.id);
    }else if(s.kind==='font'){
      if(!mapped.has(s.id))mapped.set(s.id,await restoreAsset(data.files[s.id],s));
      s.id=mapped.get(s.id);assets.get(s.id).regions(s.index);
    }else if(s.kind==='plugin'){
      let f=data.frozen[s.uid],raw=new Int16Array(bytes64(f.data).buffer),buf=audio().createBuffer(2,raw.length/2,44100);
      for(let c=0;c<2;c++){let a=buf.getChannelData(c);for(let i=0;i<a.length;i++)a[i]=raw[i*2+c]/32768}
      s.uid=crypto.randomUUID();renders.set(s.uid,{buffer:buf,pcm:f.data,sig:f.sig});
    }
  }
  if(data.tabs)savedTabs.set(p,data.tabs);return p;
}
async function save(ext){
  try{
    if(ext==='wav'||ext==='forma'){halt();toast(ext==='wav'?'Rendering stereo WAV…':'Preparing project…',120000)}
    if(ext==='forma'){
      await prepare(clock(song),false,true);
      let original=JSON.stringify(song),bytes=encoder.encode(JSON.stringify(projectData()));
      if(bytes.length>180*1024*1024)throw Error('Project exceeds the 180 MB file limit. Use shorter samples.');
      if(await saveBytes(bytes,ext,song.name)&&original===JSON.stringify(song))dirty(false);
    }else if(ext==='wav')await saveBytes(await bounce(),ext,song.name);
    else await saveBytes(midiWrite(song),'mid',song.name);
  }catch(e){fail(e)}
}
function closeDialog(){
  $('overlay').hidden=true;$('dialog').innerHTML='';previewVoice?.stop();previewVoice=null;previewID++;
}
function dialog(title,content,small=true){
  $('overlay').hidden=false;$('dialog').classList.toggle('small',small);
  $('dialog').innerHTML='<div class="libHead"><h2>'+esc(title)+'</h2><div class="space"></div><button id="close" title="Close">'+icon('close')+'</button></div>'+content;
  $('close').onclick=closeDialog;
}
function askName(title,value,action){
  dialog(title,'<div class="message"><input class="text" maxlength="70" id="newName" value="'+esc(value)+'"></div><div class="libfoot"><div class="space"></div><button id="cancel">Cancel</button><button id="ok" class="primary">Continue</button></div>');
  $('cancel').onclick=closeDialog;$('newName').select();
  $('ok').onclick=()=>{let name=$('newName').value.trim();if(name){closeDialog();Promise.resolve(action(name)).catch(fail)}};
  $('newName').onkeydown=e=>{if(e.key==='Enter')$('ok').click()};
}
function guard(fn){
  if(!changed){fn();return}
  dialog('Open another project?','<div class="message">This will close the current project and discard its unsaved changes.</div><div class="libfoot"><div class="space"></div><button id="cancel">Cancel</button><button id="ok" class="primary">Discard & open</button></div>');
  $('cancel').onclick=closeDialog;$('ok').onclick=()=>{closeDialog();fn()};
}
function menu(anchor,items){
  let el=$('menu');el.hidden=false;el.innerHTML=items.map((it,i)=>!it?'<hr>':'<button data-act="'+i+'">'+icon(it[1],15)+esc(it[0])+'<span>'+esc(it[3]||'')+'</span></button>').join('');
  let pos=anchor.currentTarget?.getBoundingClientRect?.()||anchor.getBoundingClientRect?.();
  let context=anchor.type==='contextmenu';
  el.style.left=clamp(context?anchor.clientX:pos.left,7,innerWidth-el.offsetWidth-8)+'px';el.style.top=clamp(context?anchor.clientY:pos.bottom+5,7,innerHeight-el.offsetHeight-9)+'px';
  $$('button',el).forEach(b=>b.onclick=()=>{el.hidden=true;Promise.resolve(items[+b.dataset.act][2]()).catch(fail)});
}
function renameTrack(){askName('Rename track',tr().name,name=>{checkpoint();tr().name=name;commit(false);refresh()})}
function trackMenu(e){
  menu(e,[['Rename track','pen',renameTrack],['Track color','mix',trackColor],['Float piano roll','panel',()=>detachRoll(tr().tabId)],['Replace Sound','swap',()=>library('samples')],['Duplicate track','duplicate',()=>{
    if(tr().sound.kind==='plugin'){toast('Load a separate plugin instance on a new track.');return}
    checkpoint();let t=copy(tr());t.name+=' copy';t.c=colors[song.tracks.length%colors.length];rememberTrack();song.tracks.splice(idx+1,0,t);idx++;selected.clear();commit();refresh()}],
    ['Clear notes','erase',()=>{checkpoint();tr().notes=[];tr().events=[];selected.clear();commit()}],
    ['Delete track','trash',()=>{if(song.tracks.length===1){toast('Keep at least one track.');return}checkpoint();song.tracks.splice(idx,1);idx=Math.min(idx,song.tracks.length-1);selected.clear();commit();refresh();centerPitch()}]]);
}
function addTrack(){instpacks("voices",true)}
function replace(s,index){
  checkpoint();tr().sound=copy(s);if(tr().missing){tr().name=tr().name.replace(/^Missing · /,'');tr().mute=false;delete tr().missing}
  if(index!==undefined){let t=makeTrack('',index,idx);tr().program=s.gm??t.program;if(index===5)tr().ch=9;else if(tr().ch===9)tr().ch=t.ch}
  closeDialog();commit();refresh();$('inspector').scrollTop=0;toast(s.name+'  ·  '+tr().notes.length+' notes kept');
}
function createVoice(){
  dialog('Create instrument','<div class="message"><p>Design a new sound for <b>'+esc(tr().name)+'</b>. The notes will stay in place.</p><div class="stack"><button id="emptyVoice" class="line">'+icon('sine')+'Start with two oscillators</button><button id="fromSample" class="line">'+icon('wave')+'Build from a sample or sound effect</button><button id="fromVoice" class="line">'+icon('folder')+'Open a saved instrument</button><button id="writeVoice" class="primary" '+(tr().sound.kind==='plugin'?'disabled':'')+'>'+icon('save')+'Save current instrument</button></div><p style="margin:15px 0 0">Use the right panel to shape your sound. Save it as a .voice file to use it in another project.</p></div>');
  $('emptyVoice').onclick=()=>askName('Instrument name','My Synth',name=>{
    replace(voice(name,'sine','triangle',.25,4,.015,.32,.6,.35,6200));audition(tr().sound,60);
  });
  $('fromSample').onclick=()=>library('samples');$('fromVoice').onclick=()=>pick('sound');$('writeVoice').onclick=saveInstrument;
}
async function saveInstrument(){
  let s=copy(tr().sound);
  askName('Save custom instrument',s.name,async name=>{
    s.name=name;
    let item={s,delay:tr().delay,space:tr().space,data:['sample','font'].includes(s.kind)?packedAsset(s.id):null};
    if(await saveBytes(encoder.encode(JSON.stringify(item)),'voice',name)){
      checkpoint();tr().sound.name=name;commit(false);refresh();
    }
  });
}
async function openFile(f){
  if(!f)return;
  try{
    let file=f.name.toLowerCase(),name=fileBase(f.name);
    if(/\.(flp|fsc|zip)$/.test(file)){await importFL(f);return}
    if(file.endsWith('.sf2')){fontBrowser(addFont(f.data,name));return}
    if(/\.(mid|midi|forma)$/.test(file)){
      let bytes=bytes64(f.data),p=file.endsWith('.forma')?await unpack(JSON.parse(decoder.decode(bytes))):midiRead(bytes,name);
      if(!file.endsWith('.forma'))await assignGM(p);guard(()=>{closeDialog();reset(p);toast(p.tracks.length+' tracks loaded'+(p.meters.length?' · Grid uses the first time signature':''))});
    }else if(file.endsWith('.voice')){
      let {s,data,delay,space}=JSON.parse(decoder.decode(bytes64(f.data)));
      validPatch(s);if(s.drums)await loadKit(s);if(s.kind==='plugin')throw Error('Use Plugins for VST instruments.');
      if(s.kind==='sample')s.id=await restoreAsset(data,s);
      if(s.kind==='font'){s.id=await restoreAsset(data,s);assets.get(s.id).regions(s.index)}
      checkpoint();
      if(s.drums){tr().ch=9;tr().program=0}
      if(Number.isFinite(delay))tr().delay=clamp(delay,0,.85);
      if(Number.isFinite(space))tr().space=clamp(space,0,1);
      replace(s);
    }else{
      let id=await sample(f.data);replace(samplePatch(name,id));
    }
  }catch(e){fail(e)}
}
async function pick(kind){try{await openFile(await native('open',{kind}))}catch(e){fail(e)}}
async function loadVst(catalogId=null){return attachInstrument(catalogId)}
let sampleCache=new Map();
async function localPatch(item){
  if(!sampleCache.has(item.id)){
    let file=await native('sample',{item:item.id});let id=await sample(file.data);sampleCache.set(item.id,id);
  }
  return samplePatch(item.name,sampleCache.get(item.id));
}
function library(tab){
  if(tab==='inst')return instpacks('voices');if(tab==='fonts')return showFonts().catch(fail);if(tab==='packs')return packBrowser();
  previewVoice?.stop();previewID++;libPick=null;
  dialog('Replace Sound','<div class="tabs">'+[['inst','INSTpacks','drum'],['presets','Synths','piano'],['samples','Samples','wave'],['plugins','Plugins','plug'],['fonts','SoundFonts','library'],['packs','Packs','arrange']].map(([key,title,ic])=>'<button data-tab="'+key+'" class="'+(key===tab?'on':'')+'">'+icon(ic,16)+title+'</button>').join('')+'</div><div id="libBody"></div>',false);
  $$('[data-tab]').forEach(b=>b.onclick=()=>library(b.dataset.tab));
  if(tab==='plugins')return pluginBrowser();
  let samples=tab==='samples';
  $('libBody').innerHTML='<div class="libtools row"><label class="search">'+icon('search')+'<input id="search" placeholder="Search '+(samples?'samples or folders':'instruments')+'"></label>'+(samples?'<button id="folder" class="line">'+icon('folder')+'Add folder</button>':'')+'<button id="browse" class="line">'+icon('import')+(samples?'Open audio':'Open .voice')+'</button></div><div id="results"></div><div class="libfoot"><span id="libLabel"></span><div class="space"></div><button id="use" class="primary" disabled>'+icon('swap')+'Replace Sound</button></div>';
  $('browse').onclick=()=>pick('sound');
  if(samples)$('folder').onclick=async()=>{try{let list=await native('folder');if(list){libraryItems=list;library('samples')}}catch(e){fail(e)}};
  function show(){
    let q=$('search').value.toLowerCase().trim(),data=samples?libraryItems.filter(x=>!x.folder.startsWith('Game - ')).concat(libraryItems.filter(x=>x.folder.startsWith('Game - '))):bank.map((s,i)=>({name:s.name,folder:kindName(s),id:i}));
    let filtered=data.filter(x=>(x.name+' '+x.folder).toLowerCase().includes(q));
    let shown=filtered.slice(0,500);$('libLabel').textContent=filtered.length+' results'+(filtered.length>500?' · Showing 500, search to narrow':'')+'  ·  '+tr().name;
    $('results').innerHTML=shown.map((item,i)=>'<div class="libitem" style="--c:'+colors[i%colors.length]+'"><button class="tile" title="Preview">'+icon('play',13)+'</button><div class="labels"><b>'+esc(item.name)+'</b><span>'+esc(item.folder)+(samples?' · '+esc(item.ext):'')+'</span></div>'+icon(samples?'wave':symbol(bank[item.id]),16)+'</div>').join('')||'<div class="message">No matching sounds. Open a file or try another search.</div>';
    $$('.libitem').forEach((el,i)=>{
      const item=shown[i];el.onclick=async()=>{
        let id=++previewID;$$('.libitem.current').forEach(z=>z.classList.remove('current'));el.classList.add('current');$('use').disabled=true;
        try{
          let s=samples?await localPatch(item):bank[item.id];if(id!==previewID)return;
          previewVoice?.stop();previewVoice=audition(s,s.kind==='kit'?36:/bass|sub/i.test(s.name)?40:60,108,.57);
          libPick={s,i:samples?undefined:item.id};$('use').disabled=false;$('libLabel').textContent=tr().name+'  →  '+s.name;
        }catch(e){fail(e)}
      };
      el.ondblclick=async()=>{try{let s=samples?await localPatch(item):bank[item.id];if(!$('overlay').hidden)replace(s,samples?undefined:item.id)}catch(e){fail(e)}};
    });
  }
  $('use').onclick=()=>{if(libPick)replace(libPick.s,libPick.i)};
  $('search').oninput=show;show();$('search').focus();
}
function help(){
  let items=[['Ctrl + Page Up / Down','Switch open track tabs'],['Ctrl O / I / S','Open project, import MIDI, save project'],['Space / Enter','Play or pause, stop and rewind'],['P / B / V / X','Draw, box select, erase, split'],['Click + drag','Draw a note or move it. Drag the right edge to resize.'],['Ctrl + drag','Duplicate notes or select a region'],['Shift + click','Add to selection'],['Ctrl A / C / V / D','Select all, copy, paste at playhead, duplicate'],['Arrow keys','Move selected notes. Shift moves an octave.'],['Q / Z / L','Quantize, fit notes, toggle loop'],['Ruler','Click to seek. Drag for loop range. Right-click to clear.'],['Ctrl / Alt + wheel','Zoom time or note height. Shift scrolls time.'],['A W S E D F T G Y H U J K','Play C4 to C5. R records the computer keyboard.'],['[ / ]','Shift keyboard octave down or up'],['Drum kit keys','A S D F · G H J K · Z X C V · 1 2 3 4. Click Record to record drums.'],['Ctrl Z / Ctrl Y','Undo or redo'],['Right-click track','Rename, duplicate, clear or delete'],['Drop a file','MIDI, FLP, FSC, ZIP, SF2, .forma, .voice or audio']];
  dialog('Keyboard & mouse','<div class="message hotkeys">'+items.map(([a,b])=>'<b>'+esc(a)+'</b><span>'+esc(b)+'</span>').join('')+'</div>',false);
}
function toolSet(t){tool=t;$$('[data-tool]').forEach(b=>b.classList.toggle('on',b.dataset.tool===t));status()}
function rewind(){halt();playhead=0;ox=0;paint()}
function record(){
  if(recording){halt();return}
  if(tr().sound.kind==='plugin'&&!plugins.has(tr().sound.uid)){toast('Reconnect the instrument to record new notes.');return}
  halt();play(true).catch(fail);
}
function keyOff(p){
  let a=activeVoices.get(p);if(!a)return;activeVoices.delete(p);if(!a.drum)a.v?.stop();
  if(a.rec&&song.tracks.includes(a.track)){
    checkpoint();let d=Math.max(snap||.03125,snapTo((audio().currentTime-a.time)*song.bpm/60));
    a.track.notes.push({p,b:a.start,d,v:a.velocity||96});commit(false);
  }
  paint();
}
const keys='aw sedftgyhujk'.replace(' ','');
function wire(){
  $$('[data-i]').forEach(el=>el.outerHTML=icon(el.dataset.i));
  $('file').onclick=e=>menu(e,[['Start here','play',welcome],['New from a template','arrange',templatePicker],['New project','plus',()=>guard(()=>{newSession()})],['Open project','folder',()=>pick('project'),'Ctrl O'],['Import MIDI','import',()=>pick('midi'),'Ctrl I'],['Import FL Studio','arrange',()=>pick('fl')],['Save project','save',()=>save('forma'),'Ctrl S'],null,['Rename project','pen',()=>askName('Project name',song.name,name=>{checkpoint();song.name=name;commit(false);refresh()})],['Load example','piano',()=>guard(()=>reset(demoSong()))],['Shortcuts','keyboard',help,'?']]);
  $('import').onclick=e=>menu(e,[['MIDI notes','piano',()=>pick('midi'),'Ctrl I'],['FL Studio project','arrange',()=>pick('fl'),'FLP / ZIP'],['SoundFont bank','library',()=>pick('font'),'SF2'],['Audio or instrument','wave',()=>pick('sound')],['Slice audio','split',sliceFile],['Add audio track','arrange',addAudio]]);
  $('packs').onclick=()=>packBrowser();$('fonts').onclick=()=>showFonts().catch(fail);$('save').onclick=()=>save('forma');$('export').onclick=e=>menu(e,[['WAV audio','wave',()=>save('wav'),'Stereo'],['WAV stems','mix',renderStems,'ZIP'],['MIDI notes','piano',()=>save('mid'),'Type 1'],['OpenFludio project','save',()=>save('forma')]]);
  $('undo').onclick=()=>travel(historyBack,historyNext);$('redo').onclick=()=>travel(historyNext,historyBack);
  $('play').onclick=()=>play().catch(fail);$('home').onclick=()=>{ox=0;seek(0)};$('stop').onclick=rewind;
  $('loop').onclick=()=>{looping=!looping;resync();transport();paint()};$('metro').onclick=()=>{metro=!metro;transport()};$('record').onclick=record;
  $('bpm').onchange=()=>{checkpoint();let bpm=clamp(+$('bpm').value||120,10,500);song.tempos.forEach(m=>m.v*=bpm/song.bpm);song.bpm=bpm;commit();refresh()};
  $('meter').onclick=e=>menu(e,[[4,4],[3,4],[6,8],[5,4],[7,8]].map(m=>[m.join('/'),'metro',()=>{checkpoint();song.meter=m;commit();refresh()}]));
  $('add').onclick=addTrack;$('sounds').onclick=()=>library('presets');$('plugins').onclick=()=>library('plugins');$('makeVoice').onclick=createVoice;
  $('instpacks').onclick=()=>instpacks('voices');$('newDrums').onclick=()=>instpacks('drums',true);$('help').onclick=help;$('play').title='Play or pause  ·  Space';
  $('collapse').onclick=()=>document.querySelector('main').classList.toggle('noLeft');
  $('expand').onclick=()=>{document.querySelector('main').classList.toggle('noRight');drawPatch();drawEnv()};
  $$('[data-view]').forEach(b=>b.onclick=()=>setView(b.dataset.view));
  $$('[data-tool]').forEach(b=>b.onclick=()=>toolSet(b.dataset.tool));
  $('noteTools').onclick=toolDialog;$('quantize').onclick=quantize;$('duplicate').onclick=duplicate;
  $('ghost').onclick=()=>{ghost=!ghost;$('ghost').classList.toggle('on',ghost);paint()};
  $('fit').onclick=()=>{fit();paint()};$('snap').onchange=()=>{snap=+$('snap').value;grid.focus();paint()};
  $('minus').onclick=()=>{setZoom(P*.8);paint()};$('plus').onclick=()=>{setZoom(P*1.25);paint()};
  $('zoom').oninput=()=>{setZoom(1.5*(340/1.5)**(+$('zoom').value/100));paint()};
  $('master').oninput=()=>{if(!pending)checkpoint();song.master=+$('master').value;masterUI();updateMix();if(view==='mix')mixer()};$('master').onchange=()=>commit(false);
  $('overlay').onpointerdown=e=>{if(e.target===$('overlay'))closeDialog()};
  document.addEventListener('pointerdown',e=>{if(!$('menu').contains(e.target))$('menu').hidden=true});
  document.addEventListener('keydown',e=>{
    let k=e.key.toLowerCase(),ctrl=e.ctrlKey||e.metaKey;
    if(ctrl&&['tab','pagedown','pageup'].includes(k)&&$('overlay').hidden){e.preventDefault();cycleTab(e.shiftKey||k==='pageup'?-1:1);return}
    if(k==='escape'){closeDialog();$('menu').hidden=true;selected.clear();paint();status();return}
    if(!$('overlay').hidden)return;
    if(tr().sound.drums&&!ctrl&&!e.altKey&&e.key.length===1&&packHotkeys.includes(k)&&!e.target.matches('input:not([type=range]),select')){e.preventDefault();if(!e.repeat){let note=drumPads[packHotkeys.indexOf(k)][0];pressedKeys.set(k,note);keyOn(note,103)}return}
    if(e.target.matches('input:not([type=range]),select')){if(k==='enter')e.target.blur();return}
    let actions=ctrl?{z:()=>e.shiftKey?$('redo').click():$('undo').click(),y:()=>$('redo').click(),o:()=>pick('project'),s:()=>save('forma'),i:()=>pick('midi'),t:addTrack,a:()=>{selected=new Set(tr().notes);paint();status()},c:()=>{clipboard=copy([...selected]);toast(clipboard.length+' notes copied')},v:()=>pasteNotes(clipboard,snapTo(playhead)),x:()=>{clipboard=copy([...selected]);removeNotes()},d:duplicate}:
    {' ':()=>$('play').click(),home:()=>$('home').click(),enter:rewind,delete:removeNotes,backspace:removeNotes,arrowleft:()=>transpose(0,-(snap||.0625)),arrowright:()=>transpose(0,snap||.0625),arrowdown:()=>transpose(e.shiftKey?-12:-1),arrowup:()=>transpose(e.shiftKey?12:1),r:record,l:()=>$('loop').click(),q:quantize,p:()=>toolSet('draw'),b:()=>toolSet('select'),x:()=>toolSet('split'),'?':help};
    if(k==='['||k===']'){keyOct=clamp(keyOct+(k===']'?1:-1),-4,4);toast('Keyboard starts on '+pitch(60+keyOct*12));return}
    if(!ctrl){actions.v=()=>toolSet('erase');actions.z=()=>{fit();paint()}}
    if(actions[k]){e.preventDefault();if(!e.repeat||k.startsWith('arrow'))actions[k]();return}
    if(!ctrl&&keys.includes(k)&&k.length===1&&!e.repeat){
      let p=60+keyOct*12+keys.indexOf(k);pressedKeys.set(k,p);keyOn(p,98);
    }
  });
  document.addEventListener('keyup',e=>{let k=e.key.toLowerCase();if(pressedKeys.has(k)){keyOff(pressedKeys.get(k));pressedKeys.delete(k)}});
  window.addEventListener('blur',()=>[...activeVoices.keys()].forEach(keyOff));
  document.addEventListener('dragover',e=>{e.preventDefault();$('drop').hidden=false});
  document.addEventListener('dragleave',e=>{if(!e.relatedTarget)$('drop').hidden=true});
  document.addEventListener('drop',async e=>{e.preventDefault();$('drop').hidden=true;let file=e.dataTransfer.files[0];if(file){if(file.size>180*1024*1024)return toast('File exceeds the 180 MB limit.');await openFile({name:file.name,data:base64(new Uint8Array(await file.arrayBuffer()))})}});
  new ResizeObserver(()=>{layout();drawPatch();drawEnv()}).observe($('workspace'));
}
let lastTime=0;
function frame(t){
  if(t-lastTime>30){
    let bar=barSize(),inbar=playhead%bar,beat=inbar*song.meter[1]/4;
    $('position').innerHTML=String(1+Math.floor(playhead/bar)).padStart(3,'0')+'<span>.</span>'+(1+Math.floor(beat))+'<span>.</span>'+String(1+Math.floor(beat%1*4)).padStart(2,'0');
    if(playing&&!drag&&view!=='mix'&&view!=='steps'){if(xOf(playhead)>W-10||xOf(playhead)<K)ox=Math.floor(playhead/bar)*bar;bound();paint()}
    if(view==='steps')stepLight();if(playing||frame.was)meters();frame.was=playing;lastTime=t;
  }
  requestAnimationFrame(frame);
}
async function start(){
  wire();studioWire();workspaceWire();editionWire();designWire();toolSet('draw');reset(example());meters();requestAnimationFrame(frame);
  try{
    availableBanks=liteEdition?[]:await native('banks');
    defaultBank=liteEdition?null:await factory('piano');
    for(let key of ['sgm','undertale'].filter(k=>availableBanks.includes(k))){
      try{defaultBank=await factory(key)}catch(e){fail(e)}
    }
    if(!changed&&!playing&&!historyBack.length&&song.name==='Afterglow')reset(demoSong());
  }catch(e){fail(e)}
  try{let r=await native('init');libraryItems=r.items;if(r.open)await openFile(r.open)}catch(e){errors.push(e.message);fail(e)}
  window.ready=true;
}
start().catch(e=>{errors.push(e.stack);fail(e)});
