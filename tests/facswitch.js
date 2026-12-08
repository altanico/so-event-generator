const ENV = require('./_env.js');
// v1.54: BLUE / RED scenario optional and editable in every mission (staff 8 Dec): switch, names, BLUE FORCES / RED FORCES, swap the sides, border editing
const { chromium } = require(ENV.PW);
(async()=>{const b=await chromium.launch({executablePath:ENV.CHROME,args:['--no-sandbox']});const page=await (await b.newContext({viewport:{width:1300,height:900}})).newPage();const errs=[];
page.on('pageerror',e=>errs.push('PAGEERR '+e.message));
await page.route('**/*',r=>{const u=r.request().url(); if(u.includes('leaflet.min.js'))return r.fulfill({path:ENV.LMOCK}); if(u.includes('pdf-lib.min.js'))return r.fulfill({path:ENV.PDFLIB}); if(u.startsWith(ENV.BASE))return r.continue(); return r.abort();});
await page.goto(ENV.BASE+'/index.html'); await page.waitForTimeout(1500); const fail=[];
await page.waitForFunction(()=>!!APP.NAV,{timeout:15000}).catch(()=>fail.push('navdb not loaded'));
const st=()=>page.evaluate(()=>{ const t=APP.S.t; return { sober:APP.PROF().sober, on:APP.PROF().facOn, flot:!!(t&&t.airspace.some(a=>a.type==='FLOT')), bd:!!APP.borderGeom(), blue:APP.S.factions.blue, red:APP.S.factions.red, pub:JSON.stringify(APP.buildPayload(true)), sw:!!document.getElementById('facon'), chk:(document.getElementById('facon')||{}).checked, names:!!document.getElementById('fblue'), bedit:!!document.getElementById('bedit') }; });
// 1. missione semplice, airdrop: off by default, switch on in step 3, names, swap, off again
await page.evaluate(()=>{ APP.S=APP.newScenario(); APP.renderAll(); }); await page.click('[data-kind="free"]');
await page.evaluate(()=>{ const F=APP.FREE(); F.mis='AIRMOB'; F.sub='AIRDROP'; F.flights=[{id:'a1',cs:'BOXER 41',type:'C-130J',size:1,dep:'LIRP',arr:'LIRP',task:'AIRDROP'}]; F.areas=null; F.built=0; F.date='12 DEC 2026'; F.hh='10:00'; F.step=2; APP.renderAll(); });
await page.click('.b.primary[data-fstep="3"]'); await page.waitForTimeout(900);
let s=await st(); if(!s.sw||s.chk||s.on||s.flot||s.bd) fail.push('airdrop default off '+JSON.stringify({...s,pub:0}));
if(s.pub.includes(s.blue)||s.pub.includes(s.red)) fail.push('faction names in the public data with the scenario off');
await page.click('#facon'); await page.waitForTimeout(600); s=await st();
if(!s.chk||!s.on||!s.flot||!s.bd||!s.names||!s.bedit) fail.push('airdrop switched on '+JSON.stringify({...s,pub:0}));
await page.click('#facstd'); await page.waitForTimeout(200); s=await st(); if(s.blue!=='BLUE FORCES'||s.red!=='RED FORCES') fail.push('BLUE FORCES / RED FORCES '+s.blue+'/'+s.red);
const g0=await page.evaluate(()=>APP.borderGeom().blueLbl); await page.click('#facflip'); await page.waitForTimeout(500);
const g1=await page.evaluate(()=>({lbl:APP.borderGeom().blueLbl, flip:APP.S.meta.facFlip}));
if(!g1.flip||(Math.abs(g1.lbl[0]-g0[0])<0.05&&Math.abs(g1.lbl[1]-g0[1])<0.05)) fail.push('swap the sides '+JSON.stringify([g0,g1]));
// border editing in the simple mission
await page.click('#bedit'); await page.waitForTimeout(200); if(!(await page.evaluate(()=>(APP.S.border||[]).length>=2))) fail.push('border edit in the simple mission');
await page.click('#bedit'); await page.waitForTimeout(150);
await page.click('#facon'); await page.waitForTimeout(500); s=await st(); if(s.on||s.flot||s.bd) fail.push('switched off again '+JSON.stringify({...s,pub:0}));
// 2. event (CAS): on by default, can be switched off and on
await page.evaluate(()=>{ APP.S=APP.newScenario(); APP.S.kind='internal'; APP.S.custom=[]; APP.setTheatre('NE'); APP.S.resMode='auto'; APP.setEvents(['CAS']); APP.generateGeneric(); APP.TAB='scenario'; APP.WOPEN='ev'; APP.renderAll(); });
s=await st(); if(!s.on||!s.bd) fail.push('CAS default on '+JSON.stringify({...s,pub:0}));
const sw=await page.evaluate(()=>{ const el=document.getElementById('facon'); return !!el; });
if(!sw) { await page.evaluate(()=>{ APP.S.meta.factionsOn=false; APP.renderAll(); }); } else { await page.click('#facon'); await page.waitForTimeout(400); }
s=await st(); if(s.on||s.bd||!s.sober) fail.push('CAS switched off '+JSON.stringify({...s,pub:0})); if(!sw) fail.push('no switch in the event');
await page.evaluate(()=>{ APP.S.meta.factionsOn=true; APP.renderAll(); }); s=await st(); if(!s.on||!s.bd) fail.push('CAS on again');
if(errs.length) fail.push(...errs);
console.log(fail.length?'"err": '+fail.join(' | '):'checks ok'); console.log(errs.join('\n')||'no errors'); await b.close();})();
