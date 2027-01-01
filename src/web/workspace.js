'use strict';
let availableBanks=[];
const deskMain=document.querySelector('main');
function deskLayout(left,right){
 deskMain.classList.toggle('noLeft',!left);deskMain.classList.toggle('noRight',!right);
 drawPatch();drawEnv();
}
function workspaceWire(){
 const main=deskMain;
 if(prefs.autoRemember)deskLayout(!prefs.hideTracks,!prefs.hidePatch);
 new MutationObserver(()=>{
  if(prefs.autoRemember){
   prefs.hideTracks=main.classList.contains('noLeft');prefs.hidePatch=main.classList.contains('noRight');
   applyLook(false);
  }
 }).observe(main,{attributes:true,attributeFilter:['class']});
 $('desk').onclick=e=>menu(e,[
  ['Float current piano roll','panel',()=>detachRoll(tr().tabId),'Ctrl Shift F'],
  ['Tile windows','arrange',()=>native('tile')],['Dock all tracks','left',dockAll],null,
  ['Focus editor','fit',()=>deskLayout(false,false)],['Show all panels','panel',()=>deskLayout(true,true)],
  ['Track color','mix',trackColor],['Style and MIDI','keyboard',styleDialog]
 ]);
 $('rackButton').onclick=channelRack;$('findAction').onclick=actionSearch;
 document.addEventListener('keydown',e=>{
  if(!$('overlay').hidden||e.target.matches('input:not([type=range]),select'))return;
  let run=e.ctrlKey&&e.key.toLowerCase()==='k'?actionSearch:e.ctrlKey&&e.shiftKey&&e.key.toLowerCase()==='f'?()=>detachRoll(tr().tabId):
   ({F5:()=>setView('arrange'),F6:channelRack,F7:()=>setView('roll'),F8:()=>library('plugins'),F9:()=>setView('mix')})[e.key];
  if(run){e.preventDefault();e.stopImmediatePropagation();if(!e.repeat)run()}
 },true);
}
function dockAll(){
 let keys=[...floating.keys()];
 for(let key of keys){
  if(!openTracks.includes(key)&&song.tracks.some(t=>t.tabId===key))openTracks.push(key);
  floating.get(key).close();
 }
 floating.clear();renderTrackTabs()
}
function trackColor(){
 let t=tr();
 dialog('Track color','<div class="message"><div class="row">'+colors.slice(0,8).map(c=>'<button class="colorPick" style="background:'+c+'" aria-label="'+c+'"></button>').join('')+'</div><label class="pref">Custom color<input id="trackPaint" type="color" value="'+t.c+'"></label></div><div class="libfoot"><div class="space"></div><button class="primary" id="applyPaint">Apply</button></div>');
 $$('.colorPick').forEach((el,i)=>el.onclick=()=>$('trackPaint').value=colors[i]);
 $('applyPaint').onclick=()=>{checkpoint();t.c=$('trackPaint').value;commit(false);closeDialog();refresh()}
}
function actionSearch(){
 let actions=[
  ['Groove Lab · genre patterns','drum',grooveLab],['Note properties','pen',()=>noteProperties([...selected][0]||tr().notes[0]),'Alt Enter'],
  ['Channel rack','drum',channelRack,'F6'],['Piano roll','piano',()=>setView('roll'),'F7'],['Plugin browser','plug',()=>library('plugins'),'F8'],
  ['Mixer','mix',()=>setView('mix'),'F9'],['Arrangement','arrange',()=>setView('arrange'),'F5'],
  ['Float this track','panel',()=>detachRoll(tr().tabId),'Ctrl Shift F'],['Tile windows','arrange',()=>native('tile')],['Dock all tracks','left',dockAll],
  ['Drum kits and samples','drum',()=>instpacks('drums',true)],['Add instrument','plus',addTrack,'Ctrl T'],['Change track color','mix',trackColor],
  ['Effects and automation','mix',effects],['Make a custom instrument','wave',createVoice],['Piano tools and chords','piano',toolDialog],
  ['Import MIDI','import',()=>pick('midi'),'Ctrl I'],['Import FL Studio','folder',()=>pick('fl')],['Load SoundFont','piano',()=>pick('font')],
  ['Slice a sample','split',sliceFile],...(liteEdition?[]:[['Game sounds','play',gameBrowser]]),['Style and MIDI settings','mix',styleDialog],
  ['Save project','save',()=>save('forma'),'Ctrl S'],['Export WAV','wave',()=>save('wav')],['Export stems','mix',renderStems],['Export MIDI','piano',()=>save('mid')],
  ['Restore panels','panel',()=>deskLayout(true,true)],['Beginner guide','play',()=>guide(0)],['Templates','folder',templatePicker],
  ...song.tracks.map((t,i)=>[t.name,symbol(t.sound),()=>goTab(i),'Track '+(i+1)])
 ];
 dialog('Find an action or track','<div class="finder"><input class="text" type="search" id="findText" placeholder="Search for drums, automation, a track…"><div id="actionList"></div></div><div class="libfoot"><span>↑ ↓ Navigate　 Enter Run　 Esc Close</span></div>');
 let cursor=0,box=$('findText'),list=$('actionList');
 function show(){
  let subset=actions.filter(a=>a[0].toLowerCase().includes(box.value.toLowerCase().trim()));
  list.innerHTML=subset.map(([label,ic,fn,hint])=>'<button>'+icon(ic,16)+esc(label)+'<div class="space"></div><small>'+esc(hint||'')+'</small></button>').join('')||'<p>No results. Try a shorter search.</p>';
  [...list.children].forEach((b,i)=>b.onclick=()=>{if(subset[i]){closeDialog();Promise.resolve(subset[i][2]()).catch(fail)}});
  highlight(0);
 }
 function highlight(i){let a=list.children;cursor=(i+a.length)%a.length;[...a].forEach((b,j)=>b.classList.toggle('current',j===cursor));a[cursor]?.scrollIntoView({block:'nearest'})}
 box.oninput=show;box.onkeydown=e=>{
  if(e.key==='Enter')list.children[cursor]?.click();
  if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();highlight(cursor+(e.key==='ArrowDown'?1:-1))}
 };show();box.focus()
}
async function pluginBrowser(){
 let root=$('libBody'),data,stars=new Set(JSON.parse(localStorage.getItem('of.pluginStars')||'[]')),recent=JSON.parse(localStorage.getItem('of.recentPlugins')||'[]');
 root.innerHTML='<section id="pluginDesk"><div class="row"><input class="text" id="dllFilter" placeholder="Find an instrument…"><select id="dllView"><option>All</option><option>Favorites</option><option>Recent</option><option>64 bit</option><option>32 bit</option><option>VST2</option><option>VST3</option></select><button class="line" id="scanAgain">Refresh</button><button class="primary" id="dllFolder">+ Folder</button></div><div id="dllFolders"></div><div id="dllResults">Reading DLL headers…</div><div class="row"><button id="builtinCat" class="line">Kitten synth</button><div class="space"></div><button id="loadVst" class="line">Browse DLL / VST3</button></div><p>Only load plugins you trust. DLLs run with your permissions. VST2 supports 32-bit and 64-bit instruments. VST3 support is experimental and uses 64-bit generic controls.</p></section>';
 if(tr().sound.kind==='plugin'){
  let old=tr().sound,chip=document.createElement('button');
  chip.className='line';chip.style.marginBottom='12px';
  chip.textContent='Find '+old.name;chip.onclick=()=>{filter.value=old.name;draw()};
  $('pluginDesk').prepend(chip);
 }
 let filter=$('dllFilter'),mode=$('dllView'),list=$('dllResults'),dirs=$('dllFolders');
 async function scan(options={}){
  try{
   let next=await native('catalogue',options);if(!root.isConnected||!next)return;data=next;
   dirs.innerHTML=data.folders.map((d,i)=>'<button data-root="'+i+'" title="Forget folder · '+esc(d)+'">'+esc(d.split('\\').pop())+' ×</button>').join('')+(data.limited?'Scan limited to 2,500 DLLs':'');
   [...dirs.children].forEach((el,i)=>el.onclick=()=>scan({remove:data.folders[i]}));draw();
  }catch(e){fail(e)}
 }
 function draw(){
  if(!data)return;
  let match=tr().sound.kind==='plugin'?tr().sound.catalogId:null;
  let items=data.items.filter(x=>((x.name+' '+x.folder).toLowerCase().includes(filter.value.trim().toLowerCase())||x.id===match&&filter.value===tr().sound.name)&&
   [true,stars.has(x.id),recent.includes(x.id),x.bits===64,x.bits===32,x.format==='VST2',x.format==='VST3'][mode.selectedIndex]);
  items.sort((a,b)=>a.id===match?-1:b.id===match?1:mode.selectedIndex===2?recent.indexOf(a.id)-recent.indexOf(b.id):Number(stars.has(b.id))-Number(stars.has(a.id))||a.name.localeCompare(b.name));
  list.innerHTML=items.map(x=>'<div class="row"><button class="pinDll" title="Toggle favorite">'+(stars.has(x.id)?'★':'☆')+'</button><button class="openDll" title="'+esc(x.folder)+'">'+icon('plug',16)+'<span>'+esc(x.name)+(x.id===match?' · Project':'')+'<small>'+esc(x.folder)+'</small></span><div class="space"></div>'+x.format+' · '+x.bits+' bit</button></div>').join('')||
   '<div class="dllEmpty"><b>'+(data.items.length?'No matches':'Add your first instrument folder')+'</b><p>Add a folder of VST2 instruments or VST3 bundles, or browse for a single file. For built-in sounds, try INSTpacks.</p></div>';
  [...list.querySelectorAll('.row')].forEach((row,i)=>{
   let id=items[i].id;
   row.firstChild.onclick=()=>{if(!stars.delete(id))stars.add(id);localStorage.setItem('of.pluginStars',JSON.stringify([...stars]));draw()};
   row.lastChild.onclick=async()=>{try{if(await loadVst(id))localStorage.setItem('of.recentPlugins',JSON.stringify([id,...recent.filter(k=>k!==id)].slice(0,24)))}catch(e){fail(e)}};
  })
 }
 $('loadVst').onclick=()=>loadVst().catch(fail);$('dllFolder').onclick=()=>scan({browse:true});$('scanAgain').onclick=()=>scan();
 $('builtinCat').onclick=()=>{replace(bank[18],18);audition(tr().sound,64)};
 filter.oninput=mode.onchange=draw;filter.focus();await scan()
}
