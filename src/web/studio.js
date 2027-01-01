'use strict';
const localFonts={undertale:"UNDERTALE Soundfont 2",sgm:'SGM V2.01 · Part 2',grand:'YDP Grand',bright:'Bright Upright'};
let defaultBank=null,keyOct=0,damper=false;
const pressedKeys=new Map(),pedalNotes=new Set();
function morePacks(){
 const loops=[
 ['neon','Sunset Drive','Future funk',120,'Clean guitar · Syncopated chops'],
 ['crystal','Glass Avenue','Future funk',120,'Electric piano · Dreamy chords'],
 ['arcade','Disco Voltage','Disco',120,'Electro · Dance groove'],
 ['punch','Riot Toms','Breakcore',192,'Glitch roll · Toms & kicks'],
 ['chip','8-bit Run','Arcade',160,'Chiptune · Arpeggio'],
 ['sky','Sky Fortress','Arcade',160,'Orchestra · Electronic drums'],
 ['turbo','Hyperlane','Arcade',160,'Synth racer · Arcade groove'],
 ['castle','Clockwork Keep','Arcade',120,'Adventure · Orchestral loop']
 ];
 const hits=[['cat','Mochi','Natural cat meow'],['air','Air Lift','Filtered sweep'],['click','Latch','Mechanical click'],['jump','Hop','Springy jump'],['coin','Gem','Pickup chime'],['beam','Photon','Laser blast'],['hurt','Ouch','Damage hit'],['explode','Detonate','Explosion'],['portal','Warp','Teleport'],['sword','Steel','Sword slash'],['power','Boost','Power-up'],['bubble','Bloop','Water pop']];
 return [...loops.map(([key,title,genre,bpm,info])=>({key,title,genre,bpm,info,game:genre==='Arcade'})),...hits.map(([key,title,info],i)=>({key,title,genre:i<3?'Sound FX':'Arcade',one:true,game:i>=3,info}))].map((p,i)=>({...p,color:colors[(i+2)%8]}));
}
bank.push(
 {...voice('Kitten','sawtooth','triangle',.38,4,.02,.36,.57,.17,5300),cat:true,glide:.56,purr:.37,gm:85},
 {...voice('Alley Cat','square','sine',.51,7,.03,.48,.42,.2,3800,-1),cat:true,glide:.93,purr:.82,gm:85},
 {...voice('Dusty Tines','sine','triangle',.21,-6,.004,.67,.19,.28,2900,2),gm:4},
 {...voice('Night Piano','triangle','sine',.64,4,.009,1.3,.09,.43,1900),gm:0},
 {...voice('Starlight FM Keys','sine','sine',.32,11,.002,.94,.18,.6,7900,2),gm:5},
 {...voice('Checkpoint Lead','square','triangle',.27,5,.004,.19,.56,.11,6500,1),gm:80},
 {...voice('Pixel Bass','triangle','square',.18,2,.002,.16,.35,.08,2600,-1),gm:38},
 {...voice('Laser Harp','sawtooth','sine',.59,14,.002,.27,.04,.32,5300,1),gm:46},
 {...voice('Soda Pop','sine','square',.19,-3,.003,.13,.01,.1,3300,1),gm:10},
 {...voice('Dream Gate','triangle','sawtooth',.16,-11,.29,.7,.61,1.5,1450,1),gm:89},
 {...voice('Prism Lead','sawtooth','square',.19,7,.012,.22,.71,.13,4000,1),gm:81},
 {...voice('Crush Bass','sawtooth','square',.28,-7,.006,.29,.42,.19,1400,-1),gm:39},
 {...voice('Frost Bell','sine','triangle',.11,18,.003,1.21,.04,.52,7900,2),gm:9},
 {...voice('Tidal Organ','sine','square',.12,3,.01,.28,.8,.05,4800,1),gm:17}
);
function catTone(ctx,s,hz,t,out,sources){
 let vowel=ctx.createBiquadFilter();vowel.type='peaking';vowel.Q.value=3.1;vowel.gain.value=10;
 vowel.frequency.setValueAtTime(1900,t);vowel.frequency.exponentialRampToValueAtTime(830,t+.32);
 vowel.connect(gain(ctx,.83,out));
 let lfo=ctx.createOscillator();lfo.frequency.value=6.9;lfo.start(t);sources.push(lfo);
 let vib=gain(ctx,clamp(s.purr,0,1)*74);lfo.connect(vib);
 for(let [type,f,amount,cents] of [[s.wave,hz,1-s.mix,-s.tune/2],[s.wave2,hz*2**s.oct,s.mix,s.tune/2]]){
  let o=ctx.createOscillator();o.type=type;o.frequency.value=f;
  let glide=clamp(s.glide,0,1);
  o.detune.setValueAtTime(cents-580*glide,t);
  o.detune.linearRampToValueAtTime(cents+245*glide,t+.094);
  o.detune.linearRampToValueAtTime(cents,t+.21);
  o.detune.linearRampToValueAtTime(cents-520*glide,t+.55);
  vib.connect(o.detune);o.connect(gain(ctx,amount,vowel));o.start(t);sources.push(o);
 }
}
function packedAsset(id){let a=assets.get(id);return a.factoryKey?{factory:a.factoryKey}:a.data}
async function restoreAsset(data,s){
 if(typeof data==='string')return s.kind==='font'?addFont(data,s.bankName):sample(data);
 let key=data?.factory;
 if(s.kind==='font'?(key==='piano'||Object.hasOwn(localFonts,key)):packs.some(x=>x.key===key))return factory(key);
 throw Error('This project needs an unavailable sound.');
}
function useDefault(t,program=48){
 if(!defaultBank||t.ch===9)return;
 let id=defaultBank,preset=assets.get(id).presets.find(x=>x.program===program&&x.bank===0);
 if(!preset){id=[...fontIds.keys()].find(k=>assets.get(k).factoryKey==='sgm');preset=assets.get(id)?.presets.find(x=>x.program===program&&x.bank===0)}
 if(preset){t.sound=fontPatch(id,preset.index);t.program=program}
}
function demoSong(){let p=example();useDefault(p.tracks[2],38);return p}
function newSession(){let t=makeTrack('Track 1',0,0);if(assets.get(defaultBank)?.factoryKey==='piano'){t.sound=fontPatch(defaultBank,0);t.program=0}else useDefault(t);reset({name:'Untitled',bpm:120,master:.8,meter:[4,4],meters:[],tempos:[],tracks:[t],length:16})}
async function assignGM(p){
 for(let t of p.tracks){
  if(t.ch===9){if(liteEdition){t.sound=copy(bank[5]);continue}try{t.sound=await loadKit(kitPatch(5))}catch{}continue;}
  useDefault(t,t.program);
  if(!liteEdition&&t.program<4&&t.sound.kind!=='font')try{t.sound=fontPatch(await factory(t.program===0&&availableBanks.includes('grand')?'grand':t.program===1?'bright':'piano'),0)}catch{}
 }
}
function keyOn(p,velocity){
 keyOff(p);pedalNotes.delete(p);
 activeVoices.set(p,{v:audition(tr().sound,p,velocity,30),start:snapTo(playhead),time:audio().currentTime,rec:recording,track:tr(),velocity,drum:!!tr().sound.drums});paint();
}
function midiInput(status,n,v){
 let type=status&240;
 if(type===144&&v>0){
  if(!$('overlay').hidden)return;
  if(prefs.midiChannel&&prefs.midiChannel!==(status&15)+1)return;
  if(prefs.velocityCurve==='soft')v=Math.round(Math.sqrt(v/127)*127);
  if(prefs.velocityCurve==='firm')v=Math.max(1,Math.round(v*v/127));
  if(prefs.velocityCurve==='fixed')v=prefs.velocity;
  keyOn(n,v)
 }
 else if(type===128||type===144){if(damper)pedalNotes.add(n);else keyOff(n)}
 else if(type===176&&n===64){damper=v>=64;if(!damper){pedalNotes.forEach(keyOff);pedalNotes.clear()}}
 else if(type===176&&(n===120||n===123))allKeysOff();
}
function allKeysOff(){damper=false;pressedKeys.clear();pedalNotes.clear();[...activeVoices.keys()].forEach(keyOff)}
let clickBuffer;
function feedback(rate=1,force=false){
 if(!prefs.clicks||recording||prefs.volume===0||playing&&!prefs.playClicks&&!force)return;
 const c=audio(),at=c.currentTime,kind=prefs.uiTone;
 if(kind==='latch'&&clickBuffer){
  const b=c.createBufferSource(),l=gain(c,prefs.volume*.23,c.destination);b.playbackRate.value=rate;b.buffer=clickBuffer;b.connect(l);
  l.gain.setTargetAtTime(0,at+.054,.013);b.start();b.stop(at+.15);b.onended=()=>l.disconnect();
  return;
 }
 // Fast, non-musical mechanical transients. No samples or graph connections to offline renders.
 const [hz,length,amount,noiseLevel]=({glass:[2060,.054,.115,.008],soft:[630,.057,.12,.02],wood:[1000,.033,.15,.043]})[kind]||[1470,.022,.1,.07];
 let thud=c.createOscillator(),click=c.createBufferSource(),filter=c.createBiquadFilter();
 filter.type='bandpass';filter.frequency.value=hz*1.7*rate;filter.Q.value=1.6;
 const env=gain(c,0,c.destination);
 thud.frequency.setValueAtTime(hz*rate,at);thud.frequency.exponentialRampToValueAtTime(hz*rate*.38,at+length);
 thud.connect(gain(c,amount,env));
 click.buffer=noise(c);click.connect(filter);filter.connect(gain(c,noiseLevel,env));
 env.gain.setValueAtTime(0,at);env.gain.linearRampToValueAtTime(prefs.volume,at+.001);
 env.gain.exponentialRampToValueAtTime(.0001,at+length);
 click.start(at);thud.start(at);click.stop(at+length*.4);thud.stop(at+length+.002);thud.onended=()=>env.disconnect()
}
const skins={
 graphite:['Graphite','#ffae52','#141b22','#202831','#2b3540','#3d4956','#f3f6f9','#bac5d0','#8c9daa','#26313c','#1d2630','#405161'],
 forest:['Forest','#bbdf6d','#0d1d1b','#142a27','#1f3834','#31504a','#eef7eb','#b1c9be','#90b3a5','#233c39','#122c29','#355b51'],
 ocean:['Tide','#53deed','#081822','#0d232e','#143441','#275063','#e7fbff','#a3c4cf','#82a7b3','#122f3d','#0d2430','#235263'],
 rose:['Rose','#ff97b4','#1f131d','#301e2b','#3e283a','#593349','#fff4fa','#dbbccc','#bc97a9','#392438','#271727','#503448'],
 cocoa:['Brim','#ffbc82','#191311','#251f1d','#342b28','#493a33','#fff2e4','#c9b8a9','#a58e7c','#2b211c','#211a18','#42342e'],
 studio:['Studio','#69edbc','#101215','#191b20','#22252b','#30333b','#eef0f4','#a1a7b3','#86909d','#1e2127','#16191e','#363b44'],
 violet:['Midnight','#b3acff','#10111e','#1b1c2f','#262844','#393958','#f5efff','#bdbbdc','#9695b8','#22243a','#191a2d','#373b60'],
 audacity:['Audacity','#235fc4','#b1b5c5','#e7e8ee','#f7f7fa','#b6bac9','#182136','#414961','#555e75','#edeef8','#d9dcec','#ffffff']
};
const defaults={openEditor:true,followRoll:false,autoRemember:true,theme:'graphite',accent:skins.graphite[1],volume:.33,clicks:true,compact:false,hints:true,motion:true,glow:true,contrast:false,uiTone:'soft',playClicks:false,scope:'wave',velocityCurve:'normal',velocity:98,midiChannel:0,width:'normal',sidebar:'full',showBar:true};

let prefs={...defaults},toneMap={};
try{Object.assign(prefs,JSON.parse(localStorage.getItem('forma.settings.3')||'{}'))}catch{}
if(!Object.hasOwn(skins,prefs.theme)||!/^#[0-9a-f]{6}$/i.test(prefs.accent))prefs={...defaults};
if(!Number.isFinite(prefs.volume))prefs.volume=defaults.volume;
prefs.volume=clamp(prefs.volume,0,1);
if(!Number.isInteger(prefs.velocity)||prefs.velocity<1||prefs.velocity>127)prefs.velocity=defaults.velocity;
const ink=c=>prefs.theme==='audacity'&&['#ffbf8b','#69edbc','#68edbd','#b3acff'].includes(c)?'#8bb0ff':toneMap[c]||c;
function applyLook(update=true){
 let root=document.documentElement,s=skins[prefs.theme],light=prefs.theme==='audacity',a=prefs.accent;
 root.dataset.theme=prefs.theme;
 root.dataset.width=prefs.width;
 root.dataset.browser=prefs.sidebar;
 root.dataset.scope=prefs.scope;
 root.classList.toggle('ofGlow',prefs.glow);
 root.classList.toggle('ofContrast',prefs.contrast);
 root.classList.toggle('ofNoBar',!prefs.showBar);
 root.classList.toggle('compact',prefs.compact);root.classList.toggle('quiet',!prefs.motion);root.classList.toggle('noHints',!prefs.hints);
 ['bg','panel','surface','stroke','text','dim','faint','ivory','ebony','key'].forEach((v,i)=>root.style.setProperty('--'+v,s[i+2]));
 if(prefs.contrast){
  root.style.setProperty('--dim',light?'#172034':'#edf4ff');
  root.style.setProperty('--faint',light?'#374155':'#c3d0e3');
  root.style.setProperty('--stroke',light?'#939cac':'#596a7d');
 }
 let dark=(parseInt(a.slice(1,3),16)*.299+parseInt(a.slice(3,5),16)*.587+parseInt(a.slice(5,7),16)*.114)<150;
 root.style.setProperty('--green',a);root.style.setProperty('--onaccent',dark?'#ffffff':'#211612');
 root.style.setProperty('--hover',light?'#173aac0f':'#ffffff0d');
 Object.assign(toneMap,{
 '#1c1f24':s[2],'#16191e':s[10],'#1e2127':s[9],'#121418':light?'#3e4452':s[2],'#363b44':s[11],'#292d34':light?'#52576a':s[4],
 '#171a1f':s[10],'#1c1f25':s[3],'#111419':s[2],'#20242a':s[4],'#23272e':s[9],'#1a1d22':s[10],'#30343b':s[11],'#22262c':s[3],
 '#393e47':s[5],'#3b414b':s[5],'#424750':light?'#969ab2':s[5],'#10121688':light?'#b4b8ce88':s[2]+'88','#0e1013':s[5],
 '#ffffff08':light?'#0c247710':'#ffffff08','#ffffff0d':light?'#2a368523':'#ffffff0d',
 '#69edbcaa':a+'bf','#69edbc08':a+'0c','#76edc023':a+'28','#a9b7cb24':light?'#30498f24':'#a9b7cb24',
 '#f0fff9':light?'#84b4ff':'#fff9ef','#f2fff8':light?'#2b73c4':'#fff9ef',
 '#f2fcff':light?'#1847a9':'#f2fcff','#f5fff3d4':light?'#1847a9':'#f5fff3d4','#f4f6fb':s[6],'#e1e6ec':s[6],'#bdc4ce':s[6],'#bfc5cf':s[6],'#8c94a3':s[7],'#8993a2':s[7],'#777e8b':s[8],'#939ba7':s[7],'#737d89':s[8]
 });
 colors[0]=light?'#8fb4ff':a;
 try{localStorage.setItem('forma.settings.3',JSON.stringify(prefs))}catch{}
 if(update){paint();drawPatch();drawEnv()}
}
function studioWire(){
 applyLook(false);
 if($('gameSounds'))$('gameSounds').onclick=gameBrowser;$('startHere').onclick=welcome;$('guide').onclick=()=>guide(0);$('styles').onclick=styleDialog;$('keyshelf').onclick=keyShelf;
 if(!liteEdition)factory('click').then(id=>clickBuffer=assets.get(id).buffer).catch(()=>{});
 document.addEventListener('pointerdown',e=>{
  let b=e.target.closest('button');
  if(b&&!b.disabled&&!b.matches('.pad,.tile,.playPack,[data-hitstep],[data-pref],[data-tone],[data-kitpad],[data-ipvoice],[data-soundkey],[data-key],[data-keynum],[data-hit],[data-audition],.auditionKeys *,#record,#play,#testClick,.shelfSound,#preview button'))feedback(b.matches('.primary')?1.26:b.id==='close'?.82:1.04);
 },true);
 window.addEventListener('blur',allKeysOff);
}
