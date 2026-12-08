const ENV = require('./_env.js');
// v1.56: the area point added by the route goes where it adds the least distance until ordered by hand; flight plan optional per flight (staff 8 Dec)
const { chromium } = require(ENV.PW);
(async()=>{const b=await chromium.launch({executablePath:ENV.CHROME,args:['--no-sandbox']});const page=await (await b.newContext({viewport:{width:1300,height:900}})).newPage();const errs=[];
page.on('pageerror',e=>errs.push('PAGEERR '+e.message));
await page.route('**/*',r=>{const u=r.request().url(); if(u.includes('leaflet.min.js'))return r.fulfill({path:ENV.LMOCK}); if(u.includes('pdf-lib.min.js'))return r.fulfill({path:ENV.PDFLIB}); if(u.startsWith(ENV.BASE))return r.continue(); return r.abort();});
await page.goto(ENV.BASE+'/index.html'); await page.waitForTimeout(1500); const fail=[];
await page.waitForFunction(()=>!!APP.NAV,{timeout:15000}).catch(()=>fail.push('navdb not loaded'));
await page.evaluate(()=>{ APP.S=APP.newScenario(); APP.renderAll(); }); await page.click('[data-kind="free"]');
await page.evaluate(()=>{ const F=APP.FREE(); F.mis='AIRMOB'; F.sub='AIRDROP'; F.flights=[{id:'a1',cs:'ATLAS 1',type:'C-130J',size:1,dep:'LIPS',arr:'LIPS',task:'AIRDROP'}]; F.areas=null; F.built=0; F.date='12 DEC 2026'; F.hh='10:00'; F.step=2; APP.renderAll(); });
await page.click('.b.primary[data-fstep="3"]'); await page.waitForTimeout(800);
await page.click('#fcuscirc'); await page.waitForTimeout(150);
// DZ far north (Cadore), then the route: points added after the DZ point (as in the staff screenshot)
const r=await page.evaluate(()=>{ APP.onMapClick([46.44,12.39]); APP.freeBuild(); const f=APP.S.t.flights[0]; APP.fplBuild(f);
  const o={}; o.p0=APP.routeOf(f).pts.map(p=>p.area?'DZ':p.name);
  APP.routeAppend(f,{id:'',name:'VITTORIO VENETO',pos:[45.99,12.30],k:'P'}); APP.fplBuild(f); APP.routeAppend(f,{id:'',name:'PONTE NELLE ALPI',pos:[46.18,12.29],k:'P'}); APP.fplBuild(f);
  o.p1=APP.routeOf(f).pts.map(p=>p.area?'DZ':p.name); o.nl=APP.routeOf(f).legs.length;
  const di=APP.routeOf(f).pts.findIndex(p=>p.area); APP.routeMove(f,di,-1); APP.fplBuild(f); o.p2=APP.routeOf(f).pts.map(p=>p.area?'DZ':p.name);
  APP.routeAppend(f,{id:'',name:'BELLUNO',pos:[46.14,12.22],k:'P'}); APP.fplBuild(f); o.p3=APP.routeOf(f).pts.map(p=>p.area?'DZ':p.name); return o; });
console.log(JSON.stringify(r));
if(r.p1.join()!=='VITTORIO VENETO,PONTE NELLE ALPI,DZ'||r.nl!==4) fail.push('area point not in the cheapest place '+JSON.stringify(r));
const p2=r.p1.slice(); { const i=p2.indexOf('DZ'); [p2[i],p2[i-1]]=[p2[i-1],p2[i]]; } // DZ moved up by hand
  if(r.p2.join()!==p2.join()||r.p3.join()!==[...p2,'BELLUNO'].join()) fail.push('area point ordered by hand not kept '+JSON.stringify(r));
// flight plan switch at the top of step 4
await page.evaluate(()=>{ APP.FREE().step=4; APP.renderAll(); }); await page.waitForTimeout(300);
const fid=await page.evaluate(()=>APP.S.t.flights[0].id);
const before=await page.evaluate(fid=>({sw:!!document.querySelector(`[data-fploff="${fid}"]:checked`), txt:document.querySelector(`[data-fpltxt="${fid}"]`)?.textContent||'', docs:APP.fplDocs().length, file:APP.fplTextFile()}),fid);
if(!before.sw||!/\(FPL-ATLAS1/.test(before.txt)||before.docs!==1) fail.push('switch on '+JSON.stringify(before).slice(0,200));
await page.uncheck(`[data-fploff="${fid}"]`); await page.waitForTimeout(300);
const off=await page.evaluate(async fid=>{ const o={off:APP.fplOff(APP.S.t.flights[0]), txt:!!document.querySelector(`[data-fpltxt="${fid}"]`), paste:!!document.querySelector('[data-fplpastebox]'), table:!!document.querySelector(`[data-rl="${fid}|0"]`), docs:APP.fplDocs().length, file:/FPL-/.test(APP.fplTextFile())};
  const pdf=await APP.kneeboardPdf(); const by=await pdf.save(); o.kb=by.length; return o; },fid);
if(!off.off||off.txt||off.paste||!off.table||off.docs||off.file) fail.push('switch off '+JSON.stringify(off));
await page.check(`[data-fploff="${fid}"]`); await page.waitForTimeout(300);
const on=await page.evaluate(fid=>({txt:document.querySelector(`[data-fpltxt="${fid}"]`)?.textContent||'', docs:APP.fplDocs().length}),fid);
if(on.txt!==before.txt||on.docs!==1) fail.push('switch on again '+JSON.stringify(on).slice(0,200));
if(errs.length) fail.push(...errs);
console.log(fail.length?'"err": '+fail.join(' | '):'checks ok'); console.log(errs.join('\n')||'no errors'); await b.close();})();
