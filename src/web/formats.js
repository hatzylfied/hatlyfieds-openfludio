'use strict';
// RIFF SoundFont 2 banks. Keep PCM packed and materialize individual sample buffers on first use.
function undertaleBytes(){
  const b=new Uint8Array(499844752),loaded=new Set();
  b.load=(from,to)=>{
    for(let n=Math.floor(from/1048576);n*1048576<to;n++){
      if(loaded.has(n))continue;
      let r=new XMLHttpRequest();r.open('GET','undertale.sf2?'+n,false);r.overrideMimeType('text/plain; charset=x-user-defined');r.send();
      if(r.status!==200||r.responseText.length!==Math.min(1048576,b.length-n*1048576))throw Error('Missing UNDERTALE bank data.');
      let raw=r.responseText,at=n*1048576;for(let i=0;i<raw.length;i++)b[at+i]=raw.charCodeAt(i)&255;
      loaded.add(n);
    }
  };
  b.load(0,2912);b.load(499551938,b.length);return b;
}
function parseFont(data,name){
  let bytes=data instanceof Uint8Array?data:bytes64(data),v=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength),u=i=>v.getUint16(i,true),i16=i=>v.getInt16(i,true),u32=i=>v.getUint32(i,true);
  let str=(p,len)=>new TextDecoder('windows-1252').decode(bytes.subarray(p,p+len)).split('\0')[0].trim();
  if(str(0,4)!=='RIFF'||str(8,4)!=='sfbk')throw Error('Choose an uncompressed SoundFont 2 (.sf2) bank.');
  let chunks={};
  function scan(a,b,depth=0){
    for(let i=a;i+8<=b;){
      let type=str(i,4),len=u32(i+4),start=i+8;
      if(start+len>b)throw Error('Truncated SoundFont chunk.');
      if(type==='LIST'&&!depth)scan(start+4,start+len,1);
      else if(['smpl','phdr','pbag','pgen','inst','ibag','igen','shdr'].includes(type))chunks[type]={start,len};
      i=start+len+(len&1);
    }
  }
  scan(12,bytes.length);
  const table=(id,size)=>{
    let a=chunks[id];if(!a||a.len%size||a.len<size)throw Error('Incomplete SF2 table '+id);
    return n=>{if(n<0||n*size>=a.len)throw Error('Bad '+id+' index');return a.start+n*size};
  };
  let ph=table('phdr',38),pb=table('pbag',4),pg=table('pgen',4),ins=table('inst',22),ib=table('ibag',4),ig=table('igen',4),sh=table('shdr',46);
  if(!chunks.smpl||str(chunks.smpl.start,4)==='OggS')throw Error('Use an uncompressed PCM .sf2 bank.');
  let presets=[],cache=new Map(),layers=new Map();
  for(let n=0;n<chunks.phdr.len/38-1;n++)presets.push({index:n,name:str(ph(n),20)||'Preset '+n,program:u(ph(n)+20),bank:u(ph(n)+22)});
  if(!presets.length)throw Error('No SoundFont presets found.');
  function zones(start,end,bag,gen,op){
    let out=[],global={};
    for(let i=start;i<end;i++){
      let row={...global},a=u(bag(i)),b=u(bag(i+1));
      if(b-a>256)throw Error('Invalid generator list.');
      for(let j=a;j<b;j++){let p=gen(j),k=u(p);row[k]=[41,53,43,44].includes(k)?u(p+2):i16(p+2)}
      if(row[op]!==undefined)out.push(row);else if(i===start)global=row;
    }
    return out;
  }
  function regions(index){
    if(layers.has(index))return layers.get(index);
    let list=[],seconds=tc=>clamp(2**(tc/1200),.001,12);
    for(let a of zones(u(ph(index)+24),u(ph(index+1)+24),pb,pg,41)){
      let n=a[41];
      for(let z of zones(u(ins(n)+20),u(ins(n+1)+20),ib,ig,53)){
        if(list.length>8192)throw Error('This preset contains too many zones.');
        let h=sh(z[53]),get=(k,def=0)=>(a[k]??0)+(z[k]??def);
        let start=u32(h+20)+get(0)+get(4)*32768,stop=u32(h+24)+get(1)+get(12)*32768;
        let rate=u32(h+36),root=z[58]??bytes[h+40];
        if(start<0||stop>chunks.smpl.len/2||stop<=start||rate<3000||rate>192000||(u(h+44)&32768))continue;
        let lo=k=>Math.max((a[k]??0)&255,(z[k]??0)&255),hi=k=>Math.min((a[k]??32512)>>8,(z[k]??32512)>>8);
        let l=u32(h+28)+get(2)+get(45)*32768-start,r=u32(h+32)+get(3)+get(50)*32768-start;
        list.push({start,stop,rate,root:root>=0&&root<=127?root:60,min:lo(43),max:hi(43),low:lo(44),high:hi(44),tune:get(51)*100+get(52)+v.getInt8(h+41),scale:get(56,100),pan:clamp(get(17)/500,-1,1),level:10**(-clamp(get(48),0,1000)/200),a:seconds(get(34,-12000)),d:seconds(get(36,-12000)),s:10**(-clamp(get(37),0,1000)/200),release:seconds(get(38,-12000)),loop:!!((z[54]||0)&1)&&l>=0&&r<=stop-start&&r>l+1,l,r});
      }
    }
    if(!list.length)throw Error('This preset has no supported PCM regions.');
    layers.set(index,list);return list;
  }
  function buffer(ctx,z){
    let key=z.start+'-'+z.stop+'-'+z.rate;
    if(!cache.has(key)){
      let b=ctx.createBuffer(1,z.stop-z.start,z.rate),a=b.getChannelData(0),start=chunks.smpl.start+z.start*2;
      bytes.load?.(start,start+a.length*2);
      for(let n=0;n<a.length;n++)a[n]=i16(start+2*n)/32768;
      cache.set(key,b);
    }
    return cache.get(key);
  }
  return {name,data,presets,regions,buffer};
}
const fontIds=new Map();
function addFont(data,name){
  for(let id of fontIds.keys())if(assets.get(id)?.data===data)return id;
  let bank=parseFont(data,name),id=crypto.randomUUID();assets.set(id,bank);fontIds.set(id,name);return id;
}
function fontPatch(id,index){
  let bank=assets.get(id),preset=bank.presets[index];bank.regions(index);
  return {...voice(preset.name,'sine','sine',0,0,.001,.1,1,.12,19000,0,'font'),id,index,bankName:bank.name};
}
function playFont(ctx,dest,s,p,v,t,d,offset){
  let font=assets.get(s.id),sources=[],envs=[];
  for(let z of font.regions(s.index)){
    if(p<z.min||p>z.max||v<z.low||v>z.high)continue;
    let o=ctx.createBufferSource(),g=ctx.createGain(),pan=ctx.createStereoPanner();
    o.buffer=font.buffer(ctx,z);o.playbackRate.value=2**(((p-z.root)*z.scale+z.tune+s.fine)/1200);
    if(z.loop){o.loop=true;o.loopStart=z.l/z.rate;o.loopEnd=z.r/z.rate}
    pan.pan.value=z.pan;o.connect(g);g.connect(pan);pan.connect(dest);
    let a=g.gain,peak=Math.max(.00001,z.level*(v/127)**1.55*.7),attack=Math.min(z.a,d*.85),release=Math.max(.015,z.release),fall=Math.min(z.d,d-attack);
    a.setValueAtTime(0,t);a.linearRampToValueAtTime(peak,t+attack);
    let end=Math.max(.00001,peak*z.s**(fall/z.d));a.exponentialRampToValueAtTime(end,t+attack+fall);a.setValueAtTime(end,t+d);a.exponentialRampToValueAtTime(.00001,t+d+release);
    o.start(t,offset*o.playbackRate.value);o.stop(t+d+release+.02);envs.push(a);sources.push(o);
    if(sources.length>=24)break;
  }
  return sources.length?{sources,stop(){let now=ctx.currentTime;envs.forEach(g=>{g.cancelAndHoldAtTime(now);g.setTargetAtTime(0,now,.035)});sources.forEach(o=>o.stop(now+.24))}}:null;
}
function fontBrowser(id){
  const bank=assets.get(id);
  dialog('SoundFonts  ·  '+(id===defaultBank?'Default bank':'Preset browser'),'<div class="row libtools"><select class="bankSelect" id="banks">'+[...fontIds].filter(([key])=>assets.has(key)).map(([key,title])=>'<option value="'+key+'" '+(id===key?'selected':'')+'>'+esc(title)+'</option>').join('')+'</select><label class="search">'+icon('search')+'<input id="findFont" placeholder="Search presets"></label><button class="line" id="importFont">'+icon('import')+'Import .sf2</button></div><div id="results"></div><div class="libfoot"><span id="fontLabel"></span><div class="space"></div><button id="matchFont" title="Apply matching bank and program numbers to all MIDI tracks">Match MIDI tracks</button><button class="primary" id="chooseFont" disabled>Replace Sound</button></div>',false);
  let chosen=null;
  let studio=document.createElement('div');studio.className='fontPreview';
  $('results').classList.add('fontResults');$('results').after(studio);
  studio.innerHTML='<div class="row"><b id="sfName">Select a preset to audition</b><div class="space"></div><span>Velocity</span><input type="range" min="1" max="127" id="sfVel" value="100"></div><div class="auditionKeys"></div>';
  for(let i=0;i<36;i++){
    let note=i+48,button=document.createElement('button');button.title=pitch(note);button.textContent=note%12?'':pitch(note);
    if([1,3,6,8,10].includes(note%12))button.className='accidental';
    button.onpointerdown=e=>{if(!chosen)return;button.setPointerCapture(e.pointerId);previewVoice?.stop();let v=previewVoice=audition(chosen,note,+$('sfVel').value,10);button.onlostpointercapture=()=>v?.stop()};
    studio.lastChild.append(button);
  }
  $('sfVel').oninput=e=>rangeStyle(e.target);rangeStyle($('sfVel'));
  $('banks').onchange=e=>fontBrowser(e.target.value);$('importFont').onclick=()=>pick('font');
  let show=()=>{
    let q=$('findFont').value.toLowerCase(),items=bank.presets.filter(x=>(x.name+' '+x.bank+' '+x.program).toLowerCase().includes(q));
    items.sort((a,b)=>pianoRank(b)-pianoRank(a));$('results').innerHTML=items.map(x=>'<div class="libitem"><button class="tile">'+icon('play',13)+'</button><div class="labels"><b>'+esc(x.name)+'</b><span>Bank '+x.bank+' · Program '+x.program+'</span></div>'+icon('piano')+'</div>').join('');
    $('fontLabel').textContent=items.length+' presets · '+tr().name;
    $$('.libitem').forEach((el,i)=>{
      el.onclick=()=>{try{
        chosen=fontPatch(id,items[i].index);$$('.libitem').forEach(b=>b.classList.toggle('current',b===el));$('chooseFont').disabled=false;
        let reg=bank.regions(chosen.index),zone=reg.find(z=>z.min<=60&&z.max>=60)||reg[0];
        previewVoice?.stop();previewVoice=audition(chosen,clamp(60,zone.min,zone.max),clamp(100,zone.low,zone.high),.8);
        $('fontLabel').textContent=reg.length+' zones · '+chosen.name;$('sfName').textContent=chosen.name;
      }catch(e){fail(e)}};
      el.ondblclick=()=>{if(chosen&&chosen.index===items[i].index)$('chooseFont').click()};
    });
  };
  $('chooseFont').onclick=()=>{if(!chosen)return;checkpoint();let preset=bank.presets[chosen.index];tr().program=clamp(preset.program,0,127);if(preset.bank===128)tr().ch=9;else if(tr().ch===9)tr().ch=makeTrack('',0,idx).ch;replace(chosen)};
  $('matchFont').onclick=()=>{
    let matches=[];
    for(let t of song.tracks){
      let pg=bank.presets.find(x=>x.program===t.program&&x.bank===(t.ch===9?128:0));
      if(pg)try{matches.push([t,fontPatch(id,pg.index)])}catch{}
    }
    if(!matches.length)return toast('No matching General MIDI programs in this bank.');
    checkpoint();for(let [t,s] of matches)t.sound=s;commit();refresh();closeDialog();toast('Matched '+matches.length+' tracks');
  };
  $('findFont').oninput=()=>{chosen=null;$('chooseFont').disabled=true;$('sfName').textContent='Select a preset to audition';show()};show();
}

// ZIP packages stay in memory. Resolve audio by basename only, never by opening a path from a project.
async function zipFiles(b){
  let d=new DataView(b.buffer,b.byteOffset,b.byteLength),u=x=>d.getUint16(x,true),uint=x=>d.getUint32(x,true),end=b.length-22;
  for(;end>=Math.max(0,b.length-65557)&&uint(end)!==0x06054b50;end--){}
  if(end<0||uint(end)!==0x06054b50)throw Error('No ZIP directory found.');
  let i=uint(end+16),entries=new Map(),remaining=126*1024*1024;
  for(let k=0;k<u(end+10);k++){
    if(uint(i)!==0x02014b50)throw Error('Bad ZIP directory entry.');
    let n=u(i+28),name=decoder.decode(b.subarray(i+46,i+46+n)).split(/[\\/]/).pop(),local=uint(i+42),method=u(i+10),len=uint(i+20),size=uint(i+24),flags=u(i+8);
    i+=46+n+u(i+30)+u(i+32);
    if(!/\.(flp|fsc|wav|flac|mp3|ogg|m4a|aac)$/i.test(name))continue;
    entries.set(name.toLowerCase(),{name,async read(){
      if(flags&1||![0,8].includes(method))throw Error('Encrypted or unsupported ZIP entry.');
      if(size>remaining||uint(local)!==0x04034b50)throw Error('Package exceeds import capacity or is damaged.');
      let start=local+30+u(local+26)+u(local+28),part=b.subarray(start,start+len);
      remaining-=size;
      if(method===0&&part.length===size)return part;
      if(method!==8)throw Error('Incomplete ZIP member');
      let stream=new Blob([part]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader(),out=new Uint8Array(size),pos=0;
      for(;;){let x=await stream.read();if(x.done)break;if(x.value.length+pos>size){stream.cancel();throw Error('Invalid unpacked size')}out.set(x.value,pos);pos+=x.value.length}
      if(pos!==size)throw Error('Incomplete ZIP member');return out;
    }});
  }
  return entries;
}
function parseFL(b,name){
  const v=new DataView(b.buffer,b.byteOffset,b.byteLength),u=i=>v.getUint16(i,true),long=i=>v.getUint32(i,true);
  if(b.length<22||decoder.decode(b.subarray(0,4))!=='FLhd'||decoder.decode(b.subarray(14,18))!=='FLdt'||long(4)!==6)throw Error('Missing FL Studio project header.');
  let ppq=u(12)||96,limit=22+long(18),i=22,version='',bpm=130,meter=[4,4],patterns=new Map(),channels=new Map(),pat=1,ch=null,arrs=[],arr=null;
  function pattern(){if(!patterns.has(pat))patterns.set(pat,{id:pat,name:'Pattern '+pat,notes:[],length:0});return patterns.get(pat)}
  if(limit>b.length)throw Error('The FL project appears truncated.');
  while(i<limit){
    let k=b[i++],len=k<64?1:k<128?2:k<192?4:0;
    if(k>=192){
      for(let shift=0;;shift+=7){
        if(i>=limit||shift>28)throw Error('Bad FL event length.');
        let a=b[i++];len+=(a&127)*2**shift;if(a<128)break;
      }
    }
    let j=i;i+=len;
    if(i>limit)throw Error('Incomplete FL event.');
    let string=()=>{let t=b.subarray(j,Math.min(i,j+2048));return new TextDecoder(k===199?'windows-1252':parseInt(version)>=12||t[1]===0?'utf-16le':'windows-1252').decode(t).replaceAll('\0','').trim()};
    switch(k){
      case 199:version=string();break;
      case 156:bpm=long(j)/1000;break;
      case 66:if(u(j)>0)bpm=u(j);break;
      case 17:meter[0]=clamp(b[j],1,32);break;
      case 18:if([1,2,4,8,16,32].includes(b[j]))meter[1]=b[j];break;
      case 65:pat=u(j);pattern();break;
      case 193:pattern().name=string()||pattern().name;break;
      case 164:pattern().length=long(j);break;
      case 64:ch={id:u(j),name:'',sample:'',type:0,plugin:''};channels.set(ch.id,ch);break;
      case 21:if(ch)ch.type=b[j];break;
      case 192:case 203:if(ch)ch.name=string()||ch.name;break;
      case 201:if(ch)ch.plugin=string();break;
      case 196:if(ch)ch.sample=string().split(/[\\/]/).pop();break;
      case 224:{
        let p=pattern();
        if(len%24)throw Error('Unsupported FL piano-roll record size.');
        for(let q=j;q+24<=i;q+=24){
          let tick=long(q),length=long(q+8),pitch=u(q+12),vel=b[q+21];
          if(pitch>127||!vel||tick>ppq*1e6)continue;
          if(!length||length>=0x7fffffff)length=ppq/4;
          p.notes.push({tick,length:Math.min(length,ppq*1e5),ch:u(q+6),p:pitch,v:clamp(vel,1,127)});
        }
        break;
      }
      case 99:ch=null;arr={name:'Arrangement '+(arrs.length+1),items:[]};arrs.push(arr);break;
      case 241:if(arr)arr.name=string()||arr.name;break;
      case 233:{
        ch=null;
        if(!arr){arr={name:'Playlist',items:[]};arrs.push(arr)}
        let stride=len%60===0&&(len%32!==0||parseInt(version)>=21)?60:32;
        if(len%stride)break;
        for(let q=j;q+stride<=i;q+=stride){
          let base=u(q+4),ref=u(q+6),tick=long(q),length=long(q+8),flag=u(q+18);
          let offset=v.getFloat32(q+24,true);if(!Number.isFinite(offset)||offset<=0||offset>ppq*1e6)offset=0;
          if(ref>base&&long(q+24)<ppq*1e6&&offset<1e-10)offset=long(q+24);
          if(tick>ppq*1e6||!length||length>ppq*1e6)continue;
          arr.items.push({tick,length,offset,isPattern:ref>base,key:ref>base?ref-base:ref,muted:!!(flag&32)});
        }
        break;
      }
    }
  }
  let pats=[...patterns.values()].filter(p=>p.notes.length);
  const lists=arrs.filter(a=>a.items.length);
  if(!lists.length&&!pats.length)throw Error('No supported piano-roll notes or playlist clips found.');
  return {name,ppq,bpm:clamp(bpm,10,999),meter,version,channels,patterns,pats,lists};
}
async function convertFL(fl,mode,zip){
  let {ppq,bpm,meter,channels,patterns,pats}=fl,tracks=[],parts=new Map(),miss=[],total=0,loaded=0,substitutes=0,cache=new Map(),count=0;
  let clips=[],bar=ppq*meter[0]*4/meter[1];
  if(mode[0]==='a')clips=fl.lists[+mode.slice(1)].items;
  else for(let p of mode==='all'?pats:[patterns.get(+mode.slice(1))]){
    let max=p.notes.reduce((e,n)=>Math.max(e,n.tick+n.length),bar),length=Math.ceil(max/bar)*bar;
    clips.push({tick:total,length,offset:0,isPattern:true,key:p.id});total+=length;
  }
  function part(id,audio=false){
    let key=id+'-'+audio;
    if(parts.has(key))return parts.get(key);
    let c=channels.get(id)||{},label=c.name||fileBase(c.sample||'')||c.plugin||'Channel '+(id+1),preset=/bass|sub|808/i.test(label)?4:/pad|string/i.test(label)?7:/guitar/i.test(label)?11:/lead/i.test(label)?6:/pluck/i.test(label)?1:9;
    if(c.type===5&&!c.sample&&audio)return null;
    let t=makeTrack(label,preset,tracks.length);
    if(tracks.length>=512)throw Error('Over 512 FL channels. Import an individual pattern.');
    tracks.push(t);parts.set(key,t);t.reference={file:c.sample||'',audio};return t;
  }
  for(let clip of clips){
    if(clip.muted)continue;
    let clipId=crypto.randomUUID();
    let {tick,length,key,offset}=clip;total=Math.max(total,tick+length);
    if(clip.isPattern){
      let p=patterns.get(key);if(!p)continue;
      for(let n of p.notes){
        let start=n.tick-offset,stop=Math.min(length,start+n.length);start=Math.max(0,start);
        if(stop<=start)continue;
        if(++count>300000)throw Error('Import a smaller arrangement or a single pattern.');
        part(n.ch).notes.push({b:(tick+start)/ppq,d:(stop-start)/ppq,p:n.p,v:n.v,clip:clipId,label:p.name});
      }
    }else{
      let t=part(key,true);if(t)t.notes.push({b:tick/ppq,d:length/ppq,p:60,v:116,clip:clipId});
    }
  }
  if(!tracks.length)throw Error('No playable clips here. Choose a pattern instead.');
  for(let t of tracks){
    let {file,audio}=t.reference,key=file.toLowerCase();delete t.reference;
    t.notes.sort((a,b)=>a.b-b.b);
    if(!file&&!audio){substitutes++;continue}
    try{
      if(!cache.has(key)){
        let member=zip?.get(key),local=libraryItems.find(i=>!i.folder.startsWith('Game - ')&&(i.name+'.'+i.ext).toLowerCase()===key);
        let data=member?base64(await member.read()):local?(await native('sample',{item:local.id})).data:null;
        if(!data)throw Error('missing');
        cache.set(key,await sample(data));
      }
      t.sound=samplePatch(fileBase(file),cache.get(key));t.sound.mode='pitch';t.sound.r=.012;loaded++;
    }catch{miss.push(file||t.name);t.mute=true;t.name='Missing · '+t.name;t.missing=file||t.name}
  }
  return {project:{name:fl.name,tracks,bpm,meter,tempos:[],meters:[],length:Math.max(total/ppq,bar/ppq),master:.8},loaded,miss,substitutes};
}
async function importFL(f){
  let zip,b=bytes64(f.data),name=fileBase(f.name);
  if(/\.zip$/i.test(f.name)){
    zip=await zipFiles(b);let file=[...zip.values()].find(x=>/\.flp$/i.test(x.name));
    if(!file)throw Error('No .flp file found inside the ZIP.');
    b=await file.read();name=fileBase(file.name);
  }
  let fl=parseFL(b,name);
  dialog('Import FL Studio project','<div class="message stack"><b>'+esc(fl.name)+'</b><p>FL '+esc(fl.version||'project')+' · '+fl.bpm+' BPM · '+fl.pats.length+' patterns · '+fl.lists.length+' playlists</p><select id="flSource" class="full">'+fl.lists.map((x,i)=>'<option value="a'+i+'">'+esc(x.name)+' · '+x.items.length+' clips</option>').join('')+(fl.pats.length?'<option value="all">All patterns in sequence</option>':'')+fl.pats.map(x=>'<option value="p'+x.id+'">'+esc(x.name)+' · '+x.notes.length+' notes</option>').join('')+'</select><p>Notes and supported clips become editable tracks. OpenFludio matches samples in the ZIP or library, uses its own instruments for synths and mutes missing audio. FL plugin state, automation, routing and stretch settings won’t transfer.</p><p id="flReport"></p><button class="primary" id="flOpen">Import editable copy</button></div>');
  $('flOpen').onclick=async()=>{
    let button=$('flOpen');button.disabled=true;button.textContent='Reading tracks…';
    try{
      let mode=$('flSource').value,r=await convertFL(fl,mode,zip);
      if(button!==$('flOpen'))return;
      let report=r.project.tracks.length+' tracks · '+r.loaded+' samples · '+r.substitutes+' substitute instruments';
      guard(()=>{closeDialog();reset(r.project);if(mode[0]==='a')setView('arrange');dirty();
        if(r.miss.length)dialog('Imported with missing sounds','<div class="message"><p>'+esc(report)+'</p><p>Use Replace Sound on each muted track to reconnect its audio.</p><p>'+esc(r.miss.slice(0,12).join(' · '))+'</p></div>');
        else toast(report,6500)});
    }catch(e){button.disabled=false;button.textContent='Import editable copy';fail(e)}
  };
}

function pianoRank(x){return /084 The Past/i.test(x.name)?2:/Piano 1$/i.test(x.name)?1:0}
