const ENV = require('./_env.js');
// v1.18.1: bullseye layer above the areas, bullseye select, bullseye in the pick list; authentication switch, RAMROD (authentication + CAS abort) and SARNEG (numbers), no letter table (v1.47), CAS abort codes
const { chromium } = require(ENV.PW); const { execSync } = require('child_process');
(async()=>{const b=await chromium.launch({executablePath:ENV.CHROME,args:['--no-sandbox']});const ctx=await b.newContext({acceptDownloads:true});const page=await ctx.newPage();const errs=[];page.on('pageerror',e=>errs.push('PAGEERR '+e.message));
await page.route('**/*',r=>{const u=r.request().url(); if(u.includes('leaflet.min.js'))return r.fulfill({path:ENV.LMOCK}); if(u.includes('pdf-lib.min.js'))return r.fulfill({path:ENV.PDFLIB}); if(u.startsWith(ENV.BASE))return r.continue(); return r.abort();});
await page.goto(ENV.BASE+'/index.html#staff'); await page.waitForTimeout(1500); const fail=[];
let r=await page.evaluate(()=>{ const f=[];
  APP.S.custom=[]; APP.setTheatre('SA'); APP.setEvents(['AEW']);
  const sel=APP.bullSelHtml(), n=(sel.match(/<option/g)||[]).length; if(!/<select id="bull"/.test(sel)) f.push('no bullseye select'); if(n<2) f.push('bullseye select options '+n);
  APP.setBull('NADIA'); const nb=APP.bullNear(APP.bullPos ? APP.bullPos() : [0,0]); const h=APP.zonePickHtml([], nb); if(!nb||!/data-bullpick/.test(h)) f.push('bullseye missing from the pick list');
  // authentication: on by default for military events, off for civil
  APP.S.meta.auth=null; if(!APP.authOn()) f.push('auth off by default'); APP.setEvents(['AIB']); if(APP.authOn()) f.push('auth on for a civil event');
  APP.setEvents(['AEW']); const w=APP.ramrod(); if(!w||new Set(w).size!==w.length||!APP.RAMRODS.includes(w)||APP.RAMRODS.some(x=>new Set(x).size!==x.length)) f.push('ramrod '+w);
  return f; });
fail.push(...r);
if(!(await page.evaluate(()=>{ const p=document.querySelector('.leaflet-bulls-pane'); return !p || +getComputedStyle(p).zIndex>400 || +p.style.zIndex>400; }))) fail.push('bullseye pane below the areas');
// tailored CAS + GCI event with authentication on, then off
r=await page.evaluate(()=>{ const o={}; APP.S.custom=[]; APP.setTheatre('PU'); APP.S.resMode='auto'; APP.setEvents(['CAS','ID']); APP.S.meta.auth=null; APP.generateGeneric(); APP.S.roster={pilots:[],controllers:[{id:'c1',name:'M',pref:'GCI'},{id:'c2',name:'N',pref:'JTAC'}]}; APP.parseLines('2x EF-2000\n2x Tornado IDS\n1x C-27J'); APP.tailor();
  const t=APP.S.t; o.spin=(t.spins||[]).filter(x=>/^Authentication: /.test(x)); o.auth=t.auth; o.abort=APP.S.cas?APP.S.cas.jtacs.flatMap(J=>J.tasks.map(T=>T.abort)):[]; o.pub=JSON.stringify(APP.buildPayload(true));
  APP.S.meta.auth=false; APP.applyAuth(APP.S.t); o.spinOff=(APP.S.t.spins||[]).filter(x=>/^Authentication: /.test(x)); o.abortOff=APP.S.cas?APP.S.cas.jtacs.flatMap(J=>J.tasks.map(T=>T.abort)):[]; APP.S.meta.auth=true; APP.applyAuth(APP.S.t); o.auth=APP.S.t.auth; return o; });
if(r.spin.length!==1||!/REQUIRED\. RAMROD [A-Z]+: the station that authenticates gives the 1st and 3rd of three consecutive letters/.test(r.spin[0])||!/CAS abort code/.test(r.spin[0])) fail.push('auth SPINS '+r.spin);
if(!r.auth||!r.auth.on||r.auth.table||r.auth.sarneg||r.auth.examples) fail.push('auth object '+JSON.stringify(r.auth));
const w=r.auth.ramrod, gci2=e=>{const [a,c]=e[0].split('-'); const k=w.indexOf(a); return k>=0&&w[k+2]===c&&w[k+1]===e[1];};
if(!gci2(r.auth.authEx)||!gci2(r.auth.abortEx)) fail.push('GCI2 examples '+JSON.stringify([r.auth.authEx,r.auth.abortEx]));
if(!r.abort.length||r.abort.some(a=>a!=='ABORT CODE [X-X]')) fail.push('abort codes '+r.abort);
if(r.spinOff.length!==1||!/NOT REQUIRED/.test(r.spinOff[0])) fail.push('auth off SPINS '+r.spinOff); if(r.abortOff.some(a=>a!=='ABORT IN THE CLEAR')) fail.push('abort off '+r.abortOff);
// GCI pack: RAMROD only by default (no SARNEG, no letter table, no abort code), then with SARNEG chosen from the checkbox
await page.evaluate(()=>{ APP.TAB='export'; APP.renderAll(); });
const [dg]=await Promise.all([page.waitForEvent('download',{timeout:90000}),page.evaluate(()=>APP.exportGciPack(null,'pdf'))]); await dg.saveAs('b22_gci.pdf');
const txt=execSync('pdftotext b22_gci.pdf -').toString();
if(/Authentication table/i.test(txt)||/(?:[A-Z] ){20,}[A-Z]/.test(txt)) fail.push('letter table still in the GCI pack'); if(/Position\s+1\s/.test(txt)) fail.push('RAMROD position row still there');
if(!txt.includes('RAMROD '+w)||!txt.includes('AUTHENTICATE '+r.auth.authEx[0])) fail.push('GCI pack without RAMROD'); if(/SARNEG/.test(txt)) fail.push('SARNEG in the AEW/ID GCI pack by default'); if(/GCI1|GCI2/.test(txt)) fail.push('GCI1/GCI2 named in the pack');
await page.evaluate(()=>APP.renderAll()); if(!(await page.$('[data-gauth="sarneg"]'))) fail.push('no SARNEG checkbox'); else await page.click('[data-gauth="sarneg"]');
const ga=await page.evaluate(()=>APP.gciAuth()); if(!ga.sarneg) fail.push('checkbox not saved');
const [dg3]=await Promise.all([page.waitForEvent('download',{timeout:90000}),page.evaluate(()=>APP.exportGciPack(null,'pdf'))]); await dg3.saveAs('b22_gci_sar.pdf');
const t3=execSync('pdftotext b22_gci_sar.pdf -').toString(); const sw=await page.evaluate(()=>APP.S.meta.sarneg); if(!sw||!t3.includes('SARNEG '+sw)||sw===w) fail.push('SARNEG chosen but missing '+sw);
await page.evaluate(()=>{ APP.gciAuth().sarneg=false; });
const pub=await page.evaluate(()=>JSON.stringify(APP.buildPayload(true))); if(pub.includes(w)||(sw&&pub.includes(sw))||/authentication table/i.test(pub)) fail.push('auth words in public data');
const [dj]=await Promise.all([page.waitForEvent('download',{timeout:90000}),page.evaluate(()=>APP.exportJtacPack('ALL'))]); await dj.saveAs('b22_jtac.pdf'); const jt=execSync('pdftotext b22_jtac.pdf -').toString().replace(/\s+/g,' ');
if(/Position\s+1/.test(jt)) fail.push('RAMROD position row in the JTAC pack'); if(!jt.includes('RAMROD '+w)||/SARNEG/.test(jt)||/Authentication table/i.test(jt)||!jt.includes('ABORT CODE '+r.auth.abortEx[0])||!/middle letter/.test(jt)) fail.push('JTAC pack authentication');
// events saved with v1.46 (letter table) or v1.47 (digit RAMROD, SARNEG) are converted when opened / exported
await page.evaluate(()=>{ const t=APP.S.t; t.auth={on:true,ramrod:'SPEARMINTY',sarneg:'CAMBRIDGES',table:{lines:['ABCDEFGHIJKLMNOPQRSTUVWXYZ']},authEx:['6-0','AD'],examples:[['12','XX']]}; if(t.gci) t.gci.auth={lines:['ABC']}; t.spins=t.spins.map(x=>/^Authentication: /.test(x)?'Authentication: REQUIRED. Authentication table given at the briefing.':x); APP.S.meta.ramrod='SPEARMINTY'; APP.S.cas.jtacs[0].tasks[0].abort='ABORT CODE AD (60)'; });
const [dg2]=await Promise.all([page.waitForEvent('download',{timeout:90000}),page.evaluate(()=>APP.exportGciPack(null,'pdf'))]); await dg2.saveAs('b22_gci_old.pdf'); const t2=execSync('pdftotext b22_gci_old.pdf -').toString();
const nw=await page.evaluate(()=>({w:APP.S.t.auth.ramrod, ab:APP.S.cas.jtacs[0].tasks[0].abort, sp:APP.S.t.spins.filter(x=>/Authentication table|SPEARMINTY/.test(x)).length}));
if(nw.w==='SPEARMINTY'||!t2.includes('RAMROD '+nw.w)||/Authentication table|SARNEG/i.test(t2)||nw.ab!=='ABORT CODE [X-X]'||nw.sp) fail.push('old event not converted '+JSON.stringify(nw));
const tst=await page.evaluate(()=>[...document.querySelectorAll('.toast,#toast')].map(e=>e.textContent).join(' ')); if(/Errore/.test(tst)) fail.push('toast '+tst);
console.log(fail.length?'"err": '+fail.join(' | '):'checks ok'); console.log(errs.join('\n')||'no errors'); await b.close();})();
