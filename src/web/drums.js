'use strict';
// MIDI channel 10 layout. Additional GM notes are kept when a user changes kits.
const drumPads=[
 [36,'Kick','Kick'],[38,'Snare','Snare'],[42,'Closed hat','Hi-hat'],[39,'Clap','Clap'],
 [46,'Open hat','Hi-hat'],[37,'Rim','Snare'],[49,'Crash','Cymbal'],[51,'Ride','Cymbal'],
 [41,'Low tom','Tom'],[45,'Mid tom','Tom'],[50,'High tom','Tom'],[56,'Cowbell','Percussion'],
 [54,'Tambourine','Percussion'],[70,'Shaker','Percussion'],[60,'Bongo','Percussion'],[64,'Conga','Percussion']
];
const drumKits=[
 ['Club House','Deep kick · crisp hats','oct-kick-deep-01 oct-snare-body-01 oct-hat-closed-03 oct-clap-classic-01 oct-hat-open-02 ph-rim-side-stick oct-crash-01 oct-ride-01 oct-tom-01 oct-tom-02 oct-tom-03 ph-cowbell-analog ph-tambourine oct-shaker-02 ph-bongo-high ph-conga'],
 ['Sub 808','Long bass · metallic hats','ph-808-long-f ph-snare-analog ph-hat-closed-analog ph-clap-analog ph-hat-open-analog ph-snap ph-crash-electronic ph-ride-bell ph-808-short-g ph-tom-electronic oct-tom-01 ph-cowbell-analog oct-blip-02 oct-shaker-01 oct-tick-01 ph-808-punchy-c'],
 ['Break Room','Hard kick · snare crack','ph-kick-electronic-hard ph-snare-crack ph-hat-closed-tight ph-clap-electronic ph-hat-open-electronic rock-rimshot rock-china rock-ride rock-floor-tom-22 rock-tom-15 rock-tom-14 ph-cowbell ph-tambourine-shake ph-shaker ph-bongo-low ph-conga-low'],
 ['Neon Disco','Tight kick · bright clap','oct-kick-tight-02 oct-snare-snap-01 oct-hat-closed-07 oct-clap-classic-03 oct-hat-open-04 funk-side-stick ph-crash ph-ride funk-low-tom funk-mid-tom funk-high-tom latin-cowbell latin-tambourine latin-shaker-up latin-hi-bongo latin-open-hi-conga'],
 ['Seventies','Vintage funk · dynamic','funk-kick funk-snare funk-closed-hat ph-clap-hand funk-open-hat funk-side-stick jazz-crash jazz-ride funk-low-tom funk-mid-tom funk-high-tom latin-cowbell ph-tambourine ph-shaker latin-low-bongo latin-low-conga'],
 ['Big Rusty','Live rock · dynamic','rock-kick rock-snare rock-closed-hat ph-clap-studio rock-open-hat rock-side-stick rock-crash rock-ride rock-floor-tom-22 rock-tom-18 rock-tom-14 ph-cowbell ph-tambourine ph-shaker rock-sizzle-crash rock-ride-bell'],
 ['Velvet Jazz','Acoustic · dynamic','jazz-kick jazz-snare jazz-closed-hat ph-clap-finger jazz-open-hat jazz-cross-stick jazz-crash jazz-ride jazz-floor-tom jazz-rack-tom jazz-rimshot jazz-ride-bell jazz-crash-sizzle jazz-pedal-hat latin-hi-bongo latin-open-hi-conga'],
 ['Brush Club','Soft sticks · dynamic','brush-cajon-kick brush-snare brush-closed-hat ph-snap brush-open-hat brush-snare-edge brush-crash brush-ride brush-tom-16 brush-tom-12 brush-tom-8 brush-cowbell brush-flutter brush-stir brush-hi-bongo brush-djembe'],
 ['Carnival','Latin drums · hand percussion','ph-kick-acoustic latin-high-timbale latin-cabasa ph-clap-hand latin-guiro-long latin-claves latin-bell-tree latin-open-triangle latin-low-timbale latin-low-bongo latin-hi-bongo latin-cowbell latin-tambourine latin-shaker-down latin-high-agogo latin-open-hi-conga'],
 ['Bit Rush','Electronic · blips & ticks','oct-kick-punch-04 ph-snare-electronic oct-hat-closed-09 oct-clap-classic-02 oct-hat-open-01 oct-tick-02 ph-crash-electronic oct-ride-01 ph-tom-floor ph-tom-low ph-tom-high oct-blip-01 oct-blip-02 oct-blip-03 ph-bongo-high ph-conga']
];
const drumAlias={35:36,40:38,43:41,44:42,47:45,48:50,52:49,53:51,55:49,57:49,59:51,61:60,62:64,63:64,65:50,66:41,67:56,68:56,69:70,71:70,72:70,73:70,74:70,75:37,76:37,77:37,78:64,79:64,80:51,81:51};
const drumMap=p=>drumAlias[p]??p;
const drumCache=new Map(),drumLoads=new Map(),openHats=new WeakMap();
function kitPatch(index){
 let [name,info,group]=drumKits[index],drums={};
 group.split(' ').forEach((key,i)=>{drums[drumPads[i][0]]={key,gain:1,tune:0,pan:0,decay:1}});
 return {...bank[5],name,drums,kitIndex:index,root:36};
}
function kitValid(s){
 if(s.kind!=='kit'||!Number.isInteger(s.kitIndex)||!drumKits[s.kitIndex])return false;
 return drumPads.every(([n])=>{
  let d=s.drums[n];
  return d&&typeof d.key==='string'&&Object.hasOwn(drumLibrary,d.key)&&['gain','tune','pan','decay'].every(k=>Number.isFinite(d[k]))&&d.gain>=0&&d.gain<=1.5&&Math.abs(d.pan)<=1&&Math.abs(d.tune)<=24&&d.decay>=.03&&d.decay<=1;
 });
}
function hitFile(key,v){
 let layers=drumLibrary[key].layers;
 return layers.single||(v<57?layers.soft:v<98?layers.medium||layers.soft:layers.hard)||layers.hard||layers.medium||layers.soft;
}
async function hitLoad(file){
 if(liteEdition)return synthHit(file);
 if(drumCache.has(file))return drumCache.get(file);
 if(!drumLoads.has(file))drumLoads.set(file,(async()=>{
  let r=await fetch('drums/'+file);
  if(!r.ok)throw Error('Missing drum. Keep Library/Drums next to OpenFludio.');
  let b=await audio().decodeAudioData(await r.arrayBuffer());
  let peak=0;for(let i=0;i<b.numberOfChannels;i++){
   let x=b.getChannelData(i);for(let n=0;n<x.length;n++)peak=Math.max(peak,Math.abs(x[n]));
  }
  let entry={buffer:b,level:Math.min(3,.88/Math.max(.001,peak))};drumCache.set(file,entry);return entry;
 })().finally(()=>drumLoads.delete(file)));
 return drumLoads.get(file);
}
async function loadKit(s){
 if(!kitValid(s))throw Error('Unknown drum kit or pad settings.');
 let names=new Set(drumPads.flatMap(([n])=>Object.values(drumLibrary[s.drums[n].key].layers)));
 await Promise.all([...names].map(hitLoad));return s;
}
function drumVoice(ctx,dest,d,p,v,t,offset=0,chokeBus=dest){
 let f=hitFile(d.key,v),item=drumCache.get(f);if(!item)return null;
 let rate=2**(d.tune/12),duration=item.buffer.duration/rate*d.decay;
 if(offset>=duration)return null;
 let o=ctx.createBufferSource(),stereo=ctx.createStereoPanner(),env=ctx.createGain(),amp=env.gain,finish=t+duration-offset;
 o.buffer=item.buffer;o.playbackRate.value=rate;stereo.pan.value=d.pan;
 o.connect(env);env.connect(stereo);stereo.connect(dest);
 let amount=d.gain*item.level*.80*(v/127)**1.32;
 amp.setValueAtTime(amount,t);
 let tail=Math.min((finish-t)*.65,.006+(1-d.decay)*.15);
 amp.setValueAtTime(amount,finish-tail);amp.linearRampToValueAtTime(0,finish);
 o.start(t,offset*rate);o.stop(finish+.001);
 let stop=(at=ctx.currentTime)=>{
  if(at>=finish)return;
  amp.cancelAndHoldAtTime(at);amp.setTargetAtTime(0,at,.004);try{o.stop(at+.021)}catch{}
 };
 if(p===42||p===46){openHats.get(chokeBus)?.(t);if(p===46)openHats.set(chokeBus,stop);else openHats.delete(chokeBus)}
 return {sources:[o],stop};
}
function drumRows(t){
 let rows=drumPads.map(([p,label,cat])=>{
  let d=t.sound.drums[p],item=drumLibrary[d.key];
  let baseline=drumKits[t.sound.kitIndex][2].split(' ')[drumPads.findIndex(([n])=>n===p)];
  return [p,d.key===baseline&&item.type===cat&&p<54?label:item.name];
 });
 let seen=new Set(rows.map(r=>r[0]));
 for(let note of t.notes)if(!seen.has(note.p)){
  seen.add(note.p);let item=t.sound.drums[drumMap(note.p)];
  rows.push([note.p,item?drumLibrary[item.key].name+' · '+note.p:pitch(note.p)]);
 }
 return rows;
}
function kitInspector(t){
 let rows=drumRows(t);
 return '<div class="drumQuick">'+drumPads.map(([n,label],i)=>'<button data-key="'+n+'" style="--pad:'+colors[Math.floor(i/4)]+'" title="'+esc(drumLibrary[t.sound.drums[n].key].name)+' · '+pitch(n)+'">'+esc(rows[i][1])+'</button>').join('')+'</div><button id="kitEdit" class="line full">'+icon('drum',15)+'Edit kit in INSTpacks</button>';
}
