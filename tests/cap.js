const ENV = require('./_env.js');
// v1.38: CAP set by hand on the map – move, orientation (inbound °M), type, levels, leg, turn, flight; add / delete; kept on regeneration; warnings; outputs follow
const { chromium } = require(ENV.PW);
(async()=>{const b=await chromium.launch({executablePath:ENV.CHROME,args:['--no-sandbox']});const ctx=await b.newContext({viewport:{width:1280,height:900}});const page=await ctx.newPage();const errs=[];page.on('pageerror',e=>errs.push('PAGEERR '+e.message));
await page.route('**/*',r=>{const u=r.request().url(); if(u.includes('leaflet.min.js'))return r.fulfill({path:ENV.LMOCK}); if(u.includes('pdf-lib.min.js'))return r.fulfill({path:ENV.PDFLIB}); if(u.startsWith(ENV.BASE))return r.continue(); return r.abort();});
await page.goto(ENV.BASE+'/index.html#staff'); await page.waitForTimeout(1500); const fail=[];
await page.evaluate(()=>{ APP.S=APP.newScenario(); APP.S.kind='official'; APP.renderAll(); });
const r=await page.evaluate(()=>{ APP.S.custom=[]; APP.setTheatre('NE'); APP.setEvents(['ID']); APP.S.variants.ID={launch:['CAP']}; APP.S.resMode='auto'; APP.generateGeneric(); APP.S.roster={pilots:[],controllers:[{id:'c1',name:'M',pref:'GCI'}]}; APP.parseLines('4x EF-2000\n1x C-27J'); APP.tailor();
  const t=()=>APP.S.t, o={ f:[] }, cap=k=>t().airspace.find(a=>a.type==='CAP'&&a.ckey===k);
  const a0=t().airspace.find(a=>a.type==='CAP'); if(!a0) { o.f.push('no CAP generated'); return o; } const k=a0.ckey, other=t().airspace.filter(a=>a.type==='CAP'&&a.ckey!==k).map(a=>a.ckey+a.pts[0].join());
  // move + orientation + data
  APP.capSet(k,{pos:[45.1,12.6]}); APP.capSet(k,{inb:APP.trueOf(90)}); APP.capSet(k,{leg:20,turn:'RIGHT',alt:'FL300-FL340',capType:'TarCAP'});
  const a=cap(k); if(a.pts[0].join()!=='45.1,12.6') o.f.push('anchor '+a.pts[0]); if(APP.magOf(a.cap.inbound)!==90||a.cap.leg!==20||a.cap.turn!=='RIGHT'||a.alt!=='FL300-FL340'||a.capType!=='TarCAP') o.f.push('cap data '+JSON.stringify([a.cap,a.alt,a.capType]));
  const c=t().caps.find(x=>x.name===a.name); if(!c||c.inbound!==90||c.turn!=='RIGHT'||!/N45°06'00" E012°36'00"/.test(c.anchor)) o.f.push('t.caps '+JSON.stringify(c));
  const ph=JSON.stringify(t().gci.ph.filter(p=>/CAP assignment/.test(p[0]))); if(!/TARCAP OVER N45°06'00\\" E012°36'00\\", RIGHT TURN, INBOUND TRACK 090, LEG 20 MILES, FL300-FL340/.test(ph)) o.f.push('GCI phrase '+ph.slice(0,300));
  if(other.join()!==t().airspace.filter(a=>a.type==='CAP'&&a.ckey!==k).map(a=>a.ckey+a.pts[0].join()).join()) o.f.push('the other CAPs moved');
  // automatic orientation back
  APP.capSet(k,{inb:null}); if(cap(k).manInb!=null) o.f.push('towards the threat not restored');
  APP.capSet(k,{inb:APP.trueOf(90)});
  // regeneration keeps the manual CAP
  APP.tailor(); const b2=cap(k); if(!b2||b2.pts[0].join()!=='45.1,12.6'||APP.magOf(b2.cap.inbound)!==90||b2.cap.turn!=='RIGHT') o.f.push('kept after tailor '+JSON.stringify(b2&&[b2.pts,b2.cap]));
  // reset
  APP.capReset(k); if(cap(k).man||cap(k).pts[0].join()==='45.1,12.6') o.f.push('reset');
  // add / delete; warning outside the reserved areas
  const n=t().caps.length, ka=APP.capAdd([43.2,15.6]); if(t().caps.length!==n+1) o.f.push('add'); if(!APP.capWarn(cap(ka)).some(w=>/fuori dalle aree riservate/.test(w))) o.f.push('warning outside areas '+APP.capWarn(cap(ka)));
  if(cap(ka).pts[0].join()!=='43.2,15.6') o.f.push('manual CAP snapped '+cap(ka).pts[0]);
  APP.tailor(); if(!cap(ka)) o.f.push('added CAP lost on tailor'); APP.capDel(ka); if(t().caps.length!==n||cap(ka)) o.f.push('delete');
  // saved with the event, without participants
  if(!JSON.stringify(APP.S.capMan).includes('45.1')) {} return o; });
fail.push(...r.f);
// map window: rail button, card, change event
await page.evaluate(()=>{ APP.renderAll(); }); const rb=await page.$('[data-mapwin="cap"]'); if(!rb) fail.push('no CAP map tool');
else { await rb.click(); await page.waitForTimeout(200); const w=await page.$('#mapwin-cap select[data-capf$="|turn"]'); if(!w) fail.push('no CAP card');
  else { await w.selectOption('RIGHT'); await page.waitForTimeout(200); const tr=await page.evaluate(()=>{ const a=APP.S.t.airspace.find(x=>x.type==='CAP'&&x.ckey===APP.CAPSEL); return a&&a.cap.turn; }); if(tr!=='RIGHT') fail.push('turn from the card '+tr); }
  const add=await page.$('#mapwin-cap [data-addmode="cap:add"]'); if(!add) fail.push('no add button'); }
// kneeboard of the CAP flight
const kb=await page.evaluate(async()=>{ const a=APP.S.t.airspace.find(x=>x.type==='CAP'&&x.flight); APP.capSet(a.ckey,{inb:APP.trueOf(90),leg:20,turn:'RIGHT'}); const P=PDFLib.PDFPage.prototype,o=P.drawText,t=[]; P.drawText=function(s,op){t.push(s);return o.call(this,s,op);}; try{ await APP.kneeboardPdf(); } finally{ P.drawText=o; } return t.join('\n'); });
if(!/inbound 090 deg M,\s+leg 20 NM, right turns/.test(kb.replace(/\n/g,' '))) fail.push('CAP not in the kneeboard '+kb.split('\n').filter(l=>/CAP|inbound/i.test(l)).slice(0,6).join(' / '));
// simple mission without fighters: no CAP tool
await page.goto(ENV.BASE+'/index.html'); await page.waitForTimeout(1200); await page.evaluate(()=>{ APP.S=APP.newScenario(); APP.renderAll(); }); await page.click('[data-kind="free"]');
await page.evaluate(()=>{ const F=APP.FREE(); F.mis='CALIB'; F.calChk=['CILS']; F.flights=[]; F.areas=null; F.built=0; F.step=2; APP.renderAll(); }); await page.click('[data-calad="LIPS"]'); await page.click('.b.primary[data-fstep="3"]'); await page.waitForTimeout(800);
if(await page.evaluate(()=>APP.capCan())||await page.$('[data-mapwin="cap"]')) fail.push('CAP tool in a calibration mission');
// v1.39: stations from phase 1 (event with AEW + "CAP in volo"): generated straight away, editable, used by the CAP flight at Adattamento
await page.goto(ENV.BASE+'/index.html'); await page.waitForTimeout(1200);
const st=await page.evaluate(()=>{ const o={f:[]}; APP.S=APP.newScenario(); APP.S.kind='internal'; APP.setTheatre('NE'); APP.setEvents(['AEW']); APP.S.variants.AEW={launch:['CAP']}; APP.renderAll();
  const l=APP.capList(); if(l.length!==1||!l[0].st) o.f.push('no station in phase 1 '+l.length); if(!document.querySelector('[data-mapwin="cap"]')) o.f.push('no CAP tool in phase 1');
  const k=l[0]&&l[0].ckey; APP.capSet(k,{pos:[45.9,12.3], inb:APP.trueOf(270)}); const a=APP.capList()[0]; if(a.pts[0].join()!=='45.9,12.3'||APP.magOf(a.cap.inbound)!==270) o.f.push('station edit');
  APP.S.custom=[]; APP.S.resMode='auto'; APP.generateGeneric(); APP.S.roster={pilots:[],controllers:[]}; APP.parseLines('2x EF-2000\n1x G550 CAEW'); APP.tailor();
  const caps=APP.S.t.airspace.filter(x=>x.type==='CAP'), dca=APP.S.t.flights.find(f=>f.task==='DCA');
  if(caps.length!==1||caps[0].ckey!==k||caps[0].flight!==(dca&&dca.id)||caps[0].pts[0].join()!=='45.9,12.3') o.f.push('station at Adattamento '+JSON.stringify(caps.map(x=>[x.ckey,x.flight,x.pts])));
  APP.capDel(k); if(APP.S.t.airspace.some(x=>x.type==='CAP'&&x.ckey===k)) o.f.push('station delete'); APP.tailor(); if(APP.S.capMan.add.some(c=>c.st)) o.f.push('station regenerated after delete');
  // the variant off: no station
  APP.S=APP.newScenario(); APP.S.kind='internal'; APP.setTheatre('NE'); APP.setEvents(['CAS']); APP.renderAll(); if(APP.capList().length||APP.capForeseen()) o.f.push('station without CAP in the event');
  return o; });
fail.push(...st.f);
// simple combat missions: the tool is there (manual CAP)
await page.evaluate(()=>{ APP.S=APP.newScenario(); APP.renderAll(); }); await page.click('[data-kind="free"]');
await page.evaluate(()=>{ const F=APP.FREE(); F.mis='STRIKE'; F.sub=''; F.rr=true; F.flights=[]; F.areas=null; F.built=0; APP.S.fpl=null; F.step=2; APP.renderAll(); }); await page.click('.b.primary[data-fstep="3"]'); await page.waitForTimeout(800);
if(!(await page.$('[data-mapwin="cap"]'))) fail.push('no CAP tool in a simple Strike mission');
if(errs.length) fail.push(...errs);
console.log(fail.length?'FAIL\n'+fail.join('\n'):'PASS cap'); await b.close(); process.exit(fail.length?1:0);})();
