const ENV = require('./_env.js');
// v1.59 (staff 9 Dec): the area point added by the route can be deleted and is not added again; OPAREA kept; added back by hand from the search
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
const r0=await page.evaluate(()=>{ APP.onMapClick([46.44,12.39]); APP.freeBuild(); const f=APP.S.t.flights[0]; APP.fplBuild(f);
  APP.routeAppend(f,{id:'',name:'VITTORIO VENETO',pos:[45.99,12.30],k:'P'}); const p=APP.fplBuild(f); const R=APP.routeOf(f); return { pts:R.pts.map(x=>x.area?'AREA':x.name), f15:p.out.f15, f18:p.out.f18, fid:f.id }; });
if(!r0.pts.includes('AREA')) fail.push('area point not added '+JSON.stringify(r0));
await page.evaluate(()=>{ APP.FREE().step=4; APP.renderAll(); }); await page.waitForTimeout(200);
const fid=r0.fid, ai=r0.pts.indexOf('AREA');
const hasX=await page.evaluate(([fid,i])=>!!document.querySelector(`[data-rpdel="${fid}|${i}"]`),[fid,ai]); if(!hasX) fail.push('no delete button on the area point');
if(hasX) await page.click(`[data-rpdel="${fid}|${ai}"]`); await page.waitForTimeout(200);
const r1=await page.evaluate(()=>{ APP.freeBuild(); const f=APP.S.t.flights[0]; const p=APP.fplBuild(f); return { pts:APP.routeOf(f).pts.map(x=>x.area?'AREA':x.name), f15:p.out.f15, f18:p.out.f18 }; });
console.log(JSON.stringify({r0,r1}));
const cc=(r0.f15.match(/\d{4}N\d{5}E/g)||[]).pop(); if(r1.pts.includes('AREA')||r1.f15.includes(cc)) fail.push('area point back after a rebuild '+JSON.stringify(r1));
if(!/OPAREA\//.test(r1.f18)) fail.push('OPAREA lost '+r1.f18);
// added back by hand from the search
const r2=await page.evaluate(()=>{ const f=APP.S.t.flights[0], z=APP.S.custom.find(c=>c.free); const el=document.querySelector('[data-fplq]')||document.querySelector('#fplq'); return { has:!!z, name:z&&z.name }; });
await page.evaluate(()=>APP.renderAll()); await page.waitForTimeout(200); const nm=r2.name; const q=await page.$('[data-fplq]'); if(q){ await q.fill(nm); await page.waitForTimeout(400); const btn=await page.$('[data-fpladd*="|a|"]'); if(btn){ await btn.click(); await page.waitForTimeout(200); const r3=await page.evaluate(()=>APP.routeOf(APP.S.t.flights[0]).pts.some(x=>x.area)); if(!r3) fail.push('area not added back from the search'); } else fail.push('area not offered by the search'); } else fail.push('no search input');
if(errs.length) fail.push(...errs);
console.log(fail.length?'"err": '+fail.join(' | '):'checks ok'); console.log(errs.join('\n')||'no errors'); await b.close();})();
