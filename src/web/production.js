'use strict';
const factoryIds=new Set(),factoryCache=new Map();
const packs=[
 ...[['Velour','Lo-fi','Warm keys · Dusty shuffle'],['Trellis','UK garage','Two-step · Chopped organ'],['Metric','Techno','Four on the floor · Low pulse'],['Haze','Trap','Half-time · Sliding sub'],['Luna','Afro house','Polyrhythms · Bell tones'],['Cold Front','Breakbeats','Chopped drums · Fast fills'],['Afterimage','Synthwave','Retro arpeggio · Snare'],['Daybreak','Latin','Guitar · Hand percussion']].map(([title,genre,info],i)=>({key:'scene-'+i,title,genre,info,color:colors[i],bpm:120,scene:true})),
 {key:'funk',title:'Palm Arcade',genre:'Future funk',bpm:120,color:'#faa58e',info:'Full groove · Bass, guitar & keys'},
 {key:'chords',title:'Brass Carousel',genre:'Future funk',bpm:120,color:'#d5a5ff',info:'Synth brass & electric piano'},
 {key:'rush',title:'Circuit Riot',genre:'Breakcore',bpm:192,color:'#64eab9',info:'Glitch rolls · Industrial kit'},
 {key:'break',title:'Pin Drop',genre:'Breaks',bpm:160,color:'#70cafa',info:'Tight kicks · Rimshots & ticks'},
 {key:'bass',title:'Poolside Pops',genre:'Future funk',bpm:120,color:'#7ccbf8',info:'Electric bass · Slap & slides'},
 {key:'disco',title:'Mirrorball',genre:'Disco',bpm:120,color:'#e6bf74',info:'Four on the floor · Hats & claps'},
 {key:'bit',title:'Buffer Crush',genre:'Breakcore',bpm:192,color:'#c5a1ff',info:'Bitcrushed toms · Digital percussion'},
 {key:'live',title:'Copper Room',genre:'Live drums',bpm:160,color:'#f49984',info:'Acoustic fills · Heavy snare'},
 ...morePacks()
];
async function factory(key){
  if(liteEdition)throw Error('This project uses a Full edition sample. Open it in OpenFludio Full.');
  if(!factoryCache.has(key)){
    let task=(key==='undertale'?Promise.resolve().then(undertaleBytes):Object.hasOwn(localFonts,key)?fetch(key+'.sf2').then(async r=>{if(!r.ok)throw Error('Keep the Library folder next to OpenFludio');return new Uint8Array(await r.arrayBuffer())}):native('factory',{key})).then(async data=>{
      let id=Object.hasOwn(localFonts,key)?addFont(data,localFonts[key]):key==='piano'?addFont(data,'Upright Piano KW'):await sample(data);
      assets.get(id).factoryKey=key;factoryIds.add(id);return id;
    }).catch(e=>{factoryCache.delete(key);throw e});
    factoryCache.set(key,task);
  }
  return factoryCache.get(key);
}
async function showFonts(){if(liteEdition&&!fontIds.size)return pick("font");if(liteEdition)return fontBrowser(tr().sound.kind==="font"?tr().sound.id:[...fontIds.keys()][0]);await Promise.allSettled(['piano',...availableBanks.filter(k=>k==='grand'||k==='bright')].map(factory));fontBrowser(tr().sound.kind==='font'?tr().sound.id:defaultBank||[...fontIds.keys()][0])}
function templatePicker(){
  if(liteEdition)return grooveLab();
  previewVoice?.stop();dialog('New from a template','<div class="message stack"><p>Start with editable audio clips and slice patterns. Open the mixer to audition parts in isolation.</p><button id="templateFunk" class="line">'+icon('wave')+'Future funk · 120 BPM</button><button id="templateBreak" class="line">'+icon('drum')+'Breakcore · 192 BPM</button></div>');
  $('templateFunk').onclick=()=>guard(()=>template(false).catch(fail));
  $('templateBreak').onclick=()=>guard(()=>template(true).catch(fail));
  let game=document.createElement('button');game.id='templateArcade';game.className='line';game.innerHTML=icon('play')+'Arcade run · 160 BPM';
  game.onclick=()=>guard(()=>arcadeSession().catch(fail));$('templateBreak').after(game);
}
async function arcadeSession(){
 closeDialog();halt();
 let tracks=[];
 for(let [key,at,vol] of [['sky',[0,48],.82],['turbo',[16],.8],['chip',[32],.77],['live',[32],.53],['jump',[7,22,25.5,35],.45],['coin',[8,9,10,26,26.5,27,42,42.5],.52],['portal',[12,44],.41],['power',[60],.48]]){
  let meta=packs.find(x=>x.key===key),id=await factory(key),s=samplePatch(meta.title,id);
  s.a=.001;s.r=.008;
  if(!meta.one){s.mode='pitch';s.sync=16}
  let t=makeTrack(meta.title,0,tracks.length);t.sound=s;t.vol=vol;t.space=.025;
  t.notes=at.map(b=>({p:60,b,d:meta.one?Math.min(64-b,attach(s).duration*160/60):16,v:111,clip:crypto.randomUUID()}));
  tracks.push(t);
 }
 reset({name:'Arcade Run',bpm:160,tracks,meter:[4,4],meters:[],tempos:[],master:.86,length:64});setView('arrange');fit();paint();
}
async function template(breaks){
  closeDialog();halt();let tracks=[],bpm=breaks?192:120;
  for(let key of breaks?['rush','live','bit','break']:['funk','disco','chords','bass']){
    let id=await factory(key),meta=packs.find(x=>x.key===key),s=samplePatch(meta.title,id);
    s.sync=16;s.mode='pitch';s.a=.001;s.r=.008;
    let t=makeTrack(meta.title,0,tracks.length);t.sound=s;t.space=.025;t.vol=.77;
    let positions=breaks?{rush:[0,32],live:[16],bit:[48],break:[32]}:{funk:[0,48],disco:[16,32],chords:[16],bass:[32]};
    if(breaks&&key==='break'){
      t.vol=.44;s.slices=equalSlices(16);s.mode='shot';let clip=crypto.randomUUID();
      for(let j=0;j<16;j++)t.notes.push({clip,p:60+(j*5%16),d:1,b:32+j,v:j%3===0?105:78});
    }else{
      if(key==='chords')t.vol=1.18;
      if(key==='bit')t.fx={...fxDefaults,low:3,drive:.16};
      for(let b of positions[key])t.notes.push({clip:crypto.randomUUID(),b,p:60,d:16,v:116});
    }
    tracks.push(t);
  }
  reset({name:breaks?'Circuit Study':'Arcade Study',meter:[4,4],meters:[],tempos:[],master:.87,tracks,bpm,length:64});setView('arrange');
}
function reverseBuffer(s){
  let a=assets.get(s.id),b=a.buffer;
  if(!a.reversed){
    let out=audio().createBuffer(b.numberOfChannels,b.length,b.sampleRate);
    for(let i=0;i<b.numberOfChannels;i++)out.getChannelData(i).set(b.getChannelData(i).slice().reverse());
    a.reversed=out;
  }
  return a.reversed;
}
function packBrowser(filter='All'){
  if(liteEdition)return grooveLab();
  previewVoice?.stop();
  dialog('Sample packs','<div class="tabs packTabs">'+['All','New genres','Future funk & disco','Breakcore & drums','Arcade','One-shots'].map(x=>'<button data-genre="'+x+'" class="'+(x===filter?'on':'')+'">'+x+'</button>').join('')+'</div><div class="packgrid">'+packs.map((p,i)=>filter!=='All'&&!(filter==='New genres'?p.scene:filter==='Arcade'?p.game:filter==='One-shots'?p.one:!p.scene&&!p.one&&!p.game&&((filter==='Future funk & disco')===(p.bpm===120)))?'':'<div class="pack" style="--c:'+p.color+'"><div class="row"><span class="tag">'+p.genre+'</span><div class="space"></div><small>'+(p.one?'One-shot':p.bpm+' BPM')+'</small></div><h3>'+p.title+'</h3><span>'+p.info+'</span><canvas id="pack'+i+'"></canvas><div class="row"><button title="Preview audio" data-preview="'+i+'" class="playPack">'+icon('play',15)+'</button><button data-load="'+i+'">Replace</button><div class="space"></div><button data-slice="'+i+'" class="line">'+icon('split',15)+'Slice</button><button data-loop="'+i+'" class="addLoop">'+icon('plus',14)+'Track</button></div></div>').join('')+'</div><div class="libfoot"><span>Track adds audio here. Slice maps hits to keys.</span><div class="space"></div><button class="line" id="yourLoop">Slice my audio</button></div>',false);
  let container=$('dialog').firstChild;
  let starter=document.createElement('button');starter.textContent='Try a template';starter.className='line';starter.onclick=templatePicker;
  container.insertBefore(starter,$('close'));
  $$('[data-genre]').forEach(x=>x.onclick=()=>packBrowser(x.dataset.genre));
  $('yourLoop').onclick=sliceFile;
  for(let i=0;i<packs.length;i++){
    if(!$('pack'+i))continue;
    let p=packs[i];
    factory(p.key).then(id=>{if(container.isConnected)waveform('pack'+i,attach({id}),p.color)}).catch(fail);
  }
  for(let action of ['preview','slice','loop','load'])for(let el of $$('[data-'+action+']',$('dialog')))el.onclick=async()=>{
    try{
      let p=packs[+el.dataset[action]],id=await factory(p.key);
      if(!container.isConnected)return;
      let s=samplePatch(p.title,id);s.a=.001;
      if(action==='preview'){
        previewVoice?.stop();let was=el.classList.contains('on');
        $$('.playPack').forEach(x=>{x.classList.remove('on');x.innerHTML=icon('play',15)});
        if(was)return;
        el.classList.add('on');el.innerHTML=icon('stop',15);
        let voice=previewVoice=audition(s,60,117,attach(s).duration);
        setTimeout(()=>{if(previewVoice===voice){el.classList.remove('on');el.innerHTML=icon('play',15)}},attach(s).duration*1000);return;
      }
      previewVoice?.stop();s.sync=p.one?0:16;
      if(action==='slice'){s.slices=equalSlices(16);sliceEditor(s);return}
      if(action==='load'){replace(s);return}
      s.mode=p.one?'shot':'pitch';let beats=p.one?attach(s).duration*song.bpm/60:16;addPart(s,[{p:60,b:0,d:beats,v:111}],beats);
    }catch(e){fail(e)}
  };
}
function addPart(s,notes,duration){
  let at=snapTo(playhead);checkpoint();let t=makeTrack(s.name,0,song.tracks.length);
  t.sound=copy(s);t.space=0;t.notes=notes.map(n=>({...n,b:n.b+at}));
  rememberTrack();song.tracks.push(t);idx=song.tracks.length-1;selected.clear();song.length=Math.max(song.length,at+duration);
  closeDialog();commit();refresh();setView('roll');fit();paint();$('tracks').scrollTop=$('tracks').scrollHeight;
}
function sampleControls(s,t,section,controls){
  let buttons='<div class="row playtools"><button id="reverse" class="'+(s.reverse?'on':'line')+'">Reverse</button><select id="sync" title="Resample to fit project tempo">'+[0,1,2,4,8,16,32,64].map(b=>'<option value="'+b+'" '+((s.sync||0)===b?'selected':'')+'>'+(b?'Fit '+b+' beats':'Free speed')+'</option>').join('')+'</select></div><button id="slice" class="line full">'+icon('split',15)+(s.slices?'Edit '+(s.slices.length-1)+' slices':'Slice to keys')+'</button>';
  return (s.slices?section('Slice map','<div class="stack"><p>'+pitch(s.root)+' – '+pitch(s.root+s.slices.length-2)+' · '+(s.slices.length-1)+' hits</p><button id="unSlice">Return to a single sample</button></div>'+param(t,'fine')):controls)+section('Time & direction',buttons);
}
function bindExtra(s,t){
  $('effects').onclick=effects;if($('kitEdit'))$('kitEdit').onclick=()=>instpacks('drums');
  if($('selectPreset'))$('selectPreset').onclick=()=>fontBrowser(s.id);
  if($('slice')){
    $('slice').onclick=()=>sliceEditor(s);
    $('sync').onchange=e=>{checkpoint();s.sync=+e.target.value;commit();grid.focus()};
    $('reverse').onclick=()=>{checkpoint();s.reverse=!s.reverse;if(s.slices)s.slices=s.slices.map(x=>1-x).reverse();if(Array.isArray(s.hitNames))s.hitNames.reverse();commit();inspector()};
    if($('unSlice'))$('unSlice').onclick=()=>{checkpoint();delete s.slices;commit();inspector()};
  }
}
function waveform(id,buf,color,marks=[],active=-1){
  let area=displayCanvas(id);if(!area)return;let [c,w,h]=area,b=buf.getChannelData(0);
  c.fillStyle='#101419';c.fillRect(0,0,w,h);
  for(let i=0;i<marks.length-1;i++){
    c.fillStyle=color+(i===active?'40':i%2?'11':'05');c.fillRect(w*marks[i],0,(marks[i+1]-marks[i])*w,h);
  }
  let step=b.length/w;
  c.fillStyle=color;
  for(let x=0;x<w;x++){
    let a=Math.floor(x*step),n=Math.min(b.length,Math.floor(a+step+1)),peak=0;
    for(let i=a;i<n;i+=Math.max(1,Math.floor(step/100)))peak=Math.max(peak,Math.abs(b[i]));
    let m=Math.max(.7,h*.46*Math.min(1,peak*1.25));c.fillRect(x,h/2-m,1,2*m);
  }
  c.font='10px Consolas';
  marks.forEach((f,i)=>{if(i===marks.length-1)return;let x=Math.round(w*f);c.fillStyle='#ffffffaf';c.fillRect(x,0,1,h);c.fillStyle='#dadeeb';c.fillText(String(i+1),x+4,13);c.fillRect(x-2,0,5,6)});
}
function equalSlices(n){return Array.from({length:n+1},(_,i)=>i/n)}
function detectSlices(buf,count){
  let a=buf.getChannelData(0),win=Math.max(32,Math.floor(buf.sampleRate*.006)),peaks=[],prev=0;
  for(let j=win;j<a.length-win;j+=win){
    let energy=0;for(let i=j;i<j+win;i++)energy+=a[i]*a[i];
    energy=Math.sqrt(energy/win);peaks.push({f:j/a.length,value:energy-prev*.98});prev=prev*.38+energy*.62;
  }
  let marks=[0,1],gap=Math.min(.09,.42/count);
  for(let x of peaks.sort((a,b)=>b.value-a.value)){
    if(x.value<.002||marks.length>count)break;
    if(marks.every(m=>Math.abs(m-x.f)>gap))marks.push(x.f);
  }
  return marks.length>2?marks.sort((a,b)=>a-b):equalSlices(count);
}
async function sliceFile(){
  try{let f=await native('open',{kind:'audio'});if(!f)return;
    let s=samplePatch(fileBase(f.name),await sample(f.data));s.a=.001;sliceEditor(s);
  }catch(e){fail(e)}
}
function sliceEditor(src){
  let s=copy(src);s.root=60;s.start=0;s.finish=1;s.mode='shot';s.slices=s.slices||equalSlices(16);
  let buffer=s.reverse?reverseBuffer(s):attach(s),active=-1,dragged=-1;
  dialog('Slice to keys','<div class="sliceBody"><div class="row"><b>'+esc(s.name)+'</b><div class="space"></div><label>Grid <select id="divs">'+[4,8,16,24,32,48,64].map(n=>'<option '+(s.slices.length-1===n?'selected':'')+'>'+n+'</option>').join('')+'</select></label><button class="line" id="even">Equal</button><button class="line" id="detect">Transients</button><select id="sliceLength" title="Target length">'+[0,1,2,4,8,16,32,64].map(n=>'<option value="'+n+'" '+((s.sync||0)===n?'selected':'')+'>'+(n?'Fit '+n+' beats':'Original speed')+'</option>').join('')+'</select></div><canvas id="sliceWave"></canvas><div class="row helptext"><span>Drag a divider to trim. Double-click to add a cut. Right-click a cut to remove it.</span><div class="space"></div><span id="sliceInfo"></span></div><div id="pads"></div></div><div class="libfoot"><button class="line" id="useSlices">Replace Sound</button><div class="space"></div><button class="line" id="randomSlices">Shuffle to track</button><button class="primary" id="addSlices">'+icon('plus')+'Chop to new track</button></div>',false);
  let canv=$('sliceWave'),marks=()=>s.slices;
  const draw=()=>waveform('sliceWave',buffer,'#70e8c1',marks(),active);
  function listen(i){
    active=i;previewVoice?.stop();previewVoice=audition(s,60+i,120,1);draw();$$('#pads button').forEach((b,j)=>b.classList.toggle('on',i===j));
  }
  function build(){
    active=-1;draw();$('pads').innerHTML=marks().slice(1).map((_,i)=>'<button><span>'+String(i+1).padStart(2,'0')+'</span><small>'+pitch(60+i)+'</small></button>').join('');
    $$('#pads button').forEach((b,i)=>b.onclick=()=>listen(i));$('sliceInfo').textContent=(marks().length-1)+' hits · '+buffer.duration.toFixed(2)+'s';
  }
  $('sliceLength').onchange=e=>s.sync=+e.target.value;
  $('even').onclick=$('divs').onchange=()=>{s.slices=equalSlices(+$('divs').value);build()};
  $('detect').onclick=()=>{s.slices=detectSlices(buffer,+$('divs').value);build()};
  let fraction=e=>clamp((e.clientX-canv.getBoundingClientRect().left)/canv.clientWidth,0,.999999);
  let close=f=>marks().findIndex((a,i)=>i>0&&i<marks().length-1&&Math.abs(a-f)*canv.clientWidth<5);
  canv.onpointerdown=e=>{
    let f=fraction(e);dragged=close(f);
    if(e.button===2){if(dragged>=0){marks().splice(dragged,1);build()}dragged=-1;return}
    if(dragged<0)listen(marks().findIndex(x=>x>f)-1);
    else canv.setPointerCapture(e.pointerId);
  };
  canv.onpointermove=e=>{let f=fraction(e);canv.style.cursor=close(f)>=0?'ew-resize':'pointer';if(dragged>0){let a=marks();a[dragged]=clamp(f,a[dragged-1]+.0001,a[dragged+1]-.0001);draw()}};
  canv.onpointerup=()=>dragged=-1;canv.oncontextmenu=e=>e.preventDefault();
  canv.ondblclick=e=>{let f=fraction(e);if(marks().length<65&&marks().every(x=>Math.abs(x-f)>.001)){marks().push(f);marks().sort((a,b)=>a-b);build()}};
  $('useSlices').onclick=()=>replace(s);
  function chop(random){
    let beats=s.sync||buffer.duration*song.bpm/60,order=marks().slice(1).map((_,i)=>i);
    if(random)for(let i=order.length-1;i>0;i--){let j=Math.floor(Math.random()*(i+1));[order[i],order[j]]=[order[j],order[i]]}
    let cursor=0;
    let notes=order.map(i=>{let n={b:cursor,d:(marks()[i+1]-marks()[i])*beats,v:117,p:60+i};cursor+=n.d;return n});
    addPart(s,notes,beats);
  }
  $('addSlices').onclick=()=>chop(false);$('randomSlices').onclick=()=>chop(true);build();
}

let stepPage=0,stepCount=16,stepSwing=0;
function stepRows(){
  const s=tr().sound;
  if(s.slices)return s.slices.slice(1).map((_,i)=>[s.root+i,s.hitNames?.[i]&&typeof s.hitNames[i]==='string'?s.hitNames[i]:'Hit '+String(i+1).padStart(2,'0')]);
  if(s.drums)return drumRows(tr());
  if(s.kind==='kit')return [[36,'Kick'],[38,'Snare'],[42,'Hat'],[46,'Open hat'],[39,'Clap'],[45,'Tom'],[49,'Crash'],[37,'Rim']];
  let pitches=[...new Set(tr().notes.map(n=>n.p))].sort((a,b)=>b-a);
  if(!pitches.length)pitches=s.kind==='sample'?[s.root]:[72,71,69,67,65,64,62,60];
  return pitches.map(p=>[p,pitch(p)]);
}
function steps(){
  if(view!=='steps')return;
  let t=tr(),rows=stepRows(),root=$('steps'),bar=barSize(),start=stepPage*bar,dt=bar/stepCount;
  let notes=t.notes.filter(n=>n.b>=start-1e-6&&n.b<start+bar-1e-6);
  let find=(p,i)=>notes.find(n=>n.p===p&&Math.floor((n.b-start)/dt+.0001)===i);
  root.style.setProperty('--c',t.c);root.style.setProperty('--n',stepCount);
  let cells=Array.from({length:stepCount},(_,i)=>i);
  root.innerHTML='<div class="stepTools"><div class="row"><button id="prevBar">‹</button><b>Bar '+(stepPage+1)+'</b><button id="nextBar">›</button><button class="line" id="repeatBar" title="Copy this bar to the next empty bar">'+icon('duplicate',15)+'Repeat</button><button id="loopBar" class="line">'+icon('loop',15)+'Loop</button><div class="space"></div><select id="stepSize">'+[8,12,16,24,32].map(n=>'<option value="'+n+'" '+(n===stepCount?'selected':'')+'>'+n+' steps</option>').join('')+'</select></div><div class="row"><button id="kit" class="line">'+icon('plus',15)+'Drum track</button><button id="clearBar">Clear bar</button><div class="space"></div><span>Swing</span><input id="swing" type="range" min="0" max="48" value="'+stepSwing+'"><output id="swingNum">'+stepSwing+'%</output></div></div><div class="stepGrid"><div class="stepRow head"><b>'+esc(t.name)+'</b>'+cells.map(i=>'<small data-stephead="'+i+'">'+(i+1)+'</small>').join('')+'</div>'+rows.map(([p,label])=>'<div class="stepRow"><button data-keynum="'+p+'" title="Audition · Right-click to fill every fourth step">'+esc(label)+'</button>'+cells.map(i=>{let n=find(p,i);return '<button data-pad="'+p+'-'+i+'" class="pad '+(n?'lit ':'')+(Math.floor(i/4)%2?'alt':'')+'" style="--power:'+((n?.v||0)/127*75+25)+'%" title="'+esc(label)+' · '+(i+1)+' · '+(n?.v||0)+'"></button>'}).join('')+'</div>').join('')+'</div><div class="stepHelp">Click to toggle · Right-click to erase · Wheel over a hit to change velocity</div>';
  $('prevBar').onclick=()=>{stepPage=Math.max(0,stepPage-1);steps()};$('nextBar').onclick=()=>{stepPage++;steps()};
  $('stepSize').onchange=e=>{stepCount=+e.target.value;steps()};
  $('kit').onclick=()=>instpacks('drums',true);
  $('loopBar').onclick=()=>{if(looping&&loopL===start&&loopR===start+bar){loopL=loopR=0;resync();toast('Loop range cleared');return}if(start+bar>song.length){checkpoint();song.length=start+bar;commit(false)}loopL=start;loopR=start+bar;looping=true;seek(start);transport();toast('Looping bar '+(stepPage+1))};
  $('clearBar').onclick=()=>{checkpoint();selected.clear();t.notes=t.notes.filter(n=>!notes.includes(n));commit()};
  $('repeatBar').onclick=()=>{if(!notes.length)return;let b=start+bar;while(t.notes.some(n=>n.b>=b&&n.b<b+bar))b+=bar;checkpoint();for(let n of notes)t.notes.push({...n,b:b+n.b-start});stepPage=Math.round(b/bar);commit()};
  let when=i=>start+(i+(i%2?stepSwing/100:0))*dt;
  $('swing').oninput=e=>{stepSwing=+e.target.value;$('swingNum').textContent=stepSwing+'%';rangeStyle(e.target)};
  $('swing').onchange=()=>{checkpoint();for(let n of notes){let i=Math.floor((n.b-start)/dt+.0001);if(i%2)n.b=when(i)}commit()};rangeStyle($('swing'));
  $$('[data-keynum]').forEach(el=>{
    let p=+el.dataset.keynum;el.onclick=()=>audition(t.sound,p,110,.3);
    el.oncontextmenu=e=>{e.preventDefault();checkpoint();for(let i=0;i<stepCount;i+=4)if(!find(p,i))t.notes.push({p,b:when(i),v:105,d:dt*.85});commit()};
  });
  $$('[data-pad]').forEach(el=>{
    let [p,i]=el.dataset.pad.split('-').map(Number),n=find(p,i);
    el.oncontextmenu=e=>{e.preventDefault();if(n)el.click()};
    el.onclick=()=>{checkpoint();selected.clear();if(n)t.notes.splice(t.notes.indexOf(n),1);else{t.notes.push({p,b:when(i),v:104,d:dt*.85});audition(t.sound,p,104,dt*.5)}commit()};
    el.onwheel=e=>{if(n){e.preventDefault();checkpoint();n.v=clamp(n.v+(e.deltaY<0?6:-6),1,127);commit()}};
  });
}
function stepLight(){
  let current=playing?Math.floor((playhead/barSize()-stepPage)*stepCount):-1;
  $$('[data-stephead]').forEach(e=>e.classList.toggle('hit',+e.dataset.stephead===current));
}
const fxDefaults={low:0,mid:0,high:0,drive:0,compress:0};
function insertFX(ctx,input,out,t){
  let chain=input,fx={};for(let [k,type,hz] of [['low','lowshelf',180],['mid','peaking',1350],['high','highshelf',5200]]){
    let f=ctx.createBiquadFilter();f.type=type;f.frequency.value=hz;f.Q.value=.75;chain.connect(f);fx[k]=chain=f;
  }
  let shaper=ctx.createWaveShaper();chain.connect(shaper);
  fx.shaper=shaper;fx.drive=-1;
  let lane=gain(ctx,1),compressor=ctx.createDynamicsCompressor();
  shaper.connect(compressor);compressor.connect(lane);
  let balance=ctx.createStereoPanner(),sweep=ctx.createBiquadFilter(),dry=ctx.createGain(),wet=ctx.createGain();
  sweep.type='lowpass';sweep.Q.value=.7;
  lane.connect(balance);balance.connect(dry);dry.connect(out);
  balance.connect(sweep);sweep.connect(wet);wet.connect(out);
  wet.gain.value=t.sweepLane?.length?1:0;dry.gain.value=1-wet.gain.value;
  fx.balance=balance;fx.sweep=sweep;
  compressor.attack.value=.007;compressor.knee.value=9;compressor.release.value=.13;
  return {...fx,compressor,lane};
}
function updateFX(fx,t,set){
  let f={...fxDefaults,...t.fx};
  for(let k of ['low','mid','high'])set(fx[k].gain,clamp(+f[k]||0,-18,18));
  let amount=clamp(+f.compress||0,0,1);
  set(fx.compressor.threshold,-36*amount);set(fx.compressor.ratio,1+amount*11);
  let drive=clamp(+f.drive||0,0,1);
  if(fx.drive!==drive){
    let arr=null;if(drive){let m=1+drive*12;arr=Float32Array.from({length:2049},(_,i)=>Math.tanh((i/1024-1)*m)/Math.tanh(m))}
    fx.shaper.curve=arr;fx.drive=drive;
  }
}
function scheduleLane(bus,tm,b,zero,offline){
  const begin=zero+tm.sec(b),right=!offline&&looping?loopR||lengthB():Infinity;
  for(let [a,points,map] of [[bus.fx.lane.gain,bus.t.lane,v=>v],[bus.fx.balance.pan,bus.t.panLane,v=>2*v-1],[bus.fx.sweep.frequency,bus.t.sweepLane,v=>80*250**v]]){
    if(!points?.length)continue;
    a.cancelScheduledValues(begin);a.setValueAtTime(map(laneValue(points,b)),begin);
    for(let x of points)if(x.b>b&&x.b<=right)a.linearRampToValueAtTime(map(x.v),zero+tm.sec(x.b));
    if(Number.isFinite(right)&&right>b)a.linearRampToValueAtTime(map(laneValue(points,right)),zero+tm.sec(right));
  }
}
function laneValue(points,b){
  if(!points.length)return 1;
  let i=points.findIndex(p=>p.b>=b);if(i===-1)return points.at(-1).v;if(!i)return points[0].v;
  let x=points[i-1],y=points[i];return x.v+(y.v-x.v)*(b-x.b)/(y.b-x.b);
}
function effects(){
  const t=tr(),f={...fxDefaults,...t.fx};
  let fx=[['low','Low · 180 Hz'],['mid','Mid · 1.35 kHz'],['high','High · 5.2 kHz'],['drive','Drive'],['compress','Compression']];
  let fmt=(i,v)=>i<3?Number(v).toFixed(1)+' dB':Math.round(v*100)+'%';
  dialog('Channel effects · '+t.name,'<div class="fxBody" style="--c:'+t.c+'"><div class="eq">'+fx.map(([key,label],i)=>'<label class="param">'+label+'<input data-fx="'+key+'" type="range" min="'+(i<3?-18:0)+'" max="'+(i<3?18:1)+'" step="'+(i<3?.5:.01)+'" value="'+f[key]+'"><output>'+fmt(i,f[key])+'</output></label>').join('')+'</div><div class="row"><select id="ofLane" title="Automation"><option value="lane">Volume</option><option value="panLane">Pan · L to R</option><option value="sweepLane">Low-pass filter</option></select><select id="fxPreset"><option value="">FX presets</option><option>Punch</option><option>Lo-fi</option><option>Air</option><option>Warm bass</option><option>Telephone</option></select><div class="space"></div><button id="fadeIn">Fade in</button><button id="fadeOut">Fade out</button><button id="clearLane">Reset</button></div><canvas id="lane"></canvas><div class="row helptext"><span>Click to add points · Drag to move · Right-click to remove</span><div class="space"></div><span>Full project</span></div></div><div class="libfoot"><button id="resetFX">Reset effects</button><div class="space"></div><button id="fxPlay" class="line">'+icon('play')+'Play / pause</button><button class="primary" id="fxClose">Done</button></div>',false);
  $$('[data-fx]').forEach((e,i)=>{
    rangeStyle(e);e.oninput=()=>{if(!pending)checkpoint();f[e.dataset.fx]=+e.value;t.fx={...f};rangeStyle(e);e.nextSibling.textContent=fmt(i,e.value);updateMix()};e.onchange=()=>commit(false);
  });
  $('fxPlay').onclick=()=>play().catch(fail);$('fxClose').onclick=closeDialog;$('resetFX').onclick=()=>{checkpoint();delete t.fx;commit(false);updateMix();effects()};
  let cv=$('lane'),len=lengthB(),key='lane',points=copy(t.lane||[]),picked;
  $('ofLane').onchange=e=>{key=e.target.value;points=copy(t[key]||[]);picked=null;paintLane()};
  $('fxPreset').onchange=e=>{
   let values=[null,[3,1,2,.07,.45],[3,-2,-10,.16,.22],[-2,1,5,0,.14],[4,-1,-3,.12,.28],[-16,6,-14,.2,.4]][e.target.selectedIndex];
   if(!values)return;
   checkpoint();t.fx=Object.fromEntries(fx.map(([k],i)=>[k,values[i]]));commit(false);updateMix();effects()
  };
  function paintLane(){
    let [c,w,h]=displayCanvas('lane');c.fillStyle='#111418';c.fillRect(0,0,w,h);
    let span=barSize();while(len/span>36)span*=2;
    for(let b=0;b<len;b+=span){c.fillStyle='#2e3440';c.fillRect(w*b/len,0,1,h);c.fillStyle='#939eaa';c.font='11px Consolas';c.fillText(String(Math.round(b/barSize())+1),w*b/len+5,h-7)}
    let y=v=>9+(1-v)*(h-18);
    c.beginPath();c.moveTo(0,y(!points.length&&key==='panLane'?.5:laneValue(points,0)));points.forEach(p=>c.lineTo(w*p.b/len,y(p.v)));c.lineTo(w,y(!points.length&&key==='panLane'?.5:laneValue(points,len)));c.strokeStyle=t.c;c.lineWidth=2;c.stroke();c.lineTo(w,h);c.lineTo(0,h);c.fillStyle=t.c+'15';c.fill();if(key==='panLane'){c.fillStyle='#8993a2';c.fillRect(0,y(.5),w,1)}
    for(let p of points){c.beginPath();c.arc(clamp(p.b*w/len,4,w-4),y(p.v),4,0,7);c.fillStyle=t.c;c.fill()}
  }
  function apply(){checkpoint();t[key]=copy(points);commit();paintLane()}
  $('fadeIn').onclick=()=>{points=[{b:0,v:0},{b:Math.min(len,barSize()*2),v:1}];apply()};
  $('fadeOut').onclick=()=>{points=[{b:Math.max(0,len-barSize()*2),v:1},{b:len,v:0}];apply()};
  $('clearLane').onclick=()=>{points=[];apply()};
  const pos=e=>({b:clamp(snapTo(e.offsetX*len/cv.clientWidth),0,len),v:clamp(1-(e.offsetY-9)/(cv.clientHeight-18),0,1)});
  cv.oncontextmenu=e=>e.preventDefault();
  cv.onpointerdown=e=>{
    let p=pos(e),near=points.find(x=>Math.abs(x.b-p.b)*cv.clientWidth/len<8);
    if(e.button===2){points=points.filter(x=>x!==near);apply();return}
    cv.setPointerCapture(e.pointerId);picked=near||p;if(!near)points.push(p);cv.onpointermove(e);
  };
  cv.onpointermove=e=>{if(picked){Object.assign(picked,pos(e));points=points.filter(x=>x===picked||x.b!==picked.b).sort((a,b)=>a.b-b.b);paintLane()}};
  cv.onlostpointercapture=()=>{if(picked){picked=null;apply()}};paintLane();
}
