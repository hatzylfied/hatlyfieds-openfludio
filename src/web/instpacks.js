'use strict';
let packMode='drums';
const packHotkeys='asdfghjkzxcv1234';
function instpacks(mode=packMode,preferNew=false){
 packMode=mode;previewVoice?.stop();previewID++;
 let title=mode==='drums'?'Drum kits':mode==='fonts'?'SoundFonts':'Instruments';
 dialog('INSTpacks','<div class="ip" id="ip"><div class="ipTabs">'+[['drums','drum','Drum kits'],['voices','piano','Instruments'],['fonts','library','SoundFonts']].map(([key,sym,n])=>'<button data-packmode="'+key+'" class="'+(key===mode?'on':'')+'">'+icon(sym,17)+n+'</button>').join('')+'<div class="space"></div><span id="ipTrack">Track · '+esc(tr().name)+'</span></div><div id="ipPage"></div></div><div class="libfoot"><span id="ipStatus"></span><div class="space"></div><button id="ipReplace" class="'+(preferNew?'line':'primary')+'">Replace Sound</button><button id="ipAdd" class="'+(preferNew?'primary':'line')+'">'+icon('plus',14)+(mode==='drums'?'New kit track':'New track')+'</button></div>',false);
 let head=$('dialog').querySelector('.libHead'),lbl=document.createElement('span');lbl.className='ipSub';lbl.textContent=title;head.insertBefore(lbl,head.children[1]);
 $$('[data-packmode]').forEach(el=>el.onclick=()=>instpacks(el.dataset.packmode,preferNew));
 let page=$('ipPage'),status=$('ipStatus'),replaceBtn=$('ipReplace'),add=$('ipAdd'),saving=false;
 const busy=v=>{replaceBtn.disabled=add.disabled=v};
 function apply(s,program,newTrack,percussion){
  if(!page.isConnected)return;
  let isKit=!!s.drums;
  if(newTrack){
   checkpoint();let t=makeTrack(s.name,percussion?5:0,song.tracks.length);t.sound=copy(s);t.program=program;
   if(isKit)t.space=.045;
   rememberTrack();song.tracks.push(t);idx=song.tracks.length-1;selected.clear();closeDialog();commit();refresh();
   setView(isKit?'steps':'roll');$('tracks').scrollTop=$('tracks').scrollHeight;
   toast(isKit?'Click the Steps grid to make a beat':s.name+' added');
  }else{
   checkpoint();tr().program=program;
   tr().ch=percussion?9:tr().ch===9?makeTrack('',0,idx).ch:tr().ch;
   replace(s);if(isKit)setView('steps');
  }
 }
 if(mode==='drums')drumBrowser();else voiceBrowser().catch(fail);
 function drumBrowser(){
  let kit=tr().sound.drums?copy(tr().sound):kitPatch(0),idxPad=0,vel=111,request=0,modified=false;
  page.innerHTML='<div class="ipDrums"><div class="ipBoard"><div class="row"><select id="kitList" title="Choose a full drum kit">'+drumKits.map(([n],i)=>'<option value="'+i+'">'+n+'</option>').join('')+'</select><div class="space"></div><button id="resetKit" title="Restore original kit">'+icon('undo',15)+'Reset</button></div><p id="kitDesc"></p><div id="ipPads"></div><div class="ipVelocity"><span>Hit strength</span><input id="hitVel" type="range" min="1" max="127" value="111"><output id="hitV">111</output></div><div class="ipControls"></div></div><div class="ipHits"><div class="row"><strong id="hitName"></strong><div class="space"></div><button class="line" id="ipSingle" title="Add this one-shot as its own sample track">'+icon('plus',14)+'Single hit</button></div><canvas id="hitArt"></canvas><div class="row"><select id="hitCategory">'+['All','Kick','Snare','Clap','Hi-hat','Tom','Cymbal','Percussion'].map(x=>'<option>'+x+'</option>').join('')+'</select><label class="search">'+icon('search')+'<input id="hitSearch" placeholder="Find a drum sound"></label></div><div class="ipList" id="hitList"></div></div></div>';
  let saved=[];
  try{saved=JSON.parse(localStorage.getItem('forma.drumKits')||'[]').filter(s=>typeof s?.name==='string'&&s.drums&&kitValid(s))}catch{saved=[]}
  const list=$('kitList'),factoryOptions=list.innerHTML,saveBox=document.createElement('div'),saveBtn=document.createElement('button'),removeBtn=document.createElement('button');
  saveBtn.id='saveKit';saveBtn.className='line';saveBtn.innerHTML=icon('save',14)+'Save kit';
  removeBtn.id='forgetKit';removeBtn.title='Remove this saved kit from INSTpacks';removeBtn.innerHTML=icon('trash',15);
  $('resetKit').before(saveBtn,removeBtn);
  saveBox.className='ipSave row';saveBox.hidden=true;list.parentElement.after(saveBox);
  saveBox.innerHTML='<input id="kitTitle" class="text" maxlength="40" placeholder="Name this kit"><span id="kitQuestion"></span><button id="leaveSave">Cancel</button><button id="writeKit" class="primary">Save</button>';
  function kitMenu(selection){
   list.innerHTML=factoryOptions+(saved.length?'<optgroup label="My kits">'+saved.map((s,i)=>'<option value="saved'+i+'">'+esc(s.name)+'</option>').join('')+'</optgroup>':'');
   list.value=selection;removeBtn.hidden=!list.value.startsWith('saved');
  }
  function storeSet(next){
   try{localStorage.setItem('forma.drumKits',JSON.stringify(next));saved=next;return true}catch{toast('Storage full. Use Save custom instrument in the track panel.');return false}
  }
  const selectedKit=()=>list.value.startsWith('saved')?+list.value.slice(5):-1;
  let matching=saved.findIndex(x=>x.name===kit.name&&JSON.stringify(x.drums)===JSON.stringify(kit.drums));
  kitMenu(matching<0?kit.kitIndex:'saved'+matching);
  function endSave(){saveBox.hidden=true;list.parentElement.hidden=false}
  function nameKit(remove=false){
   list.parentElement.hidden=true;saveBox.hidden=false;
   let input=$('kitTitle'),confirm=$('writeKit');input.hidden=remove;
   $('kitQuestion').textContent=remove?'Remove this kit from My kits?':'';
   input.value=selectedKit()>=0?saved[selectedKit()].name:kit.name.replace(/ • Custom$/,'')+' edit';
   if(!remove){input.focus();input.select()}
   input.oninput=()=>{confirm.textContent=saved.some(x=>x.name===input.value.trim())?'Update':'Save'};
   if(remove)confirm.textContent='Remove';else input.oninput();
   confirm.onclick=()=>{
    if(remove){
     let i=selectedKit();if(i<0||!storeSet(saved.filter((_,k)=>k!==i)))return;
     endSave();kitMenu(kit.kitIndex);list.onchange();return;
    }
    let name=input.value.trim();if(!name){input.focus();return}
    let next=saved.slice(),i=next.findIndex(x=>x.name===name);
    if(i===-1)i=next.length;
    next[i]={...copy(kit),name};
    if(!storeSet(next))return;
    kit=copy(next[i]);modified=false;endSave();kitMenu('saved'+i);displayHit();status.textContent='Saved to My kits · '+name;
   };
   input.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();confirm.click()}if(e.key==='Escape'){e.stopPropagation();endSave()}};
  }
  saveBtn.onclick=()=>nameKit();removeBtn.onclick=()=>nameKit(true);$('leaveSave').onclick=endSave;
  const chosen=()=>kit.drums[drumPads[idxPad][0]];
  const visual=()=>colors[Math.floor(idxPad/4)];
  let hatClose;
  async function trigger(){
   let id=++request,k=idxPad,n=drumPads[k][0],d=copy(chosen()),v=vel;
   let button=$('ipPads').children[k];button.classList.add('flash');setTimeout(()=>button.classList.remove('flash'),110);
   try{
    let entry=await hitLoad(hitFile(d.key,v));if(!page.isConnected)return;
    let ctx=audio(),out=gain(ctx,.74,ctx.destination);
    if(n===42||n===46)hatClose?.stop();
    let playingHit=drumVoice(ctx,out,d,n,v,ctx.currentTime+.002);
    if(n===46)hatClose=playingHit;
    if(playingHit)playingHit.sources[0].onended=()=>out.disconnect();
    if(id===request)waveform('hitArt',entry.buffer,visual());
   }catch(e){if(page.isConnected)fail(e)}
  }
  function displayHit(){
   let hit=chosen(),item=drumLibrary[hit.key],key=hit.key;
   $('hitName').textContent=item.name;
   let id=++request;
   hitLoad(hitFile(key,vel)).then(entry=>{if(id===request&&page.isConnected)waveform('hitArt',entry.buffer,visual())}).catch(fail);
   $('kitDesc').textContent=drumKits[kit.kitIndex][1]+(modified?' · Edited':'')+'   /   16 pads';
   status.textContent='Tap a pad, then pick a sound on the right to swap it.';
  }
  function hits(scroll=false){
   let q=$('hitSearch').value.toLowerCase(),category=$('hitCategory').value;
   let list=Object.entries(drumLibrary).filter(([key,x])=>(category==='All'||x.type===category)&&(x.name+' '+x.type+' '+x.pack+' '+(x.root||'')).toLowerCase().includes(q));
   let current=chosen().key;list.sort(([a],[b])=>a===current?-1:b===current?1:0);
   let panel=$('hitList');
   panel.innerHTML=list.map(([key,item])=>'<button data-soundkey="'+key+'" class="'+(key===current?'picked':'')+'">'+icon('play',12)+'<span><b>'+esc(item.name)+'</b><small>'+esc(item.pack)+'</small></span><i>'+(item.root||((Object.keys(item.layers).length>1)?Object.keys(item.layers).length+' layers':item.type))+'</i></button>').join('')||'<p class="emptyIp">No matches. Pick All or clear the search.</p>';
   if(scroll)panel.scrollTop=0;
   $$('[data-soundkey]',panel).forEach(b=>b.onclick=()=>{
    if(saving)return;
    chosen().key=b.dataset.soundkey;modified=true;
    $$('[data-soundkey]',panel).forEach(x=>x.classList.toggle('picked',x===b));
    padLabels();displayHit();return trigger();
   });
  }
  function padLabels(){
   [...$('ipPads').children].forEach((el,i)=>{
    let [p,label]=drumPads[i],item=drumLibrary[kit.drums[p].key];
    el.classList.toggle('selected',idxPad===i);el.title=item.name+' · MIDI '+p+' · '+pitch(p);el.querySelector('b').textContent=label;
    el.querySelector('small').textContent=item.name;
   });
  }
  function controls(){
   let p=chosen(),box=page.querySelector('.ipControls');
   let controls=[['gain','Volume',0,1.5,.01],['tune','Tune',-24,24,1],['pan','Pan',-1,1,.01],['decay','Decay',.03,1,.01]];
   let fmt=k=>k==='tune'?(p[k]>0?'+':'')+p[k]+' st':k==='pan'?format('pan',p.pan):Math.round(p[k]*100)+'%';
   box.innerHTML=controls.map(([k,label,min,max,step])=>'<label>'+label+'<output>'+fmt(k)+'</output><input data-padparam="'+k+'" type="range" value="'+p[k]+'" min="'+min+'" max="'+max+'" step="'+step+'"></label>').join('');
   $$('[data-padparam]',box).forEach(el=>{
    rangeStyle(el);el.oninput=()=>{let k=el.dataset.padparam;p[k]=+el.value;modified=true;rangeStyle(el);el.previousSibling.textContent=fmt(k);$('kitDesc').textContent=drumKits[kit.kitIndex][1]+' · Edited   /   16 pads'};
    el.onchange=trigger;
   });
  }
  function selectPad(i,audible=true){
   idxPad=i;let item=drumLibrary[chosen().key];
   page.style.setProperty('--ipcolor',visual());$('hitSearch').value='';$('hitCategory').value=item.type;
   padLabels();controls();hits(true);displayHit();if(audible)return trigger();
  }
  $('ipPads').innerHTML=drumPads.map(([p],i)=>'<button data-kitpad="'+i+'" style="--pad:'+colors[Math.floor(i/4)]+'"><span><em>'+pitch(p)+'</em><kbd>'+packHotkeys[i].toUpperCase()+'</kbd></span><b></b><small></small></button>').join('');
  $$('[data-kitpad]').forEach((b,i)=>b.onclick=()=>selectPad(i));
  $('ipPads').playPad=i=>{if(i===idxPad)return trigger();return selectPad(i)};
  $('kitList').onchange=()=>{let idx=selectedKit();removeBtn.hidden=idx<0;modified=false;kit=idx>=0?copy(saved[idx]):kitPatch(+list.value);selectPad(0)};
  $('resetKit').onclick=()=>$('kitList').onchange();
  $('hitCategory').onchange=()=>hits(true);$('hitSearch').oninput=()=>hits(true);
  rangeStyle($('hitVel'));$('hitVel').oninput=e=>{vel=+e.target.value;$('hitV').textContent=vel;rangeStyle(e.target)};$('hitVel').onchange=trigger;
  async function commitKit(newTrack){
   if(saving)return;saving=true;busy(true);page.inert=true;
   try{
    let patch=copy(kit);if(modified&&!patch.name.endsWith(' • Custom'))patch.name+=' • Custom';
    status.textContent='Loading all velocity layers…';await loadKit(patch);
    apply(patch,0,newTrack,true);
   }catch(e){fail(e)}finally{saving=false;busy(false);page.inert=false}
  }
  add.onclick=()=>commitKit(true);replaceBtn.onclick=()=>commitKit(false);
  $('ipSingle').onclick=async()=>{
   let d=copy(chosen()),v=vel,file=hitFile(d.key,v),num=drumPads[idxPad][0];
   try{
    let b=(await hitLoad(file)).buffer,len=b.duration*d.decay/2**(d.tune/12);
    let ctx=new OfflineAudioContext(2,Math.max(1,Math.ceil(len*44100)),44100);
    drumVoice(ctx,ctx.destination,d,num,v,0);
    let id=await sample(base64(wav(await ctx.startRendering())));
    if(!page.isConnected)return;
    let patch=samplePatch(drumLibrary[d.key].name,id);patch.a=.001;
    addPart(patch,[],barSize());setView('steps');toast('One-shot added · Click the grid to play it');
   }catch(e){fail(e)}
  };
  selectPad(0,false);
 }
 async function voiceBrowser(){
  busy(true);status.textContent='Loading the sound library…';
  let fontsOnly=mode==='fonts';
  page.innerHTML='<div class="ipVoices"><div id="packTypes"></div><div class="ipChoose"><div class="row"><label class="search">'+icon('search')+'<input id="ipQuery" placeholder="Search instruments and banks"></label><select id="ipBanks"><option value="">All sources</option></select><button id="ipImport" class="line">'+icon('import',14)+'SF2</button></div><div class="ipList" id="ipResults"></div><div class="row"><span id="ipLabel">Click a sound to try it</span><div class="space"></div><label>Velocity</label><input id="ipVelocity" type="range" value="103" min="1" max="127"></div><div class="auditionKeys" id="ipKeys"></div></div></div>';
  let vel=$('ipVelocity');rangeStyle(vel);vel.oninput=()=>rangeStyle(vel);
  $('ipImport').onclick=async()=>{
   try{let file=await native('open',{kind:'font'});if(file&&page.isConnected){let id=addFont(file.data,fileBase(file.name));build(id)}}catch(e){fail(e)}
  };
  let chosen=null,selectedItem=null,items=[],group='All',request=0;
  function synthFamily(i){
   return i===18||i===19?'Cats':i===0||i===9||i>=20&&i<=22?'Pianos':/bass|sub/i.test(bank[i].name)?'Bass':/string/.test(bank[i].name.toLowerCase())?'Strings':/brass/i.test(bank[i].name)?'Brass':/flute/i.test(bank[i].name)?'Winds':/nylon/i.test(bank[i].name)?'Guitar':/organ/i.test(bank[i].name)?'Organs':/bell|mallet/i.test(bank[i].name)?'Mallets':'Synths'
  }
  function build(wanted=''){
   items=[];
   if(!fontsOnly)bank.forEach((s,i)=>{if(i!==5)items.push({name:s.name,family:synthFamily(i),src:'OpenFludio',sourceId:'synth',s,program:s.gm??makeTrack('',i,0).program})});
   let options=[...fontIds].filter(([id])=>assets.has(id));
   for(let [id,title] of options){
    let pack=assets.get(id);
    for(let preset of pack.presets){
     let fam=preset.bank===128?'Drums':(['Pianos','Mallets','Organs','Guitar','Bass','Strings','Strings','Brass','Winds','Winds','Synths','Synths','Synths','World','Percussion','Effects'][preset.program>>3]||'Other');
     let name=['grand','piano','bright'].includes(pack.factoryKey)?title:preset.name;
     if(pianoRank(preset))fam="Pianos";items.push({name,family:fam,src:title,sourceId:id,index:preset.index,program:clamp(preset.program,0,127),bankNum:preset.bank});
    }
   }
   items.sort((a,b)=>pianoRank(b)-pianoRank(a));$('ipBanks').innerHTML='<option value="">All sources</option>'+(!fontsOnly?'<option value="synth">OpenFludio synths</option>':'')+options.map(([id,n])=>'<option value="'+id+'">'+esc(n)+'</option>').join('');
   $('ipBanks').value=wanted;group='All';$('ipQuery').value='';renderTypes();
  }
  function renderTypes(){
   let source=$('ipBanks').value,subset=items.filter(x=>!source||x.sourceId===source);
   let types=['All',...new Set(subset.map(x=>x.family).sort())];
   $('packTypes').innerHTML=types.map(x=>'<button data-insttype="'+x+'" class="'+(group===x?'on':'')+'">'+(x==='All'?'All types':x)+'<span>'+(x==='All'?subset.length:subset.filter(item=>item.family===x).length)+'</span></button>').join('');
   $$('[data-insttype]').forEach(b=>b.onclick=()=>{group=b.dataset.insttype;renderTypes()});listItems();
  }
  function hear(note){
   if(!chosen)return;
   previewVoice?.stop();previewVoice=audition(chosen,note,+vel.value,1.15);
  }
  function listItems(){
   let q=$('ipQuery').value.toLowerCase().trim(),source=$('ipBanks').value;
   let list=items.filter(x=>(!source||source===x.sourceId)&&(group==='All'||group===x.family)&&(x.name+' '+x.src+' '+x.family+' '+x.program).toLowerCase().includes(q));
   status.textContent=list.length+' sounds · Select one to preview it';busy(true);chosen=selectedItem=null;request++;
   let box=$('ipResults');box.scrollTop=0;
   box.innerHTML=list.map((x,i)=>'<button data-ipvoice="'+i+'">'+icon('play',13)+'<span><b>'+esc(x.name)+'</b><small>'+esc(x.src)+(x.s?' · '+x.family:' · '+x.bankNum+' / '+x.program)+'</small></span></button>').join('')||'<p class="emptyIp">No matching sounds.</p>';
   $$('[data-ipvoice]').forEach((b,i)=>b.onclick=()=>{
    try{
     let x=list[i],s=x.s||fontPatch(x.sourceId,x.index);
     chosen=s;selectedItem=x;busy(false);$$('.picked',box).forEach(y=>y.classList.remove('picked'));b.classList.add('picked');
     $('ipLabel').textContent=x.name;status.textContent=tr().name+' → '+x.name;
     let p=x.family==='Bass'?40:x.family==='Drums'?36:60;
     if(!x.s){let z=assets.get(x.sourceId).regions(x.index);if(!z.some(r=>r.min<=p&&r.max>=p))p=clamp(p,z[0].min,z[0].max)}
     hear(p);
    }catch(e){fail(e)}
   });
  }
  for(let n=48;n<84;n++){
   let key=document.createElement('button');key.textContent=n%12?'':pitch(n);key.title=pitch(n);
   if([1,3,6,8,10].includes(n%12))key.className='accidental';
   key.onpointerdown=()=>hear(n);$('ipKeys').append(key);
  }
  $('ipBanks').onchange=()=>{group='All';renderTypes()};$('ipQuery').oninput=listItems;
  add.onclick=()=>{if(chosen)apply(chosen,selectedItem.program,true,selectedItem.bankNum===128)};
  replaceBtn.onclick=()=>{if(chosen)apply(chosen,selectedItem.program,false,selectedItem.bankNum===128)};
  if(!liteEdition)await Promise.allSettled(['piano',...availableBanks.filter(k=>k==='grand'||k==='bright')].map(factory));if(page.isConnected)build($('ipBanks').value);
 }
}
document.addEventListener('keydown',e=>{
 let pads=$('ipPads');if(!pads||e.ctrlKey||e.altKey||e.metaKey||e.target.matches('input:not([type=range]),select'))return;
 let n=packHotkeys.indexOf(e.key.toLowerCase());
 if(n>=0&&e.key.length===1){e.preventDefault();if(!e.repeat)pads.playPad(n)}
});
