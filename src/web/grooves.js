'use strict';
// A 16-step starting point per style. Notes are editable after insertion.
const grooveStyles=[
 ['Breakcore',192,2,7,'0 3 6 9 10 14','4 7 11 12 15','0 2 3 5 6 8 9 10 12 13 14 15','1 5 13'],
 ['Liquid DnB',174,6,2,'0 10','4 12','0 2 4 6 7 8 10 12 14','3 9 15'],
 ['Future funk',118,3,14,'0 4 8 12','4 12','0 2 3 6 8 10 11 14','5 7 15'],
 ['Trap',146,1,6,'0 3 7 10 14','8','0 2 4 6 8 10 11 12 14 15','4 13'],
 ['UK garage',132,0,27,'0 6 10','4 12','1 2 5 7 9 10 13 15','3 11 14'],
 ['Boom bap',90,4,24,'0 2 7 10','4 12','0 2 4 6 8 10 12 14','3 11'],
 ['House',124,0,9,'0 4 8 12','4 12','2 6 10 14','3 7 11 15'],
 ['Techno',138,1,0,'0 4 8 12','4 10 12','0 2 4 6 8 10 12 14','3 9 15'],
 ['Afro house',120,8,12,'0 4 8 12','3 6 11','2 5 7 10 13 15','1 4 9 12 14'],
 ['Lo-fi',82,7,31,'0 6 9 11','4 12','0 2 4 6 8 10 12 14','5 15'],
 ['Dembow',96,8,5,'0 4 8 12','3 6 11 14','0 2 5 8 10 13','1 7 9 15'],
 ['Synthwave',106,9,0,'0 4 8 12','4 12','0 2 4 6 8 10 12 14','6 14'],
 ['Jersey club',138,1,3,'0 4 8 11 14','4 12','2 6 10 14','5 7 13 15'],
 ['Footwork',160,9,14,'0 2 3 8 11 14','4 7 10 13','1 5 9 11 12 15','0 6 12'],
 ['Indie rock',128,5,4,'0 3 8 9','4 12','0 2 4 6 8 10 12 14','0 14'],
 ['Jazz hop',92,6,32,'0 7 10','4 12','0 3 4 6 8 11 12 14','2 5 10 15']
];
function grooveLab(){
 if(playing)halt();previewVoice?.stop();
 let style=0,kit=2,variant=0,rows=[],tick=0,player=null,gen=0;
 const tracks=['Kick','Snare','Hat','Perc'],notes=[36,38,42,37];
 const listChoices=a=>a.map((item,i)=>'<option value="'+i+'">'+esc(item[0])+'</option>').join('');
 dialog('Groove Lab','<div id="grooves"><div id="genres">'+grooveStyles.map(([title,bpm],i)=>'<button data-groove="'+i+'">'+esc(title)+'<small>'+bpm+'</small></button>').join('')+'</div><div class="grooveBody"><div class="row"><b id="grooveName"></b><div class="space"></div><select id="grooveKit" title="Kit">'+listChoices(drumKits)+'</select></div><div id="grooveGrid"></div><div class="row"><button id="patternReset">Reset</button><button class="line" id="patternFill">Fill</button><button class="line" id="patternMix">Variation</button><div class="space"></div><button id="patternPlay" class="primary">'+icon('play',14)+'Preview</button></div><div class="gSliders"></div><div class="row"><label><input id="patternTempo" type="checkbox"> Use style BPM</label><div class="space"></div><label>Length <select id="patternLength"><option value="1">1 bar</option><option value="2">2 bars</option><option value="4" selected>4 bars</option><option value="8">8 bars</option></select></label></div><p>Click a pad to change the rhythm. Scroll on a hit for velocity. Insert adds a new drum track at the playhead. Your other tracks stay in place.</p></div></div><div class="libfoot"><span id="patternStatus"></span><div class="space"></div><button class="primary" id="patternAdd">Insert pattern</button></div>',false);
 let grid=$('grooveGrid'),status=$('patternStatus'),playBtn=$('patternPlay');
 let controls=[['Swing',0,48,0],['Humanize',0,36,6],['Intensity',20,120,100]];
 document.querySelector('.gSliders').innerHTML=controls.map(([label,min,max,val],i)=>'<label>'+label+'<input type="range" min="'+min+'" max="'+max+'" value="'+val+'" id="grooveCtl'+i+'"><output></output></label>').join('');
 function update(){
  controls.forEach((c,i)=>{let el=$('grooveCtl'+i);rangeStyle(el);el.nextSibling.textContent=el.value+'%';el.oninput=update});
  status.textContent=rows.flat().filter(Boolean).length+' hits · '+($('patternTempo').checked?grooveStyles[style][1]:song.bpm)+' BPM'
 }
 function redraw(){
  grid.innerHTML=rows.map((row,i)=>'<div style="--pad:'+colors[i]+'"><span>'+tracks[i]+'</span>'+row.map((v,j)=>'<button data-gpad="'+i+'-'+j+'" class="'+(v?'filled':'')+'" title="'+tracks[i]+' '+(j+1)+' · '+v+'" style="--vel:'+Math.round(20+v*.63)+'%"></button>').join('')+'</div>').join('');
  for(let btn of grid.querySelectorAll('button')){
   const [r,j]=btn.dataset.gpad.split('-').map(Number);
   btn.onclick=()=>{rows[r][j]=rows[r][j]?0:102;redraw()};
   btn.onwheel=e=>{e.preventDefault();rows[r][j]=clamp(rows[r][j]-5*Math.sign(e.deltaY),0,127);redraw()}
  }
  update()
 }
 function stop(){
  gen++;clearTimeout(tick);if(player){player.gain.setTargetAtTime(0,audio().currentTime,.01);let old=player;setTimeout(()=>old.disconnect(),80);player=null}
  for(let el of grid.querySelectorAll('.playing'))el.classList.remove('playing');
  playBtn.innerHTML=icon('play',14)+'Preview';playBtn.classList.remove('live')
 }
 function choose(i){
  stop();style=i;variant=0;
  let [title,bpm,k,swing,...lanes]=grooveStyles[i];kit=k;
  $('grooveKit').value=kit;$('grooveName').textContent=title+'  /  '+bpm;
  $('grooveCtl0').value=swing;
  rows=lanes.map((l,r)=>Array.from({length:16},(_,j)=>l.split(' ').includes(String(j))?[114,106,82,72][r]-(j%2?7:0):0));
  $$('[data-groove]').forEach((el,j)=>el.classList.toggle('on',i===j));redraw()
 }
 function hits(j,bar=0){
  let dt=barSize()/16,delay=j%2?+$('grooveCtl0').value/100*dt:0,h=+$('grooveCtl1').value;
  return rows.flatMap((row,r)=>{
   if(!row[j])return [];
   let v=clamp(Math.round(row[j]*+$('grooveCtl2').value/100+h*(Math.random()-.5)),1,127);
   return [{p:notes[r],b:bar*barSize()+dt*j+delay+Math.random()*h*.0025*dt,d:dt*.47,v}];
  })
 }
 async function listen(){
  if(player||playBtn.classList.contains('live'))return stop();
  const ticket=++gen;playBtn.classList.add('live');playBtn.innerHTML=icon('stop',14)+'Stop';
  let s=await loadKit(kitPatch(kit));if(!grid.isConnected||gen!==ticket)return;
  let a=audio(),pos=0,at=a.currentTime+.04;player=gain(a,.5,a.destination);
  function loop(){
   if(gen!==ticket||!grid.isConnected)return stop();
   let bpm=$('patternTempo').checked?grooveStyles[style][1]:song.bpm,sec=60/bpm;
   if(at<a.currentTime-.05)at=a.currentTime+.015;
   while(at<a.currentTime+.105){
    let j=pos%16;
    for(let n of hits(j))noteVoice(a,player,s,n.p,n.v,at+(n.b-j*barSize()/16)*sec,n.d*sec);
    setTimeout(()=>{if(ticket===gen)for(let b of grid.querySelectorAll('button'))b.classList.toggle('playing',+b.dataset.gpad.split('-')[1]===j)},Math.max(0,at-a.currentTime)*1000);
    at+=barSize()/16*sec;pos++
   }
   tick=setTimeout(loop,20)
  }
  loop()
 }
 $$('[data-groove]').forEach((el,i)=>el.onclick=()=>choose(i));
 $('grooveKit').onchange=e=>{stop();kit=+e.target.value};
 $('patternTempo').onchange=update;
 $('patternReset').onclick=()=>choose(style);
 $('patternFill').onclick=()=>{rows[1].splice(12,4,88,70,95,119);rows[2][15]=0;redraw()};
 $('patternMix').onclick=()=>{variant++;for(let r of [0,2,3]){let j=1+(variant*(r+3)+style+r)%15;rows[r][j]=rows[r][j]?0:r===0?98:73}redraw()};
 playBtn.onclick=()=>listen().catch(e=>{stop();fail(e)});
 $('patternAdd').onclick=async e=>{
  if(!rows.flat().some(Boolean))return toast('Add some hits first');
  stop();let button=e.currentTarget;button.disabled=true;
  try{
   let s=await loadKit(kitPatch(kit));if(!grid.isConnected)return;
   let t=makeTrack(grooveStyles[style][0]+' drums',5,song.tracks.length);t.sound=s;t.space=.035;
   let at=snapTo(playhead);
   for(let bar=0;bar<+$('patternLength').value;bar++){
    let clip=crypto.randomUUID();
    for(let j=0;j<16;j++)for(let n of hits(j,bar))t.notes.push({...n,b:n.b+at,clip})
   }
   checkpoint();if($('patternTempo').checked){song.bpm=grooveStyles[style][1];if(song.tempos?.[0]?.b===0)song.tempos[0].v=song.bpm}
   rememberTrack();song.tracks.push(t);idx=song.tracks.length-1;selected.clear();closeDialog();commit();refresh();setView('steps');toast('Pattern added · Edit the steps or open the piano roll')
  }catch(err){button.disabled=false;fail(err)}
 };
 choose(0)
}
