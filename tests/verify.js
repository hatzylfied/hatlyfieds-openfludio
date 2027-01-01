(async()=>{
 let results=window.results={};
 const wait=ms=>new Promise(r=>setTimeout(r,ms));
 const check=(name,value)=>{results[name]=!!value;if(!value)throw Error(name)};
 const shot=async name=>{await wait(250);window.shot=name;for(let i=0;i<80&&window.shot;i++)await wait(90)};
 try{
  check('default',liteEdition?!defaultBank:assets.get(defaultBank)?.presets.length);
  check('audioLibrary',liteEdition?!libraryItems.some(x=>x.folder.startsWith('Game - ')):libraryItems.length>500);
  check('drums',(await loadKit(kitPatch(1))).drums);
  await shot('studio');
  grooveLab(); $('patternMix').click(); $('patternFill').click();await shot('groovelab');
  let original=song.tracks.length;
  $('patternAdd').click();for(let i=0;i<80&&$('patternAdd');i++)await wait(80);
  check('grooveInsert',song.tracks.length===original+1&&tr().notes.length>16&&tr().sound.drums);
  check('drumBounce',(await bounce(idx)).slice(44).some(b=>b!==0));
  reset(demoSong());
  if(!liteEdition){let key=await factory('scene-0');check('newGenres',Math.abs(assets.get(key).buffer.duration-8)<.001)}
  let np=tr().notes[0];noteProperties(np);
  for(let [k,v] of [['pan',-70],['cents',24],['ratchet',3],['gate',50],['slide',2],['tone',80],['v',80]]){let el=$('expr-'+k);el.value=v;el.oninput()}
  await shot('expression');$('exprSave').click();
  check('noteProps',np.pan===-70&&np.cents===24&&np.v===80&&[...noteTriggers([np])].length===3);
  reset(demoSong());
  guide(0);await shot('tutorial');closeDialog();
  { const h=await native('pluginFixture'),uid=crypto.randomUUID();h.program=0;plugins.set(uid,h);
   replace({...bank[0],name:h.meta.name,kind:'plugin',uid,program:0,vstFormat:'VST3',cut:19500});
   results.fixture=h.meta;$('vstControls').click();for(let i=0;i<80&&$('vstApply')?.disabled;i++)await wait(50);
   if(!document.querySelector('.vstControl input'))throw new Error('Controls unavailable '+$('dialog').innerText+' '+$('toast').innerText);
   let slider=document.querySelector('.vstControl input');slider.value=.5;slider.dispatchEvent(new Event('input'));
   await shot('plugin');$('vstApply').click();for(let i=0;i<80&&$('vstApply');i++)await wait(50);
   check('pluginValues',tr().sound.vstValues?.[0][1]===.5);await renderPlugin(tr(),clock(song),clock(song).sec(Math.max(1,end(tr())))+2,true);
   let peak=renders.get(uid).buffer.getChannelData(0).reduce((a,b)=>Math.max(a,Math.abs(b)),0);check('vst3',peak>0&&peak<=.5);reset(demoSong()) }
  
  $('findAction').click();$('findText').value='channel rack';$('findText').oninput();$('actionList').firstChild.click();
  let before=tr().notes.length,cell=document.querySelector('[data-hitstep]');
  cell.click();check('toggle',Math.abs(before-tr().notes.length)===1);
  cell.click();check('restore',before===tr().notes.length);
  await shot('channels');$('rackCopy').click();check('repeat',tr().notes.length>before);$('rackDone').click();
  effects();$('fxPreset').selectedIndex=1;$('fxPreset').dispatchEvent(new Event('change'));
  check('preset',tr().fx.low===3);
  for(let key of ['panLane','sweepLane']){
   $('ofLane').value=key;$('ofLane').dispatchEvent(new Event('change'));$('fadeIn').click();check(key,tr()[key].length===2)
  }
  $('fxClose').click();
  let project=await unpack(JSON.parse(JSON.stringify(projectData())));check('reopen',project.tracks[0].sweepLane[1].v===1);
  let audioData=await bounce(0);check('wav',audioData.length>10000&&audioData.slice(44).some(b=>b));
  check('midi',midiWrite(song).length>50);
  $('plugins').click();await wait(850);check('pluginBrowser',!!$('dllResults')&&!$('dllResults').textContent.includes('Reading DLL'));
  closeDialog();styleDialog();await shot("settings");document.querySelector('[data-theme-choice="ocean"]').click();check('theme',prefs.theme==='ocean');$('resetTheme').click();closeDialog();
  reset(demoSong());let t=tr(),key=t.tabId,n=t.notes.length;
  document.querySelector('.trackTab').children[1].click();await wait(1700);
  let w=floating.get(key);check('float',!!w&&!w.closed&&tr()!==t);
  let d=w.document,c=d.querySelector('canvas'),bs=d.querySelectorAll('header button');
  d.getElementById('muteFloat').click();check('mute',t.mute);d.getElementById('muteFloat').click();
  d.getElementById('fitFloat').click();d.getElementById('pinFloat').click();await wait(80);
  check('pin',d.getElementById('pinFloat').classList.contains('on'));
  c.onpointerdown({offsetX:125,offsetY:36,button:0,pointerId:1});c.onlostpointercapture();check('edit',t.notes.length===n+1);
  bs[1].click();check('undo',song.tracks[0].notes.length===n);bs[2].click();check('redo',song.tracks[0].notes.length===n+1);
  await native('tile');bs[5].click();await wait(500);check('dock',tr().tabId===key&&w.closed);
  results.complete=true;
 }catch(e){results.error=e.stack}finally{window.done=true}
})()
