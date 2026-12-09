const ENV = require('./_env.js');
// v1.58 (staff 9 Dec): simple-mission C2 by the roles flown; no UHF; loadout empty by default; VFR plan with the places as coordinates too; airdrop areas (custom DZ, far proposals, collapsible proposals)
const { chromium } = require(ENV.PW); const fs = require('fs');
(async()=>{const b=await chromium.launch({executablePath:ENV.CHROME,args:['--no-sandbox']});const page=await (await b.newContext({viewport:{width:1300,height:900}})).newPage();const errs=[];
page.on('pageerror',e=>errs.push('PAGEERR '+e.message));
await page.route('**/*',r=>{const u=r.request().url(); if(u.includes('leaflet.min.js'))return r.fulfill({path:ENV.LMOCK}); if(u.includes('pdf-lib.min.js'))return r.fulfill({path:ENV.PDFLIB}); if(u.startsWith(ENV.BASE))return r.continue(); return r.abort();});
await page.goto(ENV.BASE+'/index.html'); await page.waitForTimeout(1500); const fail=[];
await page.waitForFunction(()=>!!APP.NAV,{timeout:15000}).catch(()=>fail.push('navdb not loaded'));
// no UHF in the source texts
const src=fs.readFileSync(__dirname+'/../index.html','utf8'); if(/243\.000/.test(src)) fail.push('243.000 still in the source');
await page.evaluate(()=>{ APP.S=APP.newScenario(); APP.renderAll(); }); await page.click('[data-kind="free"]');
await page.evaluate(()=>{ const F=APP.FREE(); F.mis='AIRMOB'; F.sub='AIRDROP'; F.flights=[{id:'a1',cs:'ATLAS 1',type:'C-130J',size:1,dep:'LIPS',arr:'LIPS',task:'AIRDROP'}]; F.areas=null; F.built=0; F.date='12 DEC 2026'; F.hh='10:00'; F.step=2; APP.renderAll(); });
await page.click('.b.primary[data-fstep="3"]'); await page.waitForTimeout(800);
// far proposals: line shown, section open (no custom area yet)
let h=await page.evaluate(()=>{ const d=document.querySelector('[data-fprop]'); return {open:d&&d.open, txt:d?d.textContent:''}; });
if(!h.open||!/Nessuna area pubblicata per aviolancio entro 60 NM da LIPS/.test(h.txt)) fail.push('far proposals '+JSON.stringify(h).slice(0,200));
await page.click('#fcuscirc'); await page.waitForTimeout(150);
const a=await page.evaluate(()=>{ APP.onMapClick([46.44,12.39]); APP.renderAll(); const z=APP.S.custom.find(c=>c.free), d=document.querySelector('[data-fprop]');
  return { warn:APP.freeAreaWarn(z), open:d?d.open:null }; });
if(a.warn.length) fail.push('custom DZ warning '+a.warn); if(a.open!==false) fail.push('proposals not closed with a custom area '+a.open);
await page.click('[data-fprop] > summary'); await page.waitForTimeout(100); await page.evaluate(()=>APP.renderAll()); if(!(await page.evaluate(()=>document.querySelector('[data-fprop]').open))) fail.push('proposals do not stay open');
// C2: airdrop without the AAR position; loadout empty
const c=await page.evaluate(()=>{ APP.freeBuild(); const t=APP.S.t; return { c2:(t.c2||[]).map(x=>x.cs).concat((APP.S.c2sel||[]).map(x=>x.cs)), lo:t.flights[0].lo, lt:APP.loTxt(t.flights[0].lo) }; });
if(c.c2.includes('LIZZ_AAR_CTR')) fail.push('AAR position in an airdrop '+c.c2);
if(c.lo.items.length||c.lo.cf!=='none'||!/as briefed by the flight/.test(c.lt)) fail.push('loadout '+JSON.stringify(c));
const lo2=await page.evaluate(()=>{ const r=['STRIKE','CAS','DCA','SEAD'].map(task=>APP.loDefault({type:'F-35A',task,cs:'X',size:2})); return r.map(l=>l.items.length+'/'+l.cf+'/'+l.ecm); });
if(lo2.some(x=>!/^0\/none\//.test(x))||lo2.some(x=>/pod/.test(x))) fail.push('loDefault '+lo2);
// UHF typed in a frequency field: refused
// VFR plan with the places as coordinates
await page.evaluate(()=>APP.placesInit());
const v=await page.evaluate(()=>{ const f=APP.S.t.flights[0], R=APP.routeOf(f); R.legs.forEach(L=>L.type='VOAT'); const pl=APP.plPt(APP.placeSearch('Istrana')[0]); APP.routeInsertAt(f,pl,0); R.legs.forEach(L=>{L.type='VOAT'; L.lvl=45;});
  const o={}; let P=APP.fplBuild(f); o.has=P.hasPl; o.c0=P.icaoTxtC; o.f15=P.out.f15; APP.fplMan(f).plCoord=true; P=APP.fplBuild(f); o.c=P.icaoTxtC; o.n=P.icaoTxt; o.ll=APP.icaoLL(pl.pos); o.nav=P.legs.map(l=>l.from+'>'+l.to); o.doc=APP.fplDocs()[0].txt; return o; });
if(!v.has||v.c0||!/ ISTRANA/.test(v.f15)) fail.push('place on a VFR leg '+JSON.stringify(v).slice(0,300));
if(!v.c||/ISTRANA/.test(v.c)||!v.c.includes(v.ll)||!/ISTRANA/.test(v.n)) fail.push('coordinates plan '+JSON.stringify(v).slice(0,400));
if(!v.nav.some(x=>x.includes('ISTRANA '+v.ll))) fail.push('nav log name + coordinates '+v.nav);
if(!/With the place names/.test(v.doc)||!/With the places as coordinates/.test(v.doc)) fail.push('documents with both plans');
if(/RMK\/[^\n]*ISTRANA/.test(v.c+v.n)) fail.push('place in field 18');
await page.evaluate(()=>{ APP.FREE().step=4; APP.renderAll(); }); await page.waitForTimeout(200);
const ui=await page.evaluate(()=>({ tick:!!document.querySelector('[data-fplplc]:checked'), c:document.querySelector('[data-fpltxtc]')?.textContent||'', note:/con questo formato Aurora disegna la traiettoria/.test(document.querySelector('#panel').textContent), copy:!!document.querySelector('[data-fplcopyc]') }));
if(!ui.tick||!ui.c||!ui.note||!ui.copy) fail.push('panel '+JSON.stringify(ui).slice(0,200));
const kb=await page.evaluate(async()=>{ try { const p=await APP.kneeboardPdf(); return (await p.save()).length; } catch(e) { return 'ERR '+e.message; } }); if(typeof kb!=='number') fail.push('kneeboard '+kb);
// UHF typed in a C2 frequency: refused
const u=await page.evaluate(()=>{ const i=document.createElement('input'); i.dataset.f='freq'; i.value='243.000'; document.body.appendChild(i); i.dispatchEvent(new Event('change',{bubbles:true})); const v1=i.value; i.value='121.500/243.000'; i.dispatchEvent(new Event('change',{bubbles:true})); const v2=i.value; i.remove(); return [v1,v2]; });
if(u[0]!==''||u[1]!=='121.500') fail.push('UHF typed '+u);
// AAR simple mission keeps the AAR position
const aar=await page.evaluate(()=>{ const F=APP.FREE(); F.mis='AIRMOB'; F.sub='AAR'; F.flights=[{id:'t1',cs:'TEXACO 1',type:'KC-767',size:1,dep:'LIPE',arr:'LIPE',task:'AAR'}]; APP.S.c2sel=null; F.built=0; return APP.proposeC2().map(x=>x.cs); });
if(!aar.includes('LIZZ_AAR_CTR')) fail.push('AAR mission without the AAR position '+aar);
if(errs.length) fail.push(...errs);
console.log(fail.length?'"err": '+fail.join(' | '):'checks ok'); console.log(errs.join('\n')||'no errors'); await b.close();})();
