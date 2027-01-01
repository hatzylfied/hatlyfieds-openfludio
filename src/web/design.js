'use strict';
// A single toolbar shared by the full and sample-free builds.
function designWire(){
 const quick=document.createElement('nav');
 quick.id='ofBar';quick.setAttribute('aria-label','Main menu');
 const entries={
  File:btn=>$('file').onclick({currentTarget:btn}),
  Edit:btn=>menu(btn,[
   ['Undo','undo',()=>$('undo').click(),'Ctrl Z'],['Redo','redo',()=>$('redo').click(),'Ctrl Y'],null,
   ['Rename track','pen',renameTrack],['Track color','mix',trackColor],
   ['Select all notes','select',()=>{setView('roll');selected=new Set(tr().notes);paint();status()},'Ctrl A'],
   ['Duplicate notes','duplicate',duplicate,'Ctrl D'],['Quantize notes','quantize',quantize,'Q'],
   ['Note properties','mix',()=>{setView('roll');$('noteProps')?.click()},'Alt Enter'],
   ['Piano roll tools','piano',toolDialog]
  ]),
  Add:btn=>menu(btn,[
   ['Instrument track','piano',addTrack,'Ctrl T'],['Drum kit','drum',()=>instpacks('drums',true)],
   ['Audio track','wave',addAudio],['Groove Lab','arrange',grooveLab],null,
   ['Create instrument','plus',createVoice],['Import SoundFont','library',()=>pick('font')],
   ['Slice audio','split',sliceFile],['Plugins','plug',()=>library('plugins'),'F8']
  ]),
  View:btn=>menu(btn,[
   ['Arrangement','arrange',()=>setView('arrange'),'F5'],['Channel rack','drum',channelRack,'F6'],
   ['Piano roll','piano',()=>setView('roll'),'F7'],['Steps','select',()=>setView('steps')],
   ['Mixer','mix',()=>setView('mix'),'F9'],null,
   ['Track list','left',()=>$('collapse').click()],['Instrument panel','panel',()=>$('expand').click()],
   ['Focus editor','fit',()=>deskLayout(false,false)],['Restore panels','panel',()=>deskLayout(true,true)]
  ]),
  Tools:btn=>menu(btn,[
   ['Search commands','search',actionSearch,'Ctrl K'],['Channel effects','fx',effects],
   ['Tap tempo','metro',tapTempoDialog],['Groove Lab','drum',grooveLab],null,
   ['Style and layout','panel',()=>styleDialog(),'Ctrl ,'],['Interface sounds','speaker',()=>styleDialog('sound')],
   ['MIDI and plugins','keyboard',()=>styleDialog('input')],['Release held keys','stop',allKeysOff]
  ]),
  Window:btn=>$('desk').onclick({currentTarget:btn}),
  Help:btn=>menu(btn,[
   ['Project hub','folder',welcome],['Guided tour','play',()=>$('guide').click(),'F1'],
   ['Shortcuts','keyboard',help,'?'],['Search actions','search',actionSearch,'Ctrl K']
  ])
 };
 quick.innerHTML=Object.keys(entries).map(k=>'<button data-quick="'+k+'" aria-haspopup="menu">'+k+'</button>').join('')+
  '<div class="space"></div><span class="ofEdition">'+(liteEdition?'LITE':'FULL')+'</span><button id="ofAudio" title="Audio status and MIDI preferences"><i></i><span>Ready</span></button>';
 document.querySelector('header').before(quick);
 let current;
 const buttons=$$('[data-quick]',quick);
 function show(btn){
  current=btn;
  entries[btn.dataset.quick](btn);
  buttons.forEach(el=>{el.classList.toggle('on',el===btn);el.setAttribute('aria-expanded',String(el===btn))});
 }
 for(const btn of buttons){
  btn.onclick=()=>show(btn);
  btn.onpointerenter=()=>{if(current&&!$('menu').hidden&&current!==btn)show(btn)};
 }
 $('menu').setAttribute('role','menu');
 new MutationObserver(()=>{
  if($('menu').hidden&&current){
   current.classList.remove('on');current.setAttribute('aria-expanded','false');current=null
  }else if(!$('menu').hidden){
   $$('button',$('menu')).forEach(b=>b.setAttribute('role','menuitem'))
  }
 }).observe($('menu'),{attributes:true,attributeFilter:['hidden'],childList:true});
 $('ofAudio').onclick=()=>styleDialog('input');
 $('styles').onclick=()=>styleDialog();
 let styleText=$('styles').querySelector('span');
 if(styleText)styleText.textContent='Settings';
 $('styles').title='Settings · Ctrl + ,';
 $('guide').title='Guided tour · F1';
 $('startHere').title='Project hub · New, open, import and learn';
 $('bpm').title='Tempo · Double-click to tap a tempo';
 $('bpm').ondblclick=tapTempoDialog;
 $('toast').setAttribute('role','status');
 $('dialog').setAttribute('role','dialog');$('dialog').setAttribute('aria-modal','true');
 const opener=()=>document.activeElement?.closest('[data-quick]')||current;
 function menuKeys(e){
  let key=e.key,opts=$$('button',$('menu')),index=opts.indexOf(document.activeElement);
  if(key==='Escape'){$('menu').hidden=true;current?.focus();return true}
  if((key==='ArrowLeft'||key==='ArrowRight')&&opener()){
   let next=(buttons.indexOf(opener())+(key==='ArrowRight'?1:-1)+buttons.length)%buttons.length;
   show(buttons[next]);$('menu').firstElementChild?.focus();return true
  }
  if(key==='ArrowDown'||key==='ArrowUp'){
   let n=index===-1?(key==='ArrowDown'?0:opts.length-1):(index+(key==='ArrowDown'?1:-1)+opts.length)%opts.length;
   opts[n]?.focus();return true
  }
  if(key==='Home'||key==='End'){opts[key==='Home'?0:opts.length-1]?.focus();return true}
  if(key==='Enter'||key===' '){(opts[index]||opts[0])?.click();return true}
  if(key==='Tab')$('menu').hidden=true;
  return false
 }
 document.addEventListener('keydown',e=>{
  if(e.defaultPrevented)return;
  if(!$('menu').hidden&&menuKeys(e)){e.preventDefault();e.stopImmediatePropagation();return}
  if(!$('overlay').hidden){
   if(e.key==='Tab'){
    const items=$$('button:not(:disabled),input:not(:disabled),select:not(:disabled),textarea:not(:disabled),[tabindex="0"]',$('dialog')).filter(node=>node.getClientRects().length);
    if(items.length&&(!items.includes(document.activeElement)||document.activeElement===(e.shiftKey?items[0]:items.at(-1)))){
     e.preventDefault();(e.shiftKey?items.at(-1):items[0]).focus()
    }
   }
   return
  }
  if(e.key==='F1'||e.key==='F10'||(e.ctrlKey&&e.key===',')){
   e.preventDefault();e.stopImmediatePropagation();
   $('menu').hidden=true;
   if(e.key==='F1')$('guide').click();
   else if(e.key==='F10'){if(prefs.showBar)show(buttons[0]);else $('file').click();$('menu').firstElementChild?.focus()}
   else styleDialog()
  }
 },true);
 const cssMotion=window.matchMedia('(prefers-reduced-motion: reduce)');
 const animated=()=>prefs.motion&&!cssMotion.matches;
 // Keep the program fully available during first launch. Returning users resume the tour from the footer.
 try{
  let chapter=Number(localStorage.getItem('of.tour'));
  if(Number.isInteger(chapter)&&chapter>0&&chapter<tourLessons().length){
   $('guide').onclick=()=>guide(chapter);
   $('guide').innerHTML=icon('play',12)+'Tour '+(chapter+1)+' / '+tourLessons().length;
  }
  if(!localStorage.getItem('of.visited')){
   $('guide').innerHTML=icon('play',12)+'New here? Take the tour';
   $('guide').classList.add('ofIntro');
   function finishWelcome(){
    localStorage.setItem('of.visited','1');
    $('guide').classList.remove('ofIntro');
    if($('guide').textContent.includes('New here'))$('guide').innerHTML=icon('play',12)+'First steps';
   }
   $('guide').addEventListener('click',finishWelcome,{once:true});
   setTimeout(finishWelcome,24000)
  }
 }catch{}
 new MutationObserver(()=>{
  let title=$('dialog').querySelector('.libHead h2');
  if(title)$('dialog').setAttribute('aria-label',title.textContent);
  if(!$('overlay').hidden&&animated())$('dialog').animate([{opacity:.55,transform:'translateY(4px)'},{opacity:1,transform:'translateY(0)'}],{duration:135,easing:'ease-out'})
 }).observe($('dialog'),{childList:true});
 const scope=document.createElement('button');
 scope.id='ofScope';scope.innerHTML='<canvas width="248" height="62" aria-hidden="true"></canvas>';
 document.querySelector('.readout').after(scope);
 scope.onclick=()=>{prefs.scope=prefs.scope==='wave'?'bars':'wave';applyLook(false);drawOutput(true)};
 let c=scope.firstChild.getContext('2d'),samples=new Float32Array(512),spectrum=new Uint8Array(256);
 let prior='',lastFrame=0,buf=scope.firstChild;
 const status=$('ofAudio').querySelector('span');
 function drawOutput(force=false){
  let loud=playing&&live?.meter;
  let label=recording?'Recording':loud?'Playing':ac?.sampleRate?+(ac.sampleRate/1000).toFixed(1)+' kHz':'Ready';
  if(status.textContent!==label)status.textContent=label;
  let key=[prefs.theme,prefs.accent,prefs.scope,!!loud,recording,animated()].join('|');
  let change=prior!==key;
  if(change){
   document.documentElement.classList.toggle('ofPlaying',!!loud);
   document.documentElement.classList.toggle('ofRecording',recording);
   scope.title=prefs.scope==='wave'?'Master waveform · Click for spectrum':'Master spectrum · Click for waveform';
   prior=key
  }
  if(prefs.scope==='off'||(!change&&!force&&(!loud||!animated())))return;
  c.clearRect(0,0,buf.width,buf.height);
  c.fillStyle=prefs.accent;c.strokeStyle=prefs.accent;c.lineWidth=2;
  c.globalAlpha=.16;
  for(let i=8;i<248;i+=16)c.fillRect(i,0,1,62);
  for(let y=7;y<62;y+=12)c.fillRect(0,y,248,1);
  c.globalAlpha=1;
  if(!loud||!animated()){
   c.globalAlpha=.6;c.fillRect(0,30,248,2);c.globalAlpha=1;return
  }
  if(prefs.scope==='bars'){
   loud.getByteFrequencyData(spectrum);
   for(let i=0;i<31;i++){
    let first=Math.floor(i*i*.25),stop=Math.max(first+1,Math.floor((i+1)**2*.25)),peak=0;
    for(let k=first;k<stop;k++)peak=Math.max(peak,spectrum[k]);
    let h=Math.max(2,peak*60/255);c.fillRect(8*i,62-h,6,h)
   }
  }else{
   loud.getFloatTimeDomainData(samples);c.beginPath();
   for(let i=0;i<248;i++){let y=31+clamp(samples[i*2]*54,-30,30);if(!i)c.moveTo(i,y);else c.lineTo(i,y)}
   c.stroke()
  }
 }
 function updateOutput(t){
  if(t-lastFrame>(playing&&animated()?34:190)){
   lastFrame=t;drawOutput()
  }
  requestAnimationFrame(updateOutput)
 }
 requestAnimationFrame(updateOutput);
}
function tapTempoDialog(){
 let times=[],bpm=0;
 dialog('Tap tempo','<section class="ofTap"><button id="ofTapPad" aria-label="Tap to the beat"><small>BEATS PER MINUTE</small><b>—</b><span>Tap here or press Space</span></button><div id="ofTapHelp">Tap four times for a steady estimate.</div></section><div class="libfoot"><button id="ofTapReset">Reset</button><div class="space"></div><button id="ofTapUse" disabled class="primary">Set project tempo</button></div>');
 const btn=$('ofTapPad'),use=$('ofTapUse'),value=btn.querySelector('b');
 function resetTaps(){times=[];value.textContent='—';use.disabled=true;$('ofTapHelp').textContent='Tap four times for a steady estimate.'}
 $('ofTapReset').onclick=resetTaps;
 btn.onclick=()=>{
  const t=performance.now();
  if(times.length&&t-times.at(-1)>5000)resetTaps();
  if(times.length&&t-times.at(-1)<120)return;
  times.push(t);if(times.length>12)times.shift();
  if(times.length>=2){
   bpm=clamp(Math.round(600000*(times.length-1)/(t-times[0]))/10,10,500);
   value.textContent=bpm;use.disabled=false
  }
  $('ofTapHelp').textContent=times.length===1?'Tap again to get a tempo.':times.length+' taps · Press Reset to start over.'
 };
 use.onclick=()=>{if(!bpm)return;closeDialog();$('bpm').value=bpm;$('bpm').dispatchEvent(new Event('change'));toast('Tempo set to '+bpm+' BPM')};
 btn.focus()
}
