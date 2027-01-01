'use strict';
window.errors=[];addEventListener('error',e=>errors.push(e.message+' '+e.filename+':'+e.lineno));addEventListener('unhandledrejection',e=>errors.push(String(e.reason)));
const $=id=>document.getElementById(id),$$=(s,p=document)=>[...p.querySelectorAll(s)];
const shapes={
  down:'M6 9l6 6 6-6',right:'M9 6l6 6-6 6',undo:'M9 5L3 11l6 6M4 11h11a6 6 0 016 6v2',redo:'M15 5l6 6-6 6M20 11H9a6 6 0 00-6 6v2',
  play:'M6 4Q6 2 8 3L21 11Q22 12 21 13L8 21Q6 22 6 20Z',pause:'M6 4h4v16H6zM14 4h4v16h-4z',stop:'M5 5h14v14H5z',record:'M20 12a8 8 0 11-16 0 8 8 0 1116 0',back:'M5 5v14M19 5L8 12l11 7z',
  loop:'M16 2l4 4-4 4M20 6H8a5 5 0 00-5 5M8 22l-4-4 4-4M4 18h12a5 5 0 005-5',
  metro:'M4 20l5-17h5l5 17zM9 16l11-12M6 15h11',
  import:'M12 3v12m-5-5 5 5 5-5M4 14v6h16v-6',export:'M12 15V3m-5 5 5-5 5 5M4 14v6h16v-6',
  save:'M4 3h12l5 5v13H3V3zM7 3v6h9V3M7 21v-8h10v8',plus:'M4 12h16M12 4v16',minus:'M4 12h16',
  piano:'M2 5h20v14H2zM7 5v14M12 5v14M17 5v14M6 5h2v7H6zM16 5h2v7h-2z',
  arrange:'M3 4h12v4H3zM8 10h13v4H8zM3 16h8v4H3z',mix:'M5 3v9m0 5v4M3 12h4v5H3zM12 3v3m0 5v10M10 6h4v5h-4zM19 3v11m0 5v2M17 14h4v5h-4z',
  pen:'M4 15L16 3q1-1 2 0l3 3q1 1 0 2L9 20l-6 1zM14 5l5 5',select:'M3 8V3h5m8 0h5v5M3 12v1m0 3v5h5m4-18h1m8 9v1m-9 8h1m3 0h5v-5',
  erase:'M3 13L14 2l8 8-11 11H8l-5-5q-1-2 0-3M8 8l8 8m-7 5h12',split:'M5 5a3 3 0 110 6 3 3 0 110-6M5 15a3 3 0 110 6 3 3 0 110-6M8 9l13 11M8 16L21 4',
  duplicate:'M8 8h13v13H8zM4 16H3V3h13v1M11 14.5h7m-3.5-3.5v7',
  quantize:'M4 4v16M20 4v16M9 6v5h8V6zM8 15h5v3H8z',ghost:'M4 21V10a8 8 0 0116 0v11l-4-3-4 3-4-3zM9 10v2m6-2v2',
  magnet:'M4 4h5v10a3 3 0 006 0V4h5v10a8 8 0 01-16 0zM4 9h5m6 0h5',fit:'M9 3H3v6m12-6h6v6M3 15v6h6m12-6v6h-6',
  panel:'M3 4h18v16H3zM15 4v16',left:'M3 4h18v16H3zM9 4v16',library:'M4 4v16M9 4v16m5-15 6 14',
  plug:'M7 3v6m10-6v6M5 9h14v3a7 7 0 01-14 0zM12 19v3',keyboard:'M2 5h20v14H2zM6 9h.1m3.9 0h.1m3.9 0h.1m3.9 0h.1M6 12h.1m3.9 0h.1m3.9 0h.1m3.9 0h.1M8 15h8',
  speaker:'M3 9h4l5-5v16l-5-5H3zM16 8a6 6 0 010 8M19 5a10 10 0 010 14',
  wave:'M3 10v4m4-8v12m5-15v18m5-14v10m4-7v4',
  pad:'M3 10C7-5 13 27 21 9M3 16C7 1 13 33 21 15',
  bass:'M3 13c6-26 12 26 18 0',drum:'M3 10c0-5 18-5 18 0s-18 5-18 0zm0 0v7c0 5 18 5 18 0v-7M8 14v6m8-6v6M9 10l10-8',
  pluck:'M3 15h5V9h5V4h7M8 20h6v-6h7',swap:'M3 7h17m-4-4 4 4-4 4M21 17H4m4-4-4 4 4 4',
  close:'M5 5l14 14m0-14L5 19', more:'M5 12h.1m6.9 0h.1m6.9 0h.1',folder:'M2 5h7l3 3h10v12H2z',search:'M18 10a7.5 7.5 0 11-15 0 7.5 7.5 0 1115 0M16 16l5 5',trash:'M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7m4-7v7',
  sine:'M2 12C5-5 9 2 12 12s8 17 10 0',triangle:'M2 12l5-8 10 16 5-8',square:'M2 12V5h10v14h10v-7',sawtooth:'M2 19L12 4v15L22 4v15',check:'M4 12l5 5L20 6',fx:'M4 18h3l4-13h4M5 11h7m2 0 7 9m-7 0 7-9',file:'M5 3h9l5 5v13H5zM14 3v6h5'
};
function icon(k,size=17){return '<svg aria-hidden="true" width="'+size+'" height="'+size+'" viewBox="0 0 24 24" fill="'+(['play','stop','record','pause'].includes(k)?'currentColor':'none')+'" stroke="currentColor" stroke-width="'+(k==='more'?4:1.75)+'" stroke-linecap="round" stroke-linejoin="round"><path d="'+shapes[k]+'"/></svg>'}
function esc(s){return String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}
