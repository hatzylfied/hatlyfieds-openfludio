'use strict';
const colors=['#68edbd','#ad99ff','#ff997b','#f4c761','#71c6ff','#f08fc7','#c3dd74','#76e5ec'];
const voice=(name,wave,wave2,mix,tune,a,d,s,r,cut,oct=0,kind='synth')=>({name,wave,wave2,mix,tune,a,d,s,r,cut,oct,kind,root:60,start:0,finish:1,mode:'pitch',fine:0,res:0});
const bank=[
 voice('Velvet Keys','sine','triangle',.38,4,.008,.64,.27,.39,5600,1),
 voice('Glass Pluck','triangle','sine',.44,7,.003,.38,.07,.29,7200,2),
 voice('Horizon Pad','sawtooth','sawtooth',.52,10,.34,1.3,.77,1.7,1400),
 voice('Deep Sub','sine','triangle',.32,2,.006,.42,.71,.12,700),
 voice('Analog Bass','sawtooth','square',.2,6,.007,.28,.54,.11,870,-1),
 voice('Pocket Kit','sine','sine',0,0,.001,.1,1,.1,19000,0,'kit'),
 voice('Neon Lead','square','sawtooth',.5,-8,.018,.17,.57,.16,2800),
 voice('Silk Strings','sawtooth','triangle',.48,-12,.14,.95,.72,.68,2200),
 voice('Soft Bell','sine','sine',.25,4,.001,1.2,.06,.65,8000,2),
 voice('Round Piano','triangle','sine',.58,2,.006,.92,.16,.28,3100),
 voice('Reed Organ','square','sine',.76,3,.018,.18,.84,.18,3100,1),
 voice('Muted Nylon','triangle','square',.12,2,.004,.26,.12,.17,2200,1),
 voice('Air Flute','sine','sine',.12,-6,.075,.34,.69,.27,4800,1),
 voice('Solar Brass','sawtooth','square',.35,-4,.04,.16,.72,.22,2100),
 voice('Pixel Pulse','square','square',.15,0,.003,.1,.75,.05,9400,1),
 voice('Amber Mallet','sine','triangle',.28,-2,.002,.21,.03,.19,2200,1),
 voice('Wide Saw','sawtooth','sawtooth',.5,16,.01,.28,.52,.52,4500),
 voice('Crystal Air','sine','triangle',.32,-14,.18,.82,.59,1.26,7900,2)
];
function gmPreset(pg,ch){if(ch===9)return 5;return pg===4||pg===5?0:([9,8,10,11,4,7,7,13,10,12,6,2,17,11,15,14][pg>>3]??0)}
function makeTrack(name,idx,i){
  return {name,sound:copy(bank[idx]),c:colors[i%colors.length],program:[4,10,89,38,39,0,80,48,8,0,16,24,73,61,80,12,81,98][idx]||0,ch:idx===5?9:(i%15+(i%15>=9?1:0)),vol:.72,pan:0,mute:false,solo:false,delay:0,space:idx===5||idx===3?0:.14,notes:[],events:[]};
}
function example(){
  const tracks=['Lead Keys','Cloud Pad','Bassline','Drums','Arpeggio'].map((s,i)=>makeTrack(s,[0,2,4,5,1][i],i));
  const add=(i,b,p,d,v)=>tracks[i].notes.push({b,p,d,v});
  const chords=[[50,53,57,60],[46,53,57,62],[48,52,55,62],[45,52,55,60]];
  const lead=[
   [[0,69,.75],[.75,72,.25],[1,74,1.25],[2.5,72,.5],[3,69,.5],[3.5,65,.5]],
   [[0,67,.75],[1,69,.5],[1.5,72,1],[2.75,69,.25],[3,65,1]],
   [[0,64,.5],[.5,67,.5],[1,72,.75],[2,76,.75],[2.75,74,.25],[3,72,1]],
   [[0,69,1],[1.25,67,.5],[2,64,.75],[3,67,.5],[3.5,69,.25]]
  ];
  for(let m=0;m<8;m++){
    const c=chords[m%4],b=m*4;
    lead[m%4].forEach(([t,p,d],k)=>add(0,b+t,p+(m===7&&k===4?3:0),d,[98,72,110,86,96,81][k]));
    c.forEach((p,j)=>add(1,b,p,3.8,61+j*4));
    [0,1.5,2.25,3.5].forEach((t,i)=>add(2,b+t,c[0]-12+(i===2?12:0),[1.2,.48,.86,.4][i],96-i*4));
    [0,1.5,2.5].forEach(t=>add(3,b+t,36,.25,106));
    [1,3].forEach(t=>add(3,b+t,38,.22,85));
    for(let i=0;i<8;i++){add(3,b+i*.5,42,.13,i%2?54:36);add(4,b+i*.5,c[[1,2,3,2,0,2,1,3][i]]+12,.21,52+(i%3)*9)}
  }
  tracks[0].delay=.13;tracks[0].space=.22;tracks[1].vol=.39;tracks[2].vol=.55;tracks[4].vol=.32;tracks[4].pan=.28;tracks[4].delay=.26;
  return {name:'Afterglow',bpm:108,tempos:[],meter:[4,4],meters:[],length:32,master:.8,tracks};
}
const assets=new Map(),plugins=new Map(),renders=new Map();
let ac,live,activeVoices=new Map(),audioState=null,playing=false,recording=false,metro=false,looping=true,playhead=0,loopL=0,loopR=0,epoch=0;
function audio(){if(!ac)ac=new AudioContext({latencyHint:'interactive'});if(ac.state==='suspended')ac.resume();return ac}
function attach(a){let b=assets.get(a.id);if(!b)throw Error('Missing sample data');return b.buffer}
async function sample(data,id=crypto.randomUUID()){
  const b=bytes64(data);
  let buffer;try{buffer=await audio().decodeAudioData(b.buffer)}catch{throw Error('Audio could not be decoded. Try a PCM WAV, MP3, OGG or FLAC file.')}
  assets.set(id,{buffer,data});return id;
}
function samplePatch(name,id){return {...voice(name,'sine','sine',0,0,.003,.08,1,.09,19500,0,'sample'),id,mode:'shot'}}
const randBuffer=new WeakMap();
function noise(ctx){
  if(randBuffer.has(ctx))return randBuffer.get(ctx);
  let b=ctx.createBuffer(1,ctx.sampleRate*2,ctx.sampleRate),a=b.getChannelData(0),state=73813;
  for(let i=0;i<a.length;i++){state=(state*16807)%2147483647;a[i]=state/1073741824-1}
  randBuffer.set(ctx,b);return b;
}
function gain(ctx,value,dest){let g=ctx.createGain();g.gain.value=value;if(dest)g.connect(dest);return g}
function mixGraph(ctx,tracks,master,offline=false){
  let limiter=ctx.createDynamicsCompressor();limiter.threshold.value=-7;limiter.knee.value=9;limiter.ratio.value=8;limiter.attack.value=.003;limiter.release.value=.15;
  let volume=gain(ctx,master,limiter),out=gain(ctx,1,ctx.destination),meter=ctx.createAnalyser();
  limiter.connect(meter);meter.connect(out);meter.fftSize=512;
  let reverb=ctx.createConvolver(),irs=ctx.createBuffer(2,Math.round(ctx.sampleRate*1.65),ctx.sampleRate),raw=noise(ctx).getChannelData(0);
  for(let c=0;c<2;c++){let a=irs.getChannelData(c);for(let i=0;i<a.length;i++)a[i]=raw[i+c*521]*((1-i/a.length)**3)}
  reverb.buffer=irs;reverb.connect(volume);
  let delay=ctx.createDelay(3),fb=gain(ctx,.35,delay);delay.delayTime.value=Math.min(2.9,45/song.bpm);delay.connect(fb);delay.connect(volume);
  const buses=tracks.map((t,i)=>{
    let input=ctx.createBiquadFilter();input.type='lowpass';input.Q.value=t.sound.res||0;input.frequency.value=t.sound.cut;
    let auto=gain(ctx,1),p=ctx.createStereoPanner(),pan=ctx.createStereoPanner(),g=gain(ctx,1),level=ctx.createAnalyser();level.fftSize=256;
    let fx=insertFX(ctx,input,auto,t);
    auto.connect(p);p.connect(pan);pan.connect(g);g.connect(level);level.connect(volume);
    let rv=gain(ctx,t.space,reverb),dl=gain(ctx,t.delay,delay);level.connect(rv);level.connect(dl);
    return {input,g,pan,level,rv,dl,auto,p,t,fx};
  });
  const result={ctx,buses,volume,out,meter,offline,stop(){let t=ctx.currentTime;out.gain.setTargetAtTime(0,t,.006);setTimeout(()=>{out.disconnect();delay.disconnect();fb.disconnect();for(let x of buses)x.input.disconnect()},90)}};
  updateMix(result,tracks,master);return result;
}
function updateMix(g=live,tracks=song.tracks,master=song.master){
  if(!g)return;
  const set=(p,v)=>g.offline||!playing?p.value=v:p.setTargetAtTime(v,g.ctx.currentTime,.01);
  const any=tracks.some(t=>t.solo);
  set(g.volume.gain,master);g.buses.forEach((x,i)=>{
    let t=tracks[i];if(!t)return;set(x.g.gain,t.mute||(any&&!t.solo)?0:t.vol);set(x.rv.gain,t.space);set(x.dl.gain,t.delay);set(x.pan.pan,t.pan);set(x.input.frequency,t.sound.cut);set(x.input.Q,t.sound.res||0);updateFX(x.fx,t,set);
  });
}
function noteVoice(ctx,dest,s,p,v,t,d,offset=0,n=null){
  if(n?.muted)return null;
  const chokeBus=dest;
  if(n?.pan){
    let node=ctx.createStereoPanner();node.pan.value=clamp(n.pan/100,-1,1);
    node.connect(dest);dest=node;
  }
  if((n?.tone??100)<100||n?.resonance){
    let filter=ctx.createBiquadFilter();filter.type='lowpass';
    filter.frequency.value=80*250**(clamp(n.tone??100,0,100)/100);
    filter.Q.value=clamp(n.resonance??0,0,100)*.14;filter.connect(dest);dest=filter;
  }
  if(n?.cents)s={...s,fine:(s.fine||0)+n.cents};
  let voice;
  if(s.drums&&s.drums[drumMap(p)]){
    let pad=s.drums[drumMap(p)];
    if(n?.cents)pad={...pad,tune:pad.tune+n.cents/100};
    voice=drumVoice(ctx,dest,pad,drumMap(p),v,t,offset,chokeBus);
  }else voice=rawVoice(ctx,dest,s,p,v,t,d,offset);
  if(voice&&n?.slide){
    // Audio-rate modulation adds to the instrument's own detuning and MIDI bends.
    let ramp=ctx.createConstantSource(),amount=n.slide*100,start=amount*offset/(offset+d);
    ramp.offset.setValueAtTime(start,t);ramp.offset.linearRampToValueAtTime(amount,t+d);
    for(let o of voice.sources)if(o.detune&&!(s.cat&&o.frequency?.value===6.9))ramp.connect(o.detune);
    ramp.start(t);ramp.stop(t+d+Math.max(3,s.r||0));
    let stop=voice.stop;voice.stop=(...args)=>{stop(...args);try{ramp.stop(ctx.currentTime+.5)}catch{}};
  }
  return voice;
}
function rawVoice(ctx,dest,s,p,v,t,d,offset){
  if(s.kind==='font')return playFont(ctx,dest,s,p,v,t,d,offset);
  let sources=[],level=(v/127)**1.35,g=gain(ctx,0,dest),end=t+d,amp=.32*level;
  let start=(o,l=1,off=0)=>{o.connect(gain(ctx,l,g));o.start(t,...(o.buffer?[off]:[]));sources.push(o);return o};
  let osc=(wave,hz,detune=0,m=1)=>{let o=ctx.createOscillator();o.type=wave;o.frequency.value=hz;o.detune.value=detune;return start(o,m)};
  let a=s.a,dec=s.d,sus=s.s,r=s.r;
  if(s.kind==='kit'){
    let kick=p===35||p===36,snare=[37,38,39,40].includes(p),hat=[42,44,46,49,51,53,55,57,59].includes(p);
    a=.001;dec=kick?.36:snare?.19:hat?(p===42?.056:.28):.26;sus=.0001;d=dec+.008;r=.02;amp=level*(kick?.86:hat?.34:.46);
    if(!hat){let hz=kick?155:snare?242:100*2**((p-40)/16);let o=osc('sine',hz,s.fine||0,snare?.52:1);o.frequency.exponentialRampToValueAtTime(kick?43:hz*.68,t+(kick?.076:.11))}
    if(snare||hat||kick){
      let bs=ctx.createBufferSource(),hp=ctx.createBiquadFilter();bs.buffer=noise(ctx);bs.detune.value=s.fine||0;hp.type='highpass';hp.frequency.value=hat?7200:snare?1100:4100;bs.connect(hp);hp.connect(gain(ctx,kick?.023:1,g));bs.start(t,(p%8)*.04);sources.push(bs);
    }
  }else if(s.kind==='sample'){
    let o=ctx.createBufferSource();o.buffer=s.reverse?reverseBuffer(s):attach(s);
    if(s.slices){let i=((p-s.root)%(s.slices.length-1)+s.slices.length-1)%(s.slices.length-1);s={...s,start:s.slices[i],finish:s.slices[i+1],mode:'shot'}}
    let rate=2**(((s.mode==='shot'?0:p-s.root)+s.fine/100)/12);
    if(s.sync)rate*=song.bpm*o.buffer.duration/(60*s.sync);
    rate=clamp(rate,.01,128);o.playbackRate.value=rate;
    let from=s.start*o.buffer.duration,to=s.finish*o.buffer.duration,len=(to-from)/rate;
    if(s.mode==='loop'){o.loop=true;o.loopStart=from;o.loopEnd=to}
    else if(offset>=len){g.disconnect();return null}
    if(s.mode==='shot'||s.mode==='hit')d=Math.max(.001,len-offset-Math.min(.008,len/3));
    if(!o.loop){d=Math.min(d,len-offset);r=Math.max(.001,Math.min(r,len-offset-d))}
    start(o,1,from+(offset%len)*rate);amp=.78*level;
  }else if(s.kind==='synth'){
    let hz=440*2**((p-69+s.fine/100)/12);
    if(s.cat)catTone(ctx,s,hz,t,g,sources);else{osc(s.wave,hz,-s.tune/2,1-s.mix);if(s.mix)osc(s.wave2,hz*2**s.oct,s.tune/2,s.mix);}
  }else return null;
  end=t+Math.max(.001,d);
  let env=g.gain,peak=t+Math.min(a,d*.9),rise=amp*Math.min(1,d/Math.max(.0001,a));
  env.setValueAtTime(0,t);env.linearRampToValueAtTime(Math.max(.00001,rise),peak);
  let target=rise*Math.max(.0001,sus),fall=Math.min(1,(end-peak)/Math.max(dec,.001));
  let held=Math.max(.00001,rise*(Math.max(.0001,sus)**fall));
  env.exponentialRampToValueAtTime(held,Math.min(end,peak+dec));env.setValueAtTime(held,end);env.exponentialRampToValueAtTime(.00001,end+r);
  sources.forEach(o=>o.stop(end+r+.01));
  return {sources,stop(){let now=ctx.currentTime;env.cancelAndHoldAtTime(now);env.setTargetAtTime(0,now,Math.max(.004,Math.min(r/5,.09)));sources.forEach(o=>{try{o.stop(now+Math.min(r,.5)+.01)}catch{}})}};
}
let auditionGraph,previewHat;
function audition(sound,p,v=104,d=.48,n=null){
  let ctx=audio();if(sound.kind==='plugin')return auditionPlugin(sound,p,v,d);
  if(!auditionGraph)auditionGraph=gain(ctx,.78,ctx.destination);
  let f=ctx.createBiquadFilter();f.frequency.value=sound.cut;f.Q.value=sound.res||0;f.connect(auditionGraph);
  let voice=noteVoice(ctx,f,sound,p,v,ctx.currentTime+.004,d,0,n);
  if(sound.drums&&[42,46].includes(drumMap(p))){previewHat?.stop();previewHat=drumMap(p)===46?voice:null}
  if(voice)voice.sources.at(-1).onended=()=>f.disconnect();
  return voice;
}
async function renderPlugin(t,tm,duration,force=false){
  let s=t.sound,key=s.uid,handle=plugins.get(key);
  let sig=JSON.stringify([t.notes,t.events,song.bpm,song.tempos,duration]);
  if(handle)await syncVstSettings(s,handle);
  if(!force&&renders.get(key)?.sig===sig)return;
  if(!handle)throw Error('Reconnect '+s.name+' from Plugins to update its audio.');
  let events=[];
  for(let n of noteTriggers(t.notes))events.push([tm.sec(n.b),144,n.p,Math.round(n.v)],[tm.sec(n.b+n.d),128,n.p,0]);
  events.push(...t.events.map(([b,k,x,y])=>[tm.sec(b),k,x,y]));
  let result=await native('vst',{token:handle.token,request:{op:'render',bpm:song.bpm,duration,events}});
  let pcm=new Int16Array(bytes64(result.pcm).buffer),buf=audio().createBuffer(2,pcm.length/2,result.rate);
  let max=0;for(let c=0;c<2;c++){let x=buf.getChannelData(c);for(let i=0;i<x.length;i++){x[i]=pcm[i*2+c]/32768;max=Math.max(max,Math.abs(x[i]))}}
  if(!max&&t.notes.some(n=>!n.muted))toast('Plugin returned silence. Check its selected instrument.');
  renders.set(key,{sig,buffer:buf,pcm:result.pcm});
}
async function prepare(tm,force=false,includeMuted=false){
  for(let t of song.tracks)if(t.sound.kind==='plugin'){
    if((t.mute||song.tracks.some(x=>x.solo)&&!t.solo)&&!force&&!includeMuted)continue;
    await renderPlugin(t,tm,tm.sec(Math.max(1,end(t)))+2,force);
  }
}
function performanceNotes(t){
  let releases=t.events.filter(e=>e[1]===176&&e[2]===64),i=0,pedal=false;
  let notes=Array.from(noteTriggers(t.notes),n=>({...n})).sort((a,b)=>a.b+a.d-b.b-b.d);
  for(let n of notes){while(i<releases.length&&releases[i][0]<=n.b+n.d)pedal=releases[i++][3]>=64;
    if(pedal&&releases[i])n.d=Math.max(n.d,releases[i][0]-n.b)}
  return notes.sort((a,b)=>a.b-b.b);
}
function schedule(g,tm,from,to,zero,first,met=false){
  let ctx=g.ctx;
  for(let bus of g.buses){
    let t=bus.t;
    let begin=zero+tm.sec(from),finish=zero+tm.sec(to);
    if(t.sound.kind==='plugin'){
      if(first)scheduleLane(bus,tm,from,zero,g.offline);
      let buf=renders.get(t.sound.uid)?.buffer;
      if(first&&buf&&tm.sec(from)<buf.duration){
        let o=ctx.createBufferSource();o.buffer=buf;o.connect(bus.input);o.start(begin,tm.sec(from));if(!g.offline&&looping)o.stop(zero+tm.sec(loopR||lengthB()));
      }
      continue;
    }
    if(first){scheduleLane(bus,tm,from,zero,g.offline);bus.list=performanceNotes(t);bus.index=0;bus.event=0;bus.auto.gain.setValueAtTime(1,begin);bus.p.pan.setValueAtTime(0,begin)}
    while(bus.event<t.events.length&&t.events[bus.event][0]<to){
      let [b,k,x,y]=t.events[bus.event++];if(k!==176)continue;
      let at=Math.max(begin,zero+tm.sec(b));if(x===7)bus.auto.gain.setValueAtTime(y/100,at);if(x===10)bus.p.pan.setValueAtTime((y-64)/64,at);
    }
    while(bus.index<bus.list.length&&bus.list[bus.index].b<to){
      let n=bus.list[bus.index++],on=Math.max(n.b,from),off=n.b+n.d;
      if(off<=from)continue;
      let when=zero+tm.sec(on),dur=tm.sec(off)-tm.sec(on);
      if(!g.offline&&looping)dur=Math.min(dur,tm.sec(loopR||lengthB())-tm.sec(on));
      let v=noteVoice(ctx,bus.input,t.sound,n.p,n.v,when,dur,tm.sec(on)-tm.sec(n.b)+(t.sound.kind==='sample'&&t.sound.mode==='pitch'&&Number.isFinite(n.offset)?Math.max(0,n.offset):0),n);
      if(v&&t.sound.kind==='synth'&&t.events.length){
        for(let bend of t.events){if(bend[0]>off)break;if(bend[1]!==224)continue;
          for(let o of v.sources)o.detune.setValueAtTime(o.detune.value+((bend[3]*128+bend[2]-8192)/8192)*200,Math.max(when,zero+tm.sec(bend[0])));
        }
      }
    }
  }
  if(met)for(let b=Math.ceil(from);b<to;b++){let o=ctx.createOscillator(),t=zero+tm.sec(b),v=gain(ctx,.14,g.volume);o.frequency.value=b%barSize()?1000:1450;v.gain.setValueAtTime(.14,t);v.gain.exponentialRampToValueAtTime(.0001,t+.043);o.connect(v);o.start(t);o.stop(t+.045)}
}
function tick(){
  if(!playing||!audioState)return;
  let a=audioState,ctx=ac,right=loopR||lengthB();
  if(ctx.currentTime>=a.zero+a.tm.sec(right)){
    if(!looping){halt();playhead=0;return}
    a.zero+=a.tm.sec(right)-a.tm.sec(loopL);a.cursor=loopL;a.first=true;
  }
  playhead=clamp(a.tm.beat(ctx.currentTime-a.zero),0,right);
  let until=Math.min(right,a.tm.beat(ctx.currentTime+.18-a.zero));
  if(until>a.cursor){schedule(live,a.tm,a.cursor,until,a.zero,a.first,metro);a.cursor=until;a.first=false}
}
function halt(){
  epoch++;if(live)live.stop();live=null;audioState=null;playing=false;recording=false;
  if(typeof transport==='function')transport();
}
async function play(rec=false){
  if(playing){halt();return}
  let ctx=audio(),tm=clock(song),id=++epoch;
  if(song.tracks.some(t=>t.sound.kind==='plugin')){toast('Preparing plugin audio…');await prepare(tm);if(id!==epoch)return}
  if(playhead>=(loopR||lengthB())||looping&&playhead<loopL)playhead=loopL;
  live=mixGraph(ctx,song.tracks,song.master);playing=true;recording=rec;
  audioState={tm,zero:ctx.currentTime+.055-tm.sec(playhead),cursor:playhead,first:true};tick();transport();
}
function resync(){if(playing){let r=recording;halt();play(r).catch(fail)}}
setInterval(tick,24);
function wav(b){
  let a=new Uint8Array(44+b.length*4),d=new DataView(a.buffer);
  a.set(encoder.encode('RIFF'));a.set(encoder.encode('WAVEfmt '),8);a.set(encoder.encode('data'),36);
  for(let [i,v] of [[4,a.length-8],[16,16],[24,b.sampleRate],[28,b.sampleRate*4],[40,a.length-44]])d.setUint32(i,v,true);
  for(let [i,v] of [[20,1],[22,2],[32,4],[34,16]])d.setUint16(i,v,true);
  for(let c=0;c<2;c++){let f=b.getChannelData(c);for(let i=0;i<b.length;i++)d.setInt16(44+i*4+c*2,Math.round(32767*clamp(f[i],-1,1)),true)}
  return a;
}
async function bounce(stem=-1){
  let tm=clock(song),right=lengthB(),duration=tm.sec(right)+2.5;
  for(let t of song.tracks){
    let s=t.sound;
    if(s.kind==='sample'&&!s.slices&&(s.mode==='shot'||s.mode==='hit')){
      let sampleLength=(s.finish-s.start)*(s.sync?60*s.sync/song.bpm:attach(s).duration);
      for(let n of noteTriggers(t.notes))duration=Math.max(duration,tm.sec(n.b)+sampleLength/2**(((s.mode==='shot'?0:n.p-s.root)+(s.fine+(n.cents||0))/100+Math.min(0,n.slide||0))/12)+.5);
    }
  }
  if(duration>1200)throw Error('WAV export supports up to 20 minutes per project.');
  await prepare(tm);
  let ctx=new OfflineAudioContext(2,Math.ceil(duration*44100),44100),g=mixGraph(ctx,stem>=0?[song.tracks[stem]]:song.tracks,song.master,true);
  schedule(g,tm,0,right,0,true);return wav(await ctx.startRendering());
}
