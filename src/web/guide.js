'use strict';
let draftDB,draftTimer;
function db(){
 if(!draftDB)draftDB=new Promise((resolve,reject)=>{
  let req=indexedDB.open('FormaStudio',1);
  req.onupgradeneeded=()=>req.result.createObjectStore('session');
  req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);
 });
 return draftDB;
}
async function draftIO(data){
 let storage=await db();
 return new Promise((resolve,reject)=>{
  let store=storage.transaction('session',data?'readwrite':'readonly').objectStore('session');
  let req=data?store.put(data,'draft'):store.get('draft');
  req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);
 });
}
function scheduleDraft(dirtyNow){
 clearTimeout(draftTimer);
 if(dirtyNow)draftTimer=setTimeout(async()=>{
  if(!changed||pending)return;
  try{
   let p=projectData();
   if(song.tracks.some(t=>t.sound.kind==='plugin'))return;
   await draftIO({saved:Date.now(),project:{...p,song:copy(p.song)}});
  }catch{}
 },1400);
}
function welcome(){
 dialog('Project hub','<div class="welcome"><div class="mast"><div><small>OPENFLUDIO '+(liteEdition?'LITE':'STUDIO')+'</small><h2>Start a session</h2><p>Lay down a beat, try a synth, or open a project.</p><button id="learn" class="primary">'+icon('play',15)+'Guided tour</button><button id="listenDemo" class="line">Load example</button></div><img src="hat.png" alt=""></div><div class="launch"></div><div id="draft"></div></div>',false);
 let options=[
  ['plus','New project','Start with a blank track',()=>guard(newSession)],
  ['folder','Open project','Browse saved songs',()=>pick('project')],
  ['drum','Groove Lab','Start a genre beat',grooveLab],
  ['piano','Import MIDI','Edit notes and instruments',()=>pick('midi')],
  ['arrange','Import FL Studio','FLP, pattern or ZIP',()=>pick('fl')],
  ['wave','Import audio','Add a recording or sample',addAudio],
  ['library','INSTpacks','Play instruments and kits',()=>instpacks('voices')],
  ['plug','Plugins','Browse your instruments',()=>library('plugins')],
  ['mix','Settings','Style, sound and MIDI',styleDialog]
 ];
 let cards=document.querySelector('.launch');
 cards.innerHTML=options.map(([i,title,text])=>'<button>'+icon(i,20)+'<span><b>'+title+'</b><small>'+text+'</small></span></button>').join('');
 [...cards.children].forEach((el,i)=>el.onclick=()=>{closeDialog();Promise.resolve(options[i][3]()).catch(fail)});
 $('learn').onclick=()=>guide(0);$('listenDemo').onclick=()=>{closeDialog();guard(()=>reset(demoSong()))};
 draftIO().then(d=>{
  if(!d||!cards.isConnected)return;
  $('draft').innerHTML='<button class="line" id="recover">'+icon('undo',15)+'Recover last draft</button><span>'+esc(d.project.song.name)+' · '+new Date(d.saved).toLocaleString()+'</span>';
  $('recover').onclick=()=>{closeDialog();guard(()=>unpack(d.project).then(p=>{reset(p);dirty();toast('Draft recovered')}).catch(fail))};
 }).catch(()=>{});
}
function tourLessons(){
 return [
 ['play','Listen first','Press Space to start or pause. Click a number above the notes to jump there. Drag over the ruler to loop a section.','Play / pause',()=>play().catch(fail),'Space','#play'],
 ['piano','Draw a note','Choose a track on the left. Click an empty square in the piano roll. Drag a note to move it, pull its right edge to resize it, or right-click to erase.','Start drawing',()=>{setView('roll');toolSet('draw')},'F7','#toolbar'],
 ['mix','Shape each note','Double-click a note to edit its properties. For a group, box-select notes and press Alt + Enter. Hold Alt and scroll on a note to change its velocity.','Open piano roll',()=>setView('roll'),'Alt + Enter','#noteProps'],
 ['wave','Change instruments','Choose a new sound and listen to it first. Replace Sound keeps your notes and changes the instrument for the whole track.','Browse instruments',()=>instpacks('voices'),'',' #replace'],
 ['drum','Build a beat','Choose a kit, tap its pads to preview sounds and click New kit track. In Steps, tap a kick on 1, 5, 9 and 13, then add a snare on 5 and 13.','Choose a kit',()=>instpacks('drums',true),'','#newDrums'],
 ['select','Layer a pattern','Each row in the channel rack plays an instrument or drum. Click squares to place hits. Scroll on a hit to adjust its strength. Repeat bar copies the pattern to the next empty bar.','Open rack',channelRack,'F6','#rackButton'],
 ['arrange','Build an arrangement','Drag a clip to move it. Hold Ctrl and drag to copy it. Right-click a clip for more editing options.','Arrange clips',()=>setView('arrange'),'F5','[data-view="arrange"]'],
 ['panel','Use a second window','Click the arrow beside a track tab to open a separate piano roll. Use Tile to place your windows side by side or Dock to bring the track back.','Float this track',()=>detachRoll(tr().tabId),'Ctrl Shift F','#desk'],
 ['plug','Connect a plugin','Add your instrument folder. Check the file path before loading a trusted plugin. Choose its preset, then render the instrument to hear changes.','Find plugins',()=>library('plugins'),'F8','#plugins'],
 ['mix','Mix and automate','Drag a fader to adjust volume. M silences a track, S plays it solo. Choose a channel and open its effects to draw a volume, pan or filter curve.','Open mixer',()=>setView('mix'),'F9','[data-view="mix"]'],
 ['save','Keep your session','Save an editable .forma project. Export a WAV to listen, stems to mix elsewhere, or MIDI for the notes. Press Ctrl + K to find commands by name.','Save project',()=>save('forma'),'Ctrl S','#save']
 ];
}
function guide(i=0){
 const steps=tourLessons(),total=steps.length;
 i=clamp(i,0,total-1);
 const [sym,title,desc,action,fn,key,focus]=steps[i],last=i===total-1;
 function resume(index){
  try{localStorage.setItem('of.tour',String(index))}catch{}
  $('guide').innerHTML=icon('play',12)+(index?'Tour '+(index+1)+' / '+total:'First steps');
  $('guide').onclick=()=>guide(index)
 }
 resume(i);
 dialog('First steps  ·  '+(i+1)+' / '+total,
 '<div class="tourGrid"><nav aria-label="Tour chapters">'+steps.map(([iconName,name],j)=>'<button data-lesson="'+j+'" class="'+(j===i?'on':'')+'">'+icon(iconName,15)+name+'</button>').join('')+'</nav><div class="lesson"><div class="meterDots">'+steps.map((_,j)=>'<i class="'+(j<=i?'lit':'')+'"></i>').join('')+'</div><div class="tourArt">'+icon(sym,48)+(key?'<kbd>'+key+'</kbd>':'')+'</div><h2>'+title+'</h2><p>'+desc+'</p><button class="primary" id="doLesson">'+action+icon('right',13)+'</button></div></div><div class="libfoot"><button id="lessonPrev">'+(i?'Back':'Project hub')+'</button><span>Press F1 to resume the tour</span><div class="space"></div><button class="line" id="lessonNext">'+(last?'Finish':'Next step')+icon(last?'check':'right',13)+'</button></div>',false);
 $$('[data-lesson]').forEach((b,j)=>b.onclick=()=>guide(j));
 document.querySelector('.tourGrid nav .on').scrollIntoView({block:'nearest'});
 $('lessonPrev').onclick=()=>i?guide(i-1):welcome();
 $('lessonNext').onclick=()=>{if(last){resume(0);closeDialog();toast('Tour complete · Ctrl + K finds commands')}else guide(i+1)};
 $('doLesson').onclick=()=>{
  resume((i+1)%total);closeDialog();Promise.resolve(fn()).catch(fail);
  let el=document.querySelector(focus);
  if(el&&$('overlay').hidden){el.classList.add('ofSpotlight');setTimeout(()=>el.classList.remove('ofSpotlight'),2400)}
 };
}
function styleDialog(page='look'){
 const panels=[['look','Appearance','mix'],['desk','Workspace','panel'],['sound','Feedback','speaker'],['input','MIDI & plugins','keyboard']];
 const toggle=(key,label,tip='')=>'<label class="pref"><span>'+label+(tip?'<small>'+tip+'</small>':'')+'</span><input type="checkbox" data-pref="'+key+'" '+(prefs[key]?'checked':'')+'></label>';
 const pickPref=(key,label,options)=>'<label class="pref"><span>'+label+'</span><select data-option="'+key+'">'+options.map(([id,text])=>'<option value="'+id+'" '+(String(prefs[key])===String(id)?'selected':'')+'>'+text+'</option>').join('')+'</select></label>';
 const choices=Object.entries(skins).map(([k,s])=>'<button data-theme-choice="'+k+'" class="'+(prefs.theme===k?'chosen':'')+'" aria-pressed="'+(prefs.theme===k)+'"><div class="miniTheme" style="--s:'+s[3]+';--a:'+s[1]+';--b:'+s[2]+';--p:'+s[5]+'"><i></i><i></i><i></i><i></i><i></i></div>'+s[0]+'</button>').join('');
 const swatches=['#ffae52','#f58b81','#ff96cb','#c1adff','#91c9ff','#48ded2','#99e76f','#f4e980'].map(c=>'<button data-accent="'+c+'" title="'+c+'" aria-label="Accent '+c+'" style="background:'+c+'"></button>').join('');
 dialog('Settings',
 '<div class="ofSettings"><nav>'+panels.map(([key,title,sym])=>'<button data-settings="'+key+'" class="'+(page===key?'on':'')+'">'+icon(sym,16)+title+'</button>').join('')+'</nav>'+
 '<section data-pane="look"><div class="themegrid">'+choices+'</div><div class="pref"><span>Accent color</span><div class="accentSet">'+swatches+'<input type="color" id="accent" aria-label="Custom accent" value="'+prefs.accent+'"></div></div>'+
 toggle('contrast','High contrast','Increase label and border contrast')+toggle('glow','Illuminate active controls')+toggle('motion','Interface animations','Windows reduced motion takes priority')+'</section>'+
 '<section data-pane="desk">'+pickPref('width','Panel width',[['narrow','Narrow'],['normal','Standard'],['wide','Wide']])+pickPref('sidebar','Sound browser',[['full','Expanded'],['short','Essentials']])+pickPref('scope','Output display',[['wave','Waveform'],['bars','Spectrum'],['off','Off']])+toggle('compact','Compact controls')+toggle('hints','Tips in the footer')+toggle('followRoll','Follow playback in floating editors')+toggle('autoRemember','Remember panel layout')+toggle('showBar','Show quick menus')+'</section>'+
 '<section data-pane="sound">'+toggle('clicks','Interface sounds','Feedback for buttons and menus')+'<div class="tones">'+[['soft','Soft'],['wood','Wood'],['glass','Glass'],['tap','Tap'],...(!liteEdition?[['latch','Latch']]:[])].map(([k,name])=>'<button class="line '+(prefs.uiTone===k?'on':'')+'" data-tone="'+k+'">'+icon('speaker',16)+name+'</button>').join('')+'</div><label class="pref"><span>Click level</span><input id="clickVolume" type="range" min="0" max="1" step=".01" value="'+prefs.volume+'"><output id="clickPercent">'+Math.round(100*prefs.volume)+'%</output></label>'+toggle('playClicks','Play clicks during playback','Recording and exports always exclude interface sounds')+'<button id="testClick" class="line">'+icon('play',13)+'Test sound</button></section>'+
 '<section data-pane="input"><label class="pref"><span>MIDI input<small id="portText">Use [ and ] to change octave.</small></span><select id="midiPort"><option value="-1">Off</option></select></label>'+
 pickPref('midiChannel','MIDI channel',[[0,'All'],...Array.from({length:16},(_,i)=>[i+1,i+1])])+pickPref('velocityCurve','MIDI touch response',[['normal','Normal'],['soft','Soft touch'],['firm','Firm touch'],['fixed','Fixed velocity']])+
 '<label class="pref"><span>Fixed velocity</span><input id="midiVelocity" type="range" min="1" max="127" value="'+prefs.velocity+'"><output id="midiValue">'+prefs.velocity+'</output></label>'+
 toggle('openEditor','Open plugin editor on load')+
 '<div class="row"><button id="panicKeys" class="line">Release held keys</button><button id="openPlugins" class="line">Browse plugins</button></div></section></div>'+
 '<div class="libfoot"><button id="resetTheme">Reset defaults</button><div class="space"></div><span>Changes are saved on this computer</span><button class="primary" id="closeStyle">Done</button></div>',false);
 function selectPane(key){
  page=key;
  $$('[data-pane]').forEach(e=>e.hidden=e.dataset.pane!==key);
  $$('[data-settings]').forEach(b=>b.classList.toggle('on',b.dataset.settings===key));
 }
 selectPane(page);
 $$('[data-settings]').forEach(x=>x.onclick=()=>selectPane(x.dataset.settings));
 $$('[data-theme-choice]').forEach(x=>x.onclick=()=>{prefs.theme=x.dataset.themeChoice;prefs.accent=skins[prefs.theme][1];applyLook();styleDialog(page)});
 $$('[data-pref]').forEach(x=>x.onchange=()=>{prefs[x.dataset.pref]=x.checked;applyLook();if(x.dataset.pref==='clicks'&&prefs.clicks)feedback(1,true)});
 $$('[data-option]').forEach(x=>x.onchange=()=>{
  let id=x.dataset.option;
  if(id==='midiChannel')allKeysOff();
  prefs[id]=id==='midiChannel'?+x.value:x.value;
  applyLook()
 });
 $('accent').oninput=e=>{prefs.accent=e.target.value;applyLook()};
 $$('[data-accent]').forEach(b=>b.onclick=()=>{prefs.accent=b.dataset.accent;$('accent').value=prefs.accent;applyLook()});
 $$('[data-tone]').forEach(b=>b.onclick=()=>{
  prefs.uiTone=b.dataset.tone;
  $$('[data-tone]').forEach(x=>x.classList.toggle('on',x===b));applyLook(false);
  if(prefs.clicks)feedback(1,true);else toast('Enable interface sounds to preview')
 });
 rangeStyle($('clickVolume'));$('clickVolume').oninput=e=>{prefs.volume=+e.target.value;$('clickPercent').textContent=Math.round(100*prefs.volume)+'%';rangeStyle(e.target);applyLook(false)};$('clickVolume').onchange=()=>feedback(1,true);
 rangeStyle($('midiVelocity'));$('midiVelocity').oninput=e=>{prefs.velocity=+e.target.value;$('midiValue').textContent=prefs.velocity;rangeStyle(e.target);applyLook(false)};
 $('testClick').onclick=()=>{if(prefs.clicks)feedback(1,true);else toast('Enable interface sounds to preview')};
 $('panicKeys').onclick=()=>{allKeysOff();toast('Held keys released')};
 $('openPlugins').onclick=()=>library('plugins');
 $('resetTheme').onclick=()=>{prefs={...defaults};applyLook();styleDialog()};
 $('closeStyle').onclick=closeDialog;
 let select=$('midiPort');
 native('midiDevices').then(({ports,active})=>{
  if(!select.isConnected)return;
  ports.forEach((name,i)=>select.append(new Option(name,i)));select.value=active;
  if(!ports.length)$('portText').textContent='No MIDI inputs detected.';
  select.onchange=async()=>{try{allKeysOff();active=await native('midiOpen',{port:+select.value});toast(active<0?'MIDI input off':'Connected · '+ports[active])}catch(e){select.value=-1;fail(e)}};
 }).catch(fail);
}

function keyShelf(){
 const items=[...(availableBanks.includes('grand')?[['grand','YDP Grand','Sampled concert grand',0]]:[]),['piano','Upright KW','Warm acoustic piano',0],['bright','Bright Upright','Clear attack',1],
  ...[0,9,20,21,22,18,19,23,24,25,26,27,28,29,30,31].map(i=>[i,bank[i].name,i===18||i===19?'Cat synth':i===0||i===9||i<23?'Synth keys':'Synthesizer',bank[i].gm]),
  ['cat','Mochi','Pitched cat sample',85]].filter(([id])=>!liteEdition||typeof id==='number');
 dialog('Pianos & more','<div class="shelf">'+items.map(([id,n,info],i)=>'<button data-audition="'+i+'" class="shelfSound" style="--c:'+colors[i%8]+'"><div class="tile">'+icon(i<8?'piano':'wave',20)+'</div><span><b>'+n+'</b><small>'+info+'</small></span>'+icon('play',13)+'</button>').join('')+'</div><div class="libfoot"><span id="shelfLabel">Click a sound to listen</span><div class="space"></div><button id="allVoices" class="line">All synths</button><button class="primary" id="useKey" disabled>Replace Sound</button></div>',false);
 let use=$('useKey'),chosen;
 $('allVoices').onclick=()=>library('presets');
 $$('.shelfSound').forEach((el,i)=>el.onclick=async()=>{
  let [key,n,info,pg]=items[i],ticket=++previewID;
  use.disabled=true;$('shelfLabel').textContent='Loading '+n+'…';previewVoice?.stop();
  try{
   let patch=typeof key==='number'?copy(bank[key]):key==='cat'?{...samplePatch(n,await factory(key)),mode:'hit'}:fontPatch(await factory(key),0);
   if(ticket!==previewID||!use.isConnected)return;
   patch.name=n;chosen={s:patch,pg:pg??makeTrack('',key,idx).program};
   $$('.shelfSound').forEach(b=>b.classList.toggle('picked',b===el));previewVoice=audition(patch,/Bass/.test(n)?40:64,106,.92);
   $('shelfLabel').textContent=tr().name+'  →  '+n;use.disabled=false;
  }catch(e){if(use.isConnected)$('shelfLabel').textContent='Could not load '+n;fail(e)}
 });
 use.onclick=()=>{if(!chosen)return;checkpoint();tr().program=chosen.pg;if(tr().ch===9)tr().ch=makeTrack('',0,idx).ch;replace(chosen.s)};
}
function gameBrowser(){
 let list=libraryItems.filter(x=>x.folder.startsWith('Game - '));
 let groups=[...new Set(list.map(x=>x.folder.slice(7)))].sort();
 dialog('Game audio  ·  '+list.length+' effects','<div class="libtools row"><label class="search">'+icon('search')+'<input id="gameFind" placeholder="Find lasers, coins, impacts…"></label><select id="gameSet"><option value="">All collections</option>'+groups.map(n=>'<option>'+esc(n)+'</option>').join('')+'</select><button class="line" id="openArcade">Arcade loops</button></div><div id="results"></div><div class="libfoot"><span id="gameHint">Click to listen</span><div class="space"></div><button class="line" id="randomHit">Surprise me</button><button id="gameAdd" disabled>New track</button><button class="primary" id="gameUse" disabled>Replace Sound</button></div>',false);
 let chosen,rows,queue=[],pickItem;
 let pinned=JSON.parse(localStorage.getItem('forma.gameStars')||'[]');
 let tag=x=>x.folder+'/'+x.name+'.'+x.ext;
 $('gameSet').add(new Option('★ Favorites','stars'),1);
 let kitPanel=document.createElement('div');kitPanel.className='kitPanel';
 kitPanel.innerHTML='<div class="row"><b>Pad kit</b><span id="assigned">Choose a sound, then add it to a pad.</span><div class="space"></div><button id="pinHit" disabled>★ Favorite</button><button class="line" id="randomKit">Fill pads</button><button id="clearKit">Clear</button></div><div class="row"><div id="kitPads"></div><button id="kitPlus" class="line" disabled>+ Pad</button><button id="kitCreate" class="primary" disabled>Create kit</button></div>';
 $('results').after(kitPanel);
 let star=$('pinHit'),plus=$('kitPlus'),build=$('kitCreate');
 function drawKit(){
  build.disabled=queue.length<2;plus.disabled=queue.length>=12||!chosen;
  $('assigned').textContent=queue.length?queue.length+' of 12 · Click to hear, right-click to remove':'Choose a sound, then add it to a pad.';
  $('kitPads').innerHTML=Array.from({length:12},(_,i)=>'<button data-hit="'+i+'" style="--c:'+colors[i%8]+'" title="'+esc(queue[i]?.name||'Empty')+'" '+(queue[i]?'':'disabled')+'>'+pitch(60+i)+'</button>').join('');
  $$('[data-hit]').forEach((el,i)=>{
   el.onclick=async()=>{try{let s=await localPatch(queue[i]);if(el.isConnected){previewVoice?.stop();previewVoice=audition(s,60,106,2)}}catch(e){fail(e)}};
   el.oncontextmenu=e=>{e.preventDefault();queue.splice(i,1);drawKit()};
  });
 }
 star.onclick=()=>{
  if(!pickItem)return;
  let k=tag(pickItem);pinned=pinned.includes(k)?pinned.filter(x=>x!==k):[...pinned,k];
  localStorage.setItem('forma.gameStars',JSON.stringify(pinned));star.textContent=pinned.includes(k)?'★ Saved':'☆ Favorite';
  if($('gameSet').value==='stars')show();
 };
 plus.onclick=()=>{if(pickItem&&queue.length<12)queue.push(pickItem);drawKit()};
 $('clearKit').onclick=()=>{queue=[];drawKit()};
 $('randomKit').onclick=()=>{
  let pool=rows.filter(x=>!queue.includes(x));
  if(!pool.length)return toast('Try another collection or clear the search.');
  while(queue.length<12&&pool.length)queue.push(pool.splice(Math.floor(Math.random()*pool.length),1)[0]);
  drawKit();
 };
 build.onclick=async()=>{
  let items=queue.slice();build.disabled=true;build.textContent='Building…';
  try{
   let s=await makeGameKit(items);if(!build.isConnected)return;
   addPart(s,[],barSize());setView('steps');toast('Kit ready · Click the grid to add hits');
  }catch(e){if(build.isConnected){build.textContent='Create kit';drawKit()}fail(e)}
 };
 drawKit();
 $('openArcade').onclick=()=>packBrowser('Arcade');
 function show(){
  let q=$('gameFind').value.toLowerCase(),group=$('gameSet').value;
  rows=list.filter(x=>(group==='stars'?pinned.includes(tag(x)):!group||x.folder.slice(7)===group)&&(x.name+' '+x.folder).toLowerCase().includes(q));
  $('gameHint').textContent=rows.length+' sounds · Click to listen';
  $('gameAdd').disabled=$('gameUse').disabled=star.disabled=plus.disabled=true;chosen=pickItem=null;previewID++;$('results').scrollTop=0;
  $('results').innerHTML=rows.map((x,i)=>'<div class="libitem" style="--c:'+colors[groups.indexOf(x.folder.slice(7))%8]+'"><button class="tile">'+icon('play',12)+'</button><div class="labels"><b>'+esc(x.name.replace(/([a-z])([A-Z])/g,'$1 $2'))+'</b><span>'+esc(x.folder.slice(7))+' · '+esc(x.ext)+'</span></div></div>').join('')||'<p class="message">No matching sounds.</p>';
  $$('.libitem').forEach((el,i)=>{
   el.onclick=async()=>{
    let ticket=++previewID;$('gameAdd').disabled=$('gameUse').disabled=star.disabled=plus.disabled=true;
    try{
     let s=await localPatch(rows[i]);if(ticket!==previewID||!el.isConnected)return;
     $$('.libitem.current').forEach(b=>b.classList.remove('current'));el.classList.add('current');previewVoice?.stop();previewVoice=audition(s,60,106,2);
     chosen=s;pickItem=rows[i];star.disabled=false;star.textContent=pinned.includes(tag(pickItem))?'★ Saved':'☆ Favorite';plus.disabled=queue.length>=12;
     $('gameHint').textContent=s.name+' · '+attach(s).duration.toFixed(2)+' s';$('gameAdd').disabled=$('gameUse').disabled=false;
    }catch(e){fail(e)}
   };
  });
 }
 $('gameFind').oninput=show;$('gameSet').onchange=show;$('gameUse').onclick=()=>replace(chosen);
 $('gameAdd').onclick=()=>{let beats=attach(chosen).duration*song.bpm/60;addPart(chosen,[{b:0,d:beats,v:110,p:60}],beats)};
 $('randomHit').onclick=()=>{let el=$$('.libitem')[Math.floor(Math.random()*rows.length)];if(el){el.scrollIntoView({block:'nearest'});el.click()}};
 show();$('gameFind').focus();
}
async function makeGameKit(items){
 const buffers=[],indices=[0];
 for(let item of items){
  let b=attach(await localPatch(item));buffers.push(b);indices.push(indices.at(-1)+b.length+96);
 }
 let len=indices.at(-1),ctx=audio();
 if(len>ctx.sampleRate*90)throw Error('Use up to 90 seconds of effects per pad kit.');
 let b=ctx.createBuffer(2,len,ctx.sampleRate);
 buffers.forEach((v,i)=>{for(let c=0;c<2;c++)b.getChannelData(c).set(v.getChannelData(c%v.numberOfChannels),indices[i])});
 let id=await sample(base64(wav(b)));
 return {...samplePatch('Arcade kit',id),slices:indices.map(n=>n/len),hitNames:items.map(x=>x.name),a:.001,r:.006};
}
