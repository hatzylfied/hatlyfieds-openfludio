'use strict';
// A single project note list backs the rack, step editor, arrangement and piano roll.
function channelRack(){
 const beats=barSize();
 let bar=Math.floor(playhead/beats),steps=16;
 dialog('Channel rack','<section id="rack"><div class="row"><button id="rackPrev">‹</button><b id="rackBar"></b><button id="rackNext">›</button><select id="rackSteps">'+[8,12,16,24,32].map(n=>'<option '+(n===16?'selected':'')+' value="'+n+'">'+n+' steps</option>').join('')+'</select><button class="line" id="rackLoop">Loop bar</button><button class="line" id="rackCopy">Repeat bar</button><div class="space"></div><button id="rackPlay" class="primary">Play / Pause</button></div><div id="rackScroll"></div><p>Click to toggle a hit. Scroll over a hit to change velocity. Click a name to open its piano roll. Repeat copies all tracks into the next empty bar.</p></section><div class="libfoot"><button id="rackKit" class="line">+ Drum track</button><button id="rackVoice" class="line">+ Instrument</button><div class="space"></div><button id="rackDone" class="primary">Done</button></div>',false);
 let grid=$('rackScroll'),pitches=new Map();
 function draw(){
  let start=bar*beats,dt=beats/steps;
  $('rackBar').textContent='Bar '+(bar+1);$('rackPrev').disabled=!bar;
  let lanes=[];
  song.tracks.forEach((t,i)=>{
   let pitchesForTrack=t.sound.drums||t.sound.kind==='kit'||t.ch===9?
    [...new Set([36,38,42,46,...t.notes.filter(n=>n.b>=start&&n.b<start+beats).map(n=>n.p)])]:
    [pitches.get(i)??t.notes[0]?.p??60];
   for(let p of pitchesForTrack)lanes.push({t,i,p});
  });
  grid.style.setProperty('--steps',steps);
  grid.innerHTML=lanes.map(({t,i,p})=>'<div class="rackRow" style="--tc:'+t.c+'"><button class="rackName" title="'+esc(t.name)+'">'+esc(t.name)+'</button><select title="Pitch">'+Array.from({length:128},(_,j)=>'<option value="'+j+'" '+(p===j?'selected':'')+'>'+pitch(j)+'</option>').join('')+'</select>'+Array.from({length:steps},(_,j)=>'<button data-hitstep="'+j+'" title="Step '+(j+1)+'"></button>').join('')+'</div>').join('');
  [...grid.children].forEach((el,k)=>{
   const {i,p,t}=lanes[k];
   el.firstChild.onclick=()=>{closeDialog();goTab(i);setView('roll')};
   let pitchSelect=el.children[1];
   if(t.sound.drums||t.ch===9||t.sound.kind==='kit'){
    let label=drumPads.find(x=>x[0]===p)?.[1]||pitch(p);
    pitchSelect.innerHTML='<option>'+esc(label)+'</option>';pitchSelect.disabled=true;
   }else pitchSelect.onchange=()=>{pitches.set(i,+pitchSelect.value);draw()};
   [...el.querySelectorAll('[data-hitstep]')].forEach((cell,j)=>{
    let b=start+j*dt,n=t.notes.find(n=>n.p===p&&n.b>=b-1e-6&&n.b<b+dt-1e-6);
    function light(){
     cell.classList.toggle('filled',!!n);
     cell.style.setProperty('--vel',(n?n.v/127*85+15:0)+'%');
     cell.title=pitch(p)+' · Step '+(j+1)+(n?' · Velocity '+n.v:'');
    }
    light();
    cell.onclick=()=>{
     checkpoint();
     if(n){selected.delete(n);t.notes.splice(t.notes.indexOf(n),1);n=t.notes.find(a=>a.p===p&&a.b>=b-1e-6&&a.b<b+dt-1e-6)}
     else{n={b,p,d:dt*.85,v:104};t.notes.push(n);if(t.sound.kind!=='plugin')audition(t.sound,p,n.v,.2)}
     light();commit()
    };
    cell.onwheel=e=>{if(!n)return;e.preventDefault();checkpoint();n.v=clamp(n.v-4*Math.sign(e.deltaY),1,127);light();commit()}
   })
  })
 }
 $('rackPrev').onclick=()=>{bar=Math.max(0,bar-1);draw()};$('rackNext').onclick=()=>{bar++;draw()};
 $('rackSteps').onchange=e=>{steps=+e.target.value;draw()};
 $('rackCopy').onclick=()=>{
  let start=beats*bar,all=song.tracks.map(t=>t.notes.filter(n=>n.b>=start&&n.b<start+beats));
  if(!all.some(x=>x.length))return toast('Add some notes first');
  let occupied=new Set(song.tracks.flatMap(t=>t.notes.map(n=>Math.floor(n.b/beats))));
  let dest=bar+1;while(occupied.has(dest))dest++;
  checkpoint();all.forEach((notes,i)=>{let clip=crypto.randomUUID();for(let n of notes)song.tracks[i].notes.push({...n,b:n.b+(dest-bar)*beats,clip})});
  bar=dest;commit();draw()
 };
 $('rackLoop').onclick=()=>{loopL=bar*beats;loopR=loopL+beats;looping=true;seek(loopL);transport();toast('Looping bar '+(bar+1))};
 $('rackPlay').onclick=()=>$('play').click();$('rackKit').onclick=()=>instpacks('drums',true);$('rackVoice').onclick=addTrack;$('rackDone').onclick=closeDialog;
 draw();
 let prev=-1;
 function tick(){
  if(!grid.isConnected)return;
  let now=playing?Math.floor((playhead/beats-bar)*steps):-1;
  if(now!==prev){
   for(let el of grid.querySelectorAll('.playing'))el.classList.remove('playing');
   if(now>=0&&now<steps)for(let el of grid.querySelectorAll('[data-hitstep="'+now+'"]'))el.classList.add('playing');
   prev=now
  }
  requestAnimationFrame(tick)
 }
 tick()
}
