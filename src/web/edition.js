'use strict';
const liteEdition=new URLSearchParams(location.search).get('lite')==='1';
function editionWire(){
 $('grooveLab').onclick=()=>grooveLab();
 if(!liteEdition)return;
 document.documentElement.dataset.edition='lite';
 $('gameSounds').hidden=true;$('packs').hidden=true;
 $('startHere').querySelector('small').textContent='Lite · Start here';
 for(let item of Object.values(drumLibrary))item.pack='Synth percussion';
 drumKits.forEach((kit,i)=>{kit[0]=['Pulse','Sub','Rattle','Snap','Strut','Stadium','Bounce','Brush','Carnival','Bits'][i]+' · Synth';kit[1]='Generated percussion'});
}
// Build a small one-shot when a Lite pad is first used. Nothing is sampled from disk.
function synthHit(file){
 if(drumCache.has(file))return drumCache.get(file);
 let state=2166136261;
 for(let c of file)state=Math.imul(state^c.charCodeAt(0),16777619)>>>0;
 const rand=()=>((state=Math.imul(state,1664525)+1013904223>>>0)/4294967296);
 let meta=Object.values(drumLibrary).find(h=>Object.values(h.layers).includes(file));
 const name=file+' '+(meta?.type||''),kick=/kick|808/i.test(name),snare=/snare|rim|side-stick/i.test(name),clap=/clap|snap/i.test(name),hat=/hat|shaker|tambour/i.test(name),metal=/ride|cymbal|crash|china/i.test(name);
 const rate=44100,bass=/808/.test(file),dur=(kick?bass?1.1:.48:snare?.32:clap?.25:hat?/open/i.test(name)?.47:.105:metal?1.25:.37)*(.83+rand()*.32);
 const freq=kick?43+rand()*22:snare?148+rand()*104:hat||metal?265+rand()*280:105+rand()*400;
 const b=audio().createBuffer(1,Math.ceil(dur*rate),rate),x=b.getChannelData(0);
 let a=0,prev=0,low=0;
 for(let i=0;i<x.length;i++){
  const t=i/rate,n=rand()*2-1,hp=n-prev;prev=n;low+=.33*(n-low);
  a+=Math.PI*2*freq*(1+(kick?4.7:snare?.42:.13)*Math.exp(-t*(kick?65:95)))/rate;
  let y=kick?Math.tanh(1.8*Math.sin(a))+.15*n*Math.exp(-t*140):
    snare?.64*Math.sin(a)*Math.exp(-t*21)+.76*(n-low):
    clap?(n-low)*(t<.037?.25+1.5*Math.exp(-(t%.012)*240):.77):
    hat||metal?.46*hp+.18*(Math.sign(Math.sin(a*7.21))+Math.sign(Math.sin(a*12.47))+Math.sin(a*4.4)):
    .74*Math.sin(a)+.21*Math.sin(a*1.58)+.16*n*Math.exp(-t*65);
  x[i]=y*Math.min(1,t*2600)*Math.exp(-(bass?4.7:6.5)*t/dur)*Math.min(1,(dur-t)*500)
 }
 let entry={buffer:b,level:hat||metal?.49:.84};drumCache.set(file,entry);return entry
}
