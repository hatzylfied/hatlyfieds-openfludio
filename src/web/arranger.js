'use strict';
let scale=[0,2,4,5,7,9,11],tonic=0,highlight=false,stamp='single';
const scales={'Major':[0,2,4,5,7,9,11],'Natural minor':[0,2,3,5,7,8,10],'Dorian':[0,2,3,5,7,9,10],'Harmonic minor':[0,2,3,5,7,8,11],'Mixolydian':[0,2,4,5,7,9,10],'Minor pentatonic':[0,3,5,7,10],'Major pentatonic':[0,2,4,7,9]};
const chords={single:[0],major:[0,4,7],minor:[0,3,7],'major 7':[0,4,7,11],'minor 7':[0,3,7,10],'dominant 7':[0,4,7,10],'major 9':[0,4,7,11,14],'minor 9':[0,3,7,10,14],sus2:[0,2,7],sus4:[0,5,7],octave:[0,12]};
function inScale(p){return scale.includes((p+120-tonic)%12)}
let scaleLock=false,stampInversion=0;
Object.assign(scales,{
  'Phrygian':[0,1,3,5,7,8,10],'Lydian':[0,2,4,6,7,9,11],'Locrian':[0,1,3,5,6,8,10],
  'Melodic minor':[0,2,3,5,7,9,11],'Blues':[0,3,5,6,7,10],'Whole tone':[0,2,4,6,8,10],
  'Hungarian minor':[0,2,3,6,7,8,11],'Hirajoshi':[0,2,3,7,8],'Chromatic':[0,1,2,3,4,5,6,7,8,9,10,11]
});
Object.assign(chords,{
  'power fifth':[0,7,12],'major 6':[0,4,7,9],'minor 6':[0,3,7,9],'add 9':[0,4,7,14],
  'minor add 9':[0,3,7,14],'dominant 9':[0,4,7,10,14],'minor 11':[0,3,7,10,14,17],
  'major 13':[0,4,7,11,14,21],'diminished':[0,3,6],'diminished 7':[0,3,6,9],
  'half diminished':[0,3,6,10],'augmented':[0,4,8],'stacked fourths':[0,5,10,15]
});
function nearest(p){for(let i=0;i<12;i++){if(p+i<128&&inScale(p+i))return p+i;if(p-i>=0&&inScale(p-i))return p-i}return p}
function addStamp(n){
  if(scaleLock)n.p=nearest(n.p);
  let pitches=[...chords[stamp]];
  for(let i=0;i<Math.min(stampInversion,pitches.length-1);i++){
    let up=pitches.shift()+12;
    if(n.p+up>127){pitches.unshift(up-12);break}
    while(pitches.includes(up))up+=12;
    pitches.push(up);
  }
  let list=pitches.map(dx=>({...n,p:n.p+dx})).filter(k=>k.p<=127);
  if(!list.length)list=[n];
  selected=new Set(list);tr().notes.push(...list);for(let o of list)audition(tr().sound,o.p,list.length>1?76:99,.3);return list;
}
function toolDialog(){
  let scaleOpts=Object.entries(scales).map(([name,s])=>'<option '+(s.join()==scale.join()?'selected':'')+'>'+name+'</option>').join('');
  dialog('Piano roll tools','<div class="message noteTools"><div class="row"><label>Root <select id="scaleNote">'+nn.map((n,i)=>'<option value="'+i+'" '+(i===tonic?'selected':'')+'>'+n+'</option>').join('')+'</select></label><select id="scaleType">'+scaleOpts+'</select><label><input id="highlight" type="checkbox" '+(highlight?'checked':'')+'> Highlight</label></div><div class="row"><label>Draw chords <select id="stamp">'+Object.keys(chords).map(k=>'<option '+(stamp===k?'selected':'')+'>'+k+'</option>').join('')+'</select></label><div class="space"></div><button id="applyScale" class="line">Snap to scale</button></div><hr><p>Apply to '+(selected.size?selected.size+' selected notes':'all notes on this track')+'</p><div class="actionGrid">'+[['human','Humanize'],['legato','Legato'],['arp','Arpeggiate'],['strum','Strum'],['chop','Chop to grid'],['stutter','4× stutter'],['flip','Reverse timing'],['invert','Invert pitch'],['fast','Double speed'],['slow','Half speed']].map(([key,title])=>'<button class="line" data-process="'+key+'">'+title+'</button>').join('')+'</div></div><div class="libfoot"><span>Ctrl Z undoes an edit</span><div class="space"></div><button id="drawNow" class="primary">Draw notes</button></div>');
  const toolRoot=$('dialog').querySelector('.noteTools');
  $('dialog').classList.remove('small');
  let lock=document.createElement('label');
  lock.innerHTML='<input id="scaleLock" type="checkbox" '+(scaleLock?'checked':'')+'> Lock root notes';
  $('highlight').parentElement.after(lock);
  let voicing=document.createElement('select');voicing.id='stampInversion';
  voicing.title='Chord inversion';
  voicing.innerHTML=['Root position','First inversion','Second inversion','Third inversion'].map((s,i)=>'<option value="'+i+'">'+s+'</option>').join('');
  voicing.value=stampInversion;voicing.disabled=stamp==='single';$('stamp').parentElement.after(voicing);
  const grid=toolRoot.querySelector('.actionGrid');
  grid.insertAdjacentHTML('beforeend',[['rampUp','Crescendo'],['rampDown','Diminuendo'],['sweep','Pan sweep'],['accent','Accent beats'],['strumDown','Down strum'],['tight','50% quantize'],['center','Center panning'],['muteNotes','Mute / unmute']].map(([key,title])=>'<button class="line" data-process="'+key+'">'+title+'</button>').join(''));
  toolRoot.querySelector('[data-process=arp]').textContent='Arpeggiator…';
  function assign(){
    tonic=+$('scaleNote').value;scale=scales[$('scaleType').value];highlight=$('highlight').checked;stamp=$('stamp').value;
    scaleLock=$('scaleLock').checked;voicing.disabled=stamp==='single';stampInversion=+voicing.value;
    $('noteTools').classList.toggle('on',highlight||scaleLock||stamp!=='single');paint();
  }
  for(let id of ['scaleNote','scaleType','highlight','stamp','scaleLock','stampInversion'])$(id).onchange=assign;
  $('drawNow').onclick=()=>{assign();toolSet('draw');closeDialog();if(stamp!=='single')toast('Chord stamp · '+stamp)};
  $('applyScale').onclick=()=>processNotes('scale');
  $$('[data-process]').forEach(x=>x.onclick=()=>x.dataset.process==='arp'?arpPanel():processNotes(x.dataset.process));
}
function processNotes(type){
  let list=[...selection()].sort((a,b)=>a.b-b.b||a.p-b.p);
  if(!list.length){toast('Add some notes first.');return}
  let l=list[0].b,r=end({notes:list}),lo=127,hi=0,dt=snap||.25;
  let groups=new Map();
  for(let n of list){lo=Math.min(lo,n.p);hi=Math.max(hi,n.p);if(!groups.has(n.b))groups.set(n.b,[]);groups.get(n.b).push(n)}
  let keys=[...groups.keys()];
  if(type==='muteNotes'){closeDialog();toggleNoteMute(list);return}
  if(['rampUp','rampDown','sweep'].includes(type)&&keys.length<2)return toast('Select notes with at least two different start times.');
  if(type==='chop'&&list.reduce((sum,n)=>sum+Math.ceil(n.d/dt),0)>100000)return toast('Try a smaller selection or a coarser grid.');
  checkpoint();
  let extra=[];
  for(let i=0;i<keys.length;i++){
    let group=groups.get(keys[i]),next=keys[i+1],progress=(keys[i]-l)/(keys.at(-1)-l||1);
    group.forEach((n,j)=>{
      if(type==='rampUp'||type==='rampDown')n.v=Math.round(46+70*(type==='rampUp'?progress:1-progress));
      if(type==='sweep')setNoteKey(n,'pan',Math.round((progress-.5)*160));
      if(type==='center')delete n.pan;
      if(type==='accent')n.v=clamp(n.v+(Math.abs(n.b*song.meter[1]/4-Math.round(n.b*song.meter[1]/4))<.035?12:-5),1,127);
      if(type==='tight')n.b=(n.b+Math.round(n.b/dt)*dt)*.5;
      if(type==='human'){n.v=clamp(n.v+Math.round(Math.random()*16-8),1,127);n.b=Math.max(0,n.b+(Math.random()-.5)*.045)}
      if(type==='legato'&&next!==undefined)n.d=next-n.b;
      if(type==='arp'&&group.length>1){let span=Math.min(n.d/group.length,dt);n.b+=j*span;n.d=span*.94}
      if(type==='strum'||type==='strumDown'){let shift=Math.min(n.d*.7,(type==='strum'?j:group.length-j-1)*.036);n.b+=shift;n.d-=shift}
      if(type==='chop'||type==='stutter'){
        let d=n.d,step=type==='chop'?dt:d/4;n.d=Math.min(step,d);
        for(let x=1;x*step<d-.000001;x++)extra.push({...n,b:n.b+x*step,d:Math.min(step,d-x*step)});
      }
      if(type==='scale')n.p=nearest(n.p);
      if(type==='flip')n.b=Math.max(0,l+r-n.b-n.d);
      if(type==='invert')n.p=hi+lo-n.p;
      if(type==='fast'||type==='slow'){let f=type==='fast'?.5:2;n.b=l+(n.b-l)*f;n.d*=f}
    });
  }
  for(let n of extra)tr().notes.push(n);
  selected=new Set([...list,...extra]);closeDialog();commit();centerPitch();paint();
}
function arpSequence(list,order,octaves,step,gate){
  let groups=new Map(),output=[];
  for(let n of list){
    if(!groups.has(n.b))groups.set(n.b,[]);
    groups.get(n.b).push(n);
  }
  let times=[...groups.keys()].sort((a,b)=>a-b);
  for(let i=0;i<times.length;i++){
    let b=times[i],group=groups.get(b);
    let stop=Math.min(end({notes:group}),times[i+1]??Infinity);
    let palette=[];
    for(let o=0;o<octaves;o++)for(let n of group){
      let p=n.p+12*o;if(p<=127)palette.push({n,p});
    }
    if(!palette.length)continue;
    palette.sort((a,b)=>a.p-b.p);
    if(order==='Down')palette.reverse();
    if(order==='Up and down')for(let k=palette.length-2;k>0;k--)palette.push(palette[k]);
    if(order==='Outside in'){
      const sorted=palette;palette=[];
      let left=0,right=sorted.length-1;
      while(left<=right){palette.push(sorted[left++]);if(left<=right)palette.push(sorted[right--])}
    }
    let count=Math.ceil((stop-b)/step-1e-8);
    if(count+output.length>50000)throw Error('Choose a smaller selection or longer steps.');
    for(let j=0;j<count;j++){
      let at=b+step*j,{n,p}=palette[j%palette.length];
      let note={...n,p,b:at,d:Math.max(.000001,Math.min(step,stop-at)*gate/100)};
      delete note.ratchet;delete note.gate;output.push(note);
    }
  }
  return output;
}
function arpPanel(){
  const active=tr(),list=[...selection()];
  if(!list.length){toast('Add a chord or select some notes first.');return}
  dialog('Arpeggiator','<div id="arpPanel" style="--note:'+active.c+'">'+
    '<p>Turn held notes into a repeating pattern. Notes that start together form a chord.</p>'+
    '<div class="exprGrid"><label>Direction<select id="arpOrder">'+['Up','Down','Up and down','Outside in'].map(order=>'<option>'+order+'</option>').join('')+'</select></label>'+
    '<label>Step<select id="arpRate"><option value="1">1/4</option><option value=".5">1/8</option><option value=".3333333333">1/8 T</option><option value=".25" selected>1/16</option><option value=".1666666667">1/16 T</option><option value=".125">1/32</option></select></label>'+
    '<label>Octaves<select id="arpOct"><option>1</option><option>2</option><option>3</option><option>4</option></select></label></div>'+
    '<div id="arpPreview"></div><div class="row"><label for="arpGate">Gate</label><input id="arpGate" type="range" min="5" max="100" value="82"><span id="arpGateValue"></span><div class="space"></div><b id="arpCount"></b></div></div>'+
    '<div class="libfoot"><button id="arpBack">Back to tools</button><div class="space"></div><button id="arpCancel">Cancel</button><button id="arpApply" class="primary">Apply pattern</button></div>',false);
  let result=[];
  function draw(){
    let gate=+$('arpGate').value;
    $('arpGateValue').textContent=gate+'%';rangeStyle($('arpGate'));
    try{
      result=arpSequence(list,$('arpOrder').value,+$('arpOct').value,+$('arpRate').value,gate);
      let notes=result.slice(0,24),min=Math.min(...notes.map(n=>n.p)),max=Math.max(...notes.map(n=>n.p));
      $('arpPreview').innerHTML=notes.map(n=>'<i style="--at:'+(min===max?50:Math.round((n.p-min)*84/(max-min)+8))+'%;--gate:'+gate+'%" title="'+pitch(n.p)+'"></i>').join('');
      $('arpCount').textContent=list.length+' → '+result.length+' notes';$('arpApply').disabled=!result.length;
    }catch(e){$('arpApply').disabled=true;$('arpPreview').textContent=e.message;$('arpCount').textContent=''}
  }
  for(let id of ['arpOrder','arpOct','arpRate','arpGate'])$(id).oninput=draw;
  $('arpBack').onclick=toolDialog;$('arpCancel').onclick=closeDialog;
  $('arpApply').onclick=()=>{
    let current=new Set(active.notes);
    if(active!==tr()||list.some(n=>!current.has(n))){closeDialog();toast('The track changed. Reopen the arpeggiator.');return}
    let old=new Set(list);checkpoint();active.notes=active.notes.filter(n=>!old.has(n)).concat(result);
    selected=new Set(result);closeDialog();commit();centerPitch();paint()
  };
  draw();
}
function groupsFor(t){
  let map=new Map();
  for(let n of t.notes){
    let id=n.clip||'main';
    if(!map.has(id))map.set(id,{notes:[],b:Infinity,stop:0,label:n.label||t.sound.name});
    let obj=map.get(id);obj.notes.push(n);obj.b=Math.min(obj.b,n.b);obj.stop=Math.max(obj.stop,n.b+n.d);
  }
  return [...map.values()];
}
function splitClip(t,clip,at){
  if(at<=clip.b||at>=clip.stop)return toast('Choose a split point inside the clip.');
  checkpoint();let id=crypto.randomUUID(),tm=clock(song);
  for(let n of clip.notes){
    if(n.b>=at)n.clip=id;
    else if(n.b+n.d>at){
      let next={...n,clip:id,b:at,d:n.b+n.d-at};n.d=at-n.b;
      if(t.sound.kind==='sample'&&t.sound.mode==='pitch')next.offset=(n.offset||0)+tm.sec(at)-tm.sec(n.b);
      t.notes.push(next);
    }
  }
  selected.clear();commit();
}
function clipOptions(e,t,clip,b){
  menu({type:'contextmenu',clientX:e.clientX,clientY:e.clientY},[
    ['Edit notes','piano',()=>{selected=new Set(clip.notes);setView('roll');ox=Math.max(0,clip.b-1);bound();paint()}],
    ['Split here','split',()=>splitClip(t,clip,b)],
    ['Duplicate clip','duplicate',()=>{checkpoint();let id=crypto.randomUUID(),dt=Math.max(snap||.125,snapTo(clip.stop-clip.b));for(let n of clip.notes)t.notes.push({...n,b:n.b+dt,clip:id});commit()}],
    ['Rename clip','pen',()=>askName('Clip name',clip.label,label=>{checkpoint();for(let n of clip.notes)n.label=label;commit(false)})],
    ['Loop clip','loop',()=>{loopL=clip.b;loopR=clip.stop;looping=true;seek(loopL);transport()}],
    ['Delete clip','trash',()=>{selected=new Set(clip.notes);removeNotes()}]
  ]);
}
async function addAudio(){
  let f=await native('open',{kind:'audio'});if(!f)return;
  let s=samplePatch(fileBase(f.name),await sample(f.data));s.mode='pitch';s.a=.001;s.r=.006;
  let tm=clock(song),at=snapTo(playhead),d=tm.beat(tm.sec(at)+attach(s).duration)-at;
  addPart(s,[{p:60,b:0,d,v:123}],d);setView('arrange');
}
async function renderStems(){
  let key=crypto.randomUUID(),cancelled=false;
  try{
    halt();let list=song.tracks.map((t,i)=>({t,i})).filter(({t})=>!t.mute&&t.notes.length&&(!song.tracks.some(x=>x.solo)||t.solo));
    if(!list.length)throw Error('No audible tracks to export.');
    dialog('Export track stems','<div class="message"><p id="stemName"></p><progress id="progress" style="width:100%" value="0" max="'+list.length+'"></progress></div><div class="libfoot"><div class="space"></div><button class="line" id="cancelStems">Cancel</button></div>');
    let msg=$('stemName');
    $('cancelStems').onclick=$('close').onclick=()=>{cancelled=true;closeDialog()};
    for(let n=0;n<list.length;n++){
      if(cancelled||!msg.isConnected)return;
      let {t,i}=list[n];msg.textContent='Rendering '+(n+1)+' of '+list.length+' · '+t.name;
      let bytes=await bounce(i);if(cancelled||!msg.isConnected)return;
      for(let pos=0;pos<bytes.length;pos+=524288)await native('chunk',{key,data:base64(bytes.subarray(pos,pos+524288))});
      await native('stem',{key,name:t.name,num:i+1});
      if(!msg.isConnected)return;$('progress').value=n+1;
    }
    await native('finishStems',{key});closeDialog();if(await native('save',{key,ext:'zip',name:song.name+' stems'}))toast('WAV stems saved');
  }catch(e){closeDialog();fail(e)}
  finally{native('cancelStems',{key}).catch(fail)}
}
