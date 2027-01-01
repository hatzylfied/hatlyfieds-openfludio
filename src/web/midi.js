'use strict';
const clamp=(x,a,b)=>Math.max(a,Math.min(x,b)), copy=x=>structuredClone(x);
const nn=['C','C♯','D','D♯','E','F','F♯','G','G♯','A','A♯','B'];
const pitch=p=>nn[(p+120)%12]+(Math.floor(p/12)-1);
const end=t=>t.notes.reduce((e,n)=>Math.max(e,n.b+n.d),0);
// Expand only at playback/export so ratchets remain one editable note.
function* noteTriggers(notes){
  for(let n of notes){
    if(n.muted)continue;
    let count=clamp(Math.round(n.ratchet||1),1,16),span=n.d/count,gate=clamp(n.gate??100,5,100)/100;
    if(count===1&&gate===1){yield n;continue}
    for(let i=0;i<count;i++)yield {...n,b:n.b+i*span,d:Math.max(.000001,span*gate)};
  }
}
const bytes64=s=>{let b=atob(s),a=new Uint8Array(b.length);for(let i=0;i<b.length;i++)a[i]=b.charCodeAt(i);return a};
const base64=a=>{let s='';for(let i=0;i<a.length;i+=24576)s+=btoa(String.fromCharCode(...a.subarray(i,i+24576)));return s};
const encoder=new TextEncoder(),decoder=new TextDecoder();
function clock(song){
  let map=[{b:0,v:song.bpm,s:0}];
  for(let m of song.tempos||[]){
    let last=map.at(-1);if(m.b>last.b)map.push({...m,s:last.s+(m.b-last.b)*60/last.v});
  }
  function find(x,key){let i=0,j=map.length;while(i+1<j){let mid=(i+j)>>1;if(map[mid][key]<=x)i=mid;else j=mid}return map[i]}
  return {sec(b){let m=find(b,'b');return m.s+(b-m.b)*60/m.v},beat(s){let m=find(s,'s');return m.b+(s-m.s)*m.v/60},bpm(b){return find(b,'b').v}};
}
const gm=['Acoustic Piano','Bright Piano','Electric Grand','Honky Tonk','Electric Piano','E-Piano II','Harpsichord','Clavinet',
'Celesta','Glockenspiel','Music Box','Vibraphone','Marimba','Xylophone','Tubular Bells','Dulcimer','Organ','Percussive Organ','Rock Organ','Church Organ','Reed Organ','Accordion','Harmonica','Tango Accordion',
'Nylon Guitar','Steel Guitar','Jazz Guitar','Clean Guitar','Muted Guitar','Overdrive','Distortion','Harmonics','Acoustic Bass','Finger Bass','Pick Bass','Fretless Bass','Slap Bass','Slap Bass II','Synth Bass','Synth Bass II',
'Violin','Viola','Cello','Contrabass','Tremolo Strings','Pizzicato','Harp','Timpani','String Ensemble','Strings II','Synth Strings','Synth Strings II','Choir','Voice','Synth Voice','Orchestra Hit',
'Trumpet','Trombone','Tuba','Muted Trumpet','French Horn','Brass','Synth Brass','Synth Brass II','Soprano Sax','Alto Sax','Tenor Sax','Baritone Sax','Oboe','English Horn','Bassoon','Clarinet',
'Piccolo','Flute','Recorder','Pan Flute','Bottle','Shakuhachi','Whistle','Ocarina','Square Lead','Saw Lead','Calliope','Chiff','Charang','Voice Lead','Fifths','Bass Lead','New Age','Warm Pad','Polysynth','Choir Pad','Bowed','Metallic','Halo','Sweep'];
function midiRead(a,name){
  let i=0,all=[],tempo=new Map(),meter=new Map(),total=0;
  const u=()=>{if(i>=a.length)throw Error('Truncated MIDI file');return a[i++]};
  const num=n=>{let v=0;while(n--)v=v*256+u();return v};
  const vl=()=>{let v=0;for(let k=0;k<4;k++){let x=u();v=v*128+(x&127);if(x<128)return v}throw Error('Bad MIDI event length')};
  if(num(4)!==0x4d546864)throw Error('This file has no MIDI header.');
  let size=num(4),format=num(2),tracks=num(2),ppq=num(2);i=8+size;
  if(format>1||!ppq||ppq>=32768)throw Error('Use a type 0 or 1 MIDI file with musical timing.');
  for(let t=0;t<tracks;t++){
    if(num(4)!==0x4d54726b)throw Error('Missing MIDI track');
    let len=num(4),stop=i+len,last=0,tick=0,title='',parts=new Map(),held=new Map(),programs=Array(16).fill(0),events=Array.from({length:16},()=>[]);
    if(stop>a.length)throw Error('Incomplete track');
    while(i<stop){
      tick+=vl();let b=tick/ppq;total=Math.max(total,b);
      let status=u();if(status<128){if(!last)throw Error('Missing MIDI status');i--;status=last}
      if(status===255){
        let type=u(),n=vl(),next=i+n;
        if(type===3&&!title)title=decoder.decode(a.slice(i,next)).replaceAll('\0','').trim().slice(0,90);
        if(type===81&&n===3){let us=num(3);if(us)tempo.set(b,60000000/us)}
        if(type===88&&n>=2){let top=u(),bottom=u();if(top&&bottom<7)meter.set(b,[top,2**bottom])}
        i=next;continue;
      }
      if(status===240||status===247){let n=vl();i+=n;last=0;continue}
      if(status>=240)throw Error('Unsupported MIDI status.');
      last=status;
      let ch=status&15,k=status>>4,x=u(),y=(k===12||k===13?0:u()),key=ch*128+x;
      if(x>127||y>127)throw Error('Invalid MIDI bytes.');
      if(k===12){programs[ch]=x;continue}
      if(k===9&&y){
        let id=ch*128+programs[ch];
        if(!parts.has(id))parts.set(id,{ch,program:programs[ch],notes:[],events:events[ch]});
        let note={b,p:x,v:y,d:0};parts.get(id).notes.push(note);
        if(!held.has(key))held.set(key,[]);
        held.get(key).push(note);
      }else if(k===8||k===9){
        let n=held.get(key)?.shift();if(n)n.d=Math.max(1/ppq,b-n.b);
      }else if(k===11||k===14||k===10||k===13)events[ch].push([b,k*16,x,y]);
    }
    for(let part of parts.values()){
      for(let n of part.notes)if(!n.d)n.d=Math.max(.125,tick/ppq-n.b);
      let label=part.ch===9?'Drums':gm[part.program]||'Program '+(part.program+1);
      let title2=title?(parts.size>1?title+' · '+label:title):label;
      let tr=makeTrack(title2,gmPreset(part.program,part.ch),all.length);
      all.push(Object.assign(tr,part));
    }
    i=stop;
  }
  if(!all.length)throw Error('No playable notes found.');
  const maps=m=>Array.from(m).filter(([b])=>b>0).sort((a,b)=>a[0]-b[0]).map(([b,v])=>({b,v}));
  let m=meter.get(0)||[4,4],bar=m[0]*4/m[1];
  return {name,bpm:tempo.get(0)||120,tempos:maps(tempo),meter:m,meters:maps(meter),tracks:all,length:Math.max(bar,Math.ceil(total/bar)*bar),master:.8};
}
function midiWrite(song){
  const ppq=960,out=[];
  function int(v,n){for(let k=n-1;k>=0;k--)out.push((v>>>(k*8))&255)}
  function delta(x){let a=[x&127];while(x>>=7)a.unshift(128|(x&127));return a}
  function track(events){
    int(0x4d54726b,4);let len=out.length;int(0,4);let last=0;
    for(let [b,rank,...data] of events.sort((a,b)=>Math.round(a[0]*ppq)-Math.round(b[0]*ppq)||a[1]-b[1])){
      let t=Math.max(last,Math.round(b*ppq));
      if(t-last>268435455)throw Error('MIDI event too far away.');
      out.push(...delta(t-last),...data);last=t;
    }
    out.push(0,255,47,0);
    let count=out.length-len-4;for(let j=0;j<4;j++)out[len+j]=(count>>>(24-j*8))&255;
  }
  let label=s=>{let a=encoder.encode(s.slice(0,100));return [0,-5,255,3,...delta(a.length),...a]};
  int(0x4d546864,4);int(6,4);int(1,2);int(song.tracks.length+1,2);int(ppq,2);
  let head=[label(song.name)];
  for(let m of [{b:0,v:song.bpm},...song.tempos]){
    let z=clamp(Math.round(60000000/m.v),1,0xffffff);head.push([m.b,0,255,81,3,z>>16,(z>>8)&255,z&255]);
  }
  for(let m of [{b:0,v:song.meter},...song.meters])head.push([m.b,0,255,88,4,m.v[0],Math.round(Math.log2(m.v[1])),24,8]);
  track(head);
  let used=new Set();
  for(let t of song.tracks){
    let ch=t.ch;
    if(ch!==9&&used.has(ch)){let free=Array.from({length:16},(_,i)=>i).find(i=>i!==9&&!used.has(i));if(free!=null)ch=free}
    used.add(ch);
    let ev=[label(t.name),[0,-2,192+ch,t.program]];
    for(let [b,status,x,y] of t.events)ev.push(status===208?[b,-1,status+ch,x]:[b,-1,status+ch,x,y]);
    for(let n of noteTriggers(t.notes)){ev.push([n.b,1,144+ch,n.p,Math.round(n.v)],[n.b+Math.max(n.d,1/ppq),0,128+ch,n.p,0])}
    track(ev);
  }
  return new Uint8Array(out);
}
