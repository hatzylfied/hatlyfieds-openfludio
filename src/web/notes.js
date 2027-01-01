'use strict';
// A single definition drives the inspector, input validation and controller lanes.
const expressionControls={
  v:         {name:'Velocity',label:'Vel',min:1,max:127,normal:100,hint:'How hard the note is played'},
  pan:       {name:'Pan',label:'Pan',min:-100,max:100,normal:0,local:true,hint:'Left to right balance',unit:'%'},
  cents:     {name:'Fine tune',label:'Tune',min:-1200,max:1200,normal:0,local:true,hint:'100 cents equals one semitone',unit:'ct'},
  tone:      {name:'Cutoff',label:'Cut',min:0,max:100,normal:100,local:true,hint:'Reduce to darken this one note',unit:'%'},
  resonance: {name:'Resonance',label:'Res',min:0,max:100,normal:0,local:true,hint:'Emphasize frequencies at the cutoff',unit:'%'},
  slide:     {name:'Slide',label:'Slide',min:-12,max:12,normal:0,local:true,hint:'Glide over the duration of the note, in semitones',unit:'st'},
  ratchet:   {name:'Repeats',label:'Rpt',min:1,max:16,normal:1,hint:'Number of hits inside this note',unit:'×'},
  gate:      {name:'Gate',label:'Gate',min:5,max:100,normal:100,hint:'How much of each hit stays held. One-shot tails play out.',unit:'%'}
};
function validateNoteExpression(n){
  for(let [key,c] of Object.entries(expressionControls)){
    if(key!=='v'&&n[key]!==undefined&&(!Number.isInteger(n[key])||n[key]<c.min||n[key]>c.max))throw Error('Invalid note '+c.name.toLowerCase()+'.');
  }
  if(n.muted!==undefined&&typeof n.muted!=='boolean')throw Error('Invalid note mute state.');
  if(n.tint!==undefined&&(typeof n.tint!=='string'||!/^#[0-9a-f]{6}$/i.test(n.tint)))throw Error('Invalid note color.');
}
function setNoteKey(n,key,value){
  let def=expressionControls[key];
  if((def&&key!=='v'&&value===def.normal)||(key==='muted'&&!value)||(key==='tint'&&!value))delete n[key];
  else n[key]=value;
}
function toggleNoteMute(notes){
  if(!notes.length)return;
  let mute=notes.some(n=>!n.muted);checkpoint();
  for(let n of notes)setNoteKey(n,'muted',mute);
  commit();toast((mute?'Muted ':'Unmuted ')+notes.length+(notes.length===1?' note':' notes'));
}
function noteProperties(note){
  if(drag)return;
  let active=tr(),set=new Set(active.notes);
  let group=note?[note]:[...selected].filter(n=>set.has(n)).sort((a,b)=>a.b-b.b||a.p-b.p);
  if(!group.length||!set.has(group[0])){toast('Select a note or double-click it in the piano roll.');return}
  let source=group[0],draft={...source},many=group.length>1,plugin=active.sound.kind==='plugin';
  let edited=new Set(),available=Object.entries(expressionControls).filter(([,c])=>!c.local||!plugin);
  const fields=available.map(([k,a])=>
    '<div class="exprField" data-param-note="'+k+'" title="'+a.hint+'"><div class="exprName"><label for="expr-'+k+'">'+a.name+'</label><small>'+(a.unit||'')+'</small></div>'+
    '<input aria-label="'+a.name+'" data-note-value="'+k+'" id="expr-'+k+'" type="range" min="'+a.min+'" max="'+a.max+'" step="1">'+
    '<input class="exprN" aria-label="'+a.name+' value" id="amount-'+k+'" type="number" step="1" min="'+a.min+'" max="'+a.max+'"></div>').join('');
  const beatPicker=(k,label)=>'<label>'+label+'<div class="exprStep">'+
    '<button data-nudge="'+k+'-" title="Back one grid step · Shift for one tick">−</button>'+
    '<input id="expr-'+k+'" type="number" step="any" min="'+(k==='d'?.000001:0)+'" max="10000000">'+
    '<button data-nudge="'+k+'+" title="Forward one grid step · Shift for one tick">+</button></div></label>';
  const swatches=['',...colors].map(c=>'<button data-tint="'+c+'" style="--swatch:'+(c||active.c)+'" title="'+(c||'Use track color')+'" aria-label="'+(c||'Use track color')+'">'+(c?'':'↺')+'</button>').join('');
  dialog('Note properties','<div id="expr" style="--note:'+active.c+'">'+
    '<div class="exprHead"><b id="exprLabel"></b><div class="exprHits"></div><span id="exprTime"></span></div>'+
    '<div class="exprGrid"><label>Pitch<select id="expr-p">'+Array.from({length:128},(_,p)=>'<option value="'+p+'">'+pitch(p)+' · '+p+'</option>').join('')+'</select></label>'+
    beatPicker('b','Start · beats')+beatPicker('d','Length · beats')+'</div>'+
    '<div class="exprFields">'+fields+'</div><div class="exprStrip"><span>Color</span>'+swatches+
    '<div class="space"></div><label><input id="expr-muted" type="checkbox"> Mute</label></div>'+
    '<p>'+(many?'Editing '+group.length+' notes. Pitch and start move together. Only changed controls apply.':'Double-click a slider to reset. Hold Shift on − or + to move one MIDI tick.')+
    (plugin?' Plugin notes use MIDI settings.':'')+'</p></div>'+
    '<div class="libfoot"><button id="exprReset">Reset expression</button><div class="space"></div>'+
    '<button id="exprListen" class="line" title="Listen · Space">'+icon('play',14)+'Listen</button><button id="exprCancel">Cancel</button><button class="primary" id="exprSave">Apply</button></div>',false);
  let root=$('expr'),tick=1/960,seconds=clock(song);
  function refreshHead(){
    let count=draft.ratchet||1,tone=draft.tint||active.c;
    root.style.setProperty('--note',tone);
    $('exprLabel').textContent=pitch(draft.p);
    let secs=seconds.sec(draft.b+draft.d)-seconds.sec(draft.b),bar=barSize();
    $('exprTime').textContent='Bar '+(1+Math.floor(draft.b/bar))+'  ·  '+secs.toFixed(3)+' s';
    let line=root.querySelector('.exprHits');
    if(line.children.length!==count)line.innerHTML='<i></i>'.repeat(count);
    line.style.setProperty('--gate',(draft.gate||100)+'%');
    line.style.setProperty('--level',(.36+.64*draft.v/127).toFixed(2));
    line.classList.toggle('muted',!!draft.muted);
    root.querySelectorAll('[data-tint]').forEach(x=>x.setAttribute('aria-pressed',String((draft.tint||'')===x.dataset.tint)));
  }
  function update(key,value){
    setNoteKey(draft,key,value);edited.add(key);
    if(expressionControls[key]){
      let slider=$('expr-'+key),amount=$('amount-'+key);
      slider.value=amount.value=value;rangeStyle(slider);
      slider.parentElement.classList.add('edited');
    }
    refreshHead();
  }
  $('expr-p').value=source.p;
  $('expr-p').onchange=e=>update('p',+e.target.value);
  for(let k of ['b','d']){
    let input=$('expr-'+k);
    input.value=+source[k].toFixed(8);
    input.oninput=()=>{if(input.value!==''&&input.validity.valid)update(k,+input.value)};
    input.onchange=()=>{input.value=draft[k]};
  }
  root.querySelectorAll('[data-nudge]').forEach(b=>b.onclick=e=>{
    let [k,sign]=b.dataset.nudge,step=(e.shiftKey?tick:snap||.25)*(sign==='+'?1:-1);
    let value=clamp(+(draft[k]+step).toFixed(8),k==='d'?tick:0,10000000);
    $('expr-'+k).value=value;update(k,value);
  });
  for(let [k,a] of available){
    let slider=$('expr-'+k),value=$('amount-'+k);
    slider.value=value.value=draft[k]??a.normal;rangeStyle(slider);
    slider.oninput=()=>update(k,+slider.value);
    slider.ondblclick=()=>update(k,a.normal);
    value.oninput=()=>{
      if(value.value!==''&&value.validity.valid){
        slider.value=value.value;rangeStyle(slider);
        setNoteKey(draft,k,+value.value);edited.add(k);value.parentElement.classList.add('edited');refreshHead()
      }
    };
    value.onchange=()=>update(k,value.value===''?draft[k]??a.normal:clamp(Math.round(+value.value),a.min,a.max));
  }
  root.querySelectorAll('[data-tint]').forEach(b=>b.onclick=()=>update('tint',b.dataset.tint));
  $('expr-muted').checked=!!draft.muted;
  $('expr-muted').onchange=e=>update('muted',e.target.checked);
  $('exprReset').onclick=()=>{
    for(let [k,a] of available)update(k,a.normal);
    $('expr-muted').checked=false;update('muted',false);update('tint','');
  };
  let listenId=0;
  $('exprListen').onclick=()=>{
    let n={...draft,muted:false},id=++listenId,count=n.ratchet||1,span=Math.min(3,Math.max(count*.042,seconds.sec(n.b+n.d)-seconds.sec(n.b)));
    let duration=span/count*(n.gate||100)/100;
    let hits=root.querySelectorAll('.exprHits i');
    const trigger=i=>{
      if(!root.isConnected||id!==listenId)return;
      if(prefs.motion)hits[i]?.animate([{transform:'scaleY(1.7)',filter:'brightness(1.45)'},{transform:'scaleY(1)'}],{duration:225,easing:'ease-out'});
      previewVoice?.stop();previewVoice=audition(active.sound,n.p,n.v,duration,n);
    };
    trigger(0);
    if(!plugin)for(let i=1;i<count;i++)setTimeout(()=>trigger(i),span*i*1000/count);
  };
  $('exprCancel').onclick=closeDialog;
  $('exprSave').onclick=()=>{
    let current=new Set(active.notes);
    if(active!==tr()||group.some(n=>!current.has(n))){closeDialog();toast('The track changed. Reopen note properties.');return}
    let dp=draft.p-source.p,db=draft.b-source.b;
    if(group.some(n=>n.p+dp<0||n.p+dp>127||n.b+db<0||n.b+db>1e7)){toast('The selection would move outside the piano roll.');return}
    checkpoint();
    for(let n of group)for(let k of edited){
      if(k==='p')n.p+=dp;
      else if(k==='b')n.b=many?n.b+db:draft.b;
      else setNoteKey(n,k,draft[k]??expressionControls[k]?.normal);
    }
    selected=new Set(group);closeDialog();
    if(view==='roll'){
      if(xOf(source.b)<K||xOf(source.b)>W-10)ox=Math.max(0,source.b-1);
      if(yOf(source.p)<T||yOf(source.p)+R>bottom())oy=(127.5-source.p)*R-(bottom()-T)/2;
    }
    commit();grid.focus({preventScroll:true});
  };
  root.onkeydown=e=>{
    if(!root.isConnected||e.target.matches('button,select'))return;
    if(e.key==='Enter'||e.key===' '){e.preventDefault();if(!e.repeat)$(e.key==='Enter'?'exprSave':'exprListen').click()}
  };
  refreshHead();
}
function noteMenu(e,n){
  if(!selected.has(n))selected=new Set([n]);
  paint();status();
  menu({type:'contextmenu',clientX:e.clientX,clientY:e.clientY},[
    ['Note properties','mix',()=>noteProperties(n),'Double-click'],
    ...(selected.size>1?[['Edit selection','select',()=>noteProperties(),'Alt Enter']]:[]),
    [n.muted?'Unmute note':'Mute note','speaker',()=>toggleNoteMute([n]),'Alt click'],
    ['Select same pitch','piano',()=>{selected=new Set(tr().notes.filter(o=>o.p===n.p));paint();status()}],
    ['Duplicate','duplicate',duplicate,'Ctrl D'],['Delete','trash',removeNotes,'Del']
  ])
}
const notePropsButton=document.createElement('button');
notePropsButton.id='noteProps';
notePropsButton.title='Note properties · Double-click a note or Alt + Enter';
notePropsButton.innerHTML=icon('pen',14)+'<span>Properties</span>';
notePropsButton.onclick=()=>noteProperties();$('noteTools').after(notePropsButton);
document.addEventListener('keydown',e=>{
  if(view!=='roll'||!$('overlay').hidden||drag||e.target.matches('select,input:not([type=range])'))return;
  let edit=e.altKey&&e.key==='Enter',mute=e.ctrlKey&&e.key.toLowerCase()==='m';
  if(!edit&&!mute)return;
  e.stopImmediatePropagation();e.preventDefault();
  if(!e.repeat)edit?noteProperties():toggleNoteMute([...selected])
},true);

let exprLane='v';
function visibleExprLane(){
  return tr().sound.kind==='plugin'&&expressionControls[exprLane].local?'v':exprLane;
}
function lanePicker(e){
  const key=visibleExprLane(),actual=expressionControls[key];
  const options=Object.entries(expressionControls)
    .filter(([k,c])=>!(tr().sound.kind==='plugin'&&c.local))
    .map(([k,c])=>[c.name,'mix',()=>{exprLane=k;paint()},k===key?'Active':'']);
  options.push(null,['Reset '+actual.name.toLowerCase(),'undo',()=>{
    checkpoint();for(let n of selection())setNoteKey(n,key,actual.normal);commit()
  },selected.size?'Selection':'Track']);
  menu({type:'contextmenu',clientX:e.clientX,clientY:e.clientY},options);
}
function drawExprLane(){
  let k=visibleExprLane(),a=expressionControls[k],centered=a.min<0;
  rect(0,bottom()+1,K,V-1,'#1c1f25');
  round(3,bottom()+5,K-6,21,'#ffffff0d',5);
  text(a.label+' ▾',K/2,bottom()+15,prefs.accent,'600 11px "Segoe UI"','center');
  text(a.max,K-10,bottom()+35,'#8993a2','10px Consolas','right');
  text(a.min,K-10,H-20,'#8993a2','10px Consolas','right');
  const base=H-16,span=V-23;
  let origin=centered?Math.round(base-span/2):base;
  if(centered)rect(K,origin,W-K,1,'#424750');
  clip(K,bottom(),W-K-9,V);
  function drawHandle(n){
    let x=Math.round(xOf(n.b))+4;if(x<K||x>W)return;
    let v=n[k]??a.normal,y=Math.round(base-span*(v-a.min)/(a.max-a.min));
    let c=selected.has(n)?'#f2fff8':n.tint||tr().c;
    g.globalAlpha=n.muted?.25:selected.size&&!selected.has(n)?.45:1;
    rect(x-2,Math.min(y,origin),4,Math.max(1,Math.abs(y-origin)),c+'88');
    round(x-3,y-3,6,6,c,3);g.globalAlpha=1;
  }
  for(let n of tr().notes)if(!selected.has(n))drawHandle(n);
  for(let n of selected)drawHandle(n);
  g.restore();
  if(drag?.type==='velocity'&&drag.value!==undefined){
    let v=drag.value;
    text(v,K/2,bottom()+V*.62,prefs.accent,'bold 11px Consolas','center');
  }
}
function editExprLane(x,y){
  let k=visibleExprLane(),a=expressionControls[k];
  let value=drag.reset?a.normal:clamp(Math.round(a.min+(a.max-a.min)*(H-16-y)/(V-23)),a.min,a.max);
  let min=Math.min(x,drag.lastX)-6,max=Math.max(x,drag.lastX)+6;
  for(let n of tr().notes){
    let px=xOf(n.b)+4;
    if(px>=min&&px<=max&&(!selected.size||selected.has(n)))setNoteKey(n,k,value);
  }
  drag.value=value;drag.lastX=x;
}
