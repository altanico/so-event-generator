const ENV = require('./_env.js');
// v1.62 (staff 9 Dec): area coordinates in the briefings; circle custom areas in events (NOTAM radius / centre)
const { chromium } = require(ENV.PW);
(async()=>{const b=await chromium.launch({executablePath:ENV.CHROME,args:['--no-sandbox']});const page=await (await b.newContext({viewport:{width:1300,height:900}})).newPage();const errs=[];
page.on('pageerror',e=>errs.push('PAGEERR '+e.message));
await page.route('**/*',r=>{const u=r.request().url(); if(u.includes('leaflet.min.js'))return r.fulfill({path:ENV.LMOCK}); if(u.includes('pdf-lib.min.js'))return r.fulfill({path:ENV.PDFLIB}); if(u.startsWith(ENV.BASE))return r.continue(); return r.abort();});
await page.goto(ENV.BASE+'/index.html'); await page.waitForTimeout(1500); const fail=[];
await page.waitForFunction(()=>!!APP.NAV,{timeout:15000}).catch(()=>fail.push('navdb not loaded'));
// simple mission: custom DZ circle → kneeboard text with centre and radius
await page.evaluate(()=>{ APP.S=APP.newScenario(); APP.renderAll(); }); await page.click('[data-kind="free"]');
await page.evaluate(()=>{ const F=APP.FREE(); F.mis='AIRMOB'; F.sub='AIRDROP'; F.flights=[{id:'a1',cs:'ATLAS 1',type:'C-130J',size:1,dep:'LIPS',arr:'LIPS',task:'AIRDROP'}]; F.areas=null; F.built=0; F.date='12 DEC 2026'; F.hh='10:00'; F.step=2; APP.renderAll(); });
await page.click('.b.primary[data-fstep="3"]'); await page.waitForTimeout(800);
await page.click('#fcuscirc'); await page.waitForTimeout(150);
const k=await page.evaluate(async()=>{ APP.onMapClick([46.44,12.39]); APP.freeBuild(); const P=PDFLib.PDFPage.prototype, o=P.drawText; const T=[]; P.drawText=function(t,op){ T.push(t); return o.call(this,t,op); };
  try { await APP.kneeboardPdf(); } finally { P.drawText=o; } const z=APP.S.custom.find(c=>c.free); return { txt:T.join(' | '), ll:APP.nLL(z.ctr), c:APP.areaCoordTxt(z) }; });
if(!/Circle radius 2\.0 NM centred/.test(k.c)||!k.txt.includes(k.ll)) fail.push('kneeboard area coordinates '+k.c+' / '+k.ll);
// polygon ≤ 8 vertices → vertices; big published → centre + as published
const pz=await page.evaluate(()=>{ const sq={ poly:[[45,12],[45,12.5],[45.3,12.5],[45.3,12]] }, big={ poly:Array.from({length:30},(_,i)=>[45+Math.cos(i/5),12+Math.sin(i/5)]) }; return [APP.areaCoordTxt(sq), APP.areaCoordTxt(big)]; });
if(pz[0].split(' - ').length!==4||!/as published/.test(pz[1])) fail.push('polygon coordinates '+pz);
// event: circle custom area → radius input, NOTAM "WI RADIUS … CENTRED ON"
await page.evaluate(()=>{ APP.S=APP.newScenario(); APP.S.kind='official'; APP.S.meta.theatre='NE'; APP.renderAll(); });
const ev=await page.evaluate(()=>{ const c=APP.cusAdd(APP.cusMake('circle', [[45.9,12.9],[45.95,12.95],[45.9,13.0]], { ctr:[45.92,12.95], r:5 })); APP.renderAll(); const L=APP.notamList(); return { notam:L.map(x=>x.text).join('\n'), name:c.name }; });
if(!/WI RADIUS 5NM CENTRED ON/.test(ev.notam)) fail.push('event circle NOTAM '+ev.notam.slice(0,300));
// the event custom circle is drawn on the map (staff 9 Dec: "il cerchio NON viene disegnato")
const dr=await page.evaluate(()=>{ const P=[]; const o=L.polygon; L.polygon=(a,op)=>{ P.push(a); return o(a,op); }; try { APP.renderAll(); } finally { L.polygon=o; } const c=APP.S.custom[APP.S.custom.length-1]; return P.some(a=>a.length===c.poly.length&&a[0][0]===c.poly[0][0]); });
const mv=await page.evaluate(()=>{ const c=APP.S.custom[APP.S.custom.length-1], p0=c.poly.map(x=>x.slice()), c0=c.ctr.slice(); const M=[]; const o=L.marker; L.marker=(p,op)=>{ const m=o(p,op); if(op&&op.draggable) M.push(p); return m; }; try { APP.renderAll(); } finally { L.marker=o; }
  APP.cusMove(c,[0.1,-0.2]); const ok=c.poly.every((x,i)=>Math.abs(x[0]-p0[i][0]-0.1)<1e-6&&Math.abs(x[1]-p0[i][1]+0.2)<1e-6)&&Math.abs(c.ctr[0]-c0[0]-0.1)<1e-6&&c.r===5;
  const n=APP.notamList().map(x=>x.text).join('\n'); return { handle:M.some(p=>p[0]===c0[0]&&p[1]===c0[1]), ok, notam:n.includes(APP.nLL(c.ctr)) }; });
if(!mv.handle||!mv.ok||!mv.notam) fail.push('move event custom area '+JSON.stringify(mv));
if(!dr) fail.push('event custom circle not drawn '+JSON.stringify(await page.evaluate(()=>({kind:APP.S.kind, n:APP.S.custom.length, res:APP.S.reserved}))));

if(errs.length) fail.push(...errs);
console.log(fail.length?'"err": '+fail.join(' | '):'checks ok'); console.log(errs.join('\n')||'no errors'); await b.close();})();
