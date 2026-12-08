const ENV = require('./_env.js');
// v1.55: place names (GeoNames) on the map, PDF maps and as flight-plan points (staff 8 Dec)
const { chromium } = require(ENV.PW);
(async()=>{const b=await chromium.launch({executablePath:ENV.CHROME,args:['--no-sandbox']});const page=await (await b.newContext({viewport:{width:1300,height:900}})).newPage();const errs=[];
page.on('pageerror',e=>errs.push('PAGEERR '+e.message));
await page.route('**/*',r=>{const u=r.request().url(); if(u.includes('leaflet.min.js'))return r.fulfill({path:ENV.LMOCK}); if(u.startsWith(ENV.BASE))return r.continue(); return r.abort();});
await page.goto(ENV.BASE+'/index.html#staff'); await page.waitForTimeout(1200); const fail=[];
const r=await page.evaluate(async()=>{ const o={f:[]}; await APP.navInit(); await APP.placesInit(); o.n=APP.PLACES.length;
  if(o.n<10000) o.f.push('places '+o.n); const sp=APP.placeSearch('Spres',[45.7,12.3]); if(!sp.length||sp[0].n!=='Spresiano') o.f.push('search '+sp.map(p=>p.n));
  if(APP.PLACES[0].n!=='Roma') o.f.push('Italian names '+APP.PLACES[0].n);
  // labels drawn only when switched on, fewer when zoomed out
  APP.S.custom=[]; APP.setTheatre('NE'); APP.S.resMode='auto'; APP.setEvents(['AEW','ID']); APP.generateGeneric(); APP.S.roster={pilots:[],controllers:[]}; APP.parseLines('2x EF-2000\n1x C-27J'); APP.tailor(); APP.renderAll();
  const L0=window.L, f0=L0.marker; let n=0; L0.marker=function(){ n++; return f0.apply(this,arguments); };
  APP.S.placesOn=false; n=0; APP.drawPlaces(); o.off=n; APP.S.placesOn=true; n=0; APP.drawPlaces(); o.on=n; L0.marker=f0;
  if(o.off!==0||o.on<1) o.f.push('labels '+o.off+'/'+o.on);
  // v1.57: drag & drop of the route snaps to a place shown on the map (nearer than any navigation point); names off: not
  { const q=APP.PLSHOWN.find(x=>!APP.navNear(x.pos,1)); if(!q) o.f.push('no shown place'); else { const at=[q.pos[0]+0.002,q.pos[1]+0.002], a=APP.snapPt(at,3); if(a.k!=='P'||a.name!==APP.plPt(q).name) o.f.push('snap to place '+JSON.stringify(a));
    APP.S.placesOn=false; const b=APP.snapPt(at,3); if(b.k==='P') o.f.push('snap with names off '+b.name); APP.S.placesOn=true; } }
  // flight plan: search buttons, VFR name / IFR coordinates, paste
  const f=APP.S.t.flights[0]; APP.TAB='fpl'; APP.S.fplSel=f.id; APP.renderAll();
  APP.fplPasteApply(f,'(FPL-TEST1-VM\n-2EUFI/M-SDFGRY/S\n-LIPS1000\n-N0120VFR PAESE CASTELFRANCO VENETO\n-LIPS0100)'); const R=APP.routeOf(f); o.pts=R.pts.map(p=>p.k+':'+p.name);
  if(!R.pts.some(p=>p.k==='P'&&p.name==='PAESE')||!R.pts.some(p=>/CASTELFRANCO VENETO/.test(p.name))) o.f.push('paste places '+o.pts);
  APP.routeInsertAt(f,APP.plPt(APP.placeSearch('Istrana')[0]),1); let P=APP.fplBuild(f); if(!/ PAESE ISTRANA CASTELFRANCO VENETO/.test(P.out.f15)) /* the VRP of the same place is written by its place name */ o.f.push('VFR names '+P.out.f15);
  APP.fplPasteApply(f,'(FPL-TEST1-IM\n-2EUFI/M-SDFGRY/S\n-LIPS1000\n-N0420F150 PAESE\n-LIPS0100)'); APP.routeInsertAt(f,{id:'',name:'4530N01230E',pos:[45.5,12.5],k:''},1); P=APP.fplBuild(f); if(/PAESE/.test(P.out.f15)||!/\d{4}N\d{5}E/.test(P.out.f15)) o.f.push('IFR coordinates '+P.out.f15);
  return o; });
fail.push(...r.f); console.log(JSON.stringify({n:r.n,on:r.on,pts:r.pts}));
// point search shows places; style window switch
await page.evaluate(()=>{ APP.TAB='fpl'; APP.renderAll(); }); const fid=await page.evaluate(()=>APP.S.fplSel);
const sr=await page.evaluate(id=>{ const i=document.querySelector(`[data-fplq="${id}"]`); i.value='Trevign'; i.dispatchEvent(new Event('input',{bubbles:true})); return document.getElementById('fplres-'+id).innerHTML; },fid);
if(!new RegExp(fid+'\\|l\\|').test(sr)) fail.push('place not offered by the point search '+sr.slice(0,200));
// PDF / slide map with the names
const im=await page.evaluate(async()=>{ APP.S.placesOn=true; try { const u=await APP.renderMap('brief',{light:true}); return typeof u==='string'?u.length:(u?1:0); } catch(e) { return 'ERR '+e.message; } }); if(typeof im!=='number'||!im) fail.push('renderMap with places '+im);
if(errs.length) fail.push(...errs);
console.log(fail.length?'"err": '+fail.join(' | '):'checks ok'); console.log(errs.join('\n')||'no errors'); await b.close();})();
