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
  APP.setEvents(['AEW']); const w=APP.ramrod(); if(!w||w.length!==10||new Set(w).size!==10) f.push('ramrod '+w); if(APP.ramEnc(31)!==w[3]+w[1]) f.push('ramrod encoding');
  return f; });
fail.push(...r);
if(!(await page.evaluate(()=>{ const p=document.querySelector('.leaflet-bulls-pane'); return !p || +getComputedStyle(p).zIndex>400 || +p.style.zIndex>400; }))) fail.push('bullseye pane below the areas');
// tailored CAS + GCI event with authentication on, then off
r=await page.evaluate(()=>{ const o={}; APP.S.custom=[]; APP.setTheatre('PU'); APP.S.resMode='auto'; APP.setEvents(['CAS','ID']); APP.S.meta.auth=null; APP.generateGeneric(); APP.S.roster={pilots:[],controllers:[{id:'c1',name:'M',pref:'GCI'},{id:'c2',name:'N',pref:'JTAC'}]}; APP.parseLines('2x EF-2000\n2x Tornado IDS\n1x C-27J'); APP.tailor();
  const t=APP.S.t; o.spin=(t.spins||[]).filter(x=>/^Authentication: /.test(x)); o.auth=t.auth; o.abort=APP.S.cas?APP.S.cas.jtacs.flatMap(J=>J.tasks.map(T=>T.abort)):[]; o.pub=JSON.stringify(APP.buildPayload(true));
  APP.S.meta.auth=false; APP.applyAuth(APP.S.t); o.spinOff=(APP.S.t.spins||[]).filter(x=>/^Authentication: /.test(x)); o.abortOff=APP.S.cas?APP.S.cas.jtacs.flatMap(J=>J.tasks.map(T=>T.abort)):[]; APP.S.meta.auth=true; APP.applyAuth(APP.S.t); return o; });
if(r.spin.length!==1||!/REQUIRED\. .*RAMROD/.test(r.spin[0])) fail.push('auth SPINS '+r.spin); if(!r.auth||!r.auth.on||r.auth.table||!r.auth.sarneg||r.auth.sarneg===r.auth.ramrod||new Set(r.auth.sarneg).size!==10) fail.push('auth object '+JSON.stringify(r.auth));
if(r.auth&&r.auth.examples.some(([n,c])=>c!==[...n].map(d=>r.auth.sarneg[+d]).join(''))) fail.push('numbers not with the SARNEG'); if(r.auth&&r.auth.authEx[1]!==r.auth.authEx[0].split('-').map(d=>r.auth.ramrod[+d]).join('')) fail.push('authentication example');
if(r.abort.some(a=>{const m=/^ABORT CODE ([A-Z]{2}) \((\d\d)\)$/.exec(a); return !m||m[1]!==[...m[2]].map(d=>r.auth.ramrod[+d]).join('');})) fail.push('abort code not in RAMROD letters '+r.abort);
if(!/SARNEG/.test(r.spin[0]||'')) fail.push('SPINS without the SARNEG');
if(!r.abort.length||r.abort.some(a=>!/^ABORT CODE [A-Z]{2} \(\d\d\)$/.test(a))) fail.push('abort codes '+r.abort);
if(r.spinOff.length!==1||!/NOT REQUIRED/.test(r.spinOff[0])) fail.push('auth off SPINS '+r.spinOff); if(r.abortOff.some(a=>a!=='ABORT IN THE CLEAR')) fail.push('abort off '+r.abortOff);
const [dg]=await Promise.all([page.waitForEvent('download',{timeout:90000}),page.evaluate(()=>APP.exportGciPack())]); await dg.saveAs('b22_gci.pdf');
const txt=execSync('pdftotext b22_gci.pdf -').toString(); if(/Authentication table|authentication table/i.test(txt)||/(?:[A-Z] ){20,}[A-Z]/.test(txt)) fail.push('letter table still in the GCI pack'); if(!txt.includes('SARNEG '+r.auth.sarneg)||!txt.includes('RAMROD '+r.auth.ramrod)) fail.push('GCI pack without RAMROD/SARNEG');
if(r.pub.includes(r.auth.ramrod)||r.pub.includes(r.auth.sarneg)||/authentication table/i.test(r.pub)) fail.push('auth words in public data');
const [dj]=await Promise.all([page.waitForEvent('download',{timeout:90000}),page.evaluate(()=>APP.exportJtacPack('ALL'))]); await dj.saveAs('b22_jtac.pdf'); const jt=execSync('pdftotext b22_jtac.pdf -').toString();
if(!jt.includes('RAMROD '+r.auth.ramrod)||!jt.includes('SARNEG '+r.auth.sarneg)||/Authentication table/i.test(jt)||!/abort code/i.test(jt)) fail.push('JTAC pack authentication'); if(!/RAMROD/.test(txt)) fail.push('GCI pack without RAMROD'); if(/GCI1|Method GCI2/.test(txt)) fail.push('GCI1/GCI2 named in the pack');
// v1.47.1: event saved before v1.47 (letter table, no SARNEG / authEx) must still export the GCI and JTAC packs
const old=await page.evaluate(()=>{ const t=APP.S.t; t.auth={on:true,ramrod:t.auth.ramrod,table:{lines:['ABCDEFGHIJKLMNOPQRSTUVWXYZ']},examples:[['12','XX']]}; if(t.gci) t.gci.auth={lines:['ABC']}; t.spins=t.spins.map(x=>/^Authentication: /.test(x)?'Authentication: REQUIRED. Authentication table given at the briefing.':x); APP.S.meta.sarneg=undefined; return true; });
const [dg2]=await Promise.all([page.waitForEvent('download',{timeout:90000}),page.evaluate(()=>APP.exportGciPack())]); await dg2.saveAs('b22_gci_old.pdf'); const t2=execSync('pdftotext b22_gci_old.pdf -').toString();
if(!/SARNEG [A-Z]{10}/.test(t2)||/Authentication table/i.test(t2)) fail.push('old event GCI pack');
const [dj2]=await Promise.all([page.waitForEvent('download',{timeout:90000}),page.evaluate(()=>APP.exportJtacPack('ALL'))]); await dj2.saveAs('b22_jtac_old.pdf'); if(!/SARNEG [A-Z]{10}/.test(execSync('pdftotext b22_jtac_old.pdf -').toString())) fail.push('old event JTAC pack');
const sp2=await page.evaluate(()=>APP.S.t.spins.filter(x=>/Authentication table/.test(x)).length); if(sp2) fail.push('old SPINS kept');
const tst=await page.evaluate(()=>[...document.querySelectorAll('.toast,#toast')].map(e=>e.textContent).join(' ')); if(/Errore/.test(tst)) fail.push('toast '+tst);
console.log(fail.length?'"err": '+fail.join(' | '):'checks ok'); console.log(errs.join('\n')||'no errors'); await b.close();})();
