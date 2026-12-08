const ENV = require('./_env.js');
// v1.53: missione semplice – custom areas anywhere (circle centre + radius in NM, or polygon), activated by NOTAM (staff 8 Dec, air mobility / airdrop)
const { chromium } = require(ENV.PW);
(async()=>{const b=await chromium.launch({executablePath:ENV.CHROME,args:['--no-sandbox']});const page=await (await b.newContext({viewport:{width:1300,height:900}})).newPage();const errs=[];
page.on('pageerror',e=>errs.push('PAGEERR '+e.message));
await page.route('**/*',r=>{const u=r.request().url(); if(u.includes('leaflet.min.js'))return r.fulfill({path:ENV.LMOCK}); if(u.includes('pdf-lib.min.js'))return r.fulfill({path:ENV.PDFLIB}); if(u.startsWith(ENV.BASE))return r.continue(); return r.abort();});
await page.goto(ENV.BASE+'/index.html'); await page.waitForTimeout(1500); const fail=[];
await page.waitForFunction(()=>!!APP.NAV,{timeout:15000}).catch(()=>fail.push('navdb not loaded'));
await page.evaluate(()=>{ APP.S=APP.newScenario(); APP.renderAll(); }); await page.click('[data-kind="free"]');
await page.evaluate(()=>{ const F=APP.FREE(); F.mis='AIRMOB'; F.sub='AIRDROP'; F.flights=[{id:'a1',cs:'BOXER 41',type:'C-130J',size:1,dep:'LIRP',arr:'LIRP',task:'AIRDROP'}]; F.areas=null; F.built=0; F.date='12 DEC 2026'; F.hh='10:00'; F.step=2; APP.renderAll(); });
await page.click('.b.primary[data-fstep="3"]'); await page.waitForTimeout(800);
// circle: button, click on the map (anywhere: far from the published areas, at sea)
const cb=await page.$('#fcuscirc'); if(!cb) fail.push('no "Cerchio" button'); else { await cb.click(); await page.waitForTimeout(150); }
const c1=await page.evaluate(()=>{ APP.onMapClick([43.2,9.6]); const F=APP.FREE(), c=APP.S.custom.find(x=>x.free); return c?{name:c.name,r:c.r,ctr:c.ctr,n:c.poly.length,sel:(F.areas||[]).includes(c.id),lower:c.lower,upper:c.upper,dz:c.dz,id:c.id}:null; });
if(!c1) fail.push('circle not created'); else { if(c1.name!=='DZ 1'||c1.r!==2||!c1.sel||c1.n<20||c1.lower!=='SFC'||!c1.dz) fail.push('circle '+JSON.stringify(c1));
  // radius field (NM) changes the polygon
  await page.fill(`[data-cus="${c1.id}"][data-cf="r"]`,'3'); await page.dispatchEvent(`[data-cus="${c1.id}"][data-cf="r"]`,'change'); await page.waitForTimeout(200);
  const rr=await page.evaluate(id=>{ const c=APP.S.custom.find(x=>x.id===id); const d=Math.max(...c.poly.map(p=>APP.dist(c.ctr,p)))/1.852; return {r:c.r,d}; },c1.id); if(rr.r!==3||Math.abs(rr.d-3)>0.1) fail.push('radius '+JSON.stringify(rr)); }
// polygon
const pb=await page.$('#fcuspoly'); if(!pb) fail.push('no "Poligono" button'); else { await pb.click(); await page.evaluate(()=>{ [[43.5,10.0],[43.5,10.2],[43.4,10.2],[43.4,10.0]].forEach(p=>APP.onMapClick(p)); APP.renderAll(); });
  await page.click('#fcusclose'); await page.waitForTimeout(300); const n=await page.evaluate(()=>APP.S.custom.filter(x=>x.free).map(x=>x.name)); if(n.join()!=='DZ 1,DZ 2') fail.push('polygon '+n); }
// build, flight plan with a route: DZ centre in field 15 (coordinates), step 5: NOTAM request instead of booking
const r=await page.evaluate(()=>{ const o={}; APP.freeBuild(); const t=APP.S.t, f=t.flights[0]; o.res=APP.RES().map(z=>z.name);
  APP.routeInsertAt(f,{id:'',name:'4330N00950E',pos:[43.5,9.833],k:''},0); const P=APP.fplBuild(f); o.f15=P.out.f15; o.pts=APP.routeOf(f).pts.map(p=>p.name+(p.area?'*':''));
  APP.FREE().step=5; APP.renderAll(); const h=document.querySelector('#panel').innerHTML; o.notam=[...document.querySelectorAll('[id^="fnotam-"]')].map(e=>e.textContent); o.book=/Prenotazione delle aree|Area activation request/.test(h)&&!/NOTAM per le aree custom/.test(h); o.mail=APP.bookMail?APP.bookMail({}).body||'':''; return o; });
console.log(JSON.stringify(r).slice(0,900));
// v1.55: the drop point of the custom DZ is its centre with its name; follows rename / radius; a point moved by hand inside stays
const dz=await page.evaluate(()=>{ const o={}, z=APP.S.custom.find(c=>c.name==='DZ 1'), ob=APP.S.t.objectives.find(x=>x.type==='DZ'); if(!ob) return {err:'no DZ objective'};
  o.name=ob.name; o.d=APP.dist(ob.pos,z.ctr); o.ca=ob.cusArea===z.id;
  const inp=document.querySelector(`[data-cus="${z.id}"][data-cf="name"]`); return o; });
if(dz.err||dz.name!=='DZ 1'||dz.d>0.01||!dz.ca) fail.push('drop point at the DZ centre '+JSON.stringify(dz));
await page.evaluate(()=>{ APP.FREE().step=3; APP.renderAll(); });
const zid=await page.evaluate(()=>APP.S.custom.find(c=>c.name==='DZ 1').id);
await page.fill(`[data-cus="${zid}"][data-cf="name"]`,'DZ ALFA'); await page.dispatchEvent(`[data-cus="${zid}"][data-cf="name"]`,'change'); await page.waitForTimeout(150);
const dz2=await page.evaluate(id=>{ const ob=APP.S.t.objectives.find(x=>x.cusArea===id), z=APP.S.custom.find(c=>c.id===id); ob.pos=[z.ctr[0]+0.01,z.ctr[1]]; ob.man=true; APP.FREE().built=0; APP.freeBuild(); const o2=APP.S.t.objectives.find(x=>x.cusArea===id); return {name:o2&&o2.name, kept:o2&&Math.abs(o2.pos[0]-z.ctr[0]-0.01)<1e-6}; }, zid);
if(dz2.name!=='DZ ALFA'||!dz2.kept) fail.push('DZ rename / hand-moved point '+JSON.stringify(dz2));
if(!r.res.includes('DZ 1')) fail.push('DZ not a reserved area '+r.res);
if(!r.pts.some(p=>p.endsWith('*'))||!/43\d\dN009\d\dE|43\d\dN010\d\dE/.test(r.f15.replace('4330N00950E',''))) fail.push('DZ centre not in field 15 '+r.f15);
if(r.notam.length!==2) fail.push('NOTAM count '+r.notam.length); else { const n=r.notam[0];
  if(!/Q\) LI[A-Z]{2}\/QWPLW\/IV\/BO\/W\/000\/100\/4312N00936E003/.test(n)) fail.push('Q line '+n.split('\n')[1]);
  if(!/E\) PARACHUTE \/ AIRDROP ACTIVITY \(DZ 1\) WI RADIUS 3NM CENTRED ON 4312/.test(n)||!/F\) SFC G\) FL100\)/.test(n)||!/B\) 2612121000 C\) 2612121140/.test(n)) fail.push('NOTAM text '+n);
  if(!/AREA BOUNDED BY: 4330/.test(r.notam[1])) fail.push('polygon NOTAM '+r.notam[1]); }
if(/DZ 1/.test(r.mail)) fail.push('custom area in the booking e-mail');
if(errs.length) fail.push(...errs);
console.log(fail.length?'"err": '+fail.join(' | '):'checks ok'); console.log(errs.join('\n')||'no errors'); await b.close();})();
