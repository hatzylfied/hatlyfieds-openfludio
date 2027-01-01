'use strict';
const kindName=s=>s.drums?'INSTpacks drums':s.cat?'Cat synth':({synth:'Synthesizer',sample:s.slices?'Slice sampler':'Sampler',font:'SoundFont 2',kit:'Drum machine',plugin:(s.vstFormat==='VST3'?'VST3':'VST2')+' instrument'}[s.kind]);
const symbol=s=>s.kind==='font'?'piano':s.kind==='kit'?'drum':s.kind==='plugin'?'plug':s.kind==='sample'?'wave':/keys|piano|organ/i.test(s.name)?'piano':/pad|strings/i.test(s.name)?'pad':/sub|bass/i.test(s.name)?'bass':/pluck|pulse|bell/i.test(s.name)?'pluck':'wave';
function toast(msg,ms=2900){clearTimeout(toast.timer);$('toast').hidden=!msg;$('toast').textContent=msg;toast.timer=setTimeout(()=>$('toast').hidden=true,ms)}
const fail=e=>toast(e.message||String(e),5500);
function rangeStyle(el){el.style.setProperty('--val',100*(+el.value-Number(el.min))/(Number(el.max)-Number(el.min))+'%')}
function format(k,v){
  if(k==='cut')return v>=1000?(v/1000).toFixed(1)+'k':Math.round(v)+' Hz';
  if(k==='a'||k==='d'||k==='r')return v<1?Math.round(v*1000)+' ms':v.toFixed(2)+' s';
  if(k==='tune'||k==='fine')return (v>0?'+':'')+Math.round(v)+' ct';
  if(k==='pan')return Math.abs(v)<.005?'C':Math.abs(Math.round(v*100))+(v<0?' L':' R');
  if(k==='res')return v.toFixed(1);
  if(k==='vol'||k==='master')return v===0?'−∞ dB':(20*Math.log10(v)).toFixed(1)+' dB';
  return Math.round(v*100)+'%';
}
const params={
  glide:['Glide',0,1],purr:['Purr',0,1],a:['Attack',.001,2,2],d:['Decay',.005,3,2],s:['Sustain',0,1],r:['Release',.005,3,2],cut:['Cutoff',90,20000,2.4],res:['Res.',0,18],space:['Reverb',0,1],delay:['Delay',0,.85],pan:['Pan',-1,1],vol:['Volume',0,1.3],mix:['Blend',0,1],tune:['Detune',-50,50],fine:['Fine',-100,100],start:['Start',0,.995],finish:['End',.005,1]
};
const target=(t,k)=>['pan','vol','delay','space'].includes(k)?t:t.sound;
function ratio(t,k){let [_,min,max,exp=1]=params[k];return ((target(t,k)[k]-min)/(max-min))**(1/exp)}
function setRatio(t,k,f){
  let [_,min,max,exp=1]=params[k],val=min+(max-min)*clamp(f,0,1)**exp;
  if(k==='start')val=Math.min(val,t.sound.finish-.005);if(k==='finish')val=Math.max(val,t.sound.start+.005);
  target(t,k)[k]=Math.round(val*10000)/10000;
  updateMix();drawPatch();drawEnv();
}
function dial(f){
  let angle=-135+270*f;
  return '<svg viewBox="0 0 46 46"><circle cx="23" cy="23" r="15.3" fill="#30343d" stroke="#484f58" stroke-width=".8"/><g transform="rotate(135 23 23)" stroke-linecap="round" fill="none" stroke-width="2.6"><circle cx="23" cy="23" r="20" stroke="#3b414b" stroke-dasharray="94.25 126"/><circle cx="23" cy="23" r="20" stroke="var(--c)" stroke-dasharray="'+94.25*f+' 126"/></g><path d="M23 10v7" transform="rotate('+angle+' 23 23)" stroke="#eef4f7" stroke-width="2.2" stroke-linecap="round"/></svg>';
}
function knob(t,k){return '<div class="knob" tabindex="0" data-k="'+k+'" title="Drag vertically to change '+params[k][0]+'"><div>'+dial(ratio(t,k))+'</div><small>'+params[k][0]+'</small><output>'+format(k,target(t,k)[k])+'</output></div>'}
function param(t,k){return '<label class="param" data-k="'+k+'">'+params[k][0]+'<input type="range" min="0" max="1" step=".001" value="'+ratio(t,k)+'"><output>'+format(k,target(t,k)[k])+'</output></label>'}
function bindParams(root,t){
  $$('[data-k]',root).forEach(el=>{
    let k=el.dataset.k,slider=el.querySelector('input'),out=el.querySelector('output');
    const change=f=>{
      setRatio(t,k,f);out.textContent=format(k,target(t,k)[k]);
      if(!slider)el.firstChild.innerHTML=dial(ratio(t,k));else{slider.value=ratio(t,k);rangeStyle(slider)}
      if(view==='mix'&&root===$('inspector'))mixer();
    };
    const finish=()=>{commit(false);if(view==='mix'&&root!==$('inspector'))inspector()};
    if(slider){
      rangeStyle(slider);slider.oninput=()=>{if(!pending)checkpoint();change(+slider.value)};slider.onchange=finish;
    }else{
      el.onpointerdown=e=>{
        let f=ratio(t,k),y=e.clientY;checkpoint();el.setPointerCapture(e.pointerId);
        el.onpointermove=ev=>change(f+(y-ev.clientY)/(ev.shiftKey?600:140));
        el.onlostpointercapture=()=>{el.onpointermove=null;finish()};
      };
      el.onkeydown=e=>{if(e.key.startsWith('Arrow')){e.preventDefault();e.stopPropagation();checkpoint();change(ratio(t,k)+(['ArrowUp','ArrowRight'].includes(e.key)?.02:-.02));finish()}};
      el.ondblclick=()=>{checkpoint();change(k==='pan'?.5:k==='cut'?.85:0);finish()};
    }
  });
}
function displayCanvas(id){
  const c=$(id);if(!c||!c.clientWidth)return null;
  let w=c.clientWidth,h=c.clientHeight,d=window.devicePixelRatio||1;
  c.width=w*d;c.height=h*d;let ctx=c.getContext('2d');ctx.scale(d,d);return [ctx,w,h];
}
function drawEnv(){
  let cc=displayCanvas('env');if(!cc)return;let [c,w,h]=cc,s=tr().sound,col=prefs.theme==='audacity'?'#215ab8':tr().c;
  let a=.06+Math.sqrt(s.a)*.15,d=a+.08+Math.sqrt(s.d)*.13,r=Math.max(d+.05,.91-Math.sqrt(s.r)*.14);
  let y=h-5-(h-10)*s.s;
  c.strokeStyle='#333840';c.lineWidth=.65;for(let i=0;i<9;i++){c.beginPath();c.moveTo(i*w/8,0);c.lineTo(i*w/8,h);c.stroke()}
  c.beginPath();c.moveTo(1,h-3);c.lineTo(w*a,4);c.quadraticCurveTo(w*a+(d-a)*w*.36,y,w*d,y);c.lineTo(w*r,y);c.quadraticCurveTo((w*r+w)/2,h-4,w-2,h-3);c.strokeStyle=col;c.lineWidth=1.5;c.stroke();c.lineTo(w,h);c.lineTo(1,h);c.fillStyle=col+'18';c.fill();
  for(let [x,v] of [[a,4],[d,y],[r,y]]){c.beginPath();c.arc(x*w,v,2.5,0,7);c.fillStyle=col;c.fill()}
}
function drawPatch(){
  const area=displayCanvas('patchArt');if(!area)return;let [c,w,h]=area,t=tr(),s=t.sound,col=prefs.theme==='audacity'?'#92bcff':t.c;
  c.fillStyle='#11161b';c.fillRect(0,0,w,h);
  let bg=c.createRadialGradient(w*.68,h*.82,1,w*.68,h*.82,w*.96);bg.addColorStop(0,col+'28');bg.addColorStop(1,col+'00');c.fillStyle=bg;c.fillRect(0,0,w,h);
  for(let i=0;i<w;i+=10)for(let y=0;y<h;y+=10){c.fillStyle=col+'19';c.fillRect(i,y,1,1)}
  if(s.drums){let e=drumCache.get(hitFile(s.drums[36].key,111));if(e){let b=e.buffer.getChannelData(0);c.fillStyle=col;for(let i=0;i<w;i++){let start=Math.floor(i*b.length/w),stop=Math.floor((i+1)*b.length/w),v=0;for(let j=start;j<stop;j++)v=Math.max(v,Math.abs(b[j]));c.fillRect(i,h*.7-h*.24*v,1,h*.48*v+1)}return}}
  if(s.kind==='sample'||s.kind==='plugin'&&renders.has(s.uid)){
    let buf=s.kind==='sample'?(s.reverse?reverseBuffer(s):attach(s)):renders.get(s.uid).buffer,b=buf.getChannelData(0);
    for(let i=0;i<w;i+=2){let v=0,start=Math.floor(i/w*b.length),n=Math.max(1,Math.floor(b.length/w*2));for(let j=0;j<n;j+=Math.max(1,Math.floor(n/70)))v=Math.max(v,Math.abs(b[start+j]||0));
      c.fillStyle=i/w>=s.start&&i/w<s.finish?col:col+'48';c.fillRect(i,.71*h-v*h*.24,1.4,1+v*h*.48)}
    if(s.slices)for(let f of s.slices){c.fillStyle=col+'ba';c.fillRect(f*w,h*.45,1,h*.55)}
    return;
  }
  let phase=bank.findIndex(p=>p.name===s.name)*.34;
  for(let j=0;j<29;j++){
    c.beginPath();let f=j/28;
    for(let x=-2;x<=w+2;x+=1.2){
      let a=x/w,z=a*Math.PI*2;
      let y=.713*h+h*.15*Math.sin(z*(1.34+s.mix*.25)+f*2.7+phase)*Math.sin(z*.75+.1)+h*.092*Math.cos(z*2.7+f*3.1+s.tune*.02)+h*.12*(f-.5);
      if(x===-2)c.moveTo(x,y);else c.lineTo(x,y);
    }
    c.strokeStyle=col;c.globalAlpha=.12+.76*f*f;c.lineWidth=.55+f*.42;c.stroke();
  }
  c.globalAlpha=1;
}
function ms(t,i){return '<div class="ms"><button title="Mute" data-toggle="mute" data-track="'+i+'" class="'+(t.mute?'on':'')+'">M</button><button title="Solo" data-toggle="solo" data-track="'+i+'" class="'+(t.solo?'on':'')+'">S</button></div>'}
function bindMS(el){$$('[data-toggle]',el).forEach(b=>b.onclick=e=>{e.stopPropagation();let t=song.tracks[+b.dataset.track];checkpoint();t[b.dataset.toggle]=!t[b.dataset.toggle];commit(false);trackList();if(view==='mix')mixer();updateMix();if(song.tracks.some(t=>t.sound.kind==='plugin'))resync()})}
function trackList(){
  renderTrackTabs();$('count').textContent=song.tracks.length;
  $('tracks').innerHTML=song.tracks.map((t,i)=>'<div tabindex="0" class="track '+(i===idx?'current ':'')+(t.mute?'muted':'')+'" style="--c:'+t.c+'" title="Double-click to rename · Right-click for track options"><div class="tile">'+icon(symbol(t.sound),20)+'</div><div class="labels"><b>'+esc(t.name)+'</b><span>'+esc(t.sound.name)+'</span></div>'+ms(t,i)+'<div class="mini"><div data-level="'+i+'"></div></div></div>').join('');
  $$('.track').forEach((el,i)=>{
    el.onclick=()=>selectTrack(i);el.ondblclick=e=>{if(!e.target.closest('button'))renameTrack()};
    el.oncontextmenu=e=>{e.preventDefault();selectTrack(i);trackMenu(e)};
    el.onkeydown=e=>{if(e.key==='Enter'){selectTrack(i);e.stopPropagation()}};
  });bindMS($('tracks'));
}
function inspector(){
  let t=tr(),s=t.sound,el=$('inspector');el.style.setProperty('--c',t.c);
  let osc=(k,l)=>'<div class="osc"><strong>'+l+'</strong>'+['sine','triangle','sawtooth','square'].map(w=>'<button title="'+w+'" data-wave="'+w+'" data-osc="'+k+'" class="'+(s[k]===w?'on':'')+'">'+icon(w,16)+'</button>').join('')+(k==='wave2'?'<select id="oct" title="Oscillator B octave">'+[-2,-1,0,1,2].map(n=>'<option '+(s.oct===n?'selected':'')+' value="'+n+'">'+(n>0?'+':'')+n+'</option>').join('')+'</select>':'<div style="width:47px;text-align:center;color:#8f98a6;font-size:11px">Oct.</div>')+'</div>';
  let section=(title,body)=>'<div class="sub"><div class="instTitle">'+title+'</div>'+body+'</div>';
  let controls='';
  if(s.kind==='synth')controls=section(s.cat?'Kitten · Oscillators':'Oscillators',osc('wave','A')+osc('wave2','B')+param(t,'mix')+param(t,'tune')+(s.cat?param(t,'glide')+param(t,'purr'):''));
  if(s.kind==='sample')controls=section('Sample playback','<div class="stack"><label>Mode <select id="mode">'+[['shot','Fixed one-shot'],['hit','Pitched one-shot'],['pitch','Pitched · gate'],['loop','Pitched · loop']].map(([k,l])=>'<option '+(s.mode===k?'selected':'')+' value="'+k+'">'+l+'</option>').join('')+'</select></label><label>Root note <select id="root" '+(s.mode==='shot'?'disabled':'')+'>'+Array.from({length:128},(_,p)=>'<option '+(s.root===p?'selected':'')+' value="'+p+'">'+pitch(p)+'</option>').join('')+'</select></label></div>'+param(t,'start')+param(t,'finish')+param(t,'fine'));
  if(s.kind==='font')controls=section('Bank & program','<div class="stack"><p>'+esc(s.bankName)+'</p><button class="line" id="selectPreset">Browse presets</button>'+param(t,'fine')+'</div>');
  if(s.kind==='sample')controls=sampleControls(s,t,section,controls);
  if(s.drums)controls=section('Drum pads',kitInspector(t));else if(s.kind==='kit')controls=section('Drum map','<div class="stack">'+[[36,'Kick'],[38,'Snare'],[42,'Closed hat'],[46,'Open hat']].map(([p,l])=>'<button class="line" data-key="'+p+'">'+icon('play',12)+l+' · '+pitch(p)+'</button>').join('')+'</div>');
  if(s.kind==='plugin'){
    let handle=plugins.get(s.uid);
    controls=section('Plugin controls',instrumentControls(s,handle));
  }
  el.innerHTML='<div class="panelHead"><b>Instrument</b><div class="space"></div><button id="saveVoice" title="Save custom instrument" '+(s.kind==='plugin'?'disabled':'')+'>'+icon('save',16)+'</button><button id="trackOpts" title="Track options">'+icon('more',18)+'</button></div><div class="sub"><div class="patch" id="preview" title="Audition sound"><canvas id="patchArt"></canvas><div class="patchInfo"><span class="tag">'+kindName(s)+'</span><b>'+esc(s.name)+'</b></div><button>'+icon('play',11)+'</button></div><button id="replace">'+icon('swap',16)+'Replace Sound</button></div>'+controls+
  (['sample','synth'].includes(s.kind)?section('Amplitude envelope','<canvas id="env"></canvas><div class="knobs">'+['a','d','s','r'].map(k=>knob(t,k)).join('')+'</div>'):'')+
  section('Filter & effects','<div class="knobs">'+['cut','res','space','delay'].map(k=>knob(t,k)).join('')+'</div>')+section('Channel',param(t,'vol')+param(t,'pan'))+section('Channel effects','<button class="line full" id="effects">'+icon('fx')+'EQ · Drive · Compression</button>');
  bindExtra(s,t);$('trackOpts').onclick=trackMenu;$('saveVoice').onclick=saveInstrument;$('preview').onclick=()=>audition(s,s.kind==='kit'?36:s.root,110,.75);
  $('replace').onclick=()=>s.kind==='kit'?instpacks('drums'):library('samples');bindParams(el,t);
  $$('[data-wave]').forEach(b=>b.onclick=()=>{checkpoint();s[b.dataset.osc]=b.dataset.wave;commit();inspector();audition(s,60,90,.32)});
  $$('[data-key]').forEach(b=>b.onclick=()=>audition(s,+b.dataset.key,110,.4));
  for(let k of ['mode','root','oct'])if($(k))$(k).onchange=e=>{checkpoint();s[k]=k==='mode'?e.target.value:+e.target.value;commit();inspector();audition(s,s.root)};
  if(s.kind==='plugin')bindInstrument(s,t);
  drawEnv();drawPatch();
}
function mixer(){
  let el=$('mixer');el.innerHTML=[...song.tracks,null].map((t,i)=>{
    let v=t?t.vol:song.master;
    return '<div class="strip" style="--c:'+(t?.c||colors[0])+'"><strong>'+esc(t?.name||'Master')+'</strong><div class="tile">'+icon(t?symbol(t.sound):'speaker',18)+'</div>'+(t?knob(t,'pan'):'<div style="height:77px"></div>')+'<div class="fader"><input type="range" min="0" max="1.3" step=".01" value="'+v+'"><div class="vu"><div data-vu="'+i+'"></div></div></div><output>'+format('vol',v)+'</output>'+(t?ms(t,i):'<div style="height:21px"></div>')+'</div>';
  }).join('');
  $$('.strip',el).forEach((strip,i)=>{
    let t=song.tracks[i],input=strip.querySelector('input');
    if(t){bindParams(strip,t);strip.querySelector('.tile').onclick=()=>selectTrack(i)}
    rangeStyle(input);input.oninput=()=>{if(!pending)checkpoint();if(t)t.vol=+input.value;else song.master=+input.value;strip.querySelector(':scope > output').textContent=format('vol',+input.value);rangeStyle(input);masterUI();updateMix()};
    input.onchange=()=>{commit(false);inspector()};
  });bindMS(el);
}
function setView(v){
  if(view!==v&&(v==='mix'||v==='arrange'))rememberTrack();let globalView=view==='mix'||view==='arrange';view=v;let mix=v==='mix',step=v==='steps';$('steps').hidden=!step;$('toolbar').hidden=v!=='roll';$('board').hidden=mix||step;$('mixer').hidden=!mix;$('zoomers').hidden=mix||step;
  $$('[data-view]').forEach(btn=>btn.classList.toggle('on',btn.dataset.view===v));
  if(mix)mixer();else if(step){stepPage=Math.floor(playhead/barSize());steps()}else layout(true);if(globalView)restoreTrack();status();
}
function selectTrack(i){
  if(view==='roll'||view==='steps'){if(i!==idx)goTab(i);return}
  if(i!==idx){idx=i;selected.clear();trackList();inspector();if(view==='roll')centerPitch();if(view==='steps')steps();paint();status()}
}
let bars=new Float32Array(512);
function level(a){if(!a)return 0;a.getFloatTimeDomainData(bars);let f=0;for(let i=0;i<a.fftSize;i++)f=Math.max(Math.abs(bars[i]),f);return clamp(Math.sqrt(f),0,1)}
function masterUI(){
  $('master').value=song.master;rangeStyle($('master'));$('masterText').textContent=format('master',song.master);
}
function meters(){
  let v=level(live?.meter),canvas=$('levels'),ctx=canvas.getContext('2d');ctx.clearRect(0,0,110,16);
  for(let i=0;i<22;i++){ctx.fillStyle=i/22<v?(i<17?'#69edbc':i<20?'#fbd375':'#ff716f'):'#383e47';ctx.fillRect(i*5,3,3.8,10)}
  $$('[data-level]').forEach((e,i)=>{let x=level(live?.buses[i]?.level);e.style.width=x*100+'%';if(view==='mix'){let vu=document.querySelector('[data-vu="'+i+'"]');if(vu)vu.style.height=x*100+'%'}});
  if(view==='mix')$$('[data-vu]').at(-1).style.height=v*100+'%';
}
